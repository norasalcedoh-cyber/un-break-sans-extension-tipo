/* ============================================================
   CONFIGURACIÓN ÚNICA DE UN-BREAK
   Todos los números están aquí. Tras cambiarlos: ↻ en
   chrome://extensions y recargar las pestañas (F5).
   El modo demostración y el panel se cambian en el popup.
   ============================================================ */
const AJUSTES = {
  /* estado de los interruptores la primera vez */
  DEMO_INICIAL: true,
  PANEL_INICIAL: true,
  BOTON_EN_PANEL: true,   // botón «Ver mi uso» en el panel: abre una tarjeta dentro de la red

  /* ---------- valores iguales en los dos modos ---------- */
  comunes: {
    /* KERN: tiempo de uso */
    KERN_espera: 10,          // s en la web antes de empezar          (Tabla 2)
    KERN_duracion: 300,       // s desde que empieza hasta el 100 %    (Tabla 2)
    KERN_solo_activo: false,  // false = cuenta todo el tiempo con la pestaña visible
    KERN_inactividad: 2.5,    // s sin gestos para considerar inactivo (solo si KERN_solo_activo)

    /* FRAG: clics */
    FRAG_clics: 5,            // clics para el 100 %                   (Tabla 2)
    FRAG_olvido: 0,           // clics que se olvidan por minuto (0 = ninguno)

    /* SCRL: velocidad de scroll */
    SCRL_publicaciones: 3,    // solo si en un gesto se pasan MÁS de estas (Tabla 2)
    SCRL_velocidad: 1200,     // px/s para el 100 %                    (Tabla 2)
    SCRL_velocidad_minima: 400, // px/s por debajo de los cuales es lectura tranquila
    SCRL_pausa: 0.6,          // s parado para dar por terminado un gesto
    SCRL_subida: 8,           // rapidez con la que aparece
    SCRL_vuelta: 0.4,         // rapidez con la que se va al parar

    /* ELIM: permanencia */
    ELIM_espera: 2,           // s sin moverse antes de empezar        (Tabla 2)
    ELIM_completo: 20,        // s sin moverse para el 100 % (el artículo decía 6)

    /* recuperación */
    PAUSA_MINIMA: 3,          // las ausencias más cortas (s) no cuentan
    DURACION_MINIMA: 0.5,     // parte de la pausa exigida aunque apenas se haya navegado alterado
    TRAMOS: {                 // [inicio, fin] dentro de la pausa      (Tabla 3)
      scroll: [0, 0.40],
      frag:   [0.20, 0.75],
      kern:   [0.40, 1],
      elim:   [0.60, 1]
    },

    /* datos para la infografía (solo en chrome.storage.local) */
    HISTORIAL: 20,            // pausas guardadas como máximo
    DIAS_GUARDADOS: 30,       // días de estadísticas que se conservan

    /* ajustes técnicos */
    VELOCIDAD_REPOSO: 90,     // ms sin eventos de scroll para empezar a bajar la velocidad medida
    TICK: 100,                // ms entre actualizaciones de los ejes
    AVISO: 1000,              // ms entre guardados del estado compartido
    SUAVIZADO: 4,             // rapidez con la que KERN y FRAG se acercan a su objetivo
    VELOCIDAD_PESO: 0.45,     // peso de cada medida nueva de velocidad
    VELOCIDAD_TOPE: 2.5,      // tope = SCRL_velocidad × esto
    VELOCIDAD_FRENADO: 8,     // rapidez con la que cae la velocidad medida al parar
    MARGEN_SCROLL: 500,       // ms máximos entre dos medidas de un mismo movimiento
    ALTO_MINIMO: 80,          // px mínimos para tomar un elemento como publicación
    ALTO_SIN_PUBLICACIONES: 0.9  // si no hay ninguna: 1 publicación = 0,9 pantallas
  },

  /* ---------- modo normal ---------- */
  normal: {
    TIEMPO_MAXIMO: 600,         // pausa máxima: 10 minutos
    EXPOSICION_COMPLETA: 1200   // se alcanza tras 20 minutos con la tipografía al máximo
  },

  /* ---------- modo demostración ---------- */
  demo: {
    TIEMPO_MAXIMO: 60,
    EXPOSICION_COMPLETA: 60
  },

  /* ============================================================
     SELECTORES DE PUBLICACIÓN, por dominio.
     Es lo único que cambia entre plataformas. Las webs modifican
     su código a menudo: si ELIM o SCRL fallan en una, mirar aquí.
     ============================================================ */
  PLATAFORMAS: {
    // Feed y publicación abierta. Reels, historias y cuadrícula del perfil no usan <article>.
    "instagram.com": "article",
    // Cada entrada del feed.
    "facebook.com": "[aria-posinset]",
    // Cada tuit.
    "x.com": "article",
    // Cada vídeo del feed.
    "tiktok.com": 'article, [data-e2e="recommend-list-item-container"]',
    // Miniaturas, resultados, relacionados, Shorts, comentarios e información del vídeo.
    "youtube.com": "ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-video-renderer, ytd-comment-thread-renderer, ytd-watch-metadata"
  }
};

/* valores en vigor según el modo */
const ajustesDe = demo => ({ ...AJUSTES.comunes, ...(demo ? AJUSTES.demo : AJUSTES.normal) });
