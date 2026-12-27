(function (global) {
  'use strict';

  var NATIVE_START_TIMEOUT_MS = 850;
  var KEEP_ALIVE_INTERVAL_MS = 9000;
  var SPEAK_CANCEL_DELAY_MS = 50;
  var CLOUD_ENCODED_MAX_LEN = 180;
  var CLOUD_LOAD_TIMEOUT_MS = 12000;
  var CLOUD_WORD_LOAD_TIMEOUT_MS = 1800;
  var SHORT_WORD_MAX_LEN = 25;
  var WATCHDOG_MIN_MS = 8000;
  var WATCHDOG_MAX_MS = 180000;
  var SLOW_RATE = 0.78;
  var NORMAL_RATE = 1.0;
  var CLOUD_TTS_BASE = 'https://translate.googleapis.com/translate_tts?ie=UTF-8&client=gtx';
  var CLOUD_TTS_ALT_BASE = 'https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob';
  var SILENT_WAV_URI =
    'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  function normalizeLang(lang) {
    if (!lang || typeof lang !== 'string') return 'en';
    var lower = lang.trim().toLowerCase();
    if (lower === 'de' || lower.indexOf('de-') === 0 || lower.indexOf('de_') === 0) return 'de';
    if (lower === 'en' || lower.indexOf('en-') === 0 || lower.indexOf('en_') === 0) return 'en';
    var base = lower.split(/[-_]/)[0];
    return base || 'en';
  }

  function defaultLocaleForLang(lang) {
    return normalizeLang(lang) === 'de' ? 'de-DE' : 'en-US';
  }

  function isAndroid() {
    try {
      return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent || '');
    } catch (_) {
      return false;
    }
  }

  function isOffline() {
    try {
      return typeof navigator !== 'undefined' && navigator.onLine === false;
    } catch (_) {
      return false;
    }
  }

  function hasAndroidTTS() {
    try {
      return (
        typeof global !== 'undefined' &&
        global.AndroidTTS != null &&
        typeof global.AndroidTTS.speak === 'function' &&
        (typeof global.AndroidTTS.isAvailable !== 'function' || global.AndroidTTS.isAvailable())
      );
    } catch (_) {
      return false;
    }
  }

  function hasNativeVoiceForLang(lang) {
    try {
      if (!hasNativeSpeech()) return false;
      var voices = global.speechSynthesis.getVoices();
      if (!voices || !voices.length) return false;
      var target = normalizeLang(lang);
      for (var i = 0; i < voices.length; i++) {
        var vLang = String(voices[i] && voices[i].lang || '').toLowerCase();
        if (vLang === target || vLang.indexOf(target + '-') === 0 || vLang.indexOf(target + '_') === 0) {
          return true;
        }
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function hasNativeSpeech() {
    try {
      return (
        typeof global !== 'undefined' &&
        'speechSynthesis' in global &&
        global.speechSynthesis != null &&
        typeof global.speechSynthesis.speak === 'function' &&
        typeof global.SpeechSynthesisUtterance === 'function'
      );
    } catch (_) {
      return false;
    }
  }

  function computeEndWatchdogMs(text, slow) {
    var len = String(text || '').length;
    var msPerChar = slow ? 170 : 125;
    var baseMs = 6000;
    var total = baseMs + len * msPerChar;
    if (total < WATCHDOG_MIN_MS) return WATCHDOG_MIN_MS;
    if (total > WATCHDOG_MAX_MS) return WATCHDOG_MAX_MS;
    return total;
  }

  function safeEncodedLength(str) {
    try {
      return encodeURIComponent(str).length;
    } catch (_) {
      return str.length * 3;
    }
  }

  function maxPrefixWithinEncodedLimit(str, maxEncodedLen) {
    if (!str) return 0;
    if (safeEncodedLength(str) <= maxEncodedLen) return str.length;

    var low = 1;
    var high = Math.min(str.length, maxEncodedLen);
    var best = 0;

    while (low <= high) {
      var mid = (low + high) >> 1;
      // Avoid splitting a UTF-16 surrogate pair
      var candidateEnd = mid;
      if (candidateEnd < str.length) {
        var code = str.charCodeAt(candidateEnd - 1);
        if (code >= 0xd800 && code <= 0xdbff) {
          candidateEnd = candidateEnd > 1 ? candidateEnd - 1 : candidateEnd + 1;
        }
      }

      if (safeEncodedLength(str.slice(0, candidateEnd)) <= maxEncodedLen) {
        best = candidateEnd;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    if (best <= 0) {
      var firstCode = str.charCodeAt(0);
      return firstCode >= 0xd800 && firstCode <= 0xdbff && str.length > 1 ? 2 : 1;
    }

    return best;
  }

  function splitTextIntoChunks(text, maxEncodedLen) {
    var limit = maxEncodedLen || CLOUD_ENCODED_MAX_LEN;
    var clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    if (safeEncodedLength(clean) <= limit) return [clean];

    var chunks = [];
    var remaining = clean;

    while (remaining.length > 0) {
      if (safeEncodedLength(remaining) <= limit) {
        chunks.push(remaining);
        break;
      }

      var maxEnd = maxPrefixWithinEncodedLimit(remaining, limit);
      var slice = remaining.slice(0, maxEnd);
      var cut = -1;

      // 1. Prefer last sentence-ending punctuation inside the encoded-safe slice
      var sentenceRe = /[.!?…;:]+(?=\s+|$)/g;
      var match;
      var lastSentenceEnd = -1;
      while ((match = sentenceRe.exec(slice)) !== null) {
        var endPos = match.index + match[0].length;
        if (endPos >= Math.min(25, Math.floor(slice.length * 0.4))) {
          lastSentenceEnd = endPos;
        }
      }
      if (lastSentenceEnd > 0) {
        cut = lastSentenceEnd;
      }

      // 2. Fall back to clause punctuation
      if (cut === -1) {
        var lastClause = Math.max(
          slice.lastIndexOf(', '),
          slice.lastIndexOf(' — '),
          slice.lastIndexOf(' - '),
          slice.lastIndexOf(') ')
        );
        if (lastClause >= Math.min(20, Math.floor(slice.length * 0.35))) {
          cut = lastClause + 1;
        }
      }

      // 3. Fall back to last whitespace
      if (cut === -1) {
        var lastSpace = slice.lastIndexOf(' ');
        if (lastSpace >= Math.min(12, Math.floor(slice.length * 0.25))) {
          cut = lastSpace;
        }
      }

      // 4. Hard split at encoded-safe boundary
      if (cut === -1) {
        cut = maxEnd;
      }

      var part = remaining.slice(0, cut).trim();
      if (part) {
        // Extra safety check in case a boundary adjustment ever exceeded limit
        if (safeEncodedLength(part) > limit) {
          var safeEnd = maxPrefixWithinEncodedLimit(part, limit);
          part = part.slice(0, safeEnd).trim();
          cut = safeEnd;
        }
        if (part) chunks.push(part);
      }

      var nextRemaining = remaining.slice(cut).trim();
      if (nextRemaining.length >= remaining.length) {
        // Guarantee forward progress
        var fallbackCut = Math.max(1, maxEnd);
        var fallbackPart = remaining.slice(0, fallbackCut).trim();
        if (fallbackPart) chunks.push(fallbackPart);
        nextRemaining = remaining.slice(fallbackCut).trim();
      }
      remaining = nextRemaining;
    }

    return chunks;
  }

  function buildCloudUrl(chunk, lang, useAlt) {
    var tl = normalizeLang(lang);
    var base = useAlt ? CLOUD_TTS_ALT_BASE : CLOUD_TTS_BASE;
    return base + '&tl=' + encodeURIComponent(tl) + '&q=' + encodeURIComponent(chunk);
  }

  function decodeHtmlEntities(str) {
    return str
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&#(\d+);/g, function (_, dec) {
        var code = parseInt(dec, 10);
        return isFinite(code) ? String.fromCharCode(code) : '';
      })
      .replace(/&#x([0-9a-f]+);/gi, function (_, hex) {
        var code = parseInt(hex, 16);
        return isFinite(code) ? String.fromCharCode(code) : '';
      });
  }

  var LanorkAudio = {
    playbackToken: 0,
    isPlaying: false,
    preferCloud: false,
    currentUtterance: null,
    currentAudio: null,
    activeKeyTag: null,
    activeOnState: null,
    voices: [],

    _audioEl: null,
    _audioUnlocked: false,
    _unlockListenersBound: false,
    _activeSequenceFinish: null,
    _onToast: null,
    _onExternalStop: null,
    onExternalStop: null,
    _initialized: false,
    _listenersBound: false,
    _startWatchdogTimer: null,
    _endWatchdogTimer: null,
    _keepAliveTimer: null,
    _speakDelayTimer: null,

    _ensureAudioEl: function () {
      if (this._audioEl) return this._audioEl;
      try {
        var el = null;
        if (typeof global.Audio === 'function') {
          el = new global.Audio();
        } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
          el = document.createElement('audio');
        }
        if (el) {
          el.preload = 'auto';
          try {
            el.playsInline = true;
            if (typeof el.setAttribute === 'function') {
              el.setAttribute('playsinline', '');
              el.setAttribute('webkit-playsinline', '');
            }
          } catch (_) {
            // Ignore attribute errors
          }
          this._audioEl = el;
        }
      } catch (_) {
        this._audioEl = null;
      }
      return this._audioEl;
    },

    unlock: function () {
      if (this._audioUnlocked) return true;
      var el = this._ensureAudioEl();
      if (!el) return false;
      if (this.isPlaying) {
        this._audioUnlocked = true;
        return true;
      }

      var self = this;
      try {
        el.muted = true;
        el.volume = 0;
        el.src = SILENT_WAV_URI;
        var p = el.play();
        if (p && typeof p.then === 'function') {
          p.then(function () {
            self._audioUnlocked = true;
            if (!self.isPlaying && el.src === SILENT_WAV_URI) {
              try {
                el.pause();
                el.currentTime = 0;
                el.muted = false;
                el.volume = 1;
              } catch (_) {
                // Ignore
              }
            }
          }).catch(function () {
            if (!self.isPlaying && el.src === SILENT_WAV_URI) {
              try {
                el.muted = false;
                el.volume = 1;
              } catch (_) {
                // Ignore
              }
            }
          });
        } else {
          this._audioUnlocked = true;
          el.pause();
          el.currentTime = 0;
          el.muted = false;
          el.volume = 1;
        }
      } catch (_) {
        try {
          el.muted = false;
          el.volume = 1;
        } catch (__) {
          // Ignore
        }
      }
      return this._audioUnlocked;
    },

    _bindUnlockListeners: function () {
      if (this._unlockListenersBound) return;
      if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;

      this._unlockListenersBound = true;
      var self = this;
      var events = ['pointerdown', 'touchstart', 'click', 'keydown'];

      function onFirstGesture() {
        self.unlock();
        if (self._audioUnlocked) {
          for (var i = 0; i < events.length; i++) {
            try {
              document.removeEventListener(events[i], onFirstGesture, true);
            } catch (_) {
              // Ignore
            }
          }
        }
      }

      for (var i = 0; i < events.length; i++) {
        try {
          document.addEventListener(events[i], onFirstGesture, { capture: true, passive: true });
        } catch (_) {
          try {
            document.addEventListener(events[i], onFirstGesture, true);
          } catch (__) {
            // Ignore
          }
        }
      }
    },

    init: function (onToast, onExternalStop) {
      if (typeof onToast === 'function') {
        this._onToast = onToast;
      } else if (onToast === null) {
        this._onToast = null;
      }
      if (typeof onExternalStop === 'function') {
        this._onExternalStop = onExternalStop;
      }
      this._initialized = true;

      this._ensureAudioEl();
      this._bindUnlockListeners();
      this._refreshVoices();

      if (!this._listenersBound) {
        this._listenersBound = true;
        var self = this;

        if (hasNativeSpeech()) {
          try {
            if (typeof global.speechSynthesis.addEventListener === 'function') {
              global.speechSynthesis.addEventListener('voiceschanged', function () {
                self._refreshVoices();
              });
            } else if ('onvoiceschanged' in global.speechSynthesis) {
              global.speechSynthesis.onvoiceschanged = function () {
                self._refreshVoices();
              };
            }
          } catch (_) {
            // Ignore environments where voiceschanged cannot be bound
          }
        }

        if (typeof global.addEventListener === 'function') {
          global.addEventListener('pagehide', function () {
            self._handleExternalInterruption();
          });
        }

        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', function () {
            if (document.hidden) {
              self._handleExternalInterruption();
            }
          });
        }
      }
    },

    _handleExternalInterruption: function () {
      var wasPlaying = this.isPlaying;
      this.stop();
      var cb =
        typeof this._onExternalStop === 'function'
          ? this._onExternalStop
          : typeof this.onExternalStop === 'function'
            ? this.onExternalStop
            : null;
      if (wasPlaying && cb) {
        try {
          cb();
        } catch (_) {
          // Protect lifecycle listeners from callback errors
        }
      }
    },

    _refreshVoices: function () {
      if (!hasNativeSpeech()) {
        this.voices = [];
        return this.voices;
      }
      try {
        var list = global.speechSynthesis.getVoices();
        this.voices = Array.isArray(list) ? list : [];
      } catch (_) {
        this.voices = [];
      }
      return this.voices;
    },

    _pickVoice: function (lang) {
      var voices = this._refreshVoices();
      if (!voices || voices.length === 0) return null;

      var target = normalizeLang(lang);
      var priorities = target === 'de' ? ['de-de', 'de-at', 'de'] : ['en-us', 'en-gb', 'en'];

      for (var p = 0; p < priorities.length; p++) {
        var code = priorities[p];
        var matches = [];

        for (var i = 0; i < voices.length; i++) {
          var v = voices[i];
          if (!v || !v.lang) continue;
          var vLang = String(v.lang).toLowerCase().replace('_', '-');
          if (code.length === 2) {
            if (vLang === code || vLang.indexOf(code + '-') === 0) {
              matches.push(v);
            }
          } else if (vLang === code || vLang.indexOf(code) === 0) {
            matches.push(v);
          }
        }

        if (matches.length > 0) {
          for (var j = 0; j < matches.length; j++) {
            if (matches[j].localService) return matches[j];
          }
          return matches[0];
        }
      }

      return null;
    },

    stripHtml: function (html) {
      if (html == null) return '';
      var str = String(html);
      if (str.indexOf('<') === -1 && str.indexOf('&') === -1) {
        return str.replace(/\s+/g, ' ').trim();
      }

      // Insert spaces around block boundaries so adjacent elements do not merge
      var spaced = str
        .replace(/<\s*br\s*\/?>/gi, ' ')
        .replace(/<\/\s*(p|div|li|h[1-6]|tr|blockquote|section|article)\s*>/gi, ' ');

      // Safe inert parsing via DOMParser (no script execution, no innerHTML)
      if (typeof global.DOMParser === 'function') {
        try {
          var parser = new global.DOMParser();
          var doc = parser.parseFromString(spaced, 'text/html');
          var text = doc && doc.body ? doc.body.textContent || '' : '';
          return text.replace(/\s+/g, ' ').trim();
        } catch (_) {
          // Fall through to regex fallback
        }
      }

      return decodeHtmlEntities(spaced.replace(/<[^>]*>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
    },

    _clearTimers: function () {
      if (this._startWatchdogTimer !== null) {
        clearTimeout(this._startWatchdogTimer);
        this._startWatchdogTimer = null;
      }
      if (this._endWatchdogTimer !== null) {
        clearTimeout(this._endWatchdogTimer);
        this._endWatchdogTimer = null;
      }
      if (this._keepAliveTimer !== null) {
        clearInterval(this._keepAliveTimer);
        this._keepAliveTimer = null;
      }
      if (this._speakDelayTimer !== null) {
        clearTimeout(this._speakDelayTimer);
        this._speakDelayTimer = null;
      }
    },

    _stopAudioElement: function () {
      var audio = this._audioEl || this.currentAudio;
      this.currentAudio = null;
      if (!audio) return;
      try {
        audio.onplaying = null;
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        audio.onstalled = null;
        audio.pause();
        try {
          audio.currentTime = 0;
        } catch (_) {
          // Ignore seek errors on unloaded media
        }
        // Preserve persistent _audioEl instance for iOS Safari unlock continuity
        if (audio.hasAttribute && audio.hasAttribute('src')) {
          audio.removeAttribute('src');
          if (typeof audio.load === 'function') {
            audio.load();
          }
        }
      } catch (_) {
        // Ignore teardown errors
      }
    },

    _stopNativeSpeech: function () {
      if (this.currentUtterance) {
        try {
          this.currentUtterance.onstart = null;
          this.currentUtterance.onend = null;
          this.currentUtterance.onerror = null;
        } catch (_) {
          // Ignore
        }
        this.currentUtterance = null;
      }
      if (hasNativeSpeech()) {
        try {
          var synth = global.speechSynthesis;
          if (synth.speaking || synth.pending) {
            synth.cancel();
          }
        } catch (_) {
          // Ignore
        }
      }
    },

    _stopAndroidTTS: function () {
      this._androidTTSCallbacks = null;
      try {
        if (typeof global !== 'undefined' && global.AndroidTTS && typeof global.AndroidTTS.stop === 'function') {
          global.AndroidTTS.stop();
        }
      } catch (_) {}
    },

    _onAndroidTTSDone: function (uttId) {
      var cb = this._androidTTSCallbacks;
      if (!cb || cb.uttId !== uttId || cb.token !== this.playbackToken) return;
      this._androidTTSCallbacks = null;
      this._clearTimers();
      if (typeof cb.onDone === 'function') cb.onDone();
    },

    _onAndroidTTSError: function (uttId) {
      var cb = this._androidTTSCallbacks;
      if (!cb || cb.uttId !== uttId || cb.token !== this.playbackToken) return;
      this._androidTTSCallbacks = null;
      this._clearTimers();
      if (typeof cb.onFail === 'function') cb.onFail();
    },

    _speakAndroidNative: function (text, lang, slow, token, onDone, onFail) {
      var self = this;
      var uttId = 'lanork_' + token + '_' + Date.now();
      var rate = slow ? SLOW_RATE : NORMAL_RATE;
      self._androidTTSCallbacks = {
        uttId: uttId,
        token: token,
        onDone: onDone,
        onFail: onFail
      };
      var ok = false;
      try {
        ok = Boolean(global.AndroidTTS.speak(text, normalizeLang(lang), rate, uttId));
      } catch (_) {
        ok = false;
      }
      if (!ok) {
        self._androidTTSCallbacks = null;
        if (typeof onFail === 'function') onFail();
        return;
      }
      self._endWatchdogTimer = setTimeout(function () {
        if (token !== self.playbackToken) return;
        if (self._androidTTSCallbacks && self._androidTTSCallbacks.uttId === uttId) {
          self._androidTTSCallbacks = null;
          if (typeof onDone === 'function') onDone();
        }
      }, computeEndWatchdogMs(text, slow));
    },

    _stopEnginesOnly: function () {
      this.playbackToken += 1;
      this._clearTimers();
      this._stopAudioElement();
      this._stopNativeSpeech();
      this._stopAndroidTTS();
      this.isPlaying = false;
    },

    stop: function () {
      this._stopEnginesOnly();
      var prevOnState = this.activeOnState;
      var prevSeqFinish = this._activeSequenceFinish;
      this.activeKeyTag = null;
      this.activeOnState = null;
      this._activeSequenceFinish = null;

      if (typeof prevOnState === 'function') {
        try {
          prevOnState('idle');
        } catch (_) {
          // Ignore callback errors
        }
      }

      if (typeof prevSeqFinish === 'function') {
        try {
          prevSeqFinish();
        } catch (_) {
          // Ignore callback errors
        }
      }
    },

    _notifyTotalFailure: function () {
      if (typeof this._onToast === 'function') {
        try {
          this._onToast('Ses oynatılamadı. İnternet bağlantınızı veya cihaz ses ayarlarını kontrol edin.');
        } catch (_) {
          // Ignore toast errors
        }
      }
    },

    _speakSingle: function (plainText, lang, slow, token, onDone, onFail) {
      var self = this;
      var text = String(plainText || '').replace(/\s+/g, ' ').trim();
      if (!text) {
        if (token === self.playbackToken && typeof onDone === 'function') onDone();
        return;
      }

      var nativeAvailable = hasNativeSpeech();
      var offline = isOffline();

      // Engine 0 (APK Native): Android TextToSpeech bridge (works 100% offline & online in APK)
      if (hasAndroidTTS()) {
        self._speakAndroidNative(text, lang, slow, token, onDone, function () {
          if (token !== self.playbackToken) return;
          if (!offline) {
            self._speakCloud(text, lang, slow, token, false, onDone, function () {
              if (token !== self.playbackToken) return;
              self._notifyTotalFailure();
              if (typeof onFail === 'function') onFail();
            });
          } else {
            self._notifyTotalFailure();
            if (typeof onFail === 'function') onFail();
          }
        });
        return;
      }

      // Offline: never attempt Cloud TTS, go straight to native voice
      if (offline) {
        if (nativeAvailable) {
          self._speakNative(text, lang, slow, token, false, onDone, function () {
            if (token !== self.playbackToken) return;
            self._notifyTotalFailure();
            if (typeof onFail === 'function') onFail();
          });
        } else {
          self._notifyTotalFailure();
          if (typeof onFail === 'function') onFail();
        }
        return;
      }

      // On Android WebView, or when no native voice exists for the requested language (e.g. German on Windows), prefer Cloud TTS
      if (self.preferCloud || isAndroid() || !nativeAvailable || !hasNativeVoiceForLang(lang)) {
        self._speakCloud(
          text,
          lang,
          slow,
          token,
          false,
          onDone,
          function () {
            if (nativeAvailable && token === self.playbackToken) {
              self._speakNative(text, lang, slow, token, false, onDone, function () {
                if (token !== self.playbackToken) return;
                self._notifyTotalFailure();
                if (typeof onFail === 'function') onFail();
              });
              return;
            }
            if (token !== self.playbackToken) return;
            self._notifyTotalFailure();
            if (typeof onFail === 'function') onFail();
          }
        );
        return;
      }

      // Engine 1: Native Web Speech API with automatic fallback to Engine 2 (Cloud)
      self._speakNative(text, lang, slow, token, true, onDone, function () {
        if (token !== self.playbackToken) return;
        self._notifyTotalFailure();
        if (typeof onFail === 'function') onFail();
      });
    },

    _speakNative: function (text, lang, slow, token, allowCloudFallback, onDone, onFail) {
      var self = this;
      var synth = global.speechSynthesis;
      var settled = false;
      var started = false;
      var androidDevice = isAndroid();

      function armEndWatchdog(extraMs) {
        if (self._endWatchdogTimer !== null) {
          clearTimeout(self._endWatchdogTimer);
          self._endWatchdogTimer = null;
        }
        var durationMs = computeEndWatchdogMs(text, slow) + (extraMs || 0);
        self._endWatchdogTimer = setTimeout(function () {
          if (settled || token !== self.playbackToken) return;
          settled = true;
          self._clearTimers();
          self._stopNativeSpeech();
          if (typeof onDone === 'function') onDone();
        }, durationMs);
      }

      function fallbackToCloud() {
        if (settled || token !== self.playbackToken) return;
        settled = true;
        self._clearTimers();
        self._stopNativeSpeech();

        if (!allowCloudFallback || isOffline()) {
          if (typeof onFail === 'function') onFail();
          return;
        }

        self._speakCloud(text, lang, slow, token, true, onDone, onFail);
      }

      var utt;
      try {
        utt = new global.SpeechSynthesisUtterance(text);
      } catch (_) {
        fallbackToCloud();
        return;
      }

      var matchedVoice = self._pickVoice(lang);
      if (matchedVoice) {
        utt.voice = matchedVoice;
        utt.lang = matchedVoice.lang || defaultLocaleForLang(lang);
      } else {
        utt.lang = defaultLocaleForLang(lang);
      }
      utt.rate = slow ? SLOW_RATE : NORMAL_RATE;

      // Hold reference to prevent Chromium garbage collection mid-utterance
      self.currentUtterance = utt;

      utt.onstart = function () {
        if (settled || token !== self.playbackToken) return;
        started = true;
        if (self._startWatchdogTimer !== null) {
          clearTimeout(self._startWatchdogTimer);
          self._startWatchdogTimer = null;
        }

        // Dynamic end watchdog in case onend never fires
        armEndWatchdog(0);

        // Gentle 9s keep-alive for desktop Chromium only (disabled on Android where pause/resume freezes audio)
        if (!androidDevice && text.length > 100 && self._keepAliveTimer === null) {
          self._keepAliveTimer = setInterval(function () {
            if (token !== self.playbackToken || settled) {
              self._clearTimers();
              return;
            }
            try {
              if (synth.speaking && !synth.paused) {
                synth.pause();
                synth.resume();
              }
            } catch (_) {
              // Ignore keep-alive errors
            }
          }, KEEP_ALIVE_INTERVAL_MS);
        }
      };

      utt.onend = function () {
        if (settled || token !== self.playbackToken) return;
        settled = true;
        self._clearTimers();
        self.currentUtterance = null;
        if (typeof onDone === 'function') onDone();
      };

      utt.onerror = function (event) {
        if (settled || token !== self.playbackToken) return;
        var errCode = event && event.error ? String(event.error).toLowerCase() : '';
        if (errCode === 'canceled' || errCode === 'interrupted') {
          settled = true;
          self._clearTimers();
          self.currentUtterance = null;
          return;
        }
        fallbackToCloud();
      };

      function dispatchSpeak() {
        if (settled || token !== self.playbackToken) return;
        try {
          self._startWatchdogTimer = setTimeout(function () {
            if (!started && !settled && token === self.playbackToken) {
              fallbackToCloud();
            }
          }, NATIVE_START_TIMEOUT_MS);

          // Safety net even if onstart is skipped by some mobile WebViews
          armEndWatchdog(NATIVE_START_TIMEOUT_MS);

          synth.speak(utt);
        } catch (_) {
          fallbackToCloud();
        }
      }

      var isBusy = false;
      try {
        isBusy = Boolean(synth.speaking || synth.pending);
      } catch (_) {
        isBusy = false;
      }

      if (isBusy) {
        try {
          synth.cancel();
        } catch (_) {
          // Ignore cancel error
        }
        self._speakDelayTimer = setTimeout(function () {
          self._speakDelayTimer = null;
          dispatchSpeak();
        }, SPEAK_CANCEL_DELAY_MS);
      } else {
        // Call SYNCHRONOUSLY inside user gesture for mobile Safari/Chrome
        dispatchSpeak();
      }
    },

    _speakCloud: function (text, lang, slow, token, fromNativeFallback, onDone, onFail, loadTimeoutMs) {
      var self = this;
      if (isOffline()) {
        if (token === self.playbackToken && typeof onFail === 'function') onFail();
        return;
      }

      var chunks = splitTextIntoChunks(text, CLOUD_ENCODED_MAX_LEN);
      if (chunks.length === 0) {
        if (token === self.playbackToken && typeof onDone === 'function') onDone();
        return;
      }

      var audio = self._ensureAudioEl();
      if (!audio) {
        if (token === self.playbackToken && typeof onFail === 'function') onFail();
        return;
      }

      var rate = slow ? SLOW_RATE : NORMAL_RATE;
      var index = 0;

      function clearChunkWatchdog() {
        if (self._endWatchdogTimer !== null) {
          clearTimeout(self._endWatchdogTimer);
          self._endWatchdogTimer = null;
        }
      }

      function playNextChunk() {
        if (token !== self.playbackToken) return;
        clearChunkWatchdog();

        if (index >= chunks.length) {
          self.currentAudio = null;
          if (typeof onDone === 'function') onDone();
          return;
        }

        if (isOffline()) {
          self._stopAudioElement();
          if (typeof onFail === 'function') onFail();
          return;
        }

        var chunk = chunks[index];
        index += 1;
        var triedAlt = false;
        var url = buildCloudUrl(chunk, lang, false);
        var chunkSettled = false;
        var chunkStarted = false;

        function armChunkWatchdog(ms) {
          clearChunkWatchdog();
          self._endWatchdogTimer = setTimeout(function () {
            if (token !== self.playbackToken || chunkSettled) return;
            chunkSettled = true;
            self._stopAudioElement();
            if (chunkStarted) {
              // Playback started but onended never fired; continue cleanly
              playNextChunk();
            } else if (typeof onFail === 'function') {
              onFail();
            }
          }, ms);
        }

        // Reuse the single persistent HTMLAudioElement
        self.currentAudio = audio;
        try {
          audio.onplaying = null;
          audio.onended = null;
          audio.onerror = null;
          audio.onloadedmetadata = null;
          audio.onstalled = null;
          audio.pause();
          audio.muted = false;
          audio.volume = 1;
          audio.preload = 'auto';
          try { audio.referrerPolicy = 'no-referrer'; } catch (_) {}
          try { audio.setAttribute('referrerpolicy', 'no-referrer'); } catch (_) {}
          audio.src = url;
          audio.playbackRate = rate;
        } catch (_) {
          // Ignore pre-play property errors
        }

        var customLoadTimeout =
          typeof loadTimeoutMs === 'number' && isFinite(loadTimeoutMs) && loadTimeoutMs > 0
            ? loadTimeoutMs
            : null;
        armChunkWatchdog(
          customLoadTimeout !== null
            ? customLoadTimeout
            : Math.max(CLOUD_LOAD_TIMEOUT_MS, computeEndWatchdogMs(chunk, slow))
        );

        audio.onloadedmetadata = function () {
          if (token !== self.playbackToken || chunkSettled) return;
          try {
            audio.playbackRate = rate;
            if ((customLoadTimeout === null || chunkStarted) && isFinite(audio.duration) && audio.duration > 0) {
              var expectedMs = Math.ceil((audio.duration / rate) * 1000) + 4500;
              armChunkWatchdog(Math.max(WATCHDOG_MIN_MS, Math.min(WATCHDOG_MAX_MS, expectedMs)));
            }
          } catch (_) {
            // Ignore
          }
        };

        audio.onplaying = function () {
          if (token !== self.playbackToken || chunkSettled) return;
          chunkStarted = true;
          self._audioUnlocked = true;
          try {
            audio.playbackRate = rate;
            if (isFinite(audio.duration) && audio.duration > 0) {
              var expectedMs = Math.ceil((audio.duration / rate) * 1000) + 4000;
              armChunkWatchdog(Math.max(WATCHDOG_MIN_MS, Math.min(WATCHDOG_MAX_MS, expectedMs)));
            } else {
              armChunkWatchdog(computeEndWatchdogMs(chunk, slow));
            }
          } catch (_) {
            armChunkWatchdog(computeEndWatchdogMs(chunk, slow));
          }
          if (fromNativeFallback) {
            self.preferCloud = true;
          }
        };

        audio.onended = function () {
          if (token !== self.playbackToken || chunkSettled) return;
          chunkSettled = true;
          clearChunkWatchdog();
          audio.onplaying = null;
          audio.onended = null;
          audio.onerror = null;
          audio.onloadedmetadata = null;
          playNextChunk();
        };

        audio.onerror = function () {
          if (token !== self.playbackToken || chunkSettled) return;
          if (!triedAlt) {
            triedAlt = true;
            try {
              audio.src = buildCloudUrl(chunk, lang, true);
              audio.playbackRate = rate;
              var retryP = audio.play();
              if (retryP && typeof retryP.catch === 'function') {
                retryP.catch(function () {});
              }
              return;
            } catch (_) {
              // Fall through to fail
            }
          }
          chunkSettled = true;
          clearChunkWatchdog();
          self._stopAudioElement();
          if (typeof onFail === 'function') onFail();
        };

        try {
          var playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(function () {
                if (token !== self.playbackToken || chunkSettled) return;
                self._audioUnlocked = true;
                if (fromNativeFallback) {
                  self.preferCloud = true;
                }
              })
              .catch(function () {
                if (token !== self.playbackToken || chunkSettled) return;
                chunkSettled = true;
                clearChunkWatchdog();
                self._stopAudioElement();
                if (typeof onFail === 'function') onFail();
              });
          }
        } catch (_) {
          if (token === self.playbackToken && !chunkSettled) {
            chunkSettled = true;
            clearChunkWatchdog();
            self._stopAudioElement();
            if (typeof onFail === 'function') onFail();
          }
        }
      }

      playNextChunk();
    },

    speakText: function (htmlOrPlain, lang, slow, keyTag, onState) {
      var self = this;

      // Toggle off if the same keyTag is already playing
      if (self.isPlaying && keyTag != null && self.activeKeyTag === keyTag) {
        self.stop();
        return;
      }

      // Stop any previous playback and notify its state callback
      self.stop();

      var plain = self.stripHtml(htmlOrPlain);
      if (!plain) {
        if (typeof onState === 'function') {
          try {
            onState('idle');
          } catch (_) {
            // Ignore
          }
        }
        return;
      }

      var token = self.playbackToken;
      self.isPlaying = true;
      self.activeKeyTag = keyTag != null ? keyTag : null;
      self.activeOnState = typeof onState === 'function' ? onState : null;

      if (self.activeOnState) {
        try {
          self.activeOnState('playing');
        } catch (_) {
          // Ignore
        }
      }

      function finish() {
        if (token !== self.playbackToken) return;
        self.isPlaying = false;
        var cb = self.activeOnState;
        self.activeKeyTag = null;
        self.activeOnState = null;
        if (typeof cb === 'function') {
          try {
            cb('idle');
          } catch (_) {
            // Ignore
          }
        }
      }

      self._speakSingle(plain, lang, Boolean(slow), token, finish, finish);
    },

    speakWord: function (word, lang, slow) {
      var self = this;
      var plain = self.stripHtml(word);
      if (!plain) return;

      // Stop any ongoing sentence/sequence playback cleanly and reset its UI state to idle
      self.stop();

      var token = self.playbackToken;
      self.isPlaying = true;
      var isSlow = Boolean(slow);

      function done() {
        if (token !== self.playbackToken) return;
        self.isPlaying = false;
      }

      function failTotal() {
        if (token !== self.playbackToken) return;
        self.isPlaying = false;
        self._notifyTotalFailure();
      }

      if (hasAndroidTTS()) {
        self._speakSingle(plain, lang, isSlow, token, done, failTotal);
        return;
      }

      if (plain.length <= SHORT_WORD_MAX_LEN) {
        var nativeAvailable = hasNativeSpeech();
        var offline = isOffline();

        if (offline) {
          if (nativeAvailable) {
            self._speakNative(plain, lang, isSlow, token, false, done, failTotal);
          } else {
            failTotal();
          }
          return;
        }

        // Fast path for short words: if HTMLAudioElement is unlocked, try Cloud TTS with 1.8s timeout,
        // falling back immediately to local speechSynthesis on timeout or error.
        if (self._audioUnlocked && self._ensureAudioEl()) {
          self._speakCloud(
            plain,
            lang,
            isSlow,
            token,
            false,
            done,
            function () {
              if (token !== self.playbackToken) return;
              if (nativeAvailable) {
                self._speakNative(plain, lang, isSlow, token, false, done, failTotal);
              } else {
                failTotal();
              }
            },
            CLOUD_WORD_LOAD_TIMEOUT_MS
          );
          return;
        }

        if (nativeAvailable && hasNativeVoiceForLang(lang)) {
          self._speakNative(plain, lang, isSlow, token, true, done, failTotal);
          return;
        }
      }

      self._speakSingle(plain, lang, isSlow, token, done, done);
    },

    speakSequence: function (items, lang, slow, onItem, onFinish) {
      var self = this;
      self.stop();

      var list = Array.isArray(items) ? items : [];
      if (list.length === 0) {
        if (typeof onFinish === 'function') {
          try {
            onFinish();
          } catch (_) {
            // Ignore
          }
        }
        return;
      }

      var token = self.playbackToken;
      self.isPlaying = true;
      self._activeSequenceFinish = typeof onFinish === 'function' ? onFinish : null;
      var idx = 0;

      function completeSequence() {
        if (token !== self.playbackToken) return;
        self.isPlaying = false;
        var finishCb = self._activeSequenceFinish;
        self._activeSequenceFinish = null;
        if (typeof finishCb === 'function') {
          try {
            finishCb();
          } catch (_) {
            // Ignore
          }
        }
      }

      function runNext() {
        if (token !== self.playbackToken) return;

        while (idx < list.length) {
          var item = list[idx];
          var currentIndex = idx;
          idx += 1;

          var text = item ? self.stripHtml(item.html != null ? item.html : item.text) : '';
          if (!text) continue;

          if (typeof onItem === 'function') {
            try {
              onItem(item.id, currentIndex, item);
            } catch (_) {
              // Ignore callback errors
            }
          }

          self._speakSingle(
            text,
            lang,
            Boolean(slow),
            token,
            function () {
              if (token !== self.playbackToken) return;
              runNext();
            },
            function () {
              if (token !== self.playbackToken) return;
              completeSequence();
            }
          );
          return;
        }

        completeSequence();
      }

      runNext();
    }
  };

  global.LanorkAudio = LanorkAudio;
})(typeof window !== 'undefined' ? window : globalThis);
