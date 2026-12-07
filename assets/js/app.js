import { Store } from "./store.js?v=4";
import { $, $$, el, escapeHtml, fmtDate, diffYMD, splitNames, initials } from "./utils.js?v=4";

const state = {
  settings: {},
  albums: [],
  photos: [],
  counts: new Map(),
  gallery: [],
  index: 0,
};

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

/* ------------------------------------------------------------------ */
/* Configurações / hero / contador                                    */
/* ------------------------------------------------------------------ */
function applySettings(s) {
  const names = (s.names || "Geovane & Bianca").trim();
  const [a, b] = splitNames(names);

  document.title = `Nosso Álbum · ${names}`;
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
  since.textContent = `Desde ${fmtDate(startISO)} · ${diff.totalDays.toLocaleString("pt-BR")} dias juntos`;
  since.hidden = false;

  // reflete também no rodapé se a data mudar
  $("#footerSince").textContent = `Desde ${fmtDate(startISO)}`;
}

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
  state.albums.forEach((a) => grid.appendChild(albumCard(a)));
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

function renderGrid(container, list) {
  container.innerHTML = "";
  const frag = document.createDocumentFragment();
  list.forEach((p, i) => frag.appendChild(photoTile(p, i, list)));
  container.appendChild(frag);
}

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
  document.body.style.overflow = "hidden";
  $("#lbClose").focus();
}

function updateLightbox() {
  const p = state.gallery[state.index];
  if (!p) return;
  const img = $("#lbImg");
  img.src = p.url;
  img.alt = p.title || "Foto do casal";
  $("#lbTitle").textContent = p.title || "";
  $("#lbDate").textContent = p.takenOn ? fmtDate(p.takenOn) : "";
  $("#lbStory").textContent = p.caption || "";
  $("#lbCount").textContent = `${state.index + 1} / ${state.gallery.length}`;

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
  lb.hidden = true;
  $("#lbImg").removeAttribute("src");
  document.body.style.overflow = "";
  lastFocus?.focus?.();
}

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
  $("#albumKicker").textContent = "Álbum";
  $("#albumTitle").textContent = album.name;
  $("#albumDesc").textContent = album.description || "";
  $("#albumCount").textContent = `${photos.length} ${plural(photos.length, "foto", "fotos")}`;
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

async function boot() {
  try {
    await Store.init();
  } catch (e) {
    const box = $("#albumsEmpty");
    box.textContent = e.message || "Não foi possível carregar o álbum. Recarregue a página.";
    box.hidden = false;
    return;
  }

  try {
    state.settings = await Store.getSettings();
    applySettings(state.settings);

    state.albums = await Store.listAlbums();
    state.photos = await Store.listPhotos();
  } catch (e) {
    console.error("Falha ao carregar dados:", e);
    const msg =
      Store.mode === "supabase"
        ? "Não foi possível carregar as memórias. Verifique se o SQL do Supabase foi executado e se as chaves em config.js estão corretas."
        : "Não foi possível abrir o álbum neste navegador.";
    $("#albumsEmpty").textContent = msg;
    $("#albumsEmpty").hidden = false;
    return;
  }

  paint();
  observeReveals();
  route(true);
  booted = true;
  markLoggedIn();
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

boot();

document.addEventListener("visibilitychange", refreshData);
window.addEventListener("focus", refreshData);
