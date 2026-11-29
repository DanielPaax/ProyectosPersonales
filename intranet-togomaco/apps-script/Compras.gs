/**
 * Compras.gs · módulo Compras de la intranet TOGOMA-CO.
 *
 * Catálogos:  Proveedores y ArticulosCompra (artículo + variante + presentación de cada proveedor, con su costo).
 * Documentos: Compras (una fila por compra; las líneas van en la columna «Datos», oculta) y ComprasDet
 *             (una fila por línea comprada, para filtrar y hacer tablas dinámicas; se regenera sola).
 *
 * Una compra marcada como recibida suma al inventario los artículos que estén ligados a un producto de
 * Inventario (cantidad de presentaciones × contenido de la presentación). Cada compra actualiza el último
 * costo del artículo.
 */

const COM_ENC_DET = ['Folio', 'Fecha', 'Proveedor', 'Artículo', 'Variante', 'Presentación', 'Unidad', 'Cantidad',
  'Costo por presentación', 'IVA %', 'Importe', 'ID compra'];

/** Valida y completa un artículo de compra antes de guardarlo (se ejecuta dentro del bloqueo). */
function articuloAntes_(n, a) {
  n.articulo = String(n.articulo || '').trim();
  n.variante = String(n.variante || '').trim();
  n.unidad = String(n.unidad || '').trim();
  if (!n.articulo) throw new Error('Falta el nombre del artículo.');
  if (!(Number(n.presentacion) > 0)) throw new Error('La presentación debe ser mayor que 0.');
  if (!n.unidad) throw new Error('Falta la unidad.');
  if (n.costo === '' || n.costo == null) n.costo = 0;
  if (!isFinite(Number(n.costo)) || Number(n.costo) < 0) throw new Error('El costo debe ser un número mayor o igual a 0.');
  if (n.iva === '' || n.iva == null) n.iva = 16;
  const prov = leer_('proveedores', true).find(function (p) { return String(p.id) === String(n.proveedorId); });
  if (!prov) throw new Error('Elige un proveedor.');
  n.proveedor = prov.nombre;
  n.costoUnidad = r4_(Number(n.costo) / Number(n.presentacion));
  const igual = function (x, y) { return String(x || '').toLowerCase() === String(y || '').toLowerCase(); };
  if (leer_('articulos', true).some(function (x) {
    return String(x.id) !== String(n.id) && String(x.proveedorId) === String(n.proveedorId) && igual(x.articulo, n.articulo) &&
      igual(x.variante, n.variante) && Number(x.presentacion) === Number(n.presentacion) && igual(x.unidad, n.unidad);
  })) throw new Error('Ese proveedor ya tiene registrado «' + n.articulo + (n.variante ? ' · ' + n.variante : '') + '» con esa presentación.');
}

/* ---------- funciones que llama la página (google.script.run) ---------- */

function com_cargar() {
  const compras = leer_('compras').sort(function (a, b) { return (b.fecha < a.fecha ? -1 : b.fecha > a.fecha ? 1 : (b.id || 0) - (a.id || 0)); });
  const productos = leer_('productos').map(function (p) { return { id: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, tipo: p.tipo, activo: p.activo }; });
  return { usuario: usuario_(), proveedores: leer_('proveedores'), articulos: leer_('articulos'), compras: compras, productos: productos };
}

function com_guardarProveedor(p) {
  return conBloqueo_(function () {
    const sv = guardarEnt_('proveedores', p);
    leer_('articulos', true).forEach(function (a) { // el nombre del proveedor se copia en cada artículo
      if (String(a.proveedorId) === String(sv.id) && a.proveedor !== sv.nombre) guardarEnt_('articulos', { id: a.id });
    });
    return sv;
  });
}

function com_eliminarProveedor(id) {
  return conBloqueo_(function () {
    if (leer_('articulos', true).some(function (a) { return String(a.proveedorId) === String(id); })) {
      throw new Error('Este proveedor tiene artículos registrados. En lugar de eliminarlo, desactívalo.');
    }
    if (leer_('compras', true).some(function (c) { return String(c.proveedorId) === String(id); })) {
      throw new Error('Este proveedor tiene compras registradas. En lugar de eliminarlo, desactívalo.');
    }
    return eliminarEnt_('proveedores', id);
  });
}

function com_guardarArticulo(a) {
  return conBloqueo_(function () { return guardarEnt_('articulos', a); });
}

