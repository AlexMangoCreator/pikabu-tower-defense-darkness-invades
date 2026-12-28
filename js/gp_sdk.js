window.BastiCore = window.BastiCore || {};

/* V174_PIKABU_RELEASE_AUDIT */
window.BastiCore.SDK = {
  storageKey: 'basticore_save_v4',
  gp: null,
  pkb: null,
  _gpBound: null,
  _onBgHandler: null,
  _onFgHandler: null,
  _lastBgTs: 0,
  _bindGP(gpObj) {
    if (!gpObj) return null;
    this.gp = gpObj;
    if (this._gpBound === gpObj) return gpObj;
    this._gpBound = gpObj;
    try {
      if (typeof gpObj.on === 'function') {
        if (this._onBgHandler) gpObj.on('pause', this._onBgHandler);
        if (this._onFgHandler) gpObj.on('resume', this._onFgHandler);
      }
      if (gpObj.sounds && typeof gpObj.sounds.on === 'function') {
        gpObj.sounds.on('mute', () => window.BastiCore.Audio.setSystemMuted(true));
        if (this._onFgHandler) gpObj.sounds.on('unmute', this._onFgHandler);
        gpObj.sounds.on('mute:sfx', () => window.BastiCore.Audio.setMuted(true));
        gpObj.sounds.on('unmute:sfx', () => window.BastiCore.Audio.setMuted(false));
        gpObj.sounds.on('mute:music', () => window.BastiCore.Audio.setMusicMuted(true));
        gpObj.sounds.on('unmute:music', () => window.BastiCore.Audio.setMusicMuted(false));
      }
    } catch (e) {}
    return gpObj;
  },
  getGP() {
    if (!this.gp && !this.pkb && window.gp) this._bindGP(window.gp);
    return this.gp;
  },
  data: null,
  _adPlaying: false,
  _authOpening: false,
  _initTs: 0,
  _lastFullscreenTs: 0,
  _lastAdReason: '',
  _pkbRewardedCanShow: false,
  _pkbFullscreenCanShow: true,
  _lastAdProbeTs: 0,
  fullscreenGraceMs: 120000,
  fullscreenCooldownMs: 180000,

  // Защита от лимита Пикабу: макс. 100 flush-запросов за 5 минут (держим безопасный запас 85)
  _flushLog: [],
  _minFlushGapMs: 1800,
  _retryCount: 0,
  _flushTimer: null,
  _retryTimer: null,

  makeDefaultData(keepLang, keepMute, keepMusicMute, keepSfxVol, keepMusVol) {
    return {
      schemaVersion: 2,
      crystals: 0,
      introSeen: false, seenBoss1: false,
      bestWave: 1,
      unlockedWorld: 1,
      lang: keepLang || 'ru',
      sfxMuted: !!keepMute,
      musicMuted: !!keepMusicMute,
      sfxVolume: keepSfxVol !== undefined ? keepSfxVol : 1.0,
      musicVolume: keepMusVol !== undefined ? keepMusVol : 0.72,
      playerName: '',
      meta: {
        wallWood: 0,
        moat: 0,
        wallStone: 0,
        wallIron: 0,
        allyFootman: 0, allyArcher: 0, allyCavalry: 0, allyPaladin: 0,
        baseDmg: 0,
        startGold: 0,
        crystalLuck: 0,
        baseHp: 0,
        towerMastery: 0,
        skillMastery: 0,
        relicPower: 0,
        cardMastery: 0,
        tacticalGuild: 0
      },
      ringEnabled: {
        wallWood: true,
        moat: true,
        wallStone: true,
        wallIron: true
      },
      stats: {
        bestKills: 0,
        bestWorld: 1,
        bestDiff: 1,
        totalKills: 0,
        totalBosses: 0,
        totalRuns: 0,
        realmsCleared: 0,
        totalCrystals: 0,
        totalCrits: 0,
        totalSkillsCast: 0,
        totalGoldEarned: 0,
        totalTowerUpgrades: 0, guardUpgrades: 0,
        totalRunUpgrades: 0
      },
      tut: {
        upgraded: 0,
        builtTower: 0,
        usedSkill: 0,
        claimedBonus: 0,
        usedWallAid: 0,
        seenSkillHelp: 0,
        seenBonusHelp: 0,
        seenWallHelp: 0,
        seenTowerHelp: 0
      },
      tutV2: {
        ver: 5, guardBuy: false,
        completed: false,
        towers4: false,
        skillQ: false,
        skillW: false,
        skillE: false,
        atkUpg: false,
        defUpg: false,
        bonus: false,
        wallAid: false,
        metaWallsDone: false,
        metaShopDone: false,
        metaNudgeCount: 0,
        artTutDone: false,
        lowHpDefCount: 0
      },
      achTier: {},
      achNotified: {},
      claimedLeagues: {},
      leagueNotified: {},
      achievements: {},
      claimedAch: {},
      metaAdUsed: {},
      artAdUsed: {},
      history: [],
      activeRun: null,
      artifacts: {}, v7Hints: {}, bestiary: {}
    };
  },

  async connectPikabu() {
    // Прямые запуски (file://, прямой GitHub Pages) работают автономно; Пикабу открывает игру в iframe.
    if (window.top === window.self || window.gp) return;
    if (this._pkbInit) return this._pkbInit;
    const load = new Promise((resolve, reject) => {
      if (window.PkbSDK) return resolve();
      const script = document.createElement('script');
      script.src = 'https://games.pikabu.ru/sdk/sdk.js';
      script.async = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error('SDK unavailable'));
      document.head.append(script);
    });
    let timer;
    this._pkbInit = Promise.race([
      load.then(() => window.PkbSDK.init()),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('SDK timeout')), 10000); })
    ]).then(sdk => {
      if (!sdk?.player) throw new Error('Pikabu player unavailable');
      this.pkb = sdk;
      this._playerId = sdk.player.id;
      this.storageKey += '_pkb_' + this._playerId;
      sdk.on('storageSaveError', reason => this._cloudError(reason));
      sdk.on('userAuthorized', () => {
        if (!sdk.player || sdk.player.id !== this._playerId) {
          this._cloudBlocked = true;
          location.reload();
          return;
        }
        if (this.data && !this.data.playerName && sdk.player.name) {
          this.data.playerName = String(sdk.player.name).trim().slice(0, 16);
        }
        this.save();
        this._flushCloud(true);
        const g = window.BastiCore.Game;
        if (g) {
          if (typeof g.refreshMenuStats === 'function') g.refreshMenuStats();
          const recEl = document.getElementById('screen-records');
          if (recEl && !recEl.classList.contains('hidden') && typeof g.renderRecordsModal === 'function') {
            g.renderRecordsModal();
          }
        }
      });
      window.addEventListener('online', () => this._flushCloud(true));

    }).catch(err => {
      console.warn('Pikabu offline', err);
    }).finally(() => clearTimeout(timer));
    return this._pkbInit;
  },

  getPikabuProfile() {
    if (!this.pkb || !this.pkb.player) {
      return { isPikabu: false, isAuthorized: false, id: '', name: '', avatar: '' };
    }
    const p = this.pkb.player;
    return {
      isPikabu: true,
      isAuthorized: !!p.isAuthorized,
      id: p.id || '',
      name: p.name || '',
      avatar: p.avatar || ''
    };
  },

  async openPikabuAuth() {
    /* V175_FINAL_PIKABU_FIX_AUTH */
    if (!this.pkb || !this.pkb.auth || typeof this.pkb.auth.openAuthDialog !== 'function') return false;
    if (this.pkb.player && this.pkb.player.isAuthorized) return true;
    if (this._authOpening || this._adPlaying) return false;
    this._authOpening = true;
    const audio = window.BastiCore.Audio;
    const g = window.BastiCore.Game;
    const wrapper = document.getElementById('game-wrapper');
    const wasInert = wrapper ? wrapper.inert : false;
    if (wrapper) wrapper.inert = true;
    const wasPlaying = !!(g && g.state === 'playing');
    if (g && g.pointer) { g.pointer.active = false; g.pointer.id = null; }
    if (wasPlaying && g && typeof g.togglePause === 'function') g.togglePause(true);
    audio.setSystemMuted(true);
    try {
      await this.pkb.auth.openAuthDialog();
      return !!(this.pkb.player && this.pkb.player.isAuthorized);
    } catch (err) {
      console.warn('Pikabu auth dialog error', err);
      return false;
    } finally {
      if (wrapper) wrapper.inert = wasInert || !!document.getElementById('pkb-conflict-banner');
      this._authOpening = false;
      if (!document.hidden && !this._adPlaying && !document.querySelector('#rotate-hint-overlay:not(.hidden)')) {
        audio.setSystemMuted(false);
      }
    }
  },

  _showRevisionConflictOverlay() {
    if (document.getElementById('pkb-conflict-banner')) return;
    const T = k => window.BastiCore.I18N?.t ? window.BastiCore.I18N.t(k) : k;
    const en = window.BastiCore.I18N?.lang === 'en';
    const title = T('pkb_conflict_title') !== 'pkb_conflict_title'
      ? T('pkb_conflict_title')
      : (en ? 'PROGRESS UPDATED ON ANOTHER DEVICE' : 'ПРОГРЕСС ОБНОВЛЁН В ДРУГОЙ ВКЛАДКЕ');
    const sub = T('pkb_conflict_sub') !== 'pkb_conflict_sub'
      ? T('pkb_conflict_sub')
      : (en ? 'Reload the page to load the latest cloud save and continue safely.' : 'Перезагрузите страницу, чтобы загрузить актуальное облачное сохранение.');
    const btnTxt = T('pkb_reload_btn') !== 'pkb_reload_btn'
      ? T('pkb_reload_btn')
      : (en ? 'RELOAD PAGE' : 'ПЕРЕЗАГРУЗИТЬ');
    const div = document.createElement('div');
    div.id = 'pkb-conflict-banner';
    div.setAttribute('role', 'alertdialog');
    div.setAttribute('aria-modal', 'true');
    div.innerHTML = `<div class="pkb-conflict-card">
      <div class="pkb-conflict-title">${title}</div>
      <div class="pkb-conflict-sub">${sub}</div>
      <button type="button" class="big-play-btn pkb-reload-btn">${btnTxt}</button>
    </div>`;
    const btn = div.querySelector('button');
    if (btn) btn.addEventListener('click', () => location.reload());
    document.body.appendChild(div);
  },

  _cloudError(reason) {
    reason = reason?.reason || reason?.code || (typeof reason === 'string' ? reason : 'NETWORK_ERROR');
    if (reason === 'RATE_LIMIT') this._blockedUntil = Date.now() + 300000;
    if ((reason === 'NETWORK_ERROR' || reason === 'RATE_LIMIT' || reason === 'UNKNOWN') && !this._retryTimer && this._retryCount < 3) {
      this._retryTimer = setTimeout(() => {
        this._retryTimer = null;
        this._flushCloud(false);
      }, 10000 * 2 ** this._retryCount++);
    }
    if (reason === 'QUOTA_EXCEEDED' && !this._cloudBlocked) {
      this._cloudBlocked = true;
    }
    if (reason === 'REVISION_CONFLICT' && !this._cloudBlocked) {
      this._cloudBlocked = true;
      const g = window.BastiCore.Game;
      if (g && g.state === 'playing') g.togglePause(true);
      try { localStorage.removeItem(this.storageKey + ':pending'); } catch {}
      const wrapper = document.getElementById('game-wrapper');
      if (wrapper) wrapper.inert = true;
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      this._showRevisionConflictOverlay();
    }
    console.warn('Pikabu storage', reason);
  },

  // Keep the unconfirmed snapshot only against the cloud version it came from.
  _journal() {
    try {
      const key = this.storageKey + ':pending';
      if (this._dirty) localStorage.setItem(key, JSON.stringify({
        base: this._confirmed || null, sending: this._sending || null, raw: this._dirty
      }));
      else localStorage.removeItem(key);
    } catch {}
  },

  _scheduleCloudFlush(delayMs = 3500) {
    if (!this.pkb || this._cloudBlocked || !this._dirty || this._flushTimer) return;
    this._flushTimer = setTimeout(() => {
      this._flushTimer = null;
      this._flushCloud();
    }, delayMs);
  },

  async _flushCloud(urgent = false) {
    if (!this.pkb || this._cloudBlocked || !this._dirty || this._sending) return;
    if (!urgent && this._retryTimer) return;
    clearTimeout(this._flushTimer);
    this._flushTimer = null;
    const now = Date.now(), key = this.storageKey + ':flushes';
    try {
      const shared = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(shared)) this._flushLog = shared;
    } catch {}
    this._flushLog = this._flushLog.filter(ts => Number.isFinite(ts) && ts <= now && now - ts < 300000);
    const next = Math.max(this._blockedUntil || 0,
      urgent ? 0 : (this._flushLog[this._flushLog.length - 1] || 0) + this._minFlushGapMs,
      this._flushLog.length >= (urgent ? 95 : 85) ? this._flushLog[0] + 300001 : 0);
    if (now < next) return this._scheduleCloudFlush(next - now);
    this._flushLog.push(now);
    try { localStorage.setItem(key, JSON.stringify(this._flushLog)); } catch {}
    this._sending = this._dirty;
    this._journal();
    try {
      const result = await this.pkb.storage.flush();
      if (result?.success && !this._cloudBlocked) {
        this._confirmed = this._sending;
        if (this._dirty === this._sending) this._dirty = null;
        clearTimeout(this._retryTimer);
        this._retryTimer = null;
        this._retryCount = 0;
      } else this._cloudError(result?.reason || 'UNKNOWN');
    } catch (err) { this._cloudError(err); }
    finally {
      const changed = this._dirty && this._dirty !== this._sending;
      this._sending = null;
      if (!this._cloudBlocked) this._journal();
      if (changed) this._flushCloud();
    }
  },

  _sameSnapshot(raw, remote) {
    if (raw === this._confirmed) return true;
    if (!raw || !remote) return false;
    // Cloud storage can reorder object keys without changing any player data.
    const normalize = (_, value) => value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]])) : value;
    return JSON.stringify(JSON.parse(raw), normalize) === JSON.stringify(remote, normalize);
  },

  _savedProgress() {
    let local;
    try { local = localStorage.getItem(this.storageKey); } catch {}
    if (this.pkb) {
      try {
        const remote = this.pkb.storage.get('progress');
        this._confirmed = remote == null ? null : JSON.stringify(remote);
        try {
          const key = this.storageKey + ':pending';
          const pending = JSON.parse(localStorage.getItem(key));
          if (pending && pending.raw === local && JSON.parse(local)?.stats &&
              (this._sameSnapshot(pending.base, remote) || this._sameSnapshot(pending.sending, remote))) {
            this._migrateLocal = true;
            return local;
          }
          if (pending) localStorage.removeItem(key);
        } catch {}
        if (remote != null) {
          if (typeof remote !== 'object' || Array.isArray(remote) || !remote.stats) {
            throw new Error('Unrecognized cloud save');
          }
          const raw = JSON.stringify(remote);
          this._lastCloud = raw;
          try { localStorage.setItem(this.storageKey, raw); } catch {}
          return raw;
        }
        let hasRealProgress = false;
        if (local) {
          try {
            const p = JSON.parse(local);
            hasRealProgress = !!(p && ((p.bestWave || 1) > 1 || (p.crystals || 0) > 0 || (p.stats && p.stats.totalRuns > 0) || p.activeRun || (p.artifacts && Object.keys(p.artifacts).length > 0)));
          } catch {}
        }
        this._migrateLocal = hasRealProgress;
      } catch (err) {
        this._cloudBlocked = true;
        this._cloudError(err);
      }
    }
    return local;
  },

  async refreshAdAvailability(onDone, force = false) {
    /* V175_FINAL_PIKABU_FIX_PROBE */
    if (!this.pkb || this._adPlaying) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    if (this._adProbePromise) {
      await this._adProbePromise;
      if (typeof onDone === 'function') onDone();
      return;
    }
    const now = Date.now();
    if (!force && now - this._lastAdProbeTs < 7000) {
      if (typeof onDone === 'function') onDone();
      return;
    }
    this._lastAdProbeTs = now;
    const probe = async (ad) => {
      if (!ad?.isSupported) return false;
      let tm;
      try {
        return await Promise.race([
          ad.canShow(),
          new Promise(res => { tm = setTimeout(() => res(false), 3500); })
        ]);
      } catch {
        return false;
      } finally {
        clearTimeout(tm);
      }
    };
    this._adProbePromise = (async () => {
      try {
        this._pkbRewardedCanShow = await probe(this.pkb.ads?.rewarded);
      } catch {
        this._pkbRewardedCanShow = false;
      } finally {
        this._adProbePromise = null;
      }
    })();
    await this._adProbePromise;
    if (typeof onDone === 'function') onDone();
  },

  async _pikabuAd(type) {
    const ad = this.pkb.ads && this.pkb.ads[type];
    const audio = window.BastiCore.Audio;
    const game = window.BastiCore.Game;
    this._adPlaying = true;
    this._lastAdReason = '';
    if (game && game.pointer) { game.pointer.active = false; game.pointer.id = null; }
    const wrapper = document.getElementById('game-wrapper');
    const wasInert = wrapper ? wrapper.inert : false;
    if (wrapper) wrapper.inert = true;
    try {
      audio.setSystemMuted(true);
      if (!ad?.isSupported || document.hidden) {
        this._lastAdReason = 'UNAVAILABLE';
        if (type === 'rewarded') this._pkbRewardedCanShow = false;
        return false;
      }
      let timer;
      try {
        const available = await Promise.race([
          ad.canShow(),
          new Promise(resolve => { timer = setTimeout(() => resolve(false), 4500); })
        ]);
        if (!available || document.hidden) {
          this._lastAdReason = 'UNAVAILABLE';
          if (type === 'rewarded') this._pkbRewardedCanShow = false;
          return false;
        }
      } finally { clearTimeout(timer); }

      const result = await ad.show();
      const rendered = result?.rendered === true;
      // Ключевое правило: ЛЮБОЙ показанный ролик (включая Rewarded) сбрасывает 3-минутный кулдаун Fullscreen!
      if (rendered) {
        this._lastFullscreenTs = Date.now();
        try { localStorage.setItem(this.storageKey + ':adTime', this._lastFullscreenTs); } catch {}
        if (type === 'rewarded') this._pkbRewardedCanShow = true;
      } else {
        this._lastAdReason = result?.reason || 'UNAVAILABLE';
        if (type === 'rewarded') {
          const transient = result?.reason === 'IN_PROGRESS' || result?.reason === 'UI_BUSY';
          if (!transient) this._pkbRewardedCanShow = false;
          this._lastAdProbeTs = 0;
        }
        console.warn('Pikabu ad not rendered:', result?.reason);
        return false;
      }

      if (type === 'rewarded') {
        const ok = result?.reward === true;
        if (!ok) this._lastAdReason = 'NOT_COMPLETED';
        return ok;
      }
      return true;
    } catch (err) {
      this._lastAdReason = 'UNAVAILABLE';
      if (type === 'rewarded') this._pkbRewardedCanShow = false;
      console.warn('Pikabu ad unavailable', err);
      return false;
    } finally {
      if (wrapper) wrapper.inert = wasInert || !!document.getElementById('pkb-conflict-banner');
      this._adPlaying = false;
      if (game) game.lastTime = performance.now();
      if (!document.hidden && !document.querySelector('#rotate-hint-overlay:not(.hidden)')) audio.setSystemMuted(false);
    }
  },

  init() {
    this.gp = this.pkb ? null : window.gp || null;
    if (this.pkb) {
      this._initTs = Infinity;
      try { this._lastFullscreenTs = Number(localStorage.getItem(this.storageKey + ':adTime')) || 0; } catch {}
    }
    else this._initTs = Date.now();
    const defLang = 'ru';
    this.data = this.makeDefaultData(defLang, false, false, 1.0, 0.72);

    try {
      const raw = this._savedProgress();
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = this.makeDefaultData(defLang, false, false, 1.0, 0.72);
        this.data = Object.assign({}, base, parsed);
        const count = v => Number.isSafeInteger(v) && v >= 0 ? v : 0;
        this.data.crystals = count(parsed.crystals);
        const chest = parsed.royalChest;
        if (chest && Number.isSafeInteger(chest.date) && Number.isInteger(chest.day) && chest.day >= 1 && chest.day <= 7) {
          this.data.royalChest = { date: chest.date, day: chest.day, pending: count(chest.pending), gold: count(chest.gold), gems: count(chest.gems) };
        } else delete this.data.royalChest;
        this.data.introSeen = parsed.introSeen === true; this.data.seenBoss1 = parsed.seenBoss1 === true;
        this.data.meta = Object.assign(base.meta, parsed.meta || {});
        this.data.ringEnabled = Object.assign(base.ringEnabled, parsed.ringEnabled || {});
        this.data.stats = Object.assign(base.stats, parsed.stats || {});
        this.data.tut = Object.assign(base.tut, parsed.tut || {});
        this.data.tutV2 = Object.assign(base.tutV2, parsed.tutV2 || {});
        this.data.achTier = Object.assign({}, parsed.achTier || {});
        this.data.achNotified = Object.assign({}, parsed.achNotified || {});
        this.data.claimedLeagues = Object.assign({}, parsed.claimedLeagues || {});
        this.data.leagueNotified = Object.assign({}, parsed.leagueNotified || {});
        this.data.achievements = Object.assign({}, parsed.achievements || {});
        this.data.claimedAch = Object.assign({}, parsed.claimedAch || {});
        this.data.metaAdUsed = Object.assign({}, parsed.metaAdUsed || {});
        this.data.artAdUsed = Object.assign({}, parsed.artAdUsed || {});
        this.data.history = Array.isArray(parsed.history) ? parsed.history.slice(0, 10) : [];
        this.data.activeRun = (parsed.activeRun && typeof parsed.activeRun === 'object' && Number.isSafeInteger(parsed.activeRun.wave) && parsed.activeRun.wave >= 1 && Number.isFinite(parsed.activeRun.player?.hp) && parsed.activeRun.player.hp > 0 && parsed.activeRun.upgrades && typeof parsed.activeRun.upgrades === 'object')
          ? parsed.activeRun
          : null;
        if (this.data.activeRun) {
          for (const key of ['runGold', 'runCrystals', 'kills']) this.data.activeRun[key] = count(this.data.activeRun[key]);
        }
        this.data.artifacts = {};
        for (let i = 1; i <= 25; i++) {
          const id = 'art_w' + i, rank = Number(parsed.artifacts?.[id]);
          if (Number.isInteger(rank) && rank > 0) this.data.artifacts[id] = Math.min(30, rank);
        }
        this.data.v7Hints = { ...parsed.v7Hints };
        this.data.bestiary = (parsed.bestiary && typeof parsed.bestiary === 'object' && !Array.isArray(parsed.bestiary))
          ? parsed.bestiary
          : {};

        for (const key of ['totalGoldEarned', 'totalCrystals', 'totalRuns', 'realmsCleared']) {
          this.data.stats[key] = count(this.data.stats[key]);
        }
        const mm = this.data.meta;
        for (const key of Object.keys(mm)) mm[key] = count(mm[key]);
        if (mm.fireDrone > 0 && !mm.wallWood)    { mm.wallWood  = mm.fireDrone;   mm.fireDrone = 0; }
        if (mm.magnetDrone > 0 && !mm.wallStone) { mm.wallStone = mm.magnetDrone; mm.magnetDrone = 0; }
        if (mm.repairDrone > 0 && !mm.wallIron)  { mm.wallIron  = mm.repairDrone; mm.repairDrone = 0; }

        if (!parsed.achTier && parsed.claimedAch) {
          const cl = parsed.claimedAch;
          const kTier = (cl.kills_25 ? 1 : 0) + (cl.kills_250 ? 1 : 0) + (cl.kills_1000 ? 1 : 0);
          const bTier = (cl.boss_1 ? 1 : 0) + (cl.boss_5 ? 1 : 0);
          const wTier = (cl.wave_11 ? 1 : 0) + (cl.wave_25 ? 1 : 0) + (cl.diff_2 ? 1 : 0);
          if (kTier) this.data.achTier.kills = kTier;
          if (bTier) this.data.achTier.bosses = bTier;
          if (wTier) this.data.achTier.waves = wTier;
          if (cl.walls_3) this.data.achTier.walls = 1;
          if (cl.turrets_4) this.data.achTier.towers = 1;
        }

        const realmCount = window.BastiCore.Game?.WORLDS?.length || 25;
        const syncRealm = (obj, wave, worldKey, diffKey) => {
          const ws = Math.floor((wave - 1) / 10);
          obj[worldKey] = (ws % realmCount) + 1;
          obj[diffKey] = Math.floor(ws / realmCount) + 1;
        };
        this.data.history = this.data.history.filter(h => h && Number.isSafeInteger(h.wave) && h.wave > 0);
        this.data.history.forEach(h => syncRealm(h, h.wave, 'world', 'diff'));
        this.data.bestWave = Math.max(Number.isSafeInteger(parsed.bestWave) ? parsed.bestWave : 1,
          1, ...this.data.history.map(h => h.wave));
        syncRealm(this.data.stats, this.data.bestWave, 'bestWorld', 'bestDiff');
        const derivedUnlocked = (this.data.stats.bestDiff || 1) >= 2
          ? realmCount
          : Math.max(1, Math.min(realmCount, Math.floor((this.data.bestWave - 1) / 10) + 1));
        const savedUnlocked = Number.isInteger(parsed.unlockedWorld) ? parsed.unlockedWorld : 1;
        this.data.unlockedWorld = Math.max(derivedUnlocked, Math.min(realmCount, Math.max(1, savedUnlocked)));
      }
    } catch (e) {}

    window.BastiCore.I18N.setLang(this.data.lang);
    window.BastiCore.Audio.setSfxVolume(this.data.sfxVolume);
    window.BastiCore.Audio.setMuted(this.data.sfxMuted);
    window.BastiCore.Audio.setMusicVolume(this.data.musicVolume);
    window.BastiCore.Audio.setMusicMuted(this.data.musicMuted);

    const onAppBackground = () => {
      window.BastiCore.Audio.setSystemMuted(true);
      const now = Date.now();
      if (now - this._lastBgTs < 250) return;
      this._lastBgTs = now;
      if (window.BastiCore.Game) {
        if (window.BastiCore.Game.pointer) {
          window.BastiCore.Game.pointer.active = false;
          window.BastiCore.Game.pointer.id = null;
        }
        if (typeof window.BastiCore.Game.saveActiveRun === 'function') window.BastiCore.Game.saveActiveRun();
        if (window.BastiCore.Game.state === 'playing' && !this._adPlaying && !this._authOpening) {
          window.BastiCore.Game.togglePause(true);
        }
        this._flushCloud(true);
      }
    };

    const onAppForeground = () => {
      if (!document.hidden && !this._adPlaying && !this._authOpening) {
        window.BastiCore.Audio.setSystemMuted(false);
      }
    };

    if (this.pkb && !this._cloudBlocked && this._migrateLocal) { this.save(); this._flushCloud(); }
    this._onBgHandler = onAppBackground;
    this._onFgHandler = onAppForeground;
    this._bindGP(this.gp || window.gp);
    const prevOnGPInit = window.onGPInit;
    window.onGPInit = gp => {
      this._bindGP(gp || window.gp);
      if (typeof prevOnGPInit === 'function') {
        try { prevOnGPInit(gp); } catch (e) {}
      }
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) onAppBackground();
      else onAppForeground();
    });
    window.addEventListener('blur', onAppBackground);
    window.addEventListener('pagehide', onAppBackground);
    window.addEventListener('beforeunload', () => {
      if (window.BastiCore.Game && typeof window.BastiCore.Game.saveActiveRun === 'function') {
        window.BastiCore.Game.saveActiveRun();
      }
      this._flushCloud(true);
    });
    document.addEventListener('freeze', onAppBackground);
    window.addEventListener('focus', onAppForeground);
    window.addEventListener('pageshow', () => {
      if (!document.hidden) onAppForeground();
    });
  },

  _pruneIfOversized(raw) {
    try {
      const byteLen = typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(raw).byteLength
        : raw.length * 2;
      if (byteLen <= 175000) return raw;
      if (this.data.achNotified) this.data.achNotified = {};
      if (Array.isArray(this.data.history) && this.data.history.length > 5) {
        this.data.history = this.data.history.slice(0, 5);
      }
      return JSON.stringify(this.data);
    } catch {
      return raw;
    }
  },

  save() {
    let raw = JSON.stringify(this.data);
    raw = this._pruneIfOversized(raw);
    try { localStorage.setItem(this.storageKey, raw); } catch {}
    if (!this.pkb?.player || this._cloudBlocked || this.pkb.player.id !== this._playerId || raw === this._lastCloud) return;
    try {
      const progress = JSON.parse(raw);
      const all = { ...this.pkb.storage.getAll?.(), progress };
      if (new TextEncoder().encode(JSON.stringify(all)).length > 200000) {
        console.warn('Pikabu save exceeds quota');
        return;
      }
      this.pkb.storage.set('progress', progress);
      this._lastCloud = this._dirty = raw;
      this._journal();
      this._scheduleCloudFlush(3500);
    } catch (err) { this._cloudError(err); }
  },

  resetProgress() {
    const d = this.data || {};
    try {
      localStorage.removeItem(this.storageKey);
    } catch (e) {}
    this.data = this.makeDefaultData(d.lang || 'ru', d.sfxMuted, d.musicMuted, d.sfxVolume, d.musicVolume);
    this.save();
    this._flushCloud(true);
    try {
      const gp = this.getGP();
      if (gp && gp.player && typeof gp.player.reset === 'function') {
        gp.player.reset();
      }
    } catch (e) {}
  },

  hasOnlineLeaderboard() {
    const gp = this.getGP();
    return !!(gp && gp.leaderboard && typeof gp.leaderboard.open === 'function');
  },

  submitScore(wave, kills) {
    try {
      const gp = this.getGP();
      if (gp && gp.leaderboard && typeof gp.leaderboard.publishRecord === 'function') {
        gp.leaderboard.publishRecord({
          tag: 'best_wave',
          variant: 'main',
          override: false,
          record: { wave: wave, kills: kills }
        });
      }
    } catch (e) {}
  },

  unlockPortalAchievement(tag) {
    try {
      const gp = this.getGP();
      if (gp && gp.achievements && typeof gp.achievements.unlock === 'function') {
        gp.achievements.unlock({ tag });
      }
    } catch (e) {}
  },

  openPortalLeaderboard() {
    try {
      const gp = this.getGP();
      if (gp && gp.leaderboard && typeof gp.leaderboard.open === 'function') {
        gp.leaderboard.open({ tag: 'best_wave' });
        return true;
      }
    } catch (e) {}
    return false;
  },

  isLocalPreview() {
    return location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+)$/.test(location.hostname);
  },

  canShowRewarded() {
    if (this._adPlaying || this._authOpening || this._cloudBlocked) return false;
    if (this.pkb) return !!(this.pkb.ads?.rewarded?.isSupported && this._pkbRewardedCanShow !== false);
    const gp = this.getGP();
    if (gp) {
      return typeof gp.ads?.showRewardedVideo === 'function' && gp.ads.isRewardedAvailable !== false;
    }
    return this.isLocalPreview();
  },

  showRewardedVideo(tag) {
    if (!this.canShowRewarded()) {
      this._lastAdReason = 'UNAVAILABLE';
      return Promise.resolve(false);
    }
    if (this.pkb) return this._pikabuAd('rewarded');
    const au = window.BastiCore.Audio;
    this._adPlaying = true;
    this._lastAdReason = '';
    if (au && typeof au.setSystemMuted === 'function') au.setSystemMuted(true);
    this.gameplayStop();

    const finish = ok => {
      this._adPlaying = false;
      this._lastFullscreenTs = Date.now();
      if (!ok) this._lastAdReason = 'NOT_COMPLETED';
      if (!document.hidden && au && typeof au.setSystemMuted === 'function') {
        au.setSystemMuted(false);
      }
      return !!ok;
    };

    const gp = this.getGP();
    if (gp && gp.ads && typeof gp.ads.showRewardedVideo === 'function') {
      try {
        const res = gp.ads.showRewardedVideo({ tag });
        if (res && typeof res.then === 'function') {
          return res.then(ok => finish(ok === true)).catch(() => finish(false));
        }
        return Promise.resolve(finish(res === true));
      } catch (e) {
        return Promise.resolve(finish(false));
      }
    }

    return new Promise(resolve => {
      const ov = document.getElementById('ad-demo-overlay');
      const fill = document.getElementById('ad-demo-fill');
      const lbl = document.getElementById('ad-demo-timer');
      if (!ov) {
        setTimeout(() => resolve(finish(true)), 400);
        return;
      }
      ov.classList.remove('hidden');
      const durMs = 1500;
      const t0 = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - t0) / durMs);
        if (fill) fill.style.width = (p * 100).toFixed(1) + '%';
        if (lbl) lbl.textContent = Math.max(0, ((durMs - (now - t0)) / 1000)).toFixed(1) + 's';
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          ov.classList.add('hidden');
          resolve(finish(true));
        }
      };
      requestAnimationFrame(tick);
    });
  },

  canShowFullscreen(forceTest) {
    if (this._adPlaying || this._authOpening || this._cloudBlocked) return false;
    if (!forceTest || this.pkb) {
      const now = Date.now();
      if ((now - (this._initTs || 0)) < (this.fullscreenGraceMs || 120000)) return false;
      if ((now - (this._lastFullscreenTs || 0)) < (this.fullscreenCooldownMs || 180000)) return false;
    }
    if (this.pkb) return !!this.pkb.ads?.fullscreen?.isSupported;
    const gp = this.getGP();
    if (gp) {
      return typeof gp.ads?.showFullscreen === 'function' && gp.ads.isFullscreenAvailable !== false;
    }
    return this.isLocalPreview();
  },

  showFullscreen(tag, forceTest) {
    if (!this.canShowFullscreen(forceTest)) return Promise.resolve(false);
    if (this.pkb) return this._pikabuAd('fullscreen');
    const au = window.BastiCore.Audio;
    this._adPlaying = true;
    this._lastFullscreenTs = Date.now();
    if (au && typeof au.setSystemMuted === 'function') au.setSystemMuted(true);
    this.gameplayStop();

    const finish = ok => {
      this._adPlaying = false;
      this._lastFullscreenTs = Date.now();
      if (!document.hidden && au && typeof au.setSystemMuted === 'function') {
        au.setSystemMuted(false);
      }
      return !!ok;
    };

    const gp = this.getGP();
    if (gp && gp.ads && typeof gp.ads.showFullscreen === 'function') {
      try {
        const res = gp.ads.showFullscreen({ tag: tag || 'between_runs' });
        if (res && typeof res.then === 'function') {
          return res.then(() => finish(true)).catch(() => finish(false));
        }
        return Promise.resolve(finish(true));
      } catch (e) {
        return Promise.resolve(finish(false));
      }
    }

    return new Promise(resolve => {
      const ov = document.getElementById('ad-demo-overlay');
      const fill = document.getElementById('ad-demo-fill');
      const lbl = document.getElementById('ad-demo-timer');
      const titleEl = ov ? ov.querySelector('.ad-demo-kicker') : null;
      const subEl = ov ? ov.querySelector('.ad-demo-sub') : null;
      if (!ov) {
        setTimeout(() => resolve(finish(true)), 350);
        return;
      }
      const T = k => window.BastiCore.I18N.t(k);
      const prevTitle = titleEl ? titleEl.textContent : '';
      const prevSub = subEl ? subEl.textContent : '';
      if (titleEl) titleEl.textContent = T('ad_fs_title');
      if (subEl) subEl.textContent = T('ad_fs_sub');

      ov.classList.remove('hidden');
      const durMs = 1200;
      const t0 = performance.now();
      const tick = now => {
        const p = Math.min(1, (now - t0) / durMs);
        if (fill) fill.style.width = (p * 100).toFixed(1) + '%';
        if (lbl) lbl.textContent = Math.max(0, ((durMs - (now - t0)) / 1000)).toFixed(1) + 's';
        if (p < 1) {
          requestAnimationFrame(tick);
        } else {
          ov.classList.add('hidden');
          if (titleEl) titleEl.textContent = prevTitle || T('ad_demo_title');
          if (subEl) subEl.textContent = prevSub || T('ad_demo_sub');
          resolve(finish(true));
        }
      };
      requestAnimationFrame(tick);
    });
  },

  testFullscreenAd() {
    return this.showFullscreen('manual_test', true);
  },

  gameStart() {
    /* V175_FINAL_PIKABU_FIX_START */
    if (this.pkb) {
      if (this._pkbStarted) return;
      this._pkbStarted = true;
      this._initTs = Date.now();
      let startP = Promise.resolve();
      try { startP = Promise.resolve(this.pkb.gameStarted()).catch(console.warn); } catch (err) { console.warn(err); }
      startP.finally(() => {
        this.refreshAdAvailability(() => {
          const g = window.BastiCore.Game;
          if (!g) return;
          const m = document.getElementById('screen-meta');
          if (m && !m.classList.contains('hidden')) g.renderMetaShop();
          if (g.state === 'gameover') g._refreshDoubleAdBtn();
        }, true);
      });
      return;
    }
    const gp = this.getGP();
    if (gp && typeof gp.gameStart === 'function') gp.gameStart();
  },
  gameplayStart() {
    const gp = this.getGP();
    if (gp && typeof gp.gameplayStart === 'function') gp.gameplayStart();
  },
  gameplayStop() {
    const gp = this.getGP();
    if (gp && typeof gp.gameplayStop === 'function') gp.gameplayStop();
  }
};
