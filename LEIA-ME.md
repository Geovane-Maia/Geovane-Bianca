# 🤍 Nosso Álbum — Geovane & Bianca

**Site publicado:** <https://geovane-maia.github.io/Geovane-Bianca/>
**Repositório:** <https://github.com/Geovane-Maia/Geovane-Bianca>
**Banco/Storage:** Supabase (projeto `rrsllofnjiaozpuifsuz`)

Site de álbum de fotos e diário de memórias, feito para ser **rápido, bonito e fácil de usar**.
Funciona no computador e no celular, com área administrativa protegida por senha.

> ⚠️ **Privacidade:** o site é **público** (qualquer pessoa com o link vê as memórias),
> mas **só o dono edita** — o painel `admin.html` pede login. Se um dia quiserem fechar
> a leitura, rode `supabase/album-privado.sql` (veja a seção 4.3).

---

## 1. Ver o site agora

1. Dê **duplo clique** em `iniciar.bat`
   *(ele sobe o servidor com `servir.py` e abre `http://localhost:5500`)*
2. O álbum abre direto, sem senha. Para **editar**, use **Entrar** (canto superior
   direito), que leva ao painel do casal.

> **Modo local:** sem as chaves do Supabase, as fotos ficam salvas **só neste navegador**
> (IndexedDB) e a senha padrão é **`nossamor`** (`LOCAL_PASS` em `config.js`).

> **Cache:** os arquivos JS/CSS usam `?v=...` na URL. Ao alterar o site, aumente esse
> número nos imports/HTML (ex.: `?v=32`) para o navegador não mostrar a versão antiga.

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

> Neste projeto as chaves **já estão preenchidas** em `assets/js/config.js`.
> A biblioteca do Supabase também já está dentro do projeto
> (`assets/vendor/supabase-js-2.120.0.mjs`), então o site não depende de CDN.

> A chave `anon` é pública por design. Quem protege os dados são o **login** + as
> **políticas de RLS** do `schema.sql` (leitura pública, escrita só logado).

---

## 3. Como usar a área do casal

| Ação | Onde |
|---|---|
| Enviar várias fotos | **Fotos** → escolha o álbum → arraste as imagens |
| Enviar fotos de um álbum específico | **Álbuns** → **Editar** → **Adicionar fotos** (abre a aba Fotos já com o álbum escolhido; também há o botão **Fotos** em cada álbum) |
| Título, data e história | preencha nos cartões antes de clicar em **Enviar fotos** |
| Editar/excluir foto | **Fotos** → grade abaixo → **Editar** / **Excluir** |
| Colocar a mesma data em várias fotos | **Fotos** → marque as fotos (caixa no canto) → escolha a data → **Aplicar data** |
| Tirar a data de várias fotos | **Fotos** → marque as fotos → **Limpar data** |
| Criar álbum novo | **Álbuns** → nome, descrição e capa → **Criar álbum** |
| Escolher a capa de um álbum | **Álbuns** → **Editar** → clique na melhor foto → **Salvar** |
| Mudar nomes, frase, data de início e foto de capa | **Aparência** |
| Adicionar um ímã de viagem | **Viagens** → lugar, país, história e foto (opcional) |
| Ver o álbum em modo cinema | botão **Modo cinema** na capa ou no topo de cada álbum |
| Baixar o álbum inteiro | dentro do álbum → **Baixar álbum (.zip)** |
| Baixar tudo (backup) | `admin.html` → aba **Backup** → **Baixar backup (.zip)** |
| Ver o espaço usado | `admin.html` → aba **Backup** (precisa de `supabase/espaco.sql`) |
| Instalar no celular | rodapé do site → **Instalar no celular** (iPhone: Compartilhar → Adicionar à Tela de Início) |
| Aumentar a foto | na foto em tela cheia: dois dedos no celular, roda do mouse no computador, ou duplo toque |
| Música de fundo | playlist "tocando agora" no canto inferior esquerdo: **⏮ anterior / play-pausa / ⏭ próxima**, **+** / **−** e slider de volume; encolhe ao rolar e some na foto em tela cheia |
| Áudio leve | as 12 músicas foram recomprimidas em 96 kbps (56 MB → 34 MB); o site carrega só a música que está tocando |
| Músicas da playlist (12) | Meu bem (Catedral) · Dois Corações (Melim) · Mais do que Imaginei (Catedral) · Se Eu Pudesse (Catedral) · Trevo (Anavitória) · Você Me Encantou Demais (Natiruts) · Segunda-Feira (Esteban Tavares) · Último Romance (Los Hermanos) · Outra Vida + Por Supuesto (Nossa Toca) · Tangerina (Tiago Iorc & DUDA BEAT) · Eu Te Devoro (Djavan) · In the Name of Love (Martin Garrix & Bebe Rexha) |

| Ver a foto em tela cheia | clique na foto → botão de **expandir** no canto superior (ou tecla **F** / duplo clique na imagem) |

