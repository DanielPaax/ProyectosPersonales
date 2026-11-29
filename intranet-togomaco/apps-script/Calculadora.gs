/**
 * Calculadora.gs · módulo Calculadora de costos y precios de la intranet TOGOMA-CO.
 *
 * Guarda las cotizaciones y las tarifas en el Sheet, y comparte con el resto de la intranet los catálogos de
 * clientes y de productos. Las utilidades (bloqueos, folios, motor de hojas) están en Comun.gs.
 *
 * Hojas de este módulo:
 *   Cotizaciones  una fila por cotización (la cotización completa vive en la columna «Datos», oculta).
 *   Materiales    inventario de materiales con su costo (alimenta los cálculos de la calculadora).
 *   Clientes      catálogo de clientes (también lo usa el módulo Ventas).
 *   Productos     catálogo de productos de toda la intranet (lo administra el módulo Inventario).
 *   Config        tarifas compartidas y contadores de folios.
 */

const CC_HOJA_COT = 'Cotizaciones';
const CC_HOJA_CFG = 'Config';
const CC_HOJA_MAT = 'Materiales';
const CC_MAT_ENC = ['Material', 'Marca', 'Presentación', 'Unidad', 'Proveedor', 'Costo presentación', 'Costo por unidad', 'Área', 'ID', 'Actualizado'];
const CC_MCOL = { ID: 9 };
const CC_AREAS = ['Ambos', '3D', 'Carpintería'];
const CC_HOJA_CLI = 'Clientes';
const CC_CLI_ENC = ['Nombre', 'RFC', 'Dirección', 'Datos de cuenta', 'ID', 'Actualizado'];
const CC_CCOL = { ID: 5 };
const CC_ENCABEZADO = ['Folio', 'Fecha', 'Actualizada', 'Cliente', 'Trabajo', 'Tipo', 'Piezas', 'Costo',
  'Total sin IVA', 'Utilidad', 'Margen', 'Estado', 'Creó', 'Modificó', 'ID', 'Rev', 'Datos (no editar)'];
const CC_COL = { ESTADO: 12, ID: 15, REV: 16, JSON: 17 };
const CC_ESTADOS = ['Borrador', 'Enviada', 'Aceptada', 'Rechazada'];
const CC_MAX_JSON = 45000; // una celda de Sheets admite 50,000 caracteres

/* ---------- funciones que llama la página (google.script.run) ---------- */

function cc_cargar() {
  const kv = leerKv_();
  let cfg = null;
  try { cfg = kv.cfg ? JSON.parse(kv.cfg) : null; } catch (e) { cfg = null; }
  const quotes = leerCotizaciones_().sort(function (a, b) { return (b.id || 0) - (a.id || 0); });
  return { user: usuario_(), cfg: cfg, quotes: quotes, folioN: Number(kv.folioN) || 0, mats: leerMateriales_(), clientes: leerClientes_(), productos: leer_('productos') };
}

/* ---------- catálogo de productos (compartido con el módulo Inventario) ---------- */

function cc_productos() { return leer_('productos'); }

function cc_guardarProducto(p) {
  return conBloqueo_(function () { return guardarEnt_('productos', p); });
}

function cc_eliminarProducto(id) {
  return conBloqueo_(function () { return invEliminarProducto_(id); });
}

/** Alta masiva (productos que estaban solo en un navegador). Conserva sus ID. */
function cc_importarProductos(lista) {
  if (!Array.isArray(lista)) throw new Error('Datos no válidos');
  return conBloqueo_(function () { return lista.map(function (p) { return guardarEnt_('productos', p); }); });
}

/* ---------- catálogo de clientes ---------- */

function cc_clientes() { return leerClientes_(); }

function cc_guardarCliente(c) {
  validarCli_(c);
  return conBloqueo_(function () {
    const sh = hojaCli_();
    const id = c.id || Date.now() * 1000;
    const fila = buscarFila_(sh, id, CC_CCOL.ID) || (sh.getLastRow() + 1);
    escribirCli_(sh, fila, c, id);
    return cliDeFila_(sh.getRange(fila, 1, 1, CC_CLI_ENC.length).getValues()[0]);
  });
}

function cc_eliminarCliente(id) {
  return conBloqueo_(function () {
    const sh = hojaCli_(), fila = buscarFila_(sh, id, CC_CCOL.ID);
    if (fila) sh.deleteRow(fila);
    return true;
  });
}

