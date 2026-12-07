var JG_SELLO = {
  producto: 'dashboard-produccion-gran-formato',
  nombre:   'TABLERO BIG FOOT print',
  intranet: 'Intranet BIG FOOT print',
  version:  '1.14.0',
  liberada: '2026-11-03',
  esquema:  8
};

/* ===================== CONFIGURACION ===================== */
/* Regla: lo administrable va al panel; QUIEN administra vive en codigo. */

var CFG = {
  HOJA_BASE:      'BASE',
  HOJA_CATALOGOS: 'CATALOGOS',
  HOJA_BITACORA:  'BITACORA',
  HOJA_VENTAS:    'VENTAS',
  HOJA_TARIFAS:   'TARIFAS',
  HOJA_CAPACIDAD: 'CAPACIDAD_MAQUINAS',
  CACHE_SEG:      120,
  TOPE_FILAS:     20000
};

/* Roles por correo. Todo el dominio lee; solo estos capturan o administran. */
/* OJO: estos correos tienen que ser del MISMO dominio del despliegue
   (gpowib.com). Una cuenta personal de Gmail nunca va a empatar y esa
   persona se queda como LECTOR sin entender por que. */
var ROLES = {
  MASTER:  ['eduardo.gongora@gpowib.com', 'danielpaax@gmail.com'],
  CAPTURA: ['eduardo.gongora@gpowib.com', 'danielpaax@gmail.com'],
  /* Venta, costos y margen son sensibles: NO los ve todo el dominio.
     Solo MASTER y los correos de esta lista abren la seccion de Venta.
     Para capturar venta ademas se necesita rol CAPTURA o MASTER. */
  VENTAS:  ['eduardo.gongora@gpowib.com', 'danielpaax@gmail.com'],
  /* SOCIOS: ven TODO (produccion, comercial y costos) pero NO modifican nada.
     Aqui solo sirve el correo de quien Google SI logra identificar (mismo
     Workspace que el dueño). Para socios con Gmail u otro dominio se usan los
     enlaces personales: menu Produccion > Socios (solo lectura). */
  SOCIOS:  ['jose.almada@gpowib.com', 'juan.almada@bfprint.com.mx', 'daniel.torres@bfprint.com.mx'],
  /* Areas de la intranet: correos con acceso ademas de MASTER. Se llenan "mas adelante". */
  DIRECCION:   [],
  /* Dashboard BFp es restringido: solo MASTER y los correos de esta lista (o de la hoja ACCESOS, AREAS=dashboard). */
  DASHBOARD:   [],
  /* ACCESO POR CORREO CON CODIGO: quien NO es del Workspace del dueño (Google no entrega su
     correo) entra escribiendo su correo y un codigo de 6 digitos que recibe por email. Pueden
     pedirlo todos los correos de estos DOMINIOS y los correos sueltos de ACCESO_EXTRA (o de
     cualquier lista de roles). Su rol sale de las mismas listas de arriba; sin lista = LECTOR.
     BLOQUEADOS nunca entran. */
  DOMINIOS:     ['gpowib.com', 'bfprint.com.mx', 'imjmedia.com.mx', 'imjfest.com'],
  ACCESO_EXTRA: [],
  BLOQUEADOS:   [],
  /* FINANZAS: solo MASTER y los correos de esta lista (los socios NO entran, salvo que se les dé el área). */
  FINANZAS:    [],
  COMERCIAL:   [],
  OPERACIONES: [],
  /* ADMIN: el modulo de Administracion (invitar personas y darles permisos por area). Solo estos correos, y solo en codigo:
     ni la hoja ACCESOS ni nadie desde la intranet puede agregar a otro administrador. */
  ADMIN:       ['daniel.torres@bfprint.com.mx', 'danielpaax@gmail.com']
};

/* ===================== AREAS DE LA INTRANET ===================== */
/* Una sola tabla manda: quien entra a cada area. Reglas de acceso:
     todos:  cualquier persona identificada (correo o enlace personal)
     roles:  roles que entran siempre (MASTER entra a todo)
     lista:  nombre de la lista de ROLES con correos autorizados
     socios: true = los socios (solo lectura) tambien entran
     ventas: true = quien tiene permiso de Venta tambien entra
   El acceso por correo se da en la hoja ACCESOS (columna AREAS) o en las listas ROLES.*: nada se abre
   por tener un rol de captura o de ventas; cada modulo se da de forma explicita.
   Un enlace personal puede traer areas extra (menu Produccion > Accesos por enlace).
   modulos: tarjetas dentro del area. estado: 'activo' (tiene destino), 'proximamente'.
   planeados: texto de lo que se va a construir (solo se muestra como pista). */
var AREAS = [
  { id: 'talento', nombre: 'Talento Humano', icono: 'personas',
    desc: 'Solicitudes y documentos de consulta: políticas y formatos.',
    acceso: { todos: true }, modulos: [], planeados: [] },
  { id: 'finanzas', nombre: 'Finanzas', icono: 'monedas',
    desc: 'Estado financiero de la empresa. Acceso restringido.',
    acceso: { roles: [], lista: 'FINANZAS', socios: false }, modulos: [], planeados: [] },
  { id: 'direccion', nombre: 'Dirección', icono: 'brujula',
    desc: 'Información estratégica y de gestión. Acceso restringido.',
    acceso: { roles: [], lista: 'DIRECCION', socios: true }, vista: 'direccion' },
  { id: 'marketing', nombre: 'Marketing', icono: 'megafono',
    desc: 'Tablero Kanban de actividades, calendario, archivos y comentarios con menciones.',
    acceso: { roles: [], socios: false }, vista: 'marketing' },
  { id: 'admin', nombre: 'Administración', icono: 'llave',
    desc: 'Invita personas a la intranet y define qué puede ver, escribir y editar cada una. Solo administradores.',
    acceso: { roles: [], socios: false }, vista: 'admin', soloAdmin: true },
  { id: 'erp', nombre: 'ERP', icono: 'engrane',
    desc: 'Clientes, cotizaciones, órdenes de producción, compras, inventario y facturación.',
    acceso: { roles: [], socios: true }, vista: 'erp' },
  { id: 'calidad', nombre: 'Calidad', icono: 'escudo',
    desc: 'Control de calidad, no conformidades y mejora continua. En construcción.',
    acceso: { roles: [], socios: false }, modulos: [], planeados: [] },
  { id: 'dashboard', nombre: 'Dashboard BFp', icono: 'grafica',
    desc: 'Producción y comercial: ventas, costos, merma y productividad.',
    acceso: { roles: [], lista: 'DASHBOARD', socios: false }, vista: 'dashboard' },
  { id: 'soporte', nombre: 'Soporte y Sistemas', icono: 'soporte',
    desc: 'Solicitudes de soporte, equipos y sistemas. En construcción.',
    acceso: { roles: [], socios: false }, modulos: [], planeados: [] }
];

function _areaPorId_(id) {
  for (var i = 0; i < AREAS.length; i++) { if (AREAS[i].id === id) { return AREAS[i]; } }
  return null;
}

/* NIVEL de permiso de una persona en un area: 0 sin acceso, 1 ver, 2 escribir (crear), 3 editar (modificar y eliminar).
   MASTER = 3 en todo. La hoja ACCESOS (columna PERMISOS) fija el nivel por area; sin ese dato, quien esta en una lista de ROLES
   tiene 3 en Dashboard y ERP si es de la lista CAPTURA, y 1 en lo demas a lo que entra. Los enlaces personales solo ven. */
function _nivelArea_(ses, id) {
  if (!ses) { return 0; }
  if (ses.rol === 'MASTER' && !ses.porClave) { return 3; }
  var area = _areaPorId_(id);
  if (!area || !_accesoArea_(ses, area)) { return 0; }
  if (ses.porClave) { return 1; }
  var ac = _accesoDeCorreo_(ses.correo);
  if (ac && ac.niveles && ac.niveles[id] !== undefined) { return ac.niveles[id]; }
  if ((id === 'dashboard' || id === 'erp') && _enLista_(ROLES.CAPTURA || [], String(ses.correo).toLowerCase())) { return 3; }
  if (ac && ac.areas.indexOf(id) >= 0) { return ac.capturar && (id === 'dashboard' || id === 'erp') ? 3 : 1; }
  return 1;
}

function _exigeNivel_(ses, id, nivel) {
  if (_nivelArea_(ses, id) >= nivel) { return true; }
  _bitacora_(ses.correo, 'ACCESO_NEGADO', 'nivel ' + id + ' requeria=' + nivel);
  throw new Error('Sin autorizacion para esta accion.');
}

/* Los datos del tablero solo salen a quien tiene Dashboard BFp o Direccion (que lo replica en lectura). */
function _exigeTablero_(ses) {
  if (_accesoArea_(ses, _areaPorId_('dashboard')) || _accesoArea_(ses, _areaPorId_('direccion'))) { return; }
  _bitacora_(ses.correo, 'ACCESO_NEGADO', 'tablero');
  throw new Error('Sin autorizacion para esta accion.');
}

/* ¿Esta sesion entra a esta area? MASTER entra a todas. */
function _esAdmin_(ses) {
  return !!(ses && ses.correo && !ses.porClave && _enLista_(ROLES.ADMIN || [], String(ses.correo).toLowerCase()));
}

function _accesoArea_(ses, area) {
  if (!area) { return false; }
  if (area.soloAdmin) { return _esAdmin_(ses); }   /* ni MASTER ni la hoja ACCESOS: solo ROLES.ADMIN */
  var a = area.acceso || {};
  if (ses.rol === 'MASTER') { return true; }
  if (a.todos) { return true; }
  if (a.roles && a.roles.indexOf(ses.rol) >= 0) { return true; }
  if (a.socios && ses.rol === 'SOCIO') { return true; }
  if (a.ventas && ses.venta) { return true; }
  if (area.id === 'erp') { try { if (ERP.rolDe(ses)) { return true; } } catch (e) { /* hojas ERP aun no instaladas */ } }
  if (ses.extra && ses.extra.indexOf(area.id) >= 0) { return true; }
  if (!ses.porClave) { var ac = _accesoDeCorreo_(ses.correo); if (ac && ac.areas.indexOf(area.id) >= 0) { return true; } }
  if (a.lista && !ses.porClave && ses.correo && _enLista_(ROLES[a.lista] || [], ses.correo)) { return true; }
  return false;
}

/* Columnas de BASE. El orden es contrato: no se reordena sin subir esquema.
   Esquema 2: TURNO, OPERADOR y REIMPRESION. Esquema 4: ORDEN (ODC u ODP del
   pedido), que es la llave para ligar cada renglon de produccion con su
   venta, su cliente y su vendedor. Esquema 6: ACABADOS_1 a 3 (lista del
   catalogo ACABADO, los tres con las mismas opciones). */
var COL = {
  ID: 1, FECHA: 2, SEM_INICIO: 3, SEMANA: 4, MAQUINA: 5, PROCESO: 6,
  MATERIAL: 7, UNIDAD: 8, CANTIDAD: 9, ORIGEN: 10, CLIENTE_OT: 11,
  HORAS_MAQ: 12, MERMA_MT2: 13, MOTIVO_PARO: 14, NOTA: 15,
  CELDA_ORIGEN: 16, OBS_MIGRACION: 17,
  TURNO: 18, OPERADOR: 19, REIMPRESION: 20,
  ORDEN: 21, ACABADOS_1: 22, ACABADOS_2: 23, ACABADOS_3: 24,
  USO_MAQ: 25,  /* %_USO_MAQ: formula (esquema 7) */
  /* Esquema 8: costos y factura por renglon de produccion. Son los MISMOS datos que VENTAS (por ID), no se suman a ellos. */
  MANO_OBRA: 26, HORAS_EXTRAS: 27, OTROS_COSTOS: 28, INSTALACION: 29, FACTURA: 30
};
var COL_N = 30;

var ENCABEZADOS_BASE = [
  'ID', 'FECHA', 'SEM_INICIO', 'SEMANA', 'MAQUINA', 'PROCESO', 'MATERIAL',
  'UNIDAD', 'CANTIDAD', 'ORIGEN', 'CLIENTE_OT', 'HORAS_MAQ', 'MERMA_MT2',
  'MOTIVO_PARO', 'NOTA', 'CELDA_ORIGEN', 'OBS_MIGRACION',
  'TURNO', 'OPERADOR', 'REIMPRESION', 'ORDEN', 'ACABADOS_1', 'ACABADOS_2', 'ACABADOS_3', '%_USO_MAQ',
  'MANO DE OBRA', 'HORAS EXTRAS', 'OTROS COSTOS', 'INSTALACIÓN', 'FACTURA'
];
var ENCABEZADOS_BITACORA = ['TIMESTAMP', 'CORREO', 'ACCION', 'DETALLE'];

/* Hoja VENTAS (esquema 3; v5 quita MODULO): un renglon por LINEA de proyecto. Los costos van
   CONGELADOS como valores al momento de la venta: cambiar una tarifa despues
   no reescribe el margen historico. El margen se calcula en el servidor. */
var CV = {
  ID: 1, FECHA_VENTA: 2, SEM_INICIO: 3, SEMANA: 4, FECHA_PROD: 5, SEMANA_ORIG: 6,
  ODC: 7, ODP: 8, CLIENTE: 9, TIPO_PROYECTO: 10, PROYECTO: 11,
  MAQUINA: 12, MATERIAL: 13, M2_PROYECTO: 14, M2_REALES: 15, VENTA: 16,
  COSTO_MATERIAL: 17, COSTO_MERMA: 18, MAQUILA: 19, INSTALACION: 20,
  MANO_OBRA: 21, HORAS_EXTRAS: 22, OTROS: 23, CARGA_ADMIN: 24, COMERCIAL: 25,
  FACTURA: 26, FECHA_FACTURA: 27, METODO_PAGO: 28, ESTATUS_COBRO: 29,
  ESTATUS_MONTO: 30, CELDA_ORIGEN: 31, OBS_MIGRACION: 32, VENDEDOR: 33,
  MERMA_PCT: 34
};
var CV_N = 34;

var ENCABEZADOS_VENTAS = [
  'ID', 'FECHA_VENTA', 'SEM_INICIO', 'SEMANA', 'FECHA_PROD', 'SEMANA_ORIG',
  'ODC', 'ODP', 'CLIENTE', 'TIPO_PROYECTO', 'PROYECTO', 'MAQUINA',
  'MATERIAL', 'M2_PROYECTO', 'M2_REALES', 'VENTA', 'COSTO_MATERIAL',
  'COSTO_MERMA', 'MAQUILA', 'INSTALACION', 'MANO_OBRA', 'HORAS_EXTRAS',
  'OTROS', 'CARGA_ADMIN', 'COMERCIAL', 'FACTURA', 'FECHA_FACTURA',
  'METODO_PAGO', 'ESTATUS_COBRO', 'ESTATUS_MONTO', 'CELDA_ORIGEN',
  'OBS_MIGRACION', 'VENDEDOR', 'MERMA_PCT'
];
var ENCABEZADOS_TARIFAS = ['MATERIAL', 'COSTO_M2'];
/* Columnas F a O de TARIFAS: las llena el formulario "Carga de material" del ERP. NA = no aplica cobro por esa unidad.
   (A:B y D:E no cambian: el Dashboard sigue leyendo MATERIAL / COSTO_M2 y CARGA_M2.) */
var TAR_EXT = ['PROVEEDOR', 'PRESENTACION', 'ANCHO', 'LARGO', 'COSTO', 'COBRO_POR', 'COSTO_MTL', 'COSTO_LAMINA', 'COSTO_PZ', 'ACTUALIZADO'];
var TAR_COL_EXT = 6;

/* Catalogos nuevos que Instalar agrega a CATALOGOS si no existen. */
var CATALOGOS_VENTA = {
  VENDEDOR:      ['DANIEL TORRES', 'CARMEN PONCE', 'E-COMMERCE'],
  METODO_PAGO:   ['Transferencia', 'Efectivo'],
  ESTATUS_COBRO: ['FACTURADO', 'COBRADO'],
  TIPO_PROYECTO: ['Impresión', 'Serigrafia', 'Maquila'],
  ACABADO:       ['SOLO REFILADO', 'BARNIZ UV', 'OJILLOS', 'BASTILLA', 'BOLSA SIMPLE',
                  'COSTURA', 'BOLSA REFORZADA']
};

var PROCESOS_IMPRESION = ['IMPRESION GRAN FORMATO', 'IMPRESION HD', 'IMPRESION UV'];

/* ===================== ENTRADA ===================== */

function doGet(e) {
  var k = (e && e.parameter && e.parameter.k) ? String(e.parameter.k) : '';
  var a = (e && e.parameter && e.parameter.a) ? String(e.parameter.a) : '';
  /* Un enlace de socio invalido, revocado o vencido no abre nada (salvo
     que quien lo abre ya tenga un rol propio por correo). */
  if (k && !_socioPorClave_(k) && !_rolPorCorreo_(_correoActual_())) {
    return HtmlService.createHtmlOutput(
      '<div style="font-family:Arial;max-width:480px;margin:12vh auto;padding:0 18px;color:#18303C">' +
      '<h2>Enlace no válido</h2><p>Este enlace es incorrecto, fue revocado o ya venció. ' +
      'Pide uno nuevo a quien administra el tablero.</p></div>')
      .setTitle(JG_SELLO.nombre).addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  /* UNA sola pagina con todo: portal, dashboard y direccion. Cambiar de area no
     navega a otra URL, asi nunca se cae a una implementacion vieja. `a` solo
     decide con que pantalla abre (enlaces directos). */
  var t = HtmlService.createTemplateFromFile('index');
  t.sello = JG_SELLO;
  /* La clave viaja al navegador solo para reenviarla en cada consulta de lectura. */
  t.clave = JSON.stringify(k).replace(/</g, '\\u003c');
  t.vista = JSON.stringify(_areaPorId_(a) ? a : '');
  t.uiHash = JSON.stringify(_hashUi_());
  t.neg = JSON.stringify(/^(NG|AC)-\d{3,8}$/.test((e && e.parameter && e.parameter.neg) || '') ? String(e.parameter.neg) : '');
  t.logo = JSON.stringify(typeof LOGO_DATA_URI === 'string' ? LOGO_DATA_URI : '');
  t.logoBlanco = JSON.stringify(typeof LOGO_BLANCO_DATA_URI === 'string' ? LOGO_BLANCO_DATA_URI : '');
  return t.evaluate()
    .setTitle(JG_SELLO.intranet)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---- API del portal ---- */

/** La pantalla avisa que una consulta fallo por algo pasajero de Google (o que se recupero con un reintento): queda en BITACORA para medir cuanto pasa. */
function reportaFalloUI(clave, tipo, detalle) {
  var ses = null; try { ses = _identidad_(clave); } catch (e) { ses = null; }
  if (!ses) { return; }
  var t = String(tipo || '') === 'REINTENTO_OK' ? 'UI_REINTENTO_OK' : 'UI_FALLO';
  _bitacora_(ses.correo, t, String(detalle || '').slice(0, 250));
}

function portalInicio(clave) {
  var ses = _identidad_(clave);
  if (!ses) { return { login: true, dominios: (ROLES.DOMINIOS || []).slice(), sello: JG_SELLO }; }
  if (ses.porClave) { _bitacora_(ses.correo, 'ACCESO_PORTAL', 'enlace personal'); }
  var areas = [];
  for (var i = 0; i < AREAS.length; i++) {
    var a = AREAS[i];
    /* Lo que no tienes NO se manda: ni el nombre del modulo llega al navegador. */
    if (!_accesoArea_(ses, a)) { continue; }
    areas.push({ id: a.id, nombre: a.nombre, desc: a.desc, icono: a.icono, vista: a.vista || '', acceso: true });
  }
  return { sello: JG_SELLO, ses: { correo: ses.correo, rol: ses.rol, porSesion: !!ses.porSesion }, areas: areas };
}

function portalArea(id, clave) {
  var ses = _ses_(clave);
  var a = _areaPorId_(String(id || ''));
  if (!a) { throw new Error('Area desconocida.'); }
  if (!_accesoArea_(ses, a)) {
    /* misma respuesta que para un area que no existe: no revela que el modulo existe */
    _bitacora_(ses.correo, 'ACCESO_NEGADO', 'area=' + a.id + ' rol=' + ses.rol);
    throw new Error('Area desconocida.');
  }
  /* dashboard y direccion no son paginas de portal: abren el tablero; aqui solo se valida el acceso */
  if (a.vista) { return { id: a.id, vista: a.vista, nombre: a.nombre }; }
  var mods = [];
  for (var m = 0; m < (a.modulos || []).length; m++) {
    if (a.modulos[m].requiere === 'venta' && !ses.venta) { continue; }   /* no se muestra lo que no podrias abrir */
    mods.push(a.modulos[m]);
  }
  return { id: a.id, nombre: a.nombre, desc: a.desc, icono: a.icono, modulos: mods,
           planeados: a.planeados || [], enlaces: _leerEnlaces_(a.id), puedeEscribir: !(ses.rol === 'SOCIO' || ses.porClave) };
}

/* Une un archivo HTML del proyecto a index.html. Si el archivo trae el contenido equivocado (otro archivo pegado por error),
   no rompe la pagina: quita escrituras de plantilla sueltas y deja avisado cual archivo es, para que el portal lo diga. */
var INCLUIR_ESPERADO = { ErpUI: 'function abrirErp', AdminUI: 'function abrirAdmin', MarketingUI: 'function abrirMkt' };
function incluir(nombre) {
  var c = HtmlService.createHtmlOutputFromFile(nombre).getContent();
  c = c.replace(/<\?!?=[\s\S]*?\?>/g, '');
  var marca = INCLUIR_ESPERADO[nombre];
  if (marca && c.indexOf(marca) < 0) {
    var ini = c.replace(/\s+/g, ' ').trim().slice(0, 90);
    return '<script>window.INC_MAL = window.INC_MAL || {}; window.INC_MAL[' + JSON.stringify(nombre) + '] = ' + JSON.stringify(ini).replace(/</g, '\\u003c') + ';</script>';
  }
  return c;
}

/* ===================== IDENTIDAD Y ROL ===================== */
/* Toda funcion servidor resuelve identidad y rol EN EL SERVIDOR.
   Ocultar un boton en el HTML no es control de acceso: google.script.run
   expone toda funcion global y se puede llamar desde la consola. */

/* Rol que le toca a un correo; null si no esta en ninguna lista. */
function _rolPorCorreo_(correo) {
  if (!correo) { return null; }
  if (_enLista_(ROLES.MASTER, correo))  { return 'MASTER'; }
  if (_enLista_(ROLES.CAPTURA, correo)) { return 'CAPTURA'; }
  var ac = _accesoDeCorreo_(correo);
  if (ac && ac.capturar) { return 'CAPTURA'; }
  if (_enLista_(ROLES.SOCIOS, correo))  { return 'SOCIO'; }
  if (_enLista_(ROLES.VENTAS, correo))  { return 'LECTOR'; }
  return null;
}

/* Identidad y rol, SIEMPRE en el servidor. `clave` es el enlace personal de un
   socio; solo la reciben las consultas de LECTURA: nada que escriba la acepta,
   asi que una clave jamas permite modificar datos. */
function _ses_(clave, escribe) {
  var ses = _identidad_(clave);
  if (!ses) {
    /* Pasa cuando Google no entrega el correo (usuario fuera del Workspace del dueño) y no hay
       sesion por codigo ni enlace personal. */
    throw new Error('No se pudo identificar tu cuenta. Abre la intranet y entra con tu correo corporativo ' +
      '(te enviamos un código), o usa el enlace personal que te enviaron.');
  }
  /* Un enlace personal es solo de LECTURA; la sesion por codigo escribe segun el rol de su correo. */
  if (escribe && ses.porClave) {
    _bitacora_(ses.correo, 'ACCESO_NEGADO', 'escritura con enlace personal');
    throw new Error('Sin autorizacion para esta accion.');
  }
  return ses;
}

/* Quien eres, o null. Orden: cuenta de Google del mismo Workspace > sesion por codigo >
   enlace personal. */
function _identidad_(clave) {
  var correo = _correoActual_(), porSesion = false;
  if (!correo && clave && /^s1\./.test(String(clave))) {
    var t = _leerToken_(clave);
    if (t) { correo = t.e; porSesion = true; }
  }
  if (correo && _enLista_(ROLES.BLOQUEADOS || [], correo)) { return null; }
  var rolCorreo = _rolPorCorreo_(correo);
  if (rolCorreo) {
    var venta = (rolCorreo === 'MASTER' || rolCorreo === 'SOCIO') || _enLista_(ROLES.VENTAS, correo) ||
                _enLista_(ROLES.DIRECCION, correo) || _ventaPorAcceso_(correo);
    return { correo: correo, rol: rolCorreo, venta: venta, porSesion: porSesion };
  }
  if (!porSesion && clave) {
    var socio = _socioPorClave_(clave);
    if (socio) {
      /* perfil SOCIO (ve todo, solo lectura) o LECTOR (empleado: solo produccion); a = areas extra */
      var perfil = socio.r === 'LECTOR' ? 'LECTOR' : 'SOCIO';
      return { correo: socio.n + (perfil === 'SOCIO' ? ' (socio)' : ' (enlace)'), rol: perfil,
               venta: perfil === 'SOCIO' || (socio.a || []).indexOf('direccion') >= 0, porClave: true, extra: socio.a || [] };
    }
  }
  if (!correo) { return null; }
  /* Quien esta en ROLES.DIRECCION ve la informacion de Venta (solo lectura). */
  return { correo: correo, rol: 'LECTOR', venta: _enLista_(ROLES.DIRECCION, correo) || _ventaPorAcceso_(correo), porSesion: porSesion };
}

/* Ventas, costos y margen por la hoja ACCESOS: VER_VENTAS = SI, o area Direccion. */
function _ventaPorAcceso_(correo) {
  var ac = _accesoDeCorreo_(correo);
  return !!(ac && (ac.verVentas || ac.areas.indexOf('direccion') >= 0));
}

/* ===================== ACCESO POR CORREO CON CODIGO ===================== */
/* Para quien Google no identifica (otro dominio): escribe su correo, recibe un codigo de 6
   digitos por email, lo teclea y listo. El navegador guarda una SESION firmada (30 dias) y no
   vuelve a pedirlo. La sesion es un testigo firmado con HMAC (sin guardar nada por usuario);
   se revoca por correo o para todos. El rol sale de las listas de ROLES por correo. */
var SESION_DIAS = 30;
var CODIGO_MINUTOS = 10;
var CODIGOS_POR_HORA_CORREO = 5;
var CODIGOS_POR_HORA_TOTAL = 80;
var INTENTOS_CODIGO = 5;

/* ¿Este correo puede entrar por codigo? Dominio autorizado, o aparece en alguna lista. */
function _correoPermitido_(correo) {
  correo = String(correo || '').toLowerCase().trim();
  if (!correo || correo.indexOf('@') < 0) { return false; }
  if (_enLista_(ROLES.BLOQUEADOS || [], correo)) { return false; }
  var dom = correo.slice(correo.lastIndexOf('@') + 1);
  var doms = ROLES.DOMINIOS || [];
  for (var i = 0; i < doms.length; i++) { if (String(doms[i]).toLowerCase().trim() === dom) { return true; } }
  if (_accesoDeCorreo_(correo)) { return true; }   /* aparece en la hoja ACCESOS */
  try { if (ERP.correoRegistrado(correo)) { return true; } } catch (e) { /* ERP sin instalar */ }
  var listas = ['MASTER', 'CAPTURA', 'VENTAS', 'SOCIOS', 'DIRECCION', 'FINANZAS', 'COMERCIAL', 'OPERACIONES', 'ACCESO_EXTRA'];
  for (var k = 0; k < listas.length; k++) { if (_enLista_(ROLES[listas[k]] || [], correo)) { return true; } }
  return false;
}

function _secretoSesion_() {
  var p = PropertiesService.getScriptProperties(), x = p.getProperty('sesion_secreto');
  if (!x) { x = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid(); p.setProperty('sesion_secreto', x); }
  return x;
}
function _b64u_(bytesOTexto) { return Utilities.base64EncodeWebSafe(bytesOTexto).replace(/=+$/, ''); }
function _firma_(texto) { return _b64u_(Utilities.computeHmacSha256Signature(texto, _secretoSesion_())); }

function _crearToken_(correo) {
  var ahora = Math.floor(new Date().getTime() / 1000);
  var carga = _b64u_(JSON.stringify({ e: correo, i: ahora, x: ahora + SESION_DIAS * 86400 }));
  return 's1.' + carga + '.' + _firma_('s1.' + carga);
}

/* {e, i, x} si el testigo es autentico, vigente, no revocado y su correo sigue autorizado; si no, null. */
function _leerToken_(token) {
  try {
    var partes = String(token || '').split('.');
    if (partes.length !== 3 || partes[0] !== 's1') { return null; }
    if (_firma_('s1.' + partes[1]) !== partes[2]) { return null; }
    var b = partes[1]; while (b.length % 4) { b += '='; }
    var d = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString());
    var ahora = Math.floor(new Date().getTime() / 1000);
    if (!d || !d.e || !(d.x > ahora)) { return null; }
    var p = PropertiesService.getScriptProperties();
    if (d.i < Number(p.getProperty('sesion_desde') || 0)) { return null; }
    var rev = {}; try { rev = JSON.parse(p.getProperty('sesion_revocadas') || '{}'); } catch (e) { rev = {}; }
    if (rev[d.e] && d.i < rev[d.e]) { return null; }
    if (!_correoPermitido_(d.e)) { return null; }
    return d;
  } catch (e) { return null; }
}

function _enviaCodigo_(correo, codigo) {
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:0 auto;color:#242191">' +
    '<div style="background:#0D3894;color:#fff;padding:16px 22px;border-radius:12px 12px 0 0;font-size:18px;font-weight:bold">Intranet BIG FOOT print</div>' +
    '<div style="border:1px solid #E1E7F4;border-top:none;border-radius:0 0 12px 12px;padding:22px">' +
    '<p style="margin:0 0 6px">Tu código de acceso es:</p>' +
    '<p style="font-size:36px;letter-spacing:10px;font-weight:bold;color:#DF4A10;margin:8px 0 14px">' + codigo + '</p>' +
    '<p style="margin:0;font-size:13px;color:#5A6285">Vale ' + CODIGO_MINUTOS + ' minutos y solo se puede usar una vez. ' +
    'Si no lo pediste, ignora este mensaje: nadie puede entrar sin él.</p></div></div>';
  MailApp.sendEmail({ to: correo, subject: 'Tu código de acceso a la Intranet BIG FOOT print: ' + codigo,
    htmlBody: html, body: 'Tu código de acceso a la Intranet BIG FOOT print es ' + codigo + '. Vale ' + CODIGO_MINUTOS + ' minutos.',
    name: 'Intranet BIG FOOT print', noReply: true });
}

function _codigoAleatorio_() {
  var n = parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 1000000;
  var t = String(n); while (t.length < 6) { t = '0' + t; }
  return t;
}

/* Publica (la llama la pantalla de acceso). Responde igual exista o no el correo: no revela quien tiene acceso. */
function solicitarCodigo(correo) {
  var c = String(correo || '').trim().toLowerCase();
  if (c.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)) { throw new Error('Escribe un correo válido.'); }
  var generico = { ok: true, mensaje: 'Si tu correo está autorizado, te enviamos un código de 6 dígitos (revisa también spam). Vale ' + CODIGO_MINUTOS + ' minutos.' };
  var cache = CacheService.getScriptCache(), hc = _hash_(c).slice(0, 24);
  var nCorreo = Number(cache.get('otpn_' + hc) || 0);
  var hora = String(Math.floor(new Date().getTime() / 3600000)), nTotal = Number(cache.get('otpt_' + hora) || 0);
  if (nCorreo >= CODIGOS_POR_HORA_CORREO) { return generico; }
  if (nTotal >= CODIGOS_POR_HORA_TOTAL) { throw new Error('Hay demasiadas solicitudes en este momento. Intenta de nuevo en unos minutos.'); }
  cache.put('otpn_' + hc, String(nCorreo + 1), 3600);
  cache.put('otpt_' + hora, String(nTotal + 1), 3600);
  if (!_correoPermitido_(c)) { _bitacora_(c, 'CODIGO_RECHAZADO', 'correo no autorizado'); return generico; }
  var codigo = _codigoAleatorio_();
  cache.put('otp_' + hc, JSON.stringify({ h: _hash_(codigo + '|' + c + '|' + _secretoSesion_()), n: 0 }), CODIGO_MINUTOS * 60);
  try {
    _enviaCodigo_(c, codigo);
  } catch (e) {
    /* el detalle (por ejemplo "falta autorizar MailApp") va a la bitacora y al administrador, no al usuario */
    cache.remove('otp_' + hc);
    _bitacora_(c, 'ERROR_ENVIO_CODIGO', String(e && e.message ? e.message : e).slice(0, 300));
    throw new Error('No se pudo enviar el código en este momento. Avisa al administrador de la intranet.');
  }
  _bitacora_(c, 'CODIGO_ENVIADO', '');
  return generico;
}

