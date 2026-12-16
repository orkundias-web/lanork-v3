(function (global) {
  'use strict';

  var DB_NAME = 'lanork_media_db';
  var DB_VERSION = 2;
  var STORE_NAME = 'audio_blobs';
  var LYRICS_STORE_NAME = 'lyrics_cache';

  // =========================================================================
  // 1. LanorkMediaDB (IndexedDB v2: Audio Blobs + Unlimited Lyrics Cache)
  // =========================================================================

  var dbPromise = null;
  var lyricsMemoryFallback = typeof Map === 'function' ? new Map() : null;
  var lyricsObjectFallback = {};

  function memSetLyrics(id, record) {
    if (lyricsMemoryFallback) {
      lyricsMemoryFallback.set(id, record);
    } else {
      lyricsObjectFallback[id] = record;
    }
  }

  function memGetLyrics(id) {
    if (lyricsMemoryFallback) {
      return lyricsMemoryFallback.has(id) ? lyricsMemoryFallback.get(id) : null;
    }
    return Object.prototype.hasOwnProperty.call(lyricsObjectFallback, id)
      ? lyricsObjectFallback[id]
      : null;
  }

  function memDeleteLyrics(id) {
    if (lyricsMemoryFallback) {
      lyricsMemoryFallback.delete(id);
    } else {
      delete lyricsObjectFallback[id];
    }
  }

  function memListLyricsIds() {
    if (lyricsMemoryFallback) {
      return Array.from(lyricsMemoryFallback.keys()).map(String);
    }
    return Object.keys(lyricsObjectFallback);
  }

  function memCountLyrics() {
    if (lyricsMemoryFallback) {
      return lyricsMemoryFallback.size;
    }
    return Object.keys(lyricsObjectFallback).length;
  }

  function getIndexedDB() {
    try {
      var idb =
        (global && (global.indexedDB || global.mozIndexedDB || global.webkitIndexedDB || global.msIndexedDB)) ||
        null;
      return idb || null;
    } catch (err) {
      return null;
    }
  }

  function makeStorageError(message, cause) {
    var error = new Error(message);
    error.name = 'LanorkMediaDBError';
    if (cause) {
      error.cause = cause;
    }
    return error;
  }

  function openDB() {
    if (dbPromise) {
      return dbPromise;
    }

    var idb = getIndexedDB();
    if (!idb) {
      return Promise.reject(
        makeStorageError('IndexedDB bu tarayıcı veya sandbox ortamında kullanılamıyor.')
      );
    }

    dbPromise = new Promise(function (resolve, reject) {
      var request;
      try {
        request = idb.open(DB_NAME, DB_VERSION);
      } catch (err) {
        dbPromise = null;
        reject(makeStorageError('IndexedDB açılamadı.', err));
        return;
      }

      request.onupgradeneeded = function (event) {
        try {
          var db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(LYRICS_STORE_NAME)) {
            db.createObjectStore(LYRICS_STORE_NAME, { keyPath: 'id' });
          }
        } catch (err) {
          dbPromise = null;
          reject(makeStorageError('IndexedDB şeması oluşturulamadı.', err));
        }
      };

      request.onsuccess = function (event) {
        var db = event.target.result;
        db.onversionchange = function () {
          try {
            db.close();
          } catch (_) {
            // ignore
          }
          dbPromise = null;
        };
        db.onclose = function () {
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = function (event) {
        dbPromise = null;
        reject(
          makeStorageError(
            'IndexedDB açılış hatası.',
            event && event.target ? event.target.error : null
          )
        );
      };

      request.onblocked = function () {
        dbPromise = null;
        reject(makeStorageError('IndexedDB bağlantısı başka bir sekme tarafından engellendi.'));
      };
    });

    return dbPromise;
  }

  function runStoreTransaction(storeName, mode, executor) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        var store;
        try {
          tx = db.transaction(storeName, mode);
          store = tx.objectStore(storeName);
        } catch (err) {
          reject(makeStorageError('IndexedDB işlemi başlatılamadı.', err));
          return;
        }

        var settled = false;
        var resultValue;

        function finishResolve(val) {
          if (!settled) {
            settled = true;
            resolve(val);
          }
        }

        function finishReject(err) {
          if (!settled) {
            settled = true;
            reject(err);
          }
        }

        tx.onabort = function () {
          finishReject(makeStorageError('IndexedDB işlemi iptal edildi.', tx.error));
        };

        tx.onerror = function () {
          finishReject(makeStorageError('IndexedDB işlem hatası.', tx.error));
        };

        tx.oncomplete = function () {
          finishResolve(resultValue);
        };

        try {
          executor(
            store,
            function setResult(val) {
              resultValue = val;
            },
            finishReject
          );
        } catch (err) {
          try {
            tx.abort();
          } catch (_) {
            // ignore
          }
          finishReject(makeStorageError('IndexedDB yürütme hatası.', err));
        }
      });
    });
  }

  function runTransaction(mode, executor) {
    return runStoreTransaction(STORE_NAME, mode, executor);
  }

  function saveAudio(id, blob, meta) {
    if (typeof id !== 'string' || !id.trim()) {
      return Promise.reject(makeStorageError('Geçerli bir ses kimliği (id) gerekli.'));
    }
    if (!blob || (typeof Blob !== 'undefined' && !(blob instanceof Blob))) {
      return Promise.reject(makeStorageError('Geçerli bir Blob nesnesi gerekli.'));
    }

    var safeMeta = meta && typeof meta === 'object' ? Object.assign({}, meta) : {};
    if (!safeMeta.savedAt) {
      safeMeta.savedAt = Date.now();
    }
    if (!safeMeta.mimeType && blob.type) {
      safeMeta.mimeType = blob.type;
    }
    if (typeof safeMeta.size !== 'number' && typeof blob.size === 'number') {
      safeMeta.size = blob.size;
    }

    var record = {
      id: id,
      blob: blob,
      meta: safeMeta
    };

    return runTransaction('readwrite', function (store, setResult, fail) {
      var req = store.put(record);
      req.onsuccess = function () {
        setResult({ id: id, meta: safeMeta });
      };
      req.onerror = function () {
        fail(makeStorageError('Ses dosyası kaydedilemedi.', req.error));
      };
    });
  }

  function getAudio(id) {
    if (typeof id !== 'string' || !id.trim()) {
      return Promise.resolve(null);
    }

    return runTransaction('readonly', function (store, setResult, fail) {
      var req = store.get(id);
      req.onsuccess = function () {
        var rec = req.result;
        if (!rec || !rec.blob) {
          setResult(null);
          return;
        }
        setResult({
          id: rec.id,
          blob: rec.blob,
          meta: rec.meta && typeof rec.meta === 'object' ? rec.meta : {}
        });
      };
      req.onerror = function () {
        fail(makeStorageError('Ses dosyası okunamadı.', req.error));
      };
    }).catch(function () {
      return null;
    });
  }

  function getAudioUrl(id) {
    return getAudio(id).then(function (record) {
      if (!record || !record.blob) {
        return null;
      }
      try {
        var urlApi = global && (global.URL || global.webkitURL);
        if (!urlApi || typeof urlApi.createObjectURL !== 'function') {
          return null;
        }
        return urlApi.createObjectURL(record.blob);
      } catch (_) {
        return null;
      }
    });
  }

  function deleteAudio(id) {
    if (typeof id !== 'string' || !id.trim()) {
      return Promise.resolve();
    }

    return runTransaction('readwrite', function (store, setResult, fail) {
      var req = store.delete(id);
      req.onsuccess = function () {
        setResult(undefined);
      };
      req.onerror = function () {
        fail(makeStorageError('Ses dosyası silinemedi.', req.error));
      };
    }).catch(function () {
      return undefined;
    });
  }

  function listIds() {
    return runTransaction('readonly', function (store, setResult, fail) {
      if (typeof store.getAllKeys === 'function') {
        var req = store.getAllKeys();
        req.onsuccess = function () {
          var keys = Array.isArray(req.result) ? req.result.map(String) : [];
          setResult(keys);
        };
        req.onerror = function () {
          fail(makeStorageError('Ses listesi alınamadı.', req.error));
        };
      } else {
        var ids = [];
        var cursorReq = store.openCursor();
        cursorReq.onsuccess = function (event) {
          var cursor = event.target.result;
          if (cursor) {
            ids.push(String(cursor.key));
            cursor.continue();
          } else {
            setResult(ids);
          }
        };
        cursorReq.onerror = function () {
          fail(makeStorageError('Ses listesi taranamadı.', cursorReq.error));
        };
      }
    }).catch(function () {
      return [];
    });
  }

  // -------------------------------------------------------------------------
  // Unlimited Lyrics Cache Store (lyrics_cache) with In-Memory Map Fallback
  // -------------------------------------------------------------------------

  function saveLyrics(id, record) {
    try {
      if (typeof id !== 'string' || !id.trim()) {
        return Promise.resolve(false);
      }
      if (!record || typeof record !== 'object') {
        return Promise.resolve(false);
      }

      var key = id.trim();
      var payload = Object.assign({}, record, {
        id: key,
        videoId: record.videoId !== undefined ? record.videoId : null,
        title: typeof record.title === 'string' ? record.title : '',
        artist: typeof record.artist === 'string' ? record.artist : '',
        durationSec:
          typeof record.durationSec === 'number' && isFinite(record.durationSec)
            ? record.durationSec
            : null,
        level: typeof record.level === 'string' ? record.level : 'A2',
        syncedLrc: typeof record.syncedLrc === 'string' ? record.syncedLrc : '',
        lines: Array.isArray(record.lines) ? record.lines : [],
        hasSyncedLyrics:
          record.hasSyncedLyrics !== undefined ? Boolean(record.hasSyncedLyrics) : true,
        cachedAt:
          typeof record.cachedAt === 'number' && isFinite(record.cachedAt)
            ? record.cachedAt
            : Date.now()
      });

      return runStoreTransaction(LYRICS_STORE_NAME, 'readwrite', function (store, setResult, fail) {
        var req = store.put(payload);
        req.onsuccess = function () {
          setResult(true);
        };
        req.onerror = function () {
          fail(makeStorageError('Şarkı sözleri önbelleğe kaydedilemedi.', req.error));
        };
      })
        .then(function () {
          // Ensure stale fallback copy does not linger if IDB succeeded
          memDeleteLyrics(key);
          return true;
        })
        .catch(function () {
          try {
            memSetLyrics(key, payload);
            return true;
          } catch (_) {
            return false;
          }
        });
    } catch (_) {
      return Promise.resolve(false);
    }
  }

  function getLyrics(id) {
    try {
      if (typeof id !== 'string' || !id.trim()) {
        return Promise.resolve(null);
      }
      var key = id.trim();

      return runStoreTransaction(LYRICS_STORE_NAME, 'readonly', function (store, setResult, fail) {
        var req = store.get(key);
        req.onsuccess = function () {
          setResult(req.result || null);
        };
        req.onerror = function () {
          fail(makeStorageError('Şarkı sözleri önbellekten okunamadı.', req.error));
        };
      })
        .then(function (rec) {
          if (rec) {
            return rec;
          }
          return memGetLyrics(key);
        })
        .catch(function () {
          try {
            return memGetLyrics(key);
          } catch (_) {
            return null;
          }
        });
    } catch (_) {
      return Promise.resolve(null);
    }
  }

  function deleteLyrics(id) {
    try {
      if (typeof id !== 'string' || !id.trim()) {
        return Promise.resolve();
      }
      var key = id.trim();
      memDeleteLyrics(key);

      return runStoreTransaction(LYRICS_STORE_NAME, 'readwrite', function (store, setResult, fail) {
        var req = store.delete(key);
        req.onsuccess = function () {
          setResult(undefined);
        };
        req.onerror = function () {
          fail(makeStorageError('Şarkı sözleri önbellekten silinemedi.', req.error));
        };
      }).catch(function () {
        return undefined;
      });
    } catch (_) {
      return Promise.resolve();
    }
  }

  function listLyricsIds() {
    try {
      return runStoreTransaction(LYRICS_STORE_NAME, 'readonly', function (store, setResult, fail) {
        if (typeof store.getAllKeys === 'function') {
          var req = store.getAllKeys();
          req.onsuccess = function () {
            var keys = Array.isArray(req.result) ? req.result.map(String) : [];
            setResult(keys);
          };
          req.onerror = function () {
            fail(makeStorageError('Şarkı sözü listesi alınamadı.', req.error));
          };
        } else {
          var ids = [];
          var cursorReq = store.openCursor();
          cursorReq.onsuccess = function (event) {
            var cursor = event.target.result;
            if (cursor) {
              ids.push(String(cursor.key));
              cursor.continue();
            } else {
              setResult(ids);
            }
          };
          cursorReq.onerror = function () {
            fail(makeStorageError('Şarkı sözü listesi taranamadı.', cursorReq.error));
          };
        }
      })
        .then(function (dbKeys) {
          var memKeys = memListLyricsIds();
          if (!memKeys.length) {
            return dbKeys;
          }
          var seen = {};
          var merged = [];
          for (var i = 0; i < dbKeys.length; i++) {
            if (!seen[dbKeys[i]]) {
              seen[dbKeys[i]] = true;
              merged.push(dbKeys[i]);
            }
          }
          for (var j = 0; j < memKeys.length; j++) {
            if (!seen[memKeys[j]]) {
              seen[memKeys[j]] = true;
              merged.push(memKeys[j]);
            }
          }
          return merged;
        })
        .catch(function () {
          try {
            return memListLyricsIds();
          } catch (_) {
            return [];
          }
        });
    } catch (_) {
      return Promise.resolve([]);
    }
  }

  function countLyrics() {
    try {
      return runStoreTransaction(LYRICS_STORE_NAME, 'readonly', function (store, setResult, fail) {
        if (typeof store.count === 'function') {
          var req = store.count();
          req.onsuccess = function () {
            setResult(typeof req.result === 'number' ? req.result : 0);
          };
          req.onerror = function () {
            fail(makeStorageError('Şarkı sözü sayısı alınamadı.', req.error));
          };
        } else {
          var count = 0;
          var cursorReq = store.openCursor();
          cursorReq.onsuccess = function (event) {
            var cursor = event.target.result;
            if (cursor) {
              count += 1;
              cursor.continue();
            } else {
              setResult(count);
            }
          };
          cursorReq.onerror = function () {
            fail(makeStorageError('Şarkı sözü sayısı taranamadı.', cursorReq.error));
          };
        }
      })
        .then(function (dbCount) {
          var memCount = memCountLyrics();
          return memCount > 0 ? dbCount + memCount : dbCount;
        })
        .catch(function () {
          try {
            return memCountLyrics();
          } catch (_) {
            return 0;
          }
        });
    } catch (_) {
      return Promise.resolve(0);
    }
  }

  var LanorkMediaDB = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    STORE_NAME: STORE_NAME,
    LYRICS_STORE_NAME: LYRICS_STORE_NAME,
    saveAudio: saveAudio,
    getAudio: getAudio,
    getAudioUrl: getAudioUrl,
    deleteAudio: deleteAudio,
    listIds: listIds,
    saveLyrics: saveLyrics,
    getLyrics: getLyrics,
    deleteLyrics: deleteLyrics,
    listLyricsIds: listLyricsIds,
    countLyrics: countLyrics
  };

  // =========================================================================
  // 2. LanorkSync (LRC Parser, Syllable Estimator, Soft-PLL Clock, Search)
  // =========================================================================

  var LINE_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  var WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
  var META_TAG_RE = /^\[(ti|ar|al|au|length|by|re|ve|id|sign|offset):(.*)\]$/i;
  var VOWEL_CLUSTER_RE = /[aeiouy]+/gi;

  var PERCEPTUAL_LEAD_IN_MS = 50;
  var MIN_ACTIVE_DUR_MS = 1800;
  var MS_PER_SYLLABLE_CAP = 420;
  var DEFAULT_LAST_LINE_MIN_MS = 3000;

  function clamp(value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  }

  function parseTimestampToMs(minStr, secStr, fracStr) {
    var minutes = parseInt(minStr, 10) || 0;
    var seconds = parseInt(secStr, 10) || 0;
    var millis = 0;
    if (fracStr !== undefined && fracStr !== null && fracStr !== '') {
      if (fracStr.length === 1) {
        millis = parseInt(fracStr, 10) * 100;
      } else if (fracStr.length === 2) {
        millis = parseInt(fracStr, 10) * 10;
      } else {
        millis = parseInt(fracStr.slice(0, 3), 10);
      }
    }
    return Math.max(0, Math.round(minutes * 60000 + seconds * 1000 + millis));
  }

  function formatMsToTag(ms) {
    var safeMs = Math.max(0, Math.round(Number(ms) || 0));
    var totalCentis = Math.round(safeMs / 10);
    var centis = totalCentis % 100;
    var totalSecs = Math.floor(totalCentis / 100);
    var secs = totalSecs % 60;
    var mins = Math.floor(totalSecs / 60);

    var mStr = mins < 10 ? '0' + mins : String(mins);
    var sStr = secs < 10 ? '0' + secs : String(secs);
    var cStr = centis < 10 ? '0' + centis : String(centis);
    return mStr + ':' + sStr + '.' + cStr;
  }

  function countWordSyllables(rawWord) {
    var clean = String(rawWord || '')
      .toLowerCase()
      .replace(/[^a-z']/g, '')
      .replace(/'/g, '');

    if (!clean) {
      return 1;
    }
    if (clean.length <= 2) {
      return 1;
    }

    var matches = clean.match(VOWEL_CLUSTER_RE);
    var count = matches ? matches.length : 1;

    // Silent trailing 'e' adjustment (except -le after consonant like "table")
    if (
      clean.length > 2 &&
      clean.charAt(clean.length - 1) === 'e' &&
      !/[aeiouy]e$/.test(clean) &&
      !/[^aeiouy]le$/.test(clean)
    ) {
      count -= 1;
    }

    return Math.max(1, count);
  }

  function getPunctuationPauseWeight(rawWord) {
    var token = String(rawWord || '').trim();
    if (!token) return 0;

    var tail = token.replace(/["')\]»”’]+$/g, '');
    if (!tail) return 0;

    var lastChar = tail.charAt(tail.length - 1);
    if (lastChar === '.' || lastChar === '?' || lastChar === '!' || lastChar === '…') {
      return 1.3;
    }
    if (lastChar === ',' || lastChar === ';' || lastChar === ':') {
      return 0.7;
    }
    return 0;
  }

  function estimateWordsForLine(lineText, startMs, endMs, options) {
    var cleanText = String(lineText || '').trim();
    if (!cleanText) {
      return [];
    }

    var safeStart = Math.max(0, Math.round(Number(startMs) || 0));
    var safeEnd = Math.round(Number(endMs) || 0);
    var leadInMs =
      options && typeof options.leadInMs === 'number'
        ? Math.max(0, options.leadInMs)
        : PERCEPTUAL_LEAD_IN_MS;

    var tokens = cleanText.split(/\s+/).filter(Boolean);
    if (!tokens.length) {
      return [];
    }

    var totalSyllables = 0;
    var weights = new Array(tokens.length);
    var totalWeight = 0;

    for (var i = 0; i < tokens.length; i++) {
      var syl = countWordSyllables(tokens[i]);
      var pauseWeight = getPunctuationPauseWeight(tokens[i]);
      totalSyllables += syl;
      var w = syl + pauseWeight;
      weights[i] = w;
      totalWeight += w;
    }

    var rawDur = safeEnd > safeStart ? safeEnd - safeStart : Math.max(MIN_ACTIVE_DUR_MS, totalSyllables * MS_PER_SYLLABLE_CAP);
    var activeDur = Math.min(rawDur, Math.max(MIN_ACTIVE_DUR_MS, totalSyllables * MS_PER_SYLLABLE_CAP));
    if (activeDur <= 0) {
      activeDur = Math.max(MIN_ACTIVE_DUR_MS, totalSyllables * MS_PER_SYLLABLE_CAP);
    }

    var effectiveStart = Math.max(0, safeStart - leadInMs);
    var effectiveEnd = effectiveStart + activeDur;
    if (safeEnd > safeStart && effectiveEnd > safeEnd) {
      effectiveEnd = safeEnd;
    }
    var span = Math.max(1, effectiveEnd - effectiveStart);

    var words = [];
    var cursor = effectiveStart;

    for (var j = 0; j < tokens.length; j++) {
      var ratio = totalWeight > 0 ? weights[j] / totalWeight : 1 / tokens.length;
      var wordStart = Math.round(cursor);
      cursor += span * ratio;
      var wordEnd = j === tokens.length - 1 ? Math.round(effectiveEnd) : Math.round(cursor);
      if (wordEnd < wordStart) {
        wordEnd = wordStart;
      }

      words.push({
        text: tokens[j],
        startMs: wordStart,
        endMs: wordEnd,
        isEstimated: true
      });
    }

    return words;
  }

  function parseEnhancedLineBody(body, lineStartMs, offsetMs) {
    WORD_TAG_RE.lastIndex = 0;
    var tags = [];
    var match;

    while ((match = WORD_TAG_RE.exec(body)) !== null) {
      tags.push({
        index: match.index,
        length: match[0].length,
        ms: Math.max(0, parseTimestampToMs(match[1], match[2], match[3]) + offsetMs)
      });
    }

    if (!tags.length) {
      return null;
    }

    var segments = [];
    var leadingText = body.slice(0, tags[0].index).trim();
    if (leadingText) {
      segments.push({
        startMs: lineStartMs,
        text: leadingText,
        isEstimated: true
      });
    }

    var trailingEndMs = null;

    for (var i = 0; i < tags.length; i++) {
      var segStart = tags[i].index + tags[i].length;
      var segEnd = i + 1 < tags.length ? tags[i + 1].index : body.length;
      var segText = body.slice(segStart, segEnd).trim();

      if (!segText) {
        if (i === tags.length - 1) {
          trailingEndMs = tags[i].ms;
        }
        continue;
      }

      segments.push({
        startMs: tags[i].ms,
        text: segText,
        isEstimated: false
      });
    }

    if (!segments.length) {
      return null;
    }

    var words = [];
    var fullTextParts = [];

    for (var s = 0; s < segments.length; s++) {
      var seg = segments[s];
      var nextStart =
        s + 1 < segments.length
          ? segments[s + 1].startMs
          : trailingEndMs !== null
          ? trailingEndMs
          : null;

      var subTokens = seg.text.split(/\s+/).filter(Boolean);
      for (var t = 0; t < subTokens.length; t++) {
        fullTextParts.push(subTokens[t]);
      }

      if (subTokens.length === 1) {
        words.push({
          text: subTokens[0],
          startMs: seg.startMs,
          endMs: nextStart !== null && nextStart >= seg.startMs ? nextStart : seg.startMs,
          isEstimated: seg.isEstimated,
          _needsEndMs: nextStart === null
        });
      } else if (subTokens.length > 1) {
        // Multiple words under a single <mm:ss.xx> tag: distribute proportionally
        var subEnd = nextStart !== null && nextStart > seg.startMs ? nextStart : seg.startMs + subTokens.length * 360;
        var subEstimated = estimateWordsForLine(seg.text, seg.startMs, subEnd, { leadInMs: 0 });
        for (var k = 0; k < subEstimated.length; k++) {
          subEstimated[k].isEstimated = k > 0 || seg.isEstimated;
          if (k === subEstimated.length - 1 && nextStart === null) {
            subEstimated[k]._needsEndMs = true;
          }
          words.push(subEstimated[k]);
        }
      }
    }

    return {
      text: fullTextParts.join(' '),
      words: words,
      trailingEndMs: trailingEndMs
    };
  }

  function parseTranslationLines(trText) {
    if (!trText || typeof trText !== 'string') {
      return { timed: [], plain: [] };
    }

    var rawLines = trText.replace(/\r\n?/g, '\n').split('\n');
    var timed = [];
    var plain = [];
    var offsetMs = 0;

    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i].trim();
      if (!line) continue;

      var metaMatch = line.match(META_TAG_RE);
      if (metaMatch) {
        if (metaMatch[1].toLowerCase() === 'offset') {
          var parsedOff = parseInt(metaMatch[2].trim(), 10);
          if (!isNaN(parsedOff)) offsetMs = parsedOff;
        }
        continue;
      }

      LINE_TAG_RE.lastIndex = 0;
      var stamps = [];
      var m;
      while ((m = LINE_TAG_RE.exec(line)) !== null) {
        stamps.push(Math.max(0, parseTimestampToMs(m[1], m[2], m[3]) + offsetMs));
      }

      if (stamps.length) {
        var cleanBody = line.replace(LINE_TAG_RE, '').replace(WORD_TAG_RE, '').trim();
        for (var s = 0; s < stamps.length; s++) {
          timed.push({ startMs: stamps[s], text: cleanBody });
        }
      } else {
        plain.push(line);
      }
    }

    timed.sort(function (a, b) {
      return a.startMs - b.startMs;
    });

    return { timed: timed, plain: plain };
  }

  function parseLrc(lrcText, trText) {
    if (!lrcText || typeof lrcText !== 'string') {
      return [];
    }

    var rawLines = lrcText.replace(/\r\n?/g, '\n').split('\n');
    var trData = parseTranslationLines(trText || '');
    var offsetMs = 0;
    var timedEntries = [];
    var plainLines = [];

    for (var i = 0; i < rawLines.length; i++) {
      var raw = rawLines[i].trim();
      if (!raw) continue;

      var metaMatch = raw.match(META_TAG_RE);
      if (metaMatch) {
        if (metaMatch[1].toLowerCase() === 'offset') {
          var parsedOff = parseInt(metaMatch[2].trim(), 10);
          if (!isNaN(parsedOff)) {
            offsetMs = parsedOff;
          }
        }
        continue;
      }

      LINE_TAG_RE.lastIndex = 0;
      var lineStamps = [];
      var tagMatch;
      while ((tagMatch = LINE_TAG_RE.exec(raw)) !== null) {
        lineStamps.push(Math.max(0, parseTimestampToMs(tagMatch[1], tagMatch[2], tagMatch[3]) + offsetMs));
      }

      if (lineStamps.length > 0) {
        var body = raw.replace(LINE_TAG_RE, '').trim();
        for (var s = 0; s < lineStamps.length; s++) {
          timedEntries.push({
            startMs: lineStamps[s],
            rawBody: body,
            sourceOrder: timedEntries.length
          });
        }
      } else {
        plainLines.push(raw);
      }
    }

    // Mode A: Plain untimestamped text (line by line)
    if (timedEntries.length === 0) {
      var plainResult = [];
      var cursorMs = 0;

      for (var p = 0; p < plainLines.length; p++) {
        var pText = plainLines[p];
        var pTokens = pText.split(/\s+/).filter(Boolean);
        var pSyl = 0;
        for (var t = 0; t < pTokens.length; t++) {
          pSyl += countWordSyllables(pTokens[t]);
        }
        var estDur = Math.max(MIN_ACTIVE_DUR_MS, pSyl * MS_PER_SYLLABLE_CAP);
        var lineStart = cursorMs;
        var lineEnd = cursorMs + estDur;
        cursorMs = lineEnd;

        var trVal = trData.plain[p] || '';
        plainResult.push({
          startMs: lineStart,
          endMs: lineEnd,
          text: pText,
          tr: trVal,
          words: estimateWordsForLine(pText, lineStart, lineEnd)
        });
      }

      return plainResult;
    }

    // Mode B: Standard LRC and/or Enhanced LRC
    timedEntries.sort(function (a, b) {
      if (a.startMs !== b.startMs) return a.startMs - b.startMs;
      return a.sourceOrder - b.sourceOrder;
    });

    var result = [];

    for (var idx = 0; idx < timedEntries.length; idx++) {
      var entry = timedEntries[idx];
      var nextEntry = idx + 1 < timedEntries.length ? timedEntries[idx + 1] : null;

      // Skip empty instrumental break markers unless they carry text
      if (!entry.rawBody) {
        continue;
      }

      var enhanced = parseEnhancedLineBody(entry.rawBody, entry.startMs, offsetMs);
      var lineText = enhanced ? enhanced.text : entry.rawBody;

      var lineEndMs;
      if (nextEntry && nextEntry.startMs > entry.startMs) {
        lineEndMs = nextEntry.startMs;
      } else if (enhanced && enhanced.trailingEndMs && enhanced.trailingEndMs > entry.startMs) {
        lineEndMs = enhanced.trailingEndMs;
      } else {
        var lineTokens = lineText.split(/\s+/).filter(Boolean);
        var lineSyl = 0;
        for (var ls = 0; ls < lineTokens.length; ls++) {
          lineSyl += countWordSyllables(lineTokens[ls]);
        }
        lineEndMs = entry.startMs + Math.max(DEFAULT_LAST_LINE_MIN_MS, lineSyl * MS_PER_SYLLABLE_CAP);
      }

      var words;
      if (enhanced && enhanced.words.length > 0) {
        words = enhanced.words;
        for (var wi = 0; wi < words.length; wi++) {
          var w = words[wi];
          if (w._needsEndMs) {
            var remainingCap = Math.max(300, countWordSyllables(w.text) * MS_PER_SYLLABLE_CAP + 400);
            var targetEnd = Math.min(lineEndMs, w.startMs + remainingCap);
            w.endMs = targetEnd >= w.startMs ? targetEnd : w.startMs + 300;
            delete w._needsEndMs;
          } else {
            delete w._needsEndMs;
          }
          if (w.endMs < w.startMs) {
            w.endMs = w.startMs;
          }
        }
      } else {
        words = estimateWordsForLine(lineText, entry.startMs, lineEndMs);
      }

      // Attach translation
      var trLine = '';
      if (trData.timed.length > 0) {
        var bestTr = '';
        var bestDiff = 600; // within 600ms tolerance
        for (var ti = 0; ti < trData.timed.length; ti++) {
          var diff = Math.abs(trData.timed[ti].startMs - entry.startMs);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestTr = trData.timed[ti].text;
          }
        }
        trLine = bestTr;
      } else if (trData.plain.length > 0) {
        trLine = trData.plain[result.length] || '';
      }

      result.push({
        startMs: entry.startMs,
        endMs: lineEndMs,
        text: lineText,
        tr: trLine,
        words: words
      });
    }

    return result;
  }

  // -------------------------------------------------------------------------
  // Soft-PLL Virtual Master Clock
  // -------------------------------------------------------------------------

  function createSyncClock() {
    var virtualSec = 0;
    var initialized = false;
    var lastNowMs = 0;
    var lastRawSec = 0;
    var lastRawChangeMs = 0;

    var HARD_SNAP_SEC = 0.18;
    var SOFT_LERP_MIN_SEC = 0.02;
    var SOFT_LERP_ALPHA = 0.25;
    var STALL_HOLD_SEC = 0.45;
    var MAX_DT_SEC = 0.25;

    function getNow(nowMs) {
      if (typeof nowMs === 'number' && !isNaN(nowMs)) {
        return nowMs;
      }
      if (global && global.performance && typeof global.performance.now === 'function') {
        return global.performance.now();
      }
      return Date.now();
    }

    function reset(sec) {
      var safeSec = typeof sec === 'number' && isFinite(sec) && sec >= 0 ? sec : 0;
      virtualSec = safeSec;
      lastRawSec = safeSec;
      lastNowMs = getNow();
      lastRawChangeMs = lastNowMs;
      initialized = true;
      return virtualSec;
    }

    function sync(rawMediaSec, isPlaying, rate, nowMs) {
      var now = getNow(nowMs);
      var safeRaw =
        typeof rawMediaSec === 'number' && isFinite(rawMediaSec) && rawMediaSec >= 0
          ? rawMediaSec
          : virtualSec;
      var safeRate = typeof rate === 'number' && isFinite(rate) && rate > 0 ? rate : 1;

      if (!initialized) {
        virtualSec = safeRaw;
        lastRawSec = safeRaw;
        lastNowMs = now;
        lastRawChangeMs = now;
        initialized = true;
        return virtualSec;
      }

      var dtSec = (now - lastNowMs) / 1000;
      if (dtSec < 0) dtSec = 0;
      if (dtSec > MAX_DT_SEC) dtSec = MAX_DT_SEC;
      lastNowMs = now;

      if (!isPlaying) {
        if (Math.abs(safeRaw - virtualSec) > SOFT_LERP_MIN_SEC) {
          virtualSec = safeRaw;
        }
        lastRawSec = safeRaw;
        lastRawChangeMs = now;
        return virtualSec;
      }

      // Advance smoothly at 60fps
      virtualSec += dtSec * safeRate;

      var rawChanged = Math.abs(safeRaw - lastRawSec) > 0.0005;
      if (rawChanged) {
        lastRawSec = safeRaw;
        lastRawChangeMs = now;

        var drift = safeRaw - virtualSec;
        var absDrift = Math.abs(drift);

        if (absDrift > HARD_SNAP_SEC) {
          virtualSec = safeRaw;
        } else if (absDrift >= SOFT_LERP_MIN_SEC) {
          virtualSec += drift * SOFT_LERP_ALPHA;
        }
      } else {
        // Guard against runaway clock if media stalls/buffers while isPlaying is still true
        var staleSec = (now - lastRawChangeMs) / 1000;
        if (staleSec > STALL_HOLD_SEC && Math.abs(safeRaw - virtualSec) > HARD_SNAP_SEC) {
          virtualSec = safeRaw;
        }
      }

      if (virtualSec < 0) {
        virtualSec = 0;
      }
      return virtualSec;
    }

    return {
      sync: sync,
      reset: reset
    };
  }

  // -------------------------------------------------------------------------
  // Active Line & Word Position Finder
  // -------------------------------------------------------------------------

  function findActivePosition(lines, currentMs, offsetMs) {
    var empty = {
      lineIndex: -1,
      wordIndex: -1,
      lineProgress: 0,
      wordProgress: 0
    };

    if (!Array.isArray(lines) || lines.length === 0) {
      return empty;
    }

    var safeCurrent = typeof currentMs === 'number' && isFinite(currentMs) ? currentMs : 0;
    var safeOffset = typeof offsetMs === 'number' && isFinite(offsetMs) ? offsetMs : 0;
    var t = safeCurrent + safeOffset;

    if (t < lines[0].startMs) {
      // Allow lead-in for the very first word if it starts slightly earlier than line.startMs
      var firstWords = lines[0].words;
      if (!firstWords || !firstWords.length || t < firstWords[0].startMs) {
        return empty;
      }
    }

    // Binary search for the last line whose startMs <= t (accounting for first word lead-in)
    var lo = 0;
    var hi = lines.length - 1;
    var candidate = -1;

    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      var midLine = lines[mid];
      var effectiveLineStart =
        midLine.words && midLine.words.length > 0
          ? Math.min(midLine.startMs, midLine.words[0].startMs)
          : midLine.startMs;

      if (effectiveLineStart <= t) {
        candidate = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }

    if (candidate === -1) {
      return empty;
    }

    var line = lines[candidate];
    if (typeof line.endMs === 'number' && t > line.endMs) {
      return empty;
    }

    var words = Array.isArray(line.words) ? line.words : [];
    var lineVisualStart =
      words.length > 0 ? Math.min(line.startMs, words[0].startMs) : line.startMs;
    var lineVisualEnd =
      words.length > 0
        ? Math.min(line.endMs, words[words.length - 1].endMs)
        : line.endMs;
    var lineDur = Math.max(1, lineVisualEnd - lineVisualStart);
    var lineProgress = clamp((t - lineVisualStart) / lineDur, 0, 1);

    var wordIndex = -1;
    var wordProgress = 0;

    if (words.length > 0) {
      var lastWord = words[words.length - 1];
      if (t >= words[0].startMs && t <= lastWord.endMs) {
        var wLo = 0;
        var wHi = words.length - 1;
        var wFound = -1;

        while (wLo <= wHi) {
          var wMid = (wLo + wHi) >> 1;
          if (words[wMid].startMs <= t) {
            wFound = wMid;
            wLo = wMid + 1;
          } else {
            wHi = wMid - 1;
          }
        }

        if (wFound !== -1) {
          var activeWord = words[wFound];
          if (t <= activeWord.endMs) {
            wordIndex = wFound;
            var wDur = Math.max(1, activeWord.endMs - activeWord.startMs);
            wordProgress = clamp((t - activeWord.startMs) / wDur, 0, 1);
          } else {
            // In a micro-gap between two words inside the same line
            wordIndex = -1;
            wordProgress = 0;
          }
        }
      }
    }

    return {
      lineIndex: candidate,
      wordIndex: wordIndex,
      lineProgress: lineProgress,
      wordProgress: wordProgress
    };
  }

  // -------------------------------------------------------------------------
  // Enhanced LRC Exporter (for Tap-to-Sync)
  // -------------------------------------------------------------------------

  function linesToEnhancedLrc(lines) {
    if (!Array.isArray(lines) || lines.length === 0) {
      return '';
    }

    var sorted = lines.slice().sort(function (a, b) {
      return (a && a.startMs ? a.startMs : 0) - (b && b.startMs ? b.startMs : 0);
    });

    var out = [];

    for (var i = 0; i < sorted.length; i++) {
      var line = sorted[i];
      if (!line) continue;

      var lineTag = '[' + formatMsToTag(line.startMs) + ']';
      var words = Array.isArray(line.words) ? line.words : [];

      if (words.length > 0) {
        var wordParts = [];
        for (var w = 0; w < words.length; w++) {
          var word = words[w];
          if (!word || !word.text) continue;
          wordParts.push('<' + formatMsToTag(word.startMs) + '>' + String(word.text).trim());
        }
        out.push(lineTag + wordParts.join(' '));
      } else {
        out.push(lineTag + String(line.text || '').trim());
      }
    }

    return out.join('\n');
  }

  var LanorkSync = {
    parseLrc: parseLrc,
    estimateWordsForLine: estimateWordsForLine,
    createSyncClock: createSyncClock,
    findActivePosition: findActivePosition,
    linesToEnhancedLrc: linesToEnhancedLrc
  };

  // Expose globally
  if (global) {
    global.LanorkMediaDB = LanorkMediaDB;
    global.LanorkSync = LanorkSync;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
