import { Store } from "./store.js?v=7";
import { $, $$, el, escapeHtml, fmtDate, fmtMonth, diffYMD, splitNames, initials, slugify } from "./utils.js?v=6";
import { countryByCode, flagEmoji } from "./places.js?v=1";
import { WORLD_LAND } from "./world.js?v=1";
import { initMusic } from "./music.js?v=2";
import { makeZip, saveBlob } from "./zip.js?v=1";

const state = {
  settings: {},
  albums: [],
  photos: [],
  counts: new Map(),
  gallery: [],
  index: 0,
};

let currentAlbumId = "";
let loggedIn = false;
let music = null;

const nav = $("#nav");
const hero = $("#hero");
const siteMain = $("#siteMain");
const albumView = $("#albumView");

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), 2600);
}

function plural(n, one, many) {
  return n === 1 ? one : many;
}

function setMeta(selectors, value) {
  selectors.forEach((sel) => {
    const node = $(sel);
    if (node) node.setAttribute("content", value);
  });
}

const REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)");

/** Conta de 0 até o valor, uma vez. */
function animateNumber(node, to, duration = 900) {
  if (REDUCE_MOTION.matches || !to) {
    node.textContent = String(to);
    return;
  }
  const start = performance.now();
  node.textContent = "0";
  const step = (now) => {
    const p = Math.min(1, (now - start) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    node.textContent = String(Math.round(to * eased));
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ */
/* Configurações / hero / contador                                    */
/* ------------------------------------------------------------------ */
function applySettings(s) {
  const names = (s.names || "Geovane & Bianca").trim();
  const [a, b] = splitNames(names);

  document.title = `Nosso Álbum · ${names}`;
  setMeta(["#ogTitle", "#twTitle"], `Nosso Álbum · ${names}`);
  setMeta(["#ogDesc", "#twDesc"], s.phrase || "Cada foto é um pedaço da nossa história.");
  // a foto de capa também vira a imagem de compartilhamento (só links da web)
  if (s.heroUrl && /^https?:/i.test(s.heroUrl)) setMeta(["#ogImage", "#twImage"], s.heroUrl);
  $$("[data-name-a]").forEach((n) => (n.textContent = a || names));
  $$("[data-name-b]").forEach((n) => (n.textContent = b || ""));
  $$("[data-initials]").forEach((n) => (n.textContent = b ? `${initials(a)} & ${initials(b)}` : initials(names)));
  $$("[data-names]").forEach((n) => (n.textContent = names));
  $("#heroPhrase").textContent = s.phrase || "";
  $("#footerSince").textContent = s.startDate ? `Desde ${fmtDate(s.startDate)}` : "";

  const bg = $("#heroBg");
  if (s.heroUrl) {
    const img = new Image();
    img.onload = () => {
      bg.style.backgroundImage = `url("${s.heroUrl}")`;
      bg.classList.add("is-loaded");
    };
    img.src = s.heroUrl;
  } else {
    bg.style.backgroundImage = "";
    bg.classList.remove("is-loaded");
  }
  renderCounter(s.startDate);
}

function renderCounter(startISO) {
  const box = $("#counter");
  const since = $("#since");
  if (!startISO) {
    box.hidden = true;
    since.hidden = true;
    return;
  }
  const diff = diffYMD(startISO);
  if (!diff) {
    box.hidden = true;
    since.hidden = true;
    return;
  }

  const units = [
    { n: diff.y, one: "ano", many: "anos" },
    { n: diff.m, one: "mês", many: "meses" },
    { n: diff.d, one: "dia", many: "dias" },
  ].filter((u, i) => u.n > 0 || i === 2);

  box.innerHTML = units
    .map(
      (u) => `<div class="counter__item"><strong>${u.n}</strong><span>${plural(u.n, u.one, u.many)}</span></div>`
    )
    .join('<div class="counter__sep" aria-hidden="true"></div>');

  box.hidden = false;
  box.querySelectorAll(".counter__item strong").forEach((node, i) => {
    animateNumber(node, Number(node.textContent) || 0, 900 + i * 140);
  });
  since.textContent = `Desde ${fmtDate(startISO)} · ${diff.totalDays.toLocaleString("pt-BR")} dias juntos`;
  since.hidden = false;

  // reflete também no rodapé se a data mudar
  $("#footerSince").textContent = `Desde ${fmtDate(startISO)}`;
}

/* ------------------------------------------------------------------ */
/* Paralaxe da capa                                                   */
/* ------------------------------------------------------------------ */
const heroBgEl = $("#heroBg");
let parallaxQueued = false;

function parallaxHero() {
  if (!heroBgEl || REDUCE_MOTION.matches) return;
  const y = window.scrollY;
  if (y > window.innerHeight * 1.1) return;
  const shift = Math.min(y * 0.22, window.innerHeight * 0.08);
  heroBgEl.style.translate = `0 ${shift.toFixed(1)}px`;
}

/* linha dourada de progresso no topo */
const scrollBar = $("#scrollBar");

function scrollProgress() {
  if (!scrollBar) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
  scrollBar.style.transform = `scaleX(${p.toFixed(4)})`;
}

window.addEventListener(
  "scroll",
  () => {
    if (parallaxQueued) return;
    parallaxQueued = true;
    requestAnimationFrame(() => {
      parallaxQueued = false;
      parallaxHero();
      scrollProgress();
    });
  },
  { passive: true }
);

window.addEventListener("resize", scrollProgress, { passive: true });
scrollProgress();

/* ------------------------------------------------------------------ */
/* Álbuns                                                             */
/* ------------------------------------------------------------------ */
function albumCard(album) {
  const count = state.counts.get(album.id) || 0;
  const first = !album.coverUrl ? state.photos.find((p) => p.albumId === album.id) : null;
  const cover = album.coverUrl || first?.thumbUrl || first?.url || "";

  const btn = el("button", { class: "album-card", type: "button", "data-album": album.id });
  btn.innerHTML = cover
    ? `<div class="album-card__media"></div>`
    : `<div class="album-card__media album-card__media--empty">
         <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.6"/><path d="M21 15l-5-5-4 4-2-2-7 7"/></svg>
       </div>`;
  btn.insertAdjacentHTML(
    "beforeend",
    `<span class="album-card__body">
       <span class="album-card__name">${escapeHtml(album.name)}</span>
       <span class="album-card__meta">${count} ${plural(count, "foto", "fotos")}</span>
       ${album.description ? `<span class="album-card__desc">${escapeHtml(album.description)}</span>` : ""}
     </span>`
  );

  // aplica a imagem via style (evita quebrar o CSS com aspas na URL)
  if (cover) btn.querySelector(".album-card__media").style.backgroundImage = `url("${cover}")`;
  return btn;
}

function renderAlbums() {
  const grid = $("#albumGrid");
  grid.innerHTML = "";
  state.albums.forEach((a, i) => {
    const card = albumCard(a);
    card.style.setProperty("--i", String(i));   // atraso da entrada escalonada
    grid.appendChild(card);
  });
  $("#albumsEmpty").hidden = state.albums.length > 0;
}

/* ------------------------------------------------------------------ */
/* Grade de fotos                                                     */
/* ------------------------------------------------------------------ */
function photoTile(photo, index, list) {
  const ratio = photo.width && photo.height ? photo.width / photo.height : 0.75;
  const fig = el("figure", {
    class: "tile",
    tabindex: "0",
    role: "button",
    "aria-label": photo.title || "Abrir foto",
    "data-index": index,
  });
  fig.innerHTML = `
    <img src="${photo.thumbUrl || photo.url}" alt="${escapeHtml(photo.title || "Foto do casal")}"
         loading="lazy" decoding="async" style="aspect-ratio:${ratio.toFixed(4)}" />
    <figcaption class="tile__overlay">
      ${photo.title ? `<p class="tile__title">${escapeHtml(photo.title)}</p>` : ""}
      ${photo.takenOn ? `<p class="tile__date">${fmtDate(photo.takenOn)}</p>` : ""}
    </figcaption>`;

  const open = () => openLightbox(list, index);
  fig.addEventListener("click", open);
  fig.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      open();
    }
  });

  // se a miniatura falhar, tenta a imagem grande
  const img = fig.querySelector("img");
  img?.addEventListener("error", () => {
    if (img.dataset.fallback || !photo.url) return;
    img.dataset.fallback = "1";
    img.src = photo.url;
  });

  return fig;
}

