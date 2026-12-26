import { Fragment, useEffect, useState } from 'react';
import { plan, prefs, preferredTrack } from './media.js';
import Player from './Player.jsx';
import Logo from './Logo.jsx';
import UpdateBanner from './UpdateBanner.jsx';
import { Play, Search, Settings as Cog, Check, Info, Pencil, Star, ThumbsDown, ThumbsUp, X, Trash2, Plus, Film, Tv, FolderOpen, Image as Picture } from 'lucide-react';

const ratio = (p) => (p?.duration ? p.position / p.duration : 0);
const seen = (p) => ratio(p) >= 0.95;
const name = (x) => x.meta.title || x.title;
const year = (x) => x.meta.year || x.year;
const epName = (s, e) => s.meta.seasons?.[e.season]?.[e.episode]?.title || e.title;
const epLabel = (s, e) => `S${e.season}:E${e.episode} - ${epName(s, e)}`;
const length = (min) => (min ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : '');

// Ignore les accents, la casse et la ponctuation
const plain = (text) => String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function Card({ title, sub, image, progress, badge, wide, onClick }) {
  return (
    <button className={wide ? 'card wide' : 'card'} onClick={onClick}>
      <span className="art" style={image ? { backgroundImage: `url("${image}")` } : undefined}>
        {!image && <strong>{title}</strong>}
        {badge ? <em>{badge}</em> : null}
        {progress > 0 && <progress value={progress} max="1" />}
      </span>
      {title}<small>{sub}</small>
    </button>
  );
}

