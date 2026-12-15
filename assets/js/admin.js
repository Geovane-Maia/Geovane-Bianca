import { Store } from "./store.js?v=10";
import { $, $$, el, escapeHtml, fmtDate, uid, slugify } from "./utils.js?v=8";
import { makeZip, saveBlob } from "./zip.js?v=1";
import { COUNTRIES, countryByCode, flagEmoji } from "./places.js?v=1";
import { initMusic } from "./music.js?v=5";

// o player de música também funciona na área do casal (sem tocar sozinho)
initMusic({ autoplay: false });

const state = {
  albums: [],
  photos: [],
  albumId: "",
  staged: [],
  editingPhoto: null,
  editingAlbum: null,
  albumCoverAction: "keep",
  albumCoverPhoto: null,
  heroFile: null,
  settingsReady: false,
  settings: {},
  places: [],
  selected: new Set(),
};

/* ------------------------------------------------------------------ */
/* utilidades                                                         */
/* ------------------------------------------------------------------ */
let toastTimer;
function toast(msg, ms = 3200) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

const plural = (n, one, many) => (n === 1 ? one : many);
const confirmAction = (msg) => window.confirm(msg.replace(/\\n/g, "\n"));

function titleFromName(name) {
  const base = name.replace(/\.[^.]+$/, "").trim();
  // Nomes automáticos (câmera, captura de tela, WhatsApp, UUID) não viram legenda.
  const auto = /^(img|dsc|dscf|dscn|dcim|pxl|mvimg|screenshot|captura|whatsapp|image|foto|photo|video|vid)(?=[\s_-]|$)/i;
  const uuid = /^[0-9a-f]{8}[ -][0-9a-f]{4}[ -][0-9a-f]{4}[ -][0-9a-f]{4}[ -][0-9a-f]{12}$/i;
  const hex = /^[0-9a-f]{16,}$/i;
  if (auto.test(base) || uuid.test(base) || hex.test(base)) return "";

  return base
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\w/, (c) => c.toUpperCase())
    .slice(0, 80);
}

function fmtSize(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ------------------------------------------------------------------ */
/* autenticação                                                       */
/* ------------------------------------------------------------------ */
let adminReady = false;

function showLogin() {
  adminReady = false;
  $("#loginView").hidden = false;
  $("#adminView").hidden = true;
  $("#logoutBtn").hidden = true;
  $("#loginForm").reset();
}

async function showAdmin() {
  if (adminReady) return;
  adminReady = true;
  $("#loginView").hidden = true;
  $("#adminView").hidden = false;
  $("#logoutBtn").hidden = false;
  await loadAll();
}

function setupAuthUI() {
  const local = Store.mode === "local";
  $("#emailField").hidden = local;
  $("#email").required = !local;
  $("#localNote").hidden = !local;
  $("#connectTip").hidden = !local;
  $("#loginHint").textContent = local
    ? "Digite a senha do casal para editar (padrão: nossamor)."
    : "Entre com o e-mail e a senha do casal.";

  const badge = $("#modeBadge");
  badge.hidden = false;
  badge.textContent = local ? "Modo local" : "Supabase · nuvem";
  badge.className = "badge " + (local ? "badge--local" : "badge--cloud");
}

$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const err = $("#loginError");
  const btn = $("#loginBtn");
  err.hidden = true;
  btn.disabled = true;
  btn.textContent = "Entrando…";
  try {
    await Store.signIn($("#email").value.trim(), $("#password").value);
    await showAdmin();
  } catch (ex) {
    err.textContent = ex.message || "Não foi possível entrar.";
    err.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = "Entrar";
  }
});

$("#logoutBtn").addEventListener("click", async () => {
  await Store.signOut();
  showLogin();
});

