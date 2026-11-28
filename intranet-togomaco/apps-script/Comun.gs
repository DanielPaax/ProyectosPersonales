/**
 * Comun.gs · utilidades y motor de hojas que comparten todos los módulos de la intranet TOGOMA-CO.
 *
 * Todos los módulos guardan sus datos en el mismo Google Sheet. Cada catálogo o documento es una hoja
 * descrita en ENT (más abajo): el motor lee, guarda y elimina filas sin que cada módulo repita ese código.
 * Las columnas técnicas (ID, datos en JSON) van ocultas; el resto se puede leer, filtrar y hasta editar en el Sheet.
 *
 * Reglas para no romper el orden de carga de los archivos de Apps Script:
 *  - nada de lo que se ejecuta al cargar (const, etc.) puede usar funciones de otro archivo;
 *  - los «antes» de ENT llaman a funciones de otros archivos solo cuando se invocan.
 */

/* ---------- utilidades ---------- */

function conBloqueo_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function hoy_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }

function usuario_() {
  try { return String(Session.getActiveUser().getEmail() || ''); } catch (e) { return ''; }
}

function nuevoId_() { return Date.now() * 1000 + Math.floor(Math.random() * 1000); }

function r2_(x) { return Math.round((Number(x) || 0) * 100) / 100; }

function r4_(x) { return Math.round((Number(x) || 0) * 10000) / 10000; }

function letra_(n) { // 1 -> A, 27 -> AA
  let s = '';
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/* ---------- configuración y folios (hoja Config) ---------- */

function hojaCfg_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('Config');
  if (sh) return sh;
  sh = ss.insertSheet('Config');
  sh.getRange(1, 1, 1, 2).setValues([['Clave', 'Valor']]).setFontWeight('bold');
  sh.getRange('B:B').setNumberFormat('@');
  return sh;
}

function leerKv_() {
  const o = {};
  hojaCfg_().getDataRange().getValues().forEach(function (r) { if (r[0]) o[r[0]] = r[1]; });
  return o;
}

function guardarKv_(clave, valor) {
  const sh = hojaCfg_(), v = sh.getDataRange().getValues();
  for (let i = 0; i < v.length; i++) {
    if (v[i][0] === clave) { sh.getRange(i + 1, 2).setValue(valor); return; }
  }
  sh.appendRow([clave, valor]);
}

/** Siguiente folio de una serie (por ejemplo folio_('folioCom', 'COM-') -> COM-0001). Llamar con el bloqueo ya tomado. */
function folio_(clave, prefijo) {
  const n = (Number(leerKv_()[clave]) || 0) + 1;
  guardarKv_(clave, n);
  return prefijo + ('0000' + n).slice(-4);
}

