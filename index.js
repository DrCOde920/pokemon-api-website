// Poke Web — main JS (clean consolidated implementation)
const API_BASE = "https://pokeapi.co/api/v2";
const LS_KEY = "poke_favs_v1";
let slideIndex = 0;
let slides = [];
let autoTimer = null;
let allPokemon = []; // lightweight index: {id, name, url, image}
const detailCache = new Map();
let favorites = new Set();
let previouslyFocused = null;

// Helpers
function extractIdFromUrl(url) {
  const m = url && url.match(/\/pokemon\/(\d+)\/?$/);
  return m ? Number(m[1]) : null;
}
function getArtworkUrl(id) {
  if (!id) return "";
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;
}

// Fetchers
async function fetchPokemonList(limit = 100) {
  const res = await fetch(`${API_BASE}/pokemon?limit=${limit}`);
  const json = await res.json();
  return json.results;
}
async function fetchPokemonDetail(url) {
  const res = await fetch(url);
  return res.json();
}

// Initialization
async function init() {
  try {
    showSkeletonGrid(12);
    loadFavoritesFromStorage();

    // full index (names + urls)
    const list = await fetchPokemonList(1025);
    allPokemon = list.map((p) => {
      const id = extractIdFromUrl(p.url);
      return { id: id, name: p.name, url: p.url, image: getArtworkUrl(id) };
    });

    // prefetch details for first 6 (slideshow)
    const firstSix = allPokemon.slice(0, 6);
    const details = await Promise.all(
      firstSix.map((p) => fetchPokemonDetail(p.url))
    );
    details.forEach((d) => detailCache.set(String(d.id), d));

    buildSlides(details);
    buildGrid(allPokemon.slice(0, 35));
    setupSearch();
    setupSidebarNav();
    setupKeyboard();
    setupControls();
    startAutoSlide();
  } catch (err) {
    console.error("Failed to initialize:", err);
  }
}

// Slides
function buildSlides(items) {
  const container = document.getElementById("slidesContainer");
  if (!container) return;
  container.innerHTML = "";
  slides = [];
  items.forEach((p) => {
    const slide = document.createElement("div");
    slide.className = "slideshow-slide";
    const img =
      (p.sprites &&
        p.sprites.other &&
        p.sprites.other["official-artwork"] &&
        p.sprites.other["official-artwork"].front_default) ||
      (p.sprites && p.sprites.front_default) ||
      p.image ||
      getArtworkUrl(p.id);
    slide.innerHTML = `
      <div class="pokemon-card" data-name="${p.name}">
        <img src="${img}" alt="${p.name}" />
        <h2>${capitalize(p.name)}</h2>
      </div>`;
    container.appendChild(slide);
    slides.push(slide);
    slide.addEventListener("click", () => openModal(p));
  });
  showSlide(0);
}

// Grid (works with lightweight index items)
function buildGrid(items) {
  const grid = document.getElementById("gridContainer");
  if (!grid) return;
  grid.innerHTML = "";
  items.forEach((p) => {
    const card = document.createElement("div");
    card.className = "card";
    card.dataset.name = (p.name || "").toLowerCase();
    card.dataset.id = p.id;
    card.tabIndex = 0;
    const imgSrc = p.image || "";
    card.innerHTML = `
      <button class="fav-btn" aria-pressed="false" title="Toggle favorite">☆</button>
      <img loading="lazy" src="${imgSrc}" alt="${p.name}" />
      <h3>${capitalize(p.name)}</h3>`;

    // open modal unless favourite button clicked
    card.addEventListener("click", (e) => {
      if (e.target.closest(".fav-btn")) return;
      openModal(p);
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter") openModal(p);
    });

    // favorite
    const favBtn = card.querySelector(".fav-btn");
    updateFavButtonState(favBtn, p.id);
    favBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      toggleFavorite(p.id);
      updateFavButtonState(favBtn, p.id);
    });

    grid.appendChild(card);
  });
  renderFavorites();
}

