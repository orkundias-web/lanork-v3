(function (global) {
  'use strict';

  // =========================================================================
  // 1. LANORK_CURATED_SONGS (15 Verified Embeddable YouTube Hit Songs)
  // =========================================================================

  var LANORK_CURATED_SONGS = [
    {
      id: 'michael-jackson-billie-jean',
      source: 'youtube',
      videoId: 'Zi_XLOBDo_Y',
      title: 'Billie Jean',
      artist: 'Michael Jackson',
      level: 'A2',
      lrclibQuery: 'Michael Jackson Billie Jean',
      durationSec: 296,
      keyWords: ['lover', 'scene', 'claim', 'careful', 'advice'],
      curated: true
    },
    {
      id: 'the-beatles-let-it-be',
      source: 'youtube',
      videoId: 'atLK2RIZzWk',
      title: 'Let It Be',
      artist: 'The Beatles',
      level: 'A2',
      lrclibQuery: 'The Beatles Let It Be',
      durationSec: 232,
      keyWords: ['trouble', 'wisdom', 'darkness', 'whisper', 'shine'],
      curated: true
    },
    {
      id: 'john-lennon-imagine',
      source: 'youtube',
      videoId: 'YkgkThdzX-8',
      title: 'Imagine',
      artist: 'John Lennon',
      level: 'A1',
      lrclibQuery: 'John Lennon Imagine',
      durationSec: 234,
      keyWords: ['imagine', 'peace', 'dreamer', 'share', 'world'],
      curated: true
    },
    {
      id: 'ben-e-king-stand-by-me',
      source: 'youtube',
      videoId: 'TJx9E-rUqhg',
      title: 'Stand by Me',
      artist: 'Ben E. King',
      level: 'A1',
      lrclibQuery: 'Ben E. King Stand by Me',
      durationSec: 178,
      keyWords: ['afraid', 'dark', 'moon', 'tear', 'stand by'],
      curated: true
    },
    {
      id: 'bill-withers-lean-on-me',
      source: 'youtube',
      videoId: 'fOZ-MySzAac',
      title: 'Lean on Me',
      artist: 'Bill Withers',
      level: 'A1',
      lrclibQuery: 'Bill Withers Lean on Me',
      durationSec: 258,
      keyWords: ['pain', 'sorrow', 'strong', 'carry on', 'lean on'],
      curated: true
    },
    {
      id: 'elvis-presley-cant-help-falling-in-love',
      source: 'youtube',
      videoId: 'vGJTaP6anOU',
      title: "Can't Help Falling in Love",
      artist: 'Elvis Presley',
      level: 'A1',
      lrclibQuery: "Elvis Presley Can't Help Falling in Love",
      durationSec: 181,
      keyWords: ['wise', 'fool', 'rush', 'river', 'meant to be'],
      curated: true
    },
    {
      id: 'bruno-mars-count-on-me',
      source: 'youtube',
      videoId: '6k8cpUkKK4c',
      title: 'Count on Me',
      artist: 'Bruno Mars',
      level: 'A1',
      lrclibQuery: 'Bruno Mars Count on Me',
      durationSec: 193,
      keyWords: ['stuck', 'guide', 'count on', 'remind', 'shoulder'],
      curated: true
    },
    {
      id: 'ed-sheeran-perfect',
      source: 'youtube',
      videoId: '2Vv-BfVoq4g',
      title: 'Perfect',
      artist: 'Ed Sheeran',
      level: 'A2',
      lrclibQuery: 'Ed Sheeran Perfect',
      durationSec: 282,
      keyWords: ['barefoot', 'whisper', 'faith', 'deserve', 'future'],
      curated: true
    },
    {
      id: 'adele-someone-like-you',
      source: 'youtube',
      videoId: 'hLQl3WQQoQ0',
      title: 'Someone Like You',
      artist: 'Adele',
      level: 'B1',
      lrclibQuery: 'Adele Someone Like You',
      durationSec: 285,
      keyWords: ['settled down', 'uninvited', 'regret', 'bittersweet', 'compare'],
      curated: true
    },
    {
      id: 'coldplay-yellow',
      source: 'youtube',
      videoId: 'yKNxeF4KMsY',
      title: 'Yellow',
      artist: 'Coldplay',
      level: 'A2',
      lrclibQuery: 'Coldplay Yellow',
      durationSec: 273,
      keyWords: ['stars', 'shine', 'draw', 'skin', 'bleed'],
      curated: true
    },
    {
      id: 'sam-smith-stay-with-me',
      source: 'youtube',
      videoId: 'pB-5XG-DbAA',
      title: 'Stay With Me',
      artist: 'Sam Smith',
      level: 'A2',
      lrclibQuery: 'Sam Smith Stay With Me',
      durationSec: 210,
      keyWords: ['guess', 'emotional', 'self-control', 'clear', 'hurt'],
      curated: true
    },
    {
      id: 'maroon-5-memories',
      source: 'youtube',
      videoId: 'SlPhMPnQ58k',
      title: 'Memories',
      artist: 'Maroon 5',
      level: 'A2',
      lrclibQuery: 'Maroon 5 Memories',
      durationSec: 196,
      keyWords: ['memories', 'toast', 'wish', 'bring back', 'toast to'],
      curated: true
    },
    {
      id: 'passenger-let-her-go',
      source: 'youtube',
      videoId: 'RBumgq5yVrA',
      title: 'Let Her Go',
      artist: 'Passenger',
      level: 'B1',
      lrclibQuery: 'Passenger Let Her Go',
      durationSec: 255,
      keyWords: ['staring', 'ceiling', 'empty', 'dive', 'let go'],
      curated: true
    },
    {
      id: 'jason-mraz-im-yours',
      source: 'youtube',
      videoId: 'EkHTsc9PU2A',
      title: "I'm Yours",
      artist: 'Jason Mraz',
      level: 'B1',
      lrclibQuery: "Jason Mraz I'm Yours",
      durationSec: 222,
      keyWords: ['hesitate', 'complicate', 'fate', 'reckon', 'virtue'],
      curated: true
    },
    {
      id: 'queen-dont-stop-me-now',
      source: 'youtube',
      videoId: 'MHi9mKq0slA',
      title: "Don't Stop Me Now",
      artist: 'Queen',
      level: 'B2',
      lrclibQuery: "Queen Don't Stop Me Now",
      durationSec: 211,
      keyWords: ['defy', 'gravity', 'ecstasy', 'supersonic', 'explode'],
      curated: true
    }
  ];

  // =========================================================================
  // 2. LanorkLyricsPipeline (YouTube / LRCLIB / iTunes / Translate / Cache)
  // =========================================================================

  var YT_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
  var YT_LIST_ID_RE = /^[A-Za-z0-9_-]{10,}$/;
  var STRICT_LRC_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  var ENHANCED_WORD_TAG_RE = /<(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?>/g;
  var META_TAG_RE = /^\[(ti|ar|al|au|length|by|re|ve|id|sign|offset):(.*)\]$/i;

  var LRCLIB_SEARCH_BASE = 'https://lrclib.net/api/search';
  var ITUNES_SEARCH_BASE = 'https://itunes.apple.com/search';
  var NOEMBED_BASE = 'https://noembed.com/embed?url=';
  var TRANSLATE_BASE = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=tr&dt=t&q=';

  var MIN_SYNCED_LINES = 4;
  var MIN_MATCH_SCORE = 0.35;
  var HIGH_CONFIDENCE_SCORE = 0.85;
  var TRANSLATE_BATCH_CHAR_LIMIT = 1500;

  // -------------------------------------------------------------------------
  // Network Helper with AbortController Timeout
  // -------------------------------------------------------------------------

  function fetchJsonWithTimeout(url, timeoutMs) {
    var ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 7000;
    if (typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timerId = null;

    if (controller) {
      timerId = setTimeout(function () {
        try {
          controller.abort();
        } catch (_) {
          // ignore
        }
      }, ms);
    }

    var options = controller ? { signal: controller.signal } : {};

    return fetch(url, options)
      .then(function (res) {
        if (!res || !res.ok) {
          return null;
        }
        return res.json();
      })
      .catch(function () {
        return null;
      })
      .then(function (data) {
        if (timerId !== null) {
          clearTimeout(timerId);
        }
        return data;
      });
  }

  // -------------------------------------------------------------------------
  // A. parseYouTubeInput(raw)
  // -------------------------------------------------------------------------

  function parseYouTubeInput(raw) {
    var empty = {
      type: 'invalid',
      videoId: null,
      listId: null,
      query: ''
    };

    if (typeof raw !== 'string') {
      return empty;
    }

    var trimmed = raw.trim();
    if (!trimmed) {
      return empty;
    }

    var looksLikeUrl =
      /^https?:\/\//i.test(trimmed) ||
      /^www\./i.test(trimmed) ||
      /(?:youtube\.com|youtu\.be|music\.youtube\.com|youtube-nocookie\.com)/i.test(trimmed);

    if (looksLikeUrl) {
      var normalizedUrl = /^https?:\/\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
      var parsedUrl = null;
      try {
        parsedUrl = new URL(normalizedUrl);
      } catch (_) {
        return empty;
      }

      var host = (parsedUrl.hostname || '').toLowerCase().replace(/^www\./, '');
      var isYouTubeHost =
        host === 'youtu.be' ||
        host === 'youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'music.youtube.com' ||
        host === 'youtube-nocookie.com' ||
        host.endsWith('.youtube.com');

      if (!isYouTubeHost) {
        return empty;
      }

      var videoId = null;
      var listId = null;

      var rawList = parsedUrl.searchParams.get('list');
      if (rawList && YT_LIST_ID_RE.test(rawList.trim())) {
        listId = rawList.trim();
      }

      var pathSegments = (parsedUrl.pathname || '')
        .split('/')
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean);

      if (host === 'youtu.be') {
        if (pathSegments[0] && YT_VIDEO_ID_RE.test(pathSegments[0])) {
          videoId = pathSegments[0];
        }
      } else {
        var vParam = parsedUrl.searchParams.get('v');
        if (vParam && YT_VIDEO_ID_RE.test(vParam.trim())) {
          videoId = vParam.trim();
        } else if (pathSegments.length >= 2) {
          var prefix = pathSegments[0].toLowerCase();
          if (
            (prefix === 'shorts' || prefix === 'embed' || prefix === 'live' || prefix === 'v') &&
            YT_VIDEO_ID_RE.test(pathSegments[1])
          ) {
            videoId = pathSegments[1];
          }
        }
      }

      if (videoId && listId) {
        return {
          type: 'video_in_playlist',
          videoId: videoId,
          listId: listId,
          query: ''
        };
      }
      if (videoId) {
        return {
          type: 'video',
          videoId: videoId,
          listId: null,
          query: ''
        };
      }
      if (listId) {
        return {
          type: 'playlist',
          videoId: null,
          listId: listId,
          query: ''
        };
      }

      return empty;
    }

    if (trimmed.length < 2) {
      return empty;
    }

    return {
      type: 'query',
      videoId: null,
      listId: null,
      query: trimmed
    };
  }

  // -------------------------------------------------------------------------
  // B. fetchVideoMeta(videoId, timeoutMs = 6000)
  // -------------------------------------------------------------------------

  function fetchVideoMeta(videoId, timeoutMs) {
    if (typeof videoId !== 'string' || !YT_VIDEO_ID_RE.test(videoId.trim())) {
      return Promise.resolve(null);
    }

    var cleanId = videoId.trim();
    var ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 6000;
    var ytUrl = 'https://www.youtube.com/watch?v=' + cleanId;
    var url = NOEMBED_BASE + encodeURIComponent(ytUrl);

    return fetchJsonWithTimeout(url, ms).then(function (data) {
      if (!data || typeof data !== 'object' || data.error) {
        return null;
      }

      var title = typeof data.title === 'string' ? data.title.trim() : '';
      var author = typeof data.author_name === 'string' ? data.author_name.trim() : '';
      var thumbnail =
        typeof data.thumbnail_url === 'string' && data.thumbnail_url.trim()
          ? data.thumbnail_url.trim()
          : 'https://i.ytimg.com/vi/' + cleanId + '/hqdefault.jpg';

      return {
        videoId: cleanId,
        title: title,
        artist: cleanChannelAuthor(author),
        author: author,
        thumbnailUrl: thumbnail,
        raw: data
      };
    });
  }

  // -------------------------------------------------------------------------
  // C. parseTrackFromYouTube(rawTitle, channelAuthor = '')
  // -------------------------------------------------------------------------

  function cleanChannelAuthor(author) {
    if (typeof author !== 'string') {
      return '';
    }
    return author
      .replace(/\s*-\s*Topic$/i, '')
      .replace(/\s*(?:Official\s*)?VEVO$/i, '')
      .replace(/VEVO$/i, '')
      .replace(/\s+Official$/i, '')
      .replace(/\s+Music$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function stripNoiseSegments(text) {
    var s = String(text || '').trim();
    if (!s) return '';

    // Remove trailing pipe segments like "| Official Video", "| Lyrics", etc.
    s = s.replace(/\s*\|.*$/g, '');

    // Remove common noisy parenthetical or bracketed suffixes
    var noisePattern =
      /[\(\[]\s*(?:official(?:\s+music|\s+lyric|\s+audio|\s+hd|\s+4k|\s+visualizer|\s+visualiser)?(?:\s+video)?|music\s+video|lyric\s+video|lyrics?|audio|hd|hq|4k(?:\s+remaster(?:ed)?)?|remaster(?:ed)?(?:\s+\d{4})?|\d{4}\s+remaster(?:ed)?|live(?:\s+at\s+[^\)\]]+)?|acoustic(?:\s+version)?|explicit|clean|full\s+song|visuali[sz]er|video\s+oficial|sub\s+espa[nñ]ol|with\s+lyrics|karaoke|radio\s+edit|album\s+version|single\s+version|mv|m\/v)[^\)\]]*[\)\]]/gi;

    var prev;
    do {
      prev = s;
      s = s.replace(noisePattern, ' ');
    } while (s !== prev);

    // Remove parenthetical or inline feature credits: (ft. ...), (feat. ...), ft. ..., feat. ...
    s = s.replace(/[\(\[]\s*(?:ft\.?|feat\.?|featuring)\s+[^\)\]]+[\)\]]/gi, ' ');
    s = s.replace(/\s+(?:ft\.?|feat\.?|featuring)\s+[^-\u2013\u2014]+$/gi, ' ');

    // Remove stray empty brackets/parens
    s = s.replace(/[\(\[]\s*[\)\]]/g, ' ');

    // Collapse whitespace and trim stray quotes/dashes
    s = s.replace(/\s+/g, ' ').trim();
    return s;
  }

  function stripWrappingQuotes(text) {
    return String(text || '')
      .trim()
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
      .trim();
  }

  function parseTrackFromYouTube(rawTitle, channelAuthor) {
    var cleanedFull = stripNoiseSegments(rawTitle || '');
    var cleanedAuthor = cleanChannelAuthor(channelAuthor || '');

    if (!cleanedFull) {
      return {
        artist: cleanedAuthor,
        track: '',
        cleanedFull: ''
      };
    }

    // Try splitting "Artist - Track" (supports -, –, —)
    var dashMatch = cleanedFull.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (dashMatch) {
      var left = stripWrappingQuotes(
        dashMatch[1].replace(/\s+(?:ft\.?|feat\.?|featuring)\s+.+$/i, '').trim()
      );
      var right = stripWrappingQuotes(
        stripNoiseSegments(dashMatch[2])
      );

      if (left && right) {
        return {
          artist: left,
          track: right,
          cleanedFull: left + ' - ' + right
        };
      }
    }

    var trackOnly = stripWrappingQuotes(cleanedFull);
    return {
      artist: cleanedAuthor,
      track: trackOnly,
      cleanedFull: cleanedAuthor ? cleanedAuthor + ' - ' + trackOnly : trackOnly
    };
  }

  // -------------------------------------------------------------------------
  // D. STRICT SYNCED LYRICS GATE: parseSyncedLrcStrict & isStrictlySynced
  // -------------------------------------------------------------------------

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

  function parseSyncedLrcStrict(syncedLyrics) {
    if (typeof syncedLyrics !== 'string' || !syncedLyrics.trim()) {
      return [];
    }

    var rawLines = syncedLyrics.replace(/\r\n?/g, '\n').split('\n');
    var offsetMs = 0;
    var entries = [];

    for (var i = 0; i < rawLines.length; i++) {
      var line = rawLines[i].trim();
      if (!line) continue;

      var metaMatch = line.match(META_TAG_RE);
      if (metaMatch) {
        if (metaMatch[1].toLowerCase() === 'offset') {
          var parsedOff = parseInt(metaMatch[2].trim(), 10);
          if (!isNaN(parsedOff)) {
            offsetMs = parsedOff;
          }
        }
        continue;
      }

      STRICT_LRC_TAG_RE.lastIndex = 0;
      var stamps = [];
      var m;
      while ((m = STRICT_LRC_TAG_RE.exec(line)) !== null) {
        stamps.push(Math.max(0, parseTimestampToMs(m[1], m[2], m[3]) + offsetMs));
      }

      if (!stamps.length) {
        continue;
      }

      var text = line
        .replace(STRICT_LRC_TAG_RE, '')
        .replace(ENHANCED_WORD_TAG_RE, '')
        .trim();

      if (!text) {
        continue;
      }

      for (var s = 0; s < stamps.length; s++) {
        entries.push({
          startMs: stamps[s],
          text: text
        });
      }
    }

    entries.sort(function (a, b) {
      return a.startMs - b.startMs;
    });

    return entries;
  }

  function isStrictlySynced(record) {
    if (!record || typeof record !== 'object') {
      return false;
    }
    if (record.instrumental === true) {
      return false;
    }

    // NEVER accept plainLyrics; only strictly timestamped syncedLyrics / syncedLrc
    var lrc =
      typeof record.syncedLyrics === 'string'
        ? record.syncedLyrics
        : typeof record.syncedLrc === 'string'
        ? record.syncedLrc
        : '';

    if (!lrc.trim()) {
      return false;
    }

    var parsed = parseSyncedLrcStrict(lrc);
    return parsed.length >= MIN_SYNCED_LINES;
  }

  // -------------------------------------------------------------------------
  // E. Similarity & Scoring Helpers (Dice Coefficient + Duration Match)
  // -------------------------------------------------------------------------

  function normalizeForMatch(str) {
    var s = String(str || '').toLowerCase();
    if (typeof s.normalize === 'function') {
      s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return s
      .replace(/['’`]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildBigrams(str) {
    var compact = normalizeForMatch(str).replace(/\s+/g, '');
    if (compact.length < 2) {
      return compact ? [compact] : [];
    }
    var grams = [];
    for (var i = 0; i < compact.length - 1; i++) {
      grams.push(compact.slice(i, i + 2));
    }
    return grams;
  }

  function diceCoefficient(a, b) {
    var normA = normalizeForMatch(a);
    var normB = normalizeForMatch(b);
    if (!normA || !normB) {
      return 0;
    }
    if (normA === normB) {
      return 1;
    }

    var bigramsA = buildBigrams(normA);
    var bigramsB = buildBigrams(normB);
    if (!bigramsA.length || !bigramsB.length) {
      return 0;
    }

    var counts = {};
    for (var i = 0; i < bigramsA.length; i++) {
      var g = bigramsA[i];
      counts[g] = (counts[g] || 0) + 1;
    }

    var intersection = 0;
    for (var j = 0; j < bigramsB.length; j++) {
      var g2 = bigramsB[j];
      if (counts[g2] > 0) {
        intersection += 1;
        counts[g2] -= 1;
      }
    }

    return (2 * intersection) / (bigramsA.length + bigramsB.length);
  }

  function scoreCandidate(candidate, targetTrack, targetArtist, targetDurationSec) {
    if (!isStrictlySynced(candidate)) {
      return -1;
    }

    var candTrack = candidate.trackName || candidate.name || '';
    var candArtist = candidate.artistName || '';

    var trackSim = diceCoefficient(candTrack, targetTrack);
    var artistSim = targetArtist ? diceCoefficient(candArtist, targetArtist) : 0;

    var baseScore;
    if (targetArtist) {
      baseScore = trackSim * 0.62 + artistSim * 0.38;
      // Guard against same artist completely different track
      if (trackSim < 0.25) {
        baseScore *= 0.5;
      }
    } else {
      baseScore = trackSim;
    }

    // Duration proximity bonus / penalty
    var candDur = typeof candidate.duration === 'number' && isFinite(candidate.duration) ? candidate.duration : null;
    var targetDur =
      typeof targetDurationSec === 'number' && isFinite(targetDurationSec) && targetDurationSec > 0
        ? targetDurationSec
        : null;

    var durAdjust = 0;
    if (candDur !== null && targetDur !== null) {
      var diff = Math.abs(candDur - targetDur);
      if (diff <= 3) {
        durAdjust = 0.15;
      } else if (diff <= 8) {
        durAdjust = 0.08;
      } else if (diff <= 15) {
        durAdjust = 0.03;
      } else if (diff > 45) {
        durAdjust = -0.12;
      } else if (diff > 25) {
        durAdjust = -0.05;
      }
    }

    return baseScore + durAdjust;
  }

  function pickBestCandidate(candidates, targetTrack, targetArtist, targetDurationSec, stageLabel) {
    if (!Array.isArray(candidates) || !candidates.length) {
      return null;
    }

    var best = null;
    var bestScore = -1;

    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      var sc = scoreCandidate(cand, targetTrack, targetArtist, targetDurationSec);
      if (sc > bestScore) {
        bestScore = sc;
        best = cand;
      }
    }

    if (!best || bestScore < MIN_MATCH_SCORE) {
      return null;
    }

    return {
      record: best,
      score: bestScore,
      stage: stageLabel
    };
  }

  function queryLrclib(params) {
    var qsParts = [];
    if (params.track_name) {
      qsParts.push('track_name=' + encodeURIComponent(params.track_name));
    }
    if (params.artist_name) {
      qsParts.push('artist_name=' + encodeURIComponent(params.artist_name));
    }
    if (params.q) {
      qsParts.push('q=' + encodeURIComponent(params.q));
    }
    if (!qsParts.length) {
      return Promise.resolve([]);
    }

    var url = LRCLIB_SEARCH_BASE + '?' + qsParts.join('&');
    return fetchJsonWithTimeout(url, 7000).then(function (res) {
      return Array.isArray(res) ? res : [];
    });
  }

  function queryItunesCorrection(track, artist) {
    var term = artist ? artist + ' ' + track : track;
    if (!term || !term.trim()) {
      return Promise.resolve([]);
    }
    var url = ITUNES_SEARCH_BASE + '?term=' + encodeURIComponent(term.trim()) + '&entity=song&limit=3';
    return fetchJsonWithTimeout(url, 6000).then(function (data) {
      if (!data || !Array.isArray(data.results)) {
        return [];
      }
      return data.results
        .filter(function (item) {
          return item && typeof item.trackName === 'string' && item.trackName.trim();
        })
        .map(function (item) {
          return {
            track: stripNoiseSegments(item.trackName),
            artist: typeof item.artistName === 'string' ? item.artistName.trim() : '',
            durationSec:
              typeof item.trackTimeMillis === 'number' && item.trackTimeMillis > 0
                ? Math.round(item.trackTimeMillis / 1000)
                : null
          };
        });
    });
  }

  function buildRootTokenQuery(track, artist) {
    var combined = (artist ? artist + ' ' : '') + (track || '');
    var tokens = normalizeForMatch(combined)
      .split(/\s+/)
      .filter(function (tok) {
        return tok.length >= 3;
      });

    // Deduplicate while preserving order, keep first 4 meaningful root tokens
    var seen = {};
    var unique = [];
    for (var i = 0; i < tokens.length; i++) {
      if (!seen[tokens[i]]) {
        seen[tokens[i]] = true;
        unique.push(tokens[i]);
      }
      if (unique.length >= 4) break;
    }

    return unique.join(' ');
  }

  // -------------------------------------------------------------------------
  // F. fetchVerifiedSyncedLyrics(track, artist, durationSec = null)
  //    5-Stage Smart LRCLIB Search with iTunes Typo Correction
  // -------------------------------------------------------------------------

  function fetchVerifiedSyncedLyrics(track, artist, durationSec) {
    var cleanTrack = stripNoiseSegments(track || '');
    var cleanArtist = cleanChannelAuthor(artist || '');
    var targetDur =
      typeof durationSec === 'number' && isFinite(durationSec) && durationSec > 0
        ? durationSec
        : null;

    if (!cleanTrack && !cleanArtist) {
      return Promise.resolve(null);
    }

    var bestMatch = null;

    function consider(hit) {
      if (hit && (!bestMatch || hit.score > bestMatch.score)) {
        bestMatch = hit;
      }
    }

    function finalize() {
      if (!bestMatch || !bestMatch.record || bestMatch.score < MIN_MATCH_SCORE) {
        return null;
      }
      return Object.assign({}, bestMatch.record, {
        _matchScore: Number(bestMatch.score.toFixed(3)),
        _matchStage: bestMatch.stage
      });
    }

    // Stage 1: Exact track_name + artist_name
    var stage1 =
      cleanTrack && cleanArtist
        ? queryLrclib({ track_name: cleanTrack, artist_name: cleanArtist }).then(function (list) {
            consider(pickBestCandidate(list, cleanTrack, cleanArtist, targetDur, 'stage1_exact'));
          })
        : Promise.resolve();

    return stage1
      .then(function () {
        if (bestMatch && bestMatch.score >= HIGH_CONFIDENCE_SCORE) {
          return;
        }
        // Stage 2: Combined q = artist + track
        if (cleanArtist && cleanTrack) {
          return queryLrclib({ q: cleanArtist + ' ' + cleanTrack }).then(function (list) {
            consider(pickBestCandidate(list, cleanTrack, cleanArtist, targetDur, 'stage2_artist_track'));
          });
        }
      })
      .then(function () {
        if (bestMatch && bestMatch.score >= HIGH_CONFIDENCE_SCORE) {
          return;
        }
        // Stage 3: Track-only q = track
        if (cleanTrack) {
          return queryLrclib({ q: cleanTrack }).then(function (list) {
            consider(pickBestCandidate(list, cleanTrack, cleanArtist, targetDur, 'stage3_track_only'));
          });
        }
      })
      .then(function () {
        if (bestMatch && bestMatch.score >= HIGH_CONFIDENCE_SCORE) {
          return;
        }
        // Stage 4: iTunes typo corrector -> official trackName / artistName -> re-query LRCLIB
        return queryItunesCorrection(cleanTrack, cleanArtist).then(function (suggestions) {
          if (!suggestions.length) {
            return;
          }

          var chain = Promise.resolve();
          suggestions.slice(0, 2).forEach(function (sug) {
            chain = chain.then(function () {
              if (bestMatch && bestMatch.score >= HIGH_CONFIDENCE_SCORE) {
                return;
              }
              var sugTrack = sug.track || cleanTrack;
              var sugArtist = sug.artist || cleanArtist;
              var sugDur = targetDur || sug.durationSec;

              return queryLrclib({ track_name: sugTrack, artist_name: sugArtist }).then(function (list) {
                var hit = pickBestCandidate(list, sugTrack, sugArtist, sugDur, 'stage4_itunes_exact');
                if (hit) {
                  consider(hit);
                  return;
                }
                return queryLrclib({ q: (sugArtist ? sugArtist + ' ' : '') + sugTrack }).then(function (list2) {
                  consider(pickBestCandidate(list2, sugTrack, sugArtist, sugDur, 'stage4_itunes_q'));
                });
              });
            });
          });
          return chain;
        });
      })
      .then(function () {
        if (bestMatch && bestMatch.score >= MIN_MATCH_SCORE) {
          return;
        }
        // Stage 5: Root token fallback (3+ letter initial words)
        var rootQ = buildRootTokenQuery(cleanTrack, cleanArtist);
        if (!rootQ) {
          return;
        }
        return queryLrclib({ q: rootQ }).then(function (list) {
          consider(pickBestCandidate(list, cleanTrack || rootQ, cleanArtist, targetDur, 'stage5_root_tokens'));
        });
      })
      .then(finalize)
      .catch(function () {
        return finalize();
      });
  }

  // -------------------------------------------------------------------------
  // G. translateLinesBatch(parsedLines)
  //    1500-char Batches + Binary Split for 100% 1-to-1 Alignment
  // -------------------------------------------------------------------------

  function detectLyricsSourceLang(texts) {
    var sample = Array.isArray(texts) ? texts.join(' ').toLowerCase() : String(texts || '').toLowerCase();
    if (!sample) return 'auto';
    if (/[äöüß]/.test(sample)) return 'de';
    var deHits = sample.match(/\b(ich|nicht|und|der|die|das|ein|eine|du|bist|ist|wir|ihr|sie|für|mit|aber|auch|noch|nur|wenn|wie|was|mich|dich|sich|mein|dein|sein|hast|haben|werde|kann|will|liebe|herz|welt|nacht|zeit|leben)\b/g);
    if (deHits && deHits.length >= 4) return 'de';
    return 'auto';
  }

  function requestGoogleTranslate(text, sourceLang) {
    if (!text || !text.trim()) {
      return Promise.resolve('');
    }
    var sl = sourceLang || 'auto';
    var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + encodeURIComponent(sl) + '&tl=tr&dt=t&q=' + encodeURIComponent(text);
    return fetchJsonWithTimeout(url, 8000).then(function (data) {
      if (!Array.isArray(data) || !Array.isArray(data[0])) {
        return null;
      }
      var joined = '';
      for (var i = 0; i < data[0].length; i++) {
        var seg = data[0][i];
        if (Array.isArray(seg) && typeof seg[0] === 'string') {
          joined += seg[0];
        }
      }
      return joined;
    });
  }

  function translateTextArrayAligned(texts, sourceLang) {
    if (!Array.isArray(texts) || !texts.length) {
      return Promise.resolve([]);
    }
    var sl = sourceLang || detectLyricsSourceLang(texts);

    var joined = texts.join('\n');
    return requestGoogleTranslate(joined, sl).then(function (translated) {
      // Offline or API error -> return empty strings gracefully
      if (translated === null) {
        return texts.map(function () {
          return '';
        });
      }

      if (texts.length === 1) {
        return [translated.replace(/\r?\n+/g, ' ').trim()];
      }

      var splitLines = translated.replace(/\r\n?/g, '\n').split('\n');
      if (splitLines.length === texts.length) {
        return splitLines.map(function (s) {
          return s.trim();
        });
      }

      // Line count drifted -> automatic binary split for 100% 1-to-1 alignment
      var mid = Math.floor(texts.length / 2);
      var left = texts.slice(0, mid);
      var right = texts.slice(mid);

      return translateTextArrayAligned(left, sl).then(function (leftRes) {
        return translateTextArrayAligned(right, sl).then(function (rightRes) {
          return leftRes.concat(rightRes);
        });
      });
    });
  }

  function translateLinesBatch(parsedLines) {
    if (!Array.isArray(parsedLines) || !parsedLines.length) {
      return Promise.resolve([]);
    }

    // Collect unique non-empty English texts to minimize API calls & keep choruses consistent
    var uniqueTexts = [];
    var seenMap = {};
    for (var i = 0; i < parsedLines.length; i++) {
      var item = parsedLines[i];
      var en =
        typeof item === 'string'
          ? item.trim()
          : item && typeof item.text === 'string'
          ? item.text.trim()
          : '';
      if (en && !seenMap[en]) {
        seenMap[en] = true;
        uniqueTexts.push(en);
      }
    }

    if (!uniqueTexts.length) {
      return Promise.resolve(
        parsedLines.map(function (item) {
          return typeof item === 'string'
            ? { text: item, tr: '' }
            : Object.assign({}, item, { tr: item.tr || '' });
        })
      );
    }

    // Pack unique lines into batches of <= 1500 characters
    var batches = [];
    var currentBatch = [];
    var currentChars = 0;

    for (var u = 0; u < uniqueTexts.length; u++) {
      var lineText = uniqueTexts[u];
      var addedLen = lineText.length + (currentBatch.length > 0 ? 1 : 0);
      if (currentBatch.length > 0 && currentChars + addedLen > TRANSLATE_BATCH_CHAR_LIMIT) {
        batches.push(currentBatch);
        currentBatch = [lineText];
        currentChars = lineText.length;
      } else {
        currentBatch.push(lineText);
        currentChars += addedLen;
      }
    }
    if (currentBatch.length > 0) {
      batches.push(currentBatch);
    }

    var translationMap = {};
    var chain = Promise.resolve();

    batches.forEach(function (batch) {
      chain = chain.then(function () {
        return translateTextArrayAligned(batch).then(function (trResults) {
          for (var k = 0; k < batch.length; k++) {
            translationMap[batch[k]] = trResults[k] || '';
          }
        });
      });
    });

    return chain
      .then(function () {
        return parsedLines.map(function (item) {
          if (typeof item === 'string') {
            var keyStr = item.trim();
            return {
              text: item,
              tr: translationMap[keyStr] || ''
            };
          }
          var enText = item && typeof item.text === 'string' ? item.text.trim() : '';
          var trText = (enText && translationMap[enText]) || (item && item.tr) || '';
          return Object.assign({}, item, { tr: trText });
        });
      })
      .catch(function () {
        return parsedLines.map(function (item) {
          if (typeof item === 'string') {
            return { text: item, tr: '' };
          }
          return Object.assign({}, item, { tr: (item && item.tr) || '' });
        });
      });
  }

  // -------------------------------------------------------------------------
  // H. resolveAndCacheTrack(input)
  // -------------------------------------------------------------------------

  function slugifyKey(text) {
    var slug = normalizeForMatch(text).replace(/\s+/g, '-');
    return slug || 'track-' + Date.now();
  }

  function buildFallbackLinesFromStrict(lrcText) {
    var strict = parseSyncedLrcStrict(lrcText);
    var out = [];
    for (var i = 0; i < strict.length; i++) {
      var cur = strict[i];
      var next = i + 1 < strict.length ? strict[i + 1] : null;
      var endMs = next && next.startMs > cur.startMs ? next.startMs : cur.startMs + 3000;
      out.push({
        startMs: cur.startMs,
        endMs: endMs,
        text: cur.text,
        tr: '',
        words: []
      });
    }
    return out;
  }

  function resolveAndCacheTrack(input) {
    var opts = input && typeof input === 'object' ? input : {};
    var videoId = typeof opts.videoId === 'string' && opts.videoId.trim() ? opts.videoId.trim() : null;
    var rawTitle = typeof opts.title === 'string' ? opts.title.trim() : '';
    var rawArtist = typeof opts.artist === 'string' ? opts.artist.trim() : '';
    var durationSec =
      typeof opts.durationSec === 'number' && isFinite(opts.durationSec) && opts.durationSec > 0
        ? opts.durationSec
        : null;
    var level = typeof opts.level === 'string' && opts.level.trim() ? opts.level.trim() : 'A2';
    var forceRefresh = opts.forceRefresh === true;

    var cacheKey =
      typeof opts.id === 'string' && opts.id.trim()
        ? opts.id.trim()
        : videoId
        ? 'yt-' + videoId
        : slugifyKey((rawArtist ? rawArtist + ' ' : '') + rawTitle);

    var mediaDB = global && global.LanorkMediaDB ? global.LanorkMediaDB : null;
    var syncEngine = global && global.LanorkSync ? global.LanorkSync : null;

    // 1. Check unlimited IndexedDB cache first (unless forceRefresh)
    var cacheLookup =
      !forceRefresh && mediaDB && typeof mediaDB.getLyrics === 'function'
        ? mediaDB.getLyrics(cacheKey).catch(function () {
            return null;
          })
        : Promise.resolve(null);

    return cacheLookup.then(function (cached) {
      if (
        cached &&
        cached.hasSyncedLyrics === true &&
        Array.isArray(cached.lines) &&
        cached.lines.length >= MIN_SYNCED_LINES
      ) {
        return {
          ok: true,
          track: cached,
          fromCache: true
        };
      }

      // 2. If videoId is present and title is missing, fetch YouTube metadata via noembed
      var metaStep =
        videoId && !rawTitle
          ? fetchVideoMeta(videoId).then(function (meta) {
              if (meta) {
                rawTitle = meta.title || rawTitle;
                rawArtist = rawArtist || meta.author || meta.artist || '';
              }
            })
          : Promise.resolve();

      return metaStep
        .then(function () {
          // 3. Clean title & extract artist/track
          var parsed = parseTrackFromYouTube(rawTitle, rawArtist);
          var searchTrack = parsed.track || rawTitle;
          var searchArtist = parsed.artist || rawArtist;

          if (!searchTrack) {
            return {
              ok: false,
              reason: 'NO_SYNCED_LYRICS',
              title: rawTitle,
              artist: rawArtist
            };
          }

          // 4. Fetch strictly verified synced lyrics via 5-stage LRCLIB + iTunes pipeline
          return fetchVerifiedSyncedLyrics(searchTrack, searchArtist, durationSec).then(function (best) {
            if (!best || !isStrictlySynced(best)) {
              // NEVER save tracks without verified synced lyrics
              return {
                ok: false,
                reason: 'NO_SYNCED_LYRICS',
                title: searchTrack,
                artist: searchArtist
              };
            }

            // 5. Parse word-level timed lines via LanorkSync.parseLrc
            var parsedLines =
              syncEngine && typeof syncEngine.parseLrc === 'function'
                ? syncEngine.parseLrc(best.syncedLyrics)
                : buildFallbackLinesFromStrict(best.syncedLyrics);

            if (!Array.isArray(parsedLines) || parsedLines.length < MIN_SYNCED_LINES) {
              return {
                ok: false,
                reason: 'NO_SYNCED_LYRICS',
                title: searchTrack,
                artist: searchArtist
              };
            }

            // 6. Batch translate EN -> TR with 1-to-1 alignment
            return translateLinesBatch(parsedLines).then(function (translatedLines) {
              var finalTitle = rawTitle ? searchTrack : best.trackName || searchTrack;
              var finalArtist = searchArtist || best.artistName || '';
              var finalDuration =
                durationSec ||
                (typeof best.duration === 'number' && isFinite(best.duration)
                  ? Math.round(best.duration)
                  : null);

              var record = {
                id: cacheKey,
                videoId: videoId,
                title: finalTitle,
                artist: finalArtist,
                durationSec: finalDuration,
                level: level,
                syncedLrc: best.syncedLyrics,
                lines: translatedLines,
                hasSyncedLyrics: true,
                cachedAt: Date.now()
              };

              // 7. Save to unlimited IndexedDB cache
              var saveStep =
                mediaDB && typeof mediaDB.saveLyrics === 'function'
                  ? mediaDB.saveLyrics(cacheKey, record).catch(function () {
                      return false;
                    })
                  : Promise.resolve(false);

              return saveStep.then(function () {
                return {
                  ok: true,
                  track: record,
                  fromCache: false
                };
              });
            });
          });
        })
        .catch(function () {
          return {
            ok: false,
            reason: 'NO_SYNCED_LYRICS',
            title: rawTitle,
            artist: rawArtist
          };
        });
    });
  }

  var LanorkLyricsPipeline = {
    parseYouTubeInput: parseYouTubeInput,
    fetchVideoMeta: fetchVideoMeta,
    parseTrackFromYouTube: parseTrackFromYouTube,
    parseSyncedLrcStrict: parseSyncedLrcStrict,
    isStrictlySynced: isStrictlySynced,
    fetchVerifiedSyncedLyrics: fetchVerifiedSyncedLyrics,
    translateLinesBatch: translateLinesBatch,
    resolveAndCacheTrack: resolveAndCacheTrack
  };

  var LANORK_DISCOVERY_POOL = [
    { id: 'queen-bohemian-rhapsody', videoId: 'fJ9rUzIMcZQ', title: 'Bohemian Rhapsody', artist: 'Queen', level: 'B1', lrclibQuery: 'Queen Bohemian Rhapsody', durationSec: 355 },
    { id: 'coldplay-fix-you', videoId: 'k4V3Mo61fJM', title: 'Fix You', artist: 'Coldplay', level: 'A2', lrclibQuery: 'Coldplay Fix You', durationSec: 295 },
    { id: 'coldplay-the-scientist', videoId: 'RB-RcX5DS5A', title: 'The Scientist', artist: 'Coldplay', level: 'A2', lrclibQuery: 'Coldplay The Scientist', durationSec: 309 },
    { id: 'coldplay-viva-la-vida', videoId: 'dvgZkm1xWPE', title: 'Viva La Vida', artist: 'Coldplay', level: 'B1', lrclibQuery: 'Coldplay Viva La Vida', durationSec: 242 },
    { id: 'adele-hello', videoId: 'YQHsXMglC9A', title: 'Hello', artist: 'Adele', level: 'A2', lrclibQuery: 'Adele Hello', durationSec: 295 },
    { id: 'adele-rolling-in-the-deep', videoId: 'rYEDA3JcQqw', title: 'Rolling in the Deep', artist: 'Adele', level: 'B1', lrclibQuery: 'Adele Rolling in the Deep', durationSec: 228 },
    { id: 'ed-sheeran-thinking-out-loud', videoId: 'lp-EO5I60KA', title: 'Thinking Out Loud', artist: 'Ed Sheeran', level: 'A2', lrclibQuery: 'Ed Sheeran Thinking Out Loud', durationSec: 281 },
    { id: 'ed-sheeran-photograph', videoId: 'nSDgHBxUbVQ', title: 'Photograph', artist: 'Ed Sheeran', level: 'A2', lrclibQuery: 'Ed Sheeran Photograph', durationSec: 259 },
    { id: 'ed-sheeran-shape-of-you', videoId: 'JGwWNGJdvx8', title: 'Shape of You', artist: 'Ed Sheeran', level: 'A2', lrclibQuery: 'Ed Sheeran Shape of You', durationSec: 234 },
    { id: 'bruno-mars-just-the-way-you-are', videoId: 'LjhCEhWiKXk', title: 'Just the Way You Are', artist: 'Bruno Mars', level: 'A1', lrclibQuery: 'Bruno Mars Just the Way You Are', durationSec: 220 },
    { id: 'bruno-mars-when-i-was-your-man', videoId: 'ekzHIouo8Q4', title: 'When I Was Your Man', artist: 'Bruno Mars', level: 'A2', lrclibQuery: 'Bruno Mars When I Was Your Man', durationSec: 214 },
    { id: 'john-legend-all-of-me', videoId: '450p7goxZqg', title: 'All of Me', artist: 'John Legend', level: 'A2', lrclibQuery: 'John Legend All of Me', durationSec: 270 },
    { id: 'lewis-capaldi-someone-you-loved', videoId: 'zABLecsR5UE', title: 'Someone You Loved', artist: 'Lewis Capaldi', level: 'A2', lrclibQuery: 'Lewis Capaldi Someone You Loved', durationSec: 182 },
    { id: 'james-arthur-say-you-wont-let-go', videoId: '0yW7w8F2TVA', title: "Say You Won't Let Go", artist: 'James Arthur', level: 'A2', lrclibQuery: "James Arthur Say You Won't Let Go", durationSec: 211 },
    { id: 'imagine-dragons-believer', videoId: '7wtfhZwyrcc', title: 'Believer', artist: 'Imagine Dragons', level: 'B1', lrclibQuery: 'Imagine Dragons Believer', durationSec: 204 },
    { id: 'imagine-dragons-demons', videoId: 'mWRsgZuwf_8', title: 'Demons', artist: 'Imagine Dragons', level: 'A2', lrclibQuery: 'Imagine Dragons Demons', durationSec: 177 },
    { id: 'onerepublic-counting-stars', videoId: 'hT_nvWreIhg', title: 'Counting Stars', artist: 'OneRepublic', level: 'B1', lrclibQuery: 'OneRepublic Counting Stars', durationSec: 257 },
    { id: 'the-weeknd-blinding-lights', videoId: '4NRXx6U8ABQ', title: 'Blinding Lights', artist: 'The Weeknd', level: 'A2', lrclibQuery: 'The Weeknd Blinding Lights', durationSec: 200 },
    { id: 'billie-eilish-lovely', videoId: 'V1Pl8CzNzCw', title: 'lovely', artist: 'Billie Eilish & Khalid', level: 'A2', lrclibQuery: 'Billie Eilish lovely', durationSec: 200 },
    { id: 'sia-chandelier', videoId: '2vjPBrBU-TM', title: 'Chandelier', artist: 'Sia', level: 'B1', lrclibQuery: 'Sia Chandelier', durationSec: 216 },
    { id: 'rihanna-diamonds', videoId: 'lWA2pjMjpBs', title: 'Diamonds', artist: 'Rihanna', level: 'A2', lrclibQuery: 'Rihanna Diamonds', durationSec: 225 },
    { id: 'lady-gaga-shallow', videoId: 'bo_efYhYU2A', title: 'Shallow', artist: 'Lady Gaga & Bradley Cooper', level: 'A2', lrclibQuery: 'Lady Gaga Shallow', durationSec: 216 },
    { id: 'arctic-monkeys-do-i-wanna-know', videoId: 'bpOSxM0rNPM', title: 'Do I Wanna Know?', artist: 'Arctic Monkeys', level: 'B1', lrclibQuery: 'Arctic Monkeys Do I Wanna Know', durationSec: 272 },
    { id: 'the-neighbourhood-sweater-weather', videoId: 'GCdwKhTtNNw', title: 'Sweater Weather', artist: 'The Neighbourhood', level: 'A2', lrclibQuery: 'The Neighbourhood Sweater Weather', durationSec: 240 },
    { id: 'hozier-take-me-to-church', videoId: 'PVjiKRfKpPI', title: 'Take Me to Church', artist: 'Hozier', level: 'B1', lrclibQuery: 'Hozier Take Me to Church', durationSec: 242 },
    { id: 'oasis-wonderwall', videoId: 'bx1Bh8ZvH84', title: 'Wonderwall', artist: 'Oasis', level: 'A2', lrclibQuery: 'Oasis Wonderwall', durationSec: 258 },
    { id: 'radiohead-creep', videoId: 'XFkzRNyygfk', title: 'Creep', artist: 'Radiohead', level: 'A2', lrclibQuery: 'Radiohead Creep', durationSec: 238 },
    { id: 'linkin-park-numb', videoId: 'kXYiU_JCYtU', title: 'Numb', artist: 'Linkin Park', level: 'B1', lrclibQuery: 'Linkin Park Numb', durationSec: 187 },
    { id: 'nirvana-smells-like-teen-spirit', videoId: 'hTWKbfoikeg', title: 'Smells Like Teen Spirit', artist: 'Nirvana', level: 'B1', lrclibQuery: 'Nirvana Smells Like Teen Spirit', durationSec: 301 },
    { id: 'eagles-hotel-california', videoId: 'BciS5krYL80', title: 'Hotel California', artist: 'Eagles', level: 'B1', lrclibQuery: 'Eagles Hotel California', durationSec: 391 },
    { id: 'nena-99-luftballons', videoId: 'Fpu5a0Bl8eY', title: '99 Luftballons', artist: 'Nena', level: 'A2', lrclibQuery: 'Nena 99 Luftballons', durationSec: 233 },
    { id: 'rammstein-du-hast', videoId: 'W3q8Od5qJio', title: 'Du Hast', artist: 'Rammstein', level: 'A2', lrclibQuery: 'Rammstein Du Hast', durationSec: 235 },
    { id: 'mark-forster-au-revoir', videoId: 'g7v5fM0kC-E', title: 'Au Revoir', artist: 'Mark Forster', level: 'A2', lrclibQuery: 'Mark Forster Au Revoir', durationSec: 202 },
    { id: 'namika-lieblingsmensch', videoId: '3ryohiCVq3M', title: 'Lieblingsmensch', artist: 'Namika', level: 'A2', lrclibQuery: 'Namika Lieblingsmensch', durationSec: 190 },
    { id: 'silbermond-symphonie', videoId: 'n3D1P2V1q-Y', title: 'Symphonie', artist: 'Silbermond', level: 'B1', lrclibQuery: 'Silbermond Symphonie', durationSec: 274 }
  ];

  var LANORK_DE_SONGS = [
    { id: 'nena-99-luftballons', source: 'youtube', videoId: 'Fpu5a0Bl8eY', title: '99 Luftballons', artist: 'Nena', level: 'A2', lrclibQuery: 'Nena 99 Luftballons', durationSec: 233, lang: 'de', curated: true },
    { id: 'mark-forster-au-revoir', source: 'youtube', videoId: 'g7v5fM0kC-E', title: 'Au Revoir', artist: 'Mark Forster', level: 'A2', lrclibQuery: 'Mark Forster Au Revoir', durationSec: 202, lang: 'de', curated: true },
    { id: 'namika-lieblingsmensch', source: 'youtube', videoId: '3ryohiCVq3M', title: 'Lieblingsmensch', artist: 'Namika', level: 'A1', lrclibQuery: 'Namika Lieblingsmensch', durationSec: 190, lang: 'de', curated: true },
    { id: 'rammstein-du-hast', source: 'youtube', videoId: 'W3q8Od5qJio', title: 'Du Hast', artist: 'Rammstein', level: 'A1', lrclibQuery: 'Rammstein Du Hast', durationSec: 235, lang: 'de', curated: true },
    { id: 'rammstein-sonne', source: 'youtube', videoId: 'StZcUAPRRac', title: 'Sonne', artist: 'Rammstein', level: 'A2', lrclibQuery: 'Rammstein Sonne', durationSec: 272, lang: 'de', curated: true },
    { id: 'silbermond-symphonie', source: 'youtube', videoId: 'n3D1P2V1q-Y', title: 'Symphonie', artist: 'Silbermond', level: 'B1', lrclibQuery: 'Silbermond Symphonie', durationSec: 274, lang: 'de', curated: true },
    { id: 'andreas-bourani-auf-uns', source: 'youtube', videoId: 'k9EYjn5f_nE', title: 'Auf uns', artist: 'Andreas Bourani', level: 'A2', lrclibQuery: 'Andreas Bourani Auf uns', durationSec: 241, lang: 'de', curated: true },
    { id: 'max-giesinger-80-millionen', source: 'youtube', videoId: '7o3D1v1S8hA', title: '80 Millionen', artist: 'Max Giesinger', level: 'A2', lrclibQuery: 'Max Giesinger 80 Millionen', durationSec: 215, lang: 'de', curated: true },
    { id: 'mark-forster-choere', source: 'youtube', videoId: '1il3RFk5Okw', title: 'Chöre', artist: 'Mark Forster', level: 'A2', lrclibQuery: 'Mark Forster Chöre', durationSec: 208, lang: 'de', curated: true },
    { id: 'tim-bendzko-nur-noch-kurz-die-welt-retten', source: 'youtube', videoId: '4BAKb2p450Q', title: 'Nur noch kurz die Welt retten', artist: 'Tim Bendzko', level: 'A2', lrclibQuery: 'Tim Bendzko Nur noch kurz die Welt retten', durationSec: 192, lang: 'de', curated: true },
    { id: 'revolverheld-ich-lass-fuer-dich-das-licht-an', source: 'youtube', videoId: 'R8p8A7b2S9c', title: 'Ich lass für dich das Licht an', artist: 'Revolverheld', level: 'A2', lrclibQuery: 'Revolverheld Ich lass für dich das Licht an', durationSec: 215, lang: 'de', curated: true },
    { id: 'die-toten-hosen-tage-wie-diese', source: 'youtube', videoId: 'j09hpp3AxIE', title: 'Tage wie diese', artist: 'Die Toten Hosen', level: 'B1', lrclibQuery: 'Die Toten Hosen Tage wie diese', durationSec: 268, lang: 'de', curated: true },
    { id: 'cro-easy', source: 'youtube', videoId: '4wOoLLDXbDY', title: 'Easy', artist: 'Cro', level: 'A2', lrclibQuery: 'Cro Easy', durationSec: 173, lang: 'de', curated: true },
    { id: 'annenmaykantereit-pocahontas', source: 'youtube', videoId: 'Gx1aD6o1k5U', title: 'Pocahontas', artist: 'AnnenMayKantereit', level: 'B1', lrclibQuery: 'AnnenMayKantereit Pocahontas', durationSec: 199, lang: 'de', curated: true },
    { id: 'apache-207-roller', source: 'youtube', videoId: '4S3C4AC908w', title: 'Roller', artist: 'Apache 207', level: 'B1', lrclibQuery: 'Apache 207 Roller', durationSec: 157, lang: 'de', curated: true },
    { id: 'lea-leiser', source: 'youtube', videoId: '6Q8v2hF5i5o', title: 'Leiser', artist: 'LEA', level: 'A2', lrclibQuery: 'LEA Leiser', durationSec: 197, lang: 'de', curated: true },
    { id: 'adel-tawil-lieder', source: 'youtube', videoId: 'Ic5vxw3eijY', title: 'Lieder', artist: 'Adel Tawil', level: 'A2', lrclibQuery: 'Adel Tawil Lieder', durationSec: 227, lang: 'de', curated: true },
    { id: 'helene-fischer-atemlos-durch-die-nacht', source: 'youtube', videoId: 'haECT-SerHk', title: 'Atemlos durch die Nacht', artist: 'Helene Fischer', level: 'A2', lrclibQuery: 'Helene Fischer Atemlos durch die Nacht', durationSec: 219, lang: 'de', curated: true }
  ];

  // Expose globally
  if (global) {
    global.LANORK_CURATED_SONGS = LANORK_CURATED_SONGS;
    global.LANORK_DE_SONGS = LANORK_DE_SONGS;
    global.LANORK_DISCOVERY_POOL = LANORK_DISCOVERY_POOL;
    global.LanorkLyricsPipeline = LanorkLyricsPipeline;
  }
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