export default function App() {
  const [lib, setLib] = useState(null);
  const [view, setView] = useState({ page: 'home' });
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [editing, setEditing] = useState(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  const [playing, setPlaying] = useState(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setLib(await window.api.getLibrary(false));
    setBusy(true);
    setLib(await window.api.getLibrary(true));
    setBusy(false);
  }
  useEffect(() => { refresh(); }, []);
  if (!lib) return <p className="note">Analyse de vos dossiers…</p>;
  Object.assign(prefs, lib.prefs);

  const go = (page, key, episode) => {
    window.scrollTo(0, 0);
    setHistory(page === 'home' ? [] : [...history, { view, query }]);
    setQuery('');
    setView({ page, key, episode });
  };
  const back = () => {
    const previous = history.at(-1);
    setHistory(history.slice(0, -1));
    setView(previous.view);
    setQuery(previous.query);
    window.scrollTo(0, 0);
  };
  const play = (list, i = 0) => setPlaying({ list, i });
  const episodes = (s) => s.episodes.map((e) => ({
    id: e.id, title: `${name(s)}, ${epLabel(s, e)}`, label: epLabel(s, e),
    still: s.meta.seasons?.[e.season]?.[e.episode]?.still,
  }));
  const playShow = (key, id) => {
    const s = lib.shows.find((x) => x.key === key);
    const i = s.episodes.findIndex((e) => (id ? e.id === id : !seen(lib.progress[e.id])));
    play(episodes(s), Math.max(i, 0));
  };

  if (playing) {
    const video = playing.list[playing.i];
    const close = () => { setPlaying(null); window.api.getLibrary(false).then(setLib); };
    return (
      <Player key={video.id} video={video} start={lib.progress[video.id]} onClose={close}
        list={playing.list} onPick={(i) => play(playing.list, i)}
        hasNext={playing.i + 1 < playing.list.length} onNext={() => play(playing.list, playing.i + 1)} />
    );
  }

  const update = () => window.api.getLibrary(false).then(setLib);
  const onSeen = (ids, value) => window.api.setSeen(ids, value).then(update);
  const actions = (item, kind, ids) => (
    <Actions ids={ids} progress={lib.progress} opinion={lib.opinions[item.key]} onSeen={onSeen}
      onOpinion={(o) => window.api.setOpinion(item.key, o).then(update)} onEdit={() => setEditing({ item, kind })} />
  );
  const subline = (x) => {
    const { stars, like } = lib.opinions[x.key] || {};
    return [year(x), stars && `★ ${stars}/5`, like === 1 && '👍', like === -1 && '👎'].filter(Boolean).join(' · ');
  };

  const movieCard = (m) => (
    <Card key={m.id} title={name(m)} sub={subline(m)} image={m.meta.poster}
      progress={seen(lib.progress[m.id]) ? 0 : ratio(lib.progress[m.id])} badge={seen(lib.progress[m.id]) ? '✓' : null} onClick={() => go('movie', m.id)} />
  );
  const showCard = (s) => (
    <Card key={s.key} title={name(s)} sub={subline(s)} image={s.meta.poster}
      badge={s.episodes.filter((e) => !seen(lib.progress[e.id])).length} onClick={() => go('show', s.key)} />
  );

  const resume = [
    ...lib.movies.map((m) => ({ id: m.id, title: name(m), sub: year(m), image: m.meta.backdrop, target: ['movie', m.id] })),
    ...lib.shows.flatMap((s) => s.episodes.map((e) => ({
      id: e.id, title: name(s), sub: epLabel(s, e), target: ['show', s.key, e.id],
      image: s.meta.seasons?.[e.season]?.[e.episode]?.still || s.meta.backdrop,
    }))),
  ]
    .filter((v) => { const r = ratio(lib.progress[v.id]); return r > 0.02 && r < 0.95 && !lib.progress[v.id].hidden; })
    .sort((a, b) => lib.progress[b.id].at - lib.progress[a.id].at);

  const inCategory = (id) => [...lib.movies, ...lib.shows].filter((x) => x.category === id);
  const match = (x) => [name(x), x.title, x.meta.original, x.meta.collection, x.meta.genres,
    ...(Array.isArray(x.meta.cast) ? x.meta.cast.map((p) => p.name) : [])]
    .some((text) => plain(text).includes(plain(query)));
  const all = [...lib.movies, ...lib.shows];
  const addedAt = (x) => (x.episodes ? Math.max(...x.episodes.map((e) => e.added)) : x.added);
  const latest = [...all].sort((a, b) => addedAt(b) - addedAt(a)).slice(0, 20);
  const card = (x) => (x.episodes ? showCard(x) : movieCard(x));
  const open = (x) => (x.episodes ? go('show', x.key) : go('movie', x.id));
  const playItem = (x) => (x.episodes ? playShow(x.key) : play([{ id: x.id, title: name(x) }]));
  const related = (item) => {
    const genres = (x) => (x.meta.genres ? x.meta.genres.split(', ') : []);
    const actors = (x) => (Array.isArray(x.meta.cast) ? x.meta.cast.map((p) => p.id) : []);
    const rank = (values) => {
      const mine = new Set(values(item));
      return all.filter((x) => x.key !== item.key)
        .map((x) => [x, values(x).filter((v) => mine.has(v)).length])
        .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([x]) => x);
    };
    return (
      <>
        <Row title="Dans le même genre" items={rank(genres)} card={card} />
        <Row title="Avec les mêmes acteurs" items={rank(actors)} card={card} />
      </>
    );
  };
  const movie = view.page === 'movie' && lib.movies.find((m) => m.id === view.key);
  const show = view.page === 'show' && lib.shows.find((s) => s.key === view.key);

  let content;
  if (view.page === 'search') content = (
    <>
      <input className="searchbox" type="search" autoFocus placeholder="Titre, acteur, genre…" value={query} onChange={(e) => setQuery(e.target.value)} />
      {query.trim() && !all.some(match) && <p className="note">Aucun résultat.</p>}
      <div className="grid">{(query.trim() ? all.filter(match).sort((a, b) => String(year(a)).localeCompare(String(year(b)))) : latest).map(card)}</div>
    </>
  );
  else if (view.page === 'settings') content = <Settings lib={lib} refresh={refresh} />;
  else if (view.page === 'category') {
    const list = inCategory(view.key);
    content = (
      <>
        <h2>{lib.categories.find((c) => c.id === view.key)?.name} ({list.length})</h2>
        <div className="grid">{list.map((x) => (x.episodes ? showCard(x) : movieCard(x)))}</div>
      </>
    );
  }
  else if (view.page === 'actor') {
    const has = (x) => Array.isArray(x.meta.cast) && x.meta.cast.some((p) => p.id === view.key.id);
    content = <><h2>Avec {view.key.name}</h2><div className="grid">{lib.movies.filter(has).map(movieCard)}{lib.shows.filter(has).map(showCard)}</div></>;
  }
  else if (movie) content = <><Movie movie={movie} actions={actions(movie, 'movie', [movie.id])} onActor={(p) => go('actor', p)} onPlay={() => play([{ id: movie.id, title: name(movie) }])} />{related(movie)}</>;
  else if (show) content = <><Show key={show.key} show={show} episode={view.episode} actions={actions(show, 'tv', show.episodes.map((e) => e.id))} onSeen={onSeen} onActor={(p) => go('actor', p)} progress={lib.progress} onPlay={(i) => play(episodes(show), i)} />{related(show)}</>;
  else content = (
    <>
      {latest.length > 0
        ? <Hero items={latest.slice(0, 5)} onPlay={playItem} onOpen={open} />
        : <p className="note">Ajoutez vos dossiers depuis les réglages.</p>}
      <Row title="Ajoutés récemment" items={latest} card={card} />
      {resume.length > 0 && <h2>Continuer de regarder</h2>}
      <div className="row">
        {resume.map((v) => (
          <div key={v.id} className="resume">
            <Card wide {...v} progress={ratio(lib.progress[v.id])}
              onClick={() => (v.target[0] === 'show' ? playShow(v.target[1], v.target[2]) : play([v]))} />
            <button className="info" aria-label={`Voir la fiche de ${v.title}`} onClick={() => go(...v.target)}><Info size={20} /></button>
            <button className="remove" aria-label={`Retirer ${v.title} de la liste`} title="Retirer de la liste"
              onClick={() => window.api.hideResume(v.id).then(update)}><X size={20} /></button>
          </div>
        ))}
      </div>
      {lib.categories.map((c) => (
        <Row key={c.id} title={c.name} items={inCategory(c.id)} card={card} onAll={() => go('category', c.id)} />
      ))}
    </>
  );

  return (
    <>
      <UpdateBanner />
      <nav className={scrolled ? 'solid' : undefined}>
        <button className="logo" aria-label="NetFlin, accueil" onClick={() => go('home')}><Logo /></button>
        <div className="folders">
          <button aria-pressed={view.page === 'home'} onClick={() => go('home')}>Accueil</button>
          {lib.categories.map((c) => (
            <button key={c.id} aria-pressed={view.page === 'category' && view.key === c.id} onClick={() => go('category', c.id)}>{c.name}</button>
          ))}
        </div>
        <div className="tools">
          <button aria-label="Rechercher" title="Rechercher" onClick={() => go('search')}><Search /></button>
          <button aria-label="Réglages" title="Réglages" onClick={() => go('settings')}><Cog /></button>
        </div>
      </nav>
      <main className={history.length ? 'has-back' : undefined}>
        {history.length > 0 && <button className="back" onClick={back}>‹ Retour</button>}
        {busy && lib.hasKey && <p className="note">Récupération des fiches…</p>}
        {lib.error && <p className="note">{lib.error}. Vérifiez la clé et la connexion dans les réglages.</p>}
        {content}
        {editing && (
          <Edit {...editing} hasKey={lib.hasKey} onClose={() => setEditing(null)}
            onSaved={() => { setEditing(null); refresh(); }} />
        )}
      </main>
    </>
  );
}

