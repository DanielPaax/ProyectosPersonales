/**
 * Code.gs · punto de entrada de la intranet TOGOMA-CO (Google Sheets + Apps Script).
 *
 * Una sola aplicación web sirve la página de inicio y los módulos; el módulo se elige con ?m=:
 *   (sin parámetro)  Inicio          archivo HTML «Inicio»
 *   ?m=calculadora   Calculadora     archivo HTML «Calculadora»
 *   ?m=compras       Compras         archivo HTML «Compras»
 *   ?m=ventas        Ventas          archivo HTML «Ventas»
 *   ?m=inventario    Inventario      archivo HTML «Inventario»
 *
 * Archivos del proyecto: Code.gs, Comun.gs, Calculadora.gs, Inventario.gs, Compras.gs, Ventas.gs
 * y los cinco HTML de arriba. Todos los módulos guardan sus datos en el Sheet al que está ligado el script.
 */

const SUITE_PAGINAS = {
  inicio: ['Inicio', 'Intranet · TOGOMA-CO'],
  calculadora: ['Calculadora', 'Calculadora de costos · TOGOMA-CO'],
  compras: ['Compras', 'Compras · TOGOMA-CO'],
  ventas: ['Ventas', 'Ventas · TOGOMA-CO'],
  inventario: ['Inventario', 'Inventario · TOGOMA-CO']
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🏢 Intranet TOGOMA-CO')
    .addItem('Abrir la intranet', 'abrirIntranet')
    .addItem('Preparar hojas', 'prepararHojas')
    .addToUi();
}

function doGet(e) {
  const m = String((e && e.parameter && e.parameter.m) || 'inicio').toLowerCase();
  const p = SUITE_PAGINAS[m] || SUITE_PAGINAS.inicio;
  return htmlPagina_(p[0])
    .setTitle(p[1])
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// Acepta el nombre del archivo con o sin extensión (por si al crearlo se escribió «Compras.html»)
function htmlPagina_(nombre) {
  const nombres = [nombre, nombre + '.html', nombre.toLowerCase()];
  if (nombre === 'Calculadora') nombres.push('index', 'Index', 'index.html');
  for (let i = 0; i < nombres.length; i++) {
    try { return HtmlService.createHtmlOutputFromFile(nombres[i]); } catch (e) { /* probar el siguiente nombre */ }
  }
  throw new Error('Falta el archivo HTML «' + nombre + '». En el editor de Apps Script: «+» → HTML, ponle el nombre ' + nombre
    + ' (sin escribir .html) y pega ahí el contenido de ' + nombre + '.html. Luego guarda y publica una versión nueva.');
}

function suite_url() { return ScriptApp.getService().getUrl(); }

function abrirIntranet() {
  const url = ScriptApp.getService().getUrl();
  const html = url
    ? '<p>Abre la intranet aquí:</p><p><a href="' + url + '" target="_blank">' + url + '</a></p>'
    : '<p>Todavía no está publicada. En el editor: <b>Implementar → Nueva implementación → Aplicación web</b>.</p>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(140), 'Intranet TOGOMA-CO');
}

function prepararHojas() {
  hojaCot_(); hojaCfg_(); hojaMat_(); hojaCli_();
  ['proveedores', 'articulos', 'productos', 'movimientos', 'compras', 'ventas'].forEach(function (n) { hoja_(n); });
  SpreadsheetApp.getActive().toast('Hojas listas', 'Intranet TOGOMA-CO');
}

/** Cifras de la página de inicio. */
function suite_resumen() {
  const mes = hoy_().slice(0, 7), st = stock_();
  const ventas = leer_('ventas').filter(function (v) { return v.estado !== 'Cancelada'; });
  const compras = leer_('compras');
  const prods = leer_('productos').filter(function (p) { return p.activo !== false; });
  const suma = function (l, k) { return r2_(l.reduce(function (a, x) { return a + (Number(x[k]) || 0); }, 0)); };
  const delMes = function (l) { return l.filter(function (x) { return String(x.fecha).slice(0, 7) === mes; }); };
  const controlados = prods.filter(function (p) { return p.tipo !== 'Servicio'; });
  const bajos = controlados.filter(function (p) { return Number(p.minimo) > 0 && (st[p.id] || 0) <= Number(p.minimo); }).length;
  const valor = controlados.reduce(function (a, p) { return a + Math.max(0, st[p.id] || 0) * (Number(p.costo) || 0); }, 0);
  return {
    usuario: usuario_(),
    cotizaciones: Math.max(0, hojaCot_().getLastRow() - 1),
    ventasMes: suma(delMes(ventas), 'total'), nVentasMes: delMes(ventas).length,
    porCobrar: suma(ventas.filter(function (v) { return v.estado === 'Pendiente'; }), 'total'),
    comprasMes: suma(delMes(compras), 'total'), nComprasMes: delMes(compras).length,
    porPagar: suma(compras.filter(function (c) { return c.estadoPago === 'Pendiente'; }), 'total'),
    productos: prods.length, bajos: bajos, valorInventario: r2_(valor)
  };
}
