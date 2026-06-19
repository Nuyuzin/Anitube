# AniTube Stremio Addon

Um addon completo para o Stremio que permite assistir ao catálogo de animes legendados e dublados do site [AniTube.zip](https://www.anitube.zip/).

## ✨ Funcionalidades

- **Catálogos Diversificados**: Lançamentos, Legendados, Dublados, Ação, Aventura, Comédia, Romance, Fantasia, Shounen, Isekai e Desenhos.
- **Busca Integrada**: Encontre seus animes favoritos facilmente.
- **Organização por Temporadas**: Episódios regulares (S1), OVAs (S2), Filmes (S3) e Especiais (S4) separados e organizados.
- **Suporte a Animes Longos**: Carrega todos os episódios (ex: One Piece com mais de 1000 episódios) através de paginação na API do WordPress.
- **Múltiplos Players**: Extrai automaticamente streams HLS (.m3u8) e MP4 para garantir que o vídeo funcione.

## 🚀 Como Hospedar (Deploy)

Para que o addon funcione no seu Stremio em qualquer dispositivo (PC, TV, Celular), você precisa hospedá-lo. A maneira mais fácil e gratuita é usando serviços como **Render**, **Railway** ou **Vercel**, já que o addon precisa de um servidor Node.js rodando (GitHub Pages não suporta servidores Node.js).

### Opção 1: Deploy no Render (Recomendado)

1. Crie uma conta no [Render](https://render.com/).
2. Conecte sua conta do GitHub.
3. Crie um novo **Web Service**.
4. Conecte o repositório onde você subiu este código.
5. Configurações:
   - Environment: `Node`
   - Build Command: `npm install`
   - Start Command: `npm start`
6. Clique em "Create Web Service" e aguarde o deploy terminar.
7. Copie a URL fornecida (ex: `https://seu-addon-anitube.onrender.com`).

### Opção 2: Deploy no Railway

1. Crie uma conta no [Railway](https://railway.app/).
2. Clique em "New Project" e escolha "Deploy from GitHub repo".
3. Selecione o seu repositório.
4. O Railway detectará automaticamente que é um projeto Node.js e fará o deploy.
5. Vá na aba "Settings" > "Domains" e clique em "Generate Domain".
6. Copie a URL gerada.

## 📦 Como Instalar no Stremio

1. Com o addon hospedado, pegue a URL gerada (ex: `https://seu-addon-anitube.onrender.com`).
2. Adicione `/manifest.json` no final da URL.
   - Exemplo: `https://seu-addon-anitube.onrender.com/manifest.json`
3. Abra o aplicativo do Stremio.
4. Vá na barra de pesquisa no topo e cole a URL completa.
5. Clique em "Instalar" quando a janela do addon aparecer.

## 🛠️ Como rodar localmente (Para testes)

1. Tenha o [Node.js](https://nodejs.org/) instalado.
2. Clone este repositório:
   ```bash
   git clone https://github.com/seu-usuario/stremio-anitube.git
   cd stremio-anitube
   ```
3. Instale as dependências:
   ```bash
   npm install
   ```
4. Inicie o servidor:
   ```bash
   npm start
   ```
5. Abra o Stremio e instale o addon com a URL: `http://localhost:7000/manifest.json`

## 📝 Tecnologias Utilizadas

- `stremio-addon-sdk`: SDK oficial do Stremio para criação de addons.
- `axios`: Para fazer requisições HTTP à API REST do WordPress do AniTube.
- `cheerio`: Para fazer web scraping e extrair links de streams e catálogos.
- `node-cache`: Para guardar informações em memória e deixar o addon mais rápido.

---
*Aviso: Este addon é um projeto da comunidade e não tem afiliação oficial com o Stremio ou com o site AniTube.*
