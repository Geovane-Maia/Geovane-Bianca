export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function el(tag, attrs = {}, html = "") {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "dataset") Object.assign(node.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  if (html) node.innerHTML = html;
  return node;
}

export const escapeHtml = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** "2018-05-12" -> "12 de maio de 2018" */
export function fmtDate(iso) {
  if (!iso) return "";
  const [y, m, d] = String(iso).split("T")[0].split("-").map(Number);
  if (!y || !m) return "";
  return `${d || 1} de ${MESES[m - 1]} de ${y}`;
}

/** "2018-05-12" -> "maio de 2018" */
export function fmtMonth(iso) {
  if (!iso) return "";
  const [y, m] = String(iso).split("T")[0].split("-").map(Number);
  if (!y || !m) return "";
  return `${MESES[m - 1]} de ${y}`;
}

/** diferença em anos/meses/dias entre duas datas */
export function diffYMD(startISO, now = new Date()) {
  const [y0, m0, d0] = String(startISO).split("-").map(Number);
  if (!y0) return null;
  const start = new Date(y0, (m0 || 1) - 1, d0 || 1);
  let y = now.getFullYear() - start.getFullYear();
  let m = now.getMonth() - start.getMonth();
  let d = now.getDate() - start.getDate();
  if (d < 0) {
    m -= 1;
    d += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
  }
  if (m < 0) {
    y -= 1;
    m += 12;
  }
  const totalDays = Math.floor((now - start) / 86400000);
  return { y, m, d, totalDays };
}

export function initials(name = "") {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

/** divide "Geovane & Bianca" em [A, B] */
export function splitNames(full = "") {
  const parts = full.split(/\s*(?:&|\+|\se\s)\s*/i).filter(Boolean);
  return [parts[0]?.trim() || "", parts.slice(1).join(" ").trim() || ""];
}

export function slugify(s = "") {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "album";
}

/** Reconstrói a ordem a partir do array de ids */
export function reorder(list, id, newIndex) {
  const i = list.findIndex((x) => x.id === id);
  if (i < 0 || newIndex < 0 || newIndex >= list.length) return list;
  const copy = list.slice();
  const [item] = copy.splice(i, 1);
  copy.splice(newIndex, 0, item);
  return copy;
}

/** Redimensiona/comprime a imagem no navegador antes de enviar.
 *  Com maxSide = Infinity, a foto vai SEM alteração: arquivo original,
 *  sem limite de tamanho nem de dimensão (qualidade máxima). */
// Acima disso, a foto é recomprimida mesmo que já esteja no tamanho certo.
// Usado só nas miniaturas (prévia da grade), que precisam ser leves.
const MAX_UPLOAD_BYTES = 1.5 * 1024 * 1024;
const KEEPABLE = ["image/jpeg", "image/png", "image/webp"];

export async function prepareImage(file, maxSide = 2400, quality = 0.88) {
  const semLimite = !Number.isFinite(maxSide);
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) {
    const url = URL.createObjectURL(file);
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const blob = await drawScaled(img, semLimite ? Infinity : maxSide, quality);
    URL.revokeObjectURL(url);
    return { blob, width: img.naturalWidth, height: img.naturalHeight };
  }

  const w = bitmap.width;
  const h = bitmap.height;
  const type = (file.type || "").toLowerCase();
  const keepable = KEEPABLE.includes(type);

  // Sem limite (fotos, capas e foto do topo): envia o arquivo original, do jeito que saiu da câmera.
  if (keepable && semLimite) {
    bitmap.close?.();
    return { blob: file, width: w, height: h, original: true };
  }

  // Miniatura: mantém o original quando ele já é leve e pequeno.
  if (keepable && maxSide >= Math.max(w, h) && file.size <= MAX_UPLOAD_BYTES) {
    bitmap.close?.();
    return { blob: file, width: w, height: h, original: true };
  }

  const blob = await drawScaled(bitmap, maxSide, quality);
  const res = { blob, width: w, height: h };
  bitmap.close?.();
  return res;
}

async function drawScaled(src, maxSide, quality) {
  const w = src.width || src.naturalWidth;
  const h = src.height || src.naturalHeight;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.round(w * scale);
  const ch = Math.round(h * scale);
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, cw, ch);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
  return blob;
}

export function uid() {
  return (crypto.randomUUID?.() || String(Date.now()) + Math.random().toString(16).slice(2)).replace(/-/g, "");
}