/* Agrupa as fotos por mês (etiqueta fina entre os grupos). */
function renderGrid(container, list) {
  container.innerHTML = "";
  const frag = document.createDocumentFragment();

  const keys = new Set(list.map((p) => (p.takenOn || "").slice(0, 7)));
  const showHeads = list.length >= 4 && keys.size > 1;
  let lastKey = null;

  list.forEach((p, i) => {
    const key = (p.takenOn || "").slice(0, 7);
    if (showHeads && key !== lastKey) {
      const head = el("div", { class: "month-head" });
      head.innerHTML = `<span>${escapeHtml(fmtMonth(p.takenOn) || "Sem data")}</span>`;
      frag.appendChild(head);
      lastKey = key;
    }
    frag.appendChild(photoTile(p, i, list));
  });

  container.appendChild(frag);
}

/* ------------------------------------------------------------------ */
/* Busca                                                              */
/* ------------------------------------------------------------------ */
const searchInput = $("#searchInput");
const searchGrid = $("#searchGrid");
const searchStatus = $("#searchStatus");
const searchEmpty = $("#searchEmpty");
const searchClear = $("#searchClear");
const recentGrid = $("#recentGrid");
const recentEmpty = $("#recentEmpty");

/** tira acentos e maiúsculas para comparar palavras */
function fold(s = "") {
  return String(s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function searchIndex(photo) {
  const album = state.albums.find((a) => a.id === photo.albumId);
  return fold(
    [photo.title, photo.caption, album?.name, fmtDate(photo.takenOn), fmtMonth(photo.takenOn), photo.takenOn]
      .filter(Boolean)
      .join(" ")
  );
}

function runSearch() {
  const q = fold(searchInput?.value || "");
  const active = q.length > 0;
  searchClear.hidden = !active;
  searchStatus.hidden = !active;
  searchGrid.hidden = !active;
  recentGrid.hidden = active;

  if (!active) {
    searchGrid.innerHTML = "";
    searchEmpty.hidden = true;
    recentEmpty.hidden = state.photos.length > 0;
    return;
  }

  // todas as palavras precisam aparecer na mesma memória
  const words = q.split(/\s+/).filter(Boolean);
  const found = state.photos.filter((p) => {
    const hay = searchIndex(p);
    return words.every((w) => hay.includes(w));
  });

  recentEmpty.hidden = true;
  searchStatus.textContent = `${found.length} ${plural(found.length, "memória encontrada", "memórias encontradas")}`;
  searchEmpty.hidden = found.length > 0;
  renderGrid(searchGrid, found);
}

searchInput?.addEventListener("input", runSearch);
$("#searchForm")?.addEventListener("submit", (e) => {
  e.preventDefault();
  runSearch();
});
searchClear?.addEventListener("click", () => {
  searchInput.value = "";
  runSearch();
  searchInput.focus();
});

/* ------------------------------------------------------------------ */
/* Lightbox                                                           */
/* ------------------------------------------------------------------ */
const lb = $("#lightbox");
let lastFocus = null;

function openLightbox(list, index) {
  if (!list.length) return;
  state.gallery = list;
  state.index = index;
  lastFocus = document.activeElement;
  updateLightbox();
  lb.hidden = false;
  document.body.classList.add("lb-open");
  document.body.style.overflow = "hidden";
  $("#lbClose").focus();
}

function updateLightbox() {
  const p = state.gallery[state.index];
  if (!p) return;
  const img = $("#lbImg");
  img.src = p.url;
  img.alt = p.title || "Foto do casal";
  // reinicia o zoom lento a cada troca de foto
  img.style.animation = "none";
  void img.offsetWidth;
  img.style.animation = "";
  $("#lbTitle").textContent = p.title || "";
  $("#lbDate").textContent = p.takenOn ? fmtDate(p.takenOn) : "";
  const story = p.caption || "";
  $("#lbStory").textContent = story;
  // letra capitular só em histórias longas, para não ficar estranho em legendas curtas
  $("#lbStory").classList.toggle("has-dropcap", story.trim().length > 90);
  $("#lbCount").textContent = `${state.index + 1} / ${state.gallery.length}`;
  zoomReset();

  const many = state.gallery.length > 1;
  $("#lbPrev").style.visibility = many ? "visible" : "hidden";
  $("#lbNext").style.visibility = many ? "visible" : "hidden";

  // pré-carrega vizinhas
  [1, -1].forEach((d) => {
    const n = state.gallery[(state.index + d + state.gallery.length) % state.gallery.length];
    if (n?.url) {
      const pre = new Image();
      pre.src = n.url;
    }
  });
}

function stepLightbox(delta) {
  const n = state.gallery.length;
  if (n < 2) return;
  state.index = (state.index + delta + n) % n;
  updateLightbox();
}

function closeLightbox() {
  if (document.fullscreenElement === lb) document.exitFullscreen().catch(() => {});
  lb.classList.remove("is-full");
  syncFullBtn();
  lb.hidden = true;
  $("#lbImg").removeAttribute("src");
  document.body.classList.remove("lb-open");
  document.body.style.overflow = "";
  lastFocus?.focus?.();
}

const lbFull = $("#lbFull");

function fullActive() {
  return document.fullscreenElement === lb || lb.classList.contains("is-full");
}

function syncFullBtn() {
  const on = fullActive();
  lbFull.classList.toggle("is-on", on);
  lbFull.setAttribute("aria-pressed", String(on));
  lbFull.setAttribute("aria-label", on ? "Sair da tela cheia" : "Ver em tela cheia");
  lbFull.title = on ? "Sair da tela cheia (F)" : "Ver em tela cheia (F)";
}

async function toggleFull() {
  if (document.fullscreenElement === lb) {
    try { await document.exitFullscreen(); } catch {}
    return;
  }
  if (lb.classList.contains("is-full")) {
    lb.classList.remove("is-full");
    syncFullBtn();
    return;
  }
  if (lb.requestFullscreen) {
    try { await lb.requestFullscreen(); return; } catch {}
  }
  // fallback (navegadores que não permitem tela cheia em elementos)
  lb.classList.add("is-full");
  syncFullBtn();
}

lbFull.addEventListener("click", (e) => { e.stopPropagation(); toggleFull(); });
$("#lbImg").addEventListener("dblclick", toggleFull);
document.addEventListener("fullscreenchange", syncFullBtn);

$("#lbClose").addEventListener("click", closeLightbox);
$("#lbPrev").addEventListener("click", (e) => { e.stopPropagation(); stepLightbox(-1); });
$("#lbNext").addEventListener("click", (e) => { e.stopPropagation(); stepLightbox(1); });
lb.addEventListener("click", (e) => {
  if (e.target === lb || e.target.classList.contains("lightbox__figure")) closeLightbox();
});

document.addEventListener("keydown", (e) => {
  if (lb.hidden) return;
  if (e.key === "Escape") closeLightbox();
  if (e.key === "ArrowLeft") stepLightbox(-1);
  if (e.key === "ArrowRight") stepLightbox(1);
  if (e.key === "f" || e.key === "F") toggleFull();
});

let touchX = null;
lb.addEventListener("touchstart", (e) => (touchX = e.changedTouches[0].clientX), { passive: true });
lb.addEventListener("touchend", (e) => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  if (Math.abs(dx) > 45) stepLightbox(dx > 0 ? -1 : 1);
  touchX = null;
});

/* ------------------------------------------------------------------ */
/* Roteamento (hash)                                                  */
/* ------------------------------------------------------------------ */
function showHome() {
  albumView.hidden = true;
  hero.hidden = false;
  siteMain.hidden = false;
  document.body.classList.remove("is-album");
  nav.classList.toggle("nav--solid", window.scrollY > 40);
}

function showAlbum(album, scroll = true) {
  hero.hidden = true;
  siteMain.hidden = true;
  albumView.hidden = false;
  document.body.classList.add("is-album");
  nav.classList.add("nav--solid");

  const photos = state.photos.filter((p) => p.albumId === album.id);
  currentAlbumId = album.id;
  $("#albumKicker").textContent = "Álbum";
  $("#albumTitle").textContent = album.name;
  $("#albumDesc").textContent = album.description || "";
  $("#albumCount").textContent = `${photos.length} ${plural(photos.length, "foto", "fotos")}`;
  $("#albumCinema").hidden = photos.length === 0;
  $("#albumZip").hidden = photos.length === 0;
  renderGrid($("#photoGrid"), photos);
  $("#albumEmpty").hidden = photos.length > 0;
  if (scroll) window.scrollTo({ top: 0, behavior: "auto" });
}

function route(scroll = true) {
  const hash = decodeURIComponent(location.hash || "");
  const m = hash.match(/^#album\/(.+)$/);
  if (m) {
    const album = state.albums.find((a) => a.id === m[1]);
    if (album) return showAlbum(album, scroll);
  }
  showHome();
}

/* ------------------------------------------------------------------ */
/* Interações                                                         */
/* ------------------------------------------------------------------ */
$$("[data-scroll]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!albumView.hidden) {
      location.hash = "";
      setTimeout(() => document.getElementById(btn.dataset.scroll)?.scrollIntoView({ behavior: "smooth" }), 80);
    } else {
      document.getElementById(btn.dataset.scroll)?.scrollIntoView({ behavior: "smooth" });
    }
  });
});

