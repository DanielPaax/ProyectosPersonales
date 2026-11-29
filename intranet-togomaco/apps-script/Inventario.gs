/**
 * Inventario.gs · módulo Inventario de la intranet TOGOMA-CO.
 *
 * Es el catálogo único de productos de toda la intranet (lo usan Ventas, Compras y la Calculadora) y lleva las
 * existencias. La existencia de un producto es la suma de sus movimientos (hoja Movimientos): las compras
 * recibidas generan entradas, las ventas generan salidas y desde aquí se registran producción, mermas y ajustes.
 *
 * Hojas: Productos y Movimientos (descritas en ENT, en Comun.gs).
 */

const INV_TIPOS = ['Producto', 'Insumo', 'Consumible', 'Servicio'];

/** Valida y completa un producto antes de guardarlo (se ejecuta dentro del bloqueo). */
function productoAntes_(n, a) {
  n.nombre = String(n.nombre || '').trim();
  if (!n.nombre) throw new Error('Falta el nombre del producto.'); // antes de gastar un código
  n.codigo = String(n.codigo || '').trim();
  if (INV_TIPOS.indexOf(n.tipo) < 0) n.tipo = 'Producto';
  if (!String(n.unidad || '').trim()) n.unidad = 'pza';
  if (n.activo === undefined || n.activo === '') n.activo = true;
  [['costo', 'el costo'], ['precio', 'el precio'], ['minimo', 'la existencia mínima'], ['peso', 'el peso'], ['h', 'las horas'], ['m', 'los minutos'],
    ['largo', 'el largo'], ['ancho', 'el ancho'], ['alto', 'el alto']].forEach(function (c) {
    const v = n[c[0]];
    if (v !== '' && v != null && (!isFinite(Number(v)) || Number(v) < 0)) throw new Error('Revisa ' + c[1] + ': debe ser un número mayor o igual a 0.');
  });
  if (!n.codigo) n.codigo = folio_('folioPrd', 'PRD-');
  else if (leer_('productos', true).some(function (p) { return String(p.id) !== String(n.id) && p.codigo.toLowerCase() === n.codigo.toLowerCase(); })) {
    throw new Error('Ya existe un producto con el código «' + n.codigo + '».');
  }
}

/** Existencias por ID de producto (suma de movimientos). */
function stock_(enBloqueo) {
  const o = {};
  leer_('movimientos', enBloqueo).forEach(function (m) { o[m.productoId] = (o[m.productoId] || 0) + m.cantidad; });
  return o;
}

/* ---------- funciones que llama la página (google.script.run) ---------- */

function inv_cargar() {
  let prods = leer_('productos');
  if (prods.some(function (p) { return !p.codigo; })) { // productos dados de alta desde la calculadora: se les asigna código
    conBloqueo_(function () {
      leer_('productos', true).forEach(function (p) { if (!p.codigo) guardarEnt_('productos', { id: p.id }); });
    });
    prods = leer_('productos');
  }
  const st = stock_();
  prods.forEach(function (p) { p.existencia = r4_(st[p.id] || 0); });
  return { usuario: usuario_(), productos: prods, materiales: leerMateriales_() };
}

function inv_guardarProducto(p) {
  return conBloqueo_(function () {
    const sv = guardarEnt_('productos', p);
    sv.existencia = r4_(stock_(true)[sv.id] || 0);
    return sv;
  });
}

function inv_eliminarProducto(id) {
  return conBloqueo_(function () { return invEliminarProducto_(id); });
}