/* Publica. Si el codigo es correcto devuelve la sesion que el navegador guarda. */
function verificarCodigo(correo, codigo) {
  var c = String(correo || '').trim().toLowerCase(), k = String(codigo || '').replace(/\D/g, '');
  var cache = CacheService.getScriptCache(), hc = _hash_(c).slice(0, 24), clave = 'otp_' + hc;
  var rec = null; try { rec = JSON.parse(cache.get(clave) || 'null'); } catch (e) { rec = null; }
  if (!rec) { throw new Error('El código venció o no existe. Pide uno nuevo.'); }
  if (rec.n >= INTENTOS_CODIGO) { cache.remove(clave); throw new Error('Demasiados intentos. Pide un código nuevo.'); }
  if (_hash_(k + '|' + c + '|' + _secretoSesion_()) !== rec.h) {
    rec.n++;
    cache.put(clave, JSON.stringify(rec), CODIGO_MINUTOS * 60);
    _bitacora_(c, 'CODIGO_INCORRECTO', 'intento ' + rec.n);
    throw new Error('Código incorrecto. Te quedan ' + Math.max(INTENTOS_CODIGO - rec.n, 0) + ' intentos.');
  }
  cache.remove(clave);
  if (!_correoPermitido_(c)) { throw new Error('Este correo no tiene acceso a la intranet.'); }
  _bitacora_(c, 'LOGIN_CODIGO', 'sesion de ' + SESION_DIAS + ' dias');
  try { _marcaAcceso_(c); } catch (e) { /* solo informativo */ }
  return { ok: true, token: _crearToken_(c), correo: c, dias: SESION_DIAS };
}

/* Menu: Produccion > Acceso por correo. Solo MASTER. */
/* Cierra en todos sus navegadores las sesiones de un correo (sin menus). */
function _revocaSesiones_(correo) {
  var c = String(correo || '').trim().toLowerCase();
  if (!c) { return; }
  var p = PropertiesService.getScriptProperties(), rev = {};
  try { rev = JSON.parse(p.getProperty('sesion_revocadas') || '{}'); } catch (e) { rev = {}; }
  rev[c] = Math.floor(new Date().getTime() / 1000) + 1;
  p.setProperty('sesion_revocadas', JSON.stringify(rev));
}

function cerrarSesionesCorreo() {
  var ses = _exigeMasterMenu_(), ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Cerrar sesiones', 'Correo cuya sesión quieres cerrar (en todos sus navegadores):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) { return; }
  var c = String(r.getResponseText() || '').trim().toLowerCase();
  if (!c) { return; }
  var p = PropertiesService.getScriptProperties(), rev = {};
  try { rev = JSON.parse(p.getProperty('sesion_revocadas') || '{}'); } catch (e) { rev = {}; }
  rev[c] = Math.floor(new Date().getTime() / 1000) + 1;
  p.setProperty('sesion_revocadas', JSON.stringify(rev));
  _bitacora_(ses.correo, 'CIERRA_SESIONES', c);
  ui.alert('Cerrar sesiones', 'Listo: las sesiones de ' + c + ' dejan de funcionar. Para entrar de nuevo tendrá que pedir un código.', ui.ButtonSet.OK);
}

function cerrarTodasSesiones() {
  var ses = _exigeMasterMenu_(), ui = SpreadsheetApp.getUi();
  var r = ui.alert('Cerrar TODAS las sesiones', 'Todas las personas que entraron con código tendrán que pedir uno nuevo. ¿Continuar?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) { return; }
  PropertiesService.getScriptProperties().setProperty('sesion_desde', String(Math.floor(new Date().getTime() / 1000) + 1));
  _bitacora_(ses.correo, 'CIERRA_TODAS_SESIONES', '');
  ui.alert('Cerrar sesiones', 'Listo.', ui.ButtonSet.OK);
}

/* EJECUTAR UNA VEZ DESDE EL EDITOR (seleccionar "autorizarCorreo" > Ejecutar): Google pide permiso para
   enviar correos como tu cuenta. Sin ese permiso la intranet no puede mandar los codigos de acceso.
   Despues hay que publicar una Nueva version de la implementacion. */
function autorizarCorreo() {
  var yo = Session.getEffectiveUser().getEmail();
  _enviaCodigo_(yo, '000000');
  Logger.log('Listo: se envio un correo de prueba a ' + yo + '. Cuota diaria restante: ' + MailApp.getRemainingDailyQuota() +
             '. Ahora publica una Nueva version de la implementacion.');
  return 'Permiso de correo OK. Correo de prueba enviado a ' + yo;
}

/* Menu: manda un codigo de PRUEBA a tu correo. La primera vez Google pide autorizar el envio de correos. */
function probarEnvioCodigo() {
  var ses = _exigeMasterMenu_(), ui = SpreadsheetApp.getUi();
  _enviaCodigo_(ses.correo, '000000');
  ui.alert('Prueba de envío', 'Te mandé un correo de prueba a ' + ses.correo + ' (el código es 000000, de ejemplo). ' +
    'Cuota diaria restante de correos: ' + MailApp.getRemainingDailyQuota() + '.', ui.ButtonSet.OK);
}

function _enLista_(lista, correo) {
  for (var i = 0; i < lista.length; i++) {
    if (String(lista[i]).toLowerCase().trim() === correo) { return true; }
  }
  return false;
}

function _exigeRol_(ses, roles) {
  for (var i = 0; i < roles.length; i++) {
    if (ses.rol === roles[i]) { return true; }
  }
  _bitacora_(ses.correo, 'ACCESO_NEGADO', 'rol=' + ses.rol + ' requeria=' + roles.join('/'));
  throw new Error('Sin autorizacion para esta accion.');
}

/* ===================== BITACORA ===================== */

function _bitacora_(correo, accion, detalle) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var h = ss.getSheetByName(CFG.HOJA_BITACORA);
    if (!h) { return; }
    h.appendRow([new Date(), String(correo || ''), String(accion || ''), String(detalle || '')]);
  } catch (e) { /* la bitacora nunca tumba la operacion */ }
}

/* ===================== LECTURA ===================== */
/* Se lee por RANGO acotado a la ultima fila y a las 20 columnas del contrato,
   nunca la hoja completa. El resultado se cachea por revision del Sheet. */

function _hoja_(nombre) {
  var h = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nombre);
  if (!h) { throw new Error('Falta la hoja "' + nombre + '". Corre Instalar desde el menu.'); }
  return h;
}

function _num_(v) {
  var n = Number(v);
  /* NaN e Infinity rompen la serializacion de google.script.run: nunca salen de aqui. */
  if (!isFinite(n)) { return 0; }
  return n;
}

function _fecha_(v) {
  /* Se devuelve texto yyyy-MM-dd en la zona del script. Un Date serializado
     se recorre un dia al cruzar zonas; el texto no. */
  if (!v) { return ''; }
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v).slice(0, 10);
}

function _leerBase_() {
  var cache = CacheService.getScriptCache();
  var h = _hoja_(CFG.HOJA_BASE);
  var ultima = h.getLastRow();
  var clave = 'base_v' + JG_SELLO.esquema + '_' + ultima;
  var guardado = cache.get(clave);
  if (guardado) {
    try { return JSON.parse(guardado); } catch (e) { /* cache corrupto: se relee */ }
  }
  if (ultima < 2) { return []; }
  if (ultima - 1 > CFG.TOPE_FILAS) {
    throw new Error('La hoja BASE supera ' + CFG.TOPE_FILAS +
      ' renglones. Hay que archivar por ano.');
  }
  /* Se lee hasta donde la hoja tenga columnas: si todavia no corriste
     Instalar tras una subida de esquema, la columna nueva viene vacia en
     lugar de tronar la lectura. */
  var vals = h.getRange(2, 1, ultima - 1, Math.min(COL_N, h.getMaxColumns())).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (!r[COL.SEMANA - 1] && !r[COL.MAQUINA - 1] && !r[COL.CANTIDAD - 1]) { continue; }
    var maq = String(r[COL.MAQUINA - 1] || '').trim(), cant = _num_(r[COL.CANTIDAD - 1]);
    var procRaw = String(r[COL.PROCESO - 1] || ''), uniRaw = String(r[COL.UNIDAD - 1] || ''), oriRaw = String(r[COL.ORIGEN - 1] || '');
    var proc = _normProceso_(procRaw, maq), uni = _normUnidad_(uniRaw, proc, cant), ori = _normOrigen_(oriRaw, maq);
    out.push({
      fila:     i + 2,
      id:       _num_(r[COL.ID - 1]),
      fecha:    _fecha_(r[COL.FECHA - 1]),
      semIni:   _fecha_(r[COL.SEM_INICIO - 1]),
      semana:   String(r[COL.SEMANA - 1] || ''),
      maquina:  maq,
      proceso:  proc,
      material: String(r[COL.MATERIAL - 1] || ''),
      unidad:   uni,
      cant:     cant,
      origen:   ori,
      cliente:  String(r[COL.CLIENTE_OT - 1] || ''),
      horas:    _num_(r[COL.HORAS_MAQ - 1]),
      /* una merma negativa no existe (la hoja la trae asi en renglones de reserva de almacen o por redondeo): cuenta como 0 */
      merma:    Math.max(0, _num_(r[COL.MERMA_MT2 - 1])),
      paro:     String(r[COL.MOTIVO_PARO - 1] || ''),
      nota:     String(r[COL.NOTA - 1] || ''),
      obs:      String(r[COL.OBS_MIGRACION - 1] || ''),
      turno:    String(r[COL.TURNO - 1] || ''),
      operador: String(r[COL.OPERADOR - 1] || ''),
      reimp:    String(r[COL.REIMPRESION - 1] || ''),
      orden:    String(r[COL.ORDEN - 1] || '').trim(),
      ac1:      String(r[COL.ACABADOS_1 - 1] || '').trim(),
      ac2:      String(r[COL.ACABADOS_2 - 1] || '').trim(),
      ac3:      String(r[COL.ACABADOS_3 - 1] || '').trim(),
      /* lo que la hoja trae tal cual (para el diagnostico de la calidad del dato) */
      procRaw:  procRaw, uniRaw: uniRaw, oriRaw: oriRaw, mermaRaw: _num_(r[COL.MERMA_MT2 - 1]),
      /* costos y factura por renglon (esquema 8); en pesos */
      cMO:      _num_(r[COL.MANO_OBRA - 1]),
      cHE:      _num_(r[COL.HORAS_EXTRAS - 1]),
      cOtros:   _num_(r[COL.OTROS_COSTOS - 1]),
      cInst:    _num_(r[COL.INSTALACION - 1]),
      factura:  String(r[COL.FACTURA - 1] || '').trim()
    });
  }
  /* Renglones sin fecha: si VENTAS tiene el mismo ID y el mismo cliente/proyecto, se toma su fecha de produccion. */
  var faltaFecha = false;
  for (var q = 0; q < out.length; q++) { if (!out[q].fecha) { faltaFecha = true; break; } }
  if (faltaFecha) { try { _fechasDesdeVentas_(out); } catch (e) { /* VENTAS aun no migrada: queda sin fecha */ } }
  /* cache.put tiene tope de 100 KB por entrada: si no cabe, se relee. */
  try { cache.put(clave, JSON.stringify(out), CFG.CACHE_SEG); } catch (e) {}
  return out;
}

function _mismoTexto_(a, b) { return _sinAc_(a) !== '' && _sinAc_(a) === _sinAc_(b); }

/* La fecha de produccion de VENTAS (mismo ID y mismo cliente o proyecto) completa a los renglones de BASE que no la traen.
   Con la fecha se calculan SEM_INICIO y SEMANA como en el resto de la hoja. */
function _fechasDesdeVentas_(filas) {
  var ventas = _leerVentas_(), porId = {};
  for (var v = 0; v < ventas.length; v++) { porId[ventas[v].id] = ventas[v]; }
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (f.fecha) { continue; }
    var vt = porId[f.id];
    if (!vt || !(_mismoTexto_(f.cliente, vt.cliente) || _mismoTexto_(f.cliente, vt.proyecto))) { continue; }
    var d = vt.fprod || vt.fecha;
    if (!d) { continue; }
    f.fecha = d; f.semIni = _semanaDe_(d); f.semana = _etiquetaSemana_(f.semIni, filas); f.fechaDeVentas = true;
  }
}

/* ===================== NORMALIZACION DE BASE (al leer; no se toca la hoja) =====================
   La hoja mezcla escrituras distintas de lo mismo ("Impresión", "PZ", renglones sin UNIDAD ni ORIGEN). El tablero
   las lee con UNA sola convencion, asi MT2 PROPIOS y lo demas cuadra con lo que se ve en el Sheet. */
function _sinAc_(t) {
  return String(t === null || t === undefined ? '' : t).trim().toUpperCase()
    .replace(/[ÁÀÂÄ]/g, 'A').replace(/[ÉÈÊË]/g, 'E').replace(/[ÍÌÎÏ]/g, 'I').replace(/[ÓÒÔÖ]/g, 'O').replace(/[ÚÙÛÜ]/g, 'U').replace(/Ñ/g, 'N');
}

/* PROCESO: sin acentos ni mayusculas. Un "Impresión" generico se clasifica por la MAQUINA (GF_, HD_, UV_);
   el plotter es corte; "NO APLICA" o una maquina de maquila no es produccion propia de impresion. */
function _normProceso_(proceso, maquina) {
  var p = _sinAc_(proceso), m = _sinAc_(maquina);
  if (!p) { return /^PLOTTER/.test(m) ? 'CORTE DE VINIL' : ''; }
  if (/^SERIGRAF/.test(p)) { return 'SERIGRAFIA'; }
  if (p.indexOf('IMPRESION') === 0) {
    if (PROCESOS_IMPRESION.indexOf(p) >= 0) { return p; }
    if (/^PLOTTER/.test(m)) { return 'CORTE DE VINIL'; }
    if (/^SERIGRAF/.test(m)) { return 'SERIGRAFIA'; }
    if (/^HD/.test(m)) { return 'IMPRESION HD'; }
    if (/^UV/.test(m)) { return 'IMPRESION UV'; }
    if (/^GF/.test(m)) { return 'IMPRESION GRAN FORMATO'; }
    return 'IMPRESION';   /* sin maquina de impresion: no cuenta como MT2 propios */
  }
  return p;
}

/* UNIDAD: M2/MT2 -> MT2; PZ/PIEZAS -> PIEZA; LAMINAS -> LAMINA. En blanco: serigrafia es en piezas; lo demas, MT2.
   Serigrafia capturada en MT2 son piezas (vasos, contenedores): se pasa a PIEZA para no inflar los m2. */
function _normUnidad_(unidad, proceso, cant) {
  var u = _sinAc_(unidad);
  if (!u) { return cant > 0 ? (proceso === 'SERIGRAFIA' ? 'PIEZA' : 'MT2') : ''; }
  if (/^(M2|MT2|M²|MTS2|METROS?\s*CUADRADOS?)$/.test(u)) { return proceso === 'SERIGRAFIA' ? 'PIEZA' : 'MT2'; }
  if (/^(PZ|PZS|PZA|PZAS|PIEZA|PIEZAS)$/.test(u)) { return 'PIEZA'; }
  if (/^(LAMINA|LAMINAS|HOJA|HOJAS)$/.test(u)) { return 'LAMINA'; }
  return u;
}

/* ORIGEN: en blanco es PROPIO, salvo la maquina de maquila. */
function _normOrigen_(origen, maquina) {
  var o = _sinAc_(origen);
  if (o) { return o; }
  return /^MAQUILA/.test(_sinAc_(maquina)) ? 'MAQUILA' : 'PROPIO';
}

/* Nombre de catalogo en su forma canonica: sin acentos, en mayusculas y con
   guion bajo. "Material", "MATERIAL " y "Materiales" son el mismo catalogo
   (MATERIAL). Antes la coincidencia era exacta y un encabezado con otra
   capitalizacion dejaba el catalogo VACIO en los formularios, sin aviso. */
var CAT_ALIAS = {
  MAQUINAS: 'MAQUINA', PROCESOS: 'PROCESO', MATERIALES: 'MATERIAL', UNIDADES: 'UNIDAD',
  ORIGENES: 'ORIGEN', OPERADORES: 'OPERADOR', VENDEDORES: 'VENDEDOR', COMERCIAL: 'VENDEDOR', COMERCIALES: 'VENDEDOR', AGENTE_DE_VENTAS: 'VENDEDOR', TURNOS: 'TURNO',
  MOTIVO_DE_PARO: 'MOTIVO_PARO', MOTIVOS_DE_PARO: 'MOTIVO_PARO', MOTIVOS_PARO: 'MOTIVO_PARO',
  METODOS_PAGO: 'METODO_PAGO', METODO_DE_PAGO: 'METODO_PAGO', ESTATUS_DE_COBRO: 'ESTATUS_COBRO',
  TIPOS_PROYECTO: 'TIPO_PROYECTO', TIPO_DE_PROYECTO: 'TIPO_PROYECTO', ACABADOS: 'ACABADO'
};

function _normCat_(t) {
  var s = String(t === null || t === undefined ? '' : t).trim().toUpperCase();
  s = s.replace(/[ÁÀÂÄ]/g, 'A').replace(/[ÉÈÊË]/g, 'E').replace(/[ÍÌÎÏ]/g, 'I')
       .replace(/[ÓÒÔÖ]/g, 'O').replace(/[ÚÙÛÜ]/g, 'U').replace(/Ñ/g, 'N');
  s = s.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return CAT_ALIAS[s] || s;
}

/* Memoria corta (5 min) y ademas se vacia sola al editar CATALOGOS (onEdit):
   antes eran 6 horas y un valor recien agregado no aparecia en los formularios. */
var CACHE_CATALOGOS_SEG = 300;

function _limpiaCacheCatalogos_() {
  CacheService.getScriptCache().removeAll(['catalogos_v' + JG_SELLO.esquema, 'tarifas_v' + JG_SELLO.esquema, 'capacidad_v' + JG_SELLO.esquema, 'accesos_v' + JG_SELLO.esquema]);
}

function _leerCatalogos_() {
  var cache = CacheService.getScriptCache();
  var guardado = cache.get('catalogos_v' + JG_SELLO.esquema);
  if (guardado) {
    try { return JSON.parse(guardado); } catch (e) { /* se relee */ }
  }
  var h = _hoja_(CFG.HOJA_CATALOGOS);
  var ultima = h.getLastRow();
  var ancho = h.getLastColumn();
  var out = {};
  if (ultima >= 1 && ancho >= 1) {
    var vals = h.getRange(1, 1, ultima, ancho).getValues();
    for (var c = 0; c < ancho; c++) {
      var nombre = _normCat_(vals[0][c]);
      if (!nombre) { continue; }
      var lista = out[nombre] || [];
      var vistos = {};
      for (var k = 0; k < lista.length; k++) { vistos[lista[k].toUpperCase()] = true; }
      for (var f = 1; f < vals.length; f++) {
        var v = String(vals[f][c] || '').trim();
        if (v && !vistos[v.toUpperCase()]) { vistos[v.toUpperCase()] = true; lista.push(v); }
      }
      out[nombre] = lista;
    }
  }
  /* El catalogo de MATERIAL es la hoja TARIFAS (columna A): la misma lista y los mismos costos en la captura de
     trabajo, la de venta, las graficas y el ERP. La lista de CATALOGOS queda solo para migrarla (instalar). */
  try {
    var tn = _leerTarifas_().nombres;
    if (tn && tn.length) { out.MATERIAL_CATALOGO = out.MATERIAL || []; out.MATERIAL = tn.slice(); }
  } catch (e) { /* sin TARIFAS: se usa la lista de CATALOGOS */ }
  /* ACABADO igual: la tabla ERP_Acabados (ERP > Administracion > Costos de acabados) manda. Asi cotizaciones, ODP y captura de produccion
     ofrecen siempre los mismos acabados. */
  try {
    var ha = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('ERP_Acabados');
    if (ha && ha.getLastRow() > 1) {
      var va = ha.getRange(2, 1, ha.getLastRow() - 1, 5).getValues(), la = [];
      for (var q = 0; q < va.length; q++) { var nm = String(va[q][0] || '').trim(); if (nm && String(va[q][4] || '').toUpperCase() !== 'NO') { la.push(nm); } }
      if (la.length) { out.ACABADO_CATALOGO = out.ACABADO || []; out.ACABADO = la; }
    }
  } catch (e) { /* sin ERP_Acabados: se usa la lista de CATALOGOS */ }
  try { cache.put('catalogos_v' + JG_SELLO.esquema, JSON.stringify(out), CACHE_CATALOGOS_SEG); } catch (e) {}
  return out;
}

/* Renombra (nuevo = texto) o quita (nuevo = '') un material en la lista de CATALOGOS, para que la migracion de Instalar no lo vuelva a meter en TARIFAS. */
function _catalogoMaterialAplica_(viejo, nuevo) {
  var h = _hoja_(CFG.HOJA_CATALOGOS), ult = h.getLastRow(), anc = h.getLastColumn();
  if (ult < 2 || anc < 1) { return 0; }
  var vals = h.getRange(1, 1, ult, anc).getValues(), tocadas = 0, k = String(viejo).toUpperCase().trim();
  for (var c = 0; c < anc; c++) {
    if (_normCat_(vals[0][c]) !== 'MATERIAL') { continue; }
    for (var f = 1; f < ult; f++) {
      if (String(vals[f][c] || '').toUpperCase().trim() === k) { h.getRange(f + 1, c + 1).setValue(nuevo || ''); tocadas++; }
    }
  }
  _limpiaCacheCatalogos_();
  return tocadas;
}

/* Agrega a TARIFAS (costo 0) los materiales de CATALOGOS que aun no estan, para no perder ninguno al pasar a TARIFAS como catalogo. */
function _migraMaterialesATarifas_(tar) {
  _aseguraColumnas_(tar, TAR_COL_EXT + TAR_EXT.length - 1);
  var h1 = tar.getRange(1, TAR_COL_EXT, 1, TAR_EXT.length).getValues()[0];
  var igual = true;
  for (var i = 0; i < TAR_EXT.length; i++) { if (String(h1[i] || '').trim().toUpperCase() !== TAR_EXT[i]) { igual = false; } }
  if (!igual) { tar.getRange(1, TAR_COL_EXT, 1, TAR_EXT.length).setValues([TAR_EXT]); }
  _limpiaCacheCatalogos_();
  var raw = _leerCatalogos_().MATERIAL_CATALOGO || [];
  var ya = {}, nombres = _leerTarifas_().nombres;
  for (var n = 0; n < nombres.length; n++) { ya[String(nombres[n]).toUpperCase()] = true; }
  var faltan = [];
  for (var r = 0; r < raw.length; r++) { if (!ya[String(raw[r]).toUpperCase()]) { faltan.push(raw[r]); } }
  var fila = tar.getLastRow() + 1;
  for (var f = 0; f < faltan.length; f++) { tar.getRange(fila + f, 1, 1, 2).setValues([[faltan[f], 0]]); }
  _limpiaCacheCatalogos_();
  return faltan.length ? 'TARIFAS: se agregaron ' + faltan.length + ' materiales de CATALOGOS con costo 0 (' + faltan.join(', ') + ').' : 'TARIFAS: ya contiene todos los materiales de CATALOGOS.';
}