$("#backBtn").addEventListener("click", () => {
  // veio de outra página do próprio site? volta normal.
  // abriu direto no link do álbum? volta para a capa sem sair do site.
  let ref = "";
  try {
    ref = document.referrer ? new URL(document.referrer).origin : "";
  } catch {
    ref = "";
  }
  if (ref === location.origin && history.length > 1) {
    history.back();
  } else {
    history.replaceState(null, "", location.pathname + location.search);
    route(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }
});

window.addEventListener("hashchange", () => route(true));

document.addEventListener("click", (e) => {
  const card = e.target.closest("[data-album]");
  if (card) location.hash = "album/" + card.dataset.album;
});

window.addEventListener("hashchange", route);

let ticking = false;
window.addEventListener("scroll", () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    if (albumView.hidden) nav.classList.toggle("nav--solid", window.scrollY > 40);
    ticking = false;
  });
}, { passive: true });

/* reveal on scroll */
const io = "IntersectionObserver" in window
  ? new IntersectionObserver(
      (entries) => entries.forEach((en) => {
        if (en.isIntersecting) {
          en.target.classList.add("is-in");
          // o rastro do mapa se desenha quando a seção aparece
          if (en.target.id === "travelMap") en.target.classList.add("is-drawn");
          io.unobserve(en.target);
        }
      }),
      { threshold: 0.12 }
    )
  : null;

