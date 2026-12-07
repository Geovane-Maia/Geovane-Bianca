# 🤍 Nosso Álbum — Geovane & Bianca

**Site publicado:** <https://geovane-maia.github.io/Geovane-Bianca/>
**Repositório:** <https://github.com/Geovane-Maia/Geovane-Bianca>
**Banco/Storage:** Supabase (projeto `rrsllofnjiaozpuifsuz`)

Site de álbum de fotos e diário de memórias, feito para ser **rápido, bonito e fácil de usar**.
Funciona no computador e no celular, com área administrativa protegida por senha.

> ⚠️ **Privacidade:** o repositório é público (necessário para o GitHub Pages gratuito),
> então qualquer pessoa com o link consegue **ver** as fotos. A senha protege apenas a
> **edição**. Para um álbum privado, veja a seção 8.

---

## 1. Ver o site agora

1. Dê **duplo clique** em `iniciar.bat`
   *(ele sobe o servidor com `servir.py` e abre `http://localhost:5500`)*
2. Clique em **Entrar** (canto superior direito).

> **Modo local:** sem as chaves do Supabase, as fotos ficam salvas **só neste navegador**
> (IndexedDB) e a senha padrão é **`nossamor`** (`LOCAL_PASS` em `config.js`).

> **Cache:** os arquivos JS/CSS usam `?v=2` na URL. Ao alterar o site, aumente esse
> número nos imports/HTML (ex.: `?v=3`) para o navegador não mostrar a versão antiga.

---

## 2. Conectar ao Supabase (salvar na nuvem de verdade)

### 2.1 Criar o projeto
1. Acesse <https://supabase.com> e crie uma conta gratuita.
2. **New project** → escolha nome (ex.: `nosso-album`), senha do banco e região `South America (São Paulo)`.
3. Aguarde ~2 minutos até o projeto ficar pronto.

### 2.2 Criar a estrutura do banco
1. No menu lateral, abra **SQL Editor** → **New query**.
2. Copie **todo** o conteúdo de `supabase/schema.sql` e cole.
3. Clique em **Run**. Deve aparecer “Success”.

Isso cria: tabelas `albums`, `photos`, `settings`, o bucket de imagens `memorias`,
as regras de segurança (RLS) e os 4 álbuns iniciais.

### 2.3 Criar o usuário do casal
1. Menu **Authentication** → **Users** → **Add user** → **Create new user**.
2. Informe um e-mail de vocês e uma senha forte.
3. **Marque “Auto Confirm User”** (importante!).
4. Esse e-mail + senha é o login de `admin.html`.

### 2.4 Pegar as chaves
1. Menu **Project Settings** → **API**.
2. Copie:
   - **Project URL** → ex.: `https://xxxxx.supabase.co`
   - **anon public** (em *Project API keys*)
3. Abra `assets/js/config.js` e preencha:

```js
export const SUPABASE_URL = "https://xxxxx.supabase.co";
export const SUPABASE_ANON_KEY = "eyJhbGciOi...";
```

4. Recarregue o site. O selo na área do casal deve mudar para **Supabase · nuvem**.

> A chave `anon` é pública por design. Quem protege os dados são o **login** + as
> **políticas de RLS** do `schema.sql` (leitura pública, escrita só logado).

---

## 3. Como usar a área do casal

| Ação | Onde |
|---|---|
| Enviar várias fotos | **Fotos** → escolha o álbum → arraste as imagens |
| Título, data e história | preencha nos cartões antes de clicar em **Enviar fotos** |
| Editar/excluir foto | **Fotos** → grade abaixo → **Editar** / **Excluir** |
| Criar álbum novo | **Álbuns** → nome, descrição e capa → **Criar álbum** |
| Mudar nomes, frase, data de início e foto de capa | **Aparência** |

As fotos são **comprimidas automaticamente** (máx. 2000 px + miniatura) antes do envio,
o que deixa o site rápido e economiza o plano gratuito do Supabase.

---

## 4. Publicar no GitHub

O projeto já está com **git inicializado** (branch `main`) e um commit feito,
além do workflow `.github/workflows/pages.yml` para o GitHub Pages.

**Jeito mais fácil:** dê **duplo clique em `publicar.bat`**.
Ele instala/usa o GitHub CLI, abre o navegador para você autorizar sua conta
(`Geovane-Maia`) e então cria o repositório e envia tudo.

Depois, no GitHub: **Settings → Pages → Source: GitHub Actions**.
O site fica em `https://geovane-maia.github.io/Geovane-Bianca/`.

> Manualmente, se preferir:
> ```bash
> git remote add origin https://github.com/Geovane-Maia/Geovane-Bianca.git
> git push -u origin main
> ```

Funciona também em Netlify, Vercel ou Cloudflare Pages: é só arrastar a pasta
(site estático, sem build).

---

## 5. Backup das fotos

- **Supabase:** menu **Storage** → bucket `memorias` → baixar a pasta.
- **Modo local:** as fotos estão no navegador. Faça o backup enviando tudo para o
  Supabase — o modo local é apenas para testes.

---

## 6. Estrutura de arquivos

```
Geovane-Bianca/
├─ index.html              ← site público (capa, álbuns, galeria, lightbox)
├─ admin.html              ← área do casal (login, upload, edição)
├─ iniciar.bat             ← sobe um servidor local simples
├─ assets/
│  ├─ css/style.css        ← visual do site
│  ├─ css/admin.css        ← visual do painel
│  └─ js/
│     ├─ config.js         ← SUAS CHAVES DO SUPABASE FICAM AQUI
│     ├─ store.js          ← dados (Supabase ou IndexedDB local)
│     ├─ utils.js          ← utilidades (datas, imagens, etc.)
│     ├─ app.js            ← site público
│     └─ admin.js          ← painel administrativo
├─ supabase/schema.sql     ← banco + storage + segurança
├─ .github/workflows/pages.yml
└─ LEIA-ME.md
```

---

## 7. Dicas e segurança

- Troque a senha do modo local em `assets/js/config.js` (`LOCAL_PASS`).
- Use uma senha **forte e exclusiva** no usuário do Supabase.
- Como o álbum é público, evite subir documentos, prints com dados pessoais etc.
- Se quiser o álbum privado, me avise: dá para exigir login até para visualizar
  (basta trocar as políticas de leitura `to public` por `to authenticated`).
- O contador “Juntos há X anos, Y meses e Z dias” usa a data definida em **Aparência**.
