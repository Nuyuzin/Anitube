/**
 * AniTube Stremio Addon v1.0.0
 * Addon para assistir animes do AniTube.zip no Stremio
 * Suporta: Catálogos diversificados, episódios completos, streams HLS/MP4
 */

const { addonBuilder, serveHTTP } = require('stremio-addon-sdk');
const axios = require('axios');
const cheerio = require('cheerio');
const NodeCache = require('node-cache');

// Cache
const catalogCache = new NodeCache({ stdTTL: 1800 });   // 30 min
const metaCache    = new NodeCache({ stdTTL: 3600 });   // 1 hora
const streamCache  = new NodeCache({ stdTTL: 600 });    // 10 min

const BASE_URL = 'https://www.anitube.zip';
const WP_API   = `${BASE_URL}/wp-json/wp/v2`;
const CAT_ANIME_LIST = 2;  // Páginas "Todos os Episódios"
const CAT_EPISODES   = 1;  // Episódios individuais

const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
    'Referer': BASE_URL,
};

// ===================== MANIFEST =====================
const manifest = {
    id: 'community.anitube.zip',
    version: '1.0.0',
    name: 'AniTube',
    description: 'Assista animes legendados e dublados do AniTube.zip diretamente no Stremio. Catálogos diversificados com episódios organizados por série.',
    logo: 'https://www.anitube.zip/wp-content/uploads/2023/01/logo-anitube.png',
    background: 'https://www.anitube.zip/wp-content/uploads/2023/01/logo-anitube.png',
    resources: ['catalog', 'meta', 'stream'],
    types: ['series'],
    idPrefixes: ['anitube_'],
    catalogs: [
        {
            type: 'series',
            id: 'anitube_lancamentos',
            name: '🆕 AniTube - Lançamentos',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_legendados',
            name: '🇯🇵 AniTube - Legendados',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            type: 'series',
            id: 'anitube_dublados',
            name: '🇧🇷 AniTube - Dublados',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            type: 'series',
            id: 'anitube_todos',
            name: '📺 AniTube - Todos os Animes',
            extra: [
                { name: 'skip', isRequired: false },
                { name: 'search', isRequired: false }
            ]
        },
        {
            type: 'series',
            id: 'anitube_acao',
            name: '⚔️ AniTube - Ação',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_aventura',
            name: '🗺️ AniTube - Aventura',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_comedia',
            name: '😂 AniTube - Comédia',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_romance',
            name: '💕 AniTube - Romance',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_fantasia',
            name: '🧙 AniTube - Fantasia',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_shounen',
            name: '🔥 AniTube - Shounen',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_isekai',
            name: '🌀 AniTube - Isekai',
            extra: [{ name: 'skip', isRequired: false }]
        },
        {
            type: 'series',
            id: 'anitube_desenhos',
            name: '🎨 AniTube - Desenhos',
            extra: [{ name: 'skip', isRequired: false }]
        },
    ],
    behaviorHints: {
        adult: false,
        p2p: false,
        configurable: false
    }
};

// ===================== HELPERS =====================

function extractAnimeId(url) {
    if (!url) return null;
    const match = url.match(/\/video\/([^/]+)\/?$/);
    return match ? match[1] : null;
}