function observeReveals() {
  $$(".reveal:not(.is-in)").forEach((n) => (io ? io.observe(n) : n.classList.add("is-in")));
}

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */
let booted = false;
let refreshing = false;

function paint() {
  state.counts.clear();
  state.photos.forEach((p) => state.counts.set(p.albumId, (state.counts.get(p.albumId) || 0) + 1));

  renderAlbums();
  renderGrid($("#recentGrid"), state.photos.slice(0, 12));
  $("#recentEmpty").hidden = state.photos.length > 0;
  if (searchInput?.value.trim()) runSearch();

  renderFridge();
  $("#cinemaStart").hidden = state.photos.length === 0;

  observeReveals();
}

async function markLoggedIn() {
  try {
    const user = await Store.getUser();
    const label = $(".nav__link--admin span");
    if (user && label) label.textContent = "Painel";
  } catch {
    /* sem sessão: mantém "Entrar" */
  }
}

/* ------------------------------------------------------------------ */
/* Entrada (álbum privado) e cópia sem internet                       */
/* ------------------------------------------------------------------ */
const OFFLINE_KEY = "album-offline-v1";
const gate = $("#gate");
const gateForm = $("#gateForm");
const gateError = $("#gateError");
const gateBtn = $("#gateBtn");

function showGate(message = "") {
  document.body.classList.add("gate-locked");
  if (gate) gate.hidden = false;
  if (message) {
    gateError.textContent = message;
    gateError.hidden = false;
  }
  setTimeout(() => $("#gatePassword")?.focus(), 80);
}

function hideGate() {
  if (gate) gate.hidden = true;
  document.body.classList.remove("gate-locked");
}

function saveOffline() {
  try {
    localStorage.setItem(
      OFFLINE_KEY,
      JSON.stringify({
        when: new Date().toISOString(),
        settings: state.settings,
        albums: state.albums,
        photos: state.photos,
      })
    );
  } catch {
    /* sem espaço: segue sem a cópia */
  }
}

function loadOffline() {
  try {
    const raw = localStorage.getItem(OFFLINE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    return data && Array.isArray(data.photos) ? data : null;
  } catch {
    return null;
  }
}

/** Carrega os dados e monta a página (com cópia guardada se não houver internet). */
async function enterSite() {
  hideGate();
  if (!music) music = initMusic();

  try {
    state.settings = await Store.getSettings();
    applySettings(state.settings);

    state.albums = await Store.listAlbums();
    state.photos = await Store.listPhotos();
    saveOffline();
  } catch (e) {
    const cached = loadOffline();
    if (!cached) {
      console.error("Falha ao carregar dados:", e);
      const msg =
        Store.mode === "supabase"
          ? "Não foi possível carregar as memórias. Verifique sua internet e recarregue a página."
          : "Não foi possível abrir o álbum neste navegador.";
      $("#albumsEmpty").textContent = msg;
      $("#albumsEmpty").hidden = false;
      return;
    }

    console.warn("Sem internet: usando a cópia guardada.", e);
    state.settings = cached.settings || {};
    state.albums = cached.albums || [];
    state.photos = cached.photos || [];
    applySettings(state.settings);
    toast("Sem internet: mostrando a última cópia das memórias.");
  }

  paint();
  observeReveals();
  route(true);
  booted = true;
  markLoggedIn();
}

gateForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  // inicia a música aqui, ainda dentro do clique: o navegador libera o áudio
  if (!music) music = initMusic();
  music.play();
  gateError.hidden = true;
  gateBtn.disabled = true;
  gateBtn.textContent = "Entrando…";
  try {
    await Store.signIn($("#gateEmail").value.trim(), $("#gatePassword").value);
    loggedIn = true;
    $("#gatePassword").value = "";
    await enterSite();
  } catch (ex) {
    gateError.textContent = ex.message || "Não foi possível entrar.";
    gateError.hidden = false;
  } finally {
    gateBtn.disabled = false;
    gateBtn.textContent = "Entrar";
  }
});

async function boot() {
  try {
    await Store.init();
  } catch (e) {
    showGate(e.message || "Não foi possível abrir o álbum. Recarregue a página.");
    gateBtn.disabled = true;
    return;
  }

  // modo local não pede e-mail, só a senha do casal
  const local = Store.mode === "local";
  $("#gateEmailField").hidden = local;
  $("#gateEmail").required = !local;
  $("#gateNote").hidden = !local;

  const has = await Store.hasSession().catch(() => false);
  if (!has) {
    showGate();
    return;
  }

  loggedIn = true;
  await enterSite();
}

