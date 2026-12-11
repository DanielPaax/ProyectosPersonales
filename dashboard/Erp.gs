/**
 * ERP (Clientes, cotizaciones, ODP, produccion, compras, inventario, facturacion)
 * ---------------------------------------------------------------------------
 * Vive en el MISMO archivo que el Dashboard: sus hojas llevan el prefijo ERP_
 * (ERP_Clientes, ERP_Cotizaciones, ERP_ODP...). Todo el codigo va dentro de `ERP`
 * para no chocar con los nombres del Dashboard. Entrada unica: erpApi() al final.
 *
 * FLUJO
 *   CRM:        Cliente > Cotizacion > (Aprobar) > ODP
 *   Produccion: ODP > produccion por maquina (escribe en BASE) y consumo de material (kardex PEPS)
 *               + costos (MO, instalacion, maquila...) > costo, utilidad y merma de la ODP
 *   Ventas:     Factura emitida (ligada a ODP) > cuentas por cobrar > cobros
 *   Compras:    Factura recibida > inventario / maquila a ODP / gasto > cuentas por pagar > pagos
 *   Almacen:    Conteo fisico > ajuste de inventario
 *
 * ALIMENTA AL DASHBOARD: cada ODP mantiene su renglon en VENTAS (ventaSync_) y cada registro de
 * produccion escribe un renglon en BASE (con la ODP en la columna ORDEN). El Dashboard y Direccion
 * leen esas dos hojas como siempre.
 */
