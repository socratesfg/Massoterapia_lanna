/* =====================================================
   CABEÇALHO COM MEGA MENU — comportamento
   Salve como js/header.js e carregue com: <script src="js/header.js" defer></script>
   ===================================================== */
(() => {
  const header = document.getElementById("mm-header");
  if (!header) return;

  const nav = document.getElementById("mm-nav");
  const burger = document.getElementById("mm-burger");
  const items = Array.from(header.querySelectorAll(".mm-has-panel"));
  const desktop = window.matchMedia("(min-width: 960px)");
  const canHover = window.matchMedia("(hover: hover)");
  const CLOSE_DELAY = 180; // tolerância ao mover o mouse até o painel

  let closeTimer = 0;

  /* ---------- abrir / fechar painéis ---------- */

  function setOpen(item, open) {
    item.classList.toggle("is-open", open);
    const trigger = item.querySelector(":scope > .mm-link");
    if (trigger) trigger.setAttribute("aria-expanded", String(open));
  }

  function closeAll(except) {
    items.forEach((item) => {
      if (item !== except) setOpen(item, false);
    });
  }

  function closeMobileMenu() {
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
    burger.setAttribute("aria-label", "Abrir menu");
  }

  items.forEach((item) => {
    const trigger = item.querySelector(":scope > .mm-link");

    // Hover (somente desktop com mouse)
    item.addEventListener("mouseenter", () => {
      if (!desktop.matches || !canHover.matches) return;
      clearTimeout(closeTimer);
      closeAll(item);
      setOpen(item, true);
    });

    item.addEventListener("mouseleave", () => {
      if (!desktop.matches || !canHover.matches) return;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => setOpen(item, false), CLOSE_DELAY);
    });

    // Clique / toque / Enter / Espaço (acessibilidade e mobile)
    trigger.addEventListener("click", () => {
      const willOpen = !item.classList.contains("is-open");
      if (desktop.matches) closeAll(item);
      setOpen(item, willOpen);
    });

    // Seta para baixo abre o painel e foca o primeiro link
    trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        closeAll(item);
        setOpen(item, true);
        item.querySelector(".mm-panel a")?.focus();
      }
    });

    // Fecha quando o foco do teclado sai do item (desktop)
    item.addEventListener("focusout", (event) => {
      if (!desktop.matches) return;
      if (!item.contains(event.relatedTarget)) setOpen(item, false);
    });
  });

  /* ---------- ESC e clique fora ---------- */

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;

    const openItem = items.find((item) => item.classList.contains("is-open"));
    closeAll();

    if (openItem) {
      openItem.querySelector(":scope > .mm-link")?.focus();
    } else if (nav.classList.contains("is-open")) {
      closeMobileMenu();
      burger.focus();
    }
  });

  document.addEventListener("click", (event) => {
    if (!header.contains(event.target)) {
      closeAll();
      closeMobileMenu();
    }
  });

  /* ---------- hambúrguer ---------- */

  burger.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    if (!open) closeAll();
  });

  desktop.addEventListener("change", () => {
    closeAll();
    closeMobileMenu();
  });

  /* ---------- sombra ao rolar ---------- */

  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 10);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- busca: usa o filtro que já existe na página ---------- */

  function goToSearch({ specialty = "", text = "" } = {}) {
    const openButton = document.getElementById("open-search");
    const specialtyInput = document.getElementById("therapy-specialty");
    const locationInput = document.getElementById("location");
    const target = document.getElementById("buscar");

    if (openButton && openButton.getAttribute("aria-expanded") === "false") {
      openButton.click();
    }

    if (specialtyInput && (specialty || text)) {
      specialtyInput.value = specialty || text;
      specialtyInput.dispatchEvent(new Event("input", { bubbles: true }));
    }

    target?.scrollIntoView({ behavior: "smooth", block: "center" });

    setTimeout(() => {
      (specialty || text ? locationInput : specialtyInput)?.focus({ preventScroll: true });
    }, 450);
  }

  // Links do painel com data-specialty preenchem o filtro da home
  header.querySelectorAll("a[data-specialty]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      closeAll();
      closeMobileMenu();
      goToSearch({ specialty: link.dataset.specialty });
    });
  });

  // Campos de busca do cabeçalho (desktop e mobile)
  header.querySelectorAll("form.mm-search").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const value = form.querySelector("input").value.trim();
      closeAll();
      closeMobileMenu();
      goToSearch({ text: value });
    });
  });

  // Qualquer outro link do menu fecha tudo
  header.querySelectorAll(".mm-panel a:not([data-specialty]), .mm-list > li > a").forEach((link) => {
    link.addEventListener("click", () => {
      closeAll();
      closeMobileMenu();
    });
  });
})();
