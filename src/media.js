const AUDIO = ['aac', 'mp3', 'opus', 'vorbis', 'flac'];
const VIDEO = ['h264', 'hevc', 'vp8', 'vp9', 'av1'];
const CONTAINERS = ['mp4', 'm4v', 'mkv', 'mov', 'webm'];

// Préférences de l'utilisateur, mises à jour par App
export const prefs = { audio: 'fr', subLang: 'fr', subMode: 'forced' };
const CODES = { fr: /^(fr|vf|vostfr)/, en: /^en/, es: /^(es|spa)/, de: /^(de|ger)/, it: /^it/, ja: /^(ja|jpn)/ };

export const preferredTrack = (info) => Math.max(info.audio.findIndex((a) => CODES[prefs.audio]?.test(a.lang)), 0);

export function preferredSub(info) {
  if (prefs.subMode === 'off') return null;
  const list = (info.subtitles || []).filter((s) => CODES[prefs.subLang]?.test(s.lang));
  if (prefs.subMode === 'forced') return list.find((s) => s.forced) || null;
  return list.find((s) => !s.forced) || list[0] || null;
}

// Indique ce qu’il faut convertir pour lire le fichier
export function plan(info, track = 0, force = false) {
  const v = info.video;
  const video = !!v && (force || !VIDEO.includes(v.codec) || (v.codec === 'h264' && v.tenBit));
  const audio = info.audio.length > 0 && (track > 0 || !AUDIO.includes(info.audio[track].codec));
  const container = !!v && !CONTAINERS.includes(info.container);
  return { video, audio, converted: video || audio || container };
}