/** Atualiza os dados quando o visitante volta para a aba (ex.: depois de subir fotos). */
async function refreshData() {
  if (!booted || refreshing || !lb.hidden || document.hidden) return;
  refreshing = true;
  try {
    const [settings, albums, photos] = await Promise.all([
      Store.getSettings(),
      Store.listAlbums(),
      Store.listPhotos(),
    ]);
    state.settings = settings;
    state.albums = albums;
    state.photos = photos;
    applySettings(settings);
    paint();
    route(false);
  } catch (e) {
    console.warn("Não foi possível atualizar o álbum:", e);
  } finally {
    refreshing = false;
  }
}

/* ------------------------------------------------------------------ */
/* Geladeira de ímãs                                                  */
/* ------------------------------------------------------------------ */
let fridgePlaces = [];
let fridgeSig = "";

function placeImage(p) {
  const photo = state.photos.find((x) => x.id === p.photoId);
  return photo ? photo.thumbUrl || photo.url : p.photoUrl || "";
}

function fridgeSignature(places) {
  return JSON.stringify(
    places.map((p) => [p.id, p.name, p.country, p.note, p.photoId, placeImage(p)])
  );
}

function renderFridgeStats() {
  const box = $("#fridgeStats");
  if (!box) return;
  const countries = new Set(fridgePlaces.map((p) => p.country).filter(Boolean));
  const parts = [];
  if (countries.size) {
    parts.push(
      `<span><strong>${countries.size}</strong> ${countries.size === 1 ? "país" : "países"}</span>`
    );
  }
  parts.push(
    `<span><strong>${fridgePlaces.length}</strong> ${fridgePlaces.length === 1 ? "ímã" : "ímãs"}</span>`
  );
  box.innerHTML = parts.join('<i aria-hidden="true">·</i>');
}

function magnetHtml(p, i) {
  const c = countryByCode(p.country);
  const photo = state.photos.find((x) => x.id === p.photoId);
  const img = photo ? photo.thumbUrl || photo.url : p.photoUrl || "";
  const tilt = [-2.4, 1.8, -1.2, 2.6, -2, 1.3][i % 6];
  const open = photo
    ? `type="button" data-magnet-photo="${photo.id}" aria-label="Abrir a foto de ${escapeHtml(p.name)}"`
    : "";
  const tag = photo ? "button" : "div";
  return `<${tag} class="magnet${photo ? " magnet--photo" : ""}" data-place-id="${p.id}" style="--tilt:${tilt}deg" ${open}>
    <span class="magnet__cap" aria-hidden="true"></span>
    <span class="magnet__media">
      ${
        img
          ? `<img src="${img}" alt="" loading="lazy" />`
          : `<span class="magnet__flag" aria-hidden="true">${c ? flagEmoji(c.code) : "🌍"}</span>`
      }
    </span>
    <span class="magnet__body">
      <span class="magnet__name">${escapeHtml(p.name)}</span>
      <span class="magnet__meta">${escapeHtml(c ? c.name : "Outro lugar")}</span>
      ${p.note ? `<span class="magnet__note">${escapeHtml(p.note)}</span>` : ""}
    </span>
  </${tag}>`;
}

/* Mapa equirretangular: mesma projeção do path em world.js */
function projectPoint(lat, lng) {
  return [((lng + 180) / 360) * 1000, ((90 - lat) / 180) * 500];
}

let mapLandDrawn = false;

function renderMap(places) {
  const land = $("#mapLand");
  const pins = $("#mapPins");
  if (!land || !pins) return;

  if (!mapLandDrawn && WORLD_LAND) {
    land.setAttribute("d", WORLD_LAND);
    mapLandDrawn = true;
  }

  // agrupa por país: vários lugares no mesmo país viram pontos vizinhos
  const groups = new Map();
  for (const p of places) {
    const c = countryByCode(p.country);
    if (!c) continue;
    if (!groups.has(c.code)) groups.set(c.code, { country: c, list: [] });
    groups.get(c.code).list.push(p);
  }

  const out = [];
  const posById = new Map();
  for (const { country, list } of groups.values()) {
    const [x0, y0] = projectPoint(country.lat, country.lng);
    list.forEach((p, i) => {
      let x = x0;
      let y = y0;
      if (i > 0) {
        const ang = (i / list.length) * Math.PI * 2 - Math.PI / 2;
        x += Math.cos(ang) * 11;
        y += Math.sin(ang) * 11;
      }
      const cx = x.toFixed(1);
      const cy = y.toFixed(1);
      posById.set(p.id, [Number(cx), Number(cy)]);
      out.push(
        `<g class="map-pin" data-place-id="${p.id}"><circle class="map-pin__halo" cx="${cx}" cy="${cy}" r="8.5"/>` +
          `<circle class="map-pin__dot" cx="${cx}" cy="${cy}" r="3.4"/>` +
          `<title>${escapeHtml(p.name)} · ${escapeHtml(country.name)}</title></g>`
      );
    });
  }
  pins.innerHTML = out.join("");

  // rastro: liga os ímãs na ordem em que foram adicionados
  const line = $("#mapTrailLine");
  const dots = $("#mapTrailDots");
  const pts = places.map((p) => posById.get(p.id)).filter(Boolean);
  const d =
    pts.length > 1
      ? pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ")
      : "";
  if (line && dots) {
    line.setAttribute("d", d);
    dots.setAttribute("d", d);
    const map = $("#travelMap");
    map?.classList.remove("is-drawn");
    if (d) {
      const len = line.getTotalLength();
      line.style.strokeDasharray = String(len);
      // o comprimento vai numa variável: o CSS anima o offset até zero
      line.style.transition = "none";
      line.style.setProperty("--len", String(len));
      void line.getBoundingClientRect();
      line.style.transition = "";
      // se a seção já está na tela, desenha agora (senão o reveal desenha)
      if (map?.classList.contains("is-in")) {
        requestAnimationFrame(() => map.classList.add("is-drawn"));
      }
    } else {
      line.style.removeProperty("--len");
    }
  }
}

