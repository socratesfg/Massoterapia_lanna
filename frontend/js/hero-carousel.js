"use strict";

/* =====================================================
   HERO — CARROSSEL DE BANNERS COM BOTÃO REAL
   Salve como js/hero-carousel.js

   As artes (assets/img/img1.png, img2.png, img3.png) já têm o texto.
   O código coloca um botão clicável em cima do botão desenhado.
   "pos" é a posição dele em % da arte: left, top, width, height.
   ===================================================== */

(() => {
  const stage = document.getElementById("hero-stage");
  const track = document.getElementById("hero-stage-slides");
  const controls = document.getElementById("hero-stage-dots");
  if (!stage || !track || !controls) return;

  const AUTOPLAY_MS = 6000;
  const SWIPE_MIN_PX = 50;

  const ICONS = {
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.8-3.8"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19C5 10 10 5 20 4c0 10-5 15-15 15zM5 19c3-4 6-7 10-9"/></svg>'
  };

  const SLIDES = [
    {
      image: "img1.png",
      alt: "Seu bem-estar começa com a escolha certa. Encontre profissionais de terapias integrativas perto de você.",
      text: "Encontre sua terapia ideal",
      icon: "search",
      href: "#buscar",
      pos: [5.2, 74.6, 31.6, 9.4]
    },
    {
      image: "img2.png",
      alt: "Seu talento merece ser encontrado. Divulgue seus serviços e conquiste clientes.",
      text: "Cadastre-se como profissional",
      icon: "arrow",
      href: "pages/planos.html",
      pos: [53.3, 74.4, 32.4, 9.4]
    },
    {
      image: "img3.png",
      alt: "Um espaço dedicado ao cuidado e ao bem-estar. Conectamos pessoas a profissionais em todo o Brasil.",
      text: "Conheça o Espaço Corpo e Mente",
      icon: "leaf",
      href: "#sobre",
      pos: [7.5, 71.4, 35.2, 7.3]
    }
  ];

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  let timer = 0;
  let userPaused = false;
  let hover = false;
  let focus = false;

  // ---------- MONTAGEM ----------

  const slides = SLIDES.map((data, index) => {
    const slide = document.createElement("div");
    slide.className = "bn-slide";
    slide.setAttribute("role", "group");
    slide.setAttribute("aria-label", `Slide ${index + 1} de ${SLIDES.length}`);

    const img = document.createElement("img");
    img.src = "assets/img/" + data.image;
    img.alt = data.alt;
    img.width = 1600;
    img.height = 900;
    img.decoding = "async";

    const link = document.createElement("a");
    link.className = "bn-cta";
    link.href = data.href;
    link.innerHTML = `<span>${data.text}</span>${ICONS[data.icon]}`;
    const [left, top, width, height] = data.pos;
    Object.assign(link.style, {
      left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%`
    });

    slide.append(img, link);
    track.appendChild(slide);
    return slide;
  });

  const dots = SLIDES.map((data, index) => {
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "bn-dot";
    dot.setAttribute("aria-label", `Ir para o slide ${index + 1}`);
    dot.addEventListener("click", () => show(index));
    controls.appendChild(dot);
    return dot;
  });

  const pause = document.createElement("button");
  pause.type = "button";
  pause.className = "bn-pause";
  pause.addEventListener("click", () => {
    userPaused = !userPaused;
    schedule();
  });
  controls.appendChild(pause);

  // ---------- TROCA ----------

  function show(requested) {
    current = (requested + slides.length) % slides.length;

    slides.forEach((slide, i) => {
      const active = i === current;
      slide.classList.toggle("is-active", active);
      slide.inert = !active; // botões dos slides escondidos não recebem foco
    });

    dots.forEach((dot, i) => {
      if (i === current) dot.setAttribute("aria-current", "true");
      else dot.removeAttribute("aria-current");
    });

    schedule();
  }

  function schedule() {
    window.clearTimeout(timer);

    pause.hidden = reduceMotion.matches;
    pause.textContent = userPaused ? "▶" : "❚❚";
    pause.setAttribute("aria-label", userPaused ? "Retomar slides" : "Pausar slides");

    if (userPaused || hover || focus || document.hidden || reduceMotion.matches) return;
    timer = window.setTimeout(() => show(current + 1), AUTOPLAY_MS);
  }

  // ---------- PAUSA, TECLADO E TOQUE ----------

  stage.addEventListener("pointerenter", (e) => {
    if (e.pointerType === "mouse") { hover = true; schedule(); }
  });
  stage.addEventListener("pointerleave", (e) => {
    if (e.pointerType === "mouse") { hover = false; schedule(); }
  });
  stage.addEventListener("focusin", (e) => {
    if (e.target.matches(":focus-visible")) { focus = true; schedule(); }
  });
  stage.addEventListener("focusout", (e) => {
    if (!stage.contains(e.relatedTarget)) { focus = false; schedule(); }
  });
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(current + 1);
    if (e.key === "ArrowLeft") show(current - 1);
  });

  let startX = 0;
  let startY = 0;
  track.addEventListener("touchstart", (e) => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });
  track.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    const dy = e.changedTouches[0].clientY - startY;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    show(current + (dx < 0 ? 1 : -1));
  }, { passive: true });

  document.addEventListener("visibilitychange", schedule);
  reduceMotion.addEventListener("change", schedule);

  show(0);

  // ---------- JANELA DE BUSCA ----------

  const search = document.getElementById("bn-search");
  const panel = document.getElementById("search-panel");
  if (!search || !panel) return;

  function openSearch() {
    panel.hidden = false;
    if (!search.open) search.showModal();
    userPausedBySearch(true);
  }

  function userPausedBySearch(value) {
    focus = value;
    schedule();
  }

  // Botão do banner, menu, rodapé e "Explorar" das categorias
  document.addEventListener("click", (e) => {
    if (e.target.closest('a[href="#buscar"], .category-link')) {
      e.preventDefault();
      openSearch();
    }
  });

  search.querySelector(".bn-close").addEventListener("click", () => search.close());
  search.addEventListener("click", (e) => {
    if (e.target === search) search.close(); // clique fora fecha
  });
  search.addEventListener("close", () => userPausedBySearch(false));

  // Link de outra página apontando para index.html#buscar
  if (location.hash === "#buscar") openSearch();
})();
