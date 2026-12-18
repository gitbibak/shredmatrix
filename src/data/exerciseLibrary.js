// Public Turkish exercise library (/hareketler): one page per distinct exercise
// in the app's exercise database, with the same form steps, mistakes and
// technique video the app shows during a workout. Synonyms that share the same
// form steps (e.g. "şınav" and "push-up") become one page.
import { EXERCISE_DB } from './exerciseDatabase.js';
import { EXERCISE_VIDEO_BASE, EXERCISE_VIDEO_VERSION, getExerciseVideoId, normalizeExerciseName } from './exerciseVideos.js';

export const LIBRARY_PATH = '/hareketler';

export const LIBRARY_GROUPS = [
  { key: 'gogus', label: 'Göğüs' },
  { key: 'sirt', label: 'Sırt' },
  { key: 'omuz', label: 'Omuz' },
  { key: 'bacak', label: 'Bacak ve kalça' },
  { key: 'kol', label: 'Kol' },
  { key: 'karin', label: 'Karın ve core' },
  { key: 'tum-vucut', label: 'Kardiyo ve tüm vücut' },
];

const GROUP_BY_MUSCLE = {
  'Göğüs': 'gogus', 'Üst Göğüs': 'gogus', 'Alt Göğüs': 'gogus',
  'Sırt': 'sirt', 'Alt Sırt': 'sirt',
  'Omuz': 'omuz', 'Yan Omuz': 'omuz', 'Ön Omuz': 'omuz', 'Arka Omuz': 'omuz', 'Trapez': 'omuz',
  'Quadriceps': 'bacak', 'Hamstring': 'bacak', 'Baldır': 'bacak', 'Kalça': 'bacak', 'Bacak': 'bacak',
  'Biceps': 'kol', 'Triceps': 'kol', 'Ön Kol': 'kol',
  'Core': 'karin', 'Karın': 'karin', 'Yan Karın': 'karin', 'Alt Karın': 'karin', 'Denge': 'karin',
  'Tüm Vücut': 'tum-vucut', 'Kardiyo': 'tum-vucut',
};

// Time-based holds get seconds instead of repetitions in the set guidance.
const HOLD_WORDS = ['plank', 'wall sit', 'hold', 'farmer walk', 'dead hang'];

const TR_ASCII = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

export function slugify(text) {
  return String(text)
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, (ch) => TR_ASCII[ch])
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' ve ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ACRONYMS = { trx: 'TRX', ohp: 'OHP', jm: 'JM', ez: 'EZ' };

// Turkish letters keep their own capitals (ş → Ş); Latin "i" stays "I" so
// English names read "Incline", not "İncline".
function capitalize(word) {
  const lower = word.toLocaleLowerCase('tr');
  if (ACRONYMS[lower]) return ACRONYMS[lower];
  const first = word.charAt(0);
  const upper = 'çğıöşü'.includes(first) ? first.toLocaleUpperCase('tr') : first.toUpperCase();
  return upper + word.slice(1);
}

function titleCase(name) {
  return name.split(' ').map((word) => {
    if (!word) return word;
    if (word.startsWith('(')) return `(${capitalize(word.slice(1))}`;
    return capitalize(word);
  }).join(' ');
}

function displayName(keys) {
  const [first, second] = keys;
  if (!second) return titleCase(first);
  if (second.startsWith(first)) return titleCase(second); // "squat" + "squat (çömelme)"
  return `${titleCase(first)} (${titleCase(second)})`;
}

const DIFFICULTY = { 1: 'başlangıç', 2: 'orta', 3: 'ileri' };

// Different names for the same movement whose entries carry slightly different text.
const SAME_AS = { ohp: 'overhead press', 'omuz press': 'overhead press' };

function buildLibrary() {
  const groups = new Map();
  for (const [key, info] of Object.entries(EXERCISE_DB)) {
    if (!info?.formSteps?.length || key.includes('/') || /routine|drill|foam/.test(key)) continue;
    const group = GROUP_BY_MUSCLE[info.muscles?.[0]];
    if (!group) continue;
    const signature = JSON.stringify((SAME_AS[key] ? EXERCISE_DB[SAME_AS[key]] : info).formSteps);
    if (!groups.has(signature)) groups.set(signature, { keys: [], info, group });
    const entry = groups.get(signature);
    entry.keys.push(key);
    if (!entry.info.mistakes && info.mistakes) entry.info = { ...entry.info, mistakes: info.mistakes };
  }

  const seen = new Set();
  const items = [];
  for (const { keys: rawKeys, info, group } of groups.values()) {
    const keys = [...rawKeys.filter((key) => !SAME_AS[key]), ...rawKeys.filter((key) => SAME_AS[key])];
    // "chin-up" / "chin-ups": drop plural duplicates from the visible name.
    const names = keys.filter((key, index) => !keys.slice(0, index).some((other) => key === `${other}s`));
    const name = displayName(names);
    const slug = `${slugify(name)}-nasil-yapilir`;
    const videoId = keys.map((key) => getExerciseVideoId(key)).find(Boolean) || null;
    // One page per movement: the same technique video, or the same name apart
    // from a plural "s" ("dumbbell fly" / "dumbbell flyes"), is a duplicate.
    const dedupeKeys = [`slug:${slug}`, `name:${slugify(names[0]).replace(/e?s$/, '')}`, ...(videoId ? [`video:${videoId}`] : [])];
    if (dedupeKeys.some((key) => seen.has(key))) continue;
    dedupeKeys.forEach((key) => seen.add(key));
    items.push({
      slug,
      path: `${LIBRARY_PATH}/${slug}`,
      name,
      aliases: names,
      group,
      muscles: info.muscles || [],
      tip: info.tip || '',
      steps: info.formSteps,
      mistakes: info.mistakes || [],
      difficulty: DIFFICULTY[info.difficulty] || 'orta',
      isHold: HOLD_WORDS.some((word) => names.some((n) => n.includes(word))),
      video: videoId ? {
        id: videoId,
        mp4: `${EXERCISE_VIDEO_BASE}/${EXERCISE_VIDEO_VERSION}/tr/${videoId}.mp4`,
        poster: `${EXERCISE_VIDEO_BASE}/${EXERCISE_VIDEO_VERSION}/tr/${videoId}.jpg`,
      } : null,
    });
  }
  return items.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
}

export const EXERCISE_LIBRARY = buildLibrary();

// Name → library page, for linking exercise names on program pages. Matches an
// exact name or alias first, then the technique video the app would play.
const BY_ALIAS = new Map();
const BY_VIDEO = new Map();
for (const item of EXERCISE_LIBRARY) {
  for (const alias of item.aliases) BY_ALIAS.set(normalizeExerciseName(alias), item);
  if (item.video) BY_VIDEO.set(item.video.id, item);
}

export function findLibraryItem(name) {
  const key = normalizeExerciseName(name);
  if (!key) return null;
  if (BY_ALIAS.has(key)) return BY_ALIAS.get(key);
  const videoId = getExerciseVideoId(name);
  return (videoId && BY_VIDEO.get(videoId)) || null;
}