/* ===================== AGREGACION ===================== */
/* Se agrega en el SERVIDOR y viaja un JSON compacto. Mandar 20 mil renglones
   al navegador para que sume es lo que hace lentas estas apps. */

function _esImpresion_(proceso) {
  var p = _sinAc_(proceso);
  for (var i = 0; i < PROCESOS_IMPRESION.length; i++) {
    if (PROCESOS_IMPRESION[i] === p) { return true; }
  }
  return false;
}

function _r2_(n) { return Math.round(_num_(n) * 100) / 100; }

/* Los MT2 se acumulan en CENTESIMAS enteras, no en flotante.
   Sumar 158 flotantes da un resultado distinto segun el orden: la semana
   del 31 de agosto salia 5577.56 o 5577.57 dependiendo de por donde se
   empezara. En centesimas enteras el total es siempre el mismo. */
function _cc_(n) { return Math.round(_num_(n) * 100); }
function _dc_(c) { return c / 100; }

function _ordenSemanas_(filas) {
  /* Se ordena por SEM_INICIO (fecha), no por la etiqueta de texto:
     "S10" ordenaria antes de "S2" en alfabetico. */
  var mapa = {};
  for (var i = 0; i < filas.length; i++) {
    var s = filas[i].semana;
    if (!s) { continue; }
    if (!mapa[s] || (filas[i].semIni && filas[i].semIni < mapa[s])) {
      mapa[s] = filas[i].semIni || '9999-12-31';
    }
  }
  var arr = [];
  for (var k in mapa) { if (mapa.hasOwnProperty(k)) { arr.push({ s: k, d: mapa[k] }); } }
  arr.sort(function (a, b) { return a.d < b.d ? -1 : (a.d > b.d ? 1 : (a.s < b.s ? -1 : 1)); });
  var out = [];
  for (var j = 0; j < arr.length; j++) { out.push(arr[j].s); }
  return out;
}

function _matriz_(filas, campo, semanas) {
  return _matrizPor_(filas, campo, semanas, function (f) { return f.semana; });
}

/* Misma matriz pero por MES (columnas = yyyy-MM de la FECHA del renglon). */
function _matrizMes_(filas, campo, meses) {
  return _matrizPor_(filas, campo, meses, function (f) { return f.fecha ? f.fecha.slice(0, 7) : ''; });
}

/* Matriz nombre x periodo en MT2, en centesimas enteras. `clavePeriodo` dice a que
   columna cae cada renglon: asi las tablas por semana y por mes salen del mismo dato. */
function _matrizPor_(filas, campo, semanas, clavePeriodo) {
  var nombres = {};
  var celdas = {};
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (f.unidad !== 'MT2') { continue; }
    var per = clavePeriodo(f);
    if (!per) { continue; }
    var n = f[campo] || '(SIN DATO)';
    nombres[n] = true;
    var k = n + '||' + per;
    celdas[k] = _num_(celdas[k]) + _cc_(f.cant);
  }
  var lista = [];
  for (var nm in nombres) { if (nombres.hasOwnProperty(nm)) { lista.push(nm); } }
  var out = [];
  for (var j = 0; j < lista.length; j++) {
    var fila = { nombre: lista[j], val: [], total: 0 };
    for (var s = 0; s < semanas.length; s++) {
      var v = _num_(celdas[lista[j] + '||' + semanas[s]]);
      fila.val.push(_dc_(v));
      fila.total += v;
    }
    fila.total = _dc_(fila.total);
    out.push(fila);
  }
  out.sort(function (a, b) { return b.total - a.total; });
  return out;
}

/* Alertas de calidad de dato. Es el corazon del tablero: el archivo viejo
   fallaba en silencio y nadie lo veia hasta que el total no cuadraba. */
function _alertas_(filas) {
  var a = {
    sinFecha: 0, sinMaquina: 0, sinMaterial: 0, sinHoras: 0,
    obs: 0, cantCero: 0, sinUnidad: 0, sinOrigen: 0, mermaNeg: 0, serMt2: 0, fechaVentas: 0
  };
  var ejemplos = [];
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    var motivos = [];
    if (!f.fecha)                                 { a.sinFecha++;    motivos.push('sin fecha'); }
    if (!f.maquina || f.maquina === '(NO REPORTADA)') {
      a.sinMaquina++; motivos.push('sin maquina');
    }
    if (f.material === '(NO REPORTADO)')          { a.sinMaterial++; motivos.push('sin material'); }
    if (!f.uniRaw && f.cant > 0)                  { a.sinUnidad++;   motivos.push('sin unidad (se asume ' + f.unidad + ')'); }
    if (!f.oriRaw && f.cant > 0)                  { a.sinOrigen++; }
    if (f.mermaRaw < 0)                           { a.mermaNeg++;    motivos.push('merma negativa (cuenta 0)'); }
    if (f.proceso === 'SERIGRAFIA' && /^(MT2|M2)$/i.test(String(f.uniRaw).trim())) { a.serMt2++; motivos.push('serigrafia en MT2 (se cuenta en piezas)'); }
    if (f.fechaDeVentas)                          { a.fechaVentas++; motivos.push('fecha tomada de VENTAS'); }
    if (f.unidad === 'MT2' && f.horas === 0)      { a.sinHoras++; }
    if (f.cant === 0)                             { a.cantCero++; }
    if (f.obs) { a.obs++; motivos.push('observacion de migracion'); }
    if (motivos.length && ejemplos.length < 60) {
      ejemplos.push({
        fila: f.fila, semana: f.semana, maquina: f.maquina, proceso: f.proceso,
        material: f.material, unidad: f.unidad, cant: f.cant,
        motivo: motivos.join(', '), obs: f.obs
      });
    }
  }
  a.total = filas.length;
  a.ejemplos = ejemplos;
  return a;
}

/* ===================== FILTROS ===================== */
/* Los filtros viajan al SERVIDOR y se aplican antes de agregar: el tablero
   nunca recibe renglones que no va a pintar, y las reglas de permiso (quien
   puede filtrar por vendedor o cliente) no dependen del navegador. */

var SIN_DATO = '__SIN__';

/* Un filtro es una LISTA de valores (seleccion multiple); vacia = sin filtro.
   Acepta tambien un texto suelto por compatibilidad. */
function _lista_(v, max) {
  var arr = (v === null || v === undefined || v === '') ? []
    : (Object.prototype.toString.call(v) === '[object Array]' ? v : [v]);
  var out = [];
  for (var i = 0; i < arr.length && out.length < 300; i++) {
    var t = _texto_(arr[i], max);
    if (t) { out.push(t); }
  }
  return out;
}

function _fechaOk_(v) {
  var t = _texto_(v, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
}

function _fq_(f, ses) {
  f = f || {};
  var q = {
    sem: _lista_(f.sem, 10), mes: _lista_(f.mes, 7), anio: _lista_(f.anio, 4),
    maq: _lista_(f.maq, 120), ope: _lista_(f.ope, 60), mat: _lista_(f.mat, 150),
    ven: _lista_(f.ven, 60), cli: _lista_(f.cli, 80),
    desde: _fechaOk_(f.desde), hasta: _fechaOk_(f.hasta)
  };
  /* Vendedor y cliente salen de VENTAS: quien no ve ventas no filtra por ellos. */
  if (!ses.venta) { q.ven = []; q.cli = []; }
  return q;
}

/* ¿El valor cumple la lista? Lista vacia = si. SIN_DATO en la lista = "vacio". */
function _en_(arr, valor) {
  if (!arr.length) { return true; }
  if (!valor) { return arr.indexOf(SIN_DATO) >= 0; }
  return arr.indexOf(valor) >= 0;
}

/* Rango de fechas inclusivo (yyyy-MM-dd compara bien como texto). */
function _enRango_(q, fecha) {
  if (!q.desde && !q.hasta) { return true; }
  if (!fecha) { return false; }
  if (q.desde && fecha < q.desde) { return false; }
  if (q.hasta && fecha > q.hasta) { return false; }
  return true;
}

/* Sub-filtros de las tarjetas de PRODUCCION. Se combinan con Y. */
var SUBS = ['propios', 'maquila', 'planta', 'eventos', 'horas', 'merma', 'reimp'];

function _subs_(sub) {
  var arr = _lista_(sub, 20), out = [];
  for (var i = 0; i < arr.length; i++) { if (SUBS.indexOf(arr[i]) >= 0) { out.push(arr[i]); } }
  return out;
}

function _cumpleSub_(f, k) {
  switch (k) {
    case 'propios': return f.unidad === 'MT2' && _esImpresion_(f.proceso) && f.origen !== 'MAQUILA';
    case 'maquila': return f.unidad === 'MT2' && f.origen === 'MAQUILA';
    case 'planta':  return _cumpleSub_(f, 'propios') || _cumpleSub_(f, 'maquila');
    case 'eventos': return f.proceso === 'INSTALACION' || f.proceso === 'ENTREGA / RECOLECCION' ||
                           f.proceso === 'ROTULACION';
    case 'horas':   return f.horas > 0;
    case 'merma':   return f.merma > 0;
    case 'reimp':   return f.reimp === 'SI';
  }
  return true;
}

function _aplicaSub_(filas, subs) {
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var ok = true;
    for (var k = 0; k < subs.length; k++) {
      if (!_cumpleSub_(filas[i], subs[k])) { ok = false; break; }
    }
    if (ok) { out.push(filas[i]); }
  }
  return out;
}

/* ODC u ODP del pedido -> { ven, cli } tomados de VENTAS. Es lo que liga un
   renglon de produccion con su vendedor y su cliente. */
function _mapaOrdenes_() {
  var m = {};
  var v = _leerVentas_();
  for (var i = 0; i < v.length; i++) {
    var claves = [v[i].odc, v[i].odp];
    for (var k = 0; k < claves.length; k++) {
      if (!claves[k]) { continue; }
      var o = m[claves[k]];
      if (!o) { o = m[claves[k]] = { ven: '', cli: '' }; }
      if (!o.ven && v[i].vendedor) { o.ven = v[i].vendedor; }
      if (!o.cli && v[i].cliente)  { o.cli = v[i].cliente; }
    }
  }
  return m;
}

function _filtraProd_(filas, q) {
  var hayJoin = !!(q.ven.length || q.cli.length);
  var mapa = hayJoin ? _mapaOrdenes_() : null;
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var r = filas[i];
    if (!_en_(q.sem, r.semIni)) { continue; }
    if (!_en_(q.mes, r.fecha.slice(0, 7))) { continue; }
    if (!_en_(q.anio, r.fecha.slice(0, 4))) { continue; }
    if (!_enRango_(q, r.fecha)) { continue; }
    if (!_en_(q.maq, r.maquina)) { continue; }
    if (!_en_(q.ope, r.operador)) { continue; }
    if (!_en_(q.mat, r.material)) { continue; }
    if (hayJoin) {
      var j = (r.orden && mapa[r.orden]) || { ven: '', cli: '' };
      if (!_en_(q.ven, j.ven)) { continue; }
      if (!_en_(q.cli, j.cli)) { continue; }
    }
    out.push(r);
  }
  return out;
}

function _filtraCom_(filas, q) {
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var r = filas[i];
    if (!_en_(q.sem, r.semIni)) { continue; }
    if (!_en_(q.mes, r.fecha.slice(0, 7))) { continue; }
    if (!_en_(q.anio, r.fecha.slice(0, 4))) { continue; }
    if (!_enRango_(q, r.fecha)) { continue; }
    if (!_en_(q.maq, r.maquina)) { continue; }
    if (!_en_(q.mat, r.material)) { continue; }
    if (!_en_(q.ven, r.vendedor)) { continue; }
    if (!_en_(q.cli, r.cliente)) { continue; }
    out.push(r);
  }
  return out;
}

function _claves_(mapa, desc) {
  var arr = [];
  for (var k in mapa) { if (mapa.hasOwnProperty(k)) { arr.push(k); } }
  arr.sort();
  if (desc) { arr.reverse(); }
  return arr;
}

/* Todas las opciones de los selectores, de una sola vez, sobre los datos SIN
   filtrar. Los selectores no se encogen al filtrar: se limpian con un clic. */
function opcionesFiltros(clave) {
  var ses = _ses_(clave);
  _exigeTablero_(ses);
  _exigeRol_(ses, ['LECTOR', 'SOCIO', 'CAPTURA', 'MASTER']);
  if (ses.porClave) { _bitacora_(ses.correo, 'ACCESO_SOCIO', 'consulta por enlace personal'); }
  var base = _leerBase_();
  var ven = ses.venta ? _leerVentas_() : [];
  var sem = {}, mes = {}, anio = {}, maq = {}, ope = {}, mat = {}, cli = {}, vend = {};

  function fechas(r) {
    if (r.semIni && !sem[r.semIni]) { sem[r.semIni] = r.semana || r.semIni; }
    if (r.fecha) { mes[r.fecha.slice(0, 7)] = true; anio[r.fecha.slice(0, 4)] = true; }
  }
  for (var i = 0; i < base.length; i++) {
    var b = base[i];
    fechas(b);
    if (b.maquina)  { maq[b.maquina] = true; }
    if (b.operador) { ope[b.operador] = true; }
    if (b.material) { mat[b.material] = true; }
  }
  for (var j = 0; j < ven.length; j++) {
    var v = ven[j];
    fechas(v);
    if (v.maquina)  { maq[v.maquina] = true; }
    if (v.material) { mat[v.material] = true; }
    if (v.cliente)  { cli[v.cliente] = true; }
    if (v.vendedor) { vend[v.vendedor] = true; }
  }
  if (ses.venta) {
    /* El catalogo manda: un vendedor dado de alta aparece aunque aun no tenga ventas. */
    var cv = _leerCatalogos_().VENDEDOR || [];
    for (var c = 0; c < cv.length; c++) { vend[cv[c]] = true; }
  }
  var semanas = [];
  var ks = _claves_(sem, true);
  for (var s = 0; s < ks.length; s++) { semanas.push({ v: ks[s], t: sem[ks[s]] }); }
  return {
    ses: ses, semanas: semanas, meses: _claves_(mes, true), anios: _claves_(anio, true),
    maquinas: _claves_(maq), operadores: _claves_(ope), materiales: _claves_(mat),
    vendedores: _claves_(vend), clientes: _claves_(cli)
  };
}

/* Agrega los renglones de produccion que le pasen (ya filtrados). */
function _agregaTablero_(filas) {
  var semanas = _ordenSemanas_(filas);

  var porSem = {};
  for (var s = 0; s < semanas.length; s++) {
    porSem[semanas[s]] = {
      semana: semanas[s], propios: 0, maquila: 0, planta: 0, delta: null,
      corte: 0, laminado: 0, laminas: 0, piezas: 0,
      inst: 0, entregas: 0, rotul: 0, horas: 0, merma: 0, reimp: 0, ent: 0, mermaP: 0
    };
  }
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    var d = porSem[f.semana];
    if (!d) { continue; }
    var cc = _cc_(f.cant);
    if (f.unidad === 'MT2' && _esImpresion_(f.proceso)) {
      if (f.origen === 'MAQUILA') { d.maquila += cc; } else { d.propios += cc; }
    }
    if (f.unidad === 'MT2' && f.origen === 'MAQUILA' &&
        !_esImpresion_(f.proceso)) { d.maquila += cc; }
    if (f.unidad === 'MT2' && f.proceso === 'CORTE DE VINIL')     { d.corte += cc; }
    if (f.unidad === 'MT2' && f.proceso === 'LAMINADO / MONTAJE') { d.laminado += cc; }
    if (f.unidad === 'LAMINA') { d.laminas += cc; }
    if (f.unidad === 'PIEZA')  { d.piezas += cc; }
    if (f.proceso === 'INSTALACION')           { d.inst += cc; }
    if (f.proceso === 'ENTREGA / RECOLECCION') { d.entregas += cc; }
    if (f.proceso === 'ROTULACION')            { d.rotul += cc; }
    d.horas += _cc_(f.horas);
    d.merma += _cc_(f.merma);
    /* MT2 entregados (CANTIDAD) de todo renglon en MT2: con MERMA_MT2 da el material usado. */
    /* Para el % de merma solo cuenta la produccion PROPIA: lo de ORIGEN = MAQUILA se omite
       (tanto su CANTIDAD como su MERMA_MT2). */
    if (f.origen !== 'MAQUILA') {
      if (f.unidad === 'MT2') { d.ent += _cc_(f.cant); }
      d.mermaP += _cc_(f.merma);
    }
    /* Las reimpresiones se cuentan como renglones enteros, no en centesimas. */
    if (f.reimp === 'SI') { d.reimp += 1; }
  }

  var serie = [];
  var prev = null;
  var totReimp = 0;
  var tot = {
    propios: 0, maquila: 0, planta: 0, laminas: 0, piezas: 0,
    inst: 0, entregas: 0, rotul: 0, horas: 0, merma: 0, ent: 0, mermaP: 0
  };
  for (var j = 0; j < semanas.length; j++) {
    var d2 = porSem[semanas[j]];
    var plantaCC = d2.propios + d2.maquila;
    tot.propios += d2.propios; tot.maquila += d2.maquila; tot.planta += plantaCC;
    tot.laminas += d2.laminas; tot.piezas += d2.piezas;
    tot.inst += d2.inst; tot.entregas += d2.entregas; tot.rotul += d2.rotul;
    tot.horas += d2.horas; tot.merma += d2.merma; tot.ent += d2.ent; tot.mermaP += d2.mermaP;
    totReimp += d2.reimp;
    d2.planta = _dc_(plantaCC);
    d2.propios = _dc_(d2.propios); d2.maquila = _dc_(d2.maquila);
    d2.corte = _dc_(d2.corte); d2.laminado = _dc_(d2.laminado);
    d2.laminas = _dc_(d2.laminas); d2.piezas = _dc_(d2.piezas);
    d2.inst = _dc_(d2.inst); d2.entregas = _dc_(d2.entregas); d2.rotul = _dc_(d2.rotul);
    d2.horas = _dc_(d2.horas); d2.merma = _dc_(d2.merma); d2.ent = _dc_(d2.ent); d2.mermaP = _dc_(d2.mermaP);
    /* delta null en la primera semana y cuando la anterior fue cero:
       dividir entre cero daria Infinity y eso no sobrevive el viaje. */
    d2.delta = (prev === null || prev === 0) ? null : _r2_((d2.planta / prev - 1) * 100);
    prev = d2.planta;
    serie.push(d2);
  }
  for (var k in tot) { if (tot.hasOwnProperty(k)) { tot[k] = _dc_(tot[k]); } }
  /* Se asigna DESPUES del ciclo de arriba: ese ciclo divide entre 100 y
     las reimpresiones son renglones, no centesimas. */
  tot.reimp = totReimp;
  tot.pctMaquila = tot.planta > 0 ? _r2_(tot.maquila / tot.planta * 100) : 0;
  tot.eventos = _r2_(tot.inst + tot.entregas + tot.rotul);
  /* % de merma = MERMA_MT2 / (CANTIDAD + MERMA_MT2): la merma es m2 ADICIONAL a lo
     entregado, asi que el material usado es la suma de las dos columnas. Sin MAQUILA. */
  tot.usado = _r2_(tot.ent + tot.mermaP);
  tot.mermaPct = tot.usado > 0 ? _r2_(tot.mermaP / tot.usado * 100) : 0;
  tot.mt2Hora = tot.horas > 0 ? _r2_(tot.propios / tot.horas) : null;

  /* Tipo de impresion: MT2 por proceso (comparativo para la dona). */
  var pp = {}, totPp = 0;
  /* Acabados: por NUMERO DE REGISTROS (un acabado cuenta una vez por renglon,
     aunque aparezca en dos de las tres columnas). */
  var ac = {};
  for (var q = 0; q < filas.length; q++) {
    var fr = filas[q];
    if (fr.unidad === 'MT2' && fr.proceso) {
      var cq = _cc_(fr.cant);
      pp[fr.proceso] = (pp[fr.proceso] || 0) + cq; totPp += cq;
    }
    var vistos = {}, lst = [fr.ac1, fr.ac2, fr.ac3];
    for (var w = 0; w < lst.length; w++) {
      if (lst[w] && !vistos[lst[w]]) { vistos[lst[w]] = true; ac[lst[w]] = (ac[lst[w]] || 0) + 1; }
    }
  }
  var porProceso = [], acabados = [];
  for (var nm in pp) {
    if (pp.hasOwnProperty(nm)) {
      porProceso.push({ nombre: nm, mt2: _dc_(pp[nm]), pct: totPp > 0 ? _r2_(pp[nm] / totPp * 100) : 0 });
    }
  }
  porProceso.sort(function (a, b) { return b.mt2 - a.mt2; });
  for (var an in ac) { if (ac.hasOwnProperty(an)) { acabados.push({ nombre: an, n: ac[an] }); } }
  acabados.sort(function (a, b) { return b.n - a.n; });

  /* Vista MENSUAL (Direccion): mismas reglas que la semanal, agrupando por mes de la fecha. */
  var porMes = {};
  for (var im = 0; im < filas.length; im++) {
    var fm = filas[im];
    if (!fm.fecha || fm.unidad !== 'MT2') { continue; }
    var mkm = fm.fecha.slice(0, 7), am = porMes[mkm] || (porMes[mkm] = { propios: 0, maquila: 0 });
    var cm2 = _cc_(fm.cant);
    if (fm.origen === 'MAQUILA') { am.maquila += cm2; }
    else if (_esImpresion_(fm.proceso)) { am.propios += cm2; }
  }
  var mesesCols = _claves_(porMes, false), serieMes = [];
  for (var jm = 0; jm < mesesCols.length; jm++) {
    var xm = porMes[mesesCols[jm]];
    serieMes.push({ k: mesesCols[jm], propios: _dc_(xm.propios), maquila: _dc_(xm.maquila), planta: _dc_(xm.propios + xm.maquila) });
  }

  return {
    semanas: semanas,
    serie: serie,
    mesesCols: mesesCols,
    serieMes: serieMes,
    porMaquinaMes: _matrizMes_(filas, 'maquina', mesesCols),
    porMaterialMes: _matrizMes_(filas, 'material', mesesCols),
    total: tot,
    porMaquina: _matriz_(filas, 'maquina', semanas),
    porMaterial: _matriz_(filas, 'material', semanas),
    porOperador: _matriz_(filas, 'operador', semanas),
    porProceso: porProceso,
    acabados: acabados,
    alertas: _alertas_(filas)
  };
}

/* Negociaciones del ERP (kanban): etapas, perdidas por motivo y por responsable, con los filtros generales de fecha. */
function _negocios_(q) {
  try { return ERP.resumenNegociaciones(q); } catch (e) { return null; }
}

/* ===================== COSTOS OPERATIVOS DE BASE (por renglon de produccion) ===================== */
/* Las columnas MANO DE OBRA, HORAS EXTRAS, OTROS COSTOS e INSTALACIÓN de BASE son los MISMOS importes que VENTAS (renglon con
   renglon, por ID): aqui se ven por MAQUINA para saber donde se gasta, y NO se suman a los costos que salen de VENTAS (seria
   contarlos dos veces). FACTURA es el folio que tiene ese renglon. Dinero en centavos enteros. */
function _costosOp_(filas) {
  var t = { mo: 0, he: 0, otros: 0, inst: 0, m2: 0, conFactura: 0, m2Factura: 0 }, por = {};
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    var mo = _cc_(f.cMO), he = _cc_(f.cHE), ot = _cc_(f.cOtros), ins = _cc_(f.cInst);
    var propio = (f.unidad === 'MT2' && _esImpresion_(f.proceso) && f.origen !== 'MAQUILA') ? _cc_(f.cant) : 0;
    var n = f.maquina || '(SIN MAQUINA)';
    var a = por[n] || (por[n] = { maquina: n, mo: 0, he: 0, otros: 0, inst: 0, m2: 0, facturas: 0 });
    a.mo += mo; a.he += he; a.otros += ot; a.inst += ins; a.m2 += propio;
    t.mo += mo; t.he += he; t.otros += ot; t.inst += ins; t.m2 += propio;
    if (f.factura) { a.facturas++; t.conFactura++; t.m2Factura += propio; }
  }
  var lista = [];
  for (var k in por) {
    if (!por.hasOwnProperty(k)) { continue; }
    var x = por[k], tot = x.mo + x.he + x.otros + x.inst;
    lista.push({ maquina: x.maquina, mo: _dc_(x.mo), he: _dc_(x.he), otros: _dc_(x.otros), inst: _dc_(x.inst), total: _dc_(tot),
                 m2: _dc_(x.m2), costoM2: x.m2 > 0 ? _r2_(tot / x.m2) : null, facturas: x.facturas });
  }
  lista.sort(function (p, q) { return q.total - p.total; });
  var total = t.mo + t.he + t.otros + t.inst;
  return {
    total: { mo: _dc_(t.mo), he: _dc_(t.he), otros: _dc_(t.otros), inst: _dc_(t.inst), total: _dc_(total), m2: _dc_(t.m2),
             costoM2: t.m2 > 0 ? _r2_(total / t.m2) : null, conFactura: t.conFactura, renglones: filas.length,
             pctM2Factura: t.m2 > 0 ? _r2_(t.m2Factura / t.m2 * 100) : null },
    porMaquina: lista
  };
}

/* ===================== COSTOS DE PRODUCCION =====================
/* Los costos viven en VENTAS (por proyecto). En PRODUCCION se reparten por
   FECHA DE PRODUCCION; si esa fecha falta o esta a mas de 90 dias de la de
   venta (error de captura), se usa la de venta. Aplican TODOS los filtros
   generales (semana, mes, año, rango, maquina, material, vendedor, cliente)
   salvo Operador y los sub-filtros de tarjeta: el costo es del proyecto, no de
   un renglon de trabajo. Dinero en centavos enteros.

   Definiciones (columnas de la hoja VENTAS):
   - COSTO DE PRODUCCION = Q (COSTO_MATERIAL) + S a X (MAQUILA, INSTALACION,
     MANO_OBRA, HORAS_EXTRAS, OTROS, CARGA_ADMIN). NO incluye R (COSTO_MERMA),
     que se muestra aparte.
   - % MERMA = 1 - N / O  (M2_PROYECTO entre M2_REALES), igual que en la hoja. */

/* Por ahora NINGUN costo del tablero suma la CARGA ADMINISTRATIVA. Para volver a
   incluirla basta con poner true aqui (tablas, graficas y tarjetas lo siguen). */
var INCLUIR_CARGA = false;

var COSTOS_CAMPOS = [
  ['mat', 'cMat'], ['merma', 'cMerma'], ['maq', 'maq'], ['inst', 'inst'],
  ['mo', 'mo'], ['hext', 'hext'], ['otros', 'otros'], ['carga', 'carga']
];

function _fechaProdEf_(r) {
  if (r.fprod && (!r.fecha || _diasEntre_(r.fecha, r.fprod) <= 90)) { return r.fprod; }
  return r.fecha;
}

function _mt2Planta_(f) {
  if (f.unidad !== 'MT2') { return 0; }
  return (_esImpresion_(f.proceso) || f.origen === 'MAQUILA') ? _cc_(f.cant) : 0;
}

/* Costo de produccion de un renglon, en centavos (sin la merma). */
function _costoProdCC_(r) {
  return _cc_(r.cMat) + _cc_(r.maq) + _cc_(r.inst) + _cc_(r.mo) + _cc_(r.hext) +
         _cc_(r.otros) + (INCLUIR_CARGA ? _cc_(r.carga) : 0);
}

function _mermaPct_(m2p, m2r) { return m2r > 0 ? _r2_((1 - m2p / m2r) * 100) : null; }

function _cerosCosto_() {
  return { mat: 0, merma: 0, maq: 0, inst: 0, mo: 0, hext: 0, otros: 0, carga: 0,
           total: 0, mt2: 0, cp: 0, m2p: 0, m2r: 0 };
}

