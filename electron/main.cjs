const { app, BrowserWindow, ipcMain, dialog, protocol, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { setupAbout } = require('./about.cjs');
const { setupUpdater } = require('./updater.cjs');
const { scan, fillMeta, lookup } = require('./library.cjs');
const { Readable } = require('stream');
const { spawn, execFile } = require('child_process');
const ffmpeg = require('ffmpeg-static').replace('app.asar', 'app.asar.unpacked');
let running; // conversion audio en cours

const TYPES = { '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo', '.mpg': 'video/mpeg', '.mpeg': 'video/mpeg', '.wmv': 'video/x-ms-wmv', '.ts': 'video/mp2t', '.flv': 'video/x-flv' };
const files = new Map(); // id -> chemin : seuls ces fichiers sont lisibles par l'interface
let store = { roots: { films: [], series: [] }, progress: {}, meta: {}, tmdbKey: '', matches: {}, opinions: {}, categories: [],
  prefs: { audio: 'fr', subLang: 'fr', subMode: 'forced' } };
const categories = () => [
  { id: 'films', name: 'Films', type: 'films' },
  { id: 'series', name: 'Séries', type: 'series' },
  ...store.categories,
];
let storePath;

protocol.registerSchemesAsPrivileged([
  { scheme: 'media', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } },
]);

const save = () => fs.writeFileSync(storePath, JSON.stringify(store));

async function library(fetchInfo) {
  const data = await scan(store.roots, categories(), files, TYPES);
  let error = '';
  if (fetchInfo && store.tmdbKey) {
    try { await fillMeta(store.tmdbKey, store.meta, data, store.matches); } catch (e) { error = e.message; }
    save();
  }
  const attach = (x) => ({ ...x, meta: store.meta[x.key] || {} });
  return {
    movies: data.movies.map(attach), shows: data.shows.map(attach),
    roots: store.roots, categories: categories(), progress: store.progress, opinions: store.opinions, prefs: store.prefs, hasKey: !!store.tmdbKey, error,
  };
}

