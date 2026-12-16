/**
 * Lanork Demo Songs & Web Audio Lo-Fi / Acoustic Synth Engine
 * 100% royalty-free original English learning songs (A1, A2, B1) with
 * millisecond word-level timestamps and offline-ready Web Audio API playback.
 */
(function (global) {
  'use strict';

  /**
   * Generates contiguous, non-overlapping word-level timestamps inside [startMs, endMs]
   * weighted by spoken length so highlighting feels natural and fluid.
   */
  function buildTimedWords(text, startMs, endMs) {
    var tokens = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];

    var totalDuration = Math.max(tokens.length * 80, endMs - startMs);
    var weights = tokens.map(function (tok) {
      var clean = tok.replace(/[^a-zA-Z0-9']/g, '');
      var len = Math.max(1, clean.length);
      var vowelGroups = (clean.toLowerCase().match(/[aeiouy]+/g) || []).length;
      var syllables = Math.max(1, vowelGroups);
      var punctPause = /[,.;:!?]$/.test(tok) ? 1.15 : 0;
      return 1.2 + syllables * 1.15 + len * 0.32 + punctPause;
    });

    var weightSum = weights.reduce(function (acc, w) {
      return acc + w;
    }, 0);

    var words = [];
    var cursor = startMs;

    for (var i = 0; i < tokens.length; i++) {
      var isLast = i === tokens.length - 1;
      var remaining = tokens.length - 1 - i;
      var rawEnd = isLast
        ? endMs
        : Math.round(cursor + (weights[i] / weightSum) * totalDuration);

      var minEnd = cursor + 60;
      var maxEnd = endMs - remaining * 60;
      var wordEnd = isLast ? endMs : Math.max(minEnd, Math.min(maxEnd, rawEnd));

      words.push({
        text: tokens[i],
        startMs: cursor,
        endMs: wordEnd
      });
      cursor = wordEnd;
    }

    return words;
  }

  function createLine(startMs, endMs, text, tr) {
    return {
      startMs: startMs,
      endMs: endMs,
      text: text,
      tr: tr,
      words: buildTimedWords(text, startMs, endMs)
    };
  }

  /**
   * 3 Original Royalty-Free English Learning Songs (A1, A2, B1)
   */
  var LANORK_DEMO_SONGS = [
    {
      id: 'demo_morning_coffee',
      title: 'Morning Coffee Walk',
      artist: 'Lanork Studio',
      level: 'A1',
      sourceType: 'demo',
      bpm: 96,
      durationSec: 32,
      chords: [
        [261.63, 329.63, 392.00], // C major
        [220.00, 261.63, 329.63], // A minor
        [174.61, 220.00, 261.63], // F major
        [196.00, 246.94, 293.66]  // G major
      ],
      keyWords: ['wake', 'warm', 'sunlight', 'coffee', 'street', 'smile', 'ready'],
      lines: [
        createLine(500, 4100, 'I wake up early to the morning sun', 'Sabah güneşine erken uyanıyorum'),
        createLine(4400, 8000, 'I make a warm cup before the day begins', 'Gün başlamadan sıcak bir fincan hazırlıyorum'),
        createLine(8300, 11900, 'Golden sunlight shines across my quiet room', 'Altın gün ışığı sakin odama vuruyor'),
        createLine(12200, 15800, 'I smell fresh coffee on the kitchen table', 'Mutfak masasında taze kahve kokusu alıyorum'),
        createLine(16100, 19700, 'I put my shoes on and walk down the street', 'Ayakkabılarımı giyip sokakta yürüyorum'),
        createLine(20000, 23600, 'Friendly neighbors wave and share a bright smile', 'Güler yüzlü komşular el sallayıp içten bir gülümseme paylaşıyor'),
        createLine(23900, 27500, 'The cool morning air feels fresh and calm', 'Serin sabah havası ferah ve sakin hissettiriyor'),
        createLine(27800, 31500, 'I take a deep breath and feel ready today', 'Derin bir nefes alıp bugün için hazır hissediyorum')
      ]
    },
    {
      id: 'demo_city_rain',
      title: 'Lights in the City Rain',
      artist: 'Lanork Studio',
      level: 'A2',
      sourceType: 'demo',
      bpm: 104,
      durationSec: 36,
      chords: [
        [174.61, 220.00, 261.63, 329.63], // Fmaj7
        [164.81, 196.00, 246.94, 293.66], // Em7
        [146.83, 174.61, 220.00, 261.63], // Dm7
        [130.81, 164.81, 196.00, 246.94]  // Cmaj7
      ],
      keyWords: ['rained', 'train', 'window', 'streetlights', 'umbrella', 'remember', 'quiet'],
      lines: [
        createLine(500, 4600, 'It rained softly after we left the station', 'İstasyondan ayrıldıktan sonra hafifçe yağmur yağdı'),
        createLine(4900, 9000, 'I caught the evening train back toward home', 'Eve dönmek için akşam trenine yetiştim'),
        createLine(9300, 13400, 'Silver raindrops slid down the foggy window', 'Gümüş yağmur damlaları buğulu camdan aşağı süzüldü'),
        createLine(13700, 17800, 'Yellow streetlights glowed on the wet pavement', 'Sarı sokak lambaları ıslak kaldırımda parladı'),
        createLine(18100, 22200, 'I opened my blue umbrella near the corner', 'Köşenin yakınında mavi şemsiyemi açtım'),
        createLine(22500, 26600, 'I still remember the song playing inside the cafe', 'Kafenin içinde çalan şarkıyı hâlâ hatırlıyorum'),
        createLine(26900, 31000, 'Now the busy avenue feels quiet and peaceful', 'Şimdi kalabalık cadde sessiz ve huzurlu geliyor'),
        createLine(31300, 35500, 'Every gentle storm brings a clearer tomorrow', 'Her nazik fırtına daha berrak bir yarın getirir')
      ]
    },
    {
      id: 'demo_chase_horizon',
      title: 'Chasing the Horizon',
      artist: 'Lanork Studio',
      level: 'B1',
      sourceType: 'demo',
      bpm: 112,
      durationSec: 40,
      chords: [
        [196.00, 246.94, 293.66], // G major
        [146.83, 185.00, 220.00], // D major
        [164.81, 196.00, 246.94], // E minor
        [130.81, 164.81, 196.00]  // C major
      ],
      keyWords: ['horizon', 'hold', 'break', 'find', 'keep', 'through', 'courage', 'forward'],
      lines: [
        createLine(500, 5100, 'We watch the bright horizon from the open road', 'Açık yoldan parlak ufuk çizgisini izliyoruz'),
        createLine(5400, 10000, 'When doubts grow heavy we still hold on tight', 'Şüpheler ağırlaştığında bile sımsıkı tutunuyoruz'),
        createLine(10300, 14900, 'Every small step helps us break through the fear', 'Her küçük adım korkuyu aşmamıza yardım ediyor'),
        createLine(15200, 19800, 'We travel far to find out who we can become', 'Kime dönüşebileceğimizi keşfetmek için uzağa gidiyoruz'),
        createLine(20100, 24700, 'Even when the wind turns cold we keep going', 'Rüzgâr soğuğa dönse bile ilerlemeye devam ediyoruz'),
        createLine(25000, 29600, 'With steady courage we learn from every mistake', 'Sarsılmaz cesaretle her hatadan ders çıkarıyoruz'),
        createLine(29900, 34500, 'A brand new chapter opens as we move forward', 'İleri doğru yürüdükçe yepyeni bir sayfa açılıyor'),
        createLine(34800, 39500, 'Our voices rise together toward the distant light', 'Seslerimiz uzaktaki ışığa doğru birlikte yükseliyor')
      ]
    }
  ];

  /**
   * Pure Web Audio API Lo-Fi / Acoustic Synth + Synchronized Line Vocals
   */
  var LanorkDemoSynth = (function () {
    var audioCtx = null;
    var masterGain = null;
    var masterFilter = null;
    var noiseBuffer = null;

    var currentSong = null;
    var playing = false;
    var playbackRate = 1.0;
    var vocalsEnabled = true;

    // Position tracking in song seconds
    var basePositionSec = 0;
    var playStartPerfMs = 0;

    // Scheduler state
    var schedulerTimer = null;
    var nextStepIndex = 0;
    var lastSpokenLineIndex = -1;
    var endedCallback = null;

    function clamp(val, min, max) {
      return Math.max(min, Math.min(max, val));
    }

    function ensureAudioContext() {
      var AudioContextCtor = global.AudioContext || global.webkitAudioContext;
      if (!AudioContextCtor) return null;

      if (!audioCtx) {
        audioCtx = new AudioContextCtor();

        masterFilter = audioCtx.createBiquadFilter();
        masterFilter.type = 'lowpass';
        masterFilter.frequency.value = 1800;
        masterFilter.Q.value = 0.6;

        masterGain = audioCtx.createGain();
        masterGain.gain.value = 0.24;

        masterFilter.connect(masterGain);
        masterGain.connect(audioCtx.destination);
      }

      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(function () {});
      }

      return audioCtx;
    }

    function getNoiseBuffer(ctx) {
      if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
        return noiseBuffer;
      }
      var length = Math.floor(ctx.sampleRate * 0.08);
      var buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < length; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (length * 0.35));
      }
      noiseBuffer = buffer;
      return noiseBuffer;
    }

    /**
     * Warm lo-fi electric piano chord (sine + soft triangle through lowpass + ADSR)
     */
    function triggerChord(ctx, chordFreqs, startTime, durationSec) {
      if (!chordFreqs || !chordFreqs.length || !masterFilter) return;

      var chordBus = ctx.createGain();
      var chordFilter = ctx.createBiquadFilter();
      chordFilter.type = 'lowpass';
      chordFilter.frequency.setValueAtTime(1150, startTime);
      chordFilter.frequency.exponentialRampToValueAtTime(680, startTime + Math.max(0.2, durationSec));
      chordFilter.Q.value = 0.7;

      // Soft ADSR envelope
      var attack = 0.045;
      var decay = Math.min(0.45, durationSec * 0.3);
      var release = 0.28;
      var peakGain = 0.32 / Math.sqrt(chordFreqs.length);
      var sustainGain = peakGain * 0.48;

      chordBus.gain.setValueAtTime(0.0001, startTime);
      chordBus.gain.linearRampToValueAtTime(peakGain, startTime + attack);
      chordBus.gain.exponentialRampToValueAtTime(Math.max(0.001, sustainGain), startTime + attack + decay);
      chordBus.gain.setValueAtTime(Math.max(0.001, sustainGain), startTime + Math.max(attack + decay, durationSec - release));
      chordBus.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.05);

      chordBus.connect(chordFilter);
      chordFilter.connect(masterFilter);

      var stopAt = startTime + durationSec + 0.08;

      for (var i = 0; i < chordFreqs.length; i++) {
        var freq = chordFreqs[i];

        // Warm fundamental sine
        var oscSine = ctx.createOscillator();
        oscSine.type = 'sine';
        oscSine.frequency.setValueAtTime(freq, startTime);

        var sineGain = ctx.createGain();
        sineGain.gain.value = 0.78;
        oscSine.connect(sineGain);
        sineGain.connect(chordBus);

        oscSine.start(startTime);
        oscSine.stop(stopAt);

        // Subtle warm triangle body (slightly detuned for gentle Rhodes chorus)
        var oscTri = ctx.createOscillator();
        oscTri.type = 'triangle';
        oscTri.frequency.setValueAtTime(freq, startTime);
        oscTri.detune.setValueAtTime(i % 2 === 0 ? 3.5 : -3.5, startTime);

        var triGain = ctx.createGain();
        triGain.gain.value = 0.22;
        oscTri.connect(triGain);
        triGain.connect(chordBus);

        oscTri.start(startTime);
        oscTri.stop(stopAt);
      }

      // Soft root bass note (one octave down, pure sine)
      var rootFreq = chordFreqs[0] * 0.5;
      if (rootFreq >= 55) {
        var bassOsc = ctx.createOscillator();
        var bassGain = ctx.createGain();
        bassOsc.type = 'sine';
        bassOsc.frequency.setValueAtTime(rootFreq, startTime);

        bassGain.gain.setValueAtTime(0.0001, startTime);
        bassGain.gain.linearRampToValueAtTime(0.22, startTime + 0.05);
        bassGain.gain.exponentialRampToValueAtTime(0.09, startTime + Math.min(0.6, durationSec * 0.5));
        bassGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec + 0.04);

        bassOsc.connect(bassGain);
        bassGain.connect(masterFilter);
        bassOsc.start(startTime);
        bassOsc.stop(stopAt);
      }
    }

    /**
     * Gentle acoustic / lo-fi plucked bell accent on off-beats
     */
    function triggerSoftPluck(ctx, freq, startTime) {
      if (!freq || !masterFilter) return;

      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * 2, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.055, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.32);

      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(startTime);
      osc.stop(startTime + 0.35);
    }

    /**
     * Soft warm kick drum (sine pitch drop)
     */
    function triggerSoftKick(ctx, startTime) {
      if (!masterFilter) return;

      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, startTime);
      osc.frequency.exponentialRampToValueAtTime(44, startTime + 0.13);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.26, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.18);

      osc.connect(gain);
      gain.connect(masterFilter);
      osc.start(startTime);
      osc.stop(startTime + 0.2);
    }

    /**
     * Soft brushed shaker / lo-fi hat tick (filtered short noise)
     */
    function triggerSoftBrush(ctx, startTime, accent) {
      if (!masterGain) return;

      var src = ctx.createBufferSource();
      src.buffer = getNoiseBuffer(ctx);

      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = accent ? 2400 : 3200;
      filter.Q.value = 1.4;

      var gain = ctx.createGain();
      var level = accent ? 0.065 : 0.032;
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(level, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.065);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start(startTime);
      src.stop(startTime + 0.075);
    }

    /**
     * Optional synchronized English vocal line reading
     */
    function stopVocalsNow() {
      try {
        if (global.LanorkAudio) {
          if (typeof global.LanorkAudio.stop === 'function') {
            global.LanorkAudio.stop();
          } else if (typeof global.LanorkAudio.cancel === 'function') {
            global.LanorkAudio.cancel();
          }
        }
      } catch (e) {}

      try {
        if (global.speechSynthesis && typeof global.speechSynthesis.cancel === 'function') {
          global.speechSynthesis.cancel();
        }
      } catch (e) {}
    }

    function speakLine(line) {
      if (!vocalsEnabled || !line || !line.text) return;

      var vocalRate = clamp(playbackRate * 0.94, 0.65, 1.25);

      // Prefer window.LanorkAudio when present
      try {
        if (global.LanorkAudio) {
          if (typeof global.LanorkAudio.speak === 'function') {
            global.LanorkAudio.speak(line.text, { lang: 'en-US', rate: vocalRate });
            return;
          }
          if (typeof global.LanorkAudio.speakText === 'function') {
            global.LanorkAudio.speakText(line.text, 'en-US', vocalRate);
            return;
          }
          if (typeof global.LanorkAudio.playText === 'function') {
            global.LanorkAudio.playText(line.text, { lang: 'en-US', rate: vocalRate });
            return;
          }
        }
      } catch (e) {}

      // Fallback to native browser Web Speech API
      try {
        if (global.speechSynthesis && typeof global.SpeechSynthesisUtterance === 'function') {
          global.speechSynthesis.cancel();
          var utter = new global.SpeechSynthesisUtterance(line.text);
          utter.lang = 'en-US';
          utter.rate = vocalRate;
          utter.pitch = 1.0;
          utter.volume = 0.92;

          var voices = typeof global.speechSynthesis.getVoices === 'function'
            ? global.speechSynthesis.getVoices()
            : [];
          if (voices && voices.length) {
            var preferred = voices.find(function (v) {
              return /^en[-_](US|GB)/i.test(v.lang) && /natural|google|samantha|daniel|aria/i.test(v.name);
            }) || voices.find(function (v) {
              return /^en/i.test(v.lang);
            });
            if (preferred) utter.voice = preferred;
          }

          global.speechSynthesis.speak(utter);
        }
      } catch (e) {}
    }

    function getNowMs() {
      if (global.performance && typeof global.performance.now === 'function') {
        return global.performance.now();
      }
      return Date.now();
    }

    function getCurrentTimeSec() {
      if (!currentSong) return 0;
      var dur = Number(currentSong.durationSec) || 0;
      if (!playing) {
        return clamp(basePositionSec, 0, dur);
      }
      var elapsedRealSec = Math.max(0, (getNowMs() - playStartPerfMs) / 1000);
      return clamp(basePositionSec + elapsedRealSec * playbackRate, 0, dur);
    }

    function scheduleBeatStep(ctx, stepIdx, whenCtxTime, beatDurRealSec) {
      if (!currentSong) return;

      var chords = currentSong.chords && currentSong.chords.length
        ? currentSong.chords
        : [[261.63, 329.63, 392.00]];

      // 8 eighth-note steps per 4/4 bar
      var stepInBar = stepIdx % 8;
      var barIndex = Math.floor(stepIdx / 8);
      var chord = chords[barIndex % chords.length];
      var eighthDur = beatDurRealSec * 0.5;

      // Chord on downbeat of each bar
      if (stepInBar === 0) {
        triggerChord(ctx, chord, whenCtxTime, Math.max(0.5, beatDurRealSec * 3.85));
      }

      // Soft kick on beat 1 (step 0) and beat 3 (step 4)
      if (stepInBar === 0 || stepInBar === 4) {
        triggerSoftKick(ctx, whenCtxTime);
      }

      // Soft brushed rim/shaker on beats 2 & 4 (steps 2, 6) and light off-beat (step 7)
      if (stepInBar === 2 || stepInBar === 6) {
        triggerSoftBrush(ctx, whenCtxTime, true);
      } else if (stepInBar === 7) {
        triggerSoftBrush(ctx, whenCtxTime, false);
      }

      // Gentle melodic pluck accent on step 3 and step 5
      if (stepInBar === 3 && chord.length >= 2) {
        triggerSoftPluck(ctx, chord[1], whenCtxTime);
      } else if (stepInBar === 5 && chord.length >= 3) {
        triggerSoftPluck(ctx, chord[2], whenCtxTime);
      }

      return eighthDur;
    }

    function syncLineVocals(currentSongSec) {
      if (!currentSong || !Array.isArray(currentSong.lines)) return;
      var nowMs = currentSongSec * 1000;
      var lines = currentSong.lines;

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        if (nowMs >= line.startMs && nowMs < line.endMs) {
          if (i !== lastSpokenLineIndex) {
            lastSpokenLineIndex = i;
            speakLine(line);
          }
          break;
        }
      }
    }

    function clearScheduler() {
      if (schedulerTimer !== null) {
        clearInterval(schedulerTimer);
        schedulerTimer = null;
      }
    }

    function tickScheduler() {
      if (!playing || !currentSong) return;

      var dur = Number(currentSong.durationSec) || 0;
      var posSec = getCurrentTimeSec();

      if (dur > 0 && posSec >= dur) {
        playing = false;
        basePositionSec = dur;
        clearScheduler();
        stopVocalsNow();
        if (typeof endedCallback === 'function') {
          try {
            endedCallback(currentSong);
          } catch (e) {}
        }
        return;
      }

      // Sync vocal reading with current lyric line
      syncLineVocals(posSec);

      // Schedule upcoming eighth-note audio steps (~160ms lookahead)
      var ctx = ensureAudioContext();
      if (!ctx) return;

      var bpm = Number(currentSong.bpm) || 96;
      var eighthSongSec = 60 / bpm / 2;
      var lookaheadSongSec = 0.16 * playbackRate;
      var horizonSongSec = Math.min(dur, posSec + lookaheadSongSec);

      while (nextStepIndex * eighthSongSec <= horizonSongSec) {
        var stepSongSec = nextStepIndex * eighthSongSec;
        var deltaSongSec = stepSongSec - posSec;
        if (deltaSongSec >= -0.04) {
          var deltaRealSec = Math.max(0, deltaSongSec / playbackRate);
          var whenCtx = ctx.currentTime + deltaRealSec;
          var beatDurRealSec = (60 / bpm) / playbackRate;
          scheduleBeatStep(ctx, nextStepIndex, whenCtx, beatDurRealSec);
        }
        nextStepIndex++;
      }
    }

    function recalibrateStepPointer(songSec) {
      if (!currentSong) {
        nextStepIndex = 0;
        return;
      }
      var bpm = Number(currentSong.bpm) || 96;
      var eighthSongSec = 60 / bpm / 2;
      nextStepIndex = Math.max(0, Math.floor(songSec / eighthSongSec));
    }

    return {
      load: function (song) {
        clearScheduler();
        stopVocalsNow();
        playing = false;
        currentSong = song || null;
        basePositionSec = 0;
        lastSpokenLineIndex = -1;
        recalibrateStepPointer(0);
        return this;
      },

      play: function () {
        if (!currentSong) return false;
        var dur = Number(currentSong.durationSec) || 0;
        if (dur > 0 && basePositionSec >= dur - 0.05) {
          basePositionSec = 0;
          lastSpokenLineIndex = -1;
        }

        ensureAudioContext();
        playing = true;
        playStartPerfMs = getNowMs();
        recalibrateStepPointer(basePositionSec);

        clearScheduler();
        tickScheduler();
        schedulerTimer = setInterval(tickScheduler, 40);
        return true;
      },

      pause: function () {
        if (!playing) return;
        basePositionSec = getCurrentTimeSec();
        playing = false;
        clearScheduler();
        stopVocalsNow();
      },

      stop: function () {
        playing = false;
        basePositionSec = 0;
        lastSpokenLineIndex = -1;
        recalibrateStepPointer(0);
        clearScheduler();
        stopVocalsNow();
      },

      seek: function (sec) {
        if (!currentSong) return 0;
        var dur = Number(currentSong.durationSec) || 0;
        var target = clamp(Number(sec) || 0, 0, dur);

        basePositionSec = target;
        playStartPerfMs = getNowMs();
        lastSpokenLineIndex = -1;
        recalibrateStepPointer(target);
        stopVocalsNow();

        if (playing) {
          tickScheduler();
        }
        return target;
      },

      setRate: function (rate) {
        var nextRate = clamp(Number(rate) || 1.0, 0.5, 1.5);
        if (playing) {
          basePositionSec = getCurrentTimeSec();
          playStartPerfMs = getNowMs();
        }
        playbackRate = nextRate;
        return playbackRate;
      },

      setVocals: function (enabled) {
        vocalsEnabled = Boolean(enabled);
        if (!vocalsEnabled) {
          stopVocalsNow();
        }
        return vocalsEnabled;
      },

      getVocals: function () {
        return vocalsEnabled;
      },

      getCurrentTime: function () {
        return getCurrentTimeSec();
      },

      getDuration: function () {
        return currentSong ? (Number(currentSong.durationSec) || 0) : 0;
      },

      isPlaying: function () {
        return playing;
      },

      onEnded: function (cb) {
        endedCallback = typeof cb === 'function' ? cb : null;
      }
    };
  })();

  global.LANORK_DEMO_SONGS = LANORK_DEMO_SONGS;
  global.LanorkDemoSynth = LanorkDemoSynth;
})(typeof window !== 'undefined' ? window : globalThis);