var ERP = (function () {

/**
 * ERP IMPRENTA — Google Apps Script
 * --------------------------------------------------------------
 * Las hojas del Google Sheet son la base de datos; la app web son las pantallas.
 *
 * FLUJO
 *   CRM:        Cliente → Cotización → (Aprobar) → ODP
 *   Producción: ODP → Consumo de material (PEPS, descuenta inventario) + Costos (MO, instalación, maquila…)
 *               → Costo, utilidad y merma (m² usados vs m² vendidos) se recalculan solos
 *   Ventas:     Factura emitida (ligada a ODP) → Cuentas por cobrar → Cobros
 *   Compras:    Factura recibida (SAT) → Inventario (capas PEPS) / Maquila a ODP / Gasto → Cuentas por pagar → Pagos
 *   Almacén:    Conteo físico → Ajuste de inventario
 *
 * Primera vez: ejecuta la función setup() desde el editor.
 */

// ID de la hoja de Google Sheets que funciona como base de datos

// ==================== ESQUEMA ====================
const SCHEMA = {
  Config:        ['Clave', 'Valor', 'Descripcion'],
  Acabados:      ['Nombre', 'Unidad', 'Costo', 'Incremento', 'Activo'],
  CorreosPend:   ['ID', 'Para', 'Asunto', 'Html', 'Texto', 'Creado'],
  OrdenesCompra: ['ID', 'Area', 'Cantidad', 'Unidad', 'Descripcion', 'Precio', 'SubtotalMXN', 'SubtotalUSD', 'FechaOC', 'MesOC', 'ReporteSemana', 'NumeroOrden', 'Proveedor', 'Cotizacion', 'Factura',
                  'Estatus', 'CondicionComercial', 'FechaFactura', 'TiempoEntrega', 'Clasificacion', 'Origen', 'ClasificadoPor', 'ClasificadoEn'],
  Usuarios:      ['Email', 'Nombre', 'Rol', 'Activo', 'PrefijoCot', 'TipoComision'],
  Clientes:      ['ID', 'Nombre', 'RFC', 'Contacto', 'Telefono', 'Email', 'Comercial', 'DiasCredito', 'FechaAlta', 'Notas',
                  'RazonSocial', 'Domicilio', 'Colonia', 'Ciudad', 'CP', 'Estado', 'Comisiona', 'Origen'],
  Proveedores:   ['ID', 'Nombre', 'RFC', 'Contacto', 'Telefono', 'Email', 'DiasCredito', 'Notas'],
  Materiales:    ['Clave', 'Descripcion', 'Tipo', 'Unidad', 'StockMinimo', 'Activo', 'CostoReferencia', 'Presentacion'],
  Capas:         ['ID', 'Clave', 'Fecha', 'Origen', 'CantInicial', 'CantRestante', 'CostoUnit'],
  Kardex:        ['ID', 'Fecha', 'Clave', 'Tipo', 'Cantidad', 'CostoUnit', 'Importe', 'Referencia', 'ODP', 'Usuario', 'Notas'],
  Compras:       ['ID', 'Fecha', 'ProveedorID', 'Proveedor', 'FolioSAT', 'Tipo', 'ODP', 'Subtotal', 'IVA', 'Total', 'Vencimiento', 'Pagado', 'Saldo', 'Estatus', 'Usuario', 'Notas', 'Retenciones'],
  CompraDetalle: ['CompraID', 'Clave', 'Cantidad', 'CostoUnit', 'Importe'],
  Pagos:         ['ID', 'Fecha', 'CompraID', 'Monto', 'Referencia', 'Usuario'],
  Cotizaciones:  ['Folio', 'Fecha', 'ClienteID', 'Cliente', 'Comercial', 'Descripcion', 'M2', 'Subtotal', 'IVA', 'Total', 'Estatus', 'ODP', 'ProximoSeguimiento', 'Notas',
                  'Proyecto', 'RazonSocial', 'Terminados', 'Descuento', 'TipoProyecto', 'AgenteVentas', 'DescuentoPct', 'Indicaciones', 'NegociacionID'],
  CotDetalle:    ['Folio', 'Linea', 'Descripcion', 'Ancho', 'Alto', 'Cantidad', 'M2', 'PrecioM2', 'PrecioUnit', 'Importe', 'Unidad',
                  'Impresion', 'TintaBlanca', 'Barniz', 'Acabado1', 'Param1', 'Acabado2', 'Param2', 'Acabado3', 'Param3', 'Detalle', 'CostoMaterial', 'CostoTinta', 'CostoAcabados', 'PrecioManual', 'MargenVenta'],
  Seguimiento:   ['ID', 'Fecha', 'ClienteID', 'Cliente', 'Cotizacion', 'Comercial', 'Tipo', 'Nota', 'ProximaAccion'],
  ODP:           ['Folio', 'Fecha', 'Cotizacion', 'ClienteID', 'Cliente', 'Comercial', 'Descripcion', 'M2Vendidos', 'PrecioVenta', 'FechaEntrega', 'Estatus',
                  'Facturado', 'CostoMaterial', 'CostoTinta', 'CostoMO', 'CostoMaquila', 'CostoOtros', 'CostoTotal', 'Utilidad', 'Margen',
                  'M2Usados', 'MermaM2', 'MermaPct', 'CostoMerma', 'Factura',
                  'Proyecto', 'HorarioEntrega', 'RecolectaCliente', 'DireccionEntrega', 'Domicilio', 'Colonia', 'Ciudad', 'CP', 'Estado',
                  'Telefono', 'Email', 'RecibeProduccion', 'TipoProyecto', 'AgenteVentas', 'CostoMatFijo', 'CostoMermaFijo', 'Origen', 'ODC', 'BaseIDs'],
  ODPDetalle:    ['ODP', 'Linea', 'Piezas', 'Ancho', 'Alto', 'M2', 'Material', 'Maquina', 'Archivo', 'Acabados'],
  ODPCostos:     ['ID', 'ODP', 'Fecha', 'Tipo', 'Concepto', 'Cantidad', 'CostoUnit', 'Importe', 'CompraID', 'Usuario'],
  Facturas:      ['ID', 'Fecha', 'FolioSAT', 'ClienteID', 'Cliente', 'Comercial', 'ODP', 'Subtotal', 'IVA', 'Total', 'Vencimiento', 'Cobrado', 'Saldo', 'Estatus', 'Notas'],
  Cobros:        ['ID', 'Fecha', 'FacturaID', 'Monto', 'Referencia', 'Usuario'],
  Conteos:       ['ID', 'Fecha', 'Clave', 'Sistema', 'Fisico', 'Diferencia', 'CostoUnit', 'ImporteDif', 'Aplicado', 'Usuario'],
  Negociaciones: ['ID', 'Nombre', 'Monto', 'Fecha', 'Hora', 'ClienteID', 'Cliente', 'ContactoCargo', 'ContactoNombre', 'ContactoTelefono', 'ContactoCorreo', 'ContactoCumple',
                  'ResponsableEmail', 'ResponsableNombre', 'Etapa', 'Cotizacion', 'ODP', 'MotivoPerdido', 'MotivoDetalle', 'PerdidoEn', 'EtapaDesde', 'CreadoPor', 'ActualizadoEn', 'Historial',
                  'FormaPago', 'EstatusPago', 'LiquidadoEn', 'Origen', 'OrigenRef'],
  NegComentarios: ['ID', 'Negociacion', 'Autor', 'AutorNombre', 'Fecha', 'Hora', 'Tipo', 'Texto', 'Menciones'],
  NegArchivos:   ['ID', 'Negociacion', 'ComentarioID', 'Tipo', 'Nombre', 'Mime', 'DriveID', 'Tamano', 'Usuario', 'UsuarioNombre', 'Fecha', 'Hora', 'Etapa'],
  NegChat:       ['ID', 'Negociacion', 'Autor', 'AutorNombre', 'Fecha', 'Hora', 'Ts', 'Texto', 'Tipo'],
  NegChatMiembros: ['ID', 'Negociacion', 'Email', 'Nombre', 'InvitadoPor', 'Fecha', 'Visto'],
  Notificaciones: ['ID', 'Fecha', 'Hora', 'Email', 'Titulo', 'Texto', 'Negociacion', 'Leida', 'Ref'],
  Comisiones:    ['Negociacion', 'Estado', 'Usuario', 'Pct', 'Base', 'Monto', 'Mes', 'PagadaEn', 'PagadaPor', 'Nota', 'ActualizadoEn'],
  Actividades:   ['ID', 'Titulo', 'Descripcion', 'Estado', 'Prioridad', 'ResponsableEmail', 'ResponsableNombre', 'Participantes', 'CreadoPor', 'CreadoNombre', 'Fecha', 'Hora', 'Inicio', 'Fin',
                  'Etiquetas', 'Checklist', 'RefTipo', 'RefID', 'RefTexto', 'TerminadaEn', 'ActualizadoEn', 'Historial'],
  ActComentarios: ['ID', 'Actividad', 'Autor', 'AutorNombre', 'Fecha', 'Hora', 'Tipo', 'Texto', 'Menciones'],
  ActArchivos:   ['ID', 'Actividad', 'ComentarioID', 'Nombre', 'Mime', 'DriveID', 'Tamano', 'Usuario', 'UsuarioNombre', 'Fecha', 'Hora'],
};

// Permisos por rol
const ROLES_ERP = {
  ADMIN:      ['*'],
  DIRECCION:  ['dash', 'fin', 'reportes', 'crm_ver', 'odp_ver', 'inv_ver', 'cxc_ver', 'cxp_ver', 'neg_ver', 'act', 'act_ver', 'com_ver'],
  COMERCIAL:  ['dash', 'crm', 'odp_ver', 'cxc_ver', 'neg', 'neg_ver', 'act', 'act_ver', 'com_ver'],
  PRODUCCION: ['dash', 'crm_ver', 'odp', 'odp_ver', 'consumo', 'inv_ver', 'prod', 'neg', 'neg_ver', 'act', 'act_ver', 'com_ver'],
  CONSULTA:   ['dash', 'crm_ver', 'odp_ver', 'neg_ver', 'act', 'act_ver', 'com_ver'],
  ALMACEN:    ['dash', 'crm_ver', 'odp_ver', 'inv', 'inv_ver', 'compras', 'consumo', 'conteo', 'neg_ver', 'act', 'act_ver', 'com_ver'],
  DISENO:     ['dash', 'crm', 'crm_ver', 'odp_ver', 'cxc_ver', 'neg', 'neg_ver', 'act', 'act_ver', 'com_ver'],   // pre-prensa: todo lo de un comercial (crea y edita cotizaciones y clientes) pero ve las de todos, para preparar los archivos
  FINANZAS:   ['dash', 'fin', 'reportes', 'compras', 'cxp', 'cxp_ver', 'cxc', 'cxc_ver', 'facturas', 'odp_ver', 'inv_ver', 'crm_ver', 'neg_ver', 'act', 'act_ver', 'com_ver'],
};

const TIPOS_MATERIAL = ['Sustrato', 'Tinta', 'Consumible'];
const UNIDADES = ['m2', 'ml', 'pza', 'lt', 'kg', 'rollo', 'hoja'];
const TIPOS_COSTO = ['Mano de obra', 'Instalación', 'Tinta/consumible', 'Maquila', 'Otro'];
const EST_COT = ['Borrador', 'Enviada', 'Negociación', 'Aprobada', 'Rechazada'];
const EST_ODP = ['Abierta', 'En producción', 'Terminada', 'Facturada', 'Cerrada', 'Cancelada'];
const TIPOS_COMPRA = ['Inventario', 'Maquila ODP', 'Gasto'];
const TIPOS_SEG = ['Llamada', 'WhatsApp', 'Correo', 'Visita', 'Reunión', 'Otro'];
const FIN_FIELDS = ['CostoMaterial', 'CostoTinta', 'CostoMO', 'CostoMaquila', 'CostoOtros', 'CostoTotal', 'Utilidad', 'Margen', 'CostoMerma'];

const TERMINOS_DEF = 'Cotización válida por 7 días, a partir de entregada para ser procesada se deberá recibir la confirmación de esta mediante orden de compra. Una vez autorizada la cotización, cualquier cancelación o devolución fuera de garantía generará un cargo del 20% del total aquí expresado.';
const CONFIG_DEFAULTS = [
  ['EMPRESA', 'Mi Imprenta', 'Nombre que aparece en la app'],
  ['IVA', '0.16', 'Tasa de IVA (0.16 = 16%)'],
  ['PREFIJO_ODP', '', 'Prefijo del consecutivo de producción (vacío = solo número)'],
  ['CONSEC_ODP', '1', 'Siguiente número de ODP: pon aquí el que sigue de tu consecutivo actual'],
  ['DIGITOS_ODP', '4', 'Dígitos del número de ODP (4 → ODP-0001)'],
  ['PREFIJO_COT', 'COT-', 'Prefijo de cotizaciones'],
  ['CONSEC_COT', '1', 'Siguiente número de cotización'],
  ['MERMA_ALERTA', '0.10', 'Merma a partir de la cual se marca en rojo (0.10 = 10%)'],
  ['NEG_SUPERVISORES', 'maria.portillo@bfprint.com.mx', 'Correos (separados por coma) que ven, editan y mueven TODAS las negociaciones, incluidas las históricas'],
  ['COT_MARGEN', '0.40', 'Margen sobre el PRECIO de cotización: precio = costo ÷ (1 − margen); 0.40 = costo ÷ 0.60'],
  ['COT_TINTA_GF', '3.25', 'Costo de tinta por m² en Gran Formato'],
  ['COT_TINTA_HD', '15.35', 'Costo de tinta por m² en HD'],
  ['COT_TINTA_UV', '25.35', 'Costo de tinta por m² en UV'],
  ['COT_OJILLO', '2', 'Costo por ojillo'],
  ['COT_BASTILLA_CM', '5', 'Bastilla por defecto (cm por lado) si no se captura'],
  ['COT_BOLSA_SELLADO_CM', '5', 'Sellado/bastilla de la bolsa (cm): cada lado suma 2 × bolsa + sellado'],
  ['COT_MULT_SOBRE', 'TINTA', 'Los multiplicadores de UV (tinta blanca x2, barniz x2, ambos x3) se aplican a: TINTA o TOTAL'],
  ['MARGEN_MINIMO', '0.30', 'Margen por debajo del cual se marca en rojo (0.30 = 30%)'],
  ['COMERCIAL_VE_COSTOS', 'NO', 'SI = los comerciales ven costo y utilidad de sus ODP'],
  ['COT_TERMINOS', TERMINOS_DEF, 'Términos y condiciones que salen en el PDF de la cotización'],
  ['COT_BANCO', 'BBVA BANCOMER', 'Banco para depósito (PDF de cotización)'],
  ['COT_CLABE', '0123 2000 1102 1322 55', 'CLABE para transferencia (PDF de cotización)'],
  ['COT_CUENTA', '0110213225', 'Número de cuenta (PDF de cotización)'],
  ['DIAS_CREDITO_PROV', '30', 'Días de crédito para proveedores nuevos que se dan de alta desde un XML'],
  ['RECIBE_PRODUCCION', 'ERNESTO RUIZ / CÉSAR MÁRQUEZ', 'Quién recibe en producción (sale en la ODP)'],
  ['COM_ADMIN', 'daniel.torres@bfprint.com.mx', 'Correo(s) de la administración de comisiones: definen si un cliente comisiona, marcan comisiones como PAGADAS y reciben el aviso de clientes nuevos'],
  ['COM_VENDEDOR', '5', 'Comisión de vendedores (% sobre el monto antes de impuestos)'],
  ['COM_ADMINISTRATIVO', '3.3', 'Comisión de administrativos (% sobre el monto antes de impuestos)'],
  ['COM_GERENCIA', '4', 'Comisión de la gerencia general (% sobre el monto antes de impuestos)'],
  ['COM_DIA_PAGO', '15', 'Día del mes en que se pagan las comisiones liquidadas el mes anterior'],
  ['NEG_DISENADORES', 'mario.nepomuceno@bfprint.com.mx,andrea.lozano@bfprint.com.mx', 'Correos (separados por coma) que reciben aviso cuando se sube un archivo de diseño a una negociación'],
];
const SCHEMA_VER = '17';









/** Crea hojas faltantes y agrega columnas nuevas del esquema (no borra nada). */
function fixSheets_(ss) {
  Object.keys(SCHEMA).forEach(function (name) {
    let s = ss.getSheetByName(PREF + name);
    if (!s) { try { s = ss.insertSheet(PREF + name); } catch (e) { s = ss.getSheetByName(PREF + name); if (!s) throw e; } }
    const want = SCHEMA[name];
    const lc = s.getLastColumn();
    const have = lc ? s.getRange(1, 1, 1, lc).getValues()[0].map(str_) : [];
    if (have.filter(String).length === 0) {
      s.getRange(1, 1, 1, want.length).setValues([want]);
    } else {
      const missing = want.filter(function (h) { return have.indexOf(h) < 0; });
      if (missing.length) s.getRange(1, lc + 1, 1, missing.length).setValues([missing]);
    }
    const n = Math.max(s.getLastColumn(), want.length);
    s.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#1e293b').setFontColor('#ffffff');
    s.setFrozenRows(1);
  });
  cacheBump_();   // el esquema pudo cambiar columnas: todas las hojas se vuelven a leer
}



// ==================== API ====================
const ACTIONS = {
  version: function () { return { hash: _hashUi_(), url: _urlPublica_() }; },
  arranque: function (u) {   // lo que la pantalla pedia en 3 llamadas (init, lookups, catalogos) llega en UNA
    const out = { init: a_init(u), lookups: a_lookups(u), lecturas: Object.keys(LECTURAS) };
    try { out.cat = a_catalogosProd(u); } catch (e) { out.cat = {}; }
    return out;
  },
  init: a_init, lookups: a_lookups, dashboard: a_dashboard,
  clientes: a_clientes, saveCliente: a_saveCliente,
  proveedores: a_proveedores, saveProveedor: a_saveProveedor,
  materiales: a_materiales, saveMaterial: a_saveMaterial, kardex: a_kardex,
  conteos: a_conteos, conteo: a_conteo,
  compras: a_compras, compraDetalle: a_compraDetalle, saveCompra: a_saveCompra, cancelarCompra: a_cancelarCompra, registrarPago: a_registrarPago,
  cotizaciones: a_cotizaciones, cotDetalle: a_cotDetalle, saveCot: a_saveCot, tarifas: a_tarifas, saveTarifa: a_saveTarifa, usoTarifa: a_usoTarifa, deleteTarifa: a_deleteTarifa, cotCalcular: a_cotCalcular, aprobarCot: a_aprobarCot, pdfCot: a_pdfCot, pdfODP: a_pdfODP,
  seguimiento: a_seguimiento, saveSeg: a_saveSeg,
  odps: a_odps, odpDetalle: a_odpDetalle, saveODP: a_saveODP, consumir: a_consumir, devolver: a_devolver,
  agregarCosto: a_agregarCosto, anularCosto: a_anularCosto,
  facturas: a_facturas, facturaDetalle: a_facturaDetalle, saveFactura: a_saveFactura, cancelarFactura: a_cancelarFactura, registrarCobro: a_registrarCobro,
  reporteVentas: a_reporteVentas, catalogosProd: a_catalogosProd, produccionODP: a_produccionODP, registrarProduccion: a_registrarProduccion,
  negociaciones: a_negociaciones, negDetalle: a_negDetalle, saveNeg: a_saveNeg, moveNeg: a_moveNeg, perdidoNeg: a_perdidoNeg, negLigarCot: a_negLigarCot,
  negComentar: a_negComentar, negSubir: a_negSubir, negSubirInicio: a_negSubirInicio, negSubirParte: a_negSubirParte, negArchivo: a_negArchivo, odpsLibres: a_odpsLibres, negLigarODP: a_negLigarODP, odpLigarCot: a_odpLigarCot, negEliminarArchivo: a_negEliminarArchivo, negChat: a_negChat, negChatEnviar: a_negChatEnviar, negChatInvitar: a_negChatInvitar, negChatQuitar: a_negChatQuitar,
  armadoMateriales: a_armadoMateriales, armadoCosto: a_armadoCosto,
  savePagoNeg: a_savePagoNeg, negSubirPago: a_negSubirPago, comisiones: a_comisiones, comMover: a_comMover, comCliente: a_comCliente,
  actividades: a_actividades, actDetalle: a_actDetalle, saveAct: a_saveAct, moveAct: a_moveAct, actChecklist: a_actChecklist, delAct: a_delAct,
  actComentar: a_actComentar, actSubir: a_actSubir, actArchivo: a_actArchivo, notifs: a_notifs, notifLeer: a_notifLeer,
  ordenesCompra: a_ordenesCompra, saveOC: a_saveOC, clasificarOC: a_clasificarOC, acabados: a_acabados, saveAcabado: a_saveAcabado, usuarios: a_usuarios, saveUsuario: a_saveUsuario, config: a_config, saveConfig: a_saveConfig,
};



// ==================== UTILIDADES ====================
function tz_() { return Session.getScriptTimeZone() || 'America/Mexico_City'; }
function fmtDate_(d) { return Utilities.formatDate(d, tz_(), 'yyyy-MM-dd'); }
function hoy_() { return fmtDate_(new Date()); }
function toDate_(s) { const m = String(s == null ? '' : s).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
function addDays_(s, n) { const d = toDate_(s) || new Date(); d.setDate(d.getDate() + (Number(n) || 0)); return fmtDate_(d); }
function diffDays_(a, b) { const x = toDate_(a), y = toDate_(b); return x && y ? Math.round((y - x) / 86400000) : 0; }
function num_(v) { if (typeof v === 'number') return isFinite(v) ? v : 0; const n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
function r2_(n) { return Math.round(n * 100) / 100; }
function r4_(n) { return Math.round(n * 10000) / 10000; }
function r6_(n) { return Math.round(n * 1e6) / 1e6; }
function str_(v) { return v == null ? '' : String(v).trim(); }
function req_(v, label) { if (str_(v) === '') throw new Error('Falta: ' + label); return str_(v); }
function inList_(v, list, label) { v = str_(v); if (list.indexOf(v) < 0) throw new Error(label + ' inválido: ' + v); return v; }
function fecha_(s, label) { s = str_(s) || hoy_(); if (!toDate_(s)) throw new Error('Fecha inválida en ' + label + ' (usa AAAA-MM-DD)'); return s; }
function fechaOpc_(s, label) { return str_(s) ? fecha_(s, label) : ''; }
function sum_(rows, k) { return rows.reduce(function (s, r) { return s + num_(r[k]); }, 0); }
function ivaRate_() { return num_(cfg_('IVA', '0.16')); }
function inRange_(d, a, b) { return !!d && d >= a && d <= b; }

// ==================== CAPA DE DATOS ====================
let _C = {}, _H = {};
function resetCache_() { _C = {}; _H = {}; _V = null; }
// (db_ / sh_ / hdr_ ahora usan las hojas ERP_* del archivo base)


function hdr_(n) {
  if (!_H[n]) { const s = sh_(n), lc = s.getLastColumn(); _H[n] = lc ? s.getRange(1, 1, 1, lc).getValues()[0].map(str_) : []; }
  return _H[n];
}
// ---- cache compartida de hojas (CacheService): cada hoja tiene una version; toda escritura la cambia, asi que nadie lee datos viejos de lo que
//      se escribe desde el ERP. Si alguien edita la hoja a mano, se ve en maximo CACHE_ERP_TTL segundos (o con el menu "Vaciar cache del ERP").
const CACHE_ERP_TTL = 150, CACHE_ERP_CHUNK = 24000, CACHE_ERP_MAXCH = 40;
let _V = null;
function verHojas_() {
  if (_V) return _V;
  const v = {};
  try {
    const nombres = Object.keys(SCHEMA), got = CacheService.getScriptCache().getAll(nombres.map(function (n) { return 'erpv_' + n; }));
    nombres.forEach(function (n) { v[n] = got['erpv_' + n] || '0'; });
  } catch (e) { /* sin cache: se lee directo de la hoja */ }
  _V = v; return v;
}
function cacheLee_(n) {
  try {
    const v = verHojas_()[n]; if (v === undefined) return null;
    const c = CacheService.getScriptCache(), base = 'erpc_' + n + '_' + v, meta = c.get(base + '_n');
    if (!meta) return null;
    const cnt = Number(meta), ks = []; for (let i = 0; i < cnt; i++) ks.push(base + '_' + i);
    const got = c.getAll(ks); let txt = '';
    for (let i = 0; i < cnt; i++) { if (got[ks[i]] == null) return null; txt += got[ks[i]]; }
    return JSON.parse(txt);
  } catch (e) { return null; }
}
function cacheEscribe_(n, rows) {
  try {
    const v = verHojas_()[n]; if (v === undefined) return;
    const txt = JSON.stringify(rows), base = 'erpc_' + n + '_' + v, o = {}; let i = 0, pos = 0;
    while (pos < txt.length) {
      let fin = Math.min(pos + CACHE_ERP_CHUNK, txt.length);
      if (fin < txt.length) { const cc = txt.charCodeAt(fin - 1); if (cc >= 0xD800 && cc <= 0xDBFF) fin++; }   // no partir un par sustituto (emoji)
      o[base + '_' + i++] = txt.substring(pos, fin); pos = fin;
      if (i > CACHE_ERP_MAXCH) return;   // hoja demasiado grande para la cache: se lee directo
    }
    o[base + '_n'] = String(i);
    CacheService.getScriptCache().putAll(o, CACHE_ERP_TTL);
  } catch (e) { /* nada */ }
}
/** Cambia la version de una hoja (o de todas): la siguiente lectura va a la hoja. Se llama DESPUES de cada escritura. */
function cacheBump_(n) {
  try {
    const o = {}, nv = String(Date.now()) + String(Math.floor(Math.random() * 1000));
    (n ? [n] : Object.keys(SCHEMA)).forEach(function (x) { o['erpv_' + x] = nv; if (_V) _V[x] = nv; });
    CacheService.getScriptCache().putAll(o, 21600);
  } catch (e) { /* nada */ }
}
function read_(n) {
  if (_C[n]) return _C[n];
  const hit = cacheLee_(n);
  if (hit) { _C[n] = hit; return hit; }
  const s = sh_(n), h = hdr_(n), lr = s.getLastRow(), out = [];
  if (lr > 1 && h.length) {
    const vals = s.getRange(2, 1, lr - 1, h.length).getValues();
    vals.forEach(function (r, i) {
      if (r.every(function (v) { return v === '' || v === null; })) return;
      const o = { _row: i + 2 };
      h.forEach(function (k, j) { if (!k) return; let v = r[j]; if (v instanceof Date) v = fmtDate_(v); o[k] = v == null ? '' : v; });
      out.push(o);
    });
  }
  _C[n] = out;
  cacheEscribe_(n, out);
  return out;
}
function cell_(v) {
  if (v == null) return '';
  if (typeof v === 'string') {
    const d = toDate_(v);
    if (d) return d;
    if (/^[=+\-@]/.test(v) && isNaN(Number(v))) return "'" + v;
  }
  return v;
}
function rowArr_(n, o) { return hdr_(n).map(function (k) { return k ? cell_(o[k]) : ''; }); }
function insert_(n, o) { const s = sh_(n); s.appendRow(rowArr_(n, o)); o._row = s.getLastRow(); if (_C[n]) _C[n].push(o); cacheBump_(n); return o; }
function update_(n, o, ch) { Object.assign(o, ch || {}); sh_(n).getRange(o._row, 1, 1, hdr_(n).length).setValues([rowArr_(n, o)]); cacheBump_(n); return o; }
function find_(n, k, v) { const s = str_(v).toLowerCase(); return read_(n).find(function (r) { return str_(r[k]).toLowerCase() === s; }); }
function insertMany_(n, arr) {
  if (!arr.length) return;
  const s = sh_(n), rows = arr.map(function (o) { return rowArr_(n, o); });
  s.getRange(s.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
  delete _C[n]; cacheBump_(n);
}
function deleteWhere_(n, pred) {
  const rows = read_(n).filter(pred).map(function (r) { return r._row; }).sort(function (a, b) { return b - a; });
  const s = sh_(n);
  rows.forEach(function (r) { s.deleteRow(r); });
  delete _C[n]; if (rows.length) cacheBump_(n);
}
function clean_(o) { if (!o) return o; const c = Object.assign({}, o); delete c._row; return c; }
function mustFind_(n, k, v, label) { const r = find_(n, k, v); if (!r) throw new Error(label + ' no encontrado: ' + v); return r; }

function cfg_(k, def) { const r = find_('Config', 'Clave', k); return r && str_(r.Valor) !== '' ? str_(r.Valor) : (def === undefined ? '' : def); }
function setCfg_(k, v, desc) { const r = find_('Config', 'Clave', k); if (r) update_('Config', r, { Valor: v }); else insert_('Config', { Clave: k, Valor: v, Descripcion: desc || 'Contador interno' }); }
function seq_(key, prefix, pad) {
  const n = Math.max(1, Math.floor(num_(cfg_(key, '1'))));
  setCfg_(key, n + 1);
  return prefix + String(n).padStart(pad || 4, '0');
}


/** Supervisores de negociaciones (config NEG_SUPERVISORES): ven, editan y mueven TODAS, historicas incluidas, sin importar quien las creo. */
function esSupNeg_(email) {
  try { return cfg_('NEG_SUPERVISORES', '').toLowerCase().split(/[,;\s]+/).indexOf(String(email || '').toLowerCase()) >= 0 && !!email; } catch (e) { return false; }
}
function can_(u, p) {
  const l = ROLES_ERP[u.rol] || [];
  if (l.indexOf('*') >= 0 || l.indexOf(p) >= 0) return true;
  return (p === 'neg' || p === 'neg_ver') && esSupNeg_(u.email);
}
function need_(u, p) { if (!can_(u, p)) throw new Error('Tu rol (' + u.rol + ') no tiene permiso para esta acción.'); }
function needAny_(u, ps) { if (!ps.some(function (p) { return can_(u, p); })) throw new Error('Tu rol (' + u.rol + ') no tiene permiso para esta acción.'); }
function esComercial_(u) { return u.rol === 'COMERCIAL'; }
function scope_(u, rows) { return esComercial_(u) ? rows.filter(function (r) { return str_(r.Comercial).toLowerCase() === u.email; }) : rows; }
/** Un comercial puede USAR cualquier cliente (negociar, cotizar, abrir ODP) para no duplicarlo; lo que crea queda a su nombre. */
function comDe_(u, cli) { return esComercial_(u) ? u.email : (str_(cli.Comercial).indexOf('@') > 0 ? str_(cli.Comercial).toLowerCase() : (str_(cli.Comercial) || u.email)); }
function ownOr_(u, row) { if (esComercial_(u) && str_(row.Comercial).toLowerCase() !== u.email) throw new Error('Este registro pertenece a otro comercial.'); }
function veCostos_(u) { return can_(u, 'fin') || (esComercial_(u) && cfg_('COMERCIAL_VE_COSTOS', 'NO').toUpperCase() === 'SI'); }
function vePrecio_(u) { return veCostos_(u) || can_(u, 'crm') || can_(u, 'crm_ver'); }

// ==================== INICIO ====================
function a_init(u) {
  return {
    user: u, perms: (u.supNeg ? (ROLES_ERP[u.rol] || []).concat(['neg', 'neg_ver']) : ROLES_ERP[u.rol]), hoy: hoy_(),
    cfg: {
      EMPRESA: cfg_('EMPRESA', 'ERP'), IVA: ivaRate_(),
      COT_MARGEN: margenCot_(), MERMA_ALERTA: num_(cfg_('MERMA_ALERTA', '0.10')), MARGEN_MINIMO: num_(cfg_('MARGEN_MINIMO', '0.30')),
      VE_COSTOS: veCostos_(u), VE_PRECIO: vePrecio_(u),
    },
    cat: { UNIDADES_COT: UNIDADES_COT, DESCUENTOS_COT: DESCUENTOS_COT, TIPOS_MATERIAL: TIPOS_MATERIAL, UNIDADES: UNIDADES, TIPOS_COSTO: TIPOS_COSTO, EST_COT: EST_COT, EST_ODP: EST_ODP,
           TIPOS_COMPRA: TIPOS_COMPRA, TIPOS_SEG: TIPOS_SEG, ACABADOS_COT: acabadosPublicos_(), ROLES_ERP: Object.keys(ROLES_ERP) },
  };
}

function a_lookups(u) {
  const st = ['inv', 'inv_ver', 'consumo', 'conteo', 'compras', 'odp', 'prod'].some(function (p) { return can_(u, p); }) ? stockMap_() : {};   // el stock solo lo usan inventario y produccion
  const verProv = can_(u, 'compras') || can_(u, 'cxp') || can_(u, 'cxp_ver');
  return {
    clientes: read_('Clientes').map(function (c) { return { ID: c.ID, Nombre: c.Nombre, Comercial: c.Comercial, DiasCredito: c.DiasCredito, RazonSocial: c.RazonSocial || '', Contacto: str_(c.Contacto), Telefono: str_(c.Telefono), Email: str_(c.Email) }; })
      .sort(function (a, b) { return str_(a.Nombre).localeCompare(str_(b.Nombre)); }),
    proveedores: verProv ? read_('Proveedores').map(function (p) { return { ID: p.ID, Nombre: p.Nombre, DiasCredito: p.DiasCredito, RFC: str_(p.RFC).toUpperCase() }; })
      .sort(function (a, b) { return str_(a.Nombre).localeCompare(str_(b.Nombre)); }) : [],
    materiales: read_('Materiales').filter(function (m) { return str_(m.Activo).toUpperCase() !== 'NO'; }).map(function (m) {
      return { Clave: m.Clave, Descripcion: m.Descripcion, Unidad: m.Unidad, Tipo: m.Tipo, Stock: r2_((st[m.Clave] || {}).stock || 0),
               M2Pres: num_((str_(m.Presentacion).match(/=\s*([\d.]+)\s*m/) || [])[1]) };
    }),
    odps: scope_(u, read_('ODP')).filter(function (o) { return ['Cerrada', 'Cancelada'].indexOf(o.Estatus) < 0; })
      .map(function (o) { return { Folio: o.Folio, Cliente: o.Cliente, Descripcion: o.Descripcion }; }).reverse(),
    comerciales: read_('Usuarios').filter(function (x) { return ['COMERCIAL', 'ADMIN', 'DIRECCION'].indexOf(str_(x.Rol).toUpperCase()) >= 0 && str_(x.Activo).toUpperCase() !== 'NO'; })
      .map(function (x) { return { Email: str_(x.Email).toLowerCase(), Nombre: x.Nombre }; }),
    usuarios: negUsuarios_(),
  };
}

// ==================== TABLERO ====================
function ventaODP_(o) { const f = num_(o.Facturado); return f > 0 ? f : num_(o.PrecioVenta); }

function a_dashboard(u, p) {
  const hoy = hoy_();
  const desde = str_(p.desde) || hoy.slice(0, 8) + '01', hasta = str_(p.hasta) || hoy;
  const out = { desde: desde, hasta: hasta };

  if (can_(u, 'fin')) {
    const odps = read_('ODP').filter(function (o) { return o.Estatus !== 'Cancelada' && inRange_(o.Fecha, desde, hasta); });
    const venta = r2_(odps.reduce(function (s, o) { return s + ventaODP_(o); }, 0));
    const costo = r2_(sum_(odps, 'CostoTotal'));
    const m2u = sum_(odps, 'M2Usados'), merma = sum_(odps, 'MermaM2');
    out.produccion = {
      odps: odps.length, venta: venta, costo: costo, utilidad: r2_(venta - costo), margen: venta ? r4_((venta - costo) / venta) : 0,
      m2Vendidos: r2_(sum_(odps, 'M2Vendidos')), m2Usados: r2_(m2u), mermaM2: r2_(merma), mermaPct: m2u ? r4_(merma / m2u) : 0,
      costoMerma: r2_(sum_(odps, 'CostoMerma')),
    };
    const fac = read_('Facturas').filter(function (f) { return f.Estatus !== 'Cancelada'; });
    out.facturado = r2_(sum_(fac.filter(function (f) { return inRange_(f.Fecha, desde, hasta); }), 'Subtotal'));
    out.cobrado = r2_(sum_(read_('Cobros').filter(function (c) { return inRange_(c.Fecha, desde, hasta); }), 'Monto'));
    const fs = fac.filter(function (f) { return num_(f.Saldo) > 0.009; });
    out.cxc = { saldo: r2_(sum_(fs, 'Saldo')), vencido: r2_(sum_(fs.filter(function (f) { return f.Vencimiento && f.Vencimiento < hoy; }), 'Saldo')), n: fs.length };
    const cs = read_('Compras').filter(function (c) { return c.Estatus !== 'Cancelada' && num_(c.Saldo) > 0.009; });
    const en7 = addDays_(hoy, 7);
    out.cxp = {
      saldo: r2_(sum_(cs, 'Saldo')),
      vencido: r2_(sum_(cs.filter(function (c) { return c.Vencimiento && c.Vencimiento < hoy; }), 'Saldo')),
      prox7: r2_(sum_(cs.filter(function (c) { return c.Vencimiento && c.Vencimiento >= hoy && c.Vencimiento <= en7; }), 'Saldo')),
      n: cs.length,
    };
    out.peoresMargen = odps.filter(function (o) { return ventaODP_(o) > 0 && num_(o.CostoTotal) > 0; })
      .sort(function (a, b) { return num_(a.Margen) - num_(b.Margen); }).slice(0, 5)
      .map(function (o) { return { Folio: o.Folio, Cliente: o.Cliente, Venta: ventaODP_(o), Utilidad: num_(o.Utilidad), Margen: num_(o.Margen) }; });
    out.mayorMerma = odps.filter(function (o) { return num_(o.M2Usados) > 0; })
      .sort(function (a, b) { return num_(b.MermaPct) - num_(a.MermaPct); }).slice(0, 5)
      .map(function (o) { return { Folio: o.Folio, Cliente: o.Cliente, M2Usados: num_(o.M2Usados), MermaM2: num_(o.MermaM2), MermaPct: num_(o.MermaPct), CostoMerma: num_(o.CostoMerma) }; });
  }

  if (can_(u, 'inv_ver') || can_(u, 'inv')) {
    const st = stockMap_();
    let valor = 0; Object.keys(st).forEach(function (k) { valor += st[k].valor; });
    out.inventario = {
      valor: r2_(valor),
      bajoMinimo: read_('Materiales').filter(function (m) { return str_(m.Activo).toUpperCase() !== 'NO' && num_(m.StockMinimo) > 0 && ((st[m.Clave] || {}).stock || 0) < num_(m.StockMinimo); })
        .map(function (m) { return { Clave: m.Clave, Descripcion: m.Descripcion, Unidad: m.Unidad, Stock: r2_((st[m.Clave] || {}).stock || 0), StockMinimo: num_(m.StockMinimo) }; }),
    };
  }

  if (can_(u, 'odp_ver')) {
    out.odpAbiertas = scope_(u, read_('ODP')).filter(function (o) { return ['Abierta', 'En producción', 'Terminada'].indexOf(o.Estatus) >= 0; })
      .sort(function (a, b) { return str_(a.FechaEntrega || '9999').localeCompare(str_(b.FechaEntrega || '9999')); })
      .map(function (o) { return { Folio: o.Folio, Cliente: o.Cliente, Descripcion: o.Descripcion, FechaEntrega: o.FechaEntrega, Estatus: o.Estatus, Atrasada: !!(o.FechaEntrega && o.FechaEntrega < hoy) }; });
  }

  if (can_(u, 'crm') || can_(u, 'crm_ver')) {
    const cots = scope_(u, read_('Cotizaciones'));
    const porEst = {};
    EST_COT.forEach(function (e) { porEst[e] = { n: 0, monto: 0 }; });
    cots.filter(function (c) { return inRange_(c.Fecha, desde, hasta); }).forEach(function (c) {
      const e = porEst[c.Estatus] || (porEst[c.Estatus] = { n: 0, monto: 0 }); e.n++; e.monto = r2_(e.monto + num_(c.Subtotal));
    });
    const abiertas = cots.filter(function (c) { return ['Borrador', 'Enviada', 'Negociación'].indexOf(c.Estatus) >= 0; });
    const lim = addDays_(hoy, 7);
    const pend = [];
    abiertas.forEach(function (c) { if (c.ProximoSeguimiento && c.ProximoSeguimiento <= lim) pend.push({ Fecha: c.ProximoSeguimiento, Cliente: c.Cliente, Ref: c.Folio, Nota: c.Descripcion, Vencido: c.ProximoSeguimiento < hoy }); });
    scope_(u, read_('Seguimiento')).forEach(function (s) {
      if (s.ProximaAccion && s.ProximaAccion >= addDays_(hoy, -30) && s.ProximaAccion <= lim && !s.Cotizacion) pend.push({ Fecha: s.ProximaAccion, Cliente: s.Cliente, Ref: s.ID, Nota: s.Nota, Vencido: s.ProximaAccion < hoy });
    });
    const ganadas = porEst['Aprobada'].monto, perdidas = porEst['Rechazada'].monto;
    out.crm = {
      porEstatus: porEst, pipeline: r2_(sum_(abiertas, 'Subtotal')), pipelineN: abiertas.length,
      conversion: (ganadas + perdidas) > 0 ? r4_(ganadas / (ganadas + perdidas)) : 0,
      pendientes: pend.sort(function (a, b) { return a.Fecha.localeCompare(b.Fecha); }),
    };
  }

  if (!can_(u, 'fin') && can_(u, 'cxc_ver')) {
    const fs = scope_(u, read_('Facturas')).filter(function (f) { return f.Estatus !== 'Cancelada' && num_(f.Saldo) > 0.009; });
    out.cxc = { saldo: r2_(sum_(fs, 'Saldo')), vencido: r2_(sum_(fs.filter(function (f) { return f.Vencimiento && f.Vencimiento < hoy; }), 'Saldo')), n: fs.length };
  }
  return out;
}

// ==================== CLIENTES / PROVEEDORES ====================
function a_clientes(u) { needAny_(u, ['crm', 'crm_ver', 'facturas', 'cxc']); return scope_(u, read_('Clientes')).map(clean_); }

function a_saveCliente(u, p) {
  need_(u, 'crm');
  const nombre = _clienteCanon_(req_(p.Nombre, 'Nombre'));   // IMJ, LA PERLA y GUADALUPE: un solo nombre
  let comercial = str_(p.Comercial); comercial = comercial ? (comercial.indexOf('@') > 0 ? comercial.toLowerCase() : comercial) : u.email;   // un vendedor sin usuario conserva su nombre
  if (esComercial_(u)) comercial = u.email;
  const data = { Nombre: nombre, RFC: str_(p.RFC).toUpperCase(), Contacto: str_(p.Contacto), Telefono: str_(p.Telefono), Email: str_(p.Email),
                 Comercial: comercial, DiasCredito: num_(p.DiasCredito), Notas: str_(p.Notas),
                 RazonSocial: str_(p.RazonSocial), Domicilio: str_(p.Domicilio), Colonia: str_(p.Colonia), Ciudad: str_(p.Ciudad), CP: str_(p.CP), Estado: str_(p.Estado) };
  if (str_(p.ID)) {
    const c = mustFind_('Clientes', 'ID', p.ID, 'Cliente'); ownOr_(u, c);
    if (esComercial_(u)) data.Comercial = c.Comercial;
    if (esAdminCom_(u.email) && ['SI', 'NO', ''].indexOf(str_(p.Comisiona).toUpperCase()) >= 0 && p.Comisiona !== undefined) data.Comisiona = str_(p.Comisiona).toUpperCase();   // solo la administración lo cambia
    return clean_(update_('Clientes', c, data));
  }
  const clave = _clienteClave_(nombre), igual = read_('Clientes').filter(function (c) { return _clienteClave_(c.Nombre) === clave || (str_(c.RazonSocial) && _clienteClave_(c.RazonSocial) === clave); })[0];
  if (igual) throw new Error('Ya existe el cliente «' + igual.Nombre + '» (' + igual.ID + '). Selecciónalo de la lista en lugar de darlo de alta otra vez.');
  data.ID = seq_('SEQ_CLIENTE', 'CL-', 4); data.FechaAlta = hoy_();
  data.Comisiona = esAdminCom_(u.email) && ['SI', 'NO'].indexOf(str_(p.Comisiona).toUpperCase()) >= 0 ? str_(p.Comisiona).toUpperCase() : '';
  const nuevo = insert_('Clientes', data);
  if (!esAdminCom_(u.email)) comNuevoCliente_(u, nuevo);   // avisa a la administración y le crea la tarea «Definir cliente comisión»
  return clean_(nuevo);
}

function a_proveedores(u) { needAny_(u, ['compras', 'cxp', 'cxp_ver']); return read_('Proveedores').map(clean_); }

function a_saveProveedor(u, p) {
  needAny_(u, ['compras', 'cxp']);
  const nombre = req_(p.Nombre, 'Nombre');
  const data = { Nombre: nombre, RFC: str_(p.RFC).toUpperCase(), Contacto: str_(p.Contacto), Telefono: str_(p.Telefono), Email: str_(p.Email),
                 DiasCredito: num_(p.DiasCredito), Notas: str_(p.Notas) };
  if (str_(p.ID)) return clean_(update_('Proveedores', mustFind_('Proveedores', 'ID', p.ID, 'Proveedor'), data));
  if (find_('Proveedores', 'Nombre', nombre)) throw new Error('Ya existe un proveedor con ese nombre.');
  data.ID = seq_('SEQ_PROVEEDOR', 'PR-', 4);
  return clean_(insert_('Proveedores', data));
}

// ==================== INVENTARIO (PEPS) ====================
function stockMap_() {
  const m = {};
  read_('Capas').forEach(function (c) {
    const k = str_(c.Clave);
    const s = m[k] || (m[k] = { stock: 0, valor: 0, costoVigente: 0, _f: null, _fr: 0, last: 0, _lf: null });
    const r = num_(c.CantRestante), cu = num_(c.CostoUnit), f = str_(c.Fecha);
    if (s._lf === null || f >= s._lf) { s._lf = f; s.last = cu; }
    if (r > 1e-9) {
      s.stock += r; s.valor += r * cu;
      if (s._f === null || f < s._f || (f === s._f && c._row < s._fr)) { s._f = f; s._fr = c._row; s.costoVigente = cu; }
    }
  });
  return m;
}

function entrada_(clave, cant, costo, fecha, origen, tipoK, ref, odp, u, notas) {
  cant = r6_(num_(cant)); costo = num_(costo);
  if (cant <= 0) throw new Error('La cantidad debe ser mayor a cero.');
  insert_('Capas', { ID: seq_('SEQ_CAPA', 'CP-', 6), Clave: clave, Fecha: fecha, Origen: origen, CantInicial: cant, CantRestante: cant, CostoUnit: r6_(costo) });
  return insert_('Kardex', { ID: seq_('SEQ_KARDEX', 'K-', 6), Fecha: fecha, Clave: clave, Tipo: tipoK, Cantidad: cant, CostoUnit: r4_(costo),
                            Importe: r2_(cant * costo), Referencia: ref, ODP: odp || '', Usuario: u.email, Notas: str_(notas) });
}

function salida_(clave, cant, fecha, tipoK, ref, odp, u, notas) {
  cant = r6_(num_(cant));
  if (cant <= 0) throw new Error('La cantidad debe ser mayor a cero.');
  const capas = read_('Capas').filter(function (c) { return str_(c.Clave) === clave && num_(c.CantRestante) > 1e-9; })
    .sort(function (a, b) { return str_(a.Fecha) < str_(b.Fecha) ? -1 : str_(a.Fecha) > str_(b.Fecha) ? 1 : a._row - b._row; });
  const disp = capas.reduce(function (s, c) { return s + num_(c.CantRestante); }, 0);
  if (disp + 1e-6 < cant) throw new Error('Stock insuficiente de ' + clave + ': hay ' + r2_(disp) + ', se piden ' + cant + '. Registra primero la compra o haz un ajuste por conteo.');
  let rest = cant, imp = 0;
  for (let i = 0; i < capas.length && rest > 1e-9; i++) {
    const c = capas[i], take = Math.min(rest, num_(c.CantRestante));
    update_('Capas', c, { CantRestante: r6_(num_(c.CantRestante) - take) });
    imp += take * num_(c.CostoUnit); rest -= take;
  }
  return insert_('Kardex', { ID: seq_('SEQ_KARDEX', 'K-', 6), Fecha: fecha, Clave: clave, Tipo: tipoK, Cantidad: cant, CostoUnit: r4_(imp / cant),
                            Importe: r2_(imp), Referencia: ref, ODP: odp || '', Usuario: u.email, Notas: str_(notas) });
}

function a_materiales(u) {
  needAny_(u, ['inv_ver', 'inv', 'compras', 'consumo']);
  const st = stockMap_();
  return read_('Materiales').map(function (m) {
    const s = st[m.Clave] || {}, stock = r2_(s.stock || 0);
    return Object.assign(clean_(m), { Stock: stock, CostoVigente: r4_(s.costoVigente || s.last || 0), Valor: r2_(s.valor || 0),
                                      BajoMinimo: num_(m.StockMinimo) > 0 && stock < num_(m.StockMinimo) });
  });
}

function a_saveMaterial(u, p) {
  need_(u, 'inv');
  const clave = req_(p.Clave, 'Clave').toUpperCase();
  const data = { Descripcion: req_(p.Descripcion, 'Descripción'), Tipo: inList_(p.Tipo, TIPOS_MATERIAL, 'Tipo'), Unidad: req_(p.Unidad, 'Unidad'),
                 StockMinimo: num_(p.StockMinimo), Activo: str_(p.Activo).toUpperCase() === 'NO' ? 'NO' : 'SI' };
  const ex = find_('Materiales', 'Clave', clave);
  if (p._edit) { if (!ex) throw new Error('Material no encontrado'); return clean_(update_('Materiales', ex, data)); }
  if (ex) throw new Error('Ya existe la clave ' + clave);
  data.Clave = clave;
  return clean_(insert_('Materiales', data));
}

function a_kardex(u, p) {
  needAny_(u, ['inv_ver', 'inv']);
  const clave = str_(p.Clave), odp = str_(p.ODP), desde = str_(p.desde) || '0000', hasta = str_(p.hasta) || '9999';
  return read_('Kardex').filter(function (k) {
    return (!clave || str_(k.Clave) === clave) && (!odp || str_(k.ODP) === odp) && str_(k.Fecha) >= desde && str_(k.Fecha) <= hasta;
  }).slice(-1000).reverse().map(clean_);
}

function a_conteos(u) { needAny_(u, ['conteo', 'inv']); return read_('Conteos').slice(-500).reverse().map(clean_); }

function a_conteo(u, p) {
  need_(u, 'conteo');
  const m = mustFind_('Materiales', 'Clave', p.Clave, 'Material');
  const fisico = num_(p.Fisico);
  if (str_(p.Fisico) === '' || fisico < 0) throw new Error('Captura la cantidad física contada.');
  const fecha = fecha_(p.Fecha, 'Fecha');
  const st = stockMap_()[m.Clave] || { stock: 0, costoVigente: 0, last: 0 };
  const sistema = r6_(st.stock), dif = r6_(fisico - sistema), cu = st.costoVigente || st.last || 0;
  const c = { ID: seq_('SEQ_CONTEO', 'CF-', 5), Fecha: fecha, Clave: m.Clave, Sistema: r2_(sistema), Fisico: fisico, Diferencia: r2_(dif),
              CostoUnit: r4_(cu), ImporteDif: r2_(dif * cu), Aplicado: 'NO', Usuario: u.email };
  if ((p.Aplicar === true || str_(p.Aplicar).toUpperCase() === 'SI') && Math.abs(dif) > 1e-6) {
    if (dif < 0) { const k = salida_(m.Clave, -dif, fecha, 'AJUSTE-', 'Conteo ' + c.ID, '', u, 'Faltante en conteo físico'); c.ImporteDif = -num_(k.Importe); }
    else entrada_(m.Clave, dif, cu, fecha, 'Conteo ' + c.ID, 'AJUSTE+', 'Conteo ' + c.ID, '', u, 'Sobrante en conteo físico');
    c.Aplicado = 'SI';
  }
  return clean_(insert_('Conteos', c));
}

// ==================== COMPRAS / CUENTAS POR PAGAR ====================
function conVenc_(rows, hoy) {
  return rows.map(function (r) {
    const venc = num_(r.Saldo) > 0.009 && r.Estatus !== 'Cancelada' && r.Vencimiento && r.Vencimiento < hoy;
    return Object.assign(clean_(r), { DiasVencido: venc ? diffDays_(r.Vencimiento, hoy) : 0 });
  });
}

function a_compras(u) { needAny_(u, ['compras', 'cxp', 'cxp_ver']); return conVenc_(read_('Compras'), hoy_()).reverse(); }

function a_compraDetalle(u, p) {
  needAny_(u, ['compras', 'cxp', 'cxp_ver']);
  const c = mustFind_('Compras', 'ID', p.ID, 'Compra');
  return {
    compra: clean_(c),
    lineas: read_('CompraDetalle').filter(function (d) { return d.CompraID === c.ID; }).map(clean_),
    pagos: read_('Pagos').filter(function (d) { return d.CompraID === c.ID; }).map(clean_),
  };
}

function a_saveCompra(u, p) {
  need_(u, 'compras');
  const prov = provCompra_(p);
  const folio = str_(p.FolioSAT).toUpperCase();
  if (folio && read_('Compras').some(function (c) { return str_(c.FolioSAT).toUpperCase() === folio && c.Estatus !== 'Cancelada'; }))
    throw new Error('Ya registraste una compra con el folio ' + folio + '.');
  const tipo = inList_(p.Tipo, TIPOS_COMPRA, 'Tipo de compra');
  const fecha = fecha_(p.Fecha, 'Fecha');
  let lineas = [], subtotal, odp = null;
  if (tipo === 'Inventario') {
    lineas = (p.lineas || []).filter(function (l) { return str_(l.Clave) && num_(l.Cantidad) > 0; }).map(function (l) {
      const m = mustFind_('Materiales', 'Clave', l.Clave, 'Material');
      if (num_(l.CostoUnit) < 0) throw new Error('Costo negativo en ' + m.Clave);
      return { Clave: m.Clave, Cantidad: r6_(num_(l.Cantidad)), CostoUnit: r6_(num_(l.CostoUnit)) };
    });
    if (!lineas.length) throw new Error('Agrega al menos un material con cantidad.');
    subtotal = r2_(lineas.reduce(function (s, l) { return s + l.Cantidad * l.CostoUnit; }, 0));
  } else {
    subtotal = r2_(num_(p.Subtotal));
    if (subtotal <= 0) throw new Error('Captura el subtotal.');
    if (tipo === 'Maquila ODP') {
      odp = mustFind_('ODP', 'Folio', req_(p.ODP, 'ODP'), 'ODP');
      if (odp.Estatus === 'Cancelada') throw new Error('La ODP está cancelada.');
    }
  }
  const iva = str_(p.IVA) !== '' ? r2_(num_(p.IVA)) : r2_(subtotal * ivaRate_());
  const ret = r2_(num_(p.Retenciones));
  const total = r2_(subtotal + iva - ret);
  const c = insert_('Compras', {
    ID: seq_('SEQ_COMPRA', 'FC-', 5), Fecha: fecha, ProveedorID: prov.ID, Proveedor: prov.Nombre, FolioSAT: folio, Tipo: tipo,
    ODP: odp ? odp.Folio : '', Subtotal: subtotal, IVA: iva, Total: total, Vencimiento: addDays_(fecha, num_(prov.DiasCredito)),
    Pagado: 0, Saldo: total, Estatus: 'Pendiente', Usuario: u.email, Notas: str_(p.Notas), Retenciones: ret || '',
  });
  lineas.forEach(function (l) {
    insert_('CompraDetalle', { CompraID: c.ID, Clave: l.Clave, Cantidad: l.Cantidad, CostoUnit: l.CostoUnit, Importe: r2_(l.Cantidad * l.CostoUnit) });
    entrada_(l.Clave, l.Cantidad, l.CostoUnit, fecha, c.ID, 'ENTRADA', 'Compra ' + c.ID + (folio ? ' / ' + folio : '') + ' ' + prov.Nombre, '', u, '');
  });
  if (odp) {
    insert_('ODPCostos', { ID: seq_('SEQ_COSTO', 'OC-', 6), ODP: odp.Folio, Fecha: fecha, Tipo: 'Maquila', Concepto: prov.Nombre + (folio ? ' · ' + folio : ''),
                           Cantidad: 1, CostoUnit: subtotal, Importe: subtotal, CompraID: c.ID, Usuario: u.email });
    recalcODP_(odp.Folio);
  }
  return clean_(c);
}

/** Proveedor de la compra: por ID, o por RFC del XML (si no existe se da de alta). */
function provCompra_(p) {
  if (str_(p.ProveedorID) && p.ProveedorID !== '__NUEVO__') return mustFind_('Proveedores', 'ID', p.ProveedorID, 'Proveedor');
  const rfc = str_(p.ProvRFC).toUpperCase();
  if (!rfc) throw new Error('Falta: Proveedor');
  const ex = read_('Proveedores').find(function (x) { return str_(x.RFC).toUpperCase() === rfc; });
  if (ex) return ex;
  let nombre = str_(p.ProvNombre) || rfc;
  if (find_('Proveedores', 'Nombre', nombre)) nombre += ' (' + rfc + ')';
  return insert_('Proveedores', { ID: seq_('SEQ_PROVEEDOR', 'PR-', 4), Nombre: nombre, RFC: rfc, DiasCredito: num_(cfg_('DIAS_CREDITO_PROV', '30')),
                                  Notas: 'Alta automática desde XML' });
}

function a_cancelarCompra(u, p) {
  needAny_(u, ['cxp', 'fin']);
  const c = mustFind_('Compras', 'ID', p.ID, 'Compra');
  if (c.Estatus === 'Cancelada') throw new Error('Ya está cancelada.');
  if (num_(c.Pagado) > 0) throw new Error('Tiene pagos registrados; no se puede cancelar.');
  const capas = read_('Capas').filter(function (k) { return k.Origen === c.ID; });
  if (capas.some(function (k) { return Math.abs(num_(k.CantRestante) - num_(k.CantInicial)) > 1e-6; }))
    throw new Error('Parte de ese material ya se consumió. Corrige con un ajuste por conteo físico.');
  const hoy = hoy_();
  capas.forEach(function (k) {
    update_('Capas', k, { CantRestante: 0 });
    insert_('Kardex', { ID: seq_('SEQ_KARDEX', 'K-', 6), Fecha: hoy, Clave: k.Clave, Tipo: 'CANCELACION', Cantidad: num_(k.CantInicial), CostoUnit: num_(k.CostoUnit),
                        Importe: r2_(num_(k.CantInicial) * num_(k.CostoUnit)), Referencia: 'Cancela compra ' + c.ID, ODP: '', Usuario: u.email, Notas: str_(p.Motivo) });
  });
  read_('ODPCostos').filter(function (k) { return k.CompraID === c.ID; }).forEach(function (k) {
    update_('ODPCostos', k, { Importe: 0, Concepto: 'ANULADO · ' + k.Concepto }); recalcODP_(k.ODP);
  });
  return clean_(update_('Compras', c, { Estatus: 'Cancelada', Saldo: 0, Notas: (str_(c.Notas) + ' | Cancelada: ' + str_(p.Motivo)).trim() }));
}

function a_registrarPago(u, p) {
  need_(u, 'cxp');
  const c = mustFind_('Compras', 'ID', p.CompraID, 'Compra');
  if (c.Estatus === 'Cancelada') throw new Error('La compra está cancelada.');
  const monto = r2_(num_(p.Monto));
  if (monto <= 0) throw new Error('Monto inválido.');
  if (monto > num_(c.Saldo) + 0.01) throw new Error('El pago excede el saldo (' + r2_(num_(c.Saldo)) + ').');
  insert_('Pagos', { ID: seq_('SEQ_PAGO', 'PG-', 5), Fecha: fecha_(p.Fecha, 'Fecha'), CompraID: c.ID, Monto: monto, Referencia: str_(p.Referencia), Usuario: u.email });
  const pagado = r2_(num_(c.Pagado) + monto), saldo = r2_(num_(c.Total) - pagado);
  return clean_(update_('Compras', c, { Pagado: pagado, Saldo: Math.max(0, saldo), Estatus: saldo <= 0.009 ? 'Pagada' : 'Parcial' }));
}

// ==================== CRM ====================
function a_cotizaciones(u) { needAny_(u, ['crm', 'crm_ver']); return scope_(u, read_('Cotizaciones')).map(clean_).reverse(); }

function a_cotDetalle(u, p) {
  needAny_(u, ['crm', 'crm_ver']);
  const c = mustFind_('Cotizaciones', 'Folio', p.Folio, 'Cotización'); ownOr_(u, c);
  const vc = veCostos_(u);
  return { cot: clean_(c), lineas: lineasDe_('CotDetalle', 'Folio', c.Folio).map(function (l) { if (!vc) { delete l.CostoMaterial; delete l.CostoTinta; delete l.CostoAcabados; } return l; }) };
}

function lineasDe_(hoja, k, folio) {
  return read_(hoja).filter(function (l) { return str_(l[k]) === str_(folio); })
    .sort(function (a, b) { return num_(a.Linea) - num_(b.Linea); }).map(clean_);
}

const UNIDADES_COT = ['m2', 'mtl', 'lamina', 'pz', 'caja', 'bolsa', 'costal'];
const PRESENTACIONES = ['lamina', 'rollo', 'hoja', 'bobina', 'caja', 'bolsa', 'costal', 'pieza', 'otro'];
const EMPAQUES = ['caja', 'bolsa', 'costal'];   // se cobran por empaque completo: su costo vive en la columna COSTO_PZ de TARIFAS
const COBROS = ['m2', 'mtl', 'lamina', 'pz', 'caja', 'bolsa', 'costal', 'otro'];
const DESCUENTOS_COT = [0, 5, 10, 15, 20, 25];

/** Nombre del catalogo (CATALOGOS del Dashboard) en su forma canonica, o '' si no existe. */
function enCatalogo_(lista, v) {
  v = str_(v).toUpperCase();
  return (lista || []).filter(function (x) { return String(x).toUpperCase() === v; })[0] || '';
}

// ---- TARIFAS: catalogo unico de materiales, con costo por unidad (NA = no aplica cobro por esa unidad)
function nz_(v) { const t = str_(v).toUpperCase(); if (t === '' || t === 'NA' || t === 'N/A') return null; const n = num_(v); return n > 0 ? n : null; }
function tarHoja_() {
  const h = _hoja_(CFG.HOJA_TARIFAS);
  _aseguraColumnas_(h, TAR_COL_EXT + TAR_EXT.length - 1);
  const cab = h.getRange(1, TAR_COL_EXT, 1, TAR_EXT.length).getValues()[0];
  if (cab.some(function (x, i) { return str_(x).toUpperCase() !== TAR_EXT[i]; })) h.getRange(1, TAR_COL_EXT, 1, TAR_EXT.length).setValues([TAR_EXT]);
  return h;
}
/** Todas las filas de TARIFAS con su detalle. */
function tarifasDet_() {
  const h = tarHoja_(), n = h.getLastRow() - 1, out = [];
  if (n < 1) return out;
  const v = h.getRange(2, 1, n, TAR_COL_EXT + TAR_EXT.length - 1).getValues();
  v.forEach(function (r, i) {
    const mat = str_(r[0]); if (!mat) return;
    const o = TAR_COL_EXT - 1;
    out.push({ fila: i + 2, material: mat, costoM2: nz_(r[1]), proveedor: str_(r[o]), presentacion: str_(r[o + 1]), ancho: num_(r[o + 2]), largo: num_(r[o + 3]),
               costo: num_(r[o + 4]), cobroPor: str_(r[o + 5]), costoMtl: nz_(r[o + 6]), costoLamina: nz_(r[o + 7]), costoPz: nz_(r[o + 8]), actualizado: str_(r[o + 9]) });
  });
  return out;
}
/** Costo del material por unidad. Si TARIFAS trae el costo de esa unidad se usa tal cual; si no, se DERIVA del que si tenga, para que cualquier material
 *  se pueda cotizar por m2, metro lineal, lamina o pieza:  lamina = m2 x (ancho x largo de la lamina; sin dato, 1.22 x 2.44 m);
 *  metro lineal = m2 x ancho del rollo/lamina (sin dato, 1.22 m);  pieza = m2 x (ancho x alto de la pieza cotizada). an/al = medidas de la pieza (m). */
const LAMINA_ANCHO_DEF = 1.22, LAMINA_LARGO_DEF = 2.44;
function costoUnidad_(t, u, an, al) {
  if (EMPAQUES.indexOf(u) >= 0) return t.cobroPor === u ? (t.costoPz || null) : null;   // caja / bolsa / costal: solo si el material se cobra asi
  const dir = ({ m2: t.costoM2, mtl: t.costoMtl, lamina: t.costoLamina, pz: t.costoPz }[u]) || null;
  if (dir) return dir;
  const w = t.ancho > 0 ? t.ancho : LAMINA_ANCHO_DEF, lg = t.largo > 0 ? t.largo : LAMINA_LARGO_DEF;
  let m2 = t.costoM2 || null;
  if (!m2 && t.costoLamina) m2 = t.costoLamina / (w * lg);
  if (!m2 && t.costoMtl) m2 = t.costoMtl / w;
  if (!m2) return null;
  if (u === 'm2') return m2;
  if (u === 'lamina') return m2 * w * lg;
  if (u === 'mtl') return m2 * w;
  if (u === 'pz') return an > 0 && al > 0 ? m2 * an * al : null;
  return null;
}
function costoDirecto_(t, u) { return EMPAQUES.indexOf(u) >= 0 ? (t.cobroPor === u && !!t.costoPz) : !!({ m2: t.costoM2, mtl: t.costoMtl, lamina: t.costoLamina, pz: t.costoPz }[u]); }
/** Margen sobre el precio (0.40). Acepta 0.4, 40 o 40%; un valor vacio, 0 o absurdo vuelve a 0.40 para no cotizar nunca a costo. */
function margenCot_() {
  let m = num_(cfg_('COT_MARGEN', '0.40'));
  if (m >= 1) m = m / 100;
  return (m > 0 && m < 0.95) ? m : 0.40;
}
/** Margenes de venta que el comercial puede elegir por partida (% sobre el precio). Sin elegir, aplica COT_MARGEN. */
const MARGENES_COT = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65];
function margenPartida_(l) {
  let m = num_(l && l.MargenVenta); if (m > 0 && m < 1) m = m * 100;
  return MARGENES_COT.indexOf(Math.round(m)) >= 0 ? Math.round(m) / 100 : margenCot_();
}
const IMPRESIONES = ['Gran Formato', 'HD', 'UV', 'Sin impresión'];
function sinAcentos_(t) { return str_(t).toUpperCase().replace(/[ÁÀÄ]/g, 'A').replace(/[ÉÈË]/g, 'E').replace(/[ÍÌÏ]/g, 'I').replace(/[ÓÒÖ]/g, 'O').replace(/[ÚÙÜ]/g, 'U'); }
/** Que hace un acabado del catalogo ACABADO: por palabra clave del nombre. */
function tipoAcabado_(nombre) {
  const n = sinAcentos_(nombre);
  return n.indexOf('OJILLO') >= 0 ? 'ojillos' : n.indexOf('BASTILLA') >= 0 ? 'bastilla' : n.indexOf('BOLSA') >= 0 ? 'bolsa' : 'otro';
}
function tintaRate_(imp) { return imp === 'UV' ? num_(cfg_('COT_TINTA_UV', '25.35')) : imp === 'HD' ? num_(cfg_('COT_TINTA_HD', '15.35')) : imp === 'Gran Formato' ? num_(cfg_('COT_TINTA_GF', '3.25')) : 0; }

/** Costos de acabados (hoja ERP_Acabados): unidad = pz (x cantidad), m2 (x m2 de la partida, ya con lo que crece), ml (perimetro x cantidad) u ojillo (x ojillos por pieza x cantidad). */
const ACABADO_UNIDADES = ['pz', 'm2', 'ml', 'ojillo', 'manual'];   // manual = el costo por m² se captura en cada cotizacion (COSTURA)
const ACABADOS_INICIALES = [['BASTILLA', 'pz', 0, 0], ['OJILLOS', 'ojillo', 2, 0], ['BOLSA 10 CM', 'pz', 0, 50], ['BOLSA 15 CM', 'pz', 0, 70], ['BOLSA 10 CM REFORZADA', 'pz', 0, 100], ['BOLSA 15 CM REFORZADA', 'pz', 0, 140],
  ['BARNIZ UV', 'm2', 100, 0], ['EMPAPELADO Y DEPILADO', 'm2', 30, 0], ['CORTE CNC', 'm2', 10, 0], ['CORTE PLOTTER', 'm2', 10, 0], ['CORTE A MANO', 'm2', 5, 0]];
const ACABADOS_V13 = [['SOLO REFILADO', 'pz', 0, 0], ['COSTURA', 'manual', 0, 0]];
function acabadosActivos_() { return read_('Acabados').filter(function (a) { return str_(a.Activo).toUpperCase() !== 'NO' && str_(a.Nombre); }); }
function acabadosPublicos_() { try { return acabadosActivos_().map(function (a) { return { nombre: str_(a.Nombre), unidad: str_(a.Unidad).toLowerCase(), incremento: num_(a.Incremento) }; }); } catch (e) { return []; } }
/** Costos del cotizador editables desde Administracion (los de acabados ya viven en la tabla ERP_Acabados). */
const COT_PARAMS_OCULTOS = ['COT_OJILLO', 'COT_BASTILLA_CM', 'COT_BOLSA_SELLADO_CM'];
function a_acabados(u) {
  need_(u, '*');
  return { rows: read_('Acabados').map(clean_), unidades: ACABADO_UNIDADES,
           params: read_('Config').filter(function (c) { return /^COT_/.test(str_(c.Clave)) && COT_PARAMS_OCULTOS.indexOf(str_(c.Clave)) < 0; }).map(clean_) };
}
function a_saveAcabado(u, p) {
  need_(u, '*');
  const nombre = req_(p.Nombre, 'Nombre').toUpperCase().replace(/\s+/g, ' ').slice(0, 60);
  const un = inList_(str_(p.Unidad).toLowerCase(), ACABADO_UNIDADES, 'Unidad');
  const costo = num_(p.Costo), inc = num_(p.Incremento);
  if (costo < 0 || inc < 0) throw new Error('El costo y el incremento no pueden ser negativos.');
  const data = { Nombre: nombre, Unidad: un, Costo: r2_(costo), Incremento: inc, Activo: str_(p.Activo).toUpperCase() === 'NO' ? 'NO' : 'SI' };
  const orig = str_(p.NombreOriginal);
  const ex = orig ? find_('Acabados', 'Nombre', orig) : null;
  const dup = read_('Acabados').filter(function (a) { return sinAcentos_(a.Nombre) === sinAcentos_(nombre) && (!ex || a._row !== ex._row); })[0];
  if (dup) throw new Error('Ya existe un acabado con ese nombre.');
  if (orig && !ex) throw new Error('No encontré el acabado a editar.');
  if (ex) update_('Acabados', ex, data); else insert_('Acabados', data);
  try { _limpiaCacheCatalogos_(); } catch (e) { /* nada */ }   // la lista de acabados es la misma en cotizaciones, ODP y produccion
  return { rows: read_('Acabados').map(clean_), publicos: acabadosPublicos_() };
}

/** Calculo de UNA partida. Precio = (material + tinta + acabados) / (1 - margen); el margen se elige por partida (MARGENES_COT, por omisión COT_MARGEN).
 *  - material: costo de TARIFAS de la unidad (m2, mtl, lamina, pz) x cantidad base; m2 incluye lo que suman bastilla/bolsa.
 *  - tinta: m2 x tarifa (GF 3.25, HD 15.35, UV 25.35); en UV, tinta blanca x2, barniz a registro x2, ambos x3.
 *  - acabados: costo y unidad de la tabla ERP_Acabados; las bolsas no cuestan pero agregan cm al ancho y al alto (suben los m2).
 *  Si capturan el precio a mano (PrecioManual) el importe es cantidad base x ese precio. Lanza error si no se puede calcular. */
function calcPartida_(t, l, cats) {
  const an = num_(l.Ancho), al = num_(l.Alto), q = num_(l.Cantidad) || 1;
  const imp = IMPRESIONES.indexOf(str_(l.Impresion)) >= 0 ? str_(l.Impresion) : 'Gran Formato';
  const blanca = imp === 'UV' && /^(si|sí|1|true|on)$/i.test(str_(l.TintaBlanca)), barniz = imp === 'UV' && /^(si|sí|1|true|on)$/i.test(str_(l.Barniz));
  // acabados: salen de la tabla ERP_Acabados (Administracion > Costos). Cada uno tiene unidad de cobro, costo y, si aplica, cuanto crece el ancho y el alto.
  const acab = [], tabla = acabadosActivos_();
  let ext = 0;
  [1, 2, 3].forEach(function (i) {
    const nom = str_(l['Acabado' + i]); if (!nom) return;
    const def = tabla.filter(function (x) { return sinAcentos_(x.Nombre) === sinAcentos_(nom); })[0];
    if (!def) throw new Error('El acabado "' + nom + '" no está en la tabla de costos (Administración → Costos de acabados).');
    if (acab.some(function (a) { return a.nombre === def.Nombre; })) throw new Error('El acabado "' + def.Nombre + '" está repetido.');
    const un = str_(def.Unidad).toLowerCase(), par = num_(l['Param' + i]);
    if (un === 'ojillo' && !(par > 0)) throw new Error('Indica cuántos ojillos lleva cada pieza.');
    if (un === 'manual' && !(par > 0)) throw new Error('Captura el costo por m² de ' + def.Nombre + '.');
    ext = Math.max(ext, num_(def.Incremento) / 100);   // la bolsa agrega cm al ancho Y al alto (total, no por lado)
    acab.push({ nombre: def.Nombre, unidad: un, costo: num_(def.Costo), inc: num_(def.Incremento), par: par });
  });
  const anE = an + ext, alE = al + ext;
  const m2 = num_(l.M2) > 0 ? num_(l.M2) : anE * alE * q;
  const uni = str_(l.Unidad) ? inList_(str_(l.Unidad), UNIDADES_COT, 'Unidad') : (UNIDADES_COT.indexOf(t.cobroPor) >= 0 && costoUnidad_(t, t.cobroPor, anE, alE) ? t.cobroPor : (UNIDADES_COT.filter(function (u) { return costoDirecto_(t, u); })[0] || 'm2'));
  const base = uni === 'm2' ? m2 : uni === 'mtl' ? (alE > 0 ? alE * q : q) : q;
  // precio capturado a mano: 'PZ' = precio por pieza (P. UNIT), 'SI' = precio por la unidad de medida. Las medidas (ancho, alto, m2) NO se tocan.
  const mm = str_(l.PrecioManual).toUpperCase();
  const manualPz = mm === 'PZ' && num_(l.PrecioUnit) > 0;
  const manual = manualPz || ((num_(l.PrecioManual) === 1 || /^(SI|SÍ|1|TRUE)$/.test(mm)) && num_(l.PrecioM2) > 0);
  const unidadesOk = {}; UNIDADES_COT.forEach(function (u) { unidadesOk[u] = !!costoUnidad_(t, u, anE, alE); });
  const mgp = margenPartida_(l);
  let cMat = 0, cTin = 0, cAca = 0, importe, precio, costo = 0;
  const cu = costoUnidad_(t, uni, anE, alE);
  if (cu) {   // costo calculado (con margen) o, si el precio es manual, solo de referencia
    cMat = base * cu;
    const mult = (blanca && barniz) ? 3 : (blanca || barniz) ? 2 : 1, sobreTotal = str_(cfg_('COT_MULT_SOBRE', 'TINTA')).toUpperCase() === 'TOTAL';
    cTin = m2 * tintaRate_(imp) * (sobreTotal ? 1 : mult);
    acab.forEach(function (a) {
      cAca += a.unidad === 'manual' ? a.par * m2 : a.unidad === 'ojillo' ? a.costo * a.par * q : a.unidad === 'm2' ? a.costo * m2 : a.unidad === 'ml' ? a.costo * 2 * (anE + alE) * q : a.costo * q;
    });
    costo = cMat + cTin + cAca; if (sobreTotal) costo *= mult;
  }
  if (manualPz) {
    importe = r2_(num_(l.PrecioUnit) * q); precio = base ? r4_(importe / base) : 0;
  } else if (manual) {
    precio = num_(l.PrecioM2); importe = r2_(base * precio);
  } else {
    if (!cu) throw new Error('"' + t.material + '" no tiene costo por ' + uni + ' (NA). Elige otra unidad o captura el precio.');
    importe = r2_(costo / (1 - mgp)); precio = base ? r4_(importe / base) : 0;
  }
  const det = [imp + (blanca ? ' + tinta blanca' : '') + (barniz ? ' + barniz a registro' : '')].concat(acab.map(function (a) {
    return a.nombre + (a.unidad === 'ojillo' ? ' (' + a.par + ' por pieza)' : a.unidad === 'manual' ? ' ($' + a.par + ' por m²)' : '') + (a.inc > 0 ? ' (+' + a.inc + ' cm al ancho y al alto)' : ''); })).join(' · ');
  return { margen: mgp, MargenVenta: Math.round(mgp * 100), Unidad: uni, unidadesOk: unidadesOk, M2: r4_(m2), Cantidad: q, Precio: precio, Importe: importe, PrecioUnit: manualPz ? r2_(num_(l.PrecioUnit)) : r2_(importe / q), Impresion: imp,
           TintaBlanca: blanca ? 'SI' : '', Barniz: barniz ? 'SI' : '', acab: acab, Detalle: det + (!manual && !costoDirecto_(t, uni) ? ' · costo por ' + (uni === 'mtl' ? 'metro lineal' : uni === 'pz' ? 'pieza' : uni === 'lamina' ? 'lámina' : uni) + ' calculado desde el costo registrado del material' : ''), CostoMaterial: r2_(cMat), CostoTinta: r2_(cTin), CostoAcabados: r2_(cAca), manual: manual, manualTipo: manualPz ? 'PZ' : manual ? 'SI' : '', costoRef: r2_(costo) };
}

/** Partidas de cotización ya calculadas. MATERIAL = TARIFAS (catalogo unico). */
function lineasCot_(arr) {
  const out = [], tars = {}, cats = _leerCatalogos_();
  tarifasDet_().forEach(function (t) { tars[t.material.toUpperCase()] = t; });
  (arr || []).forEach(function (l) {
    const desc = str_(l.Descripcion);
    if (!desc && !num_(l.PrecioM2) && !num_(l.Ancho) && !num_(l.Alto) && !num_(l.M2)) return;
    if (!desc) throw new Error('Falta el material en una partida.');
    const t = tars[desc.toUpperCase()];
    if (!t) throw new Error('El material "' + desc + '" no está en el catálogo (hoja TARIFAS). Elígelo de la lista.');
    const r = calcPartida_(t, l, cats), o = { Descripcion: t.material, Ancho: num_(l.Ancho) || '', Alto: num_(l.Alto) || '', Cantidad: r.Cantidad, M2: r.M2, PrecioM2: r.Precio, PrecioUnit: r.PrecioUnit,
      Importe: r.Importe, Unidad: r.Unidad, Impresion: r.Impresion, TintaBlanca: r.TintaBlanca, Barniz: r.Barniz, Detalle: r.Detalle, CostoMaterial: r.CostoMaterial, CostoTinta: r.CostoTinta, CostoAcabados: r.CostoAcabados, PrecioManual: r.manualTipo, MargenVenta: r.MargenVenta };
    r.acab.forEach(function (a, i) { o['Acabado' + (i + 1)] = a.nombre; o['Param' + (i + 1)] = a.par || ''; });
    out.push(o);
  });
  return out;
}

/** Vista previa en vivo del formulario: calcula cada partida (sin guardar) y los totales. Un error en una partida no tumba las demas. */
function a_cotCalcular(u, p) {
  needAny_(u, ['crm', 'crm_ver']);
  const tars = {}, cats = _leerCatalogos_(), vc = veCostos_(u);
  tarifasDet_().forEach(function (t) { tars[t.material.toUpperCase()] = t; });
  let bruto = 0;
  const lineas = (p.lineas || []).map(function (l) {
    const desc = str_(l.Descripcion), t = tars[desc.toUpperCase()];
    if (!desc) return { vacia: true };
    if (!t) return { error: 'El material no está en el catálogo (TARIFAS).' };
    try {
      const r = calcPartida_(t, l, cats); bruto += r.Importe;
      const o = { margen: r.margen, MargenVenta: r.MargenVenta, manual: r.manual, manualTipo: r.manualTipo, costoRef: r.costoRef, Unidad: r.Unidad, unidadesOk: r.unidadesOk, M2: r.M2, Precio: r.Precio, PrecioUnit: r.PrecioUnit, Importe: r.Importe, Detalle: r.Detalle };
      if (vc) { o.CostoMaterial = r.CostoMaterial; o.CostoTinta = r.CostoTinta; o.CostoAcabados = r.CostoAcabados; }
      return o;
    } catch (e) {
      const o = { error: e.message };
      try { const uo = {}; UNIDADES_COT.forEach(function (x) { uo[x] = !!costoUnidad_(t, x, num_(l.Ancho), num_(l.Alto)); }); o.unidadesOk = uo; } catch (_) {}
      return o;
    }
  });
  const pct = str_(p.DescuentoPct) === '' ? 0 : num_(p.DescuentoPct), desc = r2_(bruto * pct / 100), sub = r2_(bruto - desc), iva = r2_(sub * ivaRate_());
  return { lineas: lineas, bruto: r2_(bruto), descuento: desc, subtotal: sub, iva: iva, total: r2_(sub + iva), m2: r4_(lineas.reduce(function (s, x) { return s + (x.M2 || 0); }, 0)) };
}

// ---- Uso, cambio de nombre y sustitucion de materiales en los registros
const MISMO_ = function (a, b) { return str_(a).toUpperCase() === str_(b).toUpperCase(); };

/** Cuantos registros usan el material: produccion (BASE), ventas (VENTAS), partidas de cotizacion y de ODP. */
function usoMaterial_(nombre) {
  const col = function (hoja, c) {
    const h = _hoja_(hoja), n = h.getLastRow() - 1;
    return n < 1 ? [] : h.getRange(2, c, n, 1).getValues();
  };
  return {
    base: col(CFG.HOJA_BASE, COL.MATERIAL).filter(function (r) { return MISMO_(r[0], nombre); }).length,
    ventas: col(CFG.HOJA_VENTAS, CV.MATERIAL).filter(function (r) { return MISMO_(r[0], nombre); }).length,
    cotizaciones: read_('CotDetalle').filter(function (l) { return MISMO_(l.Descripcion, nombre); }).length,
    odp: read_('ODPDetalle').filter(function (l) { return MISMO_(l.Material, nombre); }).length,
  };
}

/** Reemplaza un valor en UNA columna de una hoja ERP_*, con una sola lectura y una sola escritura (rapido aunque haya miles de filas). */
function cambiaCampo_(hoja, campo, viejo, nuevo) {
  const h = sh_(hoja), n = h.getLastRow() - 1, i = hdr_(hoja).indexOf(campo);
  if (n < 1 || i < 0) return 0;
  const rg = h.getRange(2, i + 1, n, 1), v = rg.getValues();
  let k = 0;
  v.forEach(function (r) { if (MISMO_(r[0], viejo)) { r[0] = nuevo; k++; } });
  if (k) { rg.setValues(v); delete _C[hoja]; cacheBump_(hoja); }
  return k;
}

/** Cambia el nombre del material en todos los registros. Solo cambia el TEXTO: los costos y precios ya guardados no se tocan. */
function reemplazaMaterial_(viejo, nuevo) {
  const out = { base: 0, ventas: 0, cotizaciones: 0, odp: 0 };
  const cambia = function (hoja, c, clave) {
    const h = _hoja_(hoja), n = h.getLastRow() - 1;
    if (n < 1) return;
    const rg = h.getRange(2, c, n, 1), v = rg.getValues();
    v.forEach(function (r) { if (MISMO_(r[0], viejo)) { r[0] = nuevo; out[clave]++; } });
    if (out[clave]) rg.setValues(v);
  };
  cambia(CFG.HOJA_BASE, COL.MATERIAL, 'base'); cambia(CFG.HOJA_VENTAS, CV.MATERIAL, 'ventas');
  out.cotizaciones = cambiaCampo_('CotDetalle', 'Descripcion', viejo, nuevo);
  out.odp = cambiaCampo_('ODPDetalle', 'Material', viejo, nuevo);
  if (out.base) _limpiaCacheBase_();
  if (out.ventas) _limpiaCacheVentas_();
  return out;
}

function a_usoTarifa(u, p) {
  need_(u, 'material');
  const t = tarifasDet_().filter(function (x) { return MISMO_(x.material, p.MATERIAL); })[0];
  if (!t) throw new Error('No encuentro el material "' + str_(p.MATERIAL) + '".');
  const uso = usoMaterial_(t.material);
  return { material: t.material, uso: uso, total: uso.base + uso.ventas + uso.cotizaciones + uso.odp };
}

/** Elimina el material de TARIFAS. Si hay registros que lo usan, exige otro material para sustituirlo en ellos.
 *  Los precios y costos historicos se conservan: ventas y cotizaciones guardan sus importes; las ODP congelan el costo de material que tenian. */
function a_deleteTarifa(u, p) {
  need_(u, 'material');
  const todas = tarifasDet_();
  const t = todas.filter(function (x) { return MISMO_(x.material, p.MATERIAL); })[0];
  if (!t) throw new Error('No encuentro el material "' + str_(p.MATERIAL) + '".');
  const uso = usoMaterial_(t.material), total = uso.base + uso.ventas + uso.cotizaciones + uso.odp;
  let nuevo = null, movidos = null;
  if (total > 0) {
    nuevo = todas.filter(function (x) { return MISMO_(x.material, p.REEMPLAZO); })[0];
    if (!str_(p.REEMPLAZO)) throw new Error('Este material se usa en ' + total + ' registros. Elige con qué material se sustituye.');
    if (!nuevo) throw new Error('El material de reemplazo "' + str_(p.REEMPLAZO) + '" no existe en TARIFAS.');
    if (MISMO_(nuevo.material, t.material)) throw new Error('El reemplazo debe ser otro material.');
    // 1) congelar el costo de material de las ODP afectadas ANTES de cambiar los nombres
    const afectadas = {};
    read_('ODPDetalle').forEach(function (l) { if (MISMO_(l.Material, t.material)) afectadas[str_(l.ODP)] = 1; });
    _leerBase_().forEach(function (b) { if (MISMO_(b.material, t.material) && str_(b.orden)) afectadas[str_(b.orden)] = 1; });
    Object.keys(afectadas).forEach(function (f) {
      const o = find_('ODP', 'Folio', f);
      if (o && str_(o.CostoMatFijo) === '') { const info = prodInfo_(o); update_('ODP', o, { CostoMatFijo: info.cMat, CostoMermaFijo: info.cMerma }); }
    });
    // 2) sustituir el nombre en los registros (los importes guardados no cambian)
    movidos = reemplazaMaterial_(t.material, nuevo.material);
    Object.keys(afectadas).forEach(function (f) { if (find_('ODP', 'Folio', f)) recalcODP_(f); });
  }
  // 3) quitar de TARIFAS (solo A:B y F:O: los parametros de D:E no se tocan) y de la lista de CATALOGOS
  const h = tarHoja_();
  h.getRange(t.fila, 1, 1, 2).clearContent();
  h.getRange(t.fila, TAR_COL_EXT, 1, TAR_EXT.length).clearContent();
  _catalogoMaterialAplica_(t.material, '');
  _limpiaCacheCatalogos_();
  return { eliminado: t.material, sustituidoPor: nuevo ? nuevo.material : '', movidos: movidos, uso: uso };
}

// ---- Carga de material (formulario de ADMINISTRACION) -> hoja TARIFAS
function a_tarifas(u) { need_(u, 'material'); return tarifasDet_(); }

function a_saveTarifa(u, p) {
  need_(u, 'material');
  const mat = req_(p.MATERIAL, 'Material').replace(/\s+/g, ' ');
  if (mat.length > 150) throw new Error('El nombre del material es demasiado largo (máximo 150).');
  const pres = inList_(str_(p.PRESENTACION) || 'otro', PRESENTACIONES, 'Presentación');
  const cobro = inList_(req_(p.COBRO_POR, 'Cobro por'), COBROS, 'Cobro por');
  const costo = num_(p.COSTO), ancho = num_(p.ANCHO), largo = num_(p.LARGO);
  if (!(costo > 0)) throw new Error('Captura el costo (mayor que cero).');
  if (ancho < 0 || largo < 0) throw new Error('Ancho y largo no pueden ser negativos.');
  const todas = tarifasDet_();
  const orig = str_(p.MaterialOriginal).toUpperCase();
  const ex = orig ? todas.filter(function (t) { return t.material.toUpperCase() === orig; })[0] : null;
  if (orig && !ex) throw new Error('No encuentro el material "' + p.MaterialOriginal + '" para modificarlo.');
  const dup = todas.filter(function (t) { return t.material.toUpperCase() === mat.toUpperCase() && (!ex || t.fila !== ex.fila); })[0];
  if (dup) throw new Error('Ya existe un material llamado "' + dup.material + '".');
  // costos por unidad. Con medidas, COSTO es el de la presentacion (rollo, lamina...); sin medidas, es el costo de la unidad de cobro.
  const m2pres = ancho * largo, conMedidas = m2pres > 0;
  const c = { m2: null, mtl: null, lamina: null, pz: null };
  if (conMedidas) {
    c.m2 = costo / m2pres;
    if (pres === 'rollo' || pres === 'bobina') c.mtl = costo / largo;
    if (pres === 'lamina' || pres === 'hoja') c.lamina = costo;
    if (cobro === 'pz' || EMPAQUES.indexOf(cobro) >= 0 || pres === 'pieza') c.pz = costo;   // pieza / caja / bolsa / costal: el costo es el del empaque completo
  } else if (cobro !== 'otro') { c[EMPAQUES.indexOf(cobro) >= 0 ? 'pz' : cobro] = costo; }
  if (cobro !== 'otro' && !c[EMPAQUES.indexOf(cobro) >= 0 ? 'pz' : cobro]) throw new Error('Con esa presentación y medidas no se puede calcular el costo por ' + cobro + '. Revisa presentación, ancho y largo.');
  const v = function (x) { return x ? r4_(x) : 'NA'; };
  const h = tarHoja_(), hoy = hoy_();
  let fila = ex ? ex.fila : 0;
  if (!fila) {   // un material eliminado deja la fila en blanco: se reutiliza
    const ult = h.getLastRow(), col = ult >= 2 ? h.getRange(2, 1, ult - 1, 1).getValues() : [];
    for (let i = 0; i < col.length; i++) { if (str_(col[i][0]) === '') { fila = i + 2; break; } }
    if (!fila) fila = ult + 1;
  }
  h.getRange(fila, 1, 1, 2).setValues([[mat, v(c.m2)]]);
  h.getRange(fila, TAR_COL_EXT, 1, TAR_EXT.length).setValues([[str_(p.PROVEEDOR), pres, ancho || '', largo || '', costo, cobro, v(c.mtl), v(c.lamina), v(c.pz), hoy]]);
  _limpiaCacheCatalogos_();
  let renombrados = null;
  if (ex && ex.material !== mat) {
    renombrados = reemplazaMaterial_(ex.material, mat);
    _catalogoMaterialAplica_(ex.material, mat);
  }
  const mg = 1 / (1 - margenCot_());
  return { fila: fila, material: mat, costoM2: v(c.m2), costoMtl: v(c.mtl), costoLamina: v(c.lamina), costoPz: v(c.pz), cobroPor: cobro,
           precios: { m2: c.m2 ? r2_(c.m2 * mg) : 'NA', mtl: c.mtl ? r2_(c.mtl * mg) : 'NA', lamina: c.lamina ? r2_(c.lamina * mg) : 'NA', pz: c.pz ? r2_(c.pz * mg) : 'NA' },
           avisoDashboard: c.m2 ? '' : 'Sin costo por m²: el Dashboard costeará este material en $0 por m².', renombrados: renombrados };
}

function folioCot_(u) {
  const usr = find_('Usuarios', 'Email', u.email);
  const pre = usr ? str_(usr.PrefijoCot).toUpperCase() : '';
  for (let i = 0; i < 50; i++) {
    const f = pre ? seq_('CONSEC_COT_' + pre, pre, 3) : seq_('CONSEC_COT', cfg_('PREFIJO_COT', 'COT-'), 4);
    if (!find_('Cotizaciones', 'Folio', f)) return f;
  }
  throw new Error('No se pudo generar folio de cotización; revisa los consecutivos en Configuración.');
}

function a_saveCot(u, p) {
  need_(u, 'crm');
  const cli = mustFind_('Clientes', 'ID', req_(p.ClienteID, 'Cliente'), 'Cliente');
  const lineas = lineasCot_(p.lineas);
  const usaLineas = lineas.length > 0;
  const bruto = usaLineas ? r2_(sum_(lineas, 'Importe')) : r2_(num_(p.Subtotal));
  const pct = str_(p.DescuentoPct) === '' ? 0 : num_(p.DescuentoPct);
  if (DESCUENTOS_COT.indexOf(pct) < 0) throw new Error('El descuento debe ser 0%, 5%, 10%, 15%, 20% o 25%.');
  const descu = r2_(bruto * pct / 100);
  const agente = enCatalogo_(_leerCatalogos_().VENDEDOR, req_(p.AgenteVentas, 'Agente de ventas'));
  if (!agente) throw new Error('El agente de ventas "' + str_(p.AgenteVentas) + '" no está en el catálogo COMERCIAL de CATALOGOS.');
  const sub = r2_(bruto - descu), iva = r2_(sub * ivaRate_());
  const proyecto = str_(p.Proyecto);
  const descr = str_(p.Descripcion) || proyecto || lineas.map(function (l) { return l.Descripcion; }).join(' / ');
  const data = { Fecha: fecha_(p.Fecha, 'Fecha'), ClienteID: cli.ID, Cliente: cli.Nombre, Comercial: comDe_(u, cli),
                 Descripcion: req_(descr, 'Descripción o partidas'), M2: usaLineas ? r4_(sum_(lineas, 'M2')) : num_(p.M2),
                 Subtotal: sub, IVA: iva, Total: r2_(sub + iva),
                 ProximoSeguimiento: fechaOpc_(p.ProximoSeguimiento, 'Próximo seguimiento'), Notas: str_(p.Notas),
                 Proyecto: proyecto, TipoProyecto: str_(p.TipoProyecto), RazonSocial: str_(p.RazonSocial), Terminados: str_(p.Terminados), Descuento: descu || '',
                 AgenteVentas: agente, DescuentoPct: pct || '', Indicaciones: str_(p.Indicaciones) };
  let negLiga = null;
  if (!str_(p.Folio) && str_(p.NegociacionID)) {
    negLiga = mustFind_('Negociaciones', 'ID', p.NegociacionID, 'Negociación');
    if (str_(negLiga.Cotizacion)) throw new Error('La negociación ' + negLiga.ID + ' ya tiene la cotización ' + negLiga.Cotizacion + '.');
    data.NegociacionID = negLiga.ID;
  }
  let c;
  if (str_(p.Folio)) {
    c = mustFind_('Cotizaciones', 'Folio', p.Folio, 'Cotización'); ownOr_(u, c);
    if (c.ODP) throw new Error('La cotización ya generó la ' + c.ODP + '; ya no se puede editar.');
    data.Estatus = inList_(p.Estatus || c.Estatus, EST_COT, 'Estatus');
    if (data.Estatus === 'Aprobada') throw new Error('Para aprobar usa el botón “Aprobar → ODP”.');
    update_('Cotizaciones', c, data);
  } else {
    data.Folio = folioCot_(u); data.Estatus = 'Borrador'; data.ODP = '';
    c = insert_('Cotizaciones', data);
  }
  deleteWhere_('CotDetalle', function (l) { return str_(l.Folio) === str_(c.Folio); });
  insertMany_('CotDetalle', lineas.map(function (l, i) { return Object.assign({ Folio: c.Folio, Linea: i + 1 }, l); }));
  if (str_(c.NegociacionID)) negSincronizaCot_(c, u, !!negLiga);
  return clean_(c);
}

function a_aprobarCot(u, p) {
  needAny_(u, ['crm', 'odp']);
  const c = mustFind_('Cotizaciones', 'Folio', p.Folio, 'Cotización'); ownOr_(u, c);
  if (c.ODP) throw new Error('Ya tiene la ' + c.ODP + '.');
  if (c.Estatus === 'Rechazada') throw new Error('La cotización está rechazada.');
  const cli = find_('Clientes', 'ID', c.ClienteID) || {};
  const o = crearODP_(Object.assign(datosCliODP_(cli), {
    Cotizacion: c.Folio, ClienteID: c.ClienteID, Cliente: c.Cliente, Comercial: c.Comercial, Descripcion: c.Descripcion, Proyecto: c.Proyecto || c.Descripcion, TipoProyecto: str_(c.TipoProyecto), AgenteVentas: str_(c.AgenteVentas),
    M2Vendidos: num_(c.M2), PrecioVenta: num_(c.Subtotal), FechaEntrega: fechaOpc_(p.FechaEntrega, 'Fecha de entrega') }));
  const lin = lineasDe_('CotDetalle', 'Folio', c.Folio);
  insertMany_('ODPDetalle', lin.map(function (l, i) {
    return { ODP: o.Folio, Linea: i + 1, Piezas: l.Cantidad, Ancho: l.Ancho, Alto: l.Alto, M2: l.M2, Material: l.Descripcion, Maquina: '',
             Archivo: c.Proyecto || '', Acabados: str_(l.Detalle) };
  }));
  update_('Cotizaciones', c, { Estatus: 'Aprobada', ODP: o.Folio });
  if (str_(c.NegociacionID)) negAprobada_(c.NegociacionID, o.Folio, u, !!p._neg);
  return { Folio: o.Folio };
}

function a_seguimiento(u) { needAny_(u, ['crm', 'crm_ver']); return scope_(u, read_('Seguimiento')).map(clean_).reverse(); }

function a_saveSeg(u, p) {
  need_(u, 'crm');
  const cli = mustFind_('Clientes', 'ID', req_(p.ClienteID, 'Cliente'), 'Cliente');
  const prox = fechaOpc_(p.ProximaAccion, 'Próxima acción');
  let cot = null;
  if (str_(p.Cotizacion)) { cot = mustFind_('Cotizaciones', 'Folio', p.Cotizacion, 'Cotización'); ownOr_(u, cot); }
  const s = insert_('Seguimiento', { ID: seq_('SEQ_SEG', 'SG-', 5), Fecha: fecha_(p.Fecha, 'Fecha'), ClienteID: cli.ID, Cliente: cli.Nombre,
                                    Cotizacion: cot ? cot.Folio : '', Comercial: comDe_(u, cli),
                                    Tipo: inList_(p.Tipo || 'Llamada', TIPOS_SEG, 'Tipo'), Nota: req_(p.Nota, 'Nota'), ProximaAccion: prox });
  if (cot && ['Borrador', 'Enviada', 'Negociación'].indexOf(cot.Estatus) >= 0) {
    const ch = { ProximoSeguimiento: prox };
    if (cot.Estatus === 'Borrador') ch.Estatus = 'Enviada';
    update_('Cotizaciones', cot, ch);
  }
  return clean_(s);
}

// ==================== PRODUCCIÓN (ODP) ====================
function datosCliODP_(cli) {
  return { Domicilio: str_(cli.Domicilio), Colonia: str_(cli.Colonia), Ciudad: str_(cli.Ciudad), CP: str_(cli.CP), Estado: str_(cli.Estado),
           Telefono: str_(cli.Telefono), Email: str_(cli.Email) };
}
const ODP_TXT = ['Proyecto', 'HorarioEntrega', 'RecolectaCliente', 'DireccionEntrega', 'Domicilio', 'Colonia', 'Ciudad', 'CP', 'Estado', 'Telefono', 'Email', 'RecibeProduccion', 'TipoProyecto', 'AgenteVentas'];

/** Partidas de ODP: m² = piezas × ancho × alto (como en el formato). */
function lineasODP_(arr) {
  const out = [];
  (arr || []).forEach(function (l) {
    const pz = num_(l.Piezas), an = num_(l.Ancho), al = num_(l.Alto);
    const t = { Material: str_(l.Material), Maquina: str_(l.Maquina), Archivo: str_(l.Archivo), Acabados: str_(l.Acabados) };
    if (!pz && !an && !al && !t.Material && !t.Maquina && !t.Archivo && !t.Acabados) return;
    out.push(Object.assign({ Piezas: pz || '', Ancho: an || '', Alto: al || '', M2: r4_((pz || 1) * an * al) }, t));
  });
  return out;
}
function guardarLineasODP_(folio, lineas) {
  deleteWhere_('ODPDetalle', function (l) { return str_(l.ODP) === str_(folio); });
  insertMany_('ODPDetalle', lineas.map(function (l, i) { return Object.assign({ ODP: folio, Linea: i + 1 }, l); }));
}

function crearODP_(d) {
  const pr = find_('Config', 'Clave', 'PREFIJO_ODP');
  const folio = seq_('CONSEC_ODP', pr ? str_(pr.Valor) : 'ODP-', num_(cfg_('DIGITOS_ODP', '4')) || 4);
  if (find_('ODP', 'Folio', folio)) throw new Error('El folio ' + folio + ' ya existe. Revisa CONSEC_ODP en Configuración.');
  const o = Object.assign({ Folio: folio, Fecha: hoy_(), Estatus: 'Abierta', Facturado: 0, CostoMaterial: 0, CostoTinta: 0, CostoMO: 0, CostoMaquila: 0,
                            CostoOtros: 0, CostoTotal: 0, Utilidad: 0, Margen: 0, M2Usados: 0, MermaM2: 0, MermaPct: 0, CostoMerma: 0, Factura: '',
                            RecibeProduccion: cfg_('RECIBE_PRODUCCION', '') }, d);
  insert_('ODP', o);
  recalcODP_(folio);
  return o;
}

/** Recalcula costo, utilidad y merma de una ODP a partir de Kardex, ODPCostos y Facturas. */
function recalcODP_(folio) {
  const o = find_('ODP', 'Folio', folio); if (!o) return;
  if (esHistorica_(o)) return;   // carga historica: sus numeros vienen de VENTAS/BASE y NO se recalculan ni se reescriben
  const mats = {}; read_('Materiales').forEach(function (m) { mats[str_(m.Clave)] = m; });
  let cMat = 0, cTin = 0, cMO = 0, cMaq = 0, cOtr = 0, m2u = 0;
  read_('Kardex').forEach(function (k) {
    if (str_(k.ODP) !== str_(folio)) return;
    const sg = k.Tipo === 'SALIDA' ? 1 : k.Tipo === 'DEVOLUCION' ? -1 : 0; if (!sg) return;
    const m = mats[str_(k.Clave)] || {}, imp = sg * num_(k.Importe);
    if (m.Tipo === 'Sustrato') { cMat += imp; if (str_(m.Unidad).toLowerCase() === 'm2') m2u += sg * num_(k.Cantidad); }
    else cTin += imp;
  });
  read_('ODPCostos').forEach(function (c) {
    if (str_(c.ODP) !== str_(folio)) return;
    const imp = num_(c.Importe);
    if (c.Tipo === 'Mano de obra' || c.Tipo === 'Instalación') cMO += imp;
    else if (c.Tipo === 'Maquila') cMaq += imp;
    else if (c.Tipo === 'Tinta/consumible') cTin += imp;
    else cOtr += imp;
  });
  // sin kardex (inventario aun no se usa): el material se costea con TARIFAS y los m2 salen de la produccion en BASE, igual que en el Dashboard
  let costoMermaT = null;
  if (cMat === 0 && m2u === 0) {
    const info = prodInfo_(o);
    if (info.cMat > 0 || info.m2r > 0) { cMat = info.cMat; m2u = info.m2r; costoMermaT = info.cMerma; }
  }
  const facturado = r2_(sum_(read_('Facturas').filter(function (f) { return str_(f.ODP) === str_(folio) && f.Estatus !== 'Cancelada'; }), 'Subtotal'));
  const venta = facturado > 0 ? facturado : num_(o.PrecioVenta);
  const total = cMat + cTin + cMO + cMaq + cOtr, util = venta - total;
  const m2v = num_(o.M2Vendidos), merma = m2u > 0 ? Math.max(0, m2u - m2v) : 0;
  update_('ODP', o, {
    Facturado: facturado, CostoMaterial: r2_(cMat), CostoTinta: r2_(cTin), CostoMO: r2_(cMO), CostoMaquila: r2_(cMaq), CostoOtros: r2_(cOtr),
    CostoTotal: r2_(total), Utilidad: r2_(util), Margen: venta ? r4_(util / venta) : 0,
    M2Usados: r2_(m2u), MermaM2: r2_(merma), MermaPct: m2u > 0 ? r4_(merma / m2u) : 0, CostoMerma: costoMermaT !== null ? r2_(costoMermaT) : (m2u > 0 ? r2_(merma * cMat / m2u) : 0),
  });
  ventaSync_(folio);
}

function odpOut_(u, o) {
  const c = clean_(o);
  if (!veCostos_(u)) FIN_FIELDS.forEach(function (k) { delete c[k]; });
  if (!vePrecio_(u)) { delete c.PrecioVenta; delete c.Facturado; }
  return c;
}

function a_odps(u, p) { need_(u, 'odp_ver'); const conHist = !!(p && p.historicas); return scope_(u, read_('ODP')).filter(function (o) { return conHist || !esHistorica_(o); }).map(function (o) { return odpOut_(u, o); }).reverse(); }

function a_odpDetalle(u, p) {
  need_(u, 'odp_ver');
  const o = mustFind_('ODP', 'Folio', p.Folio, 'ODP'); ownOr_(u, o);
  const vc = veCostos_(u);
  const mats = {}; read_('Materiales').forEach(function (m) { mats[m.Clave] = m; });
  const consumos = read_('Kardex').filter(function (k) { return str_(k.ODP) === str_(o.Folio); }).map(function (k) {
    const c = clean_(k); c.Descripcion = (mats[k.Clave] || {}).Descripcion || ''; c.Unidad = (mats[k.Clave] || {}).Unidad || '';
    if (!vc) { delete c.CostoUnit; delete c.Importe; } return c;
  });
  const costos = read_('ODPCostos').filter(function (k) { return str_(k.ODP) === str_(o.Folio); }).map(function (k) {
    const c = clean_(k); if (!vc) { delete c.CostoUnit; delete c.Importe; } return c;
  });
  const facturas = vePrecio_(u) ? read_('Facturas').filter(function (f) { return str_(f.ODP) === str_(o.Folio); }).map(clean_) : [];
  let produccion = null; try { produccion = a_produccionODP(u, { Folio: o.Folio }); } catch (e) { produccion = null; }   // un solo viaje en lugar de dos
  return { odp: odpOut_(u, o), lineas: lineasDe_('ODPDetalle', 'ODP', o.Folio), consumos: consumos, costos: costos, facturas: facturas, produccion: produccion };
}

function a_saveODP(u, p) {
  needAny_(u, ['odp', 'crm']);
  if (!str_(p.Folio)) {
    const cli = mustFind_('Clientes', 'ID', req_(p.ClienteID, 'Cliente'), 'Cliente');
    const lin = lineasODP_(p.lineas);
    const d = datosCliODP_(cli);
    ODP_TXT.forEach(function (k) { if (p[k] !== undefined && str_(p[k]) !== '') d[k] = str_(p[k]); });
    const o = crearODP_(Object.assign(d, { Fecha: fecha_(p.Fecha, 'Fecha'), Cotizacion: '', ClienteID: cli.ID, Cliente: cli.Nombre, Comercial: comDe_(u, cli),
                          Descripcion: req_(p.Descripcion || p.Proyecto, 'Descripción'), M2Vendidos: lin.length ? r4_(sum_(lin, 'M2')) : num_(p.M2Vendidos),
                          PrecioVenta: r2_(num_(p.PrecioVenta)), FechaEntrega: fechaOpc_(p.FechaEntrega, 'Fecha de entrega') }));
    if (lin.length) guardarLineasODP_(o.Folio, lin);
    return { Folio: o.Folio };
  }
  const o = mustFind_('ODP', 'Folio', p.Folio, 'ODP'); ownOr_(u, o);
  if (esHistorica_(o)) throw new Error('La ' + o.Folio + ' es histórica (cargada de VENTAS/BASE): solo consulta.');
  const ch = {};
  ODP_TXT.forEach(function (k) { if (p[k] !== undefined) ch[k] = str_(p[k]); });
  if (p.lineas !== undefined) {
    const lin = lineasODP_(p.lineas);
    guardarLineasODP_(o.Folio, lin);
    if (lin.length) ch.M2Vendidos = r4_(sum_(lin, 'M2'));
  }
  if (p.Descripcion !== undefined) ch.Descripcion = req_(p.Descripcion, 'Descripción');
  if (p.M2Vendidos !== undefined && ch.M2Vendidos === undefined) ch.M2Vendidos = num_(p.M2Vendidos);
  if (p.FechaEntrega !== undefined) ch.FechaEntrega = fechaOpc_(p.FechaEntrega, 'Fecha de entrega');
  if (p.PrecioVenta !== undefined && (can_(u, 'crm') || can_(u, 'fin'))) ch.PrecioVenta = r2_(num_(p.PrecioVenta));
  if (p.Estatus !== undefined) ch.Estatus = inList_(p.Estatus, EST_ODP, 'Estatus');
  update_('ODP', o, ch);
  recalcODP_(o.Folio);
  return { Folio: o.Folio };
}

function odpActiva_(folio) {
  const o = mustFind_('ODP', 'Folio', req_(folio, 'ODP'), 'ODP');
  if (esHistorica_(o)) throw new Error('La ' + o.Folio + ' es histórica (cargada de VENTAS/BASE): solo consulta. Su producción y venta ya están en el Dashboard.');
  if (o.Estatus === 'Cerrada' || o.Estatus === 'Cancelada') throw new Error('La ' + o.Folio + ' está ' + o.Estatus.toLowerCase() + '.');
  return o;
}

function a_consumir(u, p) {
  need_(u, 'consumo');
  const o = odpActiva_(p.ODP);
  const m = mustFind_('Materiales', 'Clave', req_(p.Clave, 'Material'), 'Material');
  const k = salida_(m.Clave, num_(p.Cantidad), fecha_(p.Fecha, 'Fecha'), 'SALIDA', 'Consumo ' + o.Folio, o.Folio, u, p.Notas);
  if (o.Estatus === 'Abierta') update_('ODP', o, { Estatus: 'En producción' });
  recalcODP_(o.Folio);
  return { ID: k.ID };
}

function a_devolver(u, p) {
  need_(u, 'consumo');
  const o = odpActiva_(p.ODP);
  const m = mustFind_('Materiales', 'Clave', req_(p.Clave, 'Material'), 'Material');
  const cant = num_(p.Cantidad);
  let q = 0, imp = 0;
  read_('Kardex').forEach(function (k) {
    if (str_(k.ODP) !== str_(o.Folio) || str_(k.Clave) !== m.Clave) return;
    if (k.Tipo === 'SALIDA') { q += num_(k.Cantidad); imp += num_(k.Importe); }
    if (k.Tipo === 'DEVOLUCION') { q -= num_(k.Cantidad); imp -= num_(k.Importe); }
  });
  if (cant <= 0) throw new Error('Cantidad inválida.');
  if (cant > q + 1e-6) throw new Error('En esta ODP solo hay ' + r2_(q) + ' ' + m.Unidad + ' consumidos de ' + m.Clave + '.');
  const k = entrada_(m.Clave, cant, q > 0 ? imp / q : 0, fecha_(p.Fecha, 'Fecha'), 'Devolución ' + o.Folio, 'DEVOLUCION', 'Devolución ' + o.Folio, o.Folio, u, p.Notas);
  recalcODP_(o.Folio);
  return { ID: k.ID };
}

function a_agregarCosto(u, p) {
  needAny_(u, ['odp', 'fin']);
  const o = odpActiva_(p.ODP);
  const cant = str_(p.Cantidad) === '' ? 1 : num_(p.Cantidad), cu = num_(p.CostoUnit);
  if (cant <= 0 || cu < 0) throw new Error('Cantidad o costo inválido.');
  const c = insert_('ODPCostos', { ID: seq_('SEQ_COSTO', 'OC-', 6), ODP: o.Folio, Fecha: fecha_(p.Fecha, 'Fecha'), Tipo: inList_(p.Tipo, TIPOS_COSTO, 'Tipo'),
                                   Concepto: req_(p.Concepto, 'Concepto'), Cantidad: cant, CostoUnit: cu, Importe: r2_(cant * cu), CompraID: '', Usuario: u.email });
  recalcODP_(o.Folio);
  return clean_(c);
}

function a_anularCosto(u, p) {
  needAny_(u, ['odp', 'fin']);
  const c = mustFind_('ODPCostos', 'ID', p.ID, 'Costo');
  if (c.CompraID) throw new Error('Este costo viene de la compra ' + c.CompraID + '; cancela la compra en su lugar.');
  odpActiva_(c.ODP);
  update_('ODPCostos', c, { Importe: 0, Concepto: 'ANULADO · ' + c.Concepto });
  recalcODP_(c.ODP);
  return true;
}

// ==================== FACTURAS / CUENTAS POR COBRAR ====================
function a_facturas(u) { needAny_(u, ['cxc', 'cxc_ver', 'facturas']); return conVenc_(scope_(u, read_('Facturas')), hoy_()).reverse(); }

function a_facturaDetalle(u, p) {
  needAny_(u, ['cxc', 'cxc_ver', 'facturas']);
  const f = mustFind_('Facturas', 'ID', p.ID, 'Factura'); ownOr_(u, f);
  return { factura: clean_(f), cobros: read_('Cobros').filter(function (c) { return c.FacturaID === f.ID; }).map(clean_) };
}

function a_saveFactura(u, p) {
  need_(u, 'facturas');
  const folio = req_(p.FolioSAT, 'Folio / UUID').toUpperCase();
  if (read_('Facturas').some(function (f) { return str_(f.FolioSAT).toUpperCase() === folio && f.Estatus !== 'Cancelada'; }))
    throw new Error('Ya existe una factura con el folio ' + folio + '.');
  let cli, odp = null;
  if (str_(p.ODP)) {
    odp = mustFind_('ODP', 'Folio', p.ODP, 'ODP');
    if (odp.Estatus === 'Cancelada') throw new Error('La ODP está cancelada.');
    cli = mustFind_('Clientes', 'ID', odp.ClienteID, 'Cliente');
  } else cli = mustFind_('Clientes', 'ID', req_(p.ClienteID, 'Cliente'), 'Cliente');
  const sub = r2_(num_(p.Subtotal));
  if (sub <= 0) throw new Error('Captura el subtotal.');
  const iva = str_(p.IVA) !== '' ? r2_(num_(p.IVA)) : r2_(sub * ivaRate_());
  const fecha = fecha_(p.Fecha, 'Fecha'), total = r2_(sub + iva);
  const f = insert_('Facturas', {
    ID: seq_('SEQ_FACTURA', 'FV-', 5), Fecha: fecha, FolioSAT: folio, ClienteID: cli.ID, Cliente: cli.Nombre,
    Comercial: odp ? odp.Comercial : str_(cli.Comercial).toLowerCase(), ODP: odp ? odp.Folio : '', Subtotal: sub, IVA: iva, Total: total,
    Vencimiento: addDays_(fecha, num_(cli.DiasCredito)), Cobrado: 0, Saldo: total, Estatus: 'Pendiente', Notas: str_(p.Notas),
  });
  if (odp) {
    const ch = { Factura: str_(odp.Factura) ? str_(odp.Factura) + ', ' + folio : folio };
    if (['Abierta', 'En producción', 'Terminada'].indexOf(odp.Estatus) >= 0) ch.Estatus = 'Facturada';
    update_('ODP', odp, ch);
    recalcODP_(odp.Folio);
  }
  return clean_(f);
}

function a_cancelarFactura(u, p) {
  need_(u, 'facturas');
  const f = mustFind_('Facturas', 'ID', p.ID, 'Factura');
  if (f.Estatus === 'Cancelada') throw new Error('Ya está cancelada.');
  if (num_(f.Cobrado) > 0) throw new Error('Tiene cobros registrados; no se puede cancelar.');
  update_('Facturas', f, { Estatus: 'Cancelada', Saldo: 0, Notas: (str_(f.Notas) + ' | Cancelada: ' + str_(p.Motivo)).trim() });
  if (f.ODP) recalcODP_(f.ODP);
  return true;
}

function a_registrarCobro(u, p) {
  need_(u, 'cxc');
  const f = mustFind_('Facturas', 'ID', p.FacturaID, 'Factura');
  if (f.Estatus === 'Cancelada') throw new Error('La factura está cancelada.');
  const monto = r2_(num_(p.Monto));
  if (monto <= 0) throw new Error('Monto inválido.');
  if (monto > num_(f.Saldo) + 0.01) throw new Error('El cobro excede el saldo (' + r2_(num_(f.Saldo)) + ').');
  insert_('Cobros', { ID: seq_('SEQ_COBRO', 'CB-', 5), Fecha: fecha_(p.Fecha, 'Fecha'), FacturaID: f.ID, Monto: monto, Referencia: str_(p.Referencia), Usuario: u.email });
  const cob = r2_(num_(f.Cobrado) + monto), saldo = r2_(num_(f.Total) - cob);
  const r = update_('Facturas', f, { Cobrado: cob, Saldo: Math.max(0, saldo), Estatus: saldo <= 0.009 ? 'Pagada' : 'Parcial' });
  if (f.ODP) recalcODP_(f.ODP);   // el cobro cambia el estatus en VENTAS
  return clean_(r);
}

// ==================== REPORTE DE VENTAS CON MERMA ====================
function a_reporteVentas(u, p) {
  need_(u, 'reportes');
  const hoy = hoy_();
  const desde = str_(p.desde) || hoy.slice(0, 8) + '01', hasta = str_(p.hasta) || hoy;
  const nom = {}; read_('Usuarios').forEach(function (x) { nom[str_(x.Email).toLowerCase()] = str_(x.Nombre); });
  const rows = read_('ODP').filter(function (o) { return o.Estatus !== 'Cancelada' && inRange_(o.Fecha, desde, hasta); }).map(function (o) {
    return { Folio: o.Folio, Fecha: o.Fecha, Cliente: o.Cliente, Comercial: nom[str_(o.Comercial).toLowerCase()] || o.Comercial, Descripcion: o.Descripcion, Estatus: o.Estatus,
             Factura: o.Factura, Venta: r2_(ventaODP_(o)), Facturado: num_(o.Facturado), CostoMaterial: num_(o.CostoMaterial), CostoTinta: num_(o.CostoTinta),
             CostoMO: num_(o.CostoMO), CostoMaquila: num_(o.CostoMaquila), CostoOtros: num_(o.CostoOtros), CostoTotal: num_(o.CostoTotal),
             Utilidad: num_(o.Utilidad), Margen: num_(o.Margen), M2Vendidos: num_(o.M2Vendidos), M2Usados: num_(o.M2Usados),
             MermaM2: num_(o.MermaM2), MermaPct: num_(o.MermaPct), CostoMerma: num_(o.CostoMerma) };
  });
  function tot(list) {
    const t = {}; ['Venta', 'Facturado', 'CostoMaterial', 'CostoTinta', 'CostoMO', 'CostoMaquila', 'CostoOtros', 'CostoTotal', 'Utilidad', 'M2Vendidos', 'M2Usados', 'MermaM2', 'CostoMerma']
      .forEach(function (k) { t[k] = r2_(sum_(list, k)); });
    t.Margen = t.Venta ? r4_(t.Utilidad / t.Venta) : 0; t.MermaPct = t.M2Usados ? r4_(t.MermaM2 / t.M2Usados) : 0; t.ODPs = list.length;
    return t;
  }
  function agrupa(k) {
    const g = {}; rows.forEach(function (r) { const key = str_(r[k]) || '(sin asignar)'; (g[key] = g[key] || []).push(r); });
    return Object.keys(g).map(function (key) { return Object.assign({ Grupo: key }, tot(g[key])); }).sort(function (a, b) { return b.Venta - a.Venta; });
  }
  return { desde: desde, hasta: hasta, rows: rows, total: tot(rows), porCliente: agrupa('Cliente'), porComercial: agrupa('Comercial') };
}

// ==================== ADMINISTRACIÓN ====================
function a_usuarios(u) { need_(u, '*'); return read_('Usuarios').map(clean_); }

function a_saveUsuario(u, p) {
  need_(u, '*');
  const email = req_(p.Email, 'Correo').toLowerCase();
  const data = { Nombre: req_(p.Nombre, 'Nombre'), Rol: inList_(str_(p.Rol).toUpperCase(), Object.keys(ROLES_ERP), 'Rol'), Activo: str_(p.Activo).toUpperCase() === 'NO' ? 'NO' : 'SI',
                 PrefijoCot: str_(p.PrefijoCot).toUpperCase().replace(/[^A-Z0-9-]/g, ''),
                 TipoComision: COM_TIPOS.indexOf(str_(p.TipoComision).toUpperCase()) >= 0 ? str_(p.TipoComision).toUpperCase() : '' };
  const ex = find_('Usuarios', 'Email', email);
  if (ex) {
    const quedaAdmin = read_('Usuarios').some(function (x) { return x !== ex && str_(x.Rol).toUpperCase() === 'ADMIN' && str_(x.Activo).toUpperCase() !== 'NO'; });
    if (str_(ex.Rol).toUpperCase() === 'ADMIN' && (data.Rol !== 'ADMIN' || data.Activo === 'NO') && !quedaAdmin) throw new Error('Debe quedar al menos un ADMIN activo.');
    return clean_(update_('Usuarios', ex, data));
  }
  data.Email = email;
  return clean_(insert_('Usuarios', data));
}

function a_config(u) { need_(u, '*'); return read_('Config').filter(function (c) { return str_(c.Clave).indexOf('SEQ_') !== 0; }).map(clean_); }

function a_saveConfig(u, p) {
  need_(u, '*');
  const c = mustFind_('Config', 'Clave', p.Clave, 'Parámetro');
  return clean_(update_('Config', c, { Valor: str_(p.Valor) }));
}

// ==================== PDF (formatos Bigfoot) ====================
function a_pdfCot(u, p) {
  needAny_(u, ['crm', 'crm_ver']);
  const c = mustFind_('Cotizaciones', 'Folio', p.Folio, 'Cotización'); ownOr_(u, c);
  const html = htmlCot_(c, lineasDe_('CotDetalle', 'Folio', c.Folio));
  return pdfOut_(html, 'Cotizacion ' + c.Folio + ' - ' + (str_(c.Proyecto) || str_(c.Cliente)));
}

function a_pdfODP(u, p) {
  need_(u, 'odp_ver');
  const o = mustFind_('ODP', 'Folio', p.Folio, 'ODP'); ownOr_(u, o);
  const html = htmlODP_(o, lineasDe_('ODPDetalle', 'ODP', o.Folio));
  return pdfOut_(html, 'ODP ' + o.Folio + ' - ' + (str_(o.Proyecto) || str_(o.Cliente)));
}

/** El convertidor de PDF de Google ignora "background:" en estilos; se agrega bgcolor/background-color. */
function pdfColor_(html) {
  return html.replace(/<td([^>]*?) style="([^"]*?)background:(#[0-9a-fA-F]{3,6});/g, '<td$1 bgcolor="$3" style="$2background-color:$3;');
}
function pdfOut_(html, nombre) {
  const name = nombre.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.pdf';
  const pdf = Utilities.newBlob(pdfColor_(html), 'text/html', 'doc.html').getAs('application/pdf');
  return { name: name, b64: Utilities.base64Encode(pdf.getBytes()), html: html };
}

function h_(v) {
  return str_(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/\n/g, '<br>');
}
function mon_(n) {
  n = r2_(num_(n)); const p = Math.abs(n).toFixed(2).split('.');
  return (n < 0 ? '-' : '') + '$' + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1];
}
function cifra_(n, d) { n = num_(n); if (!n) return ''; const f = Math.pow(10, d == null ? 2 : d); return String(Math.round(n * f) / f); }
function fechaTxt_(s) { const d = toDate_(s); return d ? Utilities.formatDate(d, tz_(), 'dd/MM/yyyy') : str_(s); }
function nombreUsuario_(email) { const x = find_('Usuarios', 'Email', email); return x && str_(x.Nombre) ? str_(x.Nombre) : str_(email); }

function htmlCot_(c, lin) {
  const B = '#1d3e81', O = '#df4b12';
  if (!lin.length) lin = [{ Descripcion: c.Descripcion, Cantidad: 1, PrecioUnit: num_(c.Subtotal) + num_(c.Descuento), Importe: num_(c.Subtotal) + num_(c.Descuento) }];
  const bruto = r2_(sum_(lin, 'Importe')), des = num_(c.Descuento);
  const lab = 'color:' + B + ';font-weight:bold;font-style:italic;';
  const head = 'background:' + B + ';color:#fff;font-weight:bold;font-style:italic;text-align:center;padding:4px;';
  let h = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>' +
    'body{font-family:Arial,Helvetica,sans-serif;font-size:9pt;color:#222;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}table{border-collapse:collapse}td{vertical-align:top;font-size:9pt;font-family:Arial,Helvetica,sans-serif}' +
    '</style></head><body>';
  // encabezado
  h += '<table width="100%"><tr><td width="60%"><img src="' + IMG_.logo + '" style="height:48px"></td>' +
    '<td width="40%" align="right"><table width="150"><tr><td style="' + head + '">Folio</td></tr>' +
    '<tr><td style="border:1px solid ' + B + ';text-align:center;padding:4px;font-weight:bold">' + h_(c.Folio) + '</td></tr></table></td></tr></table>';
  // datos
  h += '<table width="100%" style="margin-top:14px"><tr><td width="62%"><table width="100%">' +
    '<tr><td width="24%" style="background:' + B + ';color:#fff;font-weight:bold;font-style:italic;padding:4px">Proyecto</td>' +
    '<td style="background:' + B + ';color:#fff;padding:4px">' + h_(c.Proyecto || c.Descripcion) + '</td></tr>' +
    '<tr><td style="' + lab + 'padding:3px 4px">Cliente</td><td style="padding:3px 4px">' + h_(c.Cliente) + '</td></tr>' +
    '<tr><td style="' + lab + 'padding:3px 4px">Razón Social</td><td style="padding:3px 4px">' + h_(c.RazonSocial) + '</td></tr>' +
    '<tr><td style="' + lab + 'padding:3px 4px">Ejecutivo</td><td style="padding:3px 4px">' + h_(nombreUsuario_(c.Comercial)) + '</td></tr>' +
    '</table></td><td width="38%" align="right" style="vertical-align:bottom"><span style="' + lab + '">Fecha</span>&nbsp; ' + fechaTxt_(c.Fecha) + '</td></tr></table>';
  // partidas
  h += '<table width="100%" style="margin-top:14px"><tr>' +
    '<td width="46%" style="' + head + '">Descripción</td><td width="12%" style="' + head + '">Medidas</td>' +
    '<td width="11%" style="' + head + '">Cantidad</td><td width="15%" style="' + head + '">Precio Unit.</td>' +
    '<td width="16%" style="' + head.replace(B, O) + '">Total</td></tr>';
  lin.forEach(function (l) {
    const td = 'style="background:#f2f2f2;padding:6px 4px;border-bottom:1px solid #fff;';
    h += '<tr><td ' + td + '">' + h_(l.Descripcion) + (str_(l.Detalle) ? '<br><span style="font-size:7.5pt;color:#555">' + h_(l.Detalle) + '</span>' : '') + '</td>' +
      '<td ' + td + 'text-align:center">' + (num_(l.Ancho) && num_(l.Alto) ? cifra_(l.Ancho, 3) + ' X ' + cifra_(l.Alto, 3) : '') + '</td>' +
      '<td ' + td + 'text-align:center">' + cifra_(l.Cantidad, 2) + '</td>' +
      '<td ' + td + 'text-align:right">' + mon_(l.PrecioUnit) + '</td>' +
      '<td ' + td + 'text-align:right">' + mon_(l.Importe) + '</td></tr>';
  });
  h += '</table>';
  // terminados + totales
  const tr = function (l, v, b) { return '<tr><td style="text-align:right;padding:3px 8px;' + (b ? 'font-weight:bold;' : '') + '">' + l + '</td><td style="text-align:right;padding:3px 4px;' + (b ? 'font-weight:bold;border-top:1px solid ' + B + ';' : '') + '">' + v + '</td></tr>'; };
  h += '<table width="100%" style="margin-top:4px"><tr><td width="62%"><table width="100%"><tr><td style="' + head + '">Terminados y observaciones</td></tr>' +
    '<tr><td style="padding:5px 4px;font-size:8.5pt">' + h_(c.Terminados) + '</td></tr></table></td>' +
    '<td width="38%"><table width="100%">' + tr('Subtotal', mon_(bruto)) + (des ? tr('Descuento', '-' + mon_(des)) : '') +
    tr('IVA', mon_(c.IVA)) + tr('Total', mon_(c.Total), true) + '</table></td></tr></table>';
  // términos, banco, marca de agua
  h += '<table width="100%" style="margin-top:22px"><tr><td width="58%">' +
    '<div style="' + lab + 'margin-bottom:4px">Términos y Condiciones</div><div style="font-size:7.5pt;line-height:1.35">' + h_(cfg_('COT_TERMINOS', TERMINOS_DEF)) + '</div>' +
    '<div style="' + lab + 'margin:18px 0 4px">Datos para depósito o transferencia bancaria</div><div style="font-size:8pt;line-height:1.6">' +
    'BANCO: ' + h_(cfg_('COT_BANCO', '')) + '<br>CLABE: ' + h_(cfg_('COT_CLABE', '')) + '<br>CUENTA: ' + h_(cfg_('COT_CUENTA', '')) + '</div></td>' +
    '<td width="42%" align="center" style="vertical-align:middle"><img src="' + IMG_.marca + '" style="width:150px"></td></tr></table>';
  h += '<div style="text-align:center;margin-top:40px"><img src="' + IMG_.pie + '" style="width:430px"></div>';
  return h + '</body></html>';
}

function htmlODP_(o, lin) {
  const B = '#1d3e81', L = '#d2d2e5', BD = 'border:1px solid #9a9a9a;';
  const lb = function (t, cs) { return '<td' + (cs ? ' colspan="' + cs + '"' : '') + ' style="' + BD + 'background:' + L + ';font-weight:bold;text-align:center;padding:5px 2px">' + t + '</td>'; };
  const vl = function (t, cs, al) { return '<td' + (cs ? ' colspan="' + cs + '"' : '') + ' style="' + BD + 'text-align:' + (al || 'center') + ';padding:3px 3px">' + (t === '' || t == null ? '&nbsp;' : t) + '</td>'; };
  const band = function (t) { return '<tr><td colspan="9" style="' + BD + 'background:' + B + ';color:#fff;font-weight:bold;text-align:center;padding:4px">' + t + '</td></tr>'; };
  let h = '<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{font-family:Arial,Helvetica,sans-serif;font-size:7pt;color:#111;margin:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}table{border-collapse:collapse}td{vertical-align:middle;font-size:7pt;font-family:Arial,Helvetica,sans-serif}</style></head><body>';
  h += '<table width="100%"><tr><td width="70%"><img src="' + IMG_.logo + '" style="height:46px"></td><td width="30%" align="right">' +
    '<table width="130"><tr><td style="background:' + B + ';color:#fff;font-weight:bold;font-size:6.5pt;text-align:center;padding:3px">FOLIO CONSECUTIVO</td></tr>' +
    '<tr><td style="border:1px solid ' + B + ';color:#e00000;font-weight:bold;font-size:14pt;text-align:center;padding:4px">' + h_(o.Folio) + '</td></tr></table></td></tr></table>';
  h += '<table width="100%" style="margin-top:10px">' +
    '<tr><td width="12%"></td><td width="7%"></td><td width="7%"></td><td width="8%"></td><td width="15%"></td><td width="13%"></td><td width="13%"></td><td width="15%"></td><td width="10%"></td></tr>';
  h += band('ORDEN DE PRODUCCIÓN');
  const ent = [fechaTxt_(o.FechaEntrega), h_(o.HorarioEntrega)].filter(String).join(' ');
  h += '<tr>' + lb('CLIENTE') + vl(h_(o.Cliente), 4) + lb('FECHA DE ENTRADA') + vl(fechaTxt_(o.Fecha)) + lb('FECHA Y HORARIO DE ENTREGA') + vl(ent) + '</tr>';
  h += '<tr>' + lb('PROYECTO') + vl(h_(o.Proyecto || o.Descripcion), 4) + lb('RECOLECTA CLIENTE') + vl(h_(o.RecolectaCliente)) + lb('DIRECCIÓN DE ENTREGA') + vl(h_(o.DireccionEntrega)) + '</tr>';
  h += '<tr>' + lb('DOMICILIO') + vl(h_(o.Domicilio), 8, 'left') + '</tr>';
  h += '<tr>' + lb('COLONIA') + vl(h_(o.Colonia), 4) + lb('CIUDAD') + vl(h_(o.Ciudad)) + lb('TELÉFONO') + vl(h_(o.Telefono)) + '</tr>';
  h += '<tr>' + lb('C.P.') + vl(h_(o.CP), 4) + lb('ESTADO') + vl(h_(o.Estado)) + lb('EMAIL') + vl(h_(o.Email)) + '</tr>';
  h += '<tr>' + lb('EJECUTIVO COMERCIAL') + vl(h_(nombreUsuario_(o.Comercial)), 5) + lb('RECIBE EN PRODUCCIÓN') + vl(h_(o.RecibeProduccion), 2) + '</tr>';
  h += '<tr>' + lb('PIEZAS') + lb('ANCHO') + lb('ALTO') + lb('TOTAL M2') + lb('MATERIAL') + lb('MÁQUINA') + lb('ARCHIVO') + lb('ACABADOS Y TERMINADOS', 2) + '</tr>';
  const n = Math.max(10, lin.length);
  for (let i = 0; i < n; i++) {
    const l = lin[i] || {};
    h += '<tr>' + vl(cifra_(l.Piezas, 2)) + vl(num_(l.Ancho) ? num_(l.Ancho).toFixed(2) : '') + vl(num_(l.Alto) ? num_(l.Alto).toFixed(2) : '') +
      vl(num_(l.M2) ? num_(l.M2).toFixed(3) : '') + vl(h_(l.Material)) + vl(h_(l.Maquina)) + vl(h_(l.Archivo)) + vl(h_(l.Acabados), 2) + '</tr>';
  }
  h += '<tr>' + lb('TOTAL M2') + vl('') + vl('') + vl('<b>' + num_(lin.length ? sum_(lin, 'M2') : o.M2Vendidos).toFixed(3) + '</b>') + vl('', 5) + '</tr>';
  h += band('IMPRESOR');
  h += '<tr>' + lb('NOMBRE / IMPRESOR:', 2) + vl('', 7) + '</tr>';
  h += '<tr>' + lb('TIPO DE MATERIAL', 2) + lb('ANCHO DE MATERIAL', 3) + lb('METROS LINEALES', 2) + lb('CANTIDAD UTILIZADA') + lb('% MERMA') + '</tr>';
  for (let j = 0; j < 5; j++) h += '<tr>' + vl('', 2) + vl('', 3) + vl('', 2) + vl('') + vl('') + '</tr>';
  h += '<tr>' + lb('TOTAL', 2) + vl('', 3) + vl('', 2) + vl('') + vl('') + '</tr>';
  h += '<tr><td colspan="9" style="' + BD + 'height:46px;vertical-align:bottom;text-align:center">______________________________________________________</td></tr>';
  h += '<tr><td colspan="9" style="' + BD + 'font-weight:bold;text-align:center;padding:3px">FIRMA Y NOMBRE DE QUIÉN RECIBE</td></tr>';
  h += '</table></body></html>';
  return h;
}

const IMG_ = {
  logo: 'data:image/png;base64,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',
  pie: 'data:image/png;base64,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',
  marca: 'data:image/png;base64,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'
};

// ==================== HOJAS DEL ERP DENTRO DEL ARCHIVO BASE ====================
const PREF = 'ERP_';
function ss_() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sh_(n) {
  const s = ss_().getSheetByName(PREF + n);
  if (!s) throw new Error('Falta la hoja "' + PREF + n + '". Corre Produccion > Instalar / verificar hojas.');
  return s;
}

/** Numero de ODP mas alto que ya existe en VENTAS/BASE: el ERP sigue el consecutivo desde ahi.
 *  Un renglon con un numero absurdo (un dedazo como 69773 entre 7049) no cuenta: se descartan los que se disparan. */
function maxOdp_() {
  const nums = [];
  try { _leerVentas_().forEach(function (v) { if (/^\d+$/.test(str_(v.odp))) nums.push(Number(v.odp)); }); } catch (e) {}
  try { _leerBase_().forEach(function (b) { if (/^\d+$/.test(str_(b.orden))) nums.push(Number(b.orden)); }); } catch (e) {}
  nums.sort(function (a, b) { return b - a; });
  while (nums.length > 1 && nums[0] > nums[1] + 500) nums.shift();
  return nums.length ? nums[0] : 0;
}

/** Crea / repara las hojas ERP_*, parametros y usuarios iniciales. Seguro de correr varias veces. */
function instalar() {
  fixSheets_(ss_());
  resetCache_();
  if (!find_('Config', 'Clave', 'PREFIJO_ODP')) insert_('Config', { Clave: 'PREFIJO_ODP', Valor: '', Descripcion: 'Prefijo del consecutivo de producción (vacío = solo número)' });
  if (!find_('Config', 'Clave', 'CONSEC_ODP')) insert_('Config', { Clave: 'CONSEC_ODP', Valor: String(maxOdp_() + 1), Descripcion: 'Siguiente número de ODP (continúa tu consecutivo de VENTAS)' });
  CONFIG_DEFAULTS.forEach(function (c) { if (!find_('Config', 'Clave', c[0])) insert_('Config', { Clave: c[0], Valor: c[1], Descripcion: c[2] }); });
  if (read_('Usuarios').length === 0) {
    (ROLES.MASTER || []).forEach(function (e) {
      insert_('Usuarios', { Email: String(e).toLowerCase(), Nombre: String(e).split('@')[0], Rol: 'ADMIN', Activo: 'SI', PrefijoCot: '' });
    });
  }
  unirUsuarios_();
  if (read_('Acabados').length === 0) insertMany_('Acabados', ACABADOS_INICIALES.concat(ACABADOS_V13).map(function (a) { return { Nombre: a[0], Unidad: a[1], Costo: a[2], Incremento: a[3], Activo: 'SI' }; }));
  if (!find_('Config', 'Clave', 'ACABADOS_V13')) {   // una sola vez: regresan SOLO REFILADO y COSTURA
    ACABADOS_V13.forEach(function (a) { if (!find_('Acabados', 'Nombre', a[0])) insert_('Acabados', { Nombre: a[0], Unidad: a[1], Costo: a[2], Incremento: a[3], Activo: 'SI' }); });
    insert_('Config', { Clave: 'ACABADOS_V13', Valor: '1', Descripcion: 'Marca interna: acabados SOLO REFILADO y COSTURA agregados' });
  }
  try { _limpiaCacheCatalogos_(); } catch (e) { /* nada */ }
  PropertiesService.getScriptProperties().setProperty('ERP_SCHEMA_VER', SCHEMA_VER);
  return 'ERP listo: hojas ' + Object.keys(SCHEMA).length + ', consecutivo ODP desde ' + cfg_('CONSEC_ODP', '?') + '.';
}
/** Un correo = un usuario. Si esta repetido se queda el renglon con nombre propio (no el derivado del correo, como «danielpaax»),
 *  se le completan los datos vacios con los del repetido (p. ej. el tipo de comision) y se borran los demas. */
function unirUsuarios_() {
  resetCache_();
  const grupos = {};
  read_('Usuarios').forEach(function (u) { const k = str_(u.Email).toLowerCase(); if (k) (grupos[k] = grupos[k] || []).push(u); });
  let n = 0;
  Object.keys(grupos).forEach(function (k) {
    const g = grupos[k]; if (g.length < 2) return;
    const local = k.split('@')[0].toLowerCase();
    const puntos = function (u) { return (str_(u.Nombre).toLowerCase() !== local ? 4 : 0) + (str_(u.PrefijoCot) ? 2 : 0) + (str_(u.Activo).toUpperCase() !== 'NO' ? 1 : 0); };
    g.sort(function (a, b) { return puntos(b) - puntos(a) || a._row - b._row; });
    const keep = g[0], ch = {};
    ['Rol', 'PrefijoCot', 'TipoComision'].forEach(function (c) { if (!str_(keep[c])) { const o = g.slice(1).filter(function (x) { return str_(x[c]); })[0]; if (o) ch[c] = o[c]; } });
    if (Object.keys(ch).length) update_('Usuarios', keep, ch);
    g.slice(1).map(function (x) { return x._row; }).sort(function (a, b) { return b - a; }).forEach(function (r) { sh_('Usuarios').deleteRow(r); n++; });
    cacheBump_('Usuarios'); resetCache_();
  });
  return n;
}
function schemaAlDia_() { return PropertiesService.getScriptProperties().getProperty('ERP_SCHEMA_VER') === SCHEMA_VER && !!ss_().getSheetByName(PREF + 'Config'); }
/** Instala o repara las hojas si el esquema cambio. La pantalla lanza varias consultas a la vez: sin candado dos de ellas intentaban crear
 *  la misma hoja y una fallaba con "Ya existe una hoja con el nombre…". Quien ya tiene el candado (acciones de escritura) pasa true. */
function asegura_(yaTengoCandado) {
  if (schemaAlDia_()) return;
  let l = null;
  if (!yaTengoCandado) { l = LockService.getScriptLock(); l.waitLock(60000); }
  try {
    resetCache_();
    if (schemaAlDia_()) return;
    instalar();
  } finally { if (l) { try { l.releaseLock(); } catch (_) {} } }
}

// ==================== QUIEN ERES EN EL ERP ====================
/** Rol ERP de una sesion de la intranet, o null si no tiene acceso al ERP.
 *  MASTER = ADMIN; si no, la hoja ERP_Usuarios; si no, la hoja ACCESOS (area erp). Enlaces personales: no. */
function rolDe(ses) {
  if (!ses || !ses.correo) return null;
  if (ses.rol === 'MASTER') return 'ADMIN';
  if (ses.porClave) return ses.rol === 'SOCIO' ? 'DIRECCION' : null;   // enlace de socio: consulta (los enlaces nunca escriben)
  const correo = String(ses.correo).toLowerCase();
  if (ss_().getSheetByName(PREF + 'Usuarios')) {
    const x = read_('Usuarios').find(function (r) { return str_(r.Email).toLowerCase() === correo && str_(r.Activo).toUpperCase() !== 'NO'; });
    if (x) { const rol = str_(x.Rol).toUpperCase(); return ROLES_ERP[rol] ? rol : null; }
  }
  const ac = _accesoDeCorreo_(correo);
  if (ac && ac.areas.indexOf('erp') >= 0) return (ac.niveles && ac.niveles.erp !== undefined ? ac.niveles.erp >= 2 : ac.capturar) ? 'COMERCIAL' : 'CONSULTA';
  if (ses.rol === 'SOCIO') return 'DIRECCION';
  return null;
}
/** Nivel de permiso de la persona en el ERP: 1 ver, 2 escribir (crear), 3 editar (modificar y eliminar).
 *  Lo fija la hoja ACCESOS (modulo Administracion); sin ese dato, el rol de ERP_Usuarios manda (3) y un socio solo ve (1). */
function nivel(ses) {
  if (!ses || !ses.correo) return 0;
  if (ses.rol === 'MASTER' && !ses.porClave) return 3;
  if (ses.porClave) return 1;
  const ac = _accesoDeCorreo_(String(ses.correo).toLowerCase());
  if (ac && ac.niveles && ac.niveles.erp !== undefined) return ac.niveles.erp;
  return ses.rol === 'SOCIO' ? 1 : 3;
}

/** Que nivel pide cada accion: 1 consultar, 2 crear, 3 modificar / eliminar / cancelar / administrar. */
function claseAccion(accion, p) {
  p = p || {};
  if (LECTURAS[accion]) return 1;
  const existe = function (k) { return str_(p[k]) !== ''; };
  switch (accion) {
    case 'saveCliente': case 'saveProveedor': return existe('ID') ? 3 : 2;
    case 'saveCot': case 'saveODP': return existe('Folio') ? 3 : 2;
    case 'saveMaterial': return existe('Clave') && find_('Materiales', 'Clave', p.Clave) ? 3 : 2;
    case 'saveTarifa': return existe('MaterialOriginal') ? 3 : 2;
    case 'saveSeg': case 'aprobarCot': case 'consumir': case 'agregarCosto': case 'saveFactura': case 'registrarCobro': case 'saveCompra': case 'registrarPago':
    case 'conteo': case 'registrarProduccion': return 2;
    case 'saveNeg': case 'moveNeg': case 'perdidoNeg': case 'negLigarCot': case 'negComentar': case 'negSubir': case 'negSubirInicio': case 'negSubirParte': case 'negEliminarArchivo': case 'negLigarODP': case 'odpLigarCot': case 'clasificarOC': return 2;
    case 'saveOC': return existe('ID') ? 3 : 2;
    case 'negChatEnviar': case 'negChatInvitar': case 'negChatQuitar': return 2;
    case 'notifLeer': return 1;
    case 'savePagoNeg': case 'negSubirPago': case 'comMover': case 'comCliente': case 'saveAct': case 'moveAct': case 'actChecklist': case 'delAct': case 'actComentar': case 'actSubir': return 2;
    default: return 3;   // aprobarCot, devolver, anular*, cancelar*, deleteTarifa, saveUsuario, saveConfig...
  }
}

function usuarioDe_(ses) {
  const rol = rolDe(ses);
  if (!rol) throw new Error('Sin autorizacion para esta accion.');
  let nombre = ses.correo;
  if (ss_().getSheetByName(PREF + 'Usuarios')) {
    const x = read_('Usuarios').find(function (r) { return str_(r.Email).toLowerCase() === String(ses.correo).toLowerCase(); });
    if (x && str_(x.Nombre)) nombre = str_(x.Nombre);
  }
  const em = String(ses.correo).toLowerCase();
  return { email: em, nombre: nombre, rol: rol, nivel: nivel(ses), adminCom: ss_().getSheetByName(PREF + 'Config') ? esAdminCom_(em) : false, supNeg: ss_().getSheetByName(PREF + 'Config') ? esSupNeg_(em) : false };
}

// ==================== PRODUCCION (BASE) Y VENTAS (dashboard) ====================
function a_catalogosProd(u) {
  needAny_(u, ['prod', 'odp', 'odp_ver', 'crm', 'crm_ver']);
  const c = _leerCatalogos_(), out = {};
  ['MAQUINA', 'PROCESO', 'MATERIAL', 'UNIDAD', 'ORIGEN', 'MOTIVO_PARO', 'TURNO', 'OPERADOR', 'ACABADO', 'REIMPRESION', 'TIPO_PROYECTO', 'VENDEDOR']
    .forEach(function (k) { out[k] = c[k] || []; });
  out.IMPRESIONES = IMPRESIONES;
  return out;
}

function a_produccionODP(u, p) {
  need_(u, 'odp_ver');
  const o = mustFind_('ODP', 'Folio', p.Folio, 'ODP'); ownOr_(u, o);
  const ids = esHistorica_(o) ? str_(o.BaseIDs).split(',') : null;   // las historicas se ligan por ID de BASE
  const rows = _leerBase_().filter(function (b) { return ids ? ids.indexOf(String(b.id)) >= 0 : str_(b.orden) === str_(o.Folio); });
  const t = { cant: 0, merma: 0, horas: 0 };
  rows.forEach(function (b) { t.cant += b.cant; t.merma += b.merma; t.horas += b.horas; });
  return { rows: rows.sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; }), tot: { cant: r2_(t.cant), merma: r2_(t.merma), horas: r2_(t.horas) } };
}

/** Un renglon de produccion de una ODP: escribe en BASE (lo que lee el Dashboard) con la ODP en ORDEN. */
function a_registrarProduccion(u, p) {
  need_(u, 'prod');
  const o = odpActiva_(p.ODP);
  const d = {
    fecha: p.fecha || hoy_(), maquina: p.maquina, proceso: p.proceso, material: p.material, unidad: p.unidad, cant: p.cant,
    origen: p.origen || 'PLANTA', horas: p.horas, merma: p.merma, paro: p.paro, turno: p.turno, operador: p.operador,
    reimp: p.reimp || 'NO', nota: p.nota, acabado1: p.acabado1, acabado2: p.acabado2, acabado3: p.acabado3,
    orden: o.Folio, cliente: o.Cliente,
  };
  const r = _guardarTrabajoCore_(d, { correo: u.email });   // toma su propio candado
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    resetCache_();
    const oo = find_('ODP', 'Folio', o.Folio);
    if (oo && oo.Estatus === 'Abierta') update_('ODP', oo, { Estatus: 'En producción' });
    recalcODP_(o.Folio);   // tambien actualiza su renglon en VENTAS
  } finally { lock.releaseLock(); }
  return r;
}

