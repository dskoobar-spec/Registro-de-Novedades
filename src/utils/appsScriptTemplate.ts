/**
 * Código listo para copiar en Google Apps Script (archivo nuevo: ApiBridgeISS.gs).
 * Habilita la sincronización bidireccional (lectura y escritura) con:
 * - Canal 1: Hoja "Control Marítimo" (Charter Agent & Husbandry Agent)
 * - Canal 2: Hoja "Registro General" y "Pegar Correo" (Requerimientos + correos)
 * - Módulos opcionales: Finanzas (Financiero.gs) y Combustible (Combustible.gs)
 */
export const APPS_SCRIPT_BRIDGE_CODE = `/**
 * ============================================================================
 * ISS MARINE — API BRIDGE BIDIRECCIONAL (ApiBridgeISS.gs)
 * ============================================================================
 * INSTRUCCIONES (3 PASOS):
 * 1. En tu proyecto de Apps Script (donde están Code.gs y Dashboard.html),
 *    crea un archivo nuevo llamado "ApiBridgeISS.gs" y pega todo este código.
 * 2. En Code.gs, borra o comenta las últimas 3 líneas de "function doGet(e)"
 *    (este archivo incluye un doGet inteligente que sigue abriendo tu Dashboard
 *    normal cuando entras desde el navegador y responde JSON cuando recibe ?api=1).
 * 3. Haz clic en Implementar -> Administrar implementaciones -> Editar (lápiz)
 *    -> Versión: Nueva versión -> Implementar (la URL /exec sigue siendo la misma).
 */

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (params.api === '1' || params.action) {
    return issApiHandleGet_(params);
  }
  return HtmlService.createTemplateFromFile('Dashboard')
    .evaluate()
    .setTitle('Registro General ISS')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    return issApiHandlePost_(body);
  } catch (err) {
    return issJsonResponse_({
      ok: false,
      error: String(err && err.message ? err.message : err)
    });
  }
}

function issJsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function issApiHandleGet_(params) {
  try {
    var action = String(params.action || 'getAll');
    if (action === 'ping') {
      return issJsonResponse_({
        ok: true,
        bridge: 'ISS-BRIDGE-V1',
        serverTime: new Date().toISOString()
      });
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var barcos = issReadBarcos_(ss);
    var pendientes = issReadPendientes_(ss);
    var finanzas = null;
    var combustible = null;

    try {
      if (typeof finObtenerDatos === 'function') {
        var finRaw = finObtenerDatos();
        finanzas = typeof finRaw === 'string' ? JSON.parse(finRaw) : finRaw;
      }
    } catch (_) {}

    try {
      if (typeof combObtenerDatos === 'function') {
        var combRaw = combObtenerDatos();
        var combParsed = typeof combRaw === 'string' ? JSON.parse(combRaw) : combRaw;
        combustible = combParsed && combParsed.data ? combParsed.data : combParsed;
      }
    } catch (_) {}

    return issJsonResponse_({
      ok: true,
      bridge: 'ISS-BRIDGE-V1',
      serverTime: new Date().toISOString(),
      barcos: barcos,
      pendientes: pendientes,
      finanzas: finanzas,
      combustible: combustible
    });
  } catch (err) {
    return issJsonResponse_({
      ok: false,
      error: String(err && err.message ? err.message : err)
    });
  }
}

function issReadBarcos_(ss) {
  var hoja = ss.getSheetByName(CONFIG_BARCOS.HOJA_NOMBRE);
  if (!hoja) return [];
  var datos = hoja.getDataRange().getValues();
  var barcos = [];
  for (var i = CONFIG_BARCOS.FILA_INICIO - 1; i < datos.length; i++) {
    var f = datos[i];
    if (f[CONFIG_BARCOS.COL_BUQUE - 1]) {
      barcos.push({
        sheetRow: i + 1,
        buque: f[CONFIG_BARCOS.COL_BUQUE - 1],
        puerto: f[CONFIG_BARCOS.COL_PUERTO - 1],
        terminal: f[CONFIG_BARCOS.COL_TERMINAL - 1],
        estatus: f[CONFIG_BARCOS.COL_ESTATUS - 1],
        tipoAG: String(f[CONFIG_BARCOS.COL_TIPO_AG - 1] || ''),
        trb: f[CONFIG_BARCOS.COL_TRB - 1],
        imo: f[CONFIG_BARCOS.COL_IMO - 1],
        loa: f[CONFIG_BARCOS.COL_LOA - 1],
        beam: f[CONFIG_BARCOS.COL_BEAM - 1],
        pda: f[CONFIG_BARCOS.COL_PDA - 1],
        job: f[CONFIG_BARCOS.COL_JOB - 1],
        daDesk: f[CONFIG_BARCOS.COL_DA_DESK - 1],
        categoria: f[CONFIG_BARCOS.COL_CATEGORIA - 1],
        operacion: f[CONFIG_BARCOS.COL_OPERACION - 1],
        producto: f[CONFIG_BARCOS.COL_PRODUCTO - 1],
        eta: f[CONFIG_BARCOS.COL_ETA - 1],
        etb: f[CONFIG_BARCOS.COL_ETB - 1],
        etd: f[CONFIG_BARCOS.COL_ETD - 1],
        anticipo: f[CONFIG_BARCOS.COL_ANTICIPO - 1],
        sistema: f[CONFIG_BARCOS.COL_SISTEMA - 1],
        bitacora: f[CONFIG_BARCOS.COL_BITACORA - 1]
      });
    }
  }
  return barcos;
}

function issReadPendientes_(ss) {
  var hoja = ss.getSheetByName(CONFIG_REQ.HOJA_NOMBRE);
  if (!hoja) return [];
  var datos = hoja.getDataRange().getValues();
  var pendientes = [];
  for (var i = CONFIG_REQ.FILA_INICIO - 1; i < datos.length; i++) {
    var f = datos[i];
    if (f[CONFIG_REQ.COL_STATUS - 1] || f[CONFIG_REQ.COL_ASUNTO - 1]) {
      pendientes.push({
        sheetRow: i + 1,
        status: f[CONFIG_REQ.COL_STATUS - 1] || 'EN PROCESO',
        fechaRecep: f[CONFIG_REQ.COL_FECHA_RECEP - 1] || '',
        fechaFin: f[CONFIG_REQ.COL_FECHA_FIN - 1] || '',
        tiempoResp: f[CONFIG_REQ.COL_TIEMPO_RESP - 1] || '',
        tipo: f[CONFIG_REQ.COL_TIPO - 1] || 'OPERACIONES',
        asunto: f[CONFIG_REQ.COL_ASUNTO - 1] || '',
        requerimiento: f[CONFIG_REQ.COL_REQ - 1] || '',
        observacion: f[CONFIG_REQ.COL_OBS_HISTORIAL - 1] || ''
      });
    }
  }
  return pendientes;
}

function issParseDateForSheet_(val) {
  if (!val) return '';
  var s = String(val).trim();
  if (!s || s.toUpperCase() === 'TBC') return s || 'TBC';
  var m = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})(?:[T\\s](\\d{2}):(\\d{2}))?/);
  if (m) {
    return new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4] || 0),
      Number(m[5] || 0)
    );
  }
  var parsed = new Date(s);
  return isNaN(parsed.getTime()) ? s : parsed;
}

function issApiHandlePost_(body) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var action = String(body.action || '');
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'upsertVessel') {
      return issJsonResponse_(issUpsertVessel_(ss, body.vessel || {}));
    }

    if (action === 'upsertRequirement' || action === 'pasteEmail') {
      return issJsonResponse_(issUpsertRequirement_(ss, body.requirement || {}, body.rawEmail || ''));
    }

    if (action === 'saveFinanceService' && typeof finCrearServicio === 'function') {
      var svc = body.service || {};
      var resFin = body.isEdit && typeof finActualizarServicioSimple === 'function'
        ? finActualizarServicioSimple(svc.id, svc)
        : finCrearServicio(svc);
      return issJsonResponse_({ ok: true, result: resFin });
    }

    if (action === 'addFinanceMovement' && typeof finRegistrarMovimiento === 'function') {
      var resMov = finRegistrarMovimiento(body.movement || {});
      return issJsonResponse_({ ok: true, result: resMov });
    }

    if (action === 'annulFinanceMovement' && typeof finAnularMovimiento === 'function') {
      finAnularMovimiento(body.movementId, body.reason || 'Anulado desde web');
      return issJsonResponse_({ ok: true });
    }

    if (action === 'classifyFinanceMovement' && typeof finClasificarMovimientoISS === 'function') {
      finClasificarMovimientoISS(body.movementId, body.category);
      return issJsonResponse_({ ok: true });
    }

    if (action === 'saveVehicleRecord' && typeof combGuardarRegistro === 'function') {
      var resVeh = combGuardarRegistro(body.kind, body.record || {});
      return issJsonResponse_({ ok: true, result: resVeh });
    }

    return issJsonResponse_({ ok: false, error: 'Acción no soportada: ' + action });
  } finally {
    lock.releaseLock();
  }
}

function issUpsertVessel_(ss, v) {
  var hoja = ss.getSheetByName(CONFIG_BARCOS.HOJA_NOMBRE);
  if (!hoja) throw new Error('No se encontró la hoja ' + CONFIG_BARCOS.HOJA_NOMBRE);

  var targetRow = Number(v.sheetRow || 0);
  if (targetRow < CONFIG_BARCOS.FILA_INICIO) {
    var datos = hoja.getDataRange().getValues();
    var targetBuque = String(v.buque || '').trim().toUpperCase();
    var targetJob = String(v.job || '').trim().toUpperCase();
    for (var i = CONFIG_BARCOS.FILA_INICIO - 1; i < datos.length; i++) {
      var rowBuque = String(datos[i][CONFIG_BARCOS.COL_BUQUE - 1] || '').trim().toUpperCase();
      var rowJob = String(datos[i][CONFIG_BARCOS.COL_JOB - 1] || '').trim().toUpperCase();
      if ((targetJob && rowJob === targetJob) || (targetBuque && rowBuque === targetBuque)) {
        targetRow = i + 1;
        break;
      }
    }
  }

  if (targetRow < CONFIG_BARCOS.FILA_INICIO) {
    targetRow = Math.max(hoja.getLastRow() + 1, CONFIG_BARCOS.FILA_INICIO);
  }

  hoja.getRange(targetRow, CONFIG_BARCOS.COL_BUQUE).setValue(v.buque || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_PUERTO).setValue(v.puerto || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_TERMINAL).setValue(v.terminal || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_ESTATUS).setValue(String(v.estatus || 'NOMINADO').toUpperCase());
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_TIPO_AG).setValue(v.division || 'Charter Agent');
  if (v.grt !== undefined) hoja.getRange(targetRow, CONFIG_BARCOS.COL_TRB).setValue(v.grt || '');
  if (v.imo !== undefined) hoja.getRange(targetRow, CONFIG_BARCOS.COL_IMO).setValue(v.imo || '');
  if (v.loa !== undefined) hoja.getRange(targetRow, CONFIG_BARCOS.COL_LOA).setValue(v.loa || '');
  if (v.beam !== undefined) hoja.getRange(targetRow, CONFIG_BARCOS.COL_BEAM).setValue(v.beam || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_JOB).setValue(v.job || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_DA_DESK).setValue(v.daDesk || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_OPERACION).setValue(v.operacion || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_PRODUCTO).setValue(v.cantidad || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_ETA).setValue(issParseDateForSheet_(v.eta));
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_ETB).setValue(issParseDateForSheet_(v.etb));
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_ETD).setValue(issParseDateForSheet_(v.etd));
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_ANTICIPO).setValue(v.anticipo || '');
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_SISTEMA).setValue(Boolean(v.sistemaActualizado));
  hoja.getRange(targetRow, CONFIG_BARCOS.COL_BITACORA).setValue(v.bitacora || '');

  SpreadsheetApp.flush();
  return { ok: true, row: targetRow };
}

function issUpsertRequirement_(ss, r, rawEmail) {
  var hoja = ss.getSheetByName(CONFIG_REQ.HOJA_NOMBRE);
  if (!hoja) throw new Error('No se encontró la hoja ' + CONFIG_REQ.HOJA_NOMBRE);

  var targetRow = Number(r.sheetRow || 0);
  if (targetRow < CONFIG_REQ.FILA_INICIO) {
    var datos = hoja.getDataRange().getValues();
    var targetAsunto = String(r.asunto || '').trim().toUpperCase();
    for (var i = CONFIG_REQ.FILA_INICIO - 1; i < datos.length; i++) {
      var rowAsunto = String(datos[i][CONFIG_REQ.COL_ASUNTO - 1] || '').trim().toUpperCase();
      if (targetAsunto && rowAsunto === targetAsunto) {
        targetRow = i + 1;
        break;
      }
    }
  }

  if (targetRow < CONFIG_REQ.FILA_INICIO) {
    targetRow = typeof obtenerPrimeraFilaDisponible === 'function'
      ? obtenerPrimeraFilaDisponible(hoja)
      : Math.max(hoja.getLastRow() + 1, CONFIG_REQ.FILA_INICIO);
  }

  var statusVal = String(r.estatus || 'EN PROCESO').toUpperCase();
  var fechaRecep = issParseDateForSheet_(r.fecha) || new Date();
  var fechaFin = r.fechaFin ? issParseDateForSheet_(r.fechaFin) : '';
  var tiempoResp = r.tiempoRespuesta || '';

  if ((statusVal.indexOf('FINALIZADO') !== -1 || statusVal.indexOf('ATENDIDO') !== -1) && !fechaFin) {
    fechaFin = new Date();
  }
  if (fechaRecep instanceof Date && fechaFin instanceof Date && !tiempoResp) {
    var diffMs = fechaFin.getTime() - fechaRecep.getTime();
    if (diffMs > 0) {
      var minsTotal = Math.floor(diffMs / 60000);
      tiempoResp = Math.floor(minsTotal / 60) + ' hrs ' + (minsTotal % 60) + ' min';
    }
  }

  hoja.getRange(targetRow, CONFIG_REQ.COL_STATUS).setValue(statusVal);
  hoja.getRange(targetRow, CONFIG_REQ.COL_FECHA_RECEP).setValue(fechaRecep);
  hoja.getRange(targetRow, CONFIG_REQ.COL_FECHA_FIN).setValue(fechaFin);
  hoja.getRange(targetRow, CONFIG_REQ.COL_TIEMPO_RESP).setValue(tiempoResp);
  hoja.getRange(targetRow, CONFIG_REQ.COL_TIPO).setValue(String(r.tipo || 'OPERACIONES').toUpperCase());
  hoja.getRange(targetRow, CONFIG_REQ.COL_ASUNTO).setValue(String(r.asunto || '').toUpperCase());
  hoja.getRange(targetRow, CONFIG_REQ.COL_REQ).setValue(String(r.requerimiento || '').toUpperCase());
  hoja.getRange(targetRow, CONFIG_REQ.COL_OBS_HISTORIAL).setValue(r.observaciones || '');

  SpreadsheetApp.flush();
  return { ok: true, row: targetRow };
}
`;
