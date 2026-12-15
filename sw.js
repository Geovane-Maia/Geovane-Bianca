/* ============================================================
   Service worker — deixa o álbum abrir sem internet
   - guarda a "casca" do site (HTML, CSS, JS, ícones)
   - guarda as fotos já vistas e as músicas já tocadas
   ============================================================ */
const VERSION = "album-v13";
const SHELL_CACHE = `${VERSION}-shell`;
const MEDIA_CACHE = `${VERSION}-media`;
const MAX_MEDIA = 160;

const SHELL = [
  "./",
  "./index.html",
  "./admin.html",
  "./manifest.webmanifest",
  "./assets/css/style.css",
  "./assets/css/admin.css",
  "./assets/js/app.js",
  "./assets/js/admin.js",
  "./assets/js/store.js",
  "./assets/js/utils.js",
  "./assets/js/music.js",
  "./assets/js/places.js",
  "./assets/js/world.js",
  "./assets/js/config.js",
  "./assets/js/zip.js",
  "./assets/img/icon-192.png",
  "./assets/img/icon-512.png",
  "./assets/img/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      // um arquivo que falte não pode impedir a instalação
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

/** Guarda no cache de mídia e mantém o total sob controle. */
async function putMedia(request, response) {
  const cache = await caches.open(MEDIA_CACHE);
  await cache.put(request, response);
  const keys = await cache.keys();
  if (keys.length > MAX_MEDIA) {
    await Promise.all(keys.slice(0, keys.length - MAX_MEDIA).map((k) => cache.delete(k)));
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // abrir o site: tenta a rede, cai para a cópia guardada
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(req)) ||
            (await cache.match("./index.html")) ||
            new Response("Sem internet e sem cópia guardada.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        })
    );
    return;
  }

  // fotos e músicas: primeiro o cache, depois a rede
  // (só arquivos; as respostas da API nunca são guardadas, para não mostrar dados velhos)
  const isMedia =
    /\.(jpe?g|png|webp|gif|mp3|m4a|ogg)$/i.test(url.pathname) ||
    (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith("/storage/v1/object/"));

  if (isMedia) {
    // guarda pelo caminho do arquivo: o link assinado muda, a foto é a mesma
    const mediaKey = new Request(`${url.origin}${url.pathname}`);
    event.respondWith(
      caches.match(mediaKey).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) putMedia(mediaKey, res.clone()).catch(() => {});
            return res;
          })
      )
    );
    return;
  }

  // CSS, JS e fontes: mostra o guardado e atualiza em segundo plano
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
  }
});