function Detail({ item, facts, children }) {
  const m = item.meta;
  return (
    <div className="detail" style={m.backdrop ? { backgroundImage: `linear-gradient(#141414b0, #141414 75%), url("${m.backdrop}")` } : undefined}>
      {m.poster && <img src={m.poster} alt="" />}
      <div>
        <h1>{name(item)}</h1>
        <p className="facts">{facts.filter(Boolean).map((f) => <span key={f}>{f}</span>)}</p>
        {m.tagline && <p><i>{m.tagline}</i></p>}
        <p>{m.overview || 'Pas de résumé disponible.'}</p>
        {m.genres && <p>Genre : {m.genres}</p>}
        {children}
      </div>
    </div>
  );
}

function FileInfo({ id }) {
  const [info, setInfo] = useState(null);
  useEffect(() => { window.api.probe(id).then(setInfo); }, [id]);
  if (!info) return <p className="note">Analyse du fichier…</p>;
  if (info.missing || !info.video) return <p className="note">Impossible d’analyser ce fichier.</p>;
  const { video: v } = info;
  const quality = v.width >= 3800 ? '4K' : v.width >= 1900 ? '1080p' : v.width >= 1260 ? '720p' : `${v.height}p`;
  const need = plan(info, preferredTrack(info));
  const converted = [need.video && 'de l’image', need.audio && 'du son', !need.video && !need.audio && need.converted && 'du conteneur'].filter(Boolean).join(' et ');
  const list = (items) => items.filter(Boolean).join(', ');
  const rows = [
    ['Fichier', list([info.container.toUpperCase(), `${(info.size / 1e9).toFixed(2)} Go`, info.bitrate && `${info.bitrate} kb/s`])],
    ['Vidéo', list([`${quality} ${v.codec.toUpperCase()}${v.tenBit ? ' 10 bits' : ''}`, `${v.width}×${v.height}`, v.fps && `${v.fps} images/s`])],
    ...info.audio.map((a, i) => [`Audio ${i + 1}`, list([a.lang, a.codec.toUpperCase(), a.channels])]),
    ['Sous-titres', info.subtitles.map((s) => `${s.lang} ${s.codec.toUpperCase()}`.trim()).join(', ') || 'Aucun dans le fichier'],
    ['Lecture', converted ? `Conversion ${converted}` : 'Directe'],
  ];
  return <dl className="tech">{rows.map(([k, val]) => <Fragment key={k}><dt>{k}</dt><dd>{val}</dd></Fragment>)}</dl>;
}