/** Mantiene UN renglon en VENTAS por ODP (alta o actualizacion). Si algo falla no tumba al ERP: queda en BITACORA. */
function ventaSync_(folio) {
  try { ventaSyncCore_(folio); }
  catch (e) { try { _bitacora_('ERP', 'ERP_SYNC_ERROR', str_(folio) + ': ' + ((e && e.message) || e)); } catch (_) {} }
}

/** Produccion (BASE) y costo por tarifa de una ODP: lo que comparten VENTAS y el calculo de la ODP. */
function prodInfo_(o) {
  const f = str_(o.Folio);
  const cats = _leerCatalogos_(), tar = _leerTarifas_();
  const lineas = lineasDe_('ODPDetalle', 'ODP', f);
  const base = _leerBase_().filter(function (b) { return str_(b.orden) === f; });
  const propias = base.filter(function (b) { return str_(b.origen).toUpperCase() !== 'MAQUILA'; });
  const m2 = function (b) { return /^M(T)?2$/i.test(b.unidad); };

  // dominante por cantidad producida
  function dom(campo) {
    const g = {}; propias.forEach(function (b) { if (b[campo]) g[b[campo]] = (g[b[campo]] || 0) + b.cant; });
    let best = '', v = -1; Object.keys(g).forEach(function (k) { if (g[k] > v) { v = g[k]; best = k; } });
    return best;
  }
  const enCat = function (lista, v) { v = str_(v).toUpperCase(); return (lista || []).filter(function (x) { return String(x).toUpperCase() === v; })[0] || ''; };
  const maquina = dom('maquina') || enCat(cats.MAQUINA, (lineas[0] || {}).Maquina);
  let material = dom('material') || enCat(cats.MATERIAL, (lineas[0] || {}).Material);
  const m2p = num_(o.M2Vendidos);
  const prodM2 = propias.filter(m2).reduce(function (s, b) { return s + b.cant + b.merma; }, 0);
  const m2r = prodM2 > 0 ? r2_(prodM2) : 0;

  const obs = ['ERP'];
  let cMat = 0, cMerma = 0;
  const t = material ? _tarifaMat_(material, tar, cats) : null;
  if (t) { material = t.nombre; cMat = r2_(t.c * m2p); cMerma = r2_(t.c * Math.max(m2r - m2p, 0)); if (t.sinTarifa) obs.push('Material sin tarifa: costo de material y merma en cero.'); }
  else { material = '(NO REPORTADO)'; obs.push('Sin material: costo de material y merma en cero.'); }

  if (str_(o.CostoMatFijo) !== '') { cMat = num_(o.CostoMatFijo); cMerma = num_(o.CostoMermaFijo); }   // costo congelado al sustituir un material
  return { cats: cats, tar: tar, base: base, propias: propias, lineas: lineas, maquina: maquina, material: material, m2p: m2p, m2r: m2r, cMat: cMat, cMerma: cMerma, obs: obs };
}