function cleanTitle(title) {
    if (!title) return '';
    return title
        .replace(/–\s*todos\s*os\s*epis[oó]dios/gi, '')
        .replace(/\s*\(todos\s*os\s*epis[oó]dios\)/gi, '')
        .replace(/^(legendado|dublado)\s+/i, '')
        .replace(/&#8211;/g, '–')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/\s+/g, ' ')
        .trim();
}

function isDubbed(title) {
    return /\(dublado\)|dublado/i.test(title);
}

function getBaseSlug(animeSlug) {
    return animeSlug
        .replace(/-todos-os-episodios$/, '')
        .replace(/-todos-episodios$/, '')
        .replace(/-todos-os-eps$/, '')
        .trim();
}

function wpPostToMeta(post) {
    const rawTitle = post.title?.rendered || post.title || '';
    const cleanedTitle = cleanTitle(rawTitle);
    const animeId = extractAnimeId(post.link || `${BASE_URL}/video/${post.id}/`);
    const stremioId = `anitube_${animeId || post.id}`;

    let poster = '';
    if (post.content?.rendered) {
        const $ = cheerio.load(post.content.rendered);
        const img = $('#capaAnime img, .animeFlexContainer img').first().attr('src');
        if (img) poster = img;
    }

    return {
        id: stremioId,
        type: 'series',
        name: cleanedTitle,
        poster: poster || `${BASE_URL}/wp-content/uploads/logo-anitube.png`,
        posterShape: 'poster',
        description: isDubbed(rawTitle) ? '🇧🇷 Dublado em Português' : '🇯🇵 Legendado em Português',
        genres: [],
        behaviorHints: { defaultVideoId: null }
    };
}

// ===================== BUSCA DE CATÁLOGO VIA API WP =====================
async function fetchWPPosts(params = {}) {
    const defaults = {
        categories: CAT_ANIME_LIST,
        per_page: 20,
        page: 1,
        orderby: 'date',
        order: 'desc',
        _fields: 'id,title,link,content'
    };
    const merged = { ...defaults, ...params };
    const query = new URLSearchParams(merged).toString();
    const url = `${WP_API}/posts?${query}`;

    try {
        const res = await axios.get(url, { headers: HEADERS, timeout: 15000 });
        return {
            data: res.data || [],
            total: parseInt(res.headers['x-wp-total'] || '0'),
            totalPages: parseInt(res.headers['x-wp-totalpages'] || '1')
        };
    } catch (e) {
        if (e.response?.status === 400) return { data: [], total: 0, totalPages: 0 };
        console.error('WP API error:', e.message);
        return { data: [], total: 0, totalPages: 0 };
    }
}

// ===================== BUSCAR TODOS OS EPISÓDIOS (PAGINAÇÃO COMPLETA) =====================
async function fetchAllEpisodes(animeId, animeTitle, animeSlug) {
    const cacheKey = `eps_${animeId}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return cached;

    const baseSlug = getBaseSlug(animeSlug);
    const cleanedTitle = cleanTitle(animeTitle);

    // Prefixos de slug para episódios deste anime
    const slugPrefixes = [
        baseSlug + '-episodio-',
        baseSlug + '-ova-',
        baseSlug + '-filme-',
        baseSlug + '-special-',
        baseSlug + '-especial-',
        baseSlug + '-movie-',
    ];

    // Termo de busca: usar o título limpo do anime
    const searchTerm = cleanedTitle;

    const allEpisodes = [];
    let page = 1;
    const perPage = 100;
    const maxPages = 30; // Máximo 3000 episódios

    while (page <= maxPages) {
        try {
            const url = `${WP_API}/posts?categories=${CAT_EPISODES}&per_page=${perPage}&page=${page}&orderby=date&order=asc&_fields=id,title,slug,link&search=${encodeURIComponent(searchTerm)}`;
            const res = await axios.get(url, { headers: HEADERS, timeout: 20000 });
            const posts = res.data || [];

            if (posts.length === 0) break;

            // Filtrar pelo slug prefix para garantir que são episódios deste anime
            const filtered = posts.filter(p => {
                const slug = p.slug || '';
                return slugPrefixes.some(prefix => slug.startsWith(prefix));
            });

            allEpisodes.push(...filtered);

            const totalPages = parseInt(res.headers['x-wp-totalpages'] || '1');
            if (page >= totalPages) break;
            page++;

            // Pausa para não sobrecarregar o servidor
            if (page % 5 === 0) await new Promise(r => setTimeout(r, 300));

        } catch (e) {
            if (e.response?.status === 400) break;
            console.error(`Episodes fetch error page ${page}:`, e.message);
            break;
        }
    }

    // Remover duplicatas
    const seen = new Set();
    const unique = allEpisodes.filter(ep => {
        if (seen.has(ep.id)) return false;
        seen.add(ep.id);
        return true;
    });

    metaCache.set(cacheKey, unique);
    return unique;
}

// ===================== BUSCA PRINCIPAL DE CATÁLOGO =====================
async function fetchCatalog(catalogId, skip = 0, search = '') {
    const cacheKey = `catalog_${catalogId}_${skip}_${search}`;
    const cached = catalogCache.get(cacheKey);
    if (cached) return cached;

    const perPage = 20;
    const page = Math.floor(skip / perPage) + 1;
    let metas = [];

    try {
        let params = { per_page: perPage, page };

        if (catalogId === 'anitube_lancamentos') {
            if (search) params.search = search;
            const { data } = await fetchWPPosts(params);
            metas = data.map(wpPostToMeta);

        } else if (catalogId === 'anitube_todos') {
            if (search) params.search = search;
            params.orderby = 'title';
            params.order = 'asc';
            const { data } = await fetchWPPosts(params);
            metas = data.map(wpPostToMeta);

        } else if (catalogId === 'anitube_legendados') {
            // Usar scraping da lista de legendados
            if (!search) {
                const items = await scrapeListPage(`${BASE_URL}/lista-de-animes-legendados-online`, page);
                if (items.length > 0) {
                    metas = items;
                } else {
                    params.search = 'legendado';
                    const { data } = await fetchWPPosts(params);
                    metas = data.filter(p => !isDubbed(p.title?.rendered || '')).map(wpPostToMeta);
                }
            } else {
                const items = await scrapeSearchPage(search, page);
                metas = items.filter(m => !isDubbed(m.name));
            }

        } else if (catalogId === 'anitube_dublados') {
            // Usar scraping da lista de dublados
            if (!search) {
                const items = await scrapeListPage(`${BASE_URL}/lista-de-animes-dublados-online`, page);
                if (items.length > 0) {
                    metas = items;
                } else {
                    params.search = 'dublado';
                    const { data } = await fetchWPPosts(params);
                    metas = data.filter(p => isDubbed(p.title?.rendered || '')).map(wpPostToMeta);
                }
            } else {
                const items = await scrapeSearchPage(search, page);
                metas = items.filter(m => isDubbed(m.name));
            }

        } else if (catalogId === 'anitube_desenhos') {
            // Usar API WP com busca por 'desenho'
            params.search = search || 'desenho';
            const { data } = await fetchWPPosts(params);
            metas = data.map(wpPostToMeta);

        } else {
            const genreMap = {
                'anitube_acao': 'acao',
                'anitube_aventura': 'aventura',
                'anitube_comedia': 'comedia',
                'anitube_romance': 'romance',
                'anitube_fantasia': 'fantasia',
                'anitube_shounen': 'shounen',
                'anitube_isekai': 'isekai',
            };

            const genre = genreMap[catalogId];
            if (genre) {
                const items = search
                    ? await scrapeSearchPage(search, page)
                    : await scrapeSearchPage(genre, page);
                if (items.length > 0) {
                    metas = items;
                } else {
                    if (search) params.search = search;
                    const { data } = await fetchWPPosts(params);
                    metas = data.map(wpPostToMeta);
                }
            }
        }

        metas = metas.filter(m => m && m.id && m.name);
        catalogCache.set(cacheKey, metas);
        return metas;

    } catch (e) {
        console.error(`Catalog error for ${catalogId}:`, e.message);
        return [];
    }
}

// ===================== SCRAPING DE LISTA DE ANIMES =====================
async function scrapeListPage(baseUrl, page = 1) {
    try {
        let targetUrl = baseUrl;
        if (page > 1) targetUrl += `/page/${page}/`;

        const res = await axios.get(targetUrl, { headers: HEADERS, timeout: 15000 });
        const $ = cheerio.load(res.data);
        const items = [];

        $('.aniItem').each((i, el) => {
            const link = $(el).find('a').first().attr('href') || '';
            const name = $(el).find('.aniItemNome').text().trim() || $(el).find('a').first().attr('title') || '';
            const img = $(el).find('img').first().attr('src') || $(el).find('img').first().attr('data-src') || '';

            if (link && link.includes('/video/') && name) {
                const animeId = extractAnimeId(link);
                if (animeId) {
                    items.push({
                        id: `anitube_${animeId}`,
                        type: 'series',
                        name: cleanTitle(name),
                        poster: img || '',
                        posterShape: 'poster',
                        description: isDubbed(name) ? '🇧🇷 Dublado em Português' : '🇯🇵 Legendado em Português',
                    });
                }
            }
        });

        return items;
    } catch (e) {
        console.error('Scrape list error:', e.message);
        return [];
    }
}

// ===================== SCRAPING DE BUSCA =====================
async function scrapeSearchPage(query, page = 1) {
    try {
        let targetUrl = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
        if (page > 1) targetUrl = `${BASE_URL}/page/${page}/?s=${encodeURIComponent(query)}`;

        const res = await axios.get(targetUrl, { headers: HEADERS, timeout: 15000 });
        const $ = cheerio.load(res.data);
        const items = [];

        // Tentar .aniItem primeiro
        $('.aniItem').each((i, el) => {
            const link = $(el).find('a').first().attr('href') || '';
            const name = $(el).find('.aniItemNome').text().trim() || $(el).find('a').first().attr('title') || '';
            const img = $(el).find('img').first().attr('src') || $(el).find('img').first().attr('data-src') || '';

            if (link && link.includes('/video/') && name) {
                const animeId = extractAnimeId(link);
                if (animeId) {
                    items.push({
                        id: `anitube_${animeId}`,
                        type: 'series',
                        name: cleanTitle(name),
                        poster: img || '',
                        posterShape: 'poster',
                        description: isDubbed(name) ? '🇧🇷 Dublado em Português' : '🇯🇵 Legendado em Português',
                    });
                }
            }
        });

        return items;
    } catch (e) {
        console.error('Scrape search error:', e.message);
        return [];
    }
}

// ===================== META HANDLER =====================
async function fetchAnimeMeta(animeId) {
    const cacheKey = `meta_${animeId}`;
    const cached = metaCache.get(cacheKey);
    if (cached) return cached;

    try {
        const url = `${BASE_URL}/video/${animeId}/`;
        const res = await axios.get(url, { headers: HEADERS, timeout: 15000 });
        const $ = cheerio.load(res.data);

        // Metadados básicos
        const rawTitle = $('h1').first().text().trim();
        const title = cleanTitle(rawTitle);
        const poster = $('#capaAnime img, .animeFlexContainer img').first().attr('src') || '';
        const description = $('#sinopse2').text().trim() || '';

        let genres = [], year = null, studio = '', typeText = '';

        $('.boxAnimeSobreLinha').each((i, el) => {
            const text = $(el).text().trim();
            if (/Gênero:|Genero:/i.test(text)) {
                genres = text.replace(/Gênero:|Genero:/i, '').trim().split(',').map(g => g.trim()).filter(Boolean);
            }
            if (/Ano:/i.test(text)) {
                const m = text.match(/\d{4}/);
                if (m) year = parseInt(m[0]);
            }
            if (/Estúdio:|Studio:/i.test(text)) {
                studio = text.replace(/Estúdio:|Studio:/i, '').trim();
            }
            if (/Tipo de Episódio:/i.test(text)) {
                typeText = text.replace(/Tipo de Episódio:/i, '').trim();
            }
        });

        // ============ COLETA DE EPISÓDIOS ============
        // Extrair episódios da página HTML (rápido, mas pode ser incompleto)
        const episodesFromPage = [];
        const ovasFromPage = [];
        const filmesFromPage = [];

        $('#episodios a[href*="/video/"]').each((i, el) => {
            const epLink = $(el).attr('href') || '';
            const epTitle = $(el).text().trim() || $(el).attr('title') || '';
            const epId = extractAnimeId(epLink);
            if (epId && epId !== animeId) {
                episodesFromPage.push({ id: epId, title: epTitle, type: 'ep', slug: '' });
            }
        });

        $('#ovas a[href*="/video/"]').each((i, el) => {
            const epLink = $(el).attr('href') || '';
            const epTitle = $(el).text().trim() || $(el).attr('title') || '';
            const epId = extractAnimeId(epLink);
            if (epId && epId !== animeId) {
                ovasFromPage.push({ id: epId, title: epTitle, type: 'ova', slug: '' });
            }
        });

        $('#filmes a[href*="/video/"]').each((i, el) => {
            const epLink = $(el).attr('href') || '';
            const epTitle = $(el).text().trim() || $(el).attr('title') || '';
            const epId = extractAnimeId(epLink);
            if (epId && epId !== animeId) {
                filmesFromPage.push({ id: epId, title: epTitle, type: 'filme', slug: '' });
            }
        });

        // Fallback: qualquer link de vídeo na página
        if (episodesFromPage.length === 0) {
            $('a[href*="/video/"]').each((i, el) => {
                const epLink = $(el).attr('href') || '';
                const epTitle = ($(el).text().trim() || $(el).attr('title') || '').trim();
                const epId = extractAnimeId(epLink);
                if (!epId || epId === animeId || !epTitle || epTitle.length < 3) return;
                if (/epis[oó]dio|ep\.?\s*\d+|#\d+/i.test(epTitle)) {
                    episodesFromPage.push({ id: epId, title: epTitle, type: 'ep', slug: '' });
                }
            });
        }

        // Buscar o slug do anime via API WP
        let animeSlug = '';
        try {
            const slugRes = await axios.get(`${WP_API}/posts/${animeId}?_fields=slug`, { headers: HEADERS, timeout: 10000 });
            animeSlug = slugRes.data?.slug || '';
        } catch (e) {
            // Gerar slug a partir do título
            animeSlug = title.toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-')
                .trim();
        }

        // SEMPRE buscar via API WP para garantir todos os episódios
        let allEpisodeData = [...episodesFromPage, ...ovasFromPage, ...filmesFromPage];

        if (animeSlug) {
            const apiEpisodes = await fetchAllEpisodes(animeId, title, animeSlug);

            if (apiEpisodes.length > 0) {
                const pageIds = new Set(episodesFromPage.map(e => e.id));
                const newFromApi = apiEpisodes
                    .filter(p => {
                        const epId = extractAnimeId(p.link || `${BASE_URL}/video/${p.id}/`);
                        return epId && !pageIds.has(epId) && epId !== animeId;
                    })
                    .map(p => {
                        const slug = p.slug || '';
                        let type = 'ep';
                        if (slug.includes('-ova-')) type = 'ova';
                        else if (slug.includes('-filme-') || slug.includes('-movie-')) type = 'filme';
                        else if (slug.includes('-special-') || slug.includes('-especial-')) type = 'special';
                        return {
                            id: extractAnimeId(p.link || `${BASE_URL}/video/${p.id}/`) || String(p.id),
                            title: cleanTitle(p.title?.rendered || ''),
                            type,
                            slug
                        };
                    });

                // Usar API se tiver mais episódios que a página
                if (apiEpisodes.length > episodesFromPage.length) {
                    // Reconstruir com todos os episódios da API + OVAs e filmes da página
                    const allFromApi = apiEpisodes.map(p => {
                        const slug = p.slug || '';
                        let type = 'ep';
                        if (slug.includes('-ova-')) type = 'ova';
                        else if (slug.includes('-filme-') || slug.includes('-movie-')) type = 'filme';
                        else if (slug.includes('-special-') || slug.includes('-especial-')) type = 'special';
                        return {
                            id: extractAnimeId(p.link || `${BASE_URL}/video/${p.id}/`) || String(p.id),
                            title: cleanTitle(p.title?.rendered || ''),
                            type,
                            slug
                        };
                    });
                    allEpisodeData = [...allFromApi, ...ovasFromPage, ...filmesFromPage];
                } else {
                    allEpisodeData = [...episodesFromPage, ...newFromApi, ...ovasFromPage, ...filmesFromPage];
                }
            }
        }

        // ============ PROCESSAR EPISÓDIOS ============
        const processedEpisodes = [];
        const seen = new Set();

        allEpisodeData.forEach((ep, idx) => {
            if (!ep.id || seen.has(ep.id)) return;
            seen.add(ep.id);

            // Extrair número do episódio
            const epNumMatch = ep.title.match(/[Ee]pis[oó]dio\s*0*(\d+)|[Ee]p\.?\s*0*(\d+)|#\s*0*(\d+)/);
            const epNum = epNumMatch
                ? parseInt(epNumMatch[1] || epNumMatch[2] || epNumMatch[3])
                : (idx + 1);

            // Determinar temporada
            let season = 1;
            if (ep.type === 'ova') season = 2;
            if (ep.type === 'filme') season = 3;
            if (ep.type === 'special') season = 4;

            processedEpisodes.push({
                id: `anitube_${ep.id}`,
                title: ep.title || `Episódio ${epNum}`,
                season: season,
                episode: epNum,
                released: new Date().toISOString(),
                overview: `Assistir ${ep.title} online no AniTube`,
            });
        });

        // Ordenar por temporada e número
        processedEpisodes.sort((a, b) => {
            if (a.season !== b.season) return a.season - b.season;
            return a.episode - b.episode;
        });

        const meta = {
            id: `anitube_${animeId}`,
            type: 'series',
            name: title,
            poster: poster,
            posterShape: 'poster',
            background: poster,
            description: description || `Assistir ${title} online no AniTube. ${typeText ? typeText + '.' : ''}`,
            genres: genres,
            year: year || undefined,
            studio: studio || undefined,
            videos: processedEpisodes,
            links: [{ name: 'AniTube', category: 'Ver no AniTube', url: url }],
            behaviorHints: {
                defaultVideoId: processedEpisodes.length === 1 ? processedEpisodes[0].id : null,
                hasScheduledVideos: false
            }
        };

        metaCache.set(cacheKey, meta);
        return meta;

    } catch (e) {
        console.error(`Meta error for ${animeId}:`, e.message);
        return null;
    }
}

// ===================== STREAM HANDLER =====================
async function fetchStream(videoId) {
    const cacheKey = `stream_${videoId}`;
    const cached = streamCache.get(cacheKey);
    if (cached) return cached;

    try {
        const url = `${BASE_URL}/video/${videoId}/`;
        const res = await axios.get(url, {
            headers: { ...HEADERS, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' },
            timeout: 15000
        });

        const html = res.data;
        const streams = [];
        const addedUrls = new Set();

        // 1. Extrair streams dos iframes do anivideo (Player FHD)
        const iframeRegex = /src="(https:\/\/api\.anivideo\.net\/videohls\.php\?[^"]+)"/g;
        let iframeMatch;
        let playerNum = 1;

        while ((iframeMatch = iframeRegex.exec(html)) !== null) {
            const iframeSrc = iframeMatch[1];
            const dParam = iframeSrc.match(/[?&]d=([^&"]+)/);
            if (dParam) {
                const directUrl = decodeURIComponent(dParam[1]);
                if (!addedUrls.has(directUrl)) {
                    addedUrls.add(directUrl);
                    const isHLS = directUrl.includes('.m3u8');
                    streams.push({
                        title: `📺 Player ${playerNum} ${isHLS ? '(HLS)' : '(MP4)'}`,
                        url: directUrl,
                        behaviorHints: {
                            notWebReady: false,
                            bingeGroup: 'anitube-stream'
                        }
                    });
                    playerNum++;
                }
            }
        }

        // 2. Tentar o segundo player (bg.mp4)
        const bgPlayerMatch = html.match(/src="(https:\/\/www\.anitube\.zip\/[^"]*bg\.mp4[^"]*)"/);
        if (bgPlayerMatch) {
            try {
                const bgRes = await axios.get(bgPlayerMatch[1], {
                    headers: { ...HEADERS, 'Referer': url },
                    timeout: 10000
                });
                const bgHtml = bgRes.data;

                const fileMatch = bgHtml.match(/file:\s*['"]([^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/) ||
                                  bgHtml.match(/src:\s*['"]([^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/) ||
                                  bgHtml.match(/source:\s*['"]([^'"]+\.(?:m3u8|mp4)[^'"]*)['"]/);

                if (fileMatch && !addedUrls.has(fileMatch[1])) {
                    addedUrls.add(fileMatch[1]);
                    const isHLS = fileMatch[1].includes('.m3u8');
                    streams.push({
                        title: `📺 Player ${playerNum} ${isHLS ? '(HLS)' : '(MP4)'}`,
                        url: fileMatch[1],
                        behaviorHints: {
                            notWebReady: false,
                            bingeGroup: 'anitube-stream'
                        }
                    });
                }
            } catch (e) {
                // Ignorar erro do segundo player
            }
        }

        // 3. Fallback: buscar qualquer URL de m3u8 ou mp4 no HTML
        if (streams.length === 0) {
            const patterns = [
                /https?:\/\/[^\s"'<>\\]+\.m3u8(?:[^\s"'<>\\]*)/g,
                /https?:\/\/[^\s"'<>\\]+\.mp4(?:[^\s"'<>\\]*)/g,
            ];

            for (const pattern of patterns) {
                const matches = html.matchAll(pattern);
                for (const match of matches) {
                    const mediaUrl = match[0].split(/["'\\<>]/)[0];
                    if (!addedUrls.has(mediaUrl) && !mediaUrl.includes('wp-content') && mediaUrl.length > 20) {
                        addedUrls.add(mediaUrl);
                        streams.push({
                            title: `📺 Stream ${mediaUrl.includes('.m3u8') ? 'HLS' : 'MP4'}`,
                            url: mediaUrl,
                            behaviorHints: {
                                notWebReady: false,
                                bingeGroup: 'anitube-stream'
                            }
                        });
                    }
                }
            }
        }

        streamCache.set(cacheKey, streams);
        return streams;

    } catch (e) {
        console.error(`Stream error for ${videoId}:`, e.message);
        return [];
    }
}

// ===================== ADDON BUILDER =====================
const builder = new addonBuilder(manifest);

builder.defineCatalogHandler(async ({ type, id, extra }) => {
    console.log(`[CATALOG] type=${type} id=${id} extra=${JSON.stringify(extra)}`);
    if (type !== 'series') return { metas: [] };
    const skip = parseInt(extra?.skip || 0);
    const search = extra?.search || '';
    const metas = await fetchCatalog(id, skip, search);
    return { metas };
});

builder.defineMetaHandler(async ({ type, id }) => {
    console.log(`[META] type=${type} id=${id}`);
    if (type !== 'series' || !id.startsWith('anitube_')) return { meta: null };
    const animeId = id.replace('anitube_', '');
    const meta = await fetchAnimeMeta(animeId);
    if (!meta) return { meta: null };
    return { meta };
});

builder.defineStreamHandler(async ({ type, id }) => {
    console.log(`[STREAM] type=${type} id=${id}`);
    if (type !== 'series' || !id.startsWith('anitube_')) return { streams: [] };
    const videoId = id.replace('anitube_', '');
    const streams = await fetchStream(videoId);
    return { streams };
});

// ===================== INICIAR SERVIDOR =====================
const PORT = process.env.PORT || 7000;

serveHTTP(builder.getInterface(), { port: PORT });

console.log(`
╔══════════════════════════════════════════════════════════╗
║           🎌 AniTube Stremio Addon Iniciado! 🎌           ║
╠══════════════════════════════════════════════════════════╣
║  Servidor rodando na porta: ${PORT}                         ║
║  Manifest: http://localhost:${PORT}/manifest.json           ║
║  Para instalar no Stremio:                               ║
║  stremio://localhost:${PORT}/manifest.json                  ║
╚══════════════════════════════════════════════════════════╝
`);
