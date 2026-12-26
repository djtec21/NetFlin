import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, Captions, Languages, ListVideo, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { plan, preferredTrack, preferredSub } from './media.js';

const IMAGE_SUBS = ['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle'];
const seconds = (t) => t.split(':').reduce((sum, part) => sum * 60 + Number(part.replace(',', '.')), 0);
const parseVtt = (text) => text.split(/\r?\n\r?\n/).flatMap((block) => {
  const lines = block.split(/\r?\n/);
  const i = lines.findIndex((l) => l.includes('-->'));
  if (i < 0) return [];
  const [a, b] = lines[i].split('-->').map((t) => t.trim().split(' ')[0]);
  return [[seconds(a), seconds(b), lines.slice(i + 1).join('\n')]];
});
const LANGS = { fr: 'Français', vf: 'Français', vostfr: 'Français', en: 'Anglais', fre: 'Français', fra: 'Français', eng: 'Anglais', spa: 'Espagnol', ger: 'Allemand', deu: 'Allemand', ita: 'Italien', jpn: 'Japonais' };
const clock = (s) => new Date((s || 0) * 1000).toISOString().slice(11, 19).replace(/^00:/, '');

function Icon({ label, icon: Glyph, size = 24, className = '', ...props }) {
  return <button className={`icon ${className}`} aria-label={label} title={label} {...props}><Glyph size={size} /></button>;
}