function FileToggle({ id }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Infos du fichier</summary>
      {open && <FileInfo id={id} />}
    </details>
  );
}

function Actions({ ids, progress, opinion = {}, onSeen, onOpinion, onEdit }) {
  const watched = ids.every((id) => seen(progress[id]));
  const { stars = 0, like = 0 } = opinion;
  return (
    <div className="actions">
      <button aria-pressed={watched} onClick={() => onSeen(ids, !watched)}>
        <Check size={18} /> {watched ? 'Marquer comme non vu' : 'Marquer comme vu'}
      </button>
      <span className="stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} aria-label={`Noter ${n} sur 5`} onClick={() => onOpinion({ stars: n === stars ? 0 : n })}>
            <Star size={22} fill={n <= stars ? 'currentColor' : 'none'} />
          </button>
        ))}
      </span>
      <button aria-label="J’aime" aria-pressed={like === 1} onClick={() => onOpinion({ like: like === 1 ? 0 : 1 })}><ThumbsUp size={18} /></button>
      <button aria-label="Je n’aime pas" aria-pressed={like === -1} onClick={() => onOpinion({ like: like === -1 ? 0 : -1 })}><ThumbsDown size={18} /></button>
      <button onClick={onEdit}><Pencil size={18} /> Modifier la fiche</button>
    </div>
  );
}

