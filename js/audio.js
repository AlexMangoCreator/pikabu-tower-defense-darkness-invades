window.BastiCore = window.BastiCore || {};

window.BastiCore.Audio = {
  ctx: null,
  master: null,
  noiseBuffer: null,
  brownBuffer: null,
  muted: false,
  musicMuted: false,
  sfxVolume: 1.0,
  musicVolume: 0.72,
  systemMuted: false,
  lastCoinTime: 0,
  lastDeathTime: 0,
  lastHitTickTime: 0,
  lastWallHitTime: 0,
  lastBossImpactTime: 0,
  _driveCurve: null,
  lastNecroCastTime: 0,
  lastCoreShotTime: 0,
  lastBallistaTime: 0,
  lastFrostTime: 0,
  lastTeslaTime: 0,
  lastMortarTime: 0,
  _lastSpecialTime: {},
  _goblinCueIdx: 0,

  // Тёплый, глубокий, вибрирующий саунд-дизайн особых врагов (0 шипения и резких верхов!)
  special(type, phase) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    const cdKey = type + '_' + phase;
    const minCd = (type === 'spec_catapult')
      ? (phase === 2 ? 0.16 : phase === 3 ? 0.12 : 0.22)
      : 0.22;
    if (now - (this._lastSpecialTime[cdKey] || 0) < minCd) return;
    this._lastSpecialTime[cdKey] = now;

    if (type === 'spec_goblin') {
      if (phase === 0) {
        const cue = this._goblinCueIdx;
        this._goblinCueIdx = (this._goblinCueIdx + 1) % 5;
        if (cue === 1) {
          this._tone(now, 0.08, 185, 240, 0.055, 'triangle', 720);
          this._tone(now + 0.09, 0.09, 255, 195, 0.055, 'triangle', 760);
          this._tone(now + 0.18, 0.12, 660, 740, 0.032, 'sine', 1350);
          this._tone(now + 0.24, 0.12, 880, 960, 0.026, 'sine', 1450);
          return;
        }
        if (cue === 3 || !this.specialBuffer) {
          const hops = [[0.00, 285, 350], [0.11, 325, 398], [0.22, 305, 378], [0.33, 270, 228]];
          for (let i = 0; i < hops.length; i++) {
            const [d, f0, f1] = hops[i];
            this._tone(now + d, 0.085, f0, f1, 0.048, 'triangle', 960);
            this._tone(now + d, 0.085, f0 * 0.5, f1 * 0.5, 0.038, 'sine', 520);
          }
          return;
        }
        const rates = { 0: 0.94, 2: 0.80, 4: 1.07 };
        const cuts  = { 0: 1500, 2: 1320, 4: 1580 };
        const gains = { 0: 0.17, 2: 0.19, 4: 0.15 };
        this._playSampleSlice(0, 0.92, rates[cue] || 0.94, cuts[cue] || 1480, gains[cue] || 0.17);
        return;
      }
      this._tone(now, 0.12, 230, 88, 0.075, 'triangle', 680);
      [392, 523.25, 659.25].forEach((f, idx) => {
        this._tone(now + 0.04 + idx * 0.04, 0.18, f, f, 0.035, 'sine', 1350);
      });
      return;
    }

    if (type === 'spec_sapper') {
      if (phase === 0) {
        this._vibe(now, 0.16, 108, 56, 0.10, 24, 0.30);
        this._vibe(now + 0.18, 0.18, 124, 62, 0.11, 28, 0.34);
      } else {
        this.playExplosion(true);
      }
      return;
    }

    if (type === 'spec_gargoyle') {
      if (phase === 0) {
        this._brownNoise(now, 0.18, 250, 85, 0.13);
        this._brownNoise(now + 0.17, 0.20, 220, 75, 0.12);
        this._vibe(now + 0.06, 0.28, 158, 112, 0.065, 18, 0.22);
      } else {
        this._vibe(now, 0.22, 128, 44, 0.11, 22, 0.28);
        this._brownNoise(now, 0.20, 320, 68, 0.12);
      }
      return;
    }

    if (type === 'spec_banner') {
      if (phase === 0) {
        this._vibe(now, 0.44, 110, 114, 0.095, 7, 0.20);
        this._tone(now + 0.02, 0.42, 165, 168, 0.055, 'triangle', 480);
        this._tone(now + 0.02, 0.38, 220, 224, 0.028, 'sawtooth', 440);
      } else {
        this._vibe(now, 0.22, 118, 54, 0.09, 16, 0.22);
        this._brownNoise(now, 0.14, 280, 75, 0.08);
      }
      return;
    }

    if (type === 'spec_catapult') {
      if (phase === 0) {
        // Тяжёлый глухой скрип/стук колёс при появлении
        this._vibe(now, 0.20, 78, 42, 0.10, 18, 0.24);
        this._tone(now + 0.12, 0.13, 152, 86, 0.05, 'triangle', 420);
      } else if (phase === 2) {
        // Выстрел: упругий щелчок балки + низкий выдох огня (антиспам 0.16 с)
        this._tone(now, 0.075, 210, 74, 0.095, 'triangle', 760);
        this._vibe(now + 0.015, 0.22, 88, 138, 0.105, 22, 0.30);
        this._brownNoise(now + 0.03, 0.19, 320, 92, 0.105);
      } else if (phase === 3) {
        // Попадание огненного шара: мягкий глухой взрыв, слабее метеорита (антиспам 0.12 с)
        this._brownNoise(now, 0.22, 340, 76, 0.12);
        this._vibe(now, 0.18, 96, 40, 0.09, 16, 0.22);
        this._tone(now + 0.04, 0.11, 148, 62, 0.055, 'triangle', 420);
      } else {
        // Разрушение катапульты (дерево + железо)
        this._brownNoise(now, 0.22, 360, 80, 0.12);
        [0, 0.06, 0.13].forEach((d, i) => {
          this._tone(now + d, 0.09, 190 - i * 32, 80 - i * 12, 0.06, 'triangle', 500);
        });
      }
    }
  },

  _playSampleSlice(offset, dur, rate, lpFreq, gainVal) {
    if (!this.specialBuffer || !this.ctx || !this.master) return;
    try {
      const now = this.ctx.currentTime;
      const r = rate || 1.0;
      const playDur = Math.max(0.12, dur / r);
      const src = this.ctx.createBufferSource();
      src.buffer = this.specialBuffer;
      src.playbackRate.value = r;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(110, now);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(0.7, now);
      lp.frequency.setValueAtTime(lpFreq || 1500, now);

      const g = this.ctx.createGain();
      const peak = gainVal || 0.17;
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.03);
      g.gain.setValueAtTime(peak, now + Math.max(0.04, playDur - 0.10));
      g.gain.exponentialRampToValueAtTime(0.0008, now + playDur);

      src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master);
      src.start(now, offset, dur);
    } catch (e) {}
  },
  MUSIC_TRACKS: {
    menu:    'assets/music/menu.mp3',
    world_1: 'assets/music/world_1.mp3',
    world_2: 'assets/music/world_2.mp3',
    world_3: 'assets/music/world_3.mp3',
    world_4: 'assets/music/world_4.mp3',
    world_5: 'assets/music/world_8.mp3',
    world_6: 'assets/music/world_6.mp3',
    world_7: 'assets/music/world_7.mp3',
    world_8: 'assets/music/world_8.mp3',
    world_9: 'assets/music/world_3.mp3',
    world_10: 'assets/music/world_13.mp3',
    boss: 'assets/music/world_10.mp3',
    world_11: 'assets/music/world_1.mp3',
    world_12: 'assets/music/world_8.mp3',
    world_13: 'assets/music/world_13.mp3',
    world_14: 'assets/music/world_2.mp3',
    world_15: 'assets/music/world_7.mp3',
    world_16: 'assets/music/world_16.mp3',
    world_17: 'assets/music/world_2.mp3',
    world_18: 'assets/music/world_3.mp3',
    world_19: 'assets/music/world_6.mp3',
    world_20: 'assets/music/world_1.mp3',
    world_21: 'assets/music/world_16.mp3',
    world_22: 'assets/music/world_7.mp3',
    world_23: 'assets/music/world_4.mp3',
    world_24: 'assets/music/world_13.mp3',
    world_25: 'assets/music/world_8.mp3'
  },
  musicMaxVol: 0.46,
  musicDucked: false,
  _musicPaused: false,
  _musicUnlocked: false,
  _musicCurrentId: null,
  _musicDesiredId: 'menu',
  _musicActiveEl: null,
  _musicPool: {},
  _musicMissing: {},
  _musicFades: [],
  _musicFadeRaf: 0,

  setMuted(flag) {
    this.muted = !!flag;
    if (!this.muted && this.sfxVolume <= 0.01) this.sfxVolume = 0.75;
    this._applySfxGain();
  },

  toggleMute() {
    this.muted = !this.muted;
    if (!this.muted && this.sfxVolume <= 0.01) this.sfxVolume = 0.75;
    this._applySfxGain();
    return this.muted;
  },

  setSfxVolume(val) {
    const v = Math.max(0, Math.min(1, Number(val)));
    this.sfxVolume = Number.isFinite(v) ? v : 1.0;
    this.muted = this.sfxVolume <= 0.005;
    this._applySfxGain();
  },

  _applySfxGain() {
    if (this.master && this.ctx) {
      const g = (this.muted || this.systemMuted) ? 0 : (0.68 * this.sfxVolume);
      try {
        this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.012);
      } catch (e) {
        this.master.gain.value = g;
      }
    }
  },

  setMusicMuted(flag) {
    this.musicMuted = !!flag;
    if (!this.musicMuted && this.musicVolume <= 0.01) this.musicVolume = 0.72;
    this._syncMusicPlayback();
  },

  toggleMusicMute() {
    this.musicMuted = !this.musicMuted;
    if (!this.musicMuted && this.musicVolume <= 0.01) this.musicVolume = 0.72;
    this._syncMusicPlayback();
    return this.musicMuted;
  },

  setMusicVolume(val) {
    const v = Math.max(0, Math.min(1, Number(val)));
    this.musicVolume = Number.isFinite(v) ? v : 0.72;
    this.musicMuted = this.musicVolume <= 0.005;
    if (this._musicPaused || this.musicMuted || this.systemMuted || document.hidden) {
      this._syncMusicPlayback();
      return;
    }
    if (this._musicActiveEl && !this._musicActiveEl.paused) {
      this._musicFades = this._musicFades.filter(f => f.el !== this._musicActiveEl);
      try {
        this._musicActiveEl.muted = false;
        this._setTrackGain(this._musicActiveEl, this._targetMusicVol());
      } catch (e) {}
    } else if (this._musicUnlocked && this._musicDesiredId) {
      this.playMusic(this._musicDesiredId);
    }
  },

  setMusicDucked(flag) {
    const wasPaused = this._musicPaused;
    this.musicDucked = !!flag;
    this._musicPaused = this.musicDucked && window.BastiCore.Game?.state === 'paused';
    if (this._musicPaused || wasPaused) {
      this._syncMusicPlayback();
      return;
    }
    if (this._musicActiveEl && !this.musicMuted && !this.systemMuted && !document.hidden) {
      this._startFade(this._musicActiveEl, this._targetMusicVol(), 0.25, false);
    }
  },

  _targetMusicVol() {
    if (this._musicPaused || this.musicMuted || this.systemMuted || document.hidden) return 0;
    return Math.max(0, Math.min(1, this.musicMaxVol * this.musicVolume * (this.musicDucked ? 0.50 : 1.0)));
  },

  // СИНХРОННАЯ остановка всей музыки без requestAnimationFrame — работает даже при свёрнутом браузере!
  _hardStopAllMusic() {
    if (this._musicFadeRaf) {
      cancelAnimationFrame(this._musicFadeRaf);
      this._musicFadeRaf = 0;
    }
    this._musicFades = [];
    for (const k in this._musicPool) {
      const el = this._musicPool[k];
      if (!el) continue;
      try {
        el.muted = true;
        this._setTrackGain(el, 0);
        if (!el.paused) el.pause();
      } catch (e) {}
    }
    if (this._musicActiveEl) {
      try {
        this._musicActiveEl.muted = true;
        this._setTrackGain(this._musicActiveEl, 0);
        if (!this._musicActiveEl.paused) this._musicActiveEl.pause();
      } catch (e) {}
    }
  },

  _resolveTrack(trackId) {
    const n = Number(trackId.slice(6));
    if (trackId.startsWith('world_') && Number.isInteger(n) && n >= 6) {
      if (!this.MUSIC_TRACKS[trackId] && document.querySelector('meta[name="realm-tracks"]')?.content.split(',').includes(trackId)) {
        this.MUSIC_TRACKS[trackId] = 'assets/music/' + trackId + '.mp3';
      }
      if (!this.MUSIC_TRACKS[trackId] || this._musicMissing[trackId]) trackId = 'world_' + (((n - 1) % 5) + 1);
    }
    if (this._musicMissing[trackId]) {
      return Object.keys(this.MUSIC_TRACKS).find(id => this.MUSIC_TRACKS[id] && !this._musicMissing[id]) || trackId;
    }
    return trackId;
  },

  _trackGain(el) {
    return el._musicGain ? el._musicGain.gain.value : el.volume;
  },

  _setTrackGain(el, value) {
    if (el._musicGain) el._musicGain.gain.value = value;
    else el.volume = value;
  },

  _getMusicEl(trackId) {
    const src = this.MUSIC_TRACKS[trackId];
    if (!src || this._musicMissing[trackId]) return null;
    if (this._musicPool[trackId]) return this._musicPool[trackId];
    try {
      const el = new Audio();
      el.src = src;
      el.loop = true;
      el.preload = 'auto';
      el.volume = 0;
      // Some mobile browsers ignore media volume. Use a separate music bus
      // for same-origin HTTP assets, independent of the effects compressor.
      if (el.volume !== 0 && this.ctx && /^https?:$/.test(location.protocol)) {
        const gain = this.ctx.createGain();
        gain.gain.value = 0;
        gain.connect(this.ctx.destination);
        this.ctx.createMediaElementSource(el).connect(gain);
        el._musicGain = gain;
      }
      let retried = false;
      el.addEventListener('error', () => {
        if (!retried && el.error?.code === 2) {
          retried = true;
          setTimeout(() => {
            if (this._musicPool[trackId] !== el) return;
            el.load();
            if (this._musicDesiredId === trackId) this.playMusic(trackId);
          }, 1200);
          return;
        }
        this._musicMissing[trackId] = true;
        if (this._musicActiveEl === el) {
          this._musicActiveEl = null;
          this._musicCurrentId = null;
          const fallback = this._resolveTrack(trackId);
          if (fallback !== trackId) this.playMusic(fallback);
        }
      });
      el.addEventListener('timeupdate', () => {
        // Железная страховка: если окно свёрнуто/потеряло фокус — немедленный стоп!
        if (this.systemMuted || this.musicMuted || document.hidden) {
          try { el.muted = true; this._setTrackGain(el, 0); if (!el.paused) el.pause(); } catch (e) {}
          return;
        }
        if (this._musicActiveEl !== el) return;
        if (this._musicFades.some(f => f.el === el)) return;
        const d = el.duration;
        if (!d || !Number.isFinite(d) || d < 8) return;
        const rem = d - el.currentTime;
        const base = this._targetMusicVol();
        if (rem < 1.2) {
          this._setTrackGain(el, Math.max(0, base * (rem / 1.2)));
        } else if (el.currentTime < 0.8) {
          this._setTrackGain(el, Math.max(0, base * (el.currentTime / 0.8)));
        } else if (Math.abs(this._trackGain(el) - base) > 0.02) {
          this._setTrackGain(el, base);
        }
      });
      this._musicPool[trackId] = el;
      return el;
    } catch (e) {
      this._musicMissing[trackId] = true;
      return null;
    }
  },

  _startFade(el, toVol, durSec, pauseAtEnd) {
    if (!el) return;
    this._musicFades = this._musicFades.filter(f => f.el !== el);
    this._musicFades.push({
      el,
      from: this._trackGain(el),
      to: Math.max(0, Math.min(1, toVol)),
      t: 0,
      dur: Math.max(0.05, durSec || 0.7),
      pauseAtEnd: !!pauseAtEnd,
      lastMs: performance.now()
    });
    if (!this._musicFadeRaf) {
      this._musicFadeRaf = requestAnimationFrame(ms => this._tickMusicFades(ms));
    }
  },

  _tickMusicFades(nowMs) {
    this._musicFadeRaf = 0;
    if (this._musicPaused || this.musicMuted || this.systemMuted || document.hidden) {
      this._hardStopAllMusic();
      return;
    }
    for (let i = this._musicFades.length - 1; i >= 0; i--) {
      const f = this._musicFades[i];
      const dt = Math.min(0.1, Math.max(0, (nowMs - f.lastMs) / 1000));
      f.lastMs = nowMs;
      f.t += dt / f.dur;
      const k = Math.min(1, f.t);
      try {
        this._setTrackGain(f.el, Math.max(0, Math.min(1, f.from + (f.to - f.from) * k)));
      } catch (e) {}
      if (k >= 1) {
        if (f.pauseAtEnd) {
          try { f.el.pause(); } catch (e) {}
        }
        this._musicFades.splice(i, 1);
      }
    }
    if (this._musicFades.length > 0) {
      this._musicFadeRaf = requestAnimationFrame(ms => this._tickMusicFades(ms));
    }
  },

  playMusic(trackId) {
    if (!trackId) return;
    trackId = this._resolveTrack(trackId);
    if (!this.MUSIC_TRACKS[trackId]) return;
    if (trackId === 'boss' && this._musicDesiredId !== 'boss') this._restartBoss = true;
    this._musicDesiredId = trackId;
    if (this._musicPaused || this.musicMuted || this.systemMuted || document.hidden || !this._musicUnlocked) return;
    if (this._musicMissing[trackId]) return;

    if (trackId === 'boss' && this._restartBoss) {
      const boss = this._getMusicEl(trackId);
      if (boss) {
        try { boss.currentTime = 0; } catch (_) {}
        this._restartBoss = false;
      }
    }
    if (this._musicCurrentId === trackId && this._musicActiveEl) {
      try { this._musicActiveEl.muted = false; } catch (e) {}
      if (this._musicActiveEl.paused) {
        const p = this._musicActiveEl.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
      this._startFade(this._musicActiveEl, this._targetMusicVol(), 0.45, false);
      return;
    }

    const nextEl = this._getMusicEl(trackId);
    if (!nextEl) {
      const fallback = this._resolveTrack(trackId);
      if (fallback !== trackId) this.playMusic(fallback);
      return;
    }

    const prevEl = this._musicActiveEl;
    if (prevEl && prevEl !== nextEl) {
      this._startFade(prevEl, 0, 0.85, true);
    }

    // A quick return from battle must cancel the old fade-out before play resolves.
    this._musicFades = this._musicFades.filter(f => f.el !== nextEl);
    this._musicActiveEl = nextEl;
    this._musicCurrentId = trackId;
    try {
      nextEl.muted = false;
      this._setTrackGain(nextEl, 0);
      const pr = nextEl.play();
      if (pr && typeof pr.then === 'function') {
        pr.then(() => {
          if (this._musicActiveEl === nextEl && !this._musicPaused && !this.musicMuted && !this.systemMuted && !document.hidden) {
            this._startFade(nextEl, this._targetMusicVol(), 0.90, false);
          } else {
            try { nextEl.muted = true; this._setTrackGain(nextEl, 0); nextEl.pause(); } catch (e) {}
          }
        }).catch(() => {});
      } else {
        this._startFade(nextEl, this._targetMusicVol(), 0.90, false);
      }
    } catch (e) {}
  },

  _syncMusicPlayback() {
    if (this._musicPaused || this.musicMuted || this.systemMuted || document.hidden) {
      this._hardStopAllMusic();
      return;
    }

    if (this._musicUnlocked && this._musicDesiredId) {
      this.playMusic(this._musicDesiredId);
    }
  },

  setSystemMuted(flag) {
    this.systemMuted = !!flag || document.hidden || !!window.BastiCore.SDK?._adPlaying || !!window.BastiCore.SDK?._authOpening || !!document.querySelector('#rotate-hint-overlay:not(.hidden)');
    if (this.systemMuted) {
      this._hardStopAllMusic();
      if (this.master) {
        try { this.master.gain.value = 0; } catch (e) {}
      }
      if (this.ctx) this.ctx.suspend().catch(() => {});
      return;
    }
    if (document.hidden) return;
    if (this.ctx) {
      this.ctx.resume().catch(() => {});
    }
    this._applySfxGain();
    this._syncMusicPlayback();
  },

  unlock() {
    this._musicUnlocked = true;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        const raw = window.BastiCore.specialSfx ? atob(window.BastiCore.specialSfx) : '';
        if (raw) this.ctx.decodeAudioData(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer).then(buf => { this.specialBuffer = buf; }).catch(() => {});

        const warmBass = this.ctx.createBiquadFilter();
        warmBass.type = 'lowshelf';
        warmBass.frequency.setValueAtTime(120, this.ctx.currentTime);
        warmBass.gain.setValueAtTime(2.0, this.ctx.currentTime);

        const silkLP = this.ctx.createBiquadFilter();
        silkLP.type = 'lowpass';
        silkLP.frequency.setValueAtTime(3400, this.ctx.currentTime);
        silkLP.Q.setValueAtTime(0.65, this.ctx.currentTime);

        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.setValueAtTime(-16, this.ctx.currentTime);
        comp.knee.setValueAtTime(18, this.ctx.currentTime);
        comp.ratio.setValueAtTime(6, this.ctx.currentTime);
        comp.attack.setValueAtTime(0.006, this.ctx.currentTime);
        comp.release.setValueAtTime(0.14, this.ctx.currentTime);

        this.master = this.ctx.createGain();
        this.master.gain.value = (this.muted || this.systemMuted) ? 0 : (0.68 * this.sfxVolume);
        this.master.connect(warmBass);
        warmBass.connect(silkLP);
        silkLP.connect(comp);
        comp.connect(this.ctx.destination);

        const len = Math.floor(this.ctx.sampleRate * 0.9);
        const pinkBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const pCh = pinkBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + w * 0.029;
          b1 = 0.985 * b1 + w * 0.032;
          b2 = 0.950 * b2 + w * 0.048;
          pCh[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + w * 0.08) * 1.9));
        }
        this.noiseBuffer = pinkBuf;

        const brownBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const brCh = brownBuf.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          lastOut = (lastOut + 0.025 * w) / 1.025;
          brCh[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
        }
        this.brownBuffer = brownBuf;
      }
    }
    if (this.ctx && this.ctx.state !== 'running' && !this.systemMuted && !document.hidden) {
      this.ctx.resume().catch(() => {});
    }
    if (!this.musicMuted && !this.systemMuted && !document.hidden && this._musicDesiredId) {
      if (!this._musicActiveEl || this._musicActiveEl.paused || this._musicCurrentId !== this._musicDesiredId) {
        this.playMusic(this._musicDesiredId);
      }
    }
  },

  _ready() { return this.ctx && this.master && !this.muted && this.sfxVolume > 0.005 && !this.systemMuted && !document.hidden; },

  _noise(now, dur, freqStart, freqEnd, gainVal, type, Q) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = type || 'lowpass';
    flt.Q.setValueAtTime(Math.min(2.2, Q || 0.9), now);
    flt.frequency.setValueAtTime(Math.min(3200, freqStart), now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(45, Math.min(2400, freqEnd)), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + dur + 0.02);
  },

  _brownNoise(now, dur, freqStart, freqEnd, gainVal) {
    const buf = this.brownBuffer || this.noiseBuffer;
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.setValueAtTime(0.75, now);
    flt.frequency.setValueAtTime(Math.max(60, freqStart), now);
    flt.frequency.exponentialRampToValueAtTime(Math.max(35, freqEnd), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.016, dur * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(now); src.stop(now + dur + 0.025);
  },

  _vibe(now, dur, fStart, fEnd, gainVal, lfoHz, depth) {
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fStart, now);
    if (fEnd && fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), now + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.014, dur * 0.16));
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    if (lfoHz > 0 && depth > 0) {
      const lfo = this.ctx.createOscillator();
      const lfoG = this.ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(lfoHz, now);
      lfoG.gain.setValueAtTime(gainVal * Math.min(0.45, depth), now);
      lfo.connect(lfoG); lfoG.connect(g.gain);
      lfo.start(now); lfo.stop(now + dur + 0.02);
    }
    osc.connect(g); g.connect(this.master);
    osc.start(now); osc.stop(now + dur + 0.025);
  },

  _tone(t, dur, fStart, fEnd, gainVal, oscType, fltFreq, attack = .009) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = oscType || 'triangle';
    osc.frequency.setValueAtTime(fStart, t);
    if (fEnd && fEnd !== fStart) osc.frequency.exponentialRampToValueAtTime(Math.max(28, fEnd), t + dur);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(gainVal, t + Math.min(attack, dur * 0.22));
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(Math.min(3200, fltFreq || 1800), t);
    osc.connect(flt); flt.connect(g); g.connect(this.master);
    osc.start(t); osc.stop(t + dur + 0.02);
  },

  // V7.9_CLASSIC_QUIET_SHOTS
  playCoreShot(isCrit) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoreShotTime < 0.055) return;
    this.lastCoreShotTime = now;
    const pitch = 0.94 + Math.random() * 0.12;
    this._tone(now, 0.085, (isCrit ? 245 : 210) * pitch, 58, isCrit ? 0.082 : 0.064, 'triangle', 1450);
    this._tone(now, 0.075, 126 * pitch, 44, isCrit ? 0.060 : 0.046, 'sine', 620);
    this._noise(now, 0.046, isCrit ? 1450 : 1120, 320, isCrit ? 0.036 : 0.024, 'bandpass', 1.1);
    if (isCrit) {
      this._tone(now + 0.008, 0.062, 980 * pitch, 1320 * pitch, 0.024, 'sine', 2400);
    }
  },

  _guardTimes:[0,0,0,0,0],
  playGuard(k) {
    const now=performance.now();
    if(now<this._guardTimes[k] || now<this._guardNext)return;
    this._guardNext=now+155;
    this._guardTimes[k]=now+(k===3||k===4?1550:570);
    switch(k){
      case 0:return this.playHitWall(true);
      case 1:return this.playBallista();
      case 2:return this.playHitWall(false);
      case 3:return this.playUpgrade();
      case 4:return this.playTurretBuild();
    }
  },
  playBallista() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastBallistaTime < 0.065) return;
    this.lastBallistaTime = now;
    const p = 0.94 + Math.random() * 0.12;
    this._tone(now, 0.048, 460 * p, 155, 0.038, 'triangle', 1900);
    this._noise(now, 0.036, 2150 * p, 920, 0.020, 'bandpass', 1.4);
  },

  playFrost() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastFrostTime < 0.09) return;
    this.lastFrostTime = now;
    const p = 0.95 + Math.random() * 0.10;
    this._tone(now, 0.11, 1280 * p, 860, 0.034, 'sine', 2600);
    this._tone(now + 0.015, 0.085, 1840 * p, 1320, 0.017, 'triangle', 2800);
    this._noise(now, 0.095, 2350, 950, 0.018, 'bandpass', 1.2);
  },

  playTesla() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTeslaTime < 0.09) return;
    this.lastTeslaTime = now;
    const p = 0.93 + Math.random() * 0.14;
    this._tone(now, 0.082, 680 * p, 230, 0.026, 'sawtooth', 1900);
    this._tone(now + 0.024, 0.055, 920 * p, 360, 0.015, 'square', 2100);
    this._noise(now, 0.065, 2550, 1080, 0.022, 'bandpass', 1.5);
  },

  playMortarLaunch() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastMortarTime < 0.11) return;
    this.lastMortarTime = now;
    const p = 0.93 + Math.random() * 0.14;
    this._tone(now, 0.16, 172 * p, 46, 0.088, 'sine', 760);
    this._tone(now, 0.125, 126 * p, 52, 0.044, 'triangle', 580);
    this._noise(now, 0.105, 720, 150, 0.038, 'lowpass', 0.9);
  },

  playHitTick(isCrit) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastHitTickTime < 0.06) return;
    this.lastHitTickTime = now;
    if (isCrit) this._tone(now, 0.07, 920 + Math.random() * 110, 640, 0.036, 'sine', 1450);
    else this._tone(now, 0.036, 260 + Math.random() * 40, 145, 0.028, 'triangle', 720);
  },

  playExplosion(heavy) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime, dur = heavy ? 0.58 : 0.34;
    this._vibe(now, dur, heavy ? 86 : 102, 24, heavy ? 0.34 : 0.22, heavy ? 22 : 28, 0.36);
    this._brownNoise(now, dur * 0.92, heavy ? 420 : 540, 58, heavy ? 0.22 : 0.14);
  },

  playSkeletonShatter() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastDeathTime < 0.06) return;
    this.lastDeathTime = now;
    const knocks = [[0.000, 680, 0.042, 0.062], [0.030, 490, 0.038, 0.052], [0.064, 820, 0.035, 0.046], [0.105, 390, 0.040, 0.044], [0.146, 580, 0.034, 0.034]];
    for (let i = 0; i < knocks.length; i++) {
      const [delay, baseHz, dur, amp] = knocks[i];
      const f = baseHz * (0.88 + Math.random() * 0.24);
      this._tone(now + delay, dur, f, f * 0.72, amp, 'triangle', 1250);
    }
  },

  _mobDeathVoices: {
    mob_w1: [420, 145, 0.13, 'triangle', 1080], mob_w2: [215, 98, 0.08, 'triangle'],
    mob_w3: [740, 1080, 0.12, 'sine', 1360], mob_w4: [115, 290, 0.11, 'sine', 220],
    mob_w5: [310, 64, 0.15, 'triangle'], mob_w6: [1180, 880, 0.09, 'sine', 1420],
    mob_w7: [144, 48, 0.12, 'triangle', 420], mob_w8: [290, 88, 0.20, 'triangle'],
    mob_w9: [780, 920, 0.16, 'sine', 1180], mob_w10: [480, 58, 0.22, 'triangle', 290],
    mob_w11: [330, 88, 0.16, 'triangle', 175], mob_w12: [225, 58, 0.22, 'triangle', 360],
    mob_w13: [440, 125, 0.21, 'sine', 220], mob_w14: [280, 48, 0.17, 'triangle', 155],
    mob_w15: [480, 105, 0.26, 'triangle', 390], mob_w16: [270, 64, 0.20, 'triangle', 175],
    mob_w17: [175, 46, 0.24, 'triangle', 105], mob_w18: [560, 125, 0.17, 'triangle', 320],
    mob_w19: [610, 85, 0.25, 'sine', 380], mob_w20: [420, 90, 0.24, 'triangle', 310],
    mob_w21: [660, 210, 0.17, 'sine', 490], mob_w22: [430, 85, 0.22, 'triangle', 200],
    mob_w23: [240, 68, 0.27, 'triangle', 450], mob_w24: [540, 145, 0.21, 'triangle', 400],
    mob_w25: [185, 44, 0.26, 'triangle', 95]
  },

  playBossDeath() {
    if (!this._ready()) return;
    const t=this.ctx.currentTime;
    this.playExplosion(true);
    this._brownNoise(t,.13,1150,240,.29);
    this._tone(t,.18,176,49,.16,'triangle',700);
    this._brownNoise(t+.055,.76,340,50,.19);
    this._tone(t+.055,.65,68,29,.15,'sine',180,.018);
  },

  playEnemyDeath(kind) {
    if (!this._ready()) return;
    if (kind === true || kind === 'boss') return this.playBossDeath();
    if (!kind || kind === 'skeleton') { this.playSkeletonShatter(); return; }
    const now = this.ctx.currentTime;
    if (now - this.lastDeathTime < 0.06) return;
    this.lastDeathTime = now;
    const voice = this._mobDeathVoices[kind];
    if (voice) {
      const [from, to, dur, wave, bell] = voice;
      this._tone(now, dur, from, to, 0.065, wave, 1450);
      this._brownNoise(now, dur * 0.65, Math.min(540, from * 1.4), Math.max(65, to), 0.036);
      if (bell) this._tone(now + 0.04, dur, bell, bell * 0.92, 0.028, 'sine', 1550);
    } else if (kind === 'raider') {
      this._brownNoise(now, 0.09, 640, 180, 0.055);
      this._tone(now + 0.02, 0.07, 980, 740, 0.030, 'sine', 1350);
      this._tone(now + 0.07, 0.065, 1180, 920, 0.024, 'sine', 1450);
    } else if (kind === 'brute') {
      this._vibe(now, 0.18, 92, 34, 0.16, 20, 0.28);
      this._brownNoise(now, 0.12, 340, 78, 0.10);
      this._tone(now + 0.08, 0.06, 240, 125, 0.045, 'triangle', 760);
    } else if (kind === 'necro') {
      this._tone(now, 0.22, 520, 190, 0.062, 'triangle', 840);
      this._tone(now + 0.04, 0.18, 760, 270, 0.042, 'sine', 1100);
    }
  },

  playCoin() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastCoinTime < 0.095) return;
    this.lastCoinTime = now;
    [1046.5, 1568].forEach((freq, i) => this._tone(now + i * 0.015, 0.075, freq, freq, 0.022, 'sine', 1800));
  },

  _getDriveCurve() {
    if (this._driveCurve) return this._driveCurve;
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / (n - 1) - 1;
      curve[i] = Math.tanh(x * 2.35);
    }
    this._driveCurve = curve;
    return curve;
  },

  _impactPunch(now, dur, fStart, fEnd, gainVal, lpFreq) {
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(fStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(26, fEnd), now + dur);

    const drive = this.ctx.createWaveShaper();
    drive.curve = this._getDriveCurve();
    drive.oversample = 'none';

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.Q.setValueAtTime(0.85, now);
    flt.frequency.setValueAtTime(Math.min(620, lpFreq || 480), now);
    flt.frequency.exponentialRampToValueAtTime(110, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(gainVal, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(drive);
    drive.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + dur + 0.025);
  },

  // V168 Studio Boss Impact: тяжёлый вибрирующий удар для ВСЕХ 25 боссов (0 стеклянного звона!)
  playBossImpact(move, style, hitSurface) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - (this.lastBossImpactTime || 0) < 0.065) return;
    this.lastBossImpactTime = now;

    const p = 0.94 + Math.random() * 0.12;
    const st = String(style || '');
    const mv = String(move || 'weapon');
    const isCit = hitSurface === 'citadel';
    const isShield = hitSurface === 'shield';
    const isRing = hitSurface === 'ring';
    const citBoost = isCit ? 1.14 : 1.0;

    const isColossal = mv === 'shoulder' || /^(hammer|quake|piston|crystal|bellCrash|sapSmash)$/i.test(st);
    const isSpell = mv === 'spell' || /^(staff|radiance|sporeCast|prismTwin|tempestBolt|jadeVenom)$/i.test(st);
    const isKinetic = mv === 'kick' || mv === 'throwWeapon' || /^(khopesh|trident|boneBite|crescent|petalCut)$/i.test(st);

    // Short, muted midrange attack for speakers with little bass response.
    this._tone(now, 0.135, (isRing ? 490 : 425) * p, 145, 0.175 * citBoost, 'triangle', 1050, 0.004);
    this._noise(now, 0.19, isRing ? 1280 : 1050, 340, 0.34 * citBoost, 'bandpass', 0.85);

    if (isColossal) {
      // Сейсмический сокрушающий удар (молоты, таран плечом, колосс, титаны)
      this._vibe(now, 0.44, 104 * p, 26, 0.34 * citBoost, 20, 0.38);
      this._impactPunch(now, 0.22, 168 * p, 36, 0.28 * citBoost, 450);
      this._brownNoise(now, 0.14, 460 * p, 72, 0.24 * citBoost);
      this._brownNoise(now + 0.032, 0.28, 240, 50, 0.14 * citBoost);
      this._vibe(now + 0.028, 0.28, 66 * p, 26, 0.15 * citBoost, 16, 0.32);
    } else if (isSpell) {
      // Глубокий глухой магический удар по стене/Цитадели (вибрирующий бас, без звона)
      this._vibe(now, 0.38, 114 * p, 30, 0.30 * citBoost, 24, 0.40);
      this._impactPunch(now, 0.20, 182 * p, 42, 0.23 * citBoost, 500);
      this._brownNoise(now, 0.18, 480 * p, 78, 0.21 * citBoost);
      this._vibe(now + 0.022, 0.28, 84 * p, 38, 0.13 * citBoost, 28, 0.34);
    } else if (isKinetic) {
      // Хлёсткий плотный удар (хопеш, трезубец, укус дракона, когти, бросок оружия, удар ногой)
      this._vibe(now, 0.28, 128 * p, 34, 0.31 * citBoost, 25, 0.32);
      this._impactPunch(now, 0.16, 220 * p, 48, 0.27 * citBoost, 540);
      this._brownNoise(now, 0.10, 520 * p, 88, 0.23 * citBoost);
      this._brownNoise(now + 0.022, 0.16, 220, 56, 0.10 * citBoost);
    } else {
      // Тяжёлый рубящий удар (секира Владыки Склепа, двуручник, коса, гуаньдао, алебарды)
      this._vibe(now, 0.36, 118 * p, 30, 0.33 * citBoost, 22, 0.36);
      this._impactPunch(now, 0.19, 196 * p, 42, 0.27 * citBoost, 490);
      this._brownNoise(now, 0.13, 500 * p, 78, 0.24 * citBoost);
      this._brownNoise(now + 0.028, 0.22, 235, 54, 0.12 * citBoost);
    }

    // Дополнительный тактильный отклик поверхности (дерево/камень стены или силовой барабан щита)
    if (isShield) {
      this._vibe(now + 0.008, 0.24, 152 * p, 58, 0.15, 29, 0.34);
    } else if (isRing) {
      this._tone(now, 0.070, 160 * p, 58, 0.12, 'triangle', 410, 0.003);
    }
  },

  playHitWall(isShield) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastWallHitTime < 0.08) return;
    this.lastWallHitTime = now;
    this._vibe(now, 0.15, isShield ? 190 : 84, isShield ? 92 : 30, isShield ? 0.13 : 0.15, 22, 0.22);
    if (!isShield) this._brownNoise(now, 0.10, 320, 72, 0.085);
  },

  playTurretBuild() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._vibe(now, 0.14, 122, 46, 0.23, 20, 0.22);
    this._brownNoise(now, 0.08, 360, 95, 0.13);
    this._tone(now, 0.12, 510, 270, 0.135, 'triangle', 1300);
    this._tone(now + 0.055, 0.09, 780, 1180, 0.10, 'triangle', 1500);
  },

  playWallAidReady() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._tone(now, 0.11, 330, 330, 0.092, 'triangle', 1150);
    this._tone(now + 0.09, 0.18, 440, 440, 0.105, 'triangle', 1300);
  },

  playWallAidBuild() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._vibe(now, 0.12, 128, 46, 0.235, 22, 0.24);
    this._brownNoise(now, 0.08, 380, 95, 0.13);
    // Give each hammer strike a midrange attack for small phone speakers.
    this._tone(now, 0.095, 520, 265, 0.13, 'triangle', 1350);
    this._tone(now + 0.10, 0.11, 460, 235, 0.14, 'triangle', 1250);
    this._vibe(now + 0.10, 0.14, 114, 40, 0.26, 20, 0.26);
    [293.66, 392.0, 587.33].forEach((freq, idx) => this._tone(now + 0.16 + idx * 0.04, 0.28, freq, freq, 0.13, 'triangle', 1350));
  },

  playPageTurn() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    // Paper lifts, slides and settles. Keep the rustle below the bright treble.
    this._noise(t, 0.095, 460, 900, 0.065, 'bandpass', 0.85);
    this._noise(t + 0.045, 0.19, 1220, 360, 0.115, 'lowpass', 0.64);
    this._brownNoise(t + 0.155, 0.105, 520, 105, 0.085);
  },

  playCardPick() {
    if (!this._ready()) return;
    const t = this.ctx.currentTime;
    this._brownNoise(t, 0.095, 740, 190, 0.055);
    this._tone(t + 0.012, 0.125, 186, 128, 0.048, 'triangle', 470, 0.012);
    this._tone(t + 0.028, 0.27, 216, 220, 0.065, 'sine', 560, 0.017);
    this._tone(t + 0.074, 0.26, 327, 330, 0.039, 'sine', 690, 0.019);
  },

  playUpgrade(purchase = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [220, 329.63, 440].forEach((freq, idx) => this._tone(now + idx * 0.032, 0.18, freq, freq, purchase ? 0.16 : 0.075, 'triangle', 1150));
  },

  playTierUp(purchase = false) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [196, 293.66, 392, 587.33].forEach((freq, idx) => this._tone(now + idx * 0.045, 0.34, freq, freq, purchase ? 0.145 : 0.065, 'triangle', 1100));
  },

  playChestReward() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._vibe(now, 0.10, 148, 68, 0.14, 18, 0.20);
    [293.66, 369.99, 440.0, 587.33].forEach((freq, idx) => this._tone(now + 0.06 + idx * 0.055, 0.36, freq, freq, 0.072, 'triangle', 1400));
    [987.77, 1318.5, 1568].forEach((freq, i) => this._tone(now + 0.18 + i * 0.045, 0.12, freq, freq, 0.022, 'sine', 1750));
  },

  playWaveStart() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0].forEach((freq, idx) => this._tone(now + idx * 0.06, 0.22, freq, freq, 0.058, 'triangle', 1200));
  },

  playWaveClear() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [329.63, 392.0, 523.25].forEach((freq, idx) => this._tone(now + idx * 0.055, 0.26, freq, freq, 0.065, 'sine', 1350));
  },

  playSkillMeteor() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // A broad initial blast and a longer rolling tail, without a pitched chirp.
    this._noise(now, 0.24, 1550, 390, 0.36, 'bandpass', 0.75);
    this._vibe(now, 0.56, 106, 32, 0.315, 0, 0);
    this._brownNoise(now, 0.54, 830, 95, 0.34);
    this._noise(now + 0.032, 0.52, 670, 160, 0.25, 'lowpass', 0.7);
  },

  playBarrelExplosion() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    // Simultaneous chain detonations share one burst.
    if (this._barrelCtx === this.ctx && now - this._barrelAt < 0.045) return;
    this._barrelCtx = this.ctx;
    this._barrelAt = now;
    this._noise(now, 0.18, 1840, 480, 0.55, 'bandpass', 0.8);
    this._vibe(now, 0.37, 145, 39, 0.36, 0, 0);
    this._brownNoise(now, 0.38, 1120, 125, 0.42);
    this._noise(now + 0.018, 0.30, 940, 230, 0.38, 'lowpass', 0.75);
  },

  _skillConfirm(now) {
    this._tone(now, 0.13, 330, 330, 0.103, 'triangle', 1100);
    this._tone(now + 0.045, 0.16, 440, 440, 0.097, 'triangle', 1250);
  },

  playSkillFrost() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._skillConfirm(now);
    this._brownNoise(now, 0.34, 820, 190, 0.075);
    [980, 840, 1180, 680].forEach((freq, idx) => this._tone(now + idx * 0.045, 0.20, freq, freq * 0.78, 0.048, 'sine', 1550));
  },

  playSkillOverdrive() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._skillConfirm(now);
    this._vibe(now, 0.34, 155, 340, 0.11, 24, 0.28);
    this._tone(now + 0.03, 0.30, 290, 680, 0.062, 'triangle', 1250);
  },

  playWorldChange() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    [130.81, 196.0, 261.63].forEach((freq, i) => this._tone(now, 0.85, freq, freq, 0.065 / (i + 1), 'triangle', 580));
  },

  playUiTab() {
    if (!this._ready()) return;
    this._tone(this.ctx.currentTime, 0.032, 310, 195, 0.042, 'triangle', 920);
  },

  playDenied() {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._tone(now, 0.06, 150, 94, 0.068, 'triangle', 540);
    this._tone(now + 0.07, 0.06, 134, 82, 0.068, 'triangle', 520);
  },

  playClick() {
    if (!this._ready()) return;
    // A button can also have its own sound handler during the same event.
    if (this._clickEvent?.eventPhase) return;
    const now = this.ctx.currentTime;
    // Short wooden tap, mellow body and a quieter mechanical return.
    this._tone(now, .085, 295, 148, .22, 'sine', 820, .002);
    this._tone(now, .042, 560, 340, .095, 'triangle', 1050, .0015);
    this._brownNoise(now, .038, 1050, 280, .16);
    this._tone(now + .026, .054, 205, 132, .075, 'sine', 640, .003);
  },

  lastTargetLockTime: 0,

  playTargetLock(isCancel) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTargetLockTime < 0.085) return;
    this.lastTargetLockTime = now;
    if (isCancel) {
      this._tone(now, 0.048, 340, 220, 0.030, 'sine', 1100);
    } else {
      this._tone(now, 0.045, 510, 720, 0.034, 'triangle', 1350);
      this._tone(now + 0.028, 0.052, 760, 880, 0.024, 'sine', 1450);
    }
  },

  playNecroCast() {
    if (!this._ready()) return;
    const nowMs = performance.now();
    if (nowMs - this.lastNecroCastTime < 105) return;
    this.lastNecroCastTime = nowMs;
    const now = this.ctx.currentTime, pitch = 0.94 + Math.random() * 0.12;
    this._tone(now, 0.12, 460 * pitch, 210 * pitch, 0.038, 'sine', 1100);
    this._tone(now + 0.016, 0.09, 680 * pitch, 300 * pitch, 0.022, 'triangle', 1200);
  }
};

window.BastiCore.specialSfx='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';