As fotos são **otimizadas com o máximo de qualidade**: se o arquivo já é leve (até 4 MB),
enviamos o **original sem recodificar**; quando precisa reduzir, usamos alta qualidade
(até 3200 px + miniatura), mantendo o site rápido e o plano gratuito do Supabase saudável.

O **título é opcional**: nomes automáticos de câmera/celular (ex.: `IMG_0631`) e códigos
não viram legenda — só aparecem os títulos que você escrever.

A capa de cada álbum pode ser **qualquer foto daquele álbum**: em **Álbuns → Editar**,
clique na miniatura desejada e salve. Se você excluir a foto usada como capa, o álbum
volta sozinho para a primeira foto; também é possível enviar uma imagem só para a capa
ou remover a capa (voltando à primeira foto).

### Busca
Na seção **Memórias** há um campo de busca. Ele procura no título, na história, no nome
do álbum e na data — sem ligar para acentos ou maiúsculas. O resultado aparece na hora,
com a contagem de memórias encontradas.

### Compartilhar o site
Ao colar o link do site no WhatsApp, Instagram ou Facebook, aparece um cartão com o
nome do casal, a frase da capa e uma foto. Essas informações ficam no topo do
`index.html` (tags `og:`). Se você trocar a foto de capa em **Aparência**, a imagem do
cartão também muda.

### Modo cinema
Na capa do site e no topo de cada álbum existe o botão **Modo cinema**. Ele abre as fotos
em tela cheia, com passagem automática (6,5 s), movimento suave de zoom e barra de
progresso. Controles: **anterior / play-pausa / próxima**, música e **fechar**.
No teclado: `Esc` fecha, `←` / `→` trocam, `Espaço` pausa e `M` liga/desliga a música.
No celular, arraste para o lado.

### Geladeira de ímãs (Viagens)
Em **Viagens** cada lugar que vocês já conheceram vira um ímã: escolha o lugar, o país,
uma história curta e, se quiser, uma foto entre as já enviadas. O painel mostra uma
**prévia do ímã** enquanto você preenche.

Acima da geladeira há um **mapa do mundo**: cada lugar vira um ponto dourado na posição
do país escolhido. O desenho dos continentes fica dentro do projeto
(`assets/js/world.js`, gerado por `gerar-mapa.py` a partir do Natural Earth,
domínio público) — nada de serviço externo nem imagem que possa falhar.

No site, os ímãs aparecem presos na nossa geladeira, cada um com uma leve inclinação,
a foto (ou a bandeira do país), o nome do lugar e a história. Clicar num ímã com foto
abre a galeria em tela cheia. O topo da geladeira mostra a coleção:
**quantos países e quantos ímãs** já foram colados.

---

## 4. Publicar / atualizar no GitHub Pages

O site **já está publicado** em <https://geovane-maia.github.io/Geovane-Bianca/>.
O deploy é automático pelo workflow `.github/workflows/pages.yml` (GitHub Actions):
todo `push` na branch `main` publica a versão nova em ~1 minuto.

**Para publicar mudanças:**
1. Dê **duplo clique em `publicar.bat`** (ele faz commit + push).
2. Acompanhe o deploy em <https://github.com/Geovane-Maia/Geovane-Bianca/actions>.
3. Recarregue o site com **Ctrl+F5**.

Manualmente, se preferir:
```bash
git add -A
git commit -m "Atualiza álbum"
git push
```

> O repositório precisa continuar **público** para o GitHub Pages gratuito.
> Também funciona em Netlify, Vercel ou Cloudflare Pages (site estático, sem build).

---

## 4.1 Instalar o álbum no celular (app)

O site funciona como um app: ícone na tela inicial e abertura mesmo sem internet
(as fotos que você já abriu ficam guardadas).

**No Android (Chrome):** abra o site → menu **⋮** → **Instalar app** (ou **Adicionar à tela inicial**).

**No iPhone (Safari):** abra o site → botão **Compartilhar** → **Adicionar à Tela de Início**.

Depois é só abrir pelo ícone do coração. O app abre em tela cheia, sem a barra do navegador.

Arquivos que fazem isso funcionar: `manifest.webmanifest`, `sw.js` e `assets/img/icon-*.png`.

---

## 4.3 Quem vê e quem edita

O **site é público**: qualquer pessoa com o link vê a capa, os álbuns, as fotos e os
ímãs, **sem login**. A **edição** continua só sua: `admin.html` pede o login do Supabase
e as políticas de escrita do banco ficam presas ao seu usuário (uid).

Para o banco e os arquivos também aceitarem visitantes, rode
`supabase/album-publico.sql` no **SQL Editor** uma vez. Ele abre a leitura e mantém a
escrita do dono.

Se um dia quiserem voltar ao álbum fechado (só quem entrou vê), rode
`supabase/album-privado.sql`. Para abrir de novo, rode `album-publico.sql`. Os dois
arquivos podem ser repetidos sem problema.

