/* ============================================================
   Cópia de segurança do álbum para uma pasta local
   ------------------------------------------------------------
   Baixa todas as fotos, as miniaturas, as capas e os dados das
   memórias (títulos, datas, lugares). Depois é só arrastar a
   pasta que ele cria para dentro do seu Google Drive.

   Como rodar (no terminal, dentro da pasta do projeto):

     node scripts/backup-drive.mjs

   Para testar rápido, baixando só 3 fotos:

     node scripts/backup-drive.mjs --teste
   ============================================================ */

import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..");

const TESTE = process.argv.includes("--teste");
const LIMITE = TESTE ? 3 : Infinity;

/* ---------- configuração (lida do próprio site) ---------- */

const config = await readFile(join(RAIZ, "assets/js/config.js"), "utf8");
const url = config.match(/SUPABASE_URL\s*=\s*"([^"]+)"/)?.[1];
const chave = config.match(/SUPABASE_ANON_KEY\s*=\s*"([^"]+)"/)?.[1];
const bucket = config.match(/BUCKET\s*=\s*"([^"]+)"/)?.[1] || "memorias";
if (!url || !chave) {
  console.error("Não achei SUPABASE_URL e SUPABASE_ANON_KEY em assets/js/config.js");
  process.exit(1);
}

const cabecalhos = { apikey: chave, Authorization: `Bearer ${chave}` };

async function lerTabela(tabela, colunas, ordem) {
  const destino = `${url}/rest/v1/${tabela}?select=${colunas}${ordem ? `&order=${ordem}` : ""}`;
  const r = await fetch(destino, { headers: cabecalhos });
  if (!r.ok) throw new Error(`${tabela}: ${r.status} ${await r.text()}`);
  return r.json();
}

/* ---------- utilidades ---------- */

const nomeSeguro = (t) =>
  String(t || "sem-nome")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w.\- ]+/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .slice(0, 60) || "sem-nome";

const dataHoje = () => new Date().toISOString().slice(0, 10);

const pastaBase = join(RAIZ, "backup-drive", dataHoje());
const baixados = [];
let bytes = 0;

async function baixar(link, destino) {
  if (!link) return false;
  // já baixado numa execução anterior: não baixa de novo
  try {
    const ja = await stat(destino);
    if (ja.size > 0) return true;
  } catch {
    /* ainda não existe */
  }
  const r = await fetch(link);
  if (!r.ok) {
    console.warn(`  falhou (${r.status}): ${link}`);
    return false;
  }
  const buf = Buffer.from(await r.arrayBuffer());
  await mkdir(dirname(destino), { recursive: true });
  await writeFile(destino, buf);
  bytes += buf.length;
  baixados.push(destino);
  return true;
}

/* ---------- dados ---------- */

console.log(`Lendo os dados do álbum em ${url} ...`);
const [albuns, fotos, ajustes] = await Promise.all([
  lerTabela("albums", "id,name,description,cover_url,cover_path,sort_order,created_at", "sort_order.asc"),
  lerTabela("photos", "id,album_id,title,caption,taken_on,url,thumb_url,storage_path,thumb_path,width,height,created_at", "created_at.asc"),
  lerTabela("settings", "value", ""),
]);

const nomePorAlbum = new Map(albuns.map((a) => [a.id, nomeSeguro(a.name)]));
console.log(`  ${albuns.length} álbuns, ${fotos.length} fotos.`);

/* ---------- capas dos álbuns ---------- */

for (const a of albuns) {
  if (!a.cover_url) continue;
  const pasta = join(pastaBase, nomePorAlbum.get(a.id) || "album");
  console.log(`Capa do álbum "${a.name}"`);
  await baixar(a.cover_url, join(pasta, "capa-do-album.jpg"));
}

/* ---------- capa do topo do site ---------- */

const valorAjustes = ajustes?.[0]?.value || {};
if (valorAjustes.heroUrl) {
  console.log("Capa do topo do site");
  await baixar(valorAjustes.heroUrl, join(pastaBase, "_capa-do-topo.jpg"));
}

/* ---------- fotos ---------- */

let feitas = 0;
for (const f of fotos) {
  if (feitas >= LIMITE) break;
  feitas += 1;
  const pasta = join(pastaBase, nomePorAlbum.get(f.album_id) || "sem-album");
  const nome = (f.storage_path || `${f.id}.jpg`).split("/").pop();
  const base = nome.replace(/\.[a-z0-9]+$/i, "");
  console.log(`Foto ${feitas}: ${f.title || base}`);

  await baixar(f.url, join(pasta, nome));
  const mini = f.thumb_path ? f.thumb_path.split("/").pop() : `${base}_t.jpg`;
  await baixar(f.thumb_url, join(pasta, "miniaturas", mini));
}

/* ---------- dados em texto ---------- */

const dados = {
  geradoEm: new Date().toISOString(),
  origem: url,
  bucket,
  observacao: "Cópia de segurança. Os links das fotos apontam para o Supabase; os arquivos também estão nesta pasta.",
  albuns,
  fotos,
  ajustes: valorAjustes,
};
await mkdir(pastaBase, { recursive: true });
await writeFile(join(pastaBase, "dados.json"), JSON.stringify(dados, null, 2), "utf8");

const mb = (bytes / 1048576).toFixed(1);
console.log("");
console.log(`Pronto: ${baixados.length} arquivos, ${mb} MB.`);
console.log(`Pasta: ${pastaBase}`);
if (TESTE) console.log("Modo teste: só 3 fotos. Rode sem --teste para baixar tudo.");
console.log("Agora arraste a pasta para o seu Google Drive.");