/** Alta masiva (clientes que estaban solo en un navegador). Conserva sus ID. */
function cc_importarClientes(lista) {
  if (!Array.isArray(lista)) throw new Error('Datos no válidos');
  lista.forEach(validarCli_);
  return conBloqueo_(function () {
    const sh = hojaCli_(), out = [];
    lista.forEach(function (c, i) {
      const fila = sh.getLastRow() + 1;
      escribirCli_(sh, fila, c, c.id || Date.now() * 1000 + i);
      out.push(cliDeFila_(sh.getRange(fila, 1, 1, CC_CLI_ENC.length).getValues()[0]));
    });
    return out;
  });
}

/* ---------- catálogo de materiales (inventario) ---------- */

function cc_materiales() { return leerMateriales_(); }

function cc_guardarMaterial(m) {
  validarMat_(m);
  return conBloqueo_(function () {
    const sh = hojaMat_();
    const id = m.id || Date.now() * 1000;
    const fila = buscarFila_(sh, id, CC_MCOL.ID) || (sh.getLastRow() + 1);
    escribirMat_(sh, fila, m, id);
    return matDeFila_(sh.getRange(fila, 1, 1, CC_MAT_ENC.length).getValues()[0]);
  });
}

function cc_eliminarMaterial(id) {
  return conBloqueo_(function () {
    const sh = hojaMat_(), fila = buscarFila_(sh, id, CC_MCOL.ID);
    if (fila) sh.deleteRow(fila);
    return true;
  });
}

/** Alta masiva (por ejemplo, los materiales de ejemplo). */
function cc_importarMateriales(lista) {
  if (!Array.isArray(lista)) throw new Error('Datos no válidos');
  lista.forEach(validarMat_);
  return conBloqueo_(function () {
    const sh = hojaMat_(), out = [];
    lista.forEach(function (m, i) {
      const fila = sh.getLastRow() + 1;
      escribirMat_(sh, fila, m, m.id || Date.now() * 1000 + i);
      out.push(matDeFila_(sh.getRange(fila, 1, 1, CC_MAT_ENC.length).getValues()[0]));
    });
    return out;
  });
}

/**
 * Crea o actualiza una cotización. `q.rev` es la versión que tenía quien la abrió:
 * si en el Sheet ya hay otra más nueva devolvemos {conflict:true} para no pisar cambios ajenos
 * (a menos que force = true).
 */
function cc_guardar(q, force) {
  validar_(q);
  return conBloqueo_(function () {
    const sh = hojaCot_(), email = usuario_(), hoy = hoy_();
    const fila = buscarFila_(sh, q.id);
    if (fila) {
      const ant = JSON.parse(sh.getRange(fila, CC_COL.JSON).getValue());
      if (!force && (ant.rev || 0) !== (q.rev || 0)) return { conflict: true, actual: ant };
      q.folio = ant.folio; q.fecha = ant.fecha; q.creo = ant.creo;
      q.actualizada = hoy; q.modifico = email; q.rev = (ant.rev || 0) + 1;
      escribirFila_(sh, fila, q);
    } else {
      q.folio = siguienteFolio_(); q.fecha = hoy; q.creo = email; q.modifico = email; q.rev = 1;
      delete q.actualizada;
      escribirFila_(sh, sh.getLastRow() + 1, q);
    }
    return { ok: true, q: q };
  });
}

function cc_estado(id, estado) {
  if (CC_ESTADOS.indexOf(estado) < 0) throw new Error('Estado no válido');
  return conBloqueo_(function () {
    const sh = hojaCot_(), fila = buscarFila_(sh, id);
    if (!fila) throw new Error('La cotización ya no existe (alguien la eliminó).');
    const q = JSON.parse(sh.getRange(fila, CC_COL.JSON).getValue());
    q.estado = estado; q.modifico = usuario_(); q.rev = (q.rev || 0) + 1;
    escribirFila_(sh, fila, q);
    return q;
  });
}

function cc_eliminar(id) {
  return conBloqueo_(function () {
    const sh = hojaCot_(), fila = buscarFila_(sh, id);
    if (fila) sh.deleteRow(fila);
    return true;
  });
}

function cc_guardarConfig(cfg) {
  const txt = JSON.stringify(cfg);
  if (txt.length > CC_MAX_JSON) throw new Error('La configuración es demasiado grande.');
  return conBloqueo_(function () { guardarKv_('cfg', txt); return true; });
}

/** Sube cotizaciones que estaban guardadas solo en un navegador. Reasigna folios para no repetirlos. */
function cc_importar(lista) {
  if (!Array.isArray(lista)) throw new Error('Datos no válidos');
  return conBloqueo_(function () {
    const sh = hojaCot_(), email = usuario_(), hoy = hoy_(), subidas = [];
    lista.forEach(function (q) {
      validar_(q);
      if (buscarFila_(sh, q.id)) return;
      q.folio = siguienteFolio_(); q.fecha = q.fecha || hoy; q.creo = email; q.modifico = email; q.rev = 1;
      escribirFila_(sh, sh.getLastRow() + 1, q);
      subidas.push(q);
    });
    return subidas;
  });
}