/** Elimina un producto si nada depende de él (se llama con el bloqueo tomado). */
function invEliminarProducto_(id) {
  const usos = function (l) { return (l || []).some(function (x) { return String(x.prod) === String(id) || String(x.productoId) === String(id); }); };
  if (leer_('movimientos', true).some(function (m) { return String(m.productoId) === String(id); })) {
    throw new Error('Este producto tiene movimientos de inventario. En lugar de eliminarlo, desactívalo.');
  }
  if (leer_('articulos', true).some(function (a) { return String(a.productoId) === String(id); })) {
    throw new Error('Este producto está ligado a artículos de compra. Quita ese enlace antes de eliminarlo, o desactívalo.');
  }
  if (leer_('ventas', true).some(function (v) { return usos(v.lineas); })) {
    throw new Error('Este producto aparece en ventas registradas. En lugar de eliminarlo, desactívalo.');
  }
  return eliminarEnt_('productos', id);
}

function inv_movimientos(limite) {
  return leer_('movimientos').sort(function (a, b) { return (b.id || 0) - (a.id || 0); }).slice(0, Number(limite) || 500);
}

/** Entrada, salida o ajuste hecho a mano (producción, merma, inventario inicial…). */
function inv_registrarMovimiento(m) {
  return conBloqueo_(function () {
    const pr = leer_('productos', true).find(function (p) { return String(p.id) === String(m.productoId); });
    if (!pr) throw new Error('Elige un producto.');
    if (pr.tipo === 'Servicio') throw new Error('Los servicios no llevan existencias.');
    if (['Entrada', 'Salida', 'Ajuste'].indexOf(m.tipo) < 0) throw new Error('Elige el tipo de movimiento.');
    const cant = Number(m.cantidad);
    if (!isFinite(cant) || cant === 0) throw new Error('Captura una cantidad distinta de 0.');
    if (m.tipo !== 'Ajuste' && cant < 0) throw new Error('En entradas y salidas captura la cantidad en positivo.');
    movAgregar_({ producto: pr, tipo: m.tipo, cantidad: cant, motivo: String(m.motivo || 'Otro'), refTipo: 'manual',
      refFolio: String(m.refFolio || ''), notas: String(m.notas || ''), fecha: m.fecha || hoy_() });
    return { existencia: r4_(stock_(true)[pr.id] || 0) };
  });
}

function inv_eliminarMovimiento(id) {
  return conBloqueo_(function () {
    const m = leer_('movimientos', true).find(function (x) { return String(x.id) === String(id); });
    if (!m) return true;
    if (m.refTipo !== 'manual') throw new Error('Este movimiento viene de ' + (m.refFolio || 'otro documento') + '. Para quitarlo, modifica o elimina ese documento.');
    eliminarEnt_('movimientos', id);
    return true;
  });
}

/* ---------- movimientos (los usan también Compras y Ventas) ---------- */

/** Agrega un movimiento. tipo: Entrada (+), Salida (−) o Ajuste (con signo). Llamar con el bloqueo tomado. */
function movAgregar_(o) {
  const c = Number(o.cantidad) || 0;
  const cantidad = o.tipo === 'Ajuste' ? c : (o.tipo === 'Salida' ? -Math.abs(c) : Math.abs(c));
  return guardarEnt_('movimientos', {
    fecha: o.fecha || hoy_(), productoId: o.producto.id, codigo: o.producto.codigo, producto: o.producto.nombre, tipo: o.tipo,
    cantidad: r4_(cantidad), motivo: o.motivo || '', refTipo: o.refTipo || '', refId: o.refId || '', refFolio: o.refFolio || '',
    notas: o.notas || '', creo: usuario_()
  });
}

/** Quita los movimientos que generó un documento (compra o venta). Llamar con el bloqueo tomado. */
function movQuitarRef_(refTipo, refId) {
  const E = ent_('movimientos'), sh = hoja_('movimientos'), n = sh.getLastRow();
  if (n < 2) return;
  const iT = colIdx_(E, 'refTipo'), iI = colIdx_(E, 'refId');
  const v = sh.getRange(2, 1, n - 1, E.cols.length).getValues();
  for (let i = v.length - 1; i >= 0; i--) {
    if (String(v[i][iT - 1]) === String(refTipo) && String(v[i][iI - 1]) === String(refId)) sh.deleteRow(i + 2);
  }
}