function com_eliminarArticulo(id) {
  return conBloqueo_(function () {
    const usado = leer_('compras', true).some(function (c) {
      return (c.lineas || []).some(function (l) { return String(l.art) === String(id); });
    });
    if (usado) throw new Error('Este artículo aparece en compras registradas. En lugar de eliminarlo, desactívalo.');
    return eliminarEnt_('articulos', id);
  });
}

/** Crea o actualiza una compra. Los totales se calculan aquí a partir de las líneas. */
function com_guardarCompra(c) {
  if (!c || !Array.isArray(c.lineas) || !c.lineas.length) throw new Error('Agrega al menos un artículo a la compra.');
  return conBloqueo_(function () {
    const arts = leer_('articulos', true), prods = leer_('productos', true);
    const prov = leer_('proveedores', true).find(function (p) { return String(p.id) === String(c.proveedorId); });
    if (!prov) throw new Error('Elige un proveedor.');
    const lineas = c.lineas.map(function (l) {
      const a = arts.find(function (x) { return String(x.id) === String(l.art); });
      if (!a) throw new Error('Una de las líneas tiene un artículo que ya no existe.');
      const cant = Number(l.cant), costo = Number(l.costo);
      const iva = l.iva === '' || l.iva == null ? (Number(a.iva) || 0) : Number(l.iva);
      if (!(cant > 0)) throw new Error('La cantidad de «' + a.articulo + '» debe ser mayor que 0.');
      if (!(costo >= 0) || !isFinite(costo)) throw new Error('El costo de «' + a.articulo + '» no es válido.');
      if (!(iva >= 0) || !isFinite(iva)) throw new Error('El IVA de «' + a.articulo + '» no es válido.');
      return { art: a.id, articulo: a.articulo, variante: a.variante, presentacion: a.presentacion, unidad: a.unidad,
        cant: cant, costo: costo, iva: iva, importe: r2_(cant * costo), productoId: a.productoId || '' };
    });
    const subtotal = r2_(lineas.reduce(function (s, l) { return s + l.importe; }, 0));
    const iva = r2_(lineas.reduce(function (s, l) { return s + l.importe * l.iva / 100; }, 0));
    const ex = c.id ? leer_('compras', true).find(function (x) { return String(x.id) === String(c.id); }) : null;
    const sv = guardarEnt_('compras', {
      id: ex ? ex.id : undefined, folio: ex ? ex.folio : folio_('folioCom', 'COM-'), fecha: c.fecha || hoy_(),
      proveedor: prov.nombre, proveedorId: prov.id, factura: String(c.factura || ''), formaPago: String(c.formaPago || ''),
      estadoPago: c.estadoPago === 'Pagada' ? 'Pagada' : 'Pendiente', recibida: !!c.recibida, subtotal: subtotal, iva: iva,
      total: r2_(subtotal + iva), notas: String(c.notas || ''), creo: ex ? ex.creo : usuario_(), lineas: lineas
    });
    compraDet_(sv);
    compraMov_(sv, prods);
    lineas.forEach(function (l) { // último costo pagado por cada artículo
      const a = arts.find(function (x) { return String(x.id) === String(l.art); });
      if (a && Number(a.costo) !== l.costo) guardarEnt_('articulos', { id: a.id, costo: l.costo });
    });
    return sv;
  });
}

function com_eliminarCompra(id) {
  return conBloqueo_(function () {
    movQuitarRef_('compra', id);
    detReemplazar_('ComprasDet', COM_ENC_DET, id, []);
    return eliminarEnt_('compras', id);
  });
}

/* ---------- internas ---------- */

function compraDet_(sv) {
  const filas = (sv.lineas || []).map(function (l) {
    return [sv.folio, sv.fecha, sv.proveedor, l.articulo, l.variante, l.presentacion, l.unidad, l.cant, l.costo, l.iva, l.importe, sv.id];
  });
  detReemplazar_('ComprasDet', COM_ENC_DET, sv.id, filas);
}

/** Entradas de inventario de una compra recibida (se rehacen en cada guardado). */
function compraMov_(sv, prods) {
  movQuitarRef_('compra', sv.id);
  if (!sv.recibida) return;
  (sv.lineas || []).forEach(function (l) {
    const pr = l.productoId && prods.find(function (p) { return String(p.id) === String(l.productoId); });
    if (!pr || pr.tipo === 'Servicio') return;
    movAgregar_({ producto: pr, tipo: 'Entrada', cantidad: l.cant * (Number(l.presentacion) || 1), motivo: 'Compra',
      refTipo: 'compra', refId: sv.id, refFolio: sv.folio, fecha: sv.fecha, notas: l.articulo + (l.variante ? ' · ' + l.variante : '') });
  });
}