/* ------------------------------------------------------------------ */
/* Tabs                                                               */
/* ------------------------------------------------------------------ */
function showTab(name) {
  $$(".tab").forEach((t) => {
    const on = t.dataset.tab === name;
    t.classList.toggle("is-active", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  $$(".panel").forEach((p) => (p.hidden = p.id !== `panel-${name}`));
  if (name === "aparencia") loadSettingsForm();
  if (name === "backup") loadUsage();
  if (name === "lugares") {
    fillCountrySelect($("#plCountry").value);
    fillPlacePhotoSelect($("#plPhoto").value);
    renderAdminPlaces();
    renderMagnetPreview();
  }
}

$$(".tab").forEach((tab) => {
  tab.addEventListener("click", () => showTab(tab.dataset.tab));
});

function goToAlbumPhotos(albumId) {
  if (!albumId) return;
  state.albumId = albumId;
  closeModal("albumModal");
  showTab("fotos");
  renderAlbumSelects();
  renderPhotos();
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => {
    const dz = $("#dropzone");
    if (dz) {
      dz.classList.add("is-over");
      setTimeout(() => dz.classList.remove("is-over"), 900);
    }
  }, 350);
}

/* ------------------------------------------------------------------ */
/* Carga geral                                                        */
/* ------------------------------------------------------------------ */
async function loadAll() {
  try {
    const settings = await Store.getSettings();
    state.settings = settings;
    state.places = Array.isArray(settings.places) ? settings.places : [];
    $("#setNames").value = settings.names || "";
    $$("[data-names]").forEach((n) => (n.textContent = settings.names || "Nosso Álbum"));

    state.albums = await Store.listAlbums();
    state.photos = await Store.listPhotos();

    if (!state.albumId || !state.albums.some((a) => a.id === state.albumId)) {
      state.albumId = state.albums[0]?.id || "";
    }

    renderAlbumSelects();
    renderAlbumList();
    renderPhotos();
    renderAdminPlaces();
  } catch (ex) {
    console.error(ex);
    toast("Erro ao carregar dados: " + (ex.message || ex));
  }
}

/* ------------------------------------------------------------------ */
/* Álbum: seletores e lista                                           */
/* ------------------------------------------------------------------ */
function renderAlbumSelects() {
  const options = state.albums
    .map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`)
    .join("");
  $("#albumSelect").innerHTML = options || `<option value="">Crie um álbum primeiro</option>`;
  if (state.albumId) $("#albumSelect").value = state.albumId;

  const pm = $("#pmAlbum");
  if (pm) {
    pm.innerHTML = options;
    if (state.editingPhoto) pm.value = state.editingPhoto.albumId;
  }
  $("#uploadBtn").disabled = !state.albumId;
}

function countFor(albumId) {
  return state.photos.filter((p) => p.albumId === albumId).length;
}

function coverFor(album) {
  if (album.coverUrl) return album.coverUrl;
  const first = state.photos.find((p) => p.albumId === album.id);
  return first ? first.thumbUrl || first.url : "";
}

function renderAlbumList() {
  const box = $("#albumList");
  box.innerHTML = "";
  if (!state.albums.length) {
    box.innerHTML = `<p class="empty empty--sm">Nenhum álbum ainda. Crie o primeiro acima.</p>`;
    return;
  }

  state.albums.forEach((album) => {
    const cover = coverFor(album);
    const n = countFor(album.id);
    const row = el("div", { class: "album-row" });
    row.innerHTML = `
      <div class="album-row__cover" style="${cover ? `background-image:url('${encodeURI(cover)}')` : ""}">${
        cover ? "" : escapeHtml(album.name[0] || "♡")
      }</div>
      <div class="album-row__info">
        <p class="album-row__name">${escapeHtml(album.name)}</p>
        <p class="album-row__desc">${escapeHtml(album.description || "Sem descrição")}</p>
      </div>
      <span class="album-row__count">${n} ${plural(n, "foto", "fotos")}</span>
      <div class="album-row__actions">
        <button class="mini-btn" type="button" data-add-photos="${album.id}">Fotos</button>
        <button class="mini-btn" type="button" data-edit-album="${album.id}">Editar</button>
        <button class="mini-btn mini-btn--danger" type="button" data-del-album="${album.id}">Excluir</button>
      </div>`;
    box.appendChild(row);
  });
}

$("#albumSelect").addEventListener("change", (e) => {
  state.albumId = e.target.value;
  state.selected.clear();
  renderPhotos();
});

/* ------------------------------------------------------------------ */
/* Upload de fotos                                                    */
/* ------------------------------------------------------------------ */
const dropzone = $("#dropzone");
const fileInput = $("#fileInput");

$("#browseBtn").addEventListener("click", () => fileInput.click());
dropzone.addEventListener("click", (e) => {
  if (e.target === dropzone) fileInput.click();
});
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    fileInput.click();
  }
});

["dragenter", "dragover"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.add("is-over");
  })
);
["dragleave", "drop"].forEach((ev) =>
  dropzone.addEventListener(ev, (e) => {
    e.preventDefault();
    dropzone.classList.remove("is-over");
  })
);

dropzone.addEventListener("drop", (e) => {
  if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
});
fileInput.addEventListener("change", () => {
  if (fileInput.files.length) addFiles(fileInput.files);
  fileInput.value = "";
});

function addFiles(fileList) {
  const files = [...fileList].filter((f) => f.type.startsWith("image/"));
  if (!files.length) return toast("Selecione arquivos de imagem.");
  files.forEach((file) => {
    state.staged.push({
      id: uid(),
      file,
      url: URL.createObjectURL(file),
      title: titleFromName(file.name),
      date: "",
      caption: "",
    });
  });
  renderStaged();
  if (!state.albumId) toast("Crie um álbum antes de enviar as fotos.", 4200);
}

function renderStaged() {
  const box = $("#staged");
  box.innerHTML = "";
  $("#uploadBar").hidden = state.staged.length === 0;
  $("#uploadBtn").textContent = state.staged.length
    ? `Enviar ${state.staged.length} ${plural(state.staged.length, "foto", "fotos")}`
    : "Enviar fotos";

  state.staged.forEach((item) => {
    const card = el("div", { class: "staged__item", "data-id": item.id });
    card.innerHTML = `
      <div class="staged__thumb">
        <img src="${item.url}" alt="" />
        <button class="staged__remove" type="button" data-remove="${item.id}" aria-label="Remover">×</button>
      </div>
      <div class="staged__body">
        <input type="text" placeholder="Título" maxlength="80" value="${escapeHtml(item.title)}" data-field="title" />
        <input type="date" value="${item.date}" data-field="date" />
        <textarea placeholder="Legenda / história (opcional)" maxlength="600" data-field="caption">${escapeHtml(item.caption)}</textarea>
        <span class="staged__size">${fmtSize(item.file.size)}</span>
      </div>`;
    box.appendChild(card);
  });
}

$("#staged").addEventListener("input", (e) => {
  const card = e.target.closest(".staged__item");
  if (!card) return;
  const item = state.staged.find((s) => s.id === card.dataset.id);
  if (!item) return;
  const field = e.target.dataset.field;
  if (field) item[field] = e.target.value;
});

$("#staged").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-remove]");
  if (!btn) return;
  const item = state.staged.find((s) => s.id === btn.dataset.remove);
  if (item) URL.revokeObjectURL(item.url);
  state.staged = state.staged.filter((s) => s.id !== btn.dataset.remove);
  renderStaged();
});

$("#clearStaged").addEventListener("click", () => {
  state.staged.forEach((s) => URL.revokeObjectURL(s.url));
  state.staged = [];
  renderStaged();
});

$("#uploadBtn").addEventListener("click", async () => {
  if (!state.albumId) return toast("Escolha um álbum para receber as fotos.");
  if (!state.staged.length) return;

  const btn = $("#uploadBtn");
  const status = $("#uploadStatus");
  btn.disabled = true;
  $("#clearStaged").disabled = true;

  let done = 0;
  const failed = [];
  const total = state.staged.length;

  for (const item of state.staged.slice()) {
    status.innerHTML = `Enviando <strong>${done + 1}</strong> de <strong>${total}</strong>…`;
    try {
      await Store.createPhoto({
        albumId: state.albumId,
        file: item.file,
        title: item.title,
        caption: item.caption,
        takenOn: item.date,
      });
      done++;
      URL.revokeObjectURL(item.url);
      state.staged = state.staged.filter((s) => s.id !== item.id);
      renderStaged();
    } catch (ex) {
      console.error(ex);
      failed.push(`${item.file.name}: ${ex.message || ex}`);
    }
  }

  btn.disabled = false;
  $("#clearStaged").disabled = false;
  status.innerHTML = done ? `<strong>${done}</strong> enviada(s) com sucesso.` : "";
  if (failed.length) {
    toast(`Algumas fotos falharam (${failed.length}): ${failed[0]}`, 6000);
  } else {
    toast(`${done} ${plural(done, "foto enviada", "fotos enviadas")} 🤍`);
  }

  state.photos = await Store.listPhotos();
  renderPhotos();
  renderAlbumList();
  setTimeout(() => (status.innerHTML = ""), 4000);
});

/* ------------------------------------------------------------------ */
/* Grade de fotos do admin                                            */
/* ------------------------------------------------------------------ */
function renderPhotos() {
  const grid = $("#adminPhotoGrid");
  const list = state.photos.filter((p) => p.albumId === state.albumId);
  grid.innerHTML = "";
  $("#adminPhotosEmpty").hidden = list.length > 0;
  $("#albumPhotoCount").textContent = list.length
    ? `${list.length} ${plural(list.length, "foto", "fotos")} neste álbum`
    : "";

  list.forEach((p) => {
    const card = el("article", { class: "admin-card" });
    card.innerHTML = `
      <label class="admin-card__pick">
        <input type="checkbox" data-pick="${p.id}" ${state.selected.has(p.id) ? "checked" : ""} aria-label="Selecionar foto" />
      </label>
      <div class="admin-card__thumb"><img src="${p.thumbUrl || p.url}" alt="" loading="lazy" /></div>
      <div class="admin-card__body">
        <p class="admin-card__title">${escapeHtml(p.title || "Sem título")}</p>
        <p class="admin-card__date">${p.takenOn ? fmtDate(p.takenOn) : "sem data"}</p>
        <div class="admin-card__actions">
          <button class="mini-btn" type="button" data-edit-photo="${p.id}">Editar</button>
          <button class="mini-btn mini-btn--danger" type="button" data-del-photo="${p.id}">Excluir</button>
        </div>
      </div>`;
    const img = card.querySelector("img");
    img?.addEventListener("error", () => {
      if (img.dataset.fallback || !p.url) return;
      img.dataset.fallback = "1";
      img.src = p.url;
    });
    grid.appendChild(card);
  });

  syncBulk();
}

/* ------------------------------------------------------------------ */
/* Data em massa                                                      */
/* ------------------------------------------------------------------ */
function albumPhotos() {
  return state.photos.filter((p) => p.albumId === state.albumId);
}

function pickedPhotos() {
  return albumPhotos().filter((p) => state.selected.has(p.id));
}

function syncBulk() {
  const all = $("#bulkAll");
  const apply = $("#bulkApply");
  const clear = $("#bulkClear");
  if (!all || !apply || !clear) return;

  const list = albumPhotos();
  const picked = pickedPhotos();
  all.checked = list.length > 0 && picked.length === list.length;
  all.indeterminate = picked.length > 0 && picked.length < list.length;
  all.disabled = list.length === 0;
  apply.disabled = picked.length === 0;
  clear.disabled = picked.length === 0;
  apply.textContent = picked.length ? `Aplicar data (${picked.length})` : "Aplicar data";
}

async function bulkSetDate(value) {
  const picked = pickedPhotos();
  if (!picked.length) return;

  const status = $("#bulkStatus");
  const apply = $("#bulkApply");
  apply.disabled = true;
  let done = 0;

  for (const p of picked) {
    status.textContent = `Salvando ${done + 1} de ${picked.length}…`;
    try {
      await Store.updatePhoto(p.id, { takenOn: value });
      done++;
    } catch (ex) {
      console.error(ex);
    }
  }

  state.selected.clear();
  state.photos = await Store.listPhotos();
  renderPhotos();
  renderAlbumList();
  status.textContent = "";
  toast(
    value
      ? `Data aplicada em ${done} ${plural(done, "foto", "fotos")}.`
      : `Data removida de ${done} ${plural(done, "foto", "fotos")}.`
  );
}

$("#adminPhotoGrid").addEventListener("change", (e) => {
  const cb = e.target.closest("[data-pick]");
  if (!cb) return;
  if (cb.checked) state.selected.add(cb.dataset.pick);
  else state.selected.delete(cb.dataset.pick);
  syncBulk();
});

$("#bulkAll").addEventListener("change", (e) => {
  const list = albumPhotos();
  if (e.target.checked) list.forEach((p) => state.selected.add(p.id));
  else list.forEach((p) => state.selected.delete(p.id));
  renderPhotos();
});

$("#bulkApply").addEventListener("click", () => {
  const value = $("#bulkDate").value;
  if (!value) return toast("Escolha a data antes de aplicar.");
  bulkSetDate(value);
});

$("#bulkClear").addEventListener("click", () => {
  if (!confirmAction("Remover a data das fotos selecionadas?")) return;
  bulkSetDate("");
});

document.addEventListener("click", async (e) => {
  const edit = e.target.closest("[data-edit-photo]");
  if (edit) openPhotoModal(edit.dataset.editPhoto);

  const del = e.target.closest("[data-del-photo]");
  if (del) {
    const photo = state.photos.find((p) => p.id === del.dataset.delPhoto);
    if (!photo) return;
    if (!confirmAction(`Excluir a foto "${photo.title || "sem título"}"?`)) return;
    try {
      await Store.deletePhoto(photo.id);
      state.photos = state.photos.filter((p) => p.id !== photo.id);
      state.selected.delete(photo.id);
      renderPhotos();
      renderAlbumList();
      toast("Foto excluída.");
    } catch (ex) {
      toast("Erro ao excluir: " + (ex.message || ex));
    }
  }

  const editAlbum = e.target.closest("[data-edit-album]");
  if (editAlbum) openAlbumModal(editAlbum.dataset.editAlbum);

  const addPhotos = e.target.closest("[data-add-photos]");
  if (addPhotos) {
    const id = addPhotos.dataset.addPhotos || state.editingAlbum?.id;
    if (id) goToAlbumPhotos(id);
  }

  const delAlbum = e.target.closest("[data-del-album]");
  if (delAlbum) {
    const album = state.albums.find((a) => a.id === delAlbum.dataset.delAlbum);
    if (!album) return;
    const n = countFor(album.id);
    if (!confirmAction(`Excluir o álbum "${album.name}"${n ? ` e suas ${n} fotos` : ""}?\\nEssa ação não pode ser desfeita.`)) return;
    try {
      await Store.deleteAlbum(album.id);
      toast("Álbum excluído.");
      state.albumId = "";
      await loadAll();
    } catch (ex) {
      toast("Erro ao excluir: " + (ex.message || ex));
    }
  }
});

/* ------------------------------------------------------------------ */
/* Modal de foto                                                      */
/* ------------------------------------------------------------------ */
function openPhotoModal(id) {
  const p = state.photos.find((x) => x.id === id);
  if (!p) return;
  state.editingPhoto = p;
  $("#pmThumb").src = p.url;
  $("#pmTitle").value = p.title || "";
  $("#pmDate").value = p.takenOn || "";
  $("#pmCaption").value = p.caption || "";
  $('#pmAlbum').innerHTML = state.albums
    .map((a) => `<option value="${a.id}">${escapeHtml(a.name)}</option>`)
    .join("");
  $("#pmAlbum").value = p.albumId;
  openModal("photoModal");
}

$("#pmSave").addEventListener("click", async () => {
  const p = state.editingPhoto;
  if (!p) return;
  const btn = $("#pmSave");
  btn.disabled = true;
  try {
    await Store.updatePhoto(p.id, {
      title: $("#pmTitle").value.trim(),
      caption: $("#pmCaption").value.trim(),
      takenOn: $("#pmDate").value,
      albumId: $("#pmAlbum").value,
    });
    closeModal("photoModal");
    state.photos = await Store.listPhotos();
    renderPhotos();
    renderAlbumList();
    toast("Foto atualizada.");
  } catch (ex) {
    toast("Erro ao salvar: " + (ex.message || ex));
  } finally {
    btn.disabled = false;
  }
});

$("#pmDelete").addEventListener("click", async () => {
  const p = state.editingPhoto;
  if (!p) return;
  if (!confirmAction("Excluir esta foto?")) return;
  try {
    await Store.deletePhoto(p.id);
    closeModal("photoModal");
    state.photos = state.photos.filter((x) => x.id !== p.id);
    renderPhotos();
    renderAlbumList();
    toast("Foto excluída.");
  } catch (ex) {
    toast("Erro ao excluir: " + (ex.message || ex));
  }
});

/* ------------------------------------------------------------------ */
/* Modal de álbum                                                     */
/* ------------------------------------------------------------------ */
function currentCoverPhotoId(album) {
  if (!album) return "";
  if (album.coverPhotoId) return album.coverPhotoId;
  if (!album.coverUrl) return "";
  const p = state.photos.find(
    (x) => x.albumId === album.id && (x.thumbUrl === album.coverUrl || x.url === album.coverUrl)
  );
  return p?.id || "";
}

function renderCoverChoices(album) {
  const box = $("#amCoverChoices");
  if (!album) return;
  const photos = state.photos.filter((p) => p.albumId === album.id);
  box.innerHTML = "";
  if (!photos.length) {
    box.innerHTML =
      '<p class="cover-picker__empty">Este álbum ainda não tem fotos. <button type="button" class="link" data-add-photos="' +
      album.id +
      '">Envie fotos</button> para poder escolher a capa.</p>';
    return;
  }

  const selectedId =
    state.albumCoverAction === "photo"
      ? state.albumCoverPhoto?.id || ""
      : state.albumCoverAction === "auto" || state.albumCoverAction === "file"
        ? ""
        : currentCoverPhotoId(album);

  for (const photo of photos) {
    const btn = el("button", {
      type: "button",
      class: "cover-choice" + (photo.id === selectedId ? " is-selected" : ""),
      title: photo.title ? `Usar "${photo.title}" como capa` : "Usar como capa",
    });
    const img = el("img", { alt: "", loading: "lazy" });
    img.src = photo.thumbUrl || photo.url;
    btn.appendChild(img);
    btn.addEventListener("click", () => {
      state.albumCoverAction = "photo";
      state.albumCoverPhoto = photo;
      $("#amCover").value = "";
      renderCoverChoices(album);
    });
    box.appendChild(btn);
  }
}

function openAlbumModal(id) {
  const a = state.albums.find((x) => x.id === id);
  if (!a) return;
  state.editingAlbum = a;
  state.albumCoverAction = "keep";
  state.albumCoverPhoto = null;
  $("#amName").value = a.name;
  $("#amDesc").value = a.description || "";
  $("#amCover").value = "";
  renderCoverChoices(a);
  openModal("albumModal");
}

$("#amCover").addEventListener("change", () => {
  if ($("#amCover").files[0]) {
    state.albumCoverAction = "file";
    state.albumCoverPhoto = null;
    renderCoverChoices(state.editingAlbum);
  }
});

$("#amCoverClear").addEventListener("click", () => {
  state.albumCoverAction = "auto";
  state.albumCoverPhoto = null;
  $("#amCover").value = "";
  renderCoverChoices(state.editingAlbum);
  toast("Ao salvar, a capa volta a ser a primeira foto do álbum.");
});

$("#amPhotos").addEventListener("click", () => {
  const a = state.editingAlbum;
  if (a) goToAlbumPhotos(a.id);
});

$("#amSave").addEventListener("click", async () => {
  const a = state.editingAlbum;
  if (!a) return;
  const name = $("#amName").value.trim();
  if (!name) return toast("O nome do álbum é obrigatório.");
  const btn = $("#amSave");
  btn.disabled = true;
  try {
    const file = $("#amCover").files[0] || null;
    const action = file ? "file" : state.albumCoverAction;

    await Store.updateAlbum(
      a.id,
      { name, description: $("#amDesc").value.trim() },
      action === "file" ? file : undefined
    );

    if (action === "photo" && state.albumCoverPhoto) {
      await Store.setAlbumCover(a.id, state.albumCoverPhoto);
    } else if (action === "auto") {
      await Store.setAlbumCover(a.id, null);
    }

    closeModal("albumModal");
    await loadAll();
    toast("Álbum atualizado.");
  } catch (ex) {
    toast("Erro ao salvar: " + (ex.message || ex));
  } finally {
    btn.disabled = false;
  }
});

$("#amDelete").addEventListener("click", async () => {
  const a = state.editingAlbum;
  if (!a) return;
  const n = countFor(a.id);
  if (!confirmAction(`Excluir o álbum "${a.name}"${n ? ` e suas ${n} fotos` : ""}?`)) return;
  try {
    await Store.deleteAlbum(a.id);
    closeModal("albumModal");
    state.albumId = "";
    await loadAll();
    toast("Álbum excluído.");
  } catch (ex) {
    toast("Erro ao excluir: " + (ex.message || ex));
  }
});

/* ------------------------------------------------------------------ */
/* Criar álbum                                                        */
/* ------------------------------------------------------------------ */
$("#albumForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#albumName").value.trim();
  if (!name) return toast("Dê um nome ao álbum.");
  const btn = $("#albumCreateBtn");
  btn.disabled = true;
  try {
    const id = await Store.createAlbum({
      name,
      description: $("#albumDesc").value.trim(),
      coverFile: $("#albumCover").files[0] || null,
    });
    $("#albumForm").reset();
    state.albumId = id;
    await loadAll();
    toast("Álbum criado! 🤍");
  } catch (ex) {
    toast("Erro ao criar álbum: " + (ex.message || ex));
  } finally {
    btn.disabled = false;
  }
});

/* ------------------------------------------------------------------ */
/* Geladeira de ímãs                                                  */
/* ------------------------------------------------------------------ */
function photoOptions() {
  return (
    '<option value="">Sem foto</option>' +
    state.albums
      .map((a) => {
        const photos = state.photos.filter((p) => p.albumId === a.id);
        if (!photos.length) return "";
        return (
          `<optgroup label="${escapeHtml(a.name)}">` +
          photos
            .map((p) => {
              const label = p.title || (p.takenOn ? fmtDate(p.takenOn) : "Foto");
              return `<option value="${p.id}">${escapeHtml(label)}</option>`;
            })
            .join("") +
          "</optgroup>"
        );
      })
      .join("")
  );
}

function fillPlacePhotoSelect(selectedId = "") {
  const sel = $("#plPhoto");
  if (!sel) return;
  sel.innerHTML = photoOptions();
  sel.value = selectedId;
}

function fillCountrySelect(selected = "") {
  const sel = $("#plCountry");
  if (!sel) return;
  const groups = new Map();
  COUNTRIES.forEach((c) => {
    if (!groups.has(c.continent)) groups.set(c.continent, []);
    groups.get(c.continent).push(c);
  });
  sel.innerHTML =
    '<option value="">🌍 Outro lugar / não sei</option>' +
    [...groups.entries()]
      .map(
        ([continent, list]) =>
          `<optgroup label="${escapeHtml(continent)}">` +
          list.map((c) => `<option value="${c.code}">${flagEmoji(c.code)} ${escapeHtml(c.name)}</option>`).join("") +
          "</optgroup>"
      )
      .join("");
  sel.value = selected;
}

function renderTravelStats() {
  const box = $("#travelStats");
  if (!box) return;
  if (!state.places.length) {
    box.innerHTML = "";
    return;
  }
  const countries = new Set(state.places.map((p) => p.country).filter(Boolean));
  const parts = [];
  if (countries.size) {
    parts.push(
      `<span><strong>${countries.size}</strong> ${countries.size === 1 ? "país" : "países"}</span>`
    );
  }
  parts.push(
    `<span><strong>${state.places.length}</strong> ${state.places.length === 1 ? "ímã" : "ímãs"}</span>`
  );
  box.innerHTML = parts.join('<i aria-hidden="true">·</i>');
}

function renderMagnetPreview() {
  const name = $("#plName")?.value.trim() || "Seu lugar";
  const country = countryByCode($("#plCountry")?.value);
  const note = $("#plNote")?.value.trim() || "A história aparece aqui.";
  const photoId = $("#plPhoto")?.value;
  const photo = state.photos.find((p) => p.id === photoId);
  const img = photo ? photo.thumbUrl || photo.url : "";

  $("#magnetPreviewName").textContent = name;
  $("#magnetPreviewMeta").textContent = country ? country.name : "Escolha o país";
  $("#magnetPreviewNote").textContent = note;

  const media = $("#magnetPreviewMedia");
  media.innerHTML = img
    ? `<img src="${img}" alt="" />`
    : `<span class="magnet__flag" aria-hidden="true">${country ? flagEmoji(country.code) : "🌍"}</span>`;
}

function renderAdminPlaces() {
  renderTravelStats();
  const box = $("#placeListAdmin");
  if (!box) return;
  box.innerHTML = "";
  $("#placesEmpty").hidden = state.places.length > 0;

  state.places.forEach((p) => {
    const c = countryByCode(p.country);
    const photo = state.photos.find((x) => x.id === p.photoId);
    const thumb = photo ? photo.thumbUrl || photo.url : p.photoUrl || "";
    const row = el("div", { class: "place-row" });
    row.innerHTML = `
      <div class="place-row__thumb" aria-hidden="true">${
        thumb ? `<img src="${thumb}" alt="" loading="lazy" />` : `<span>${c ? flagEmoji(c.code) : "🌍"}</span>`
      }</div>
      <div class="place-row__body">
        <p class="place-row__name">${escapeHtml(p.name)}</p>
        <p class="place-row__meta">${escapeHtml(c ? c.name : "Outro lugar")}${
          p.note ? " · " + escapeHtml(p.note) : ""
        }</p>
      </div>
      <div class="album-row__actions">
        <button class="mini-btn" type="button" data-edit-place="${p.id}">Editar</button>
        <button class="mini-btn mini-btn--danger" type="button" data-del-place="${p.id}">Excluir</button>
      </div>`;
    box.appendChild(row);
  });
}

function resetPlaceForm() {
  $("#plId").value = "";
  $("#plName").value = "";
  $("#plNote").value = "";
  fillCountrySelect("");
  fillPlacePhotoSelect("");
  $("#plSaveBtn").textContent = "Adicionar ímã";
  $("#plCancel").hidden = true;
  renderMagnetPreview();
}

function editPlace(id) {
  const p = state.places.find((x) => x.id === id);
  if (!p) return;
  $("#plId").value = p.id;
  $("#plName").value = p.name || "";
  $("#plNote").value = p.note || "";
  fillCountrySelect(p.country || "");
  fillPlacePhotoSelect(p.photoId || "");
  $("#plSaveBtn").textContent = "Salvar ímã";
  $("#plCancel").hidden = false;
  renderMagnetPreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
  setTimeout(() => $("#plName").focus(), 200);
}

["plName", "plNote"].forEach((id) => $("#" + id).addEventListener("input", renderMagnetPreview));
$("#plCountry").addEventListener("change", renderMagnetPreview);
$("#plPhoto").addEventListener("change", renderMagnetPreview);

$("#placeForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#plName").value.trim();
  if (!name) return toast("Dê um nome ao lugar.");

  const id = $("#plId").value || uid();
  const photoId = $("#plPhoto").value;
  const photo = state.photos.find((p) => p.id === photoId);
  const item = {
    id,
    name,
    country: $("#plCountry").value,
    note: $("#plNote").value.trim(),
    photoId,
    photoUrl: photo ? photo.thumbUrl || photo.url : "",
  };

  const btn = $("#plSaveBtn");
  const status = $("#placeStatus");
  btn.disabled = true;
  status.textContent = "Salvando…";
  try {
    const next = state.places.slice();
    const i = next.findIndex((p) => p.id === id);
    if (i >= 0) next[i] = item;
    else next.push(item);

    await Store.saveSettings({ places: next });
    state.places = next;
    state.settings.places = next;
    resetPlaceForm();
    renderAdminPlaces();
    status.textContent = "";
    toast(i >= 0 ? "Ímã atualizado." : "Ímã adicionado. 🧲");
  } catch (ex) {
    status.textContent = "";
    toast("Erro ao salvar: " + (ex.message || ex));
  } finally {
    btn.disabled = false;
  }
});

$("#plCancel").addEventListener("click", resetPlaceForm);

document.addEventListener("click", async (e) => {
  const editPl = e.target.closest("[data-edit-place]");
  if (editPl) return editPlace(editPl.dataset.editPlace);

  const delPl = e.target.closest("[data-del-place]");
  if (delPl) {
    const p = state.places.find((x) => x.id === delPl.dataset.delPlace);
    if (!p) return;
    if (!confirmAction(`Excluir o ímã "${p.name}"?`)) return;
    try {
      const next = state.places.filter((x) => x.id !== p.id);
      await Store.saveSettings({ places: next });
      state.places = next;
      state.settings.places = next;
      if ($("#plId").value === p.id) resetPlaceForm();
      renderAdminPlaces();
      toast("Ímã excluído.");
    } catch (ex) {
      toast("Erro ao excluir: " + (ex.message || ex));
    }
  }
});

/* ------------------------------------------------------------------ */
/* Aparência                                                          */
/* ------------------------------------------------------------------ */
async function loadSettingsForm() {
  const s = await Store.getSettings();
  $("#setNames").value = s.names || "";
  $("#setPhrase").value = s.phrase || "";
  $("#setStart").value = s.startDate || "";
  state.heroFile = null;
  $("#heroFile").value = "";
  state.settingsReady = true;
  const preview = $("#heroPreview");
  if (s.heroUrl) {
    preview.style.backgroundImage = `url("${s.heroUrl}")`;
    preview.textContent = "";
  } else {
    preview.style.backgroundImage = "";
    preview.textContent = "Sem foto de capa";
  }
}

$("#heroFile").addEventListener("change", () => {
  const file = $("#heroFile").files[0];
  if (!file) return;
  state.heroFile = file;
  const url = URL.createObjectURL(file);
  $("#heroPreview").style.backgroundImage = `url("${url}")`;
  $("#heroPreview").textContent = "";
});

$("#heroClear").addEventListener("click", async () => {
  if (!confirmAction("Remover a foto de capa do site?")) return;
  try {
    await Store.setHero(null);
    await loadSettingsForm();
    toast("Foto de capa removida.");
  } catch (ex) {
    toast("Erro: " + (ex.message || ex));
  }
});

$("#settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.settingsReady) await loadSettingsForm();
  const status = $("#settingsStatus");
  const btn = e.submitter || $("#settingsForm button[type=submit]");
  btn.disabled = true;
  status.textContent = "Salvando…";
  try {
    await Store.saveSettings({
      names: $("#setNames").value.trim() || "Geovane & Bianca",
      phrase: $("#setPhrase").value.trim(),
      startDate: $("#setStart").value,
    });
    if (state.heroFile) await Store.setHero(state.heroFile);
    $$("[data-names]").forEach((n) => (n.textContent = $("#setNames").value.trim()));
    await loadSettingsForm();
    status.textContent = "Salvo!";
    toast("Aparência atualizada.");
    setTimeout(() => (status.textContent = ""), 2500);
  } catch (ex) {
    status.textContent = "";
    toast("Erro ao salvar: " + (ex.message || ex));
  } finally {
    btn.disabled = false;
  }
});

/* ------------------------------------------------------------------ */
/* Modais                                                             */
/* ------------------------------------------------------------------ */
function openModal(id) {
  const modal = $(`#${id}`);
  modal.hidden = false;
  document.body.style.overflow = "hidden";
  setTimeout(() => modal.querySelector("input:not([type=file]), textarea, select, button")?.focus(), 40);
}

function closeModal(id) {
  $(`#${id}`).hidden = true;
  document.body.style.overflow = "";
  if (id === "photoModal") state.editingPhoto = null;
  if (id === "albumModal") state.editingAlbum = null;
}

$$("[data-close]").forEach((btn) =>
  btn.addEventListener("click", () => closeModal(btn.dataset.close))
);

$$(".modal").forEach((m) =>
  m.addEventListener("click", (e) => {
    if (e.target === m) closeModal(m.id);
  })
);

document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  $$(".modal:not([hidden])").forEach((m) => closeModal(m.id));
});

