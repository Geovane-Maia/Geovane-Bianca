/* ============================================================
   Camada de dados unificada
   - Supabase (nuvem) quando configurado em config.js
   - IndexedDB (local) como fallback / modo demonstração
   ============================================================ */
import { SUPABASE_URL, SUPABASE_ANON_KEY, BUCKET, LOCAL_PASS } from "./config.js?v=4";
import { prepareImage, uid } from "./utils.js?v=8";

const DEFAULT_SETTINGS = {
  names: "Geovane & Bianca",
  phrase: "Cada foto é um pedaço da nossa história.",
  startDate: "",
  heroUrl: "",
  heroPath: "",
};

/* ------------------------------------------------------------------ */
/* Links assinados (bucket privado)                                   */
/* ------------------------------------------------------------------ */
// Cada arquivo tem um caminho no bucket. O site troca o caminho por um
// link temporário. Assim as fotos só abrem para quem entrou.
const SIGN_TTL = 60 * 60 * 24; // 1 dia, em segundos
const signCache = new Map(); // caminho -> { url, exp }

/** Tira o caminho de dentro de um link do bucket (público ou assinado). */
function pathFromUrl(url) {
  if (!url || typeof url !== "string") return "";
  const m = url.match(/\/storage\/v1\/object\/(?:public|sign)\/[^/]+\/([^?]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

const SEED_ALBUMS = [
  { name: "Viagens", description: "Lugares que conhecemos juntos" },
  { name: "Momentos Especiais", description: "Pequenos instantes que valem ouro" },
  { name: "Datas Comemorativas", description: "Aniversários, natal, festas" },
  { name: "Nosso Dia a Dia", description: "A vida comum que é a nossa maior aventura" },
];

/* ------------------------------------------------------------------ */
/* IndexedDB                                                          */
/* ------------------------------------------------------------------ */
let dbPromise = null;
function idb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open("memoriasDB", 3);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("albums")) db.createObjectStore("albums", { keyPath: "id" });
      if (!db.objectStoreNames.contains("photos")) db.createObjectStore("photos", { keyPath: "id" });
      if (!db.objectStoreNames.contains("settings")) db.createObjectStore("settings", { keyPath: "key" });
      if (!db.objectStoreNames.contains("assets")) db.createObjectStore("assets", { keyPath: "key" });
      if (!db.objectStoreNames.contains("comments")) db.createObjectStore("comments", { keyPath: "id" });
    };
    req.onsuccess = () => {
      const db = req.result;
      // se outra aba tentar atualizar a versão, libera a conexão
      db.onversionchange = () => db.close();
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function idbRun(store, mode, fn) {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const req = fn(s);
    t.oncomplete = () => resolve(req && req.result !== undefined ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

const idbAll = (store) => idbRun(store, "readonly", (s) => s.getAll());
const idbPut = (store, value) => idbRun(store, "readwrite", (s) => s.put(value));
const idbDel = (store, key) => idbRun(store, "readwrite", (s) => s.delete(key));

/* ------------------------------------------------------------------ */
/* Backend: LOCAL                                                     */
/* ------------------------------------------------------------------ */
const urlCache = new Map();
const heroCache = { url: "", key: "" };

function localPhotoOut(rec) {
  if (!rec) return null;
  let urls = urlCache.get(rec.id);
  if (!urls) {
    urls = {
      url: rec.blob ? URL.createObjectURL(rec.blob) : "",
      thumbUrl: rec.thumbBlob ? URL.createObjectURL(rec.thumbBlob) : rec.blob ? URL.createObjectURL(rec.blob) : "",
    };
    urlCache.set(rec.id, urls);
  }
  return {
    id: rec.id,
    albumId: rec.albumId,
    title: rec.title || "",
    caption: rec.caption || "",
    takenOn: rec.takenOn || "",
    width: rec.width || 0,
    height: rec.height || 0,
    sortOrder: rec.sortOrder || 0,
    createdAt: rec.createdAt || "",
    url: urls.url,
    thumbUrl: urls.thumbUrl,
  };
}

const LocalBackend = {
  name: "local",

  async init() {
    const settings = await this.getSettings();
    if (!settings._seeded) {
      const existing = await idbAll("albums");
      if (existing.length === 0) {
        let i = 0;
        for (const a of SEED_ALBUMS) {
          await idbPut("albums", {
            id: uid(), name: a.name, description: a.description,
            sortOrder: i++, createdAt: new Date().toISOString(),
          });
        }
      }
      await idbPut("settings", { key: "site", value: { ...DEFAULT_SETTINGS, ...settings, _seeded: true } });
    }
  },

  async getSettings() {
    const rec = await idbRun("settings", "readonly", (s) => s.get("site"));
    const value = { ...DEFAULT_SETTINGS, ...(rec?.value || {}) };

    // a capa fica guardada como blob; recriamos a URL a cada sessão
    if (value.heroPath) {
      if (heroCache.key !== value.heroPath) {
        const asset = await idbRun("assets", "readonly", (s) => s.get(value.heroPath));
        if (asset?.blob) {
          if (heroCache.url) URL.revokeObjectURL(heroCache.url);
          heroCache.url = URL.createObjectURL(asset.blob);
          heroCache.key = value.heroPath;
        } else {
          heroCache.url = "";
          heroCache.key = "";
          value.heroPath = "";
        }
      }
      value.heroUrl = heroCache.url;
    } else {
      value.heroUrl = "";
    }
    return value;
  },

  async saveSettings(patch) {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    await idbPut("settings", { key: "site", value: next });
    return next;
  },

  async setHero(file) {
    if (!file) {
      await idbDel("assets", "hero");
      if (heroCache.url) URL.revokeObjectURL(heroCache.url);
      heroCache.url = "";
      heroCache.key = "";
      return this.saveSettings({ heroUrl: "", heroPath: "" });
    }
    const { blob } = await prepareImage(file, Infinity);
    if (heroCache.url) URL.revokeObjectURL(heroCache.url);
    heroCache.url = URL.createObjectURL(blob);
    heroCache.key = "hero";
    await idbPut("assets", { key: "hero", blob });
    return this.saveSettings({ heroUrl: heroCache.url, heroPath: "hero" });
  },

  async listAlbums() {
    const all = await idbAll("albums");
    const photos = await idbAll("photos");
    return all
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name))
      .map((a) => {
        let coverUrl = "";
        if (a.coverPhotoId) {
          const p = photos.find((x) => x.id === a.coverPhotoId);
          if (p?.thumbBlob || p?.blob) {
            const key = "coverphoto:" + a.coverPhotoId;
            coverUrl = urlCache.get(key) || (() => {
              const u = URL.createObjectURL(p.thumbBlob || p.blob);
              urlCache.set(key, u);
              return u;
            })();
          }
        }
        if (!coverUrl && a.coverBlob) {
          coverUrl = urlCache.get("cover:" + a.id) || (() => {
            const u = URL.createObjectURL(a.coverBlob);
            urlCache.set("cover:" + a.id, u);
            return u;
          })();
        }
        return {
          id: a.id, name: a.name, description: a.description || "",
          coverUrl, coverPhotoId: a.coverPhotoId || "",
          sortOrder: a.sortOrder || 0, createdAt: a.createdAt || "",
        };
      });
  },

  async setAlbumCover(albumId, photo) {
    const rec = await idbRun("albums", "readonly", (s) => s.get(albumId));
    if (!rec) throw new Error("Álbum não encontrado");

    const oldPhotoKey = "coverphoto:" + (rec.coverPhotoId || "");
    const oldCoverKey = "cover:" + albumId;
    if (urlCache.has(oldPhotoKey)) {
      URL.revokeObjectURL(urlCache.get(oldPhotoKey));
      urlCache.delete(oldPhotoKey);
    }
    if (urlCache.has(oldCoverKey)) {
      URL.revokeObjectURL(urlCache.get(oldCoverKey));
      urlCache.delete(oldCoverKey);
    }

    delete rec.coverBlob;
    rec.coverPhotoId = photo?.id || "";
    await idbPut("albums", rec);
  },

  async createAlbum({ name, description = "", coverFile = null }) {
    const all = await idbAll("albums");
    const rec = {
      id: uid(), name: name.trim(), description: description.trim(),
      sortOrder: all.length, createdAt: new Date().toISOString(),
    };
    if (coverFile) {
      const { blob } = await prepareImage(coverFile, Infinity);
      rec.coverBlob = blob;
    }
    await idbPut("albums", rec);
    return rec.id;
  },

  async updateAlbum(id, patch, coverFile) {
    const db = await idb();
    const rec = await idbRun("albums", "readonly", (s) => s.get(id));
    if (!rec) throw new Error("Álbum não encontrado");
    if (patch.name !== undefined) rec.name = patch.name.trim();
    if (patch.description !== undefined) rec.description = patch.description.trim();
    if (coverFile === null) {
      delete rec.coverBlob;
      delete rec.coverPhotoId;
      const u = urlCache.get("cover:" + id);
      if (u) { URL.revokeObjectURL(u); urlCache.delete("cover:" + id); }
    } else if (coverFile) {
      const { blob } = await prepareImage(coverFile, Infinity);
      rec.coverBlob = blob;
      delete rec.coverPhotoId;
      const u = urlCache.get("cover:" + id);
      if (u) { URL.revokeObjectURL(u); urlCache.delete("cover:" + id); }
    }
    await idbPut("albums", rec);
  },

  async deleteAlbum(id) {
    const photos = (await idbAll("photos")).filter((p) => p.albumId === id);
    for (const p of photos) await this.deletePhoto(p.id);
    const u = urlCache.get("cover:" + id);
    if (u) { URL.revokeObjectURL(u); urlCache.delete("cover:" + id); }
    await idbDel("albums", id);
  },

  async listPhotos(filter = {}) {
    let all = await idbAll("photos");
    if (filter.albumId) all = all.filter((p) => p.albumId === filter.albumId);
    all.sort((a, b) => {
      const da = a.takenOn || "", db = b.takenOn || "";
      if (da !== db) return da < db ? 1 : -1;
      return (b.createdAt || "").localeCompare(a.createdAt || "");
    });
    return all.map(localPhotoOut);
  },

  async createPhoto({ albumId, file, title = "", caption = "", takenOn = "" }) {
    const { blob, width, height } = await prepareImage(file, Infinity);
    const thumb = await prepareImage(file, 900, 0.82);
    const rec = {
      id: uid(), albumId, title: title.trim(), caption: caption.trim(), takenOn,
      width, height, blob, thumbBlob: thumb.blob,
      sortOrder: Date.now(), createdAt: new Date().toISOString(),
    };
    await idbPut("photos", rec);
    return localPhotoOut(rec);
  },

  async updatePhoto(id, patch) {
    const rec = await idbRun("photos", "readonly", (s) => s.get(id));
    if (!rec) throw new Error("Foto não encontrada");
    Object.assign(rec, patch);
    await idbPut("photos", rec);
    return localPhotoOut(rec);
  },

  async listComments(photoId) {
    const all = await idbAll("comments");
    return all
      .filter((c) => c.photoId === photoId)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .map((c) => ({ id: c.id, photoId: c.photoId, author: c.author || "", body: c.body, createdAt: c.createdAt }));
  },

  async addComment(photoId, body, author = "") {
    const rec = {
      id: uid(),
      photoId,
      author: author || "",
      body: String(body || "").trim(),
      createdAt: new Date().toISOString(),
    };
    await idbPut("comments", rec);
    return rec;
  },

  async deleteComment(id) {
    await idbDel("comments", id);
  },

  async deletePhoto(id) {
    const u = urlCache.get(id);
    if (u) {
      URL.revokeObjectURL(u.url);
      if (u.thumbUrl !== u.url) URL.revokeObjectURL(u.thumbUrl);
      urlCache.delete(id);
    }

    // se a foto era capa de algum álbum, volta para "primeira foto"
    const albums = await idbAll("albums");
    for (const a of albums) {
      if (a.coverPhotoId === id) {
        delete a.coverPhotoId;
        await idbPut("albums", a);
      }
    }
    const coverKey = "coverphoto:" + id;
    if (urlCache.has(coverKey)) {
      URL.revokeObjectURL(urlCache.get(coverKey));
      urlCache.delete(coverKey);
    }

    await idbDel("photos", id);
  },

  /* autenticação local simples */
  async signIn(email, password) {
    if (password !== LOCAL_PASS) throw new Error("Senha incorreta.");
    sessionStorage.setItem("memorias-local-auth", "1");
    return { email: email || "local" };
  },
  async signOut() {
    sessionStorage.removeItem("memorias-local-auth");
  },
  async getUser() {
    return sessionStorage.getItem("memorias-local-auth") ? { email: "local" } : null;
  },
  onAuth(cb) { cb(null); },
};

/* ------------------------------------------------------------------ */
/* Backend: SUPABASE                                                  */
/* ------------------------------------------------------------------ */
function rowToPhoto(r) {
  return {
    id: r.id,
    albumId: r.album_id,
    title: r.title || "",
    caption: r.caption || "",
    takenOn: r.taken_on || "",
    width: r.width || 0,
    height: r.height || 0,
    sortOrder: r.sort_order || 0,
    createdAt: r.created_at || "",
    url: r.url || "",
    thumbUrl: r.thumb_url || r.url || "",
    storagePath: r.storage_path || "",
    thumbPath: r.thumb_path || "",
  };
}

function makeSupabaseBackend(client) {
  const B = {
    name: "supabase",
    client,

    // O schema.sql já cria os dados iniciais. Não escrevemos nada aqui:
    // sem sessão de login, a RLS bloqueia inserções (e não queremos erro no site público).
    async init() {},

    /** Troca caminhos do bucket por links assinados (com cópia guardada). */
    async signPaths(paths) {
      const out = new Map();
      // Site público: visitante sem login usa links públicos (o bucket é aberto).
      // Só quem entrou no painel recebe links assinados.
      try {
        const { data } = await client.auth.getSession();
        if (!data?.session?.user) {
          for (const p of paths) {
            if (p) out.set(p, client.storage.from(BUCKET).getPublicUrl(p).data.publicUrl);
          }
          return out;
        }
      } catch {
        return out;
      }
      const now = Date.now();
      const need = [];
      for (const p of paths) {
        if (!p) continue;
        const hit = signCache.get(p);
        if (hit && hit.exp - now > 5 * 60 * 1000) out.set(p, hit.url);
        else if (!need.includes(p)) need.push(p);
      }

      for (let i = 0; i < need.length; i += 100) {
        const chunk = need.slice(i, i + 100);
        try {
          const { data, error } = await client.storage.from(BUCKET).createSignedUrls(chunk, SIGN_TTL);
          if (error) throw error;
          for (const item of data || []) {
            if (!item?.signedUrl) continue;
            const path = item.path || "";
            if (!path) continue;
            signCache.set(path, { url: item.signedUrl, exp: now + SIGN_TTL * 1000 });
            out.set(path, item.signedUrl);
          }
        } catch (e) {
          // sem sessão ou bucket público antigo: segue com o link guardado
          console.warn("Link assinado indisponível:", e?.message || e);
        }
      }
      return out;
    },

    /** Aponta foto e miniatura para links assinados. */
    async signPhotos(photos) {
      const jobs = [];
      for (const p of photos) {
        const full = p.storagePath || pathFromUrl(p.url);
        const thumb = p.thumbPath || pathFromUrl(p.thumbUrl);
        if (full) jobs.push([p, "url", full]);
        if (thumb) jobs.push([p, "thumbUrl", thumb]);
      }
      if (!jobs.length) return photos;
      const map = await this.signPaths(jobs.map((j) => j[2]));
      for (const [p, key, path] of jobs) {
        const link = map.get(path);
        if (link) p[key] = link;
      }
      return photos;
    },

    async getSettings() {
      const { data, error } = await client.from("settings").select("value").eq("id", "site").maybeSingle();
      if (error) throw error;
      const out = { ...DEFAULT_SETTINGS, ...(data?.value || {}) };
      const heroPath = out.heroPath || pathFromUrl(out.heroUrl);
      if (heroPath) {
        const map = await this.signPaths([heroPath]);
        const link = map.get(heroPath);
        if (link) out.heroUrl = link;
      }
      return out;
    },

    async saveSettings(patch) {
      const current = await this.getSettings();
      const next = { ...current, ...patch };
      // o banco guarda só o link público; o assinado muda a cada dia
      if (next.heroPath && /\/object\/sign\//.test(next.heroUrl || "")) {
        next.heroUrl = client.storage.from(BUCKET).getPublicUrl(next.heroPath).data.publicUrl;
      }
      const { error } = await client.from("settings").upsert({ id: "site", value: next });
      if (error) throw error;
      return next;
    },

    async setHero(file) {
      const current = await this.getSettings();
      const oldPath = current.heroPath || "";

      if (!file) {
        const next = await this.saveSettings({ heroUrl: "", heroPath: "" });
        if (oldPath) await client.storage.from(BUCKET).remove([oldPath]).catch(() => {});
        return next;
      }

      const { blob } = await prepareImage(file, Infinity);
      const path = `capa/hero-${uid()}.jpg`;
      const up = await client.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg" });
      if (up.error) throw up.error;
      const { data } = client.storage.from(BUCKET).getPublicUrl(path);
      const next = await this.saveSettings({ heroUrl: data.publicUrl, heroPath: path });
      if (oldPath && oldPath !== path) {
        await client.storage.from(BUCKET).remove([oldPath]).catch(() => {});
      }
      return next;
    },

    async listAlbums() {
      const { data, error } = await client
        .from("albums")
        .select("id,name,description,cover_url,cover_path,sort_order,created_at")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });
      if (error) throw error;
      const albums = (data || []).map((a) => ({
        id: a.id, name: a.name, description: a.description || "",
        coverUrl: a.cover_url || "", coverPath: a.cover_path || "",
        sortOrder: a.sort_order || 0, createdAt: a.created_at || "",
      }));
      // capas guardadas como arquivo viram links assinados
      const paths = albums.map((a) => a.coverPath || pathFromUrl(a.coverUrl)).filter(Boolean);
      if (paths.length) {
        const map = await this.signPaths(paths);
        for (const a of albums) {
          const path = a.coverPath || pathFromUrl(a.coverUrl);
          const link = path && map.get(path);
          if (link) a.coverUrl = link;
        }
      }
      return albums;
    },

    async createAlbum({ name, description = "", coverFile = null }) {
      let cover_url = "", cover_path = "";
      if (coverFile) {
        const { blob } = await prepareImage(coverFile, Infinity);
        cover_path = `capas/${uid()}.jpg`;
        const up = await client.storage.from(BUCKET).upload(cover_path, blob, { contentType: blob.type || "image/jpeg" });
        if (up.error) throw up.error;
        cover_url = client.storage.from(BUCKET).getPublicUrl(cover_path).data.publicUrl;
      }
      const { count } = await client.from("albums").select("id", { count: "exact", head: true });
      const { data, error } = await client
        .from("albums")
        .insert({ name: name.trim(), description: description.trim(), cover_url, cover_path, sort_order: count || 0 })
        .select("id")
        .single();
      if (error) throw error;
      return data.id;
    },

    async updateAlbum(id, patch, coverFile) {
      const upd = {};
      if (patch.name !== undefined) upd.name = patch.name.trim();
      if (patch.description !== undefined) upd.description = patch.description.trim();

      const { data: old } = await client.from("albums").select("cover_path").eq("id", id).maybeSingle();
      let newCoverPath = "";

      if (coverFile === null) {
        upd.cover_url = "";
        upd.cover_path = "";
      } else if (coverFile) {
        const { blob } = await prepareImage(coverFile, Infinity);
        const path = `capas/${uid()}.jpg`;
        const up = await client.storage.from(BUCKET).upload(path, blob, { contentType: blob.type || "image/jpeg" });
        if (up.error) throw up.error;
        newCoverPath = path;
        upd.cover_path = path;
        upd.cover_url = client.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      }

      const { error } = await client.from("albums").update(upd).eq("id", id);
      if (error) {
        if (newCoverPath) await client.storage.from(BUCKET).remove([newCoverPath]).catch(() => {});
        throw error;
      }

      // só apaga arquivos enviados só para capa; foto do álbum não se apaga
      const oldPath = old?.cover_path || "";
      if (oldPath.startsWith("capas/") && oldPath !== newCoverPath) {
        await client.storage.from(BUCKET).remove([oldPath]).catch(() => {});
      }
    },

    // Define a capa a partir de uma foto do álbum (ou null = usar a primeira foto)
    async setAlbumCover(albumId, photo) {
      const { data: old } = await client.from("albums").select("cover_path").eq("id", albumId).maybeSingle();

      // guarda o caminho (funciona com bucket privado); o link é assinado na leitura
      const upd = photo
        ? {
            cover_path: photo.thumbPath || photo.storagePath || pathFromUrl(photo.thumbUrl) || pathFromUrl(photo.url),
            cover_url: photo.thumbPath || photo.storagePath ? "" : photo.thumbUrl || photo.url,
          }
        : { cover_url: "", cover_path: "" };

      const { error } = await client.from("albums").update(upd).eq("id", albumId);
      if (error) throw error;

      // se a capa antiga era um arquivo enviado só para capa, remove do storage
      if (old?.cover_path?.startsWith("capas/")) {
        await client.storage.from(BUCKET).remove([old.cover_path]).catch(() => {});
      }
    },

    async deleteAlbum(id) {
      const { data: photos } = await client.from("photos").select("storage_path,thumb_path").eq("album_id", id);
      const { data: album } = await client.from("albums").select("cover_path").eq("id", id).maybeSingle();

      const paths = [];
      for (const p of photos || []) {
        if (p.storage_path) paths.push(p.storage_path);
        if (p.thumb_path) paths.push(p.thumb_path);
      }
      if (album?.cover_path) paths.push(album.cover_path);

      const { error } = await client.from("albums").delete().eq("id", id);
      if (error) throw error;
      if (paths.length) await client.storage.from(BUCKET).remove(paths).catch(() => {});
    },

    async listPhotos(filter = {}) {
      let q = client
        .from("photos")
        .select("id,album_id,title,caption,taken_on,url,thumb_url,storage_path,thumb_path,width,height,sort_order,created_at");
      if (filter.albumId) q = q.eq("album_id", filter.albumId);
      q = q.order("taken_on", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
      const { data, error } = await q;
      if (error) throw error;
      return this.signPhotos((data || []).map(rowToPhoto));
    },

    async createPhoto({ albumId, file, title = "", caption = "", takenOn = "" }) {
      const { blob, width, height } = await prepareImage(file, Infinity);
      const thumb = await prepareImage(file, 900, 0.82);
      const base = `${albumId}/${uid()}`;
      const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
      const storage_path = `${base}.${ext}`;
      const thumb_path = `${base}_t.jpg`;

      const u1 = await client.storage.from(BUCKET).upload(storage_path, blob, { contentType: blob.type || "image/jpeg" });
      if (u1.error) throw u1.error;
      const u2 = await client.storage.from(BUCKET).upload(thumb_path, thumb.blob, { contentType: "image/jpeg" });
      if (u2.error) {
        await client.storage.from(BUCKET).remove([storage_path]).catch(() => {});
        throw u2.error;
      }

      const url = client.storage.from(BUCKET).getPublicUrl(storage_path).data.publicUrl;
      const thumb_url = client.storage.from(BUCKET).getPublicUrl(thumb_path).data.publicUrl;

      const { data, error } = await client
        .from("photos")
        .insert({
          album_id: albumId,
          title: title.trim(),
          caption: caption.trim(),
          taken_on: takenOn || null,
          url, thumb_url, storage_path, thumb_path, width, height,
          sort_order: Date.now(),
        })
        .select("*")
        .single();
      if (error) {
        await client.storage.from(BUCKET).remove([storage_path, thumb_path]).catch(() => {});
        throw error;
      }
      return rowToPhoto(data);
    },

    async updatePhoto(id, patch) {
      const upd = {};
      if (patch.title !== undefined) upd.title = patch.title;
      if (patch.caption !== undefined) upd.caption = patch.caption;
      if (patch.takenOn !== undefined) upd.taken_on = patch.takenOn || null;
      if (patch.albumId !== undefined) upd.album_id = patch.albumId;
      const { data, error } = await client.from("photos").update(upd).eq("id", id).select("*").single();
      if (error) throw error;
      return rowToPhoto(data);
    },

    async deletePhoto(id) {
      const { data: row } = await client
        .from("photos")
        .select("storage_path,thumb_path,url,thumb_url")
        .eq("id", id)
        .maybeSingle();

      // se esta foto era a capa de algum álbum, volta para a primeira foto
      if (row) {
        const urls = [row.thumb_url, row.url].filter(Boolean);
        if (urls.length) {
          await client
            .from("albums")
            .update({ cover_url: "", cover_path: "" })
            .in("cover_url", urls);
        }
        const paths = [row.thumb_path, row.storage_path].filter(Boolean);
        if (paths.length) {
          await client
            .from("albums")
            .update({ cover_url: "", cover_path: "" })
            .in("cover_path", paths);
        }
      }

      // apaga a linha primeiro (se falhar, a foto continua visível e íntegra)
      const { error } = await client.from("photos").delete().eq("id", id);
      if (error) throw error;

      const paths = [row?.storage_path, row?.thumb_path].filter(Boolean);
      if (paths.length) await client.storage.from(BUCKET).remove(paths).catch(() => {});
    },

    async listComments(photoId) {
      const { data, error } = await client
        .from("comments")
        .select("id,photo_id,author,body,created_at")
        .eq("photo_id", photoId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data || []).map((c) => ({
        id: c.id, photoId: c.photo_id, author: c.author || "", body: c.body, createdAt: c.created_at,
      }));
    },

    async addComment(photoId, body, author = "") {
      const { data, error } = await client
        .from("comments")
        .insert({ photo_id: photoId, body: String(body || "").trim(), author: author || "" })
        .select("id,photo_id,author,body,created_at")
        .single();
      if (error) throw error;
      return { id: data.id, photoId: data.photo_id, author: data.author || "", body: data.body, createdAt: data.created_at };
    },

    async deleteComment(id) {
      const { error } = await client.from("comments").delete().eq("id", id);
      if (error) throw error;
    },

    /** Quanto do espaço do plano já foi usado (precisa de supabase/espaco.sql). */
    async getUsage() {
      const { data, error } = await client.rpc("album_espaco");
      if (error) throw error;
      const bytes = Number(data?.bytes || 0);
      const objects = Number(data?.objetos || 0);
      return { bytes, objects };
    },

    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) {
        const msg = error.message || "";
        if (msg === "Invalid login credentials") throw new Error("E-mail ou senha incorretos.");
        if (/email not confirmed/i.test(msg)) {
          throw new Error("E-mail ainda não confirmado. No Supabase, confirme o usuário ou marque “Auto Confirm User”.");
        }
        if (/rate limit|too many/i.test(msg)) throw new Error("Muitas tentativas. Aguarde alguns minutos e tente de novo.");
        throw new Error(msg);
      }
      return data.user;
    },
    async signOut() {
      await client.auth.signOut();
    },
    async getUser() {
      const { data } = await client.auth.getUser();
      return data?.user || null;
    },
    onAuth(cb) {
      client.auth.onAuthStateChange((_e, session) => cb(session?.user || null));
    },
  };
  return B;
}

