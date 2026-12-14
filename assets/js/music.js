/* ============================================================
   Música de fundo — usada no site e na área do casal
   ============================================================ */
import { $ } from "./utils.js?v=7";

// Guarda a faixa e o volume escolhidos, para o próximo acesso começar igual.
const MEMO_FAIXA = "album-musica-faixa";
const MEMO_VOLUME = "album-musica-volume";

function lerPref(chave) {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function salvarPref(chave, valor) {
  try {
    localStorage.setItem(chave, String(valor));
  } catch {
    /* modo privado do navegador: só não guarda */
  }
}

const TRACKS = [
  { title: "Meu bem", artist: "Banda Catedral", src: "assets/audio/meu-bem.mp3" },
  { title: "Dois Corações", artist: "Melim", src: "assets/audio/dois-coracoes.mp3" },
  { title: "Velha Infância", artist: "Melim (Tribalistas)", src: "assets/audio/velha-infancia.mp3" },
  { title: "Mais do que Imaginei", artist: "Banda Catedral", src: "assets/audio/mais-do-que-imaginei.mp3" },
  { title: "Se Eu Pudesse", artist: "Banda Catedral", src: "assets/audio/se-eu-pudesse.mp3" },
  { title: "Trevo (Tu)", artist: "Anavitória", src: "assets/audio/trevo.mp3" },
  { title: "Você Me Encantou Demais", artist: "Natiruts", src: "assets/audio/voce-me-encantou-demais.mp3" },
  { title: "Segunda-Feira", artist: "Esteban Tavares", src: "assets/audio/segunda-feira.mp3" },
  { title: "Último Romance", artist: "Los Hermanos", src: "assets/audio/ultimo-romance.mp3" },
  { title: "Outra Vida + Por Supuesto", artist: "Nossa Toca (Lucas Mamede)", src: "assets/audio/nossa-toca-medley.mp3" },
  { title: "Tangerina", artist: "Tiago Iorc & DUDA BEAT", src: "assets/audio/tangerina.mp3" },
  { title: "Eu Te Devoro", artist: "Djavan", src: "assets/audio/eu-te-devoro.mp3" },
  { title: "In the Name of Love", artist: "Martin Garrix & Bebe Rexha", src: "assets/audio/in-the-name-of-love.mp3" },
];

const BG = {
  loopDur: 32,
  chords: [
    { notes: [220, 329.63, 293.66, 196], melody: [[0, 1.0, 220], [2, 3.0, 329.63], [1, 5.0, 293.66], [3, 6.5, 196]] },
    { notes: [174.61, 220, 261.63, 196], melody: [[0, 1.5, 174.61], [1, 3.5, 220], [2, 5.5, 261.63], [3, 7.0, 196]] },
    { notes: [196, 261.63, 329.63, 246.94], melody: [[0, 1.0, 196], [2, 3.5, 329.63], [1, 5.0, 261.63], [3, 7.5, 246.94]] },
    { notes: [164.81, 196, 261.63, 220], melody: [[0, 1.5, 164.81], [1, 4.0, 196], [2, 6.0, 261.63], [3, 7.5, 220]] },
  ],
  events: [],
};

BG.chords.forEach((c, i) => {
  for (const ev of c.melody) BG.events.push({ t: i * 8 + ev[1], f: ev[2] });
});

function bgSchedulePad(ctx, master, notes, when, end) {
  const g = ctx.createGain();
  const peak = 0.5;
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(peak, when + 2.5);
  g.gain.setValueAtTime(peak, Math.max(end - 2, when + 0.1));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = 700;
  f.Q.value = 0.4;
  f.connect(g);
  g.connect(master);
  for (const n of notes) {
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = n;
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = n * 2;
    const g2 = ctx.createGain();
    g2.gain.value = 0.55;
    o.connect(g2);
    o2.connect(g2);
    g2.connect(f);
    o.start(when);
    o2.start(when);
    o.stop(Math.max(end, when + 0.1));
    o2.stop(Math.max(end, when + 0.1));
  }
}

function bgPluck(ctx, master, f, when, end) {
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.value = f;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(0.2, when + 0.05);
  g.gain.setValueAtTime(0.2, Math.max(end - 0.05, when + 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  o.connect(g);
  g.connect(master);
  o.start(when);
  o.stop(end);
}

/**
 * Liga o player da página (site ou painel).
 * Devolve funções curtas para o resto do código usar.
 */
export function initMusic({ autoplay = true } = {}) {
  const bgAudio = document.querySelector("#bgAudio");
  if (!bgAudio) return { play() {}, toggle() {}, isPlaying: () => false };

  let bgTrackIndex = (() => {
    const n = Number(lerPref(MEMO_FAIXA));
    return Number.isInteger(n) && n >= 0 && n < TRACKS.length ? n : 0;
  })();

  const bgMusic = {
    ctx: null,
    master: null,
    playing: false,
    volume: (() => {
      const v = Number(lerPref(MEMO_VOLUME));
      return Number.isFinite(v) && v >= 0.02 && v <= 1 ? v : 0.35;
    })(),
    mode: null,
    audioFailed: false,
    timer: null,
    base: 0,
    evIdx: 0,
    chordStart: 0,
    chordEnd: 0,
  };

  bgAudio.volume = bgMusic.volume;
  bgAudio.addEventListener("error", () => {
    bgMusic.audioFailed = true;
  });

  function bgTick() {
    if (!bgMusic.ctx) return;
    const ctx = bgMusic.ctx;
    const now = ctx.currentTime;
    if (now >= bgMusic.base + BG.loopDur) {
      bgMusic.base += BG.loopDur;
      bgMusic.evIdx = 0;
    }
    const ev = BG.events[bgMusic.evIdx];
    const start = bgMusic.base + ev.t;
    if (now < start + 1.6) return;
    bgPluck(ctx, bgMusic.master, ev.f, start, start + 1.6);
    bgMusic.evIdx += 1;
  }

  function bgInit() {
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = bgMusic.volume;
    master.connect(ctx.destination);
    bgMusic.ctx = ctx;
    bgMusic.master = master;
    bgMusic.playing = true;
    bgMusic.base = ctx.currentTime + 0.6;
    bgMusic.evIdx = 0;
    bgMusic.chordStart = bgMusic.base;
    bgMusic.chordEnd = bgMusic.chordStart + 8;
    bgSchedulePad(ctx, master, BG.chords[0].notes, bgMusic.chordStart, bgMusic.chordEnd);
    bgMusic.timer = setInterval(bgTick, 250);
    bgMusic.ctx.resume();
    bgSetPlaying(true);
  }

  function bgSetPlaying(p) {
    bgMusic.playing = p;
    if (p) {
      userPaused = false;
      disarmAutoplay();
    }
    const btn = $("#bgMusic");
    const dock = document.querySelector("#musicDock");
    if (btn) {
      btn.classList.toggle("is-playing", p);
      btn.setAttribute("aria-pressed", p ? "true" : "false");
      const play = btn.querySelector(".bg-music__play");
      const pause = btn.querySelector(".bg-music__pause");
      if (play) play.style.display = p ? "none" : "inline";
      if (pause) pause.style.display = p ? "inline" : "none";
    }
    if (dock) dock.classList.toggle("is-playing", p);

    const cm = document.querySelector("#cinemaMusic");
    if (cm) {
      cm.classList.toggle("is-on", p);
      cm.setAttribute("aria-pressed", String(p));
    }
  }

  function bgStartFallback() {
    if (bgMusic.ctx) {
      bgMusic.mode = "web";
      bgMusic.ctx.resume();
      bgSetPlaying(true);
    } else {
      bgMusic.mode = "web";
      bgInit();
    }
  }

  function bgPlayCurrent() {
    bgAudio.volume = bgMusic.volume;
    const p = bgAudio.play();
    if (p && typeof p.then === "function") {
      p.then(() => {
        bgMusic.mode = "song";
        bgSetPlaying(true);
      }).catch(() => {
        // o navegador pediu um toque (ou o arquivo falhou): tenta de novo no
        // primeiro toque, clique ou tecla em qualquer lugar da página
        armAutoplay();
      });
    } else {
      bgMusic.mode = "song";
      bgSetPlaying(true);
    }
  }

  /* Ao abrir a página, tenta tocar sozinho. Se o navegador bloquear,
     a música começa no primeiro toque, clique ou tecla. */
  let autoplayArmed = false;
  let userPaused = false;

  function autoplayStart(e) {
    if (bgMusic.playing || userPaused) return;
    // os botões da música já tratam o próprio clique
    if (e?.target?.closest?.("#musicDock, #cinemaMusic")) return;
    if (bgMusic.audioFailed) bgStartFallback();
    else bgPlayCurrent();
  }

  function armAutoplay() {
    if (autoplayArmed) return;
    autoplayArmed = true;
    window.addEventListener("pointerdown", autoplayStart, true);
    window.addEventListener("keydown", autoplayStart, true);
    window.addEventListener("touchstart", autoplayStart, true);
  }

  function disarmAutoplay() {
    if (!autoplayArmed) return;
    autoplayArmed = false;
    window.removeEventListener("pointerdown", autoplayStart, true);
    window.removeEventListener("keydown", autoplayStart, true);
    window.removeEventListener("touchstart", autoplayStart, true);
  }

  function autoplayMusic() {
    if (bgMusic.playing) return;
    bgPlayCurrent();
    armAutoplay();
  }

  function bgToggle() {
    if (bgMusic.playing) {
      userPaused = true;
      if (bgMusic.mode === "song") bgAudio.pause();
      else if (bgMusic.ctx) bgMusic.ctx.suspend();
      bgSetPlaying(false);
      return;
    }
    if (!bgMusic.audioFailed) {
      bgPlayCurrent();
      return;
    }
    bgStartFallback();
  }

  function bgRenderTrack() {
    const tr = TRACKS[bgTrackIndex];
    const title = document.querySelector(".music-dock__title");
    const artist = document.querySelector(".music-dock__artist");
    if (title) title.textContent = tr.title;
    if (artist) artist.textContent = tr.artist;
  }

  let bgErros = 0;

  function bgLoadTrack(i) {
    bgTrackIndex = ((i % TRACKS.length) + TRACKS.length) % TRACKS.length;
    bgAudio.src = TRACKS[bgTrackIndex].src;
    bgAudio.load();
    bgRenderTrack();
    salvarPref(MEMO_FAIXA, bgTrackIndex);
  }

  function bgNext(play) {
    bgLoadTrack(bgTrackIndex + 1);
    if (play) bgPlayCurrent();
  }

  function bgPrev() {
    if (bgAudio.currentTime > 3) {
      bgAudio.currentTime = 0;
      return;
    }
    bgLoadTrack(bgTrackIndex - 1);
    if (bgMusic.playing) bgPlayCurrent();
  }

  function bgApplyVolume() {
    bgAudio.volume = bgMusic.volume;
    if (bgMusic.master) bgMusic.master.gain.value = bgMusic.volume;
    const range = document.querySelector("#bgVolRange");
    if (range && document.activeElement !== range) range.value = String(Math.round(bgMusic.volume * 100));
  }

  function bgSetVolume(v) {
    bgMusic.volume = Math.min(1, Math.max(0.02, v));
    bgApplyVolume();
    salvarPref(MEMO_VOLUME, bgMusic.volume);
  }

  bgSetPlaying(false);
  $("#bgMusic")?.addEventListener("click", () => bgToggle());
  $("#bgNext")?.addEventListener("click", () => bgNext(bgMusic.playing));
  $("#bgPrev")?.addEventListener("click", () => bgPrev());
  bgAudio.addEventListener("ended", () => bgNext(true));
  // se o arquivo de uma música faltar, pula para a próxima em vez de travar
  bgAudio.addEventListener("error", () => {
    if (!bgAudio.getAttribute("src")) return;
    if (bgErros > TRACKS.length) return;
    bgErros += 1;
    bgNext(bgMusic.playing);
  });
  bgAudio.addEventListener("playing", () => { bgErros = 0; });
  // começa na faixa e no volume que o casal escolheu da última vez
  bgAudio.src = TRACKS[bgTrackIndex].src;
  bgAudio.load();
  bgRenderTrack();
  bgApplyVolume();

  $("#bgVolRange")?.addEventListener("input", (e) => bgSetVolume(Number(e.target.value) / 100));
  $("#bgVolUp")?.addEventListener("click", () => bgSetVolume(bgMusic.volume * 1.25));
  $("#bgVolDown")?.addEventListener("click", () => bgSetVolume(bgMusic.volume * 0.8));

  const bgDock = document.querySelector("#musicDock");
  if (bgDock) {
    const syncDock = () => bgDock.classList.toggle("is-compact", window.scrollY > 90);
    const expandDock = () => bgDock.classList.remove("is-compact");
    window.addEventListener("scroll", syncDock, { passive: true });
    syncDock();
    bgDock.addEventListener("mouseenter", expandDock);
    bgDock.addEventListener("mouseleave", syncDock);
    bgDock.addEventListener("focusin", expandDock);
    bgDock.addEventListener("focusout", (e) => {
      if (!bgDock.contains(e.relatedTarget)) syncDock();
    });
    bgDock.addEventListener("pointerdown", expandDock, { passive: true });
  }

  if (autoplay) autoplayMusic();

  return {
    play: bgPlayCurrent,
    toggle: bgToggle,
    isPlaying: () => bgMusic.playing,
  };
}