> O cartão de compartilhamento do WhatsApp usa a foto de capa por um link público — com o
> site público ele aparece normalmente.

---

## 5. Backup das fotos

- **Pelo site:** `admin.html` → aba **Backup** → **Baixar backup (.zip)**. O arquivo traz
  as fotos em pastas por álbum e o `album.json` com nomes, títulos, histórias, datas e
  ímãs. É o jeito mais completo.
- **Supabase:** menu **Storage** → bucket `memorias` → baixar a pasta.
- **Modo local:** as fotos estão no navegador. Faça o backup enviando tudo para o
  Supabase — o modo local é apenas para testes.

### Espaço usado

A mesma aba mostra quanto do 1 GB gratuito já foi usado. Essa conta precisa de uma
função no banco: rode `supabase/espaco.sql` no **SQL Editor** uma vez.

---

## 6. Estrutura de arquivos

```
Geovane-Bianca/
├─ index.html              ← site público (capa, álbuns, galeria, lightbox)
├─ admin.html              ← área do casal (login, upload, edição)
├─ iniciar.bat             ← sobe o servidor local (servir.py, sem cache)
├─ publicar.bat            ← commit + push (Pages atualiza sozinho)
├─ servir.py               ← servidor local de desenvolvimento
├─ gerar-mapa.py           ← gera assets/js/world.js (contorno do mapa)
├─ robots.txt              ← pede aos buscadores para não indexar o painel
├─ assets/
│  ├─ css/style.css        ← visual do site
│  ├─ css/admin.css        ← visual do painel
│  ├─ vendor/              ← biblioteca do Supabase (sem CDN)
│  └─ js/
│     ├─ config.js         ← SUAS CHAVES DO SUPABASE FICAM AQUI
│     ├─ store.js          ← dados (Supabase ou IndexedDB local)
│     ├─ utils.js          ← utilidades (datas, imagens, etc.)
│     ├─ places.js         ← países dos ímãs (nome, bandeira, continente)
│     ├─ world.js          ← contorno dos continentes do mapa (gerado)
│     ├─ app.js            ← site (galeria, cinema, geladeira, busca)
│     ├─ admin.js          ← painel administrativo
│     ├─ music.js          ← player de música (site e painel)
│     └─ zip.js            ← gera o .zip do álbum no navegador
├─ sw.js                  ← service worker (abrir sem internet)
├─ manifest.webmanifest   ← nome, ícones e cor do app
├─ gerar-icones.py        ← gera os ícones do app
├─ supabase/
│  ├─ schema.sql           ← banco + storage + segurança
│  ├─ seguranca-edicao.sql ← restringe a edição ao dono
│  ├─ album-publico.sql    ← abre a leitura pública (site que todos veem)
│  ├─ album-privado.sql    ← fecha a leitura pública (só quem entrou vê)
│  ├─ espaco.sql           ← função que soma o espaço usado
│  └─ corrigir-acentos.sql ← correção pontual de textos
├─ .github/workflows/pages.yml
└─ LEIA-ME.md
```

---

## 7. Segurança (quem vê e quem edita)

| Ação | Quem pode |
|---|---|
| Ver o site, álbuns e fotos | **qualquer visitante** (site público) |
| Entrar no painel | só quem tem **e-mail + senha** do Supabase |
| Criar/editar/excluir fotos e álbuns | só o **dono** (uid fixado nas políticas) |

Checklist:

- [x] Leitura pública e escrita bloqueada para visitantes (RLS no banco)
- [x] Chave `secret` **nunca** fica no site — só a `publishable`/`anon`
- [x] Rodar `supabase/album-publico.sql` no SQL Editor (leitura pública)
- [x] Rodar `supabase/seguranca-edicao.sql` no SQL Editor (restrito ao seu usuário)
  *(aplicado em 10/12/2026 via `python supabase/aplicar-seguranca.py`: políticas
  "escrita do dono" ativas em `settings`, `albums`, `photos` e no bucket `memorias`)*
  *(para aplicar de novo sem abrir o painel: copie `.env.example` para `.env`, cole um
  token de <https://supabase.com/dashboard/account/tokens> e rode o script acima)*
- [x] Desativar cadastro aberto: **Authentication → Sign In / Providers → Allow new users to sign up = OFF**
  *(verificado em 10/12/2026: o servidor responde `disable_signup: true`)*

> Sem os dois últimos itens, alguém poderia criar uma conta no seu projeto e
> tentar editar o álbum. Com eles, **só o seu login edita**.

Outras dicas:

- Troque a senha do modo local em `assets/js/config.js` (`LOCAL_PASS`).
- Use uma senha **forte e exclusiva** no usuário do Supabase.
- Como o álbum é público, evite subir documentos ou prints com dados pessoais.
- Para um álbum **privado**, rode `supabase/album-privado.sql` (aí até para ver é preciso entrar).
- O contador “Juntos há X anos, Y meses e Z dias” usa a data de **Aparência**.
