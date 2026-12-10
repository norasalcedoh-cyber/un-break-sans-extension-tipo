/* Ejecutar desde la carpeta de la extensión:  node pruebas/prueba-pausa.js
   Para cada fila de la tabla de ejemplos (modo demo, 1 minuto):
     1) cifra que muestra la infografía (se ejecuta infografia.js tal cual)
     2) pausa que aplica de verdad fondo.js, dejando pasar justo menos y justo más que esa cifra */
const fs = require("fs"), path = require("path"), vm = require("vm");
const lee = f => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
const AHORA = 1800000000000;

async function infografia(ub) {
  const nodos = {};
  const nodo = id => (nodos[id] ||= { addEventListener() {} });
  const c = vm.createContext({ document: { getElementById: nodo }, setInterval() {}, clearInterval() {}, setTimeout() {}, clearTimeout() {},
    Date: class extends Date { static now() { return AHORA + 5000; } },
    chrome: { storage: { local: { get: async () => ({ ub, ub_config: { demo: true } }) }, onChanged: { addListener() {} } } } });
  vm.runInContext(["ajustes.js", "recuperacion.js", "infografia.js"].map(lee).join("\n"), c);
  await new Promise(r => setImmediate(r));
  return nodos.pausa.textContent;
}

async function fondo(ub, segundosFuera) {
  let almacen = { ub: structuredClone(ub), ub_config: { demo: true } }, oyente;
  const c = vm.createContext({ console, structuredClone,
    Date: class extends Date { static now() { return AHORA + segundosFuera * 1000; } },
    chrome: { storage: { local: { get: async () => structuredClone(almacen), set: async o => Object.assign(almacen, structuredClone(o)) } },
      runtime: { onMessage: { addListener: f => (oyente = f) } } } });
  c.importScripts = (...a) => vm.runInContext(a.map(lee).join("\n"), c);
  vm.runInContext(lee("fondo.js"), c);
  await new Promise(r => oyente({ tipo: "aviso", n: null, clics: 0, cuenta: true }, {}, r));
  return almacen.ub.pausas.at(-1);
}

const reloj = s => Math.floor(Math.round(s) / 60) + ":" + String(Math.round(s) % 60).padStart(2, "0");

(async () => {
  // [peor eje, exposición en demo (s), pausa esperada (s)]  — la tabla normal dividida entre 10 o 20
  const filas = [[1, 60, 60], [1, 30, 45], [1, 0, 30], [0.5, 15, 18.75], [0.25, 6, 8.25], [0, 0, 0]];
  let fallos = 0;
  console.log("peor  exposición  esperada  infografía  aplicada  antes de tiempo  a tiempo");
  for (const [peor, exposicion, esperada] of filas) {
    const ub = { activo: 0, clics: 0, scroll: peor, elim: 0, exposicion, ultimo: AHORA, n: 0, pausas: [], dias: {} };
    // la infografía se consulta 5 s después de salir (pausa en curso)
    const mostrada = await infografia(ub);
    let aplicada = "-", pronto = "-", atiempo = "-", bien = mostrada === reloj(esperada);
    if (esperada > 0) {
      const a = await fondo(ub, esperada - 0.5), b = await fondo(ub, esperada + 0.5);
      aplicada = reloj(a.exigida);
      pronto = a.completa ? "COMPLETA" : "incompleta";
      atiempo = b.completa && Object.values(b.alVolver).every(v => v === 0) ? "completa" : "INCOMPLETA";
      bien &&= Math.abs(a.exigida - esperada) < 1e-9 && aplicada === mostrada && !a.completa && atiempo === "completa";
    }
    if (!bien) fallos++;
    console.log(String(peor * 100 + "%").padEnd(6) + String(exposicion + " s").padEnd(12) + String(esperada + " s").padEnd(10) +
      mostrada.padEnd(12) + aplicada.padEnd(10) + pronto.padEnd(17) + atiempo.padEnd(12) + (bien ? "OK" : "FALLO"));
  }
  console.log(fallos ? fallos + " filas fallan" : "Todas las filas coinciden.");
  process.exitCode = fallos ? 1 : 0;
})();
