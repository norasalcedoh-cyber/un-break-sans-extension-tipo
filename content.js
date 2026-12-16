/* SCRL y ELIM vuelven solos (al parar el scroll y al salir la publicación de la pantalla).
   KERN y FRAG no bajan mientras navegas: solo se recuperan con la pausa (ver recuperacion.js). */
(() => {
  const A = ajustesDe(AJUSTES.DEMO_INICIAL);   // valores en vigor; cambian con el popup
  let verPanel = AJUSTES.PANEL_INICIAL;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const html = document.documentElement;

  /* UN-BREAK para la página; Plus Jakarta Sans para el panel */
  [["UNBREAK-solo", "fonts/unbreak.ttf", "400"], ["UB-Jakarta", "fonts/jakarta-regular.ttf", "400"],
   ["UB-Jakarta", "fonts/jakarta.ttf", "800"]].forEach(async ([nombre, ruta, peso]) => {
    try {
      const buf = await (await fetch(chrome.runtime.getURL(ruta))).arrayBuffer();
      const face = new FontFace(nombre, buf, { weight: peso });
      await face.load();
      document.fonts.add(face);
    } catch (e) {
      console.warn("UN-BREAK: no se pudo cargar la tipografía", nombre, e);
    }
  });

  let activo = 0, clics = 0, velocidad = 0, ultimoScroll = 0;
  let antes = performance.now(), ultimoGesto = antes, ultimaAccion = antes;
  const nivel = { KERN: 0, FRAG: 0, SCRL: 0 };
  const posiciones = new WeakMap();
  const escrito = {};
  const borrados = new Map();   // contenido que se está borrando o ya borrado
  let recorrido = 0, altoPublicacion = 1, pasadas = 0, zona = null;   // el scroll en curso

  /* qué es "una publicación" en esta web (selectores en ajustes.js) */
  const [WEB, PUBLICACION] = Object.entries(AJUSTES.PLATAFORMAS)
    .find(([web]) => location.hostname === web || location.hostname.endsWith("." + web)) || ["", "article"];
  let scrolls = 0, borradas = 0, gestoContado = false;   // contadores para la infografía

  /* alto típico (mediana) de una publicación; si no hay ninguna, casi una pantalla */
  const medirPublicacion = () => {
    const altos = [...document.querySelectorAll(PUBLICACION)]
      .map(a => a.offsetHeight).filter(h => h > A.ALTO_MINIMO).sort((a, b) => a - b);
    return altos[Math.floor(altos.length / 2)] || innerHeight * A.ALTO_SIN_PUBLICACIONES;
  };

  const gesto = () => (ultimoGesto = performance.now());                 // cuenta como actividad
  const accion = () => (ultimaAccion = ultimoGesto = performance.now()); // además reinicia la permanencia
  addEventListener("pointermove", gesto, { passive: true, capture: true });
  addEventListener("keydown", accion, true);
  addEventListener("wheel", accion, { passive: true, capture: true });
  /* un clic o toque no interrumpe Eliminar si ya había empezado a borrar */
  const propio = e => !!e.target?.closest?.("#ub-panel, #ub-card");   // nuestros botones no cuentan
  const pulsacion = e => {
    if (e && propio(e)) return;
    if (performance.now() - ultimaAccion > A.ELIM_espera * 1000) gesto();
    else accion();
  };
  addEventListener("touchstart", pulsacion, { passive: true, capture: true });
  addEventListener("pointerdown", pulsacion, true);
  /* FRAG: cada clic normal (botón principal), sea donde sea */
  addEventListener("click", e => {
    if (e.isTrusted && e.button === 0 && e.detail > 0 && !propio(e)) { clics++; pendientes++; }
  }, true);
  addEventListener("scroll", e => {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (!el || el.scrollTop === undefined) return;
    const n = performance.now(), y = el.scrollTop, p = posiciones.get(el);
    posiciones.set(el, { y, t: n });
    if (p && n > p.t && n - p.t < A.MARGEN_SCROLL) {
      velocidad = velocidad * (1 - A.VELOCIDAD_PESO) + (Math.abs(y - p.y) / (n - p.t)) * 1000 * A.VELOCIDAD_PESO;
      velocidad = Math.min(velocidad, A.SCRL_velocidad * A.VELOCIDAD_TOPE);
      if (el !== zona || n - ultimoScroll > A.SCRL_pausa * 1000) {   // empieza un scroll nuevo
        zona = el;
        recorrido = 0;
        gestoContado = false;
        altoPublicacion = medirPublicacion();
      }
      recorrido += y - p.y;
      pasadas = Math.abs(recorrido) / altoPublicacion;
      ultimoScroll = n;
    }
    if (p && y !== p.y) accion();   // solo si la página se ha movido de verdad en vertical
  }, { passive: true, capture: true });

  /* ELIMINAR: se aplica solo al contenido en el que te quedas, y vuelve cuando sale de la pantalla */
  const visible = el => {
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
  };
  const contenidoActual = () => {
    const centro = document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.closest(PUBLICACION);
    if (centro) return centro;
    const [mayor] = [...document.querySelectorAll(PUBLICACION)]
      .map(a => [a, visible(a)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    return mayor ? mayor[0] : null;   // sin publicación detectada no se borra nada
  };
  const haSalido = el => !el.isConnected || visible(el) === 0;

  /* ESTADO COMPARTIDO Y RECUPERACIÓN (ver fondo.js y recuperacion.js) */
  let pendientes = 0, pausaVista = null, ultimoAviso = 0, obsoleto = false;
  const viva = () => { try { return !!chrome.runtime?.id; } catch (e) { return false; } };
  let adoptar = true;   // recién visible: manda el estado compartido
  const maxElim = () => Math.max(0, ...[...borrados.values()].map(b => b.nivel)) / 100;

  const aplicar = e => {
    const vuelta = pausaVista !== null && e.n !== pausaVista;
    if (vuelta) {   // el texto eliminado que sigue en pantalla se recupera el último
      const f = e.pausas.filter(p => p.n > pausaVista).reduce((x, p) => x * p.elim, 1);
      for (const [el, b] of borrados) {
        b.nivel *= f;
        el.style.setProperty("--ub-elim", Math.round(b.nivel));
        if (b.nivel < 0.5) { el.style.removeProperty("--ub-elim"); borrados.delete(el); }
      }
    }
    activo = e.activo;
    clics = e.clics + pendientes;
    if (adoptar || vuelta) {   // al llegar o volver se muestra directamente lo guardado
      nivel.KERN = e.niveles.kern * 100;
      nivel.FRAG = e.niveles.frag * 100;
      nivel.SCRL = e.niveles.scroll * 100;
    }
    pausaVista = e.n;
    adoptar = false;
  };

  const avisar = () => {
    ultimoAviso = performance.now();
    const mensaje = {
      tipo: "aviso", n: adoptar ? null : pausaVista, clics: pendientes,
      cuenta: !A.KERN_solo_activo || ultimoAviso - ultimoGesto < A.KERN_inactividad * 1000,
      scroll: nivel.SCRL / 100, elim: maxElim(),
      web: WEB, scrolls, borradas
    };
    pendientes = scrolls = borradas = 0;
    try {
      chrome.runtime.sendMessage(mensaje, e => {
        if (!chrome.runtime.lastError && e && !document.hidden) aplicar(e);
      });
    } catch (e) { obsoleto = true; }   // la extensión se recargó: esta pestaña necesita F5
  };
  /* aviso al ocultarse o cerrarse (marca la hora de salida) y al volver */
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) adoptar = true;
    avisar();
  });
  addEventListener("pagehide", () => { if (!document.hidden) avisar(); });
  if (!document.hidden) avisar();

  /* PANEL DE DIAGNÓSTICO e interruptores del popup */
  const panel = document.createElement("div");
  panel.id = "ub-panel";
  html.appendChild(panel);

  const crear = (etiqueta, clase, texto, padre) => {
    const el = document.createElement(etiqueta);
    el.className = clase;
    el.textContent = texto;
    padre?.appendChild(el);
    return el;
  };
  const titulo = crear("div", "ub-sobretitulo", "En directo", panel);
  const encoger = crear("button", "ub-encoger", "↓", panel);
  encoger.type = "button";
  encoger.title = "Minimizar";
  /* versión minimizada: una columna por eje; se pulsa para volver a abrir */
  const tira = crear("button", "ub-tira", "", panel);
  tira.type = "button";
  tira.title = "Abrir el panel";
  /* una fila por eje: código, valor, barra y el dato que lo provoca */
  const filas = {};
  for (const eje of ["KERN", "FRAG", "SCRL", "ELIM"]) {
    const fila = crear("div", "ub-fila", "", panel);
    crear("b", "", eje, fila);
    filas[eje] = {
      valor: crear("b", "ub-valor", "", fila),
      barra: crear("i", "", "", crear("div", "ub-pista", "", fila)),
      dato: crear("span", "ub-dato", "", fila)
    };
  }
  for (const eje in filas) {
    const columna = crear("span", "ub-columna", "", tira);
    filas[eje].miniValor = crear("b", "", "", columna);
    filas[eje].miniBarra = crear("i", "", "", crear("span", "ub-vertical", "", columna));
    crear("span", "", eje, columna);
  }
  crear("span", "ub-subir", "↑", tira);
  /* se recuerda en todas las pestañas y al recargar */
  /* en pantallas pequeñas empieza minimizado para no tapar la red; ↑ lo abre mientras haga falta */
  const pequena = matchMedia("(max-width: 600px), (max-height: 560px)");
  let miniGuardado = false, abierto = false;
  const pintarMini = () => panel.classList.toggle("ub-mini", pequena.matches ? !abierto : miniGuardado);
  const minimizar = mini => { miniGuardado = mini; pintarMini(); };
  const guardarMini = mini => {
    abierto = !mini;
    if (pequena.matches) return pintarMini();
    minimizar(mini);
    chrome.storage.local.set({ ub_mini: mini });
  };
  encoger.addEventListener("click", () => guardarMini(true));
  tira.addEventListener("click", () => guardarMini(false));
  pequena.addEventListener("change", pintarMini);
  chrome.storage.local.get("ub_mini").then(r => minimizar(!!r.ub_mini));
  chrome.storage.onChanged.addListener(cambios => {
    if (cambios.ub_mini) minimizar(!!cambios.ub_mini.newValue);
  });

  const pintarFila = (eje, valor, dato) => {
    const f = filas[eje];
    f.valor.textContent = Math.round(valor) + " %";
    f.barra.style.width = Math.round(valor) + "%";
    f.dato.textContent = dato;
    f.miniValor.textContent = Math.round(valor);
    f.miniBarra.style.width = Math.round(valor) + "%";
  };

  /* botón y tarjeta modal: solo se abre si el usuario la pide */
  let card = null, marco = null;
  const cerrarCard = () => { card?.remove(); card = marco = null; };
  const abrirCard = () => {
    card = crear("div", "", "", null);
    card.id = "ub-card";
    card.addEventListener("click", e => { if (e.target === card) cerrarCard(); });   // clic fuera
    const caja = crear("div", "ub-caja", "", card);
    const hoja = crear("div", "ub-hoja", "", caja);
    marco = crear("iframe", "", "", hoja);
    marco.title = "Mi uso";
    marco.scrolling = "no";
    marco.src = chrome.runtime.getURL("infografia.html");
    const equis = crear("button", "ub-cerrar", "✕", caja);
    equis.type = "button";
    equis.title = "Cerrar";
    equis.addEventListener("click", cerrarCard);

    /* El desplazamiento lo hace la página, no la tarjeta: así responde a rueda, ratón,
       dedo y al modo móvil de Chrome, y la red de detrás no se mueve */
    card.addEventListener("wheel", e => {
      e.preventDefault();
      e.stopPropagation();
      hoja.scrollTop += e.deltaY * (e.deltaMode === 1 ? 32 : 1);
    }, { passive: false });
    card.addEventListener("touchmove", e => e.preventDefault(), { passive: false });
    let inicio = null;
    hoja.addEventListener("pointerdown", e => {
      if (e.target === hoja && e.offsetX > hoja.clientWidth) return;   // la barra de desplazamiento va sola
      inicio = { y: e.clientY, top: hoja.scrollTop };
      hoja.setPointerCapture(e.pointerId);
    });
    hoja.addEventListener("pointermove", e => { if (inicio) hoja.scrollTop = inicio.top - (e.clientY - inicio.y); });
    for (const fin of ["pointerup", "pointercancel"]) hoja.addEventListener(fin, () => (inicio = null));
    html.appendChild(card);
  };
  if (AJUSTES.BOTON_EN_PANEL) {
    const boton = crear("button", "ub-ver", "Ver mi uso →", panel);
    boton.type = "button";
    /* también en la barra minimizada, para no tener que abrir el panel */
    const rapido = crear("button", "ub-uso", "Ver uso →", panel);
    rapido.type = "button";
    const alternar = () => {
      if (!obsoleto && viva()) return card ? cerrarCard() : abrirCard();
      obsoleto = true;   // la extensión se actualizó: hace falta recargar la página
      titulo.textContent = "Recarga la página (F5)";
      boton.textContent = rapido.textContent = "Recarga con F5";
    };
    boton.addEventListener("click", alternar);
    rapido.addEventListener("click", alternar);
    addEventListener("message", e => {
      if (!marco || e.source !== marco.contentWindow) return;   // solo mensajes de nuestra tarjeta
      if (e.data?.ub === "cerrar") cerrarCard();
      /* la tarjeta dice cuánto mide su contenido */
      if (e.data?.ub === "alto") marco.style.height = e.data.alto + "px";
    });
    addEventListener("keydown", e => { if (e.key === "Escape") cerrarCard(); });
  }

  const configurar = (c = {}) => {
    Object.assign(A, ajustesDe(c.demo ?? AJUSTES.DEMO_INICIAL));
    verPanel = c.panel ?? AJUSTES.PANEL_INICIAL;
    panel.style.display = verPanel ? "" : "none";
    if (!verPanel) cerrarCard();
  };
  configurar();
  chrome.storage.local.get("ub_config").then(r => configurar(r.ub_config));
  chrome.storage.onChanged.addListener(cambios => {
    if (cambios.ub_config) configurar(cambios.ub_config.newValue);
  });

  let anterior = null;   // publicación en la que estaba el usuario
  setInterval(() => {
    if (document.hidden) { ultimaAccion = antes = performance.now(); return; }   // oculta: no se calcula nada
    if (obsoleto && titulo.textContent !== "Recarga la página (F5)") titulo.textContent = "Recarga la página (F5)";
    const n = performance.now(), dt = clamp((n - antes) / 1000, 0, 0.5);
    antes = n;
    if (n - ultimoAviso >= A.AVISO) avisar();
    if (!A.KERN_solo_activo || n - ultimoGesto < A.KERN_inactividad * 1000) activo += dt;
    let quieto = (n - ultimaAccion) / 1000;
    if (n - ultimoScroll > A.VELOCIDAD_REPOSO) velocidad *= Math.exp(-dt * A.VELOCIDAD_FRENADO);
    if (velocidad < 1) velocidad = 0;
    if (n - ultimoScroll > A.SCRL_pausa * 1000) pasadas = 0;

    const k01 = clamp((activo - A.KERN_espera) / A.KERN_duracion, 0, 1);
    const meta = {
      KERN: k01 * k01 * (3 - 2 * k01) * 100,   // arranca y termina muy suave
      FRAG: clamp(clics / A.FRAG_clics, 0, 1) * 100,
      SCRL: pasadas > A.SCRL_publicaciones && velocidad >= A.SCRL_velocidad_minima
        ? clamp(velocidad / A.SCRL_velocidad, 0, 1) * 100 : 0
    };
    if (meta.SCRL > 0 && !gestoContado) { gestoContado = true; scrolls++; }   // un scroll compulsivo
    for (const k in meta) {
      let r = A.SUAVIZADO;
      if (k === "SCRL") r = meta[k] > nivel[k] ? A.SCRL_subida : A.SCRL_vuelta;
      nivel[k] += (meta[k] - nivel[k]) * (1 - Math.exp(-r * dt));
    }

    for (const el of borrados.keys()) {
      if (!haSalido(el)) continue;
      el.style.removeProperty("--ub-elim");
      borrados.delete(el);
    }
    const actual = contenidoActual();
    if (actual !== anterior) {   // otra publicación: la cuenta de ELIM empieza de cero
      if (anterior) { ultimaAccion = n; quieto = 0; }
      anterior = actual;
    }
    const borrando = clamp((quieto - A.ELIM_espera) / (A.ELIM_completo - A.ELIM_espera), 0, 1) * 100;
    if (borrando > 0 && actual) {
      const b = borrados.get(actual) || { nivel: 0 };
      const paso = 100 * dt / (A.ELIM_completo - A.ELIM_espera);   // avance máximo por tick: sin saltos
      b.nivel = Math.max(b.nivel, Math.min(borrando, b.nivel + paso));   // nunca baja
      if (b.nivel >= 99.5 && !b.contada) { b.contada = true; borradas++; }   // publicación borrada
      borrados.set(actual, b);
      actual.style.setProperty("--ub-elim", Math.round(b.nivel));
    }
    const elim = borrados.get(actual)?.nivel || 0;

    /* solo se reescribe si cambia: recalcular todo Instagram es costoso */
    /* el kerning avanza en pasos de 0,1 para que no se vean saltos */
    for (const k in nivel) {
      const v = k === "KERN" ? Math.round(nivel[k] * 10) / 10 : Math.round(nivel[k]);
      if (v !== escrito[k]) html.style.setProperty("--ub-" + k.toLowerCase(), (escrito[k] = v));
    }
    if (verPanel) {
      pintarFila("KERN", nivel.KERN, `${activo.toFixed(0)} s en esta red`);
      pintarFila("FRAG", nivel.FRAG, `${Math.floor(Math.min(clics, A.FRAG_clics))} de ${A.FRAG_clics} clics`);
      pintarFila("SCRL", nivel.SCRL, `${velocidad.toFixed(0)} px/s · ${pasadas.toFixed(1)} publicaciones`);
      pintarFila("ELIM", elim, `${quieto.toFixed(0)} s sin moverse`);
    }
  }, A.TICK);
})();