/** Busca el ID en una columna (por defecto la de cotizaciones) y devuelve el número de fila, o 0. */
function buscarFila_(sh, id, col) {
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const ids = sh.getRange(2, col || CC_COL.ID, n - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

/* ---------- hojas de la intranet ----------
 * cols: [clave, encabezado, tipo, 'h' si va oculta]
 * tipos: txt (por defecto), num (número o vacío), num0 (número, 0 por defecto), bool (Sí/No, Sí por defecto),
 *        boolf (Sí/No, No por defecto), fecha (texto aaaa-mm-dd), id (ID de la fila), ref (ID de otra hoja), json.
 */
const ENT = {
  proveedores: {
    hoja: 'Proveedores', clave: 'nombre', req: [['nombre', 'el nombre del proveedor']],
    cols: [['nombre', 'Nombre'], ['rfc', 'RFC'], ['contacto', 'Contacto'], ['tel', 'Teléfono'], ['correo', 'Correo'],
      ['direccion', 'Dirección'], ['condiciones', 'Condiciones de pago'], ['notas', 'Notas'], ['activo', 'Activo', 'bool'],
      ['id', 'ID', 'id', 'h'], ['actualizado', 'Actualizado', 'fecha']]
  },
  articulos: {
    hoja: 'ArticulosCompra', clave: 'articulo', req: [['articulo', 'el nombre del artículo'], ['proveedorId', 'el proveedor']],
    antes: function (n, a) { articuloAntes_(n, a); },
    cols: [['articulo', 'Artículo'], ['variante', 'Variante'], ['proveedor', 'Proveedor'], ['marca', 'Marca'],
      ['presentacion', 'Presentación (cantidad)', 'num'], ['unidad', 'Unidad'], ['descPres', 'Descripción de la presentación'],
      ['codigoProv', 'Código del proveedor'], ['costo', 'Costo por presentación', 'num0'], ['costoUnidad', 'Costo por unidad', 'num0'],
      ['iva', 'IVA %', 'num'], ['categoria', 'Categoría'], ['productoId', 'ID producto de inventario', 'ref', 'h'],
      ['activo', 'Activo', 'bool'], ['id', 'ID', 'id', 'h'], ['proveedorId', 'ID proveedor', 'ref', 'h'], ['actualizado', 'Actualizado', 'fecha']]
  },
  // El catálogo de productos de toda la intranet. Las primeras 14 columnas son las que ya usaba la calculadora
  // (ficha de impresión 3D); las demás se agregaron al final para no mover datos existentes.
  productos: {
    hoja: 'Productos', clave: 'nombre', req: [['nombre', 'el nombre del producto']],
    antes: function (n, a) { productoAntes_(n, a); },
    cols: [['nombre', 'Producto'], ['material', 'Material'], ['peso', 'Peso por pieza (g)', 'num0'], ['h', 'Horas de impresión', 'num0'],
      ['m', 'Minutos', 'num0'], ['precio', 'Precio de venta', 'num'], ['notas', 'Notas'],
      ['c', 'Costo por kg (si el material no está en inventario)', 'num'], ['id', 'ID', 'id', 'h'], ['mat', 'ID material', 'ref', 'h'],
      ['actualizado', 'Actualizado', 'fecha'], ['largo', 'Largo (cm)', 'num'], ['ancho', 'Ancho (cm)', 'num'], ['alto', 'Alto (cm)', 'num'],
      ['codigo', 'Código'], ['categoria', 'Categoría'], ['tipo', 'Tipo'], ['unidad', 'Unidad'], ['costo', 'Costo', 'num'],
      ['minimo', 'Existencia mínima', 'num'], ['activo', 'Activo', 'bool'], ['descripcion', 'Descripción']]
  },
  movimientos: {
    hoja: 'Movimientos', clave: 'fecha', req: [['fecha', 'la fecha'], ['productoId', 'el producto']],
    cols: [['fecha', 'Fecha', 'fecha'], ['codigo', 'Código'], ['producto', 'Producto'], ['tipo', 'Tipo'], ['cantidad', 'Cantidad', 'num0'],
      ['motivo', 'Motivo'], ['refFolio', 'Referencia'], ['notas', 'Notas'], ['creo', 'Registró'], ['id', 'ID', 'id', 'h'],
      ['productoId', 'ID producto', 'ref', 'h'], ['refTipo', 'Tipo de referencia', 'txt', 'h'], ['refId', 'ID de referencia', 'ref', 'h']]
  },
  compras: {
    hoja: 'Compras', clave: 'folio', req: [['folio', 'el folio'], ['proveedorId', 'el proveedor']],
    cols: [['folio', 'Folio'], ['fecha', 'Fecha', 'fecha'], ['proveedor', 'Proveedor'], ['factura', 'Factura / referencia'],
      ['formaPago', 'Forma de pago'], ['estadoPago', 'Estado de pago'], ['recibida', 'Recibida', 'boolf'], ['subtotal', 'Subtotal', 'num0'],
      ['iva', 'IVA', 'num0'], ['total', 'Total', 'num0'], ['notas', 'Notas'], ['creo', 'Registró'], ['actualizado', 'Actualizado', 'fecha'],
      ['id', 'ID', 'id', 'h'], ['proveedorId', 'ID proveedor', 'ref', 'h'], ['lineas', 'Datos (no editar)', 'json', 'h']]
  },
  ventas: {
    hoja: 'Ventas', clave: 'folio', req: [['folio', 'el folio']],
    cols: [['folio', 'Folio'], ['fecha', 'Fecha', 'fecha'], ['cliente', 'Cliente'], ['cotizacion', 'Cotización'], ['formaPago', 'Forma de pago'],
      ['estado', 'Estado'], ['subtotal', 'Subtotal', 'num0'], ['ivaPct', 'IVA %', 'num0'], ['iva', 'IVA', 'num0'], ['total', 'Total', 'num0'],
      ['notas', 'Notas'], ['creo', 'Registró'], ['actualizado', 'Actualizado', 'fecha'], ['id', 'ID', 'id', 'h'],
      ['clienteId', 'ID cliente', 'ref', 'h'], ['lineas', 'Datos (no editar)', 'json', 'h']]
  }
};

const CC_MAX_CELDA = 45000; // una celda de Sheets admite 50,000 caracteres

/* ---------- motor de hojas ---------- */

const _hojasListas = {};

function ent_(nombre) {
  const E = ENT[nombre];
  if (!E) throw new Error('Hoja desconocida: ' + nombre);
  return E;
}

function colIdx_(E, k) {
  for (let i = 0; i < E.cols.length; i++) if (E.cols[i][0] === k) return i + 1;
  return 0;
}

function encabezados_(sh, E, desde) {
  const h = E.cols.slice(desde).map(function (c) { return c[1]; });
  sh.getRange(1, desde + 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#316966').setFontColor('#ffffff');
}

/** Devuelve la hoja; si no existe la crea, y si existe con menos columnas (versión anterior) agrega las que faltan al final. */
function hoja_(nombre) {
  const E = ent_(nombre), ss = SpreadsheetApp.getActiveSpreadsheet(), w = E.cols.length;
  let sh = ss.getSheetByName(E.hoja);
  if (!sh) {
    sh = ss.insertSheet(E.hoja);
    encabezados_(sh, E, 0);
    sh.setFrozenRows(1);
    E.cols.forEach(function (c, i) {
      if (c[2] === 'fecha') sh.getRange(letra_(i + 1) + ':' + letra_(i + 1)).setNumberFormat('@');
      if (c[3] === 'h') sh.hideColumns(i + 1);
    });
  } else if (!_hojasListas[nombre]) {
    if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
    let desde = 0;
    while (desde < w && sh.getRange(1, desde + 1).getValue() !== '') desde++;
    if (desde < w) encabezados_(sh, E, desde);
  }
  _hojasListas[nombre] = true;
  return sh;
}

function filaObj_(E, r) {
  const o = {};
  E.cols.forEach(function (c, i) {
    const x = r[i], t = c[2] || 'txt';
    if (t === 'num') o[c[0]] = x === '' || x == null ? '' : (isFinite(Number(x)) ? Number(x) : '');
    else if (t === 'num0') o[c[0]] = isFinite(Number(x)) ? Number(x) : 0;
    else if (t === 'bool') o[c[0]] = !(x === 'No' || x === false);
    else if (t === 'boolf') o[c[0]] = x === 'Sí' || x === true;
    else if (t === 'id' || t === 'ref') o[c[0]] = x === '' || x == null || !isFinite(Number(x)) ? '' : Number(x);
    else if (t === 'json') { try { o[c[0]] = x === '' ? null : JSON.parse(String(x)); } catch (e) { o[c[0]] = null; } }
    else if (t === 'fecha') o[c[0]] = x instanceof Date ? Utilities.formatDate(x, Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(x == null ? '' : x).trim();
    else o[c[0]] = String(x == null ? '' : x).trim();
  });
  return o;
}

function objFila_(E, o) {
  return E.cols.map(function (c) {
    const x = o[c[0]], t = c[2] || 'txt';
    if (t === 'num') return x === '' || x == null || !isFinite(Number(x)) ? '' : Number(x);
    if (t === 'num0') return isFinite(Number(x)) ? Number(x) : 0;
    if (t === 'bool') return x === false || x === 'No' ? 'No' : 'Sí';
    if (t === 'boolf') return x === true || x === 'Sí' ? 'Sí' : 'No';
    if (t === 'id' || t === 'ref') return x === '' || x == null || !isFinite(Number(x)) ? '' : Number(x);
    if (t === 'json') return x == null ? '' : JSON.stringify(x);
    return x == null ? '' : String(x);
  });
}

/** Lee todas las filas como objetos. Las filas escritas a mano en el Sheet sin ID reciben uno. */
function leer_(nombre, enBloqueo) {
  const E = ent_(nombre), sh = hoja_(nombre), n = sh.getLastRow(), w = E.cols.length;
  if (n < 2) return [];
  const iId = colIdx_(E, 'id') - 1, iClave = colIdx_(E, E.clave) - 1, iAct = colIdx_(E, 'actualizado');
  let v = sh.getRange(2, 1, n - 1, w).getValues();
  const falta = function (r) { return String(r[iClave] == null ? '' : r[iClave]).trim() && !r[iId]; };
  if (v.some(falta)) {
    const arreglar = function () {
      v = sh.getRange(2, 1, n - 1, w).getValues();
      v.forEach(function (r, i) {
        if (!falta(r)) return;
        sh.getRange(i + 2, iId + 1).setValue(nuevoId_() + i);
        if (iAct) sh.getRange(i + 2, iAct).setValue(hoy_());
      });
    };
    if (enBloqueo) arreglar(); else conBloqueo_(arreglar);
    v = sh.getRange(2, 1, n - 1, w).getValues();
  }
  return v.filter(function (r) { return String(r[iClave] == null ? '' : r[iClave]).trim(); }).map(function (r) { return filaObj_(E, r); });
}

/** Crea o actualiza una fila. Los campos que no vienen en `rec` conservan su valor (así un módulo no borra datos de otro). Llamar con el bloqueo tomado. */
function guardarEnt_(nombre, rec) {
  const E = ent_(nombre), sh = hoja_(nombre), iId = colIdx_(E, 'id');
  let id = rec.id, fila = 0;
  if (id) fila = buscarFila_(sh, id, iId);
  else { do { id = nuevoId_(); fila = buscarFila_(sh, id, iId); } while (fila); } // un ID nuevo nunca debe coincidir con uno existente
  const ant = fila ? filaObj_(E, sh.getRange(fila, 1, 1, E.cols.length).getValues()[0]) : null;
  const nuevo = {};
  E.cols.forEach(function (c) { nuevo[c[0]] = rec[c[0]] !== undefined ? rec[c[0]] : (ant ? ant[c[0]] : undefined); });
  nuevo.id = id;
  if (colIdx_(E, 'actualizado')) nuevo.actualizado = hoy_();
  if (E.antes) E.antes(nuevo, ant);
  (E.req || []).forEach(function (r) {
    if (String(nuevo[r[0]] == null ? '' : nuevo[r[0]]).trim() === '') throw new Error('Falta ' + r[1] + '.');
  });
  const datos = objFila_(E, nuevo);
  datos.forEach(function (x) { if (typeof x === 'string' && x.length > CC_MAX_CELDA) throw new Error('Los datos son demasiado grandes para guardarse en una celda del Sheet.'); });
  if (!fila) fila = sh.getLastRow() + 1;
  sh.getRange(fila, 1, 1, E.cols.length).setValues([datos]);
  return filaObj_(E, datos);
}

function eliminarEnt_(nombre, id) {
  const E = ent_(nombre), sh = hoja_(nombre), fila = buscarFila_(sh, id, colIdx_(E, 'id'));
  if (fila) sh.deleteRow(fila);
  return !!fila;
}

/* ---------- hojas auxiliares de reporte (se regeneran desde los documentos) ---------- */

function hojaAux_(nombre, encabezados) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(nombre);
  if (sh) return sh;
  sh = ss.insertSheet(nombre);
  sh.getRange(1, 1, 1, encabezados.length).setValues([encabezados]).setFontWeight('bold').setBackground('#316966').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.hideColumns(encabezados.length);
  return sh;
}

/** Reemplaza las filas de un documento (la última columna es el ID del documento). */
function detReemplazar_(nombre, encabezados, id, filas) {
  const sh = hojaAux_(nombre, encabezados), ci = encabezados.length, n = sh.getLastRow();
  if (n >= 2) {
    const ids = sh.getRange(2, ci, n - 1, 1).getValues();
    for (let i = ids.length - 1; i >= 0; i--) if (String(ids[i][0]) === String(id)) sh.deleteRow(i + 2);
  }
  if (filas.length) sh.getRange(sh.getLastRow() + 1, 1, filas.length, ci).setValues(filas);
}
