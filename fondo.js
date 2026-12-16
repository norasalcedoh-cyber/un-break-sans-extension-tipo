/* Guarda un único estado para todas las pestañas.
   Cada pestaña VISIBLE avisa cada segundo. Si pasan más de PAUSA_MINIMA segundos
   sin ningún aviso, ese hueco es la pausa (sirve también si se cierra el navegador).
   No hay ningún temporizador durante la pausa: se calcula al volver. */
importScripts("ajustes.js", "recuperacion.js");

let A = ajustesDe(AJUSTES.DEMO_INICIAL);   // valores en vigor según el popup

/* estadísticas del día: solo para la infografía, no influyen en la tipografía */
function anotar(e, m, ahora, dt, peor) {
  const hoy = diaDe(ahora);
  const d = e.dias[hoy] || { webs: {}, exposicion: 0, clics: 0, scrolls: 0, borradas: 0 };
  if (m.web) d.webs[m.web] = (d.webs[m.web] || 0) + dt;
  d.exposicion += peor * dt;
  d.clics += m.clics || 0;
  d.scrolls += m.scrolls || 0;
  d.borradas += m.borradas || 0;
  e.dias = Object.fromEntries(Object.entries({ ...e.dias, [hoy]: d }).sort().slice(-A.DIAS_GUARDADOS));
}

function actualizar(e, m, ahora) {
  const hueco = e.ultimo ? (ahora - e.ultimo) / 1000 : 0;

  if (hueco > A.PAUSA_MINIMA) {                       // vuelta tras una pausa
    const antes = nivelesDe(e, A);
    const { niveles, queda, total } = recuperar(antes, hueco, e.exposicion, A);
    const peorAntes = Math.max(...Object.values(antes));
    const peor = Math.max(...Object.values(niveles));
    const exposicion = e.exposicion;                  // la de salida, antes de reescalarla
    e.exposicion *= peorAntes ? peor / peorAntes : 0;
    e.scroll = niveles.scroll;
    e.elim = niveles.elim;
    e.clics = niveles.frag * A.FRAG_clics;
    /* cada red recupera su propio tiempo */
    const trasPausa = activo => {
      const k = kernDe(activo, A);
      if (k * queda.kern > 0) return activoDe(k * queda.kern, A);
      return k > 0 || queda.kern === 0 ? 0 : activo;   // recuperado: vuelven los segundos de espera
    };
    e.activo = trasPausa(e.activo);
    e.activos = Object.fromEntries(Object.entries(e.activos).map(([web, activo]) => [web, trasPausa(activo)]));
    e.n++;
    e.pausas = [...e.pausas, {
      n: e.n, elim: queda.elim,                      // los usa content.js
      salida: e.ultimo, exigida: total, real: hueco, completa: hueco >= total,
      alSalir: antes, alVolver: niveles,
      exposicion, navegado: e.sesion                 // para el registro de la infografía
    }].slice(-A.HISTORIAL);
    e.sesion = 0;
  }

  /* tiempo visible desde el último aviso (dos pestañas a la vez no cuentan doble) */
  const dt = hueco > A.PAUSA_MINIMA ? 0 : Math.min(hueco, A.PAUSA_MINIMA);
  e.sesion += dt;                                     // navegado desde la última pausa
  if (m.web) e.activo = e.activos[m.web] || 0;        // el tiempo de esta red, no el de las otras
  if (m.cuenta) e.activo += dt;
  if (m.web) e.activos = { ...e.activos, [m.web]: e.activo };
  e.clics = Math.min(A.FRAG_clics, Math.max(0, e.clics - (A.FRAG_olvido / 60) * dt) + (m.clics || 0));

  /* una pestaña que aún no conoce la última pausa trae niveles viejos: se ignoran */
  if (m.n === e.n) { e.scroll = acotar(m.scroll); e.elim = acotar(m.elim); }

  const peorAhora = Math.max(...Object.values(nivelesAqui(e, A)));
  e.exposicion += peorAhora * dt;   // tiempo con la letra alterada, ponderado por el peor eje
  anotar(e, m, ahora, dt, peorAhora);
  e.ultimo = ahora;
  return e;
}

let cola = Promise.resolve();   // los avisos se procesan de uno en uno
chrome.runtime.onMessage.addListener((m, _remitente, responder) => {
  if (m.tipo === "borrar") {   // borra historial y estadísticas; el desgaste actual se mantiene
    cola = cola.then(async () => {
      const { ub } = await chrome.storage.local.get("ub");
      if (ub) await chrome.storage.local.set({ ub: { ...ub, pausas: [], dias: {} } });
      responder(true);
    });
    return true;
  }
  if (m.tipo !== "aviso") return;
  cola = cola.then(async () => {
    const { ub, ub_config } = await chrome.storage.local.get(["ub", "ub_config"]);
    A = ajustesDe(ub_config?.demo ?? AJUSTES.DEMO_INICIAL);
    const e = actualizar({ ...ESTADO_INICIAL, ...ub }, m, Date.now());
    await chrome.storage.local.set({ ub: e });
    responder({ ...e, dias: undefined, niveles: nivelesAqui(e, A) });
  }).catch(err => console.warn("UN-BREAK:", err));
  return true;   // la respuesta llega después
});