function updateFavButtonState(button, id) {
  if (!button) return;
  const isFav = favorites.has(String(id));
  button.setAttribute("aria-pressed", isFav ? "true" : "false");
  if (isFav) {
    button.classList.add("favorited");
    button.textContent = "★";
  } else {
    button.classList.remove("favorited");
    button.textContent = "☆";
  }
}

// Favorites storage
function loadFavoritesFromStorage() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    favorites = new Set(arr.map(String));
  } catch (e) {
    favorites = new Set();
  }
}
function saveFavoritesToStorage() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(Array.from(favorites)));
  } catch (e) {
    console.warn("Could not save favorites", e);
  }
}
function toggleFavorite(id) {
  const k = String(id);
  if (favorites.has(k)) favorites.delete(k);
  else favorites.add(k);
  saveFavoritesToStorage();
  renderFavorites();

  // also update main grid buttons
  document.querySelectorAll("#gridContainer .card").forEach((c) => {
    if (c.dataset.id == id) {
      const b = c.querySelector(".fav-btn");
      if (b) updateFavButtonState(b, id);
    }
  });
}

function renderFavorites() {
  const container = document.getElementById("favoritesContainer");
  if (!container) return;
  container.innerHTML = "";
  const favIds = new Set(Array.from(favorites));
  const favItems = allPokemon.filter((p) => favIds.has(String(p.id)));
  if (favItems.length === 0) {
    container.innerHTML =
      '<div style="color:#fff;padding:12px">No favorites yet — click the star on a Pokémon to add it.</div>';
    return;
  }
  favItems.forEach((p) => {
    const card = document.createElement("div");
    card.className = "card";
    card.dataset.name = (p.name || "").toLowerCase();
    card.dataset.id = p.id;
    card.tabIndex = 0;
    const imgSrc = p.image || "";
    card.innerHTML = `
      <button class="fav-btn favorited" aria-pressed="true" title="Remove favorite">★</button>
      <img loading="lazy" src="${imgSrc}" alt="${p.name}" />
      <h3>${capitalize(p.name)}</h3>`;
    const favBtn = card.querySelector(".fav-btn");
    favBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFavorite(p.id);
    });
    card.addEventListener("click", () => openModal(p));
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter") openModal(p);
    });
    container.appendChild(card);
  });
}

// Skeleton while loading
function showSkeletonGrid(count = 8) {
  const grid = document.getElementById("gridContainer");
  if (!grid) return;
  grid.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const el = document.createElement("div");
    el.className = "card skeleton";
    el.innerHTML = '<div class="s-img"></div><div class="s-line"></div>';
    grid.appendChild(el);
  }
}

