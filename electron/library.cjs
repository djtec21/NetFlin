const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TAGS = /\b(2160p|1080p|720p|480p|4k|multi|truefrench|french|vff|vfq|vostfr|bluray|bdrip|web-?dl|webrip|hdtv|x26[45]|h26[45]|hevc)\b.*$/i;
const isSeason = (p) => /^((saison|season|s)[ ._]*\d+|specials|spéciaux)$/i.test(p);

function parseTitle(raw) {
  const text = raw.replace(/[._]+/g, ' ');
  const m = /^(.+)[ ([]((?:19|20)\d{2})(?=$|[ )\]])/.exec(text);
  const title = (m ? m[1] : text.replace(TAGS, '')).replace(/[\s([-]+$/, '').trim();
  return { title: title || text, year: m ? m[2] : '' };
}

function parseEpisode(full, root) {
  const parts = path.relative(root, full).split(path.sep);
  const name = path.parse(parts.at(-1)).name;
  const code = /S(\d{1,2})[ ._-]*E(\d{1,3})/i.exec(name) || /\b(\d{1,2})x(\d{2,3})\b/i.exec(name);
  const dir = parts.slice(0, -1).find(isSeason);
  const number = /(?:episode|épisode|\bep?|^)[ ._]*(\d{1,3})\b/i.exec(name);
  let show = parts.length > 1 && !isSeason(parts[0]) ? parts[0] : '';
  if (!show && parts.length === 1 && code) show = name.slice(0, code.index);
  const rest = code ? name.slice(code.index + code[0].length) : name;
  return {
    show: parseTitle(show || path.basename(root)),
    season: code ? Number(code[1]) : dir ? Number(dir.match(/\d+/)?.[0] || 0) : 1,
    episode: code ? Number(code[2]) : Number(number?.[1] || 0),
    title: rest.replace(TAGS, '').replace(/[._]+/g, ' ').replace(/^[\s-]+/, ''),
  };
}

async function walk(dir, types) {
  let entries;
  try { entries = await fs.promises.readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    if (e.name.startsWith('.')) continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...await walk(full, types));
    else if (types[path.extname(e.name).toLowerCase()]) out.push(full);
  }
  return out;
}

async function scan(roots, categories, files, types) {
  const movies = new Map(), shows = new Map(), found = new Map();
  // Les catégories personnalisées passent en premier : un sous-dossier de Films ou Séries leur revient
  for (const { id: category, type } of [...categories].reverse()) {
    for (const root of roots[category] || []) {
      for (const full of await walk(root, types)) {
        const id = crypto.createHash('sha1').update(full).digest('hex');
        if (found.has(id)) continue;
        found.set(id, full);
        let added = 0;
        try { added = (await fs.promises.stat(full)).ctimeMs; } catch {}
        if (type === 'films') {
          const t = parseTitle(path.parse(full).name);
          movies.set(id, { id, added, category, ...t, key: `movie:${t.title.toLowerCase()}:${t.year}` });
        } else {
          const { show, ...ep } = parseEpisode(full, root);
          const key = `tv:${show.title.toLowerCase()}:${show.year}`;
          if (!shows.has(key)) shows.set(key, { key, category, ...show, episodes: [] });
          shows.get(key).episodes.push({ id, added, ...ep });
        }
      }
    }
  }
  files.clear();
  found.forEach((v, k) => files.set(k, v));
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true });
  shows.forEach((s) => s.episodes.sort((a, b) => a.season - b.season || a.episode - b.episode));
  return { movies: [...movies.values()].sort(byTitle), shows: [...shows.values()].sort(byTitle) };
}

async function tmdb(key, route, params = {}) {
  const url = new URL(`https://api.themoviedb.org/3${route}`);
  for (const [k, v] of Object.entries({ language: 'fr-FR', ...params })) if (v) url.searchParams.set(k, v);
  const headers = {};
  if (key.length > 40) headers.Authorization = `Bearer ${key}`;
  else url.searchParams.set('api_key', key);
  const r = await fetch(url, { headers });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(r.status === 401 ? 'Clé TMDB refusée' : `TMDB a répondu ${r.status}`);
  return r.json();
}