// Convertit à la volée ce que l'application ne sait pas lire
function convert(file, query) {
  const mode = query.get('v');
  const burn = query.get('burn'); // sous-titres en image, incrustés dans la vidéo
  const filters = 'yadif=deint=interlaced,scale=trunc(iw/2)*2:trunc(ih/2)*2';
  const picture = burn === null ? ['-map', '0:V:0'] : ['-filter_complex', `[0:V:0][0:s:${Number(burn)}]overlay,${filters}[v]`, '-map', '[v]'];
  const video = mode === 'x264'
    ? ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', ...(burn === null ? ['-vf', filters] : [])]
    : ['-c:v', 'copy', ...(mode === 'hvc1' ? ['-tag:v', 'hvc1'] : [])];
  running?.kill('SIGKILL');
  running = spawn(ffmpeg, ['-v', 'error', '-noaccurate_seek', '-ss', String(Number(query.get('t')) || 0), '-i', file,
    ...picture, '-map', `0:a:${Number(query.get('a')) || 0}?`, ...video, '-c:a', 'aac', '-ac', '2', '-b:a', '192k',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof', '-f', 'mp4', 'pipe:1'], { stdio: ['ignore', 'pipe', 'ignore'] });
  return new Response(Readable.toWeb(running.stdout), { headers: { 'Content-Type': 'video/mp4' } });
}

function externalSubs(file) {
  const base = path.parse(file).name.toLowerCase();
  let names = [];
  try { names = fs.readdirSync(path.dirname(file)); } catch {}
  return names.filter((n) => /\.(srt|vtt|ass)$/i.test(n) && n.toLowerCase().startsWith(`${base}.`)).map((name) => {
    const tags = name.slice(base.length).toLowerCase().split(/[._ -]+/);
    return {
      name, codec: path.extname(name).slice(1).toLowerCase(), forced: tags.includes('forced'),
      lang: tags.find((t) => /^(fr|fre|fra|vf|vostfr|en|eng|es|spa|de|ger|it|ita)$/.test(t)) || '',
    };
  });
}

// Renvoie les sous-titres texte au format WebVTT
function subtitles(_e, id, sub) {
  const file = files.get(id);
  let input = file, map = `0:s:${Number(sub.index)}`, charset = [];
  if (sub.name) {
    input = path.join(path.dirname(file), path.basename(sub.name));
    map = '0:s:0';
    try { if (fs.readFileSync(input, 'utf8').includes('\uFFFD')) charset = ['-sub_charenc', 'cp1252']; } catch {}
  }
  return new Promise((resolve) => {
    execFile(ffmpeg, ['-v', 'error', ...charset, '-i', input, '-map', map, '-f', 'webvtt', 'pipe:1'],
      { maxBuffer: 30e6 }, (_err, out) => resolve(out || ''));
  });
}

// Instant réel de l'image clé où démarre une conversion, pour caler les sous-titres
function keyframe(_e, id, time, start) {
  return new Promise((resolve) => {
    execFile(ffmpeg, ['-v', 'error', '-noaccurate_seek', '-ss', String(time), '-i', files.get(id), '-map', '0:V:0',
      '-c', 'copy', '-copyts', '-frames:v', '1', '-f', 'framecrc', 'pipe:1'], (_err, out = '') => {
      const tb = /#tb 0: (\d+)\/(\d+)/.exec(out);
      const row = /^0,\s*-?\d+,\s*(-?\d+),/m.exec(out);
      resolve(tb && row ? Math.max((row[1] * tb[1]) / tb[2] - start, 0) : time);
    });
  });
}

function probe(_e, id) {
  const file = files.get(id);
  return new Promise((resolve) => {
    execFile(ffmpeg, ['-hide_banner', '-i', file], (err, _out, log = '') => {
      const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(log);
      const streams = (type) => [...log.matchAll(new RegExp(`Stream #0:\\d+(?:\\[0x\\w+\\])?(?:\\((\\w+)\\))?[^:\\n]*: ${type}: (\\w+)(.*)`, 'g'))]
        .filter((s) => !s[3].includes('attached pic'))
        .map((s) => ({ lang: s[1] || '', codec: s[2], rest: s[3] }));
      const v = streams('Video')[0];
      const res = v && /, (\d{2,})x(\d{2,})/.exec(v.rest);
      let size = 0;
      try { size = fs.statSync(file).size; } catch {}
      resolve({
        missing: err?.code === 'ENOENT',
        duration: d ? d[1] * 3600 + d[2] * 60 + Number(d[3]) : 0,
        container: path.extname(file).slice(1).toLowerCase(),
        size,
        bitrate: Number(/bitrate: (\d+)/.exec(log)?.[1] || 0),
        video: v && {
          codec: v.codec, width: Number(res?.[1] || 0), height: Number(res?.[2] || 0),
          fps: /([\d.]+) fps/.exec(v.rest)?.[1], tenBit: /p1[02](le|be)/.test(v.rest),
        },
        audio: streams('Audio').map((a) => ({ lang: a.lang, codec: a.codec, channels: /Hz, ([^,]+)/.exec(a.rest)?.[1] })),
        start: Number(/start: (-?[\d.]+)/.exec(log)?.[1] || 0),
        subtitles: [
          ...streams('Subtitle').map((t, index) => ({ index, lang: t.lang, codec: t.codec, forced: t.rest.includes('(forced)') })),
          ...externalSubs(file),
        ],
      });
    });
  });
}

// Gère les requêtes partielles (Range), indispensables pour avancer dans une vidéo
async function serve(req) {
  const file = files.get(new URL(req.url).pathname.slice(1));
  if (!file) return new Response(null, { status: 404 });
  const query = new URL(req.url).searchParams;
  if (query.has('a')) return convert(file, query);
  let size;
  try { ({ size } = await fs.promises.stat(file)); } catch { return new Response(null, { status: 404 }); }
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  let start = 0, end = size - 1;
  if (m && m[1]) { start = Number(m[1]); if (m[2]) end = Math.min(Number(m[2]), end); }
  else if (m && m[2]) start = Math.max(size - Number(m[2]), 0);
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  const headers = {
    'Content-Type': TYPES[path.extname(file).toLowerCase()],
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
  };
  if (m) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: m ? 206 : 200, headers });
}