// Sidebar nav
function setupSidebarNav() {
  const navFav = document.getElementById("navFavorites");
  const navBrowse = document.getElementById("navBrowse");
  const navHome = document.getElementById("navHome");
  const navAbout = document.getElementById("navAbout");
  if (navFav)
    navFav.addEventListener("click", (e) => {
      e.preventDefault();
      showFavoritesView();
    });
  if (navBrowse)
    navBrowse.addEventListener("click", (e) => {
      e.preventDefault();
      showBrowseView();
    });
  if (navHome)
    navHome.addEventListener("click", (e) => {
      e.preventDefault();
      showBrowseView();
    });
  if (navAbout)
    navAbout.addEventListener("click", (e) => {
      e.preventDefault();
      alert("Poke Web — demo");
    });

  // Mobile menu handlers
  const mobileNavFav = document.getElementById("mobileNavFavorites");
  const mobileNavBrowse = document.getElementById("mobileNavBrowse");
  const mobileNavHome = document.getElementById("mobileNavHome");
  const mobileNavAbout = document.getElementById("mobileNavAbout");
  if (mobileNavFav)
    mobileNavFav.addEventListener("click", (e) => {
      e.preventDefault();
      closeMobileMenu();
      showFavoritesView();
    });
  if (mobileNavBrowse)
    mobileNavBrowse.addEventListener("click", (e) => {
      e.preventDefault();
      closeMobileMenu();
      showBrowseView();
    });
  if (mobileNavHome)
    mobileNavHome.addEventListener("click", (e) => {
      e.preventDefault();
      closeMobileMenu();
      showBrowseView();
    });
  if (mobileNavAbout)
    mobileNavAbout.addEventListener("click", (e) => {
      e.preventDefault();
      closeMobileMenu();
      alert("Poke Web — demo");
    });
}
function showFavoritesView() {
  const favSec = document.getElementById("favoritesSection");
  const gridSec = document.querySelector(".grid-section");
  if (favSec) favSec.style.display = "block";
  if (gridSec) gridSec.style.display = "none";
}
function showBrowseView() {
  const favSec = document.getElementById("favoritesSection");
  const gridSec = document.querySelector(".grid-section");
  if (favSec) favSec.style.display = "none";
  if (gridSec) gridSec.style.display = "block";
}

// Mobile menu functions
function toggleMobileMenu() {
  const menu = document.getElementById("mobileMenu");
  if (menu) {
    menu.style.display = menu.style.display === "none" ? "flex" : "none";
  }
}
function closeMobileMenu() {
  const menu = document.getElementById("mobileMenu");
  if (menu) menu.style.display = "none";
}

// Mobile search modal functions
function openSearchModal() {
  const modal = document.getElementById("searchModal");
  if (modal) {
    modal.classList.add("show");
    const input = document.getElementById("searchInputModal");
    if (input) input.focus();
  }
}
function closeSearchModal() {
  const modal = document.getElementById("searchModal");
  if (modal) modal.classList.remove("show");
}

// Keyboard
function setupKeyboard() {
  document.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    if (e.key === "ArrowLeft") prevSlide();
    else if (e.key === "ArrowRight") nextSlide();
    else if (e.key === "Escape") {
      const modal = document.getElementById("modal");
      if (modal && modal.classList.contains("show")) closeModal();
    } else if (e.key === "Enter") {
      if (active && active.classList && active.classList.contains("card"))
        active.click();
    }
  });
}

// Search
function debounce(fn, ms = 200) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
function setupSearch() {
  const input = document.getElementById("searchInput");
  const modalInput = document.getElementById("searchInputModal");
  if (!input && !modalInput) return;

  const onChange = debounce((query) => {
    if (!query) {
      buildGrid(allPokemon.slice(0, 35));
    } else {
      const filtered = allPokemon.filter((p) =>
        p.name.toLowerCase().includes(query)
      );
      buildGrid(filtered);
    }
  }, 160);

  if (input) {
    input.addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      if (modalInput) modalInput.value = q;
      onChange(q);
    });
  }

  if (modalInput) {
    modalInput.addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      if (input) input.value = q;
      onChange(q);
    });
    // Close modal when user presses Escape
    modalInput.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeSearchModal();
    });
  }

  // Close search modal when clicking outside
  const modal = document.getElementById("searchModal");
  if (modal) {
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeSearchModal();
    });
  }
}
function filterGrid(query) {
  const cards = document.querySelectorAll("#gridContainer .card");
  cards.forEach((card) => {
    const name = card.dataset.name || card.textContent.toLowerCase();
    card.style.display = !query || name.includes(query) ? "block" : "none";
  });
}