function Edit({ item, kind, hasKey, onClose, onSaved }) {
  const [text, setText] = useState(name(item));
  const [answer, setAnswer] = useState(null);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    setAnswer(await window.api.searchMatch(kind, text));
    setBusy(false);
  };
  const choose = (id) => window.api.setMatch(item.key, id).then(onSaved);
  return (
    <div className="modal">
      <div className="panel" role="dialog" aria-label="Modifier la fiche">
        <h2>Modifier la fiche</h2>
        {!hasKey && <p>Ajoutez d’abord une clé TMDB dans les réglages.</p>}
        <p>Titre, lien ou identifiant IMDb (tt…), ou lien ou numéro TMDB.</p>
        <p>
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && hasKey && search()} />{' '}
          <button disabled={!hasKey || !text.trim() || busy} onClick={search}>{busy ? 'Recherche…' : 'Chercher'}</button>{' '}
          <button onClick={onClose}>Annuler</button>
        </p>
        <button className="link" onClick={() => choose(null)}>Revenir à la détection automatique</button>
        {answer?.error && <p>{answer.error}</p>}
        {answer?.results?.length === 0 && <p>Aucun résultat. Essayez le titre original ou un lien IMDb.</p>}
        {answer?.results?.map((r) => (
          <button key={r.id} className="result" onClick={() => choose(r.id)}>
            <img src={r.poster || undefined} alt="" />
            <span><b>{r.title}</b> {r.year}<small>{r.overview?.slice(0, 180)}</small></span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Cast({ list, onActor }) {
  if (!Array.isArray(list) || !list.length) return null;
  return (
    <>
      <h2>Acteurs</h2>
      <div className="row cast">
        {list.map((p) => <Card key={p.id} title={p.name} sub={p.role} image={p.photo} onClick={() => onActor(p)} />)}
      </div>
    </>
  );
}

function Movie({ movie, actions, onPlay, onActor }) {
  const m = movie.meta;
  return (
    <Detail item={movie} facts={[year(movie), length(m.runtime), m.cert && `FR-${m.cert}`, m.rating && `★ ${m.rating.toFixed(1)}`]}>
      {m.director && <p>Réalisation : {m.director}</p>}
      {m.writers && <p>Scénario : {m.writers}</p>}
      <button className="primary" onClick={onPlay}>Lire le film</button>
      {actions}
      <FileInfo key={movie.id} id={movie.id} />
      <Cast list={m.cast} onActor={onActor} />
    </Detail>
  );
}

function Show({ show, episode, actions, onSeen, progress, onPlay, onActor }) {
  const seasons = [...new Set(show.episodes.map((e) => e.season))];
  const opened = show.episodes.findIndex((e) => e.id === episode);
  const next = opened >= 0 ? opened : Math.max(0, show.episodes.findIndex((e) => !seen(progress[e.id])));
  const current = show.episodes[next];
  const summary = show.meta.seasons?.[current.season]?.[current.episode]?.overview;
  const [openId, setOpenId] = useState(null);
  const [season, setSeason] = useState(show.episodes[next].season);
  return (
    <Detail item={show} facts={[year(show), show.meta.rating && `★ ${show.meta.rating.toFixed(1)}`]}>
      <button className="primary" onClick={() => onPlay(next)}>Lire {epLabel(show, current)}</button>
      {actions}
      {summary && <p>{summary}</p>}
      <FileToggle key={current.id} id={current.id} />
      <p className="tabs">
        {seasons.map((n) => (
          <button key={n} aria-pressed={n === season} onClick={() => setSeason(n)}>{n ? `Saison ${n}` : 'Spéciaux'}</button>
        ))}
        {(() => {
          const ids = show.episodes.filter((e) => e.season === season).map((e) => e.id);
          const done = ids.every((id) => seen(progress[id]));
          return (
            <button className="season-seen" aria-pressed={done} title={done ? 'Marquer la saison comme non vue' : undefined}
              onClick={() => onSeen(ids, !done)}>
              <Check size={18} /> {done ? 'Saison vue' : 'Marquer la saison comme vue'}
            </button>
          );
        })()}
      </p>
      {show.episodes.map((e, i) => {
        if (e.season !== season) return null;
        const info = show.meta.seasons?.[e.season]?.[e.episode] || {};
        return (
          <div key={e.id} className="ep">
          <button className="episode" onClick={() => onPlay(i)}>
            <span className="art" style={info.still ? { backgroundImage: `url("${info.still}")` } : undefined}>
              {ratio(progress[e.id]) > 0 && <progress value={ratio(progress[e.id])} max="1" />}
            </span>
            <span>
              <b>{e.episode}. {epName(show, e)}</b>
              <small>{length(info.runtime)}</small>
              <small>{info.overview}</small>
            </span>
          </button>
          <span className="ep-tools">
            <button className="round" aria-pressed={seen(progress[e.id])} onClick={() => onSeen([e.id], !seen(progress[e.id]))}
              title={seen(progress[e.id]) ? 'Marquer comme non vu' : 'Marquer comme vu'} aria-label="Épisode vu">
              <Check size={20} />
            </button>
            <button className="round" aria-expanded={openId === e.id} title="Infos du fichier" aria-label="Infos du fichier"
              onClick={() => setOpenId(openId === e.id ? null : e.id)}>
              <Info size={20} />
            </button>
          </span>
          {openId === e.id && <div className="ep-info"><FileInfo id={e.id} /></div>}
          </div>
        );
      })}
      <Cast list={show.meta.cast} onActor={onActor} />
    </Detail>
  );
}

const LANGUAGES = [['fr', 'Français'], ['en', 'Anglais'], ['es', 'Espagnol'], ['de', 'Allemand'], ['it', 'Italien'], ['ja', 'Japonais']];
const SECTIONS = [['libraries', 'Bibliothèques', FolderOpen], ['playback', 'Lecture', Play], ['tmdb', 'Fiches et affiches', Picture]];
const SUB_MODES = [
  ['off', 'Désactivés', 'Aucun sous-titre au démarrage.'],
  ['forced', 'Forcés seulement', 'Uniquement les passages en langue étrangère.'],
  ['always', 'Toujours', 'Affiche les sous-titres complets quand ils existent.'],
];

function Settings({ lib, refresh }) {
  const [section, setSection] = useState('libraries');
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [type, setType] = useState('films');
  const change = (value) => window.api.setPrefs(value).then(refresh);
  const count = (id) => [...lib.movies, ...lib.shows].filter((x) => x.category === id).length;
  const options = LANGUAGES.map(([code, text]) => <option key={code} value={code}>{text}</option>);

  return (
    <div className="settings">
      <aside className="side">
        <h1>Réglages</h1>
        {SECTIONS.map(([id, text, Glyph]) => (
          <button key={id} aria-pressed={section === id} onClick={() => setSection(id)}><Glyph size={18} /> {text}</button>
        ))}
        <button onClick={() => window.api.openAbout()}><Info size={18} /> À propos</button>
      </aside>

      {section === 'libraries' && (
        <div className="cards">
          {lib.categories.map((c) => (
            <section key={c.id} className="box">
              <h3>{c.type === 'films' ? <Film /> : <Tv />} {c.name}</h3>
              <small>{count(c.id)} titre(s)</small>
              {(lib.roots[c.id] || []).map((f) => (
                <div key={f} className="folder">
                  <span>{f}</span>
                  <button className="round" aria-label={`Retirer ${f}`} title="Retirer le dossier"
                    onClick={() => window.api.removeFolder(c.id, f).then(refresh)}><X size={14} /></button>
                </div>
              ))}
              <button className="ghost" onClick={() => window.api.addFolder(c.id).then(refresh)}><Plus size={18} /> Ajouter un dossier</button>
              {c.id !== 'films' && c.id !== 'series' && (
                <button className="link" onClick={() => window.api.removeCategory(c.id).then(refresh)}><Trash2 size={14} /> Supprimer la catégorie</button>
              )}
            </section>
          ))}
          <section className="box new">
            <h3><Plus /> Nouvelle catégorie</h3>
            <input placeholder="Mangas, Spectacles…" value={label} onChange={(e) => setLabel(e.target.value)} />
            <select aria-label="Type de contenu" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="films">Vidéos uniques</option>
              <option value="series">Saisons et épisodes</option>
            </select>
            <button className="primary" disabled={!label.trim()}
              onClick={() => window.api.addCategory(label, type).then(() => { setLabel(''); refresh(); })}>Créer</button>
          </section>
        </div>
      )}

      {section === 'playback' && (
        <div>
          <section className="box">
            <h3>Audio</h3>
            <label>Langue préférée
              <select value={lib.prefs.audio} onChange={(e) => change({ audio: e.target.value })}>
                <option value="">Piste par défaut du fichier</option>
                {options}
              </select>
            </label>
          </section>
          <section className="box">
            <h3>Sous-titres</h3>
            <label>Langue préférée
              <select value={lib.prefs.subLang} onChange={(e) => change({ subLang: e.target.value })}>{options}</select>
            </label>
            {SUB_MODES.map(([mode, text, help]) => (
              <button key={mode} className="choice" aria-pressed={lib.prefs.subMode === mode} onClick={() => change({ subMode: mode })}>
                <b>{text}</b><small>{help}</small>
              </button>
            ))}
          </section>
        </div>
      )}

      {section === 'tmdb' && (
        <div>
          <section className="box">
            <h3>Clé d’API TMDB</h3>
            <p>{lib.hasKey ? '✅ Une clé est enregistrée.' : 'Aucune clé : les affiches et résumés ne sont pas téléchargés.'}</p>
            <input type="password" placeholder={lib.hasKey ? 'Remplacer la clé' : 'Collez votre clé'} value={key} onChange={(e) => setKey(e.target.value)} />
            <button className="primary" disabled={!key} onClick={() => window.api.saveKey(key).then(() => { setKey(''); refresh(); })}>Enregistrer</button>
            <small>This product uses the TMDB API but is not endorsed or certified by TMDB.</small>
          </section>
        </div>
      )}
    </div>
  );
}

function Row({ title, items, card, onAll }) {
  if (!items.length) return null;
  return (
    <section>
      <h2 className="rowhead">{title} {onAll && <button className="link" onClick={onAll}>Tout voir ›</button>}</h2>
      <div className="row">{items.map(card)}</div>
    </section>
  );
}

function Hero({ items, onPlay, onOpen }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 8000);
    return () => clearInterval(t);
  }, []);
  const x = items[i % items.length];
  return (
    <header className="hero" style={x.meta.backdrop ? { backgroundImage: `url("${x.meta.backdrop}")` } : undefined}>
      <h1>{name(x)}</h1>
      <p>{x.meta.overview}</p>
      <div className="line">
        <button className="primary" onClick={() => onPlay(x)}><Play size={18} fill="currentColor" /> Lecture</button>
        <button onClick={() => onOpen(x)}><Info size={18} /> Plus d’infos</button>
        <span className="spacer" />
        {items.map((item, n) => (
          <button key={n} className="dot" aria-label={name(item)} aria-current={n === i % items.length} onClick={() => setI(n)} />
        ))}
      </div>
    </header>
  );
}