app.setPath('userData', path.join(app.getPath('appData'), 'mediatheque'));

app.whenReady().then(() => {
  setupAbout(() => store.prefs.autoUpdate !== false);
  setupUpdater(() => store.prefs.autoUpdate !== false);
  storePath = path.join(app.getPath('userData'), 'library.json');
  try { store = { ...store, ...JSON.parse(fs.readFileSync(storePath, 'utf8')) }; } catch {}
  protocol.handle('media', serve);

  ipcMain.handle('library:get', (_e, fetchInfo) => library(fetchInfo));
  ipcMain.handle('folder:add', async (_e, kind) => {
    const r = await dialog.showOpenDialog({ properties: ['openDirectory', 'multiSelections'] });
    store.roots[kind] = [...new Set([...(store.roots[kind] || []), ...r.filePaths])];
    save();
  });
  ipcMain.handle('folder:remove', (_e, kind, folder) => {
    store.roots[kind] = store.roots[kind].filter((f) => f !== folder);
    save();
  });
  ipcMain.handle('key:save', (_e, key) => { store.tmdbKey = key.trim(); store.meta = {}; save(); });
  ipcMain.handle('video:probe', probe);
  ipcMain.handle('prefs:set', (_e, change) => { store.prefs = { ...store.prefs, ...change }; save(); });
  // La position est conservée : la vidéo revient dans la liste si on la relance
  ipcMain.handle('resume:hide', (_e, id) => { if (store.progress[id]) store.progress[id].hidden = true; save(); });
  ipcMain.handle('video:subtitles', subtitles);
  ipcMain.handle('video:keyframe', keyframe);
  ipcMain.handle('category:add', (_e, name, type) => {
    store.categories.push({ id: `c${Date.now()}`, name: name.trim(), type });
    save();
  });
  ipcMain.handle('category:remove', (_e, id) => {
    store.categories = store.categories.filter((c) => c.id !== id);
    delete store.roots[id];
    save();
  });
  ipcMain.handle('match:search', async (_e, kind, text) => {
    try { return { results: await lookup(store.tmdbKey, kind, text) }; } catch (e) { return { error: e.message }; }
  });
  ipcMain.handle('match:set', (_e, key, id) => {
    if (id) store.matches[key] = id; else delete store.matches[key];
    delete store.meta[key];
    save();
  });
  ipcMain.handle('seen:set', (_e, ids, value) => {
    for (const id of ids) {
      if (value) store.progress[id] = { position: 1, duration: 1, at: Date.now() };
      else delete store.progress[id];
    }
    save();
  });
  ipcMain.handle('opinion:set', (_e, key, change) => { store.opinions[key] = { ...store.opinions[key], ...change }; save(); });
  ipcMain.handle('progress:save', (_e, id, position, duration) => {
    store.progress[id] = { position, duration, at: Date.now() };
    save();
  });
  ipcMain.handle('video:external', (_e, id) => files.has(id) && shell.openPath(files.get(id)));

  const icon = path.join(__dirname, '../build/icon.png');
  if (!app.isPackaged) app.dock?.setIcon(icon);
  const open = () => {
    const win = new BrowserWindow({
      width: 1200, height: 800, minWidth: 720, minHeight: 500,
      backgroundColor: '#141414', ...(app.isPackaged ? {} : { icon }), autoHideMenuBar: true,
      webPreferences: { preload: path.join(__dirname, 'preload.cjs') },
    });
    if (app.isPackaged) win.loadFile(path.join(__dirname, '../dist/index.html'));
    else win.loadURL('http://127.0.0.1:5173');
  };
  open();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && open());
});

app.on('will-quit', () => running?.kill('SIGKILL'));
app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
