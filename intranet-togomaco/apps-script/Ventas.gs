/**
 * Ventas.gs · módulo Ventas de la intranet TOGOMA-CO.
 *
 * Cada venta se arma con productos del catálogo de Inventario y con un cliente del catálogo de Clientes
 * (el mismo que usa la Calculadora). Los precios se capturan sin IVA; el IVA se suma al total.
 *
 * Hojas: Ventas (una fila por venta; las líneas van en la columna «Datos», oculta) y VentasDet (una fila por
 * línea vendida, se regenera sola). Una venta que no está cancelada descuenta de las existencias los productos
 * que llevan inventario (todos menos los servicios).
 */

const VEN_ESTADOS = ['Pendiente', 'Pagada', 'Cancelada'];
const VEN_ENC_DET = ['Folio', 'Fecha', 'Cliente', 'Código', 'Producto', 'Cantidad', 'Unidad', 'Precio unitario', 'Descuento %',
  'Importe', 'Estado', 'ID venta'];

/* ---------- funciones que llama la página (google.script.run) ---------- */

function ven_cargar() {
  const st = stock_();
  const productos = leer_('productos').map(function (p) { p.existencia = r4_(st[p.id] || 0); return p; });
  const ventas = leer_('ventas').sort(function (a, b) { return (b.fecha < a.fecha ? -1 : b.fecha > a.fecha ? 1 : (b.id || 0) - (a.id || 0)); });
  const cotizaciones = leerCotizaciones_().sort(function (a, b) { return (b.id || 0) - (a.id || 0); })
    .map(function (q) { return { folio: q.folio, cliente: q.cliente, total: q.total, estado: q.estado }; });
  return { usuario: usuario_(), clientes: leerClientes_(), productos: productos, ventas: ventas, cotizaciones: cotizaciones };
}

/** Crea o actualiza una venta. Los importes y totales se calculan aquí a partir de las líneas. */
function ven_guardarVenta(v) {
  if (!v || !Array.isArray(v.lineas) || !v.lineas.length) throw new Error('Agrega al menos un producto a la venta.');
  const estado = VEN_ESTADOS.indexOf(v.estado) >= 0 ? v.estado : 'Pendiente';
  return conBloqueo_(function () {
    const prods = leer_('productos', true);
    const lineas = v.lineas.map(function (l) {
      const p = prods.find(function (x) { return String(x.id) === String(l.prod); });
      if (!p) throw new Error('Una de las líneas tiene un producto que ya no existe.');
      const cant = Number(l.cant), precio = Number(l.precio), desc = Number(l.desc) || 0;
      if (!(cant > 0)) throw new Error('La cantidad de «' + p.nombre + '» debe ser mayor que 0.');
      if (!(precio >= 0) || !isFinite(precio)) throw new Error('El precio de «' + p.nombre + '» no es válido.');
      if (!(desc >= 0 && desc <= 100)) throw new Error('El descuento de «' + p.nombre + '» debe estar entre 0 y 100.');
      return { prod: p.id, codigo: p.codigo, nombre: p.nombre, unidad: p.unidad, tipo: p.tipo, cant: cant, precio: precio, desc: desc,
        importe: r2_(cant * precio * (1 - desc / 100)) };
    });
    const ivaPct = v.ivaPct === '' || v.ivaPct == null ? 16 : Number(v.ivaPct);
    if (!(ivaPct >= 0) || !isFinite(ivaPct)) throw new Error('El IVA no es válido.');
    const subtotal = r2_(lineas.reduce(function (s, l) { return s + l.importe; }, 0)), iva = r2_(subtotal * ivaPct / 100);
    const ex = v.id ? leer_('ventas', true).find(function (x) { return String(x.id) === String(v.id); }) : null;
    const sv = guardarEnt_('ventas', {
      id: ex ? ex.id : undefined, folio: ex ? ex.folio : folio_('folioVen', 'VTA-'), fecha: v.fecha || hoy_(),
      cliente: String(v.cliente || 'Público en general'), clienteId: v.clienteId || '', cotizacion: String(v.cotizacion || ''),
      formaPago: String(v.formaPago || ''), estado: estado, subtotal: subtotal, ivaPct: ivaPct, iva: iva, total: r2_(subtotal + iva),
      notas: String(v.notas || ''), creo: ex ? ex.creo : usuario_(), lineas: lineas
    });
    ventaDet_(sv);
    ventaMov_(sv, prods);
    return sv;
  });
}

function ven_estado(id, estado) {
  if (VEN_ESTADOS.indexOf(estado) < 0) throw new Error('Estado no válido');
  return conBloqueo_(function () {
    const prods = leer_('productos', true);
    if (!leer_('ventas', true).some(function (x) { return String(x.id) === String(id); })) throw new Error('La venta ya no existe.');
    const sv = guardarEnt_('ventas', { id: id, estado: estado });
    ventaDet_(sv);
    ventaMov_(sv, prods);
    return sv;
  });
}

function ven_eliminarVenta(id) {
  return conBloqueo_(function () {
    movQuitarRef_('venta', id);
    detReemplazar_('VentasDet', VEN_ENC_DET, id, []);
    return eliminarEnt_('ventas', id);
  });
}

/* ---------- internas ---------- */

function ventaDet_(sv) {
  const filas = (sv.lineas || []).map(function (l) {
    return [sv.folio, sv.fecha, sv.cliente, l.codigo, l.nombre, l.cant, l.unidad, l.precio, l.desc, l.importe, sv.estado, sv.id];
  });
  detReemplazar_('VentasDet', VEN_ENC_DET, sv.id, filas);
}

/** Salidas de inventario de una venta (se rehacen en cada guardado; una venta cancelada no descuenta). */
function ventaMov_(sv, prods) {
  movQuitarRef_('venta', sv.id);
  if (sv.estado === 'Cancelada') return;
  (sv.lineas || []).forEach(function (l) {
    const pr = prods.find(function (p) { return String(p.id) === String(l.prod); });
    if (!pr || pr.tipo === 'Servicio') return;
    movAgregar_({ producto: pr, tipo: 'Salida', cantidad: l.cant, motivo: 'Venta', refTipo: 'venta', refId: sv.id,
      refFolio: sv.folio, fecha: sv.fecha, notas: sv.cliente });
  });
}