function _filaCosto_(k, etiqueta, a) {
  var o = { k: k, etiqueta: etiqueta };
  for (var i = 0; i < COSTOS_CAMPOS.length; i++) { o[COSTOS_CAMPOS[i][0]] = _dc_(a[COSTOS_CAMPOS[i][0]]); }
  o.total = _dc_(a.total);
  if (!INCLUIR_CARGA) { o.carga = 0; }   /* la carga administrativa no se muestra ni en pantallas viejas */
  o.costoProd = _dc_(a.cp);
  o.m2p = _dc_(a.m2p);
  o.m2r = _dc_(a.m2r);
  o.mermaPct = _mermaPct_(a.m2p, a.m2r);
  o.mt2 = _dc_(a.mt2);
  o.costoMt2 = a.mt2 > 0 ? _r2_(o.total / o.mt2) : null;
  return o;
}

/* Top N por costo de produccion de un campo (cliente, material, maquina). */
function _topCosto_(mapa, n) {
  var arr = [];
  for (var k in mapa) {
    if (!mapa.hasOwnProperty(k)) { continue; }
    var a = mapa[k];
    arr.push({ nombre: k, costo: _dc_(a.cp), merma: _dc_(a.merma), mermaPct: _mermaPct_(a.m2p, a.m2r) });
  }
  arr.sort(function (x, y) { return y.costo - x.costo; });
  return arr.slice(0, n);
}

/* Pone en cada maquina el % de merma de BASE (mmq, en centesimas). */
function _mermaMaq_(lista, mmq) {
  for (var i = 0; i < lista.length; i++) {
    var m = mmq[lista[i].nombre], usado = m ? m.ent + m.merma : 0;
    lista[i].mermaPct = usado > 0 ? _r2_(m.merma / usado * 100) : null;
    lista[i].mermaM2 = m ? _dc_(m.merma) : 0;
    lista[i].usadoM2 = _dc_(usado);
  }
  return lista;
}

function _costosProd_(q, prod) {
  var filas = _leerVentas_();
  var sem = {}, mes = {}, tot = _cerosCosto_(), semEt = {};
  var mCli = {}, mMat = {}, mMaq = {}, peds = {}, clis = {}, mermaCosto = 0, pj = {};
  function esMaq(m) { return /maquila/i.test(String(m || '')); }
  function suma(a, c, cp, m2p, m2r) {
    for (var i = 0; i < COSTOS_CAMPOS.length; i++) { a[COSTOS_CAMPOS[i][0]] += c[i]; }
    /* La carga administrativa solo entra al total si INCLUIR_CARGA es true. */
    var t = 0; for (var k = 0; k < c.length; k++) { if (INCLUIR_CARGA || COSTOS_CAMPOS[k][0] !== 'carga') { t += c[k]; } }
    a.total += t; a.cp += cp; a.m2p += m2p; a.m2r += m2r;
  }
  function rank(mapa, nombre, cp, cmerma, m2p, m2r) {
    var a = mapa[nombre] || (mapa[nombre] = { cp: 0, merma: 0, m2p: 0, m2r: 0 });
    a.cp += cp; a.merma += cmerma; a.m2p += m2p; a.m2r += m2r;
  }
  for (var i = 0; i < filas.length; i++) {
    var r = filas[i];
    var fe = _fechaProdEf_(r);
    if (!fe) { continue; }
    var lunes = _semanaDe_(fe), mk = fe.slice(0, 7);
    if (!_en_(q.sem, lunes) || !_en_(q.mes, mk) || !_en_(q.anio, fe.slice(0, 4))) { continue; }
    if (!_enRango_(q, fe)) { continue; }
    if (!_en_(q.maq, r.maquina) || !_en_(q.mat, r.material)) { continue; }
    if (!_en_(q.ven, r.vendedor) || !_en_(q.cli, r.cliente)) { continue; }
    var c = [];
    for (var k = 0; k < COSTOS_CAMPOS.length; k++) { c.push(_cc_(r[COSTOS_CAMPOS[k][1]])); }
    var cp = _costoProdCC_(r), cm = _cc_(r.cMerma), m2p = _cc_(r.m2p), m2r = _cc_(r.m2r);
    if (!sem[lunes]) { sem[lunes] = _cerosCosto_(); semEt[lunes] = _etiquetaSemana_(lunes, []); }
    if (!mes[mk]) { mes[mk] = _cerosCosto_(); }
    suma(sem[lunes], c, cp, m2p, m2r); suma(mes[mk], c, cp, m2p, m2r); suma(tot, c, cp, m2p, m2r);
    rank(mCli, r.cliente || '(SIN DATO)', cp, cm, m2p, m2r);
    rank(mMat, r.material || '(SIN DATO)', cp, cm, m2p, m2r);
    /* Costo por maquina: SIN el costo de maquila y sin los renglones cuyo MATERIAL es maquila. */
    if (!esMaq(r.material)) { rank(mMaq, r.maquina || '(SIN DATO)', cp - _cc_(r.maq), cm, m2p, m2r); }
    peds[_clavePed_(r)] = true;
    var kp = _clavePed_(r);
    if (!pj[kp]) { pj[kp] = { nombre: r.proyecto || kp, cliente: r.cliente || '', cp: 0 }; }
    pj[kp].cp += cp;
    if (r.cliente) { clis[r.cliente] = true; }
    mermaCosto += cm;
  }
  /* MT2 de planta del mismo periodo, de los renglones de produccion que pasan
     los filtros generales: permite el costo por MT2 en la misma tabla. */
  for (var p = 0; p < prod.length; p++) {
    var m2 = _mt2Planta_(prod[p]);
    if (!m2) { continue; }
    if (sem[prod[p].semIni]) { sem[prod[p].semIni].mt2 += m2; }
    var pm = prod[p].fecha.slice(0, 7);
    if (mes[pm]) { mes[pm].mt2 += m2; }
    tot.mt2 += m2;
  }
  /* Merma por maquina, de BASE: solo la MAQUINA que indica el renglon, sin los renglones cuyo
     MATERIAL es maquila. MERMA_MT2 es m2 ADICIONAL: % = merma / (CANTIDAD + merma). */
  var mmq = {};
  for (var pm2 = 0; pm2 < prod.length; pm2++) {
    var fb = prod[pm2];
    if (esMaq(fb.material)) { continue; }
    var nmq = fb.maquina || '(SIN DATO)';
    var am = mmq[nmq] || (mmq[nmq] = { ent: 0, merma: 0 });
    if (fb.unidad === 'MT2') { am.ent += _cc_(fb.cant); }
    am.merma += _cc_(fb.merma);
  }
  var semanal = [], mensual = [];
  var ks = _claves_(sem, false), km = _claves_(mes, false);
  for (var a = 0; a < ks.length; a++) { semanal.push(_filaCosto_(ks[a], semEt[ks[a]], sem[ks[a]])); }
  for (var b = 0; b < km.length; b++) { mensual.push(_filaCosto_(km[b], km[b], mes[km[b]])); }
  function n(o) { var x = 0; for (var q2 in o) { if (o.hasOwnProperty(q2)) { x++; } } return x; }
  var nPed = n(peds);
  /* Proyecto (pedido) mas caro y mas barato por costo de produccion. El mas barato
     se busca entre los que SI tienen costo: uno en cero es un dato faltante. */
  var masCaro = null, masBarato = null;
  for (var kj in pj) {
    if (!pj.hasOwnProperty(kj)) { continue; }
    var pr = pj[kj];
    if (pr.cp <= 0) { continue; }
    if (!masCaro || pr.cp > masCaro.cp) { masCaro = pr; }
    if (!masBarato || pr.cp < masBarato.cp) { masBarato = pr; }
  }
  function infoPj(x) { return x ? { nombre: x.nombre, cliente: x.cliente, costo: _dc_(x.cp) } : null; }
  var kpi = {
    masCaro: infoPj(masCaro), masBarato: infoPj(masBarato),
    costoProd: _dc_(tot.cp), costoMerma: _dc_(mermaCosto), m2p: _dc_(tot.m2p), m2r: _dc_(tot.m2r),
    mermaPct: _mermaPct_(tot.m2p, tot.m2r), proyectos: nPed, clientes: n(clis),
    costoPorProyecto: nPed > 0 ? _r2_(_dc_(tot.cp) / nPed) : null
  };
  return {
    semanal: semanal, mensual: mensual, total: _filaCosto_('TOTAL', 'TOTAL', tot), kpi: kpi,
    porCliente: _topCosto_(mCli, 10), porMaterial: _topCosto_(mMat, 10), porMaquina: _mermaMaq_(_topCosto_(mMaq, 10), mmq),
    inclCarga: INCLUIR_CARGA
  };
}

/* ===================== API PUBLICA ===================== */

function cargarTablero(filtros, sub, clave) {
  var ses = _ses_(clave);
  _exigeTablero_(ses);
  _exigeRol_(ses, ['LECTOR', 'SOCIO', 'CAPTURA', 'MASTER']);
  var t0 = new Date().getTime();
  var q = _fq_(filtros, ses);
  var base = _filtraProd_(_leerBase_(), q);
  var subs = _subs_(sub);
  /* Las tarjetas (KPI) se calculan SIN el sub-filtro: son el menu desde el que
     se activa. Todo lo demas de la seccion si lo respeta. */
  var filas = subs.length ? _aplicaSub_(base, subs) : base;
  var res = _agregaTablero_(filas);
  return {
    sello: JG_SELLO,
    ses: ses,
    semanas: res.semanas,
    serie: res.serie,
    mesesCols: res.mesesCols,
    serieMes: res.serieMes,
    usoMaq: _usoMaquinas_(filas, q, _leerBase_()),
    porMaquinaMes: res.porMaquinaMes,
    porMaterialMes: res.porMaterialMes,
    total: res.total,
    kpi: subs.length ? _agregaTablero_(base).total : res.total,
    subs: subs,
    porMaquina: res.porMaquina,
    porMaterial: res.porMaterial,
    porOperador: res.porOperador,
    porProceso: res.porProceso,
    acabados: res.acabados,
    alertas: res.alertas,
    costos: ses.venta ? _costosProd_(q, base) : null,
    costosOp: ses.venta ? _costosOp_(filas) : null,
    negocios: ses.venta ? _negocios_(q) : null,
    ms: new Date().getTime() - t0
  };
}


function cargarCatalogos(clave) {
  var ses = _ses_(clave, true);
  _exigeRol_(ses, ['CAPTURA', 'MASTER']);
  _exigeNivel_(ses, 'dashboard', 2);
  return _leerCatalogos_();
}

function _sinCostosFila_(f) {
  var o = {};
  for (var k in f) { if (f.hasOwnProperty(k) && k !== 'cMO' && k !== 'cHE' && k !== 'cOtros' && k !== 'cInst' && k !== 'factura') { o[k] = f[k]; } }
  return o;
}

function detalleSemana(semana, filtros, sub, clave) {
  var ses = _ses_(clave);
  _exigeTablero_(ses);
  _exigeRol_(ses, ['LECTOR', 'SOCIO', 'CAPTURA', 'MASTER']);
  var s = String(semana || '');
  var q = _fq_(filtros, ses);
  q.sem = [];   /* la semana ya viene explicita */
  var filas = _filtraProd_(_leerBase_(), q);
  var subs = _subs_(sub);
  if (subs.length) { filas = _aplicaSub_(filas, subs); }
  var out = [], caps = _leerCapacidades_(), turno = _horasTurno_();
  for (var i = 0; i < filas.length; i++) {
    if (filas[i].semana === s) {
      filas[i].uso = _usoFila_(filas[i], caps, turno);
      if (!ses.venta) { filas[i] = _sinCostosFila_(filas[i]); }   /* costos y factura solo para quien ve venta */
      out.push(filas[i]);
    }
  }
  out.sort(function (a, b) {
    if (a.maquina !== b.maquina) { return a.maquina < b.maquina ? -1 : 1; }
    return b.cant - a.cant;
  });
  return { semana: s, filas: out };
}

/* ===================== ESCRITURA ===================== */

function _texto_(v, max) {
  var s = String(v === null || v === undefined ? '' : v).trim();
  if (s.length > max) { s = s.slice(0, max); }
  return s;
}

function _enCatalogo_(cats, llave, valor, obligatorio) {
  var lista = cats[llave] || [];
  if (!valor) {
    if (obligatorio) { throw new Error('Falta ' + llave + '.'); }
    return '';
  }
  for (var i = 0; i < lista.length; i++) {
    if (String(lista[i]).trim().toUpperCase() === valor.toUpperCase()) {
      return String(lista[i]).trim();
    }
  }
  throw new Error(llave + ' "' + valor + '" no esta en CATALOGOS. Darlo de alta primero.');
}

function _aDate_(iso) {
  /* Texto yyyy-MM-dd a Date local. new Date(texto) lo interpreta como UTC
     y la fecha se recorre un dia. */
  return new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)));
}

function _semanaDe_(iso) {
  /* Lunes de la semana de la fecha dada, como texto yyyy-MM-dd.
     Se construye con numeros, nunca con new Date(texto): el parseo de
     texto asume UTC y recorre la fecha un dia. */
  var p = String(iso).split('-');
  var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
  if (!y || !m || !d) { throw new Error('Fecha invalida.'); }
  var f = new Date(y, m - 1, d);
  var dow = f.getDay();
  var atras = (dow === 0) ? 6 : (dow - 1);
  f.setDate(f.getDate() - atras);
  return Utilities.formatDate(f, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function _etiquetaSemana_(lunesIso, existentes) {
  /* Si ya hay renglones de esa semana, se reusa su etiqueta exacta.
     Inventar una segunda etiqueta para la misma semana parte el tablero. */
  for (var i = 0; i < existentes.length; i++) {
    if (existentes[i].semIni === lunesIso && existentes[i].semana) { return existentes[i].semana; }
  }
  var p = lunesIso.split('-');
  var f = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  var fin = new Date(f.getTime());
  fin.setDate(fin.getDate() + 6);   /* semana de LUNES a DOMINGO */
  var tz = Session.getScriptTimeZone();
  return 'SEM ' + Utilities.formatDate(f, tz, 'dd/MM') + '-' +
    Utilities.formatDate(fin, tz, 'dd/MM/yy');
}

function guardarTrabajo(d, clave) {
  var ses = _ses_(clave, true);
  _exigeRol_(ses, ['CAPTURA', 'MASTER']);
  _exigeNivel_(ses, 'dashboard', 2);
  return _guardarTrabajoCore_(d, ses);
}

/* Escribe un renglon en BASE. Lo usan la captura del Dashboard y el ERP (que valida su propio permiso). */
function _guardarTrabajoCore_(d, ses) {
  if (!d) { throw new Error('No llego nada que guardar.'); }

  var cats = _leerCatalogos_();
  var fecha    = _texto_(d.fecha, 10);
  /* Los nombres de catalogo pueden ser largos (materiales de mas de 80
     caracteres): recortarlos aqui impedia que empataran con CATALOGOS. */
  var maquina  = _enCatalogo_(cats, 'MAQUINA',  _texto_(d.maquina, 80),  true);
  var proceso  = _enCatalogo_(cats, 'PROCESO',  _texto_(d.proceso, 80),  true);
  var material = _enCatalogo_(cats, 'MATERIAL', _texto_(d.material, 150), true);
  var unidad   = _enCatalogo_(cats, 'UNIDAD',   _texto_(d.unidad, 12),   true);
  var origen   = _enCatalogo_(cats, 'ORIGEN',   _texto_(d.origen, 12),   true);
  var paro     = _enCatalogo_(cats, 'MOTIVO_PARO', _texto_(d.paro, 40),  false);
  var turno    = _enCatalogo_(cats, 'TURNO',       _texto_(d.turno, 20),    false);
  var operador = _enCatalogo_(cats, 'OPERADOR',    _texto_(d.operador, 60), false);
  var reimp    = _enCatalogo_(cats, 'REIMPRESION', _texto_(d.reimp, 2),     false);
  var cant     = _num_(d.cant);
  var horas    = _num_(d.horas);
  var merma    = _num_(d.merma);
  var cliente  = _texto_(d.cliente, 120);
  var nota     = _texto_(d.nota, 500);
  var orden    = _texto_(d.orden, 30);
  /* Hasta tres acabados, del catalogo ACABADO; un acabado no se repite. */
  var acab = [
    _enCatalogo_(cats, 'ACABADO', _texto_(d.acabado1, 40), false),
    _enCatalogo_(cats, 'ACABADO', _texto_(d.acabado2, 40), false),
    _enCatalogo_(cats, 'ACABADO', _texto_(d.acabado3, 40), false)
  ];
  for (var ai = 0; ai < 3; ai++) {
    for (var aj = ai + 1; aj < 3; aj++) {
      if (acab[ai] && acab[ai] === acab[aj]) { throw new Error('El acabado "' + acab[ai] + '" esta repetido.'); }
    }
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error('La fecha es obligatoria y va en formato yyyy-mm-dd.');
  }
  if (cant <= 0)  { throw new Error('La cantidad tiene que ser mayor que cero.'); }
  if (horas < 0 || merma < 0) { throw new Error('Horas y merma no pueden ser negativas.'); }
  if (unidad === 'MT2' && merma > cant) {
    throw new Error('La merma no puede ser mayor que lo producido.');
  }
  if (reimp === 'SI' && !nota) {
    throw new Error('Una reimpresion necesita una nota que explique el motivo.');
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('El sistema esta ocupado guardando otro trabajo.\n' +
      'Intenta de nuevo en unos segundos.');
  }
  try {
    var h = _hoja_(CFG.HOJA_BASE);
    var filas = _leerBase_();
    var lunes = _semanaDe_(fecha);
    var etiqueta = _etiquetaSemana_(lunes, filas);
    var maxId = 0;
    for (var i = 0; i < filas.length; i++) { if (filas[i].id > maxId) { maxId = filas[i].id; } }

    var reng = new Array(COL_N);
    reng[COL.ID - 1] = maxId + 1;
    reng[COL.FECHA - 1] = fecha;
    reng[COL.SEM_INICIO - 1] = lunes;
    reng[COL.SEMANA - 1] = etiqueta;
    reng[COL.MAQUINA - 1] = maquina;
    reng[COL.PROCESO - 1] = proceso;
    reng[COL.MATERIAL - 1] = material;
    reng[COL.UNIDAD - 1] = unidad;
    reng[COL.CANTIDAD - 1] = cant;
    reng[COL.ORIGEN - 1] = origen;
    reng[COL.CLIENTE_OT - 1] = cliente;
    reng[COL.HORAS_MAQ - 1] = horas > 0 ? horas : '';
    reng[COL.MERMA_MT2 - 1] = merma > 0 ? merma : '';
    reng[COL.MOTIVO_PARO - 1] = paro;
    reng[COL.NOTA - 1] = nota;
    reng[COL.CELDA_ORIGEN - 1] = 'CAPTURA EN APP';
    reng[COL.OBS_MIGRACION - 1] = '';
    reng[COL.ORDEN - 1] = orden;
    reng[COL.ACABADOS_1 - 1] = acab[0];
    reng[COL.ACABADOS_2 - 1] = acab[1];
    reng[COL.ACABADOS_3 - 1] = acab[2];
    reng[COL.TURNO - 1] = turno;
    reng[COL.OPERADOR - 1] = operador;
    reng[COL.REIMPRESION - 1] = reimp;

    /* Una sola escritura por renglon, no una por celda. */
    h.getRange(h.getLastRow() + 1, 1, 1, COL_N).setValues([reng]);
    /* Formato explicito: la fecha entra como texto y hay que volverla fecha. */
    var nueva = h.getLastRow();
    h.getRange(nueva, COL.FECHA, 1, 2).setValues([[_aDate_(fecha), _aDate_(lunes)]]);
    h.getRange(nueva, COL.FECHA, 1, 2).setNumberFormat('dd/mm/yyyy');
    /* %_USO_MAQ: formula viva contra CAPACIDAD_MAQUINAS */
    try { h.getRange(nueva, COL.USO_MAQ).setFormula(_formulaUsoMaq_(nueva)); h.getRange(nueva, COL.USO_MAQ).setNumberFormat('0.0%'); } catch (e) { /* la columna aun no existe: corre Instalar */ }

    CacheService.getScriptCache().removeAll(['base_v' + JG_SELLO.esquema + '_' + (nueva - 1)]);
    _bitacora_(ses.correo, 'ALTA_TRABAJO',
      'id=' + (maxId + 1) + ' fila=' + nueva + ' ' + maquina + '/' + proceso + '/' + material +
      ' ' + cant + ' ' + unidad + ' semana=' + etiqueta +
      (turno ? ' turno=' + turno : '') + (operador ? ' operador=' + operador : '') +
      (reimp === 'SI' ? ' REIMPRESION' : ''));
    return { ok: true, id: maxId + 1, fila: nueva, semana: etiqueta };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== VENTAS (esquema 3) ===================== */
/* Todo lo de venta se resuelve EN EL SERVIDOR: el rol y el permiso de venta
   se calculan aqui, no en el HTML. Dinero en CENTAVOS enteros, igual que los
   MT2: el total no depende del orden de suma. */

function _exigeVenta_(ses, escribe) {
  var sinEscritura = escribe && ses.rol !== 'CAPTURA' && ses.rol !== 'MASTER';
  if (!ses.venta || sinEscritura) {
    _bitacora_(ses.correo, 'ACCESO_NEGADO', 'ventas escribe=' + !!escribe + ' rol=' + ses.rol);
    throw new Error('Sin autorizacion para esta accion.');
  }
}

function _leerVentas_() {
  var cache = CacheService.getScriptCache();
  var h = _hoja_(CFG.HOJA_VENTAS);
  var ultima = h.getLastRow();
  var clave = 'ventas_v' + JG_SELLO.esquema + '_' + ultima;
  var guardado = cache.get(clave);
  if (guardado) {
    try { return JSON.parse(guardado); } catch (e) { /* se relee */ }
  }
  if (ultima < 2) { return []; }
  if (ultima - 1 > CFG.TOPE_FILAS) {
    throw new Error('La hoja VENTAS supera ' + CFG.TOPE_FILAS +
      ' renglones. Hay que archivar por ano.');
  }
  /* VENTAS cambio de forma en el esquema 5 (se quito MODULO): con el codigo
     nuevo y la hoja vieja, todas las columnas se leerian corridas SIN avisar.
     Por eso se comprueban los encabezados antes de leer. */
  var encab = h.getRange(1, 1, 1, Math.min(CV_N, h.getMaxColumns())).getValues()[0];
  for (var e = 0; e < ENCABEZADOS_VENTAS.length; e++) {
    if (String(encab[e] || '').trim().toUpperCase() !== ENCABEZADOS_VENTAS[e]) {
      throw new Error('La hoja VENTAS todavia no tiene el esquema ' + JG_SELLO.esquema +
        ' (columna ' + (e + 1) + ' deberia ser ' + ENCABEZADOS_VENTAS[e] + '). ' +
        'Corre Produccion > Instalar / verificar hojas y vuelve a abrir el tablero.');
    }
  }
  var vals = h.getRange(2, 1, ultima - 1, Math.min(CV_N, h.getMaxColumns())).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    if (!r[CV.FECHA_VENTA - 1] && !r[CV.CLIENTE - 1] && !r[CV.VENTA - 1]) { continue; }
    out.push({
      fila:     i + 2,
      id:       _num_(r[CV.ID - 1]),
      fecha:    _fecha_(r[CV.FECHA_VENTA - 1]),
      semIni:   _fecha_(r[CV.SEM_INICIO - 1]),
      semana:   String(r[CV.SEMANA - 1] || ''),
      fprod:    _fecha_(r[CV.FECHA_PROD - 1]),
      odc:      String(r[CV.ODC - 1] || ''),
      odp:      String(r[CV.ODP - 1] || ''),
      cliente:  String(r[CV.CLIENTE - 1] || ''),
      tipo:     String(r[CV.TIPO_PROYECTO - 1] || ''),
      proyecto: String(r[CV.PROYECTO - 1] || ''),
      maquina:  String(r[CV.MAQUINA - 1] || ''),
      material: String(r[CV.MATERIAL - 1] || ''),
      m2p:      _num_(r[CV.M2_PROYECTO - 1]),
      m2r:      _num_(r[CV.M2_REALES - 1]),
      venta:    _num_(r[CV.VENTA - 1]),
      cMat:     _num_(r[CV.COSTO_MATERIAL - 1]),
      cMerma:   _num_(r[CV.COSTO_MERMA - 1]),
      maq:      _num_(r[CV.MAQUILA - 1]),
      inst:     _num_(r[CV.INSTALACION - 1]),
      mo:       _num_(r[CV.MANO_OBRA - 1]),
      hext:     _num_(r[CV.HORAS_EXTRAS - 1]),
      otros:    _num_(r[CV.OTROS - 1]),
      carga:    _num_(r[CV.CARGA_ADMIN - 1]),
      factura:  String(r[CV.FACTURA - 1] || ''),
      fFactura: _fecha_(r[CV.FECHA_FACTURA - 1]),
      metodo:   String(r[CV.METODO_PAGO - 1] || ''),
      cobro:    String(r[CV.ESTATUS_COBRO - 1] || ''),
      estatus:  String(r[CV.ESTATUS_MONTO - 1] || ''),
      obs:      String(r[CV.OBS_MIGRACION - 1] || ''),
      vendedor: String(r[CV.VENDEDOR - 1] || '').trim()
    });
  }
  /* cache.put tiene tope de 100 KB por entrada: si no cabe, se relee. */
  try { cache.put(clave, JSON.stringify(out), CFG.CACHE_SEG); } catch (e) {}
  return out;
}

function _limpiaCacheVentas_() {
  var h = _hoja_(CFG.HOJA_VENTAS);
  CacheService.getScriptCache().removeAll([
    'ventas_v' + JG_SELLO.esquema + '_' + h.getLastRow(),
    'ventas_v' + JG_SELLO.esquema + '_' + (h.getLastRow() - 1)
  ]);
}

function _leerTarifas_() {
  var cache = CacheService.getScriptCache();
  var g = cache.get('tarifas_v' + JG_SELLO.esquema);
  if (g) { try { return JSON.parse(g); } catch (e) { /* se relee */ } }
  var h = _hoja_(CFG.HOJA_TARIFAS);
  var ultima = h.getLastRow();
  var out = { mat: {}, nombres: [], carga: 0 };
  if (ultima >= 2) {
    var vals = h.getRange(2, 1, ultima - 1, 5).getValues();
    for (var i = 0; i < vals.length; i++) {
      var m = String(vals[i][0] || '').trim();
      if (m) {
        out.mat[m.toUpperCase()] = { nombre: m, c: _num_(vals[i][1]) };
        out.nombres.push(m);
      }
      if (String(vals[i][3] || '').trim() === 'CARGA_M2') { out.carga = _num_(vals[i][4]); }
    }
  }
  try { cache.put('tarifas_v' + JG_SELLO.esquema, JSON.stringify(out), CACHE_CATALOGOS_SEG); } catch (e) {}
  return out;
}

/* ===================== CAPACIDAD DE MAQUINAS Y % DE USO ===================== */
/* % DE USO = lo que produjo la maquina / lo que PODIA producir.
   Lo que podia producir = capacidad por hora x HORAS_TURNO (11: de 8 am a 7 pm) x dias habiles
   (lunes a viernes) del periodo. Produccion = CANTIDAD + MERMA_MT2 (la merma tambien uso la maquina).
   La hoja CAPACIDAD_MAQUINAS (MAQUINA, CAPACIDAD_HORA, UNIDAD) se edita sin tocar codigo; UNIDAD = M2
   (renglones en MT2) o PZS (renglones en PIEZA). A la derecha (E:F) viven los parametros del turno.
   Los valores de abajo solo siembran la hoja la primera vez. No se descuentan festivos. */
var ENCABEZADOS_CAPACIDAD = ['MAQUINA', 'CAPACIDAD_HORA', 'UNIDAD'];
var CAPACIDADES_INICIALES = [
  ['GF_Chona', 38, 'M2'], ['GF_Juana', 38, 'M2'], ['UV_La Mary', 25, 'M2'], ['HD_Mimaki', 18, 'M2'],
  ['ROUTER CNC', 6, 'M2'], ['LAMINADORA', 20, 'M2'], ['CAMAPLANA', 30, 'M2'],
  ['SERIGRAFIA_UV', 3200, 'PZS'], ['PLOTTER DE CORTE', 18, 'M2']
];
var HORAS_TURNO_INICIAL = 11;   /* 8:00 a 19:00 */

function _hojaCapacidad_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var h = ss.getSheetByName(CFG.HOJA_CAPACIDAD);
  if (!h) {
    h = ss.insertSheet(CFG.HOJA_CAPACIDAD);
    var filas = [ENCABEZADOS_CAPACIDAD].concat(CAPACIDADES_INICIALES);
    h.getRange(1, 1, filas.length, 3).setValues(filas);
    try { h.setFrozenRows(1); h.getRange(1, 1, 1, 3).setFontWeight('bold'); } catch (e) { /* cosmetico */ }
  }
  /* parametros del turno (hojas creadas antes de la v1.10 no los traen) */
  var p = h.getRange(1, 5, 3, 2).getValues();
  if (!p[0][0]) {
    h.getRange(1, 5, 3, 2).setValues([['PARAMETRO', 'VALOR'], ['HORAS_TURNO', HORAS_TURNO_INICIAL], ['DIAS_HABILES', 'LUN-VIE']]);
    try { h.getRange(1, 5, 1, 2).setFontWeight('bold'); } catch (e) { /* cosmetico */ }
  }
  return h;
}

/* Horas del turno diario (8 am a 7 pm = 11). Se cambia en CAPACIDAD_MAQUINAS!F2. */
function _horasTurno_() {
  var h = _hojaCapacidad_(), v = Number(h.getRange(2, 6).getValue());
  return (v > 0 && v <= 24) ? v : HORAS_TURNO_INICIAL;
}

/* { NOMBRE_EN_MAYUSCULAS: {nombre, cap, unidad} } */
function _leerCapacidades_() {
  var cache = CacheService.getScriptCache();
  var g = cache.get('capacidad_v' + JG_SELLO.esquema);
  if (g) { try { return JSON.parse(g); } catch (e) { /* se relee */ } }
  var h = _hojaCapacidad_(), ult = h.getLastRow(), out = {};
  if (ult >= 2) {
    var v = h.getRange(2, 1, ult - 1, 3).getValues();
    for (var i = 0; i < v.length; i++) {
      var nombre = String(v[i][0] || '').trim(), cap = Number(v[i][1]);
      if (!nombre || !(cap > 0) || !isFinite(cap)) { continue; }
      out[_clavePorNombre_(nombre)] = { nombre: nombre, cap: cap, unidad: /^P/i.test(String(v[i][2] || '').trim()) ? 'PZS' : 'M2' };
    }
  }
  try { cache.put('capacidad_v' + JG_SELLO.esquema, JSON.stringify(out), CACHE_CATALOGOS_SEG); } catch (e) {}
  return out;
}

/* Un renglon cuenta contra la capacidad solo si su unidad es la de la capacidad:
   M2 con MT2, PZS con PIEZA. Las laminas y los eventos no son comparables. */
function _unidadCompatible_(unidadFila, unidadCap) {
  return (unidadCap === 'M2' && unidadFila === 'MT2') || (unidadCap === 'PZS' && unidadFila === 'PIEZA');
}

/* NO APLICA no es una maquina: indica que el proceso no usa maquina. Sin maquina no hay capacidad. */
function _esSinMaquina_(nombre) {
  var k = _clavePorNombre_(nombre);
  return k === '' || k === '(SIN DATO)' || k === '(NO REPORTADA)' || k === 'NO APLICA';
}

/* % de uso de UN renglon: que parte de la capacidad de UN turno de esa maquina ocupa
   (CANTIDAD + MERMA_MT2) / (capacidad por hora x horas del turno). Puede pasar de 100 si el
   proyecto es mas grande que un turno. null si no es comparable. */
function _usoFila_(f, caps, turno) {
  var c = caps[_clavePorNombre_(f.maquina)];
  if (!c || _esSinMaquina_(f.maquina) || !_unidadCompatible_(f.unidad, c.unidad)) { return null; }
  return _r2_((f.cant + f.merma) / (c.cap * turno) * 100);
}

function _pad2n_(n) { return n < 10 ? '0' + n : '' + n; }
function _isoDe_(d) { return d.getFullYear() + '-' + _pad2n_(d.getMonth() + 1) + '-' + _pad2n_(d.getDate()); }

/* Dias habiles (lunes a viernes) que cuentan en cada mes, segun los filtros: solo dias ya
   transcurridos, dentro del rango Desde/Hasta y de las semanas, meses o años elegidos. Va de
   el primer dia con produccion al ultimo mes con produccion (los meses sin produccion cuentan: eso es no usar la maquina). */
function _calendarioUso_(filas, q, desdeGlobal) {
  var min = '', max = '';
  for (var i = 0; i < filas.length; i++) {
    var fe = filas[i].fecha;
    if (!fe) { continue; }
    if (!min || fe < min) { min = fe; }
    if (!max || fe > max) { max = fe; }
  }
  var out = { meses: [], dias: {}, total: 0 };
  if (!min) { return out; }
  var inicio = desdeGlobal && desdeGlobal < min ? desdeGlobal : min;   /* primer dia con produccion de TODA la hoja */
  q = q || {};
  var qAnio = q.anio || [], qMes = q.mes || [], qSem = q.sem || [];
  var hoy = _hoyIso_();
  var d = new Date(Number(min.slice(0, 4)), Number(min.slice(5, 7)) - 1, 1);
  var fin = new Date(Number(max.slice(0, 4)), Number(max.slice(5, 7)), 0);
  for (; d <= fin; d.setDate(d.getDate() + 1)) {
    var mk = d.getFullYear() + '-' + _pad2n_(d.getMonth() + 1);
    if (out.dias[mk] === undefined) { out.dias[mk] = 0; out.meses.push(mk); }
    var dow = d.getDay();
    if (dow === 0 || dow === 6) { continue; }
    var iso = _isoDe_(d);
    if (iso < inicio || iso > hoy) { continue; }   /* arranca en el primer dia con produccion */
    if (q.desde && iso < q.desde) { continue; }
    if (q.hasta && iso > q.hasta) { continue; }
    if (!_en_(qAnio, iso.slice(0, 4)) || !_en_(qMes, mk)) { continue; }
    if (qSem.length) {
      var l = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((dow + 6) % 7));
      if (qSem.indexOf(_isoDe_(l)) < 0) { continue; }
    }
    out.dias[mk]++; out.total++;
  }
  return out;
}

/* Tabla global por maquina y la misma por mes. Dinero y metros en centesimas enteras. */
function _usoMaquinas_(filas, q, todas) {
  var caps = _leerCapacidades_(), turno = _horasTurno_();
  /* el calendario arranca en el primer renglon CON maquina: una fecha suelta sin maquina no debe
     alargar el periodo (y bajar el % de todas) */
  var conMaq = [];
  for (var c0 = 0; c0 < filas.length; c0++) { if (!_esSinMaquina_(filas[c0].maquina || '(SIN DATO)')) { conMaq.push(filas[c0]); } }
  var minGlobal = '';
  var fuente = todas || filas;
  for (var c1 = 0; c1 < fuente.length; c1++) {
    if (fuente[c1].fecha && !_esSinMaquina_(fuente[c1].maquina || '(SIN DATO)') && (!minGlobal || fuente[c1].fecha < minGlobal)) { minGlobal = fuente[c1].fecha; }
  }
  var cal = _calendarioUso_(conMaq, q, minGlobal);
  var por = {}, sinMaquina = 0;
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i], nombre = f.maquina || '(SIN DATO)';
    if (_esSinMaquina_(nombre)) { sinMaquina++; continue; }
    var cap = caps[_clavePorNombre_(nombre)];
    var a = por[nombre] || (por[nombre] = { maquina: nombre, cap: cap ? cap.cap : null, unidad: cap ? cap.unidad : '',
                                              qty: 0, horas: 0, ren: 0, renH: 0, otras: 0, mes: {} });
    if (!cap || !_unidadCompatible_(f.unidad, cap.unidad)) { a.otras++; continue; }
    var qq = _cc_(f.cant) + _cc_(f.merma), hh = _cc_(f.horas);
    a.qty += qq; a.ren++;
    if (hh > 0) { a.horas += hh; a.renH++; }
    if (f.fecha) { var mk = f.fecha.slice(0, 7); a.mes[mk] = (a.mes[mk] || 0) + qq; }
  }
  var horasDisp = cal.total * turno, nombres = [];
  for (var k in por) { if (por.hasOwnProperty(k)) { nombres.push(k); } }
  var filasG = [], filasM = [], sumHc = 0, nCap = 0;
  for (var n = 0; n < nombres.length; n++) {
    var a2 = por[nombres[n]], conCap = a2.cap !== null;
    var hc = conCap ? a2.qty / 100 / a2.cap : null;
    filasG.push({ maquina: a2.maquina, capacidad: a2.cap, unidad: a2.unidad, cantidad: _dc_(a2.qty),
                  horasCalc: hc === null ? null : _r2_(hc), horasDisp: conCap ? _r2_(horasDisp) : null,
                  pctUso: conCap && horasDisp > 0 ? _r2_(hc / horasDisp * 100) : null,
                  horasReal: _r2_(a2.horas / 100), renglones: a2.ren, conHoras: a2.renH, otras: a2.otras, sinCapacidad: !conCap });
    if (conCap) {
      sumHc += hc; nCap++;
      var vals = [];
      for (var m = 0; m < cal.meses.length; m++) {
        var qm = a2.mes[cal.meses[m]] || 0, hcm = qm / 100 / a2.cap, hdm = cal.dias[cal.meses[m]] * turno;
        vals.push({ pct: hdm > 0 ? _r2_(hcm / hdm * 100) : null, prod: _dc_(qm), horasCalc: _r2_(hcm), horasDisp: _r2_(hdm) });
      }
      filasM.push({ maquina: a2.maquina, capacidad: a2.cap, unidad: a2.unidad, vals: vals,
                    pctTotal: horasDisp > 0 ? _r2_(hc / horasDisp * 100) : null });
    }
  }
  var orden = function (x, y) {
    if (!!x.sinCapacidad !== !!y.sinCapacidad) { return x.sinCapacidad ? 1 : -1; }
    return (y.horasCalc || y.pctTotal || 0) - (x.horasCalc || x.pctTotal || 0);
  };
  filasG.sort(orden);
  filasM.sort(function (x, y) { return (y.pctTotal || 0) - (x.pctTotal || 0); });
  var diasMes = [];
  for (var mm = 0; mm < cal.meses.length; mm++) { diasMes.push(cal.dias[cal.meses[mm]]); }
  return {
    horasTurno: turno, diasHabiles: cal.total, horasDisp: _r2_(horasDisp), sinMaquina: sinMaquina,
    filas: filasG,
    promedio: nCap && horasDisp > 0 ? _r2_(sumHc / (nCap * horasDisp) * 100) : null,
    mensual: { meses: cal.meses, dias: diasMes, filas: filasM }
  };
}

