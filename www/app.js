(() => {
  'use strict';

  // =========================================================================
  // 1. SABİTLER VE YEREL TARİH / HTML YARDIMCILARI
  // =========================================================================
  const STORAGE_KEY = 'lanork_dual_v3';
  const LEGACY_KEYS = ['lanork_v2', 'lang_story_v1'];
  const DICT_CACHE_KEY = 'lanork_dict_cache_v1';
  const SCHEMA_VERSION = 3;
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const LEVEL_NAMES = {
    A1: 'Başlangıç',
    A2: 'Temel',
    B1: 'Orta',
    B2: 'Orta Üstü',
    C1: 'İleri',
    C2: 'Ustalık'
  };
  const SRS_INTERVALS = [1, 3, 7, 14, 30];
  const ALLOWED_GOALS = [2, 4, 8, 12];
  const TENSES = [
    { key: 'past', label: 'Geçmiş' },
    { key: 'present', label: 'Şimdiki' },
    { key: 'future', label: 'Gelecek' }
  ];

  // Yerel takvim günü (YYYY-MM-DD) — ASLA toISOString() kullanılmaz
  function getLocalDateStr(offsetDays = 0) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + Number(offsetDays || 0));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function isValidDateStr(v) {
    return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  }

  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function stripHtml(html) {
    if (window.LanorkAudio && typeof window.LanorkAudio.stripHtml === 'function') {
      return window.LanorkAudio.stripHtml(html);
    }
    return String(html || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function normalizeApostrophe(str) {
    return String(str || '').replace(/[\u2018\u2019\u02BC]/g, "'");
  }

  function cleanLookupWord(rawWord) {
    const trimmed = normalizeApostrophe(String(rawWord || '').trim());
    if (!trimmed) return '';
    const stripped = trimmed.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
    return stripped || trimmed;
  }

  function getTenseLabel(tenseKey) {
    const found = TENSES.find((t) => t.key === tenseKey);
    return found ? found.label : 'Şimdiki';
  }

  // =========================================================================
  // 2. HİKÂYE VERİSİ VE HIZLI İNDEKSLER (21 HİKÂYE, 504 CÜMLE)
  // =========================================================================
  const STORIES = Array.isArray(window.STORIES_DATA) && window.STORIES_DATA.length
    ? window.STORIES_DATA
    : [];

  const STORY_BY_ID = new Map();
  const CARD_META_BY_ID = new Map();
  const ALL_CARDS = [];
  const LEVEL_CARDS_CACHE = new Map();

  for (const story of STORIES) {
    STORY_BY_ID.set(story.storyId, story);
    const sentences = Array.isArray(story.sentences) ? story.sentences : [];
    for (const card of sentences) {
      CARD_META_BY_ID.set(card.id, { card, story });
      ALL_CARDS.push({ card, story });
    }
  }

  for (const lvl of LEVELS) {
    LEVEL_CARDS_CACHE.set(
      lvl,
      ALL_CARDS.filter((item) => item.card.level === lvl).map((item) => item.card)
    );
  }

  // YALNIZCA card.level === level olan kartları döndürür (21 hikâye x 4 cümle = 84)
  function getLevelCards(level) {
    const safeLevel = LEVELS.includes(level) ? level : 'A1';
    return (LEVEL_CARDS_CACHE.get(safeLevel) || []).slice();
  }

  function getStoryById(storyId) {
    return STORY_BY_ID.get(storyId) || STORIES[0] || null;
  }

  function getStoryForCard(cardId) {
    const meta = CARD_META_BY_ID.get(cardId);
    return meta ? meta.story : getStoryById(state.activeStoryId);
  }

  function getStoryLevelCards(storyId, level) {
    const story = getStoryById(storyId);
    if (!story || !Array.isArray(story.sentences)) return [];
    const safeLevel = LEVELS.includes(level) ? level : state.activeLevel;
    return story.sentences.filter((c) => c.level === safeLevel);
  }

  function getNextLevel(level) {
    const idx = LEVELS.indexOf(level);
    return idx >= 0 && idx < LEVELS.length - 1 ? LEVELS[idx + 1] : null;
  }

  // =========================================================================
  // 3. KELİME TOKENIZER, 7.009 KELİMELİK SÖZLÜK VE ÇEVRİMİÇİ YEDEK ÖNBELLEK
  // =========================================================================
  const WORD_REGEX = /[\p{L}]+(?:['’-][\p{L}]+)*/gu;

  const EN_CONTRACTIONS = {
    "don't": 'yapma / -me (do not)',
    "doesn't": 'yapmaz (does not)',
    "didn't": 'yapmadı (did not)',
    "won't": 'yapmayacak (will not)',
    "can't": 'yapamaz (cannot)',
    "isn't": 'değil (is not)',
    "aren't": 'değil (are not)',
    "wasn't": 'değildi (was not)',
    "weren't": 'değildi (were not)',
    "i'm": 'benim / -ım (I am)',
    "you're": 'sensin / sizsiniz (you are)',
    "we're": 'biziz (we are)',
    "they're": 'onlar (they are)',
    "he's": 'o (he is / has)',
    "she's": 'o (she is / has)',
    "it's": 'o (it is / has)',
    "let's": 'hadi (let us)',
    "there's": 'var (there is)',
    "i've": 'sahibim / -dim (I have)',
    "we've": 'sahibiz / -dik (we have)',
    "they've": 'sahipler / -diler (they have)',
    "i'll": 'yapacağım (I will)',
    "you'll": 'yapacaksın (you will)',
    "i'd": 'yapardım / isterdim (I would / had)',
    "wouldn't": 'yapmazdı (would not)',
    "couldn't": 'yapamadı (could not)',
    "shouldn't": 'yapmamalı (should not)'
  };

  function loadDictCache() {
    try {
      const raw = localStorage.getItem(DICT_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            en: parsed.en && typeof parsed.en === 'object' ? parsed.en : {},
            de: parsed.de && typeof parsed.de === 'object' ? parsed.de : {}
          };
        }
      }
    } catch (_) {
      // Bozuk veya erişilemeyen önbellek
    }
    return { en: {}, de: {} };
  }

  const dictCache = loadDictCache();

  function saveDictCache() {
    try {
      localStorage.setItem(DICT_CACHE_KEY, JSON.stringify(dictCache));
    } catch (_) {
      // Quota hatasında sessizce devam et
    }
  }

  function getCachedTranslation(norm, lang) {
    const bucket = dictCache[lang === 'de' ? 'de' : 'en'];
    return bucket && typeof bucket[norm] === 'string' && bucket[norm] ? bucket[norm] : null;
  }

  function setCachedTranslation(norm, lang, tr) {
    if (!norm || !tr) return;
    const key = lang === 'de' ? 'de' : 'en';
    if (!dictCache[key]) dictCache[key] = {};
    dictCache[key][norm] = tr;
    saveDictCache();
  }

  function getDictForLang(lang) {
    const dict = window.LANORK_DICT;
    if (dict && dict[lang] && typeof dict[lang] === 'object') {
      return dict[lang];
    }
    return {};
  }

  function lookupEnglishWord(norm, dict) {
    if (dict[norm]) return dict[norm];
    if (EN_CONTRACTIONS[norm]) return EN_CONTRACTIONS[norm];

    // İyelik eki ('s)
    if (norm.endsWith("'s") && norm.length > 2) {
      const base = norm.slice(0, -2);
      if (dict[base]) return `${dict[base]} (-in)`;
    }

    // Tireli bileşik kelime parçaları
    if (norm.includes('-')) {
      const parts = norm.split('-').filter(Boolean);
      const found = parts.map((p) => dict[p] || null).filter(Boolean);
      if (found.length === parts.length) return found.join(' · ');
    }

    // Yalnızca İngilizce ek kuralları
    const candidates = [];
    if (norm.endsWith('ies') && norm.length > 4) {
      candidates.push(norm.slice(0, -3) + 'y');
    }
    if (norm.endsWith('ied') && norm.length > 4) {
      candidates.push(norm.slice(0, -3) + 'y');
    }
    if (norm.endsWith('ing') && norm.length > 5) {
      const stem = norm.slice(0, -3);
      candidates.push(stem, stem + 'e');
      if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
        candidates.push(stem.slice(0, -1));
      }
    }
    if (norm.endsWith('ed') && norm.length > 4) {
      const stem = norm.slice(0, -2);
      candidates.push(stem, stem + 'e');
      if (stem.length > 2 && stem[stem.length - 1] === stem[stem.length - 2]) {
        candidates.push(stem.slice(0, -1));
      }
    }
    if (norm.endsWith('es') && norm.length > 4) {
      candidates.push(norm.slice(0, -2), norm.slice(0, -1));
    }
    if (norm.endsWith('s') && norm.length > 3 && !norm.endsWith('ss')) {
      candidates.push(norm.slice(0, -1));
    }
    if (norm.endsWith('er') && norm.length > 4) {
      const stem = norm.slice(0, -2);
      candidates.push(stem, stem + 'e');
    }
    if (norm.endsWith('est') && norm.length > 5) {
      const stem = norm.slice(0, -3);
      candidates.push(stem, stem + 'e');
    }
    if (norm.endsWith('ly') && norm.length > 4) {
      candidates.push(norm.slice(0, -2));
    }

    for (const c of candidates) {
      if (dict[c]) return dict[c];
    }
    return null;
  }

  function lookupGermanWord(norm, dict) {
    if (dict[norm]) return dict[norm];

    if (norm.includes('-')) {
      const parts = norm.split('-').filter(Boolean);
      const found = parts.map((p) => dict[p] || null).filter(Boolean);
      if (found.length === parts.length) return found.join(' · ');
    }

    // Yalnızca Almanca ekler + ge- ortaç kontrolü
    const candidates = [];

    // ge- ortaç (Partizip II): gelandet -> landen, gemacht -> machen
    if (norm.startsWith('ge') && norm.length > 5) {
      const body = norm.slice(2);
      if (body.endsWith('et')) {
        const s = body.slice(0, -2);
        candidates.push(s + 'en', s + 'n');
      } else if (body.endsWith('t')) {
        const s = body.slice(0, -1);
        candidates.push(s + 'en', s + 'n');
      } else if (body.endsWith('en')) {
        candidates.push(body);
      }
    }

    // Ayrılabilir önek + ge- (ör. abgefahren -> abfahren, eingekauft -> einkaufen)
    const sepPrefixes = ['ab', 'an', 'auf', 'aus', 'ein', 'mit', 'nach', 'vor', 'zu', 'zurück', 'zusammen', 'weiter', 'heraus', 'herein'];
    for (const pref of sepPrefixes) {
      if (norm.startsWith(pref + 'ge') && norm.length > pref.length + 5) {
        const rest = norm.slice(pref.length + 2);
        if (rest.endsWith('et')) {
          candidates.push(pref + rest.slice(0, -2) + 'en');
        } else if (rest.endsWith('t')) {
          candidates.push(pref + rest.slice(0, -1) + 'en');
        } else if (rest.endsWith('en')) {
          candidates.push(pref + rest);
        }
      }
    }

    // Almanca çekim ekleri
    const deSuffixes = ['test', 'ten', 'tet', 'ern', 'est', 'end', 'en', 'em', 'er', 'es', 'st', 'te', 'e', 'n', 's', 't'];
    for (const suf of deSuffixes) {
      if (norm.endsWith(suf) && norm.length > suf.length + 2) {
        const stem = norm.slice(0, -suf.length);
        candidates.push(stem, stem + 'en', stem + 'e', stem + 'n');
      }
    }

    for (const c of candidates) {
      if (dict[c]) return dict[c];
    }
    return null;
  }

  function lookupWordLocal(rawWord, lang) {
    const clean = cleanLookupWord(rawWord);
    if (!clean) return null;
    const norm = clean.toLowerCase();
    const safeLang = lang === 'de' ? 'de' : 'en';
    const dict = getDictForLang(safeLang);
    const localHit = safeLang === 'de'
      ? lookupGermanWord(norm, dict)
      : lookupEnglishWord(norm, dict);
    if (localHit) return localHit;
    return getCachedTranslation(norm, safeLang);
  }

  function lookupWord(rawWord, lang) {
    return lookupWordLocal(rawWord, lang) || 'Sözlükte bulunamadı';
  }

  async function fetchOnlineTranslation(cleanWord, lang) {
    if (!cleanWord || typeof fetch !== 'function') return null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;

    const safeLang = lang === 'de' ? 'de' : 'en';
    const norm = cleanWord.toLowerCase();
    const cached = getCachedTranslation(norm, safeLang);
    if (cached) return cached;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timeoutId = setTimeout(() => {
      if (controller) controller.abort();
    }, 2500);

    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(safeLang)}&tl=tr&dt=t&q=${encodeURIComponent(cleanWord)}`;
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data) || !Array.isArray(data[0])) return null;
      const translated = data[0]
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim();
      if (!translated) return null;
      setCachedTranslation(norm, safeLang, translated);
      return translated;
    } catch (_) {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  // HTML etiketlerini (<span class="hl"> vb.) koruyarak yalnızca metinleri tokenize eder
  function tokenizeHtmlSentence(html, meta = {}) {
    const src = String(html || '');
    const parts = src.split(/(<[^>]+>)/g);
    const sentencePlain = escapeHTML(stripHtml(src));
    const levelAttr = escapeHTML(meta.level || state.activeLevel);
    const storyAttr = escapeHTML(meta.storyId || state.activeStoryId);
    const langAttr = escapeHTML(meta.lang || state.lang);

    return parts.map((part) => {
      if (!part) return '';
      if (part.startsWith('<') && part.endsWith('>')) {
        return part;
      }
      return part.replace(WORD_REGEX, (match) => {
        const safeWord = escapeHTML(match);
        return `<span class="word-tok" role="button" tabindex="0" data-word="${safeWord}" data-lang="${langAttr}" data-level="${levelAttr}" data-story="${storyAttr}" data-sentence="${sentencePlain}">${safeWord}</span>`;
      });
    }).join('');
  }

  // =========================================================================
  // 4. STATE, NORMALİZASYON VE MİGRASYON (lanork_v2 / lang_story_v1 -> lanork_dual_v3)
  // =========================================================================
  function createEmptyLog(today = getLocalDateStr(0)) {
    return { date: today, newIds: [], reviewIds: [] };
  }

  function createDefaultState() {
    const today = getLocalDateStr(0);
    return {
      schemaVersion: SCHEMA_VERSION,
      lang: 'en',
      activeLevel: 'A1',
      activeStoryId: STORIES[0] ? STORIES[0].storyId : 's01',
      cardStyle: 'passive', // 'passive' | 'cloze'
      dailyGoal: 4,
      speedSlow: false,
      autoPlay: false,
      showParallelTr: true,
      progress: { en: {}, de: {} },
      dailyLog: { en: createEmptyLog(today), de: createEmptyLog(today) },
      savedWords: { en: [], de: [] },
      songs: { en: [], de: [] },
      customSongs: [],
      songProgress: {}
    };
  }

  function sanitizeProgressMap(raw) {
    const clean = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
    const today = getLocalDateStr(0);
    for (const [id, entry] of Object.entries(raw)) {
      if (!CARD_META_BY_ID.has(id) || !entry || typeof entry !== 'object') continue;
      const step = Number.isFinite(Number(entry.step))
        ? Math.max(0, Math.min(SRS_INTERVALS.length - 1, Math.floor(Number(entry.step))))
        : 0;
      const doneCount = Number.isFinite(Number(entry.doneCount))
        ? Math.max(0, Math.floor(Number(entry.doneCount)))
        : (entry.done ? 1 : 0);
      const nextDue = isValidDateStr(entry.nextDue) ? entry.nextDue : today;
      const needsReview = Boolean(entry.needsReview) || (doneCount === 0 && nextDue <= today);
      clean[id] = { step, nextDue, doneCount, needsReview };
    }
    return clean;
  }

  function sanitizeDailyLog(raw, today) {
    if (!raw || typeof raw !== 'object' || raw.date !== today) {
      return createEmptyLog(today);
    }
    const newIds = Array.isArray(raw.newIds)
      ? Array.from(new Set(raw.newIds.filter((id) => CARD_META_BY_ID.has(id))))
      : [];
    const reviewIds = Array.isArray(raw.reviewIds)
      ? Array.from(new Set(raw.reviewIds.filter((id) => CARD_META_BY_ID.has(id))))
      : [];
    return { date: today, newIds, reviewIds };
  }

  function sanitizeSavedWords(raw, lang) {
    if (!Array.isArray(raw)) return [];
    const today = getLocalDateStr(0);
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const word = String(item.word || '').trim();
      if (!word) continue;
      const key = normalizeApostrophe(word).toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const tr = String(item.tr || item.meaning || '').trim() || lookupWord(word, lang);
      const level = LEVELS.includes(item.level) ? item.level : 'A1';
      const rawStoryId = item.storyId;
      const isValidStoryId = STORY_BY_ID.has(rawStoryId) || String(rawStoryId || '').startsWith('song:');
      const storyId = isValidStoryId
        ? String(rawStoryId)
        : (STORIES[0] ? STORIES[0].storyId : 's01');
      const sentence = String(item.sentence || item.context || '').trim();
      const step = Number.isFinite(Number(item.step))
        ? Math.max(0, Math.min(SRS_INTERVALS.length - 1, Math.floor(Number(item.step))))
        : 0;
      const nextDue = isValidDateStr(item.nextDue) ? item.nextDue : today;
      out.push({ word, tr, lang, level, storyId, sentence, step, nextDue });
    }
    return out;
  }

  function sanitizeSongsBucket(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.filter((item) => item && typeof item === 'object' && typeof item.id === 'string' && item.id.trim());
  }

  function sanitizeSongProgressMap(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    const out = {};
    for (const [k, v] of Object.entries(raw)) {
      if (k && v && typeof v === 'object' && !Array.isArray(v)) {
        out[k] = v;
      }
    }
    return out;
  }

  function normalizeState(raw) {
    const def = createDefaultState();
    const today = getLocalDateStr(0);
    if (!raw || typeof raw !== 'object') return def;

    const lang = raw.lang === 'de' ? 'de' : 'en';
    const activeLevel = LEVELS.includes(raw.activeLevel) ? raw.activeLevel : 'A1';
    const activeStoryId = STORY_BY_ID.has(raw.activeStoryId) ? raw.activeStoryId : def.activeStoryId;
    const cardStyle = raw.cardStyle === 'cloze' ? 'cloze' : 'passive';
    const parsedGoal = Number(raw.dailyGoal);
    const dailyGoal = Number.isFinite(parsedGoal) && parsedGoal >= 1 && parsedGoal <= 30
      ? Math.floor(parsedGoal)
      : def.dailyGoal;

    // v1'de progress veya savedWords tek seviye / farklı formatta olabilir
    const rawProgEn = raw.progress && raw.progress.en ? raw.progress.en : (raw.progress && !raw.progress.en && !raw.progress.de ? raw.progress : {});
    const rawProgDe = raw.progress && raw.progress.de ? raw.progress.de : {};

    const rawWordsEn = raw.savedWords && Array.isArray(raw.savedWords.en)
      ? raw.savedWords.en
      : (Array.isArray(raw.savedWords) ? raw.savedWords.filter((w) => !w.lang || w.lang === 'en') : []);
    const rawWordsDe = raw.savedWords && Array.isArray(raw.savedWords.de)
      ? raw.savedWords.de
      : (Array.isArray(raw.savedWords) ? raw.savedWords.filter((w) => w.lang === 'de') : []);

    const rawSongsEn = raw.songs && Array.isArray(raw.songs.en) ? raw.songs.en : [];
    const rawSongsDe = raw.songs && Array.isArray(raw.songs.de) ? raw.songs.de : [];

    return {
      schemaVersion: SCHEMA_VERSION,
      lang,
      activeLevel,
      activeStoryId,
      cardStyle,
      dailyGoal,
      speedSlow: Boolean(raw.speedSlow),
      autoPlay: Boolean(raw.autoPlay),
      showParallelTr: raw.showParallelTr === undefined ? true : Boolean(raw.showParallelTr),
      progress: {
        en: sanitizeProgressMap(rawProgEn),
        de: sanitizeProgressMap(rawProgDe)
      },
      dailyLog: {
        en: sanitizeDailyLog(raw.dailyLog && raw.dailyLog.en, today),
        de: sanitizeDailyLog(raw.dailyLog && raw.dailyLog.de, today)
      },
      savedWords: {
        en: sanitizeSavedWords(rawWordsEn, 'en'),
        de: sanitizeSavedWords(rawWordsDe, 'de')
      },
      songs: {
        en: sanitizeSongsBucket(rawSongsEn),
        de: sanitizeSongsBucket(rawSongsDe)
      },
      customSongs: sanitizeSongsBucket(raw.customSongs),
      songProgress: sanitizeSongProgressMap(raw.songProgress)
    };
  }

  function loadState() {
    let loaded = null;
    try {
      const currentRaw = localStorage.getItem(STORAGE_KEY);
      if (currentRaw) {
        loaded = normalizeState(JSON.parse(currentRaw));
      } else {
        // Otomatik migrasyon: lanork_v2 -> lang_story_v1
        for (const legacyKey of LEGACY_KEYS) {
          const legacyRaw = localStorage.getItem(legacyKey);
          if (legacyRaw) {
            const migrated = normalizeState(JSON.parse(legacyRaw));
            localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
            loaded = migrated;
            break;
          }
        }
      }
    } catch (_) {
      // Bozuk veya erişilemeyen storage durumunda temiz varsayılan
    }
    const base = loaded || createDefaultState();
    if (!Array.isArray(base.customSongs)) base.customSongs = [];
    if (!base.songProgress || typeof base.songProgress !== 'object' || Array.isArray(base.songProgress)) {
      base.songProgress = {};
    }
    return base;
  }

  let state = loadState();

  function saveState() {
    ensureTodayLogs();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Quota hatasında sessizce devam et
    }
  }

  function ensureTodayLogs() {
    const today = getLocalDateStr(0);
    if (!state.dailyLog.en || state.dailyLog.en.date !== today) {
      state.dailyLog.en = createEmptyLog(today);
    }
    if (!state.dailyLog.de || state.dailyLog.de.date !== today) {
      state.dailyLog.de = createEmptyLog(today);
    }
  }

  // =========================================================================
  // 5. OTURUM UI DURUMU (EPHEMERAL)
  // =========================================================================
  const ui = {
    tab: 'studio', // 'studio' | 'stories' | 'vocab' | 'songs'
    studioMode: 'card', // 'card' | 'parallel'
    queue: [],
    queueIndex: 0,
    extraQuota: 0,
    focusStoryId: null,
    tense: 'present',
    revealed: false,
    cardMenuOpen: false,
    clozeState: null,
    hintText: '',
    parallelRevealedIds: new Set(),
    isPlaying: false,
    playingKey: null,
    loopEnabled: false,
    vocabFocusMode: false,
    vocabFocusTab: 'flashcard', // 'flashcard' | 'quiz'
    vocabFcQueue: [],
    vocabFcRevealed: false,
    vocabQuiz: null,
    vocabSearch: '',
    popoverOpen: false,
    popoverAnchor: null,
    popoverScrollY: 0,
    popoverReqId: 0,
    popoverOnClose: null,
    resetConfirmArmed: false,
    toastTimer: null
  };

  // =========================================================================
  // 6. KATI SEVİYE KİLİTLİ KUYRUK VE İLERLEME MANTIĞI
  // =========================================================================
  function getLangProgress() {
    return state.progress[state.lang] || (state.progress[state.lang] = {});
  }

  function getTodayLog() {
    ensureTodayLogs();
    return state.dailyLog[state.lang];
  }

  function isCardCompleted(cardId, lang = state.lang) {
    const entry = state.progress[lang] && state.progress[lang][cardId];
    return Boolean(entry && entry.doneCount > 0 && !entry.needsReview);
  }

  function isCardDue(cardId, lang = state.lang, today = getLocalDateStr(0)) {
    const entry = state.progress[lang] && state.progress[lang][cardId];
    if (!entry) return false;
    if (entry.needsReview) return true;
    return entry.doneCount > 0 && isValidDateStr(entry.nextDue) && entry.nextDue <= today;
  }

  function getLevelStats(level, lang = state.lang) {
    const cards = getLevelCards(level);
    let completed = 0;
    let due = 0;
    const today = getLocalDateStr(0);
    for (const c of cards) {
      if (isCardCompleted(c.id, lang)) completed += 1;
      if (isCardDue(c.id, lang, today)) due += 1;
    }
    return { total: cards.length, completed, due };
  }

  function getStoryStats(storyId, level = state.activeLevel, lang = state.lang) {
    const story = getStoryById(storyId);
    if (!story || !Array.isArray(story.sentences)) {
      return { levelDone: 0, levelTotal: 4, allDone: 0, allTotal: 24 };
    }
    let levelDone = 0;
    let levelTotal = 0;
    let allDone = 0;
    const allTotal = story.sentences.length;
    for (const c of story.sentences) {
      const done = isCardCompleted(c.id, lang);
      if (done) allDone += 1;
      if (c.level === level) {
        levelTotal += 1;
        if (done) levelDone += 1;
      }
    }
    return { levelDone, levelTotal, allDone, allTotal };
  }

  function isActiveLevelCompleted() {
    const stats = getLevelStats(state.activeLevel, state.lang);
    return stats.total > 0 && stats.completed >= stats.total && stats.due === 0;
  }

  function getTodayLevelDoneCount() {
    const log = getTodayLog();
    const levelSet = new Set(getLevelCards(state.activeLevel).map((c) => c.id));
    const unique = new Set();
    for (const id of log.newIds) {
      if (levelSet.has(id)) unique.add(id);
    }
    for (const id of log.reviewIds) {
      if (levelSet.has(id)) unique.add(id);
    }
    return unique.size;
  }

  function getTodayLevelNewCount() {
    const log = getTodayLog();
    const levelSet = new Set(getLevelCards(state.activeLevel).map((c) => c.id));
    let count = 0;
    for (const id of log.newIds) {
      if (levelSet.has(id)) count += 1;
    }
    return count;
  }

  // KATI GLOBAL SEVİYE KİLİDİ: Sadece state.activeLevel içinden kuyruk oluşturur
  function buildSessionQueue(extraNewCount = 0) {
    const level = state.activeLevel;
    const prog = getLangProgress();
    const today = getLocalDateStr(0);
    const levelCards = getLevelCards(level);

    // 1. Önce bugünkü tekrar bekleyenler (needsReview dahil — asla kaybolmaz!)
    const dueCards = [];
    for (const card of levelCards) {
      const entry = prog[card.id];
      if (!entry) continue;
      if (entry.needsReview || (entry.doneCount > 0 && isValidDateStr(entry.nextDue) && entry.nextDue <= today)) {
        dueCards.push(card);
      }
    }
    dueCards.sort((a, b) => {
      const ea = prog[a.id];
      const eb = prog[b.id];
      if (Boolean(ea.needsReview) !== Boolean(eb.needsReview)) {
        return ea.needsReview ? -1 : 1;
      }
      if (ea.nextDue !== eb.nextDue) {
        return ea.nextDue < eb.nextDue ? -1 : 1;
      }
      return 0;
    });

    // 2. Yeni (henüz tamamlanmamış ve due listesinde olmayan) kartlar
    const dueIdSet = new Set(dueCards.map((c) => c.id));
    const unlearnedAll = levelCards.filter((card) => {
      if (dueIdSet.has(card.id)) return false;
      const entry = prog[card.id];
      return !entry || entry.doneCount === 0;
    });

    const startStoryId = ui.focusStoryId || state.activeStoryId;
    const startIdx = unlearnedAll.findIndex((c) => {
      const meta = CARD_META_BY_ID.get(c.id);
      return meta && meta.story.storyId === startStoryId;
    });

    const orderedUnlearned = startIdx > 0
      ? unlearnedAll.slice(startIdx).concat(unlearnedAll.slice(0, startIdx))
      : unlearnedAll;

    const todayNewDone = getTodayLevelNewCount();
    const remainingGoal = Math.max(0, state.dailyGoal - todayNewDone);
    const desiredNew = remainingGoal + ui.extraQuota + extraNewCount;

    const newSlice = orderedUnlearned.slice(0, desiredNew);

    ui.queue = dueCards.concat(newSlice);
    ui.queueIndex = 0;
    resetCurrentCardUI();
  }

  function getCurrentCard() {
    if (!ui.queue.length || ui.queueIndex < 0 || ui.queueIndex >= ui.queue.length) {
      return null;
    }
    return ui.queue[ui.queueIndex];
  }

  function resetCurrentCardUI() {
    const card = getCurrentCard();
    ui.revealed = false;
    ui.cardMenuOpen = false;
    ui.clozeState = null;
    ui.hintText = '';
    if (card) {
      ui.tense = card.originalTense && card.tenses[card.originalTense] ? card.originalTense : 'present';
      const meta = CARD_META_BY_ID.get(card.id);
      if (meta && meta.story) {
        state.activeStoryId = meta.story.storyId;
      }
    }
  }

  function requestExtraCards(count) {
    const levelCards = getLevelCards(state.activeLevel);
    const prog = getLangProgress();
    const remainingNew = levelCards.filter((c) => {
      const e = prog[c.id];
      return !e || e.doneCount === 0;
    });

    if (remainingNew.length === 0) {
      const dueNow = levelCards.filter((c) => isCardDue(c.id));
      if (dueNow.length > 0) {
        buildSessionQueue(0);
        renderAll();
        return;
      }
      showToast(`${state.activeLevel} seviyesindeki tüm yeni cümleler bitti!`);
      renderAll();
      return;
    }

    const addCount = Math.min(count, remainingNew.length);
    ui.extraQuota += addCount;
    buildSessionQueue(0);
    renderAll();
    showToast(`+${addCount} ${state.activeLevel} cümlesi eklendi.`);
  }

  // KIRMIZI ÇİZGİ: SIFIR KAYBOLAN "TEKRARLA" KARTI
  function handleGradeHard(card) {
    if (!card) return;
    stopAudio();
    ui.cardMenuOpen = false;
    const prog = getLangProgress();
    const prev = prog[card.id];
    const today = getLocalDateStr(0);

    prog[card.id] = {
      step: 0,
      nextDue: today,
      doneCount: prev && Number.isFinite(Number(prev.doneCount)) ? Number(prev.doneCount) : 0,
      needsReview: true
    };
    saveState();

    if (ui.queue.length <= 1) {
      ui.revealed = false;
      if (state.cardStyle === 'cloze' && ui.clozeState) {
        const firstChar = ui.clozeState.answer ? ui.clozeState.answer.slice(0, 1) : '';
        ui.clozeState = buildClozeData(card, ui.tense, state.lang);
        ui.hintText = `Tekrar listene kaydedildi. İpucu: Eksik fiil "${firstChar}..." ile başlıyor — istersen 0.75x hızla dinle.`;
      } else {
        ui.hintText = 'Tekrar listene kaydedildi (sayfa yenilense de kaybolmaz). Önce 0.75x hızda dinleyip tekrar deneyebilirsin.';
      }
      showToast('Tekrar listesine alındı — ipucu eklendi');
      renderAll();
      return;
    }

    const [removed] = ui.queue.splice(ui.queueIndex, 1);
    ui.queue.push(removed);
    if (ui.queueIndex >= ui.queue.length) {
      ui.queueIndex = 0;
    }
    resetCurrentCardUI();
    showToast('Oturum sonuna ve bugünkü tekrara alındı');
    renderAll();
  }

  function handleGradeGood(card) {
    if (!card) return;
    stopAudio();
    ui.cardMenuOpen = false;
    const prog = getLangProgress();
    const prev = prog[card.id];
    const log = getTodayLog();
    const wasNew = !prev || prev.doneCount === 0;

    let nextStep = 0;
    if (prev && prev.doneCount > 0 && !prev.needsReview) {
      nextStep = Math.min((prev.step || 0) + 1, SRS_INTERVALS.length - 1);
    }
    const interval = SRS_INTERVALS[nextStep] || 1;

    prog[card.id] = {
      step: nextStep,
      nextDue: getLocalDateStr(interval),
      doneCount: (prev && Number.isFinite(Number(prev.doneCount)) ? Number(prev.doneCount) : 0) + 1,
      needsReview: false
    };

    if (wasNew) {
      if (!log.newIds.includes(card.id)) log.newIds.push(card.id);
    } else if (!log.reviewIds.includes(card.id)) {
      log.reviewIds.push(card.id);
    }

    saveState();

    ui.queue.splice(ui.queueIndex, 1);
    if (ui.queueIndex >= ui.queue.length) {
      ui.queueIndex = 0;
    }
    resetCurrentCardUI();
    renderAll();

    const nextCard = getCurrentCard();
    if (nextCard && state.autoPlay && ui.tab === 'studio' && ui.studioMode === 'card') {
      playCurrentCardAudio(false);
    }
  }

  // =========================================================================
  // 7. BOŞLUK DOLDUR (CLOZE) MOTORU
  // =========================================================================
  function extractHlTokens(html) {
    const matches = [];
    const re = /<span\s+class="hl"[^>]*>([\s\S]*?)<\/span>/gi;
    let m;
    while ((m = re.exec(String(html || ''))) !== null) {
      const text = stripHtml(m[1]).trim();
      if (text) matches.push({ full: m[0], text, index: m.index });
    }
    return matches;
  }

  function buildClozeData(card, tense, lang) {
    const tenseObj = card && card.tenses && card.tenses[tense];
    const html = tenseObj ? tenseObj[lang] : '';
    const hlList = extractHlTokens(html);

    if (!hlList.length) {
      return {
        supported: false,
        answer: '',
        options: [],
        picked: null,
        wrongPicks: [],
        solved: true,
        maskedHtml: html
      };
    }

    const target = hlList[0];
    const answer = target.text;
    const answerLower = answer.toLowerCase();

    // 1) Aynı cümlenin diğer 2 zamanındaki <span class="hl"> fiilleri
    const distractorSet = new Map();
    for (const t of TENSES) {
      if (t.key === tense) continue;
      const otherHtml = card.tenses[t.key] && card.tenses[t.key][lang];
      const otherHls = extractHlTokens(otherHtml);
      for (const h of otherHls) {
        const key = h.text.toLowerCase();
        if (key !== answerLower && !distractorSet.has(key)) {
          distractorSet.set(key, h.text);
        }
        if (distractorSet.size >= 2) break;
      }
      if (distractorSet.size >= 2) break;
    }

    // 2) Aynı seviyeden başka fiillerle 4 şıkka tamamla (ASLA başka seviyeden çekme)
    const levelCards = getLevelCards(state.activeLevel);
    const pool = shuffleArray(levelCards);
    for (const otherCard of pool) {
      if (distractorSet.size >= 3) break;
      if (otherCard.id === card.id) continue;
      const otherHtml = otherCard.tenses[tense] && otherCard.tenses[tense][lang];
      const otherHls = extractHlTokens(otherHtml);
      for (const h of otherHls) {
        const key = h.text.toLowerCase();
        if (key !== answerLower && !distractorSet.has(key)) {
          distractorSet.set(key, h.text);
          break;
        }
      }
    }

    const options = shuffleArray([answer, ...Array.from(distractorSet.values()).slice(0, 3)]);

    const before = html.slice(0, target.index);
    const after = html.slice(target.index + target.full.length);
    const maskedHtml = `${before}<span class="cloze-blank" data-cloze-blank="1">______</span>${after}`;

    return {
      supported: true,
      answer,
      options,
      picked: null,
      wrongPicks: [],
      solved: false,
      maskedHtml,
      originalHtml: html
    };
  }

  function ensureClozeState(card) {
    if (!card) return null;
    if (
      !ui.clozeState ||
      ui.clozeState.cardId !== card.id ||
      ui.clozeState.tense !== ui.tense ||
      ui.clozeState.lang !== state.lang
    ) {
      const data = buildClozeData(card, ui.tense, state.lang);
      data.cardId = card.id;
      data.tense = ui.tense;
      data.lang = state.lang;
      ui.clozeState = data;
      if (!data.supported) {
        ui.revealed = true;
      }
    }
    return ui.clozeState;
  }

  function handleClozePick(optionText) {
    const card = getCurrentCard();
    if (!card) return;
    const cs = ensureClozeState(card);
    if (!cs || cs.solved) return;

    if (optionText.toLowerCase() === cs.answer.toLowerCase()) {
      cs.picked = optionText;
      cs.solved = true;
      ui.revealed = true;
      ui.hintText = '';
      renderStudioStage();
      renderStudioActions();
      if (state.autoPlay) {
        playCurrentCardAudio(false);
      }
    } else {
      if (!cs.wrongPicks.includes(optionText)) {
        cs.wrongPicks.push(optionText);
      }
      renderStudioStage();
    }
  }

  // =========================================================================
  // 8. SES MOTORU (window.LanorkAudio + window.LanorkSongs KOORDİNASYONU)
  // =========================================================================
  let loopTimer = null;

  function clearLoopTimer() {
    if (loopTimer) {
      clearTimeout(loopTimer);
      loopTimer = null;
    }
  }

  function stopSongsAudio() {
    if (window.LanorkSongs && typeof window.LanorkSongs.stop === 'function') {
      window.LanorkSongs.stop();
    }
  }

  function stopAudio() {
    clearLoopTimer();
    ui.isPlaying = false;
    ui.playingKey = null;
    if (window.LanorkAudio && typeof window.LanorkAudio.stop === 'function') {
      window.LanorkAudio.stop();
    }
    syncAudioUI();
  }

  function initAudioEngine() {
    if (window.LanorkAudio && typeof window.LanorkAudio.init === 'function') {
      window.LanorkAudio.init(
        (msg) => showToast(msg),
        () => {
          clearLoopTimer();
          ui.isPlaying = false;
          ui.playingKey = null;
          syncAudioUI();
        }
      );
    }
  }

  function speakSingleSentence(htmlOrPlain, keyTag, allowLoop = false) {
    clearLoopTimer();
    if (!window.LanorkAudio || typeof window.LanorkAudio.speakText !== 'function') {
      showToast('Ses motoru yüklenemedi.');
      return;
    }

    // Aynı cümle çalıyorsa durdur
    if (ui.isPlaying && ui.playingKey === keyTag) {
      stopAudio();
      return;
    }

    stopSongsAudio();

    const lang = state.lang;
    const slow = Boolean(state.speedSlow);

    window.LanorkAudio.speakText(htmlOrPlain, lang, slow, keyTag, (status) => {
      if (status === 'playing') {
        ui.isPlaying = true;
        ui.playingKey = keyTag;
        syncAudioUI();
      } else {
        const wasSameKey = ui.playingKey === keyTag;
        ui.isPlaying = false;
        ui.playingKey = null;
        syncAudioUI();

        if (allowLoop && ui.loopEnabled && wasSameKey && ui.tab === 'studio') {
          clearLoopTimer();
          loopTimer = setTimeout(() => {
            if (!ui.loopEnabled || ui.tab !== 'studio') return;
            if (ui.studioMode === 'card') {
              const c = getCurrentCard();
              if (c && keyTag === `card:${c.id}:${ui.tense}:${state.lang}`) {
                speakSingleSentence(c.tenses[ui.tense][state.lang], keyTag, true);
              }
            }
          }, 650);
        }
      }
    });
  }

  function playCurrentCardAudio(toggleIfPlaying = true) {
    const card = getCurrentCard();
    if (!card) return;
    const html = card.tenses[ui.tense] && card.tenses[ui.tense][state.lang];
    if (!html) return;
    const keyTag = `card:${card.id}:${ui.tense}:${state.lang}`;
    if (!toggleIfPlaying && ui.isPlaying && ui.playingKey === keyTag) return;
    speakSingleSentence(html, keyTag, true);
  }

  function playParallelSequence() {
    clearLoopTimer();
    if (!window.LanorkAudio || typeof window.LanorkAudio.speakSequence !== 'function') {
      showToast('Ses motoru yüklenemedi.');
      return;
    }
    if (ui.isPlaying && ui.playingKey && ui.playingKey.startsWith('seq:')) {
      stopAudio();
      return;
    }
    const cards = getStoryLevelCards(state.activeStoryId, state.activeLevel);
    if (!cards.length) return;

    stopSongsAudio();

    const items = cards.map((c) => ({
      id: c.id,
      html: c.tenses[ui.tense] ? c.tenses[ui.tense][state.lang] : ''
    }));

    ui.isPlaying = true;
    ui.playingKey = `seq:${state.activeStoryId}:${state.activeLevel}`;
    syncAudioUI();

    window.LanorkAudio.speakSequence(
      items,
      state.lang,
      Boolean(state.speedSlow),
      (cardId) => {
        ui.isPlaying = true;
        ui.playingKey = `seq:${cardId}`;
        syncAudioUI();
      },
      () => {
        const shouldLoop = ui.loopEnabled && ui.tab === 'studio' && ui.studioMode === 'parallel';
        ui.isPlaying = false;
        ui.playingKey = null;
        syncAudioUI();
        if (shouldLoop) {
          clearLoopTimer();
          loopTimer = setTimeout(() => {
            if (ui.loopEnabled && ui.tab === 'studio' && ui.studioMode === 'parallel') {
              playParallelSequence();
            }
          }, 800);
        }
      }
    );
  }

  function speakWordAudio(word, lang = state.lang, slow = false) {
    const clean = cleanLookupWord(word);
    if (!clean) return;
    const safeLang = lang === 'de' ? 'de' : 'en';
    if (window.LanorkAudio && typeof window.LanorkAudio.speakWord === 'function') {
      window.LanorkAudio.speakWord(clean, safeLang, Boolean(slow));
    }
  }

  function syncAudioUI() {
    document.querySelectorAll('[data-audio-key]').forEach((btn) => {
      const key = btn.getAttribute('data-audio-key');
      const isSeqBtn = key === 'seq:all';
      const active = ui.isPlaying && (
        ui.playingKey === key ||
        (key && key.startsWith('par:') && ui.playingKey === `seq:${key.replace('par:', '')}`) ||
        (isSeqBtn && ui.playingKey && ui.playingKey.startsWith('seq:'))
      );
      btn.classList.toggle('is-playing', Boolean(active));
      btn.setAttribute('aria-pressed', String(Boolean(active)));
      const idleLabel = btn.getAttribute('data-label-idle');
      const playingLabel = btn.getAttribute('data-label-playing');
      if (idleLabel && playingLabel) {
        btn.textContent = active ? playingLabel : idleLabel;
      }
    });

    document.querySelectorAll('[data-par-card]').forEach((el) => {
      const cid = el.getAttribute('data-par-card');
      const active = ui.isPlaying && (ui.playingKey === `par:${cid}` || ui.playingKey === `seq:${cid}`);
      el.classList.toggle('is-speaking', Boolean(active));
    });
  }

  // =========================================================================
  // 9. KAYITLI KELİMELER, ANINDA TELAFFUZLU POPOVER VE ÇEVRİMİÇİ SÖZLÜK
  // =========================================================================
  function getSavedWords(lang = state.lang) {
    const key = lang === 'de' ? 'de' : 'en';
    return state.savedWords[key] || (state.savedWords[key] = []);
  }

  function findSavedWordIndex(word, lang = state.lang) {
    const norm = normalizeApostrophe(String(word || '').trim()).toLowerCase();
    return getSavedWords(lang).findIndex((w) => normalizeApostrophe(w.word).toLowerCase() === norm);
  }

  function toggleSaveWord({ word, tr, lang, level, storyId, sentence }) {
    const targetLang = lang === 'de' ? 'de' : (lang === 'en' ? 'en' : state.lang);
    const list = getSavedWords(targetLang);
    const idx = findSavedWordIndex(word, targetLang);
    if (idx >= 0) {
      list.splice(idx, 1);
      saveState();
      updateVocabBadge();
      showToast(`"${word}" kelimelerden çıkarıldı.`);
      return false;
    }
    const cleanTr = tr && tr !== 'Çevriliyor...' ? tr : lookupWord(word, targetLang);
    list.unshift({
      word,
      tr: cleanTr,
      lang: targetLang,
      level: LEVELS.includes(level) ? level : state.activeLevel,
      storyId: storyId || state.activeStoryId,
      sentence: sentence || '',
      step: 0,
      nextDue: getLocalDateStr(0)
    });
    saveState();
    updateVocabBadge();
    showToast(`"${word}" kaydedildi ⭐`);
    return true;
  }

  function getDueVocabWords(lang = state.lang) {
    const today = getLocalDateStr(0);
    return getSavedWords(lang).filter((w) => !isValidDateStr(w.nextDue) || w.nextDue <= today);
  }

  function updateVocabBadge() {
    const badge = document.getElementById('vocab-badge');
    if (!badge) return;
    const dueCount = getDueVocabWords(state.lang).length;
    if (dueCount > 0) {
      badge.textContent = String(dueCount);
      badge.hidden = false;
    } else {
      badge.textContent = '';
      badge.hidden = true;
    }
  }

  function updateSongsBadge() {
    const badge = document.getElementById('songs-badge');
    if (!badge) return;
    let count = 0;
    if (window.LanorkSongs && typeof window.LanorkSongs.getBadgeCount === 'function') {
      count = Number(window.LanorkSongs.getBadgeCount(state.lang)) || 0;
    } else {
      const userSongs = state.songs && Array.isArray(state.songs[state.lang])
        ? state.songs[state.lang].length
        : 0;
      const demoSongs = Array.isArray(window.LANORK_DEMO_SONGS)
        ? window.LANORK_DEMO_SONGS.filter((s) => (s.lang || 'en') === state.lang).length
        : 0;
      count = userSongs + demoSongs;
    }
    if (count > 0) {
      badge.textContent = String(count);
      badge.hidden = false;
    } else {
      badge.textContent = '';
      badge.hidden = true;
    }
  }

  function closeWordPopover() {
    const wasOpen = ui.popoverOpen;
    const onCloseCb = typeof ui.popoverOnClose === 'function' ? ui.popoverOnClose : null;
    ui.popoverOnClose = null;
    ui.popoverReqId += 1;
    const pop = document.getElementById('word-popover');
    if (pop) {
      pop.hidden = true;
      pop.innerHTML = '';
    }
    if (ui.popoverAnchor) {
      ui.popoverAnchor.classList.remove('is-tapped');
    }
    ui.popoverOpen = false;
    ui.popoverAnchor = null;

    if (wasOpen && onCloseCb) {
      try {
        onCloseCb();
      } catch (_) {
        // Callback hatası UI akışını bozmamalı
      }
    } else if (wasOpen && window.LanorkSongs && typeof window.LanorkSongs.onPopoverClosed === 'function') {
      window.LanorkSongs.onPopoverClosed();
    }
  }

  function openWordPopover(arg1, arg2 = null, arg3 = null, arg4 = null) {
    const pop = document.getElementById('word-popover');
    if (!pop || !arg1) return;

    let targetEl = null;
    let opts = null;

    if (typeof arg1 === 'string') {
      // İmza: openWordPopover(word, anchorEl, lang, opts)
      targetEl = arg2;
      const extra = (arg4 && typeof arg4 === 'object')
        ? arg4
        : (arg3 && typeof arg3 === 'object' ? arg3 : {});
      const langArg = typeof arg3 === 'string' ? arg3 : undefined;
      opts = Object.assign({ word: arg1, lang: langArg }, extra);
    } else {
      // İmza: openWordPopover(anchorEl) | openWordPopover(anchorEl, opts) | openWordPopover(anchorEl, word, lang, opts)
      targetEl = arg1;
      if (typeof arg2 === 'string') {
        opts = Object.assign(
          { word: arg2, lang: typeof arg3 === 'string' ? arg3 : undefined },
          (arg4 && typeof arg4 === 'object') ? arg4 : {}
        );
      } else if (arg2 && typeof arg2 === 'object') {
        opts = arg2;
      }
    }

    if (!targetEl) return;

    if (ui.popoverAnchor && ui.popoverAnchor !== targetEl) {
      ui.popoverAnchor.classList.remove('is-tapped');
    }

    const rawWord = (opts && opts.word)
      || (targetEl.getAttribute && targetEl.getAttribute('data-raw'))
      || (targetEl.getAttribute && targetEl.getAttribute('data-word'))
      || (targetEl.textContent || '').trim();
    const cleanWord = cleanLookupWord(rawWord);
    if (!cleanWord) return;

    const attrLang = targetEl.getAttribute && targetEl.getAttribute('data-lang');
    const lang = (opts && (opts.lang === 'en' || opts.lang === 'de'))
      ? opts.lang
      : ((attrLang === 'en' || attrLang === 'de') ? attrLang : state.lang);

    const level = (opts && opts.level)
      || (targetEl.getAttribute && targetEl.getAttribute('data-level'))
      || state.activeLevel;
    const storyId = (opts && opts.storyId)
      || (targetEl.getAttribute && targetEl.getAttribute('data-story'))
      || state.activeStoryId;
    const sentence = (opts && opts.sentence)
      || (targetEl.getAttribute && targetEl.getAttribute('data-sentence'))
      || '';

    // ZORUNLU: Kelimeye dokununca çeviri popover'ı açılır VE AYNI ANDA okunuşu hemen duyulur
    if (window.LanorkAudio && typeof window.LanorkAudio.speakWord === 'function') {
      window.LanorkAudio.speakWord(cleanWord, lang, false);
    }

    const localTr = (opts && typeof opts.tr === 'string' && opts.tr.trim())
      ? opts.tr.trim()
      : lookupWordLocal(cleanWord, lang);
    const shouldFetchOnline = !localTr && (typeof navigator === 'undefined' || navigator.onLine !== false);
    const initialTr = localTr || (shouldFetchOnline ? 'Çevriliyor...' : 'Sözlükte bulunamadı');
    const isSaved = findSavedWordIndex(cleanWord, lang) >= 0;

    if (targetEl.classList) {
      targetEl.classList.add('is-tapped');
    }
    ui.popoverAnchor = targetEl;
    ui.popoverOpen = true;
    ui.popoverOnClose = (opts && typeof opts.onClose === 'function') ? opts.onClose : null;
    ui.popoverScrollY = window.scrollY || window.pageYOffset || 0;
    const reqId = ++ui.popoverReqId;

    pop.innerHTML = `
      <div class="wp-head">
        <div>
          <div class="wp-word">${escapeHTML(cleanWord)}</div>
          <div class="wp-tr ${shouldFetchOnline ? 'is-loading' : ''}">${escapeHTML(initialTr)}</div>
        </div>
        <button type="button" class="wp-close" data-action="close-popover" aria-label="Kapat">✕</button>
      </div>
      <div class="wp-actions">
        <button type="button" class="wp-btn" data-action="wp-speak" data-word="${escapeHTML(cleanWord)}" data-lang="${escapeHTML(lang)}">🔊 Dinle</button>
        <button type="button" class="wp-btn ${isSaved ? 'is-saved' : ''}" data-action="wp-save"
          data-word="${escapeHTML(cleanWord)}"
          data-tr="${escapeHTML(localTr || '')}"
          data-lang="${escapeHTML(lang)}"
          data-level="${escapeHTML(level)}"
          data-story="${escapeHTML(storyId)}"
          data-sentence="${escapeHTML(sentence)}">${isSaved ? '★ Kaydedildi' : '⭐ Kaydet'}</button>
      </div>
    `;

    pop.hidden = false;
    positionWordPopover(pop, targetEl);

    if (shouldFetchOnline) {
      fetchOnlineTranslation(cleanWord, lang).then((translated) => {
        if (!ui.popoverOpen || ui.popoverReqId !== reqId) return;
        const trEl = pop.querySelector('.wp-tr');
        const saveBtn = pop.querySelector('[data-action="wp-save"]');
        const finalTr = translated || 'Sözlükte bulunamadı';
        if (trEl) {
          trEl.textContent = finalTr;
          trEl.classList.remove('is-loading');
        }
        if (saveBtn && translated) {
          saveBtn.setAttribute('data-tr', translated);
        }
        if (ui.popoverAnchor) {
          positionWordPopover(pop, ui.popoverAnchor);
        }
      });
    }
  }

  function positionWordPopover(pop, anchor) {
    if (!anchor || typeof anchor.getBoundingClientRect !== 'function') return;
    pop.style.position = 'fixed';
    pop.style.bottom = 'auto';
    pop.style.right = 'auto';
    pop.style.transform = 'none';
    const rect = anchor.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;

    let left = rect.left + rect.width / 2 - popRect.width / 2;
    left = Math.max(margin, Math.min(left, vw - popRect.width - margin));

    let top = rect.top - popRect.height - 10;
    if (top < margin) {
      top = rect.bottom + 10;
    }
    if (top + popRect.height > vh - 72) {
      top = Math.max(margin, vh - popRect.height - 76);
    }

    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  // Hızlı Başlangıç: Kelime listesi boşsa 7.009 kelimelik sözlükten seçili seviyeye ait 8 kelime öner
  function seedStarterWordsForLevel() {
    const levelCards = getLevelCards(state.activeLevel);
    const dict = getDictForLang(state.lang);
    const list = getSavedWords();
    const existing = new Set(list.map((w) => normalizeApostrophe(w.word).toLowerCase()));
    const added = [];
    const today = getLocalDateStr(0);

    for (const card of levelCards) {
      if (added.length >= 8) break;
      const html = card.tenses.present && card.tenses.present[state.lang];
      const plain = stripHtml(html);
      const tokens = plain.match(WORD_REGEX) || [];
      const meta = CARD_META_BY_ID.get(card.id);
      for (const tok of tokens) {
        const norm = normalizeApostrophe(tok).toLowerCase();
        if (norm.length < 4 || existing.has(norm)) continue;
        if (dict[norm]) {
          existing.add(norm);
          const item = {
            word: tok,
            tr: dict[norm],
            lang: state.lang,
            level: state.activeLevel,
            storyId: meta ? meta.story.storyId : state.activeStoryId,
            sentence: plain,
            step: 0,
            nextDue: today
          };
          list.push(item);
          added.push(item);
          break;
        }
      }
    }

    if (added.length) {
      saveState();
      updateVocabBadge();
      rebuildVocabSession();
      showToast(`${state.activeLevel} seviyesinden ${added.length} kelime eklendi!`);
      renderVocabView();
    } else {
      showToast('Eklenecek yeni kelime bulunamadı.');
    }
  }

  // =========================================================================
  // 10. KELİMELER SEKMESİ MANTIĞI (ODAK MODU: KART | 4 ŞIKLI TEST + İZOLE ARAMA)
  // =========================================================================
  function rebuildVocabSession() {
    const all = getSavedWords();
    const today = getLocalDateStr(0);
    const due = all.filter((w) => !isValidDateStr(w.nextDue) || w.nextDue <= today);
    const rest = all.filter((w) => isValidDateStr(w.nextDue) && w.nextDue > today);
    ui.vocabFcQueue = due.length ? due.slice() : rest.slice();
    ui.vocabFcRevealed = false;
    ui.vocabQuiz = null;
  }

  function handleVocabFlashcardGrade(isKnown) {
    if (!ui.vocabFcQueue.length) return;
    const item = ui.vocabFcQueue[0];
    const today = getLocalDateStr(0);

    if (!isKnown) {
      item.step = 0;
      item.nextDue = today;
      const shifted = ui.vocabFcQueue.shift();
      ui.vocabFcQueue.push(shifted);
      ui.vocabFcRevealed = false;
      saveState();
      updateVocabBadge();
      showToast('Tekrar kuyruğuna alındı');
      renderVocabView();
      return;
    }

    const nextStep = Math.min((item.step || 0) + 1, SRS_INTERVALS.length - 1);
    item.step = nextStep;
    item.nextDue = getLocalDateStr(SRS_INTERVALS[nextStep] || 1);
    ui.vocabFcQueue.shift();
    ui.vocabFcRevealed = false;
    saveState();
    updateVocabBadge();
    renderVocabView();
  }

  function buildVocabQuizQuestion(prevScore = 0, prevTotal = 0) {
    const saved = getSavedWords();
    if (!saved.length) return null;

    const item = saved[Math.floor(Math.random() * saved.length)];
    const correctTr = item.tr;
    const distractorMap = new Map();

    for (const other of shuffleArray(saved)) {
      if (distractorMap.size >= 3) break;
      const key = other.tr.toLowerCase();
      if (key !== correctTr.toLowerCase() && !distractorMap.has(key)) {
        distractorMap.set(key, other.tr);
      }
    }

    if (distractorMap.size < 3) {
      const dict = getDictForLang(state.lang);
      const keys = Object.keys(dict);
      let guard = 0;
      while (distractorMap.size < 3 && keys.length > 0 && guard < 120) {
        guard += 1;
        const rk = keys[Math.floor(Math.random() * keys.length)];
        const val = dict[rk];
        if (val && val.toLowerCase() !== correctTr.toLowerCase() && !distractorMap.has(val.toLowerCase())) {
          distractorMap.set(val.toLowerCase(), val);
        }
      }
    }

    return {
      item,
      options: shuffleArray([correctTr, ...Array.from(distractorMap.values()).slice(0, 3)]),
      picked: null,
      score: prevScore,
      total: prevTotal
    };
  }

  function handleVocabQuizPick(opt) {
    if (!ui.vocabQuiz || ui.vocabQuiz.picked !== null) return;
    ui.vocabQuiz.picked = opt;
    ui.vocabQuiz.total += 1;
    if (opt === ui.vocabQuiz.item.tr) {
      ui.vocabQuiz.score += 1;
    }
    renderVocabView();
  }

  // =========================================================================
  // 11. RENDER FONKSİYONLARI (RADİKAL SADELİK)
  // =========================================================================
  function renderTopBar() {
    document.body.setAttribute('data-lang', state.lang);

    const lockBtn = document.getElementById('btn-level-lock');
    if (lockBtn) {
      lockBtn.textContent = `${state.activeLevel} ▾`;
      lockBtn.setAttribute('aria-label', `Seviye: ${state.activeLevel}`);
    }

    const enBtn = document.getElementById('lang-toggle-en');
    const deBtn = document.getElementById('lang-toggle-de');
    if (enBtn) {
      const active = state.lang === 'en';
      enBtn.classList.toggle('is-active', active);
      enBtn.setAttribute('aria-pressed', String(active));
    }
    if (deBtn) {
      const active = state.lang === 'de';
      deBtn.classList.toggle('is-active', active);
      deBtn.setAttribute('aria-pressed', String(active));
    }

    // .progress-wrap: Sadece ui.tab === 'studio' iken görünür
    const pWrap = document.querySelector('.progress-wrap');
    if (pWrap) {
      pWrap.hidden = ui.tab !== 'studio';
    }

    const doneToday = getTodayLevelDoneCount();
    const goal = state.dailyGoal;
    const pct = Math.min(100, Math.round((doneToday / Math.max(1, goal)) * 100));

    const pText = document.getElementById('progress-text');
    if (pText) {
      pText.textContent = `${state.activeLevel} · Bugün ${doneToday}/${goal}`;
    }
    const pFill = document.getElementById('progress-fill');
    if (pFill) {
      pFill.style.width = `${pct}%`;
      if (pFill.parentElement) {
        pFill.parentElement.setAttribute('aria-valuenow', String(pct));
      }
    }
  }

  function renderNav() {
    const map = [
      { id: 'nav-studio', view: 'view-studio', key: 'studio' },
      { id: 'nav-stories', view: 'view-stories', key: 'stories' },
      { id: 'nav-vocab', view: 'view-vocab', key: 'vocab' },
      { id: 'nav-songs', view: 'view-songs', key: 'songs' }
    ];
    for (const item of map) {
      const active = ui.tab === item.key;
      const btn = document.getElementById(item.id);
      if (btn) {
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
        btn.setAttribute('aria-current', active ? 'page' : 'false');
      }
      const view = document.getElementById(item.view);
      if (view) {
        view.hidden = !active;
      }
    }
    updateVocabBadge();
    updateSongsBadge();
  }

  function hideLegacyStudioChrome() {
    const subbar = document.getElementById('studio-subbar');
    if (subbar) {
      subbar.innerHTML = '';
      subbar.hidden = true;
    }
    const dock = document.getElementById('audio-dock');
    if (dock) {
      dock.innerHTML = '';
      dock.hidden = true;
    }
  }

  function renderInlineTenseTabs() {
    return `
      <div class="card-tense-tabs" role="group" aria-label="Zaman sekmeleri">
        ${TENSES.map((t) => `
          <button type="button" class="tense-tab-btn ${ui.tense === t.key ? 'is-active' : ''}" data-action="set-tense" data-tense="${t.key}" aria-pressed="${ui.tense === t.key}">${t.label}</button>
        `).join('<span class="tense-dot" aria-hidden="true">·</span>')}
      </div>
    `;
  }

  function renderStudioStage() {
    const stage = document.getElementById('studio-stage');
    if (!stage) return;

    if (ui.studioMode === 'parallel') {
      renderParallelStage(stage);
      return;
    }
    renderCardStage(stage);
  }

  function renderCardStage(stage) {
    const card = getCurrentCard();
    const levelStats = getLevelStats(state.activeLevel, state.lang);

    // 1) Seviyenin 84 cümlesi tamamen bittiyse
    if (!card && isActiveLevelCompleted()) {
      const nextLvl = getNextLevel(state.activeLevel);
      stage.innerHTML = `
        <article class="studio-card done-state level-complete-state">
          <div class="done-badge">🏆 ${escapeHTML(state.activeLevel)} Tamamlandı</div>
          <h2 class="done-title">${escapeHTML(state.activeLevel)} Seviyesi Tamamlandı!</h2>
          <p class="done-desc">${escapeHTML(state.activeLevel)} seviyesindeki tüm <strong>${levelStats.total} cümleyi</strong> (${state.lang.toUpperCase()}) başarıyla bitirdin.</p>
          <div class="done-actions">
            ${nextLvl ? `<button type="button" class="btn-primary" data-action="unlock-next-level" data-level="${nextLvl}">${nextLvl} Seviyesine Geç →</button>` : ''}
            <button type="button" class="btn-secondary" data-action="set-studio-mode" data-mode="parallel">Paralel Okumaya Geç</button>
          </div>
        </article>
      `;
      return;
    }

    // 2) Günlük hedef tamamlandıysa (seviyede hâlâ kalan cümle var)
    if (!card) {
      const remaining = Math.max(0, levelStats.total - levelStats.completed);
      stage.innerHTML = `
        <article class="studio-card done-state">
          <div class="done-badge">✓ Günlük Hedef Tamam</div>
          <h2 class="done-title">Bugünkü ${escapeHTML(state.activeLevel)} hedefin tamamlandı!</h2>
          <p class="done-desc">${escapeHTML(state.activeLevel)} seviyesinde <strong>${levelStats.completed}/${levelStats.total}</strong> cümle tamamlandı (${remaining} cümle kaldı).</p>
          <div class="done-actions">
            <button type="button" class="btn-primary" data-action="add-extra" data-count="5">+5 Cümle (Sadece ${escapeHTML(state.activeLevel)})</button>
            <button type="button" class="btn-secondary" data-action="add-extra" data-count="1">+1 Cümle</button>
            <button type="button" class="btn-ghost" data-action="set-studio-mode" data-mode="parallel">Paralel Okumaya Geç</button>
          </div>
        </article>
      `;
      return;
    }

    // 3) Ultra-Sade Tek Kart
    const story = getStoryForCard(card.id);
    const storyTitle = story ? `H${story.storyNumber} · ${story.title}` : 'Hikâye';
    const tenseData = card.tenses[ui.tense] || card.tenses.present;
    const trText = tenseData ? tenseData.tr : '';
    const targetHtml = tenseData ? tenseData[state.lang] : '';
    const tenseLabel = getTenseLabel(ui.tense);
    const meta = { level: card.level, storyId: story ? story.storyId : state.activeStoryId, lang: state.lang };

    let bodyHtml = '';
    if (state.cardStyle === 'cloze') {
      const cs = ensureClozeState(card);
      const displayHtml = cs && cs.solved
        ? tokenizeHtmlSentence(targetHtml, meta)
        : tokenizeHtmlSentence(cs ? cs.maskedHtml : targetHtml, meta);

      bodyHtml = `
        <div class="card-tr">${escapeHTML(trText)}</div>
        <div class="card-target ${cs && cs.solved ? 'is-solved is-revealed' : ''}">${displayHtml}</div>
        ${cs && cs.supported ? `
          <div class="cloze-options" role="group" aria-label="Boşluk seçenekleri">
            ${cs.options.map((opt) => {
              const isCorrect = cs.solved && opt.toLowerCase() === cs.answer.toLowerCase();
              const isWrong = cs.wrongPicks.includes(opt);
              return `
                <button type="button" class="cloze-opt ${isCorrect ? 'is-correct' : ''} ${isWrong ? 'is-wrong' : ''}"
                  data-action="cloze-pick" data-option="${escapeHTML(opt)}"
                  ${cs.solved || isWrong ? 'disabled' : ''}>${escapeHTML(opt)}</button>
              `;
            }).join('')}
          </div>
        ` : ''}
        ${cs && cs.solved ? renderInlineTenseTabs() : ''}
      `;
    } else {
      const tokenizedTarget = tokenizeHtmlSentence(targetHtml, meta);
      bodyHtml = `
        <div class="card-tr">${escapeHTML(trText)}</div>
        ${ui.revealed ? `
          <div class="card-target is-revealed">${tokenizedTarget}</div>
          ${renderInlineTenseTabs()}
        ` : `
          <button type="button" class="card-hidden-mask" data-action="reveal-card">
            Çeviriyi görmek için dokun
          </button>
        `}
      `;
    }

    stage.innerHTML = `
      <article class="studio-card" data-card-id="${escapeHTML(card.id)}">
        <div class="card-header">
          <button type="button" class="card-story-link" data-action="set-studio-mode" data-mode="parallel" title="Paralel okumayı aç">
            <span class="card-story-text">${escapeHTML(storyTitle)}</span>
            <span aria-hidden="true">↗</span>
          </button>
          <div class="card-header-right">
            <button type="button" class="card-tense-pill" data-action="cycle-tense" title="Zamanı değiştir">${escapeHTML(tenseLabel)} ▾</button>
            <div class="card-more-wrap">
              <button type="button" class="card-more-btn ${ui.cardMenuOpen ? 'is-open' : ''}" data-action="toggle-card-menu" aria-haspopup="menu" aria-expanded="${ui.cardMenuOpen}" aria-label="Kart seçenekleri">⋯</button>
              ${ui.cardMenuOpen ? `
                <div class="card-more-menu" role="menu">
                  <button type="button" class="card-menu-item ${state.cardStyle === 'cloze' ? 'is-active' : ''}" role="menuitemcheckbox" aria-checked="${state.cardStyle === 'cloze'}" data-action="menu-toggle-cloze">
                    <span>Boşluk Doldur</span>
                    <span class="menu-check">${state.cardStyle === 'cloze' ? '✓' : ''}</span>
                  </button>
                  <button type="button" class="card-menu-item ${state.speedSlow ? 'is-active' : ''}" role="menuitemcheckbox" aria-checked="${state.speedSlow}" data-action="menu-toggle-speed">
                    <span>0.75x Yavaş</span>
                    <span class="menu-check">${state.speedSlow ? '✓' : ''}</span>
                  </button>
                  <button type="button" class="card-menu-item ${ui.loopEnabled ? 'is-active' : ''}" role="menuitemcheckbox" aria-checked="${ui.loopEnabled}" data-action="menu-toggle-loop">
                    <span>Döngü</span>
                    <span class="menu-check">${ui.loopEnabled ? '✓' : ''}</span>
                  </button>
                  <button type="button" class="card-menu-item" role="menuitem" data-action="set-studio-mode" data-mode="parallel">
                    <span>Paralel Okuma</span>
                    <span class="menu-check">↗</span>
                  </button>
                </div>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="card-body">
          ${bodyHtml}
        </div>

        ${ui.hintText ? `<div class="card-hint-box" role="note">💡 ${escapeHTML(ui.hintText)}</div>` : ''}
      </article>
    `;
  }

  function renderParallelStage(stage) {
    const story = getStoryById(state.activeStoryId);
    const cards = getStoryLevelCards(state.activeStoryId, state.activeLevel);
    const prog = getLangProgress();

    if (!story || !cards.length) {
      stage.innerHTML = `<div class="empty-state">Bu hikâye için ${escapeHTML(state.activeLevel)} cümlesi bulunamadı.</div>`;
      return;
    }

    const rowsHtml = cards.map((card, idx) => {
      const tenseData = card.tenses[ui.tense] || card.tenses.present;
      const targetHtml = tokenizeHtmlSentence(tenseData[state.lang], {
        level: card.level,
        storyId: story.storyId,
        lang: state.lang
      });
      const trVisible = state.showParallelTr || ui.parallelRevealedIds.has(card.id);
      const entry = prog[card.id];
      const inReview = Boolean(entry && entry.needsReview);
      const audioKey = `par:${card.id}`;

      return `
        <article class="parallel-item" data-par-card="${escapeHTML(card.id)}">
          <div class="par-head">
            <span class="par-idx">${idx + 1}/${cards.length}</span>
            <div class="par-actions">
              <button type="button" class="par-btn" data-action="par-speak" data-card-id="${escapeHTML(card.id)}" data-audio-key="${escapeHTML(audioKey)}" aria-label="Cümleyi dinle">🔊</button>
              <button type="button" class="par-btn ${inReview ? 'is-queued' : ''}" data-action="par-add-srs" data-card-id="${escapeHTML(card.id)}" aria-label="Tekrara ekle">
                ${inReview ? '✓ Tekrarda' : '🔖'}
              </button>
            </div>
          </div>
          <div class="par-target">${targetHtml}</div>
          ${trVisible
            ? `<div class="par-tr" data-action="par-toggle-tr" data-card-id="${escapeHTML(card.id)}">${escapeHTML(tenseData.tr)}</div>`
            : `<button type="button" class="par-tr-hidden" data-action="par-toggle-tr" data-card-id="${escapeHTML(card.id)}">👁 Türkçe çeviriyi göster</button>`
          }
        </article>
      `;
    }).join('');

    stage.innerHTML = `
      <div class="parallel-wrap">
        <div class="parallel-topbar">
          <button type="button" class="par-back-btn" data-action="set-studio-mode" data-mode="card">← Kartlara Dön</button>
          <div class="par-topbar-title" title="H${story.storyNumber} · ${escapeHTML(story.title)}">H${story.storyNumber} · ${escapeHTML(story.title)}</div>
          <button type="button" class="par-tr-toggle ${state.showParallelTr ? 'is-active' : ''}" data-action="toggle-parallel-tr" aria-pressed="${state.showParallelTr}">👁 TR</button>
        </div>

        <div class="parallel-subrow">
          ${renderInlineTenseTabs()}
          <button type="button" class="par-btn par-listen-all" data-action="par-play-all" data-audio-key="seq:all" data-label-idle="▶ Tümünü Dinle" data-label-playing="⏸ Durdur">▶ Tümünü Dinle</button>
        </div>

        <div class="parallel-list">${rowsHtml}</div>
      </div>
    `;
  }

  function renderStudioActions() {
    const el = document.getElementById('studio-actions');
    if (!el) return;

    // Paralel Okuma alt barı: [ ◀ ] [ Bu Hikâyeyi Kartla Çalış ] [ ▶ ]
    if (ui.studioMode === 'parallel') {
      el.innerHTML = `
        <button type="button" class="btn-secondary btn-icon-sq" data-action="story-prev" aria-label="Önceki hikâye">◀</button>
        <button type="button" class="btn-primary btn-grow" data-action="study-story-cards">Bu Hikâyeyi Kartla Çalış</button>
        <button type="button" class="btn-secondary btn-icon-sq" data-action="story-next" aria-label="Sonraki hikâye">▶</button>
      `;
      return;
    }

    const card = getCurrentCard();
    if (!card) {
      el.innerHTML = '';
      return;
    }

    const audioKey = `card:${card.id}:${ui.tense}:${state.lang}`;

    if (state.cardStyle === 'cloze') {
      const cs = ensureClozeState(card);
      if (cs && !cs.solved) {
        el.innerHTML = `
          <button type="button" class="btn-secondary" data-action="play-card-audio" data-audio-key="${escapeHTML(audioKey)}" data-label-idle="🔊 Dinle" data-label-playing="⏸ Durdur">🔊 Dinle</button>
          <button type="button" class="btn-primary btn-grow" data-action="cloze-reveal">Cevabı Göster</button>
        `;
        return;
      }
      el.innerHTML = `
        <button type="button" class="btn-secondary btn-icon-sq" data-action="play-card-audio" data-audio-key="${escapeHTML(audioKey)}" data-label-idle="🔊" data-label-playing="⏸" aria-label="Cümleyi dinle">🔊</button>
        <button type="button" class="btn-hard btn-grow" data-action="grade-hard">Tekrarla</button>
        <button type="button" class="btn-good btn-grow" data-action="grade-good">Tamamladım ✓</button>
      `;
      return;
    }

    // Pasif Mod: Kapalıyken [ 🔊 Dinle ] + [ Çeviriyi Göster ]; açılınca [ 🔊 ] + [ Tekrarla ] + [ Tamamladım ✓ ]
    if (!ui.revealed) {
      el.innerHTML = `
        <button type="button" class="btn-secondary" data-action="play-card-audio" data-audio-key="${escapeHTML(audioKey)}" data-label-idle="🔊 Dinle" data-label-playing="⏸ Durdur">🔊 Dinle</button>
        <button type="button" class="btn-primary btn-grow" data-action="reveal-card">Çeviriyi Göster</button>
      `;
    } else {
      el.innerHTML = `
        <button type="button" class="btn-secondary btn-icon-sq" data-action="play-card-audio" data-audio-key="${escapeHTML(audioKey)}" data-label-idle="🔊" data-label-playing="⏸" aria-label="Cümleyi dinle">🔊</button>
        <button type="button" class="btn-hard btn-grow" data-action="grade-hard">Tekrarla</button>
        <button type="button" class="btn-good btn-grow" data-action="grade-good">Tamamladım ✓</button>
      `;
    }
  }

  function renderStoriesView() {
    const view = document.getElementById('view-stories');
    if (!view) return;

    const lvlStats = getLevelStats(state.activeLevel, state.lang);
    const cardsHtml = STORIES.map((story) => {
      const st = getStoryStats(story.storyId, state.activeLevel, state.lang);
      const lvlPct = Math.round((st.levelDone / Math.max(1, st.levelTotal)) * 100);
      const isCurrent = story.storyId === state.activeStoryId;

      return `
        <article class="story-card story-card-clickable ${isCurrent ? 'is-current' : ''}" role="button" tabindex="0" data-action="open-story" data-story-id="${escapeHTML(story.storyId)}" data-mode="parallel">
          <div class="story-card-head">
            <span class="story-num">H${story.storyNumber}</span>
            <span class="story-progress-pill">${st.levelDone}/${st.levelTotal} ${escapeHTML(state.activeLevel)}</span>
          </div>
          <h3 class="story-card-title">${escapeHTML(story.title)}</h3>
          ${story.subtitle ? `<p class="story-card-sub">${escapeHTML(story.subtitle)}</p>` : ''}
          <div class="story-card-bars">
            <div class="mini-bar"><div class="mini-bar-fill" style="width:${lvlPct}%"></div></div>
            <span class="story-all-meta">${lvlPct}%</span>
          </div>
        </article>
      `;
    }).join('');

    view.innerHTML = `
      <div class="stories-header">
        <div>
          <h2 class="view-title">21 Hikâye</h2>
          <p class="view-sub">${escapeHTML(state.activeLevel)} seviyesi · ${lvlStats.completed}/${lvlStats.total} cümle tamamlandı</p>
        </div>
      </div>
      <div class="stories-grid">${cardsHtml}</div>
    `;
  }

  function buildVocabListHtml() {
    const saved = getSavedWords();
    const q = ui.vocabSearch.trim().toLowerCase();
    const filtered = q
      ? saved.filter((w) => w.word.toLowerCase().includes(q) || w.tr.toLowerCase().includes(q))
      : saved;
    const today = getLocalDateStr(0);

    if (!filtered.length) {
      return '<div class="empty-state">Aramana uygun kelime bulunamadı.</div>';
    }

    return filtered.map((w) => {
      const isDue = !isValidDateStr(w.nextDue) || w.nextDue <= today;
      return `
        <div class="vocab-row">
          <div class="vocab-row-main">
            <div class="vocab-row-top">
              <strong>${escapeHTML(w.word)}</strong>
              <span class="badge-level">${escapeHTML(w.level || state.activeLevel)}</span>
              ${isDue ? '<span class="badge-due">Tekrar</span>' : ''}
            </div>
            <div class="vocab-row-tr">${escapeHTML(w.tr)}</div>
          </div>
          <div class="vocab-row-actions">
            <button type="button" class="par-btn" data-action="vocab-speak" data-word="${escapeHTML(w.word)}" aria-label="Dinle">🔊</button>
            <button type="button" class="par-btn" data-action="vocab-delete" data-word="${escapeHTML(w.word)}" aria-label="Sil">🗑</button>
          </div>
        </div>
      `;
    }).join('');
  }

  // İzole arama: Sadece listeyi günceller, arama kutusu asla odak kaybetmez!
  function renderVocabListOnly() {
    const listEl = document.getElementById('vocab-list-container');
    if (listEl) {
      listEl.innerHTML = buildVocabListHtml();
    }
  }

  function renderVocabView() {
    const view = document.getElementById('view-vocab');
    if (!view) return;

    const saved = getSavedWords();
    const dueCount = getDueVocabWords().length;

    // Kelime yoksa sade başlangıç ekranı
    if (!saved.length) {
      ui.vocabFocusMode = false;
      view.innerHTML = `
        <div class="vocab-header">
          <div>
            <h2 class="view-title">Kelimeler (${state.lang.toUpperCase()})</h2>
            <p class="view-sub">Henüz kayıtlı kelime yok</p>
          </div>
        </div>
        <div class="empty-vocab-card">
          <h3>İlk kelimelerini ekle</h3>
          <p>Cümlelerde veya şarkılarda herhangi bir kelimeye dokunup <strong>⭐ Kaydet</strong> diyebilir ya da ${escapeHTML(state.activeLevel)} için hazır setle başlayabilirsin.</p>
          <button type="button" class="btn-primary" data-action="seed-starter-vocab">${escapeHTML(state.activeLevel)} İçin 8 Kelime Ekle</button>
        </div>
      `;
      return;
    }

    // Odak Modu (Tekrar Et'e basıldığında açılır: Kart | 4 Şıklı Test)
    if (ui.vocabFocusMode) {
      let focusBody = '';
      if (ui.vocabFocusTab === 'flashcard') {
        if (!ui.vocabFcQueue.length) {
          focusBody = `
            <div class="vocab-done-card">
              <h3>✓ Bugünkü kelime tekrarların tamam!</h3>
              <p>Tüm kayıtlı kelimeleri tekrar gözden geçirmek ister misin?</p>
              <button type="button" class="btn-secondary" data-action="vocab-fc-restart">Tümünü Tekrar Çalış</button>
            </div>
          `;
        } else {
          const item = ui.vocabFcQueue[0];
          focusBody = `
            <article class="vocab-fc-card">
              <div class="vfc-meta">
                <span class="badge-level">${escapeHTML(item.level || state.activeLevel)}</span>
                <span>Kalan: ${ui.vocabFcQueue.length}</span>
              </div>
              <div class="vfc-word-row">
                <div class="vfc-word">${escapeHTML(item.word)}</div>
                <button type="button" class="par-btn" data-action="vocab-speak" data-word="${escapeHTML(item.word)}" aria-label="Telaffuzu dinle">🔊</button>
              </div>
              ${ui.vocabFcRevealed ? `
                <div class="vfc-tr">${escapeHTML(item.tr)}</div>
                ${item.sentence ? `<p class="vfc-sentence">“${escapeHTML(item.sentence)}”</p>` : ''}
                <div class="vfc-actions">
                  <button type="button" class="btn-hard" data-action="vocab-fc-hard">Tekrar Et</button>
                  <button type="button" class="btn-good" data-action="vocab-fc-good">Biliyorum ✓</button>
                </div>
              ` : `
                <button type="button" class="btn-primary btn-full" data-action="vocab-fc-reveal">Anlamını Göster</button>
              `}
            </article>
          `;
        }
      } else {
        if (!ui.vocabQuiz) {
          ui.vocabQuiz = buildVocabQuizQuestion(0, 0);
        }
        const q = ui.vocabQuiz;
        focusBody = `
          <article class="vocab-quiz-card">
            <div class="vfc-meta">
              <span class="badge-level">${escapeHTML(q.item.level || state.activeLevel)}</span>
              <span>Skor: ${q.score} / ${q.total}</span>
            </div>
            <div class="vfc-word-row">
              <div class="vfc-word">${escapeHTML(q.item.word)}</div>
              <button type="button" class="par-btn" data-action="vocab-speak" data-word="${escapeHTML(q.item.word)}" aria-label="Telaffuzu dinle">🔊</button>
            </div>
            <div class="quiz-options">
              ${q.options.map((opt) => {
                let cls = 'quiz-opt';
                if (q.picked !== null) {
                  if (opt === q.item.tr) cls += ' is-correct';
                  else if (opt === q.picked) cls += ' is-wrong';
                }
                return `
                  <button type="button" class="${cls}" data-action="vocab-quiz-pick" data-opt="${escapeHTML(opt)}" ${q.picked !== null ? 'disabled' : ''}>${escapeHTML(opt)}</button>
                `;
              }).join('')}
            </div>
            ${q.picked !== null ? `
              <div class="quiz-feedback">
                ${q.picked === q.item.tr ? '✓ Doğru!' : `✕ Doğru cevap: ${escapeHTML(q.item.tr)}`}
              </div>
              <button type="button" class="btn-primary btn-full" data-action="vocab-quiz-next">Sonraki Soru →</button>
            ` : ''}
          </article>
        `;
      }

      view.innerHTML = `
        <div class="vocab-focus-bar">
          <button type="button" class="par-back-btn" data-action="vocab-exit-focus">← Listeye Dön</button>
          <div class="segment-switch vocab-focus-switch" role="tablist" aria-label="Çalışma modu">
            <button type="button" class="seg-btn ${ui.vocabFocusTab === 'flashcard' ? 'is-active' : ''}" data-action="set-vocab-focus-tab" data-ftab="flashcard" role="tab" aria-selected="${ui.vocabFocusTab === 'flashcard'}">Kart</button>
            <button type="button" class="seg-btn ${ui.vocabFocusTab === 'quiz' ? 'is-active' : ''}" data-action="set-vocab-focus-tab" data-ftab="quiz" role="tab" aria-selected="${ui.vocabFocusTab === 'quiz'}">4 Şıklı Test</button>
          </div>
        </div>
        <div class="vocab-body">${focusBody}</div>
      `;
      return;
    }

    // Varsayılan Kelimeler Görünümü: Tek net "Tekrar Et (N)" butonu + İzole arama + Kompakt liste
    const reviewCount = dueCount > 0 ? dueCount : saved.length;
    view.innerHTML = `
      <div class="vocab-header">
        <div>
          <h2 class="view-title">Kelimeler (${state.lang.toUpperCase()})</h2>
          <p class="view-sub">${saved.length} kayıtlı · ${dueCount} tekrar bekliyor</p>
        </div>
      </div>

      <button type="button" class="btn-primary btn-full vocab-cta-btn" data-action="vocab-start-focus">
        Tekrar Et (${reviewCount})
      </button>

      <div class="vocab-search-row">
        <input type="search" class="vocab-search-input" id="vocab-search-input" placeholder="Kelime veya anlam ara..." value="${escapeHTML(ui.vocabSearch)}" autocomplete="off">
      </div>

      <div id="vocab-list-container" class="vocab-list">
        ${buildVocabListHtml()}
      </div>
    `;
  }

  function renderSongsView() {
    const view = document.getElementById('view-songs');
    if (!view) return;
    if (window.LanorkSongs && typeof window.LanorkSongs.render === 'function') {
      window.LanorkSongs.render(view);
    } else {
      view.innerHTML = '<div class="empty-state">Şarkılar modülü yükleniyor...</div>';
    }
  }

  function renderAll() {
    renderTopBar();
    renderNav();
    hideLegacyStudioChrome();
    if (ui.tab === 'studio') {
      renderStudioStage();
      renderStudioActions();
    } else if (ui.tab === 'stories') {
      renderStoriesView();
    } else if (ui.tab === 'vocab') {
      renderVocabView();
    } else if (ui.tab === 'songs') {
      renderSongsView();
    }
    syncAudioUI();
  }

  // =========================================================================
  // 12. MODALLAR (#level-modal ve #settings-modal) & TOAST
  // =========================================================================
  function openLevelModal() {
    const modal = document.getElementById('level-modal');
    if (!modal) return;
    closeWordPopover();
    ui.cardMenuOpen = false;

    const rows = LEVELS.map((lvl) => {
      const st = getLevelStats(lvl, state.lang);
      const pct = Math.round((st.completed / Math.max(1, st.total)) * 100);
      const active = lvl === state.activeLevel;
      return `
        <button type="button" class="level-option ${active ? 'is-active' : ''}" data-action="select-level" data-level="${lvl}">
          <div class="lo-left">
            <span class="lo-code">${lvl}</span>
            <span class="lo-name">${LEVEL_NAMES[lvl] || ''}</span>
          </div>
          <div class="lo-right">
            <span class="lo-count">${st.completed}/${st.total}</span>
            <div class="mini-bar"><div class="mini-bar-fill" style="width:${pct}%"></div></div>
          </div>
        </button>
      `;
    }).join('');

    modal.innerHTML = `
      <div class="modal-backdrop" data-action="close-modals">
        <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Seviye Seçimi">
          <div class="modal-head">
            <h3>Seviye Seçimi</h3>
            <button type="button" class="wp-close" data-action="close-modals" aria-label="Kapat">✕</button>
          </div>
          <p class="modal-note">Seçtiğin seviye tüm uygulamayı kilitler; kartlar, günlük hedef ve tekrarlar yalnızca bu seviyeden gelir.</p>
          <div class="level-grid">${rows}</div>
        </div>
      </div>
    `;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
  }

  function openSettingsModal() {
    const modal = document.getElementById('settings-modal');
    if (!modal) return;
    closeWordPopover();
    ui.cardMenuOpen = false;
    ui.resetConfirmArmed = false;

    const goalButtons = ALLOWED_GOALS.map((g) => `
      <button type="button" class="pill-opt ${state.dailyGoal === g ? 'is-active' : ''}" data-action="set-goal" data-goal="${g}">${g}</button>
    `).join('');

    modal.innerHTML = `
      <div class="modal-backdrop" data-action="close-modals">
        <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Ayarlar">
          <div class="modal-head">
            <h3>Ayarlar</h3>
            <button type="button" class="wp-close" data-action="close-modals" aria-label="Kapat">✕</button>
          </div>
          <div class="settings-list">
            <div class="setting-row">
              <div>
                <div class="setting-title">Günlük Cümle Hedefi</div>
                <div class="setting-desc">Aktif seviyedeki günlük yeni cümle sayısı</div>
              </div>
              <div class="pill-group">${goalButtons}</div>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-title">Yavaş Ses (0.75x)</div>
                <div class="setting-desc">Telaffuzu daha anlaşılır hızda dinle</div>
              </div>
              <button type="button" class="switch-btn ${state.speedSlow ? 'is-on' : ''}" data-action="toggle-speed" aria-pressed="${state.speedSlow}">${state.speedSlow ? 'Açık' : 'Kapalı'}</button>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-title">Otomatik Seslendir</div>
                <div class="setting-desc">Yeni kartta veya boşluk çözülünce otomatik oku</div>
              </div>
              <button type="button" class="switch-btn ${state.autoPlay ? 'is-on' : ''}" data-action="toggle-autoplay" aria-pressed="${state.autoPlay}">${state.autoPlay ? 'Açık' : 'Kapalı'}</button>
            </div>

            <div class="setting-row">
              <div>
                <div class="setting-title">Uygulamayı Güncelle</div>
                <div class="setting-desc">En son sürümü sunucudan anında yükler</div>
              </div>
              <button type="button" class="btn-secondary" data-action="app-update">🔄 Güncelle</button>
            </div>

            <div class="setting-row setting-danger">
              <div>
                <div class="setting-title">İlerlemeyi Sıfırla (${state.lang.toUpperCase()})</div>
                <div class="setting-desc">Yalnızca aktif dildeki cümle ilerlemesini temizler</div>
              </div>
              <button type="button" class="btn-danger" data-action="reset-lang-progress">Sıfırla</button>
            </div>
          </div>
        </div>
      </div>
    `;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    const btn = document.getElementById('btn-settings');
    if (btn) btn.setAttribute('aria-expanded', 'true');
  }

  function closeModals() {
    const levelModal = document.getElementById('level-modal');
    if (levelModal) {
      levelModal.hidden = true;
      levelModal.setAttribute('aria-hidden', 'true');
      levelModal.innerHTML = '';
    }
    const settingsModal = document.getElementById('settings-modal');
    if (settingsModal) {
      settingsModal.hidden = true;
      settingsModal.setAttribute('aria-hidden', 'true');
      settingsModal.innerHTML = '';
    }
    const btn = document.getElementById('btn-settings');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    ui.resetConfirmArmed = false;
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = String(message || '');
    toast.classList.add('is-visible');
    if (ui.toastTimer) clearTimeout(ui.toastTimer);
    ui.toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2400);
  }

  // =========================================================================
  // 13. NAVİGASYON VE DURUM DEĞİŞİKLİĞİ İŞLEYİCİLERİ
  // =========================================================================
  function setLanguage(lang) {
    if (lang !== 'en' && lang !== 'de') return;
    if (state.lang === lang) return;
    stopAudio();
    stopSongsAudio();
    closeWordPopover();
    state.lang = lang;
    ui.extraQuota = 0;
    ui.cardMenuOpen = false;
    ui.vocabFocusMode = false;
    saveState();
    buildSessionQueue(0);
    rebuildVocabSession();
    renderAll();
    if (window.LanorkSongs && typeof window.LanorkSongs.onLangChanged === 'function') {
      window.LanorkSongs.onLangChanged(lang, ui.tab === 'songs');
    }
    showToast(lang === 'de' ? 'Almanca (DE) aktif' : 'İngilizce (EN) aktif');
  }

  function setLevel(level) {
    if (!LEVELS.includes(level)) return;
    stopAudio();
    closeWordPopover();
    state.activeLevel = level;
    ui.extraQuota = 0;
    ui.focusStoryId = null;
    ui.cardMenuOpen = false;
    ui.parallelRevealedIds.clear();
    saveState();
    buildSessionQueue(0);
    closeModals();
    renderAll();
    showToast(`Seviye: ${level}`);
  }

  function setTab(tab) {
    if (!['studio', 'stories', 'vocab', 'songs'].includes(tab)) return;
    stopAudio();
    if (tab !== 'songs') {
      stopSongsAudio();
    }
    closeWordPopover();
    ui.cardMenuOpen = false;
    ui.tab = tab;
    if (tab === 'vocab') {
      rebuildVocabSession();
    }
    renderAll();
  }

  function stepStory(delta) {
    if (!STORIES.length) return;
    stopAudio();
    closeWordPopover();
    const curIdx = STORIES.findIndex((s) => s.storyId === state.activeStoryId);
    const nextIdx = (curIdx + delta + STORIES.length) % STORIES.length;
    state.activeStoryId = STORIES[nextIdx].storyId;
    ui.parallelRevealedIds.clear();
    saveState();
    renderAll();
  }

  function openStoryInStudio(storyId, mode = 'parallel') {
    if (!STORY_BY_ID.has(storyId)) return;
    stopAudio();
    stopSongsAudio();
    closeWordPopover();
    state.activeStoryId = storyId;
    ui.focusStoryId = storyId;
    ui.studioMode = mode === 'card' ? 'card' : 'parallel';
    ui.tab = 'studio';
    ui.cardMenuOpen = false;
    ui.parallelRevealedIds.clear();
    saveState();
    if (ui.studioMode === 'card') {
      buildSessionQueue(0);
    }
    renderAll();
  }

  function cycleTense() {
    const idx = TENSES.findIndex((t) => t.key === ui.tense);
    const next = TENSES[(idx + 1 + TENSES.length) % TENSES.length];
    stopAudio();
    closeWordPopover();
    ui.tense = next.key;
    ui.clozeState = null;
    renderStudioStage();
    renderStudioActions();
    syncAudioUI();
  }

  function addParallelCardToSRS(cardId) {
    if (!CARD_META_BY_ID.has(cardId)) return;
    const prog = getLangProgress();
    const prev = prog[cardId];
    const today = getLocalDateStr(0);

    if (prev && prev.needsReview) {
      showToast('Bu cümle zaten bugünkü tekrar kuyruğunda.');
      return;
    }

    prog[cardId] = {
      step: 0,
      nextDue: today,
      doneCount: prev && Number.isFinite(Number(prev.doneCount)) ? Number(prev.doneCount) : 0,
      needsReview: true
    };
    saveState();
    buildSessionQueue(0);
    renderStudioStage();
    showToast('Bugünkü SRS tekrar kuyruğuna eklendi 🔖');
  }

  // =========================================================================
  // 14. OLAY DİNLEYİCİLERİ (TEK MERKEZLİ DELEGASYON)
  // =========================================================================
  function bindEvents() {
    const lockBtn = document.getElementById('btn-level-lock');
    if (lockBtn) lockBtn.addEventListener('click', openLevelModal);

    const enBtn = document.getElementById('lang-toggle-en');
    if (enBtn) enBtn.addEventListener('click', () => setLanguage('en'));

    const deBtn = document.getElementById('lang-toggle-de');
    if (deBtn) deBtn.addEventListener('click', () => setLanguage('de'));

    const settingsBtn = document.getElementById('btn-settings');
    if (settingsBtn) settingsBtn.addEventListener('click', openSettingsModal);

    const navStudio = document.getElementById('nav-studio');
    if (navStudio) navStudio.addEventListener('click', () => setTab('studio'));

    const navStories = document.getElementById('nav-stories');
    if (navStories) navStories.addEventListener('click', () => setTab('stories'));

    const navVocab = document.getElementById('nav-vocab');
    if (navVocab) navVocab.addEventListener('click', () => setTab('vocab'));

    const navSongs = document.getElementById('nav-songs');
    if (navSongs) navSongs.addEventListener('click', () => setTab('songs'));

    // Global tıklama delegasyonu
    document.addEventListener('click', (e) => {
      const target = e.target;

      // 1) Kelime dokunma (.word-tok) — hem çeviri hem anında telaffuz!
      const wordTok = target.closest('.word-tok');
      if (wordTok) {
        e.stopPropagation();
        openWordPopover(wordTok);
        return;
      }

      // 2) Popover dışına tıklayınca kapat
      if (
        ui.popoverOpen &&
        !target.closest('#word-popover') &&
        !(ui.popoverAnchor && (target === ui.popoverAnchor || ui.popoverAnchor.contains(target)))
      ) {
        closeWordPopover();
      }

      // 3) Kart taşma menüsü (⋯) dışına tıklayınca kapat
      if (ui.cardMenuOpen && !target.closest('.card-more-wrap')) {
        ui.cardMenuOpen = false;
        renderStudioStage();
      }

      // 4) data-action işleyicisi
      const actionEl = target.closest('[data-action]');
      if (!actionEl) return;

      const action = actionEl.getAttribute('data-action');

      if (action === 'close-modals') {
        if (actionEl.classList.contains('modal-backdrop') && target !== actionEl) return;
        closeModals();
        return;
      }

      switch (action) {
        case 'close-popover':
          closeWordPopover();
          break;

        case 'wp-speak':
          speakWordAudio(
            actionEl.getAttribute('data-word'),
            actionEl.getAttribute('data-lang') || state.lang,
            false
          );
          break;

        case 'app-update': {
          showToast('Güncelleniyor...');
          const clearCaches = ('caches' in window)
            ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))).catch(() => {})
            : Promise.resolve();
          const clearSw = ('serviceWorker' in navigator)
            ? navigator.serviceWorker.getRegistrations().then((rs) => Promise.all(rs.map((r) => r.unregister()))).catch(() => {})
            : Promise.resolve();
          Promise.all([clearCaches, clearSw]).finally(() => {
            window.location.reload();
          });
          break;
        }

        case 'wp-save': {
          const savedNow = toggleSaveWord({
            word: actionEl.getAttribute('data-word'),
            tr: actionEl.getAttribute('data-tr'),
            lang: actionEl.getAttribute('data-lang') || state.lang,
            level: actionEl.getAttribute('data-level'),
            storyId: actionEl.getAttribute('data-story'),
            sentence: actionEl.getAttribute('data-sentence')
          });
          actionEl.classList.toggle('is-saved', savedNow);
          actionEl.textContent = savedNow ? '★ Kaydedildi' : '⭐ Kaydet';
          break;
        }

        case 'select-level':
        case 'unlock-next-level':
          setLevel(actionEl.getAttribute('data-level'));
          break;

        case 'set-studio-mode': {
          const mode = actionEl.getAttribute('data-mode');
          if (mode === 'card' || mode === 'parallel') {
            stopAudio();
            closeWordPopover();
            ui.cardMenuOpen = false;
            ui.studioMode = mode;
            if (mode === 'card' && !ui.queue.length) {
              buildSessionQueue(0);
            }
            renderAll();
          }
          break;
        }

        case 'study-story-cards':
          openStoryInStudio(state.activeStoryId, 'card');
          break;

        case 'cycle-tense':
          cycleTense();
          break;

        case 'toggle-card-menu':
          e.stopPropagation();
          ui.cardMenuOpen = !ui.cardMenuOpen;
          renderStudioStage();
          break;

        case 'menu-toggle-cloze':
          state.cardStyle = state.cardStyle === 'cloze' ? 'passive' : 'cloze';
          ui.revealed = false;
          ui.clozeState = null;
          ui.hintText = '';
          ui.cardMenuOpen = false;
          saveState();
          renderStudioStage();
          renderStudioActions();
          showToast(state.cardStyle === 'cloze' ? 'Boşluk Doldur modu açık' : 'Standart kart modu');
          break;

        case 'menu-toggle-speed':
          state.speedSlow = !state.speedSlow;
          ui.cardMenuOpen = false;
          saveState();
          renderStudioStage();
          showToast(state.speedSlow ? 'Ses hızı: 0.75x (Yavaş)' : 'Ses hızı: 1.0x (Normal)');
          break;

        case 'menu-toggle-loop':
          ui.loopEnabled = !ui.loopEnabled;
          if (!ui.loopEnabled) clearLoopTimer();
          ui.cardMenuOpen = false;
          renderStudioStage();
          showToast(ui.loopEnabled ? 'Döngü açık 🔁' : 'Döngü kapalı');
          break;

        case 'set-tense': {
          const tense = actionEl.getAttribute('data-tense');
          if (TENSES.some((t) => t.key === tense)) {
            stopAudio();
            closeWordPopover();
            ui.tense = tense;
            ui.clozeState = null;
            renderStudioStage();
            renderStudioActions();
            syncAudioUI();
          }
          break;
        }

        case 'play-card-audio':
          playCurrentCardAudio(true);
          break;

        case 'reveal-card':
          ui.revealed = true;
          ui.cardMenuOpen = false;
          renderStudioStage();
          renderStudioActions();
          syncAudioUI();
          if (state.autoPlay) playCurrentCardAudio(false);
          break;

        case 'cloze-pick':
          handleClozePick(actionEl.getAttribute('data-option') || '');
          break;

        case 'cloze-reveal': {
          const card = getCurrentCard();
          const cs = ensureClozeState(card);
          if (cs) {
            cs.solved = true;
            cs.picked = cs.answer;
            ui.revealed = true;
            renderStudioStage();
            renderStudioActions();
            syncAudioUI();
            if (state.autoPlay) playCurrentCardAudio(false);
          }
          break;
        }

        case 'grade-hard':
          handleGradeHard(getCurrentCard());
          break;

        case 'grade-good':
          handleGradeGood(getCurrentCard());
          break;

        case 'add-extra':
          requestExtraCards(Number(actionEl.getAttribute('data-count')) || 1);
          break;

        case 'story-prev':
          stepStory(-1);
          break;

        case 'story-next':
          stepStory(1);
          break;

        case 'toggle-parallel-tr':
          state.showParallelTr = !state.showParallelTr;
          ui.parallelRevealedIds.clear();
          saveState();
          renderStudioStage();
          syncAudioUI();
          break;

        case 'par-toggle-tr': {
          const cid = actionEl.getAttribute('data-card-id');
          if (cid) {
            if (ui.parallelRevealedIds.has(cid)) {
              ui.parallelRevealedIds.delete(cid);
            } else {
              ui.parallelRevealedIds.add(cid);
            }
            renderStudioStage();
            syncAudioUI();
          }
          break;
        }

        case 'par-speak': {
          const cid = actionEl.getAttribute('data-card-id');
          const meta = CARD_META_BY_ID.get(cid);
          if (meta && meta.card.tenses[ui.tense]) {
            speakSingleSentence(meta.card.tenses[ui.tense][state.lang], `par:${cid}`, false);
          }
          break;
        }

        case 'par-play-all':
          playParallelSequence();
          break;

        case 'par-add-srs':
          addParallelCardToSRS(actionEl.getAttribute('data-card-id'));
          break;

        case 'open-story':
          openStoryInStudio(
            actionEl.getAttribute('data-story-id'),
            actionEl.getAttribute('data-mode') || 'parallel'
          );
          break;

        case 'seed-starter-vocab':
          seedStarterWordsForLevel();
          break;

        case 'vocab-start-focus':
          rebuildVocabSession();
          ui.vocabFocusMode = true;
          ui.vocabFocusTab = 'flashcard';
          renderVocabView();
          break;

        case 'vocab-exit-focus':
          ui.vocabFocusMode = false;
          renderVocabView();
          break;

        case 'set-vocab-focus-tab': {
          const ftab = actionEl.getAttribute('data-ftab');
          if (ftab === 'flashcard' || ftab === 'quiz') {
            ui.vocabFocusTab = ftab;
            if (ftab === 'quiz' && !ui.vocabQuiz) {
              ui.vocabQuiz = buildVocabQuizQuestion(0, 0);
            }
            renderVocabView();
          }
          break;
        }

        case 'vocab-speak':
          speakWordAudio(actionEl.getAttribute('data-word'), state.lang, false);
          break;

        case 'vocab-fc-reveal':
          ui.vocabFcRevealed = true;
          renderVocabView();
          break;

        case 'vocab-fc-hard':
          handleVocabFlashcardGrade(false);
          break;

        case 'vocab-fc-good':
          handleVocabFlashcardGrade(true);
          break;

        case 'vocab-fc-restart':
          ui.vocabFcQueue = getSavedWords().slice();
          ui.vocabFcRevealed = false;
          renderVocabView();
          break;

        case 'vocab-quiz-pick':
          handleVocabQuizPick(actionEl.getAttribute('data-opt') || '');
          break;

        case 'vocab-quiz-next':
          ui.vocabQuiz = buildVocabQuizQuestion(
            ui.vocabQuiz ? ui.vocabQuiz.score : 0,
            ui.vocabQuiz ? ui.vocabQuiz.total : 0
          );
          renderVocabView();
          break;

        case 'vocab-delete': {
          const w = actionEl.getAttribute('data-word');
          const idx = findSavedWordIndex(w);
          if (idx >= 0) {
            getSavedWords().splice(idx, 1);
            saveState();
            updateVocabBadge();
            rebuildVocabSession();
            renderVocabView();
            showToast(`"${w}" silindi.`);
          }
          break;
        }

        case 'set-goal': {
          const g = Number(actionEl.getAttribute('data-goal'));
          if (ALLOWED_GOALS.includes(g)) {
            state.dailyGoal = g;
            saveState();
            buildSessionQueue(0);
            openSettingsModal();
            renderAll();
          }
          break;
        }

        case 'toggle-speed':
          state.speedSlow = !state.speedSlow;
          saveState();
          openSettingsModal();
          break;

        case 'toggle-autoplay':
          state.autoPlay = !state.autoPlay;
          saveState();
          openSettingsModal();
          break;

        case 'reset-lang-progress':
          if (!ui.resetConfirmArmed) {
            ui.resetConfirmArmed = true;
            actionEl.textContent = 'Emin misin? Tekrar dokun';
            showToast('Sıfırlamak için butona tekrar dokun.');
            return;
          }
          state.progress[state.lang] = {};
          state.dailyLog[state.lang] = createEmptyLog(getLocalDateStr(0));
          ui.extraQuota = 0;
          saveState();
          closeModals();
          buildSessionQueue(0);
          renderAll();
          showToast(`${state.lang.toUpperCase()} ilerlemesi sıfırlandı.`);
          break;

        default:
          break;
      }
    });

    // İzole kelime arama: yazarken odak asla kaybolmaz, sadece liste güncellenir
    document.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'vocab-search-input') {
        ui.vocabSearch = e.target.value;
        renderVocabListOnly();
      }
    });

    // Scroll delta < 24px ise popover'ı kapatma
    window.addEventListener('scroll', () => {
      if (!ui.popoverOpen) return;
      const curY = window.scrollY || window.pageYOffset || 0;
      if (Math.abs(curY - ui.popoverScrollY) >= 24) {
        closeWordPopover();
      }
    }, { passive: true });

    // Klavye kısayolları
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (ui.popoverOpen) closeWordPopover();
        if (ui.cardMenuOpen) {
          ui.cardMenuOpen = false;
          renderStudioStage();
        }
        closeModals();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.classList) {
        if (e.target.classList.contains('word-tok')) {
          e.preventDefault();
          openWordPopover(e.target);
          return;
        }
        if (e.target.classList.contains('story-card-clickable')) {
          e.preventDefault();
          openStoryInStudio(
            e.target.getAttribute('data-story-id'),
            e.target.getAttribute('data-mode') || 'parallel'
          );
        }
      }
    });
  }

  // =========================================================================
  // 15. BAŞLATMA
  // =========================================================================
  function init() {
    initAudioEngine();
    ensureTodayLogs();
    buildSessionQueue(0);
    rebuildVocabSession();

    if (window.LanorkSongs && typeof window.LanorkSongs.init === 'function') {
      window.LanorkSongs.init({
        getState: () => state,
        saveState,
        showToast,
        stopMainAudio: stopAudio,
        openWordPopover,
        closeWordPopover,
        updateSongsBadge,
        getLocalDateStr
      });
    }

    bindEvents();
    renderAll();
    updateSongsBadge();

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