export default function Player({ video, start, onClose, hasNext, onNext, list, onPick }) {
  const [panel, setPanel] = useState(false);
  const resume = start && start.position / start.duration < 0.95 ? start.position : 0;
  const [info, setInfo] = useState(null);
  const [source, setSource] = useState({ track: 0, from: resume, n: 0 });
  const [time, setTime] = useState(resume);
  const [drag, setDrag] = useState(null);
  const [paused, setPaused] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [error, setError] = useState(false);
  const [force, setForce] = useState(false);
  const [idle, setIdle] = useState(false);
  const [menu, setMenu] = useState(false);
  const [sub, setSub] = useState(null);
  const [cues, setCues] = useState([]);
  const [base, setBase] = useState(resume);
  const textTrack = useRef(null);
  const [volume, setVolume] = useState(() => Number(localStorage.getItem('volume') ?? 1));
  const [full, setFull] = useState(!!document.fullscreenElement);
  const ref = useRef(null);
  const timer = useRef(null);
  const last = useRef(resume);

  const { track, from, n } = source;
  const burned = !!sub && IMAGE_SUBS.includes(sub.codec);
  const need = info ? plan(info, track, force || burned) : {};
  const converted = !!need.converted;
  const mode = need.video ? 'x264' : info?.video?.codec === 'hevc' ? 'hvc1' : '';
  const now = () => (converted ? base : 0) + (ref.current?.currentTime || 0);
  const total = () => info?.duration || ref.current?.duration || 0;
  const reload = (next) => setSource({ track, from: now(), n: n + 1, ...next });
  const save = () => {
    if (ref.current?.currentTime > 0 && total()) window.api.saveProgress(video.id, now(), total());
  };
  const leaveFull = () => { if (document.fullscreenElement) document.exitFullscreen(); };
  const close = () => { save(); leaveFull(); onClose(); };
  const toggle = () => (ref.current?.paused ? ref.current.play() : ref.current?.pause());
  const toggleFull = () => (document.fullscreenElement ? leaveFull() : document.documentElement.requestFullscreen());
  const togglePip = () => (document.pictureInPictureElement
    ? document.exitPictureInPicture()
    : ref.current?.requestPictureInPicture())?.catch(() => {});
  const seek = (t) => {
    const to = Math.min(Math.max(t, 0), (total() || Infinity) - 1);
    if (converted) reload({ from: to });
    else if (ref.current) ref.current.currentTime = to;
    setTime(to);
  };
  const commit = () => { if (drag !== null) { seek(drag); setDrag(null); } };
  const wake = () => {
    setIdle(false);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIdle(true), 3000);
  };

  useEffect(() => {
    wake();
    window.api.probe(video.id).then((i) => {
      setSource((s) => ({ ...s, track: preferredTrack(i) }));
      setSub(preferredSub(i));
      setInfo(i);
    });
    const onFull = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFull);
    return () => { clearTimeout(timer.current); document.removeEventListener('fullscreenchange', onFull); };
  }, []);

  useEffect(() => {
    if (ref.current) ref.current.volume = volume;
    localStorage.setItem('volume', volume);
  }, [volume, info]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      const actions = {
        ' ': toggle, f: toggleFull, p: togglePip, m: () => setVolume(volume ? 0 : 1),
        ArrowLeft: () => seek(now() - 10), ArrowRight: () => seek(now() + 10),
        Escape: () => { if (!document.fullscreenElement) close(); },
      };
      if (actions[e.key]) { e.preventDefault(); wake(); actions[e.key](); }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', save);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', save);
    };
  });

  useEffect(() => {
    if (!converted) return;
    let alive = true;
    setBase(from);
    window.api.keyframe(video.id, from, info.start).then((t) => { if (alive) setBase(t); });
    return () => { alive = false; };
  }, [converted, from, n]);

  useEffect(() => {
    let alive = true;
    setCues([]);
    if (sub && !burned) window.api.subtitles(video.id, sub).then((text) => { if (alive) setCues(parseVtt(text)); });
    return () => { alive = false; };
  }, [sub]);

  useEffect(() => {
    if (!ref.current) return;
    textTrack.current ||= ref.current.addTextTrack('subtitles');
    const list = textTrack.current;
    list.mode = 'showing';
    [...list.cues].forEach((c) => list.removeCue(c));
    const shift = converted ? base : 0;
    for (const [a, b, text] of cues) {
      if (b <= shift) continue;
      const cue = new VTTCue(Math.max(a - shift, 0), b - shift, text);
      cue.line = -3;
      list.addCue(cue);
    }
  }, [cues, base, converted, info]);

  const chooseSub = (next) => {
    // Les sous-titres en image obligent à relancer la conversion
    if (burned || IMAGE_SUBS.includes(next?.codec)) reload({});
    setSub(next);
    setMenu(false);
  };
  const hidden = idle && !paused && !menu && !panel && !error;
  const shown = drag ?? time;

  return (
    <div className={hidden ? 'player hidden' : 'player'} onMouseMove={wake}>
      {info && (
        <video
          ref={ref}
          src={`media://video/${video.id}${converted ? `?a=${track}&t=${from}&v=${mode}&n=${n}${burned ? `&burn=${sub.index}` : ''}` : ''}`}
          autoPlay
          hidden={error}
          onClick={toggle}
          onDoubleClick={toggleFull}
          onError={() => {
            if (force || !info.video) return setError(true);
            setForce(true);
            reload({ from: time });
          }}
          onWaiting={() => setWaiting(true)}
          onCanPlay={() => setWaiting(false)}
          onPlaying={() => setWaiting(false)}
          onPlay={() => setPaused(false)}
          onPause={() => { setPaused(true); save(); }}
          onLoadedMetadata={(e) => { if (!converted) e.target.currentTime = from; }}
          onTimeUpdate={() => {
            setTime(now());
            if (Math.abs(now() - last.current) > 5) { last.current = now(); save(); }
          }}
          onEnded={() => {
            save();
            if (now() > total() * 0.9) (hasNext ? onNext() : close());
          }}
        />
      )}
      {waiting && !error && <div className="spinner" />}
      {info?.missing && <p className="notice">FFmpeg est absent : lancez « npm rebuild ffmpeg-static ».</p>}
      {error && <p className="notice">Cette vidéo ne peut pas être lue ici. Ouvrez-la dans un autre lecteur.</p>}
      {panel && (
        <aside className="episodes">
          <h2>Épisodes <button onClick={() => setPanel(false)}>Fermer</button></h2>
          {list.map((e, i) => (
            <button key={e.id} aria-current={e.id === video.id} onClick={() => { if (e.id !== video.id) { save(); onPick(i); } }}>
              <img src={e.still || undefined} alt="" /> {e.label}
            </button>
          ))}
        </aside>
      )}
      <div className="hud top">
        <Icon label="Retour" icon={ArrowLeft} size={28} onClick={close} />
        <h2>{video.title}</h2>
      </div>
      <div className="hud bottom">
        <input className="seek" type="range" aria-label="Position" max={total() || 1} step="1" value={shown}
          style={{ '--p': `${(shown / (total() || 1)) * 100}%` }}
          onChange={(e) => setDrag(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} />
        <div className="line">
          <Icon className="main" label={paused ? 'Lecture' : 'Pause'} icon={paused ? Play : Pause} onClick={toggle} />
          <Icon label="Reculer de 10 secondes" icon={RotateCcw} onClick={() => seek(now() - 10)} />
          <Icon label="Avancer de 10 secondes" icon={RotateCw} onClick={() => seek(now() + 10)} />
          {hasNext && <Icon label="Épisode suivant" icon={SkipForward} onClick={() => { save(); onNext(); }} />}
          <Icon label="Couper le son" icon={volume ? Volume2 : VolumeX} onClick={() => setVolume(volume ? 0 : 1)} />
          <input className="volume" type="range" aria-label="Volume" max="1" step="0.05" value={volume}
            onChange={(e) => setVolume(Number(e.target.value))} />
          <span>{clock(shown)} / {clock(total())}</span>
          <span className="spacer" />
          {list.length > 1 && <Icon label="Épisodes" icon={ListVideo} aria-expanded={panel} onClick={() => setPanel(!panel)} />}
          {info?.subtitles?.length > 0 && (
            <div className="menu">
              <Icon label="Sous-titres" icon={Captions} aria-expanded={menu === 'subs'} onClick={() => setMenu(menu === 'subs' ? false : 'subs')} />
              {menu === 'subs' && (
                <ul>
                  <li><button aria-pressed={!sub} onClick={() => chooseSub(null)}>Désactivés</button></li>
                  {info.subtitles.map((s, i) => (
                    <li key={i}>
                      <button aria-pressed={s === sub} onClick={() => chooseSub(s)}>
                        {LANGS[s.lang] || s.lang || `Piste ${i + 1}`}
                        {s.forced && ' (forcés)'}{s.name && ' (fichier)'}{IMAGE_SUBS.includes(s.codec) && ' (image)'}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {info?.audio.length > 1 && (
            <div className="menu">
              <Icon label="Langue audio" icon={Languages} aria-expanded={menu === 'audio'} onClick={() => setMenu(menu === 'audio' ? false : 'audio')} />
              {menu === 'audio' && (
                <ul>
                  {info.audio.map((a, i) => (
                    <li key={i}>
                      <button aria-pressed={i === track} onClick={() => { reload({ track: i }); setMenu(false); }}>
                        {LANGS[a.lang] || a.lang || `Piste ${i + 1}`} ({a.codec.toUpperCase()})
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <Icon label="Ouvrir dans un autre lecteur" icon={ExternalLink}
            onClick={() => { ref.current?.pause(); window.api.openExternal(video.id); }} />
          <Icon label="Image dans l’image" icon={PictureInPicture2} onClick={togglePip} />
          <Icon label="Plein écran" icon={full ? Minimize : Maximize} onClick={toggleFull} />
        </div>
      </div>
    </div>
  );
}