/* Formula de la columna %_USO_MAQ de BASE: la misma regla que _usoFila_, viva en la hoja
   (CAPACIDAD_MAQUINAS: capacidad en B, unidad en C, horas del turno en F2). */
function _formulaUsoMaq_(n) {
  var cap = 'CAPACIDAD_MAQUINAS', f = 'MATCH(E' + n + ',' + cap + '!A:A,0)';
  var unidad = 'INDEX(' + cap + '!C:C,' + f + ')', valor = 'INDEX(' + cap + '!B:B,' + f + ')';
  return '=IFERROR(IF(OR(AND(H' + n + '="MT2",' + unidad + '="M2"),AND(H' + n + '="PIEZA",' + unidad + '="PZS")),' +
         '(N(I' + n + ')+N(M' + n + '))/(' + valor + '*' + cap + '!$F$2),""),"")';
}

/* Pone (o actualiza) la formula en todos los renglones: la definicion cambio en la v1.10. */
function _rellenaUsoMaq_(base) {
  _sinValidacion_(base, COL.USO_MAQ, 1);
  var ult = base.getLastRow();
  if (ult < 2) { return '%_USO_MAQ: sin renglones todavia.'; }
  var rng = base.getRange(2, COL.USO_MAQ, ult - 1, 1);
  var act = rng.getFormulas(), out = [], cambios = 0;
  for (var i = 0; i < act.length; i++) {
    var nueva = _formulaUsoMaq_(i + 2);
    if (act[i][0] !== nueva) { cambios++; }
    out.push([nueva]);
  }
  if (cambios) { rng.setFormulas(out); rng.setNumberFormat('0.0%'); }
  return '%_USO_MAQ: ' + cambios + ' formulas agregadas o actualizadas.';
}

/* Las maquinas de CAPACIDAD_MAQUINAS tambien deben estar en el catalogo MAQUINA: asi las
   ofrecen los formularios de trabajo y de venta. Solo agrega las que falten. */
function _agregaMaquinasCatalogo_(cat) {
  var ancho = Math.max(cat.getLastColumn(), 1), enc = cat.getRange(1, 1, 1, ancho).getValues()[0], col = 0;
  for (var c = 0; c < enc.length; c++) { if (_normCat_(enc[c]) === 'MAQUINA') { col = c + 1; break; } }
  if (!col) { return 'Catalogo MAQUINA: no hay columna MAQUINA en CATALOGOS.'; }
  var caps = _leerCapacidades_(), ult = cat.getLastRow();
  var vals = ult >= 2 ? cat.getRange(2, col, ult - 1, 1).getValues() : [], hay = {}, sig = 2;
  for (var i = 0; i < vals.length; i++) { var k = _clavePorNombre_(vals[i][0]); if (k) { hay[k] = true; sig = i + 3; } }
  var nuevos = [];
  for (var kk in caps) { if (caps.hasOwnProperty(kk) && !hay[kk]) { nuevos.push([caps[kk].nombre]); } }
  if (nuevos.length) { cat.getRange(sig, col, nuevos.length, 1).setValues(nuevos); }
  return 'Catalogo MAQUINA: ' + nuevos.length + ' maquinas de capacidad agregadas.';
}

function _clavePed_(f) { return f.odc || f.odp || ('F' + f.fila); }

function _hoyIso_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

function _diasEntre_(a, b) {
  return Math.round(Math.abs(_aDate_(a).getTime() - _aDate_(b).getTime()) / 86400000);
}

/* El area comercial usa el MISMO filtro general que produccion (la barra fija
   de arriba). Operador no existe en VENTAS y se ignora. */
function _filtroEfectivoCom_(fg, ses) {
  var q = _fq_(fg, ses);
  q.ignorados = q.ope.length ? ['Operador'] : [];
  q.ope = [];
  return q;
}

function _semanasEntre_(a, b) {
  return Math.round((_aDate_(b).getTime() - _aDate_(a).getTime()) / (7 * 86400000)) + 1;
}

/** FINANZAS Y COMPRAS (Dashboard BFp y Direccion): gasto por clasificacion de las ordenes de compra del ERP. Mismo permiso que COMERCIAL (venta/costos). */
function cargarCompras(filtros, clave) {
  var ses = _ses_(clave);
  _exigeTablero_(ses);
  _exigeVenta_(ses, false);
  var t0 = new Date().getTime();
  var q = filtros || {};
  var r = ERP.comprasResumen({ desde: _texto_(q.desde, 10), hasta: _texto_(q.hasta, 10), proveedor: _texto_(q.proveedor, 120), material: _texto_(q.material, 120) });
  r.ms = new Date().getTime() - t0;
  return r;
}

function cargarComercial(filtrosGlobal, clave) {
  var ses = _ses_(clave);
  _exigeTablero_(ses);
  _exigeVenta_(ses, false);
  var t0 = new Date().getTime();
  var todas = _leerVentas_();
  var q = _filtroEfectivoCom_(filtrosGlobal, ses);
  var filas = _filtraCom_(todas, q);
  var hoy = _hoyIso_();

  /* venta por pedido sobre TODAS las lineas: un filtro no debe hacer creer
     que un pedido no tiene monto cuando otra linea suya si lo trae. */
  var ventaPed = {};
  for (var i = 0; i < todas.length; i++) {
    var kp = _clavePed_(todas[i]);
    ventaPed[kp] = (ventaPed[kp] || 0) + _cc_(todas[i].venta);
  }

  var tot = 0, hastaHoy = 0;
  var peds = {}, clis = {};
  var semV = {}, semEt = {};
  var mMes = {}, mVen = {}, mCli = {}, venMes = {}, mesesSet = {};
  var cal = { pendConPista: 0, pendSinPista: 0, sinVendedor: 0, fechaFutura: 0,
    fechasDistantes: 0, sinMaterial: 0, m2Distantes: 0 };
  var graves = [], leves = [];

  function agg(mapa, k, vc, pk, cli) {
    var a = mapa[k];
    if (!a) { a = mapa[k] = { venta: 0, peds: {}, clis: {} }; }
    a.venta += vc;
    if (vc > 0) { a.peds[pk] = true; if (cli) { a.clis[cli] = true; } }
  }
  function cuenta(o) { var n = 0; for (var x in o) { if (o.hasOwnProperty(x)) { n++; } } return n; }

  for (var j = 0; j < filas.length; j++) {
    var f = filas[j];
    var vc = _cc_(f.venta);
    var pk = _clavePed_(f);
    var motivos = [];

    if (vc > 0) {
      tot += vc;
      peds[pk] = true;
      if (f.cliente) { clis[f.cliente] = true; }
      if (f.fecha && f.fecha <= hoy) { hastaHoy += vc; }
      var sk = f.semIni || f.fecha;
      if (sk) { semV[sk] = (semV[sk] || 0) + vc; semEt[sk] = f.semana || sk; }
      var nomVen = f.vendedor || '(SIN VENDEDOR)';
      agg(mVen, nomVen, vc, pk, f.cliente);
      if (!f.vendedor) { cal.sinVendedor++; motivos.push('sin vendedor'); }
      if (f.fecha) {
        var mk = f.fecha.slice(0, 7);
        mesesSet[mk] = true;
        agg(mMes, mk, vc, pk, f.cliente);
        if (!venMes[nomVen]) { venMes[nomVen] = {}; }
        venMes[nomVen][mk] = (venMes[nomVen][mk] || 0) + vc;
      }
      agg(mCli, f.cliente || '(SIN DATO)', vc, pk, f.cliente);
    } else {
      if (ventaPed[pk] > 0) { cal.pendConPista++; motivos.push('sin monto (otra linea del pedido si trae)'); }
      else { cal.pendSinPista++; motivos.push('pedido sin monto'); }
    }
    if (f.fecha > hoy) { cal.fechaFutura++; motivos.push('fecha de venta futura'); }
    if (f.fecha && f.fprod && _diasEntre_(f.fecha, f.fprod) > 90) {
      cal.fechasDistantes++; motivos.push('venta y produccion a >90 dias');
    }
    if (f.material === '(NO REPORTADO)' || !f.material) { cal.sinMaterial++; motivos.push('sin material'); }
    /* M2 de proyecto contra reales a mas de 5 veces: casi siempre un error de
       captura (8250 en lugar de 8.25) que infla costos y metros cuadrados. */
    if (f.m2p > 0 && f.m2r > 0 && (f.m2p / f.m2r > 5 || f.m2r / f.m2p > 5)) {
      cal.m2Distantes++; motivos.push('M2 de proyecto (' + f.m2p + ') y reales (' + f.m2r + ') difieren mas de 5 veces');
    }
    if (motivos.length) {
      var leve = motivos.length === 1 && motivos[0].indexOf('otra linea') >= 0;
      var dest = leve ? leves : graves;
      if (dest.length < 60) {
        dest.push({ id: f.id, fecha: f.fecha, cliente: f.cliente, proyecto: f.proyecto,
          vendedor: f.vendedor, venta: f.venta, motivo: motivos.join(', ') });
      }
    }
  }

  /* ---- semana mas reciente (no futura) y promedio semanal ---- */
  var sks = _claves_(semV, false), pasadas = [];
  for (var s = 0; s < sks.length; s++) { if (sks[s] <= hoy) { pasadas.push(sks[s]); } }
  var semUlt = null, promSem = null, nSem = 0;
  if (pasadas.length) {
    var ult = pasadas[pasadas.length - 1];
    var prevD = new Date(_aDate_(ult).getTime() - 7 * 86400000);
    var prevK = Utilities.formatDate(prevD, Session.getScriptTimeZone(), 'yyyy-MM-dd');
    var vUlt = semV[ult], vPrev = semV[prevK] || 0;
    semUlt = { etiqueta: semEt[ult], venta: _dc_(vUlt),
      vsAnterior: vPrev > 0 ? _r2_((vUlt / vPrev - 1) * 100) : null };
    nSem = _semanasEntre_(pasadas[0], ult);
    promSem = _r2_(_dc_(hastaHoy) / nSem);
  }
  var nPed = cuenta(peds);

  function lista(mapa, ordenarPor) {
    var arr = [];
    for (var k in mapa) {
      if (!mapa.hasOwnProperty(k)) { continue; }
      var a = mapa[k], np = cuenta(a.peds);
      arr.push({ nombre: k, venta: _dc_(a.venta), pct: tot > 0 ? _r2_(a.venta / tot * 100) : 0,
        pedidos: np, clientes: cuenta(a.clis), ticket: np > 0 ? _r2_(_dc_(a.venta) / np) : null });
    }
    arr.sort(ordenarPor === 'clave'
      ? function (x, y) { return x.nombre < y.nombre ? -1 : 1; }
      : function (x, y) { return y.venta - x.venta; });
    return arr;
  }

  var historico = lista(mMes, 'clave');
  for (var h = 0; h < historico.length; h++) {
    var antes = h > 0 ? historico[h - 1].venta : 0;
    historico[h].varPct = antes > 0 ? _r2_((historico[h].venta / antes - 1) * 100) : null;
  }
  var meses = _claves_(mesesSet, false);
  var vendedores = lista(mVen, 'venta');
  var matriz = [];
  for (var v = 0; v < vendedores.length; v++) {
    var nm = vendedores[v].nombre, val = [], tt = 0;
    for (var m = 0; m < meses.length; m++) {
      var c = (venMes[nm] && venMes[nm][meses[m]]) || 0;
      val.push(_dc_(c)); tt += c;
    }
    matriz.push({ nombre: nm, val: val, total: _dc_(tt) });
  }
  var clientes = lista(mCli, 'venta');
  if (clientes.length > 12) {
    var resto = { nombre: '(OTROS ' + (clientes.length - 12) + ')', venta: 0, pct: 0, pedidos: 0, clientes: 0, ticket: null };
    for (var r = 12; r < clientes.length; r++) {
      resto.venta += clientes[r].venta; resto.pct += clientes[r].pct; resto.pedidos += clientes[r].pedidos;
    }
    resto.venta = _r2_(resto.venta); resto.pct = _r2_(resto.pct);
    clientes = clientes.slice(0, 12); clientes.push(resto);
  }

  return {
    ses: ses,
    ignorados: q.ignorados,
    kpi: {
      venta: _dc_(tot), pedidos: nPed, clientes: cuenta(clis),
      ticket: nPed > 0 ? _r2_(_dc_(tot) / nPed) : null,
      semUltima: semUlt, promSemanal: promSem, nSemanas: nSem
    },
    porVendedor: vendedores,
    meses: meses,
    comparativo: matriz,
    historico: historico,
    porCliente: clientes,
    calidad: { c: cal, ejemplos: graves.concat(leves).slice(0, 80) },
    lineas: filas.length,
    ms: new Date().getTime() - t0
  };
}

/* Materiales que se pueden elegir al capturar una venta: los de TARIFAS (con costo) mas
   los del catalogo MATERIAL (los que no tengan tarifa llevan costo de material en cero). */
function _materialesVenta_(cats, tar) {
  var out = [], vistos = {}, fuentes = [tar.nombres || [], cats.MATERIAL || []];
  for (var f = 0; f < fuentes.length; f++) {
    for (var i = 0; i < fuentes[f].length; i++) {
      var n = String(fuentes[f][i] || '').trim(), k = n.toUpperCase();
      if (n && !vistos[k]) { vistos[k] = true; out.push(n); }
    }
  }
  return out.sort();
}

/* Tarifa de un material: la de TARIFAS; si no tiene, pero esta en el catalogo MATERIAL
   (por ejemplo SOLO IMPRESION, donde el material lo pone el cliente), costo cero. */
function _tarifaMat_(material, tar, cats) {
  var k = String(material || '').toUpperCase();
  if (tar.mat[k]) { return tar.mat[k]; }
  var lista = cats.MATERIAL || [];
  for (var i = 0; i < lista.length; i++) {
    if (String(lista[i]).toUpperCase() === k) { return { nombre: lista[i], c: 0, sinTarifa: true }; }
  }
  return null;
}

function cargarCatalogosVenta(clave) {
  var ses = _ses_(clave, true);
  _exigeVenta_(ses, true);
  _exigeNivel_(ses, 'dashboard', 2);
  var cats = _leerCatalogos_();
  var tar = _leerTarifas_();
  var filas = _leerVentas_();
  var cli = {};
  for (var i = 0; i < filas.length; i++) {
    if (filas[i].cliente) { cli[filas[i].cliente] = true; }
  }
  return {
    VENDEDOR: cats.VENDEDOR || [],
    METODO_PAGO: cats.METODO_PAGO || [], ESTATUS_COBRO: cats.ESTATUS_COBRO || [],
    TIPO_PROYECTO: cats.TIPO_PROYECTO || [],
    MATERIAL: _materialesVenta_(cats, tar), CARGA_M2: tar.carga,
    CLIENTE: Object.keys(cli).sort(), MAQUINA: cats.MAQUINA || []   /* misma lista que Produccion */
  };
}

/* Lista de proyectos para buscar y editar. Maximo 300, los mas recientes. */
function listarVentas(filtro, clave) {
  var ses = _ses_(clave);
  _exigeVenta_(ses, false);
  var q = String((filtro && filtro.q) || '').toUpperCase().trim();
  var soloPend = !!(filtro && filtro.soloPendientes);
  var filas = _leerVentas_();
  var out = [];
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (filtro && filtro.id && f.id !== _num_(filtro.id)) { continue; }
    if (soloPend && f.venta > 0) { continue; }
    if (q) {
      var pajar = (f.cliente + ' ' + f.proyecto + ' ' + f.odc + ' ' + f.odp + ' ' +
        f.factura).toUpperCase();
      if (pajar.indexOf(q) < 0) { continue; }
    }
    out.push(f);
  }
  out.sort(function (a, b) {
    if (a.fecha !== b.fecha) { return a.fecha < b.fecha ? 1 : -1; }
    return b.id - a.id;
  });
  var total = out.length;
  out = out.slice(0, 300);
  var res = [];
  for (var j = 0; j < out.length; j++) {
    var o = out[j];
    res.push({
      id: o.id, fecha: o.fecha, odc: o.odc, odp: o.odp, cliente: o.cliente,
      proyecto: o.proyecto, venta: o.venta,
      factura: o.factura, fFactura: o.fFactura,
      metodo: o.metodo, cobro: o.cobro, vendedor: o.vendedor,
      pendiente: !(o.venta > 0), obs: o.obs
    });
  }
  return { total: total, filas: res };
}

/* Clientes que son el MISMO con distinto nombre: clave = nombre normalizado (mayusculas, sin acentos ni signos), valor = nombre oficial.
   Se aplica al capturar ventas, al dar de alta clientes en el ERP y en "Homologar clientes". Para sumar otro duplicado, agregalo aqui. */
