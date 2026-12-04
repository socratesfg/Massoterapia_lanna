"use strict";

/* =====================================================
   BEMVIVER — JAVASCRIPT COMPLETO
   Autocomplete, filtros e interações da página inicial
   ===================================================== */

document.addEventListener("DOMContentLoaded", () => {
  // ---------- Elementos HTML ----------

  const searchForm = document.querySelector("#search-form");
  const locationInput = document.querySelector("#location");
  const locationList = document.querySelector("#location-autocomplete");

  const categoryInput = document.querySelector("#therapy-category");
  const specialtyInput = document.querySelector("#therapy-specialty");
  const specialtyList = document.querySelector("#specialty-autocomplete");

  const searchMessage = document.querySelector("#search-message");
  const currentYear = document.querySelector("#current-year");

  const searchPanel = document.querySelector("#search-panel");
  const openSearchButton = document.querySelector("#open-search");

  // ---------- Catálogo de especialidades ----------

  const categories = {
    corporal: [
      "Massoterapia",
      "Quiropraxia",
      "Reflexologia podal",
      "Reflexologia das mãos",
      "Acupuntura",
      "Auriculoterapia",
      "Drenagem linfática",
      "Liberação miofascial",
      "Shiatsu",
      "Massagem relaxante",
      "Massagem desportiva"
    ],

    energetica: [
      "Reiki",
      "Cura prânica",
      "Cristaloterapia",
      "Cromoterapia",
      "Terapia floral",
      "Barras de Access"
    ],

    emocional: [
      "Hipnoterapia",
      "Constelação familiar",
      "Meditação guiada",
      "Mindfulness",
      "Aromaterapia"
    ],

    "estilo-vida": [
      "Ayurveda",
      "Fitoterapia",
      "Herbologia",
      "Yoga",
      "Respiração consciente"
    ]
  };

  // ---------- Estado da aplicação ----------

  let municipalities = [];
  let states = [];

  let locationsLoaded = false;
  let locationsPromise = null;

  let selectedLocation = null;
  let selectedSpecialty = "";

  let locationRequestId = 0;

  const MAX_LOCATION_OPTIONS = 8;

  // ---------- Funções auxiliares ----------

  function normalizeText(value) {
    return String(value ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLocaleLowerCase("pt-BR")
      .trim();
  }

  function prefersReducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function setMessage(message, type = "") {
    if (!searchMessage) return;

    searchMessage.textContent = message;
    searchMessage.classList.remove("error", "success");

    if (type) {
      searchMessage.classList.add(type);
    }
  }

  function getAvailableSpecialties() {
    const category = categoryInput?.value ?? "";

    if (category && categories[category]) {
      return categories[category];
    }

    return [...new Set(Object.values(categories).flat())]
      .sort((a, b) => a.localeCompare(b, "pt-BR"));
  }

  function getSelectedCategoryLabel() {
    const option = categoryInput?.selectedOptions?.[0];

    return categoryInput?.value ? option?.textContent.trim() ?? "" : "";
  }

  // O filtro fica dentro de #search-panel, que começa escondido.
  // Qualquer ação que dependa dele garante que o painel esteja aberto.
  function ensureSearchPanelOpen() {
    if (searchPanel && searchPanel.hidden) {
      searchPanel.hidden = false;
      openSearchButton?.setAttribute("aria-expanded", "true");
    }
  }

  function createOptionButton(option, onSelect) {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "autocomplete-option";
    button.setAttribute("role", "option");
    button.textContent = option.label;

    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });

    button.addEventListener("click", () => {
      onSelect(option);
    });

    return button;
  }

  // ---------- Controle das listas de sugestões ----------

  function closeList(list, input) {
    if (!list) return;

    list.hidden = true;
    list.classList.remove("is-open");

    if (input) {
      input.setAttribute("aria-expanded", "false");
    }
  }

  function openList(list, input) {
    if (!list) return;

    list.hidden = false;
    list.classList.add("is-open");

    if (input) {
      input.setAttribute("aria-expanded", "true");
    }
  }

  function showListMessage(list, input, message) {
    if (!list) return;

    list.replaceChildren();

    const item = document.createElement("div");
    item.className = "autocomplete-empty";
    item.textContent = message;

    list.appendChild(item);
    openList(list, input);
  }

  function showOptions(list, input, options, onSelect, emptyMessage) {
    if (!list) return;

    list.replaceChildren();

    if (options.length === 0) {
      showListMessage(list, input, emptyMessage);
      return;
    }

    options.forEach((option) => {
      list.appendChild(createOptionButton(option, onSelect));
    });

    openList(list, input);
  }

  // Navegação por teclado: setas movem entre as opções, Esc fecha a lista.
  function handleListKeys(event, list, input) {
    if (!list || list.hidden) return;

    const options = [...list.querySelectorAll(".autocomplete-option")];
    const index = options.indexOf(document.activeElement);

    if (event.key === "Escape") {
      closeList(list, input);
      input.focus();
      return;
    }

    if (options.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      options[Math.min(index + 1, options.length - 1)].focus();
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (index <= 0) {
        input.focus();
      } else {
        options[index - 1].focus();
      }
    }
  }

  // ---------- Normalização dos dados do IBGE ----------

  function getMunicipalityState(municipality) {
    const oldStructure = municipality
      .microrregiao
      ?.mesorregiao
      ?.UF;

    const newStructure = municipality[
      "regiao-imediata"
    ]?.[
      "regiao-intermediaria"
    ]?.UF;

    return oldStructure ?? newStructure ?? null;
  }

  // ---------- Carregar cidades e estados brasileiros ----------

  function loadLocations() {
    if (locationsLoaded) return Promise.resolve(true);
    if (locationsPromise) return locationsPromise;

    locationsPromise = (async () => {
      try {
        const [municipalityResponse, stateResponse] = await Promise.all([
          fetch(
            "https://servicodados.ibge.gov.br/api/v1/localidades/municipios"
          ),
          fetch(
            "https://servicodados.ibge.gov.br/api/v1/localidades/estados"
          )
        ]);

        if (!municipalityResponse.ok || !stateResponse.ok) {
          throw new Error("A API do IBGE retornou um erro.");
        }

        const [municipalityData, stateData] = await Promise.all([
          municipalityResponse.json(),
          stateResponse.json()
        ]);

        states = stateData
          .map((state) => ({
            type: "state",
            name: state.nome,
            uf: state.sigla,
            label: `${state.nome} (${state.sigla})`,
            key: normalizeText(state.nome),
            ufKey: normalizeText(state.sigla)
          }))
          .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));

        municipalities = municipalityData
          .map((municipality) => {
            const state = getMunicipalityState(municipality);
            const uf = state?.sigla ?? "";

            return {
              type: "city",
              name: municipality.nome,
              uf,
              label: `${municipality.nome} - ${uf}`,
              key: normalizeText(municipality.nome),
              ufKey: normalizeText(uf)
            };
          })
          .filter((municipality) => municipality.uf);

        locationsLoaded = true;
        return true;
      } catch (error) {
        console.error("Não foi possível carregar as cidades:", error);

        // Permite tentar de novo na próxima vez.
        locationsPromise = null;
        return false;
      }
    })();

    return locationsPromise;
  }

  // ---------- Busca de cidades e estados ----------

  // Aceita "Manaus", "AM", "Manaus AM", "Manaus - AM" e "Manaus, AM".
  function parseLocationQuery(rawValue) {
    const text = normalizeText(rawValue);
    const match = text.match(/^(.*?)[\s,/-]+([a-z]{2})$/);

    if (match && states.some((state) => state.ufKey === match[2])) {
      return { term: match[1].trim(), uf: match[2] };
    }

    return { term: text, uf: "" };
  }

  function findLocationMatches(rawValue) {
    const { term, uf } = parseLocationQuery(rawValue);

    if (!term && !uf) return [];

    const stateMatches = uf
      ? []
      : states
          .filter((state) => state.key.startsWith(term) || state.ufKey === term)
          .slice(0, 3);

    const cityMatches = municipalities
      .filter((city) => {
        if (uf && city.ufKey !== uf) return false;
        return !term || city.key.includes(term);
      })
      .sort((a, b) => {
        const aStarts = a.key.startsWith(term) ? 0 : 1;
        const bStarts = b.key.startsWith(term) ? 0 : 1;

        return (
          aStarts - bStarts ||
          a.name.localeCompare(b.name, "pt-BR") ||
          a.uf.localeCompare(b.uf, "pt-BR")
        );
      });

    return [...stateMatches, ...cityMatches];
  }

  // Procura uma correspondência exata para o que a pessoa digitou.
  // Retorna { match } ou { ambiguous: true } ou { match: null }.
  function resolveTypedLocation(rawValue) {
    const { term, uf } = parseLocationQuery(rawValue);
    const matches = findLocationMatches(rawValue);

    const exact = matches.filter((item) => {
      if (item.type === "state") {
        return !uf && (item.ufKey === term || item.key === term);
      }

      return item.key === term;
    });

    const exactCities = exact.filter((item) => item.type === "city");

    if (exactCities.length === 1) return { match: exactCities[0] };
    if (exactCities.length === 0 && exact.length === 1) {
      return { match: exact[0] };
    }
    if (exact.length > 1) return { ambiguous: true };

    return { match: null };
  }

  function selectLocation(option) {
    selectedLocation = option;

    if (locationInput) {
      locationInput.value = option.label;
    }

    closeList(locationList, locationInput);
    setMessage("");
    locationInput?.focus();
  }

  async function renderLocationSuggestions() {
    if (!locationInput || !locationList) return;

    const value = locationInput.value;
    const requestId = ++locationRequestId;

    if (!value.trim()) {
      closeList(locationList, locationInput);
      return;
    }

    if (!locationsLoaded) {
      showListMessage(locationList, locationInput, "Carregando cidades…");
      const loaded = await loadLocations();

      // Ignora respostas antigas se a pessoa continuou digitando.
      if (requestId !== locationRequestId) return;

      if (!loaded) {
        showListMessage(
          locationList,
          locationInput,
          "Não foi possível carregar as cidades. Tente novamente."
        );
        return;
      }
    }

    const options = findLocationMatches(value).slice(0, MAX_LOCATION_OPTIONS);

    showOptions(
      locationList,
      locationInput,
      options,
      selectLocation,
      "Nenhuma cidade ou estado encontrado."
    );
  }

  // ---------- Especialidades ----------

  function selectSpecialty(option) {
    selectedSpecialty = option.label;

    if (specialtyInput) {
      specialtyInput.value = option.label;
    }

    closeList(specialtyList, specialtyInput);
    setMessage("");
    specialtyInput?.focus();
  }

  function renderSpecialtySuggestions() {
    if (!specialtyInput || !specialtyList) return;

    const query = normalizeText(specialtyInput.value);

    const options = getAvailableSpecialties()
      .filter((specialty) => normalizeText(specialty).includes(query))
      .map((specialty) => ({ label: specialty }));

    showOptions(
      specialtyList,
      specialtyInput,
      options,
      selectSpecialty,
      "Nenhuma especialidade encontrada."
    );
  }

  function handleCategoryChange() {
    const available = getAvailableSpecialties();

    // Se a especialidade escolhida não pertence à nova categoria, limpa.
    if (
      specialtyInput &&
      specialtyInput.value &&
      !available.some(
        (specialty) =>
          normalizeText(specialty) === normalizeText(specialtyInput.value)
      )
    ) {
      specialtyInput.value = "";
      selectedSpecialty = "";
    }

    closeList(specialtyList, specialtyInput);
  }

  // ---------- Envio da pesquisa ----------

  async function resolveLocationForSubmit() {
    const typed = locationInput?.value.trim() ?? "";

    if (!typed) {
      setMessage("Informe a cidade ou o estado para buscar.", "error");
      locationInput?.focus();
      return null;
    }

    if (
      selectedLocation &&
      normalizeText(selectedLocation.label) === normalizeText(typed)
    ) {
      return selectedLocation;
    }

    if (!locationsLoaded) {
      setMessage("Carregando cidades…");

      const loaded = await loadLocations();

      if (!loaded) {
        setMessage(
          "Não foi possível carregar as cidades. Verifique sua conexão e tente novamente.",
          "error"
        );
        return null;
      }
    }

    const { match, ambiguous } = resolveTypedLocation(typed);

    if (match) {
      selectedLocation = match;
      locationInput.value = match.label;
      return match;
    }

    setMessage(
      ambiguous
        ? "Há mais de um local com esse nome. Escolha um da lista."
        : "Não encontramos esse local. Escolha uma opção da lista.",
      "error"
    );

    locationInput.focus();
    renderLocationSuggestions();

    return null;
  }

  function resolveSpecialtyForSubmit() {
    const typed = specialtyInput?.value.trim() ?? "";

    if (!typed) {
      selectedSpecialty = "";
      return "";
    }

    const match = getAvailableSpecialties().find(
      (specialty) => normalizeText(specialty) === normalizeText(typed)
    );

    if (match) {
      selectedSpecialty = match;
      specialtyInput.value = match;
      return match;
    }

    setMessage(
      "Escolha uma especialidade da lista ou deixe o campo em branco.",
      "error"
    );

    specialtyInput.focus();
    renderSpecialtySuggestions();

    return null;
  }

  async function handleSearchSubmit(event) {
    event.preventDefault();

    closeList(locationList, locationInput);
    closeList(specialtyList, specialtyInput);
    setMessage("");

    const location = await resolveLocationForSubmit();
    if (!location) return;

    const specialty = resolveSpecialtyForSubmit();
    if (specialty === null) return;

    const category = categoryInput?.value ?? "";
    const categoryLabel = getSelectedCategoryLabel();

    // PONTO DE INTEGRAÇÃO: quando existir a lista de profissionais
    // (página de resultados ou API), escute este evento:
    //   document.addEventListener("professionals:search", (e) => { ... });
    document.dispatchEvent(
      new CustomEvent("professionals:search", {
        detail: { location, category, specialty }
      })
    );

    let what = "profissionais";

    if (specialty) {
      what = `profissionais de ${specialty}`;
    } else if (categoryLabel) {
      what = `profissionais em ${categoryLabel.toLocaleLowerCase("pt-BR")}`;
    }

    setMessage(`Buscando ${what} em ${location.label}…`, "success");
  }

  // ---------- Categorias ----------

  function showCategoryCounts() {
    document.querySelectorAll("[data-category-count]").forEach((element) => {
      const list = categories[element.dataset.categoryCount];

      if (!list) return;

      element.textContent =
        list.length === 1
          ? "1 especialidade"
          : `${list.length} especialidades`;
    });
  }

  function handleCategoryLinkClick(event) {
    const key = event.currentTarget.dataset.category;

    if (!key || !categories[key] || !categoryInput) return;

    categoryInput.value = key;
    handleCategoryChange();
    ensureSearchPanelOpen();

    document.querySelector("#buscar")?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center"
    });

    locationInput?.focus({ preventScroll: true });

    setMessage(
      `Categoria selecionada: ${getSelectedCategoryLabel()}. Agora informe sua cidade.`
    );
  }

  // ---------- Carrossel de fotos do início ----------
  // Lê assets/img/img1.png, img2.png, img3.png... até faltar um número.
  // Para trocar ou acrescentar fotos, basta salvar os arquivos nessa pasta.

  function setupHeroCarousel() {
    const carousel = document.querySelector("#hero-carousel");
    const slidesBox = document.querySelector("#hero-slides");
    const dotsBox = document.querySelector("#hero-dots");

    if (!carousel || !slidesBox || !dotsBox) return;

    const IMAGE_FOLDER = "assets/img/";
    const MAX_IMAGES = 12;
    const FALLBACK_IMAGE = "assets/hero-massagem.png";
    const AUTOPLAY_MS = 5000;

    const slides = [];
    let dots = [];
    let current = 0;
    let timer = null;
    let hovering = false;

    function loadImage(src) {
      return new Promise((resolve) => {
        const image = new Image();

        image.onload = () => resolve(true);
        image.onerror = () => resolve(false);
        image.src = src;
      });
    }

    function show(index) {
      current = index;

      slides.forEach((slide, i) => {
        slide.classList.toggle("is-active", i === index);
      });

      dots.forEach((dot, i) => {
        if (i === index) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });
    }

    function stopAutoplay() {
      window.clearInterval(timer);
      timer = null;
    }

    function startAutoplay() {
      stopAutoplay();

      if (slides.length < 2 || hovering || prefersReducedMotion()) return;
      if (document.hidden) return;

      timer = window.setInterval(() => {
        show((current + 1) % slides.length);
      }, AUTOPLAY_MS);
    }

    function renderDots() {
      dots = slides.map((slide, index) => {
        const dot = document.createElement("button");

        dot.type = "button";
        dot.className = "hero-dot";
        dot.setAttribute("aria-label", `Mostrar foto ${index + 1} de ${slides.length}`);

        dot.addEventListener("click", () => {
          show(index);
          startAutoplay();
        });

        return dot;
      });

      dotsBox.replaceChildren(...dots);
      show(current);
    }

    function addSlide(src) {
      const image = document.createElement("img");

      image.className = "hero-slide";
      image.src = src;
      image.alt = "";
      image.decoding = "async";

      slidesBox.appendChild(image);
      slides.push(image);

      if (slides.length === 1) {
        show(0);
      }

      // Com 2 ou mais fotos aparecem os indicadores e o avanço automático
      if (slides.length >= 2) {
        renderDots();
        startAutoplay();
      }
    }

    async function discoverImages() {
      for (let i = 1; i <= MAX_IMAGES; i += 1) {
        const src = `${IMAGE_FOLDER}img${i}.png`;

        if (!(await loadImage(src))) break;

        addSlide(src);
      }

      // Se nenhuma foto nova foi salva ainda, usa a imagem antiga
      if (slides.length === 0 && (await loadImage(FALLBACK_IMAGE))) {
        addSlide(FALLBACK_IMAGE);
      }
    }

    // Pausa enquanto o mouse ou o foco estão no carrossel e com a aba oculta
    carousel.addEventListener("mouseenter", () => {
      hovering = true;
      stopAutoplay();
    });

    carousel.addEventListener("mouseleave", () => {
      hovering = false;
      startAutoplay();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopAutoplay();
      } else {
        startAutoplay();
      }
    });

    discoverImages();
  }

  // ---------- Carrosséis do celular (indicadores) ----------

  function setupCarousel(carouselSelector, dotsSelector, itemName) {
    const carousel = document.querySelector(carouselSelector);
    const dotsContainer = document.querySelector(dotsSelector);

    if (!carousel || !dotsContainer) return;

    const items = [...carousel.children];

    if (items.length < 2) return;

    const dots = items.map((item, index) => {
      const dot = document.createElement("button");

      dot.type = "button";
      dot.className = "carousel-dot";
      dot.setAttribute("aria-label", `${itemName} ${index + 1} de ${items.length}`);

      dot.addEventListener("click", () => {
        const padding =
          parseFloat(getComputedStyle(carousel).paddingLeft) || 0;

        carousel.scrollTo({
          left: item.offsetLeft - padding,
          behavior: prefersReducedMotion() ? "auto" : "smooth"
        });
      });

      return dot;
    });

    dotsContainer.replaceChildren(...dots);

    let ticking = false;

    function update() {
      ticking = false;

      const padding = parseFloat(getComputedStyle(carousel).paddingLeft) || 0;
      const scrollable = carousel.scrollWidth > carousel.clientWidth + 4;
      const atEnd =
        carousel.scrollLeft + carousel.clientWidth >= carousel.scrollWidth - 4;

      let active = 0;

      if (scrollable && atEnd) {
        active = items.length - 1;
      } else {
        let best = Infinity;

        items.forEach((item, index) => {
          const distance = Math.abs(
            item.offsetLeft - padding - carousel.scrollLeft
          );

          if (distance < best) {
            best = distance;
            active = index;
          }
        });
      }

      dots.forEach((dot, index) => {
        if (index === active) {
          dot.setAttribute("aria-current", "true");
        } else {
          dot.removeAttribute("aria-current");
        }
      });
    }

    function requestUpdate() {
      if (ticking) return;

      ticking = true;
      window.requestAnimationFrame(update);
    }

    carousel.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate);

    update();
  }

  // ---------- Eventos ----------

  // Localização
  if (locationInput && locationList) {
    locationInput.addEventListener("focus", () => {
      // Já começa a baixar a lista de cidades para a busca ficar rápida.
      loadLocations();

      if (locationInput.value.trim()) {
        renderLocationSuggestions();
      }
    });

    locationInput.addEventListener("input", () => {
      selectedLocation = null;
      renderLocationSuggestions();
    });

    locationInput.addEventListener("keydown", (event) => {
      handleListKeys(event, locationList, locationInput);
    });

    locationList.addEventListener("keydown", (event) => {
      handleListKeys(event, locationList, locationInput);
    });
  }

  // Categoria
  if (categoryInput) {
    categoryInput.addEventListener("change", handleCategoryChange);
  }

  // Especialidade
  if (specialtyInput && specialtyList) {
    specialtyInput.addEventListener("focus", renderSpecialtySuggestions);

    specialtyInput.addEventListener("input", () => {
      selectedSpecialty = "";
      renderSpecialtySuggestions();
    });

    specialtyInput.addEventListener("keydown", (event) => {
      handleListKeys(event, specialtyList, specialtyInput);
    });

    specialtyList.addEventListener("keydown", (event) => {
      handleListKeys(event, specialtyList, specialtyInput);
    });
  }

  // Fecha as listas ao clicar fora delas
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".autocomplete-field")) {
      closeList(locationList, locationInput);
      closeList(specialtyList, specialtyInput);
    }
  });

  // Envio da pesquisa
  if (searchForm) {
    searchForm.addEventListener("submit", handleSearchSubmit);
  }

  // Botões "Explorar" das categorias
  document.querySelectorAll(".category-link").forEach((button) => {
    button.addEventListener("click", handleCategoryLinkClick);
  });

  // Botão "Buscar profissional": abre (ou fecha) o filtro de busca
  if (openSearchButton && searchPanel) {
    openSearchButton.addEventListener("click", () => {
      const willOpen = searchPanel.hidden;

      searchPanel.hidden = !willOpen;
      openSearchButton.setAttribute("aria-expanded", String(willOpen));

      if (willOpen && locationInput) {
        // preventScroll evita que a página "pule" ao focar o campo
        locationInput.focus({ preventScroll: true });
      }
    });
  }

  // Links para #buscar (ex.: "Encontrar profissionais") abrem o filtro
  // antes de rolar até ele.
  document.addEventListener(
    "click",
    (event) => {
      if (event.target.closest('a[href="#buscar"]')) {
        ensureSearchPanelOpen();
      }
    },
    true
  );

  if (window.location.hash === "#buscar") {
    ensureSearchPanelOpen();
  }

  // ---------- Inicialização ----------

  setupHeroCarousel();
  showCategoryCounts();

  setupCarousel("#categories-carousel", "#categories-dots", "Categoria");
  setupCarousel("#access-carousel", "#access-dots", "Opção de acesso");
  setupCarousel("#steps-carousel", "#steps-dots", "Passo");

  if (currentYear) {
    currentYear.textContent = new Date().getFullYear();
  }
});