function ventaSyncCore_(folio) {
  const o = find_('ODP', 'Folio', folio); if (!o) return;
  if (esHistorica_(o)) return;   // ya vive en VENTAS: escribirla de nuevo la duplicaria en el Dashboard
  const f = str_(o.Folio);
  _limpiaCacheVentas_();
  const h = _hoja_(CFG.HOJA_VENTAS);
  const ventas = _leerVentas_();
  const ex = ventas.filter(function (v) { return str_(v.odp) === f; })[0];
  if (o.Estatus === 'Cancelada') { if (ex) { h.deleteRow(ex.fila); _limpiaCacheVentas_(); } return; }

  const info = prodInfo_(o);
  const cats = info.cats, tar = info.tar, base = info.base, maquina = info.maquina, material = info.material, m2p = info.m2p, m2r = info.m2r;
  const cMat = info.cMat, cMerma = info.cMerma, obs = info.obs;
  const enCat = function (lista, v) { v = str_(v).toUpperCase(); return (lista || []).filter(function (x) { return String(x).toUpperCase() === v; })[0] || ''; };
  const costos = read_('ODPCostos').filter(function (c) { return str_(c.ODP) === f; });
  const suma = function (tipos) { return r2_(costos.filter(function (c) { return tipos.indexOf(c.Tipo) >= 0; }).reduce(function (s, c) { return s + num_(c.Importe); }, 0)); };
  const venta = r2_(ventaODP_(o));
  const facts = read_('Facturas').filter(function (x) { return str_(x.ODP) === f && x.Estatus !== 'Cancelada'; });
  const factura = facts.map(function (x) { return str_(x.FolioSAT) || str_(x.ID); }).join(' / ');
  const fFactura = facts.length ? facts.map(function (x) { return str_(x.Fecha); }).sort()[0] : '';
  const cobrado = facts.length > 0 && facts.every(function (x) { return num_(x.Saldo) <= 0.009; });

  let vendedor = enCat(cats.VENDEDOR, o.AgenteVentas);
  const us = read_('Usuarios').filter(function (x) { return str_(x.Email).toLowerCase() === str_(o.Comercial).toLowerCase(); })[0];
  if (!vendedor && us) vendedor = enCat(cats.VENDEDOR, us.Nombre);
  const tipoProy = enCat(cats.TIPO_PROYECTO, o.TipoProyecto);
  const fprod = base.length ? base.map(function (b) { return b.fecha; }).sort()[0] : '';
  const cliente = str_(o.Cliente).toUpperCase().replace(/\s+/g, ' ');
  const proyecto = str_(o.Proyecto) || str_(o.Descripcion);

  const campos = {};
  campos[CV.ODP] = f; campos[CV.CLIENTE] = cliente; campos[CV.TIPO_PROYECTO] = tipoProy; campos[CV.PROYECTO] = proyecto;
  campos[CV.MAQUINA] = maquina || '(NO REPORTADA)'; campos[CV.MATERIAL] = material;
  campos[CV.M2_PROYECTO] = m2p || ''; campos[CV.M2_REALES] = m2r || ''; campos[CV.VENTA] = venta > 0 ? venta : '';
  campos[CV.COSTO_MATERIAL] = cMat; campos[CV.COSTO_MERMA] = cMerma;
  campos[CV.MAQUILA] = suma(['Maquila']); campos[CV.INSTALACION] = suma(['Instalación']); campos[CV.MANO_OBRA] = suma(['Mano de obra']);
  campos[CV.HORAS_EXTRAS] = 0; campos[CV.OTROS] = suma(['Tinta/consumible', 'Otro']); campos[CV.CARGA_ADMIN] = r2_(tar.carga * m2p);
  campos[CV.FACTURA] = factura;
  campos[CV.ESTATUS_COBRO] = facts.length ? (cobrado ? 'COBRADO' : 'FACTURADO') : '';
  campos[CV.ESTATUS_MONTO] = venta > 0 ? 'CON MONTO' : 'PENDIENTE';

  if (ex) {
    const fila = h.getRange(ex.fila, 1, 1, CV_N - 1).getValues()[0];
    Object.keys(campos).forEach(function (k) { fila[k - 1] = campos[k]; });
    if (ex.tipo) fila[CV.TIPO_PROYECTO - 1] = ex.tipo;          // lo capturado a mano en el Dashboard se respeta
    if (ex.vendedor && !vendedor) fila[CV.VENDEDOR - 1] = ex.vendedor;
    if (vendedor) fila[CV.VENDEDOR - 1] = vendedor;
    if (fprod) fila[CV.FECHA_PROD - 1] = _aDate_(fprod);
    fila[CV.FECHA_FACTURA - 1] = fFactura ? _aDate_(fFactura) : '';
    fila[CV.CELDA_ORIGEN - 1] = fila[CV.CELDA_ORIGEN - 1] || 'ERP';
    h.getRange(ex.fila, 1, 1, CV_N - 1).setValues([fila]);
  } else {
    const fecha = str_(o.Fecha) || hoy_();
    const lunes = _semanaDe_(fecha), etiqueta = _etiquetaSemana_(lunes, ventas);
    let maxId = 0; ventas.forEach(function (v) { if (v.id > maxId) maxId = v.id; });
    const reng = []; for (let c = 0; c < CV_N; c++) reng.push('');
    Object.keys(campos).forEach(function (k) { reng[k - 1] = campos[k]; });
    reng[CV.ID - 1] = maxId + 1; reng[CV.FECHA_VENTA - 1] = _aDate_(fecha); reng[CV.SEM_INICIO - 1] = _aDate_(lunes); reng[CV.SEMANA - 1] = etiqueta;
    reng[CV.FECHA_PROD - 1] = fprod ? _aDate_(fprod) : ''; reng[CV.FECHA_FACTURA - 1] = fFactura ? _aDate_(fFactura) : '';
    reng[CV.VENDEDOR - 1] = vendedor; reng[CV.CELDA_ORIGEN - 1] = 'ERP'; reng[CV.OBS_MIGRACION - 1] = obs.join(' ');
    const nueva = h.getLastRow() + 1;
    h.getRange(nueva, 1, 1, CV_N).setValues([reng]);
    [CV.FECHA_VENTA, CV.SEM_INICIO, CV.FECHA_PROD, CV.FECHA_FACTURA].forEach(function (c) { h.getRange(nueva, c).setNumberFormat('dd/mm/yyyy'); });
    h.getRange(nueva, CV.MERMA_PCT).setFormula(_formulaMerma_(nueva));
    h.getRange(nueva, CV.MERMA_PCT).setNumberFormat('0.00%');
  }
  _limpiaCacheVentas_();
}

