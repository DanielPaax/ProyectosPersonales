/* Utilidades compartidas de las páginas de la intranet TOGOMA-CO (se incrustan en cada página al construirla) */
'use strict';
const LOGO_B64 = '@@LOGO@@';
const INSIGNIA_B64 = '@@INSIGNIA@@';
const REMOTE = !!(window.google && google.script && google.script.run);

/* ---------- formato ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const x = parseFloat(v); return isFinite(x) ? x : 0; };
const r2 = v => Math.round(num(v) * 100) / 100;
const money = v => '$ ' + num(v).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fq = v => num(v).toLocaleString('es-MX', { maximumFractionDigits: 4 });
const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fechaFmt = f => { const m = String(f || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(f || ''); };
const norm = s => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const coincide = (txt, ...campos) => { const t = norm(txt).trim(); return !t || campos.some(c => norm(c).includes(t)); };
const por = (campo, desc) => (a, b) => (desc ? -1 : 1) * (String(a[campo]).localeCompare(String(b[campo]), 'es', { numeric: true }));

/* ---------- servidor (Google Apps Script) ---------- */
function srv(fn, ...args) {
  return new Promise((ok, bad) => {
    if (!REMOTE) return bad(new Error('Esta página funciona dentro de la intranet (Google Apps Script). Aquí solo es una vista previa.'));
    google.script.run.withSuccessHandler(ok).withFailureHandler(e => bad(new Error((e && e.message) || String(e))))[fn](...JSON.parse(JSON.stringify(args)));
  });
}
let _base = null;
const baseUrl = async () => _base || (_base = await srv('suite_url'));
const ARCHIVOS = { inicio: 'Inicio.html', calculadora: 'Calculadora.html', compras: 'Compras.html', ventas: 'Ventas.html', inventario: 'Inventario.html' };
async function irA(m) {
  try {
    if (!REMOTE) { location.href = ARCHIVOS[m]; return; }
    window.top.location.href = (await baseUrl()) + (m === 'inicio' ? '' : '?m=' + m);
  } catch (e) { toast(e.message, 'err'); }
}

/* ---------- encabezado y navegación ---------- */
const ICONOS = {
  inicio: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h5v-6h4v6h5V10"/>',
  calculadora: '<rect x="5" y="3" width="14" height="18" rx="2"/><rect x="8" y="6" width="8" height="3"/><path d="M8 13h2M14 13h2M8 17h2M14 17h2"/>',
  compras: '<path d="M3 4h2l2.4 11h10.2L20 8H6.2"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
  ventas: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M8.5 8h7M8.5 12h7"/>',
  inventario: '<path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>'
};
const icono = (n, t = 20) => `<svg viewBox="0 0 24 24" width="${t}" height="${t}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONOS[n]}</svg>`;
const MODULOS = [['inicio', 'Inicio'], ['calculadora', 'Calculadora'], ['compras', 'Compras'], ['ventas', 'Ventas'], ['inventario', 'Inventario']];
let usuario = '';

function iniciarPagina(actual, subtitulo) {
  document.getElementById('cab').innerHTML = `<img src="data:image/jpeg;base64,${LOGO_B64}" alt="TOGOMA-CO · Dream designs, applicable solutions">
    <div class="tit">${esc(subtitulo)}<small id="sync" class="sync"></small></div>`;
  document.getElementById('suite').innerHTML = MODULOS.map(([k, t]) => `<a data-mod="${k}" href="#" class="${k === actual ? 'on' : ''}">${icono(k, 17)}${t}</a>`).join('');
  const ic = document.createElement('link'); ic.rel = 'icon'; ic.type = 'image/jpeg'; ic.href = 'data:image/jpeg;base64,' + INSIGNIA_B64; document.head.appendChild(ic);
  document.addEventListener('click', e => { // si todavía no se conoce la dirección de la intranet, se resuelve al hacer clic
    const a = e.target.closest('a[data-mod]');
    if (a && a.target !== '_top') { e.preventDefault(); irA(a.dataset.mod); }
  });
  setEstado(REMOTE ? 'cargando' : 'local');
  if (REMOTE) baseUrl().then(b => document.querySelectorAll('a[data-mod]').forEach(a => { a.href = b + (a.dataset.mod === 'inicio' ? '' : '?m=' + a.dataset.mod); a.target = '_top'; })).catch(() => {});
  document.getElementById('sync').addEventListener('click', () => { if (typeof cargar === 'function' && document.getElementById('sync').classList.contains('err')) cargar(); });
}
function setEstado(st, msg = '') {
  const el = document.getElementById('sync'); if (!el) return;
  el.className = 'sync' + (st === 'error' ? ' err' : '');
  el.textContent = { local: 'Vista previa · sin conexión a Google Sheets', cargando: 'Conectando con Google Sheets…', guardando: 'Guardando…',
    ok: '☁ Google Sheets' + (usuario ? ' · ' + usuario : ''), error: '⚠ ' + msg + ' (toca para reintentar)' }[st];
}