/* ---------- utilidades internas ---------- */

function hojaCot_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CC_HOJA_COT);
  if (sh) return sh;
  sh = ss.insertSheet(CC_HOJA_COT);
  sh.getRange(1, 1, 1, CC_ENCABEZADO.length).setValues([CC_ENCABEZADO])
    .setFontWeight('bold').setBackground('#316966').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange('B:C').setNumberFormat('@');
  sh.getRange('H:J').setNumberFormat('#,##0.00');
  sh.getRange('K:K').setNumberFormat('0.0%');
  sh.getRange('O:O').setNumberFormat('0');
  sh.getRange('L2:L').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(CC_ESTADOS, true).setAllowInvalid(false).build());
  sh.hideColumns(CC_COL.ID, 3);
  return sh;
}

function hojaMat_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CC_HOJA_MAT);
  if (sh) return sh;
  sh = ss.insertSheet(CC_HOJA_MAT);
  sh.getRange(1, 1, 1, CC_MAT_ENC.length).setValues([CC_MAT_ENC])
    .setFontWeight('bold').setBackground('#316966').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange('C:C').setNumberFormat('#,##0.##');
  sh.getRange('F:F').setNumberFormat('#,##0.00');
  sh.getRange('G:G').setNumberFormat('#,##0.0000');
  sh.getRange('I:I').setNumberFormat('0');
  sh.getRange('J:J').setNumberFormat('@');
  sh.getRange('H2:H').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(CC_AREAS, true).setAllowInvalid(false).build());
  sh.hideColumns(CC_MCOL.ID, 1);
  return sh;
}

function hojaCli_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(CC_HOJA_CLI);
  if (sh) return sh;
  sh = ss.insertSheet(CC_HOJA_CLI);
  sh.getRange(1, 1, 1, CC_CLI_ENC.length).setValues([CC_CLI_ENC])
    .setFontWeight('bold').setBackground('#316966').setFontColor('#ffffff');
  sh.setFrozenRows(1);
  sh.getRange('E:E').setNumberFormat('0');
  sh.getRange('F:F').setNumberFormat('@');
  sh.hideColumns(CC_CCOL.ID, 1);
  return sh;
}

function siguienteFolio_() {
  const n = (Number(leerKv_().folioN) || 0) + 1;
  guardarKv_('folioN', n);
  return 'COT-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd') + '-' + ('00' + n).slice(-3);
}

function leerCotizaciones_() {
  const sh = hojaCot_(), n = sh.getLastRow();
  if (n < 2) return [];
  const v = sh.getRange(2, 1, n - 1, CC_ENCABEZADO.length).getValues(), out = [];
  v.forEach(function (r) {
    try {
      const q = JSON.parse(r[CC_COL.JSON - 1]);
      if (CC_ESTADOS.indexOf(r[CC_COL.ESTADO - 1]) >= 0) q.estado = r[CC_COL.ESTADO - 1]; // cambios hechos a mano en el Sheet
      out.push(q);
    } catch (e) { /* fila dañada: se ignora */ }
  });
  return out;
}

function escribirFila_(sh, fila, q) {
  const txt = JSON.stringify(q);
  if (txt.length > CC_MAX_JSON) throw new Error('La cotización es demasiado grande para guardarse.');
  const n = function (x) { x = Number(x); return isFinite(x) ? x : 0; };
  sh.getRange(fila, 1, 1, CC_ENCABEZADO.length).setValues([[
    q.folio, q.fecha, q.actualizada || '', q.cliente || '', q.nombre || '', q.tipo || '', n(q.qty), n(q.costo),
    n(q.total), n(q.utilidad), n(q.margen), q.estado || 'Borrador', q.creo || '', q.modifico || '', q.id, n(q.rev), txt
  ]]);
}