/* ------------------------------------------------------------------ */
/* Store público                                                      */
/* ------------------------------------------------------------------ */
export const Store = {
  mode: "local",
  error: null,
  backend: LocalBackend,

  async init() {
    if (SUPABASE_URL && SUPABASE_ANON_KEY) {
      try {
        // Biblioteca versionada dentro do projeto (assets/vendor):
        // o site não quebra se o CDN estiver fora do ar ou bloqueado.
        const mod = await import("../vendor/supabase-js-2.120.0.mjs");
        const client = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
        this.backend = makeSupabaseBackend(client);
        this.mode = "supabase";
      } catch (e) {
        console.error("Falha ao iniciar o Supabase:", e);
        this.error = new Error(
          "Não foi possível carregar a biblioteca do Supabase. Verifique sua conexão e recarregue a página."
        );
        throw this.error;
      }
    }
    await this.backend.init();
    return this;
  },

  getSettings() { return this.backend.getSettings(); },
  saveSettings(p) { return this.backend.saveSettings(p); },
  setHero(f) { return this.backend.setHero(f); },
  listAlbums() { return this.backend.listAlbums(); },
  createAlbum(a) { return this.backend.createAlbum(a); },
  updateAlbum(id, p, c) { return this.backend.updateAlbum(id, p, c); },
  setAlbumCover(id, photo) { return this.backend.setAlbumCover(id, photo); },
  deleteAlbum(id) { return this.backend.deleteAlbum(id); },
  listPhotos(f) { return this.backend.listPhotos(f); },
  createPhoto(p) { return this.backend.createPhoto(p); },
  updatePhoto(id, p) { return this.backend.updatePhoto(id, p); },
  deletePhoto(id) { return this.backend.deletePhoto(id); },
  getUsage() { return this.backend.getUsage ? this.backend.getUsage() : Promise.resolve(null); },
  listComments(id) { return this.backend.listComments(id); },
  addComment(id, body, author) { return this.backend.addComment(id, body, author); },
  deleteComment(id) { return this.backend.deleteComment(id); },
  /** Sessão já guardada neste navegador (funciona mesmo sem internet). */
  async hasSession() {
    if (this.mode === "supabase") {
      const { data } = await this.backend.client.auth.getSession();
      return !!data?.session?.user;
    }
    return !!sessionStorage.getItem("memorias-local-auth");
  },
  signIn(e, p) { return this.backend.signIn(e, p); },
  signOut() { return this.backend.signOut(); },
  getUser() { return this.backend.getUser(); },
  onAuth(cb) { return this.backend.onAuth(cb); },
};