function renderFridge() {
  const section = $("#viagens");
  const board = $("#magnetBoard");
  if (!section || !board) return;

  const places = (state.settings.places || []).filter((p) => p && p.name);
  fridgePlaces = places;

  // a seção fica sempre visível: sem ímãs aparece uma frase no lugar da geladeira
  const fridge = section.querySelector(".fridge");
  const emptyBox = $("#fridgeEmpty");
  const mapBox = $("#travelMap");
  if (fridge) fridge.hidden = places.length === 0;
  if (emptyBox) emptyBox.hidden = places.length > 0;
  if (mapBox) mapBox.hidden = places.length === 0;

  renderFridgeStats();
  renderMap(places);

  if (!places.length) {
    board.innerHTML = "";
    fridgeSig = "";
    return;
  }

  const sig = fridgeSignature(places);
  if (sig === fridgeSig) return;
  fridgeSig = sig;
  board.innerHTML = places.map(magnetHtml).join("");
  watchFridge();

  // se a seção já está na tela, os ímãs voam agora
  const box = section.getBoundingClientRect();
  if (box.top < window.innerHeight * 0.9 && box.bottom > 0) {
    setTimeout(playFridgeFlight, 400);
  }
}

/* ------------------------------------------------------------------ */
/* Ímãs saindo do mapa e grudando na geladeira                        */
/* ------------------------------------------------------------------ */
let flewKey = "";
let fridgeWatched = false;

/** Curva do ímã: sai do ponto do mapa e chega no lugar dele na geladeira. */
function flightFrames(dx, dy, tilt) {
  const cx = dx * 0.5 + Math.min(90, Math.abs(dx) * 0.18) * (dx < 0 ? -1 : 1);
  const cy = dy * 0.5 - Math.max(70, Math.abs(dx) * 0.26);
  const steps = [0, 0.16, 0.32, 0.5, 0.68, 0.84, 0.94, 1];
  return steps.map((t) => {
    const u = 1 - t;
    const x = u * u * dx + 2 * u * t * cx;
    const y = u * u * dy + 2 * u * t * cy;
    const spin = tilt + tilt * 2.2 * Math.pow(1 - t, 1.6);
    const scale = 0.34 + 0.66 * (1 - (1 - t) * (1 - t));
    return {
      offset: t,
      opacity: t === 0 ? 0 : 1,
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${spin.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    };
  });
}

function playFridgeFlight() {
  const board = $("#magnetBoard");
  if (!board || !fridgeSig) return;
  if (flewKey === fridgeSig) return;
  const magnets = [...board.querySelectorAll(".magnet")];
  if (!magnets.length) return;
  flewKey = fridgeSig;
  if (REDUCE_MOTION.matches) return;

  const section = $("#viagens");
  const fridge = board.closest(".fridge");

  magnets.forEach((node, i) => {
    if (typeof node.animate !== "function") return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const id = node.dataset.placeId;
    const pin = id && section ? section.querySelector(`.map-pin[data-place-id="${id}"]`) : null;
    const dot = pin ? pin.querySelector(".map-pin__dot") : null;
    const dotBox = dot ? dot.getBoundingClientRect() : null;
    const fromX = dotBox ? dotBox.left + dotBox.width / 2 : rect.left + rect.width / 2;
    const fromY = dotBox ? dotBox.top + dotBox.height / 2 : rect.top - 260;
    const dx = fromX - (rect.left + rect.width / 2);
    const dy = fromY - (rect.top + rect.height / 2);
    const tilt = parseFloat(node.style.getPropertyValue("--tilt")) || 0;
    const delay = i * 90;

    node.classList.add("is-flying");
    const anim = node.animate(flightFrames(dx, dy, tilt), {
      duration: Math.round(720 + Math.min(340, Math.hypot(dx, dy) * 0.3)),
      delay,
      easing: "linear",
      fill: "both",
    });

    if (pin) setTimeout(() => pin.classList.add("is-sending"), delay);

    anim.finished
      .then(() => {
        anim.cancel();
        node.classList.remove("is-flying");
        node.classList.add("is-landed");
        setTimeout(() => node.classList.remove("is-landed"), 470);
        if (pin) setTimeout(() => pin.classList.remove("is-sending"), 300);
        if (i === magnets.length - 1 && fridge) {
          fridge.classList.add("is-lit");
          setTimeout(() => fridge.classList.remove("is-lit"), 1100);
        }
      })
      .catch(() => {
        anim.cancel();
        node.classList.remove("is-flying");
      });
  });
}

/** Espera a seção aparecer na tela para soltar os ímãs. */
function watchFridge() {
  const section = $("#viagens");
  if (!section || fridgeWatched) return;
  fridgeWatched = true;
  if (!("IntersectionObserver" in window)) {
    setTimeout(playFridgeFlight, 400);
    return;
  }
  const obs = new IntersectionObserver((entries, self) => {
    if (!entries.some((en) => en.isIntersecting)) return;
    self.disconnect();
    setTimeout(playFridgeFlight, 280);
  }, { threshold: 0.15 });
  obs.observe(section);
}

$("#magnetBoard")?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-magnet-photo]");
  if (!btn) return;
  const p = state.photos.find((x) => x.id === btn.dataset.magnetPhoto);
  if (!p) return;
  const photos = state.photos.filter((x) => x.albumId === p.albumId);
  const index = photos.findIndex((x) => x.id === p.id);
  if (index >= 0) openLightbox(photos, index);
});

/* ------------------------------------------------------------------ */
/* Modo cinema                                                        */
/* ------------------------------------------------------------------ */
const CINEMA_DURATION = 6500;
const cinemaEl = $("#cinema");
const cinema = { list: [], index: 0, playing: true, timer: null, remaining: CINEMA_DURATION, startedAt: 0 };

