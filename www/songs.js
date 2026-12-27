/**
 * Lanork Playlist Stüdyosu (www/songs.js)
 * Tek Satırlık Akıllı Yapıştırma + Sıkı Altyazı Kapısı + Sınırsız IndexedDB Şarkı Deposu
 * Görünür YouTube Oynatıcı + Otomatik Geçiş + 60fps Kelime Üstü Işık Noktası (.reading-bead) + 1-3-7-14-30 SRS
 */
(function (global) {
  'use strict';

  var SRS_INTERVALS = [1, 3, 7, 14, 30];
  var SPEED_CYCLE = [1.0, 0.85, 0.75, 1.15];
  var POPOVER_REWIND_SEC = 0.6;
  var USER_SCROLL_PAUSE_MS = 4000;
  var PLAYLIST_ITEM_DELAY_MS = 350;
  var PLAYLIST_CUE_TIMEOUT_MS = 8000;
  var PLAYLIST_POLL_INTERVAL_MS = 250;

  // =========================================================================
  // 1. HOST API VE İÇ DURUM
  // =========================================================================
  var host = null;
  var rootContainer = null;

  var activeSongId = null;
  var viewMode = 'stacked'; // 'stacked' | 'side' | 'blur'
  var playbackRate = 1.0;
  var vocalsOn = true;
  var queueFilterText = '';

  // Oynatıcı durumları
  var htmlAudio = null;
  var activeObjectUrl = null;
  var ytPlayer = null;
  var ytPlayerReady = false;
  var ytApiLoading = false;
  var ytApiFailed = false;
  var ytApiCallbacks = [];
  var ytPlayPending = false;
  var ytFallbackAudioActive = false;
  var ytErrorRetryMap = Object.create(null);
  var ytPreviewCache = Object.create(null);
  var ytSeekPending = null;
  var ytHostElId = 'yt-player-host';

  // Playlist tarayıcı (gizli YouTube IFrame)
  var ingestRunning = false;
  var ingestAbort = false;
  var hiddenYtPlayer = null;
  var hiddenYtWrap = null;
  var ingestStatusState = null; // { kind: 'loading'|'ok'|'warn'|'error'|'playlist', text, showStop }

  // Söz önbelleği (RAM + IndexedDB)
  var lyricsCache = {}; // songId -> { lines: [...], source, fetchedAt }
  var lyricsLoadingId = null;
  var lyricsLoadError = {}; // songId -> string
  var prefetchInFlight = {};
  var revealedTrLines = {};

  // 60fps senkronizasyon döngüsü
  var syncClock = null;
  var rafId = null;
  var lastLineIdx = -1;
  var lastWordIdx = -1;
  var isSeeking = false;
  var userScrollPauseUntil = 0;
  var wasPlayingBeforeWord = false;
  var _isHandlingAutoAdvance = false;

  // Sınırsız YouTube Radyo Keşif Durumu
  var ytAutoDiscover = true;
  var ephemeralDiscoverySongs = Object.create(null);
  var discoveryVideoQueue = [];
  var SEEN_VIDS_KEY = 'lanork_seen_vids_v1';
  var discoveredSeenIds = (function () {
    try {
      var raw = localStorage.getItem(SEEN_VIDS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) {}
    return Object.create(null);
  })();
  function markVideoSeen(vid) {
    if (!vid) return;
    discoveredSeenIds[vid] = true;
    try {
      var keys = Object.keys(discoveredSeenIds);
      if (keys.length > 300) {
        for (var i = 0; i < 100; i++) delete discoveredSeenIds[keys[i]];
      }
      localStorage.setItem(SEEN_VIDS_KEY, JSON.stringify(discoveredSeenIds));
    } catch (_) {}
  }
  var discoveryBusy = false;

  // =========================================================================
  // 2. YARDIMCI FONKSİYONLAR VE HOST KÖPRÜSÜ
  // =========================================================================
  function getLocalDateStr(offsetDays) {
    if (host && typeof host.getLocalDateStr === 'function') {
      return host.getLocalDateStr(offsetDays || 0);
    }
    var d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() + Number(offsetDays || 0));
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function escapeHTML(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0));
    var mins = Math.floor(s / 60);
    var rem = s % 60;
    return mins + ':' + (rem < 10 ? '0' + rem : String(rem));
  }

  function formatOffset(offsetMs) {
    var sec = (Number(offsetMs) || 0) / 1000;
    if (Math.abs(sec) < 0.05) return '0.0s';
    return (sec > 0 ? '+' : '') + sec.toFixed(1) + 's';
  }

  function toast(msg) {
    if (!msg || !host) return;
    if (typeof host.toast === 'function') {
      host.toast(msg);
    } else if (typeof host.showToast === 'function') {
      host.showToast(msg);
    }
  }

  function saveState() {
    if (host && typeof host.saveState === 'function') {
      host.saveState();
    }
  }

  function updateNavBadges() {
    if (!host) return;
    if (typeof host.renderNavBadges === 'function') {
      host.renderNavBadges();
    } else if (typeof host.updateSongsBadge === 'function') {
      host.updateSongsBadge();
    }
  }

  function stopMainAudio() {
    if (host && typeof host.stopMainAudio === 'function') {
      try { host.stopMainAudio(); } catch (_) {}
    } else if (global.LanorkAudio && typeof global.LanorkAudio.stop === 'function') {
      try { global.LanorkAudio.stop(); } catch (_) {}
    }
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  function getState() {
    var st = host && typeof host.getState === 'function' ? host.getState() : null;
    if (!st || typeof st !== 'object') {
      return { customSongs: [], songProgress: {} };
    }
    if (!Array.isArray(st.customSongs)) {
      st.customSongs = [];
    }
    if (!st.songProgress || typeof st.songProgress !== 'object') {
      st.songProgress = {};
    }
    return st;
  }

  function normalizeSongMeta(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var src = raw.source || raw.sourceType || (raw.videoId || raw.youtubeId ? 'youtube' : 'demo');
    var vid = raw.videoId || raw.youtubeId || null;
    var id = raw.id || (vid ? ('yt_' + vid) : ('song_' + Date.now()));
    return {
      id: id,
      source: src,
      videoId: vid,
      audioId: raw.audioId || (src === 'mp3' ? id : null),
      title: String(raw.title || 'İsimsiz Şarkı').trim(),
      artist: String(raw.artist || 'Bilinmeyen Sanatçı').trim(),
      level: String(raw.level || 'A2').toUpperCase(),
      lrclibQuery: raw.lrclibQuery || null,
      durationSec: Number(raw.durationSec) || 0,
      keyWords: Array.isArray(raw.keyWords) ? raw.keyWords : [],
      curated: Boolean(raw.curated),
      hasSyncedLyrics: raw.hasSyncedLyrics !== false,
      addedAt: raw.addedAt || null,
      // Çevrimdışı demo şarkıları satır içi söz ve akor taşıyabilir
      lines: Array.isArray(raw.lines) ? raw.lines : null,
      bpm: raw.bpm || null,
      chords: raw.chords || null
    };
  }

  function getActiveLang() {
    try {
      if (host && typeof host.getState === 'function') {
        var s = host.getState();
        if (s && s.lang === 'de') return 'de';
      }
      if (typeof document !== 'undefined' && document.body && document.body.getAttribute('data-lang') === 'de') {
        return 'de';
      }
    } catch (_) {}
    return 'en';
  }

  function getCuratedSongs() {
    var st = getState();
    var hidden = Array.isArray(st.hiddenCuratedIds) ? st.hiddenCuratedIds : [];
    var lang = getActiveLang();
    var list = lang === 'de' && Array.isArray(global.LANORK_DE_SONGS)
      ? global.LANORK_DE_SONGS
      : (Array.isArray(global.LANORK_CURATED_SONGS) ? global.LANORK_CURATED_SONGS : []);
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var s = normalizeSongMeta(list[i]);
      if (s && hidden.indexOf(s.id) === -1) {
        s.curated = true;
        out.push(s);
      }
    }
    return out;
  }

  function getCustomSongs() {
    var st = getState();
    var out = [];
    var seen = {};
    for (var i = 0; i < st.customSongs.length; i++) {
      var s = normalizeSongMeta(st.customSongs[i]);
      if (s && !seen[s.id]) {
        seen[s.id] = true;
        s.curated = false;
        out.push(s);
      }
    }
    return out;
  }

  function getVerifiedPlaylist() {
    var curated = getCuratedSongs();
    var custom = getCustomSongs();
    var seen = {};
    var all = [];
    // Önce küratörlü, sonra kullanıcının ekledikleri (veya tersi yok — kullanıcı eklediklerini en üste veya sıraya koyabiliriz;
    // başlangıçta 15 küratörlü + kullanıcının eklediği sınırsız şarkı)
    for (var i = 0; i < curated.length; i++) {
      if (!seen[curated[i].id]) {
        seen[curated[i].id] = true;
        all.push(curated[i]);
      }
    }
    for (var j = 0; j < custom.length; j++) {
      if (!seen[custom[j].id]) {
        seen[custom[j].id] = true;
        all.push(custom[j]);
      }
    }
    return all;
  }

  function getOfflineDemoSongs() {
    var raw = Array.isArray(global.LANORK_SONGS)
      ? global.LANORK_SONGS
      : (Array.isArray(global.LANORK_DEMO_SONGS) ? global.LANORK_DEMO_SONGS : []);
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var s = normalizeSongMeta(raw[i]);
      if (s) {
        s.source = 'demo';
        out.push(s);
      }
    }
    return out;
  }

  function getAllPlayableSongs() {
    return getVerifiedPlaylist().concat(getOfflineDemoSongs());
  }

  function findSongById(id) {
    if (!id) return null;
    if (ephemeralDiscoverySongs[id]) return ephemeralDiscoverySongs[id];
    var all = getAllPlayableSongs();
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) return all[i];
    }
    return null;
  }

  function findSongByVideoId(videoId) {
    if (!videoId) return null;
    var all = getVerifiedPlaylist();
    for (var i = 0; i < all.length; i++) {
      if (all[i].videoId === videoId) return all[i];
    }
    return null;
  }

  function isCustomUserSong(song) {
    if (!song || song.curated || song.source === 'demo') return false;
    var st = getState();
    for (var i = 0; i < st.customSongs.length; i++) {
      if (st.customSongs[i] && st.customSongs[i].id === song.id) return true;
    }
    return false;
  }

  // =========================================================================
  // 3. SRS (1-3-7-14-30 GÜN) VE OFFSET YÖNETİMİ
  // =========================================================================
  function getSongProgress(songId) {
    var st = getState();
    var p = st.songProgress[songId];
    if (!p || typeof p !== 'object') {
      return { step: 0, nextDue: null, lastStudied: null, reviews: 0, offsetMs: 0 };
    }
    return {
      step: Math.max(0, Math.min(SRS_INTERVALS.length, Number(p.step) || 0)),
      nextDue: p.nextDue || null,
      lastStudied: p.lastStudied || null,
      reviews: Number(p.reviews) || 0,
      offsetMs: Number(p.offsetMs) || 0
    };
  }

  function getSongOffsetMs(songId) {
    return getSongProgress(songId).offsetMs || 0;
  }

  function setSongOffsetMs(songId, offsetMs) {
    if (!songId) return;
    var st = getState();
    if (!st.songProgress[songId] || typeof st.songProgress[songId] !== 'object') {
      st.songProgress[songId] = { step: 0, nextDue: null, lastStudied: null, reviews: 0, offsetMs: 0 };
    }
    st.songProgress[songId].offsetMs = Math.max(-180000, Math.min(180000, Math.round(offsetMs)));
    saveState();
  }

  function getSrsBadgeInfo(songId) {
    var p = getSongProgress(songId);
    var today = getLocalDateStr(0);
    var dayMap = [0, 1, 3, 7, 14, 30];
    var dayNum = dayMap[Math.min(p.step, dayMap.length - 1)];

    if (!p.nextDue && !p.lastStudied) {
      return { label: 'Gün 0', cls: 'is-day0', isDue: false, step: 0 };
    }
    if (p.nextDue && p.nextDue <= today) {
      return { label: 'Gün ' + dayNum + ' · Tekrar', cls: 'is-due', isDue: true, step: p.step };
    }
    if (p.step === 1) return { label: 'Gün 1', cls: 'is-day1', isDue: false, step: 1 };
    if (p.step === 2) return { label: 'Gün 3', cls: 'is-day3', isDue: false, step: 2 };
    if (p.step === 3) return { label: 'Gün 7', cls: 'is-day7', isDue: false, step: 3 };
    return { label: 'Gün ' + dayNum, cls: 'is-mastery', isDue: false, step: p.step };
  }

  function markSongCompleted(songId) {
    if (!songId) return;
    var st = getState();
    var cur = getSongProgress(songId);
    var nextStep = Math.min(SRS_INTERVALS.length, cur.step + 1);
    var intervalDays = SRS_INTERVALS[Math.min(cur.step, SRS_INTERVALS.length - 1)];
    st.songProgress[songId] = {
      step: nextStep,
      nextDue: getLocalDateStr(intervalDays),
      lastStudied: getLocalDateStr(0),
      reviews: cur.reviews + 1,
      offsetMs: cur.offsetMs || 0
    };
    saveState();
    updateNavBadges();
    toast('✓ Kaydedildi! Bir sonraki tekrar: ' + intervalDays + ' gün sonra (Gün ' + intervalDays + ').');
    renderHeaderAndQueueOnly();
  }

  // =========================================================================
  // 4. SENKRONİZASYON VE SÖZ VERİSİ YARDIMCILARI
  // =========================================================================
  function getSyncClock() {
    if (!syncClock) {
      if (global.LanorkSync && typeof global.LanorkSync.createSyncClock === 'function') {
        syncClock = global.LanorkSync.createSyncClock();
      } else {
        syncClock = {
          sync: function (rawSec) { return Number(rawSec) || 0; },
          reset: function (sec) { return Number(sec) || 0; }
        };
      }
    }
    return syncClock;
  }

  function findActivePos(lines, currentMs, offsetMs) {
    if (global.LanorkSync && typeof global.LanorkSync.findActivePosition === 'function') {
      return global.LanorkSync.findActivePosition(lines, currentMs, offsetMs);
    }
    var t = currentMs + (Number(offsetMs) || 0);
    for (var i = 0; i < lines.length; i++) {
      if (t >= lines[i].startMs && t <= lines[i].endMs) {
        var words = lines[i].words || [];
        var wi = -1;
        for (var j = 0; j < words.length; j++) {
          if (t >= words[j].startMs && t <= words[j].endMs) {
            wi = j;
            break;
          }
        }
        return { lineIndex: i, wordIndex: wi, lineProgress: 0, wordProgress: 0 };
      }
    }
    return { lineIndex: -1, wordIndex: -1, lineProgress: 0, wordProgress: 0 };
  }

  function ensureLinesWithWords(rawLines) {
    if (!Array.isArray(rawLines)) return [];
    var out = [];
    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i];
      if (!line || !String(line.text || '').trim()) continue;
      var startMs = Number(line.startMs) || 0;
      var nextStart = (i + 1 < rawLines.length && rawLines[i + 1]) ? (Number(rawLines[i + 1].startMs) || 0) : 0;
      var endMs = Number(line.endMs) || (nextStart > startMs ? nextStart : startMs + 3200);
      var words = Array.isArray(line.words) && line.words.length ? line.words : null;
      if (!words) {
        if (global.LanorkSync && typeof global.LanorkSync.estimateWordsForLine === 'function') {
          words = global.LanorkSync.estimateWordsForLine(line.text, startMs, endMs);
        } else {
          var tokens = String(line.text).trim().split(/\s+/).filter(Boolean);
          var dur = Math.max(400, endMs - startMs);
          var step = tokens.length ? dur / tokens.length : dur;
          words = tokens.map(function (tok, idx) {
            return {
              text: tok,
              startMs: Math.round(startMs + idx * step),
              endMs: Math.round(startMs + (idx + 1) * step)
            };
          });
        }
      }
      out.push({
        startMs: startMs,
        endMs: endMs,
        text: String(line.text).trim(),
        tr: String(line.tr || '').trim(),
        words: words
      });
    }
    return out;
  }

  function getCachedLinesForSong(song) {
    if (!song) return null;
    if (song.source === 'demo' && Array.isArray(song.lines) && song.lines.length) {
      return ensureLinesWithWords(song.lines);
    }
    var cached = lyricsCache[song.id];
    if (cached && Array.isArray(cached.lines) && cached.lines.length) {
      return cached.lines;
    }
    return null;
  }

  function extractLinesFromRecord(record) {
    if (!record) return null;
    if (Array.isArray(record)) return ensureLinesWithWords(record);
    if (Array.isArray(record.lines) && record.lines.length) {
      return ensureLinesWithWords(record.lines);
    }
    if (record.track && Array.isArray(record.track.lines) && record.track.lines.length) {
      return ensureLinesWithWords(record.track.lines);
    }
    if (typeof record.syncedLyrics === 'string' && global.LanorkSync && typeof global.LanorkSync.parseLrc === 'function') {
      var parsed = global.LanorkSync.parseLrc(record.syncedLyrics);
      if (parsed && parsed.length) return ensureLinesWithWords(parsed);
    }
    return null;
  }

  async function ensureLyricsForSong(song, options) {
    if (!song) return null;
    var silent = Boolean(options && options.silent);

    if (song.source === 'demo' && Array.isArray(song.lines) && song.lines.length) {
      var demoLines = ensureLinesWithWords(song.lines);
      lyricsCache[song.id] = { lines: demoLines, source: 'demo' };
      return demoLines;
    }

    if (lyricsCache[song.id] && lyricsCache[song.id].lines && lyricsCache[song.id].lines.length) {
      return lyricsCache[song.id].lines;
    }

    // 1. Önce IndexedDB önbelleğine bak
    if (global.LanorkMediaDB && typeof global.LanorkMediaDB.getLyrics === 'function') {
      try {
        var dbRec = await global.LanorkMediaDB.getLyrics(song.id);
        var dbLines = extractLinesFromRecord(dbRec);
        if (dbLines && dbLines.length) {
          lyricsCache[song.id] = { lines: dbLines, source: 'idb' };
          delete lyricsLoadError[song.id];
          if (!silent && activeSongId === song.id) {
            renderLyricsStage();
          }
          return dbLines;
        }
      } catch (_) {}
    }

    // 2. IndexedDB'de yoksa LanorkLyricsPipeline ile otomatik çek ve önbellekle
    if (global.LanorkLyricsPipeline && typeof global.LanorkLyricsPipeline.resolveAndCacheTrack === 'function') {
      if (!silent) {
        lyricsLoadingId = song.id;
        delete lyricsLoadError[song.id];
        if (activeSongId === song.id) renderLyricsStage();
      }
      try {
        var ytDurNow = 0;
        if (song.source === 'youtube' && activeSongId === song.id && ytPlayer && ytPlayerReady && typeof ytPlayer.getDuration === 'function') {
          try { ytDurNow = Math.round(Number(ytPlayer.getDuration()) || 0); } catch (_) {}
        }
        var res = await global.LanorkLyricsPipeline.resolveAndCacheTrack({
          id: song.id,
          videoId: song.videoId,
          title: song.title,
          artist: song.artist,
          lrclibQuery: song.lrclibQuery,
          durationSec: ytDurNow > 30 ? ytDurNow : song.durationSec,
          level: song.level
        }, { forceRefresh: Boolean(options && options.forceRefresh) });
        if (!silent && lyricsLoadingId === song.id) lyricsLoadingId = null;

        if (res && res.ok) {
          var lines = extractLinesFromRecord(res.track || res);
          if ((!lines || !lines.length) && global.LanorkMediaDB && typeof global.LanorkMediaDB.getLyrics === 'function') {
            var afterDb = await global.LanorkMediaDB.getLyrics(song.id);
            lines = extractLinesFromRecord(afterDb);
          }
          if (lines && lines.length) {
            var lrcDur = Number((res.track && res.track.durationSec) || (res.track && res.track.duration) || song.durationSec || 0);
            lyricsCache[song.id] = { lines: lines, source: 'pipeline', lrcDurationSec: lrcDur };
            delete lyricsLoadError[song.id];
            if (global.LanorkMediaDB && typeof global.LanorkMediaDB.saveLyrics === 'function') {
              try {
                await global.LanorkMediaDB.saveLyrics(song.id, {
                  id: song.id,
                  videoId: song.videoId,
                  title: song.title,
                  artist: song.artist,
                  durationSec: lrcDur,
                  lines: lines,
                  savedAt: Date.now()
                });
              } catch (_) {}
            }
            if (activeSongId === song.id) {
              autoAlignWithYouTubeDuration(song);
            }
            if (!silent && activeSongId === song.id) {
              renderLyricsStage();
            }
            return lines;
          }
        }
        if (!silent) {
          var reasonCode = res && res.reason ? String(res.reason) : '';
          lyricsLoadError[song.id] = (reasonCode === 'NO_SYNCED_LYRICS' || reasonCode === 'no_synced_lyrics')
            ? (navigator.onLine === false
                ? 'Çevrimdışı görünüyorsun. İnternet bağlanınca sözler otomatik çekilir veya alttaki Çevrimdışı Stüdyo parçalarını açabilirsin.'
                : 'Zamanlı sözler şu an alınamadı. Tekrar dene veya başka bir şarkı seç.')
            : (reasonCode && !/^[A-Z0-9_]+$/.test(reasonCode) ? reasonCode : 'Zamanlı sözler şu an yüklenemedi.');
          if (activeSongId === song.id) renderLyricsStage();
        }
      } catch (_) {
        if (!silent && lyricsLoadingId === song.id) lyricsLoadingId = null;
        if (!silent) {
          lyricsLoadError[song.id] = 'İnternet bağlantısı olmadığından sözler çekilemedi.';
          if (activeSongId === song.id) renderLyricsStage();
        }
      }
    }
    return null;
  }

  function autoAlignWithYouTubeDuration(song) {
    if (!song || song.source !== 'youtube') return;
    if (!ytPlayer || !ytPlayerReady || typeof ytPlayer.getDuration !== 'function') return;
    var ytDur = 0;
    try { ytDur = Number(ytPlayer.getDuration()) || 0; } catch (_) {}
    if (ytDur < 30) return;

    var cached = lyricsCache[song.id];
    var lrcDur = (cached && Number(cached.lrcDurationSec)) || Number(song.durationSec) || 0;
    if (!lrcDur && cached && cached.lines && cached.lines.length) {
      lrcDur = Math.round((Number(cached.lines[cached.lines.length - 1].endMs) || 0) / 1000);
    }
    if (lrcDur < 30) return;

    var diffSec = ytDur - lrcDur;
    // Only auto-adjust if user hasn't manually set an offset yet
    if (Math.abs(getSongOffsetMs(song.id)) < 50 && diffSec >= 4 && diffSec <= 75) {
      var autoOffsetMs = -Math.round(diffSec * 1000);
      setSongOffsetMs(song.id, autoOffsetMs);
      var nudgeValEl = rootContainer ? rootContainer.querySelector('#song-nudge-val') : null;
      if (nudgeValEl) nudgeValEl.textContent = formatOffset(autoOffsetMs);
    }
  }

  function getNextSongInQueue(currentId) {
    var list = getVerifiedPlaylist();
    if (list.length) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === currentId) {
          return list[(i + 1) % list.length];
        }
      }
    }
    var demos = getOfflineDemoSongs();
    for (var j = 0; j < demos.length; j++) {
      if (demos[j].id === currentId) {
        return demos[(j + 1) % demos.length];
      }
    }
    return list[0] || demos[0] || null;
  }

  function getPrevSongInQueue(currentId) {
    var list = getVerifiedPlaylist();
    if (list.length) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === currentId) {
          return list[(i - 1 + list.length) % list.length];
        }
      }
    }
    var demos = getOfflineDemoSongs();
    for (var j = 0; j < demos.length; j++) {
      if (demos[j].id === currentId) {
        return demos[(j - 1 + demos.length) % demos.length];
      }
    }
    return list[0] || demos[0] || null;
  }

  function prefetchNext(currentId) {
    var nextSong = getNextSongInQueue(currentId);
    if (!nextSong || nextSong.source === 'demo' || nextSong.id === currentId) return;
    if (lyricsCache[nextSong.id] || prefetchInFlight[nextSong.id]) return;
    prefetchInFlight[nextSong.id] = true;
    setTimeout(function () {
      ensureLyricsForSong(nextSong, { silent: true })
        .catch(function () {})
        .finally(function () {
          delete prefetchInFlight[nextSong.id];
        });
    }, 1200);
  }

  // =========================================================================
  // 5. YOUTUBE IFRAME API YÜKLEYİCİ & GİZLİ PLAYLIST TARAYICI
  // =========================================================================
  function ensureYouTubeApi(onReady, onFail) {
    if (global.YT && typeof global.YT.Player === 'function') {
      ytApiFailed = false;
      onReady();
      return;
    }

    ytApiCallbacks.push({ onReady: onReady, onFail: onFail });

    if (ytApiLoading) return;
    ytApiLoading = true;

    var prevReady = global.onYouTubeIframeAPIReady;
    global.onYouTubeIframeAPIReady = function () {
      ytApiLoading = false;
      ytApiFailed = false;
      if (typeof prevReady === 'function') {
        try { prevReady(); } catch (_) {}
      }
      var list = ytApiCallbacks.slice();
      ytApiCallbacks = [];
      for (var i = 0; i < list.length; i++) {
        try { list[i].onReady(); } catch (_) {}
      }
    };

    try {
      var tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = function () {
        ytApiLoading = false;
        ytApiFailed = true;
        var list = ytApiCallbacks.slice();
        ytApiCallbacks = [];
        for (var i = 0; i < list.length; i++) {
          if (typeof list[i].onFail === 'function') {
            try { list[i].onFail(); } catch (_) {}
          }
        }
        renderYouTubeFallback();
      };
      var firstScript = document.getElementsByTagName('script')[0];
      if (firstScript && firstScript.parentNode) {
        firstScript.parentNode.insertBefore(tag, firstScript);
      } else {
        document.head.appendChild(tag);
      }
    } catch (_) {
      ytApiLoading = false;
      ytApiFailed = true;
      if (typeof onFail === 'function') onFail();
      renderYouTubeFallback();
    }
  }

  function destroyHiddenPlaylistPlayer() {
    if (hiddenYtPlayer) {
      try {
        if (typeof hiddenYtPlayer.destroy === 'function') hiddenYtPlayer.destroy();
      } catch (_) {}
      hiddenYtPlayer = null;
    }
    if (hiddenYtWrap && hiddenYtWrap.parentNode) {
      try { hiddenYtWrap.parentNode.removeChild(hiddenYtWrap); } catch (_) {}
    }
    hiddenYtWrap = null;
  }

  function fetchPlaylistVideoIds(listId) {
    return new Promise(function (resolve, reject) {
      if (!listId) {
        reject(new Error('Geçersiz playlist kimliği.'));
        return;
      }

      var settled = false;
      var pollTimer = null;
      var timeoutTimer = null;

      function finish(err, ids) {
        if (settled) return;
        settled = true;
        if (pollTimer) clearInterval(pollTimer);
        if (timeoutTimer) clearTimeout(timeoutTimer);
        destroyHiddenPlaylistPlayer();
        if (err) reject(err);
        else resolve(ids || []);
      }

      timeoutTimer = setTimeout(function () {
        finish(new Error('YouTube playlist zaman aşımına uğradı (özel veya erişilemez olabilir).'));
      }, PLAYLIST_CUE_TIMEOUT_MS);

      ensureYouTubeApi(function () {
        if (settled) return;
        destroyHiddenPlaylistPlayer();

        hiddenYtWrap = document.createElement('div');
        hiddenYtWrap.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:200px;height:200px;opacity:0;pointer-events:none;overflow:hidden;';
        var inner = createYouTubeIframeElement('lanork-hidden-yt-pl-' + Date.now(), '', {
          width: '200',
          height: '200',
          listId: listId,
          useNoCookie: true,
          refPolicy: 'strict-origin-when-cross-origin'
        });
        hiddenYtWrap.appendChild(inner);
        document.body.appendChild(hiddenYtWrap);

        function tryReadPlaylist() {
          if (settled || !hiddenYtPlayer || typeof hiddenYtPlayer.getPlaylist !== 'function') return false;
          try {
            var arr = hiddenYtPlayer.getPlaylist();
            if (Array.isArray(arr) && arr.length > 0) {
              finish(null, arr.slice());
              return true;
            }
          } catch (_) {}
          return false;
        }

        try {
          hiddenYtPlayer = new global.YT.Player(inner, {
            width: '200',
            height: '200',
            playerVars: { playsinline: 1, autoplay: 0, controls: 0 },
            events: {
              onReady: function (ev) {
                if (settled) return;
                try {
                  ev.target.cuePlaylist({ list: listId, listType: 'playlist', index: 0 });
                } catch (e) {
                  finish(new Error('Playlist yüklenemedi.'));
                  return;
                }
                pollTimer = setInterval(tryReadPlaylist, PLAYLIST_POLL_INTERVAL_MS);
              },
              onStateChange: function (ev) {
                if (settled) return;
                // State 5 = CUED
                if (ev.data === 5) {
                  tryReadPlaylist();
                }
              },
              onError: function () {
                finish(new Error('YouTube playlist açılamadı (gizli veya kısıtlı olabilir).'));
              }
            }
          });
        } catch (e) {
          finish(new Error('YouTube playlist oynatıcısı başlatılamadı.'));
        }
      }, function () {
        finish(new Error('YouTube API yüklenemedi (çevrimdışı olabilirsiniz).'));
      });
    });
  }

  // =========================================================================
  // 6. AKILLI YAPIŞTIRMA ÇUBUĞU & SIKI ALTYAZI KAPISI
  // =========================================================================
  function parseInputFallback(raw) {
    if (global.LanorkLyricsPipeline && typeof global.LanorkLyricsPipeline.parseYouTubeInput === 'function') {
      return global.LanorkLyricsPipeline.parseYouTubeInput(raw);
    }
    var s = String(raw || '').trim();
    if (!s) return { type: 'invalid', videoId: null, listId: null, query: '' };
    var listMatch = s.match(/[?&]list=([a-zA-Z0-9_-]+)/);
    var vidMatch = s.match(/(?:youtu\.be\/|[?&]v=|youtube\.com\/(?:shorts|embed|live)\/)([a-zA-Z0-9_-]{11})/);
    var vid = vidMatch ? vidMatch[1] : (/^[a-zA-Z0-9_-]{11}$/.test(s) ? s : null);
    var listId = listMatch ? listMatch[1] : null;
    if (vid && listId) return { type: 'video_in_playlist', videoId: vid, listId: listId, query: s };
    if (listId) return { type: 'playlist', videoId: null, listId: listId, query: s };
    if (vid) return { type: 'video', videoId: vid, listId: null, query: s };
    return { type: 'query', videoId: null, listId: null, query: s };
  }

  function setIngestStatus(kind, text, showStop) {
    ingestStatusState = kind ? { kind: kind, text: text, showStop: Boolean(showStop) } : null;
    renderIngestStatusBar();
  }

  function renderIngestStatusBar() {
    if (!rootContainer) return;
    var bar = rootContainer.querySelector('#songs-ingest-status');
    if (!bar) return;

    if (!ingestStatusState) {
      bar.hidden = true;
      bar.className = 'songs-ingest-status';
      bar.innerHTML = '';
      return;
    }

    bar.hidden = false;
    bar.className = 'songs-ingest-status is-' + ingestStatusState.kind;
    bar.innerHTML =
      '<span class="songs-ingest-text">' + escapeHTML(ingestStatusState.text) + '</span>' +
      (ingestStatusState.showStop
        ? '<button type="button" id="songs-ingest-stop" class="songs-ingest-stop">Durdur</button>'
        : '<button type="button" class="songs-ingest-dismiss" aria-label="Kapat">✕</button>');

    var stopBtn = bar.querySelector('#songs-ingest-stop');
    if (stopBtn) {
      stopBtn.addEventListener('click', function () {
        ingestAbort = true;
        stopBtn.disabled = true;
        stopBtn.textContent = 'Durduruluyor...';
      });
    }
    var dismissBtn = bar.querySelector('.songs-ingest-dismiss');
    if (dismissBtn) {
      dismissBtn.addEventListener('click', function () {
        setIngestStatus(null);
      });
    }
  }

  function persistVerifiedCustomTrack(trackMeta, lines) {
    var st = getState();
    var id = trackMeta.id || (trackMeta.videoId ? ('yt_' + trackMeta.videoId) : ('mp3_' + Date.now()));

    // Zaten varsa güncelleme/tekrar ekleme
    for (var i = 0; i < st.customSongs.length; i++) {
      if (st.customSongs[i] && (st.customSongs[i].id === id || (trackMeta.videoId && st.customSongs[i].videoId === trackMeta.videoId))) {
        return normalizeSongMeta(st.customSongs[i]);
      }
    }

    var lightMeta = {
      id: id,
      source: trackMeta.source || (trackMeta.videoId ? 'youtube' : 'mp3'),
      videoId: trackMeta.videoId || null,
      title: String(trackMeta.title || 'İsimsiz Şarkı').trim(),
      artist: String(trackMeta.artist || 'Bilinmeyen Sanatçı').trim(),
      level: String(trackMeta.level || 'A2').toUpperCase(),
      durationSec: Number(trackMeta.durationSec) || 0,
      keyWords: Array.isArray(trackMeta.keyWords) ? trackMeta.keyWords : [],
      hasSyncedLyrics: true,
      addedAt: Date.now()
    };

    st.customSongs.unshift(lightMeta);
    saveState();
    updateNavBadges();

    if (lines && lines.length) {
      lyricsCache[id] = { lines: ensureLinesWithWords(lines), source: 'verified' };
      if (global.LanorkMediaDB && typeof global.LanorkMediaDB.saveLyrics === 'function') {
        global.LanorkMediaDB.saveLyrics(id, {
          id: id,
          videoId: lightMeta.videoId,
          title: lightMeta.title,
          artist: lightMeta.artist,
          lines: lyricsCache[id].lines,
          savedAt: Date.now()
        }).catch(function () {});
      }
    }

    return normalizeSongMeta(lightMeta);
  }

  async function addSingleYouTubeVideo(videoId, opts) {
    var autoPlay = Boolean(opts && opts.autoPlay);
    var silentStatus = Boolean(opts && opts.silentStatus);

    var existing = findSongByVideoId(videoId);
    if (existing) {
      if (!silentStatus) {
        setIngestStatus('ok', 'Zaten playlist\'te: ' + existing.title + ' — açılıyor.');
      }
      if (autoPlay) selectAndLoadSong(existing.id, true);
      return { ok: true, duplicate: true, song: existing };
    }

    if (!global.LanorkLyricsPipeline || typeof global.LanorkLyricsPipeline.resolveAndCacheTrack !== 'function') {
      if (!silentStatus) {
        setIngestStatus('error', 'Söz doğrulama servisi henüz hazır değil.');
      }
      return { ok: false, reason: 'pipeline_missing' };
    }

    if (!silentStatus) {
      setIngestStatus('loading', 'YouTube şarkısı ve zamanlı altyazısı doğrulanıyor...');
    }

    try {
      var res = await global.LanorkLyricsPipeline.resolveAndCacheTrack({ videoId: videoId });
      if (!res || res.ok !== true) {
        if (!silentStatus) {
          var label = res && res.title ? ('"' + res.title + '" — ') : '';
          setIngestStatus('warn', label + 'Zamanlı altyazı bulunamadığı için listeye eklenmedi.');
        }
        return { ok: false, reason: (res && res.reason) || 'no_synced_lyrics' };
      }

      var track = res.track || {};
      var lines = extractLinesFromRecord(track);
      var meta = {
        id: track.id || ('yt_' + videoId),
        source: 'youtube',
        videoId: videoId,
        title: track.title || res.title || 'YouTube Şarkısı',
        artist: track.artist || res.artist || 'YouTube',
        level: track.level || 'A2',
        durationSec: track.durationSec || 0,
        keyWords: track.keyWords || []
      };

      var saved = persistVerifiedCustomTrack(meta, lines);
      if (!silentStatus) {
        setIngestStatus('ok', '✓ Eklendi: ' + saved.title + ' — ' + saved.artist);
      }
      renderQueueSection();
      if (autoPlay) {
        selectAndLoadSong(saved.id, true);
      }
      return { ok: true, song: saved };
    } catch (_) {
      if (!silentStatus) {
        setIngestStatus('warn', 'Zamanlı altyazı bulunamadığı için listeye eklenmedi.');
      }
      return { ok: false, reason: 'network_error' };
    }
  }

  async function importYouTubePlaylist(listId, initialVideoId) {
    if (ingestRunning) {
      toast('Zaten bir playlist taraması devam ediyor.');
      return;
    }

    ingestRunning = true;
    ingestAbort = false;
    var added = 0;
    var rejected = 0;
    var skipped = 0;
    var firstAddedId = null;

    setIngestStatus('playlist', 'YouTube playlist okunuyor...', true);

    try {
      // Eğer video_in_playlist ise önce linkteki videoyu doğrula
      if (initialVideoId) {
        var firstRes = await addSingleYouTubeVideo(initialVideoId, { autoPlay: false, silentStatus: true });
        if (firstRes.ok && !firstRes.duplicate) {
          added++;
          firstAddedId = firstRes.song.id;
        } else if (firstRes.duplicate) {
          skipped++;
        } else {
          rejected++;
        }
      }

      var videoIds = await fetchPlaylistVideoIds(listId);
      if (!videoIds.length) {
        setIngestStatus('warn', 'Playlist boş veya video listesi okunamadı.');
        ingestRunning = false;
        return;
      }

      for (var i = 0; i < videoIds.length; i++) {
        if (ingestAbort) break;
        var vid = videoIds[i];
        if (!vid || vid === initialVideoId) continue;

        if (findSongByVideoId(vid)) {
          skipped++;
          setIngestStatus(
            'playlist',
            'Playlist taranıyor (' + (i + 1) + '/' + videoIds.length + '): ' + added + ' eklendi · ' + rejected + ' altyazısız elendi...',
            true
          );
          continue;
        }

        setIngestStatus(
          'playlist',
          'Playlist taranıyor (' + (i + 1) + '/' + videoIds.length + '): ' + added + ' eklendi · ' + rejected + ' altyazısız elendi...',
          true
        );

        var r = await addSingleYouTubeVideo(vid, { autoPlay: false, silentStatus: true });
        if (r.ok && !r.duplicate) {
          added++;
          if (!firstAddedId && r.song) firstAddedId = r.song.id;
          renderQueueSection();
        } else if (r.duplicate) {
          skipped++;
        } else {
          rejected++;
        }

        if (ingestAbort) break;
        await sleep(PLAYLIST_ITEM_DELAY_MS);
      }

      var prefix = ingestAbort ? 'Durduruldu: ' : '';
      var summary = prefix + added + ' şarkı eklendi · ' + rejected + ' altyazısız elendi' + (skipped > 0 ? (' · ' + skipped + ' zaten vardı') : '');
      setIngestStatus(added > 0 ? 'ok' : 'warn', summary, false);
      renderQueueSection();

      if (firstAddedId && !isMediaPlaying()) {
        selectAndLoadSong(firstAddedId, false);
      }
    } catch (err) {
      setIngestStatus('warn', (err && err.message) || 'YouTube playlist okunamadı.', false);
    } finally {
      ingestRunning = false;
      ingestAbort = false;
    }
  }

  async function handleSmartAddSubmit() {
    if (!rootContainer) return;
    var input = rootContainer.querySelector('#songs-smart-input');
    if (!input) return;
    var raw = String(input.value || '').trim();
    if (!raw) {
      input.focus();
      toast('Bir YouTube şarkı veya playlist linki yapıştır.');
      return;
    }

    var parsed = parseInputFallback(raw);

    if (parsed.type === 'video' && parsed.videoId) {
      input.value = '';
      await addSingleYouTubeVideo(parsed.videoId, { autoPlay: true });
      return;
    }

    if (parsed.type === 'playlist' && parsed.listId) {
      input.value = '';
      await importYouTubePlaylist(parsed.listId, null);
      return;
    }

    if (parsed.type === 'video_in_playlist') {
      input.value = '';
      if (parsed.listId) {
        await importYouTubePlaylist(parsed.listId, parsed.videoId);
      } else if (parsed.videoId) {
        await addSingleYouTubeVideo(parsed.videoId, { autoPlay: true });
      }
      return;
    }

    if (parsed.type === 'query') {
      var q = parsed.query.toLowerCase();
      var all = getAllPlayableSongs();
      var match = null;
      for (var i = 0; i < all.length; i++) {
        var hay = (all[i].title + ' ' + all[i].artist).toLowerCase();
        if (hay.indexOf(q) !== -1) {
          match = all[i];
          break;
        }
      }
      if (match) {
        input.value = '';
        setIngestStatus('ok', 'Playlist\'te bulundu ve açıldı: ' + match.title + ' — ' + match.artist);
        selectAndLoadSong(match.id, true);
        return;
      }

      // Mevcut playlistte yok: LRCLIB üzerinden zamanlı söz var mı bilgilendir ve YouTube linki öner
      if (global.LanorkLyricsPipeline && typeof global.LanorkLyricsPipeline.fetchVerifiedSyncedLyrics === 'function') {
        setIngestStatus('loading', '"' + parsed.query + '" için zamanlı söz kontrol ediliyor...');
        try {
          var lrcCheck = await global.LanorkLyricsPipeline.fetchVerifiedSyncedLyrics(parsed.query, '', 0);
          var isSynced = Boolean(
            lrcCheck &&
            (typeof global.LanorkLyricsPipeline.isStrictlySynced !== 'function' || global.LanorkLyricsPipeline.isStrictlySynced(lrcCheck))
          );
          if (isSynced) {
            setIngestStatus('ok', '"' + (lrcCheck.trackName || parsed.query) + '" için zamanlı söz hazır! Eklemek için YouTube linkini yapıştır.');
          } else {
            setIngestStatus('warn', 'Playlist\'te bulunamadı. Yeni şarkı eklemek için YouTube şarkı veya playlist linki yapıştır.');
          }
        } catch (_) {
          setIngestStatus('warn', 'Playlist\'te bulunamadı. Yeni şarkı eklemek için YouTube linki yapıştır.');
        }
      } else {
        setIngestStatus('warn', 'Playlist\'te bulunamadı. Yeni şarkı eklemek için YouTube linki yapıştır.');
      }
      return;
    }

    setIngestStatus('warn', 'Geçerli bir YouTube linki veya şarkı adı gir.');
  }

  function parseFilenameToMeta(fileName) {
    var base = String(fileName || 'Yerel Şarkı')
      .replace(/\.[^.]+$/, '')
      .replace(/^\s*\d{1,3}\s*[-._)]\s*/, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s*\((?:official|audio|video|lyrics?|hd|hq|remastered)[^)]*\)/ig, '')
      .replace(/\s*\[(?:official|audio|video|lyrics?|hd|hq|remastered)[^\]]*\]/ig, '')
      .replace(/\s+/g, ' ')
      .trim();

    var parts = base.split(/\s+[-–—]\s+/);
    if (parts.length >= 2) {
      return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() };
    }
    return { artist: '', title: base || 'Yerel MP3' };
  }

  function probeAudioDuration(file) {
    return new Promise(function (resolve) {
      var url = null;
      var done = false;
      var timer = setTimeout(function () {
        if (!done) {
          done = true;
          if (url) { try { (global.URL || global.webkitURL).revokeObjectURL(url); } catch (_) {} }
          resolve(0);
        }
      }, 2000);
      try {
        url = (global.URL || global.webkitURL).createObjectURL(file);
        var a = new Audio();
        a.preload = 'metadata';
        a.onloadedmetadata = function () {
          if (done) return;
          done = true;
          clearTimeout(timer);
          var dur = isFinite(a.duration) ? Math.round(a.duration) : 0;
          try { (global.URL || global.webkitURL).revokeObjectURL(url); } catch (_) {}
          resolve(dur);
        };
        a.onerror = function () {
          if (done) return;
          done = true;
          clearTimeout(timer);
          try { (global.URL || global.webkitURL).revokeObjectURL(url); } catch (_) {}
          resolve(0);
        };
        a.src = url;
      } catch (_) {
        clearTimeout(timer);
        resolve(0);
      }
    });
  }

  async function handleMp3FilePicked(file) {
    if (!file) return;
    var parsed = parseFilenameToMeta(file.name);
    setIngestStatus('loading', '"' + parsed.title + '" için zamanlı söz aranıyor...');

    if (!global.LanorkLyricsPipeline || typeof global.LanorkLyricsPipeline.fetchVerifiedSyncedLyrics !== 'function') {
      setIngestStatus('warn', 'Bu MP3 için zamanlı söz bulunamadı — altyazısız şarkı eklenmez.');
      return;
    }

    try {
      var durationSec = await probeAudioDuration(file);
      var lrcRec = await global.LanorkLyricsPipeline.fetchVerifiedSyncedLyrics(parsed.title, parsed.artist, durationSec);
      var strictOk = Boolean(
        lrcRec &&
        (typeof global.LanorkLyricsPipeline.isStrictlySynced !== 'function' || global.LanorkLyricsPipeline.isStrictlySynced(lrcRec))
      );

      if (!strictOk) {
        setIngestStatus('warn', 'Bu MP3 için zamanlı söz bulunamadı — altyazısız şarkı eklenmez.');
        return;
      }

      var rawLrc = typeof lrcRec === 'string' ? lrcRec : (lrcRec.syncedLyrics || '');
      var parsedLines = null;
      if (Array.isArray(lrcRec.lines) && lrcRec.lines.length) {
        parsedLines = lrcRec.lines;
      } else if (rawLrc && global.LanorkSync && typeof global.LanorkSync.parseLrc === 'function') {
        parsedLines = global.LanorkSync.parseLrc(rawLrc);
      }

      if (!parsedLines || !parsedLines.length) {
        setIngestStatus('warn', 'Bu MP3 için zamanlı söz bulunamadı — altyazısız şarkı eklenmez.');
        return;
      }

      setIngestStatus('loading', 'Türkçe çeviriler hazırlanıyor ve MP3 kaydediliyor...');
      if (typeof global.LanorkLyricsPipeline.translateLinesBatch === 'function') {
        try {
          var translated = await global.LanorkLyricsPipeline.translateLinesBatch(parsedLines);
          if (Array.isArray(translated) && translated.length) {
            parsedLines = translated;
          }
        } catch (_) {}
      }

      var id = 'mp3_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
      if (global.LanorkMediaDB && typeof global.LanorkMediaDB.saveAudio === 'function') {
        await global.LanorkMediaDB.saveAudio(id, file);
      }

      var saved = persistVerifiedCustomTrack({
        id: id,
        source: 'mp3',
        videoId: null,
        title: (lrcRec && lrcRec.trackName) || parsed.title,
        artist: (lrcRec && lrcRec.artistName) || parsed.artist || 'Yerel MP3',
        level: 'A2',
        durationSec: durationSec || (lrcRec && lrcRec.duration) || 0,
        keyWords: []
      }, parsedLines);

      setIngestStatus('ok', '✓ MP3 eklendi: ' + saved.title + ' — ' + saved.artist);
      renderQueueSection();
      selectAndLoadSong(saved.id, true);
    } catch (_) {
      setIngestStatus('warn', 'Bu MP3 için zamanlı söz bulunamadı — altyazısız şarkı eklenmez.');
    }
  }

  // =========================================================================
  // 7. HİBRİT OYNATICI (YouTube IFrame / MP3 <audio> / Çevrimdışı Demo)
  // =========================================================================
  function renderYouTubeFallback() {
    if (!rootContainer) return;
    var wrap = rootContainer.querySelector('#song-yt-wrap');
    if (!wrap) return;
    wrap.innerHTML =
      '<div class="song-yt-fallback">' +
        '<div>▶ YouTube oynatıcı şu an yüklenemedi (çevrimdışı olabilirsiniz).</div>' +
        '<div style="font-size:0.78rem;opacity:0.8;">Alttaki Çevrimdışı Stüdyo Parçalarını deneyebilir veya tekrar deneyebilirsiniz.</div>' +
        '<button type="button" id="btn-yt-retry">Tekrar Dene</button>' +
      '</div>';
    var retryBtn = wrap.querySelector('#btn-yt-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        ytApiFailed = false;
        var song = findSongById(activeSongId);
        if (song && song.source === 'youtube') mountYouTubePlayer(song, false);
      });
    }
  }

  function destroyYouTubePlayer() {
    if (ytPlayer) {
      try {
        if (typeof ytPlayer.destroy === 'function') ytPlayer.destroy();
      } catch (_) {}
      ytPlayer = null;
    }
    ytPlayerReady = false;
    ytPlayPending = false;
    ytSeekPending = null;
  }

  function getValidHttpOrigin() {
    try {
      var orig = global.location && global.location.origin;
      if (orig && /^https?:\/\//i.test(orig) && orig !== 'null') return orig;
    } catch (_) {}
    return '';
  }

  function buildYouTubeEmbedUrl(videoId, opts) {
    opts = opts || {};
    var host = opts.useNoCookie === false ? 'https://www.youtube.com' : 'https://www.youtube-nocookie.com';
    var params = [
      'enablejsapi=1',
      'playsinline=1',
      'rel=0',
      'modestbranding=1',
      'iv_load_policy=3'
    ];
    if (opts.listId) {
      params.push('listType=playlist');
      params.push('list=' + encodeURIComponent(opts.listId));
    }
    var orig = getValidHttpOrigin();
    if (orig) {
      params.push('origin=' + encodeURIComponent(orig));
      try {
        if (global.location && global.location.href && /^https?:\/\//i.test(global.location.href)) {
          params.push('widget_referrer=' + encodeURIComponent(global.location.href));
        }
      } catch (_) {}
    }
    var path = videoId ? ('/embed/' + encodeURIComponent(videoId)) : '/embed/videoseries';
    return host + path + '?' + params.join('&');
  }

  function createYouTubeIframeElement(elId, videoId, opts) {
    opts = opts || {};
    var iframe = document.createElement('iframe');
    iframe.id = elId;
    iframe.className = 'yt-player-host';
    iframe.width = opts.width || '100%';
    iframe.height = opts.height || '205';
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('allowfullscreen', '');
    iframe.setAttribute('referrerpolicy', opts.refPolicy || 'strict-origin-when-cross-origin');
    iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    iframe.src = buildYouTubeEmbedUrl(videoId, opts);
    return iframe;
  }

  async function fetchItunesAudioPreview(song) {
    if (!song) return null;
    var key = song.id || song.videoId || (song.title + '_' + song.artist);
    if (ytPreviewCache[key] !== undefined) return ytPreviewCache[key];
    var q = ((song.artist || '') + ' ' + (song.title || '')).trim();
    if (!q) return null;
    try {
      var url = 'https://itunes.apple.com/search?term=' + encodeURIComponent(q) + '&entity=song&limit=4';
      var res = await fetch(url);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      var data = await res.json();
      var results = (data && Array.isArray(data.results)) ? data.results : [];
      var match = results.find(function (r) { return r && r.previewUrl; }) || null;
      var out = match ? {
        previewUrl: match.previewUrl,
        artworkUrl: (match.artworkUrl100 || '').replace('100x100', '200x200')
      } : null;
      ytPreviewCache[key] = out;
      return out;
    } catch (_) {
      ytPreviewCache[key] = null;
      return null;
    }
  }

  async function activateYouTubeAudioFallback(song, errCode) {
    if (!rootContainer || !song || activeSongId !== song.id) return;
    destroyYouTubePlayer();
    cleanupHtmlAudio();
    ytFallbackAudioActive = true;

    var wrap = rootContainer.querySelector('#song-yt-wrap');
    if (!wrap) return;

    var ytUrl = 'https://www.youtube.com/watch?v=' + encodeURIComponent(song.videoId || '');
    var is153 = Number(errCode) === 153;
    var reasonMsg = is153
      ? 'Önizleme penceresi YouTube gömmesini (Hata 153) engelledi — ses akışı hazırlanıyor...'
      : 'Bu video gömmeye kısıtlı — ses akışı hazırlanıyor...';

    wrap.innerHTML =
      '<div class="song-yt-fallback song-yt-fallback-rich">' +
        '<div class="song-fb-top">' +
          '<div class="song-fb-badge">' + (is153 ? '🎧 Akıllı Ses Yedeği' : '🔒 Gömme Kısıtlı') + '</div>' +
          '<div class="song-fb-title">' + escapeHTML(song.title || '') + ' · ' + escapeHTML(song.artist || '') + '</div>' +
          '<div class="song-fb-note" id="song-fb-note">' + escapeHTML(reasonMsg) + '</div>' +
        '</div>' +
        '<div class="song-fb-audio-slot" id="song-fb-audio-slot"></div>' +
        '<div class="song-fb-actions">' +
          '<a class="song-fb-link" href="' + ytUrl + '" target="_blank" rel="noopener noreferrer">▶ YouTube\u0027da Aç ↗</a>' +
          '<button type="button" class="song-fb-btn" id="btn-yt-retry">↻ Tekrar Dene</button>' +
          '<button type="button" class="song-fb-btn" id="btn-yt-skip">⏭ Sonraki</button>' +
        '</div>' +
      '</div>';

    var retryBtn = wrap.querySelector('#btn-yt-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', function () {
        ytErrorRetryMap[song.id] = 0;
        ytFallbackAudioActive = false;
        cleanupHtmlAudio();
        mountYouTubePlayer(song, true);
      });
    }
    var skipBtn = wrap.querySelector('#btn-yt-skip');
    if (skipBtn) {
      skipBtn.addEventListener('click', function () {
        var nxt = getNextSongInQueue(activeSongId); if (nxt) selectAndLoadSong(nxt.id, true);
      });
    }

    var preview = await fetchItunesAudioPreview(song);
    if (!rootContainer || activeSongId !== song.id || !ytFallbackAudioActive) return;

    var noteEl = wrap.querySelector('#song-fb-note');
    var slotEl = wrap.querySelector('#song-fb-audio-slot');
    if (preview && preview.previewUrl && slotEl) {
      htmlAudio = new Audio(preview.previewUrl);
      htmlAudio.preload = 'auto';
      htmlAudio.playbackRate = playbackRate;
      htmlAudio.controls = true;
      htmlAudio.className = 'song-fb-audio-el';
      htmlAudio.addEventListener('play', function () {
        stopMainAudio();
        startSyncLoop();
        updatePlayButtonUI(true);
      });
      htmlAudio.addEventListener('pause', function () {
        updatePlayButtonUI(false);
      });
      htmlAudio.addEventListener('ended', function () {
        handleTrackEnded();
      });
      slotEl.innerHTML = '';
      slotEl.appendChild(htmlAudio);
      if (noteEl) {
        noteEl.textContent = is153
          ? '✓ Sesli önizleme hazır (tam YouTube videosu PWA/tarayıcıda otomatik çalar).'
          : '✓ Sesli önizleme hazır — sözlerle birlikte dinleyebilirsin.';
      }
      if (ytPlayPending) {
        ytPlayPending = false;
        htmlAudio.play().catch(function () {});
      }
    } else if (noteEl) {
      noteEl.textContent = is153
        ? 'Bu önizleme ortamı YouTube gömmesini (Hata 153) engelliyor. Tam video için YouTube\u0027da açabilir veya PWA olarak kurabilirsin.'
        : 'Bu video gömmeye kapalı; YouTube\u0027da açabilir veya sonraki şarkıya geçebilirsin.';
    }
  }

  function mountYouTubePlayer(song, autoPlay) {
    if (!rootContainer || !song || song.source !== 'youtube') return;
    var wrap = rootContainer.querySelector('#song-yt-wrap');
    if (!wrap) return;

    if (!song.videoId) {
      wrap.innerHTML = '<div class="song-yt-fallback">Geçerli bir YouTube video kimliği bulunamadı.</div>';
      return;
    }

    if (ytApiFailed) {
      renderYouTubeFallback();
      return;
    }

    // Eğer aynı DOM'da hazır bir ytPlayer varsa yeniden yaratmak yerine loadVideoById / cueVideoById kullan (hızlı & kesintisiz)
    var existingIframe = wrap.querySelector('iframe');
    if (!ytFallbackAudioActive && ytPlayer && ytPlayerReady && existingIframe && typeof ytPlayer.loadVideoById === 'function') {
      try {
        ytPlayPending = Boolean(autoPlay);
        if (autoPlay) {
          ytPlayer.loadVideoById(song.videoId);
        } else if (typeof ytPlayer.cueVideoById === 'function') {
          ytPlayer.cueVideoById(song.videoId);
        } else {
          ytPlayer.loadVideoById(song.videoId);
        }
        try { ytPlayer.setPlaybackRate(playbackRate); } catch (_) {}
        return;
      } catch (_) {
        // Hata olursa sıfırdan kur
      }
    }

    destroyYouTubePlayer();
    cleanupHtmlAudio();
    ytFallbackAudioActive = false;
    ytPlayPending = Boolean(autoPlay);

    var retryStage = ytErrorRetryMap[song.id] || 0;
    var useNoCookie = retryStage === 0;
    var refPolicy = retryStage === 0 ? 'strict-origin-when-cross-origin' : 'origin';

    wrap.innerHTML = '';
    var iframeEl = createYouTubeIframeElement(ytHostElId, song.videoId, {
      width: '100%',
      height: '205',
      useNoCookie: useNoCookie,
      refPolicy: refPolicy
    });
    wrap.appendChild(iframeEl);

    ensureYouTubeApi(function () {
      if (!rootContainer || activeSongId !== song.id) return;
      var hostEl = rootContainer.querySelector('#' + ytHostElId);
      if (!hostEl || !global.YT || typeof global.YT.Player !== 'function') {
        renderYouTubeFallback();
        return;
      }

      try {
        ytPlayer = new global.YT.Player(hostEl, {
          events: {
            onReady: function () {
              ytPlayerReady = true;
              try { ytPlayer.setPlaybackRate(playbackRate); } catch (_) {}
              if (ytSeekPending !== null) {
                try { ytPlayer.seekTo(ytSeekPending, true); } catch (_) {}
                ytSeekPending = null;
              }
              if (ytPlayPending) {
                ytPlayPending = false;
                try { ytPlayer.playVideo(); } catch (_) {}
              }
              updateTimeDisplay();
            },
            onStateChange: function (ev) {
              var YTState = global.YT && global.YT.PlayerState;
              if (!YTState) return;
              if (ev.data === YTState.PLAYING) {
                ytErrorRetryMap[song.id] = 0;
                stopMainAudio();
                autoAlignWithYouTubeDuration(song);
                try { getSyncClock().reset(getRawCurrentTimeSec()); } catch (_) {}
                startSyncLoop();
                updatePlayButtonUI(true);
              } else if (ev.data === YTState.PAUSED || ev.data === YTState.BUFFERING || ev.data === YTState.CUED || ev.data === YTState.UNSTARTED) {
                stopSyncLoop();
                updatePlayButtonUI(false);
              } else if (ev.data === YTState.ENDED) {
                handleTrackEnded();
              }
            },
            onError: function (ev) {
              var code = ev && ev.data;
              if (code === 153 && (ytErrorRetryMap[song.id] || 0) < 1) {
                ytErrorRetryMap[song.id] = 1;
                mountYouTubePlayer(song, ytPlayPending);
                return;
              }
              if (code === 100 || code === 101 || code === 150) {
                if (song && song.videoId) discoveredSeenIds[song.videoId] = true;
                toast('Bu video gömme engelli, sonraki şarkıya geçiliyor...');
                handleTrackEnded();
                return;
              }
              if (code === 153) {
                activateYouTubeAudioFallback(song, code);
                return;
              }
              toast('YouTube videosu oynatılamadı (Hata ' + (code || '?') + ').');
            }
          }
        });
      } catch (_) {
        renderYouTubeFallback();
      }
    });
  }

  function cleanupHtmlAudio() {
    if (htmlAudio) {
      try {
        htmlAudio.pause();
        htmlAudio.removeAttribute('src');
        htmlAudio.load();
      } catch (_) {}
      htmlAudio = null;
    }
    if (activeObjectUrl) {
      try { (global.URL || global.webkitURL).revokeObjectURL(activeObjectUrl); } catch (_) {}
      activeObjectUrl = null;
    }
  }

  function stopAllPlayback(keepYoutubeMounted) {
    stopSyncLoop();
    if (global.LanorkDemoSynth) {
      try { global.LanorkDemoSynth.pause(); } catch (_) {}
    }
    if (htmlAudio) {
      try { htmlAudio.pause(); } catch (_) {}
    }
    if (ytPlayer && ytPlayerReady) {
      try { ytPlayer.pauseVideo(); } catch (_) {}
    }
    if (!keepYoutubeMounted) {
      destroyYouTubePlayer();
      cleanupHtmlAudio();
    }
    stopSyncLoop();
    updatePlayButtonUI(false);
  }

  function handleTrackEnded() {
    if (_isHandlingAutoAdvance) return;
    _isHandlingAutoAdvance = true;
    stopSyncLoop();
    updatePlayButtonUI(false);

    setTimeout(function () {
      _isHandlingAutoAdvance = false;
      if (ytAutoDiscover) {
        discoverAndPlayRandomSong();
        return;
      }
      var nextSong = getNextSongInQueue(activeSongId);
      if (nextSong && nextSong.id !== activeSongId) {
        selectAndLoadSong(nextSong.id, true);
      }
    }, 350);
  }

  function loadSongMedia(song, autoPlay) {
    var keepYt = Boolean(song && song.source === 'youtube' && ytPlayer && ytPlayerReady);
    stopAllPlayback(keepYt);
    if (!keepYt) {
      cleanupHtmlAudio();
    }
    getSyncClock().reset(0);
    lastLineIdx = -1;
    lastWordIdx = -1;

    if (!song) return;

    if (song.source === 'demo') {
      destroyYouTubePlayer();
      cleanupHtmlAudio();
      if (global.LanorkDemoSynth) {
        global.LanorkDemoSynth.load(song);
        global.LanorkDemoSynth.setRate(playbackRate);
        global.LanorkDemoSynth.setVocals(vocalsOn);
        global.LanorkDemoSynth.onEnded(handleTrackEnded);
        if (autoPlay) {
          stopMainAudio();
          global.LanorkDemoSynth.play();
          startSyncLoop();
          updatePlayButtonUI(true);
        }
      }
      return;
    }

    if (song.source === 'mp3') {
      destroyYouTubePlayer();
      cleanupHtmlAudio();
      htmlAudio = new Audio();
      htmlAudio.preload = 'metadata';
      htmlAudio.playbackRate = playbackRate;
      htmlAudio.addEventListener('loadedmetadata', updateTimeDisplay);
      htmlAudio.addEventListener('play', function () {
        stopMainAudio();
        startSyncLoop();
        updatePlayButtonUI(true);
      });
      htmlAudio.addEventListener('pause', function () {
        updatePlayButtonUI(false);
      });
      htmlAudio.addEventListener('ended', handleTrackEnded);

      var audioKey = song.audioId || song.id;
      if (global.LanorkMediaDB && typeof global.LanorkMediaDB.getAudioUrl === 'function') {
        global.LanorkMediaDB.getAudioUrl(audioKey).then(function (url) {
          if (!htmlAudio || activeSongId !== song.id) {
            if (url) { try { (global.URL || global.webkitURL).revokeObjectURL(url); } catch (_) {} }
            return;
          }
          if (!url) {
            toast('MP3 ses dosyası cihaz deposunda bulunamadı.');
            return;
          }
          activeObjectUrl = url;
          htmlAudio.src = url;
          htmlAudio.playbackRate = playbackRate;
          if (autoPlay) {
            htmlAudio.play().catch(function () {});
          }
        });
      }
      return;
    }

    if (song.source === 'youtube') {
      cleanupHtmlAudio();
      mountYouTubePlayer(song, autoPlay);
    }
  }

  function isMediaPlaying() {
    var song = findSongById(activeSongId);
    if (!song) return false;
    if (song.source === 'demo') {
      return Boolean(global.LanorkDemoSynth && global.LanorkDemoSynth.isPlaying());
    }
    if (song.source === 'mp3') {
      return Boolean(htmlAudio && !htmlAudio.paused && !htmlAudio.ended);
    }
    if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio) {
        return Boolean(!htmlAudio.paused && !htmlAudio.ended);
      }
      try {
        return Boolean(
          ytPlayer &&
          ytPlayerReady &&
          global.YT &&
          global.YT.PlayerState &&
          ytPlayer.getPlayerState() === global.YT.PlayerState.PLAYING
        );
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  function getRawCurrentTimeSec() {
    var song = findSongById(activeSongId);
    if (!song) return 0;
    if (song.source === 'demo') {
      return global.LanorkDemoSynth ? (Number(global.LanorkDemoSynth.getCurrentTime()) || 0) : 0;
    }
    if (song.source === 'mp3') {
      return htmlAudio ? (Number(htmlAudio.currentTime) || 0) : 0;
    }
    if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio) {
        return Number(htmlAudio.currentTime) || 0;
      }
      try {
        return ytPlayer && ytPlayerReady && typeof ytPlayer.getCurrentTime === 'function'
          ? (Number(ytPlayer.getCurrentTime()) || 0)
          : 0;
      } catch (_) {
        return 0;
      }
    }
    return 0;
  }

  function getMediaDurationSec() {
    var song = findSongById(activeSongId);
    if (!song) return 0;
    if (song.source === 'demo') {
      if (global.LanorkDemoSynth && global.LanorkDemoSynth.getDuration() > 0) {
        return global.LanorkDemoSynth.getDuration();
      }
      return Number(song.durationSec) || 0;
    }
    if (song.source === 'mp3') {
      if (htmlAudio && isFinite(htmlAudio.duration) && htmlAudio.duration > 0) {
        return htmlAudio.duration;
      }
    }
    if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio && isFinite(htmlAudio.duration) && htmlAudio.duration > 0) {
        return htmlAudio.duration;
      }
      try {
        if (ytPlayer && ytPlayerReady && typeof ytPlayer.getDuration === 'function') {
          var ytDur = Number(ytPlayer.getDuration()) || 0;
          if (ytDur > 0) return ytDur;
        }
      } catch (_) {}
    }
    if (Number(song.durationSec) > 0) return Number(song.durationSec);
    var lines = getCachedLinesForSong(song);
    if (lines && lines.length) {
      return Math.ceil((lines[lines.length - 1].endMs || 0) / 1000);
    }
    return 0;
  }

  function playActiveMedia() {
    var song = findSongById(activeSongId);
    if (!song) return;
    stopMainAudio();

    if (song.source === 'demo') {
      if (global.LanorkDemoSynth) {
        global.LanorkDemoSynth.setRate(playbackRate);
        global.LanorkDemoSynth.setVocals(vocalsOn);
        global.LanorkDemoSynth.play();
        startSyncLoop();
        updatePlayButtonUI(true);
      }
      return;
    }
    if (song.source === 'mp3') {
      if (htmlAudio && htmlAudio.src) {
        htmlAudio.playbackRate = playbackRate;
        htmlAudio.play().catch(function () {});
        startSyncLoop();
        updatePlayButtonUI(true);
      }
      return;
    }
    if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio && htmlAudio.src) {
        htmlAudio.playbackRate = playbackRate;
        htmlAudio.play().catch(function () {});
        startSyncLoop();
        updatePlayButtonUI(true);
        return;
      }
      if (ytPlayer && ytPlayerReady && typeof ytPlayer.playVideo === 'function') {
        try {
          ytPlayer.setPlaybackRate(playbackRate);
          ytPlayer.playVideo();
        } catch (_) {}
      } else {
        ytPlayPending = true;
        mountYouTubePlayer(song, true);
      }
    }
  }

  function pauseActiveMedia() {
    var song = findSongById(activeSongId);
    if (!song) return;
    if (song.source === 'demo') {
      if (global.LanorkDemoSynth) global.LanorkDemoSynth.pause();
    } else if (song.source === 'mp3') {
      if (htmlAudio) htmlAudio.pause();
    } else if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio) {
        htmlAudio.pause();
      } else if (ytPlayer && ytPlayerReady && typeof ytPlayer.pauseVideo === 'function') {
        try { ytPlayer.pauseVideo(); } catch (_) {}
      }
    }
    stopSyncLoop();
    updatePlayButtonUI(false);
  }

  function seekActiveMedia(targetSec) {
    var song = findSongById(activeSongId);
    if (!song) return;
    var dur = getMediaDurationSec();
    var clamped = Math.max(0, dur > 0 ? Math.min(dur, targetSec) : targetSec);
    getSyncClock().reset(clamped);

    if (song.source === 'demo') {
      if (global.LanorkDemoSynth) global.LanorkDemoSynth.seek(clamped);
    } else if (song.source === 'mp3') {
      if (htmlAudio) {
        try { htmlAudio.currentTime = clamped; } catch (_) {}
      }
    } else if (song.source === 'youtube') {
      if (ytFallbackAudioActive && htmlAudio) {
        try { htmlAudio.currentTime = clamped; } catch (_) {}
      } else if (ytPlayer && ytPlayerReady && typeof ytPlayer.seekTo === 'function') {
        try { ytPlayer.seekTo(clamped, true); } catch (_) {}
      } else {
        ytSeekPending = clamped;
      }
    }
    updateSyncFrame(clamped * 1000, true);
    updateTimeDisplay(clamped);
  }

  function applyPlaybackRate(rate) {
    playbackRate = rate;
    var song = findSongById(activeSongId);
    if (song) {
      if (song.source === 'demo' && global.LanorkDemoSynth) {
        global.LanorkDemoSynth.setRate(rate);
      } else if (song.source === 'mp3' && htmlAudio) {
        htmlAudio.playbackRate = rate;
      } else if (song.source === 'youtube' && ytFallbackAudioActive && htmlAudio) {
        htmlAudio.playbackRate = rate;
      } else if (song.source === 'youtube' && ytPlayer && ytPlayerReady) {
        try { ytPlayer.setPlaybackRate(rate); } catch (_) {}
      }
    }
    if (rootContainer) {
      var rateBtn = rootContainer.querySelector('#song-btn-rate');
      if (rateBtn) rateBtn.textContent = rate.toFixed(2).replace(/\.00$/, '.0') + 'x';
    }
  }

  // =========================================================================
  // 8. 60FPS SENKRONİZASYON DÖNGÜSÜ & .reading-bead
  // =========================================================================
  function startSyncLoop() {
    if (rafId !== null) return;
    function tick() {
      rafId = requestAnimationFrame(tick);
      var song = findSongById(activeSongId);
      if (!song) return;
      if (!isMediaPlaying()) return;
      var rawSec = getRawCurrentTimeSec();
      var smoothSec = getSyncClock().sync(rawSec, true, playbackRate);
      updateSyncFrame(smoothSec * 1000, false);
      if (!isSeeking) {
        updateTimeDisplay(smoothSec);
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  function stopSyncLoop() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function updateTimeDisplay(currentSecOverride) {
    if (!rootContainer) return;
    var cur = typeof currentSecOverride === 'number' ? currentSecOverride : getRawCurrentTimeSec();
    var dur = getMediaDurationSec();
    var curEl = rootContainer.querySelector('#song-time-cur');
    var durEl = rootContainer.querySelector('#song-time-dur');
    var seekEl = rootContainer.querySelector('#song-seek-bar');
    if (curEl) curEl.textContent = formatTime(cur);
    if (durEl) durEl.textContent = formatTime(dur);
    if (seekEl && !isSeeking) {
      seekEl.max = String(Math.max(1, Math.ceil(dur)));
      seekEl.value = String(Math.min(Math.ceil(dur), Math.floor(cur)));
    }
  }

  function updatePlayButtonUI(playing) {
    if (!rootContainer) return;
    var playBtn = rootContainer.querySelector('#song-btn-play');
    if (playBtn) {
      playBtn.textContent = playing ? '⏸' : '▶';
      playBtn.setAttribute('aria-label', playing ? 'Duraklat' : 'Oynat');
      playBtn.classList.toggle('is-playing', Boolean(playing));
    }
    // Kompakt ses dalgası animasyonu (MP3 / Offline)
    var wave = rootContainer.querySelector('.song-wave-bars');
    if (wave) {
      wave.classList.toggle('is-playing', Boolean(playing));
    }
  }

  function positionReadingBead(stage, wordEl) {
    var bead = stage.querySelector('.reading-bead');
    if (!bead) return;
    if (!wordEl) {
      bead.classList.remove('is-visible');
      bead.classList.add('is-hidden');
      return;
    }
    var stageRect = stage.getBoundingClientRect();
    var wordRect = wordEl.getBoundingClientRect();
    var x = (wordRect.left - stageRect.left) + (wordRect.width / 2) + stage.scrollLeft;
    var y = (wordRect.top - stageRect.top) + stage.scrollTop - 10;
    bead.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    bead.classList.add('is-visible');
    bead.classList.remove('is-hidden');
  }

  function updateSyncFrame(currentMs, forceScroll) {
    if (!rootContainer) return;
    var song = findSongById(activeSongId);
    if (!song) return;
    var lines = getCachedLinesForSong(song);
    if (!lines || !lines.length) return;

    var stage = rootContainer.querySelector('#song-lyrics-stage');
    if (!stage) return;

    var offsetMs = getSongOffsetMs(song.id);
    var pos = findActivePos(lines, currentMs, offsetMs);
    var lineIdx = pos ? pos.lineIndex : -1;
    var wordIdx = pos ? pos.wordIndex : -1;

    if (lineIdx !== lastLineIdx) {
      var lineEls = stage.querySelectorAll('.song-line');
      for (var i = 0; i < lineEls.length; i++) {
        var isAct = i === lineIdx;
        lineEls[i].classList.toggle('is-active-line', isAct);
        lineEls[i].classList.toggle('is-dimmed', lineIdx >= 0 && !isAct);
      }

      if (lineIdx >= 0 && lineEls[lineIdx] && (forceScroll || Date.now() >= userScrollPauseUntil)) {
        var targetLine = lineEls[lineIdx];
        var desiredTop = targetLine.offsetTop - (stage.clientHeight / 2) + (targetLine.offsetHeight / 2);
        stage.scrollTo({ top: Math.max(0, desiredTop), behavior: 'smooth' });
      }
      lastLineIdx = lineIdx;
      lastWordIdx = -1;
    }

    if (lineIdx >= 0 && wordIdx !== lastWordIdx) {
      var prevActive = stage.querySelectorAll('.song-word.is-active');
      for (var p = 0; p < prevActive.length; p++) {
        prevActive[p].classList.remove('is-active');
      }
      var activeLineEl = stage.querySelector('.song-line[data-lidx="' + lineIdx + '"]');
      if (activeLineEl) {
        var wordEls = activeLineEl.querySelectorAll('.song-word');
        var activeWordEl = null;
        for (var w = 0; w < wordEls.length; w++) {
          var wIdx = Number(wordEls[w].getAttribute('data-widx'));
          wordEls[w].classList.toggle('is-passed', wordIdx >= 0 && wIdx < wordIdx);
          if (wIdx === wordIdx) {
            wordEls[w].classList.add('is-active');
            activeWordEl = wordEls[w];
          }
        }
        positionReadingBead(stage, activeWordEl);
      }
      lastWordIdx = wordIdx;
    } else if (lineIdx < 0) {
      positionReadingBead(stage, null);
    }
  }

  // =========================================================================
  // 9. KELİME TIKLAMA & POPOVER ENTEGRASYONU
  // =========================================================================
  function resumeAfterWordPopover() {
    if (!wasPlayingBeforeWord) return;
    wasPlayingBeforeWord = false;
    var cur = getRawCurrentTimeSec();
    var target = Math.max(0, cur - POPOVER_REWIND_SEC);
    seekActiveMedia(target);
    playActiveMedia();
  }

  function handleWordClick(wordEl) {
    if (!wordEl) return;
    var rawWord = wordEl.getAttribute('data-raw') || wordEl.textContent || '';
    rawWord = String(rawWord).trim();
    if (!rawWord) return;

    // (1) Çalıyorsa otomatik duraklat
    if (isMediaPlaying()) {
      wasPlayingBeforeWord = true;
      pauseActiveMedia();
    } else {
      wasPlayingBeforeWord = false;
    }

    // (2) Anında telaffuz et
    var wordLang = getActiveLang();
    if (global.LanorkAudio && typeof global.LanorkAudio.speakWord === 'function') {
      try {
        global.LanorkAudio.speakWord(rawWord, wordLang, false);
      } catch (_) {}
    }

    // (3) Kelime popover'ını aç (her iki host imzasını da destekle)
    if (host && typeof host.openWordPopover === 'function') {
      var fnSrc = '';
      try { fnSrc = String(host.openWordPopover); } catch (_) {}
      var expectsElFirst = /^\s*(?:function\s*\w*)?\s*\(\s*(?:targetEl|el|anchorEl)\b/.test(fnSrc);
      var opts = { onClose: resumeAfterWordPopover };
      if (expectsElFirst) {
        host.openWordPopover(wordEl, rawWord, wordLang, opts);
      } else {
        host.openWordPopover(rawWord, wordEl, wordLang, opts);
      }
    }
  }

  // =========================================================================
  // 10. ŞARKI SEÇİMİ, RASTGELE VE SİLME
  // =========================================================================
  function selectAndLoadSong(songId, autoPlay) {
    var song = findSongById(songId);
    if (!song) return;

    var prevSong = findSongById(activeSongId);
    var sameSourceYt = Boolean(prevSong && prevSong.source === 'youtube' && song.source === 'youtube');

    activeSongId = song.id;
    revealedTrLines = {};
    lastLineIdx = -1;
    lastWordIdx = -1;
    ytSeekPending = null;
    userScrollPauseUntil = 0;
    try { getSyncClock().reset(0); } catch (_) {}

    if (sameSourceYt && rootContainer && rootContainer.querySelector('#' + ytHostElId)) {
      // YouTube oynatıcıyı bozmadan başlık, sözler ve kuyruğu güncelle
      renderHeaderAndQueueOnly();
      renderLyricsStage();
      loadSongMedia(song, autoPlay);
    } else {
      renderWorkspace();
      loadSongMedia(song, autoPlay);
    }

    ensureLyricsForSong(song, { silent: false }).then(function () {
      if (activeSongId === song.id) {
        lastLineIdx = -1;
        lastWordIdx = -1;
        updateSyncFrame(getRawCurrentTimeSec() * 1000, true);
      }
    }).catch(function () {});
    prefetchNext(song.id);
  }

  function isSongSavedInPlaylist(song) {
    if (!song) return false;
    var list = getVerifiedPlaylist();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === song.id || (song.videoId && list[i].videoId === song.videoId)) {
        return true;
      }
    }
    return false;
  }

  function saveActiveDiscoverySong() {
    var song = findSongById(activeSongId);
    if (!song) return;
    if (isSongSavedInPlaylist(song)) {
      toast('Bu şarkı zaten listende kayıtlı.');
      return;
    }
    var lines = getCachedLinesForSong(song) || [];
    var toSave = Object.assign({}, song, { curated: false, isDiscovery: false });
    persistVerifiedCustomTrack(toSave, lines);
    delete ephemeralDiscoverySongs[song.id];
    toast('♥ "' + song.title + '" listene kaydedildi!');
    renderHeaderAndQueueOnly();
  }

  function getUnseenPoolCandidates() {
    var lang = getActiveLang();
    var pool = lang === 'de'
      ? (Array.isArray(global.LANORK_DE_SONGS) ? global.LANORK_DE_SONGS : [])
      : (Array.isArray(global.LANORK_DISCOVERY_POOL) ? global.LANORK_DISCOVERY_POOL : []);
    var out = [];
    for (var i = 0; i < pool.length; i++) {
      var item = pool[i];
      if (!item || !item.videoId) continue;
      if (discoveredSeenIds[item.videoId]) continue;
      if (activeSongId && item.id === activeSongId) continue;
      out.push(item);
    }
    return out;
  }

  function refillYouTubeRadioQueue(seedVideoId) {
    if (!seedVideoId) return Promise.resolve();
    var lang = getActiveLang();
    var apiUrl = '/api/discover?v=' + encodeURIComponent(seedVideoId) + '&lang=' + encodeURIComponent(lang);
    return fetch(apiUrl)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var ids = data && Array.isArray(data.videoIds) ? data.videoIds : [];
        for (var i = 0; i < ids.length; i++) {
          var vid = ids[i];
          if (vid && vid !== seedVideoId && !discoveredSeenIds[vid] && discoveryVideoQueue.indexOf(vid) === -1) {
            discoveryVideoQueue.push(vid);
          }
        }
      })
      .catch(function () {});
  }

  async function discoverAndPlayRandomSong() {
    if (discoveryBusy) {
      toast('Yeni şarkı aranıyor, lütfen bekle...');
      return;
    }
    discoveryBusy = true;
    var randBtn = rootContainer ? rootContainer.querySelector('#song-btn-random') : null;
    if (randBtn) randBtn.textContent = '⏳ Aranıyor...';

    try {
      var current = findSongById(activeSongId);
      if (current && current.videoId) {
        markVideoSeen(current.videoId);
      }

      // 1) Eğer YouTube Radyo kuyruğu azsa mevcut şarkıdan gerçek YouTube önerilerini çek
      if (discoveryVideoQueue.length < 6 && current && current.videoId && navigator.onLine !== false) {
        await refillYouTubeRadioQueue(current.videoId);
      }

      // 2) Önce YouTube Radyo kuyruğundan sözü senkronlu canlı şarkı dene (en fazla 2 tur x 4'lü paralel)
      var pipeline = global.LanorkLyricsPipeline;
      if (discoveryVideoQueue.length > 0 && pipeline && typeof pipeline.resolveAndCacheTrack === 'function' && navigator.onLine !== false) {
        var activeLang = getActiveLang();
        for (var round = 0; round < 2 && discoveryVideoQueue.length > 0; round++) {
          var batch = [];
          while (batch.length < 4 && discoveryVideoQueue.length > 0) {
            var v = discoveryVideoQueue.shift();
            if (v && !discoveredSeenIds[v]) {
              markVideoSeen(v);
              batch.push(v);
            }
          }
          if (!batch.length) continue;
          var results = await Promise.all(batch.map(function (candVid) {
            return pipeline.resolveAndCacheTrack({ videoId: candVid }, { skipTranslate: false })
              .then(function (res) {
                if (!res || !res.ok || !res.track || !Array.isArray(res.track.lines) || !res.track.lines.length) return null;
                var sampleText = res.track.lines.slice(0, 12).map(function (l) { return l.text || ''; }).join(' ').toLowerCase();
                var isDe = /[äöüß]/.test(sampleText) || ((sampleText.match(/\b(ich|nicht|und|der|die|das|ein|eine|du|bist|ist|wir|für|mit|aber|auch|mich|dich|mein|dein|liebe|herz|welt|nacht|zeit)\b/g) || []).length >= 3);
                if (activeLang === 'de' && !isDe) return null;
                if (activeLang === 'en' && isDe) return null;
                return { candVid: candVid, res: res };
              })
              .catch(function () { return null; });
          }));
          var winner = results.find(Boolean) || null;
          if (winner) {
            var candVid = winner.candVid;
            var res = winner.res;
            var trk = normalizeSongMeta({
              id: 'yt-' + candVid,
              source: 'youtube',
              videoId: candVid,
              title: res.track.title || 'YouTube Şarkısı',
              artist: res.track.artist || 'YouTube',
              level: res.track.level || 'A2',
              durationSec: res.track.durationSec || 210,
              lrclibQuery: (res.track.artist ? res.track.artist + ' ' : '') + (res.track.title || ''),
              curated: false
            });
            trk.isDiscovery = !isSongSavedInPlaylist(trk);
            if (res.track.lines && res.track.lines.length) {
              lyricsCache[trk.id] = {
                lines: ensureLinesWithWords(res.track.lines),
                source: res.track.source || 'lrclib',
                fetchedAt: Date.now()
              };
            }
            ephemeralDiscoverySongs[trk.id] = trk;
            selectAndLoadSong(trk.id, true);
            toast('🎲 Keşif: ' + trk.title + ' — ' + trk.artist);
            if (discoveryVideoQueue.length < 6) refillYouTubeRadioQueue(candVid);
            return;
          }
        }
      }

      // 3) Geniş Keşif Havuzundan (LANORK_DISCOVERY_POOL) anında rastgele şarkı seç + RD mix besle
      var poolCandidates = getUnseenPoolCandidates();
      if (!poolCandidates.length && Array.isArray(global.LANORK_DISCOVERY_POOL) && global.LANORK_DISCOVERY_POOL.length) {
        // Tüm havuz gezildiyse sıfırla ve sınırsız devam et
        discoveredSeenIds = Object.create(null);
        poolCandidates = getUnseenPoolCandidates();
      }
      if (poolCandidates.length) {
        var pickRaw = poolCandidates[Math.floor(Math.random() * poolCandidates.length)];
        discoveredSeenIds[pickRaw.videoId] = true;
        var discSong = normalizeSongMeta(Object.assign({ source: 'youtube', curated: false }, pickRaw));
        discSong.isDiscovery = !isSongSavedInPlaylist(discSong);
        ephemeralDiscoverySongs[discSong.id] = discSong;
        selectAndLoadSong(discSong.id, true);
        toast('🎲 Keşif: ' + discSong.title + ' — ' + discSong.artist);
        // Arka planda bu şarkının YouTube Radyo (RD) önerilerini kuyruğa al
        if (navigator.onLine !== false) refillYouTubeRadioQueue(discSong.videoId);
        return;
      }

      // 4) Son çare: mevcut listeden rastgele seç
      var list = getVerifiedPlaylist();
      if (!list.length) list = getOfflineDemoSongs();
      if (list.length) {
        var cands = list.filter(function (s) { return s.id !== activeSongId; });
        var fallbackPick = cands[Math.floor(Math.random() * cands.length)] || list[0];
        selectAndLoadSong(fallbackPick.id, true);
      }
    } finally {
      discoveryBusy = false;
      var btn = rootContainer ? rootContainer.querySelector('#song-btn-random') : null;
      if (btn) btn.textContent = '🔀 Rastgele';
    }
  }

  function playRandomSong() {
    discoverAndPlayRandomSong();
  }

  function deleteCustomSong(songId) {
    var st = getState();
    var idx = -1;
    for (var i = 0; i < st.customSongs.length; i++) {
      if (st.customSongs[i] && st.customSongs[i].id === songId) {
        idx = i;
        break;
      }
    }
    var removed = null;
    if (idx >= 0) {
      removed = st.customSongs.splice(idx, 1)[0];
    } else {
      if (!Array.isArray(st.hiddenCuratedIds)) st.hiddenCuratedIds = [];
      if (st.hiddenCuratedIds.indexOf(songId) === -1) {
        st.hiddenCuratedIds.push(songId);
      }
    }
    delete lyricsCache[songId];
    delete lyricsLoadError[songId];
    saveState();
    updateNavBadges();

    if (global.LanorkMediaDB) {
      if (typeof global.LanorkMediaDB.deleteLyrics === 'function') {
        global.LanorkMediaDB.deleteLyrics(songId).catch(function () {});
      }
      if (removed && removed.source === 'mp3' && typeof global.LanorkMediaDB.deleteAudio === 'function') {
        global.LanorkMediaDB.deleteAudio(songId).catch(function () {});
      }
    }

    toast('Şarkı playlist\'ten kaldırıldı.');

    if (activeSongId === songId) {
      var remaining = getVerifiedPlaylist();
      var next = remaining[0] || getOfflineDemoSongs()[0] || null;
      activeSongId = next ? next.id : null;
      renderWorkspace();
      if (next) {
        loadSongMedia(next, false);
        ensureLyricsForSong(next, { silent: false });
      } else {
        stopAllPlayback(false);
      }
    } else {
      renderQueueSection();
    }
  }

  // =========================================================================
  // 11. STİL ENJEKSİYONU (Uygulama Temasıyla Uyumlu, Kompakt & Modern)
  // =========================================================================
  function injectStyles() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('lanork-songs-studio-css')) return;

    var css = [
      '.songs-view{display:flex;flex-direction:column;gap:12px;padding:4px 0 28px;}',

      /* 1. Tek Satırlık Akıllı Yapıştırma Çubuğu */
      '.songs-smart-bar{display:flex;align-items:center;gap:6px;background:var(--surface,#fff);border:1.5px solid var(--border,#E7E5E4);border-radius:var(--radius-lg,14px);padding:6px 6px 6px 12px;box-shadow:var(--shadow-xs,0 1px 2px rgba(0,0,0,0.04));}',
      '.songs-smart-bar:focus-within{border-color:var(--accent,#0F766E);box-shadow:0 0 0 3px var(--accent-ring,rgba(15,118,110,0.14));}',
      '#songs-smart-input{flex:1;min-width:0;border:none;background:transparent;font-family:var(--font-sans,inherit);font-size:0.88rem;color:var(--ink,#1C1917);outline:none;padding:6px 0;}',
      '#songs-smart-input::placeholder{color:var(--ink-muted,#78716C);}',
      '#songs-smart-add{border:none;border-radius:var(--radius-md,10px);background:var(--accent,#0F766E);color:#fff;font-family:var(--font-sans,inherit);font-size:0.84rem;font-weight:700;padding:8px 14px;min-height:36px;cursor:pointer;flex-shrink:0;transition:background 0.15s,transform 0.12s;}',
      '#songs-smart-add:hover{background:var(--accent-hover,#0D655E);}',
      '#songs-smart-add:active{transform:scale(0.97);}',
      '#songs-mp3-btn{border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-md,10px);background:var(--surface-soft,#F5F5F4);color:var(--ink,#1C1917);width:36px;height:36px;flex:0 0 36px;display:inline-flex;align-items:center;justify-content:center;font-size:1rem;cursor:pointer;transition:background 0.15s,border-color 0.15s;}',
      '#songs-mp3-btn:hover{border-color:var(--accent,#0F766E);background:var(--accent-soft,rgba(15,118,110,0.08));}',

      /* Dinamik Durum / İlerleme Şeridi */
      '.songs-ingest-status{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 12px;border-radius:var(--radius-md,10px);font-size:0.8rem;font-weight:600;border:1px solid var(--border,#E7E5E4);background:var(--surface-soft,#F5F5F4);color:var(--ink,#1C1917);}',
      '.songs-ingest-status[hidden]{display:none;}',
      '.songs-ingest-status.is-loading,.songs-ingest-status.is-playlist{background:var(--accent-soft,rgba(15,118,110,0.09));border-color:var(--accent-border,rgba(15,118,110,0.3));color:var(--accent,#0F766E);}',
      '.songs-ingest-status.is-ok{background:var(--success-soft,#ECFDF5);border-color:rgba(16,185,129,0.35);color:var(--success,#047857);}',
      '.songs-ingest-status.is-warn{background:var(--warn-soft,#FFFBEB);border-color:rgba(217,119,6,0.45);color:var(--warn,#B45309);}',
      '.songs-ingest-status.is-error{background:var(--danger-soft,#FEF2F2);border-color:rgba(220,38,38,0.35);color:var(--danger,#B91C1C);}',
      '.songs-ingest-text{flex:1;min-width:0;line-height:1.35;}',
      '.songs-ingest-stop{border:1px solid currentColor;background:transparent;color:inherit;border-radius:var(--radius-pill,999px);padding:4px 10px;font-size:0.74rem;font-weight:700;cursor:pointer;flex-shrink:0;}',
      '.songs-ingest-dismiss{border:none;background:transparent;color:inherit;font-size:0.85rem;cursor:pointer;padding:2px 4px;opacity:0.75;flex-shrink:0;}',

      /* 2. Oynatıcı Kartı */
      '.songs-player-card{background:var(--surface,#fff);border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-xl,18px);padding:12px;box-shadow:var(--shadow-sm,0 2px 8px rgba(0,0,0,0.05));display:flex;flex-direction:column;gap:10px;}',
      '.song-yt-wrap{position:relative;width:100%;height:205px;border-radius:var(--radius-md,12px);overflow:hidden;background:#141210;border:1px solid var(--border,#E7E5E4);}',
      '#yt-player-host,.song-yt-wrap iframe{width:100%;height:205px;border:0;display:block;}',
      '.song-yt-fallback{height:205px;padding:18px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:8px;color:#F5F0E8;font-size:0.84rem;}',
      '.song-yt-fallback button{border:1px solid rgba(255,255,255,0.3);background:rgba(255,255,255,0.12);color:#fff;border-radius:999px;padding:6px 14px;font-size:0.78rem;font-weight:700;cursor:pointer;}',

      /* MP3 / Çevrimdışı Kompakt Ses Dalgası Çubuğu */
      '.song-audio-box{background:var(--surface-soft,#F5F5F4);border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-md,12px);padding:12px;display:flex;flex-direction:column;gap:8px;}',
      '.song-wave-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}',
      '.song-wave-bars{display:flex;align-items:flex-end;gap:3px;height:22px;}',
      '.song-wave-bars span{width:3px;height:6px;border-radius:2px;background:var(--amber,#D97706);transition:height 0.2s;}',
      '.song-wave-bars.is-playing span{animation:lanorkWave 0.9s ease-in-out infinite alternate;}',
      '.song-wave-bars.is-playing span:nth-child(2){animation-delay:0.15s;}',
      '.song-wave-bars.is-playing span:nth-child(3){animation-delay:0.3s;}',
      '.song-wave-bars.is-playing span:nth-child(4){animation-delay:0.45s;}',
      '.song-wave-bars.is-playing span:nth-child(5){animation-delay:0.2s;}',
      '@keyframes lanorkWave{0%{height:5px;}100%{height:20px;}}',
      '.song-seek-bar{width:100%;accent-color:var(--amber,#D97706);cursor:pointer;margin:0;}',
      '.song-time-row{display:flex;justify-content:space-between;font-size:0.72rem;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink-muted,#78716C);}',

      /* Tek Satır Başlık Şeridi */
      '.song-now-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;}',
      '.song-now-meta{min-width:0;flex:1;display:flex;align-items:baseline;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.song-now-title{font-family:var(--font-serif,Georgia,serif);font-size:1rem;font-weight:700;color:var(--ink,#1C1917);overflow:hidden;text-overflow:ellipsis;}',
      '.song-now-artist{font-size:0.8rem;color:var(--ink-secondary,#57534E);overflow:hidden;text-overflow:ellipsis;}',
      '.song-now-badges{display:flex;align-items:center;gap:5px;flex-shrink:0;}',
      '.song-pill{font-size:0.69rem;font-weight:800;padding:2px 7px;border-radius:999px;background:var(--surface-soft,#F5F5F4);color:var(--ink-secondary,#57534E);white-space:nowrap;}',
      '.song-srs-pill{font-size:0.69rem;font-weight:700;padding:2px 8px;border-radius:999px;background:var(--surface-soft,#F5F5F4);color:var(--ink-secondary,#57534E);white-space:nowrap;}',
      '.song-srs-pill.is-due{background:var(--warn-soft,#FFFBEB);color:var(--warn,#B45309);border:1px solid rgba(217,119,6,0.35);}',
      '.song-srs-pill.is-day1,.song-srs-pill.is-day3{background:var(--accent-soft,rgba(15,118,110,0.1));color:var(--accent,#0F766E);}',
      '.song-srs-pill.is-day7,.song-srs-pill.is-mastery{background:var(--success-soft,#ECFDF5);color:var(--success,#047857);}',

      /* Başparmak Kontrol Barı (Tek Satır) */
      '.song-thumb-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;}',
      '.song-thumb-btn{min-width:42px;height:42px;padding:0 12px;border-radius:var(--radius-md,10px);border:1px solid var(--border,#E7E5E4);background:var(--surface-soft,#F5F5F4);color:var(--ink,#1C1917);font-size:0.9rem;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;transition:background 0.14s,border-color 0.14s,transform 0.12s;}',
      '.song-thumb-btn:hover{border-color:var(--border-strong,#D6D3D1);background:var(--surface-muted,#E7E5E4);}',
      '.song-thumb-btn:active{transform:scale(0.95);}',
      '#song-btn-play{min-width:56px;height:44px;border:none;border-radius:999px;background:var(--amber,#D97706);color:#fff;font-size:1.05rem;box-shadow:0 3px 10px rgba(217,119,6,0.28);}',
      '#song-btn-play:hover{background:var(--amber-dark,#B45309);}',
      '#song-btn-random{flex:1;max-width:140px;font-size:0.8rem;}',

      /* Kompakt İnce Ayar Satırı */
      '.song-fine-row{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--border,#E7E5E4);}',
      '.song-fine-group{display:flex;align-items:center;gap:4px;}',
      '.song-fine-btn{border:1px solid var(--border,#E7E5E4);background:var(--surface,#fff);color:var(--ink,#1C1917);border-radius:999px;padding:4px 9px;min-height:30px;font-size:0.74rem;font-weight:700;cursor:pointer;transition:border-color 0.14s,color 0.14s,background 0.14s;}',
      '.song-fine-btn:hover{border-color:var(--accent,#0F766E);color:var(--accent,#0F766E);}',
      '#song-nudge-val{font-size:0.72rem;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink-muted,#78716C);min-width:38px;text-align:center;}',
      '#song-btn-complete{background:var(--accent,#0F766E);border-color:var(--accent,#0F766E);color:#fff;padding:4px 12px;}',
      '#song-btn-complete:hover{background:var(--accent-hover,#0D655E);color:#fff;}',

      /* 3. Canlı EN-TR Söz Alanı */
      '.songs-lyrics-card{background:var(--surface,#fff);border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-xl,18px);padding:12px;box-shadow:var(--shadow-sm,0 2px 8px rgba(0,0,0,0.05));display:flex;flex-direction:column;gap:10px;}',
      '.songs-mode-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
      '.song-view-pills{display:inline-flex;background:var(--surface-soft,#F5F5F4);border:1px solid var(--border,#E7E5E4);border-radius:999px;padding:3px;gap:2px;}',
      '.song-view-pill{border:none;background:transparent;color:var(--ink-secondary,#57534E);border-radius:999px;padding:4px 10px;font-size:0.75rem;font-weight:700;cursor:pointer;}',
      '.song-view-pill.is-active{background:var(--surface,#fff);color:var(--ink,#1C1917);box-shadow:var(--shadow-xs,0 1px 2px rgba(0,0,0,0.06));}',
      '.song-lyrics-hint{font-size:0.72rem;color:var(--ink-muted,#78716C);}',

      '.song-lyrics-stage{position:relative;max-height:360px;overflow-y:auto;padding:18px 10px 16px;border-radius:var(--radius-md,12px);background:var(--bg,#FAF8F5);border:1px solid var(--border,#E7E5E4);display:flex;flex-direction:column;gap:8px;scroll-behavior:smooth;}',
      '.song-lyrics-stage .reading-bead{position:absolute;top:0;left:0;width:9px;height:9px;margin-left:-4.5px;border-radius:50%;background:radial-gradient(circle,#FDE68A 0%,#F59E0B 55%,#D97706 100%);box-shadow:0 0 10px 3px rgba(245,158,11,0.55),0 0 20px 6px rgba(217,119,6,0.25);pointer-events:none;z-index:5;opacity:0;transform:translate3d(0,0,0);transition:transform 0.09s cubic-bezier(0.22,1,0.36,1),opacity 0.18s ease;will-change:transform,opacity;}',
      '.song-lyrics-stage .reading-bead.is-visible{opacity:1;}',
      '.song-lyrics-stage .reading-bead.is-hidden{opacity:0;}',

      '.song-line{padding:9px 10px;border-radius:var(--radius-sm,8px);border:1px solid transparent;transition:background 0.18s,opacity 0.2s,border-color 0.18s;}',
      '.song-line.is-dimmed{opacity:0.46;}',
      '.song-line.is-active-line{opacity:1;background:var(--surface,#fff);border-color:var(--border,#E7E5E4);box-shadow:var(--shadow-xs,0 1px 3px rgba(0,0,0,0.05));}',
      '.song-line-top{display:flex;align-items:flex-start;gap:8px;}',
      '.song-line-ts{flex:0 0 auto;border:none;background:transparent;color:var(--ink-muted,#78716C);font-size:0.7rem;font-weight:700;font-variant-numeric:tabular-nums;padding:4px 4px 2px 0;cursor:pointer;opacity:0.75;}',
      '.song-line-ts:hover{color:var(--amber,#D97706);opacity:1;}',
      '.song-line-body{flex:1;min-width:0;}',
      '.song-lyrics-stage.mode-side .song-line-body{display:grid;grid-template-columns:1.15fr 1fr;gap:10px;align-items:baseline;}',
      '.song-en-line{font-family:var(--font-serif,Georgia,serif);font-size:1.05rem;line-height:1.72;color:var(--ink,#1C1917);}',
      '.song-tr-line{margin-top:2px;font-size:0.83rem;line-height:1.42;color:var(--ink-secondary,#57534E);transition:filter 0.2s,opacity 0.2s;}',
      '.song-lyrics-stage.mode-side .song-tr-line{margin-top:0;}',
      '.song-tr-line.is-blurred{filter:blur(5px);user-select:none;cursor:pointer;opacity:0.7;}',
      '.song-tr-line.is-blurred.is-revealed{filter:none;opacity:1;}',

      '.song-word{display:inline-block;padding:1px 2px;border-radius:5px;color:var(--ink,#1C1917);cursor:pointer;transition:color 0.14s,background 0.14s;}',
      '.song-word:hover{background:var(--accent-soft,rgba(15,118,110,0.12));}',
      '.song-word.is-passed{color:var(--ink-secondary,#57534E);}',
      '.song-word.is-active{color:#9A3412;background:rgba(245,158,11,0.16);font-weight:600;}',
      '.song-word.is-tapped,.song-word.is-passed.is-tapped,.song-word.is-active.is-tapped{background:var(--accent,#0F766E) !important;color:#FFFFFF !important;font-weight:700;}',

      '.song-lyrics-loading{padding:28px 14px;text-align:center;color:var(--ink-secondary,#57534E);font-size:0.86rem;display:flex;flex-direction:column;align-items:center;gap:8px;}',
      '.song-spinner{width:22px;height:22px;border:2.5px solid var(--border,#E7E5E4);border-top-color:var(--amber,#D97706);border-radius:50%;animation:lanorkSpin 0.8s linear infinite;}',
      '@keyframes lanorkSpin{to{transform:rotate(360deg);}}',

      /* 4. Doğrulanmış Sınırsız Playlist Kuyruğu */
      '.songs-queue-card{background:var(--surface,#fff);border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-xl,18px);padding:12px;box-shadow:var(--shadow-sm,0 2px 8px rgba(0,0,0,0.05));display:flex;flex-direction:column;gap:8px;}',
      '.songs-queue-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
      '.songs-queue-title{margin:0;font-family:var(--font-serif,Georgia,serif);font-size:0.98rem;font-weight:700;color:var(--ink,#1C1917);}',
      '#songs-queue-filter{width:100%;border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-md,10px);background:var(--bg,#FAF8F5);padding:7px 10px;font-size:0.82rem;color:var(--ink,#1C1917);outline:none;}',
      '#songs-queue-filter:focus{border-color:var(--accent,#0F766E);}',
      '.songs-queue-list{display:flex;flex-direction:column;gap:4px;}',
      '.queue-row{display:flex;align-items:center;gap:9px;padding:8px 9px;border-radius:var(--radius-md,10px);border:1px solid transparent;cursor:pointer;transition:background 0.14s,border-color 0.14s;}',
      '.queue-row:hover{background:var(--surface-soft,#F5F5F4);}',
      '.queue-row.is-active{background:var(--accent-softer,rgba(15,118,110,0.08));border-color:var(--accent-border,rgba(15,118,110,0.32));}',
      '.queue-idx{width:22px;flex:0 0 22px;text-align:center;font-size:0.76rem;font-weight:700;color:var(--ink-muted,#78716C);display:flex;align-items:center;justify-content:center;}',
      '.eq-bars{display:inline-flex;align-items:flex-end;gap:2px;height:14px;}',
      '.eq-bars i{display:block;width:3px;background:var(--amber,#D97706);border-radius:2px;animation:lanorkEq 0.75s ease-in-out infinite alternate;}',
      '.eq-bars i:nth-child(1){height:6px;animation-delay:0s;}',
      '.eq-bars i:nth-child(2){height:12px;animation-delay:0.2s;}',
      '.eq-bars i:nth-child(3){height:8px;animation-delay:0.4s;}',
      '@keyframes lanorkEq{0%{height:4px;}100%{height:14px;}}',
      '.queue-meta{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}',
      '.queue-song-title{font-size:0.88rem;font-weight:700;color:var(--ink,#1C1917);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.queue-song-artist{font-size:0.74rem;color:var(--ink-secondary,#57534E);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
      '.queue-badges{display:flex;align-items:center;gap:4px;flex-shrink:0;}',
      '.queue-ready-badge{font-size:0.66rem;font-weight:700;padding:2px 6px;border-radius:999px;background:var(--success-soft,#ECFDF5);color:var(--success,#047857);white-space:nowrap;}',
      '.queue-del-btn{border:none;background:transparent;color:var(--ink-muted,#78716C);width:26px;height:26px;border-radius:50%;font-size:0.95rem;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;}',
      '.queue-del-btn:hover{background:var(--danger-soft,#FEF2F2);color:var(--danger,#B91C1C);}',

      /* 5. Çevrimdışı Stüdyo Parçaları (<details>) */
      '.songs-offline-details{background:var(--surface,#fff);border:1px solid var(--border,#E7E5E4);border-radius:var(--radius-lg,14px);padding:8px 12px;}',
      '.songs-offline-details summary{font-size:0.82rem;font-weight:700;color:var(--ink-secondary,#57534E);cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;padding:4px 0;}',
      '.songs-offline-details summary::-webkit-details-marker{display:none;}',
      '.songs-offline-list{margin-top:8px;display:flex;flex-direction:column;gap:4px;}'
    ].join('\n');

    var style = document.createElement('style');
    style.id = 'lanork-songs-studio-css';
    style.textContent = css;
    document.head.appendChild(style);
  }

  // =========================================================================
  // 12. ARAYÜZ RENDER FONKSİYONLARI
  // =========================================================================
  function renderLyricsStage() {
    if (!rootContainer) return;
    var stage = rootContainer.querySelector('#song-lyrics-stage');
    if (!stage) return;

    var song = findSongById(activeSongId);
    if (!song) {
      stage.innerHTML = '<div class="song-lyrics-loading">Bir şarkı seçin.</div>';
      return;
    }

    stage.className = 'song-lyrics-stage' + (viewMode === 'side' ? ' mode-side' : '');

    if (lyricsLoadingId === song.id) {
      stage.innerHTML =
        '<div class="song-lyrics-loading">' +
          '<div class="song-spinner" aria-hidden="true"></div>' +
          '<div>EN–TR zamanlı sözler yükleniyor...</div>' +
        '</div>';
      return;
    }

    var lines = getCachedLinesForSong(song);
    if (!lines || !lines.length) {
      var errMsg = lyricsLoadError[song.id] || 'Zamanlı sözler hazırlanıyor...';
      stage.innerHTML =
        '<div class="song-lyrics-loading">' +
          '<div>' + escapeHTML(errMsg) + '</div>' +
          '<button type="button" class="song-fine-btn" id="btn-retry-lyrics">Tekrar Dene</button>' +
        '</div>';
      var retryBtn = stage.querySelector('#btn-retry-lyrics');
      if (retryBtn) {
        retryBtn.addEventListener('click', function () {
          ensureLyricsForSong(song, { silent: false });
        });
      }
      return;
    }

    var html = ['<div class="reading-bead is-hidden" aria-hidden="true"></div>'];
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var wordsHtml = [];
      var words = line.words || [];
      for (var w = 0; w < words.length; w++) {
        var tok = words[w].text;
        wordsHtml.push(
          '<span class="song-word" data-lidx="' + i + '" data-widx="' + w + '" data-raw="' + escapeHTML(tok) + '" data-lang="en">' +
            escapeHTML(tok) +
          '</span>'
        );
      }

      var isBlurred = viewMode === 'blur' && !revealedTrLines[i];
      var trCls = 'song-tr-line' + (viewMode === 'blur' ? (' is-blurred' + (revealedTrLines[i] ? ' is-revealed' : '')) : '');

      html.push(
        '<div class="song-line" data-lidx="' + i + '" data-start-ms="' + line.startMs + '">' +
          '<div class="song-line-top">' +
            '<button type="button" class="song-line-ts" data-seek-sec="' + (line.startMs / 1000).toFixed(2) + '" title="Bu satıra sar">' +
              formatTime(line.startMs / 1000) +
            '</button>' +
            '<div class="song-line-body">' +
              '<div class="song-en-line">' + wordsHtml.join(' ') + '</div>' +
              (line.tr ? ('<div class="' + trCls + '" data-tr-idx="' + i + '">' + escapeHTML(line.tr) + '</div>') : '') +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }

    stage.innerHTML = html.join('');
    lastLineIdx = -1;
    lastWordIdx = -1;
    updateSyncFrame(getRawCurrentTimeSec() * 1000, false);
  }

  function renderQueueSection() {
    if (!rootContainer) return;
    var queueWrap = rootContainer.querySelector('#songs-queue-container');
    if (!queueWrap) return;

    var verified = getVerifiedPlaylist();
    var showFilter = verified.length > 10;
    var q = queueFilterText.trim().toLowerCase();
    var filtered = q
      ? verified.filter(function (s) {
          return (s.title + ' ' + s.artist + ' ' + s.level).toLowerCase().indexOf(q) !== -1;
        })
      : verified;

    var rowsHtml = [];
    for (var i = 0; i < filtered.length; i++) {
      var s = filtered[i];
      var isAct = s.id === activeSongId;
      var srs = getSrsBadgeInfo(s.id);
      var canDel = true;

      rowsHtml.push(
        '<div class="queue-row' + (isAct ? ' is-active' : '') + '" data-song-id="' + escapeHTML(s.id) + '">' +
          '<div class="queue-idx">' +
            (isAct
              ? '<span class="eq-bars" aria-label="Çalıyor"><i></i><i></i><i></i></span>'
              : String(i + 1)) +
          '</div>' +
          '<div class="queue-meta">' +
            '<div class="queue-song-title">' + escapeHTML(s.title) + '</div>' +
            '<div class="queue-song-artist">' + escapeHTML(s.artist) + '</div>' +
          '</div>' +
          '<div class="queue-badges">' +
            '<span class="queue-ready-badge">✓ Söz Hazır</span>' +
            '<span class="song-pill">' + escapeHTML(s.level) + '</span>' +
            '<span class="song-srs-pill ' + srs.cls + '">' + escapeHTML(srs.label) + '</span>' +
            (canDel
              ? '<button type="button" class="queue-del-btn" data-del-id="' + escapeHTML(s.id) + '" title="Playlist\'ten sil" aria-label="Sil">×</button>'
              : '') +
          '</div>' +
        '</div>'
      );
    }

    if (!rowsHtml.length) {
      rowsHtml.push('<div style="padding:12px;text-align:center;font-size:0.82rem;color:var(--ink-muted,#78716C);">Eşleşen şarkı bulunamadı.</div>');
    }

    var filterHtml = showFilter
      ? '<input id="songs-queue-filter" type="search" placeholder="Playlist içinde ara (' + verified.length + ' şarkı)..." value="' + escapeHTML(queueFilterText) + '">'
      : '';

    var existingFilter = queueWrap.querySelector('#songs-queue-filter');
    var hadFocus = existingFilter && document.activeElement === existingFilter;
    var selStart = hadFocus ? existingFilter.selectionStart : null;

    queueWrap.innerHTML =
      '<div class="songs-queue-head">' +
        '<h3 class="songs-queue-title">Doğrulanmış Playlist (' + verified.length + ')</h3>' +
      '</div>' +
      filterHtml +
      '<div class="songs-queue-list">' + rowsHtml.join('') + '</div>';

    var newFilter = queueWrap.querySelector('#songs-queue-filter');
    if (newFilter) {
      if (hadFocus) {
        newFilter.focus();
        if (selStart !== null) {
          try { newFilter.setSelectionRange(selStart, selStart); } catch (_) {}
        }
      }
      newFilter.addEventListener('input', function (e) {
        queueFilterText = e.target.value || '';
        renderQueueSection();
      });
    }

    // Çevrimdışı demo bölümündeki aktif durum da güncellensin
    var offlineRows = rootContainer.querySelectorAll('.songs-offline-list .queue-row');
    for (var k = 0; k < offlineRows.length; k++) {
      var sid = offlineRows[k].getAttribute('data-song-id');
      offlineRows[k].classList.toggle('is-active', sid === activeSongId);
    }
  }

  function renderHeaderAndQueueOnly() {
    if (!rootContainer) return;
    var song = findSongById(activeSongId);
    if (song) {
      var titleEl = rootContainer.querySelector('.song-now-title');
      var artistEl = rootContainer.querySelector('.song-now-artist');
      var levelEl = rootContainer.querySelector('#song-now-level');
      var srsEl = rootContainer.querySelector('#song-now-srs');
      var nudgeValEl = rootContainer.querySelector('#song-nudge-val');
      if (titleEl) titleEl.textContent = song.title;
      if (artistEl) artistEl.textContent = '· ' + song.artist;
      if (levelEl) levelEl.textContent = song.level;
      if (srsEl) {
        var srs = getSrsBadgeInfo(song.id);
        srsEl.textContent = srs.label;
        srsEl.className = 'song-srs-pill ' + srs.cls;
      }
      if (nudgeValEl) {
        nudgeValEl.textContent = formatOffset(getSongOffsetMs(song.id));
      }
      var saveBtnEl = rootContainer.querySelector('#song-btn-save-discovery');
      if (saveBtnEl) {
        var saved = isSongSavedInPlaylist(song);
        saveBtnEl.hidden = saved;
        saveBtnEl.textContent = saved ? '♥ Kaydedildi' : '♡ Listeye Kaydet';
      }
    }
    renderQueueSection();
  }

  function renderWorkspace() {
    if (!rootContainer) return;
    injectStyles();

    var song = findSongById(activeSongId);
    if (!song) {
      var initial = getVerifiedPlaylist()[0] || getOfflineDemoSongs()[0] || null;
      if (initial) {
        activeSongId = initial.id;
        song = initial;
      }
    }

    var srs = song ? getSrsBadgeInfo(song.id) : { label: 'Gün 0', cls: 'is-day0' };
    var offsetStr = song ? formatOffset(getSongOffsetMs(song.id)) : '0.0s';
    var rateLabel = playbackRate.toFixed(2).replace(/\.00$/, '.0') + 'x';
    var playing = isMediaPlaying();
    var isYoutube = Boolean(song && song.source === 'youtube');
    var offlineDemos = getOfflineDemoSongs();

    var mediaHtml = '';
    if (isYoutube) {
      mediaHtml =
        '<div id="song-yt-wrap" class="song-yt-wrap">' +
          '<div id="' + ytHostElId + '" class="yt-player-host"></div>' +
        '</div>';
    } else if (song) {
      mediaHtml =
        '<div class="song-audio-box">' +
          '<div class="song-wave-row">' +
            '<div class="song-wave-bars' + (playing ? ' is-playing' : '') + '" aria-hidden="true">' +
              '<span></span><span></span><span></span><span></span><span></span>' +
            '</div>' +
            '<span class="song-pill">' + (song.source === 'mp3' ? '💾 Yerel MP3' : '🎹 Çevrimdışı Stüdyo') + '</span>' +
          '</div>' +
          '<input id="song-seek-bar" class="song-seek-bar" type="range" min="0" max="' + Math.max(1, song.durationSec || 30) + '" value="0">' +
          '<div class="song-time-row">' +
            '<span id="song-time-cur">0:00</span>' +
            '<span id="song-time-dur">' + formatTime(song.durationSec || 0) + '</span>' +
          '</div>' +
        '</div>';
    }

    var offlineRowsHtml = [];
    for (var d = 0; d < offlineDemos.length; d++) {
      var ds = offlineDemos[d];
      var dAct = ds.id === activeSongId;
      var dSrs = getSrsBadgeInfo(ds.id);
      offlineRowsHtml.push(
        '<div class="queue-row' + (dAct ? ' is-active' : '') + '" data-song-id="' + escapeHTML(ds.id) + '">' +
          '<div class="queue-idx">' + (dAct ? '<span class="eq-bars"><i></i><i></i><i></i></span>' : String(d + 1)) + '</div>' +
          '<div class="queue-meta">' +
            '<div class="queue-song-title">' + escapeHTML(ds.title) + '</div>' +
            '<div class="queue-song-artist">' + escapeHTML(ds.artist) + '</div>' +
          '</div>' +
          '<div class="queue-badges">' +
            '<span class="song-pill">' + escapeHTML(ds.level) + '</span>' +
            '<span class="song-srs-pill ' + dSrs.cls + '">' + escapeHTML(dSrs.label) + '</span>' +
          '</div>' +
        '</div>'
      );
    }

    rootContainer.innerHTML =
      '<div class="songs-view">' +
        /* 1. Tek Satırlık Akıllı Yapıştırma Çubuğu */
        '<div class="songs-smart-bar">' +
          '<input id="songs-smart-input" type="text" placeholder="YouTube şarkı / playlist linki yapıştır..." autocomplete="off">' +
          '<button id="songs-smart-add" type="button">Ekle</button>' +
          '<button id="songs-mp3-btn" type="button" title="Cihazdan MP3" aria-label="Cihazdan MP3">💾</button>' +
          '<input id="songs-mp3-file" type="file" accept="audio/*" hidden>' +
        '</div>' +
        '<div id="songs-ingest-status" class="songs-ingest-status" hidden></div>' +

        /* 2. Playlist Oynatıcı Kartı */
        '<div class="songs-player-card">' +
          mediaHtml +
          (song
            ? '<div class="song-now-bar">' +
                '<div class="song-now-meta">' +
                  '<span class="song-now-title">' + escapeHTML(song.title) + '</span>' +
                  '<span class="song-now-artist">· ' + escapeHTML(song.artist) + '</span>' +
                '</div>' +
                '<div class="song-now-badges">' +
                  '<span id="song-now-level" class="song-pill">' + escapeHTML(song.level) + '</span>' +
                  '<span id="song-now-srs" class="song-srs-pill ' + srs.cls + '">' + escapeHTML(srs.label) + '</span>' +
                '</div>' +
              '</div>'
            : '') +
          '<div class="song-thumb-bar">' +
            '<button id="song-btn-prev" class="song-thumb-btn" type="button" aria-label="Önceki şarkı">⏮</button>' +
            '<button id="song-btn-play" class="song-thumb-btn' + (playing ? ' is-playing' : '') + '" type="button" aria-label="' + (playing ? 'Duraklat' : 'Oynat') + '">' + (playing ? '⏸' : '▶') + '</button>' +
            '<button id="song-btn-next" class="song-thumb-btn" type="button" aria-label="Sonraki şarkı">⏭</button>' +
            '<button id="song-btn-random" class="song-thumb-btn" type="button">🔀 Rastgele</button>' +
          '</div>' +
          '<div class="song-fine-row">' +
            '<div class="song-fine-group">' +
              '<button id="song-btn-rate" class="song-fine-btn" type="button" title="Oynatma hızı">' + rateLabel + '</button>' +
              '<button id="song-nudge-minus" class="song-fine-btn" type="button" title="Sözü 0.5sn geri al">-0.5s</button>' +
              '<span id="song-nudge-val">' + offsetStr + '</span>' +
              '<button id="song-nudge-plus" class="song-fine-btn" type="button" title="Sözü 0.5sn ileri al">+0.5s</button>' +
              '<button id="song-btn-line-up" class="song-fine-btn" type="button" title="Aktif sözü bir üst satıra al">▲ Üst Satır</button>' +
              '<button id="song-btn-line-down" class="song-fine-btn" type="button" title="Aktif sözü bir alt satıra al">▼ Alt Satır</button>' +
              '<button id="song-btn-sync-now" class="song-fine-btn" type="button" title="Şarkıcı ilk satırı okumaya başladığında tek tıkla tüm şarkıyı hizala">🎯 1. Satıra Hizala</button>' +
            '</div>' +
            '<div class="song-fine-group">' +
              '<button id="song-btn-save-discovery" class="song-fine-btn" type="button"' + (!song || isSongSavedInPlaylist(song) ? ' hidden' : '') + ' style="color:#be123c;border-color:#fda4af;background:#fff1f2;">♡ Listeye Kaydet</button>' +
              '<button id="song-btn-radio" class="song-fine-btn' + (ytAutoDiscover ? ' is-active' : '') + '" type="button" title="Şarkı bitince YouTube mantığıyla bambaşka şarkıya otomatik geç">' + (ytAutoDiscover ? '∞ Oto Keşif: Açık' : '∞ Oto Keşif: Kapalı') + '</button>' +
              '<button id="song-btn-complete" class="song-fine-btn" type="button">✓ Çalıştım</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        /* 3. Canlı EN-TR Söz Alanı */
        '<div class="songs-lyrics-card">' +
          '<div class="songs-mode-row">' +
            '<div class="song-view-pills" role="tablist" aria-label="Söz görünüm modu">' +
              '<button type="button" class="song-view-pill' + (viewMode === 'stacked' ? ' is-active' : '') + '" data-mode="stacked">Alt Alta</button>' +
              '<button type="button" class="song-view-pill' + (viewMode === 'side' ? ' is-active' : '') + '" data-mode="side">Yan Yana</button>' +
              '<button type="button" class="song-view-pill' + (viewMode === 'blur' ? ' is-active' : '') + '" data-mode="blur">TR Bulanık</button>' +
            '</div>' +
            '<button id="song-btn-retranslate" class="song-fine-btn" type="button" title="Sözleri tekrar Türkçe\'ye çevir">🔄 Yeniden Çevir</button>' +
            '<span class="song-lyrics-hint">Kelimeye dokun → dinle &amp; çevir</span>' +
          '</div>' +
          '<div id="song-lyrics-stage" class="song-lyrics-stage"></div>' +
        '</div>' +

        /* 4. Doğrulanmış Sınırsız Playlist Kuyruğu */
        '<div id="songs-queue-container" class="songs-queue-card"></div>' +

        /* 5. Çevrimdışı Stüdyo Parçaları (<details>) */
        (offlineDemos.length
          ? '<details class="songs-offline-details">' +
              '<summary><span>🎹 Çevrimdışı Stüdyo Parçaları (' + offlineDemos.length + ')</span><span>▾</span></summary>' +
              '<div class="songs-offline-list">' + offlineRowsHtml.join('') + '</div>' +
            '</details>'
          : '') +
      '</div>';

    bindWorkspaceEvents();
    renderIngestStatusBar();
    renderLyricsStage();
    renderQueueSection();
  }

  function bindWorkspaceEvents() {
    if (!rootContainer) return;

    // Akıllı yapıştırma çubuğu
    var smartInput = rootContainer.querySelector('#songs-smart-input');
    var smartAddBtn = rootContainer.querySelector('#songs-smart-add');
    if (smartAddBtn) {
      smartAddBtn.addEventListener('click', handleSmartAddSubmit);
    }
    if (smartInput) {
      smartInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleSmartAddSubmit();
        }
      });
    }

    // MP3 seçici
    var mp3Btn = rootContainer.querySelector('#songs-mp3-btn');
    var mp3Input = rootContainer.querySelector('#songs-mp3-file');
    if (mp3Btn && mp3Input) {
      mp3Btn.addEventListener('click', function () {
        mp3Input.value = '';
        mp3Input.click();
      });
      mp3Input.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0];
        if (file) handleMp3FilePicked(file);
      });
    }

    // Başparmak kontrolleri
    var prevBtn = rootContainer.querySelector('#song-btn-prev');
    var playBtn = rootContainer.querySelector('#song-btn-play');
    var nextBtn = rootContainer.querySelector('#song-btn-next');
    var randBtn = rootContainer.querySelector('#song-btn-random');

    if (prevBtn) {
      prevBtn.addEventListener('click', function () {
        if (getRawCurrentTimeSec() > 3) {
          seekActiveMedia(0);
        } else {
          var prev = getPrevSongInQueue(activeSongId);
          if (prev) selectAndLoadSong(prev.id, true);
        }
      });
    }
    if (playBtn) {
      playBtn.addEventListener('click', function () {
        if (isMediaPlaying()) pauseActiveMedia();
        else playActiveMedia();
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', function () {
        var next = getNextSongInQueue(activeSongId);
        if (next) selectAndLoadSong(next.id, true);
      });
    }
    if (randBtn) {
      randBtn.addEventListener('click', playRandomSong);
    }

    // İnce ayar satırı
    var rateBtn = rootContainer.querySelector('#song-btn-rate');
    var nudgeMinus = rootContainer.querySelector('#song-nudge-minus');
    var nudgePlus = rootContainer.querySelector('#song-nudge-plus');
    var nudgeVal = rootContainer.querySelector('#song-nudge-val');
    var completeBtn = rootContainer.querySelector('#song-btn-complete');

    if (rateBtn) {
      rateBtn.addEventListener('click', function () {
        var idx = SPEED_CYCLE.indexOf(playbackRate);
        var nextRate = SPEED_CYCLE[(idx + 1) % SPEED_CYCLE.length];
        applyPlaybackRate(nextRate);
      });
    }
    if (nudgeMinus) {
      nudgeMinus.addEventListener('click', function () {
        if (!activeSongId) return;
        var next = getSongOffsetMs(activeSongId) - 500;
        setSongOffsetMs(activeSongId, next);
        if (nudgeVal) nudgeVal.textContent = formatOffset(next);
        updateSyncFrame(getRawCurrentTimeSec() * 1000, false);
      });
    }
    if (nudgePlus) {
      nudgePlus.addEventListener('click', function () {
        if (!activeSongId) return;
        var next = getSongOffsetMs(activeSongId) + 500;
        setSongOffsetMs(activeSongId, next);
        if (nudgeVal) nudgeVal.textContent = formatOffset(next);
        updateSyncFrame(getRawCurrentTimeSec() * 1000, false);
      });
    }
    function shiftActiveLineBy(delta) {
      if (!activeSongId) return;
      var song = findSongById(activeSongId);
      var lines = getCachedLinesForSong(song);
      if (!lines || !lines.length) return;
      var currentMs = Math.round(getRawCurrentTimeSec() * 1000);
      var curIdx = lastLineIdx >= 0 ? lastLineIdx : 0;
      var targetIdx = Math.max(0, Math.min(lines.length - 1, curIdx + delta));
      var targetStartMs = Number(lines[targetIdx].startMs) || 0;
      var newOffsetMs = targetStartMs - currentMs + 50;
      setSongOffsetMs(activeSongId, newOffsetMs);
      if (nudgeVal) nudgeVal.textContent = formatOffset(newOffsetMs);
      lastLineIdx = -1;
      lastWordIdx = -1;
      updateSyncFrame(currentMs, true);
    }

    var lineUpBtn = rootContainer.querySelector('#song-btn-line-up');
    if (lineUpBtn) {
      lineUpBtn.addEventListener('click', function () { shiftActiveLineBy(-1); });
    }
    var lineDownBtn = rootContainer.querySelector('#song-btn-line-down');
    if (lineDownBtn) {
      lineDownBtn.addEventListener('click', function () { shiftActiveLineBy(1); });
    }

    var syncNowBtn = rootContainer.querySelector('#song-btn-sync-now');
    if (syncNowBtn) {
      syncNowBtn.addEventListener('click', function () {
        if (!activeSongId) return;
        var song = findSongById(activeSongId);
        var lines = getCachedLinesForSong(song);
        if (!lines || !lines.length) {
          toast('Önce sözlerin yüklenmesini bekle.');
          return;
        }
        var currentMs = Math.round(getRawCurrentTimeSec() * 1000);
        var firstStartMs = Number(lines[0].startMs) || 0;
        var newOffsetMs = firstStartMs - currentMs;
        setSongOffsetMs(activeSongId, newOffsetMs);
        if (nudgeVal) nudgeVal.textContent = formatOffset(newOffsetMs);
        lastLineIdx = -1;
        lastWordIdx = -1;
        updateSyncFrame(currentMs, true);
        toast('🎯 1. satır şu anki saniyeye hizalandı (' + formatOffset(newOffsetMs) + ')!');
      });
    }
    var retranslateBtn = rootContainer.querySelector('#song-btn-retranslate');
    if (retranslateBtn) {
      retranslateBtn.addEventListener('click', function () {
        if (!activeSongId) return;
        var song = findSongById(activeSongId);
        var lines = getCachedLinesForSong(song);
        if (!song || !lines || !lines.length) return;
        var pipeline = global.LanorkLyricsPipeline;
        if (!pipeline || typeof pipeline.translateLinesBatch !== 'function') return;
        retranslateBtn.textContent = '⏳ Çevriliyor...';
        var plainLines = lines.map(function (l) {
          return Object.assign({}, l, { tr: '' });
        });
        pipeline.translateLinesBatch(plainLines).then(function (translated) {
          if (Array.isArray(translated) && translated.length) {
            lyricsCache[song.id] = {
              lines: ensureLinesWithWords(translated),
              source: 'retranslated',
              fetchedAt: Date.now()
            };
            if (global.LanorkMediaDB && typeof global.LanorkMediaDB.saveLyrics === 'function') {
              global.LanorkMediaDB.saveLyrics(song.id, {
                songId: song.id,
                title: song.title,
                artist: song.artist,
                lines: lyricsCache[song.id].lines,
                fetchedAt: Date.now()
              }).catch(function () {});
            }
            if (activeSongId === song.id) renderLyricsStage();
            toast('✓ Sözler Türkçe\'ye yeniden çevrildi!');
          }
        }).catch(function () {
          toast('Çeviri yenilenemedi.');
        }).finally(function () {
          retranslateBtn.textContent = '🔄 Yeniden Çevir';
        });
      });
    }
    if (completeBtn) {
      completeBtn.addEventListener('click', function () {
        if (activeSongId) markSongCompleted(activeSongId);
      });
    }
    var saveDiscoveryBtn = rootContainer.querySelector('#song-btn-save-discovery');
    if (saveDiscoveryBtn) {
      saveDiscoveryBtn.addEventListener('click', saveActiveDiscoverySong);
    }
    var radioBtn = rootContainer.querySelector('#song-btn-radio');
    if (radioBtn) {
      radioBtn.addEventListener('click', function () {
        ytAutoDiscover = !ytAutoDiscover;
        radioBtn.textContent = ytAutoDiscover ? '∞ Oto Keşif: Açık' : '∞ Oto Keşif: Kapalı';
        radioBtn.classList.toggle('is-active', ytAutoDiscover);
        toast(ytAutoDiscover ? '∞ YouTube Oto Keşif açıldı — şarkı bitince yeni şarkıya geçilecek.' : 'Oto Keşif kapatıldı — listeden sırayla çalacak.');
      });
    }

    // MP3 / Demo seek çubuğu
    var seekBar = rootContainer.querySelector('#song-seek-bar');
    if (seekBar) {
      seekBar.addEventListener('input', function () {
        isSeeking = true;
        var curEl = rootContainer.querySelector('#song-time-cur');
        if (curEl) curEl.textContent = formatTime(Number(seekBar.value) || 0);
      });
      seekBar.addEventListener('change', function () {
        isSeeking = false;
        seekActiveMedia(Number(seekBar.value) || 0);
      });
    }

    // Mod seçici (Alt Alta | Yan Yana | TR Bulanık)
    var modePills = rootContainer.querySelectorAll('.song-view-pill');
    for (var m = 0; m < modePills.length; m++) {
      modePills[m].addEventListener('click', function (e) {
        var mode = e.currentTarget.getAttribute('data-mode');
        if (!mode || mode === viewMode) return;
        viewMode = mode;
        for (var j = 0; j < modePills.length; j++) {
          modePills[j].classList.toggle('is-active', modePills[j].getAttribute('data-mode') === mode);
        }
        renderLyricsStage();
      });
    }

    // Söz sahnesi olay delegasyonu (kelime tıklama, zaman damgası sarma, TR açma, elle kaydırma)
    var stage = rootContainer.querySelector('#song-lyrics-stage');
    if (stage) {
      var pauseAutoScroll = function () {
        userScrollPauseUntil = Date.now() + USER_SCROLL_PAUSE_MS;
      };
      stage.addEventListener('wheel', pauseAutoScroll, { passive: true });
      stage.addEventListener('touchstart', pauseAutoScroll, { passive: true });
      stage.addEventListener('pointerdown', pauseAutoScroll, { passive: true });

      stage.addEventListener('click', function (e) {
        var wordEl = e.target.closest('.song-word');
        if (wordEl) {
          e.stopPropagation();
          handleWordClick(wordEl);
          return;
        }

        var trEl = e.target.closest('.song-tr-line.is-blurred');
        if (trEl) {
          e.stopPropagation();
          var trIdx = Number(trEl.getAttribute('data-tr-idx'));
          revealedTrLines[trIdx] = !revealedTrLines[trIdx];
          trEl.classList.toggle('is-revealed', Boolean(revealedTrLines[trIdx]));
          return;
        }

        var tsBtn = e.target.closest('.song-line-ts');
        if (tsBtn) {
          e.stopPropagation();
          var sec = Number(tsBtn.getAttribute('data-seek-sec')) || 0;
          seekActiveMedia(sec);
          if (!isMediaPlaying()) playActiveMedia();
          return;
        }

        var lineEl = e.target.closest('.song-line');
        if (lineEl) {
          var startMs = Number(lineEl.getAttribute('data-start-ms')) || 0;
          seekActiveMedia(startMs / 1000);
        }
      });
    }

    // Kuyruk ve Çevrimdışı Liste tıklamaları (olay delegasyonu)
    var viewEl = rootContainer.querySelector('.songs-view');
    if (viewEl) {
      viewEl.addEventListener('click', function (e) {
        var delBtn = e.target.closest('.queue-del-btn');
        if (delBtn) {
          e.stopPropagation();
          var delId = delBtn.getAttribute('data-del-id');
          if (delId) deleteCustomSong(delId);
          return;
        }

        var row = e.target.closest('.queue-row');
        if (row) {
          var sid = row.getAttribute('data-song-id');
          if (sid) {
            if (sid === activeSongId) {
              if (isMediaPlaying()) pauseActiveMedia();
              else playActiveMedia();
            } else {
              selectAndLoadSong(sid, true);
            }
          }
        }
      });
    }
  }

  // =========================================================================
  // 13. GENEL API (window.LanorkSongs)
  // =========================================================================
  var LanorkSongs = {
    init: function (hostApi) {
      host = hostApi || {};
      getState();
    },

    render: function (containerEl) {
      var target = containerEl || (typeof document !== 'undefined' ? document.getElementById('view-songs') : null);
      if (!target) return;
      rootContainer = target;

      var verified = getVerifiedPlaylist();
      var demos = getOfflineDemoSongs();
      var shouldLoad = false;

      if (!activeSongId || !findSongById(activeSongId)) {
        var first = verified[0] || demos[0] || null;
        if (first) {
          activeSongId = first.id;
          shouldLoad = true;
        }
      }

      renderWorkspace();

      var activeSong = findSongById(activeSongId);
      if (activeSong) {
        if (shouldLoad || (activeSong.source === 'youtube' && !ytPlayer)) {
          loadSongMedia(activeSong, false);
        }
        ensureLyricsForSong(activeSong, { silent: false });
        prefetchNext(activeSong.id);
      }
    },

    stop: function () {
      ingestAbort = true;
      destroyHiddenPlaylistPlayer();
      stopAllPlayback(false);
    },

    getDueCount: function () {
      var today = getLocalDateStr(0);
      var all = getAllPlayableSongs();
      var due = 0;
      for (var i = 0; i < all.length; i++) {
        var s = all[i];
        if (!s || !s.id) continue;
        var p = getSongProgress(s.id);
        if (p.nextDue && p.nextDue <= today) {
          due++;
        }
      }
      return due;
    },

    getBadgeCount: function () {
      return LanorkSongs.getDueCount();
    },

    _testTriggerYtError: function (code) {
      var song = findSongById(activeSongId);
      if (song) activateYouTubeAudioFallback(song, code || 153);
    },
    onPopoverClosed: function () {
      resumeAfterWordPopover();
    },

    onLangChanged: function (lang, isSongsTabActive) {
      discoveryVideoQueue = [];
      discoveredSeenIds = Object.create(null);
      ephemeralDiscoverySongs = Object.create(null);
      var list = getVerifiedPlaylist();
      var first = list[0] || getOfflineDemoSongs()[0] || null;
      activeSongId = first ? first.id : null;
      if (isSongsTabActive && rootContainer && first) {
        selectAndLoadSong(first.id, true);
      } else if (rootContainer) {
        renderWorkspace();
      }
    }
  };

  global.LanorkSongs = LanorkSongs;
})(typeof window !== 'undefined' ? window : globalThis);