/** Carga los datos iniciales (ErpDatos.gs). Una hoja que ya tiene datos no se toca; los usuarios se agregan si faltan. */
function importar() {
  asegura_(); resetCache_();
  const D = (typeof ERP_DATOS === 'undefined') ? null : ERP_DATOS;
  if (!D) throw new Error('Falta el archivo ErpDatos.gs en el proyecto.');
  const out = [];
  const usuarios = read_('Usuarios').map(function (x) { return str_(x.Email).toLowerCase(); });
  let nu = 0;
  (D.Usuarios || []).forEach(function (u) { if (usuarios.indexOf(str_(u.Email).toLowerCase()) < 0) { insert_('Usuarios', u); nu++; } });
  out.push('Usuarios: ' + nu + ' agregados');
  ['Clientes', 'Proveedores', 'Materiales', 'Compras', 'Facturas'].forEach(function (n) {
    const filas = D[n] || [];
    if (read_(n).length) { out.push(n + ': ya tenía datos, no se tocó'); return; }
    insertMany_(n, filas); resetCache_();
    out.push(n + ': ' + filas.length + ' cargados');
  });
  let nc = 0;
  Object.keys(D.Config || {}).forEach(function (k) {
    const v = D.Config[k], r = find_('Config', 'Clave', k);
    if (r) { if (k.indexOf('SEQ_') === 0 || k.indexOf('CONSEC_') === 0) { if (num_(v[0]) > num_(r.Valor)) { update_('Config', r, { Valor: v[0] }); nc++; } } else if (str_(r.Valor) === '' || k === 'EMPRESA') { update_('Config', r, { Valor: v[0] }); nc++; } }
    else { insert_('Config', { Clave: k, Valor: v[0], Descripcion: v[1] }); nc++; }
  });
  out.push('Parámetros ajustados: ' + nc);
  return out.join('\n');
}

/** Vuelve a calcular y reescribir en VENTAS todas las ODP (menu: util tras cambiar tarifas o catalogos). */
function resincronizar() {
  let n = 0;
  read_('ODP').forEach(function (o) { recalcODP_(o.Folio); n++; });
  return n;
}


// ==================== CARGA HISTORICA: VENTAS -> Negociaciones y BASE -> ODP ====================
/** Una negociacion u ODP cargada de VENTAS/BASE. Es solo consulta: el Dashboard ya cuenta esos datos y no se vuelven a escribir. */
function esHistorica_(r) { return str_(r && r.Origen) === 'IMPORTADA'; }
function impNorm_(t) { return str_(t).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim(); }
function impFormaPago_(m) { const t = impNorm_(m); return /TRANSFER/.test(t) ? 'transferencia' : /TARJETA/.test(t) ? 'tarjeta' : /EFECTIVO/.test(t) ? 'efectivo' : ''; }
/** Reserva `n` folios consecutivos de un contador con una sola escritura. */
function impReserva_(key, prefix, pad, n) {
  const ini = Math.max(1, Math.floor(num_(cfg_(key, '1'))));
  setCfg_(key, ini + n);
  const out = []; for (let i = 0; i < n; i++) out.push(prefix + String(ini + i).padStart(pad, '0'));
  return out;
}
/** Escribe `map[clave] = valor` en UNA columna de una hoja ERP (una sola escritura). Devuelve cuantas celdas cambio. */
function impCol_(name, keyCol, col, map) {
  const s = sh_(name), h = hdr_(name), lr = s.getLastRow(); if (lr < 2) return 0;
  const ki = h.indexOf(keyCol) + 1, ci = h.indexOf(col) + 1; if (!ki || !ci) return 0;
  const keys = s.getRange(2, ki, lr - 1, 1).getValues(), rg = s.getRange(2, ci, lr - 1, 1), vals = rg.getValues(); let n = 0;
  for (let i = 0; i < vals.length; i++) {
    const k = str_(keys[i][0]);
    if (Object.prototype.hasOwnProperty.call(map, k)) { const nv = cell_(map[k]); if (String(vals[i][0]) !== String(nv)) { vals[i][0] = nv; n++; } }
  }
  if (n) { rg.setValues(vals); cacheBump_(name); }
  delete _C[name];
  return n;
}
/** Une clientes que son el mismo (CLIENTE_ALIAS en Code.gs): VENTAS/BASE, clientes del ERP y todo lo que los referencia. */
function homologarClientes() {
  asegura_(); resetCache_();
  const res = { hojas: _homologaClientesHojas_(), fusionados: 0, renombrados: 0, textos: 0 };
  const lock = LockService.getScriptLock(); lock.waitLock(60000);
  try {
    resetCache_();
    const hojasRef = ['Cotizaciones', 'Seguimiento', 'ODP', 'Facturas', 'Negociaciones'];
    // clientes que son el mismo: alias (IMJ, LA PERLA, GUADALUPE) o nombre igual sin importar mayusculas, acentos, espacios o signos
    const grupos = {};
    read_('Clientes').forEach(function (c) { const k = _clienteClave_(_clienteCanon_(c.Nombre)); if (k) (grupos[k] = grupos[k] || []).push(c); });
    Object.keys(grupos).forEach(function (k) {
      const regs = grupos[k]; if (regs.length < 2 && _clienteCanon_(regs[0].Nombre) === regs[0].Nombre) return;
      const oficial = _clienteCanon_(regs[0].Nombre);
      // se queda el que ya tiene mas datos: Comisiona definido, luego el mas antiguo (ID menor)
      regs.sort(function (a, b) { return (str_(b.Comisiona) ? 1 : 0) - (str_(a.Comisiona) ? 1 : 0) || str_(a.ID).localeCompare(str_(b.ID)); });
      let meta = regs[0];
      if (meta.Nombre !== oficial) { update_('Clientes', meta, { Nombre: oficial }); res.renombrados++; }
      regs.slice(1).forEach(function (dup) {
        const ch = {}; ['RFC', 'RazonSocial', 'Contacto', 'Telefono', 'Email', 'Comercial', 'Domicilio', 'Colonia', 'Ciudad', 'CP', 'Estado', 'Comisiona'].forEach(function (f) { if (!str_(meta[f]) && str_(dup[f])) ch[f] = dup[f]; });
        if (!str_(meta.Notas) && str_(dup.Notas)) ch.Notas = dup.Notas;
        if (Object.keys(ch).length) update_('Clientes', meta, ch);
        hojasRef.forEach(function (h) { read_(h).forEach(function (r) { if (str_(r.ClienteID) === str_(dup.ID)) update_(h, r, { ClienteID: meta.ID, Cliente: oficial }); }); });
        read_('Actividades').forEach(function (a) { if (a.RefTipo === 'cliente' && str_(a.RefID) === str_(dup.ID)) update_('Actividades', a, { RefID: meta.ID, RefTexto: meta.ID + ' · ' + oficial }); });
        deleteWhere_('Clientes', function (c) { return str_(c.ID) === str_(dup.ID); }); resetCache_();
        meta = find_('Clientes', 'ID', meta.ID);
        res.fusionados++;
      });
    });
    // textos sueltos con el nombre alterno
    hojasRef.forEach(function (h) {
      read_(h).forEach(function (r) { const k = _clienteClave_(r.Cliente); if (CLIENTE_ALIAS.hasOwnProperty(k) && r.Cliente !== CLIENTE_ALIAS[k]) { update_(h, r, { Cliente: CLIENTE_ALIAS[k] }); res.textos++; } });
    });
    resetCache_();
  } finally { lock.releaseLock(); }
  return res;
}

/**
 * Carga el historial de VENTAS (negociaciones) y BASE (ordenes de produccion) al ERP SIN duplicar nada en el Dashboard:
 *  - NO agrega ni borra renglones de VENTAS/BASE (solo las lee; "homologar clientes" solo corrige el nombre del cliente).
 *  - Cada ODP/negociacion queda marcada Origen = IMPORTADA: ventaSync_ y recalcODP_ las ignoran, no se mueven y no entran al embudo del Dashboard.
 *  - Las negociaciones historicas se tratan como pagadas por TRANSFERENCIA y LIQUIDADAS el dia de la venta: en Pago de comisiones caen en PAGADA
 *    cuando el vendedor es usuario del ERP con tipo de comision y el cliente comisiona (si el cliente no esta definido, esperan en POR COMISIONAR).
 *  - Cada cliente toma su Comercial de la columna VENDEDOR de VENTAS (el mas frecuente), sea o no usuario del ERP.
 *  - Se puede correr de nuevo: lo cargado se salta y solo se completan datos faltantes.
 * Un renglon de VENTAS y su renglon de BASE comparten ID: asi se liga cada produccion con su venta.
 */
function importarHistorico(opts) {
  opts = opts || {};
  asegura_(); resetCache_();
  if (!opts.simular) homologarClientes();
  const lock = LockService.getScriptLock(); lock.waitLock(60000);
  try {
    resetCache_();
    const hoy = hoy_(), ventas = _leerVentas_(), base = _leerBase_(), res = { odp: 0, neg: 0, cli: 0, det: 0, base: 0, sinVenta: 0, actualizadas: 0, comercial: 0, porDefinir: 0 };
    const nomCli = function (t) { return _clienteCanon_(str_(t).trim()); };
    const baseId = {}; base.forEach(function (b) { if (b.id) baseId[b.id] = b; });
    // ---- grupos: una ODP por (numero de ODP, cliente)
    const grupos = [], porClave = {}, usados = {};
    function folioLibre_(f) { let k = f, i = 1; while (usados[k]) { i++; k = f + '-' + i; } return k; }
    ventas.forEach(function (v) {
      const num = str_(v.odp), cli = impNorm_(nomCli(v.cliente));
      const clave = num ? 'O|' + num + '|' + cli : 'V|' + v.id;
      let g = porClave[clave];
      if (!g) { const f = folioLibre_(num || ('H' + String(v.id).padStart(4, '0'))); usados[f] = 1; g = { folio: f, ventas: [], base: [] }; porClave[clave] = g; grupos.push(g); }
      g.ventas.push(v);
      if (v.id && baseId[v.id]) { g.base.push(baseId[v.id]); baseId[v.id].__uso = 1; }
    });
    base.forEach(function (b) {
      if (b.__uso) return;
      res.sinVenta++;
      const clave = b.orden ? 'B|' + b.orden : 'BI|' + b.id;
      let g = porClave[clave];
      if (!g) { const f = folioLibre_(b.orden || ('HB' + String(b.id).padStart(4, '0'))); usados[f] = 1; g = { folio: f, ventas: [], base: [] }; porClave[clave] = g; grupos.push(g); }
      g.base.push(b);
    });
    res.base = base.length;
    const odpEx = {}; read_('ODP').forEach(function (o) { odpEx[str_(o.Folio)] = o; });
    const negEx = {}; read_('Negociaciones').forEach(function (n) { if (str_(n.OrigenRef)) negEx[str_(n.OrigenRef)] = n; });
    // ---- usuarios por nombre de vendedor
    const us = read_('Usuarios');
    const usuarioDe = function (nombre) {
      const t = impNorm_(nombre); if (!t) return null;
      return us.filter(function (x) { const n = impNorm_(x.Nombre); return n === t || n.indexOf(t + ' ') === 0; })[0] || null;
    };
    const nombreCli = function (g) { const v = g.ventas[0], b = g.base[0]; return nomCli(v ? v.cliente : (b ? b.cliente : '')); };
    // ---- clientes
    const cliEx = {}; read_('Clientes').forEach(function (c) { cliEx[impNorm_(c.Nombre)] = c; if (str_(c.RazonSocial)) cliEx[impNorm_(c.RazonSocial)] = c; });
    const faltan = {}; grupos.forEach(function (g) { const n = nombreCli(g); if (n && !cliEx[impNorm_(n)]) faltan[impNorm_(n)] = n; });
    // comercial de cada cliente: el vendedor mas frecuente en VENTAS (usuario del ERP -> su correo; si no existe como usuario, su nombre)
    const cuenta = {};
    ventas.forEach(function (v) { const c = impNorm_(nomCli(v.cliente)), vd = str_(v.vendedor).trim(); if (!c || !vd) return; const m = cuenta[c] = cuenta[c] || {}; m[vd] = (m[vd] || 0) + 1; });
    const comercialDe = function (cli) {
      const m = cuenta[impNorm_(cli)] || {}; let best = '', n = 0;
      Object.keys(m).forEach(function (k) { if (m[k] > n) { n = m[k]; best = k; } });
      if (!best) return '';
      const u = usuarioDe(best); return u ? str_(u.Email).toLowerCase() : best.toUpperCase();
    };
    const claves = Object.keys(faltan);
    if (!opts.simular && claves.length) {
      const ids = impReserva_('SEQ_CLIENTE', 'CL-', 4, claves.length), filas = claves.map(function (k, i) {
        return { ID: ids[i], Nombre: faltan[k], Comercial: comercialDe(faltan[k]), DiasCredito: 0, FechaAlta: hoy, Notas: 'Alta automática por la carga histórica de VENTAS', Origen: 'IMPORTADO' }; });
      insertMany_('Clientes', filas); filas.forEach(function (c) { cliEx[impNorm_(c.Nombre)] = c; });
    }
    res.cli = claves.length;
    // clientes existentes sin comercial: se completa con el vendedor de VENTAS
    const mapCom = {};
    read_('Clientes').forEach(function (c) { if (!str_(c.Comercial)) { const cm = comercialDe(c.Nombre); if (cm) mapCom[str_(c.ID)] = cm; } });
    res.comercial = Object.keys(mapCom).length;
    if (!opts.simular && res.comercial) impCol_('Clientes', 'ID', 'Comercial', mapCom);
    // ---- ODP, partidas y negociaciones
    const odpRows = [], detRows = [], negRows = [], updNeg = { f: {}, e: {}, l: {}, r: {}, n: {}, c: {} }, updOdp = {};
    const nuevasNeg = grupos.filter(function (g) { return !negEx['ODP:' + g.folio]; }).length;
    const idsNeg = opts.simular ? [] : impReserva_('SEQ_NEG', 'NG-', 5, nuevasNeg); let kn = 0;
    grupos.forEach(function (g) {
      const V = g.ventas, B = g.base, cn = nombreCli(g), c = cliEx[impNorm_(cn)] || {};
      const fechas = V.map(function (v) { return v.fecha; }).concat(B.map(function (b) { return b.fecha; })).filter(Boolean).sort();
      const fecha = fechas[0] || hoy;
      const fprod = V.map(function (v) { return v.fprod; }).concat(B.map(function (b) { return b.fecha; })).filter(Boolean).sort().pop() || fecha;
      const S = function (k) { return r2_(V.reduce(function (t, v) { return t + num_(v[k]); }, 0)); };
      const venta = S('venta'), cMat = S('cMat'), cMer = S('cMerma'), maq = S('maq'), mo = r2_(S('mo') + S('inst') + S('hext')), otros = S('otros');
      const m2p = r2_(S('m2p')), m2u = r2_(S('m2r')), total = r2_(cMat + maq + mo + otros), util = r2_(venta - total), merma = m2u > 0 ? Math.max(0, r2_(m2u - m2p)) : 0;
      const primero = function (k) { const x = V.filter(function (v) { return str_(v[k]); })[0]; return x ? str_(x[k]) : ''; };
      const uniq = function (arr) { const o = []; arr.forEach(function (x) { x = str_(x); if (x && o.indexOf(x) < 0) o.push(x); }); return o; };
      const vendedor = primero('vendedor'), uv = usuarioDe(vendedor), proyecto = primero('proyecto') || str_(B[0] && B[0].cliente) || cn;
      const quien = uv ? str_(uv.Email).toLowerCase() : vendedor.toUpperCase();   // vendedor que no es usuario: queda su nombre (sirve para metricas e informes)
      const bIds = B.map(function (b) { return b.id; }).filter(Boolean);
      if (!odpEx[g.folio]) {
        odpRows.push({ Folio: g.folio, Fecha: fecha, Cotizacion: '', ClienteID: c.ID || '', Cliente: str_(c.Nombre) || cn, Comercial: quien, Descripcion: proyecto,
          M2Vendidos: m2p, PrecioVenta: venta, FechaEntrega: fprod, Estatus: 'Cerrada', Facturado: 0, CostoMaterial: cMat, CostoTinta: 0, CostoMO: mo, CostoMaquila: maq, CostoOtros: otros,
          CostoTotal: total, Utilidad: util, Margen: venta ? r4_(util / venta) : 0, M2Usados: m2u, MermaM2: merma, MermaPct: m2u > 0 ? r4_(merma / m2u) : 0, CostoMerma: cMer,
          Factura: uniq(V.map(function (v) { return v.factura; })).join(' / '), Proyecto: proyecto, TipoProyecto: primero('tipo'), AgenteVentas: vendedor,
          Origen: 'IMPORTADA', ODC: uniq(V.map(function (v) { return v.odc; }).concat(B.map(function (b) { return b.orden; }))).join(' / '), BaseIDs: bIds.join(',') });
        res.odp++;
        const fuente = B.length ? B : V;
        fuente.forEach(function (x, i) {
          const esB = x.proceso !== undefined, un = esB ? str_(x.unidad).toUpperCase() : 'MT2', cant = esB ? num_(x.cant) : num_(x.m2p);
          const m2 = /^M(T)?2$/.test(un) ? r4_(cant) : '', pz = /^(PZ|PIEZA|PIEZAS)$/.test(un) ? cant : '';
          detRows.push({ ODP: g.folio, Linea: i + 1, Piezas: pz, Ancho: '', Alto: '', M2: m2, Material: str_(x.material), Maquina: str_(x.maquina), Archivo: '', Acabados: esB ? [x.ac1, x.ac2, x.ac3].filter(Boolean).join(', ') : '' });
        });
      } else if (esHistorica_(odpEx[g.folio])) {
        if (str_(odpEx[g.folio].Comercial) !== quien) updOdp[g.folio] = quien;
        if (c.ID && str_(odpEx[g.folio].ClienteID) !== c.ID) updOdp[g.folio] = quien;
      }
      const ref = 'ODP:' + g.folio, ne = negEx[ref];
      if (!ne) {
        negRows.push({ ID: idsNeg[kn++], Nombre: proyecto, Monto: venta, Fecha: fecha, Hora: '', ClienteID: c.ID || '', Cliente: str_(c.Nombre) || cn, ResponsableEmail: quien, ResponsableNombre: vendedor || (uv ? str_(uv.Nombre) : ''),
          Etapa: 'TERMINADO', Cotizacion: '', ODP: g.folio, EtapaDesde: fecha, CreadoPor: quien, ActualizadoEn: hoy,
          Historial: JSON.stringify([{ f: hoy + ' ' + negHora_(), p: 'carga-historica', n: 'Carga histórica', t: 'Importada de VENTAS (renglones ' + V.map(function (v) { return v.id; }).join(', ') + '). Solo consulta.' }]),
          FormaPago: 'transferencia', EstatusPago: 'LIQUIDADO', LiquidadoEn: fecha, Origen: 'IMPORTADA', OrigenRef: ref });
        res.neg++;
      } else if (esHistorica_(ne)) {
        updNeg.f[ref] = 'transferencia'; updNeg.e[ref] = 'LIQUIDADO'; updNeg.l[ref] = fecha; updNeg.r[ref] = quien; updNeg.n[ref] = vendedor || (uv ? str_(uv.Nombre) : ''); updNeg.c[ref] = quien;
      }
    });
    if (opts.simular) { res.actualizadas = Object.keys(updNeg.f).length; return res; }
    insertMany_('ODP', odpRows); insertMany_('ODPDetalle', detRows); insertMany_('Negociaciones', negRows);
    res.det = detRows.length;
    // negociaciones historicas ya cargadas: se completan pago, vendedor y cliente
    res.actualizadas = impCol_('Negociaciones', 'OrigenRef', 'FormaPago', updNeg.f) + impCol_('Negociaciones', 'OrigenRef', 'EstatusPago', updNeg.e) + impCol_('Negociaciones', 'OrigenRef', 'LiquidadoEn', updNeg.l) +
      impCol_('Negociaciones', 'OrigenRef', 'ResponsableEmail', updNeg.r) + impCol_('Negociaciones', 'OrigenRef', 'ResponsableNombre', updNeg.n) + impCol_('Negociaciones', 'OrigenRef', 'CreadoPor', updNeg.c);
    impCol_('ODP', 'Folio', 'Comercial', updOdp);
    // clientes: nombre oficial en lo ya cargado (ClienteID correcto tras la fusion)
    resetCache_();
    // aviso y tarea para definir que clientes comisionan
    const pend = read_('Clientes').filter(function (c) { return !str_(c.Comisiona); });
    res.porDefinir = pend.length;
    const adm = comAdmins_();
    if (pend.length && adm.length) {
      const yaTarea = read_('Actividades').some(function (a) { return a.Estado !== 'TERMINADAS' && /^Definir qué clientes comisionan/.test(a.Titulo); });
      if (!yaTarea) {
        const sis = { email: 'carga-historica', nombre: 'Carga histórica', rol: 'ADMIN' };
        const act = actCrearInterna_(sis, { Titulo: 'Definir qué clientes comisionan (' + pend.length + ' por definir)', Descripcion: 'La carga histórica de VENTAS dejó ' + pend.length + ' clientes sin definir. Entra a Comercial → Pago de comisiones → «Clientes por definir» y marca SÍ o NO. Al marcar SÍ, las negociaciones históricas de sus vendedores pasan a PAGADA.',
          Prioridad: 'Alta', ResponsableEmail: adm[0], Participantes: adm.slice(1), Fin: addDays_(hoy, 7) }, true);
        negNotifica_(adm, sis, 'Define qué clientes comisionan', 'Hay ' + pend.length + ' clientes por definir tras la carga histórica. Se creó la tarea en Actividades.', act.ID);
      }
    }
    return res;
  } finally { lock.releaseLock(); }
}