var CLIENTE_ALIAS = {
  'IMAGENES MOVILES DE JALISCO': 'IMJ',
  'FIBRA SHOP ADMINISTRACION PLAZA LA PERLA': 'LA PERLA',
  'GUADALUOE': 'GUADALUPE'
};
function _clienteClave_(t) { return String(t == null ? '' : t).toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim(); }
function _clienteCanon_(nombre) {
  var k = _clienteClave_(nombre);
  return CLIENTE_ALIAS.hasOwnProperty(k) ? CLIENTE_ALIAS[k] : String(nombre == null ? '' : nombre).trim();
}
/** Reescribe en VENTAS (y en BASE si ahi hay el nombre del cliente) los nombres alternos por el oficial. Devuelve cuantas celdas cambio. */
function _homologaClientesHojas_() {
  var n = 0;
  [[CFG.HOJA_VENTAS, CV.CLIENTE], [CFG.HOJA_BASE, COL.CLIENTE_OT]].forEach(function (p) {
    var h = _hoja_(p[0]), ult = h.getLastRow(); if (ult < 2) { return; }
    var rg = h.getRange(2, p[1], ult - 1, 1), v = rg.getValues(), cambio = false;
    for (var i = 0; i < v.length; i++) {
      var x = v[i][0]; if (typeof x !== 'string' || !x) { continue; }
      var k = _clienteClave_(x);
      if (CLIENTE_ALIAS.hasOwnProperty(k) && x !== CLIENTE_ALIAS[k]) { v[i][0] = CLIENTE_ALIAS[k]; n++; cambio = true; }
    }
    if (cambio) { rg.setValues(v); }
  });
  try { _limpiaCacheVentas_(); } catch (e) { /* nada */ }
  try { _limpiaCacheBase_(); } catch (e2) { /* nada */ }
  return n;
}

/** Huella de los archivos de pantalla (index, ERP, Admin, Marketing) de la version publicada. La pagina abierta guarda la que cargo y el ERP la compara
 *  de vez en cuando: si ya no coincide, avisa que hay una actualizacion para recargar. */
function _hashUi_() {
  var txt = ['index', 'ErpUI', 'AdminUI', 'MarketingUI'].map(function (n) {
    try { return HtmlService.createHtmlOutputFromFile(n).getContent(); } catch (e) { return ''; }
  }).join('|');
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, txt, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function guardarVenta(d, clave) {
  var ses = _ses_(clave, true);
  _exigeVenta_(ses, true);
  _exigeNivel_(ses, 'dashboard', 2);
  if (!d) { throw new Error('No llego nada que guardar.'); }

  var cats = _leerCatalogos_();
  var tar = _leerTarifas_();
  var fecha    = _texto_(d.fecha, 10);
  var fprod    = _texto_(d.fprod, 10);
  var cliente  = _clienteCanon_(_texto_(d.cliente, 80).toUpperCase().replace(/\s+/g, ' '));
  var proyecto = _texto_(d.proyecto, 160);
  var odc      = _texto_(d.odc, 30);
  var odp      = _texto_(d.odp, 30);
  /* La MISMA lista que la captura de trabajo: catalogo MAQUINA de CATALOGOS (opcional, pero si se pone debe existir). */
  var maquina  = _enCatalogo_(cats, 'MAQUINA', _texto_(d.maquina, 80), false);
  var tipo     = _enCatalogo_(cats, 'TIPO_PROYECTO', _texto_(d.tipo, 30),     false);
  var vendedor = _enCatalogo_(cats, 'VENDEDOR',      _texto_(d.vendedor, 60),  false);
  var metodo   = _enCatalogo_(cats, 'METODO_PAGO',   _texto_(d.metodo, 30),   false);
  var cobro    = _enCatalogo_(cats, 'ESTATUS_COBRO', _texto_(d.cobro, 30),    false);
  var factura  = _texto_(d.factura, 30);
  var fFactura = _texto_(d.fFactura, 10);
  var m2p = _num_(d.m2p), m2r = _num_(d.m2r), venta = _num_(d.venta);
  var maq = _num_(d.maq), inst = _num_(d.inst), mo = _num_(d.mo);
  var hext = _num_(d.hext), otros = _num_(d.otros);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new Error('La fecha de venta es obligatoria y va en formato yyyy-mm-dd.');
  }
  if (fprod && !/^\d{4}-\d{2}-\d{2}$/.test(fprod)) { throw new Error('Fecha de produccion invalida.'); }
  if (fFactura && !/^\d{4}-\d{2}-\d{2}$/.test(fFactura)) { throw new Error('Fecha de factura invalida.'); }
  if (!cliente)  { throw new Error('Falta el cliente.'); }
  if (!proyecto) { throw new Error('Falta el nombre del proyecto.'); }
  if (venta < 0 || m2p < 0 || m2r < 0 || maq < 0 || inst < 0 || mo < 0 || hext < 0 || otros < 0) {
    throw new Error('Ningun importe ni cantidad puede ser negativo.');
  }

  /* Costos que se calculan solos con TARIFAS, igual que la hoja vieja:
     material = tarifa x m2 del proyecto; merma = tarifa x (m2 reales - m2 proyecto);
     carga administrativa = carga por m2 x m2 del proyecto. */
  var obs = [];
  var cMat = 0, cMerma = 0;
  var material = _texto_(d.material, 120);
  if (material) {
    var t = _tarifaMat_(material, tar, cats);
    if (!t) { throw new Error('El material "' + material + '" no esta en el catalogo MATERIAL ni en la hoja TARIFAS.'); }
    if (t.sinTarifa) { obs.push('Material sin tarifa en TARIFAS: costo de material y merma en cero.'); }
    material = t.nombre;
    cMat = _r2_(t.c * m2p);
    cMerma = _r2_(t.c * Math.max(m2r - m2p, 0));
  } else {
    material = '(NO REPORTADO)';
    obs.push('Sin material: costo de material y merma en cero.');
  }
  var carga = _r2_(tar.carga * m2p);
  var pendiente = venta <= 0;
  if (pendiente) { obs.push('Pendiente de monto de venta.'); }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('El sistema esta ocupado guardando otro registro.\n' +
      'Intenta de nuevo en unos segundos.');
  }
  try {
    var h = _hoja_(CFG.HOJA_VENTAS);
    var filas = _leerVentas_();
    var lunes = _semanaDe_(fecha);
    var etiqueta = _etiquetaSemana_(lunes, filas);
    var maxId = 0;
    for (var i = 0; i < filas.length; i++) { if (filas[i].id > maxId) { maxId = filas[i].id; } }

    var reng = new Array(CV_N);
    for (var c = 0; c < CV_N; c++) { reng[c] = ''; }
    reng[CV.ID - 1] = maxId + 1;
    reng[CV.FECHA_VENTA - 1] = fecha;
    reng[CV.SEM_INICIO - 1] = lunes;
    reng[CV.SEMANA - 1] = etiqueta;
    reng[CV.FECHA_PROD - 1] = fprod;
    reng[CV.ODC - 1] = odc;
    reng[CV.ODP - 1] = odp;
    reng[CV.CLIENTE - 1] = cliente;
    reng[CV.TIPO_PROYECTO - 1] = tipo;
    reng[CV.PROYECTO - 1] = proyecto;
    reng[CV.MAQUINA - 1] = maquina || '(NO REPORTADA)';
    reng[CV.MATERIAL - 1] = material;
    reng[CV.M2_PROYECTO - 1] = m2p || '';
    reng[CV.M2_REALES - 1] = m2r || '';
    reng[CV.VENTA - 1] = venta > 0 ? venta : '';
    reng[CV.COSTO_MATERIAL - 1] = cMat;
    reng[CV.COSTO_MERMA - 1] = cMerma;
    reng[CV.MAQUILA - 1] = maq;
    reng[CV.INSTALACION - 1] = inst;
    reng[CV.MANO_OBRA - 1] = mo;
    reng[CV.HORAS_EXTRAS - 1] = hext;
    reng[CV.OTROS - 1] = otros;
    reng[CV.CARGA_ADMIN - 1] = carga;
    reng[CV.VENDEDOR - 1] = vendedor;
    reng[CV.FACTURA - 1] = factura;
    reng[CV.METODO_PAGO - 1] = metodo;
    reng[CV.ESTATUS_COBRO - 1] = cobro || (factura ? 'FACTURADO' : '');
    reng[CV.ESTATUS_MONTO - 1] = pendiente ? 'PENDIENTE' : 'CON MONTO';
    reng[CV.CELDA_ORIGEN - 1] = 'CAPTURA EN APP';
    reng[CV.OBS_MIGRACION - 1] = obs.join(' ');

    var nueva = h.getLastRow() + 1;
    h.getRange(nueva, 1, 1, CV_N).setValues([reng]);
    /* Las fechas entran como texto: se vuelven fecha con formato explicito. */
    var fechas = [[_aDate_(fecha), _aDate_(lunes), fprod ? _aDate_(fprod) : '']];
    h.getRange(nueva, CV.FECHA_VENTA, 1, 1).setValue(fechas[0][0]);
    h.getRange(nueva, CV.SEM_INICIO, 1, 1).setValue(fechas[0][1]);
    h.getRange(nueva, CV.FECHA_PROD, 1, 1).setValue(fechas[0][2]);
    if (fFactura) { h.getRange(nueva, CV.FECHA_FACTURA, 1, 1).setValue(_aDate_(fFactura)); }
    h.getRange(nueva, CV.FECHA_VENTA, 1, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(nueva, CV.SEM_INICIO, 1, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(nueva, CV.FECHA_PROD, 1, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(nueva, CV.FECHA_FACTURA, 1, 1).setNumberFormat('dd/mm/yyyy');
    h.getRange(nueva, CV.MERMA_PCT).setFormula(_formulaMerma_(nueva));
    h.getRange(nueva, CV.MERMA_PCT).setNumberFormat('0.00%');

    _limpiaCacheVentas_();
    _bitacora_(ses.correo, 'ALTA_VENTA',
      'id=' + (maxId + 1) + ' fila=' + nueva + ' ' + cliente + ' / ' + proyecto +
      ' venta=' + venta + ' semana=' + etiqueta);
    return { ok: true, id: maxId + 1, fila: nueva, semana: etiqueta, pendiente: pendiente };
  } finally {
    lock.releaseLock();
  }
}

/* Completa el monto de un pendiente y/o la cobranza de un proyecto ya
   capturado. Solo toca estas columnas: lo demas del renglon no se edita. */
function actualizarVenta(d, clave) {
  var ses = _ses_(clave, true);
  _exigeVenta_(ses, true);
  _exigeNivel_(ses, 'dashboard', 3);
  if (!d || !d.id) { throw new Error('Falta el ID del proyecto.'); }
  var cats = _leerCatalogos_();
  var id = _num_(d.id);

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    throw new Error('El sistema esta ocupado. Intenta de nuevo en unos segundos.');
  }
  try {
    var h = _hoja_(CFG.HOJA_VENTAS);
    var ultima = h.getLastRow();
    var ids = ultima >= 2 ? h.getRange(2, 1, ultima - 1, 1).getValues() : [];
    var fila = 0;
    for (var i = 0; i < ids.length; i++) {
      if (_num_(ids[i][0]) === id) { fila = i + 2; break; }
    }
    if (!fila) { throw new Error('No encuentro el proyecto con ID ' + id + '.'); }

    var cambios = [];
    if (d.venta !== undefined && d.venta !== null && String(d.venta) !== '') {
      var v = _num_(d.venta);
      if (v <= 0) { throw new Error('El monto de venta tiene que ser mayor que cero.'); }
      var antes = _num_(h.getRange(fila, CV.VENTA).getValue());
      h.getRange(fila, CV.VENTA).setValue(v);
      h.getRange(fila, CV.ESTATUS_MONTO).setValue('CON MONTO');
      var obsAnt = String(h.getRange(fila, CV.OBS_MIGRACION).getValue() || '');
      h.getRange(fila, CV.OBS_MIGRACION).setValue(
        (obsAnt ? obsAnt + ' ' : '') + '[Monto capturado ' + _hoyIso_() + ' por ' + ses.correo + ']');
      cambios.push('venta ' + antes + '->' + v);
    }
    if (d.factura !== undefined) {
      var fac = _texto_(d.factura, 30);
      h.getRange(fila, CV.FACTURA).setValue(fac);
      cambios.push('factura=' + fac);
      if (fac && !_texto_(d.cobro, 30)) { h.getRange(fila, CV.ESTATUS_COBRO).setValue('FACTURADO'); }
    }
    if (d.fFactura !== undefined) {
      var ff = _texto_(d.fFactura, 10);
      if (ff && !/^\d{4}-\d{2}-\d{2}$/.test(ff)) { throw new Error('Fecha de factura invalida.'); }
      var cel = h.getRange(fila, CV.FECHA_FACTURA);
      if (ff) { cel.setValue(_aDate_(ff)); cel.setNumberFormat('dd/mm/yyyy'); } else { cel.clearContent(); }
      cambios.push('fecha factura=' + ff);
    }
    if (d.metodo !== undefined) {
      var me = _enCatalogo_(cats, 'METODO_PAGO', _texto_(d.metodo, 30), false);
      h.getRange(fila, CV.METODO_PAGO).setValue(me);
      cambios.push('metodo=' + me);
    }
    if (d.cobro !== undefined && _texto_(d.cobro, 30)) {
      var co = _enCatalogo_(cats, 'ESTATUS_COBRO', _texto_(d.cobro, 30), false);
      h.getRange(fila, CV.ESTATUS_COBRO).setValue(co);
      cambios.push('cobro=' + co);
    }
    if (d.vendedor !== undefined) {
      var vd = _enCatalogo_(cats, 'VENDEDOR', _texto_(d.vendedor, 60), false);
      h.getRange(fila, CV.VENDEDOR).setValue(vd);
      cambios.push('vendedor=' + vd);
    }
    if (!cambios.length) { throw new Error('No hay nada que actualizar.'); }

    _limpiaCacheVentas_();
    _bitacora_(ses.correo, 'EDITA_VENTA', 'id=' + id + ' fila=' + fila + ' ' + cambios.join(' | '));
    return { ok: true, id: id, fila: fila };
  } finally {
    lock.releaseLock();
  }
}

/* ===================== CORRECCIONES PUNTUALES ===================== */
/* Corrige errores de captura que ya estan en los datos. Cada correccion:
   (1) solo actua si encuentra EXACTAMENTE el dato malo, asi que correrla dos
   veces no hace nada la segunda; (2) muestra antes y despues y pide
   confirmacion; (3) deja huella en OBS_MIGRACION y en BITACORA. */

function _r4_(n) { return Math.round(_num_(n) * 10000) / 10000; }

/* VINIL ED271: M2 de proyecto 8250 en lugar de 8.25 (la venta es de $3,135:
   a 8,250 m2 saldrian $0.38 por m2). Corrige VENTAS (m2 y costos congelados,
   con la MISMA formula del Excel original) y BASE (cantidad). */
function corregirViniEd271() {
  var ses = _ses_();
  _exigeRol_(ses, ['MASTER']);
  var ui = SpreadsheetApp.getUi();
  var M2_MAL = 8250, M2_BIEN = 8.25;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { throw new Error('El sistema esta ocupado. Intenta de nuevo en unos segundos.'); }
  try {
    var filas = _leerVentas_();
    var tar = _leerTarifas_();
    var objetivo = [];
    for (var i = 0; i < filas.length; i++) {
      if (filas[i].proyecto === 'VINIL ED271' && filas[i].m2p === M2_MAL) { objetivo.push(filas[i]); }
    }
    if (!objetivo.length) {
      ui.alert('Corregir VINIL ED271', 'No hay nada que corregir: no encuentro renglones de VINIL ED271 con ' +
        M2_MAL + ' m2 (ya estaban corregidos).', ui.ButtonSet.OK);
      return 'sin cambios';
    }
    var plan = [], txt = [];
    for (var k = 0; k < objetivo.length; k++) {
      var f = objetivo[k];
      var t = tar.mat[f.material.toUpperCase()];
      if (!t) { throw new Error('El material "' + f.material + '" no esta en TARIFAS: no puedo recalcular el costo.'); }
      /* Misma formula del Excel: material = tarifa x m2 proyecto;
         merma = tarifa x (m2 reales - m2 proyecto); carga = carga por m2 x m2 proyecto. */
      var nuevo = {
        cMat: _r4_(t.c * M2_BIEN),
        cMerma: _r4_(t.c * (f.m2r - M2_BIEN)),
        carga: _r4_(tar.carga * M2_BIEN)
      };
      plan.push({ f: f, n: nuevo });
      txt.push('ID ' + f.id + ' (fila ' + f.fila + '): M2 ' + f.m2p + ' -> ' + M2_BIEN +
        '\n   Costo material ' + f.cMat + ' -> ' + nuevo.cMat +
        '\n   Costo merma ' + f.cMerma + ' -> ' + nuevo.cMerma +
        '\n   Carga administrativa ' + f.carga + ' -> ' + nuevo.carga);
    }
    var r = ui.alert('Corregir VINIL ED271',
      'Se corregiran ' + plan.length + ' renglones de VENTAS y sus renglones de produccion en BASE:\n\n' +
      txt.join('\n\n') + '\n\n¿Aplicar la correccion?', ui.ButtonSet.YES_NO);
    if (r !== ui.Button.YES) { return 'cancelado'; }

    var hv = _hoja_(CFG.HOJA_VENTAS), hb = _hoja_(CFG.HOJA_BASE);
    var nota = '[M2 corregido de ' + M2_MAL + ' a ' + M2_BIEN + ' el ' + _hoyIso_() + ' por ' + ses.correo + ']';
    var celdas = [], tocadosBase = 0;
    for (var p = 0; p < plan.length; p++) {
      var fila = plan[p].f.fila, n = plan[p].n;
      hv.getRange(fila, CV.M2_PROYECTO).setValue(M2_BIEN);
      hv.getRange(fila, CV.COSTO_MATERIAL).setValue(n.cMat);
      hv.getRange(fila, CV.COSTO_MERMA).setValue(n.cMerma);
      hv.getRange(fila, CV.CARGA_ADMIN).setValue(n.carga);
      var obs = String(hv.getRange(fila, CV.OBS_MIGRACION).getValue() || '');
      hv.getRange(fila, CV.OBS_MIGRACION).setValue((obs ? obs + ' ' : '') + nota);
      celdas.push(String(hv.getRange(fila, CV.CELDA_ORIGEN).getValue() || '').trim());
    }
    /* BASE: mismo renglon de origen (CELDA_ORIGEN) y el mismo dato malo. */
    var ub = hb.getLastRow();
    if (ub >= 2) {
      var bv = hb.getRange(2, 1, ub - 1, Math.min(COL_N, hb.getMaxColumns())).getValues();
      for (var j = 0; j < bv.length; j++) {
        var c = String(bv[j][COL.CELDA_ORIGEN - 1] || '').trim();
        if (c && celdas.indexOf(c) >= 0 && _num_(bv[j][COL.CANTIDAD - 1]) === M2_MAL) {
          hb.getRange(j + 2, COL.CANTIDAD).setValue(M2_BIEN);
          var ob = String(bv[j][COL.OBS_MIGRACION - 1] || '');
          hb.getRange(j + 2, COL.OBS_MIGRACION).setValue((ob ? ob + ' ' : '') + nota);
          tocadosBase++;
        }
      }
    }
    var cache = CacheService.getScriptCache();
    cache.removeAll(['base_v' + JG_SELLO.esquema + '_' + hb.getLastRow(),
      'ventas_v' + JG_SELLO.esquema + '_' + hv.getLastRow()]);
    var msg = 'VINIL ED271 corregido: ' + plan.length + ' renglones en VENTAS y ' + tocadosBase + ' en BASE.';
    _bitacora_(ses.correo, 'CORRECCION', msg + ' M2 ' + M2_MAL + ' -> ' + M2_BIEN);
    ui.alert('Corregir VINIL ED271', msg + '\n\nEspera hasta 2 minutos y pulsa Actualizar en el tablero.', ui.ButtonSet.OK);
    return msg;
  } finally {
    lock.releaseLock();
  }
}

/* ===================== SOCIOS: SOLO LECTURA, POR ENLACE PERSONAL ===================== */
/* Un socio ve TODO el tablero (produccion, comercial y costos) pero no puede
   modificar nada ni toca jamas la hoja de calculo: abre la app con su enlace
   personal, que termina en ?k=<clave>.
   Por que una clave y no el correo: Google solo le entrega al script el correo
   de quien abre una app web "ejecutada como yo" si esa persona es el dueño o
   esta en su mismo Google Workspace. Un socio con Gmail u otro dominio llegaria
   con el correo VACIO y no se le podria reconocer.
   Las claves viven en las propiedades del script (no en la hoja) y se guarda
   solo su huella SHA-256: ni leyendo el script se pueden recuperar. Cada
   enlace se puede revocar y puede vencer. */

var PROP_SOCIOS = 'socios_v1';

/* URL de la implementacion VIGENTE (la que termina en /exec). Si la dejas
   vacia, el script intenta adivinarla y puede devolver la de una implementacion
   vieja. Fijala aqui para que los enlaces de socio siempre salgan bien. */
var URL_APP = 'https://script.google.com/macros/s/AKfycbzco9rPCdSozk7YZfJ13qBjGx8_bZ_39rc3Q73LoB-Hn0mh7yKMsiToZyqlQXM5wXjU_A/exec';

function _hash_(t) {
  var b = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(t), Utilities.Charset.UTF_8);
  var s = '';
  for (var i = 0; i < b.length; i++) {
    var x = (b[i] < 0 ? b[i] + 256 : b[i]).toString(16);
    s += (x.length < 2 ? '0' : '') + x;
  }
  return s;
}

function _leerSocios_() {
  var r = PropertiesService.getScriptProperties().getProperty(PROP_SOCIOS);
  try { return r ? JSON.parse(r) : {}; } catch (e) { return {}; }
}

function _guardaSocios_(o) {
  PropertiesService.getScriptProperties().setProperty(PROP_SOCIOS, JSON.stringify(o));
}

/* Devuelve el socio dueño de la clave, o null si no existe, esta revocada o vencio. */
function _socioPorClave_(clave) {
  clave = String(clave || '');
  if (clave.length < 40 || clave.length > 200) { return null; }
  var s = _leerSocios_()[_hash_(clave)];
  if (!s) { return null; }
  if (s.v && s.v < _hoyIso_()) { return null; }
  return s;
}

function _correoActual_() {
  var c = '';
  try { c = String(Session.getActiveUser().getEmail() || ''); } catch (e) { c = ''; }
  return c.toLowerCase().trim();
}

function _crearAccesoSocio_(nombre, dias, perfil, areas) {
  nombre = _texto_(nombre, 60);
  if (!nombre) { throw new Error('Falta el nombre del socio.'); }
  var clave = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var vence = '';
  if (dias > 0) {
    var d = new Date();
    d.setDate(d.getDate() + Math.floor(dias));
    vence = Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  var socios = _leerSocios_();
  var reg = { n: nombre, c: _hoyIso_(), v: vence };
  if (perfil === 'LECTOR') { reg.r = 'LECTOR'; }
  if (areas && areas.length) { reg.a = areas; }
  socios[_hash_(clave)] = reg;
  _guardaSocios_(socios);
  var url = _urlPublica_();
  return { nombre: nombre, vence: vence, clave: clave,
           aviso: (/\/dev($|\?)/.test(url) ? 'Esta es la URL de PRUEBA (/dev): solo funciona para editores del script. Usa la URL de la implementacion (termina en /exec).' : ''),
           enlace: (url || '(URL de la implementacion)') + (url.indexOf('?') < 0 ? '?' : '&') + 'k=' + clave,
           perfil: perfil === 'LECTOR' ? 'LECTOR' : 'SOCIO', areas: areas || [] };
}

/* URL de la app web en formato PUBLICO. Si el dueño usa Google Workspace,
   getUrl() devuelve https://script.google.com/a/macros/DOMINIO/s/ID/exec, que
   obliga a entrar con una cuenta de ese dominio: un socio externo queda fuera.
   Quitando "/a/macros/DOMINIO" queda https://script.google.com/macros/s/ID/exec,
   que abre para cualquier persona si la implementacion lo permite. */
function _urlPublica_() {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  url = url.replace(/\/a\/macros\/[^\/]+\//, '/macros/');
  /* La implementacion que esta atendiendo la solicitud manda; URL_APP es solo respaldo (ya no se usa si hay URL /exec). */
  if (/\/exec$/.test(url)) { return url; }
  return URL_APP || url;
}

function _revocarSocios_(nombre) {
  var socios = _leerSocios_(), n = 0, q = String(nombre || '').trim().toLowerCase();
  for (var h in socios) {
    if (socios.hasOwnProperty(h) && String(socios[h].n).trim().toLowerCase() === q) { delete socios[h]; n++; }
  }
  if (n) { _guardaSocios_(socios); }
  return n;
}

function _exigeMasterMenu_() {
  var ses = _ses_();
  _exigeRol_(ses, ['MASTER']);
  return ses;
}

/* Menu Produccion > Socios: solo MASTER. */
function crearAccesoSocio() {
  var ses = _exigeMasterMenu_();
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Nuevo acceso de socio', 'Nombre del socio (sirve para reconocerlo y revocarlo despues):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) { return; }
  var v = ui.prompt('Vigencia', 'Dias de vigencia del enlace (deja vacio para que no venza):', ui.ButtonSet.OK_CANCEL);
  if (v.getSelectedButton() !== ui.Button.OK) { return; }
  var pf = ui.prompt('Perfil', 'Escribe SOCIO (ve todo, solo lectura) o EMPLEADO (solo producción). Vacío = SOCIO:', ui.ButtonSet.OK_CANCEL);
  if (pf.getSelectedButton() !== ui.Button.OK) { return; }
  var perfil = /^\s*EMPLEADO\s*$/i.test(pf.getResponseText()) ? 'LECTOR' : 'SOCIO';
  var ar = ui.prompt('Áreas extra', 'Áreas de la intranet además de las generales, separadas por coma (' +
    'direccion, finanzas, operaciones, comercial). Vacío = ninguna:', ui.ButtonSet.OK_CANCEL);
  if (ar.getSelectedButton() !== ui.Button.OK) { return; }
  var extra = [];
  var pedidas = ar.getResponseText().toLowerCase().split(/[,;\s]+/);
  for (var q = 0; q < pedidas.length; q++) {
    if (pedidas[q] && _areaPorId_(pedidas[q]) && extra.indexOf(pedidas[q]) < 0) { extra.push(pedidas[q]); }
  }
  var a = _crearAccesoSocio_(r.getResponseText(), Number(v.getResponseText()) || 0, perfil, extra);
  _bitacora_(ses.correo, 'ALTA_SOCIO', a.nombre + ' perfil=' + perfil + ' areas=' + extra.join('/') + ' vence=' + (a.vence || 'nunca'));
  var html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;font-size:13px;line-height:1.45">' +
    '<p><b>Enlace personal de ' + _escHtml_(a.nombre) + '</b> · ' + (a.perfil === 'SOCIO' ? 'socio' : 'empleado') +
    (a.areas.length ? ' · áreas extra: ' + _escHtml_(a.areas.join(', ')) : '') + (a.vence ? ' (vence el ' + a.vence + ')' : ' (no vence)') + '</p>' +
    '<textarea readonly onclick="this.select()" style="width:100%;height:96px;font-size:12px">' + _escHtml_(a.enlace) + '</textarea>' +
    (a.aviso ? '<p style="color:#8A1C1C;background:#FDE8E8;padding:8px;border-radius:6px">' + _escHtml_(a.aviso) + '</p>' : '') +
    '<p style="color:#7A5200;background:#FFF4DC;padding:8px;border-radius:6px">Trata este enlace como una contraseña: quien lo tenga ve todo el tablero (solo lectura). ' +
    'Se muestra <b>una sola vez</b>; si se pierde, revoca el acceso y crea otro. No compartas la hoja de calculo.</p></div>')
    .setWidth(520).setHeight(300);
  ui.showModalDialog(html, 'Acceso de socio creado');
}

function verAccesosSocios() {
  _exigeMasterMenu_();
  var socios = _leerSocios_(), filas = [], hoy = _hoyIso_();
  for (var h in socios) {
    if (!socios.hasOwnProperty(h)) { continue; }
    var s = socios[h];
    filas.push('• ' + s.n + ' — creado ' + s.c + (s.v ? ', vence ' + s.v + (s.v < hoy ? ' (VENCIDO)' : '') : ', sin vencimiento'));
  }
  SpreadsheetApp.getUi().alert('Accesos de socios (solo lectura)',
    filas.length ? filas.join('\n') : 'No hay accesos creados todavia.', SpreadsheetApp.getUi().ButtonSet.OK);
}

