// The adviser & 25-Realm Boss Threat Stories. No wall-clock callbacks survive a restart.
window.BastiCore.Steward = (() => {
  const B = window.BastiCore;
  const byId = id => document.getElementById(id);
  const t = key => B.I18N.t(key);
  const CHAT_COUNT = 10;
  let page, pages, storyDone, line, pending, lastAward, nextChat, lowHP, cooldown, duration, delayed, arrivalDelay, lastChatIdx;

  function reset() {
    const toastStack = byId('game-toast-stack');
    if (toastStack) toastStack.replaceChildren();
    pending = null;
    storyDone = null;
    pages = [];
    page = 0;
    lastAward = 0;
    lowHP = false;
    nextChat = 46;
    duration = cooldown = 0;
    delayed = '';
    arrivalDelay = 0;
    lastChatIdx = -1;
    if (line) {
      line.classList.add('hidden');
      line.classList.remove('fading');
    }
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = byId(id);
      if (el) el.inert = false;
    });
  }

  /* V172_PORTRAITS_NO_CP */
  // Center the visible art, excluding transparent padding above horns and weapons.
  const portraitLift = [-6.4, -6.2, -9.5, -7.4, -8.0, -10.6, -8.6, -7.5, -6.0, -6.2, -8.1, -13.0, -10.3, -9.9, -2.6, -1.6, -15.7, -9.9, -11.2, -4.0, -0.3, -6.0, -11.7, -5.5, -4.3];
  function _bossStoryPages(worldIdx) {
    const list = B.BossStories || [];
    const safeIdx = ((worldIdx || 0) % 25 + 25) % 25;
    const st = list[safeIdx];
    if (!st) return [];
    const lang = B.I18N.lang === 'en' ? 'en' : 'ru';
    const lines = st[lang] || st.ru;
    const bossMeta = B.Game.getWorldBossMeta(safeIdx);
    const bossName = t(bossMeta ? bossMeta.nameKey : 'boss_name');
    const worldName = t('world_' + safeIdx);
    const realmLabel = t('world_short') + ' ' + (safeIdx + 1) + ' • ' + worldName;
    const boss = {
      speaker: 'boss', lift: portraitLift[safeIdx], scale: 1.04, title: bossName, badge: realmLabel,
      img: 'assets/icons/boss_portrait_w' + (safeIdx + 1) + '.webp?v=134',
      fallback: 'assets/sprites/' + st.sprite + '?v=86'
    };
    const aldricSrc = 'assets/icons/npc_servant.webp?v=67';
    return [
      { ...boss, text: lines[0] },
      { ...boss, text: lines[1] },
      { speaker: 'steward', title: t('steward_name'), badge: realmLabel, img: aldricSrc, text: lines[2] }
    ];
  }

  function showPage() {
    const cur = pages[page];
    if (!cur) return;
    const overlay = byId('screen-intro');
    overlay.classList.toggle('at-dawn', !!cur.finale);
    overlay.setAttribute('aria-labelledby', cur.finale ? 'dawn-title' : 'story-title');
    if (cur.finale) {
      byId('dawn-ok').focus({preventScroll:true});
      return;
    }
    const card = overlay ? overlay.querySelector('.royal-card') : null;
    const imgEl = overlay ? overlay.querySelector('.royal-portrait img') : null;
    const titleEl = byId('story-title');
    const badgeEl = byId('story-realm-badge');
    const pageEl = byId('story-page');
    const nextBtn = byId('btn-story-next');
    const progEl = overlay ? overlay.querySelector('.story-progress') : null;

    if (card) card.classList.toggle('is-boss-turn', cur.speaker === 'boss');
    if (imgEl) {
      imgEl.style.setProperty('--portrait-lift', (cur.lift || 0) + '%');
      imgEl.style.setProperty('--portrait-scale', String(cur.speaker === 'boss' ? (cur.scale || 1) : 1));
    }
    if (imgEl && cur.img && imgEl.dataset.portrait !== cur.img) {
      imgEl.dataset.portrait = cur.img;
      imgEl.onerror = cur.fallback ? () => {
        imgEl.onerror = null;
        imgEl.style.setProperty('--portrait-lift', '0%');
        imgEl.src = cur.fallback;
      } : null;
      imgEl.src = cur.img;
    }
    if (titleEl) titleEl.textContent = cur.title;
    if (badgeEl) {
      if (cur.badge) {
        badgeEl.textContent = cur.badge;
        badgeEl.classList.remove('hidden');
      } else {
        badgeEl.classList.add('hidden');
      }
    }
    if (pageEl) pageEl.textContent = cur.text;
    if (nextBtn) nextBtn.textContent = t(page === pages.length - 1 ? 'play' : 'story_next');
    if (progEl) {
      progEl.innerHTML = pages.map((_, i) => '<i' + (i === page ? ' class="on"' : '') + '></i>').join('');
    }
    if (B.Panels && typeof B.Panels.fit === 'function') B.Panels.fit();
  }

  function openSequence(seq, onFinish) {
    if (!seq || !seq.length) {
      if (typeof onFinish === 'function') onFinish();
      return;
    }
    pages = seq;
    page = 0;
    storyDone = onFinish || null;
    B.Game.state = 'intro';
    if (B.Game.pointer) { B.Game.pointer.active = false; B.Game.pointer.id = null; }
    B.Game.hideTutorialHand();
    B.Game.hideSkillTooltip();
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = byId(id);
      if (el) el.inert = true;
    });
    B.SDK.gameplayStop();
    B.Audio.setMusicDucked(true);
    byId('screen-intro').classList.remove('hidden');
    showPage();
    byId('btn-story-next').focus({ preventScroll: true });
  }

  function intro() {
    const aldricSrc = 'assets/icons/npc_servant.webp?v=67';
    const open = [
      { speaker: 'steward', title: t('steward_name'), badge: '', img: aldricSrc, text: t('story_0') },
      { speaker: 'steward', title: t('steward_name'), badge: '', img: aldricSrc, text: t('story_1') },
      { speaker: 'steward', title: t('steward_name'), badge: '', img: aldricSrc, text: t('story_2') }
    ].concat(_bossStoryPages(0));
    openSequence(open, () => {
      B.SDK.data.introSeen = true;
      B.SDK.data.seenBoss1 = true;
      B.SDK.save();
      B.Game.startRun();
    });
  }

  function introBoss1() {
    openSequence(_bossStoryPages(0), () => {
      B.SDK.data.seenBoss1 = true;
      B.SDK.save();
      B.Game.startRun();
    });
  }

  function showRealmStory(worldIdx, onFinish) {
    const seq = _bossStoryPages(worldIdx);
    if (!seq.length) {
      if (typeof onFinish === 'function') onFinish();
      return;
    }
    openSequence(seq, onFinish);
  }

  function showFinale(onFinish) {
    const en = B.I18N.lang === 'en';
    const art = byId('dawn-art');
    art.onerror = () => { art.style.display = 'none'; };
    art.style.display = '';
    art.src = 'assets/map/kingdom_dawn.webp?v=2';
    byId('dawn-title').textContent = en ? 'A NEW DAWN' : 'РАССВЕТ НАД КОРОЛЕВСТВОМ';
    byId('dawn-text').textContent = en
      ? 'From the Emerald Meadows to Eclipse Gate, the bells ring in your honour. You saved the kingdom. Long live the King!'
      : 'От Изумрудных лугов до Врат Затмения в вашу честь звонят колокола. Вы спасли королевство. Да здравствует король!';
    byId('dawn-ok').textContent = en ? 'OK' : 'Хорошо';
    openSequence([{
      speaker: 'steward', title: t('steward_name'), img: 'assets/icons/npc_servant.webp?v=67',
      badge: en ? 'VICTORY' : 'ПОБЕДА',
      text: en ? 'Your Majesty, the rift is sealed. All 25 realms are free! Look down at the square. Your people have come to thank you.'
               : 'Ваше Величество, разлом закрыт. Все 25 миров свободны! Взгляните на площадь. Люди пришли поблагодарить вас.'
    }, {finale:true}], onFinish);
  }

  function finishCampaign(tier, launch) {
    showFinale(() => {
      // Clear this flag in the same save as the one-time prestige reward.
      if (B.SDK.data.activeRun) delete B.SDK.data.activeRun.pendingFinale;
      B.Game.showPrestigeModal(tier, () => B.WorldMap.journey(1, tier, launch));
    });
  }

  function advance(skip) {
    if (B.Game.state !== 'intro') return;
    if (skip && pages[page]?.finale) return;
    if (!skip && !pages[page]?.finale) {
      if (page + 1 < pages.length) B.Audio.playPageTurn();
      else B.Audio.playClick();
    }
    if ((!skip || pages[page + 1]?.finale) && ++page < pages.length) return showPage();
    byId('screen-intro').classList.add('hidden');
    const cb = storyDone;
    storyDone = null;
    pages = [];
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = byId(id);
      if (el) el.inert = false;
    });
    if (typeof cb === 'function') cb();
  }

  function handleKey(k) {
    const el = byId('screen-intro');
    if (!el || el.classList.contains('hidden')) return false;
    if (k === 'escape') {
      B.Audio.playClick();
      advance(true);
      return true;
    }
    if (k === 'enter' || k === ' ') {
      advance(false);
      return true;
    }
    return false;
  }

  function speak(key, important = false) {
    if (!line || B.Game.state !== 'playing' || (!important && cooldown > 0)) return;
    if (delayed && (key.startsWith('spec_') || key === 'barrel' || key === 'cards' || key === 'event')) arrivalDelay = 8;
    if (key === 'guard') delayed = null;
    const msg = t('steward_' + key);
    if (!msg || msg === 'steward_' + key) return;
    const span = line.querySelector('span');
    if (span) span.textContent = msg;
    line.classList.remove('hidden', 'fading');

    if (key === 'win') {
      duration = 4.6;
      cooldown = 24;
    } else if (key === 'boss' || key === 'low') {
      duration = Math.max(6.4, Math.min(8.8, 3.8 + msg.length * 0.055));
      cooldown = 24;
    } else {
      duration = Math.max(7.6, Math.min(10.8, 4.4 + msg.length * 0.064));
      cooldown = important ? 26 : 48;
    }
  }

  function arrival(index, wave) {
    if (line) line.classList.add('hidden');
    duration = 0;
    cooldown = 0;
    const count = B.Game.WORLDS.length;
    const safeIdx = ((index || 0) % count + count) % count;
    delayed = wave === 1
      ? 'first'
      : ((safeIdx === 0 && B.Game.difficultyTier >= 2) ? 'prestige' : ('world_' + safeIdx));
    arrivalDelay = wave > 1 ? 2.4 : 0.85;
    nextChat = 46 + Math.random() * 18;
  }

  function tick(dt) {
    const game = B.Game;
    if (!game || !game.player) return;
    cooldown = Math.max(0, cooldown - dt);
    if (duration > 0) {
      duration -= dt;
      if (duration <= 0) {
        if (line) line.classList.add('hidden');
      } else if (duration < 0.45) {
        if (line) line.classList.add('fading');
      }
    }
    const ratio = game.player.hp / Math.max(1, game.player.maxHp);
    if (ratio > 0.50) lowHP = false;
    if (!lowHP && ratio < 0.35) {
      lowHP = true;
      delayed = '';
      arrivalDelay = 0;
      speak('low', true);
    } else if (delayed) {
      arrivalDelay -= dt;
      if (arrivalDelay <= 0) {
        speak(delayed, true);
        delayed = '';
      }
    }
    nextChat -= dt;
    if (nextChat <= 0 && !cooldown && !delayed && duration <= 0) {
      nextChat = 60 + Math.random() * 26;
      let idx = Math.floor(Math.random() * CHAT_COUNT);
      if (idx === lastChatIdx) idx = (idx + 1) % CHAT_COUNT;
      lastChatIdx = idx;
      speak('chat_' + idx, false);
    }
  }

  function refreshActions() {
    const double = byId('btn-realm-double');
    if (double) double.classList.toggle('hidden', !B.SDK.canShowRewarded());
    const claimBtn = byId('btn-realm-claim');
    if (claimBtn) claimBtn.disabled = !!B.Game._adBusy;
    if (double) double.disabled = !!B.Game._adBusy;
  }

  function clearRealm() {
    const game = B.Game;
    if ((game.state !== 'playing' && game.state !== 'realm_outro') || game.wave % 10 || game.wave <= lastAward || pending) return;
    pending = { wave: game.wave, ...game.getRealmReward(game.wave) };
    game.state = 'realm';
    game.shakeTime = 0;
    game.shakePower = 0;
    game.deathAnims = [];
    game.bossDeathFx = [];
    game.victoryFx = null;
    game.pointer.active = false;
    game.pointer.id = null;
    game.cancelPlacement();
    game.clearFocusTarget(false);
    game.hideTutorialHand();
    game.hideSkillTooltip();
    game.hideWorldStageBanner();
    game.collectPendingLoot();
    const toastStack = byId('game-toast-stack');
    if (toastStack) toastStack.replaceChildren();
    game.updateHUD();
    if (line) line.classList.add('hidden');
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = byId(id);
      if (el) el.inert = true;
    });
    B.SDK.gameplayStop();
    B.Audio.setMusicDucked(true);
    byId('realm-completed').textContent = t(game.WORLDS[game.worldIdx].nameKey) +
      (game.difficultyTier > 1 ? ' ×' + game.difficultyTier : '');
    B.V7.victory(game);
    byId('realm-gold').textContent = '+' + game.formatNum(pending.gold);
    byId('realm-crystals').textContent = '+' + game.formatNum(pending.crystals);
    refreshActions();
    B.SDK.refreshAdAvailability?.(() => refreshActions());
    byId('screen-realm').classList.remove('hidden');
    byId('btn-realm-claim').focus({ preventScroll: true });
  }

  async function claim(double) {
    const game = B.Game;
    const prize = pending;
    if (!prize || game.state !== 'realm' || game._adBusy || prize.wave !== game.wave) return;
    if (double) {
      if (!B.SDK.canShowRewarded()) return refreshActions();
      game._adBusy = true;
      refreshActions();
      let success = false;
      try {
        success = await B.SDK.showRewardedVideo('world_clear');
      } catch (_) {}
      if (pending !== prize || game.state !== 'realm') return;
      game._adBusy = false;
      refreshActions();
      if (!success) {
        const unav = B.SDK._lastAdReason && B.SDK._lastAdReason !== 'NOT_COMPLETED';
        game.showToast(t(unav ? 'ad_unavail_title' : 'ad_not_done_title'), t(unav ? 'ad_unavail_sub' : 'ad_not_done_sub'), 'info');
        refreshActions();
        return;
      }
    }
    pending = null;
    lastAward = prize.wave;
    const factor = double ? 2 : 1;
    const goldGain = prize.gold * factor;
    const crysGain = prize.crystals * factor;
    game.creditLoot('gold', goldGain);
    game.creditLoot('crystal', crysGain);
    const nextWave = prize.wave + 1;
    B.SDK.data.stats.realmsCleared++;
    game.wave = nextWave;
    game.pendingDraft = true;
    if (typeof game.saveActiveRun === 'function') game.saveActiveRun();
    if (prize.wave % (game.WORLDS.length * 10) === 0 && B.SDK.data.activeRun) {
      B.SDK.data.activeRun.pendingFinale = true;
    }
    B.SDK.save();
    B.SDK._flushCloud();
    B.Audio.playChestReward();
    byId('screen-realm').classList.add('hidden');
    game.updateHUD();
    const worldsCount = Math.max(1, (game.WORLDS && game.WORLDS.length) || 25);
    const prevDiff = Math.floor(Math.floor((prize.wave - 1) / 10) / worldsCount) + 1;
    const nextDiff = Math.floor(Math.floor((nextWave - 1) / 10) / worldsCount) + 1;
    const nextWorldIdx = Math.floor((nextWave - 1) / 10) % worldsCount;

    const launchNextWave = () => {
      ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
        const el = byId(id);
        if (el) el.inert = false;
      });
      game.state = 'playing';
      game.startWave(nextWave);
      game.renderDock();
      game.updateHUD();
      for (const id of ['res-gold', 'res-crystals']) {
        const el = byId(id);
        try {
          if (el && el.animate) el.animate([{ filter: 'brightness(3)' }, { filter: 'brightness(1)' }], 800);
        } catch (_) {}
      }
      game.lastTime = performance.now();
      if (document.hidden) game.togglePause(true);
      else if (game.state === 'playing') B.SDK.gameplayStart();
    };

    const launchWithBossStory = () => {
      if (nextWorldIdx >= 1 || nextDiff > prevDiff) {
        game.setupWorldVisuals(nextWorldIdx);
        showRealmStory(nextWorldIdx, launchNextWave);
        return;
      }
      launchNextWave();
    };

    const journey = () => B.WorldMap.journey(nextWorldIdx + 1, nextDiff, launchWithBossStory);
    const enterNextRealm = () => {
      if (nextDiff <= prevDiff) return journey();
      finishCampaign(nextDiff, launchWithBossStory);
    };

    if (double && typeof game.showRewardClaimedModal === 'function') {
      game.showRewardClaimedModal({
        titleKey: 'reward_doubled_title',
        subText: t('reward_doubled_realm_sub'),
        gold: goldGain,
        crystals: crysGain,
        isDoubled: true,
        btnKey: 'reward_btn_next_realm',
        onClose: enterNextRealm
      });
      return;
    }

    /* V174_PIKABU_RELEASE_AUDIT_FS_BETWEEN_REALMS */
    if (!double && B.SDK.canShowFullscreen && B.SDK.canShowFullscreen()) {
      game._adBusy = true;
      try { await B.SDK.showFullscreen('realm_clear'); } catch (_) {}
      game._adBusy = false;
    }
    enterNextRealm();
  }

  function bind(act) {
    line = byId('steward-line');
    byId('dawn-ok').addEventListener('click', act(() => {
      if (pages[page]?.finale) advance(false);
    }));
    byId('btn-story-skip').addEventListener('click', act(() => advance(true)));
    byId('btn-story-next').addEventListener('click', () => {
      B.Audio.unlock();
      advance(false);
    });
    byId('btn-realm-claim').addEventListener('click', act(() => claim(false)));
    byId('btn-realm-double').addEventListener('click', act(() => claim(true)));
    reset();
  }
  return { bind, reset, intro, introBoss1, showRealmStory, finishCampaign, handleKey, arrival, speak, tick, clearRealm };
})();