// ==================== ORDENES DE COMPRA (historico 2026 y nuevas) -> gasto por clasificacion en los Dashboards ====================
const OC_CLASIF = ['Maquila', 'Insumos OP', 'Consumibles Oficina', 'Renta maquinaria', 'Fletes', 'Equipos y Maquinaria', 'Instalaciones', 'EPP', 'Mantenimiento OP', 'Servicios y mantenimiento gral.'];
const OC_ESTATUS = ['COMPLETO', 'SIN ENTREGAR', 'CANCELADO'];
function ocOut_(o) { const c = clean_(o); c.SubtotalMXN = num_(o.SubtotalMXN); c.SubtotalUSD = num_(o.SubtotalUSD); c.Cantidad = num_(o.Cantidad); c.Precio = num_(o.Precio); return c; }
function a_ordenesCompra(u) {
  needAny_(u, ['compras', 'cxp', 'cxp_ver', 'fin']);
  return { rows: read_('OrdenesCompra').map(ocOut_).reverse(), clasif: OC_CLASIF, estatus: OC_ESTATUS, puedeEditar: can_(u, 'compras') };
}
function a_saveOC(u, p) {
  need_(u, 'compras');
  const cl = str_(p.Clasificacion); if (cl && OC_CLASIF.indexOf(cl) < 0) throw new Error('Clasificación inválida.');
  const fecha = fecha_(p.FechaOC, 'Fecha de la OC'), cant = num_(p.Cantidad), precio = num_(p.Precio);
  const sub = str_(p.SubtotalMXN) !== '' ? num_(p.SubtotalMXN) : r2_(cant * precio);
  const d = { Area: str_(p.Area).toUpperCase(), Cantidad: cant, Unidad: str_(p.Unidad).toUpperCase(), Descripcion: req_(p.Descripcion, 'Descripción').slice(0, 400), Precio: precio, SubtotalMXN: sub,
              SubtotalUSD: str_(p.SubtotalUSD) === '' ? '' : num_(p.SubtotalUSD), FechaOC: fecha, MesOC: MESES_ES[+fecha.slice(5, 7) - 1], NumeroOrden: str_(p.NumeroOrden), Proveedor: req_(p.Proveedor, 'Proveedor').toUpperCase().slice(0, 150),
              Cotizacion: str_(p.Cotizacion), Factura: str_(p.Factura), Estatus: str_(p.Estatus) || 'SIN ENTREGAR', CondicionComercial: str_(p.CondicionComercial).toUpperCase(), FechaFactura: fechaOpc_(p.FechaFactura, 'Fecha de factura'),
              Clasificacion: cl };
  if (cl) { d.ClasificadoPor = u.email; d.ClasificadoEn = hoy_(); }
  if (str_(p.ID)) { const o = mustFind_('OrdenesCompra', 'ID', p.ID, 'Orden de compra'); if (str_(o.Clasificacion) !== cl) { d.ClasificadoPor = cl ? u.email : ''; d.ClasificadoEn = cl ? hoy_() : ''; } return ocOut_(update_('OrdenesCompra', o, d)); }
  if (!d.NumeroOrden) { d.NumeroOrden = String(read_('OrdenesCompra').reduce(function (m, o) { return Math.max(m, num_(o.NumeroOrden)); }, 0) + 1); }
  d.ID = seq_('SEQ_OC', 'OC-', 5); d.Origen = 'ERP';
  return ocOut_(insert_('OrdenesCompra', d));
}
/** Asigna (o quita) la clasificacion a varias ordenes de una vez: p.ids = [ID...]. Una sola escritura. */
function a_clasificarOC(u, p) {
  need_(u, 'compras');
  const cl = str_(p.Clasificacion); if (cl && OC_CLASIF.indexOf(cl) < 0) throw new Error('Clasificación inválida.');
  const ids = (p.ids || []).map(str_).filter(Boolean); if (!ids.length) throw new Error('No hay órdenes seleccionadas.');
  const m = {}, quien = {}, cuando = {}; ids.forEach(function (i) { m[i] = cl; quien[i] = cl ? u.email : ''; cuando[i] = cl ? hoy_() : ''; });
  const n = impCol_('OrdenesCompra', 'ID', 'Clasificacion', m); impCol_('OrdenesCompra', 'ID', 'ClasificadoPor', quien); impCol_('OrdenesCompra', 'ID', 'ClasificadoEn', cuando);
  return { cambiadas: n, total: ids.length };
}
/** Carga las ~1,200 lineas del Excel de compras (ComprasDatos.gs). Se puede repetir: lo que ya esta cargado (Origen HISTORICO 2026) se salta. */
function importarCompras() {
  asegura_(); resetCache_();
  if (typeof ERP_OC_DATOS === 'undefined') throw new Error('Falta el archivo ComprasDatos.gs en el proyecto.');
  const lock = LockService.getScriptLock(); lock.waitLock(60000);
  try {
    resetCache_();
    if (read_('OrdenesCompra').some(function (o) { return str_(o.Origen) === 'HISTORICO 2026'; })) return { cargadas: 0, yaEstaban: true };
    const cols = ERP_OC_COLS, ids = impReserva_('SEQ_OC', 'OC-', 5, ERP_OC_DATOS.length);
    const filas = ERP_OC_DATOS.map(function (r, i) {
      const o = { ID: ids[i], Origen: 'HISTORICO 2026', Clasificacion: '' };
      cols.forEach(function (c, j) { o[c] = r[j]; });
      return o;
    });
    insertMany_('OrdenesCompra', filas);
    return { cargadas: filas.length, yaEstaban: false };
  } finally { lock.releaseLock(); }
}
const OC_NORM = function (t) { return impNorm_(t); };
/**
 * Gasto de compras para los Dashboards (BFp y Direccion). Filtros: desde, hasta (AAAA-MM-DD), proveedor y material (texto contenido).
 * No cuenta las ordenes CANCELADAS. Devuelve, por clasificacion: gasto, # de ordenes, serie mensual, top 10 por proveedor y por material.
 */
function comprasResumen(f) {
  f = f || {};
  if (!ss_().getSheetByName(PREF + 'OrdenesCompra')) return { sinHoja: true, clases: [], meses: [], total: { gasto: 0, n: 0, proveedores: 0 }, sinClasificar: { gasto: 0, n: 0, top: [] }, opciones: { proveedores: [] } };
  const todas = read_('OrdenesCompra').filter(function (o) { return str_(o.Estatus).toUpperCase() !== 'CANCELADO'; });
  const qp = OC_NORM(f.proveedor), qm = OC_NORM(f.material), de = str_(f.desde).slice(0, 10), ha = str_(f.hasta).slice(0, 10);
  const provs = {}; todas.forEach(function (o) { if (str_(o.Proveedor)) provs[str_(o.Proveedor)] = 1; });
  const filas = todas.filter(function (o) {
    const fe = str_(o.FechaOC).slice(0, 10);
    if (de && fe < de) return false; if (ha && fe > ha) return false;
    if (qp && OC_NORM(o.Proveedor).indexOf(qp) < 0) return false;
    if (qm && OC_NORM(o.Descripcion).indexOf(qm) < 0) return false;
    return true;
  });
  const mesesSet = {}; filas.forEach(function (o) { const k = str_(o.FechaOC).slice(0, 7); if (k) mesesSet[k] = 1; });
  let meses = Object.keys(mesesSet).sort();
  if (meses.length) {   // meses seguidos (un mes sin compras aparece en cero)
    const out = []; let y = +meses[0].slice(0, 4), m = +meses[0].slice(5, 7); const fin = meses[meses.length - 1];
    while (true) { const k = y + '-' + ('0' + m).slice(-2); out.push(k); if (k >= fin) break; m++; if (m > 12) { m = 1; y++; } }
    meses = out;
  }
  function agg(lista) {
    const gasto = lista.reduce(function (t, o) { return t + num_(o.SubtotalMXN); }, 0), pm = {}, pv = {}, pmat = {};
    lista.forEach(function (o) {
      const k = str_(o.FechaOC).slice(0, 7), v = num_(o.SubtotalMXN); const a = pm[k] || (pm[k] = { gasto: 0, n: 0 }); a.gasto += v; a.n++;
      const p = str_(o.Proveedor) || '(SIN PROVEEDOR)', b = pv[p] || (pv[p] = { nombre: p, gasto: 0, n: 0 }); b.gasto += v; b.n++;
      const m = str_(o.Descripcion).toUpperCase() || '(SIN DESCRIPCIÓN)', c = pmat[m] || (pmat[m] = { nombre: m, gasto: 0, n: 0 }); c.gasto += v; c.n++;
    });
    const top = function (mp) { return Object.keys(mp).map(function (k) { const x = mp[k]; return { nombre: x.nombre, gasto: r2_(x.gasto), n: x.n }; }).sort(function (a, b) { return b.gasto - a.gasto; }).slice(0, 10); };
    let acum = 0;
    const serie = meses.map(function (k) { const a = pm[k] || { gasto: 0, n: 0 }; acum += a.gasto; return { k: k, gasto: r2_(a.gasto), n: a.n, acum: r2_(acum) }; });
    return { gasto: r2_(gasto), n: lista.length, meses: serie, top: { proveedores: top(pv), materiales: top(pmat) } };
  }
  const total = filas.reduce(function (t, o) { return t + num_(o.SubtotalMXN); }, 0);
  const clases = OC_CLASIF.map(function (nombre) {
    const a = agg(filas.filter(function (o) { return str_(o.Clasificacion) === nombre; })); a.nombre = nombre; a.pct = total ? r4_(a.gasto / total) : 0; return a;
  });
  const sin = agg(filas.filter(function (o) { return !str_(o.Clasificacion) || OC_CLASIF.indexOf(str_(o.Clasificacion)) < 0; }));
  const provN = {}; filas.forEach(function (o) { provN[str_(o.Proveedor)] = 1; });
  return { desde: de, hasta: ha, meses: meses, clases: clases, sinClasificar: { gasto: sin.gasto, n: sin.n, pct: total ? r4_(sin.gasto / total) : 0, top: sin.top.proveedores },
           total: { gasto: r2_(total), n: filas.length, proveedores: Object.keys(provN).length, canceladas: read_('OrdenesCompra').length - todas.length },
           opciones: { proveedores: Object.keys(provs).sort() } };
}

// ==================== EJECUCION ====================
const LECTURAS = { ordenesCompra: 1, odpsLibres: 1, arranque: 1, version: 1, acabados: 1, usoTarifa: 1, cotCalcular: 1, tarifas: 1, init: 1, lookups: 1, dashboard: 1, clientes: 1, proveedores: 1, materiales: 1, kardex: 1, conteos: 1, compras: 1, compraDetalle: 1,
  cotizaciones: 1, cotDetalle: 1, seguimiento: 1, odps: 1, odpDetalle: 1, facturas: 1, facturaDetalle: 1, reporteVentas: 1, usuarios: 1, config: 1,
  pdfCot: 1, pdfODP: 1, catalogosProd: 1, produccionODP: 1, negociaciones: 1, negChat: 1, negDetalle: 1, negArchivo: 1, notifs: 1, armadoMateriales: 1, armadoCosto: 1, comisiones: 1, actividades: 1, actDetalle: 1, actArchivo: 1 };
const SIN_CANDADO = { registrarProduccion: 1 };

function run(action, p, ses) {
  const fn = ACTIONS[action];
  if (!fn) throw new Error('Acción desconocida: ' + action);
  const lock = LockService.getScriptLock();
  const usa = !SIN_CANDADO[action] && !LECTURAS[action];   // las consultas no escriben: no esperan el candado
  if (usa) lock.waitLock(30000);
  try {
    resetCache_();
    asegura_(usa);
    return fn(usuarioDe_(ses), p || {});
  } finally { if (usa) { try { lock.releaseLock(); } catch (_) {} } }
}

// ==================== NEGOCIACIONES (kanban tipo Bitrix24) ====================
const NEG_ETAPAS = ['COTIZACIÓN PENDIENTE', 'COTIZACIÓN ENVIADA', 'APROBADO', 'PRE-PRENSA', 'PRODUCCIÓN', 'IMPRESO LISTO', 'INSTALANDO / POR ENTREGAR', 'TERMINADO'];
const NEG_PERDIDO = 'PERDIDO';
const NEG_MOTIVOS = ['PRECIO', 'SERVICIO', 'TIEMPO', 'CALIDAD', 'UBICACIÓN', 'OTRO'];
const NEG_IDX_APROBADO = 2;                 // desde esta etapa la negociación ya tiene ODP
const NEG_EXT_BLOQ = ['exe', 'bat', 'cmd', 'com', 'msi', 'scr', 'js', 'vbs', 'ps1', 'jar', 'sh', 'dll', 'apk', 'app'];
const NEG_MAX_B64 = 11500000;               // ~8.5 MB por archivo (limite practico de google.script.run)

function negUsuarios_() {
  return read_('Usuarios').filter(function (x) { return str_(x.Activo).toUpperCase() !== 'NO' && str_(x.Email); })
    .map(function (x) { return { Email: str_(x.Email).toLowerCase(), Nombre: str_(x.Nombre) || str_(x.Email) }; })
    .sort(function (a, b) { return a.Nombre.localeCompare(b.Nombre); });
}
function negNombreDe_(email) {
  const x = negUsuarios_().find(function (r) { return r.Email === String(email).toLowerCase(); });
  return x ? x.Nombre : String(email || '');
}
/* la hora lleva " h" para que Sheets no la convierta en hora (1899-12-30) al leerla */
function negHora_() { return Utilities.formatDate(new Date(), tz_(), 'HH:mm') + ' h'; }
function negHist_(n, txt, u) {
  let h = []; try { h = JSON.parse(str_(n.Historial) || '[]'); } catch (e) { h = []; }
  h.push({ f: hoy_() + ' ' + negHora_(), p: u.email, n: u.nombre, t: txt });
  if (h.length > 80) h = h.slice(h.length - 80);
  n.Historial = JSON.stringify(h);
}
function negIdx_(etapa) { return NEG_ETAPAS.indexOf(str_(etapa)); }
function negRef_(id) { id = str_(id); return /^AC-/.test(id) ? 'act:' + id : /^NG-/.test(id) ? 'neg:' + id : /^CL-/.test(id) ? 'cli:' + id : id ? 'neg:' + id : ''; }
function negLink_(id) { const url = _urlPublica_(); return url + (url.indexOf('?') < 0 ? '?' : '&') + 'neg=' + encodeURIComponent(id); }