function revocarAccesoSocio() {
  var ses = _exigeMasterMenu_();
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Revocar acceso', 'Nombre del socio cuyo enlace quieres cancelar (tal como lo creaste):', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) { return; }
  var n = _revocarSocios_(r.getResponseText());
  _bitacora_(ses.correo, 'REVOCA_SOCIO', r.getResponseText() + ' (' + n + ')');
  ui.alert('Revocar acceso', n ? 'Listo: ' + n + ' enlace(s) cancelado(s). Dejan de funcionar de inmediato.'
    : 'No encontre un socio con ese nombre. Usa "Ver accesos" para ver los nombres.', ui.ButtonSet.OK);
}

function _escHtml_(t) {
  return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/* ===================== INSTALACION Y MIGRACION ===================== */
/* Sin guion bajo: tienen que poder llamarse desde el editor y desde el menu. */

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('Produccion')
      .addItem('Abrir tablero', 'abrirTablero')
      .addSeparator()
      .addItem('Instalar / verificar hojas', 'instalar')
      .addItem('Vincular produccion con ventas (ORDEN)', 'vincularOrdenes')
      .addItem('Reparar BASE desde VENTAS (fechas, costos, factura)', 'repararBase')
      .addItem('Diagnóstico de BASE (hoja BASE_REVISION)', 'diagnosticoBase')
      .addSeparator()
      .addItem('Corregir VINIL ED271 (M2 8250 a 8.25)', 'corregirViniEd271')
      .addItem('Refrescar catalogos', 'refrescarCatalogos')
      .addItem('Listar ODP faltantes (columna H de VENTAS)', 'listarOdpFaltantes')
      .addItem('Revisar nombres de máquina (catalogo)', 'revisarMaquinas')
      .addItem('Renombrar máquinas (GF_Chona, HD_Mimaki…)', 'renombrarMaquinas')
      .addSeparator()
      .addSubMenu(SpreadsheetApp.getUi().createMenu('Acceso por correo (código)')
        .addItem('Probar envío de código a mi correo', 'probarEnvioCodigo')
        .addItem('Cerrar sesiones de un correo', 'cerrarSesionesCorreo')
        .addItem('Cerrar TODAS las sesiones', 'cerrarTodasSesiones'))
      .addSubMenu(SpreadsheetApp.getUi().createMenu('Accesos por enlace (socios / empleados)')
        .addItem('Crear acceso (enlace personal)', 'crearAccesoSocio')
        .addItem('Ver accesos', 'verAccesosSocios')
        .addItem('Revocar acceso', 'revocarAccesoSocio'))
      .addSeparator()
      .addSubMenu(SpreadsheetApp.getUi().createMenu('ERP')
        .addItem('Instalar / reparar hojas del ERP', 'erpInstalar')
        .addItem('Importar datos iniciales (clientes, proveedores, materiales…)', 'erpImportarDatos')
        .addItem('Cargar historial (VENTAS y BASE) al ERP', 'erpImportarHistorico')
        .addItem('Cargar histórico de órdenes de compra (Excel de compras)', 'erpImportarCompras')
        .addItem('Vaciar caché del ERP (tras editar hojas a mano)', 'erpVaciarCache')
        .addItem('Homologar clientes duplicados (IMJ, LA PERLA, GUADALUPE)', 'erpHomologarClientes')
        .addItem('Actualizar VENTAS desde todas las ODP', 'erpResincronizar')
        .addItem('Autorizar archivos grandes (Negociaciones, 100 MB)', 'erpAutorizarArchivos'))
      .addSubMenu(SpreadsheetApp.getUi().createMenu('Migración de propietario')
        .addItem('1. Diagnóstico (cuenta actual)', 'migracionDiagnostico')
        .addItem('2. Compartir archivos de Marketing con la cuenta nueva', 'migracionCompartirArchivos')
        .addItem('3. Reubicar archivos de Marketing (en la copia)', 'migracionReubicarArchivos')
        .addItem('4. Cambiar un correo por otro en las hojas', 'migracionCambiarCorreo'))
      .addItem('Instalar Marketing (hojas y carpeta de archivos)', 'mktInstalar')
      .addItem('Ver version instalada', 'verVersion')
      .addToUi();
  } catch (e) { /* sin UI cuando corre por trigger */ }
}

/* ===================== REPARAR / DIAGNOSTICAR BASE ===================== */
/* BASE y VENTAS nacen del mismo trabajo: el renglon de BASE con un ID es el de VENTAS con ese mismo ID (y mismo cliente o
   proyecto). De VENTAS se completan en BASE lo que falte: FECHA, SEM_INICIO y SEMANA, los costos (MANO DE OBRA, HORAS EXTRAS,
   OTROS COSTOS, INSTALACIÓN) y FACTURA, y se ponen UNIDAD y ORIGEN en blanco como los lee el tablero (MT2 o pieza, PROPIO).
   VENTAS manda en el dinero. Primero muestra lo que va a cambiar y pide confirmar. */
function _reparaBase_(aplicar) {
  var base = _hoja_(CFG.HOJA_BASE), ven = _hoja_(CFG.HOJA_VENTAS);
  var ub = base.getLastRow(), uv = ven.getLastRow();
  var res = { filas: 0, sinMatch: 0, fecha: 0, mo: 0, he: 0, otros: 0, inst: 0, factura: 0, unidad: 0, origen: 0 };
  if (ub < 2 || uv < 2) { return res; }
  _aseguraColumnas_(base, COL_N);
  var nc = COL_N;
  var B = base.getRange(2, 1, ub - 1, nc).getValues();
  var V = ven.getRange(2, 1, uv - 1, CV_N).getValues();
  var porId = {};
  for (var v = 0; v < V.length; v++) { porId[_num_(V[v][CV.ID - 1])] = V[v]; }
  var existentes = [];
  for (var e = 0; e < B.length; e++) { existentes.push({ semIni: _fecha_(B[e][COL.SEM_INICIO - 1]), semana: String(B[e][COL.SEMANA - 1] || '') }); }
  var num = function (x) { return _num_(x); };
  for (var i = 0; i < B.length; i++) {
    var r = B[i];
    if (!r[COL.SEMANA - 1] && !r[COL.MAQUINA - 1] && !r[COL.CANTIDAD - 1]) { continue; }
    res.filas++;
    var cant = num(r[COL.CANTIDAD - 1]);
    var maq = String(r[COL.MAQUINA - 1] || ''), proc = _normProceso_(String(r[COL.PROCESO - 1] || ''), maq);
    if (!String(r[COL.UNIDAD - 1] || '').trim() && cant > 0) { r[COL.UNIDAD - 1] = (proc === 'SERIGRAFIA') ? 'PZ' : 'MT2'; res.unidad++; }
    if (!String(r[COL.ORIGEN - 1] || '').trim() && cant > 0) { r[COL.ORIGEN - 1] = _normOrigen_('', maq); res.origen++; }
    var vt = porId[_num_(r[COL.ID - 1])];
    if (!vt || !(_mismoTexto_(r[COL.CLIENTE_OT - 1], vt[CV.CLIENTE - 1]) || _mismoTexto_(r[COL.CLIENTE_OT - 1], vt[CV.PROYECTO - 1]))) { res.sinMatch++; continue; }
    if (!r[COL.FECHA - 1]) {
      var d = vt[CV.FECHA_PROD - 1] || vt[CV.FECHA_VENTA - 1];
      var iso = d ? _fecha_(d) : '';
      if (iso) {
        var lun = _semanaDe_(iso), etiq = _etiquetaSemana_(lun, existentes);
        r[COL.FECHA - 1] = _aDate_(iso); r[COL.SEM_INICIO - 1] = _aDate_(lun); r[COL.SEMANA - 1] = etiq;
        existentes[i] = { semIni: lun, semana: etiq };
        res.fecha++;
      }
    }
    var pares = [[COL.MANO_OBRA, CV.MANO_OBRA, 'mo'], [COL.HORAS_EXTRAS, CV.HORAS_EXTRAS, 'he'], [COL.OTROS_COSTOS, CV.OTROS, 'otros'], [COL.INSTALACION, CV.INSTALACION, 'inst']];
    for (var p = 0; p < pares.length; p++) {
      var nuevo = num(vt[pares[p][1] - 1]), act = r[pares[p][0] - 1];
      if (act === '' || act === null || Math.abs(num(act) - nuevo) > 0.005 || typeof act !== 'number') { r[pares[p][0] - 1] = nuevo; res[pares[p][2]]++; }
    }
    var fv = String(vt[CV.FACTURA - 1] || '').trim(), fb = String(r[COL.FACTURA - 1] || '').trim();
    if (fv !== fb) { r[COL.FACTURA - 1] = fv; res.factura++; }
  }
  if (aplicar) {
    var col = function (c0, n) { var o = []; for (var k = 0; k < B.length; k++) { o.push(B[k].slice(c0 - 1, c0 - 1 + n)); } return o; };
    base.getRange(2, COL.FECHA, B.length, 3).setValues(col(COL.FECHA, 3));
    base.getRange(2, COL.FECHA, B.length, 2).setNumberFormat('dd/mm/yyyy');
    base.getRange(2, COL.UNIDAD, B.length, 1).setValues(col(COL.UNIDAD, 1));
    base.getRange(2, COL.ORIGEN, B.length, 1).setValues(col(COL.ORIGEN, 1));
    base.getRange(2, COL.MANO_OBRA, B.length, 5).setValues(col(COL.MANO_OBRA, 5));
    _limpiaCacheBase_();
  }
  return res;
}

function repararBase() {
  var ui = SpreadsheetApp.getUi();
  var plan = _reparaBase_(false);
  var cambios = plan.fecha + plan.mo + plan.he + plan.otros + plan.inst + plan.factura + plan.unidad + plan.origen;
  var txt = 'Renglones de BASE revisados: ' + plan.filas + '\n' +
    '- sin FECHA (se toma de VENTAS): ' + plan.fecha + '\n' +
    '- MANO DE OBRA a completar o corregir: ' + plan.mo + '\n- HORAS EXTRAS: ' + plan.he + '\n- OTROS COSTOS: ' + plan.otros + '\n- INSTALACIÓN: ' + plan.inst + '\n' +
    '- FACTURA distinta a la de VENTAS: ' + plan.factura + '\n' +
    '- sin UNIDAD (MT2, o PZ en serigrafia): ' + plan.unidad + '\n- sin ORIGEN (PROPIO): ' + plan.origen + '\n' +
    '- sin renglon equivalente en VENTAS (no se tocan): ' + plan.sinMatch + '\n\n' +
    (cambios ? '¿Aplicar estos cambios en BASE? VENTAS no se modifica.' : 'No hay nada que completar.');
  if (!cambios) { ui.alert('Reparar BASE', txt, ui.ButtonSet.OK); return plan; }
  if (ui.alert('Reparar BASE', txt, ui.ButtonSet.YES_NO) !== ui.Button.YES) { return plan; }
  var res = _reparaBase_(true);
  _bitacora_(_correoSeguro_(), 'REPARAR_BASE', JSON.stringify(res));
  diagnosticoBase();
  ui.alert('Reparar BASE', 'Listo. En la hoja BASE_REVISION quedan los renglones que siguen pendientes.', ui.ButtonSet.OK);
  return res;
}

/* Hoja BASE_REVISION: lo que sigue mal en BASE y el tablero no puede arreglar solo. */
function diagnosticoBase() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var filas = _leerBase_(), out = [['ID', 'FILA', 'PROBLEMA', 'DETALLE']];
  var anio = new Date().getFullYear(), conteo = { sinUnidad: 0, sinOrigen: 0 }, ids = {};
  for (var i = 0; i < filas.length; i++) {
    var f = filas[i];
    if (ids[f.id]) { out.push([f.id, f.fila, 'ID repetido', 'Tambien en la fila ' + ids[f.id]]); } else { ids[f.id] = f.fila; }
    if (!f.fecha) { out.push([f.id, f.fila, 'SIN FECHA', f.cliente + ' | ' + f.maquina + ' | ' + f.cant + ' ' + f.unidad + ' (no entra a las graficas por semana)']); }
    else {
      var a = Number(f.fecha.slice(0, 4));
      if (a > anio + 1 || a < 2024) { out.push([f.id, f.fila, 'FECHA improbable', f.fecha + ' | ' + f.cliente + ' (revisa el año)']); }
    }
    if (f.proceso === 'SERIGRAFIA' && /^(MT2|M2)$/i.test(String(f.uniRaw).trim())) { out.push([f.id, f.fila, 'Serigrafia en MT2', f.cant + ' ' + f.uniRaw + ' | ' + f.material + ' (el tablero lo cuenta en piezas)']); }
    if (f.mermaRaw < 0) { out.push([f.id, f.fila, 'Merma negativa', f.mermaRaw + ' (el tablero la cuenta como 0)']); }
    if (!f.uniRaw && f.cant > 0) { conteo.sinUnidad++; }
    if (!f.oriRaw && f.cant > 0) { conteo.sinOrigen++; }
  }
  if (conteo.sinUnidad) { out.push(['', '', 'Sin UNIDAD', conteo.sinUnidad + ' renglones: el tablero asume MT2 (PZ en serigrafia). "Reparar BASE desde VENTAS" los completa.']); }
  if (conteo.sinOrigen) { out.push(['', '', 'Sin ORIGEN', conteo.sinOrigen + ' renglones: el tablero asume PROPIO.']); }
  /* costos y factura de BASE contra VENTAS */
  try {
    var ventas = _leerVentas_(), porId = {}, dif = 0;
    for (var v = 0; v < ventas.length; v++) { porId[ventas[v].id] = ventas[v]; }
    for (var j = 0; j < filas.length; j++) {
      var g = filas[j], vt = porId[g.id];
      if (!vt || !(_mismoTexto_(g.cliente, vt.cliente) || _mismoTexto_(g.cliente, vt.proyecto))) { continue; }
      var difs = [];
      if (Math.abs(g.cMO - vt.mo) > 0.01) { difs.push('mano de obra ' + g.cMO + ' vs ' + vt.mo); }
      if (Math.abs(g.cHE - vt.hext) > 0.01) { difs.push('horas extras ' + g.cHE + ' vs ' + vt.hext); }
      if (Math.abs(g.cOtros - vt.otros) > 0.01) { difs.push('otros ' + g.cOtros + ' vs ' + vt.otros); }
      if (Math.abs(g.cInst - vt.inst) > 0.01) { difs.push('instalacion ' + g.cInst + ' vs ' + vt.inst); }
      if (String(g.factura || '') !== String(vt.factura || '')) { difs.push('factura "' + g.factura + '" vs "' + vt.factura + '"'); }
      if (difs.length) { dif++; if (dif <= 300) { out.push([g.id, g.fila, 'BASE distinta a VENTAS', difs.join(' | ')]); } }
    }
    if (dif > 300) { out.push(['', '', 'BASE distinta a VENTAS', 'Hay ' + dif + ' renglones distintos (se listan 300). Corre "Reparar BASE desde VENTAS".']); }
  } catch (e) { out.push(['', '', 'VENTAS', 'No se pudo comparar con VENTAS: ' + e.message]); }
  if (out.length === 1) { out.push(['', '', 'Sin pendientes', 'BASE esta completa.']); }
  var h = ss.getSheetByName('BASE_REVISION') || ss.insertSheet('BASE_REVISION');
  h.getRange(1, 1, Math.max(h.getLastRow(), 1), 4).clearContent();
  h.getRange(1, 1, out.length, 4).setValues(out);
  try { h.setFrozenRows(1); h.getRange(1, 1, 1, 4).setFontWeight('bold'); } catch (e2) { /* cosmetico */ }
  return out.length - 1;
}

/* ===================== ODP FALTANTES ===================== */
/* Revisa la columna ODP (H) de VENTAS: desde el numero mas bajo hasta el mas alto lista los
   consecutivos que no aparecen. Ignora lo que no es numero (vacios, "NA", "-", OP-2026-0001).
   Un numero muy aislado (a mas de 1000 del siguiente) se excluye del rango y se avisa: casi
   siempre es un error de captura que estiraria la lista a decenas de miles de falsos faltantes.
   Escribe el resultado en la hoja ODP_FALTANTES. Solo MASTER. */
function _rangosTexto_(arr) {
  var out = [], i = 0;
  while (i < arr.length) {
    var j = i;
    while (j + 1 < arr.length && arr[j + 1] === arr[j] + 1) { j++; }
    out.push(i === j ? String(arr[i]) : arr[i] + '-' + arr[j]);
    i = j + 1;
  }
  return out;
}

function _faltantesOdp_(vals) {
  var nums = {}, lista = [], raros = 0;
  for (var i = 0; i < vals.length; i++) {
    var t = String(vals[i][0] === null || vals[i][0] === undefined ? '' : vals[i][0]).trim();
    if (!t) { continue; }
    if (/^\d+$/.test(t)) { var n = Number(t); if (!nums[n]) { nums[n] = [i + 2]; lista.push(n); } else { nums[n].push(i + 2); } }
    else { raros++; }
  }
  lista.sort(function (a, b) { return a - b; });
  var aislados = [];
  while (lista.length > 1 && lista[lista.length - 1] - lista[lista.length - 2] > 1000) {
    var a = lista.pop(); aislados.push({ numero: a, filas: nums[a] });
  }
  var faltan = [];
  if (lista.length) { for (var k = lista[0]; k <= lista[lista.length - 1]; k++) { if (!nums[k]) { faltan.push(k); } } }
  return { minimo: lista.length ? lista[0] : null, maximo: lista.length ? lista[lista.length - 1] : null,
           distintos: lista.length, faltan: faltan, aislados: aislados, noNumericos: raros };
}

function listarOdpFaltantes() {
  var ses = _exigeMasterMenu_();
  var ui = SpreadsheetApp.getUi();
  var h = _hoja_(CFG.HOJA_VENTAS), ult = h.getLastRow();
  var vals = ult >= 2 ? h.getRange(2, CV.ODP, ult - 1, 1).getValues() : [];
  var r = _faltantesOdp_(vals);
  if (r.minimo === null) { ui.alert('ODP faltantes', 'No encontré números en la columna ODP de VENTAS.', ui.ButtonSet.OK); return; }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName('ODP_FALTANTES') || ss.insertSheet('ODP_FALTANTES');
  try { hoja.clearContents(); } catch (e) { hoja.getRange(1, 1, Math.max(hoja.getLastRow(), 1), 3).setValues([['', '', '']]); }
  var filas = [['ODP_FALTANTE', '', 'RESUMEN']];
  var resumen = ['Desde ' + r.minimo + ' hasta ' + r.maximo, r.distintos + ' numeros distintos presentes',
                 r.faltan.length + ' faltantes', r.noNumericos + ' celdas no numericas (vacias aparte)'];
  for (var a = 0; a < r.aislados.length; a++) {
    resumen.push('Excluido por aislado: ' + r.aislados[a].numero + ' (fila ' + r.aislados[a].filas.join(', ') + ')');
  }
  var total = Math.max(r.faltan.length, resumen.length);
  for (var i = 0; i < total; i++) { filas.push([i < r.faltan.length ? r.faltan[i] : '', '', i < resumen.length ? resumen[i] : '']); }
  hoja.getRange(1, 1, filas.length, 3).setValues(filas);
  _bitacora_(ses.correo, 'ODP_FALTANTES', r.faltan.length + ' faltantes entre ' + r.minimo + ' y ' + r.maximo);
  var rangos = _rangosTexto_(r.faltan), txt = rangos.slice(0, 60).join(', ') + (rangos.length > 60 ? ' ... (lista completa en la hoja ODP_FALTANTES)' : '');
  ui.alert('ODP faltantes', 'Desde ' + r.minimo + ' hasta ' + r.maximo + ': faltan ' + r.faltan.length + '.\n\n' +
    (r.aislados.length ? 'OJO: excluí ' + r.aislados.map(function (x) { return x.numero + ' (fila ' + x.filas.join(', ') + ')'; }).join(', ') +
      ' por estar muy lejos del resto; revisa si es un error de captura.\n\n' : '') + txt, ui.ButtonSet.OK);
}

/* ===================== RENOMBRAR MAQUINAS ===================== */
/* Nombre viejo -> nombre nuevo. Se aplica a BASE (MAQUINA), VENTAS (MAQUINA) y al catalogo
   MAQUINA de CATALOGOS. Menu Produccion > Renombrar maquinas (solo MASTER): muestra cuantos
   renglones cambian y pide confirmacion. Se puede repetir sin riesgo. El resto de las
   maquinas (por ejemplo PLOTTER DE CORTE) no se toca. */
var RENOMBRE_MAQUINAS = [
  ['2022_GRAN FORMATO_YASELAN KONICA 512i', 'GF_Chona'],
  ['2020_ALTA RESOLUCION (MIMAKI JV33)', 'HD_Mimaki'],
  ['2021_GRAN FORMATO_YASELAN KONICA 512i', 'GF_Juana'],
  ['2023_SERIGRAFIA', 'SERIGRAFIA_UV'],
  ['2017_GRAN FORMATO_YASELAN KONICA 512i', 'GF_Chona']   /* dos nombres viejos de la misma maquina */
];

function _clavePorNombre_(t) { return String(t === null || t === undefined ? '' : t).replace(/\s+/g, ' ').trim().toUpperCase(); }

/* Valores nuevos de una columna y cuantos cambiaron por cada nombre viejo. */
function _renombraColumna_(valores, mapa) {
  var nuevos = [], cambios = {}, total = 0;
  for (var i = 0; i < valores.length; i++) {
    var v = valores[i][0], k = _clavePorNombre_(v);
    if (mapa[k] !== undefined && String(v) !== mapa[k]) {
      nuevos.push([mapa[k]]); cambios[k] = (cambios[k] || 0) + 1; total++;
    } else { nuevos.push([v]); }
  }
  return { nuevos: nuevos, cambios: cambios, total: total };
}

function _limpiaCacheBase_() {
  var h = _hoja_(CFG.HOJA_BASE);
  CacheService.getScriptCache().removeAll([
    'base_v' + JG_SELLO.esquema + '_' + h.getLastRow(),
    'base_v' + JG_SELLO.esquema + '_' + (h.getLastRow() - 1)
  ]);
}

function renombrarMaquinas() {
  var ses = _exigeMasterMenu_();
  var ui = SpreadsheetApp.getUi();
  var mapa = {};
  for (var m = 0; m < RENOMBRE_MAQUINAS.length; m++) { mapa[_clavePorNombre_(RENOMBRE_MAQUINAS[m][0])] = RENOMBRE_MAQUINAS[m][1]; }
  var hb = _hoja_(CFG.HOJA_BASE), hv = _hoja_(CFG.HOJA_VENTAS), hc = _hoja_(CFG.HOJA_CATALOGOS);
  var ub = hb.getLastRow(), uv = hv.getLastRow(), uc = hc.getLastRow();
  var rb = ub >= 2 ? _renombraColumna_(hb.getRange(2, COL.MAQUINA, ub - 1, 1).getValues(), mapa) : { nuevos: [], cambios: {}, total: 0 };
  var rv = uv >= 2 ? _renombraColumna_(hv.getRange(2, CV.MAQUINA, uv - 1, 1).getValues(), mapa) : { nuevos: [], cambios: {}, total: 0 };
  /* catalogo: columna MAQUINA (se reconoce por su encabezado) */
  var colCat = 0, valsCat = [];
  var ancho = hc.getLastColumn();
  if (uc >= 1 && ancho >= 1) {
    var enc = hc.getRange(1, 1, 1, ancho).getValues()[0];
    for (var c = 0; c < enc.length; c++) { if (_normCat_(enc[c]) === 'MAQUINA') { colCat = c + 1; break; } }
    if (colCat && uc >= 2) { valsCat = hc.getRange(2, colCat, uc - 1, 1).getValues(); }
  }
  var nuevoCat = [], cambiosCat = 0, existentes = {};
  for (var e = 0; e < valsCat.length; e++) { var kx = _clavePorNombre_(valsCat[e][0]); if (kx) { existentes[kx] = true; } }
  var yaPuesto = {};
  for (var i = 0; i < valsCat.length; i++) {
    var v = valsCat[i][0], k = _clavePorNombre_(v);
    if (mapa[k] !== undefined) {
      var nn = _clavePorNombre_(mapa[k]);
      if (existentes[nn] || yaPuesto[nn]) { nuevoCat.push(['']); }   /* el nuevo ya esta: se quita el viejo */
      else { nuevoCat.push([mapa[k]]); yaPuesto[nn] = true; }
      cambiosCat++;
    } else { nuevoCat.push([v]); }
  }
  /* si los datos ya usaran un nombre nuevo que el catalogo no tiene, se agrega para que los formularios lo ofrezcan */
  if (colCat) {
    for (var j2 = 0; j2 < RENOMBRE_MAQUINAS.length; j2++) {
      var ko = _clavePorNombre_(RENOMBRE_MAQUINAS[j2][0]), nn2 = _clavePorNombre_(RENOMBRE_MAQUINAS[j2][1]);
      if ((rb.cambios[ko] || rv.cambios[ko]) && !existentes[nn2] && !yaPuesto[nn2]) {
        nuevoCat.push([RENOMBRE_MAQUINAS[j2][1]]); yaPuesto[nn2] = true; cambiosCat++;
      }
    }
  }
  var total = rb.total + rv.total + cambiosCat;
  if (!total) {
    ui.alert('Renombrar máquinas', 'No hay nada que renombrar: ningún renglón de BASE, VENTAS ni del catálogo tiene los nombres viejos (ya estaban cambiados).', ui.ButtonSet.OK);
    return 'sin cambios';
  }
  var lineas = [];
  for (var j = 0; j < RENOMBRE_MAQUINAS.length; j++) {
    var kk = _clavePorNombre_(RENOMBRE_MAQUINAS[j][0]);
    lineas.push('• ' + RENOMBRE_MAQUINAS[j][0] + '  →  ' + RENOMBRE_MAQUINAS[j][1] + '\n    BASE: ' + (rb.cambios[kk] || 0) + ' · VENTAS: ' + (rv.cambios[kk] || 0));
  }
  var r = ui.alert('Renombrar máquinas',
    'Se cambiarán ' + rb.total + ' renglones de BASE, ' + rv.total + ' de VENTAS y ' + cambiosCat + ' celda(s) del catálogo MAQUINA:\n\n' +
    lineas.join('\n') + '\n\nLas demás máquinas no se tocan. ¿Aplicar el cambio?', ui.ButtonSet.YES_NO);
  if (r !== ui.Button.YES) { return 'cancelado'; }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) { throw new Error('El sistema esta ocupado. Intenta de nuevo en unos segundos.'); }
  try {
    if (rb.total) { hb.getRange(2, COL.MAQUINA, rb.nuevos.length, 1).setValues(rb.nuevos); }
    if (rv.total) { hv.getRange(2, CV.MAQUINA, rv.nuevos.length, 1).setValues(rv.nuevos); }
    if (cambiosCat && colCat) { hc.getRange(2, colCat, nuevoCat.length, 1).setValues(nuevoCat); }
    _limpiaCacheBase_(); _limpiaCacheVentas_(); _limpiaCacheCatalogos_();
    _bitacora_(ses.correo, 'RENOMBRA_MAQUINAS', 'BASE=' + rb.total + ' VENTAS=' + rv.total + ' CATALOGO=' + cambiosCat);
  } finally { lock.releaseLock(); }
  ui.alert('Renombrar máquinas', 'Listo: ' + rb.total + ' renglones de BASE, ' + rv.total + ' de VENTAS y ' + cambiosCat +
    ' celda(s) del catálogo. Recarga el tablero para ver los nombres nuevos.', ui.ButtonSet.OK);
  return 'listo';
}

/* ===================== REVISION DE NOMBRES DE MAQUINA ===================== */
/* Compara los nombres de maquina que YA estan escritos en BASE y VENTAS contra el catalogo
   MAQUINA y los deja en la hoja MAQUINAS_REVISION, con cuantos renglones usa cada uno y, si
   parece el mismo, a cual del catalogo corresponde. No cambia ningun dato. Solo MASTER. */