/* ------------------------------------------------------------------ */
/* Backup e espaço                                                    */
/* ------------------------------------------------------------------ */
const PLANO_BYTES = 1024 ** 3; // 1 GB do plano gratuito

function fmtBytes(bytes) {
  if (!bytes) return "0 MB";
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2).replace(".", ",")} GB`;
  const mb = bytes / 1024 / 1024;
  return `${mb < 1 ? mb.toFixed(2).replace(".", ",") : Math.round(mb)} MB`;
}

async function loadUsage() {
  const text = $("#usageText");
  const fill = $("#usageFill");
  const hint = $("#usageHint");
  if (!text) return;

  if (Store.mode !== "supabase") {
    text.textContent = "No modo local as fotos ficam neste navegador, sem limite de espaço na nuvem.";
    fill.style.width = "0";
    hint.textContent = "";
    return;
  }

  text.textContent = "Calculando…";
  hint.textContent = "";
  try {
    const u = await Store.getUsage();
    const pct = Math.min(100, (u.bytes / PLANO_BYTES) * 100);
    text.innerHTML = `<strong>${fmtBytes(u.bytes)}</strong> de 1 GB usados, em ${u.objects} ${
      u.objects === 1 ? "arquivo" : "arquivos"
    }.`;
    fill.style.width = `${u.bytes ? Math.max(pct, 1.5) : 0}%`;
    fill.classList.toggle("is-full", pct > 85);
    hint.textContent = `${Math.max(0, 100 - pct).toFixed(0)}% livre. Fotos e miniaturas contam, as duas.
      Quando passar de 90%, apague fotos que não precisa ou diminua o tamanho no envio.`;
  } catch (e) {
    text.textContent = "Ainda não dá para medir o espaço usado.";
    hint.textContent = "Rode o arquivo supabase/espaco.sql no Supabase uma vez para ativar essa conta.";
    fill.style.width = "0";
    console.warn("Espaço indisponível:", e?.message || e);
  }
}

async function downloadBackup() {
  const btn = $("#backupBtn");
  const status = $("#backupStatus");
  if (btn.disabled) return;

  let photos = state.photos;
  if (!photos.length) {
    try {
      photos = await Store.listPhotos();
    } catch (e) {
      photos = [];
    }
  }
  if (!photos.length) return toast("Ainda não há fotos para baixar.");

  btn.disabled = true;
  const albumName = new Map(state.albums.map((a) => [a.id, a.name]));
  const entries = [];
  let failures = 0;

  for (let i = 0; i < photos.length; i++) {
    const p = photos[i];
    status.textContent = `Baixando ${i + 1} de ${photos.length}…`;
    try {
      const res = await fetch(p.url);
      if (!res.ok) throw new Error(String(res.status));
      const data = new Uint8Array(await res.arrayBuffer());
      const folder = slugify(albumName.get(p.albumId) || "sem-album");
      const file = `${slugify(p.title || "foto")}-${String(i + 1).padStart(3, "0")}.jpg`;
      entries.push({ name: `fotos/${folder}/${file}`, data });
    } catch (e) {
      failures++;
      console.warn("Falhou ao baixar:", p.url, e);
    }
  }

  const manifest = {
    geradoEm: new Date().toISOString(),
    site: state.settings,
    albuns: state.albums.map((a) => ({ id: a.id, nome: a.name, descricao: a.description, ordem: a.sortOrder })),
    fotos: photos.map((p) => ({
      id: p.id,
      album: albumName.get(p.albumId) || "",
      titulo: p.title,
      historia: p.caption,
      data: p.takenOn,
      arquivo: `${slugify(p.title || "foto")}-${String(photos.indexOf(p) + 1).padStart(3, "0")}.jpg`,
    })),
    imas: (state.settings.places || []).map((p) => ({ lugar: p.name, pais: p.country, historia: p.note })),
  };
  entries.push({ name: "album.json", data: new TextEncoder().encode(JSON.stringify(manifest, null, 2)) });

  const zip = makeZip(entries);
  const day = new Date().toISOString().slice(0, 10);
  saveBlob(zip, `backup-album-${day}.zip`);

  const ok = entries.length - 1;
  status.textContent = failures
    ? `Pronto: ${ok} ${plural(ok, "foto", "fotos")} e o album.json. ${failures} não puderam ser baixadas.`
    : `Pronto: ${ok} ${plural(ok, "foto", "fotos")} e o album.json. 🤍`;
  btn.disabled = false;
}

$("#backupBtn")?.addEventListener("click", downloadBackup);

/* ------------------------------------------------------------------ */
/* Boot                                                               */
/* ------------------------------------------------------------------ */
window.addEventListener("beforeunload", (e) => {
  if (!state.staged.length) return;
  e.preventDefault();
  e.returnValue = "";
});

(async function boot() {
  try {
    await Store.init();
  } catch (e) {
    console.error(e);
    setupAuthUI();
    showLogin();
    const err = $("#loginError");
    err.textContent = e.message || "Não foi possível conectar ao servidor.";
    err.hidden = false;
    return;
  }
  setupAuthUI();

  let user = null;
  try {
    user = await Store.getUser();
  } catch (e) {
    console.warn("Não foi possível verificar a sessão:", e);
  }

  if (user) {
    await showAdmin();
  } else {
    showLogin();
  }

  if (Store.mode === "supabase") {
    Store.onAuth(async (u) => {
      if (u && $("#adminView").hidden) await showAdmin();
      else if (!u) showLogin();
    });
  }
})();

// deixa o painel abrir mesmo sem internet depois da primeira visita
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