function cinemaSyncPlay() {
  const btn = $("#cinemaPlay");
  if (!btn) return;
  const on = cinema.playing;
  btn.classList.toggle("is-paused", !on);
  btn.setAttribute("aria-label", on ? "Pausar" : "Continuar");
  const prog = $("#cinemaProgress");
  if (prog) prog.style.animationPlayState = on ? "running" : "paused";
}

function cinemaRestartProgress() {
  const prog = $("#cinemaProgress");
  if (!prog) return;
  prog.style.animation = "none";
  void prog.offsetWidth;
  prog.style.animation = "";
  prog.style.animationDuration = CINEMA_DURATION + "ms";
  prog.style.animationPlayState = cinema.playing ? "running" : "paused";
}

function showCinemaSlide() {
  const p = cinema.list[cinema.index];
  if (!p) return;
  const img = $("#cinemaImg");
  img.classList.remove("is-in");
  img.src = p.url;
  img.alt = p.title || "Foto do casal";
  img.style.animation = "none";
  void img.offsetWidth;
  img.style.animation = "";
  requestAnimationFrame(() => img.classList.add("is-in"));

  $("#cinemaTitle").textContent = p.title || "";
  $("#cinemaDate").textContent = p.takenOn ? fmtDate(p.takenOn) : "";
  $("#cinemaCount").textContent = `${cinema.index + 1} / ${cinema.list.length}`;
  cinemaRestartProgress();

  const next = cinema.list[(cinema.index + 1) % cinema.list.length];
  if (next?.url) {
    const pre = new Image();
    pre.src = next.url;
  }
}

function cinemaQueue(delay = CINEMA_DURATION) {
  clearTimeout(cinema.timer);
  if (!cinema.playing) return;
  cinema.remaining = delay;
  cinema.startedAt = Date.now();
  cinema.timer = setTimeout(() => {
    if (!cinema.playing || cinemaEl.hidden) return;
    cinema.index = (cinema.index + 1) % cinema.list.length;
    showCinemaSlide();
    cinemaQueue();
  }, delay);
}

function cinemaTogglePlay() {
  if (!cinema.list.length) return;
  if (cinema.playing) {
    clearTimeout(cinema.timer);
    const elapsed = cinema.startedAt ? Date.now() - cinema.startedAt : 0;
    cinema.remaining = Math.max(800, cinema.remaining - elapsed);
    cinema.playing = false;
    cinemaSyncPlay();
  } else {
    cinema.playing = true;
    cinemaSyncPlay();
    cinemaQueue(cinema.remaining);
  }
}

function cinemaStep(delta) {
  const n = cinema.list.length;
  if (n < 2) return;
  cinema.index = (cinema.index + delta + n) % n;
  showCinemaSlide();
  cinemaQueue();
}

function openCinema(list) {
  if (!list || !list.length) return toast("Ainda não há fotos para o modo cinema.");
  cinema.list = list.slice();
  cinema.index = 0;
  cinema.playing = true;
  cinema.remaining = CINEMA_DURATION;
  cinemaEl.hidden = false;
  document.body.classList.add("cinema-open");
  document.body.style.overflow = "hidden";
  showCinemaSlide();
  cinemaSyncPlay();
  cinemaQueue();
  if (music && !music.isPlaying()) music.play();
}

function closeCinema() {
  clearTimeout(cinema.timer);
  cinema.timer = null;
  cinemaEl.hidden = true;
  $("#cinemaImg").removeAttribute("src");
  document.body.classList.remove("cinema-open");
  document.body.style.overflow = "";
}

$("#cinemaStart")?.addEventListener("click", () => openCinema(state.photos));
$("#albumCinema")?.addEventListener("click", () => {
  const photos = state.photos.filter((p) => p.albumId === currentAlbumId);
  openCinema(photos);
});
$("#cinemaClose")?.addEventListener("click", closeCinema);
$("#cinemaPlay")?.addEventListener("click", cinemaTogglePlay);
$("#cinemaPrev")?.addEventListener("click", () => cinemaStep(-1));
$("#cinemaNext")?.addEventListener("click", () => cinemaStep(1));
$("#cinemaMusic")?.addEventListener("click", () => music?.toggle());

/* ------------------------------------------------------------------ */
/* Zoom na foto ampliada (dois dedos, roda do mouse, duplo toque)      */
/* ------------------------------------------------------------------ */
const zoom = { scale: 1, x: 0, y: 0, pinchDist: 0, pinchScale: 1, drag: null };

function zoomLimit() {
  const img = $("#lbImg");
  if (!img) return { x: 0, y: 0 };
  const box = img.getBoundingClientRect();
  return {
    x: Math.max(0, (box.width * (zoom.scale - 1)) / 2),
    y: Math.max(0, (box.height * (zoom.scale - 1)) / 2),
  };
}

function zoomPaint() {
  const img = $("#lbImg");
  if (!img) return;
  if (zoom.scale <= 1.01) {
    zoom.scale = 1;
    zoom.x = 0;
    zoom.y = 0;
    img.style.transform = "";
    img.style.cursor = "";
    img.style.animation = "";
    lb.classList.remove("is-zoomed");
    return;
  }
  const lim = zoomLimit();
  zoom.x = Math.max(-lim.x, Math.min(lim.x, zoom.x));
  zoom.y = Math.max(-lim.y, Math.min(lim.y, zoom.y));
  img.style.animation = "none";
  img.style.transform = `translate(${zoom.x.toFixed(1)}px, ${zoom.y.toFixed(1)}px) scale(${zoom.scale.toFixed(3)})`;
  img.style.cursor = "grab";
  lb.classList.add("is-zoomed");
}

function zoomBy(factor) {
  zoom.scale = Math.max(1, Math.min(4, zoom.scale * factor));
  zoomPaint();
}