/* ---------- avisos y ventanas ---------- */
function toast(msg, tipo) {
  let c = document.getElementById('toasts'); if (!c) { c = document.createElement('div'); c.id = 'toasts'; document.body.appendChild(c); }
  const t = document.createElement('div'); t.className = 'toast' + (tipo === 'err' ? ' err' : ''); t.textContent = msg; c.appendChild(t);
  setTimeout(() => t.remove(), tipo === 'err' ? 7000 : 3200);
}
/** Ventana emergente. onOk(dialog) debe devolver una promesa; si no devuelve false se cierra. */
function abrirDlg(o) {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="dlgbox"><h2>${esc(o.titulo)}</h2>${o.hint ? `<p class="hint">${o.hint}</p>` : ''}<div>${o.cuerpo}</div>
    <div class="actions"><button class="pri" data-ok>${esc(o.ok || 'Guardar')}</button><button class="sm" data-no>Cancelar</button></div></div>`;
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.querySelector('[data-no]').onclick = () => d.close();
  d.querySelector('[data-ok]').onclick = async e => {
    const b = e.target; b.disabled = true;
    try { if ((await o.onOk(d)) !== false) { d.close(); return; } } catch (err) { toast(err.message, 'err'); }
    b.disabled = false;
  };
  d.showModal();
  return d;
}

/* ---------- formularios y tablas ---------- */
function opciones(lista, sel, vacio) {
  const items = (lista || []).map(x => (typeof x === 'object' ? x : { v: x, t: x }));
  return (vacio !== undefined ? `<option value="">${esc(vacio)}</option>` : '') +
    items.map(x => `<option value="${esc(x.v)}"${String(x.v) === String(sel ?? '') ? ' selected' : ''}>${esc(x.t)}</option>`).join('');
}
/** Campo con etiqueta. o: {tipo: text|number|date|select|area, valor, opts, vacio, ph, list, paso, attrs, cls, filas} */
function campo(label, id, o = {}) {
  const t = o.tipo || 'text', val = o.valor ?? '';
  const at = (o.attrs || '') + (o.ph ? ` placeholder="${esc(o.ph)}"` : '') + (o.list ? ` list="${o.list}"` : '') + (t === 'number' ? ` step="${o.paso || 'any'}" min="${o.min ?? 0}"` : '');
  const ctl = t === 'select' ? `<select id="${id}" ${o.attrs || ''}>${opciones(o.opts, val, o.vacio)}</select>`
    : t === 'area' ? `<textarea id="${id}" rows="${o.filas || 2}"${at}>${esc(val)}</textarea>`
    : `<input id="${id}" type="${t}" value="${esc(val)}"${at}>`;
  return `<div${o.cls ? ` class="${o.cls}"` : ''}><label for="${id}">${label}</label>${ctl}</div>`;
}
const v = id => { const e = document.getElementById(id); return e ? e.value : ''; };
const setv = (id, x) => { const e = document.getElementById(id); if (e) e.value = x; };
/** Tabla. cols: [{h, f:(fila,i)=>html, cls}]; o: {vacio, fila:(fila)=>clase} */
function tabla(cols, filas, o = {}) {
  if (!filas.length) return `<p class="mut">${o.vacio || 'Sin registros.'}</p>`;
  return `<div class="tw"><table class="t"><tr>${cols.map(c => `<th class="${c.cls || ''}">${c.h}</th>`).join('')}</tr>
    ${filas.map((r, i) => `<tr class="${o.fila ? o.fila(r) : ''}">${cols.map(c => `<td class="${c.cls || ''}">${c.f(r, i)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}
function csv(nombre, cabeceras, filas) {
  const q = x => '"' + String(x ?? '').replace(/"/g, '""') + '"';
  const txt = [cabeceras.map(q).join(',')].concat(filas.map(f => f.map(q).join(','))).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv' })); a.download = nombre; a.click();
}
/** Reemplaza (o agrega) un registro por su id en una lista. */
function upsert(lista, x) { const i = lista.findIndex(y => String(y.id) === String(x.id)); if (i >= 0) lista[i] = x; else lista.push(x); }
const pie = () => `<div class="foot"><b>TOGOMA-CO</b> · Dream designs, applicable solutions</div>`;