function leerClientes_() {
  const sh = hojaCli_(), n = sh.getLastRow();
  if (n < 2) return [];
  let v = sh.getRange(2, 1, n - 1, CC_CLI_ENC.length).getValues();
  const falta = function (r) { return String(r[0]).trim() && !r[CC_CCOL.ID - 1]; };
  if (v.some(falta)) { // filas escritas a mano en el Sheet: les damos ID
    conBloqueo_(function () {
      const hoy = hoy_();
      v = sh.getRange(2, 1, n - 1, CC_CLI_ENC.length).getValues();
      v.forEach(function (r, i) {
        if (!falta(r)) return;
        sh.getRange(i + 2, CC_CCOL.ID).setValue(Date.now() * 1000 + i);
        sh.getRange(i + 2, 6).setValue(hoy);
      });
    });
    v = sh.getRange(2, 1, n - 1, CC_CLI_ENC.length).getValues();
  }
  return v.filter(function (r) { return String(r[0]).trim(); }).map(cliDeFila_);
}

function cliDeFila_(r) {
  return { id: r[CC_CCOL.ID - 1], nombre: String(r[0]).trim(), rfc: String(r[1] || '').trim(), direccion: String(r[2] || '').trim(),
    cuenta: String(r[3] || '').trim(), actualizado: String(r[5] || '') };
}

function escribirCli_(sh, fila, c, id) {
  sh.getRange(fila, 1, 1, CC_CLI_ENC.length).setValues([[
    String(c.nombre).trim(), String(c.rfc || '').trim(), String(c.direccion || '').trim(), String(c.cuenta || '').trim(), id, hoy_()
  ]]);
}

function validarCli_(c) {
  if (!c || typeof c !== 'object') throw new Error('Cliente no válido');
  if (!String(c.nombre || '').trim() || String(c.nombre).length > 150) throw new Error('Escribe el nombre del cliente.');
}

function leerMateriales_() {
  const sh = hojaMat_(), n = sh.getLastRow();
  if (n < 2) return [];
  let v = sh.getRange(2, 1, n - 1, CC_MAT_ENC.length).getValues();
  const falta = function (r) { return String(r[0]).trim() && !r[CC_MCOL.ID - 1]; };
  if (v.some(falta)) { // filas escritas a mano en el Sheet: les damos ID y la fórmula del costo por unidad
    conBloqueo_(function () {
      const hoy = hoy_();
      v = sh.getRange(2, 1, n - 1, CC_MAT_ENC.length).getValues();
      v.forEach(function (r, i) {
        if (!falta(r)) return;
        const fila = i + 2;
        sh.getRange(fila, CC_MCOL.ID).setValue(Date.now() * 1000 + i);
        sh.getRange(fila, 7).setFormula('=IF(C' + fila + '>0,F' + fila + '/C' + fila + ',0)');
        sh.getRange(fila, 10).setValue(hoy);
      });
    });
    v = sh.getRange(2, 1, n - 1, CC_MAT_ENC.length).getValues();
  }
  return v.filter(function (r) { return String(r[0]).trim(); }).map(matDeFila_);
}

function matDeFila_(r) {
  const pres = Number(r[2]) || 0, costo = Number(r[5]) || 0;
  return {
    id: r[CC_MCOL.ID - 1], material: String(r[0]).trim(), marca: String(r[1] || '').trim(), presentacion: pres,
    unidad: String(r[3] || '').trim(), proveedor: String(r[4] || '').trim(), costoPres: costo,
    costoUnidad: pres > 0 ? costo / pres : 0, area: CC_AREAS.indexOf(r[7]) >= 0 ? r[7] : 'Ambos', actualizado: String(r[9] || '')
  };
}

function escribirMat_(sh, fila, m, id) {
  const area = CC_AREAS.indexOf(m.area) >= 0 ? m.area : 'Ambos';
  sh.getRange(fila, 1, 1, CC_MAT_ENC.length).setValues([[
    String(m.material).trim(), String(m.marca || '').trim(), Number(m.presentacion), String(m.unidad).trim(),
    String(m.proveedor || '').trim(), Number(m.costoPres), '', area, id, hoy_()
  ]]);
  sh.getRange(fila, 7).setFormula('=IF(C' + fila + '>0,F' + fila + '/C' + fila + ',0)');
}

function validarMat_(m) {
  if (!m || typeof m !== 'object') throw new Error('Material no válido');
  if (!String(m.material || '').trim() || String(m.material).length > 120) throw new Error('Escribe el nombre del material.');
  if (!String(m.unidad || '').trim()) throw new Error('Falta la unidad.');
  if (!(Number(m.presentacion) > 0)) throw new Error('La presentación debe ser mayor que 0.');
  if (!isFinite(Number(m.costoPres)) || Number(m.costoPres) < 0) throw new Error('El costo de la presentación no es válido.');
}

function validar_(q) {
  if (!q || typeof q !== 'object' || !q.id) throw new Error('Cotización no válida');
  if (JSON.stringify(q).length > CC_MAX_JSON) throw new Error('La cotización es demasiado grande para guardarse.');
}

