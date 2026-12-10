/* ============================================================
   RECUPERACIÓN: la degradación es rápida, la recuperación lenta.
   SCRL y ELIM vuelven solos mientras navegas (ver content.js); KERN y FRAG
   solo con la pausa. La pausa recupera los cuatro por tramos.
   Solo cálculo. Los números están en ajustes.js.
   niveles: { scroll, frag, kern, elim } de 0 a 1.
   C: valores en vigor (ajustesDe).
   ============================================================ */

/* Segundos fuera necesarios para recuperarse del todo. Depende del eje más
   degradado al salir y del tiempo navegado con la tipografía alterada. */
function duracionPausa(niveles, exposicion, C) {
  const peor = Math.max(niveles.scroll, niveles.frag, niveles.kern, niveles.elim);
  const porExposicion = C.DURACION_MINIMA +
    (1 - C.DURACION_MINIMA) * Math.min(1, exposicion / C.EXPOSICION_COMPLETA);
  return C.TIEMPO_MAXIMO * peor * porExposicion;
}

/* Qué queda de cada eje (1 = nada recuperado, 0 = recuperado) tras "segundos" fuera. */
function recuperar(niveles, segundos, exposicion, C) {
  const total = duracionPausa(niveles, exposicion, C);
  const avance = total > 0 ? segundos / total : 1;
  const queda = {}, nuevos = {};
  for (const k in C.TRAMOS) {
    const [ini, fin] = C.TRAMOS[k];
    queda[k] = 1 - Math.min(1, Math.max(0, (avance - ini) / (fin - ini)));
    nuevos[k] = niveles[k] * queda[k];
  }
  return { niveles: nuevos, queda, total };
}

/* ---------- estado guardado: lo usan fondo.js y la infografía ---------- */
const ESTADO_INICIAL = { activo: 0, clics: 0, scroll: 0, elim: 0, exposicion: 0, ultimo: 0, n: 0, pausas: [], dias: {}, sesion: 0 };
const acotar = x => Math.min(1, Math.max(0, x));

/* nivel de KERN (0-1) según los segundos acumulados, y al revés */
function kernDe(activo, C) {
  const x = acotar((activo - C.KERN_espera) / C.KERN_duracion);
  return x * x * (3 - 2 * x);
}
const activoDe = (kern, C) => C.KERN_espera + C.KERN_duracion * (0.5 - Math.sin(Math.asin(1 - 2 * kern) / 3));

/* los cuatro niveles (0-1) de un estado guardado */
const nivelesDe = (e, C) => ({ scroll: e.scroll, frag: acotar(e.clics / C.FRAG_clics), kern: kernDe(e.activo, C), elim: e.elim });

/* clave del día, en hora local */
function diaDe(ms) {
  const d = new Date(ms), dos = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + dos(d.getMonth() + 1) + "-" + dos(d.getDate());
}
