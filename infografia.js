/* Infografía de uso. No calcula nada propio sobre la pausa: usa duracionPausa(),
   recuperar() y nivelesDe() de recuperacion.js, y los valores de ajustes.js.
   Los datos salen solo de chrome.storage.local. */
(() => {
  const EJES = [   // clave interna, eje, nombre, explicación
    ["scroll", "SCRL", "Scroll", "Sube al pasar más de 3 publicaciones de golpe."],
    ["frag", "FRAG", "Fragmentación", "Cada clic suma."],
    ["kern", "KERN", "Kerning", "Sube cuanto más tiempo pasas en las redes."],
    ["elim", "ELIM", "Eliminar", "Borra la publicación en la que te quedas sin moverte."]
  ];
  const WEBS = { "instagram.com": "Instagram", "facebook.com": "Facebook", "x.com": "X", "tiktok.com": "TikTok", "youtube.com": "YouTube" };
  const $ = id => document.getElementById(id);
  const pct = x => Math.round(x * 100) + " %";

  /* 187.5 s -> 3:08 */
  const reloj = s => { const t = Math.round(s); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
  const duracion = s => s < 60 ? Math.round(s) + " s" : Math.floor(Math.round(s) / 60) + " min" + (Math.round(s) % 60 ? " " + (Math.round(s) % 60) + " s" : "");

  let estado = { ...ESTADO_INICIAL }, demo = AJUSTES.DEMO_INICIAL;

  const barra = (etiqueta, fraccion, valor) =>
    `<div class="fila">${etiqueta}<div class="pista"><i style="width:${(fraccion * 100).toFixed(1)}%"></i></div><div class="valor">${valor}</div></div>`;

  /* gráfico de líneas: pausa según la exposición, para cuatro niveles del peor eje */
  function grafico(C, exposicion, pausa) {
    const W = 470, H = 270, x0 = 42, y0 = 226, ancho = 374, alto = 200;
    const X = s => x0 + ancho * Math.min(1, s / C.EXPOSICION_COMPLETA);
    const Y = s => y0 - alto * (s / C.TIEMPO_MAXIMO);
    let g = "";
    for (let i = 0; i <= 4; i++) {
      const e = C.EXPOSICION_COMPLETA * i / 4, p = C.TIEMPO_MAXIMO * i / 4;
      g += `<line x1="${x0}" x2="${x0 + ancho}" y1="${Y(p)}" y2="${Y(p)}" stroke="#888888" stroke-width=".5"/>`;
      g += `<text x="${x0 - 6}" y="${Y(p) + 4}" text-anchor="end">${reloj(p)}</text>`;
      g += `<text x="${X(e)}" y="${y0 + 16}" text-anchor="middle">${reloj(e)}</text>`;
    }
    for (const nivel of [0.25, 0.5, 0.75, 1]) {
      const n = { scroll: nivel, frag: 0, kern: 0, elim: 0 };
      const puntos = Array.from({ length: 21 }, (_, i) => {
        const e = C.EXPOSICION_COMPLETA * i / 20;
        return X(e) + "," + Y(duracionPausa(n, e, C));
      });
      g += `<polyline points="${puntos.join(" ")}" fill="none" stroke="#1C1C1C" stroke-width="${0.5 + nivel * 2}"/>`;
      g += `<text x="${x0 + ancho + 6}" y="${Y(duracionPausa(n, C.EXPOSICION_COMPLETA, C)) + 4}">${pct(nivel)}</text>`;
    }
    const px = X(exposicion), derecha = px > 300;
    g += `<circle cx="${px}" cy="${Y(pausa)}" r="7" fill="#D4F52E" stroke="#1C1C1C" stroke-width="2"/>`;
    g += `<text x="${px + (derecha ? -11 : 11)}" y="${Y(pausa) - 8}" text-anchor="${derecha ? "end" : "start"}" font-weight="800">tú: ${reloj(pausa)}</text>`;
    g += `<text x="0" y="12">pausa</text><text x="${W}" y="12" text-anchor="end">peor eje</text>`;
    g += `<text x="${x0 + ancho / 2}" y="${H - 6}" text-anchor="middle">tiempo con la letra alterada</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pausa según el tiempo alterado">${g}</svg>`;
  }

  /* diagrama de tramos de la Tabla 3, en el tiempo real de tu pausa */
  function gantt(C, alSalir, total, fuera) {
    if (total <= 0) return "<p>Ahora mismo no necesitas ninguna pausa.</p>";
    const W = 470, x0 = 8, ancho = 454, fila = 44;
    const X = f => x0 + ancho * f;
    const ahora = fuera === null ? null : recuperar(alSalir, fuera, estado.exposicion, C);
    let g = "";
    EJES.forEach(([k, , nombre], i) => {
      const [ini, fin] = C.TRAMOS[k], y = i * fila;
      let texto = `${nombre}: de ${reloj(ini * total)} a ${reloj(fin * total)}`;
      if (ahora && alSalir[k] > 0) {
        const hecho = 1 - ahora.queda[k];
        texto += hecho >= 1 ? " · recuperado" : hecho > 0 ? " · va al " + pct(hecho) : " · sin recuperar";
      }
      g += `<text x="${x0}" y="${y + 14}">${texto}</text>`;
      g += `<rect x="${x0}" y="${y + 22}" width="${ancho}" height="10" rx="5" fill="#ACACAC"/>`;
      g += `<rect x="${X(ini)}" y="${y + 22}" width="${ancho * (fin - ini)}" height="10" rx="5" fill="${alSalir[k] > 0 ? "#1C1C1C" : "#888888"}"/>`;
    });
    const base = EJES.length * fila;
    for (const f of [0, 0.25, 0.5, 0.75, 1])
      g += `<text x="${X(f)}" y="${base + 16}" text-anchor="${f === 0 ? "start" : f === 1 ? "end" : "middle"}">${reloj(f * total)}</text>`;
    if (fuera !== null) {
      const x = X(Math.min(1, fuera / total));
      g += `<line x1="${x}" x2="${x}" y1="18" y2="${base}" stroke="#B9D71D" stroke-width="3"/>`;
    }
    return `<svg viewBox="0 0 ${W} ${base + 22}" role="img" aria-label="Tramos de recuperación">${g}</svg>`;
  }

  function hoy() {
    const d = estado.dias?.[diaDe(Date.now())] || { webs: {}, exposicion: 0, clics: 0, scrolls: 0, borradas: 0 };
    const total = Object.values(d.webs).reduce((a, b) => a + b, 0);
    const mayor = Math.max(1, ...Object.values(d.webs));
    const barras = Object.entries(WEBS).map(([web, nombre]) =>
      barra(`<span>${nombre}</span>`, (d.webs[web] || 0) / mayor, duracion(d.webs[web] || 0))).join("");
    return barras +
      barra("<span>Letra alterada (exposición)<small>de " + duracion(total) + " en total</small></span>",
        total ? Math.min(1, d.exposicion / total) : 0, duracion(d.exposicion)) +
      `<div class="datos">
        <div><b>${duracion(total)}</b>tiempo total</div>
        <div><b>${d.clics}</b>clics</div>
        <div><b>${d.scrolls}</b>scrolls compulsivos</div>
        <div><b>${d.borradas}</b>publicaciones borradas</div>
      </div>`;
  }

  /* cuánto se había recuperado la letra al volver: suma de los cuatro ejes */
  const recuperada = p => {
    const suma = o => Object.values(o).reduce((a, b) => a + b, 0);
    return suma(p.alSalir) ? 1 - suma(p.alVolver) / suma(p.alSalir) : 1;
  };

  function historial() {
    const lista = (estado.pausas || []).filter(p => p.alSalir).reverse();
    if (!lista.length) return "<p>Todavía no hay pausas guardadas.</p>";
    const filas = lista.map(p => {
      const resultado = p.exigida <= 0 ? "no hacía falta pausa" : p.completa ? "completa"
        : "volviste antes: la letra estaba recuperada al " + pct(recuperada(p));
      return `<tr class="${p.completa ? "" : "incompleta"}">
        <td>${new Date(p.salida).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
        <td>${reloj(p.exigida)}</td><td>${reloj(p.real)}</td><td>${resultado}</td></tr>`;
    }).join("");
    return `<table><tr><th>Salida</th><th>Exigida</th><th>Real</th><th>Resultado</th></tr>${filas}</table>
      <p class="nota">El porcentaje recuperado suma el desgaste de los cuatro ejes. No coincide con el porcentaje de pausa cumplida porque se recuperan por tramos.</p>`;
  }

  function pintar() {
    const C = ajustesDe(demo);
    const alSalir = nivelesDe(estado, C);
    const total = duracionPausa(alSalir, estado.exposicion, C);

    /* ¿fuera de las redes ahora? Igual que fondo.js: sin avisos durante más de PAUSA_MINIMA */
    const hueco = estado.ultimo ? (Date.now() - estado.ultimo) / 1000 : 0;
    const fuera = hueco > C.PAUSA_MINIMA ? hueco : null;
    const actuales = fuera === null ? alSalir : recuperar(alSalir, fuera, estado.exposicion, C).niveles;

    $("pausa").textContent = reloj(total);
    const [k, peor] = Object.entries(alSalir).sort((a, b) => b[1] - a[1])[0];
    $("motivo").textContent = peor > 0
      ? `Porque tu eje más degradado es ${EJES.find(e => e[0] === k)[1]} (${pct(peor)}) y llevas ${duracion(estado.exposicion)} con la letra alterada.`
      : "No hace falta pausa: la letra está intacta.";
    $("fuera").textContent = fuera === null || total <= 0 ? ""
      : fuera >= total ? "Estás fuera y la pausa ya está completa."
      : `Llevas ${reloj(fuera)} fuera. Faltan ${reloj(total - fuera)}.`;

    $("nota-ejes").textContent = fuera === null ? "Valores actuales."
      : "Lo que queda ahora, con la recuperación de la pausa que llevas.";

    $("ejes").innerHTML = EJES.map(([clave, eje, nombre, explica], i) => {
      const v = actuales[clave];
      return `<li><span class="numero">0${i + 1}</span><span class="nombre">${nombre}<small>${eje}</small></span>
        <span class="valor">${pct(v)}</span><span class="explica">${explica}</span>
        <span class="pista"><i style="width:${(v * 100).toFixed(1)}%"></i></span></li>`;
    }).join("");

    $("grafico").innerHTML = grafico(C, estado.exposicion, total);
    $("nota-minima").textContent =
      `El punto lima eres tú. Aunque hayas navegado poco, la pausa nunca baja del ${pct(C.DURACION_MINIMA)} del máximo que corresponde a tu peor eje.`;
    $("gantt").innerHTML = gantt(C, alSalir, total, fuera);
    $("hoy").innerHTML = hoy();
    $("historial").innerHTML = historial();
    $("pie").textContent = (demo
      ? "Modo demostración activo: los tiempos de pausa y de exposición están reducidos a 1 minuto. "
      : "Modo normal. ") + "Las cifras son provisionales. Los datos se quedan en este navegador.";
  }

  const cargar = async () => {
    const { ub, ub_config } = await chrome.storage.local.get(["ub", "ub_config"]);
    estado = { ...ESTADO_INICIAL, ...ub };
    demo = ub_config?.demo ?? AJUSTES.DEMO_INICIAL;
    pintar();
  };

  chrome.storage.onChanged.addListener(cargar);
  setInterval(pintar, 1000);   // fuera de las redes no cambia el almacén, pero sí el tiempo de pausa
  $("borrar").addEventListener("click", () => {
    if (confirm("Se borrarán el historial y las estadísticas. El desgaste actual de la letra se mantiene: solo se recupera descansando."))
      chrome.runtime.sendMessage({ tipo: "borrar" });
  });
  /* dentro de la tarjeta (iframe): botón de cerrar y tecla Esc */
  if (typeof parent !== "undefined" && typeof window !== "undefined" && parent !== window) {
    document.documentElement.classList.add("tarjeta");
    const cerrar = () => parent.postMessage({ ub: "cerrar" }, "*");
    $("cerrar").addEventListener("click", cerrar);
    addEventListener("keydown", e => { if (e.key === "Escape") cerrar(); });
  }
  cargar();
})();