function _normMaq_(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function _revisaMaquinas_(cat, base, ven) {
  var usos = {};
  function cuenta(lista, campo) {
    for (var i = 0; i < lista.length; i++) {
      var n = String(lista[i] || '').trim();
      if (!n || n === '(NO REPORTADA)') { continue; }
      var u = usos[n] || (usos[n] = { nombre: n, base: 0, ventas: 0 });
      u[campo]++;
    }
  }
  cuenta(base, 'base'); cuenta(ven, 'ventas');
  var enCat = {};
  for (var c = 0; c < cat.length; c++) { enCat[String(cat[c]).trim().toUpperCase()] = String(cat[c]).trim(); }
  var out = [];
  for (var k in usos) {
    if (!usos.hasOwnProperty(k)) { continue; }
    var u = usos[k], ok = !!enCat[u.nombre.toUpperCase()], sug = '';
    if (!ok) {
      var nn = _normMaq_(u.nombre);
      for (var j = 0; j < cat.length; j++) {
        var nc = _normMaq_(cat[j]);
        if (nc && nn && (nc === nn || nc.indexOf(nn) >= 0 || nn.indexOf(nc) >= 0)) { sug = String(cat[j]).trim(); break; }
      }
    }
    out.push({ nombre: u.nombre, enCatalogo: ok, base: u.base, ventas: u.ventas, sugerencia: sug });
  }
  out.sort(function (a, b) { return (a.enCatalogo === b.enCatalogo ? 0 : (a.enCatalogo ? 1 : -1)) || (b.base + b.ventas) - (a.base + a.ventas); });
  return out;
}

function revisarMaquinas() {
  var ses = _exigeMasterMenu_();
  var ui = SpreadsheetApp.getUi();
  var cat = _leerCatalogos_().MAQUINA || [];
  var base = _leerBase_(), ven = _leerVentas_();
  var r = _revisaMaquinas_(cat, base.map(function (x) { return x.maquina; }), ven.map(function (x) { return x.maquina; }));
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName('MAQUINAS_REVISION') || ss.insertSheet('MAQUINAS_REVISION');
  try { hoja.clearContents(); } catch (e) { /* hoja nueva */ }
  var filas = [['MAQUINA_EN_LOS_DATOS', 'EN_CATALOGO', 'RENGLONES_BASE', 'RENGLONES_VENTAS', 'PARECE_SER']];
  for (var i = 0; i < r.length; i++) { filas.push([r[i].nombre, r[i].enCatalogo ? 'SI' : 'NO', r[i].base, r[i].ventas, r[i].sugerencia]); }
  hoja.getRange(1, 1, filas.length, 5).setValues(filas);
  var fuera = r.filter(function (x) { return !x.enCatalogo; });
  _bitacora_(ses.correo, 'REVISA_MAQUINAS', fuera.length + ' fuera del catalogo de ' + r.length);
  ui.alert('Revision de máquinas',
    'Catálogo MAQUINA: ' + cat.length + ' máquinas. En los datos hay ' + r.length + ' nombres distintos; ' + fuera.length + ' no están en el catálogo.\n\n' +
    (fuera.length ? fuera.slice(0, 15).map(function (x) { return '• ' + x.nombre + ' (BASE ' + x.base + ', VENTAS ' + x.ventas + ')' + (x.sugerencia ? ' → ' + x.sugerencia : ''); }).join('\n') +
      (fuera.length > 15 ? '\n… (todo en la hoja MAQUINAS_REVISION)' : '') : 'Todos los nombres coinciden con el catálogo.') +
    '\n\nNo se cambió ningún dato.', ui.ButtonSet.OK);
}

function abrirTablero() {
  var html = HtmlService.createHtmlOutput(
    '<p style="font-family:Arial;font-size:13px">El tablero se abre como aplicacion web.<br><br>' +
    'Implementar &gt; Nueva implementacion &gt; Aplicacion web, y usar esa URL.</p>')
    .setWidth(380).setHeight(160);
  SpreadsheetApp.getUi().showModalDialog(html, JG_SELLO.nombre);
}

function verVersion() {
  var props = PropertiesService.getScriptProperties();
  SpreadsheetApp.getUi().alert(
    JG_SELLO.nombre + '\n\nVersion: ' + JG_SELLO.version +
    '\nLiberada: ' + JG_SELLO.liberada +
    '\nEsquema de datos (codigo): ' + JG_SELLO.esquema +
    '\nEsquema de datos (instalado): ' + (props.getProperty('esquema') || 'sin registrar'));
}

function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hechos = [];

  var base = ss.getSheetByName(CFG.HOJA_BASE);
  if (!base) {
    /* Una instalacion nueva no tiene BASE todavia: se crea vacia con sus
       encabezados. Si el script esta pegado en el Sheet equivocado, aqui se
       nota porque faltaran tambien CATALOGOS y las demas hojas. */
    base = ss.insertSheet(CFG.HOJA_BASE);
    base.setFrozenRows(1);
    hechos.push('Hoja BASE creada vacia.');
  }
  var ven = ss.getSheetByName(CFG.HOJA_VENTAS);
  if (!ven) { ven = ss.insertSheet(CFG.HOJA_VENTAS); hechos.push('Hoja VENTAS creada.'); }

  /* Una hoja importada trae solo las columnas del esquema con que se migro:
     se agregan las que falten ANTES de tocar encabezados. */
  _aseguraColumnas_(base, COL_N);
  _aseguraColumnas_(ven, CV_N);
  /* La migracion de esquema va ANTES de verificar encabezados: una hoja vieja
     con datos tiene menos encabezados y la verificacion la rechazaria. */
  migrarEsquema(base, ven);
  hechos.push(migrarEncabezados(base, ENCABEZADOS_BASE));

  var cat = ss.getSheetByName(CFG.HOJA_CATALOGOS);
  if (!cat) { throw new Error('No encuentro la hoja CATALOGOS.'); }
  hechos.push(asegurarCatalogosVenta(cat));
  hechos.push(_validaAcabados_(base, cat));
  hechos.push(fusionarCatalogosProduccion(ss, cat));
  _hojaCapacidad_();
  hechos.push('Hoja ' + CFG.HOJA_CAPACIDAD + ' lista (' + Object.keys(_leerCapacidades_()).length + ' maquinas con capacidad).');
  hechos.push(_agregaMaquinasCatalogo_(cat));
  hechos.push(_rellenaUsoMaq_(base));
  _limpiaCacheCatalogos_();

  /* VENTAS y TARIFAS. Si ya importaste la migracion, solo se verifican los
     encabezados; si no existen, se crean vacias. */
  hechos.push(migrarEncabezados(ven, ENCABEZADOS_VENTAS));
  ven.setFrozenRows(1);
  hechos.push(_validaVendedor_(ven, cat));
  hechos.push(_rellenaMermaPct_(ven));
  var tar = ss.getSheetByName(CFG.HOJA_TARIFAS);
  if (!tar) { tar = ss.insertSheet(CFG.HOJA_TARIFAS); hechos.push('Hoja TARIFAS creada.'); }
  hechos.push(migrarEncabezados(tar, ENCABEZADOS_TARIFAS));
  hechos.push(_migraMaterialesATarifas_(tar));
  _instalaIntranet_(hechos);
  try { hechos.push(ERP.instalar()); } catch (e) { hechos.push('ERP: no se pudo instalar (' + e.message + ').'); }   /* hojas de la intranet (ordenes, actividad, enlaces) */
  tar.setFrozenRows(1);
  hechos.push(_vincularOrdenes_());

  var bit = ss.getSheetByName(CFG.HOJA_BITACORA);
  if (!bit) {
    bit = ss.insertSheet(CFG.HOJA_BITACORA);
    hechos.push('Hoja BITACORA creada.');
  }
  hechos.push(migrarEncabezados(bit, ENCABEZADOS_BITACORA));
  bit.setFrozenRows(1);
  try {
    var p = bit.protect().setDescription('Bitacora append-only');
    p.removeEditors(p.getEditors());
    p.addEditor(Session.getEffectiveUser());
    hechos.push('Hoja BITACORA protegida.');
  } catch (e) { hechos.push('No se pudo proteger BITACORA: ' + e.message); }

  _limpiaCacheCatalogos_();
  hechos.push(_resumenCatalogos_());
  _bitacora_(_correoSeguro_(), 'INSTALACION', JG_SELLO.version + ' | ' + hechos.join(' '));

  try { SpreadsheetApp.getUi().alert('Instalacion\n\n' + hechos.join('\n')); } catch (e) {}
  return hechos;
}

function asegurarCatalogosVenta(cat) {
  /* Agrega a CATALOGOS las columnas nuevas de venta que falten. Nunca toca
     una columna que ya existe: si ya la editaste a mano, se respeta. */
  var ancho = Math.max(cat.getLastColumn(), 1);
  var encab = cat.getRange(1, 1, 1, ancho).getValues()[0];
  var existentes = {};
  for (var i = 0; i < encab.length; i++) {
    existentes[_normCat_(encab[i])] = true;
  }
  var agregadas = [];
  var col = (cat.getLastRow() >= 1 && encab.join('').length) ? ancho + 1 : 1;
  for (var nombre in CATALOGOS_VENTA) {
    if (!CATALOGOS_VENTA.hasOwnProperty(nombre) || existentes[_normCat_(nombre)]) { continue; }
    var lista = CATALOGOS_VENTA[nombre];
    var datos = [[nombre]];
    for (var j = 0; j < lista.length; j++) { datos.push([lista[j]]); }
    cat.getRange(1, col, datos.length, 1).setValues(datos);
    agregadas.push(nombre);
    col++;
  }
  return agregadas.length
    ? 'Catalogos agregados a CATALOGOS: ' + agregadas.join(', ') + '.'
    : 'Catalogos de venta ya existian.';
}

function fusionarCatalogosProduccion(ss, cat) {
  /* Si importaste la hoja CATALOGOS_PRODUCCION (la trae BASE_migracion.xlsx),
     sus valores se AGREGAN a CATALOGOS: columnas que falten y valores que no
     existan. Nunca se borra ni se cambia nada de lo que ya hay. */
  var src = ss.getSheetByName('CATALOGOS_PRODUCCION');
  if (!src) { return 'Sin hoja CATALOGOS_PRODUCCION: catalogos de produccion sin cambios.'; }
  var ult = src.getLastRow(), anc = src.getLastColumn();
  if (ult < 2 || anc < 1) { return 'CATALOGOS_PRODUCCION esta vacia.'; }
  var datos = src.getRange(1, 1, ult, anc).getValues();
  var agregados = [];
  for (var c = 0; c < anc; c++) {
    var nombre = String(datos[0][c] || '').trim().toUpperCase();
    if (!nombre) { continue; }
    var ancho = Math.max(cat.getLastColumn(), 1);
    var encab = cat.getRange(1, 1, 1, ancho).getValues()[0];
    var col = 0;
    for (var k = 0; k < encab.length; k++) {
      if (_normCat_(encab[k]) === _normCat_(nombre)) { col = k + 1; break; }
    }
    if (!col) {
      col = encab.join('') === '' ? 1 : ancho + 1;
      cat.getRange(1, col).setValue(nombre);
    }
    var alto = Math.max(cat.getLastRow(), 1);
    var actuales = cat.getRange(1, col, alto, 1).getValues();
    var existen = {};
    var ultima = 1;
    for (var r = 1; r < actuales.length; r++) {
      var v = String(actuales[r][0] || '').trim();
      if (v) { existen[v.toUpperCase()] = true; ultima = r + 1; }
    }
    var nuevos = [];
    for (var f = 1; f < datos.length; f++) {
      var x = String(datos[f][c] || '').trim();
      if (x && !existen[x.toUpperCase()]) { existen[x.toUpperCase()] = true; nuevos.push([x]); }
    }
    if (nuevos.length) {
      cat.getRange(ultima + 1, col, nuevos.length, 1).setValues(nuevos);
      agregados.push(nombre + ' (+' + nuevos.length + ')');
    }
  }
  return agregados.length
    ? 'Catalogos de produccion fusionados: ' + agregados.join(', ') + '.'
    : 'Catalogos de produccion ya estaban completos.';
}

/* Letra de columna de la hoja (1 = A, 27 = AA). */
function _letra_(n) {
  var s = '';
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

/* % de merma de un renglon de VENTAS = 1 - M2_PROYECTO / M2_REALES (columnas
   N y O), la misma cuenta de la hoja original. Es una FORMULA: si corriges un
   metraje a mano, el porcentaje se recalcula solo. */
function _formulaMerma_(fila) {
  var n = _letra_(CV.M2_PROYECTO) + fila, o = _letra_(CV.M2_REALES) + fila;
  return '=IF(AND(' + n + '>0,' + o + '>0),1-' + n + '/' + o + ',"")';
}

function _rellenaMermaPct_(ven) {
  /* Repara hojas donde la columna ya heredo la validacion de VENDEDOR. */
  _sinValidacion_(ven, CV.MERMA_PCT, 1);
  var ult = ven.getLastRow();
  if (ult < 2) { return 'MERMA_PCT: sin renglones todavia.'; }
  var rng = ven.getRange(2, CV.MERMA_PCT, ult - 1, 1);
  var act = rng.getFormulas();
  var out = [], nuevos = 0;
  for (var i = 0; i < act.length; i++) {
    if (act[i][0]) { out.push([act[i][0]]); } else { out.push([_formulaMerma_(i + 2)]); nuevos++; }
  }
  if (nuevos) { rng.setFormulas(out); rng.setNumberFormat('0.00%'); }
  return 'MERMA_PCT: ' + nuevos + ' formulas agregadas (1 - M2_PROYECTO / M2_REALES).';
}

/* Las tres columnas de acabados llevan la MISMA lista desplegable, leida del
   catalogo ACABADO: agregar un acabado nuevo es escribirlo en CATALOGOS. */
function _validaAcabados_(base, cat) {
  try {
    var ancho = Math.max(cat.getLastColumn(), 1);
    var encab = cat.getRange(1, 1, 1, ancho).getValues()[0];
    var col = 0;
    for (var i = 0; i < encab.length; i++) {
      if (_normCat_(encab[i]) === 'ACABADO') { col = i + 1; break; }
    }
    if (!col) { return 'No hay columna ACABADO en CATALOGOS: listas de acabados sin crear.'; }
    var filas = Math.max(base.getMaxRows() - 1, 1);
    var regla = SpreadsheetApp.newDataValidation()
      .requireValueInRange(cat.getRange(2, col, 300, 1), true)
      .setAllowInvalid(false)
      .setHelpText('Elige un acabado de la lista. Para agregar uno nuevo, anadelo en CATALOGOS, columna ACABADO.')
      .build();
    base.getRange(2, COL.ACABADOS_1, filas, 3).setDataValidation(regla);
    return 'Listas desplegables de ACABADOS_1 a 3 listas en BASE.';
  } catch (e) {
    return 'No se pudieron crear las listas de acabados: ' + e.message;
  }
}

function _colPorNombre_(hoja, nombre) {
  var ancho = hoja.getLastColumn();
  if (ancho < 1) { return 0; }
  var encab = hoja.getRange(1, 1, 1, ancho).getValues()[0];
  for (var i = 0; i < encab.length; i++) {
    if (String(encab[i] || '').trim().toUpperCase() === nombre) { return i + 1; }
  }
  return 0;
}

/* Cuantos valores tiene cada catalogo y cuales faltan: es lo primero que hay
   que mirar cuando un formulario "no muestra" algo. */
function _resumenCatalogos_() {
  var c = _leerCatalogos_();
  var obligatorios = ['MAQUINA', 'PROCESO', 'MATERIAL', 'UNIDAD', 'ORIGEN'];
  var todos = obligatorios.concat(['OPERADOR', 'TURNO', 'REIMPRESION', 'MOTIVO_PARO',
    'VENDEDOR', 'METODO_PAGO', 'ESTATUS_COBRO', 'TIPO_PROYECTO', 'ACABADO']);
  var partes = [], faltan = [];
  for (var i = 0; i < todos.length; i++) {
    var n = (c[todos[i]] || []).length;
    partes.push(todos[i] + ' ' + n);
    if (!n && obligatorios.indexOf(todos[i]) >= 0) { faltan.push(todos[i]); }
  }
  return 'Catalogos leidos: ' + partes.join(', ') + '.' +
    (faltan.length ? ' FALTAN O ESTAN VACIOS: ' + faltan.join(', ') + '.' : '');
}

/* Menu: fuerza a releer CATALOGOS y TARIFAS y dice que encontro. */
function refrescarCatalogos() {
  _limpiaCacheCatalogos_();
  var msg = _resumenCatalogos_();
  try { SpreadsheetApp.getUi().alert('Catalogos', msg + '\n\nRecarga la pagina del tablero para ver los cambios.', SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
  return msg;
}

/* Disparador simple: al editar a mano CATALOGOS o TARIFAS se vacia la memoria,
   asi que un vendedor, maquina u operador nuevo aparece en los formularios sin
   esperar. (Los disparadores simples no corren cuando edita un script.) */
function onEdit(e) {
  try {
    var n = (e && e.range) ? e.range.getSheet().getName() : '';
    if (n === CFG.HOJA_CATALOGOS || n === CFG.HOJA_TARIFAS || n === CFG.HOJA_CAPACIDAD || n === 'ACCESOS') { _limpiaCacheCatalogos_(); }
  } catch (err) { /* nunca estorba la edicion */ }
}

function _aseguraColumnas_(hoja, n) {
  var max = hoja.getMaxColumns();
  if (max < n) {
    hoja.insertColumnsAfter(max, n - max);
    _sinValidacion_(hoja, max + 1, n - max);
  }
}

/* Una columna insertada HEREDA el formato y la validacion de la de su
   izquierda (por ejemplo, la lista desplegable de VENDEDOR). Si no se limpia,
   escribir ahi un porcentaje o una formula falla con "Elige un vendedor de la
   lista". Se limpia en toda la columna, encabezado incluido. */
function _sinValidacion_(hoja, col, cuantas) {
  hoja.getRange(1, col, hoja.getMaxRows(), cuantas).clearDataValidations();
}

/* La columna VENDEDOR de VENTAS se captura a mano en el Sheet: se le pone una
   lista desplegable que lee del catalogo, asi no se escriben nombres
   distintos para la misma persona y un vendedor nuevo (alta en CATALOGOS,
   columna VENDEDOR) aparece solo en la lista. */
function _validaVendedor_(ven, cat) {
  try {
    var ancho = Math.max(cat.getLastColumn(), 1);
    var encab = cat.getRange(1, 1, 1, ancho).getValues()[0];
    var col = 0;
    for (var i = 0; i < encab.length; i++) {
      if (_normCat_(encab[i]) === 'VENDEDOR') { col = i + 1; break; }
    }
    if (!col) { return 'No hay columna VENDEDOR en CATALOGOS: lista desplegable sin crear.'; }
    var filas = Math.max(ven.getMaxRows() - 1, 1);
    var regla = SpreadsheetApp.newDataValidation()
      .requireValueInRange(cat.getRange(2, col, 300, 1), true)
      .setAllowInvalid(false)
      .setHelpText('Elige un vendedor de la lista. Para agregar uno nuevo, anadelo en CATALOGOS, columna VENDEDOR.')
      .build();
    ven.getRange(2, CV.VENDEDOR, filas, 1).setDataValidation(regla);
    return 'Lista desplegable de VENDEDOR lista en VENTAS.';
  } catch (e) {
    return 'No se pudo crear la lista desplegable de VENDEDOR: ' + e.message;
  }
}

/* Rellena ORDEN en BASE a partir de VENTAS: ambos renglones nacieron de la
   misma celda del Excel original (CELDA_ORIGEN), asi que empatan sin
   adivinar. Solo escribe donde ORDEN esta vacio. Se puede correr las veces
   que sea necesario. */
function _vincularOrdenes_() {
  var base = _hoja_(CFG.HOJA_BASE), ven = _hoja_(CFG.HOJA_VENTAS);
  var ub = base.getLastRow(), uv = ven.getLastRow();
  if (ub < 2 || uv < 2) { return 'Vinculo ORDEN: sin datos en BASE o VENTAS todavia.'; }
  var vv = ven.getRange(2, 1, uv - 1, Math.min(CV_N, ven.getMaxColumns())).getValues();
  var porCelda = {};
  for (var i = 0; i < vv.length; i++) {
    var celda = String(vv[i][CV.CELDA_ORIGEN - 1] || '').trim();
    var orden = String(vv[i][CV.ODC - 1] || vv[i][CV.ODP - 1] || '').trim();
    if (celda && orden) { porCelda[celda] = orden; }
  }
  var bv = base.getRange(2, 1, ub - 1, Math.min(COL_N, base.getMaxColumns())).getValues();
  var out = [], nuevos = 0;
  for (var j = 0; j < bv.length; j++) {
    var actual = String(bv[j][COL.ORDEN - 1] || '').trim();
    var cb = String(bv[j][COL.CELDA_ORIGEN - 1] || '').trim();
    if (!actual && cb && porCelda[cb]) { out.push([porCelda[cb]]); nuevos++; }
    else { out.push([bv[j][COL.ORDEN - 1] === undefined ? '' : bv[j][COL.ORDEN - 1]]); }
  }
  if (nuevos) {
    base.getRange(2, COL.ORDEN, out.length, 1).setValues(out);
    CacheService.getScriptCache().removeAll(['base_v' + JG_SELLO.esquema + '_' + ub]);
  }
  return 'Vinculo ORDEN: ' + nuevos + ' renglones de produccion ligados a su venta.';
}

function vincularOrdenes() {
  var msg = _vincularOrdenes_();
  _bitacora_(_correoSeguro_(), 'VINCULO_ORDENES', msg);
  try { SpreadsheetApp.getUi().alert(msg); } catch (e) {}
  return msg;
}

function migrarEncabezados(hoja, esperados) {
  /* Migracion EXPLICITA. "Crear la hoja si no existe" miente: una hoja que
     ya existe con encabezados viejos pasa la prueba y luego el codigo nuevo
     escribe en columnas que significan otra cosa. */
  var ancho = Math.max(hoja.getLastColumn(), esperados.length);
  var actual = hoja.getLastRow() >= 1
    ? hoja.getRange(1, 1, 1, ancho).getValues()[0]
    : [];
  var difiere = false;
  for (var i = 0; i < esperados.length; i++) {
    if (String(actual[i] || '').trim().toUpperCase() !== esperados[i]) { difiere = true; break; }
  }
  if (!difiere) { return 'Encabezados de "' + hoja.getName() + '" correctos.'; }
  if (hoja.getLastRow() > 1) {
    throw new Error('Los encabezados de "' + hoja.getName() + '" no coinciden con el esquema ' +
      JG_SELLO.esquema + ' y la hoja YA TIENE DATOS. Esperado: ' + esperados.join(' | ') +
      '. Encontrado: ' + actual.slice(0, esperados.length).join(' | ') +
      '. Hay que migrar a mano antes de continuar.');
  }
  hoja.getRange(1, 1, 1, esperados.length).setValues([esperados]);
  return 'Encabezados de "' + hoja.getName() + '" escritos.';
}

function migrarEsquema(base, ven) {
  var props = PropertiesService.getScriptProperties();
  var actual = Number(props.getProperty('esquema') || 0);
  if (actual === 0) { props.setProperty('esquema', '1'); actual = 1; }
  if (actual < 2) {
    /* v1 -> v2: TURNO, OPERADOR y REIMPRESION al final (columnas 18 a 20).
       Solo se escriben los encabezados si esas celdas estan vacias: nunca
       se pisa nada. Los renglones viejos quedan con esas columnas en blanco. */
    if (base) {
      var rng = base.getRange(1, COL.TURNO, 1, 3);
      var v = rng.getValues()[0];
      if (!v[0] && !v[1] && !v[2]) {
        rng.setValues([['TURNO', 'OPERADOR', 'REIMPRESION']]);
      }
    }
    props.setProperty('esquema', '2');
    actual = 2;
  }
  if (actual < 3) {
    /* v2 -> v3: hojas VENTAS y TARIFAS. Las crea o verifica instalar(); aqui
       solo se registra el peldano. */
    props.setProperty('esquema', '3');
    actual = 3;
  }
  if (actual < 4) {
    /* v3 -> v4: ORDEN al final de BASE y VENDEDOR al final de VENTAS. Solo se
       escribe el encabezado si la celda esta vacia. Los renglones viejos
       quedan en blanco; ORDEN se rellena con vincularOrdenes(). */
    if (base) {
      var cb = base.getRange(1, COL.ORDEN);
      if (!cb.getValue()) { cb.setValue('ORDEN'); }
    }
    /* VENTAS cambia de forma en la v5, asi que aqui se busca POR NOMBRE y se
       agrega al final: una posicion fija escribiria sobre otra columna. */
    if (ven && ven.getLastRow() >= 1 && !_colPorNombre_(ven, 'VENDEDOR')) {
      var ult = ven.getLastColumn();
      if (ven.getMaxColumns() <= ult) { ven.insertColumnsAfter(ven.getMaxColumns(), 1); }
      _sinValidacion_(ven, ult + 1, 1);
      ven.getRange(1, ult + 1).setValue('VENDEDOR');
    }
    props.setProperty('esquema', '4');
    actual = 4;
  }
  if (actual < 5) {
    /* v4 -> v5: se QUITA la columna MODULO de VENTAS. Se busca por nombre; los
       datos de las demas columnas (vendedores capturados incluidos) se recorren
       solos hacia la izquierda. Si ya no existe, no hace nada. */
    if (ven && ven.getLastRow() >= 1) {
      var cm = _colPorNombre_(ven, 'MODULO');
      if (cm) { ven.deleteColumn(cm); }
    }
    props.setProperty('esquema', '5');
    actual = 5;
  }
  if (actual < 6) {
    /* v5 -> v6: ACABADOS_1 a 3 al final de BASE y MERMA_PCT al final de VENTAS.
       Solo se escriben encabezados en celdas vacias. Las formulas de MERMA_PCT
       las pone instalar() con _rellenaMermaPct_. */
    if (base && base.getLastRow() >= 1) {
      var ra = base.getRange(1, COL.ACABADOS_1, 1, 3);
      var va = ra.getValues()[0];
      if (!va[0] && !va[1] && !va[2]) { ra.setValues([['ACABADOS_1', 'ACABADOS_2', 'ACABADOS_3']]); }
    }
    if (ven && ven.getLastRow() >= 1 && !_colPorNombre_(ven, 'MERMA_PCT')) {
      var ultV = ven.getLastColumn();
      if (ven.getMaxColumns() <= ultV) { ven.insertColumnsAfter(ven.getMaxColumns(), 1); }
      _sinValidacion_(ven, ultV + 1, 1);
      ven.getRange(1, ultV + 1).setValue('MERMA_PCT');
    }
    props.setProperty('esquema', '6');
    actual = 6;
  }
  if (actual < 7) {
    /* v6 -> v7: %_USO_MAQ al final de BASE (columna 25). Solo se escribe el encabezado si la
       celda esta vacia. Las formulas las pone instalar() con _rellenaUsoMaq_. */
    if (base && base.getLastRow() >= 1 && base.getMaxColumns() >= COL.USO_MAQ) {
      var cu = base.getRange(1, COL.USO_MAQ);
      if (!cu.getValue()) { cu.setValue('%_USO_MAQ'); }
    }
    props.setProperty('esquema', '7');
    actual = 7;
  }
  if (actual < 8) {
    /* v7 -> v8: costos y factura por renglon de produccion (columnas 26 a 30). Solo se escriben los
       encabezados vacios; los datos los completa el menu "Reparar BASE desde VENTAS". */
    if (base && base.getLastRow() >= 1 && base.getMaxColumns() >= COL.FACTURA) {
      var nombres8 = ['MANO DE OBRA', 'HORAS EXTRAS', 'OTROS COSTOS', 'INSTALACIÓN', 'FACTURA'];
      for (var k8 = 0; k8 < nombres8.length; k8++) {
        var c8 = base.getRange(1, COL.MANO_OBRA + k8);
        if (!c8.getValue()) { c8.setValue(nombres8[k8]); }
      }
    }
    props.setProperty('esquema', '8');
    actual = 8;
  }
  /* Peldanos futuros van aqui, siempre con if (actual < n), nunca de un salto:
     una instalacion puede estar dos o tres versiones atras. */
  return Number(props.getProperty('esquema'));
}

function _correoSeguro_() {
  try {
    return String(Session.getActiveUser().getEmail() || 'desconocido');
  } catch (e) { return 'desconocido'; }
}
