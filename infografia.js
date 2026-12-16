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

  const tiempoFuera = s => s < 3600 ? reloj(s) : Math.floor(s / 3600) + " h " + Math.floor(s % 3600 / 60) + " min";
  /* por qué esa espera: las dos cosas de las que depende */
  const porque = (niveles, exposicion) => {
    const [k, v] = Object.entries(niveles).sort((a, b) => b[1] - a[1])[0];
    return v <= 0 || exposicion === undefined ? "" :
      `Por qué: tu eje más roto, ${EJES.find(e => e[0] === k)[1]}, llegó al ${pct(v)} y acumulaste ${duracion(exposicion)} con la letra alterada.`;
  };
  /* las pausas guardadas antes de este cambio no tienen navegado ni exposición */
  const tiempo = s => s === undefined ? "—" : reloj(s);
  const cuando = ms => new Date(ms).toLocaleString("es-ES", diaDe(ms) === diaDe(Date.now())
    ? { hour: "2-digit", minute: "2-digit" } : { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const dato = (valor, nombre) => `<div><b>${valor}</b>${nombre}</div>`;
  const peorEje = niveles => {
    const [k, v] = Object.entries(niveles).sort((a, b) => b[1] - a[1])[0];
    return dato(v > 0 ? EJES.find(e => e[0] === k)[1] + " " + pct(v) : "Ninguno", "eje más roto");
  };

  let estado = { ...ESTADO_INICIAL }, demo = AJUSTES.DEMO_INICIAL;
  let pintado = "", espera = null, cuentaAtras = null;
  let alAbrir = null;   // espera calculada al abrir: se queda fija mientras navegas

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
    if (exposicion !== undefined) {
    const px = X(exposicion), derecha = px > 300, py = Y(Math.min(pausa, C.TIEMPO_MAXIMO));
    g += `<circle cx="${px}" cy="${py}" r="7" fill="#D4F52E" stroke="#1C1C1C" stroke-width="2"/>`;
    g += `<text x="${px + (derecha ? -11 : 11)}" y="${py - 8}" text-anchor="${derecha ? "end" : "start"}" font-weight="800">tú: ${reloj(pausa)}</text>`;
    }
    g += `<text x="0" y="12">pausa</text><text x="${W}" y="12" text-anchor="end">peor eje</text>`;
    g += `<text x="${x0 + ancho / 2}" y="${H - 6}" text-anchor="middle">tiempo con la letra alterada</text>`;
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pausa según el tiempo alterado">${g}</svg>`;
  }

  /* diagrama de tramos de la Tabla 3, en el tiempo real de tu pausa */
  function gantt(C, alSalir, total, fuera) {
    if (total <= 0) return "<p>Esta vez no hace falta ninguna pausa.</p>";
    const W = 470, x0 = 8, ancho = 454, fila = 44;
    const X = f => x0 + ancho * f;
    const ahora = recuperar(alSalir, fuera, estado.exposicion, C);
    let g = "";
    EJES.forEach(([k, , nombre], i) => {
      const [ini, fin] = C.TRAMOS[k], y = i * fila;
      let texto = `${nombre}: de ${reloj(ini * total)} a ${reloj(fin * total)}`;
      if (alSalir[k] > 0) {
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
    const x = X(Math.min(1, fuera / total));
    g += `<line x1="${x}" x2="${x}" y1="18" y2="${base}" stroke="#B9D71D" stroke-width="3"/>`;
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
      const resultado = p.exigida <= 0 ? "no hacía falta" : p.completa ? "letra recuperada"
        : `te faltaron ${reloj(p.exigida - p.real)} (recuperada al ${pct(recuperada(p))})`;
      return `<tr class="${p.completa ? "" : "incompleta"}">
        <td>${new Date(p.salida).toLocaleString("es-ES", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td>
        <td>${tiempo(p.navegado)}</td><td>${tiempo(p.exposicion)}</td>
        <td>${reloj(p.exigida)}</td><td>${tiempoFuera(p.real)}</td><td>${resultado}</td></tr>`;
    }).join("");
    return `<p class="nota">La letra pide un tiempo fuera según cuánto se ha roto. No te bloquea: si vuelves antes, vuelve rota en parte.</p><table><tr><th>Saliste</th><th>Navegaste</th><th>Letra alterada</th><th>Tenías que estar fuera</th><th>Estuviste</th><th>Resultado</th></tr>${filas}</table>
      <p class="nota">El porcentaje recuperado suma el desgaste de los cuatro ejes. No coincide con el porcentaje de pausa cumplida porque se recuperan por tramos.</p>`;
  }

  /* segundos fuera de las redes, o null si estás navegando. Igual que fondo.js */
  const fueraDe = C => {
    const hueco = estado.ultimo ? (Date.now() - estado.ultimo) / 1000 : 0;
    return hueco > C.PAUSA_MINIMA ? hueco : null;
  };

  /* estado A: lo único que se mueve mientras estás fuera */
  function enCurso(C, alSalir, total) {
    const fuera = (Date.now() - estado.ultimo) / 1000;
    const actuales = recuperar(alSalir, fuera, estado.exposicion, C).niveles;
    $("titulo").innerHTML = "Espera<br>" + reloj(Math.max(0, total - fuera));
    $("resultado").textContent = total <= 0 ? "No hace falta pausa: la letra está intacta."
      : fuera >= total ? "Pausa completa: la letra ya está recuperada." : "";
    $("ejes").innerHTML = EJES.map(([clave, eje, nombre, explica], i) => {
      const v = actuales[clave];
      return `<li><span class="numero">0${i + 1}</span><span class="nombre">${nombre}<small>${eje}</small></span>
        <span class="valor">${pct(v)}</span><span class="explica">${explica}</span>
        <span class="pista"><i style="width:${(v * 100).toFixed(1)}%"></i></span></li>`;
    }).join("");
    $("gantt").innerHTML = gantt(C, alSalir, total, fuera);
    if (fuera >= total) clearInterval(cuentaAtras);   // ya no queda nada que mover
  }

  function pintar(C, vista) {
    const ultima = (estado.pausas || []).filter(p => p.alSalir).at(-1);
    let punto = [], foto = "", resultado = "", motivo = "";
    clearInterval(cuentaAtras);
    $("sec-ejes").hidden = $("sec-gantt").hidden = $("necesaria").hidden = vista !== "A";
    $("foto").hidden = vista === "C";
    /* lo primero es siempre el número que toca esperar. En A lo escribe enCurso(); navegando se
       calcula una sola vez al abrir (y de nuevo solo si hay otra pausa o cambia el modo) */
    if (vista !== "A") {
      if (alAbrir?.n !== estado.n || alAbrir.demo !== demo)
        alAbrir = { n: estado.n, demo, total: duracionPausa(nivelesDe(estado, C), estado.exposicion, C) };
      $("titulo").innerHTML = "Espera<br>" + reloj(alAbrir.total);
    }
    $("ultima").hidden = vista !== "B";
    $("mensaje").textContent = vista === "A" ? ""
      : (alAbrir.total > 0 ? "Es lo que tienes que estar fuera de las redes para recuperar la letra. Calculado al abrir esta tarjeta."
        : "La letra está intacta: no hace falta esperar.")
        + (vista === "C" ? " Todavía no has hecho ninguna pausa." : "");

    if (vista === "A") {   // la foto del momento en que saliste
      const alSalir = nivelesDe(estado, C);
      const total = duracionPausa(alSalir, estado.exposicion, C);
      foto = dato(cuando(estado.ultimo), "hora de salida") + dato(reloj(estado.sesion), "tiempo navegado") +
        dato(reloj(estado.exposicion), "con la letra alterada") + peorEje(alSalir);
      $("pausa").textContent = reloj(total);
      punto = [estado.exposicion, total];
      motivo = porque(alSalir, estado.exposicion);
      enCurso(C, alSalir, total);
      if ((Date.now() - estado.ultimo) / 1000 < total) cuentaAtras = setInterval(() => enCurso(C, alSalir, total), 1000);
    }
    if (vista === "B") {
      foto = dato(cuando(ultima.salida), "hora de salida") + dato(tiempo(ultima.navegado), "navegado") +
        dato(tiempo(ultima.exposicion), "con la letra alterada") + peorEje(ultima.alSalir) +
        dato(reloj(ultima.exigida), "tenías que estar fuera") + dato(tiempoFuera(ultima.real), "estuviste fuera");
      motivo = porque(ultima.alSalir, ultima.exposicion);
      resultado = ultima.exigida <= 0 ? "No hacía falta pausa." : ultima.completa ? "Completa: la letra volvió entera."
        : `Volviste antes: te faltaron ${reloj(ultima.exigida - ultima.real)} y la letra estaba recuperada al ${pct(recuperada(ultima))}.`;
      punto = [ultima.exposicion, ultima.exigida];
    }
    $("foto").innerHTML = foto;
    $("porque").textContent = motivo;
    if (vista !== "A") $("resultado").textContent = resultado;

    $("grafico").innerHTML = grafico(C, ...punto);
    $("nota-minima").textContent = vista === "C" ? "Aquí aparecerá tu primera pausa."
      : `El punto lima es ${vista === "A" ? "esta pausa" : "tu última pausa"}. Aunque hayas navegado poco, la pausa nunca baja del ${pct(C.DURACION_MINIMA)} del máximo que corresponde a tu peor eje.`;
    $("hoy").innerHTML = hoy();
    $("actualizado").textContent = "Actualizado a las " + new Date(Date.now()).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    $("historial").innerHTML = historial();
    $("pie").textContent = (demo
      ? "Modo demostración activo: los tiempos de pausa y de exposición están reducidos a 1 minuto. "
      : "Modo normal. ") + "Las cifras son provisionales. Los datos se quedan en este navegador.";
  }

  /* Es un registro: solo se repinta si cambia el estado (A, B o C), hay una pausa nueva,
     se borran los datos, cambia el modo o, para «Tu uso hoy», cambia el minuto.
     Navegando, el almacén cambia cada segundo y eso por sí solo no repinta nada. */
  function revisar() {
    const C = ajustesDe(demo);
    const vista = fueraDe(C) !== null ? "A" : (estado.pausas || []).some(p => p.alSalir) ? "B" : "C";
    const firma = [vista, demo, estado.n, (estado.pausas || []).length, Object.keys(estado.dias || {}).length,
      vista === "A" ? estado.ultimo : Math.floor(Date.now() / 60000)].join();
    if (firma !== pintado) {
      pintado = firma;
      try { pintar(C, vista); }
      catch (e) {
        console.error("UN-BREAK:", e);
        $("titulo").textContent = "Registro";
        $("mensaje").textContent = "No se ha podido mostrar tu registro (" + e.message + "). Prueba a recargar la extensión.";
      }
    }
    clearTimeout(espera);
    /* una sola comprobación para cuando se cumpla PAUSA_MINIMA sin actividad en las redes */
    if (vista !== "A" && estado.ultimo)
      espera = setTimeout(revisar, estado.ultimo + C.PAUSA_MINIMA * 1000 - Date.now() + 100);
  }

  const cargar = async () => {
    const { ub, ub_config } = await chrome.storage.local.get(["ub", "ub_config"]);
    estado = { ...ESTADO_INICIAL, ...ub };
    demo = ub_config?.demo ?? AJUSTES.DEMO_INICIAL;
    revisar();
  };

  chrome.storage.onChanged.addListener(cargar);
  $("borrar").addEventListener("click", () => {
    if (confirm("Se borrarán el historial y las estadísticas. El desgaste actual de la letra se mantiene: solo se recupera descansando."))
      chrome.runtime.sendMessage({ tipo: "borrar" });
  });
  /* dentro de la tarjeta (iframe): botón de cerrar y tecla Esc */
  if (typeof parent !== "undefined" && typeof window !== "undefined" && parent !== window) {
    document.documentElement.classList.add("tarjeta");
    const cerrar = () => parent.postMessage({ ub: "cerrar" }, "*");
    /* en el modo móvil de Chrome un toque dentro de la tarjeta no siempre llega como clic */
    const pulsar = (boton, accion) => {
      boton.addEventListener("click", accion);
      let toque = null;
      boton.addEventListener("touchstart", e => (toque = e.changedTouches[0]), { passive: true });
      boton.addEventListener("touchend", e => {
        const t = e.changedTouches[0];
        if (!toque || Math.hypot(t.clientX - toque.clientX, t.clientY - toque.clientY) > 12) return;
        e.preventDefault();   // así no se repite como clic
        accion();
      });
    };
    pulsar($("cerrar"), cerrar);
    addEventListener("keydown", e => { if (e.key === "Escape") cerrar(); });

    /* Desplazar la tarjeta sin depender de la rueda. En el modo móvil de Chrome el
       ratón hace de dedo y dentro de la tarjeta no siempre desliza. */
    const main = document.querySelector("main"), bajar = $("bajar");
    const alFinal = () => main.scrollTop + main.clientHeight >= main.scrollHeight - 4;
    const flecha = () => {
      bajar.hidden = main.scrollHeight <= main.clientHeight + 4;
      bajar.textContent = alFinal() ? "↑" : "↓";
      bajar.setAttribute("aria-label", alFinal() ? "Volver arriba" : "Bajar");
    };
    pulsar(bajar, () =>
      main.scrollTo({ top: alFinal() ? 0 : main.scrollTop + main.clientHeight * 0.8, behavior: "smooth" }));
    main.addEventListener("scroll", flecha);
    addEventListener("resize", flecha);
    new MutationObserver(flecha).observe(main, { childList: true, subtree: true });
    flecha();
    /* arrastrar con el ratón (con el dedo real ya desliza el navegador) */
    let inicio = null;
    main.addEventListener("pointerdown", e => {
      if (e.pointerType === "mouse" && e.button === 0 && !e.target.closest("button")) inicio = { y: e.clientY, top: main.scrollTop };
    });
    addEventListener("pointermove", e => { if (inicio && e.buttons & 1) main.scrollTop = inicio.top - (e.clientY - inicio.y); });
    for (const fin of ["pointerup", "pointercancel"]) addEventListener(fin, () => (inicio = null));
  }
  cargar();
})();