/** Arma y manda (o encola) el correo de una negociacion/actividad. Guardar ya no espera al correo: se pone en cola y lo envia la siguiente consulta de avisos. */
function negCorreoArma_(asunto, titulo, cuerpo, negId) {
  const link = negLink_(negId), act = /^AC-/.test(negId);
  return { subject: asunto,
    body: titulo + '\n' + String(cuerpo).replace(/<[^>]+>/g, '') + '\nAbrir: ' + link,
    htmlBody: '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;color:#1c2540"><h2 style="margin:0 0 8px;color:#16327a">' + esc_(titulo) + '</h2>' + cuerpo +
      '<p style="margin:16px 0"><a href="' + esc_(link) + '" style="background:#ff6a13;color:#fff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">' + (act ? 'Abrir la actividad' : 'Abrir la negociación') + '</a></p>' +
      '<p style="color:#7b869f;font-size:12px">También la encuentras en la intranet: ERP → ' + (act ? 'Actividades' : 'Negociaciones') + '.</p></div>' };
}
function negCorreo_(para, asunto, titulo, cuerpo, negId) {
  const m = negCorreoArma_(asunto, titulo, cuerpo, negId);
  try {   // en cola: un solo renglon por destinatario
    insertMany_('CorreosPend', para.map(function (to) { return { ID: seq_('SEQ_MAIL', 'ML-', 6), Para: to, Asunto: m.subject, Html: m.htmlBody, Texto: m.body, Creado: hoy_() + ' ' + negHora_() }; }));
    return para.length;
  } catch (e) { /* sin cola: se manda en el momento */ }
  let enviados = 0, cuota = 0;
  try { cuota = MailApp.getRemainingDailyQuota(); } catch (e2) { cuota = 0; }
  para.forEach(function (to) {
    if (cuota - enviados < 1) return;
    try { MailApp.sendEmail({ to: to, subject: m.subject, name: 'BIG FOOT print · ERP', body: m.body, htmlBody: m.htmlBody }); enviados++; } catch (e3) { /* un correo fallido no tumba la operacion */ }
  });
  return enviados;
}
/** Envia los correos en cola (los toma bajo candado y los manda ya sin candado, para no frenar a quien esta guardando). Lo llama la consulta de avisos. */
function correosEnviar_(max) {
  let lote = [];
  const l = LockService.getScriptLock();
  try {
    if (!l.tryLock(500)) return 0;
    try {
      resetCache_();
      if (!ss_().getSheetByName(PREF + 'CorreosPend')) return 0;
      const cola = read_('CorreosPend'); if (!cola.length) return 0;
      lote = cola.slice(0, max || 8);
      const ids = {}; lote.forEach(function (x) { ids[x.ID] = 1; });
      deleteWhere_('CorreosPend', function (x) { return ids[x.ID]; });
    } finally { try { l.releaseLock(); } catch (_) {} }
  } catch (e) { return 0; }
  let cuota = 0, env = 0; try { cuota = MailApp.getRemainingDailyQuota(); } catch (e2) { cuota = 0; }
  lote.forEach(function (x) {
    if (cuota - env < 1) return;
    try { MailApp.sendEmail({ to: str_(x.Para), subject: str_(x.Asunto), name: 'BIG FOOT print · ERP', body: str_(x.Texto), htmlBody: str_(x.Html) }); env++; } catch (e3) { /* un correo fallido no tumba nada */ }
  });
  return env;
}
function esc_(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

/** Aviso dentro de la intranet (campanita del ERP) y por correo. `a` = actor (no se avisa a si mismo). */
function negNotifica_(emails, actor, titulo, texto, negId, soloApp) {
  const a = actor ? String(actor.email || actor).toLowerCase() : '';
  const para = [], vistos = {};
  emails.forEach(function (e) { e = str_(e).toLowerCase(); if (e && e !== a && !vistos[e]) { vistos[e] = 1; para.push(e); } });
  if (!para.length) return 0;
  const f = hoy_(), h = negHora_();
  insertMany_('Notificaciones', para.map(function (e) { return { ID: seq_('SEQ_NOT', 'NT-', 6), Fecha: f, Hora: h, Email: e, Titulo: titulo, Texto: str_(texto).slice(0, 500), Negociacion: /^NG-/.test(negId) ? negId : '', Leida: '', Ref: negRef_(negId) }; }));
  return soloApp ? 0 : negCorreo_(para, titulo, titulo, '<p style="white-space:pre-wrap">' + esc_(texto) + '</p>', negId);
}

function negCarpeta_() {
  const pr = PropertiesService.getScriptProperties(); let id = pr.getProperty('ERP_NEG_CARPETA');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* se recrea */ } }
  const it = DriveApp.getFoldersByName('ERP BFP - Negociaciones'), f = it.hasNext() ? it.next() : DriveApp.createFolder('ERP BFP - Negociaciones');
  pr.setProperty('ERP_NEG_CARPETA', f.getId());
  return f;
}
function negGuardaArchivo_(u, n, comId, tipo, a) {
  const nombre = str_(a && a.nombre).replace(/[\\\/:*?"<>|]+/g, '_').slice(0, 150);
  if (!nombre) throw new Error('El archivo no tiene nombre.');
  const ext = (nombre.match(/\.([A-Za-z0-9]+)$/) || [])[1];
  if (ext && NEG_EXT_BLOQ.indexOf(ext.toLowerCase()) >= 0) throw new Error('Por seguridad no se permiten archivos .' + ext.toLowerCase() + '.');
  const b64 = str_(a.b64);
  if (!b64) throw new Error('El archivo llegó vacío.');
  if (b64.length > NEG_MAX_B64) throw new Error('El archivo pesa más de 8 MB: ' + nombre);
  const bytes = Utilities.base64Decode(b64);
  const f = negCarpeta_().createFile(Utilities.newBlob(bytes, str_(a.mime) || 'application/octet-stream', nombre));
  f.setDescription('Negociación ' + n.ID + ' · ' + n.Nombre + ' · ' + u.email);
  return insert_('NegArchivos', { ID: seq_('SEQ_NARC', 'NA-', 6), Negociacion: n.ID, ComentarioID: comId || '', Tipo: tipo, Nombre: nombre, Mime: str_(a.mime), DriveID: f.getId(),
    Tamano: bytes.length, Usuario: u.email, UsuarioNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Etapa: n.Etapa });
}

function negOut_(n, nc, na) {
  const o = clean_(n); delete o.Historial;
  o.Monto = num_(n.Monto); o.comentarios = nc || 0; o.archivos = na || 0;
  const cot = n.Cotizacion ? find_('Cotizaciones', 'Folio', n.Cotizacion) : null;
  o.cotEstatus = cot ? cot.Estatus : ''; o.cotTotal = cot ? num_(cot.Subtotal) : 0;
  return o;
}
function negCuenta_(rows) { const c = {}; rows.forEach(function (r) { c[r.Negociacion] = (c[r.Negociacion] || 0) + 1; }); return c; }

function a_negociaciones(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const conHist = !!(p && (p.historicas || p.ID));   // las ~cientos de historicas (de VENTAS) solo si se piden: el tablero carga mucho mas rapido
  const cc = negCuenta_(read_('NegComentarios').filter(function (c) { return c.Tipo !== 'sistema'; })), ca = negCuenta_(read_('NegArchivos').filter(function (a) { return a.Tipo === 'diseno'; }));
  const nuevosChat = chatNoLeidos_(u);
  return { etapas: NEG_ETAPAS, motivos: NEG_MOTIVOS, perdido: NEG_PERDIDO, yo: u.email,
           historicas: read_('Negociaciones').filter(esHistorica_).length, incluyeHistoricas: conHist,
           rows: read_('Negociaciones').filter(function (n) { return conHist || !esHistorica_(n); }).map(function (n) { const o = negOut_(n, cc[n.ID], ca[n.ID]); o.chatNuevos = nuevosChat[n.ID] || 0; return o; }) };
}

function a_negDetalle(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const com = read_('NegComentarios').filter(function (c) { return c.Negociacion === n.ID; }).map(clean_);
  const arch = read_('NegArchivos').filter(function (a) { return a.Negociacion === n.ID; }).map(function (a) { const o = clean_(a); delete o.DriveID; return o; });
  let hist = []; try { hist = JSON.parse(str_(n.Historial) || '[]'); } catch (e) { hist = []; }
  return { neg: negOut_(n, com.filter(function (c) { return c.Tipo !== 'sistema'; }).length, arch.filter(function (a) { return a.Tipo === 'diseno'; }).length), comentarios: com, archivos: arch, historial: hist };
}

function negValida_(p) {
  const nombre = req_(p.Nombre, 'Nombre de la negociación').slice(0, 150);
  const monto = str_(p.Monto) === '' ? 0 : num_(p.Monto);
  if (monto < 0) throw new Error('El monto no puede ser negativo.');
  let cli = null, clienteTxt = str_(p.Cliente).slice(0, 150);
  if (str_(p.ClienteID)) { cli = mustFind_('Clientes', 'ID', p.ClienteID, 'Cliente'); clienteTxt = cli.Nombre; }
  if (!clienteTxt) throw new Error('Falta: Cliente');
  const correo = str_(p.ContactoCorreo).slice(0, 120);
  if (correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw new Error('El correo del contacto no es válido.');
  return { Nombre: nombre, Monto: monto, ClienteID: cli ? cli.ID : '', Cliente: clienteTxt, ContactoCargo: str_(p.ContactoCargo).slice(0, 80), ContactoNombre: str_(p.ContactoNombre).slice(0, 120),
           ContactoTelefono: str_(p.ContactoTelefono).slice(0, 30), ContactoCorreo: correo, ContactoCumple: fechaOpc_(p.ContactoCumple, 'Cumpleaños') };
}

/** El RESPONSABLE es siempre quien crea la negociacion y no cambia. Los campos principales (nombre, monto, cliente, contacto) solo los modifica
 *  quien la creo; comentarios, archivos e historial son de todos los usuarios del ERP (a_negComentar / a_negSubir). */
function a_saveNeg(u, p) {
  need_(u, 'neg');
  const d = negValida_(p);
  let n;
  if (str_(p.ID)) {
    n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
    if (esHistorica_(n) && !esSupNeg_(u.email)) throw new Error('Esta negociación es histórica (cargada de VENTAS): solo consulta.');
    if (str_(n.CreadoPor).toLowerCase() !== u.email && !esSupNeg_(u.email)) throw new Error('Solo quien creó la negociación (' + negNombreDe_(n.CreadoPor) + ') puede modificar estos datos. Tú puedes comentar, subir archivos y mover la etapa.');
    Object.assign(n, d, { ActualizadoEn: hoy_() });
    negHist_(n, 'Modificó la negociación', u);
    update_('Negociaciones', n);
  } else {
    const etapa = str_(p.Etapa) || NEG_ETAPAS[0];
    if (NEG_ETAPAS.indexOf(etapa) < 0) throw new Error('Etapa inválida.');
    n = Object.assign({ ID: seq_('SEQ_NEG', 'NG-', 5), Fecha: hoy_(), Hora: negHora_(), ResponsableEmail: u.email, ResponsableNombre: u.nombre, Etapa: etapa, Cotizacion: '', ODP: '',
                        MotivoPerdido: '', MotivoDetalle: '', PerdidoEn: '', EtapaDesde: hoy_(), CreadoPor: u.email, ActualizadoEn: hoy_(), Historial: '[]',
                        FormaPago: '', EstatusPago: 'PENDIENTE', LiquidadoEn: '' }, d);
    negHist_(n, 'Creó la negociación en ' + etapa, u);
    insert_('Negociaciones', n);
  }
  return negOut_(n);
}

/** Mueve la negociacion de etapa. Pasar de COTIZACION PENDIENTE/ENVIADA a APROBADO (o mas adelante) convierte la cotizacion ligada en ODP. */
function a_moveNeg(u, p) {
  need_(u, 'neg');
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  if (esHistorica_(n) && !esSupNeg_(u.email)) throw new Error('Esta negociación es histórica (cargada de VENTAS): solo consulta.');
  const etapa = str_(p.Etapa), desde = n.Etapa, a = negIdx_(etapa), de = negIdx_(desde);
  if (a < 0) throw new Error(etapa === NEG_PERDIDO ? 'Para marcarla como perdida usa el botón PERDIDO (pide el motivo).' : 'Etapa inválida.');
  if (etapa === desde) return negOut_(n);
  let aviso = '';
  if (desde === NEG_PERDIDO && str_(n.Cotizacion)) { const cr = find_('Cotizaciones', 'Folio', n.Cotizacion); if (cr && !cr.ODP && cr.Estatus === 'Rechazada') update_('Cotizaciones', cr, { Estatus: 'Enviada' }); }
  if (a >= NEG_IDX_APROBADO && (de < NEG_IDX_APROBADO)) {            // incluye reabrir una PERDIDA directo a una etapa avanzada
    if (!str_(n.Cotizacion)) throw new Error('Antes de aprobar, crea o liga una cotización a la negociación (botón «Crear cotización»).');
    const cot = mustFind_('Cotizaciones', 'Folio', n.Cotizacion, 'Cotización');
    if (!cot.ODP) {
      const r = a_aprobarCot(u, { Folio: cot.Folio, FechaEntrega: p.FechaEntrega, _neg: 1 });
      n.ODP = r.Folio; aviso = ' Se creó la ' + r.Folio + '.';
    } else { n.ODP = cot.ODP; }
  }
  if (a === 1) { const cot1 = n.Cotizacion ? find_('Cotizaciones', 'Folio', n.Cotizacion) : null; if (cot1 && cot1.Estatus === 'Borrador') update_('Cotizaciones', cot1, { Estatus: 'Enviada' }); }
  if (str_(n.ODP)) {                                                  // la ODP acompaña a la negociacion
    const o = find_('ODP', 'Folio', n.ODP);
    if (o && a === 4 && o.Estatus === 'Abierta') update_('ODP', o, { Estatus: 'En producción' });
    if (o && a === 7 && ['Abierta', 'En producción'].indexOf(o.Estatus) >= 0) update_('ODP', o, { Estatus: 'Terminada' });
  }
  if (desde === NEG_PERDIDO) { n.MotivoPerdido = ''; n.MotivoDetalle = ''; n.PerdidoEn = ''; negHist_(n, 'Reabrió la negociación (estaba PERDIDA)', u); }
  negHist_(n, 'Movió de ' + desde + ' a ' + etapa + aviso, u);
  update_('Negociaciones', n, { Etapa: etapa, EtapaDesde: hoy_(), ActualizadoEn: hoy_() });
  insert_('NegComentarios', { ID: seq_('SEQ_NCOM', 'NC-', 6), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'sistema',
    Texto: 'Movió la negociación de ' + desde + ' a ' + etapa + '.' + aviso, Menciones: '' });
  negNotifica_([n.ResponsableEmail], u, 'Se movió tu negociación', u.nombre + ' movió «' + n.Nombre + '» de ' + desde + ' a ' + etapa + '.' + aviso, n.ID);
  const out = negOut_(n); out.aviso = aviso.trim();
  return out;
}

function a_perdidoNeg(u, p) {
  need_(u, 'neg');
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  if (esHistorica_(n) && !esSupNeg_(u.email)) throw new Error('Esta negociación es histórica (cargada de VENTAS): solo consulta.');
  if (n.Etapa === NEG_PERDIDO) throw new Error('La negociación ya está marcada como PERDIDA.');
  if (str_(n.ODP)) throw new Error('La negociación ya tiene la ' + n.ODP + ' (aprobada): para cancelarla usa la ODP.');
  const motivo = inList_(str_(p.Motivo).toUpperCase(), NEG_MOTIVOS, 'Motivo');
  const det = str_(p.Detalle);
  if (motivo === 'OTRO' && !det) throw new Error('Describe el motivo (máximo 200 caracteres).');
  if (det.length > 200) throw new Error('El motivo debe tener menos de 200 caracteres.');
  const desde = n.Etapa;
  negHist_(n, 'Marcó como PERDIDA (' + motivo + (det ? ': ' + det : '') + ')', u);
  update_('Negociaciones', n, { Etapa: NEG_PERDIDO, MotivoPerdido: motivo, MotivoDetalle: motivo === 'OTRO' ? det : '', PerdidoEn: hoy_(), EtapaDesde: hoy_(), ActualizadoEn: hoy_() });
  const cot = n.Cotizacion ? find_('Cotizaciones', 'Folio', n.Cotizacion) : null;
  if (cot && !cot.ODP && cot.Estatus !== 'Rechazada') update_('Cotizaciones', cot, { Estatus: 'Rechazada' });
  insert_('NegComentarios', { ID: seq_('SEQ_NCOM', 'NC-', 6), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'sistema',
    Texto: 'Marcó la negociación como PERDIDA desde ' + desde + '. Motivo: ' + motivo + (det ? ' — ' + det : ''), Menciones: '' });
  negNotifica_([n.ResponsableEmail], u, 'Negociación PERDIDA', u.nombre + ' marcó «' + n.Nombre + '» como PERDIDA. Motivo: ' + motivo + (det ? ' — ' + det : '') + '.', n.ID);
  return negOut_(n);
}

/** Una cotizacion creada o editada desde/para una negociacion mantiene su monto al dia. */
// ---- Ligar una ODP que ya existe con una negociacion (y su cotizacion) ----
/** ODP que se pueden ligar: sin negociacion (y, con sinCot, sin cotizacion). Las cargadas del historial ya estan ligadas a su negociacion. */
function a_odpsLibres(u, p) {
  needAny_(u, ['neg', 'neg_ver', 'odp_ver', 'crm', 'crm_ver']);
  const usadas = {}; read_('Negociaciones').forEach(function (n) { if (str_(n.ODP)) usadas[str_(n.ODP)] = 1; });
  const sinCot = !!(p && p.sinCot), vp = vePrecio_(u);
  return read_('ODP').filter(function (o) {
    if (o.Estatus === 'Cancelada' || esHistorica_(o)) return false;
    if (!(p && p.sinNeg === false) && usadas[str_(o.Folio)]) return false;
    return !sinCot || !str_(o.Cotizacion);
  }).map(function (o) { return { Folio: o.Folio, Fecha: str_(o.Fecha).slice(0, 10), Cliente: o.Cliente, Descripcion: str_(o.Proyecto) || str_(o.Descripcion), Estatus: o.Estatus, Cotizacion: str_(o.Cotizacion), Precio: vp ? num_(o.PrecioVenta) : null }; }).reverse().slice(0, 400);
}
function negDeOdp_(folio) { return read_('Negociaciones').filter(function (n) { return str_(n.ODP) === str_(folio); })[0] || null; }
/** Deja ligados los tres: negociacion, cotizacion y ODP (cada uno solo con lo que aun no tiene). */
function ligaTrio_(n, o, c, u) {
  if (c) {
    const ch = {}; if (str_(c.ODP) !== str_(o.Folio)) { ch.ODP = o.Folio; ch.Estatus = 'Aprobada'; } if (n && str_(c.NegociacionID) !== str_(n.ID)) ch.NegociacionID = n.ID;
    if (Object.keys(ch).length) update_('Cotizaciones', c, ch);
    if (str_(o.Cotizacion) !== str_(c.Folio)) update_('ODP', o, { Cotizacion: c.Folio });
  }
  if (n) {
    const ch2 = { ODP: o.Folio, ActualizadoEn: hoy_() };
    if (c && str_(n.Cotizacion) !== str_(c.Folio)) { ch2.Cotizacion = c.Folio; if (!num_(n.Monto) || !str_(n.Cotizacion)) ch2.Monto = num_(c.Subtotal); }
    else if (!num_(n.Monto) && num_(o.PrecioVenta)) ch2.Monto = num_(o.PrecioVenta);
    if (negIdx_(n.Etapa) < NEG_IDX_APROBADO) { ch2.Etapa = NEG_ETAPAS[NEG_IDX_APROBADO]; ch2.EtapaDesde = hoy_(); }
    negHist_(n, 'Se ligó la ' + o.Folio + (c ? ' (cotización ' + c.Folio + ')' : ''), u);
    update_('Negociaciones', n, ch2);
    negMsgSistema_(u, n, 'Se ligó la orden de producción ' + o.Folio + (c ? ' con la cotización ' + c.Folio : '') + '.');
    negNotifica_([n.ResponsableEmail], u, 'ODP ligada a tu negociación', 'Se ligó la ' + o.Folio + ' a «' + n.Nombre + '».', n.ID);
  }
}
/** Desde la negociacion: liga una ODP existente. La negociacion no debe tener ODP; puede tener una cotizacion viva (sin ODP). */
function a_negLigarODP(u, p) {
  need_(u, 'neg');
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación'), o = mustFind_('ODP', 'Folio', p.Folio, 'ODP');
  if (esHistorica_(n) || esHistorica_(o)) throw new Error('Las negociaciones y ODP históricas ya vienen ligadas entre sí.');
  if (str_(n.ODP)) throw new Error('La negociación ya tiene la ' + n.ODP + '.');
  if (n.Etapa === NEG_PERDIDO) throw new Error('La negociación está PERDIDA: reábrela primero.');
  if (o.Estatus === 'Cancelada') throw new Error('La ' + o.Folio + ' está cancelada.');
  const otra = negDeOdp_(o.Folio); if (otra) throw new Error('La ' + o.Folio + ' ya está ligada a la negociación ' + otra.ID + ' (' + otra.Nombre + ').');
  let c = str_(n.Cotizacion) ? find_('Cotizaciones', 'Folio', n.Cotizacion) : null;
  if (c && str_(c.ODP) && str_(c.ODP) !== str_(o.Folio)) throw new Error('La cotización ' + c.Folio + ' de la negociación ya generó la ' + c.ODP + '.');
  if (c && c.Estatus === 'Rechazada') throw new Error('La cotización ' + c.Folio + ' está rechazada. Quítala o crea otra antes de ligar la ODP.');
  if (c) {   // la ODP no puede venir de otra cotizacion distinta
    if (str_(o.Cotizacion) && str_(o.Cotizacion) !== str_(c.Folio)) throw new Error('La ' + o.Folio + ' viene de la cotización ' + o.Cotizacion + ', distinta a la de la negociación (' + c.Folio + ').');
  } else if (str_(o.Cotizacion)) {   // la negociacion no tiene cotizacion: se liga la de la ODP
    c = find_('Cotizaciones', 'Folio', o.Cotizacion);
    if (c && str_(c.NegociacionID) && str_(c.NegociacionID) !== str_(n.ID)) throw new Error('La cotización ' + c.Folio + ' de esa ODP ya está ligada a la negociación ' + c.NegociacionID + '.');
  }
  ligaTrio_(n, o, c || null, u);
  return negOut_(find_('Negociaciones', 'ID', n.ID));
}
/** Desde la ODP (o la cotizacion): liga una cotizacion a una ODP que no tiene. Si alguna de las dos ya tiene negociacion, se ligan juntas. */
function a_odpLigarCot(u, p) {
  needAny_(u, ['odp', 'crm']);
  const o = mustFind_('ODP', 'Folio', p.Folio, 'ODP'), c = mustFind_('Cotizaciones', 'Folio', p.Cot, 'Cotización');
  if (esHistorica_(o)) throw new Error('Las ODP históricas ya vienen ligadas.');
  if (str_(o.Cotizacion)) throw new Error('La ' + o.Folio + ' ya viene de la cotización ' + o.Cotizacion + '.');
  if (str_(c.ODP)) throw new Error('La cotización ' + c.Folio + ' ya generó la ' + c.ODP + '.');
  if (c.Estatus === 'Rechazada') throw new Error('La cotización ' + c.Folio + ' está rechazada.');
  if (o.Estatus === 'Cancelada') throw new Error('La ' + o.Folio + ' está cancelada.');
  const nO = negDeOdp_(o.Folio), nC = str_(c.NegociacionID) ? find_('Negociaciones', 'ID', c.NegociacionID) : null;
  if (nO && nC && nO.ID !== nC.ID) throw new Error('La ODP está ligada a la negociación ' + nO.ID + ' y la cotización a la ' + nC.ID + ': no se pueden juntar.');
  const n = nO || nC;
  if (n && str_(n.ODP) && str_(n.ODP) !== str_(o.Folio)) throw new Error('La negociación ' + n.ID + ' ya tiene la ' + n.ODP + '.');
  if (n && nC && str_(n.Cotizacion) && str_(n.Cotizacion) !== str_(c.Folio)) throw new Error('La negociación ' + n.ID + ' ya tiene la cotización ' + n.Cotizacion + '.');
  if (n && !nC && str_(n.Cotizacion) && str_(n.Cotizacion) !== str_(c.Folio)) throw new Error('La negociación ' + n.ID + ' de esa ODP ya tiene la cotización ' + n.Cotizacion + '.');
  if (n && n.Etapa === NEG_PERDIDO) throw new Error('La negociación ' + n.ID + ' está PERDIDA: reábrela primero.');
  ligaTrio_(n, o, c, u);
  return { Folio: o.Folio, Cotizacion: c.Folio, Negociacion: n ? n.ID : '' };
}

function negSincronizaCot_(c, u, nueva) {
  const n = find_('Negociaciones', 'ID', c.NegociacionID);
  if (!n) return;
  const ch = { Monto: num_(c.Subtotal), ActualizadoEn: hoy_() };
  if (nueva || !str_(n.Cotizacion)) { ch.Cotizacion = c.Folio; negHist_(n, 'Se ligó la cotización ' + c.Folio, u); }
  update_('Negociaciones', n, ch);
}
/** La cotizacion ligada se aprobo (aqui o desde Comercial): la negociacion pasa a APROBADO y guarda su ODP. */
function negAprobada_(id, folioODP, u, silencioso) {
  const n = find_('Negociaciones', 'ID', id);
  if (!n) return;
  const ch = { ODP: folioODP, ActualizadoEn: hoy_() };
  if (negIdx_(n.Etapa) < NEG_IDX_APROBADO) { ch.Etapa = NEG_ETAPAS[NEG_IDX_APROBADO]; ch.EtapaDesde = hoy_(); }
  negHist_(n, 'La cotización se aprobó y generó la ' + folioODP, u);
  update_('Negociaciones', n, ch);
  if (!silencioso) negNotifica_([n.ResponsableEmail], u, 'Negociación aprobada', 'La cotización de «' + n.Nombre + '» se aprobó y generó la ' + folioODP + '.', n.ID);
}

/** Liga una cotizacion hecha en Comercial a una negociacion existente. */
function a_negLigarCot(u, p) {
  need_(u, 'neg');
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const c = mustFind_('Cotizaciones', 'Folio', p.Folio, 'Cotización'); ownOr_(u, c);
  if (str_(c.NegociacionID)) throw new Error('La cotización ya está ligada a la negociación ' + c.NegociacionID + '.');
  if (str_(n.Cotizacion)) throw new Error('La negociación ya tiene la cotización ' + n.Cotizacion + '.');
  if (n.Etapa === NEG_PERDIDO) throw new Error('La negociación está PERDIDA: reábrela primero.');
  update_('Cotizaciones', c, { NegociacionID: n.ID });
  negSincronizaCot_(c, u, true);
  if (str_(c.ODP)) negAprobada_(n.ID, c.ODP, u, true);
  return negOut_(find_('Negociaciones', 'ID', n.ID));
}

function negMenciones_(texto) {
  const us = negUsuarios_(), loc = {};
  us.forEach(function (x) { const l = x.Email.split('@')[0]; loc[l] = (loc[l] || 0) + 1; });
  const tok = function (x) { const l = x.Email.split('@')[0]; return loc[l] > 1 ? x.Email : l; };
  const re = /(^|[\s(\[¡¿])@([\w.\-+]+@[\w.\-]+|[\w.\-+]+)/g, out = [];
  let m;
  while ((m = re.exec(String(texto || ''))) !== null) {
    const t = m[2].replace(/[.\-]+$/, '').toLowerCase();
    us.forEach(function (x) { if ((tok(x).toLowerCase() === t || x.Email === t) && out.indexOf(x.Email) < 0) out.push(x.Email); });
  }
  return out;
}

function a_negComentar(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const texto = str_(p.Texto);
  if (!texto && !(p.archivo && p.archivo.b64)) throw new Error('Escribe un comentario o adjunta un archivo.');
  if (texto.length > 3000) throw new Error('El comentario es demasiado largo (máx. 3000).');
  const ment = negMenciones_(texto);
  const c = insert_('NegComentarios', { ID: seq_('SEQ_NCOM', 'NC-', 6), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'comentario', Texto: texto, Menciones: ment.join(',') });
  let arch = null;
  if (p.archivo && p.archivo.b64) {
    arch = negGuardaArchivo_(u, n, c.ID, 'comentario', p.archivo);
    negHist_(n, 'Adjuntó el archivo ' + arch.Nombre + ' en un comentario', u); update_('Negociaciones', n);
  }
  if (ment.length) negNotifica_(ment, u, 'Te mencionaron en una negociación', u.nombre + ' te mencionó en «' + n.Nombre + '»:\n' + texto, n.ID);
  const ao = arch ? (function () { const o = clean_(arch); delete o.DriveID; return o; })() : null;
  return { comentario: clean_(c), archivo: ao, mencionados: ment.length };
}

/** Aviso por correo (y en la intranet) a los disenadores cuando se sube un archivo de diseño. */
function negAvisaDiseno_(u, n, a) {
  const dis = cfg_('NEG_DISENADORES', 'mario.nepomuceno@bfprint.com.mx,andrea.lozano@bfprint.com.mx').split(/[,;\s]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return x.indexOf('@') > 0; });
  const cuerpo = '<p><b>' + esc_(u.nombre) + '</b> subió un archivo de diseño a la negociación.</p><table style="border-collapse:collapse;font-size:14px">' +
    '<tr><td style="padding:3px 12px 3px 0;color:#7b869f">Negociación</td><td><b>' + esc_(n.ID + ' · ' + n.Nombre) + '</b></td></tr>' +
    '<tr><td style="padding:3px 12px 3px 0;color:#7b869f">Cliente</td><td>' + esc_(n.Cliente) + '</td></tr>' +
    '<tr><td style="padding:3px 12px 3px 0;color:#7b869f">Archivo</td><td>' + esc_(a.Nombre) + ' (' + negTam_(num_(a.Tamano)) + ')</td></tr>' +
    '<tr><td style="padding:3px 12px 3px 0;color:#7b869f">Etapa</td><td>' + esc_(n.Etapa) + '</td></tr>' +
    '<tr><td style="padding:3px 12px 3px 0;color:#7b869f">Responsable</td><td>' + esc_(n.ResponsableNombre) + '</td></tr></table>';
  const enviados = negCorreo_(dis, 'Archivo de diseño nuevo: ' + n.Nombre, 'Nuevo archivo de diseño por revisar', cuerpo, n.ID);
  const us = negUsuarios_().map(function (x) { return x.Email; });
  negNotifica_(dis.filter(function (e) { return us.indexOf(e) >= 0; }), u, 'Archivo de diseño nuevo', u.nombre + ' subió «' + a.Nombre + '» a la negociación «' + n.Nombre + '».', n.ID, true);
  negNotifica_([n.ResponsableEmail], u, 'Subieron un archivo a tu negociación', u.nombre + ' subió «' + a.Nombre + '» a «' + n.Nombre + '».', n.ID, true);
  return enviados;
}
function negTam_(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

/** Archivo de diseño / impresion (hasta 6 MB en una sola llamada; mas grande, por partes: a_negSubirInicio / a_negSubirParte). */
function a_negSubir(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const a = negGuardaArchivo_(u, n, '', 'diseno', p.archivo || {});
  return negCierraDiseno_(u, n, a);
}
function negCierraDiseno_(u, n, a) {
  negHist_(n, 'Subió el archivo de diseño ' + a.Nombre, u); update_('Negociaciones', n);
  insert_('NegComentarios', { ID: seq_('SEQ_NCOM', 'NC-', 6), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'sistema',
    Texto: 'Subió el archivo de diseño «' + a.Nombre + '». Se avisó a diseño.', Menciones: '' });
  const enviados = negAvisaDiseno_(u, n, a);
  const ao = clean_(a); delete ao.DriveID;
  return { archivo: ao, avisados: enviados };
}

// ----- archivos grandes (hasta 100 MB): sesion de carga reanudable de Drive; el navegador manda trozos y este servidor los reenvia -----
const NEG_GRANDE_MAX = 100 * 1048576;
function negNombreSeguro_(nombre) {
  const n = str_(nombre).replace(/[\\\/:*?"<>|]+/g, '_').slice(0, 150);
  if (!n) throw new Error('El archivo no tiene nombre.');
  const ext = (n.match(/\.([A-Za-z0-9]+)$/) || [])[1];
  if (ext && NEG_EXT_BLOQ.indexOf(ext.toLowerCase()) >= 0) throw new Error('Por seguridad no se permiten archivos .' + ext.toLowerCase() + '.');
  return n;
}
function a_negSubirInicio(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const nombre = negNombreSeguro_(p.nombre), tam = Math.floor(num_(p.tamano)), mime = str_(p.mime) || 'application/octet-stream';
  if (!(tam > 0)) throw new Error('El archivo está vacío.');
  if (tam > NEG_GRANDE_MAX) throw new Error('El archivo pesa más de 100 MB: ' + nombre);
  const tipo = p.tipo === 'comentario' ? 'comentario' : 'diseno';
  const r = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'post', contentType: 'application/json; charset=UTF-8', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(tam) },
    payload: JSON.stringify({ name: nombre, parents: [negCarpeta_().getId()], description: 'Negociación ' + n.ID + ' · ' + n.Nombre + ' · ' + u.email }) });
  const hd = r.getAllHeaders() || {};
  const uri = hd.Location || hd.location;
  if (r.getResponseCode() !== 200 || !uri) throw new Error('No se pudo iniciar la carga del archivo grande (' + r.getResponseCode() + '). Revisa que el script tenga autorizado el acceso a Drive y a servicios externos. ' + str_(r.getContentText()).slice(0, 120));
  const token = Utilities.getUuid();
  CacheService.getScriptCache().put('negup_' + token, JSON.stringify({ uri: uri, neg: n.ID, nombre: nombre, mime: mime, tam: tam, tipo: tipo, com: str_(p.comentario), u: u.email }), 21600);
  return { token: token };
}
function a_negSubirParte(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  let m = null; try { m = JSON.parse(CacheService.getScriptCache().get('negup_' + str_(p.token)) || 'null'); } catch (e) { m = null; }
  if (!m || m.u !== u.email) throw new Error('La carga del archivo venció. Vuelve a subirlo.');
  const bytes = Utilities.base64Decode(str_(p.b64)), ini = Math.floor(num_(p.inicio));
  if (!bytes.length || ini < 0 || ini + bytes.length > m.tam) throw new Error('Trozo de archivo inválido.');
  const r = UrlFetchApp.fetch(m.uri, { method: 'put', contentType: m.mime, payload: bytes, muteHttpExceptions: true,
    headers: { 'Content-Range': 'bytes ' + ini + '-' + (ini + bytes.length - 1) + '/' + m.tam } });
  const code = r.getResponseCode();
  if (code === 308) return { continua: true, recibido: ini + bytes.length };
  if (code !== 200 && code !== 201) throw new Error('Falló la carga del archivo (' + code + '): ' + str_(r.getContentText()).slice(0, 150));
  let id = ''; try { id = JSON.parse(r.getContentText()).id; } catch (e) { id = ''; }
  if (!id) throw new Error('Drive no devolvió el archivo subido.');
  CacheService.getScriptCache().remove('negup_' + str_(p.token));
  try { DriveApp.getFileById(id).setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* cuenta sin dominio: se queda privado */ }
  const n = mustFind_('Negociaciones', 'ID', m.neg, 'Negociación');
  const a = insert_('NegArchivos', { ID: seq_('SEQ_NARC', 'NA-', 6), Negociacion: n.ID, ComentarioID: m.com || '', Tipo: m.tipo, Nombre: m.nombre, Mime: m.mime, DriveID: id,
    Tamano: m.tam, Usuario: u.email, UsuarioNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Etapa: n.Etapa });
  if (m.tipo === 'diseno') return negCierraDiseno_(u, n, a);
  negHist_(n, 'Adjuntó el archivo ' + a.Nombre + ' en un comentario', u); update_('Negociaciones', n);
  const ao = clean_(a); delete ao.DriveID;
  return { archivo: ao, avisados: 0 };
}

function a_negArchivo(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const a = mustFind_('NegArchivos', 'ID', p.ID, 'Archivo');
  if (num_(a.Tamano) > 8 * 1048576) return { nombre: a.Nombre, enlace: DriveApp.getFileById(a.DriveID).getUrl() };   // grande: se abre en Drive
  const blob = DriveApp.getFileById(a.DriveID).getBlob();
  return { nombre: a.Nombre, mime: str_(a.Mime) || blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

/** Borra un archivo subido por error (diseno, comprobante, complemento o adjunto de comentario). Lo puede quitar quien lo subio, quien creo la negociacion o la administracion. */
function a_negEliminarArchivo(u, p) {
  need_(u, 'neg');
  const a = mustFind_('NegArchivos', 'ID', p.ID, 'Archivo');
  const n = mustFind_('Negociaciones', 'ID', a.Negociacion, 'Negociación');
  const puede = str_(a.Usuario).toLowerCase() === u.email || str_(n.CreadoPor).toLowerCase() === u.email || can_(u, '*') || esAdminCom_(u.email) || esSupNeg_(u.email);
  if (!puede) throw new Error('Solo quien subió el archivo (' + (str_(a.UsuarioNombre) || str_(a.Usuario)) + '), quien creó la negociación o la administración pueden eliminarlo.');
  try { DriveApp.getFileById(a.DriveID).setTrashed(true); } catch (e) { /* ya no estaba en Drive: se limpia igual el registro */ }
  deleteWhere_('NegArchivos', function (x) { return str_(x.ID) === str_(a.ID); });
  const quedan = read_('NegArchivos').filter(function (x) { return x.Negociacion === n.ID && x.Tipo === 'diseno'; }).length;
  negHist_(n, 'Eliminó el archivo ' + a.Nombre, u); update_('Negociaciones', n);
  negMsgSistema_(u, n, 'Eliminó el archivo «' + a.Nombre + '».');
  return { ID: a.ID, archivos: quedan };
}

// ==================== CHAT DE LA NEGOCIACION (conversacion en vivo; los comentarios se conservan aparte) ====================
const CHAT_MAX = 2000;
function chatId_() { return Utilities.getUuid().slice(0, 8); }
/** Participan: quien creo la negociacion, su responsable y los usuarios invitados. La administracion y los supervisores pueden entrar a cualquiera. */
function chatMiembros_(n) {
  const out = [], vis = {};
  const add = function (e, rol) { e = str_(e).toLowerCase(); if (!e || vis[e]) return; vis[e] = 1; out.push({ Email: e, Nombre: negNombreDe_(e), Rol: rol }); };
  add(n.ResponsableEmail, 'responsable'); add(n.CreadoPor, 'creador');
  read_('NegChatMiembros').forEach(function (m) { if (m.Negociacion === n.ID && str_(m.InvitadoPor) !== 'auto') add(m.Email, 'invitado'); });
  return out;
}
function chatAcceso_(u, n, mi) { return mi.some(function (x) { return x.Email === u.email; }) || can_(u, '*') || esAdminCom_(u.email) || esSupNeg_(u.email); }
function chatUltimoTs_(negId) {
  try { const v = CacheService.getScriptCache().get('chatts_' + negId); if (v) return num_(v); } catch (e) { /* nada */ }
  let mx = 0; read_('NegChat').forEach(function (c) { if (c.Negociacion === negId && num_(c.Ts) > mx) mx = num_(c.Ts); });
  return mx;
}
function chatGuardaTs_(negId, ts) { try { CacheService.getScriptCache().put('chatts_' + negId, String(ts), 21600); } catch (e) { /* nada */ } }
/** Marca lo leido por quien mira el chat (solo escribe cuando hay mensajes nuevos que mostrar). */
function chatVisto_(u, n, ts) {
  const m = read_('NegChatMiembros').filter(function (x) { return x.Negociacion === n.ID && str_(x.Email).toLowerCase() === u.email; })[0];
  if (m) { if (num_(m.Visto) < ts) update_('NegChatMiembros', m, { Visto: ts }); }
  else insert_('NegChatMiembros', { ID: 'CH-' + chatId_(), Negociacion: n.ID, Email: u.email, Nombre: u.nombre, InvitadoPor: 'auto', Fecha: hoy_(), Visto: ts });
}
/** Mensajes sin leer por negociacion para el usuario (solo las negociaciones donde participa). */
function chatNoLeidos_(u) {
  const out = {};
  try {
    const msgs = read_('NegChat'); if (!msgs.length) return out;
    const vistos = {}; read_('NegChatMiembros').forEach(function (m) { if (str_(m.Email).toLowerCase() === u.email) vistos[m.Negociacion] = num_(m.Visto); });
    const mios = {}; read_('Negociaciones').forEach(function (n) { if (str_(n.ResponsableEmail).toLowerCase() === u.email || str_(n.CreadoPor).toLowerCase() === u.email || vistos[n.ID] !== undefined) mios[n.ID] = 1; });
    msgs.forEach(function (c) { if (mios[c.Negociacion] && c.Tipo !== 'sistema' && str_(c.Autor).toLowerCase() !== u.email && num_(c.Ts) > (vistos[c.Negociacion] || 0)) out[c.Negociacion] = (out[c.Negociacion] || 0) + 1; });
  } catch (e) { /* el chat nunca debe tumbar el tablero */ }
  return out;
}
/** Lee el chat. desde = ultimo Ts que ya tiene el navegador: con el mismo Ts respondemos "sin novedad" sin tocar las hojas. */
function a_negChat(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const id = str_(p.ID), desde = num_(p.desde);
  if (desde > 0) { try { if (num_(CacheService.getScriptCache().get('chatts_' + id)) === desde) return { sinNovedad: true, ts: desde }; } catch (e) { /* sigue */ } }
  const n = mustFind_('Negociaciones', 'ID', id, 'Negociación');
  const mi = chatMiembros_(n);
  if (!chatAcceso_(u, n, mi)) return { acceso: false, miembros: mi };
  const todos = read_('NegChat').filter(function (c) { return c.Negociacion === n.ID; }).sort(function (a, b) { return num_(a.Ts) - num_(b.Ts); });
  const nuevos = todos.filter(function (c) { return num_(c.Ts) > desde; });
  const ult = todos.length ? num_(todos[todos.length - 1].Ts) : 0;
  chatGuardaTs_(n.ID, ult);
  if (mi.some(function (x) { return x.Email === u.email; }) && (nuevos.length || desde === 0)) chatVisto_(u, n, ult);
  return { acceso: true, mensajes: (desde === 0 ? nuevos.slice(-200) : nuevos).map(clean_), ts: ult, miembros: mi };
}
function a_negChatEnviar(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const mi = chatMiembros_(n);
  if (!chatAcceso_(u, n, mi)) throw new Error('No participas en este chat. Pídele a alguien del chat que te invite.');
  const texto = str_(p.Texto).trim();
  if (!texto) throw new Error('Escribe un mensaje.');
  if (texto.length > CHAT_MAX) throw new Error('El mensaje es demasiado largo (máx. ' + CHAT_MAX + ').');
  const prev = chatUltimoTs_(n.ID), ts = Math.max(Date.now(), prev + 1);
  const m = insert_('NegChat', { ID: 'CM-' + chatId_(), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Ts: ts, Texto: texto, Tipo: 'msg' });
  chatGuardaTs_(n.ID, ts);
  // avisa en la intranet a los demas solo si el chat llevaba rato callado (15 min), para no llenar de notificaciones
  if (!prev || ts - prev > 15 * 60000) {
    negNotifica_(mi.map(function (x) { return x.Email; }), u, 'Mensaje nuevo en el chat de una negociación', u.nombre + ' escribió en «' + n.Nombre + '»:\n' + texto.slice(0, 200), n.ID, true);
  }
  return { mensaje: clean_(m), ts: ts };
}
function a_negChatInvitar(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const mi = chatMiembros_(n);
  if (!chatAcceso_(u, n, mi)) throw new Error('Solo quienes participan en el chat pueden invitar a otras personas.');
  const us = negUsuarios_(), lista = (Array.isArray(p.Emails) ? p.Emails : str_(p.Emails || p.Email).split(/[,;\s]+/)).map(function (x) { return str_(x).toLowerCase(); }).filter(Boolean);
  if (!lista.length) throw new Error('Elige a quién invitar.');
  const nuevos = [];
  lista.forEach(function (e) {
    const x = us.filter(function (y) { return y.Email === e; })[0];
    if (!x) throw new Error('«' + e + '» no es usuario del ERP.');
    if (mi.some(function (y) { return y.Email === e; }) || nuevos.indexOf(e) >= 0) return;
    const prev = read_('NegChatMiembros').filter(function (m) { return m.Negociacion === n.ID && str_(m.Email).toLowerCase() === e; })[0];
    if (prev) update_('NegChatMiembros', prev, { InvitadoPor: u.email, Fecha: hoy_() });
    else insert_('NegChatMiembros', { ID: 'CH-' + chatId_(), Negociacion: n.ID, Email: e, Nombre: x.Nombre, InvitadoPor: u.email, Fecha: hoy_(), Visto: 0 });
    nuevos.push(e);
  });
  if (nuevos.length) {
    const ts = Math.max(Date.now(), chatUltimoTs_(n.ID) + 1);
    insert_('NegChat', { ID: 'CM-' + chatId_(), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Ts: ts,
      Texto: u.nombre + ' invitó a ' + nuevos.map(negNombreDe_).join(', ') + ' al chat.', Tipo: 'sistema' });
    chatGuardaTs_(n.ID, ts);
    negNotifica_(nuevos, u, 'Te invitaron al chat de una negociación', u.nombre + ' te invitó a conversar en «' + n.Nombre + '» (' + n.Cliente + ').', n.ID);
  }
  return { miembros: chatMiembros_(n), invitados: nuevos.length };
}
function a_negChatQuitar(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  const e = str_(p.Email).toLowerCase();
  const m = read_('NegChatMiembros').filter(function (x) { return x.Negociacion === n.ID && str_(x.Email).toLowerCase() === e && str_(x.InvitadoPor) !== 'auto'; })[0];
  if (!m) throw new Error('Esa persona no fue invitada al chat (es parte de la negociación).');
  if (!(e === u.email || str_(m.InvitadoPor).toLowerCase() === u.email || str_(n.CreadoPor).toLowerCase() === u.email || can_(u, '*') || esAdminCom_(u.email) || esSupNeg_(u.email))) throw new Error('Solo quien invitó, quien creó la negociación o la administración pueden sacar a alguien del chat.');
  update_('NegChatMiembros', m, { InvitadoPor: 'auto' });   // conserva su "visto" pero deja de ser invitado
  const ts = Math.max(Date.now(), chatUltimoTs_(n.ID) + 1);
  insert_('NegChat', { ID: 'CM-' + chatId_(), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Ts: ts,
    Texto: (e === u.email ? u.nombre + ' salió del chat.' : u.nombre + ' sacó a ' + negNombreDe_(e) + ' del chat.'), Tipo: 'sistema' });
  chatGuardaTs_(n.ID, ts);
  return { miembros: chatMiembros_(n) };
}

// ==================== PAGO DE LA NEGOCIACION (alimenta el pago de comisiones) ====================
const PAGO_FORMAS = ['efectivo', 'tarjeta', 'transferencia'];
const PAGO_ESTATUS = ['PENDIENTE', 'ADELANTO', 'LIQUIDADO'];
const PAGO_EXT = ['jpg', 'jpeg', 'png', 'pdf'];
const PAGO_MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf' };
function puedePago_(u, n) { return str_(n.CreadoPor).toLowerCase() === u.email || esAdminCom_(u.email) || esSupNeg_(u.email) || u.rol === 'FINANZAS'; }
function negMsgSistema_(u, n, texto) {
  insert_('NegComentarios', { ID: seq_('SEQ_NCOM', 'NC-', 6), Negociacion: n.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'sistema', Texto: texto, Menciones: '' });
}
/** Forma y estatus de pago. LIQUIDADO (pago al 100%) manda la negociacion a «A PAGO» en Pago de comisiones. */
function a_savePagoNeg(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  if (!puedePago_(u, n)) throw new Error('Solo quien creó la negociación, Finanzas o la administración de comisiones pueden cambiar los datos de pago.');
  const forma = str_(p.FormaPago).toLowerCase();
  if (forma && PAGO_FORMAS.indexOf(forma) < 0) throw new Error('Forma de pago inválida.');
  const est = inList_(str_(p.EstatusPago).toUpperCase() || 'PENDIENTE', PAGO_ESTATUS, 'Estatus de pago');
  const antes = str_(n.EstatusPago).toUpperCase() || 'PENDIENTE';
  const man = find_('Comisiones', 'Negociacion', n.ID);
  if (man && man.Estado === 'PAGADA' && est !== 'LIQUIDADO') throw new Error('La comisión de esta negociación ya fue pagada: no se puede quitar el estatus LIQUIDADO.');
  const ch = { FormaPago: forma, EstatusPago: est, ActualizadoEn: hoy_() };
  if (est === 'LIQUIDADO' && antes !== 'LIQUIDADO') ch.LiquidadoEn = hoy_();
  if (est !== 'LIQUIDADO') ch.LiquidadoEn = '';
  negHist_(n, 'Pago: ' + (forma ? forma : 'sin forma de pago') + ' · ' + est, u);
  update_('Negociaciones', n, ch);
  if (est !== antes) {
    negMsgSistema_(u, n, 'Estatus de pago: ' + antes + ' → ' + est + (forma ? ' (' + forma + ')' : '') + '.');
    if (est === 'LIQUIDADO') negNotifica_(comAdmins_(), u, 'Negociación liquidada', u.nombre + ' marcó como LIQUIDADO el pago de «' + n.Nombre + '» (' + n.Cliente + '). Pasa a A PAGO en Pago de comisiones.', n.ID, true);
  }
  const o = negOut_(n);
  o.sinComprobante = est === 'LIQUIDADO' && !read_('NegArchivos').some(function (a) { return a.Negociacion === n.ID && a.Tipo === 'comprobante'; });
  return o;
}
/** Complemento de pago (adelanto) o comprobante de pago: JPG, PNG o PDF. */
function a_negSubirPago(u, p) {
  needAny_(u, ['neg', 'neg_ver']);
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación');
  if (!puedePago_(u, n)) throw new Error('Solo quien creó la negociación, Finanzas o la administración de comisiones pueden subir comprobantes de pago.');
  const tipo = inList_(str_(p.tipo), ['complemento', 'comprobante'], 'Tipo de archivo');
  const arch = p.archivo || {}, ext = ((str_(arch.nombre).match(/\.([A-Za-z0-9]+)$/) || [])[1] || '').toLowerCase();
  if (PAGO_EXT.indexOf(ext) < 0) throw new Error('El ' + (tipo === 'complemento' ? 'complemento' : 'comprobante') + ' de pago debe ser JPG, PNG o PDF.');
  arch.mime = PAGO_MIME[ext];
  const a = negGuardaArchivo_(u, n, '', tipo, arch);
  negHist_(n, 'Subió el ' + (tipo === 'complemento' ? 'complemento' : 'comprobante') + ' de pago ' + a.Nombre, u); update_('Negociaciones', n);
  negMsgSistema_(u, n, 'Subió el ' + (tipo === 'complemento' ? 'complemento de pago (adelanto)' : 'comprobante de pago') + ' «' + a.Nombre + '».');
  const ao = clean_(a); delete ao.DriveID;
  return { archivo: ao };
}

// ==================== PAGO DE COMISIONES ====================
const COM_TIPOS = ['VENDEDOR', 'ADMINISTRATIVO', 'GERENCIA', 'NINGUNA'];
const COM_COLS = ['POR COMISIONAR', 'A PAGO', 'PAGADA', 'NO APLICA'];
const MESES_ES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
function comAdmins_() { return cfg_('COM_ADMIN', 'daniel.torres@bfprint.com.mx').split(/[,;\s]+/).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return x.indexOf('@') > 0; }); }
function esAdminCom_(email) { return comAdmins_().indexOf(String(email || '').toLowerCase()) >= 0; }
function comPct_(tipo) {
  const v = { VENDEDOR: cfg_('COM_VENDEDOR', '5'), ADMINISTRATIVO: cfg_('COM_ADMINISTRATIVO', '3.3'), GERENCIA: cfg_('COM_GERENCIA', '4') }[tipo];
  return v === undefined ? null : num_(v);
}
function comDiaPago_() { return Math.min(28, Math.max(1, Math.floor(num_(cfg_('COM_DIA_PAGO', '15'))) || 15)); }
function comMesTxt_(ym) { const m = String(ym || '').match(/^(\d{4})-(\d{2})/); return m ? MESES_ES[+m[2] - 1] + ' ' + m[1] : ''; }
/** Fecha de pago de una comision liquidada en `liq`: el dia de pago del mes siguiente. */
function comPagoDe_(liq) { const d = toDate_(str_(liq).slice(0, 10)); return d ? fmtDate_(new Date(d.getFullYear(), d.getMonth() + 1, comDiaPago_())) : ''; }
/** Proximo dia de pago a partir de hoy. */
function comSiguientePago_() { const h = toDate_(hoy_()), dia = comDiaPago_(); return fmtDate_(h.getDate() <= dia ? new Date(h.getFullYear(), h.getMonth(), dia) : new Date(h.getFullYear(), h.getMonth() + 1, dia)); }

function comContexto_() {
  const cx = { cli: {}, usr: {}, man: {}, comp: {} };
  read_('Clientes').forEach(function (c) { cx.cli[c.ID] = c; });
  read_('Usuarios').forEach(function (x) { const k = str_(x.Email).toLowerCase(); if (!cx.usr[k]) cx.usr[k] = x; });   // si el correo está repetido, manda el primer renglón (el mismo que edita la pantalla de usuarios)
  read_('Comisiones').forEach(function (m) { cx.man[m.Negociacion] = m; });
  read_('NegArchivos').forEach(function (a) { if (a.Tipo === 'comprobante') cx.comp[a.Negociacion] = (cx.comp[a.Negociacion] || 0) + 1; });
  return cx;
}
/** Una negociacion (de APROBADO en adelante) vista como tarjeta de comisiones. */
function comItem_(n, cx) {
  const hist = esHistorica_(n);   // historica: se pago por transferencia al 100%; se liquido el dia de la venta
  const base = num_(n.Monto), creador = str_(n.CreadoPor).toLowerCase(), us = cx.usr[creador];
  const tipo = us ? str_(us.TipoComision).toUpperCase() : '', pct = (tipo && tipo !== 'NINGUNA') ? comPct_(tipo) : null;
  const cli = n.ClienteID ? cx.cli[n.ClienteID] : null, comis = cli ? str_(cli.Comisiona).toUpperCase() : '';
  const est = hist ? 'LIQUIDADO' : (str_(n.EstatusPago).toUpperCase() || 'PENDIENTE'), liq = (str_(n.LiquidadoEn) || (hist ? str_(n.Fecha) : '')).slice(0, 10), man = cx.man[n.ID];
  let col = 'POR COMISIONAR', nota = '', pctU = pct, monto = pct !== null ? r2_(base * pct / 100) : null, mes = liq ? liq.slice(0, 7) : '', fechaPago = liq ? comPagoDe_(liq) : '';
  if (man && man.Estado === 'PAGADA') { col = 'PAGADA'; pctU = num_(man.Pct); monto = num_(man.Monto); mes = str_(man.Mes) || mes; fechaPago = str_(man.PagadaEn).slice(0, 10); }
  else if (man && man.Estado === 'NO_APLICA') { col = 'NO APLICA'; nota = 'Marcada por la administración'; }
  else if (tipo === 'NINGUNA') { col = 'NO APLICA'; nota = 'El usuario está omitido de comisiones'; }
  else if (hist && !us) { col = 'NO APLICA'; nota = 'Vendedor sin usuario en el ERP: no comisiona'; }
  else if (comis === 'NO') { col = 'NO APLICA'; nota = 'Cliente que no comisiona'; }
  else if (est === 'LIQUIDADO' && comis === 'SI' && pct !== null) { col = hist ? 'PAGADA' : 'A PAGO'; }   // las historicas ya estan pagadas
  return { ID: n.ID, Nombre: n.Nombre, Cliente: n.Cliente, ClienteID: n.ClienteID, Etapa: n.Etapa, Fecha: str_(n.Fecha).slice(0, 10), Creador: creador, CreadorNombre: us && str_(us.Nombre) ? str_(us.Nombre) : (str_(n.ResponsableNombre) || creador),
           Monto: base, Pct: pctU, Comision: monto, col: col, EstatusPago: est, FormaPago: str_(n.FormaPago), LiquidadoEn: liq, Mes: mes, MesTxt: comMesTxt_(mes), FechaPago: fechaPago, Nota: nota,
           faltaCliente: comis === '' && col === 'POR COMISIONAR', faltaTipo: tipo === '' && col === 'POR COMISIONAR', sinComprobante: !hist && est === 'LIQUIDADO' && !cx.comp[n.ID], tipo: tipo, historica: hist };
}
function a_comisiones(u, p) {
  needAny_(u, ['com_ver', 'neg_ver', 'neg']);
  const admin = esAdminCom_(u.email), filtro = admin ? str_(p.usuario).toLowerCase() : u.email, cx = comContexto_();
  let items = read_('Negociaciones').filter(function (n) { return n.Etapa !== NEG_PERDIDO && negIdx_(n.Etapa) >= NEG_IDX_APROBADO; }).map(function (n) { return comItem_(n, cx); });
  if (filtro) items = items.filter(function (i) { return i.Creador === filtro; });
  items.sort(function (a, b) { return (b.Fecha + b.ID) < (a.Fecha + a.ID) ? -1 : 1; });
  const sig = comSiguientePago_(), mesPago = sig.slice(0, 7), r = { venta: 0, proxima: 0, aPago: 0, enEspera: 0, porComisionar: 0, pagada: 0, pagadaN: 0 };
  items.forEach(function (i) {
    if (i.col !== 'NO APLICA') r.venta += i.Monto;
    if (i.col === 'POR COMISIONAR' && i.Comision !== null) r.porComisionar += i.Comision;
    if (i.col === 'A PAGO') { r.aPago += i.Comision; if (i.LiquidadoEn.slice(0, 7) < mesPago) r.proxima += i.Comision; else r.enEspera += i.Comision; }
    if (i.col === 'PAGADA') { r.pagada += i.Comision; r.pagadaN++; }
  });
  Object.keys(r).forEach(function (k) { r[k] = k === 'pagadaN' ? r[k] : r2_(r[k]); });
  const out = { admin: admin, yo: u.email, cols: COM_COLS, items: items, resumen: r, siguientePago: sig, diaPago: comDiaPago_(),
                tasas: { VENDEDOR: comPct_('VENDEDOR'), ADMINISTRATIVO: comPct_('ADMINISTRATIVO'), GERENCIA: comPct_('GERENCIA') }, usuarios: [], sinDefinir: [] };
  const us = cx.usr[u.email]; out.miTipo = us ? str_(us.TipoComision).toUpperCase() : '';
  if (admin) {
    out.usuarios = negUsuarios_().map(function (x) { const f = cx.usr[x.Email]; return { Email: x.Email, Nombre: x.Nombre, tipo: f ? str_(f.TipoComision).toUpperCase() : '' }; });
    out.sinDefinir = read_('Clientes').filter(function (c) { return !str_(c.Comisiona); }).map(function (c) { return { ID: c.ID, Nombre: c.Nombre, Comercial: str_(c.Comercial) }; });
  }
  return out;
}
/** Solo la administracion: pasa una comision a PAGADA (solo si esta A PAGO), a NO APLICA, o la devuelve a lo automatico. */
function a_comMover(u, p) {
  if (!esAdminCom_(u.email)) throw new Error('Solo la administración de comisiones puede mover comisiones.');
  const n = mustFind_('Negociaciones', 'ID', p.ID, 'Negociación'), cx = comContexto_(), it = comItem_(n, cx), dest = inList_(str_(p.Destino).toUpperCase(), ['PAGADA', 'NO_APLICA', 'AUTO'], 'Destino');
  const man = cx.man[n.ID];
  if (dest === 'AUTO') { if (man) deleteWhere_('Comisiones', function (m) { return m.Negociacion === n.ID; }); return { ok: true }; }
  if (dest === 'PAGADA') {
    if (it.col === 'PAGADA') return { ok: true };
    if (it.col !== 'A PAGO') throw new Error('Solo se puede pagar lo que está en A PAGO (cliente liquidado al 100%, cliente que comisiona y usuario con tipo de comisión).');
    const fila = { Negociacion: n.ID, Estado: 'PAGADA', Usuario: it.Creador, Pct: it.Pct, Base: it.Monto, Monto: it.Comision, Mes: it.Mes, PagadaEn: hoy_(), PagadaPor: u.email, Nota: str_(p.Nota), ActualizadoEn: hoy_() };
    if (man) update_('Comisiones', man, fila); else insert_('Comisiones', fila);
    negHist_(n, 'Comisión de ' + it.CreadorNombre + ' marcada como PAGADA (' + $mx_(it.Comision) + ')', u); update_('Negociaciones', n);
    negNotifica_([it.Creador], u, 'Tu comisión fue pagada', 'Se pagó tu comisión de «' + n.Nombre + '»: ' + $mx_(it.Comision) + ' (' + it.Pct + '% de ' + $mx_(it.Monto) + ').', n.ID);
    return { ok: true };
  }
  if (it.col === 'PAGADA' && !esHistorica_(n)) throw new Error('La comisión ya está PAGADA. Para corregirla, primero devuélvela a automático.');
  const fila2 = { Negociacion: n.ID, Estado: 'NO_APLICA', Usuario: it.Creador, Pct: '', Base: it.Monto, Monto: '', Mes: '', PagadaEn: '', PagadaPor: u.email, Nota: str_(p.Nota), ActualizadoEn: hoy_() };
  if (man) update_('Comisiones', man, fila2); else insert_('Comisiones', fila2);
  return { ok: true };
}
function $mx_(n) { return '$' + r2_(num_(n)).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
/** Solo la administracion define si un cliente comisiona. */
function a_comCliente(u, p) {
  if (!esAdminCom_(u.email)) throw new Error('Solo la administración de comisiones puede definir si un cliente comisiona.');
  const c = mustFind_('Clientes', 'ID', p.ID, 'Cliente'), v = str_(p.Comisiona).toUpperCase();
  if (['SI', 'NO'].indexOf(v) < 0) throw new Error('Elige SI o NO.');
  update_('Clientes', c, { Comisiona: v });
  read_('Actividades').forEach(function (a) { if (a.RefTipo === 'cliente' && a.RefID === c.ID && a.Estado !== 'TERMINADAS' && /^Definir cliente comisión/.test(a.Titulo)) {   // la tarea de definir se cierra sola
    actHist_(a, 'Cerrada automáticamente: la administración definió Comisiona = ' + v, u); update_('Actividades', a, { Estado: 'TERMINADAS', TerminadaEn: hoy_(), ActualizadoEn: hoy_() }); } });
  return clean_(c);
}
/** Cliente nuevo dado de alta por alguien que no es la administracion: aviso en la intranet + correo + tarea «Definir cliente comisión». */
function comNuevoCliente_(u, cli) {
  const adm = comAdmins_(); if (!adm.length) return;
  const act = actCrearInterna_(u, { Titulo: 'Definir cliente comisión: ' + cli.Nombre, Descripcion: u.nombre + ' dio de alta al cliente «' + cli.Nombre + '» (' + cli.ID + '). Define si comisiona o no en Comercial → Pago de comisiones → «Clientes por definir» (o en el registro del cliente, campo Comisiona).',
    Prioridad: 'Alta', ResponsableEmail: adm[0], Participantes: adm.slice(1), RefTipo: 'cliente', RefID: cli.ID, RefTexto: cli.ID + ' · ' + cli.Nombre, Fin: addDays_(hoy_(), 3) }, true);
  negNotifica_(adm, u, 'Cliente nuevo: define si comisiona', u.nombre + ' dio de alta al cliente «' + cli.Nombre + '» (' + cli.ID + '). Define si comisiona o no. Se creó la tarea «Definir cliente comisión» en Actividades.', act.ID);
}

// ==================== ACTIVIDADES (administrador de tareas) ====================
const ACT_ESTADOS = ['PENDIENTE', 'EN PROCESO', 'TERMINADAS'];
const ACT_PRIO = ['Baja', 'Media', 'Alta', 'Urgente'];
const ACT_REF = ['negociacion', 'cotizacion', 'odp', 'cliente'];
function actEmails_(v) { return (Array.isArray(v) ? v : str_(v).split(/[,;\s]+/)).map(function (x) { return str_(x).toLowerCase(); }).filter(function (x) { return x.indexOf('@') > 0; }); }
function actVisible_(u, a) {
  if (can_(u, '*') || esAdminCom_(u.email)) return true;
  return str_(a.CreadoPor).toLowerCase() === u.email || str_(a.ResponsableEmail).toLowerCase() === u.email || actEmails_(a.Participantes).indexOf(u.email) >= 0;
}
function actDe_(u, id) {
  const a = mustFind_('Actividades', 'ID', id, 'Actividad');
  if (!actVisible_(u, a)) throw new Error('No tienes acceso a esta actividad.');
  return a;
}
function actEsDueno_(u, a) { return str_(a.CreadoPor).toLowerCase() === u.email || can_(u, '*') || esAdminCom_(u.email); }
function actHist_(a, txt, u) {
  let h = []; try { h = JSON.parse(str_(a.Historial) || '[]'); } catch (e) { h = []; }
  h.push({ f: hoy_() + ' ' + negHora_(), p: u.email, n: u.nombre, t: txt });
  if (h.length > 80) h = h.slice(h.length - 80);
  a.Historial = JSON.stringify(h);
}
function actChecklist_(v) {
  let arr = v; if (!Array.isArray(arr)) { try { arr = JSON.parse(str_(v) || '[]'); } catch (e) { arr = []; } }
  return arr.slice(0, 40).map(function (x) { return { t: str_(x && x.t).slice(0, 120), h: !!(x && x.h) }; }).filter(function (x) { return x.t; });
}
function actOut_(a, nc, na) {
  const o = clean_(a); delete o.Historial;
  const ck = actChecklist_(a.Checklist);
  o.checklist = ck; o.partic = actEmails_(a.Participantes); o.comentarios = nc || 0; o.archivos = na || 0;
  o.vencida = !!(str_(a.Fin) && str_(a.Fin).slice(0, 10) < hoy_() && a.Estado !== 'TERMINADAS');
  delete o.Checklist; delete o.Participantes;
  return o;
}
function actRefTexto_(tipo, id) {
  if (!tipo) return '';
  if (ACT_REF.indexOf(tipo) < 0) throw new Error('Tipo de relación inválido.');
  if (!str_(id)) throw new Error('Elige el elemento relacionado.');
  if (tipo === 'negociacion') { const n = mustFind_('Negociaciones', 'ID', id, 'Negociación'); return n.ID + ' · ' + n.Nombre; }
  if (tipo === 'cotizacion') { const c = mustFind_('Cotizaciones', 'Folio', id, 'Cotización'); return c.Folio + ' · ' + c.Cliente; }
  if (tipo === 'odp') { const o = mustFind_('ODP', 'Folio', id, 'ODP'); return o.Folio + ' · ' + o.Cliente; }
  const c2 = mustFind_('Clientes', 'ID', id, 'Cliente'); return c2.ID + ' · ' + c2.Nombre;
}
/** Crea una actividad (uso interno y desde a_saveAct). `silencioso`: no manda el aviso de asignacion (quien llama avisa). */
function actCrearInterna_(u, d, silencioso) {
  const resp = str_(d.ResponsableEmail).toLowerCase() || u.email;
  const a = { ID: seq_('SEQ_ACT', 'AC-', 5), Titulo: str_(d.Titulo).slice(0, 150), Descripcion: str_(d.Descripcion).slice(0, 3000), Estado: ACT_ESTADOS.indexOf(d.Estado) >= 0 ? d.Estado : ACT_ESTADOS[0],
              Prioridad: ACT_PRIO.indexOf(d.Prioridad) >= 0 ? d.Prioridad : 'Media', ResponsableEmail: resp, ResponsableNombre: negNombreDe_(resp), Participantes: actEmails_(d.Participantes).join(','),
              CreadoPor: u.email, CreadoNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Inicio: str_(d.Inicio), Fin: str_(d.Fin), Etiquetas: str_(d.Etiquetas).slice(0, 120),
              Checklist: JSON.stringify(actChecklist_(d.Checklist)), RefTipo: str_(d.RefTipo), RefID: str_(d.RefID), RefTexto: str_(d.RefTexto), TerminadaEn: '', ActualizadoEn: hoy_(), Historial: '[]' };
  actHist_(a, 'Creó la actividad', u);
  insert_('Actividades', a);
  if (!silencioso && resp !== u.email) negNotifica_([resp], u, 'Te asignaron una actividad', u.nombre + ' te asignó «' + a.Titulo + '»' + (a.Fin ? ' (vence ' + a.Fin + ')' : '') + '.', a.ID);
  return a;
}
function a_actividades(u) {
  needAny_(u, ['act', 'act_ver']);
  const cc = {}, ca = {};
  read_('ActComentarios').forEach(function (c) { if (c.Tipo !== 'sistema') cc[c.Actividad] = (cc[c.Actividad] || 0) + 1; });
  read_('ActArchivos').forEach(function (x) { ca[x.Actividad] = (ca[x.Actividad] || 0) + 1; });
  return { estados: ACT_ESTADOS, prioridades: ACT_PRIO, yo: u.email, admin: can_(u, '*') || esAdminCom_(u.email),
           rows: read_('Actividades').filter(function (a) { return actVisible_(u, a); }).map(function (a) { return actOut_(a, cc[a.ID], ca[a.ID]); }) };
}
function a_actDetalle(u, p) {
  needAny_(u, ['act', 'act_ver']);
  const a = actDe_(u, p.ID);
  const com = read_('ActComentarios').filter(function (c) { return c.Actividad === a.ID; }).map(clean_);
  const arch = read_('ActArchivos').filter(function (x) { return x.Actividad === a.ID; }).map(function (x) { const o = clean_(x); delete o.DriveID; return o; });
  let hist = []; try { hist = JSON.parse(str_(a.Historial) || '[]'); } catch (e) { hist = []; }
  return { act: actOut_(a, com.filter(function (c) { return c.Tipo !== 'sistema'; }).length, arch.length), comentarios: com, archivos: arch, historial: hist };
}
function a_saveAct(u, p) {
  need_(u, 'act');
  const titulo = req_(p.Titulo, 'Título de la actividad').slice(0, 150);
  const us = negUsuarios_().map(function (x) { return x.Email; });
  const resp = str_(p.ResponsableEmail).toLowerCase() || u.email;
  if (us.indexOf(resp) < 0) throw new Error('El responsable no es un usuario activo del ERP.');
  const part = actEmails_(p.Participantes).filter(function (e) { return us.indexOf(e) >= 0 && e !== resp; });
  const ini = fechaOpc_(p.Inicio, 'Fecha inicial'), fin = fechaOpc_(p.Fin, 'Fecha límite');
  if (ini && fin && fin < ini) throw new Error('La fecha límite no puede ser anterior a la inicial.');
  const prio = ACT_PRIO.indexOf(p.Prioridad) >= 0 ? p.Prioridad : 'Media';
  const tipo = str_(p.RefTipo), refId = tipo ? str_(p.RefID) : '', refTxt = tipo ? actRefTexto_(tipo, refId) : '';
  let a;
  if (str_(p.ID)) {
    a = actDe_(u, p.ID);
    if (!actEsDueno_(u, a)) throw new Error('Solo quien creó la actividad (' + str_(a.CreadoNombre) + ') puede modificar estos datos. Tú puedes mover la actividad, marcar la lista, comentar y subir archivos.');
    const antes = str_(a.ResponsableEmail).toLowerCase();
    Object.assign(a, { Titulo: titulo, Descripcion: str_(p.Descripcion).slice(0, 3000), Prioridad: prio, ResponsableEmail: resp, ResponsableNombre: negNombreDe_(resp), Participantes: part.join(','), Inicio: ini, Fin: fin,
                       Etiquetas: str_(p.Etiquetas).slice(0, 120), Checklist: JSON.stringify(actChecklist_(p.Checklist)), RefTipo: tipo, RefID: refId, RefTexto: refTxt, ActualizadoEn: hoy_() });
    actHist_(a, 'Modificó la actividad', u); update_('Actividades', a);
    if (resp !== antes) negNotifica_([resp], u, 'Te asignaron una actividad', u.nombre + ' te asignó «' + a.Titulo + '»' + (a.Fin ? ' (vence ' + a.Fin + ')' : '') + '.', a.ID);
  } else {
    a = actCrearInterna_(u, { Titulo: titulo, Descripcion: p.Descripcion, Estado: p.Estado, Prioridad: prio, ResponsableEmail: resp, Participantes: part, Inicio: ini, Fin: fin, Etiquetas: p.Etiquetas, Checklist: p.Checklist, RefTipo: tipo, RefID: refId, RefTexto: refTxt });
    if (part.length) negNotifica_(part, u, 'Te agregaron a una actividad', u.nombre + ' te agregó como participante de «' + a.Titulo + '».', a.ID);
  }
  return actOut_(a);
}
function a_moveAct(u, p) {
  need_(u, 'act');
  const a = actDe_(u, p.ID), est = inList_(str_(p.Estado), ACT_ESTADOS, 'Estado');
  if (a.Estado === est) return actOut_(a);
  const de = a.Estado;
  actHist_(a, 'Movió de ' + de + ' a ' + est, u);
  update_('Actividades', a, { Estado: est, TerminadaEn: est === 'TERMINADAS' ? hoy_() : '', ActualizadoEn: hoy_() });
  insert_('ActComentarios', { ID: seq_('SEQ_ACOM', 'AM-', 6), Actividad: a.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'sistema', Texto: 'Movió la actividad de ' + de + ' a ' + est + '.', Menciones: '' });
  const quienes = [a.CreadoPor, a.ResponsableEmail];
  negNotifica_(quienes, u, est === 'TERMINADAS' ? 'Actividad terminada' : 'Cambió el estado de una actividad', u.nombre + ' movió «' + a.Titulo + '» de ' + de + ' a ' + est + '.', a.ID);
  return actOut_(a);
}
function a_actChecklist(u, p) {
  need_(u, 'act');
  const a = actDe_(u, p.ID), ck = actChecklist_(p.Checklist);
  actHist_(a, 'Actualizó la lista de pasos (' + ck.filter(function (x) { return x.h; }).length + '/' + ck.length + ')', u);
  update_('Actividades', a, { Checklist: JSON.stringify(ck), ActualizadoEn: hoy_() });
  return actOut_(a);
}
function a_delAct(u, p) {
  need_(u, 'act');
  const a = actDe_(u, p.ID);
  if (!actEsDueno_(u, a)) throw new Error('Solo quien creó la actividad o la administración puede eliminarla.');
  read_('ActArchivos').filter(function (x) { return x.Actividad === a.ID; }).forEach(function (x) { try { DriveApp.getFileById(x.DriveID).setTrashed(true); } catch (e) { /* ya no estaba */ } });
  deleteWhere_('ActArchivos', function (x) { return x.Actividad === a.ID; });
  deleteWhere_('ActComentarios', function (c) { return c.Actividad === a.ID; });
  deleteWhere_('Actividades', function (x) { return x.ID === a.ID; });
  return { ok: true };
}
function actGuardaArchivo_(u, a, comId, arch) {
  const nombre = negNombreSeguro_(arch && arch.nombre), b64 = str_(arch && arch.b64);
  if (!b64) throw new Error('El archivo llegó vacío.');
  if (b64.length > NEG_MAX_B64) throw new Error('El archivo pesa más de 8 MB: ' + nombre);
  const bytes = Utilities.base64Decode(b64);
  const f = negCarpeta_().createFile(Utilities.newBlob(bytes, str_(arch.mime) || 'application/octet-stream', nombre));
  f.setDescription('Actividad ' + a.ID + ' · ' + a.Titulo + ' · ' + u.email);
  return insert_('ActArchivos', { ID: seq_('SEQ_AARC', 'AA-', 6), Actividad: a.ID, ComentarioID: comId || '', Nombre: nombre, Mime: str_(arch.mime), DriveID: f.getId(), Tamano: bytes.length, Usuario: u.email, UsuarioNombre: u.nombre, Fecha: hoy_(), Hora: negHora_() });
}
function a_actComentar(u, p) {
  need_(u, 'act');
  const a = actDe_(u, p.ID), texto = str_(p.Texto);
  if (!texto && !(p.archivo && p.archivo.b64)) throw new Error('Escribe un comentario o adjunta un archivo.');
  if (texto.length > 3000) throw new Error('El comentario es demasiado largo (máx. 3000).');
  const ment = negMenciones_(texto);
  const c = insert_('ActComentarios', { ID: seq_('SEQ_ACOM', 'AM-', 6), Actividad: a.ID, Autor: u.email, AutorNombre: u.nombre, Fecha: hoy_(), Hora: negHora_(), Tipo: 'comentario', Texto: texto, Menciones: ment.join(',') });
  let arch = null;
  if (p.archivo && p.archivo.b64) { arch = actGuardaArchivo_(u, a, c.ID, p.archivo); actHist_(a, 'Adjuntó el archivo ' + arch.Nombre + ' en un comentario', u); update_('Actividades', a); }
  if (ment.length) negNotifica_(ment, u, 'Te mencionaron en una actividad', u.nombre + ' te mencionó en «' + a.Titulo + '»:\n' + texto, a.ID);
  const ao = arch ? (function () { const o = clean_(arch); delete o.DriveID; return o; })() : null;
  return { comentario: clean_(c), archivo: ao, mencionados: ment.length };
}
function a_actSubir(u, p) {
  need_(u, 'act');
  const a = actDe_(u, p.ID), arch = actGuardaArchivo_(u, a, '', p.archivo || {});
  actHist_(a, 'Subió el archivo ' + arch.Nombre, u); update_('Actividades', a);
  const ao = clean_(arch); delete ao.DriveID;
  return { archivo: ao };
}
function a_actArchivo(u, p) {
  needAny_(u, ['act', 'act_ver']);
  const x = mustFind_('ActArchivos', 'ID', p.ID, 'Archivo'); actDe_(u, x.Actividad);
  const blob = DriveApp.getFileById(x.DriveID).getBlob();
  return { nombre: x.Nombre, mime: str_(x.Mime) || blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

// ----- Calculo de armados (laminas rigidas) -----
function a_armadoMateriales(u) {
  needAny_(u, ['crm', 'crm_ver', 'neg', 'neg_ver']);
  return { margen: margenCot_(), materiales: tarifasDet_().map(function (t) { return { material: t.material, tieneCosto: !!(t.costoLamina || t.costoM2) }; }) };
}
/** Costo y precio de N laminas de un material. Costo por lamina = COSTO_LAMINA de TARIFAS; si no tiene, COSTO_M2 x area de la lamina. Precio = costo / (1 - margen). */
function a_armadoCosto(u, p) {
  needAny_(u, ['crm', 'crm_ver', 'neg', 'neg_ver']);
  const t = tarifasDet_().find(function (x) { return x.material.toUpperCase() === str_(p.Material).toUpperCase(); });
  if (!t) throw new Error('El material "' + str_(p.Material) + '" no está en TARIFAS.');
  const W = num_(p.Ancho) || 120, H = num_(p.Alto) || 240, area = W * H / 10000, lam = num_(p.Laminas);
  if (!(lam > 0)) throw new Error('No hay láminas que costear.');
  let cu = 0, nota = '', unidad = 'lamina';
  if (t.costoLamina) {
    const ref = t.ancho * t.largo > 0 ? t.ancho * t.largo : 2.88;   // m² de la lámina que se compra (TARIFAS)
    const igual = Math.abs(area - 2.88) < 0.001 || Math.abs(area - ref) < 0.001;
    cu = t.costoLamina * (igual ? 1 : area / ref);
    if (!igual) nota = 'El costo por lámina de TARIFAS se ajustó proporcionalmente al tamaño de lámina elegido.';
  }
  else if (t.costoM2) { cu = t.costoM2 * area; unidad = 'm2'; }
  else throw new Error('"' + t.material + '" no tiene costo por lámina ni por m² en TARIFAS (NA). Captúralo en Carga de material.');
  const mg = margenCot_(), costo = r2_(cu * lam), precio = r2_(costo / (1 - mg));
  const ver = veCostos_(u);
  return { material: t.material, margen: mg, costoLamina: ver ? r2_(cu) : null, costo: ver ? costo : null, precio: precio, precioLamina: r2_(precio / lam),
           partida: unidad === 'lamina' ? { Descripcion: t.material, Unidad: 'lamina', Cantidad: lam, Impresion: 'Sin impresión' }
                                        : { Descripcion: t.material, Unidad: 'm2', Cantidad: 1, M2: r4_(area * lam), Impresion: 'Sin impresión' }, nota: nota };
}

function a_notifs(u) {
  try { correosEnviar_(8); } catch (e) { /* los correos pendientes salen en la siguiente consulta */ }
  const mias = read_('Notificaciones').filter(function (x) { return str_(x.Email).toLowerCase() === u.email; }).reverse();
  return { sinLeer: mias.filter(function (x) { return !str_(x.Leida); }).length, rows: mias.slice(0, 40).map(clean_) };
}
function a_notifLeer(u, p) {
  const ids = (p && p.ids) || null;
  read_('Notificaciones').forEach(function (x) {
    if (str_(x.Email).toLowerCase() !== u.email || str_(x.Leida)) return;
    if (ids && ids.indexOf(x.ID) < 0) return;
    update_('Notificaciones', x, { Leida: 'SI' });
  });
  return a_notifs(u);
}

/** Metricas de negociaciones para el Dashboard y Direccion. q = filtros generales (desde, hasta, mes, anio); se filtra por la fecha de creacion. */
function resumenNegociaciones(q) {
  q = q || {};
  const out = { etapas: [], motivos: [], responsables: [], total: { n: 0, monto: 0 }, abiertas: { n: 0, monto: 0 }, enCurso: { n: 0, monto: 0 }, terminadas: { n: 0, monto: 0 }, ganadas: { n: 0, monto: 0 },
                perdidas: { n: 0, monto: 0 }, conversion: null, ticket: null, diasCierre: null };
  if (!ss_().getSheetByName(PREF + 'Negociaciones')) return out;
  resetCache_();
  const rows = read_('Negociaciones').filter(function (n) {
    const f = str_(n.Fecha);
    if (esHistorica_(n)) return false;   // la venta historica ya la cuenta el Dashboard: no se mezcla con el embudo
    return _enRango_(q, f) && _en_(q.mes || [], f.slice(0, 7)) && _en_(q.anio || [], f.slice(0, 4));
  });
  const porEt = {}, porMot = {}, porResp = {};
  NEG_ETAPAS.concat([NEG_PERDIDO]).forEach(function (e) { porEt[e] = { etapa: e, n: 0, monto: 0 }; });
  NEG_MOTIVOS.forEach(function (m) { porMot[m] = { motivo: m, n: 0, monto: 0 }; });
  let dias = 0, nd = 0;
  rows.forEach(function (n) {
    const m = num_(n.Monto), e = porEt[n.Etapa] || (porEt[n.Etapa] = { etapa: n.Etapa, n: 0, monto: 0 });
    e.n++; e.monto += m;
    const rk = str_(n.ResponsableNombre) || str_(n.ResponsableEmail) || '(sin responsable)';
    const r = porResp[rk] || (porResp[rk] = { responsable: rk, abiertas: 0, montoAbiertas: 0, ganadas: 0, montoGanadas: 0, perdidas: 0, montoPerdidas: 0 });
    const idx = negIdx_(n.Etapa);
    out.total.n++; out.total.monto += m;
    if (n.Etapa === NEG_PERDIDO) {
      out.perdidas.n++; out.perdidas.monto += m; r.perdidas++; r.montoPerdidas += m;
      const mo = porMot[n.MotivoPerdido] || (porMot[n.MotivoPerdido || 'SIN MOTIVO'] = { motivo: n.MotivoPerdido || 'SIN MOTIVO', n: 0, monto: 0 });
      mo.n++; mo.monto += m;
    } else if (idx < NEG_IDX_APROBADO) { out.abiertas.n++; out.abiertas.monto += m; r.abiertas++; r.montoAbiertas += m; }
    else {
      out.ganadas.n++; out.ganadas.monto += m; r.ganadas++; r.montoGanadas += m;
      if (idx === NEG_ETAPAS.length - 1) { out.terminadas.n++; out.terminadas.monto += m; } else { out.enCurso.n++; out.enCurso.monto += m; }
      if (str_(n.Fecha) && str_(n.EtapaDesde)) { dias += Math.max(0, diffDays_(n.Fecha, n.EtapaDesde)); nd++; }
    }
  });
  const r2m = function (o) { o.monto = r2_(o.monto); return o; };
  out.etapas = NEG_ETAPAS.concat([NEG_PERDIDO]).map(function (e) { return r2m(porEt[e]); });
  const lostN = out.perdidas.n;
  out.motivos = Object.keys(porMot).map(function (k) { const o = r2m(porMot[k]); o.pct = lostN ? r2_(o.n / lostN * 100) : 0; return o; }).filter(function (o) { return o.n > 0 || NEG_MOTIVOS.indexOf(o.motivo) >= 0; });
  out.responsables = Object.keys(porResp).map(function (k) { const o = porResp[k]; ['montoAbiertas', 'montoGanadas', 'montoPerdidas'].forEach(function (c) { o[c] = r2_(o[c]); }); return o; })
    .sort(function (a, b) { return (b.montoGanadas + b.montoAbiertas) - (a.montoGanadas + a.montoAbiertas); });
  ['total', 'abiertas', 'enCurso', 'terminadas', 'ganadas', 'perdidas'].forEach(function (k) { out[k].monto = r2_(out[k].monto); });
  const cerradas = out.ganadas.n + out.perdidas.n;
  out.conversion = cerradas ? r2_(out.ganadas.n / cerradas * 100) : null;
  out.ticket = out.ganadas.n ? r2_(out.ganadas.monto / out.ganadas.n) : null;
  out.diasCierre = nd ? r2_(dias / nd) : null;
  return out;
}

function correoRegistrado(correo) {
  if (!ss_().getSheetByName(PREF + 'Usuarios')) return false;
  correo = String(correo || '').toLowerCase();
  return read_('Usuarios').some(function (r) { return str_(r.Email).toLowerCase() === correo && str_(r.Activo).toUpperCase() !== 'NO'; });
}

/* Para Marketing (prospectos): clientes y cuantas cotizaciones / ODP vivas tiene cada uno. */
function estadoComercial() {
  const out = { clientes: [], cots: {}, odps: {} };
  if (!ss_().getSheetByName(PREF + 'Clientes')) return out;
  resetCache_();
  out.clientes = read_('Clientes').map(function (c) { return { ID: c.ID, Nombre: c.Nombre, Email: c.Email }; });
  if (ss_().getSheetByName(PREF + 'Cotizaciones')) read_('Cotizaciones').forEach(function (c) { if (c.Estatus !== 'Rechazada' && c.Estatus !== 'Cancelada') out.cots[c.ClienteID] = (out.cots[c.ClienteID] || 0) + 1; });
  if (ss_().getSheetByName(PREF + 'ODP')) read_('ODP').forEach(function (o) { if (o.Estatus !== 'Cancelada') out.odps[o.ClienteID] = (out.odps[o.ClienteID] || 0) + 1; });
  return out;
}

/* Crea el cliente del ERP desde un prospecto (o devuelve el que ya existe con ese nombre). El candado lo tiene quien llama. */
function clienteDeProspecto(ses, p) {
  resetCache_(); asegura_(true);
  const u = usuarioDe_(ses), ex = find_('Clientes', 'Nombre', p.Nombre);
  if (ex) return { ID: ex.ID, Nombre: ex.Nombre, nuevo: false };
  const c = a_saveCliente(u, p);
  return { ID: c.ID, Nombre: c.Nombre, nuevo: true };
}

return { nivel: nivel, claseAccion: claseAccion, estadoComercial: estadoComercial, clienteDeProspecto: clienteDeProspecto, resumenNegociaciones: resumenNegociaciones, run: run, instalar: instalar, importar: importar, vaciarCache: function () { cacheBump_(); }, comprasResumen: comprasResumen, importarCompras: importarCompras, importarHistorico: importarHistorico, homologarClientes: homologarClientes, rolDe: rolDe, correoRegistrado: correoRegistrado, resincronizar: resincronizar, esLectura: function (a) { return !!LECTURAS[a]; } };
})();

// ==================== PUNTOS DE ENTRADA (fuera de ERP) ====================
/* Desde la intranet. `clave` = sesion por codigo. Devuelve JSON {ok,data|error}. */
function erpApi(accion, payloadJson, clave) {
  var t0 = Date.now();
  try {
    var ses = _ses_(clave, !ERP.esLectura(String(accion)));
    if (!ERP.rolDe(ses)) { _bitacora_(ses.correo, 'ACCESO_NEGADO', 'erp ' + accion); throw new Error('Sin autorizacion para esta accion.'); }
    var p = payloadJson ? JSON.parse(payloadJson) : {};
    var pide = ERP.claseAccion(String(accion), p || {});
    if (ERP.nivel(ses) < pide) {
      _bitacora_(ses.correo, 'ACCESO_NEGADO', 'erp ' + accion + ' nivel ' + ERP.nivel(ses) + ' < ' + pide);
      throw new Error(pide >= 3 ? 'Tu permiso en el ERP no incluye editar ni eliminar.' : 'Tu permiso en el ERP es solo de consulta.');
    }
    var data = ERP.run(String(accion), p || {}, ses), ms = Date.now() - t0;
    if (ms > 6000) { try { _bitacora_(ses.correo, 'ERP_LENTO', String(accion) + ' ' + ms + ' ms'); } catch (_) { /* nada */ } }   // acciones lentas quedan en la bitacora
    return JSON.stringify({ ok: true, data: data, ms: ms });
  } catch (e) {
    if (/DEADLINE_EXCEEDED|tiempo de espera|servidor al leer/i.test((e && e.message) || '')) { try { _bitacora_('', 'ERP_TRANSITORIO', String(accion) + ': ' + ((e && e.message) || '')); } catch (_) { /* nada */ } }
    return JSON.stringify({ ok: false, error: (e && e.message) || String(e) });
  }
}

/* Menu Produccion > ERP: crea o repara las hojas ERP_*. */
/** Ejecutar UNA vez desde el editor o el menu (ERP > Autorizar archivos grandes): Google pide el permiso para servicios externos, que usa
 *  la carga de archivos de hasta 100 MB en Negociaciones. Despues publica una nueva version. */
function erpAutorizarArchivos() {
  const r = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user', { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  DriveApp.getRootFolder();
  const msg = r.getResponseCode() === 200 ? 'Permiso concedido: ya se pueden subir archivos de hasta 100 MB. Publica una nueva versión de la aplicación web.' : 'Google respondió ' + r.getResponseCode() + '. Revisa que la cuenta tenga acceso a Drive.';
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* sin interfaz */ }
  return msg;
}
function erpInstalar() {
  var msg = ERP.instalar();
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) { /* sin interfaz */ }
  return msg;
}
function erpImportarDatos() {
  var msg = ERP.importar();
  try { SpreadsheetApp.getUi().alert('Importación del ERP\n\n' + msg); } catch (e) { /* sin interfaz */ }
  return msg;
}
function erpImportarCompras() {
  var r = ERP.importarCompras(), msg = r.yaEstaban ? 'El histórico de órdenes de compra ya estaba cargado: no se tocó nada.' : 'Se cargaron ' + r.cargadas + ' órdenes de compra (histórico 2026) en la hoja ERP_OrdenesCompra. La columna Clasificacion quedó vacía para llenarla desde el ERP.';
  try { SpreadsheetApp.getUi().alert('Órdenes de compra', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* sin interfaz */ }
  return r;
}
function erpVaciarCache() {
  ERP.vaciarCache();
  try { SpreadsheetApp.getUi().alert('Caché del ERP vaciada', 'La próxima consulta lee directo de las hojas. Úsalo después de editar a mano las hojas ERP_*.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* sin interfaz */ }
}
function erpHomologarClientes() {
  var r = ERP.homologarClientes();
  var msg = 'Celdas corregidas en VENTAS/BASE: ' + r.hojas + '\nClientes del ERP unidos: ' + r.fusionados + ' · renombrados: ' + r.renombrados + '\nTextos corregidos en el ERP: ' + r.textos;
  try { SpreadsheetApp.getUi().alert('Clientes homologados', msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) { /* sin interfaz */ }
  return r;
}
function erpImportarHistorico() {
  var ui = null; try { ui = SpreadsheetApp.getUi(); } catch (e) { ui = null; }
  var sim = ERP.importarHistorico({ simular: true });
  var msg = 'Se cargarán al ERP:\n• ' + sim.neg + ' negociaciones (de VENTAS, etapa TERMINADO)\n• ' + sim.odp + ' órdenes de producción (de BASE, ' + sim.base + ' renglones)\n• ' + sim.cli + ' clientes nuevos\n\nNo se escribe nada en VENTAS ni en BASE: el Dashboard no cambia. Lo que ya estaba cargado se salta.';
  if (ui) { if (ui.alert('Cargar historial al ERP', msg + '\n\n¿Continuar?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return sim; }
  var r = ERP.importarHistorico();
  if (ui) { ui.alert('Listo', 'Negociaciones nuevas: ' + r.neg + ' (completadas: ' + r.actualizadas + ')\nODP: ' + r.odp + ' (' + r.det + ' partidas)\nClientes nuevos: ' + r.cli + ' · con comercial asignado: ' + r.comercial + '\nClientes por definir si comisionan: ' + r.porDefinir, ui.ButtonSet.OK); }
  return r;
}
function erpResincronizar() {
  var n = ERP.resincronizar();
  try { SpreadsheetApp.getUi().alert('Se actualizaron ' + n + ' ODP en VENTAS.'); } catch (e) { /* sin interfaz */ }
  return n;
}