// Slideshow controls
function showSlide(i) {
  if (slides.length === 0) return;
  slides.forEach((s) => s.classList.remove("active"));
  slideIndex = (i + slides.length) % slides.length;
  slides[slideIndex].classList.add("active");
}
function nextSlide() {
  showSlide(slideIndex + 1);
  resetAuto();
}
function prevSlide() {
  showSlide(slideIndex - 1);
  resetAuto();
}
function startAutoSlide() {
  stopAuto();
  autoTimer = setInterval(() => showSlide(slideIndex + 1), 3000);
}
function stopAuto() {
  if (autoTimer) clearInterval(autoTimer);
  autoTimer = null;
}
function resetAuto() {
  stopAuto();
  startAutoSlide();
}
function setupControls() {
  const next = document.getElementById("nextBtn");
  const prev = document.getElementById("prevBtn");
  if (next) next.addEventListener("click", nextSlide);
  if (prev) prev.addEventListener("click", prevSlide);

  const modalClose = document.getElementById("modalClose");
  if (modalClose) modalClose.addEventListener("click", closeModal);
  const modal = document.getElementById("modal");
  if (modal)
    modal.addEventListener("click", (e) => {
      if (e.target.id === "modal") closeModal();
    });

  // Mobile menu button
  const menuBtn = document.getElementById("menuBtn");
  if (menuBtn) menuBtn.addEventListener("click", toggleMobileMenu);

  // Search icon (open search modal on mobile)
  const searchBtn = document.getElementById("searchBtn");
  if (searchBtn) searchBtn.addEventListener("click", openSearchModal);
}

// Modal: fetch details on-demand and cache
async function openModal(p) {
  const modal = document.getElementById("modal");
  const body = document.getElementById("modalBody");
  if (!modal || !body) return;

  function renderDetail(detailObj) {
    const types = (detailObj.types || [])
      .map((t) => capitalize(t.type.name))
      .join(", ");
    const abilities = (detailObj.abilities || [])
      .map((a) => capitalize(a.ability.name))
      .join(", ");
    const img =
      (detailObj.sprites &&
        detailObj.sprites.other &&
        detailObj.sprites.other["official-artwork"] &&
        detailObj.sprites.other["official-artwork"].front_default) ||
      (detailObj.sprites && detailObj.sprites.front_default) ||
      detailObj.image ||
      getArtworkUrl(detailObj.id);
    body.innerHTML = `
      <div style="display:flex;gap:16px;align-items:center">
        <img src="${img}" alt="${
      detailObj.name
    }" style="width:180px;height:180px;object-fit:contain" />
        <div>
          <h2>${capitalize(
            detailObj.name
          )} <small style="font-size:12px;color:#666">#${
      detailObj.id
    }</small></h2>
          <p><strong>Types:</strong> ${types}</p>
          <p><strong>Abilities:</strong> ${abilities}</p>
          <p><strong>Height:</strong> ${
            detailObj.height
          } | <strong>Weight:</strong> ${detailObj.weight}</p>
        </div>
      </div>`;
    modal.classList.add("show");
    modal.setAttribute("aria-hidden", "false");
    previouslyFocused = document.activeElement;
    const modalClose = document.getElementById("modalClose");
    if (modalClose) modalClose.focus();
    stopAuto();
  }

  // if p already has types it's a detail object
  if (p.types) {
    detailCache.set(String(p.id), p);
    renderDetail(p);
    return;
  }

  const id = p.id || extractIdFromUrl(p.url);
  const cached = detailCache.get(String(id));
  if (cached) {
    renderDetail(cached);
    return;
  }

  try {
    const detail = await fetchPokemonDetail(p.url);
    detailCache.set(String(detail.id), detail);
    renderDetail(detail);
  } catch (err) {
    console.error("Failed to fetch pokemon detail", err);
  }
}

function closeModal() {
  const modal = document.getElementById("modal");
  if (!modal) return;
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden", "true");
  if (previouslyFocused && previouslyFocused.focus) previouslyFocused.focus();
  previouslyFocused = null;
  startAutoSlide();
}

function capitalize(s) {
  if (!s) return "";
  return s.charAt(0).toUpperCase() + s.slice(1);
}

document.addEventListener("DOMContentLoaded", init);