const img = (p, w = 'w500') => (p ? `https://image.tmdb.org/t/p/${w}${p}` : '');
const common = (d) => ({
  tmdbId: d.id, poster: img(d.poster_path), backdrop: img(d.backdrop_path, 'w1280'),
  overview: d.overview, tagline: d.tagline, rating: d.vote_average,
  genres: d.genres.map((g) => g.name).join(', '),
});

const people = (list, max) => list.slice(0, max).map((p) => ({
  id: p.id, name: p.name, photo: img(p.profile_path, 'w185'), role: p.character || p.roles?.[0]?.character || '',
}));

async function movieInfo(key, { title, year }, forced) {
  const id = forced || (await tmdb(key, '/search/movie', { query: title, year })).results[0]?.id;
  if (!id) return {};
  const d = await tmdb(key, `/movie/${id}`, { append_to_response: 'credits,release_dates' });
  if (!d) return {};
  const fr = d.release_dates.results.find((r) => r.iso_3166_1 === 'FR');
  const names = (list) => [...new Set(list.map((p) => p.name))].join(', ');
  return {
    ...common(d), title: d.title, original: d.original_title, collection: d.belongs_to_collection?.name, year: d.release_date?.slice(0, 4), runtime: d.runtime,
    cert: fr?.release_dates.find((r) => r.certification)?.certification,
    director: names(d.credits.crew.filter((p) => p.job === 'Director')),
    writers: names(d.credits.crew.filter((p) => p.department === 'Writing')),
    cast: people(d.credits.cast, 40),
  };
}

async function fillMeta(key, meta, { movies, shows }, matches) {
  for (const m of movies) if (meta[m.key]?.v !== 3) meta[m.key] = { ...await movieInfo(key, m, matches[m.key]), v: 3 };
  for (const s of shows) {
    if (meta[s.key]?.v !== 3) {
      const id = matches[s.key] || (await tmdb(key, '/search/tv', { query: s.title, first_air_date_year: s.year })).results[0]?.id;
      const d = id && await tmdb(key, `/tv/${id}`, { append_to_response: 'aggregate_credits' });
      meta[s.key] = d ? { ...common(d), title: d.name, original: d.original_name, year: d.first_air_date?.slice(0, 4), seasons: {}, cast: people(d.aggregate_credits.cast, 60), v: 3 } : { v: 3 };
    }
    const info = meta[s.key];
    if (!info.tmdbId) continue;
    for (const n of new Set(s.episodes.map((e) => e.season))) {
      if (info.seasons[n]) continue;
      const d = await tmdb(key, `/tv/${info.tmdbId}/season/${n}`);
      info.seasons[n] = Object.fromEntries((d?.episodes || []).map((e) => [e.episode_number,
        { title: e.name, overview: e.overview, still: img(e.still_path), runtime: e.runtime }]));
    }
  }
}

// Accepte un titre, un lien ou identifiant IMDb, un lien ou numéro TMDB
async function lookup(key, kind, text) {
  const input = text.trim();
  const imdb = /tt\d{6,}/.exec(input)?.[0];
  const link = /themoviedb\.org\/(movie|tv)\/(\d+)/.exec(input);
  let found = [];
  if (imdb) {
    found = (await tmdb(key, `/find/${imdb}`, { external_source: 'imdb_id' }))?.[`${kind}_results`] || [];
  } else if (link) {
    if (link[1] === kind) found = [await tmdb(key, `/${kind}/${link[2]}`)];
  } else {
    const { title, year } = parseTitle(input);
    const byId = /^\d+$/.test(input) ? await tmdb(key, `/${kind}/${input}`) : null;
    const extra = kind === 'movie' ? { year } : { first_air_date_year: year };
    found = [byId, ...(await tmdb(key, `/search/${kind}`, { query: title, ...extra })).results];
  }
  return found.filter(Boolean).slice(0, 12).map((d) => ({
    id: d.id, title: d.title || d.name, year: (d.release_date || d.first_air_date || '').slice(0, 4),
    poster: img(d.poster_path, 'w185'), overview: d.overview,
  }));
}

module.exports = { scan, fillMeta, lookup };