function zoomReset() {
  zoom.scale = 1;
  zoom.x = 0;
  zoom.y = 0;
  zoom.drag = null;
  zoom.pinchDist = 0;
  const img = $("#lbImg");
  if (img) {
    img.style.transform = "";
    img.style.cursor = "";
    img.style.animation = "";
  }
  lb.classList.remove("is-zoomed");
}

const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

lb.addEventListener(
  "touchstart",
  (e) => {
    if (e.touches.length === 2) {
      zoom.pinchDist = touchDist(e.touches);
      zoom.pinchScale = zoom.scale;
      zoom.drag = null;
    } else if (e.touches.length === 1 && zoom.scale > 1) {
      const t = e.touches[0];
      zoom.drag = { x: t.clientX, y: t.clientY, ox: zoom.x, oy: zoom.y };
    }
  },
  { passive: true }
);

lb.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length === 2 && zoom.pinchDist) {
      e.preventDefault();
      const factor = touchDist(e.touches) / zoom.pinchDist;
      zoom.scale = Math.max(1, Math.min(4, zoom.pinchScale * factor));
      zoomPaint();
      return;
    }
    if (zoom.drag && e.touches.length === 1) {
      e.preventDefault();
      const t = e.touches[0];
      zoom.x = zoom.drag.ox + (t.clientX - zoom.drag.x);
      zoom.y = zoom.drag.oy + (t.clientY - zoom.drag.y);
      zoomPaint();
    }
  },
  { passive: false }
);

lb.addEventListener("touchend", () => {
  if (zoom.scale <= 1.02) zoomReset();
  zoom.drag = null;
  zoom.pinchDist = 0;
  if (zoom.scale > 1) zoomPaint();
});

lb.addEventListener(
  "wheel",
  (e) => {
    if (!e.ctrlKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12);
  },
  { passive: false }
);

$("#lbImg")?.addEventListener("dblclick", (e) => {
  e.preventDefault();
  if (zoom.scale > 1) zoomReset();
  else {
    zoom.scale = 2.4;
    zoomPaint();
  }
});

/* ------------------------------------------------------------------ */
/* Instalar no celular (tela inicial)                                  */
/* ------------------------------------------------------------------ */
const installBtn = $("#installBtn");
const installTip = $("#installTip");
let installEvent = null;

const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  installEvent = e;
  if (installBtn && !isStandalone()) installBtn.hidden = false;
});

window.addEventListener("appinstalled", () => {
  installEvent = null;
  if (installBtn) installBtn.hidden = true;
  if (installTip) installTip.hidden = true;
  toast("Pronto! O álbum está na tela inicial. 🤍");
});

installBtn?.addEventListener("click", async () => {
  if (installEvent) {
    installBtn.disabled = true;
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice.catch(() => ({ outcome: "dismissed" }));
    installEvent = null;
    installBtn.disabled = false;
    if (outcome === "accepted") installBtn.hidden = true;
    return;
  }
  // iPhone e navegadores sem o convite automático: passo a passo
  if (installTip) {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    installTip.innerHTML = ios
      ? "No iPhone: toque em <strong>Compartilhar</strong> (o quadrado com a flecha) e depois em <strong>Adicionar à Tela de Início</strong>."
      : "No Android: toque no menu <strong>⋮</strong> do navegador e escolha <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).";
    installTip.hidden = !installTip.hidden;
  }
});

if (isStandalone()) {
  if (installBtn) installBtn.hidden = true;
} else if (/iphone|ipad|ipod/i.test(navigator.userAgent) && installBtn) {
  installBtn.hidden = false;
}

document.addEventListener("keydown", (e) => {
  if (cinemaEl.hidden) return;
  if (e.key === "Escape") closeCinema();
  if (e.key === "ArrowLeft") cinemaStep(-1);
  if (e.key === "ArrowRight") cinemaStep(1);
  if (e.key === " ") {
    e.preventDefault();
    cinemaTogglePlay();
  }
  if (e.key === "m" || e.key === "M") music?.toggle();
});

let cinemaTouchX = null;
cinemaEl.addEventListener("touchstart", (e) => (cinemaTouchX = e.changedTouches[0].clientX), { passive: true });
cinemaEl.addEventListener("touchend", (e) => {
  if (cinemaTouchX === null) return;
  const dx = e.changedTouches[0].clientX - cinemaTouchX;
  if (Math.abs(dx) > 45) cinemaStep(dx > 0 ? -1 : 1);
  cinemaTouchX = null;
});

$("#albumZip")?.addEventListener("click", async () => {
  const album = state.albums.find((a) => a.id === currentAlbumId);
  const photos = state.photos.filter((p) => p.albumId === currentAlbumId);
  if (!photos.length) return toast("Este álbum ainda não tem fotos.");

  const btn = $("#albumZip");
  const label = btn.querySelector("span");
  const original = label.textContent;
  btn.disabled = true;

  const entries = [];
  let failures = 0;

  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    label.textContent = `Baixando ${i + 1} de ${photos.length}…`;
    try {
      const res = await fetch(p.url);
      if (!res.ok) throw new Error(String(res.status));
      const data = new Uint8Array(await res.arrayBuffer());
      const base = slugify(p.title || "") || "foto";
      entries.push({ name: `${String(i + 1).padStart(2, "0")}-${base}.jpg`, data });
    } catch (e) {
      console.warn("Falhou ao baixar:", p.url, e);
      failures++;
    }
  }

  label.textContent = original;
  btn.disabled = false;

  if (!entries.length) return toast("Não foi possível baixar as fotos agora.");

  const zip = makeZip(entries);
  saveBlob(zip, `${slugify(album?.name || "album")}.zip`);
  toast(
    failures
      ? `Zip com ${entries.length} fotos. ${failures} não puderam ser baixadas.`
      : `Zip pronto com ${entries.length} ${plural(entries.length, "foto", "fotos")}. 🤍`
  );
});

boot();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("Service worker:", e));
  });
}

document.addEventListener("visibilitychange", refreshData);
window.addEventListener("focus", refreshData);
