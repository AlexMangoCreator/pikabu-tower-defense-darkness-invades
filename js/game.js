window.BastiCore = window.BastiCore || {};

window.BastiCore.Game = {
  canvas: null,
  ctx: null,
  width: 800,
  height: 600,
  dpr: 1,
  cx: 400,
  cy: 260,
  camScale: 1,

  RANGE_RADIUS: 390,
  CITADEL_RADIUS: 96,
  TURRET_RING: 112,
  /* V172_PORTRAITS_NO_CP */
  CHECKPOINT_WORLDS: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
  DEV_TEST_ENABLED: false,

  getBuiltTurretCount() {
    return this.turrets ? this.turrets.filter(t => t && !!t.type).length : 0;
  },

  // Simulation seconds, independent of render rate and the speed toggle.
  bossPaceFactor(stage) {
    if (stage > 25) return 1;
    return stage <= 10 ? 2 : stage === 11 ? 1.6 : stage === 12 ? 1.45 : 1.30;
  },

  // The walk to the keep does not get longer, so scale sustained siege damage
  // by the time left after approach, rather than slowing attack animations.
  bossSiegeFactor(stage) {
    const factor = this.bossPaceFactor(stage);
    const exposure = stage <= 6 ? 1.6 : stage <= 10 ? 1.6 + (stage - 6) * .28 : 1.2;
    const lateRelief = stage <= 25 ? Math.max(0, stage - 16) * .016 : 0;
    return (1 - lateRelief) / (1 + (factor - 1) * exposure);
  },

  isEarlyBossDrama(e) {
    if (!e || e.type !== 'boss') return false;
    const stage = Math.floor((Math.max(1, this.wave || 1) - 1) / 10) + 1;
    return (this.difficultyTier || 1) === 1 && stage <= 3;
  },

  getMaxUnlockedDiff() {
    const sdk = window.BastiCore.SDK?.data;
    if (!sdk) return 1;
    const cycle = this.WORLDS.length * 10;
    const bw = Math.max(1, sdk.bestWave || 1, this.isInActiveRun() ? (this.wave || 1) : 1);
    const byWave = Math.floor((bw - 1) / cycle) + 1;
    const saved = Math.max(1, Math.floor(sdk.stats?.bestDiff || 1));
    return Math.max(1, byWave, saved);
  },

  getWaveForWorldDiff(worldNum, diffTier = 1) {
    const w = Math.max(1, Math.min(this.WORLDS.length, Math.floor(Number(worldNum) || 1)));
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    return ((d - 1) * this.WORLDS.length + (w - 1)) * 10 + 1;
  },

  getUnlockedWorldForDiff(diffTier = 1) {
    const sdk = window.BastiCore.SDK?.data;
    const total = this.WORLDS.length;
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    if (!sdk) return d === 1 ? 1 : 0;
    const maxDiff = this.getMaxUnlockedDiff();
    if (d < maxDiff) return total;
    if (d > maxDiff) return 0;
    const cycle = total * 10;
    const bw = Math.max(1, sdk.bestWave || 1, this.isInActiveRun() ? (this.wave || 1) : 1);
    const inCycle = bw - (d - 1) * cycle;
    const byWave = inCycle >= 1 ? Math.max(1, Math.min(total, Math.floor((inCycle - 1) / 10) + 1)) : 1;
    if (d === 1) {
      const saved = Number.isInteger(sdk.unlockedWorld) ? sdk.unlockedWorld : 1;
      return Math.max(byWave, Math.min(total, Math.max(1, saved)));
    }
    return byWave;
  },

  getHighestUnlockedWorld() {
    const maxDiff = this.getMaxUnlockedDiff();
    if (maxDiff >= 2) return this.WORLDS.length;
    return this.getUnlockedWorldForDiff(1);
  },

  isCheckpointWorld(worldNum) {
    const w = Math.floor(Number(worldNum) || 0);
    return w >= 1 && w <= this.WORLDS.length;
  },

  getHighestUnlockedCheckpointForDiff(diffTier = 1) {
    return Math.max(1, this.getUnlockedWorldForDiff(diffTier));
  },

  getHighestUnlockedCheckpoint() {
    return this.getHighestUnlockedCheckpointForDiff(this.getMaxUnlockedDiff());
  },

  getCheckpointForWorld(worldNum) {
    return Math.max(1, Math.min(this.WORLDS.length, Math.floor(Number(worldNum) || 1)));
  },

  getDefaultStartTarget(source) {
    const maxDiff = this.getMaxUnlockedDiff();
    if (source === 'meta' && this._metaReturnScreen === 'screen-gameover' && Number.isInteger(this._lastDefeatCp)) {
      const d = Math.max(1, Math.min(maxDiff, Number(this._lastDefeatDiff) || 1));
      const unlocked = Math.max(1, this.getUnlockedWorldForDiff(d));
      const targetW = Math.max(1, Math.min(unlocked, this._lastDefeatCp));
      return { world: targetW, diff: d };
    }
    return { world: this.getHighestUnlockedCheckpointForDiff(maxDiff), diff: maxDiff };
  },

  getDefaultStartCheckpoint(source) {
    return this.getDefaultStartTarget(source).world;
  },

  launchFromPlayBtn(source) {
    if (this.hasSavedRun()) {
      this.resumeSavedRun();
      return;
    }
    const target = this.getDefaultStartTarget(source);
    if (target.diff > 1 || target.world > 1) {
      this.startFromCheckpoint(target.world, target.diff);
    } else {
      this.startRun(1, 1);
    }
  },

  isDevModeEnabled() {
    if (window.BastiCore.SDK.pkb || window.BastiCore.SDK.gp) return false;
    if (window.self !== window.top || !window.BastiCore.SDK.isLocalPreview()) return false;
    if (this.DEV_TEST_ENABLED) return true;
    try {
      const q = (window.location && window.location.search) || '';
      const h = (window.location && window.location.hash) || '';
      if (/[?&]dev=1(?:&|$)/i.test(q) || /^#dev\b/i.test(h)) return true;
      if (localStorage.getItem('basticore_dev') === '1') return true;
    } catch (e) {}
    return false;
  },

  // Keep the original progression scale for saves, stats and enemy scaling.
  displayWave(w) { return Math.ceil(w / 2); },
  campaignWave(n) { return Math.floor((n - 1) / 5) * 10 + [1, 3, 6, 8, 10][(n - 1) % 5]; },
  nextCampaignWave(w) { return this.campaignWave(this.displayWave(w) + 1); },

  // Same estimate for checkpoint equipment and the income of skipped waves.
  waveBudget(w) {
    const groups = this.getWaveGroupCount(w, true);
    return this.getWaveGold(w) + (groups * 4.8 + (w % 5 === 0 ? 48 : 0)) * this.getEnemyScale(w, true).gold;
  },

  bossCrystals(w, tier = 1) {
    // Combine the two former boss drops into one final reward.
    return 8 + Math.floor((w - 5) / 8) + Math.floor(w / 8) + (tier - 1) * 6;
  },

  waveClearGold(w) {
    let gold = this.getWaveGold(w);
    const next = this.nextCampaignWave(w);
    for (let i = w + 1; i < next; i++) gold += this.waveBudget(i);
    return Math.round(gold);
  },

  applyCheckpointCatchup(startWorldNum, startDiffTier = 1) {
    const startWave = this.getWaveForWorldDiff(startWorldNum, startDiffTier);
    if (startWave <= 1) return;
    let cumGold = 0;
    for (let w = 1; w < startWave; w++) {
      cumGold += this.waveBudget(w);
    }

    const p = this.player;
    const u = this.upgrades;
    let budget = Math.round(cumGold * 0.86);
    const spend = cost => {
      if (budget < cost) return false;
      budget -= cost;
      return true;
    };

    // Build all 4 corner turrets immediately so checkpoint starts feel complete
    const turretDefs = [
      { id: 'ballista', base: 28, slot: 0 },
      { id: 'frost',    base: 36, slot: 1 },
      { id: 'tesla',    base: 44, slot: 2 },
      { id: 'mortar',   base: 52, slot: 3 }
    ];
    for (const td of turretDefs) {
      const c = this.getSoftCost(td.base, 0, 1.50, 9, 1.28);
      if (spend(c)) {
        u[td.id] = 1;
        const slot = this.turrets[td.slot];
        if (slot) {
          slot.type = td.id;
          slot.level = 1;
          slot.tier = 1;
          slot.colorTier = 0;
          slot.pop = 0;
        }
      }
    }

    // Balanced greedy catch-up allocation matching real game costs & stat gains
    const shBase = 1 + this.buff('shield');
    const stepUp = () => {
      const cands = [
        { k: 'dmg',    cost: this.getSoftCost(10, u.dmg - 1, 1.27, 18, 1.20),    w: 1.00, fn: () => {
          const g = u.dmg <= 12 ? Math.max(3, Math.round(p.damage * 0.18)) : (u.dmg <= 24 ? Math.max(4, Math.round(p.damage * 0.12)) : Math.max(6, Math.round(p.damage * 0.09)));
          u.dmg++; p.damage += g;
        }},
        { k: 'rate',   cost: this.getSoftCost(14, u.rate - 1, 1.35, 14, 1.22),   w: 1.08, fn: () => {
          const g = u.rate <= 12 ? 0.20 : (u.rate <= 24 ? 0.10 : 0.05);
          u.rate++; p.fireRate = +(p.fireRate + g).toFixed(2);
        }},
        { k: 'crit',   cost: this.getSoftCost(12, u.crit - 1, 1.34, 14, 1.22),   w: 1.15, fn: () => {
          const over = p.critChance >= 0.80;
          const gp = p.critChance < 0.60 ? 4 : (p.critChance < 0.80 ? 2 : (p.critChance < 0.95 ? 1 : 0));
          u.crit++;
          if (gp > 0) p.critChance = Math.min(0.95, +(p.critChance + gp / 100).toFixed(2));
          if (over) p.critMult = +(p.critMult + 0.15).toFixed(2);
        }},
        { k: 'multi',  cost: this.getSoftCost(24, u.multi - 1, 1.48, 10, 1.26),  w: 1.18, fn: () => {
          const nextVol = (p.multishot < 5 && (u.multi % 3 === 0)) || (p.multishot === 5 && u.multi === 18) || (p.multishot === 6 && u.multi === 25);
          const cg = u.multi <= 12 ? 0.25 : 0.20;
          u.multi++;
          if (nextVol) p.multishot = Math.min(7, p.multishot + 1);
          else { p.critMult = +(p.critMult + cg).toFixed(2); if (u.multi > 13) p.damage = Math.round(p.damage * 1.04); }
        }},
        { k: 'hp',     cost: this.getSoftCost(14, u.hp - 1, 1.32, 16, 1.23),     w: 1.08, fn: () => {
          const g = u.hp <= 8 ? Math.max(36, Math.round(p.maxHp * 0.10)) : (u.hp <= 18 ? Math.max(48, Math.round(p.maxHp * 0.068)) : Math.max(65, Math.round(p.maxHp * 0.048)));
          u.hp++; p.maxHp += g; p.hp = p.maxHp; p.displayHp = p.maxHp;
        }},
        { k: 'regen',  cost: this.getSoftCost(16, u.regen - 1, 1.38, 14, 1.24),  w: 1.32, fn: () => {
          const g = u.regen <= 8 ? Math.max(0.5, +(p.regen * 0.10).toFixed(1)) : (u.regen <= 18 ? Math.max(0.7, +(p.regen * 0.065).toFixed(1)) : Math.max(1.0, +(p.regen * 0.045).toFixed(1)));
          u.regen++; p.regen = +(p.regen + g).toFixed(1);
        }},
        { k: 'shield', cost: this.getSoftCost(24, u.shield, 1.42, 14, 1.25),     w: 1.28, fn: () => {
          const g = u.shield <= 8 ? Math.max(Math.round(40 * shBase), Math.round((p.maxShield || 0) * 0.10)) : (u.shield <= 18 ? Math.max(Math.round(45 * shBase), Math.round((p.maxShield || 0) * 0.065)) : Math.max(Math.round(55 * shBase), Math.round((p.maxShield || 0) * 0.045)));
          u.shield++; p.maxShield += g; p.shield = p.maxShield;
        }},
        { k: 'thorns', cost: this.getSoftCost(16, u.thorns, 1.38, 14, 1.22),     w: 1.42, fn: () => {
          const g = Math.max(8, Math.round((p.thorns || 0) * 0.16));
          u.thorns++; p.thorns += g;
        }}
      ];
      for (const td of turretDefs) {
        if (u[td.id] > 0) {
          cands.push({
            k: td.id,
            cost: this.getSoftCost(td.base, u[td.id], 1.50, 9, 1.28),
            w: 1.22,
            fn: () => {
              u[td.id]++;
              const slot = this.turrets[td.slot];
              if (slot) {
                slot.level = u[td.id];
                slot.tier = this.getTurretTier(slot.level);
                slot.colorTier = this.getTurretColorTier(slot.level);
              }
            }
          });
        }
      }
      cands.sort((a, b) => (a.cost * a.w) - (b.cost * b.w));
      const pick = cands[0];
      if (!pick || budget < pick.cost) return false;
      budget -= pick.cost;
      pick.fn();
      return true;
    };

    for (let i = 0; i < 4000; i++) {
      if (!stepUp()) break;
    }

    // Update visual tiers silently without audio/particles
    const cScore = (u.dmg - 1) + (u.rate - 1) + (u.multi - 1) * 2;
    p.coreTier = cScore >= 10 ? 3 : (cScore >= 4 ? 2 : 1);
    p.coreColorTier = cScore >= 15 ? Math.floor((cScore - 10) / 5) : 0;
    this._syncCitadelTier();
    p.armorTier = u.thorns >= 5 ? 3 : (u.thorns >= 3 ? 2 : (u.thorns >= 1 ? 1 : 0));
    this.syncTurretPositions(1);

    // Leave generous cash purse so player can customize / hire Royal Guard immediately
    this.runGold = this.getMetaStartGold() + Math.max(budget, Math.round(this.getWaveGold(startWave) * 4.5));
  },

  startFromCheckpoint(worldNum, diffTier) {
    const maxDiff = this.getMaxUnlockedDiff();
    const reqDiff = Number.isInteger(diffTier) && diffTier >= 1 ? Math.min(maxDiff, diffTier) : maxDiff;
    const unlockedInDiff = this.getUnlockedWorldForDiff(reqDiff);
    const safeCp = (Number.isInteger(worldNum) && worldNum >= 1 && worldNum <= unlockedInDiff)
      ? worldNum
      : this.getHighestUnlockedCheckpointForDiff(reqDiff);
    if (this._adBusy) return;
    const _ar = window.BastiCore.SDK?.data?.activeRun;
    if (_ar && _ar.runCrystals > 0) {
      window.BastiCore.SDK.data.crystals = (window.BastiCore.SDK.data.crystals || 0) + Math.round(_ar.runCrystals);
    }
    this.clearSavedRun();
    this.startRun(safeCp, reqDiff);
  },

  WORLDS: [
    { id: 0, iconKey: 'world0', nameKey: 'world_0', base: '#76ab56', tileAlt: '#699c4a', tuftA: '#4a7733', tuftB: '#8ec06b', accent: '#f3d86b', rangeCol: 'rgba(255,255,240,0.68)', props: ['propOak', 'propOak2', 'propPineMeadow', 'propPineMeadow2', 'propMossRock', 'propRock2'] },
    { id: 1, iconKey: 'world1', nameKey: 'world_1', base: '#d9ab5f', tileAlt: '#cc9c4f', tuftA: '#a37534', tuftB: '#ebd08a', accent: '#8f5f24', rangeCol: 'rgba(255,248,220,0.75)', props: ['propCactus', 'propSandRock'] },
    { id: 2, iconKey: 'world2', nameKey: 'world_2', base: '#9fc8dc', tileAlt: '#91bcd1', tuftA: '#6c98b0', tuftB: '#d6eefb', accent: '#ffffff', rangeCol: 'rgba(255,255,255,0.85)', props: ['propSnowPine', 'propIceCluster'] },
    { id: 3, iconKey: 'world3', nameKey: 'world_3', base: '#4f6954', tileAlt: '#465e4b', tuftA: '#2d3f31', tuftB: '#688a6e', accent: '#c084fc', rangeCol: 'rgba(216,180,254,0.74)', props: ['propDeadTree', 'propRuneStone'] },
    { id: 4, iconKey: 'world4', nameKey: 'world_4', base: '#483f46', tileAlt: '#3f373d', tuftA: '#282227', tuftB: '#635760', accent: '#fb923c', rangeCol: 'rgba(251,146,60,0.82)', props: ['propObsidian', 'propLavaRock'] },
    { id: 5, iconKey: 'world5', nameKey: 'world_5', base: '#4e5070', tileAlt: '#414360', tuftA: '#302f50', tuftB: '#7c84ad', accent: '#7de6e7', rangeCol: 'rgba(152,226,255,.82)', props: ['propCrystalCluster', 'propStalagmite'] },
    { id: 6, iconKey: 'world6', nameKey: 'world_6', base: '#4d7876', tileAlt: '#3f6664', tuftA: '#294949', tuftB: '#67938a', accent: '#a2dbc6', rangeCol: 'rgba(183,242,219,.82)', props: ['propCoralTree', 'propSunkenPillar'] },
    { id: 7, iconKey: 'world7', nameKey: 'world_7', base: '#6e564a', tileAlt: '#5c463c', tuftA: '#432d31', tuftB: '#98554b', accent: '#efa65f', rangeCol: 'rgba(255,215,146,.82)', props: ['propCrimsonTree', 'propAncientMonolith'] },
    { id: 8, iconKey: 'world8', nameKey: 'world_8', base: '#c8c4b8', tileAlt: '#b6b1a3', tuftA: '#8a8890', tuftB: '#dddde2', accent: '#f7da94', rangeCol: 'rgba(91,74,60,.75)', props: ['propSkyColumn', 'propGoldObelisk'] },
    { id: 9, iconKey: 'world9', nameKey: 'world_9', base: '#37354a', tileAlt: '#2c2a3d', tuftA: '#201d32', tuftB: '#4a416c', accent: '#9983e9', rangeCol: 'rgba(198,180,255,.8)', props: ['propVoidSpire', 'propAstralRock'] },
    {id: 10, iconKey: 'world10', nameKey: 'world_10', base: '#93934f', tileAlt: '#7b8246', tuftA: '#5a6536', tuftB: '#a6a464', accent: '#e1aa50', rangeCol: '#e1aa50cc', props: ['propAmberSpire', 'propAncientStump']},
    {id: 11, iconKey: 'world11', nameKey: 'world_11', base: '#708088', tileAlt: '#5e6b72', tuftA: '#455158', tuftB: '#869192', accent: '#c99564', rangeCol: '#c99564cc', props: ['propForgeGear', 'propSteamBoiler']},
    {id: 12, iconKey: 'world12', nameKey: 'world_12', base: '#497875', tileAlt: '#396562', tuftA: '#294c4c', tuftB: '#608c79', accent: '#88c7ad', rangeCol: '#88c7adcc', props: ['propGiantCap', 'propSporeRock']},
    {id: 13, iconKey: 'world13', nameKey: 'world_13', base: '#b5aa94', tileAlt: '#9e9382', tuftA: '#807565', tuftB: '#c1b59c', accent: '#e8d4a9', rangeCol: '#e8d4a9cc', props: ['propDragonRibs', 'propIvoryFang']},
    {id: 14, iconKey: 'world14', nameKey: 'world_14', base: '#474e75', tileAlt: '#363e63', tuftA: '#252e50', tuftB: '#5b6282', accent: '#d5ad61', rangeCol: '#d5ad61cc', props: ['propMoonArch', 'propEclipseRune']},
    {id: 15, iconKey: 'world15', nameKey: 'world_15', base: '#5d8f73', tileAlt: '#4e7c63', tuftA: '#325444', tuftB: '#83b89a', accent: '#e86f4c', rangeCol: 'rgba(255,232,190,0.78)', props: ['propBambooCluster', 'propStoneLantern']},
    {id: 16, iconKey: 'world16', nameKey: 'world_16', base: '#b56b4d', tileAlt: '#9f593f', tuftA: '#6d3a2d', tuftB: '#db986c', accent: '#4bc6b9', rangeCol: 'rgba(255,230,196,0.78)', props: ['propMesaPillar', 'propCanyonTotem']},
    {id: 17, iconKey: 'world17', nameKey: 'world_17', base: '#c8a8ac', tileAlt: '#b49297', tuftA: '#856871', tuftB: '#e6d2d3', accent: '#52c9cb', rangeCol: 'rgba(54,84,96,0.72)', props: ['propSaltArch', 'propBrineGeode']},
    {id: 18, iconKey: 'world18', nameKey: 'world_18', base: '#496175', tileAlt: '#3c5163', tuftA: '#273949', tuftB: '#6e8ea3', accent: '#f0a943', rangeCol: 'rgba(170,242,255,0.80)', props: ['propStormBeacon', 'propAnchorRock']},
    {id: 19, iconKey: 'world19', nameKey: 'world_19', base: '#355366', tileAlt: '#294456', tuftA: '#1c3142', tuftB: '#598094', accent: '#62e8b0', rangeCol: 'rgba(190,255,228,0.84)', props: ['propAuroraSpire', 'propStarAstrolabe']},
    {id: 20, iconKey: 'world20', nameKey: 'world_20', base: '#79956e', tileAlt: '#65805e', tuftA: '#445942', tuftB: '#a8bc84', accent: '#f98db9', rangeCol: '#ffe1eacc', props: ['propW21High', 'propW21Low']},
    {id: 21, iconKey: 'world21', nameKey: 'world_21', base: '#426f61', tileAlt: '#325c52', tuftA: '#203e3b', tuftB: '#649782', accent: '#56e7a3', rangeCol: '#d6fff0cc', props: ['propW22High', 'propW22Low']},
    {id: 22, iconKey: 'world22', nameKey: 'world_22', base: '#92725b', tileAlt: '#795c4c', tuftA: '#563e36', tuftB: '#bc9571', accent: '#ffc356', rangeCol: '#fff0bfcc', props: ['propW23High', 'propW23Low']},
    {id: 23, iconKey: 'world23', nameKey: 'world_23', base: '#634863', tileAlt: '#513850', tuftA: '#352338', tuftB: '#916581', accent: '#ff547c', rangeCol: '#ffc6d7cc', props: ['propW24High', 'propW24Low']},
    {id: 24, iconKey: 'world24', nameKey: 'world_24', base: '#494053', tileAlt: '#393341', tuftA: '#231f30', tuftB: '#736079', accent: '#ff9032', rangeCol: '#ffe189cc', props: ['propW25High', 'propW25Low']},
  ],

  TURRET_SLOTS: [
    { angle: -Math.PI * 0.75, ox:  -70.3, oy: -184.4 },
    { angle: -Math.PI * 0.25, ox:   69.1, oy: -184.6 },
    { angle: Math.PI * 0.25, ox:   72.7, oy: -111.1 },
    { angle: Math.PI * 0.75, ox:  -74.2, oy: -110.2 }
  ],

  // === V1.9_PALETTES_START ===
  TOWER_PRESTIGE_THEMES: [
    { id: null,            ru: '',          en: '',         ring: '#f2c94c', badge: '#fde047', bullet: '#38bdf8', glow: 'rgba(242, 201, 76, 0.22)' },
    { id: 'towerEmerald',  ru: 'Изумруд',   en: 'Emerald',  ring: '#10b981', badge: '#6ee7b7', bullet: '#34d399', glow: 'rgba(16, 185, 129, 0.28)' },
    { id: 'towerSapphire', ru: 'Сапфир',    en: 'Sapphire', ring: '#3b82f6', badge: '#93c5fd', bullet: '#60a5fa', glow: 'rgba(59, 130, 246, 0.28)' },
    { id: 'towerAmethyst', ru: 'Аметист',   en: 'Amethyst', ring: '#a855f7', badge: '#d8b4fe', bullet: '#c084fc', glow: 'rgba(168, 85, 247, 0.28)' },
    { id: 'towerCrimson',  ru: 'Рубин',     en: 'Ruby',     ring: '#f43f5e', badge: '#fda4af', bullet: '#fb7185', glow: 'rgba(244, 63, 94, 0.28)' },
    { id: 'towerSolar',    ru: 'Янтарь',    en: 'Amber',    ring: '#f59e0b', badge: '#fcd34d', bullet: '#fbbf24', glow: 'rgba(245, 158, 11, 0.28)' },
    { id: 'towerGold',     ru: 'Топаз',     en: 'Topaz',    ring: '#eab308', badge: '#fef08a', bullet: '#facc15', glow: 'rgba(234, 179, 8, 0.30)' },
    { id: 'towerDiamond',  ru: 'Бриллиант', en: 'Diamond',  ring: '#7dd3fc', badge: '#e0f2fe', bullet: '#bae6fd', glow: 'rgba(125, 211, 252, 0.34)' },
    { id: 'towerMythic',   ru: 'Мифик',     en: 'Mythic',   ring: '#ec4899', badge: '#f9a8d4', bullet: '#f472b6', glow: 'rgba(236, 72, 153, 0.30)' }
  ],

  getTowerPrestigeTheme(colorTier) {
    const n = Math.max(0, Math.floor(colorTier || 0));
    if (n <= 0) return this.TOWER_PRESTIGE_THEMES[0];
    const maxIdx = this.TOWER_PRESTIGE_THEMES.length - 1;
    return this.TOWER_PRESTIGE_THEMES[Math.min(maxIdx, n)];
  },

  formatPrestigeTierLabel(baseTier, colorTier) {
    const T = k => window.BastiCore.I18N.t(k);
    if (!colorTier || colorTier <= 0) {
      return T('tier_short') + ' ' + baseTier + '/3';
    }
    const maxIdx = this.TOWER_PRESTIGE_THEMES.length - 1;
    const th = this.getTowerPrestigeTheme(colorTier);
    const colName = window.BastiCore.I18N.lang === 'en' ? th.en : th.ru;
    const starSuffix = colorTier > maxIdx ? (' ★' + (colorTier - maxIdx + 1)) : '';
    return T('tier_short') + ' ' + (3 + colorTier) + ' • ' + colName + starSuffix;
  },

  getTurretColorTier(lvl) {
    return lvl >= 8 ? Math.floor((lvl - 6) / 2) : 0;
  },

  WORLD_ENEMY_TINTS: [
    null, 'enemyW2Desert', 'enemyW3Frost', 'enemyW4Swamp', 'enemyW5Lava',
    'bossDiff3', 'enemyW3Frost', 'enemyW5Lava', 'enemyW2Desert', 'bossDiff4',
    'enemyW2Desert', 'enemyW3Frost', 'enemyW4Swamp', 'enemyW2Desert', 'bossDiff4',
    'enemyW4Swamp', 'enemyW2Desert', 'enemyW3Frost', 'enemyW3Frost', 'enemyW4Swamp',
    'bossDiff4', 'enemyW4Swamp', 'enemyW2Desert', 'enemyW5Lava', 'enemyW1Vet',
  ],
  getEnemyWorldTintId() {
    const w = this.worldIdx % this.WORLDS.length;
    if (w === 0 && this.difficultyTier >= 2) return 'enemyW1Vet';
    return this.WORLD_ENEMY_TINTS[w] || null;
  },
  // === V1.9_PALETTES_END ===

  // === V2.3_WORLD_BOSSES_START ===
  WORLD_BOSSES: [
    { sprite: 'enemyBoss',   nameKey: 'boss_name_0', slashCol: '#ef4444', slashIn: '#fef08a', sparkCol: '#fb923c', ringCol: '#ef4444', attackStyle: 'axe',         glintX: 47, glintY: 144 },
    { sprite: 'enemyBossW2', nameKey: 'boss_name_1', slashCol: '#eab308', slashIn: '#fef9c3', sparkCol: '#14b8a6', ringCol: '#f59e0b', attackStyle: 'khopesh',     glintX: 45, glintY: 155 },
    { sprite: 'enemyBossW3', nameKey: 'boss_name_2', slashCol: '#38bdf8', slashIn: '#f0f9ff', sparkCol: '#bae6fd', ringCol: '#38bdf8', attackStyle: 'hammer',      glintX: 49, glintY: 136 },
    { sprite: 'enemyBossW4', nameKey: 'boss_name_3', slashCol: '#22c55e', slashIn: '#ecfccb', sparkCol: '#86efac', ringCol: '#4ade80', attackStyle: 'staff',       glintX: 43, glintY: 139, range: 215 },
    { sprite: 'enemyBossW5', nameKey: 'boss_name_4', slashCol: '#f97316', slashIn: '#fef08a', sparkCol: '#ef4444', ringCol: '#f97316', attackStyle: 'greatsword',  glintX: 53, glintY: 159 },
    { sprite: 'enemyBossW6', nameKey: 'boss_name_5', slashCol: '#10b981', slashIn: '#d1fae5', sparkCol: '#34d399', ringCol: '#10b981', attackStyle: 'crystal',     glintX: 54, glintY:  52 },
    { sprite: 'enemyBossW7', nameKey: 'boss_name_6', slashCol: '#06b6d4', slashIn: '#cffafe', sparkCol: '#fde047', ringCol: '#22d3ee', attackStyle: 'trident',     glintX: 41, glintY: 162 },
    { sprite: 'enemyBossW8', nameKey: 'boss_name_7', slashCol: '#e11d48', slashIn: '#fde047', sparkCol: '#fb7185', ringCol: '#f43f5e', attackStyle: 'scythe',      glintX: -29, glintY: 151 },
    { sprite: 'enemyBossW9', nameKey: 'boss_name_8', slashCol: '#f4b740', slashIn: '#ffffed', sparkCol: '#ffe890', ringCol: '#ffc947', attackStyle: 'radiance',    glintX: 37, glintY: 148, range: 224 },
    { sprite: 'enemyBossW10', nameKey: 'boss_name_9', slashCol: '#9333ea', slashIn: '#f3e8ff', sparkCol: '#d946ef', ringCol: '#a855f7', attackStyle: 'voidBlade',  glintX: 53, glintY: 159 },
    { sprite: 'enemyBossW11', nameKey: 'boss_name_10', slashCol: '#f59e0b', slashIn: '#fff4c2', sparkCol: '#4ade80', ringCol: '#f59e0b', attackStyle: 'sapSmash',  glintX: 41, glintY: 139, range: 215 },
    { sprite: 'enemyBossW12', nameKey: 'boss_name_11', slashCol: '#c99564', slashIn: '#ffe4c1', sparkCol: '#739b92', ringCol: '#c99564', attackStyle: 'piston',    glintX: 43, glintY: 139, range: 0 },
    { sprite: 'enemyBossW13', nameKey: 'boss_name_12', slashCol: '#5eead4', slashIn: '#e6fff9', sparkCol: '#c084fc', ringCol: '#34d399', attackStyle: 'sporeCast', glintX: 44, glintY: 146, range: 205 },
    { sprite: 'enemyBossW14', nameKey: 'boss_name_13', slashCol: '#f5e6c4', slashIn: '#ffffff', sparkCol: '#fbbf24', ringCol: '#e8d4a9', attackStyle: 'boneBite',  glintX: 54, glintY: 118, range: 0 },
    { sprite: 'enemyBossW15', nameKey: 'boss_name_14', slashCol: '#d5ad61', slashIn: '#fff0c7', sparkCol: '#b39b68', ringCol: '#d5ad61', attackStyle: 'crescent',  glintX: 36, glintY: 144, range: 0 },
    { sprite: 'enemyBossW16', nameKey: 'boss_name_15', slashCol: '#10b981', slashIn: '#fef08a', sparkCol: '#ef4444', ringCol: '#34d399', attackStyle: 'guandao',   range: 0, glintX: 34, glintY: 162 },
    { sprite: 'enemyBossW17', nameKey: 'boss_name_16', slashCol: '#2dd4bf', slashIn: '#fff2cf', sparkCol: '#f59e0b', ringCol: '#4bc6b9', attackStyle: 'quake',     range: 0, glintX: 52, glintY: 138 },
    { sprite: 'enemyBossW18', nameKey: 'boss_name_17', slashCol: '#2dd4bf', slashIn: '#fff0f6', sparkCol: '#f472b6', ringCol: '#38bdf8', attackStyle: 'prismTwin', range: 195, glintX: 0, glintY: 174 },
    { sprite: 'enemyBossW19', nameKey: 'boss_name_18', slashCol: '#38bdf8', slashIn: '#fff6d6', sparkCol: '#f59e0b', ringCol: '#38bdf8', attackStyle: 'tempestBolt', range: 220, glintX: 41, glintY: 152 },
    { sprite: 'enemyBossW20', nameKey: 'boss_name_19', slashCol: '#34d399', slashIn: '#fffbeb', sparkCol: '#fbbf24', ringCol: '#facc15', attackStyle: 'auroraNova',  range: 0, glintX: 32, glintY: 138 },
    { sprite: 'enemyBossW21', nameKey: 'boss_name_20', slashCol: '#f98db9', slashIn: '#ffe1ea', sparkCol: '#ffe1ea', ringCol: '#f98db9', attackStyle: 'petalCut',    range: 0, glintX: 37, glintY: 155 },
    { sprite: 'enemyBossW22', nameKey: 'boss_name_21', slashCol: '#56e7a3', slashIn: '#d6fff0', sparkCol: '#d6fff0', ringCol: '#56e7a3', attackStyle: 'jadeVenom',   range: 208, glintX: 41, glintY: 137 },
    { sprite: 'enemyBossW23', nameKey: 'boss_name_22', slashCol: '#ffc356', slashIn: '#fff0bf', sparkCol: '#fff0bf', ringCol: '#ffc356', attackStyle: 'bellCrash',   range: 0, glintX: 47, glintY: 135 },
    { sprite: 'enemyBossW24', nameKey: 'boss_name_23', slashCol: '#dc2626', slashIn: '#fde047', sparkCol: '#f43f5e', ringCol: '#f59e0b', attackStyle: 'thornCleave', range: 0, glintX: 34, glintY: 138 },
    { sprite: 'enemyBossW25', nameKey: 'boss_name_24', slashCol: '#ff9032', slashIn: '#ffe189', sparkCol: '#ffe189', ringCol: '#ff9032', attackStyle: 'sunfall',     range: 0, glintX: 37, glintY: 156 },
  ],

  BOSS_DIFF_TINTS: ['bossDiff2', 'bossDiff3', 'bossDiff4', 'bossDiff5', 'bossDiff6'],

  getWorldBossMeta(wIdx) {
    const idx = ((wIdx !== undefined ? wIdx : this.worldIdx) % this.WORLD_BOSSES.length + this.WORLD_BOSSES.length) % this.WORLD_BOSSES.length;
    return this.WORLD_BOSSES[idx];
  },

  getEnemyTintId(e) {
    if (e && e.type === 'boss') {
      const dt = this.difficultyTier || 1;
      if (dt <= 1) return null;
      return this.BOSS_DIFF_TINTS[(dt - 2) % this.BOSS_DIFF_TINTS.length];
    }
    return e && this.REALM_MOBS[e.type] ? null : this.getEnemyWorldTintId();
  },
  // === V2.3_WORLD_BOSSES_END ===

  getCitadelMetrics(citPop) {
    const sp = window.BastiCore.Assets.sprites['citadelT' + (this.player ? this.player.citadelTier : 1)] || window.BastiCore.Assets.sprites.citadelT1;
    const w = sp ? sp.w : 320;
    const h = sp ? sp.h : 320;
    const sc = 0.88 * (citPop || 1);
    return { sp, w, h, sc, rw: w * sc, rh: h * sc };
  },

  syncTurretPositions(citPop) {
    const m = this.getCitadelMetrics(citPop);
    const bastions = m.sp && m.sp.bastions ? m.sp.bastions : null;
    for (let i = 0; i < this.TURRET_SLOTS.length; i++) {
      const slot = this.TURRET_SLOTS[i];
      if (bastions && bastions[i]) {
        slot.ox = bastions[i].nx * m.rw;
        slot.oy = bastions[i].ny * m.rh;
      }
      if (this.turrets[i]) {
        this.turrets[i].x = slot.ox;
        this.turrets[i].y = slot.oy;
      }
    }
  },

  META_DEFS: [
    { id: 'wallWood',     sec: 'walls',   ico: 'uHp',         cls: 'mc-wood',  ringKey: 'ring_outer', spriteKey: 'wallRingWood',  nameKey: 'w_wood_name',  descKey: 'w_wood_desc',  baseCost: 5,  mult: 1.62, baseCap: 5 },
    { id: 'moat', sec: 'walls', ico: 'uHp', cls: 'mc-moat', ringKey: 'moat_order', nameKey: 'moat_name', descKey: 'moat_desc', baseCost: 7, mult: 1.60, baseCap: 10 },
    { id: 'wallStone',    sec: 'walls',   ico: 'tMortar',     cls: 'mc-stone', ringKey: 'ring_mid',   spriteKey: 'wallRingStone', nameKey: 'w_stone_name', descKey: 'w_stone_desc', baseCost: 8,  mult: 1.66, baseCap: 5 },
    { id: 'wallIron',     sec: 'walls',   ico: 'uThorns',     cls: 'mc-iron',  ringKey: 'ring_inner', spriteKey: 'wallRingIron',  nameKey: 'w_iron_name',  descKey: 'w_iron_desc',  baseCost: 12, mult: 1.70, baseCap: 5 },
    {id:'allyFootman',sec:'guard',ico:'allyFootman',cls:'mc-tower',nameKey:'allyFootman_meta',descKey:'allyFootman_desc',baseCost:10,baseCap:30,ringKey:'guard_start_1'},
    {id:'allyArcher',sec:'guard',ico:'allyArcher',cls:'mc-hp',nameKey:'allyArcher_meta',descKey:'allyArcher_desc',baseCost:14,baseCap:30,ringKey:'guard_start_3'},
    {id:'allyCavalry',sec:'guard',ico:'allyCavalry',cls:'mc-gold',nameKey:'allyCavalry_meta',descKey:'allyCavalry_desc',baseCost:18,baseCap:30,ringKey:'guard_start_5'},
    {id:'allyPaladin',sec:'guard',ico:'allyPaladin',cls:'mc-luck',nameKey:'allyPaladin_meta',descKey:'allyPaladin_desc',baseCost:24,baseCap:30,ringKey:'guard_start_7'},

    { id: 'baseDmg',      sec: 'talents', ico: 'uDmg',        cls: 'mc-dmg',   nameKey: 'm_dmg_name',   descKey: 'm_dmg_desc',   baseCost: 4,  mult: 1.52, baseCap: 8 },
    { id: 'startGold',    sec: 'talents', ico: 'chest',       cls: 'mc-gold',  nameKey: 'm_gold_name',  descKey: 'm_gold_desc',  baseCost: 5,  mult: 1.56, baseCap: 6 },
    { id: 'crystalLuck',  sec: 'talents', ico: 'crystal',     cls: 'mc-luck',  nameKey: 'm_luck_name',  descKey: 'm_luck_desc',  baseCost: 6,  mult: 1.64, baseCap: 5 },
    { id: 'baseHp',       sec: 'mastery', ico: 'uShield',     cls: 'mc-hp',    nameKey: 'm_hp_name',    descKey: 'm_hp_desc',    baseCost: 5,  mult: 1.54, baseCap: 8 },
    { id: 'towerMastery', sec: 'mastery', ico: 'tabTurrets',  cls: 'mc-tower', nameKey: 'm_tower_name', descKey: 'm_tower_desc', baseCost: 7,  mult: 1.58, baseCap: 8 },
    { id: 'skillMastery', sec: 'mastery', ico: 'skOverdrive', cls: 'mc-magic', nameKey: 'm_magic_name', descKey: 'm_magic_desc', baseCost: 8,  mult: 1.62, baseCap: 6 },
    { id: 'relicPower',   sec: 'relics',  ico: 'metaRelic',   cls: 'mc-relic', nameKey: 'm_relic_name', descKey: 'm_relic_desc', baseCost: 7,  mult: 1.60, baseCap: 6 },
    { id: 'cardMastery',  sec: 'relics',  ico: 'metaDeck',    cls: 'mc-deck',  nameKey: 'm_deck_name',  descKey: 'm_deck_desc',  baseCost: 7,  mult: 1.62, baseCap: 5 },
    { id: 'tacticalGuild',sec: 'relics',  ico: 'metaGuild',   cls: 'mc-guild', nameKey: 'm_guild_name', descKey: 'm_guild_desc', baseCost: 6,  mult: 1.58, baseCap: 6 }
  ],

  TIME_MODES: [
    { id: 'day',   key: 'tod_day',   gr: 255, gg: 255, gb: 255, sr: 255, sg: 255, sb: 255, night: 0.00, vig: 0.00 },
    { id: 'dusk',  key: 'tod_dusk',  gr: 242, gg: 196, gb: 152, sr: 255, sg: 238, sb: 222, night: 0.34, vig: 0.22 },
    { id: 'night', key: 'tod_night', gr: 120, gg: 148, gb: 204, sr: 228, sg: 236, sb: 252, night: 1.00, vig: 0.34 },
    { id: 'dawn',  key: 'tod_dawn',  gr: 236, gg: 212, gb: 230, sr: 252, sg: 242, sb: 248, night: 0.20, vig: 0.14 }
  ],
  dayCur: { gr: 255, gg: 255, gb: 255, sr: 255, sg: 255, sb: 255, night: 0.0, vig: 0.0 },
  dayTargetIdx: 0,
  fireflies: [],
  _lightGlowCanvas: null,
  _nightVigCanvas: null,
  shieldHitFlash: 0,
  ringWalls: [],
  moatLevel: 0,

  _ensureLightGlow() {
    if (this._lightGlowCanvas) return this._lightGlowCanvas;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 228, 150, 0.80)');
    g.addColorStop(0.48, 'rgba(255, 182, 92, 0.28)');
    g.addColorStop(1, 'rgba(255, 140, 40, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    this._lightGlowCanvas = c;
    return c;
  },

  _ensureNightVignette() {
    if (this._nightVigCanvas) return this._nightVigCanvas;
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(128, 128, 42, 128, 128, 128);
    g.addColorStop(0, 'rgba(8, 14, 34, 0)');
    g.addColorStop(0.62, 'rgba(8, 14, 34, 0.22)');
    g.addColorStop(1, 'rgba(6, 10, 28, 0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
    this._nightVigCanvas = c;
    return c;
  },

  _initFireflies() {
    this.fireflies = [];
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + Math.random() * 0.35;
      const dist = 180 + Math.random() * 360;
      this.fireflies.push({
        bx: Math.cos(ang) * dist,
        by: Math.sin(ang) * dist,
        ph: Math.random() * Math.PI * 2,
        spd: 1.0 + Math.random() * 1.3,
        rad: 12 + Math.random() * 20
      });
    }
  },

  updateTimeOfDay(dt) {
    const targetIdx = Math.floor(((Math.max(1, this.wave) - 1) % 8) / 2);
    this.dayTargetIdx = targetIdx;
    const tgt = this.TIME_MODES[targetIdx] || this.TIME_MODES[0];
    const k = Math.min(1, dt * 1.25);
    this.dayCur.gr += (tgt.gr - this.dayCur.gr) * k;
    this.dayCur.gg += (tgt.gg - this.dayCur.gg) * k;
    this.dayCur.gb += (tgt.gb - this.dayCur.gb) * k;
    this.dayCur.sr += (tgt.sr - this.dayCur.sr) * k;
    this.dayCur.sg += (tgt.sg - this.dayCur.sg) * k;
    this.dayCur.sb += (tgt.sb - this.dayCur.sb) * k;
    this.dayCur.night += (tgt.night - this.dayCur.night) * k;
    this.dayCur.vig += (tgt.vig - this.dayCur.vig) * k;
    if (this.shieldHitFlash > 0) this.shieldHitFlash = Math.max(0, this.shieldHitFlash - dt * 3.8);
  },

  drawGroundTimeTint(ctx) {
    const dc = this.dayCur;
    if (dc.gr > 253 && dc.gg > 253 && dc.gb > 253) return;
    const sc = this.camScale || 1;
    const pad = 200 / sc;
    const vLeft = -this.cx / sc - pad;
    const vTop  = -this.cy / sc - pad;
    const vW    = this.width / sc + pad * 2;
    const vH    = this.height / sc + pad * 2;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${Math.round(dc.gr)}, ${Math.round(dc.gg)}, ${Math.round(dc.gb)})`;
    ctx.fillRect(vLeft, vTop, vW, vH);
    ctx.restore();
  },

  drawTimeOfDayOverlay(ctx) {
    const dc = this.dayCur;
    if (dc.night <= 0.01 && dc.vig <= 0.01) return;

    const sc = this.camScale || 1;
    const pad = 180 / sc;
    const vLeft = -this.cx / sc - pad;
    const vTop  = -this.cy / sc - pad;
    const vW    = this.width / sc + pad * 2;
    const vH    = this.height / sc + pad * 2;

    ctx.save();
    if (dc.sr < 254 || dc.sg < 254 || dc.sb < 254) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = `rgb(${Math.round(dc.sr)}, ${Math.round(dc.sg)}, ${Math.round(dc.sb)})`;
      ctx.fillRect(vLeft, vTop, vW, vH);
      ctx.globalCompositeOperation = 'source-over';
    }

    if (dc.vig > 0.01) {
      const vig = this._ensureNightVignette();
      ctx.globalAlpha = dc.vig;
      ctx.drawImage(vig, vLeft, vTop, vW, vH);
      ctx.globalAlpha = 1;
    }

    // Ночной засвет на Цитадели и башнях полностью убран — только мягкие светлячки на поляне!
    if (dc.night > 0.25 && this.fireflies.length) {
      const now = performance.now() * 0.001;
      ctx.globalCompositeOperation = 'source-over';
      for (const f of this.fireflies) {
        const fx = f.bx + Math.cos(now * f.spd + f.ph) * f.rad;
        const fy = f.by + Math.sin(now * f.spd * 0.8 + f.ph) * (f.rad * 0.65);
        const pulse = 0.35 + 0.65 * Math.abs(Math.sin(now * 2.1 + f.ph));
        ctx.globalAlpha = dc.night * pulse * 0.85;
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(fx, fy, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  },

  // ================= МЕТА-ПРОГРЕССИЯ И КРУГОВЫЕ СТЕНЫ =================
  getMetaLevel(id) {
    const m = window.BastiCore.SDK.data.meta || {};
    return m[id] || 0;
  },

  MAX_WALL_LEVEL: 30,

  moatSlow(level) {
    if (level <= 0) return 0;
    const l = Math.min(this.MAX_WALL_LEVEL, Math.max(1, level));
    return Math.min(68, Math.round(25 + (l - 1) * (43 / (this.MAX_WALL_LEVEL - 1))));
  },

  getWallBaseStats(id, lvl) {
    const l = Math.min(this.MAX_WALL_LEVEL, Math.max(1, lvl || 1));
    if (id === 'wallWood') return { hp: 65 + Math.min(4, l - 1) * 40 + Math.max(0, l - 5) * 32, armor: 0, thorns: 0 };
    if (id === 'wallStone') return { hp: 110 + Math.min(4, l - 1) * 60 + Math.max(0, l - 5) * 46, armor: Math.min(0.62, Math.min(5, l) * 0.05 + Math.max(0, l - 5) * 0.015), thorns: 0 };
    if (id === 'wallIron') return { hp: 135 + Math.min(4, l - 1) * 70 + Math.max(0, l - 5) * 56, armor: Math.min(0.68, 0.08 + Math.min(5, l) * 0.04 + Math.max(0, l - 5) * 0.016), thorns: 4 + Math.min(5, l) * 3 + Math.max(0, l - 5) * 2.5 };
    return { hp: 0, armor: 0, thorns: 0 };
  },

  metaLock(id) {
    const def = this.META_DEFS.find(d => d.id === id);
    if (!def || def.sec !== 'walls' && def.sec !== 'guard') return '';
    if (id === 'moat' && !this.getMetaLevel('wallWood')) return 'moat_lock';
    return this.getMetaLevel(id) >= this.MAX_WALL_LEVEL ? 'moat_max' : '';
  },

    buff(key){return this.buffs?.[key]||0;},
  cooldownScale(){return Math.max(0.22,(1-Math.min(0.60,this.buff('cd')))*(1-.16*this.card('fast_skills')))/(this.waveEvent===2?2:1);},
  card(key){return window.BastiCore.V7.level(this,key);},
  _drawItems:[],_bulletPool:[],_shockwavePool:[],_floatTextPool:[],
  waveFx(x,y,r,maxR,color,life,maxLife){
    if(this.shockwaves.length>=64)return;
    const sw=this._shockwavePool.pop()||{};
    sw.x=x;sw.y=y;sw.r=r;sw.maxR=maxR;sw.color=color;sw.life=life;sw.maxLife=maxLife;
    this.shockwaves.push(sw);
  },
  newBullet(){
    if(this.bullets.length>=160)this.freeBullet(0);
    const shot=this._bulletPool.pop()||{trail:[]};
    shot.trail.length=0;shot.target=null;shot.hits=null;shot.pierced=0;shot.isCrit=false;
    shot.behindStart=false;shot.z=0;shot.source='turret';shot.slotIdx=-1;
    this.bullets.push(shot);return shot;
  },
  freeBullet(i){
    const shot=this.bullets[i],tail=this.bullets.pop();
    if(i<this.bullets.length)this.bullets[i]=tail;
    shot.target=null;shot.hits=null;this._bulletPool.push(shot);
  },
  isRingEnabled(id) {
    const re = window.BastiCore.SDK.data.ringEnabled || {};
    return re[id] !== false;
  },

  formatNum(n) {
    const v = Math.round(Number(n) || 0);
    if (v >= 1000000000) return (v / 1000000000).toFixed(v >= 10000000000 ? 0 : 1).replace(/\.0$/, '') + 'B';
    if (v >= 100000000) return Math.round(v / 1000000) + 'M';
    if (v >= 1000000) return (v / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
    if (v >= 100000) return Math.round(v / 1000) + 'K';
    if (v >= 10000) return (v / 1000).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(v);
  },

  getSoftCost(base, level, mult1, pivot, mult2) {
    const p = pivot || 14;
    // Keep late purchases affordable while preserving the original entry prices.
    const m2 = 1 + ((mult2 || Math.max(1.18, mult1 - 0.12)) - 1) * 0.91;
    if (level <= p) return Math.round(base * Math.pow(mult1, level));
    return Math.round(base * Math.pow(mult1, p) * Math.pow(m2, level - p));
  },

  getMetaDamageMult() {
    const lvl = this.getMetaLevel('baseDmg');
    const basePart = Math.min(8, lvl) * 0.10;
    const extraPart = Math.max(0, lvl - 8) * 0.05;
    return 1 + basePart + extraPart;
  },

  getMetaStartGold() {
    const lvl = this.getMetaLevel('startGold');
    return 30 + Math.min(6, lvl) * 20 + Math.max(0, lvl - 6) * 15;
  },

  getMetaCrystalLuckMult() {
    const lvl = this.getMetaLevel('crystalLuck');
    return 1 + Math.min(5, lvl) * 0.20 + Math.max(0, lvl - 5) * 0.08;
  },

  // === V4.2_META_MASTERY_HELPERS_START ===
  getMetaBaseHp() {
    const lvl = this.getMetaLevel('baseHp');
    const mult = 1 + Math.min(8, lvl) * 0.12 + Math.max(0, lvl - 8) * 0.06;
    return Math.round(160 * mult);
  },

  getMetaBaseRegen() {
    const lvl = this.getMetaLevel('baseHp');
    return +(0.4 + Math.min(8, lvl) * 0.3 + Math.max(0, lvl - 8) * 0.2).toFixed(1);
  },

  getMetaTowerMult() {
    const lvl = this.getMetaLevel('towerMastery');
    return 1 + Math.min(8, lvl) * 0.10 + Math.max(0, lvl - 8) * 0.05;
  },

  getMetaSkillCdMult() {
    const lvl = this.getMetaLevel('skillMastery');
    const red = Math.min(0.45, Math.min(6, lvl) * 0.04 + Math.max(0, lvl - 6) * 0.02);
    return +(1 - red).toFixed(3);
  },

  getMetaSkillDmgMult() {
    const lvl = this.getMetaLevel('skillMastery');
    return 1 + Math.min(6, lvl) * 0.12 + Math.max(0, lvl - 6) * 0.06;
  },

  getMetaOverdriveDur() {
    const lvl = this.getMetaLevel('skillMastery');
    return +(5.5 + Math.min(2.5, lvl * 0.25)).toFixed(2);
  },

  isMetaAdUsed(id) {
    const used = window.BastiCore.SDK && window.BastiCore.SDK.data && window.BastiCore.SDK.data.metaAdUsed;
    return !!(used && used[id]);
  },

  hasAnyMetaAdAvailable() {
    if (!window.BastiCore.SDK || !window.BastiCore.SDK.canShowRewarded || !window.BastiCore.SDK.canShowRewarded()) {
      return false;
    }
    return this.META_DEFS.some(def => !this.metaLock(def.id) && !this.isMetaAdUsed(def.id));
  },

  upgradeMetaWithAd(id) {
    if (this._adBusy || this.metaLock(id)) return;
    const def = this.META_DEFS.find(d => d.id === id);
    if (!def) return;
    const T = k => window.BastiCore.I18N.t(k);

    if (!window.BastiCore.SDK.canShowRewarded || !window.BastiCore.SDK.canShowRewarded()) {
      window.BastiCore.Audio.playDenied();
      return;
    }
    if (this.isMetaAdUsed(id)) {
      window.BastiCore.Audio.playDenied();
      this.showToast(T('meta_ad_wait_title'), T('meta_ad_wait_sub'), 'info');
      return;
    }

    this._adBusy = true;
    const body = document.getElementById('meta-shop-body');
    if (body) {
      body.querySelectorAll('[data-meta-ad]').forEach(b => { b.disabled = true; });
    }

    window.BastiCore.SDK.showRewardedVideo('meta_' + id).then(ok => {
      this._adBusy = false;
      if (!ok) {
        const _unav = window.BastiCore.SDK._lastAdReason && window.BastiCore.SDK._lastAdReason !== 'NOT_COMPLETED'; this.showToast(T(_unav ? 'ad_unavail_title' : 'ad_not_done_title'), T(_unav ? 'ad_unavail_sub' : 'ad_not_done_sub'), 'info');
        this.renderMetaShop();
        return;
      }

      const sdk = window.BastiCore.SDK.data;
      if(this.metaLock(id)){this.renderMetaShop();return;}
      const lvl = this.getMetaLevel(id);
      sdk.meta = sdk.meta || {};
      sdk.meta[id] = lvl + 1;
      sdk.metaAdUsed = sdk.metaAdUsed || {};
      sdk.metaAdUsed[id] = true;
      if (def.sec === 'walls' || def.sec === 'guard' && lvl===0) {
        sdk.ringEnabled = sdk.ringEnabled || {};
        sdk.ringEnabled[id] = true;
      }
      window.BastiCore.SDK.save();
      window.BastiCore.SDK._flushCloud();
      window.BastiCore.Audio.playTierUp(true);
      this.buffs = window.BastiCore.V7.bonuses();
      this.initRingWallsForRun();
      this.checkAchievements(false);
      this.renderMetaShop();
      this.markTutAction('metaItemBought', id);
      this.refreshMenuStats();
      this.showToast(
        T('meta_ad_done_title'),
        `${T(def.nameKey)} — ${T('lvl_short')} ${lvl + 1}`,
        'ach'
      );
    }).catch(() => {
      this._adBusy = false;
      this.renderMetaShop();
    });
  },
  // === V4.2_META_MASTERY_HELPERS_END ===

  getMetaCost(def) {
    const lvl = this.getMetaLevel(def.id);
    if(def.sec==='guard')return Math.round(def.baseCost*(1+.85*lvl+.24*lvl*lvl)*1.075**Math.max(0,lvl-11));
    if(def.sec==='walls')return Math.round(def.baseCost*(1+.75*lvl+.14*lvl*lvl)*(1+Math.min(.65,Math.max(0,lvl-4)*.04)));
    const cap = def.baseCap || 5;
    if (lvl <= cap) return Math.round(def.baseCost * Math.pow(def.mult, lvl));
    return Math.round(def.baseCost * Math.pow(def.mult, cap) * Math.pow(1.38, lvl - cap));
  },

  activeMetaTab: 'upgrades',
  _artUpgradedInTut: false,

  getMetaSummary() {
    const bank = window.BastiCore.SDK.data.crystals || 0;
    let affordableUpgrades = 0;
    let minMissing = Infinity;
    let firstWallDef = null;
    let firstAnyDef = null;
    for (const def of this.META_DEFS) {
      if (this.metaLock(def.id)) continue;
      const cost = this.getMetaCost(def);
      if (bank >= cost) {
        affordableUpgrades++;
        if (def.sec === 'walls' && !firstWallDef) firstWallDef = def;
        if (!firstAnyDef) firstAnyDef = def;
      } else {
        minMissing = Math.min(minMissing, cost - bank);
      }
    }
    const artSum = (window.BastiCore.V7 && typeof window.BastiCore.V7.getArtifactUpgradeSummary === 'function')
      ? window.BastiCore.V7.getArtifactUpgradeSummary()
      : { ownedCount: 0, affordableCount: 0, minMissing: Infinity, firstAffordableId: null, firstAdId: null, firstAffordableName: null };
    minMissing = Math.min(minMissing, artSum.minMissing);
    return {
      bank,
      affordable: affordableUpgrades + artSum.affordableCount,
      affordableUpgrades,
      affordableArtifacts: artSum.affordableCount,
      ownedArtifacts: artSum.ownedCount,
      artSum,
      minMissing,
      suggested: firstWallDef || firstAnyDef
    };
  },

  refreshMetaBadges() {
    const sum = this.getMetaSummary();
    ['menu-meta-badge', 'go-meta-badge'].forEach(bid => {
      const el = document.getElementById(bid);
      if (!el) return;
      if (sum.affordable > 0) {
        el.textContent = sum.affordable;
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    });

    const teaser = document.getElementById('go-meta-teaser');
    if (teaser) {
      const T = k => window.BastiCore.I18N.t(k);
      const tv = this._getTutV2();
      teaser.classList.remove('is-mission');
      const showArtTeaser = sum.artSum && sum.artSum.firstAffordableName &&
        ((tv && tv.metaShopDone && !tv.artTutDone) || !sum.suggested);
      if (this._lastDefeatByBossIncomplete) {
        teaser.textContent = T('go_boss_build4_mission').replace('{built}', String(this._lastDefeatTurretCount || 0));
        teaser.classList.add('is-ready', 'is-mission');
      } else if (showArtTeaser) {
        teaser.textContent = '★ ' + T('go_can_buy_art').replace('{name}', sum.artSum.firstAffordableName);
        teaser.classList.add('is-ready');
      } else if (sum.suggested) {
        const key = sum.suggested.sec === 'walls' ? 'go_can_buy_wall' : 'go_can_buy_upg';
        teaser.textContent = '★ ' + T(key).replace('{name}', T(sum.suggested.nameKey));
        teaser.classList.add('is-ready');
      } else if (this.hasAnyMetaAdAvailable() || (sum.artSum && sum.artSum.firstAdId)) {
        teaser.textContent = '★ ' + T('go_can_ad_hint');
        teaser.classList.add('is-ready');
      } else if (sum.minMissing < Infinity) {
        teaser.textContent = T('meta_need_hint') + ' ' + sum.minMissing;
        teaser.classList.remove('is-ready');
      } else {
        teaser.textContent = '★ ' + T('max') + '!';
        teaser.classList.add('is-ready');
      }
    }
  },

  openMetaShop(returnScreen, tab) {
    this._metaReturnScreen = returnScreen || 'screen-menu';
    this.activeMetaTab = (tab === 'artifacts') ? 'artifacts' : 'upgrades';
    this._tutMetaScrolledKey = null;
    this._metaUpgradedInTut = false;
    this._artUpgradedInTut = false;
    this._inNudgeMetaVisit = false;
    const _tvOpen = this._getTutV2();
    if (this._metaReturnScreen === 'screen-gameover' && (this._declinedRevive || this._reviveUsedThisRun) && _tvOpen?.metaShopDone) {
      this._metaNudgedThisGameOver = true;
      this._inNudgeMetaVisit = true;
    } else if (_tvOpen && _tvOpen.metaShopDone && (_tvOpen.metaNudgeCount || 0) < 2 && !this._metaNudgedThisGameOver) {
      this._metaNudgedThisGameOver = true;
      this._inNudgeMetaVisit = true;
      _tvOpen.metaNudgeCount = (_tvOpen.metaNudgeCount || 0) + 1;
      window.BastiCore.SDK.save();
    }
    this.hideAllOverlays();
    const modal = document.getElementById('screen-meta');
    if (modal) modal.classList.remove('hidden');
    const body = document.getElementById('meta-shop-body');
    if (body) body.scrollTop = 0;
    this.syncPlayButtons();
    this.renderMetaShop();
    this.updateTutorialHand(0);
    window.BastiCore.SDK.refreshAdAvailability?.(() => {
      const m = document.getElementById('screen-meta');
      if (m && !m.classList.contains('hidden')) this.renderMetaShop();
    });
  },

  closeMetaShop() {
    this._inNudgeMetaVisit = false;
    this._finishMetaWallsTutIfUsed();
    const modal = document.getElementById('screen-meta');
    if (modal) modal.classList.add('hidden');
    const back = document.getElementById(this._metaReturnScreen || 'screen-menu');
    if (back) back.classList.remove('hidden');
    this.refreshMenuStats();
  },

  getRingPortraitHtml(id) {
    if (id === 'moat') return '<img src="assets/icons/marsh_moat.webp?v=1" alt="" draggable="false">';
    if (id === 'wallWood') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="32" cy="36" rx="22" ry="16" fill="none" stroke="#1c2129" stroke-width="11"/>
        <ellipse cx="32" cy="36" rx="22" ry="16" fill="none" stroke="#b57138" stroke-width="6.5" stroke-dasharray="6 2"/>
        <ellipse cx="32" cy="33" rx="22" ry="16" fill="none" stroke="#e0a060" stroke-width="2" stroke-dasharray="4 4"/>
      </svg>`;
    }
    if (id === 'wallStone') {
      return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="32" cy="36" rx="22" ry="16" fill="none" stroke="#1c2129" stroke-width="12"/>
        <ellipse cx="32" cy="35" rx="22" ry="16" fill="none" stroke="#7d8a9c" stroke-width="7.5"/>
        <ellipse cx="32" cy="32" rx="22" ry="16" fill="none" stroke="#cbd5e1" stroke-width="3.5" stroke-dasharray="8 5"/>
      </svg>`;
    }
    return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="32" cy="36" rx="21" ry="15" fill="none" stroke="#141921" stroke-width="12"/>
      <ellipse cx="32" cy="35" rx="21" ry="15" fill="none" stroke="#475569" stroke-width="7.5"/>
      <ellipse cx="32" cy="32" rx="21" ry="15" fill="none" stroke="#fbbf24" stroke-width="2.5" stroke-dasharray="4 6"/>
      <polygon points="32,12 36,20 28,20" fill="#fb923c" stroke="#141921" stroke-width="1.6"/>
      <polygon points="32,58 36,50 28,50" fill="#fb923c" stroke="#141921" stroke-width="1.6"/>
      <polygon points="5,35 13,39 13,31" fill="#fb923c" stroke="#141921" stroke-width="1.6"/>
      <polygon points="59,35 51,39 51,31" fill="#fb923c" stroke="#141921" stroke-width="1.6"/>
    </svg>`;
  },

  renderMetaShop() {
    const body = document.getElementById('meta-shop-body');
    const bankEl = document.getElementById('meta-crystals-val');
    if (!body) return;
    const prevScroll = body.scrollTop || 0;
    const bank = window.BastiCore.SDK.data.crystals || 0;
    if (bankEl) bankEl.textContent = this.formatNum(bank);
    // === V7.8_META_TABS_START ===
    const sum = this.getMetaSummary();
    const tabsBar = document.getElementById('meta-tabs');
    if (tabsBar) {
      tabsBar.classList.remove('hidden');
      tabsBar.querySelectorAll('.meta-tab').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-meta-tab') === this.activeMetaTab);
      });
    }
    const upgBdg = document.getElementById('meta-tab-upg-badge');
    if (upgBdg) {
      upgBdg.textContent = sum.affordableUpgrades;
      upgBdg.classList.toggle('hidden', sum.affordableUpgrades <= 0);
    }
    const artCnt = document.getElementById('art-count');
    if (artCnt) artCnt.textContent = sum.ownedArtifacts + '/25';
    const artBdg = document.getElementById('meta-tab-art-badge');
    if (artBdg) {
      artBdg.textContent = sum.affordableArtifacts;
      artBdg.classList.toggle('hidden', sum.affordableArtifacts <= 0);
    }

    if (this.activeMetaTab === 'artifacts') {
      body.innerHTML = window.BastiCore.V7.collection(this);
      window.BastiCore.V7.bindCollection(this, body);
      if (prevScroll > 0) body.scrollTop = prevScroll;
      if (window.BastiCore.Panels?.fit) window.BastiCore.Panels.fit();
      return;
    }
    // === V7.8_META_TABS_END ===
    const T = k => window.BastiCore.I18N.t(k);
    const I = k => window.BastiCore.Icons.html(k);
    const canShowAd = !!(window.BastiCore.SDK && window.BastiCore.SDK.canShowRewarded && window.BastiCore.SDK.canShowRewarded());

    const themeMap = {
      moat: 'theme-emerald', wallWood: 'theme-wood', wallStone: 'theme-stone', wallIron: 'theme-iron',
      baseDmg: 'theme-dmg', startGold: 'theme-gold', crystalLuck: 'theme-sapphire',
      baseHp: 'theme-emerald', towerMastery: 'theme-cobalt', skillMastery: 'theme-arcane',
      relicPower: 'theme-relic', cardMastery: 'theme-deck', tacticalGuild: 'theme-guild'
    };

    const buildGrid = sec => {
      const defs = this.META_DEFS.filter(d => d.sec === sec);
      return defs.map(def => {
        const lvl = this.getMetaLevel(def.id);
        const cap = def.baseCap || 5;
        const cost = this.getMetaCost(def);
        const lock = this.metaLock(def.id);
        const can = !lock && bank >= cost;
        const adUsed = this.isMetaAdUsed(def.id);
        const btnCls = 'meta-buy-btn' + (can ? ' affordable' : '');
        const crysBtnTxt = `<span>+1 • ${this.formatNum(cost)}</span><span class="btn-crys-ico">${I('crystal')}</span>`;

        const payHintText = lock ? '' : lvl === 0 ? T('meta_pay_unlock') : T('meta_pay_upgrade');
        const adBtnHtml = canShowAd && !lock
          ? (adUsed
              ? `<button type="button" class="meta-ad-btn is-used" data-meta-ad="${def.id}" disabled><span class="meta-ad-txt">✓ ${T('meta_ad_after_battle')}</span></button>`
              : `<button type="button" class="meta-ad-btn is-ready" data-meta-ad="${def.id}"${this._adBusy ? ' disabled' : ''}><span class="meta-ad-tag">${T('ad_badge_txt')}</span><span class="meta-ad-txt">+1 ${T('lvl_short')}</span></button>`)
          : '';

        let portrait = I(def.ico);
        let toggleHtml = '';
        if (sec === 'walls' || sec==='guard') {
          const spLoaded = window.BastiCore.Assets.sprites[def.spriteKey];
          if(sec==='walls')portrait = (spLoaded && !spLoaded.isProcedural)
            ? `<img src="${spLoaded.canvas.src}" alt="${T(def.nameKey)}" draggable="false">`
            : this.getRingPortraitHtml(def.id);
          if (lvl > 0) {
            const on = this.isRingEnabled(def.id);
            toggleHtml = `<button type="button" class="ring-toggle-pill ${on ? 'is-on' : 'is-off'}" data-ring-toggle="${def.id}">${on ? '✓ ' + T('ring_on') : T('ring_off')}</button>`;
          } else {
            toggleHtml = `<span class="ring-order-badge">${T(def.ringKey)}</span>`;
          }
        }

        const isWallSec = sec === 'walls'||sec==='guard';
        let progHtml = '', lvlLabel = '';
        if (isWallSec) {
          const wPct = Math.min(100, Math.round((lvl / this.MAX_WALL_LEVEL) * 100));
          progHtml = `<div class="meta-wall-prog"><div style="width:${wPct}%"></div></div>`;
          lvlLabel = `${T('lvl_short')} ${lvl}/${this.MAX_WALL_LEVEL}`;
        } else {
          const rankNum = lvl > 0 ? Math.floor((lvl - 1) / cap) + 1 : 1;
          const filledInRank = lvl === 0 ? 0 : (((lvl - 1) % cap) + 1);
          const pipCls = rankNum >= 2 ? ' filled is-over' : ' filled';
          const pips = Array.from({ length: cap }, (_, idx) => `<span class="meta-pip${idx < filledInRank ? pipCls : ''}"></span>`).join('');
          progHtml = `<div class="meta-pips">${pips}</div>`;
          lvlLabel = `${T('lvl_short')} ${lvl}${rankNum >= 2 ? ' ★' + rankNum : ''}`;
        }
        const ws = sec==='walls' && def.id !== 'moat' ? this.getWallBaseStats(def.id, lvl || 1) : null;
        const descTxt = T(def.descKey)
          .replace('{slow}', String(this.moatSlow(lvl || 1)))
          .replace('{hp}', ws ? this.formatNum(ws.hp) : '0')
          .replace('{arm}', ws ? String(Math.round(ws.armor * 100)) : '0')
          .replace('{th}', ws ? this.formatNum(Math.round(ws.thorns)) : '0')
          .replace(/(НАВСЕГДА|PERMANENT)/g, '<b class="meta-forever-hi">$1</b>');

        return `
          <div class="meta-card ${themeMap[def.id] || def.id}">
            <div class="meta-card-in">
              <div>
                <div class="meta-card-top">
                  <div class="meta-ico-box ${def.cls}">${portrait}</div>
                  <div class="meta-c-info">
                    <div class="meta-c-name">${T(def.nameKey)}</div>
                    <div class="meta-lvl-row">
                      <span class="meta-c-lvl">${lvlLabel}</span>
                      ${toggleHtml}
                    </div>
                    ${progHtml}
                  </div>
                </div>
                <div class="meta-c-desc" style="margin-top:7px;">${descTxt}</div>
              </div>
              <div class="meta-actions-wrap">
                <div class="meta-pay-hint">${payHintText}</div>
                <div class="meta-btn-pair${canShowAd && !lock ? '' : ' is-single'}">
                  <button type="button" class="${btnCls}" data-meta-buy="${def.id}" ${lock ? 'disabled' : ''}>${lock ? T(lock) : crysBtnTxt}</button>
                  ${adBtnHtml}
                </div>
              </div>
            </div>
          </div>
        `;
      }).join('');
    };

    body.innerHTML = `
      <div>
        <div class="meta-sec-title">★ ${T('meta_sec_walls')}</div>
        <div class="meta-grid fortifications">${buildGrid('walls')}</div>
      </div>
      <div>
        <div class="meta-sec-title">♛ ${T('meta_sec_guard')}</div>
        <div class="meta-grid fortifications guard-grid">${buildGrid('guard')}</div>
      </div>
      <div>
        <div class="meta-sec-title">◆ ${T('meta_sec_talents')}</div>
        <div class="meta-grid">${buildGrid('talents')}</div>
      </div>
      <div>
        <div class="meta-sec-title">✦ ${T('meta_sec_mastery')}</div>
        <div class="meta-grid">${buildGrid('mastery')}</div>
      </div>
      <div>
        <div class="meta-sec-title">★ ${T('meta_sec_relics')}</div>
        <div class="meta-grid">${buildGrid('relics')}</div>
      </div>
    `;

    body.querySelectorAll('[data-meta-buy]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        const id = btn.getAttribute('data-meta-buy');
        const def = this.META_DEFS.find(d => d.id === id);
        if (!def || this.metaLock(id)) return;
        const lvl = this.getMetaLevel(id);
        const cost = this.getMetaCost(def);
        if ((window.BastiCore.SDK.data.crystals || 0) < cost) {
          this.showShortfall('crystals', cost - window.BastiCore.SDK.data.crystals);
          return;
        }
        window.BastiCore.SDK.data.crystals -= cost;
        window.BastiCore.SDK.data.meta = window.BastiCore.SDK.data.meta || {};
        window.BastiCore.SDK.data.meta[id] = lvl + 1;
        if (def.sec === 'walls' || def.sec === 'guard' && lvl===0) {
          window.BastiCore.SDK.data.ringEnabled = window.BastiCore.SDK.data.ringEnabled || {};
          window.BastiCore.SDK.data.ringEnabled[id] = true;
        }
        window.BastiCore.SDK.save();
        window.BastiCore.SDK._flushCloud?.();
        window.BastiCore.Audio.playTierUp(true);
        this.buffs = window.BastiCore.V7.bonuses();
        this.initRingWallsForRun();
        this.checkAchievements(false);
        this.renderMetaShop();
        this.markTutAction('metaItemBought', id);
        this.refreshMenuStats();
      });
    });

    body.querySelectorAll('[data-meta-ad]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        const id = btn.getAttribute('data-meta-ad');
        this.upgradeMetaWithAd(id);
      });
    });

    body.querySelectorAll('[data-ring-toggle]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        const id = btn.getAttribute('data-ring-toggle');
        const sdk = window.BastiCore.SDK;
        sdk.data.ringEnabled = sdk.data.ringEnabled || { wallWood: true, wallStone: true, wallIron: true };
        sdk.data.ringEnabled[id] = !this.isRingEnabled(id);
        sdk.save();
        window.BastiCore.Audio.playClick();
        this.initRingWallsForRun();
        this.renderMetaShop();
      });
    });
    if (prevScroll > 0) body.scrollTop = prevScroll;
  },

  // ================= 3 ЦЕЛЬНЫЕ КРУГОВЫЕ ИЗОМЕТРИЧЕСКИЕ СТЕНЫ =================
  getBonusChestReward() {
    return Math.round(1.7 * this.getWaveGold(Math.max(1, this.wave || 1)));
  },

  lateGoldFactor(wave) {
    return wave <= 100 ? 1 : 1.25 + .30 * Math.min(1, (wave - 101) / 49);
  },

  getWaveGold(wave) {
    return Math.round((28 + 7 * wave + 0.15 * wave * wave) * this.lateGoldFactor(wave));
  },

  getRealmReward(wave = this.wave) {
    const stage = Math.max(1, Math.floor(wave / 10));
    const prestige = Math.floor((stage - 1) / this.WORLDS.length);
    return {
      gold: Math.round(this.getWaveGold(10 * stage) * (2.5 + 0.15 * prestige)),
      crystals: Math.round((6 + 3 * stage) * (1 + 0.25 * prestige) * this.getMetaCrystalLuckMult()*(1+this.buff('gem')))
    };
  },

  devEnemyMult: 1.0,
  _devPanelInit: false,

  _getMaxActiveEnemies() {
    const isMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || this.width <= 760;
    const baseCap = isMobile ? 112 : 145;
    const mult = Math.max(1, Number(this.devEnemyMult) || 1);
    return Math.min(isMobile ? 180 : 240, Math.round(baseCap * mult));
  },

  getWaveGroupCount(wave, ignoreDevMult) {
    // V162: Плавный рост групп и длины волн сразу после 2-го мира (с волны 21+).
    const stage = Math.floor((Math.max(1, wave) - 1) / 10) + 1;
    const baseCount = wave > 100
      ? Math.min(54, 34 + Math.floor((wave - 100) / 5))
      : 11 + Math.min(20, Math.floor(wave / 4));
    const extraLen = stage <= 2 ? 0 : Math.round(Math.min(26, (stage - 2) * 1.75));
    const count = baseCount + extraLen;
    const raw = wave % 5 === 0 ? Math.ceil(count * 0.78) : count;
    const mult = ignoreDevMult ? 1 : Math.max(0.5, Math.min(3.0, Number(this.devEnemyMult) || 1));
    return Math.max(4, Math.round(raw * mult));
  },

  getWavePopulation(wave, ignoreDevMult) {
    // Больше противников после 2-го мира при сохранении высокого FPS.
    const step = Math.min(this.WORLDS.length - 1, Math.floor((wave - 1) / 10));
    const density = step === 0 ? 1 + Math.min(.38, Math.sqrt(wave - 1) * .14)
      : 1.42 + .48 * Math.min(step, 6) + .10 * Math.max(0, step - 6);
    const surge = wave < 3 ? 1 : step === 0 ? 2.15 : step === 1 ? 2.02 : 2.00;
    const raw = Math.round(this.getWaveGroupCount(wave, ignoreDevMult) * density * surge * (wave < 3 ? 1 : Math.min(1.28, 1.15 + .01 * (wave - 3))));
    const maxWavePop = ignoreDevMult ? 680 : Math.round(680 * Math.max(1, Number(this.devEnemyMult) || 1));
    return Math.max(4, Math.min(maxWavePop, raw));
  },

  // Only permanent power counts. Current gold, kills, temporary walls and
  // mid-battle spending never cause a difficulty jump or change rewards.
  getPermanentPressure() {
    // V165: Очень мягкий потолок (+12% HP / +8% урона); стены и артефакты почти не усиливают врагов,
    // поэтому любая прокачка стен, артефактов и пушек всегда заметно работает в пользу игрока!
    const level = id => this.getMetaLevel(id);
    let guard = 0;
    for (const d of window.BastiCore.Allies.defs) guard += this.isRingEnabled(d.id) ? level(d.id) : 0;
    const offense = Math.min(.025, .0006 * guard) + .008 * level('baseDmg') + .005 * level('towerMastery') + .003 * level('skillMastery');
    const economy = .004 * level('startGold') + .002 * level('crystalLuck');
    let defense = .006 * level('baseHp');
    for (const id of ['wallWood', 'wallStone', 'wallIron', 'moat']) {
      if (this.isRingEnabled(id)) defense += level(id) * .0015;
    }
    return {
      hp: Math.min(.12, offense + economy + defense * .12),
      damage: Math.min(.08, defense + economy * .15)
    };
  },

  getBossStats(wave, scale = this.getEnemyScale(wave)) {
    const tier = Math.max(1, Math.floor(wave / 5));
    const stage = Math.min(this.WORLDS.length, Math.ceil(wave / 10));
    const armor = stage <= 6
      ? Math.min(.21, .08 + (tier - 1) * .0055)
      : Math.min(.30, .145 + (stage - 6) * .0085);
    const bonus = stage <= 3 ? (.11 + (stage - 1) * .06) : (.18 + Math.min(.28, (stage - 4) * .012));
    const hpBase = stage <= 3 ? (750 + wave * 17.0) : (635 + Math.min(1020, wave * 10.0));
    const bossHpBoost = stage <= 6
      ? 1
      : (1 + Math.min(.55, (stage - 6) * .045) + (stage <= 10 ? 0 : Math.min(.45, (stage - 10) * .030)));
    const bossDmgBoost = stage <= 6
      ? 1
      : (1 + Math.min(.42, (stage - 6) * .032) + (stage <= 10 ? 0 : Math.min(.30, (stage - 10) * .020)));
    let hp = Math.round(hpBase * scale.hp * (1 - armor) * (1 + bonus) * 1.06 * bossHpBoost);
    // Keep the original +40% opening bonus. Ease the steepest campaign fights.
    if (stage <= 3) hp = Math.round(hp * 1.4);
    else if (wave <= this.WORLDS.length * 10 && stage >= 16 && stage <= 25) {
      const relief = [0.93, 0.82, 0.69, 0.58, 0.59, 0.60, 0.54, 0.59, 0.62, 0.68];
      hp = Math.round(hp * relief[stage - 16]);
    }
    if (stage >= 4 && wave <= this.WORLDS.length * 10) hp = Math.round(hp * 1.05);
    if (stage >= 4 && stage <= 8) hp = Math.round(hp * 1.20);
    return {
      tier,
      armor,
      hp,
      damage: Math.round((18.0 + Math.min(13, wave * .115)) * scale.damage * (1 + bonus * .28) * bossDmgBoost)
    };
  },

  getEnemyScale(wave, baseOnly = false) {
    const n = Math.max(0, wave - 1);
    const stage = Math.floor(n / 10) + 1;
    const early = 0.86 * Math.pow(1.124, Math.min(n, 10));
    const extra = Math.max(0, wave - 100);
    const m = Math.max(0, n - 10) - .22 * extra * extra / (extra + 28);
    const lateMult = 1 + m * 0.17 + m * m * 0.0185 + m * m * m * 0.000165;
    const prestige = Math.floor(n / (this.WORLDS.length * 10));
    const pressure = baseOnly ? { hp: 0, damage: 0 } : this.getPermanentPressure();
    const ramp = baseOnly ? 0 : Math.min(1, Math.max(0, wave - 2) / 19);
    const finale = prestige ? 0 : Math.max(0, (wave - 200) / 50);
    const latePressure = baseOnly || wave < 8 ? 1 : Math.min(1.07, 1.02 + (wave - 8) * .05 / 20);
    // V167 Studio Progression: плавный шаг Мир 3 -> Мир 4 (1.20 -> 1.26 вместо скачка 1.38)
    // и адекватный эндгейм Миров 11–25: сложно, интересно и честно проходимо без доната!
    const worldHpBoost = stage <= 3
      ? (1.04 + (stage - 1) * 0.08)
      : (1.26 + (stage - 4) * 0.058);
    const worldDmgBoost = stage <= 3
      ? (1.06 + (stage - 1) * 0.09)
      : (1.25 + Math.min(0.82, (stage - 4) * 0.036));
    const endgameHpMul = stage <= 10 ? 1 : (1 + (stage - 10) * 0.105 + Math.pow(stage - 10, 2) * 0.0038);
    const w7Hp = stage <= 6 ? 1 : (1 + (stage - 6) * 0.20 + (stage <= 10 ? 0 : Math.pow(stage - 10, 1.35) * 0.135));
    const w7Dmg = stage <= 6 ? 1 : (1 + (stage - 6) * 0.14 + (stage <= 10 ? 0 : Math.pow(stage - 10, 1.25) * 0.095));
    const diffHp = latePressure * (Math.pow(1.60, prestige) + .14 * finale) * (1 + pressure.hp + ramp * .13) * worldHpBoost * endgameHpMul * w7Hp;
    const diffDmg = latePressure * (1 + prestige * 0.45 + .14 * finale) * (1 + pressure.damage + ramp * .095) * worldDmgBoost * w7Dmg;
    const diffGold = 1 + prestige * 0.38;
    return {
      hp: early * lateMult * diffHp * (baseOnly ? 1 : 1.03),
      damage: (0.39 + n * 0.0158 + n * n * 0.000155) * diffDmg / (1 + Math.min(110, extra) * .0054),
      gold: (1.15 + n * 0.135 + n * n * 0.0019) * diffGold * this.lateGoldFactor(wave)
    };
  },

  // === V2.1_WALL_AID_ENGINE_START ===
  wallAidTimer: 18,
  wallAidOffer: null,
  wallAidLife: 0,
  wallAidMaxLife: 30,
  _wallAidLastId: null,
  _wallAidCycleIdx: 0,

  clearWallAid() {
    if(this._tutActiveKey==='wall_aid')this.hideTutorialHand();
    this.wallAidOffer = null;
    this.wallAidLife = 0;
    const btn = document.getElementById('btn-wall-aid');
    if (btn) {
      btn.classList.add('hidden');
      btn.style.display = 'none';
    }
  },

  getRingWallScale() {
    const w = Math.max(1, this.wave || 1);
    const diff = this.difficultyTier || 1;
    const baseHp = Math.min(4.2, (w - 1) * 0.065) + Math.min(6.3, Math.max(0, w - 66) * 0.075)
      + Math.min(6.5, Math.max(0, w - 150) * 0.130);
    const baseTh = Math.min(4.5, (w - 1) * 0.085) + Math.min(6.5, Math.max(0, w - 54) * 0.070)
      + Math.min(6.0, Math.max(0, w - 147) * 0.113);
    return {
      hpScale: (1 + baseHp)*(1+this.buff('wall')) * (1 + (diff - 1) * 0.75),
      thornsScale: (1 + baseTh)*(1+this.buff('thorn')) * (1 + (diff - 1) * 0.60)
    };
  },

  _makeRingSpecObj(wallId) {
    const map = {
      wallWood:  { id: 'wallWood',  tier: 'wood',  spriteKey: 'wallRingWood',  nameKey: 'w_wood_name',  defW: 642, defH: 640 },
      wallStone: { id: 'wallStone', tier: 'stone', spriteKey: 'wallRingStone', nameKey: 'w_stone_name', defW: 554, defH: 528 },
      wallIron:  { id: 'wallIron',  tier: 'iron',  spriteKey: 'wallRingIron',  nameKey: 'w_iron_name',  defW: 370, defH: 328 }
    };
    const cfg = map[wallId] || map.wallWood;
    const sp = window.BastiCore.Assets.sprites[cfg.spriteKey];
    let g;
    if (sp && sp.footprint) {
      const f = sp.footprint;
      g = {
        rx: f.rx, ry: f.ry, cy: f.cy !== undefined ? f.cy : 0,
        splitY: f.splitY,
        sideSplitY: f.sideSplitY !== undefined ? f.sideSplitY : (f.splitY - 8),
        innerRx: f.innerRx !== undefined ? f.innerRx : Math.round(f.rx * 0.72),
        barY: f.barY !== undefined ? f.barY : (f.ry + 8)
      };
    } else {
      const bw = (sp && sp.baseW) ? sp.baseW : cfg.defW;
      const bh = (sp && sp.baseH) ? sp.baseH : cfg.defH;
      const rx = Math.round(bw * 0.45);
      const ry = Math.round(bh * 0.30);
      g = { rx, ry, cy: 0, splitY: -Math.round(bh * 0.12), sideSplitY: -Math.round(bh * 0.15), innerRx: Math.round(rx * 0.72), barY: ry + 8 };
    }

    const lvl = Math.max(1, this.getMetaLevel(cfg.id));
    const sc = this.getRingWallScale();
    const bs = this.getWallBaseStats(cfg.id, lvl);
    const hp = Math.round(bs.hp * sc.hpScale);
    const armor = bs.armor;
    const thorns = bs.thorns > 0 ? Math.round(bs.thorns * sc.thornsScale) : 0;

    return Object.assign({}, cfg, g, { hp, maxHp: hp, armor, thorns, hitFlash: 0, burnGlow: 0, shake: 0 });
  },

  needsWallAid(id) {
    if (id === 'moat') return !this.moatLevel && this.ringWalls.some(r => r.id === 'wallWood' && r.hp > 0);
    return !this.ringWalls.some(r => r.id === id && r.hp > 0);
  },

  pickWallAidOffer() {
    const ids = ['wallWood', 'wallStone', 'wallIron'];
    const missing = ids.filter(id => this.needsWallAid(id));
    if (!missing.length) return null;
    // Keep the existing separate digging offer when a wooden wall protects the moat.
    if (this._wallAidLastId !== 'moat' && this.needsWallAid('moat')) return {id:'moat'};
    for (let i=0; i<ids.length; i++) {
      const id = ids[(this._wallAidCycleIdx + i) % ids.length];
      if (missing.includes(id)) return {id};
    }
  },

  showWallAidOffer() {
    const offer = this.pickWallAidOffer();
    if (!offer) { this.wallAidTimer = 2; return; }
    this._wallAidLastId = offer.id;
    const idxMap = { wallWood: 0, wallStone: 1, wallIron: 2 };
    const digging = offer.id === 'moat';
    if (!digging) this._wallAidCycleIdx = (idxMap[offer.id] + 1) % 3;

    const spec = digging ? { id: 'moat', nameKey: 'moat_name', tier: 'moat' }
      : this._makeRingSpecObj(offer.id);
    this.wallAidOffer = Object.assign(offer, { spriteKey: spec.spriteKey, nameKey: spec.nameKey, tier: spec.tier });
    this.wallAidLife = this.wallAidMaxLife;

    const btn = document.getElementById('btn-wall-aid');
    const thumb = document.getElementById('wall-aid-thumb');
    const kicker = document.getElementById('wall-aid-kicker');
    const title = document.getElementById('wall-aid-title');
    const fill = document.getElementById('wall-aid-bar-fill');
    if (!btn) return;

    const T = k => window.BastiCore.I18N.t(k);
    const sp = window.BastiCore.Assets.sprites[spec.spriteKey];
    if (thumb) {
      thumb.className = 'wa-thumb wa-t-' + spec.tier;
      thumb.innerHTML = (sp && !sp.isProcedural && sp.canvas && sp.canvas.src)
        ? `<img src="${sp.canvas.src}" alt="" draggable="false">`
        : this.getRingPortraitHtml(spec.id);
    }
    if (kicker) kicker.textContent = T(digging ? 'moat_crew' : 'wall_aid_badge');
    if (title) title.textContent = digging ? T('moat_dig') : T('wall_aid_raise') + ' · ' + T(spec.nameKey);
    if (fill) fill.style.width = '100%';

    btn.classList.remove('hidden', 'wa-moat', 'wa-wood', 'wa-stone', 'wa-iron');
    btn.classList.add('wa-' + spec.tier);
    btn.style.display = '';

    window.BastiCore.Audio.playWallAidReady();
    if (digging) this.showToast(T('moat_crew'), T('moat_offer').replace('{slow}', this.moatSlow(this.getMetaLevel('moat') || 1)), 'ach');
    else this.showToast(T('wall_aid_toast_title'), T('wall_aid_toast_sub').replace('{name}', T(spec.nameKey)), 'ach');
  },

  activateWallAid() {
    if (!this.wallAidOffer || this.state !== 'playing') return;
    const offer = this.wallAidOffer;
    if (!this.needsWallAid(offer.id)) return this.clearWallAid();
    if (offer.id === 'moat') {
      this.moatLevel = this.getMetaLevel('moat') || 1;
      this.borrowedMoat = true;
      this.addFloatText(0, -238, window.BastiCore.I18N.t('moat_done'), '#98f5cd', true);
      this.finishWallAid();
      return;
    }
    const spec = this._makeRingSpecObj(offer.id);
    const T = k => window.BastiCore.I18N.t(k);

    let ring = this.ringWalls.find(r => r.id === offer.id);
    if (!ring) {
      ring = spec;
      this.ringWalls.push(ring);
      const rank = { wallWood: 0, wallStone: 1, wallIron: 2 };
      this.ringWalls.sort((a, b) => (rank[a.id] ?? 9) - (rank[b.id] ?? 9));
    } else {
      ring.maxHp = Math.max(ring.maxHp, spec.maxHp);
      ring.hp = ring.maxHp;
    }
    window.BastiCore.Allies.enforceBounds(this);
    ring.hitFlash = 0.14;
    ring.shake = 0.8;

    const wallPadX = ring.tier === 'stone' ? 22 : (ring.tier === 'iron' ? 18 : 16);
    const wallPadY = ring.tier === 'stone' ? 18 : (ring.tier === 'iron' ? 15 : 14);
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp <= 0) continue;
      const rxEff = ring.rx + Math.min(38, e.radius * 0.95) + wallPadX + 4;
      const ryEff = ring.ry + Math.min(28, e.radius * 0.75) + wallPadY + 4;
      const dyC = e.y - (ring.cy || 0);
      const norm = Math.hypot(e.x / rxEff, dyC / ryEff);
      if (norm < 1.04) {
        const ang = (Math.abs(e.x) < 1 && Math.abs(dyC) < 1) ? (Math.random() * Math.PI * 2) : Math.atan2(dyC / ryEff, e.x / rxEff);
        e.x = Math.cos(ang) * (rxEff + 6);
        e.y = (ring.cy || 0) + Math.sin(ang) * (ryEff + 6);
        e.atkState = 'idle';
        e.atkT = 0;
        e.atkTargetKind = null;
        e.atkTargetRing = null;
        if (e.type === 'boss') e.bossMove = 'weapon';
        e.attackCd = Math.max(e.attackCd || 0, 0.25);
      }
    }

    const pCol = ring.tier === 'iron' ? '#fb923c' : (ring.tier === 'stone' ? '#cbd5e1' : '#f59e0b');
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      this.addParticles(Math.cos(a) * ring.rx, (ring.cy || 0) + Math.sin(a) * ring.ry, pCol, 2, 110, 'shard');
    }
    this.waveFx(0, ring.cy || 0, ring.ry * 0.72, ring.rx + 36, pCol, 0.45, 0.45);
    this.addFloatText(0, -238, T('wall_aid_built_fx'), '#86efac', true);
    this.finishWallAid();
  },

  finishWallAid() {
    window.BastiCore.Audio.playWallAidBuild();
    this.clearWallAid();
    this.markTutAction('usedWallAid');
    this.saveActiveRun();
    this.wallAidTimer = 26 + Math.random() * 8;
  },

  updateWallAid(rawDt) {
    if (this.state !== 'playing') { if (this._tutActiveKey) this.hideTutorialHand(); return; }
    if (this.wallAidOffer) {
      if (!this.needsWallAid(this.wallAidOffer.id)) {
        this.clearWallAid();
        this.wallAidTimer = 18;
        return;
      }
      this.wallAidLife -= rawDt;
      const fill = document.getElementById('wall-aid-bar-fill');
      if (fill) {
        const pct = Math.max(0, Math.min(100, (this.wallAidLife / Math.max(1, this.wallAidMaxLife)) * 100));
        fill.style.width = pct.toFixed(1) + '%';
      }
      if (this.wallAidLife <= 0) {
        this.clearWallAid();
        this.wallAidTimer = 22 + Math.random() * 8;
      }
      return;
    }

    if (this.wave < 2) return;
    this.wallAidTimer -= rawDt;
    if (this.wallAidTimer <= 0) {
      this.showWallAidOffer();
    }
  },
  // === V2.1_WALL_AID_ENGINE_END ===

  // === V2.7_TUT_HAND_ENGINE_START ===
  _tutActiveKey: null,
  _tutLockedTask: null,
  _tutLockedItemId: null,
  _tutTargetEl: null,
  _tutCooldown: 0,
  _metaUpgradedInTut: false,

  _getTutV2() {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (!sdk) return null;
    if (!sdk.tutV2) {
      sdk.tutV2 = {
        ver: 5, guardBuy:false,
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
        metaShopDone: false
      };
    }
    if (sdk.tutV2.metaWallsDone === undefined) sdk.tutV2.metaWallsDone = false;
    if (sdk.tutV2.metaShopDone === undefined) sdk.tutV2.metaShopDone = false;
    if (sdk.tutV2.metaNudgeCount === undefined) sdk.tutV2.metaNudgeCount = 0;
    if (sdk.tutV2.artTutDone === undefined) sdk.tutV2.artTutDone = false;
    if (sdk.tutV2.lowHpDefCount === undefined) sdk.tutV2.lowHpDefCount = 0;
    sdk.tutV2.ver=5; sdk.tutV2.guardBuy??=false;
    return sdk.tutV2;
  },

  _checkTutComplete(tv) {
    if (!tv) return;
    if (tv.towers4 && tv.skillQ && tv.skillW && tv.skillE && tv.atkUpg && tv.defUpg && tv.bonus && tv.wallAid) {
      tv.completed = true;
    }
  },

  _finishMetaWallsTutIfUsed() {
    const tv = this._getTutV2();
    let changed = false;
    if (this._metaUpgradedInTut) {
      if (tv) {
        tv.metaWallsDone = true;
        tv.metaShopDone = true;
        changed = true;
      }
      this._metaUpgradedInTut = false;
    }
    if (this._artUpgradedInTut) {
      if (tv) {
        tv.artTutDone = !window.BastiCore.V7.getArtifactUpgradeSummary().firstAffordableId;
        changed = true;
      }
      this._artUpgradedInTut = false;
    }
    if (!changed) return;
    window.BastiCore.SDK.save();
    this.activeBestiaryFilter = 'all';
    this.hideTutorialHand();
  },

  // META_DEFS follows the visible shop order. Visit each affordable card
  // once before suggesting a second level or starting another pass.
  _getNextAffordableMetaId(firstPassOnly = false) {
    const bank = window.BastiCore.SDK.data.crystals || 0;
    let repeat = null;
    for (const def of this.META_DEFS) {
      if (this.metaLock(def.id) || this.getMetaCost(def) > bank) continue;
      if (!this.getMetaLevel(def.id)) return def.id;
      if (!repeat || this.getMetaLevel(def.id) < this.getMetaLevel(repeat)) repeat = def.id;
    }
    return firstPassOnly ? null : repeat;
  },

  _resolveMetaWallsTutTarget() {
    const tv = this._getTutV2();
    if (!tv) return null;

    const isOpen = id => {
      const el = document.getElementById(id);
      return !!(el && !el.classList.contains('hidden'));
    };

    if (
      (this.state === 'gameover' && document.getElementById('screen-gameover').classList.contains('defeat-reading')) ||
      isOpen('ad-demo-overlay') ||
      isOpen('rotate-hint-overlay') ||
      isOpen('screen-revive') ||
      isOpen('screen-audio') ||
      isOpen('screen-records') ||
      isOpen('screen-reset-confirm') ||
      isOpen('screen-pause') ||
      isOpen('screen-realm') ||
      isOpen('screen-prestige') ||
      isOpen('screen-intro') ||
      isOpen('screen-reward-claimed') ||
      isOpen('screen-cards')
    ) {
      return null;
    }

    const artSum = (window.BastiCore.V7 && typeof window.BastiCore.V7.getArtifactUpgradeSummary === 'function')
      ? window.BastiCore.V7.getArtifactUpgradeSummary()
      : { ownedCount: 0, affordableCount: 0, firstAffordableId: null, firstAdId: null };

    // После отказа или повторного поражения ведём в усиления независимо от лимита напоминаний.
    // Конкретные покупки подсказываем только при первом обучении.
    const canTutMeta = !tv.metaShopDone;
    const nextArtId = (!tv.artTutDone && artSum.ownedCount > 0) ? (artSum.firstAffordableId || null) : null;
    const canTutArt = !!nextArtId;
    const nextMetaId = canTutMeta ? this._getNextAffordableMetaId(canTutArt) : null;
    const metaSumNow = this.getMetaSummary();
    const declined = this.state === 'gameover' && this._declinedRevive;
    const canSoftNudge = !canTutMeta && (tv.metaNudgeCount || 0) < 2 && !this._metaNudgedThisGameOver &&
      (metaSumNow.affordable > 0 || this.hasAnyMetaAdAvailable() || !!(artSum && artSum.firstAdId));

    if (isOpen('screen-meta')) {
      const shopBody = document.getElementById('meta-shop-body');
      if (shopBody && !shopBody._tutScrollBound) {
        shopBody._tutScrollBound = true;
        shopBody.addEventListener('scroll', () => {
          if (typeof this.updateTutorialHand === 'function') this.updateTutorialHand(0);
        }, { passive: true });
      }

      const pointInsideBody = (btn, scrollKey, handKey) => {
        if (!btn) return null;
        const br = shopBody ? shopBody.getBoundingClientRect() : null;
        let r = this._tutVisRect(btn);
        if (!r) return null;

        // Scroll only the shop, then anchor the fingertip to the actual button.
        // Leave manual scrolling alone until a new target is selected.
        if (br && this._tutMetaScrolledKey !== scrollKey) {
          this._tutMetaScrolledKey = scrollKey;
          if (r.top < br.top + 6 || r.bottom > br.bottom - 6) {
            const offset = (r.top + r.bottom - br.top - br.bottom) / 2;
            shopBody.scrollTo({top: shopBody.scrollTop + offset, behavior: 'instant'});
            r = this._tutVisRect(btn);
            if (!r) return null;
          }
        }
        if (br && (r.top < br.top || r.bottom > br.bottom)) return null;

        const cx = r.left + r.width * 0.48;
        const cy = r.top + r.height * 0.56;
        if (br && (cy < br.top + 6 || cy > br.bottom - 6 || cx < br.left + 6 || cx > br.right - 6)) {
          return null;
        }
        const pose = cy > this.height - 140 || cx < 105 ? 'dock' : 'side';
        return { key: handKey, x: cx, y: cy, el: btn, urgent: true, pose };
      };

      const pointToPlay = key => {
        this._tutMetaScrolledKey = null;
        const playBtn = document.getElementById('btn-meta-play');
        const pr = this._tutVisRect(playBtn);
        if (!pr) return null;
        const py = pr.top + pr.height * 0.48;
        const pose = (this.height - py) < 110 ? 'dock' : 'side';
        return {
          key,
          x: pr.left + pr.width * 0.52,
          y: py,
          el: playBtn,
          urgent: true,
          pose
        };
      };

      if (declined && this._metaReturnScreen === 'screen-gameover') {
        if (!metaSumNow.affordable) return pointToPlay('meta_go_battle');
        if (!canTutMeta) return null;
      }
      if (this._inNudgeMetaVisit) return null;

      const activeArtFlow = !tv.artTutDone && (
        this._artUpgradedInTut ||
        (canTutArt && (!nextMetaId || this.activeMetaTab === 'artifacts'))
      );

      if (activeArtFlow) {
        if (nextArtId) {
          if (this.activeMetaTab !== 'artifacts') {
            this._tutMetaScrolledKey = null;
            const tabBtn = document.querySelector('#meta-tabs [data-meta-tab="artifacts"]');
            const tr = this._tutVisRect(tabBtn);
            if (tr) {
              return {
                key: 'meta_tab_artifacts',
                x: tr.left + tr.width * 0.50,
                y: tr.top + tr.height * 0.56,
                el: tabBtn,
                urgent: true,
                pose: 'side'
              };
            }
            return null;
          }
          const btn = document.querySelector(`#meta-shop-body [data-art-buy="${nextArtId}"]`);
          return pointInsideBody(btn, 'art_' + nextArtId, 'meta_art_up_' + nextArtId);
        }
        if (this._artUpgradedInTut) {
          return pointToPlay('meta_art_go_battle');
        }
        return null;
      }

      if (canTutMeta) {
        if (nextMetaId) {
          if (this.activeMetaTab !== 'upgrades') {
            this._tutMetaScrolledKey = null;
            const tabBtn = document.querySelector('#meta-tabs [data-meta-tab="upgrades"]');
            const tr = this._tutVisRect(tabBtn);
            if (tr) {
              return {
                key: 'meta_tab_upgrades',
                x: tr.left + tr.width * 0.50,
                y: tr.top + tr.height * 0.56,
                el: tabBtn,
                urgent: true,
                pose: 'side'
              };
            }
          }
          const btn = document.querySelector(`#meta-shop-body [data-meta-buy="${nextMetaId}"]`);
          return pointInsideBody(btn, nextMetaId, 'meta_item_' + nextMetaId);
        }
        if (this._metaUpgradedInTut) {
          return pointToPlay('meta_go_battle');
        }
      }
      return null;
    }

    const needOpenMeta = (canTutMeta && (!!nextMetaId || this.hasAnyMetaAdAvailable())) || canTutArt || canSoftNudge;

    const guideAfterRevive = declined || (this.state === 'gameover' && this._reviveUsedThisRun);
    if (isOpen('screen-gameover') && (guideAfterRevive ? !this._metaNudgedThisGameOver : needOpenMeta)) {
      const btn = document.getElementById('btn-go-meta');
      const r = this._tutVisRect(btn);
      if (r && r.bottom <= this.height - 4 && r.top >= 4) {
        return {
          key: canTutArt && !nextMetaId ? 'go_open_meta_art' : 'go_open_meta',
          x: r.left + r.width * 0.12,
          y: r.top + r.height * 0.38,
          el: btn,
          urgent: true,
          pose: 'side'
        };
      }
      return null;
    }

    const totalRuns = (window.BastiCore.SDK && window.BastiCore.SDK.data && window.BastiCore.SDK.data.stats && window.BastiCore.SDK.data.stats.totalRuns) || 0;
    if (isOpen('screen-menu') && totalRuns >= 1 && needOpenMeta) {
      const btn = document.getElementById('btn-menu-meta');
      const r = this._tutVisRect(btn);
      if (r) {
        return {
          key: canTutArt && !nextMetaId ? 'menu_open_meta_art' : 'menu_open_meta',
          x: r.left + r.width * 0.12,
          y: r.top + r.height * 0.38,
          el: btn,
          urgent: true,
          pose: 'side'
        };
      }
    }

    return null;
  },

  _skillIdleTime: { meteor: 0, frost: 0, overdrive: 0 },
  _skillNudgeActive: null,
  _skillNudgeShowTimer: 0,
  _skillNudgeRestTimer: 0,
  _skillNudgeCycleIdx: 0,

  resetTutorialRunState() {
    this.hideTutorialHand();
    this._tutLockedTask = null;
    this._tutLockedItemId = null;
    this._tutCooldown = 0.55;
    this._skillIdleTime = { meteor: 0, frost: 0, overdrive: 0 };
    this._skillNudgeActive = null;
    this._skillNudgeShowTimer = 0;
    this._skillNudgeRestTimer = 14;
    this._skillNudgeCycleIdx = 0;
    this._bossGuide = null;
    this._lowHpDefActive = false;
    this._lowHpDefStepIdx = 0;
    this._lowHpDefBought = { regen: false, shield: false, hp: false };
    this._lowHpDefTimer = 0;
    this._lowHpDefCooldown = 0;
    this._lowHpDefArmed = true;
    this._lowHpDefCountedThisSession = false;
  },

  markTutAction(actionKey, arg) {
    if (actionKey === 'metaArtBought') {
      this._artUpgradedInTut = true;
      this.updateTutorialHand(0);
      return;
    }
    const tv = this._getTutV2();
    if (!tv) return;

    if (actionKey === 'metaItemBought' || actionKey === 'metaWallBought') {
      this._metaUpgradedInTut = true;
      this.updateTutorialHand(0);
      return;
    }

    let finishedLocked = false;

    if (actionKey === 'builtTower') {
      const builtCount = this.turrets.filter(t => t.type).length;
      if (builtCount >= 4) tv.towers4 = true;
      if (this._tutLockedTask === 'build_tower') finishedLocked = true;
    } else if (actionKey === 'usedSkill') {
      if (arg === 'meteor') tv.skillQ = true;
      else if (arg === 'frost') tv.skillW = true;
      else if (arg === 'overdrive') tv.skillE = true;
      if (this._tutLockedTask === 'skill_' + arg) finishedLocked = true;
    } else if (actionKey === 'upgraded') {
      const tab = arg || this.activeTab;
      if (tab === 'attack') {
        tv.atkUpg = true;
        if (this._tutLockedTask === 'upg_attack') finishedLocked = true;
      } else if (tab === 'defense') {
        tv.defUpg = true;
        if (this._tutLockedTask === 'upg_defense') finishedLocked = true;
      }
    } else if (actionKey === 'claimedBonus') {
      tv.bonus = true;
      if (this._tutLockedTask === 'claim_bonus') finishedLocked = true;
    } else if (actionKey === 'usedWallAid') {
      tv.wallAid = true;
    }

    this._checkTutComplete(tv);
    window.BastiCore.SDK.save();

    if (tv.completed || finishedLocked) {
      this._tutLockedTask = null;
      this._tutLockedItemId = null;
      this.hideTutorialHand();
      this._tutCooldown = actionKey === 'usedSkill' ? 0.52 : 0.45;
    }
  },

  hideTutorialHand() {
    const bg = document.getElementById('boss-guide');
    if (bg) {
      bg.classList.add('hidden');
      bg.classList.remove('soft-nudge', 'is-boss-focus', 'is-boss-locked', 'skills');
      bg.style.maxWidth = '';
      bg.removeAttribute('data-cta');
    }
    const wrap = document.getElementById('tut-hand');
    if (wrap) {
      wrap.classList.add('hidden');
      wrap.classList.remove('is-urgent', 'is-soft-nudge', 'is-boss-target', 'is-lowhp-def');
    }
    const lhg = document.getElementById('lowhp-guide');
    if (lhg) lhg.classList.add('hidden');
    if (this._tutTargetEl) {
      this._tutTargetEl.classList.remove('tut-target-pulse', 'tut-urgent-pulse');
      this._tutTargetEl = null;
    }
    this._tutActiveKey = null;
  },

  // Два строгих положения по эталонам:
  //   pose === 'dock' -> сверху-справа вниз-влево (rot = -148°, flip = +1)
  //   pose === 'side' -> снизу-слева вверх-вправо (rot = +64°, flip = -1)
  _computeHandPose(tx, ty, poseKind) {
    const handH = this.height <= 500 ? 102 : (this.width <= 680 ? 124 : (this.width <= 1024 ? 122 : 148));

    if (poseKind === 'dock') {
      const availRight = Math.max(40, this.width - tx - 6);
      const availTop = Math.max(40, ty - 6);
      const fit = Math.max(0.72, Math.min(1.0, availRight / (handH * 0.72), availTop / (handH * 0.80)));
      return { rot: -148, sx: +fit.toFixed(3), sy: +fit.toFixed(3) };
    }

    const availLeft = Math.max(40, tx - 6);
    const availBottom = Math.max(40, this.height - ty - 6);
    const fit = Math.max(0.66, Math.min(1.0, availLeft / (handH * 0.85), availBottom / (handH * 0.65)));
    return { rot: 64, sx: +(-fit).toFixed(3), sy: +fit.toFixed(3) };
  },

  _placeTutHandAt(tx, ty, targetEl, isUrgent, poseKind) {
    const wrap = document.getElementById('tut-hand');
    if (!wrap) return;
    if (this._tutTargetEl && this._tutTargetEl !== targetEl) {
      this._tutTargetEl.classList.remove('tut-target-pulse', 'tut-urgent-pulse');
    }
    const guide = document.getElementById('boss-guide');
    if (guide?.dataset.step?.startsWith('learn:') && !this._tutActiveKey?.startsWith('skill_')) {
      guide.classList.add('hidden');
      delete guide.dataset.step;
    }
    this._tutTargetEl = targetEl || null;
    if (this._tutTargetEl) {
      this._tutTargetEl.classList.add('tut-target-pulse');
      this._tutTargetEl.classList.toggle('tut-urgent-pulse', !!isUrgent);
    }

    const safeX = Math.max(18, Math.min(this.width - 18, Math.round(tx)));
    const safeY = Math.max(22, Math.min(this.height - 18, Math.round(ty)));
    const pose = this._computeHandPose(safeX, safeY, poseKind || 'side');

    wrap.style.left = safeX + 'px';
    wrap.style.top = safeY + 'px';
    wrap.style.setProperty('--hand-rot', pose.rot + 'deg');
    wrap.style.setProperty('--hand-sx', String(pose.sx));
    wrap.style.setProperty('--hand-sy', String(pose.sy));
    wrap.classList.toggle('is-urgent', !!isUrgent);
    wrap.classList.remove('hidden');
  },

  _findFirstEmptyPedestalScreenPos() {
    const m = this.getCitadelMetrics(1);
    const bastions = m.sp && m.sp.bastions ? m.sp.bastions : null;
    for (let i = 0; i < this.turrets.length; i++) {
      const t = this.turrets[i];
      if (!t.type) {
        const b = bastions && bastions[t.slotIdx !== undefined ? t.slotIdx : i];
        const wx = b ? b.nx * m.rw : t.x;
        const wy = b ? b.ny * m.rh : t.y;
        return { x: this.cx + wx * this.camScale, y: this.cy + wy * this.camScale };
      }
    }
    return null;
  },

  _getCheapestUnbuiltTower() {
    const defs = [
      { id: 'ballista', cost: 28 },
      { id: 'frost',    cost: 36 },
      { id: 'tesla',    cost: 44 },
      { id: 'mortar',   cost: 52 }
    ];
    for (let i = 0; i < defs.length; i++) {
      if ((this.upgrades[defs[i].id] || 0) === 0) return defs[i];
    }
    return null;
  },

  _getMinUpgradeCostForTab(tab) {
    const u = this.upgrades;
    if (tab === 'attack') {
      return Math.min(
        this.getSoftCost(10, u.dmg - 1, 1.27, 18, 1.20),
        this.getSoftCost(14, u.rate - 1, 1.35, 14, 1.22),
        this.getSoftCost(12, u.crit - 1, 1.34, 14, 1.22),
        this.getSoftCost(24, u.multi - 1, 1.48, 10, 1.26)
      );
    }
    return Math.min(this._defensePrice('hp'), this._defensePrice('regen'),
      this._defensePrice('shield'), this._defensePrice('thorns'));
  },

  _defensePrice(id) {
    const u = this.upgrades;
    switch (id) {
      case 'hp': return this.getSoftCost(14, u.hp - 1, 1.32, 16, 1.23);
      case 'regen': return this.getSoftCost(16, u.regen - 1, 1.38, 14, 1.24);
      case 'shield': return this.getSoftCost(24, u.shield, 1.42, 14, 1.25);
      case 'thorns': return this.getSoftCost(16, u.thorns, 1.38, 14, 1.22);
      default: return Infinity;
    }
  },

  _tutVisRect(el) {
    if (!el || el.classList.contains('hidden')) return null;
    const r = el.getBoundingClientRect();
    return (r.width > 4 && r.height > 4) ? r : null;
  },

  _dockPoint(r) {
    const fx = r.right > this.width - 105 ? 0.36 : 0.50;
    return { x: r.left + r.width * fx, y: r.top + r.height * 0.42 };
  },

  _pickNextTutTask(tv) {
    const builtCount = this.turrets.filter(t => t.type).length;
    if(tv.towers4 && builtCount>=4 && !tv.guardBuy && !(this.upgrades && this.upgrades.allyFootman > 0) && !this.pendingTurretBuild && this.runGold>=40)return 'guard';
    if(tv.completed)return null;
    const nextTower = !tv.towers4 ? this._getCheapestUnbuiltTower() : null;

    if (this.pendingTurretBuild && !tv.towers4) return 'build_tower';
    if (builtCount === 0 && nextTower && this.runGold >= nextTower.cost) return 'build_tower';

    if (builtCount >= 1 && !this.enemies.some(e=>e.bossMeta && e.hp>0) && (!tv.skillQ || !tv.skillW || !tv.skillE)) {
      const hasVisibleEnemy = this.enemies.some(e => e.hp > 0 && e.spawnAnim >= 0.35);
      if (hasVisibleEnemy) {
        if (!tv.skillQ && this.skills.meteor && this.skills.meteor.cd <= 0) return 'skill_meteor';
        if (!tv.skillW && this.skills.frost && this.skills.frost.cd <= 0) return 'skill_frost';
        if (!tv.skillE && this.skills.overdrive && this.skills.overdrive.cd <= 0) return 'skill_overdrive';
      }
    }

    if (!tv.bonus && this._tutVisRect(document.getElementById('btn-bonus'))) {
      return 'claim_bonus';
    }
    if (!tv.towers4 && nextTower && this.runGold >= nextTower.cost) return 'build_tower';
    if (tv.towers4 && !tv.atkUpg && this.runGold >= this._getMinUpgradeCostForTab('attack')) return 'upg_attack';
    if (tv.towers4 && tv.atkUpg && !tv.defUpg && this.runGold >= this._getMinUpgradeCostForTab('defense')) return 'upg_defense';

    return null;
  },

  _resolveLockedTaskTarget(task, tv) {
    const visRect = el => this._tutVisRect(el);

    if(task==='guard'){
      if(tv.guardBuy||this.runGold<40)return null;
      const buy=this.activeTab==='guard';
      const el=document.querySelector(buy?'#dock-grid .buy-btn[data-item-id="allyFootman"]':'.dock-tab[data-tab="guard"]');
      const r=visRect(el);
      return r?{key:buy?'guard_hire':'guard_tab',...this._dockPoint(r),el,urgent:buy,pose:'dock'}:null;
    }
    if (task === 'build_tower') {
      if (tv.towers4) return null;
      if (this.pendingTurretBuild) {
        const ped = this._findFirstEmptyPedestalScreenPos();
        if (ped && ped.y > 70 && ped.y < this.height - (this._dockH || 170) - 24) {
          return { key: 'place_pedestal', x: ped.x, y: ped.y, el: null, urgent: true, pose: 'side' };
        }
        const autoEl = document.getElementById('btn-auto-place');
        const ar = visRect(autoEl);
        if (ar) return { key: 'place_auto', x: ar.left + ar.width * 0.44, y: ar.top + ar.height * 0.56, el: autoEl, urgent: true, pose: 'side' };
        return null;
      }

      const nextTower = this._getCheapestUnbuiltTower();
      if (!nextTower || this.runGold < nextTower.cost) return null;

      if (this.activeTab !== 'turrets') {
        const tabBtn = document.querySelector('.dock-tab[data-tab="turrets"]');
        const tr = visRect(tabBtn);
        if (tr) {
          const pt = this._dockPoint(tr);
          return { key: 'tut_tab_turrets', x: pt.x, y: pt.y, el: tabBtn, urgent: false, pose: 'dock' };
        }
        return null;
      }
      const buyBtn = document.querySelector(`#dock-grid .buy-btn[data-item-id="${nextTower.id}"]`) || document.querySelector('#dock-grid .buy-btn.affordable');
      const br = visRect(buyBtn);
      if (br) {
        const pt = this._dockPoint(br);
        return { key: 'tut_buy_' + nextTower.id, x: pt.x, y: pt.y, el: buyBtn, urgent: true, pose: 'dock' };
      }
      return null;
    }

    if (task === 'skill_meteor' || task === 'skill_frost' || task === 'skill_overdrive') {
      const id = task.slice(6);
      const flag = id === 'meteor' ? 'skillQ' : (id === 'frost' ? 'skillW' : 'skillE');
      if (tv[flag] || !this.skills[id] || this.skills[id].cd > 0) return null;
      const skEl = document.getElementById('skill-' + id);
      const sr = visRect(skEl);
      if (sr) return { key: task, x: sr.left + sr.width * 0.36, y: sr.top + sr.height * 0.52, el: skEl, urgent: true, pose: 'side' };
      return null;
    }

    if (task === 'upg_attack' || task === 'upg_defense') {
      const tab = task === 'upg_attack' ? 'attack' : 'defense';
      const done = task === 'upg_attack' ? tv.atkUpg : tv.defUpg;
      if (done || this.runGold < this._getMinUpgradeCostForTab(tab)) return null;

      if (this.activeTab !== tab) {
        this._tutLockedItemId = null;
        const tabBtn = document.querySelector(`.dock-tab[data-tab="${tab}"]`);
        const tr = visRect(tabBtn);
        if (tr) {
          const pt = this._dockPoint(tr);
          return { key: 'tut_tab_' + tab, x: pt.x, y: pt.y, el: tabBtn, urgent: false, pose: 'dock' };
        }
        return null;
      }

      let buyBtn = this._tutLockedItemId
        ? document.querySelector(`#dock-grid .buy-btn.affordable[data-item-id="${this._tutLockedItemId}"]`)
        : null;
      if (!buyBtn) {
        buyBtn = document.querySelector('#dock-grid .buy-btn.affordable');
        this._tutLockedItemId = buyBtn ? buyBtn.getAttribute('data-item-id') : null;
      }
      const br = visRect(buyBtn);
      if (br) {
        const pt = this._dockPoint(br);
        return { key: 'tut_buy_' + tab + '_' + (this._tutLockedItemId || 'any'), x: pt.x, y: pt.y, el: buyBtn, urgent: false, pose: 'dock' };
      }
      return null;
    }

    if (task === 'claim_bonus') {
      if (tv.bonus) return null;
      const bonusBtn = document.getElementById('btn-bonus');
      const br = visRect(bonusBtn);
      if (br) return { key: 'bonus_chest', x: br.left + br.width * 0.32, y: br.top + br.height * 0.58, el: bonusBtn, urgent: true, pose: 'side' };
      return null;
    }

    return null;
  },

  // === V170_BOSS_GUIDE_JS_START ===
  _lockOnBossTarget(e) {
    if (!e || e.hp <= 0 || !this.enemies || this.enemies.indexOf(e) === -1) return false;
    const changed = (this.focusTarget !== e);
    this.focusTarget = e;
    this.focusLockAnim = 1.0;
    if (changed && window.BastiCore.Audio && typeof window.BastiCore.Audio.playTargetLock === 'function') {
      window.BastiCore.Audio.playTargetLock(false);
    }
    if (typeof this.waveFx === 'function') {
      this.waveFx(e.x, this.getHitY(e), 14, Math.max(46, (e.radius || 32) * 1.45), '#ffd859', 0.28, 0.34);
    }
    return true;
  },

  _placeBossFocusBanner(panel, w, h, tx, ty) {
    const W = this.width;
    const H = this.height;
    const dockH = this._dockH || (H <= 500 ? 116 : (W <= 680 ? 236 : 168));
    const dockTop = H - dockH;
    const isShortLand = H <= 500;
    const isPortPhone = W <= 680 && H > W;

    let leftHudRight = 0;
    let leftHudBottom = 0;
    for (const sel of ['#hud .hud-left', '#hud .wave-plate', '#boss-bar-wrap', '#diff-plate', '#deck-btn']) {
      const node = document.querySelector(sel);
      if (!node || node.classList.contains('hidden') || node.hidden) continue;
      const r = node.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        if (r.right > leftHudRight) leftHudRight = r.right;
        if (r.bottom > leftHudBottom) leftHudBottom = r.bottom;
      }
    }

    let rightHudLeft = W;
    for (const sel of ['#hud .ctrl-row', '#btn-bonus', '#btn-wall-aid']) {
      const node = document.querySelector(sel);
      if (!node || node.classList.contains('hidden')) continue;
      const r = node.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && r.top < (isShortLand ? 70 : 120)) {
        if (r.left < rightHudLeft) rightHudLeft = r.left;
      }
    }

    const hpBarY = this.cy - 262 * (this.camScale || 1);
    const gapW = rightHudLeft - leftHudRight;

    if (!isPortPhone && gapW >= 210) {
      panel.style.maxWidth = Math.min(444, Math.floor(gapW - 14)) + 'px';
      w = panel.offsetWidth || w;
      h = panel.offsetHeight || h;
    } else {
      panel.style.maxWidth = '';
    }

    let px, py;
    if (!isPortPhone && gapW >= w + 12) {
      const idealCenter = (W - w) * 0.5;
      px = Math.max(leftHudRight + 7, Math.min(rightHudLeft - w - 7, idealCenter));
      py = isShortLand ? 4 : 10;
      if (isShortLand && py + h > hpBarY - 3) {
        py = Math.max(3, hpBarY - h - 4);
      }
    } else if (isPortPhone) {
      px = (W - w) * 0.5;
      const underHudY = Math.max(8, leftHudBottom + 6);
      if (underHudY + h <= hpBarY - 6) {
        py = underHudY;
      } else {
        const skBar = document.getElementById('skills-bar');
        const skR = (skBar && !skBar.classList.contains('hidden')) ? skBar.getBoundingClientRect() : null;
        const safeBot = (skR && skR.height > 4) ? Math.min(dockTop, skR.top) : dockTop;
        py = Math.max(8, Math.min(underHudY, safeBot - h - 8));
      }
    } else {
      px = (W - w) * 0.5;
      const belowY = Math.max(8, leftHudBottom + 6);
      py = (belowY + h <= hpBarY - 4) ? belowY : 8;
    }

    panel.style.left = Math.round(Math.max(6, Math.min(W - w - 6, px))) + 'px';
    panel.style.top = Math.round(Math.max(4, Math.min(dockTop - h - 6, py))) + 'px';
  },

  _updateBossGuide(dt) {
    const guide = this._bossGuide;
    if (!guide) return false;
    const e = guide.enemy;
    const panel = document.getElementById('boss-guide');
    const end = () => {
      this._bossGuide = null;
      if (this._tutActiveKey === 'boss-guide' || (panel && !panel.classList.contains('hidden'))) {
        this.hideTutorialHand();
      }
      return false;
    };
    if (!panel || !e || e.hp <= 0 || !this.enemies.includes(e)) return end();

    // Кликабельная верхняя панель: нажатие на неё тоже наводит все пушки на босса!
    if (!panel._v170ClickBound) {
      panel._v170ClickBound = true;
      panel.addEventListener('pointerdown', ev => {
        if (!panel.classList.contains('is-boss-focus') || panel.classList.contains('is-boss-locked')) return;
        const cur = this._bossGuide && this._bossGuide.enemy;
        if (!cur || cur.hp <= 0) return;
        ev.preventDefault();
        ev.stopPropagation();
        window.BastiCore.Audio.unlock();
        this._lockOnBossTarget(cur);
      });
    }

    if (e.spawnAnim < 0.20) return true;
    guide.time += dt;

    const T = k => window.BastiCore.I18N.t(k);
    const en = window.BastiCore.I18N.lang === 'en';
    const compact = this.height <= 500 || this.width <= 520;
    const ids = ['meteor', 'frost', 'overdrive'];

    if (guide.skill < 0) {
      if (this.focusTarget === e) {
        if (guide.lockedAt === undefined || guide.lockedAt < 0) {
          guide.lockedAt = guide.time;
          // Палец сразу убираем после наведения, оставляем на 1.7с зелёное подтверждение сверху
          const handEl = document.getElementById('tut-hand');
          if (handEl) {
            handEl.classList.add('hidden');
            handEl.classList.remove('is-urgent', 'is-soft-nudge', 'is-boss-target', 'is-lowhp-def');
          }
        }
        if (guide.time - guide.lockedAt >= 1.7) {
          if (this.wave <= 10) {
            guide.skill = 0;
            guide.time = 0;
          } else {
            return end();
          }
        }
      } else if (guide.time >= 14.0) {
        if (this.wave <= 10) {
          guide.skill = 0;
          guide.time = 0;
        } else {
          return end();
        }
      }
    }

    const targeting = guide.skill < 0;
    if (targeting) {
      const dockTop = this.height - (this._dockH || 168);
      const rawTx = this.cx + e.x * this.camScale;
      const rawTy = this.cy + this.getHitY(e) * this.camScale;
      const tx = Math.max(38, Math.min(this.width - 38, rawTx));
      const ty = Math.max(58, Math.min(dockTop - 34, rawTy));

      const isLocked = (this.focusTarget === e);
      const useShort = this.height <= 500 || this.width <= 420;
      const showBossName = !isLocked && !useShort && this.width >= 720;
      const bossName = showBossName && e.bossNameKey ? T(e.bossNameKey) : '';
      const key = 'boss_v170:' + (isLocked ? 'ok' : 'aim') + ':' + (en ? 'en' : 'ru') + ':' + (useShort ? 's' : 'l') + ':' + bossName;

      if (panel.dataset.step !== key) {
        panel.dataset.step = key;
        panel.classList.remove('skills', 'soft-nudge');
        panel.classList.add('is-boss-focus');
        panel.classList.toggle('is-boss-locked', isLocked);
        if (isLocked) {
          panel.firstElementChild.textContent = T('boss_alert_locked_t');
          panel.lastElementChild.textContent = T('boss_alert_locked_s');
          panel.setAttribute('data-cta', T('boss_alert_locked_cta'));
        } else {
          panel.firstElementChild.textContent = bossName ? (T('boss_alert_title') + ' • ' + bossName) : T('boss_alert_title');
          panel.lastElementChild.textContent = T(useShort ? 'boss_alert_sub_short' : 'boss_alert_sub');
          panel.setAttribute('data-cta', T('boss_alert_cta'));
        }
      }
      panel.classList.remove('hidden');
      const w = panel.offsetWidth || 280;
      const h = panel.offsetHeight || 52;
      this._placeBossFocusBanner(panel, w, h, tx, ty);

      this._tutActiveKey = 'boss-guide';
      if (!isLocked) {
        const bossOnRight = tx >= this.width * 0.50;
        const poseKind = bossOnRight ? 'side' : 'dock';
        this._placeTutHandAt(tx, ty, null, true, poseKind);

        const hand = document.getElementById('tut-hand');
        if (hand) {
          hand.classList.remove('is-soft-nudge', 'is-lowhp-def');
          hand.classList.add('is-boss-target');
          const sc = this.height <= 500 ? 0.54 : (this.width <= 680 ? 0.64 : (this.width <= 1024 ? 0.72 : 0.80));
          if (bossOnRight) {
            hand.style.setProperty('--hand-rot', '62deg');
            hand.style.setProperty('--hand-sx', String(-sc));
            hand.style.setProperty('--hand-sy', String(sc));
          } else {
            hand.style.setProperty('--hand-rot', '-144deg');
            hand.style.setProperty('--hand-sx', String(sc));
            hand.style.setProperty('--hand-sy', String(sc));
          }
        }
      }
      return true;
    }

    // Фаза быстрой подсказки готовых скиллов на первых боссах (волны <= 10)
    while (guide.skill < ids.length) {
      const id = ids[guide.skill];
      if (this.skills[id]?.cd <= 0 && guide.time < 1.6) break;
      guide.skill++;
      guide.time = 0;
    }
    if (guide.skill >= ids.length) return end();

    const id = ids[guide.skill];
    const el = document.getElementById('skill-' + id);
    const rect = this._tutVisRect(el);
    if (!rect) return end();
    const tx = rect.left + rect.width * 0.46;
    const ty = rect.top + rect.height * 0.42;
    const title = 'QWE'[guide.skill] + ' · ' + T('sk_' + id + '_name');
    const copy = (en ? ['Blast foes!', 'Freeze foes!', 'Boost fire!'] : ['Удар по орде!', 'Заморозь всех!', 'Ускорь огонь!'])[guide.skill];
    const rot = 138;

    const key = 'boss_sk:' + guide.skill + ':' + (en ? 'en' : 'ru');
    if (panel.dataset.step !== key) {
      panel.dataset.step = key;
      panel.classList.remove('is-boss-focus', 'is-boss-locked', 'soft-nudge');
      panel.style.maxWidth = '';
      panel.removeAttribute('data-cta');
      panel.classList.add('skills');
      panel.firstElementChild.textContent = title;
      panel.lastElementChild.textContent = copy;
    }
    panel.classList.remove('hidden');
    const w = panel.offsetWidth || 160, h = panel.offsetHeight || 44;
    const bar = document.getElementById('skills-bar').getBoundingClientRect();
    let px, py;
    if (bar.width > bar.height) {
      px = bar.right - w;
      py = bar.top - h - (compact ? 55 : 76);
      if (this.width < this.height && e.x > 0) py = Math.min(py, this.cy + e.y * this.camScale - 174 * window.BastiCore.BossMotion.size * this.camScale - h - 8);
    } else {
      px = bar.left - w - (compact ? 58 : 86);
      py = ty - h / 2;
    }
    panel.style.left = Math.round(Math.max(8, Math.min(this.width - w - 8, px))) + 'px';
    panel.style.top = Math.round(Math.max(8, Math.min(this.height - (this._dockH || 150) - h - 9, py))) + 'px';
    this._tutActiveKey = 'boss-guide';
    this._placeTutHandAt(tx, ty, el, false, 'side');
    const hand = document.getElementById('tut-hand');
    if (hand) {
      hand.classList.remove('is-boss-target', 'is-soft-nudge', 'is-lowhp-def');
      const scale = compact ? 0.52 : 0.64;
      hand.style.setProperty('--hand-rot', rot + 'deg');
      hand.style.setProperty('--hand-sx', String(-scale));
      hand.style.setProperty('--hand-sy', String(scale));
    }
    return true;
  },
  // === V170_BOSS_GUIDE_JS_END ===

  _updateSkillRescueNudge(rawDt) {
    if (!this.player || !this.skills || this.pendingTurretBuild || this._bossGuide) {
      if (this._skillNudgeActive) {
        this._skillNudgeActive = null;
        this._skillNudgeShowTimer = 0;
        if (this._tutActiveKey === 'skill_nudge') this.hideTutorialHand();
      }
      return false;
    }

    const dt = Math.max(0, Number(rawDt) || 0);
    const order = ['meteor', 'frost', 'overdrive'];
    const readyList = order.filter(id => this.skills[id] && this.skills[id].cd <= 0);
    if (!readyList.length) {
      if (this._skillNudgeActive) {
        this._skillNudgeActive = null;
        this._skillNudgeShowTimer = 0;
        if (this._tutActiveKey === 'skill_nudge') this.hideTutorialHand();
      }
      return false;
    }

    if (this._skillNudgeRestTimer > 0) {
      this._skillNudgeRestTimer = Math.max(0, this._skillNudgeRestTimer - dt);
    }

    let visibleCount = 0;
    let closeCount = 0;
    let bossAlive = false;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e || e.hp <= 0 || e.spawnAnim < 0.35 || e.type === 'spec_goblin') continue;
      if (!this._isEnemyVisibleOnScreen(e)) continue;
      visibleCount++;
      if (e.type === 'boss') bossAlive = true;
      if ((e.x * e.x + e.y * e.y) <= 270 * 270) closeCount++;
    }

    if (visibleCount > 0) {
      for (const id of readyList) this._skillIdleTime[id] += dt;
    }

    const hpRatio = this.player.hp / Math.max(1, this.player.maxHp);
    const crowdDanger = visibleCount >= 9 || closeCount >= 6 || bossAlive || hpRatio < 0.60;

    if (!this._skillNudgeActive) {
      if (this._skillNudgeRestTimer > 0) return false;
      if (!visibleCount) return false;
      const delay = crowdDanger ? 22 : 55;
      // Prefer the longest unused ready skill. Break ties in Q/W/E order.
      let pick = null;
      for (let k = 0; k < order.length; k++) {
        const id = order[(this._skillNudgeCycleIdx + k) % order.length];
        if (!readyList.includes(id) || this._skillIdleTime[id] < delay) continue;
        if (!pick || this._skillIdleTime[id] > this._skillIdleTime[pick]) pick = id;
      }
      if (!pick) return false;
      this._skillIdleTime[pick] = 0;
      this._skillNudgeActive = pick;
      this._skillNudgeShowTimer = 5.2;
      this._skillNudgeCycleIdx = (order.indexOf(pick) + 1) % 3;
    } else {
      this._skillNudgeShowTimer -= dt;
      if (this._skillNudgeShowTimer <= 0 || !readyList.includes(this._skillNudgeActive) || visibleCount === 0) {
        this._skillNudgeActive = null;
        this._skillNudgeShowTimer = 0;
        this._skillNudgeRestTimer = 3;
        if (this._tutActiveKey === 'skill_nudge') this.hideTutorialHand();
        return false;
      }
    }

    const id = this._skillNudgeActive;
    const skEl = document.getElementById('skill-' + id);
    const rect = this._tutVisRect(skEl);
    if (!rect) return false;

    const bar = document.getElementById('skills-bar');
    const barRect = bar ? bar.getBoundingClientRect() : rect;
    const isHorizBar = barRect.width > barRect.height + 6;
    const compact = this.height <= 500 || this.width <= 680;
    const tx = rect.left + rect.width * (isHorizBar ? 0.50 : 0.36);
    const ty = rect.top + rect.height * (isHorizBar ? 0.44 : 0.52);

    this._tutActiveKey = 'skill_nudge';
    this._placeTutHandAt(tx, ty, skEl, false, isHorizBar ? 'dock' : 'side');

    const hand = document.getElementById('tut-hand');
    if (hand) {
      hand.classList.add('is-soft-nudge');
      if (isHorizBar) {
        const sc = this.height <= 500 ? 0.54 : 0.62;
        const rot = rect.right > this.width - 78 ? 148 : -148;
        hand.style.setProperty('--hand-rot', rot + 'deg');
        hand.style.setProperty('--hand-sx', String(rot > 0 ? -sc : sc));
        hand.style.setProperty('--hand-sy', String(sc));
      } else if (compact) {
        const sc = 0.64;
        hand.style.setProperty('--hand-rot', '64deg');
        hand.style.setProperty('--hand-sx', String(-sc));
        hand.style.setProperty('--hand-sy', String(sc));
      }
    }

    const panel = document.getElementById('boss-guide');
    if (panel) {
      const T = k => window.BastiCore.I18N.t(k);
      const key = 'nudge:' + id + ':' + window.BastiCore.I18N.lang;
      if (panel.dataset.step !== key) {
        panel.dataset.step = key;
        panel.firstElementChild.textContent = T('nudge_' + id + '_t');
        panel.lastElementChild.textContent = T('nudge_' + id + '_s');
      }
      panel.classList.add('skills', 'soft-nudge');
      panel.classList.remove('hidden');

      const w = panel.offsetWidth || 150;
      const h = panel.offsetHeight || 44;
      let px, py;
      if (isHorizBar) {
        px = barRect.right - w;
        py = barRect.top - h - (this.height <= 500 ? 48 : 66);
      } else {
        px = barRect.left - w - (compact ? 58 : 88);
        py = ty - h * 0.5;
      }
      const topLim = Math.max(8, (this._hudH || 52) * 0.5);
      const botLim = Math.max(topLim, this.height - (this._dockH || 130) - h - 10);
      panel.style.left = Math.round(Math.max(8, Math.min(this.width - w - 8, px))) + 'px';
      panel.style.top = Math.round(Math.max(topLim, Math.min(botLim, py))) + 'px';
    }
    return true;
  },

  // === V169_LOWHP_DEFENSE_GUIDE_JS_START ===
  _LOWHP_DEF_ORDER: ['regen', 'shield', 'hp'],
  _LOWHP_DEF_MAX: 5,
  _lowHpDefActive: false,
  _lowHpDefStepIdx: 0,
  _lowHpDefBought: null,
  _lowHpDefTimer: 0,
  _lowHpDefCooldown: 0,
  _lowHpDefArmed: true,
  _lowHpDefCountedThisSession: false,

  _hideLowHpBannerOnly() {
    const lhg = document.getElementById('lowhp-guide');
    if (lhg) lhg.classList.add('hidden');
  },

  _finishLowHpDefSession(countReminder) {
    const tv = this._getTutV2();
    if (countReminder && tv && !this._lowHpDefCountedThisSession) {
      this._lowHpDefCountedThisSession = true;
      tv.lowHpDefCount = Math.min(this._LOWHP_DEF_MAX, (tv.lowHpDefCount || 0) + 1);
      window.BastiCore.SDK.save();
    }
    this._lowHpDefActive = false;
    this._lowHpDefStepIdx = 0;
    this._lowHpDefBought = { regen: false, shield: false, hp: false };
    this._lowHpDefTimer = 0;
    this._lowHpDefCooldown = 14;
    this._hideLowHpBannerOnly();
    if (this._tutActiveKey && this._tutActiveKey.startsWith('lowhp_def')) {
      this.hideTutorialHand();
    }
  },

  _onLowHpDefUpgrade(itemId) {
    if (!this._lowHpDefActive) return;
    const order = this._LOWHP_DEF_ORDER;
    if (!order.includes(itemId)) return;
    if (!this._lowHpDefBought) this._lowHpDefBought = { regen: false, shield: false, hp: false };
    this._lowHpDefBought[itemId] = true;
    this._lowHpDefTimer = 0;

    this._updateLowHpDefGuide(0);
  },

  _placeLowHpBanner(panel) {
    const W = this.width;
    const H = this.height;
    const dockH = this._dockH || (H <= 500 ? 116 : (W <= 680 ? 236 : 168));
    const dockTop = H - dockH;
    const isShortLand = H <= 500;
    const isPortPhone = W <= 680 && H > W;

    let leftHudRight = 0;
    let leftHudBottom = 0;
    for (const sel of ['#hud .hud-left', '#hud .wave-plate', '#boss-bar-wrap', '#diff-plate', '#deck-btn']) {
      const node = document.querySelector(sel);
      if (!node || node.classList.contains('hidden') || node.hidden) continue;
      const r = node.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) {
        if (r.right > leftHudRight) leftHudRight = r.right;
        if (r.bottom > leftHudBottom) leftHudBottom = r.bottom;
      }
    }

    let rightHudLeft = W;
    for (const sel of ['#hud .ctrl-row', '#btn-bonus', '#btn-wall-aid']) {
      const node = document.querySelector(sel);
      if (!node || node.classList.contains('hidden')) continue;
      const r = node.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && r.top < (isShortLand ? 70 : 120)) {
        if (r.left < rightHudLeft) rightHudLeft = r.left;
      }
    }

    const gapW = rightHudLeft - leftHudRight;
    const hpBarY = this.cy - 262 * (this.camScale || 1);

    if (!isPortPhone && gapW >= 220) {
      panel.style.maxWidth = Math.min(392, Math.floor(gapW - 14)) + 'px';
    } else {
      panel.style.maxWidth = '';
    }

    const w = panel.offsetWidth || 280;
    const h = panel.offsetHeight || 58;
    let px, py;

    if (!isPortPhone && gapW >= w + 12) {
      const idealCenter = (W - w) * 0.5;
      px = Math.max(leftHudRight + 7, Math.min(rightHudLeft - w - 7, idealCenter));
      py = isShortLand ? 4 : 10;
      if (isShortLand && py + h > hpBarY - 3) {
        py = Math.max(3, hpBarY - h - 4);
      }
    } else if (isPortPhone) {
      px = (W - w) * 0.5;
      const underHudY = Math.max(8, leftHudBottom + 6);
      if (underHudY + h <= hpBarY - 6) {
        py = underHudY;
      } else {
        const skBar = document.getElementById('skills-bar');
        const skR = (skBar && !skBar.classList.contains('hidden')) ? skBar.getBoundingClientRect() : null;
        const safeBot = (skR && skR.height > 4) ? Math.min(dockTop, skR.top) : dockTop;
        py = Math.max(8, Math.min(underHudY, safeBot - h - 8));
      }
    } else {
      px = (W - w) * 0.5;
      const belowY = Math.max(8, leftHudBottom + 6);
      py = (belowY + h <= hpBarY - 4) ? belowY : 8;
    }

    panel.style.left = Math.round(Math.max(6, Math.min(W - w - 6, px))) + 'px';
    panel.style.top = Math.round(Math.max(4, Math.min(dockTop - h - 6, py))) + 'px';
  },

  _updateLowHpDefGuide(rawDt) {
    const dt = Math.max(0, Number(rawDt) || 0);
    const tv = this._getTutV2();
    const order = this._LOWHP_DEF_ORDER;

    if (!tv || !this.player || !this.upgrades || this.pendingTurretBuild || this._bossGuide) {
      if (this._lowHpDefActive) this._lowHpDefActive = false;
      this._hideLowHpBannerOnly();
      if (this._tutActiveKey && this._tutActiveKey.startsWith('lowhp_def')) this.hideTutorialHand();
      return false;
    }

    if (this._lowHpDefCooldown > 0) {
      this._lowHpDefCooldown = Math.max(0, this._lowHpDefCooldown - dt);
    }

    const hpRatio = this.player.hp / Math.max(1, this.player.maxHp);
    if (hpRatio >= 0.56) {
      this._lowHpDefArmed = true;
    }

    /* V173_BOSS_ANIM_BALANCE_LOWHP_LIMIT_5 */
    const shownCount = tv.lowHpDefCount || 0;
    if (!this._lowHpDefActive) {
      if (shownCount >= this._LOWHP_DEF_MAX) {
        this._hideLowHpBannerOnly();
        if (this._tutActiveKey && this._tutActiveKey.startsWith('lowhp_def')) this.hideTutorialHand();
        return false;
      }
      if (hpRatio > 0 && hpRatio < 0.50 && this._lowHpDefCooldown <= 0 && this._lowHpDefArmed) {
        if (!order.some(id => this.runGold >= this._defensePrice(id))) return false;
        tv.lowHpDefCount = shownCount + 1;
        window.BastiCore.SDK.save();
        this._lowHpDefActive = true;
        this._lowHpDefStepIdx = 0;
        this._lowHpDefBought = { regen: false, shield: false, hp: false };
        this._lowHpDefTimer = 0;
        this._lowHpDefArmed = false;
        this._lowHpDefCountedThisSession = true;
        if (this._skillNudgeActive) {
          this._skillNudgeActive = null;
          this._skillNudgeShowTimer = 0;
        }
      } else {
        this._hideLowHpBannerOnly();
        return false;
      }
    }

    this._lowHpDefTimer += dt;
    const bought = this._lowHpDefBought || (this._lowHpDefBought = { regen: false, shield: false, hp: false });
    const boughtAny = !!(bought.regen || bought.shield || bought.hp);
    const available = id => !bought[id] && this.runGold >= this._defensePrice(id);
    if (!available(order[this._lowHpDefStepIdx])) {
      const next = order.findIndex(available);
      if (next < 0) {
        this._hideLowHpBannerOnly();
        if (this._tutActiveKey?.startsWith('lowhp_def')) this.hideTutorialHand();
        if (order.every(id => bought[id]) || hpRatio >= .5 || this._lowHpDefTimer >= 22)
          this._finishLowHpDefSession(true);
        return false;
      }
      this._lowHpDefStepIdx = next;
    }
    const curId = order[this._lowHpDefStepIdx];
    if ((boughtAny && hpRatio >= 0.72 && this._lowHpDefTimer >= 8) || (hpRatio >= 0.80 && this._lowHpDefTimer >= 3.5)) {
      this._finishLowHpDefSession(true);
      return false;
    }
    if (this._lowHpDefTimer >= 22) {
      this._finishLowHpDefSession(true);
      return false;
    }

    const panel = document.getElementById('lowhp-guide');
    if (panel) {
      const T = k => window.BastiCore.I18N.t(k);
      const isShort = this.height <= 500 || this.width <= 390;
      const onDefTab = this.activeTab === 'defense';
      const stateKey = [
        window.BastiCore.I18N.lang,
        onDefTab ? 'def' : 'tab',
        curId,
        isShort ? 's' : 'l',
        bought.regen ? '1' : '0',
        bought.shield ? '1' : '0',
        bought.hp ? '1' : '0'
      ].join(':');

      if (panel.dataset.stateKey !== stateKey) {
        panel.dataset.stateKey = stateKey;
        const titleEl = panel.querySelector('.lhg-title');
        const msgEl = panel.querySelector('.lhg-msg');
        if (titleEl) titleEl.textContent = T('lowhp_def_title');
        if (msgEl) {
          const msgKey = onDefTab
            ? (isShort ? ('lowhp_def_short_' + curId) : ('lowhp_def_' + curId + '_msg'))
            : (isShort ? 'lowhp_def_short_tab' : 'lowhp_def_tab_msg');
          msgEl.textContent = T(msgKey);
        }
        for (let i = 0; i < order.length; i++) {
          const stepId = order[i];
          const chip = panel.querySelector('[data-lhg-step="' + stepId + '"]');
          if (!chip) continue;
          const done = !!bought[stepId];
          const active = !done && stepId === curId;
          chip.textContent = (done ? '✓ ' : '') + T('lowhp_chip_' + stepId);
          chip.classList.toggle('is-done', done);
          chip.classList.toggle('is-active', active);
        }
      }
      panel.classList.remove('hidden');
      this._placeLowHpBanner(panel);
    }

    let targetEl = null;
    let handKey = '';
    if (this.activeTab !== 'defense') {
      targetEl = document.querySelector('.dock-tab[data-tab="defense"]');
      handKey = 'lowhp_def_tab';
    } else {
      targetEl = document.querySelector('#dock-grid .buy-btn[data-item-id="' + curId + '"]');
      handKey = 'lowhp_def_' + curId;
    }

    const r = this._tutVisRect(targetEl);
    if (r) {
      const pt = this._dockPoint(r);
      this._tutActiveKey = handKey;
      this._placeTutHandAt(pt.x, pt.y, targetEl, true, 'dock');
      const hand = document.getElementById('tut-hand');
      if (hand) {
        hand.classList.remove('is-soft-nudge', 'is-boss-target');
        hand.classList.add('is-lowhp-def');
      }
    }
    return true;
  },
  // === V169_LOWHP_DEFENSE_GUIDE_JS_END ===

  updateTutorialHand(rawDt) {
    const blockingModalOpen = ['screen-records', 'screen-pause', 'screen-audio', 'screen-reset-confirm', 'screen-reward-claimed', 'screen-prestige', 'screen-revive', 'screen-realm', 'screen-intro', 'screen-cards', 'rotate-hint-overlay', 'ad-demo-overlay'].some(id => {
      const el = document.getElementById(id);
      return el && !el.classList.contains('hidden');
    });
    if (blockingModalOpen) {
      this._hideLowHpBannerOnly();
      if (this._tutActiveKey) this.hideTutorialHand();
      return;
    }

    // Вне боя (экран поражения, Главное меню, окно «Усиления Цитадели») — ведём игрока по всем 6 усилениям и на «В БОЙ!»
    if (this.state !== 'playing') {
      this._hideLowHpBannerOnly();
      const modalCand = this._resolveMetaWallsTutTarget();
      if (modalCand) {
        this._tutActiveKey = modalCand.key;
        this._placeTutHandAt(modalCand.x, modalCand.y, modalCand.el, modalCand.urgent, modalCand.pose);
      } else if (this._tutActiveKey) {
        this.hideTutorialHand();
      }
      return;
    }

    // === V170_UPDATE_TUT_HOOK_START ===
    if (!this._bossGuide && this.enemies && this.enemies.length) {
      const unguidedBoss = this.enemies.find(e => e && e.type === 'boss' && e.hp > 0 && !e._bossGuideShown);
      if (unguidedBoss) {
        unguidedBoss._bossGuideShown = true;
        this.hideTutorialHand();
        this._tutLockedTask = null;
        this._bossGuide = { enemy: unguidedBoss, time: 0, skill: -1, lockedAt: -1 };
      }
    }
    if (this._bossGuide && this._updateBossGuide(rawDt)) { this._hideLowHpBannerOnly(); return; }
    if (this._updateLowHpDefGuide(rawDt)) return;
    // === V170_UPDATE_TUT_HOOK_END ===
    if(this.wallAidOffer && this.wallAidOffer.id !== 'moat' && this.wallAidMaxLife-this.wallAidLife>=20 && !this.pendingTurretBuild){
      const btn=document.getElementById('btn-wall-aid');
      const r=this._tutVisRect(btn);
      if(r){
        this._tutActiveKey='wall_aid';
        this._placeTutHandAt(r.left+r.width*.15,r.top+r.height*.65,btn,true,'side');
        return;
      }
    }

    const tv = this._getTutV2();
    if (!tv || (tv.completed && tv.guardBuy) || !this.player || !this.upgrades) {
      if (this._updateSkillRescueNudge(rawDt)) return;
      if (this._tutActiveKey) this.hideTutorialHand();
      return;
    }

    if (this.wave >= 12 && !tv.completed) {
      tv.completed = true;
      this._tutLockedTask = null;
      window.BastiCore.SDK.save();
      this.hideTutorialHand();
      return;
    }

    const builtCount = this.turrets.filter(t => t.type).length;
    if (builtCount >= 4 && !tv.towers4) {
      tv.towers4 = true;
      this._checkTutComplete(tv);
      window.BastiCore.SDK.save();
      if (tv.completed) {
        this._tutLockedTask = null;
        this.hideTutorialHand();
        return;
      }
    }

    if (this._tutCooldown > 0) {
      this._tutCooldown = Math.max(0, this._tutCooldown - rawDt);
      if (!this.pendingTurretBuild) return;
    }

    if (this.pendingTurretBuild && !tv.towers4 && this._tutLockedTask !== 'build_tower') {
      this._tutLockedTask = 'build_tower';
      this._tutLockedItemId = null;
    }

    if(tv.towers4 && builtCount>=4 && !tv.guardBuy && !(this.upgrades && this.upgrades.allyFootman > 0) && !this.pendingTurretBuild && this.runGold>=40)this._tutLockedTask='guard';
    let cand = null;
    if (this._tutLockedTask) {
      cand = this._resolveLockedTaskTarget(this._tutLockedTask, tv);
      if (!cand) {
        this._tutLockedTask = null;
        this._tutLockedItemId = null;
      }
    }

    if (!this._tutLockedTask) {
      const nextTask = this._pickNextTutTask(tv);
      if (nextTask) {
        this._tutLockedTask = nextTask;
        this._tutLockedItemId = null;
        cand = this._resolveLockedTaskTarget(nextTask, tv);
        if (!cand) this._tutLockedTask = null;
      }
    }

    if (!cand) {
      if (tv.skillQ && tv.skillW && tv.skillE && this._updateSkillRescueNudge(rawDt)) return;
      if (this._tutActiveKey) this.hideTutorialHand();
      return;
    }

    this._tutActiveKey = cand.key;
    this._placeTutHandAt(cand.x, cand.y, cand.el, cand.urgent, cand.pose);
    if (cand.key.startsWith('skill_') && (this._touchCanvas || navigator.maxTouchPoints > 0)) {
      this._showTouchSkillGuide(cand.key.slice(6), cand.el);
    }
  },

  _showTouchSkillGuide(id, button) {
    const panel = document.getElementById('boss-guide');
    const bar = document.getElementById('skills-bar').getBoundingClientRect();
    const lang = window.BastiCore.I18N;
    const step = 'learn:' + id + ':' + lang.lang;
    if (panel.dataset.step !== step || panel.classList.contains('hidden')) {
      panel.dataset.step = step;
      panel.classList.remove('hidden', 'is-boss-focus', 'is-boss-locked', 'soft-nudge');
      panel.classList.add('skills');
      panel.firstElementChild.textContent = lang.t('sk_' + id + '_name');
      panel.lastElementChild.textContent = lang.t('sk_' + id + '_guide');
    }
    const r = button.getBoundingClientRect();
    const w = panel.offsetWidth, h = panel.offsetHeight;
    const stacked = bar.width < bar.height;
    let x = stacked ? bar.left - w - 12 : bar.right - w;
    let y = (stacked ? r.top : bar.top) - h - 9;
    // Leave room for the controls and any builder or treasure offer.
    for (const el of document.querySelectorAll('.hud-right .ctrl-row, #btn-bonus, #btn-wall-aid')) {
      const box = el.getBoundingClientRect();
      if (!box.width || box.left >= x + w || box.right <= x || box.bottom + 5 <= y || box.top >= y + h) continue;
      if (box.bottom + h + 10 <= bar.top) y = box.bottom + 5;
      else {
        x = Math.min(bar.left, box.left) - w - 10;
        y = Math.max(8, r.top - h - 8);
      }
    }
    x = Math.max(8, Math.min(this.width - w - 8, x));
    y = Math.max(8, Math.min(bar.bottom - h, y));
    panel.style.left = Math.round(x) + 'px';
    panel.style.top = Math.round(y) + 'px';
  },
  // === V2.7_TUT_HAND_ENGINE_END ===

  initRingWallsForRun() {
    this.borrowedMoat = false;
    this.moatLevel = this.isRingEnabled('moat') ? this.getMetaLevel('moat') : 0;
    this.ringWalls = [];
    const sc = this.getRingWallScale();
    const wWood = this.getMetaLevel('wallWood');
    const wStone = this.getMetaLevel('wallStone');
    const wIron = this.getMetaLevel('wallIron');

    const ringGeom = (spriteKey, defW, defH) => {
      const sp = window.BastiCore.Assets.sprites[spriteKey];
      if (sp && sp.footprint) {
        const f = sp.footprint;
        return {
          rx: f.rx,
          ry: f.ry,
          cy: f.cy !== undefined ? f.cy : 0,
          splitY: f.splitY,
          sideSplitY: f.sideSplitY !== undefined ? f.sideSplitY : (f.splitY - 8),
          innerRx: f.innerRx !== undefined ? f.innerRx : Math.round(f.rx * 0.72),
          barY: f.barY !== undefined ? f.barY : (f.ry + 8)
        };
      }
      const bw = (sp && sp.baseW) ? sp.baseW : defW;
      const bh = (sp && sp.baseH) ? sp.baseH : defH;
      const rx = Math.round(bw * 0.45);
      const ry = Math.round(bh * 0.30);
      return { rx, ry, cy: 0, splitY: -Math.round(bh * 0.12), sideSplitY: -Math.round(bh * 0.15), innerRx: Math.round(rx * 0.72), barY: ry + 8 };
    };

    if (wWood > 0 && this.isRingEnabled('wallWood')) {
      const bs = this.getWallBaseStats('wallWood', wWood);
      const hp = Math.round(bs.hp * sc.hpScale);
      const g = ringGeom('wallRingWood', 642, 640);
      this.ringWalls.push({
        id: 'wallWood', tier: 'wood', spriteKey: 'wallRingWood',
        rx: g.rx, ry: g.ry, cy: g.cy, splitY: g.splitY, sideSplitY: g.sideSplitY, innerRx: g.innerRx, barY: g.barY,
        hp, maxHp: hp, armor: 0, thorns: 0, hitFlash: 0, burnGlow: 0, shake: 0
      });
    }
    if (wStone > 0 && this.isRingEnabled('wallStone')) {
      const bs = this.getWallBaseStats('wallStone', wStone);
      const hp = Math.round(bs.hp * sc.hpScale);
      const g = ringGeom('wallRingStone', 554, 528);
      this.ringWalls.push({
        id: 'wallStone', tier: 'stone', spriteKey: 'wallRingStone',
        rx: g.rx, ry: g.ry, cy: g.cy, splitY: g.splitY, sideSplitY: g.sideSplitY, innerRx: g.innerRx, barY: g.barY,
        hp, maxHp: hp, armor: bs.armor, thorns: 0, hitFlash: 0, burnGlow: 0, shake: 0
      });
    }
    if (wIron > 0 && this.isRingEnabled('wallIron')) {
      const bs = this.getWallBaseStats('wallIron', wIron);
      const hp = Math.round(bs.hp * sc.hpScale);
      const thorns = Math.round(bs.thorns * sc.thornsScale);
      const g = ringGeom('wallRingIron', 370, 328);
      this.ringWalls.push({
        id: 'wallIron', tier: 'iron', spriteKey: 'wallRingIron',
        rx: g.rx, ry: g.ry, cy: g.cy, splitY: g.splitY, sideSplitY: g.sideSplitY, innerRx: g.innerRx, barY: g.barY,
        hp, maxHp: hp, armor: bs.armor, thorns, hitFlash: 0, burnGlow: 0, shake: 0
      });
    }
    window.BastiCore.Allies.enforceBounds(this);
  },

  repairRingWallsOnWave() {
    if (!this.ringWalls || !this.ringWalls.length) return;
    for (const r of this.ringWalls) {
      r.hitFlash = 0;
      r.burnGlow = 0;
      r.shake = 0;
      if (r.hp > 0) {
        r.hp = Math.min(r.maxHp, Math.round(r.hp + r.maxHp * 0.22));
        if (r.hp >= r.maxHp * 0.96) r.hp = r.maxHp;
      }
    }
    window.BastiCore.Allies.enforceBounds(this);
  },

  // Возвращает самое внешнее ЦЕЛОЕ кольцо, снаружи которого находится враг
  getBlockingRing(e) {
    if (!this.ringWalls || !this.ringWalls.length) return null;
    for (let i = 0; i < this.ringWalls.length; i++) {
      const r = this.ringWalls[i];
      if (r.hp <= 0 || (e.flying&&r.tier==='wood')) continue;
      // Честный внешний отступ — скелеты, ассасины, големы и боссы бьют с травы ПЕРЕД стеной, не залезая на кладку!
      const wallPadX = r.tier === 'stone' ? 22 : (r.tier === 'iron' ? 18 : 16);
      const wallPadY = r.tier === 'stone' ? 18 : (r.tier === 'iron' ? 15 : 14);
      const radPadX = Math.min(38, e.radius * 0.95);
      const radPadY = Math.min(28, e.radius * 0.75);
      const rxEff = r.rx + radPadX + wallPadX;
      const ryEff = r.ry + radPadY + wallPadY;
      const norm = Math.hypot(e.x / rxEff, (e.y - r.cy) / ryEff);
      if (norm >= 0.80) {
        return { ring: r, norm, rxEff, ryEff };
      }
    }
    return null;
  },

  damageRingWall(ring, rawDmg, attacker, hitX, hitY, isRanged) {
    if (this.state !== 'playing' || this.player.invulnTimer > 0 || !ring || ring.hp <= 0) return;
    let effRaw = rawDmg;
    if (attacker) {
      // On the first circuit, soften only the excess of heavy late boss hits.
      // Keep the threshold independent of wall level so every upgrade still helps.
      if (attacker.type === 'boss' && this.wave >= 161 && this.wave <= 250) {
        const excess = Math.max(0, rawDmg - 1550);
        const scale = 1250 + 10 * (this.wave - 161);
        effRaw -= excess * excess / (excess + scale);
      }
      attacker.siegeHits = (attacker.siegeHits || 0) + 1;
      const rampM = attacker.type === 'boss'
        ? (1 + Math.min(2.0, (attacker.siegeHits - 1) * 0.12))
        : (1 + Math.min(1.2, Math.max(0, attacker.siegeHits - 3) * 0.07));
      effRaw *= rampM;
      if (this.isEarlyBossDrama(attacker) && this.getBuiltTurretCount() < 4) {
        effRaw = Math.max(effRaw, ring.maxHp * 0.34);
      } else if (attacker.type === 'boss' && Math.floor((Math.max(1, this.wave) - 1) / 10) >= 2) {
        effRaw += ring.maxHp * 0.045;
      }
    }
    if (attacker?.type === 'boss') effRaw *= this.bossSiegeFactor(Math.ceil(this.wave / 10));
    const dmg = Math.max(1, effRaw * (1 - (ring.armor || 0)));
    ring.hp -= dmg;
    ring.hitFlash = 0.09;
    ring.shake = 1.0;
    if (attacker?.type !== 'boss') window.BastiCore.Audio.playHitWall(ring.tier === 'iron');
    const pCol = ring.tier === 'iron' ? '#fb923c' : (ring.tier === 'stone' ? '#94a3b8' : '#d97706');
    this.addParticles(hitX, hitY - 8, pCol, 5, 95, 'shard');

    if (!isRanged && ring.thorns > 0 && attacker && attacker.type !== 'necro' && attacker.hp > 0) {
      ring.burnGlow = 0.36;
      attacker.burnTimer = 1.4;
      attacker.burnDps = Math.max(attacker.burnDps || 0, Math.max(3, Math.round(ring.thorns * 0.45)));
      this.addParticles(attacker.x, this.getHitY(attacker), '#f97316', 5, 85);
      const idx = this.enemies.indexOf(attacker);
      if (idx !== -1) this.damageEnemy(attacker, idx, ring.thorns, false, '#fb923c');
    }

    if (ring.hp <= 0) {
      ring.hp = 0;
      ring.hitFlash = 0;
      ring.burnGlow = 0;
      // Красивое разрушение кольца по периметру
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        this.addParticles(Math.cos(a) * ring.rx, Math.sin(a) * ring.ry, pCol, 3, 145, 'shard');
      }
      this.waveFx(0, 0, ring.ry * 0.7, ring.rx + 28, pCol, 0.38, 0.38);
    }
  },

  _getDepthLayer(x, y, activeRings) {
    const N = activeRings.length;
    const citSplitY = 26;
    if (N === 0) return y < citSplitY ? 0 : 2;

    let insideIdx = N;
    for (let k = 0; k < N; k++) {
      const r = activeRings[k];
      const norm = Math.hypot(x / r.rx, (y - r.cy) / r.ry);
      if (norm < 1.0) {
        insideIdx = k;
        break;
      }
    }

    if (insideIdx === N) {
      const outer = activeRings[N - 1];
      const sy = outer.cy + 8;
      return y < sy ? 0 : (4 * N + 2);
    }
    if (insideIdx === 0) {
      return y < citSplitY ? (2 * N) : (2 * N + 2);
    }
    const innerRing = activeRings[insideIdx - 1];
    const sy = innerRing.cy + 8;
    return y < sy ? (2 * (N - insideIdx)) : (2 * N + 2 + 2 * insideIdx);
  },

  // === V2.4_RING_SHADOW_START ===
  _ringShadowCache: {},

  _getRingShadowCanvas(ring) {
    const sp = window.BastiCore.Assets.sprites[ring.spriteKey];
    if (!sp || !sp.canvas || sp.isProcedural) return null;

    const key = 'v26_sil_' + ring.spriteKey + '_' + sp.w + 'x' + sp.h;
    if (this._ringShadowCache[key]) return this._ringShadowCache[key];

    const sw = Math.max(1, Math.round(sp.w));
    const sh = Math.max(1, Math.round(sp.h));
    const pad = 28;

    // 1. Снимаем точный чёрный силуэт с самого WebP-спрайта стены (повторяет каждое бревно, камень и шип!)
    const sil = document.createElement('canvas');
    sil.width = sw;
    sil.height = sh;
    const sctx = sil.getContext('2d');
    sctx.drawImage(sp.canvas, 0, 0, sw, sh);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#000000';
    sctx.fillRect(0, 0, sw, sh);

    // 2. Запекаем 2-слойную мягкую падающую тень (1 раз при старте -> 0 нагрузки в бою!)
    const out = document.createElement('canvas');
    out.width = sw + pad * 2;
    out.height = sh + pad * 2;
    const ctx = out.getContext('2d');
    const supportsFilter = typeof ctx.filter === 'string';

    if (supportsFilter) {
      // Мягкая рассеянная тень (солнце сверху-слева -> тень аккуратно ложится вниз-вправо на 9px)
      ctx.save();
      ctx.filter = 'blur(5.5px)';
      ctx.globalAlpha = 0.22;
      ctx.drawImage(sil, pad + 2.5, pad + 9.0);
      ctx.restore();

      // Плотная контактная тень прямо в месте стыка основания забора с землёй (Ambient Occlusion)
      ctx.save();
      ctx.filter = 'blur(2.0px)';
      ctx.globalAlpha = 0.26;
      ctx.drawImage(sil, pad + 0.8, pad + 3.5);
      ctx.restore();
    } else {
      // Фолбэк для старых браузеров без ctx.filter — мягкое 12-лучевое размытие силуэта
      ctx.save();
      ctx.globalAlpha = 0.032;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.drawImage(sil, pad + 2.0 + Math.cos(a) * 5.0, pad + 8.0 + Math.sin(a) * 5.0);
      }
      ctx.globalAlpha = 0.05;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.drawImage(sil, pad + 0.8 + Math.cos(a) * 2.0, pad + 3.5 + Math.sin(a) * 2.0);
      }
      ctx.restore();
    }

    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.5;
    const entry = {
      canvas: out,
      ox: sw / 2 + pad,
      oy: sh * ay + pad
    };
    this._ringShadowCache[key] = entry;
    return entry;
  },

  drawRingWallShadow(ctx, ring) {
    if (!ring || ring.hp <= 0) return;
    const sh = this._getRingShadowCanvas(ring);
    if (!sh) return;
    const sx = ring.shake > 0 ? (Math.random() - 0.5) * 1.2 * ring.shake : 0;
    const sy = ring.shake > 0 ? (Math.random() - 0.5) * 0.9 * ring.shake : 0;
    ctx.drawImage(sh.canvas, sx - sh.ox, sy - sh.oy);
  },
  // === V2.4_RING_SHADOW_END ===

  // === V2.8_CITADEL_SHADOW_START ===
  _citadelShadowCache: {},

  _getCitadelShadowCanvas(tierKey) {
    const sp = window.BastiCore.Assets.sprites[tierKey];
    if (!sp || !sp.canvas) return null;

    const key = 'v50_cit_' + tierKey + '_' + sp.w + 'x' + sp.h;
    if (this._citadelShadowCache[key]) return this._citadelShadowCache[key];

    const sw = Math.max(1, Math.round(sp.w));
    const sh = Math.max(1, Math.round(sp.h));
    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.7788;
    const pad = 48;

    const sil = document.createElement('canvas');
    sil.width = sw;
    sil.height = sh;
    const sctx = sil.getContext('2d');
    sctx.drawImage(sp.canvas, 0, 0, sw, sh);
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = '#0b1016';
    sctx.fillRect(0, 0, sw, sh);
    sctx.globalCompositeOperation = 'destination-out';
    const topFade = sctx.createLinearGradient(0, 0, 0, sh * 0.40);
    topFade.addColorStop(0, 'rgba(0,0,0,1)');
    topFade.addColorStop(0.55, 'rgba(0,0,0,0.82)');
    topFade.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = topFade;
    sctx.fillRect(0, 0, sw, sh * 0.40);

    const out = document.createElement('canvas');
    out.width = sw + pad * 2;
    out.height = sh + pad * 2;
    const ctx = out.getContext('2d');
    const supportsFilter = typeof ctx.filter === 'string';
    const footY = pad + sh * ay;
    const centerX = pad + sw * 0.5;

    if (supportsFilter) {
      // 1. Широкая мягкая тень основания (привязывает тяжёлую Цитадель к двору)
      ctx.save();
      ctx.filter = 'blur(11px)';
      ctx.fillStyle = 'rgba(8, 12, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(centerX + 5, footY + 6, sw * 0.345, sh * 0.155, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Направленная падающая тень от корпуса башни вниз-вправо
      ctx.save();
      ctx.filter = 'blur(7.5px)';
      ctx.globalAlpha = 0.28;
      ctx.drawImage(sil, pad + 8.5, pad + 11.5);
      ctx.restore();

      // 3. Плотный контактный шов (Ambient Occlusion) прямо под каменной кладкой
      ctx.save();
      ctx.filter = 'blur(2.4px)';
      ctx.globalAlpha = 0.36;
      ctx.drawImage(sil, pad + 1.5, pad + 4.0);
      ctx.restore();
    } else {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 18, 0.085)';
      for (let i = 0; i < 7; i++) {
        const k = 1 - i * 0.10;
        ctx.beginPath();
        ctx.ellipse(centerX + 5, footY + 7, sw * 0.35 * k, sh * 0.16 * k, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    const entry = {
      canvas: out,
      ox: sw / 2 + pad,
      oy: sh * ay + pad
    };
    this._citadelShadowCache[key] = entry;
    return entry;
  },

  drawCitadelShadow(ctx, cTier, citPop) {
    const key = 'citadelT' + (cTier || 1);
    const sh = this._getCitadelShadowCanvas(key) || this._getCitadelShadowCanvas('citadelT1');
    if (!sh) return;
    const sc = 0.88 * (citPop || 1);
    ctx.save();
    ctx.scale(sc, sc);
    ctx.drawImage(sh.canvas, -sh.ox, -sh.oy);
    ctx.restore();
  },
  // === V2.8_CITADEL_SHADOW_END ===

  drawRingWallHalf(ctx, ring, isFront) {
    if (ring.hp <= 0) {
      if (!isFront) {
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = ring.tier === 'wood' ? '#7c4820' : (ring.tier === 'stone' ? '#64748b' : '#334155');
        for (let k = 0; k < 14; k++) {
          const a = (k / 14) * Math.PI * 2 + 0.15;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * ring.rx, ring.cy + Math.sin(a) * ring.ry, 5.5, 2.8, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      return;
    }

    const sx = ring.shake > 0 ? (Math.random() - 0.5) * 2.4 * ring.shake : 0;
    const sy = ring.shake > 0 ? (Math.random() - 0.5) * 1.8 * ring.shake : 0;
    const splitY = ring.splitY !== undefined ? ring.splitY : -24;
    const sideY = ring.sideSplitY !== undefined ? ring.sideSplitY : (splitY - 8);
    const ix = ring.innerRx || Math.round(ring.rx * 0.72);
    // Квадратичная дуга проходит строго через (0, splitY) в пустом центре и приподнимается к ( +-ix, sideY ) на боках
    const ctrlY = 2 * splitY - sideY;

    ctx.save();
    ctx.beginPath();
    if (isFront) {
      ctx.moveTo(-1600, sideY - 0.6);
      ctx.lineTo(-ix, sideY - 0.6);
      ctx.quadraticCurveTo(0, ctrlY - 0.6, ix, sideY - 0.6);
      ctx.lineTo(1600, sideY - 0.6);
      ctx.lineTo(1600, 1600);
      ctx.lineTo(-1600, 1600);
      ctx.closePath();
    } else {
      ctx.moveTo(-1600, -1600);
      ctx.lineTo(1600, -1600);
      ctx.lineTo(1600, sideY + 0.6);
      ctx.lineTo(ix, sideY + 0.6);
      ctx.quadraticCurveTo(0, ctrlY + 0.6, -ix, sideY + 0.6);
      ctx.lineTo(-1600, sideY + 0.6);
      ctx.closePath();
    }
    ctx.clip();

    if (ring.burnGlow > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.42, ring.burnGlow * 1.0);
      ctx.beginPath();
      ctx.ellipse(sx, sy + ring.cy - 6, ring.rx + 4, ring.ry + 4, 0, 0, Math.PI * 2);
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#fb923c';
      ctx.stroke();
      ctx.restore();
    }

    this.drawSprite(ctx, ring.spriteKey, sx, sy, 1, 1, 0, ring.hitFlash > 0, 0);
    ctx.beginPath();
    ctx.restore();

    const hpPct = ring.hp / Math.max(1, ring.maxHp);
    if (isFront && hpPct < 0.99) {
      const bw = 50, bh = 5;
      const by = ring.barY !== undefined ? ring.barY : (ring.cy + ring.ry + 8);
      ctx.fillStyle = '#141820';
      ctx.beginPath(); ctx.roundRect(-bw / 2 - 1.5, by - 1.5, bw + 3, bh + 3, 3); ctx.fill();
      ctx.fillStyle = hpPct > 0.5 ? '#4ade80' : (hpPct > 0.25 ? '#facc15' : '#f43f5e');
      ctx.beginPath(); ctx.roundRect(-bw / 2, by, bw * Math.max(0, hpPct), bh, 2); ctx.fill();
    }
  },

  state: 'menu',
  activeTab: 'attack',
  gameSpeed: 1,
  lastTime: 0,
  shakeTime: 0,
  shakePower: 0,
  bannerText: '',
  bannerSub: '',
  bannerTimer: 0,

  pointer: { wx: 0, wy: 0, active: false, id: null, isTouch: false, hoverActive: false, hwx: 0, hwy: 0 },
  pendingTurretBuild: null,

  worldIdx: 0,
  difficultyTier: 1,
  lastWorldStep: -1,
  worldBannerTimer: 0,
  terrainCache: null,
  terrainWorldId: -1,
  decorProps: [],

  player: null,
  upgrades: null, allies:[], guardMeta:{},
  turrets: [],
  enemies: [],
  deathAnims: [],
  bonePieces: [],
  bullets: [],
  enemySlashes: [],
  enemyProjectiles: [],
  lightnings: [],
  shockwaves: [],
  pickups: [],
  particles: [],
  _particlePool: [],
  MAX_PARTICLES: 110,
  MAX_ACTIVE_ENEMIES: 155,
  floatTexts: [],

  skills: {
    meteor:    { cd: 0, maxCd: 14 },
    frost:     { cd: 0, maxCd: 16 },
    overdrive: { cd: 0, maxCd: 18 }
  },
  overdriveTimer: 0,
  bonusTimer: 24,

  wave: 1,
  waveTotal: 10,
  waveEnemiesLeft: 0,
  waveSlain: 0,
  spawnTimer: 0,
  runGold: 0,
  runCrystals: 0,
  kills: 0,

  // === V1.7_HALL_OF_FAME_START ===
  ACHIEVEMENTS: [
    {
      id: 'kills', ico: 'skull', nameKey: 'inf_kills_n', descKey: 'inf_kills_d',
      val: () => (window.BastiCore.SDK.data.stats.totalKills || 0),
      goalAt: t => {
        const seq = [25, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000];
        return t < seq.length ? seq[t] : Math.round(50000 * Math.pow(1.8, t - seq.length + 1) / 5000) * 5000;
      },
      rewardAt: t => 6 + t * 5
    },
    {
      id: 'bosses', ico: 'bossSkull', nameKey: 'inf_bosses_n', descKey: 'inf_bosses_d',
      val: () => (window.BastiCore.SDK.data.stats.totalBosses || 0),
      goalAt: t => {
        const seq = [1, 3, 5, 10, 20, 35, 50, 75, 100];
        return t < seq.length ? seq[t] : (100 + (t - seq.length + 1) * 35);
      },
      rewardAt: t => 10 + t * 7
    },
    {
      id: 'waves', ico: 'world1', nameKey: 'inf_waves_n', descKey: 'inf_waves_d',
      val: g => g.displayWave(Math.max(window.BastiCore.SDK.data.bestWave || 1, g.isInActiveRun() ? g.wave : 1)),
      goalAt: t => {
        const seq = [5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 101, 110, 120, 130, 140, 150, 160, 170, 180, 190, 200, 201, 210, 220, 230, 240, 250, 251];
        return Math.ceil((t < seq.length ? seq[t] : (251 + (t - seq.length + 1) * 25)) / 2);
      },
      rewardAt: t => 10 + t * 8
    },
    {
      id: 'realms', ico: 'brandCrest', nameKey: 'inf_realms_n', descKey: 'inf_realms_d',
      val: g => {
        const bw = Math.max(window.BastiCore.SDK.data.bestWave || 1, g.isInActiveRun() ? g.wave : 1);
        return Math.floor((bw - 1) / 10) + 1;
      },
      goalAt: t => t < 25 ? t + 2 : 26 + 2 * (t - 24),
      rewardAt: t => 12 + t * 8
    },
    {
      id: 'crits', ico: 'uCrit', nameKey: 'inf_crits_n', descKey: 'inf_crits_d',
      val: () => (window.BastiCore.SDK.data.stats.totalCrits || 0),
      goalAt: t => {
        const seq = [25, 100, 300, 750, 1500, 3500, 7500, 15000];
        return t < seq.length ? seq[t] : Math.round(15000 * Math.pow(1.85, t - seq.length + 1) / 1000) * 1000;
      },
      rewardAt: t => 7 + t * 5
    },
    {
      id: 'skills', ico: 'skOverdrive', nameKey: 'inf_skills_n', descKey: 'inf_skills_d',
      val: () => (window.BastiCore.SDK.data.stats.totalSkillsCast || 0),
      goalAt: t => {
        const seq = [5, 15, 35, 75, 140, 250, 400];
        return t < seq.length ? seq[t] : (400 + (t - seq.length + 1) * 180);
      },
      rewardAt: t => 8 + t * 5
    },
    {
      id: 'gold', ico: 'gold', nameKey: 'inf_gold_n', descKey: 'inf_gold_d',
      val: () => (window.BastiCore.SDK.data.stats.totalGoldEarned || 0),
      goalAt: t => {
        const seq = [500, 2500, 10000, 35000, 100000, 300000, 1000000];
        return t < seq.length ? seq[t] : Math.round(1000000 * Math.pow(2.2, t - seq.length + 1) / 100000) * 100000;
      },
      rewardAt: t => 8 + t * 6
    },
    {
      id:'guard',ico:'tabGuard',nameKey:'inf_guard_n',descKey:'inf_guard_d',
      val:()=>window.BastiCore.SDK.data.stats.guardUpgrades||0,
      goalAt:t=>4+6*t+3*t*t,rewardAt:t=>10+6*t
    },
    {
      id: 'towers', ico: 'tabTurrets', nameKey: 'inf_towers_n', descKey: 'inf_towers_d',
      val: () => (window.BastiCore.SDK.data.stats.totalTowerUpgrades || 0),
      goalAt: t => {
        const seq = [4, 12, 25, 45, 75, 120, 180];
        return t < seq.length ? seq[t] : (180 + (t - seq.length + 1) * 80);
      },
      rewardAt: t => 9 + t * 6
    },
    {
      id: 'walls', ico: 'tabDefense', nameKey: 'inf_walls_n', descKey: 'inf_walls_d',
      val: g => g.getMetaLevel('moat') + g.getMetaLevel('wallWood') + g.getMetaLevel('wallStone') + g.getMetaLevel('wallIron'),
      goalAt: t => {
        const seq = [1, 3, 6, 10, 15, 21, 28];
        return t < seq.length ? seq[t] : (28 + (t - seq.length + 1) * 8);
      },
      rewardAt: t => 10 + t * 7
    },
    {
      id: 'upgs', ico: 'uDmg', nameKey: 'inf_upgs_n', descKey: 'inf_upgs_d',
      val: () => (window.BastiCore.SDK.data.stats.totalRunUpgrades || 0),
      goalAt: t => {
        const seq = [10, 30, 75, 150, 300, 550, 900];
        return t < seq.length ? seq[t] : (900 + (t - seq.length + 1) * 400);
      },
      rewardAt: t => 7 + t * 5
    },
    {
      id: 'crys', ico: 'crystal', nameKey: 'inf_crys_n', descKey: 'inf_crys_d',
      val: () => (window.BastiCore.SDK.data.stats.totalCrystals || 0),
      goalAt: t => {
        const seq = [30, 100, 250, 600, 1200, 2500, 5000];
        return t < seq.length ? seq[t] : Math.round(5000 * Math.pow(1.85, t - seq.length + 1) / 500) * 500;
      },
      rewardAt: t => 8 + t * 6
    },
    {id:'artifacts',ico:'trophy',nameKey:'inf_art_n',descKey:'inf_art_d',
     val:()=>Object.keys(window.BastiCore.SDK.data.artifacts||{}).length,
     goalAt:t=>[1,3,5,10,15,20,25][Math.min(6,t)],rewardAt:t=>10+5*t},
    {
      id: 'difficulty', ico: 'brandCrest', nameKey: 'inf_diff_n', descKey: 'inf_diff_d',
      val: g => g.getMaxUnlockedDiff(),
      goalAt: t => t + 2,
      rewardAt: t => 25 + t * 20
    },
    {
      id: 'leagues', ico: 'trophy', nameKey: 'inf_leagues_n', descKey: 'inf_leagues_d',
      val: g => g.getTotalConqueredLeagues(),
      goalAt: t => {
        const seq = [3, 6, 10, 15, 22, 30, 45, 60, 75, 90, 105, 120, 135, 150];
        return t < seq.length ? seq[t] : (150 + (t - seq.length + 1) * 15);
      },
      rewardAt: t => 12 + t * 10
    },
    {
      id: 'runs', ico: 'trophy', nameKey: 'inf_runs_n', descKey: 'inf_runs_d',
      val: () => (window.BastiCore.SDK.data.stats.totalRuns || 0),
      goalAt: t => {
        const seq = [1, 3, 7, 15, 30, 50, 80];
        return t < seq.length ? seq[t] : (80 + (t - seq.length + 1) * 35);
      },
      rewardAt: t => 8 + t * 5
    }
  ],

  // === V7.5_LEAGUE_RANKS_START ===
  LEAGUE_RANKS: [
    { id: 'lg_01', rank: 1,  tier: 'wood',     wave: 1,   reward: 0,   ru: 'Деревянная лига',     en: 'Wooden League'      },
    { id: 'lg_02', rank: 2,  tier: 'copper',   wave: 5,   reward: 10,  ru: 'Медная лига',         en: 'Copper League'      },
    { id: 'lg_03', rank: 3,  tier: 'bronze',   wave: 10,  reward: 15,  ru: 'Бронзовая лига',      en: 'Bronze League'      },
    { id: 'lg_04', rank: 4,  tier: 'iron',     wave: 20,  reward: 20,  ru: 'Железная лига',       en: 'Iron League'        },
    { id: 'lg_05', rank: 5,  tier: 'steel',    wave: 30,  reward: 25,  ru: 'Стальная лига',       en: 'Steel League'       },
    { id: 'lg_06', rank: 6,  tier: 'silver',   wave: 45,  reward: 35,  ru: 'Серебряная лига',     en: 'Silver League'      },
    { id: 'lg_07', rank: 7,  tier: 'gold',     wave: 60,  reward: 45,  ru: 'Золотая лига',        en: 'Gold League'        },
    { id: 'lg_08', rank: 8,  tier: 'plat',     wave: 80,  reward: 60,  ru: 'Платиновая лига',     en: 'Platinum League'    },
    { id: 'lg_09', rank: 9,  tier: 'emerald',  wave: 100, reward: 75,  ru: 'Изумрудная лига',     en: 'Emerald League'     },
    { id: 'lg_10', rank: 10, tier: 'sapphire', wave: 120, reward: 95,  ru: 'Сапфировая лига',     en: 'Sapphire League'    },
    { id: 'lg_11', rank: 11, tier: 'ruby',     wave: 145, reward: 120, ru: 'Рубиновая лига',      en: 'Ruby League'        },
    { id: 'lg_12', rank: 12, tier: 'diam',     wave: 170, reward: 160, ru: 'Алмазная лига',       en: 'Diamond League'     },
    { id: 'lg_13', rank: 13, tier: 'master',   wave: 200, reward: 220, ru: 'Лига Мастеров',       en: 'Master League'      },
    { id: 'lg_14', rank: 14, tier: 'gm',       wave: 225, reward: 320, ru: 'Лига Грандмастеров',  en: 'Grandmaster League' },
    { id: 'lg_15', rank: 15, tier: 'legend',   wave: 250, reward: 500, ru: 'Легендарная лига',    en: 'Legendary League'   }
  ],

  activeRecordsTab: 'records',
  activeLeagueDiff: null,
  _recordsReturnScreen: 'screen-menu',
  _recordsPausedBattle: false,
  _resetReturnScreen: 'screen-menu',
  _runBossKills: 0,
  _runBestWaveStart: 1,
  _runRecordNotified: false,
  _runPrevRank: 1,

  getPlayerDisplayName() {
    const raw = (window.BastiCore.SDK.data && window.BastiCore.SDK.data.playerName || '').trim();
    const pkbName = (window.BastiCore.SDK.pkb && window.BastiCore.SDK.pkb.player && window.BastiCore.SDK.pkb.player.name || '').trim();
    return raw || pkbName || window.BastiCore.I18N.t('player_default_name');
  },

  isInActiveRun() {
    return !!this.player && (this.state === 'playing' || this.state === 'paused' || this.state === 'cards');
  },

  getAchState(def) {
    const sdk = window.BastiCore.SDK.data;
    const tier = (sdk.achTier && sdk.achTier[def.id]) || 0;
    const goal = def.goalAt(tier);
    const reward = def.rewardAt(tier);
    const cur = Math.max(0, Math.floor(def.val(this)));
    const ready = cur >= goal && !(def.id === 'artifacts' && tier >= 7);
    return { tier, stage: tier + 1, goal, reward, cur, ready };
  },

  getEffectiveBestWave() {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    const savedBest = (sdk && sdk.bestWave) || 1;
    return this.isInActiveRun() ? Math.max(savedBest, this.wave || 1) : savedBest;
  },

  getLeagueName(def, diffTier = 1) {
    const base = window.BastiCore.I18N.lang === 'en' ? def.en : def.ru;
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    return d >= 2 ? `${base} ×${d}` : base;
  },

  getLeagueClaimKey(def, diffTier = 1) {
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    return d === 1 ? def.id : `${def.id}_d${d}`;
  },

  getLeagueAbsWave(def, diffTier = 1) {
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    const cycle = this.WORLDS.length * 10;
    return (d - 1) * cycle + def.wave;
  },

  getLeagueRewardAmount(def, diffTier = 1) {
    if (!def || def.reward <= 0) return 0;
    const d = Math.max(1, Math.floor(Number(diffTier) || 1));
    return Math.round(def.reward * (1 + (d - 1) * 0.65));
  },

  getTotalConqueredLeagues() {
    const bestWave = this.getEffectiveBestWave();
    const cycle = this.WORLDS.length * 10;
    const fullCycles = Math.floor((Math.max(1, bestWave) - 1) / cycle);
    const waveInCur = Math.max(1, bestWave) - fullCycles * cycle;
    let inCur = 0;
    for (let i = 0; i < this.LEAGUE_RANKS.length; i++) {
      if (waveInCur >= this.LEAGUE_RANKS[i].wave) inCur++;
    }
    return fullCycles * this.LEAGUE_RANKS.length + inCur;
  },

  getLeagueEmblemSvg(tier, num) {
    const label = String(num !== undefined && num !== null ? num : '');
    const p = {
      wood:     { rim: '#c48d56', hi: '#ecc28f', mid: '#7d4d25', lo: '#472811', gem: '#a3e635', crown: false },
      copper:   { rim: '#e08955', hi: '#ffc9a3', mid: '#a84a22', lo: '#5e230b', gem: '#fde047', crown: false },
      bronze:   { rim: '#d99a4e', hi: '#ffe0a3', mid: '#8f561c', lo: '#4f2c09', gem: '#fb923c', crown: false },
      iron:     { rim: '#94a3b8', hi: '#e2e8f0', mid: '#475569', lo: '#1e293b', gem: '#7dd3fc', crown: false },
      steel:    { rim: '#a5c4d4', hi: '#e0f2fe', mid: '#3b647a', lo: '#1a3342', gem: '#38bdf8', crown: false },
      silver:   { rim: '#dce6f2', hi: '#ffffff', mid: '#6f8299', lo: '#364557', gem: '#60a5fa', crown: false },
      gold:     { rim: '#ffd859', hi: '#fff6b8', mid: '#d9860c', lo: '#783f04', gem: '#fb7185', crown: false },
      plat:     { rim: '#7dd3fc', hi: '#e0f7ff', mid: '#0284c7', lo: '#0c4a6e', gem: '#fef08a', crown: false },
      emerald:  { rim: '#4ade80', hi: '#bbf7d0', mid: '#15803d', lo: '#052e16', gem: '#fde047', crown: false },
      sapphire: { rim: '#60a5fa', hi: '#dbeafe', mid: '#1d4ed8', lo: '#172554', gem: '#67e8f9', crown: false },
      ruby:     { rim: '#fb7185', hi: '#ffe4e6', mid: '#be123c', lo: '#4c0519', gem: '#fde047', crown: false },
      diam:     { rim: '#67e8f9', hi: '#ecfeff', mid: '#0891b2', lo: '#164e63', gem: '#c084fc', crown: true  },
      master:   { rim: '#c084fc', hi: '#f3e8ff', mid: '#7e22ce', lo: '#3b0764', gem: '#fde047', crown: true  },
      gm:       { rim: '#f43f5e', hi: '#fecdd3', mid: '#9f1239', lo: '#4c0519', gem: '#fde047', crown: true  },
      legend:   { rim: '#ffe066', hi: '#fffbe0', mid: '#ea580c', lo: '#6b121c', gem: '#38bdf8', crown: true  }
    }[tier] || { rim: '#cbd5e1', hi: '#f8fafc', mid: '#64748b', lo: '#334155', gem: '#38bdf8', crown: false };

    const crownHtml = p.crown
      ? `<path d="M18 17 L24 8 L32 14 L40 8 L46 17 Z" fill="${p.hi}" stroke="#141820" stroke-width="2.6" stroke-linejoin="round"/>`
      : '';
    const innerTop = p.crown ? 17 : 12;
    return `<svg class="lg-emblem-svg" viewBox="0 0 64 64" aria-hidden="true">
      ${crownHtml}
      <path d="M32 ${innerTop - 2} L53 ${innerTop + 6} V34 C53 46.5 43.5 55.5 32 59 C20.5 55.5 11 46.5 11 34 V${innerTop + 6} Z"
        fill="${p.rim}" stroke="#141820" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M32 ${innerTop + 2.5} L48.5 ${innerTop + 9} V33.5 C48.5 43.5 41 51 32 54 C23 51 15.5 43.5 15.5 33.5 V${innerTop + 9} Z"
        fill="${p.mid}" stroke="#141820" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M32 ${innerTop + 2.5} L48.5 ${innerTop + 9} V33.5 C48.5 43.5 41 51 32 54 Z"
        fill="${p.lo}" opacity="0.34"/>
      <polygon points="32,${innerTop + 6} 37,${innerTop + 13} 32,${innerTop + 20} 27,${innerTop + 13}"
        fill="${p.gem}" stroke="#141820" stroke-width="2"/>
      <text x="32" y="49.5" text-anchor="middle" font-family="Rubik,Nunito,sans-serif" font-weight="900"
        font-size="${label.length >= 2 ? '13.5' : '15'}" fill="#ffffff" stroke="#141820" stroke-width="3" paint-order="stroke">${label}</text>
    </svg>`;
  },

  getLeagueStatus(reqViewDiff) {
    const sdk = (window.BastiCore.SDK && window.BastiCore.SDK.data) || {};
    const claimed = sdk.claimedLeagues || {};
    const bestWave = this.getEffectiveBestWave();
    const list = this.LEAGUE_RANKS;
    const cycle = this.WORLDS.length * 10;
    const curDiff = Math.max(1, Math.floor((bestWave - 1) / cycle) + 1);
    const maxDiff = Math.max(curDiff, this.getMaxUnlockedDiff());

    let curIdx = 0;
    for (let i = 0; i < list.length; i++) {
      if (bestWave >= this.getLeagueAbsWave(list[i], curDiff)) curIdx = i;
    }

    let unclaimedCount = 0;
    let unclaimedSum = 0;
    const unclaimedByDiff = {};
    for (let d = 1; d <= maxDiff; d++) {
      let dc = 0;
      for (let i = 0; i < list.length; i++) {
        const def = list[i];
        const reqW = this.getLeagueAbsWave(def, d);
        const rew = this.getLeagueRewardAmount(def, d);
        const key = this.getLeagueClaimKey(def, d);
        if (rew > 0 && bestWave >= reqW && !claimed[key]) {
          unclaimedCount++;
          unclaimedSum += rew;
          dc++;
        }
      }
      unclaimedByDiff[d] = dc;
    }

    const current = list[curIdx];
    const curWave = this.getLeagueAbsWave(current, curDiff);
    const next = curIdx + 1 < list.length
      ? { def: list[curIdx + 1], diff: curDiff, wave: this.getLeagueAbsWave(list[curIdx + 1], curDiff) }
      : { def: list[0], diff: curDiff + 1, wave: this.getLeagueAbsWave(list[0], curDiff + 1) };
    const pct = Math.max(0, Math.min(100, Math.round(((bestWave - curWave) / Math.max(1, next.wave - curWave)) * 100)));

    const rawView = reqViewDiff || this.activeLeagueDiff || curDiff;
    const viewDiff = Math.max(1, Math.min(maxDiff, Math.floor(Number(rawView) || curDiff)));
    const viewRows = list.map(def => {
      const wave = this.getLeagueAbsWave(def, viewDiff);
      const reward = this.getLeagueRewardAmount(def, viewDiff);
      const key = this.getLeagueClaimKey(def, viewDiff);
      const unlocked = bestWave >= wave;
      const isCur = (viewDiff === curDiff) && (def.id === current.id);
      const isClaimed = !!claimed[key];
      const canClaim = unlocked && reward > 0 && !isClaimed;
      return { def, key, wave, reward, unlocked, isCur, isClaimed, canClaim };
    });

    return {
      bestWave,
      diff: curDiff,
      maxDiff,
      viewDiff,
      current,
      next,
      rank: current.rank,
      total: list.length,
      pct,
      unclaimedCount,
      unclaimedSum,
      unclaimedByDiff,
      claimed,
      list,
      viewRows
    };
  },

  getPlayerRankInfo() {
    const st = this.getLeagueStatus();
    return { rank: st.rank, total: st.total, diff: st.diff, current: st.current, next: st.next, bestWave: st.bestWave };
  },

  getUnclaimedLeagueCount() {
    return this.getLeagueStatus().unclaimedCount;
  },

  checkLeagueRewards(silent) {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (!sdk) return;
    sdk.claimedLeagues = sdk.claimedLeagues || {};
    sdk.leagueNotified = sdk.leagueNotified || {};
    const bestWave = this.getEffectiveBestWave();
    const maxDiff = Math.max(1, Math.floor((bestWave - 1) / (this.WORLDS.length * 10)) + 1);
    let changed = false;

    for (let d = 1; d <= maxDiff; d++) {
      for (let i = 0; i < this.LEAGUE_RANKS.length; i++) {
        const def = this.LEAGUE_RANKS[i];
        const rew = this.getLeagueRewardAmount(def, d);
        if (rew <= 0) continue;
        const reqW = this.getLeagueAbsWave(def, d);
        const key = this.getLeagueClaimKey(def, d);
        if (bestWave >= reqW && !sdk.leagueNotified[key]) {
          sdk.leagueNotified[key] = true;
          changed = true;
          if (!silent) {
            const T = k => window.BastiCore.I18N.t(k);
            this.showToast(
              T('rank_up_title'),
              T('rank_overtook').replace('{name}', this.getLeagueName(def, d)).replace('{reward}', this.formatNum(rew)),
              'rank'
            );
            window.BastiCore.Audio.playTierUp();
          }
        }
      }
    }

    if (changed) window.BastiCore.SDK.save();
    this.refreshRecordsBadges();
  },

  claimLeagueReward(key) {
    const m = /^([a-z0-9_]+?)(?:_d(\d+))?$/i.exec(String(key || ''));
    if (!m) return;
    const baseId = m[1];
    const diff = m[2] ? Math.max(1, parseInt(m[2], 10)) : 1;
    const def = this.LEAGUE_RANKS.find(l => l.id === baseId);
    if (!def) return;
    const rew = this.getLeagueRewardAmount(def, diff);
    if (rew <= 0) return;
    const sdk = window.BastiCore.SDK.data;
    if (this.getEffectiveBestWave() < this.getLeagueAbsWave(def, diff)) return;
    const claimKey = this.getLeagueClaimKey(def, diff);
    sdk.claimedLeagues = sdk.claimedLeagues || {};
    if (sdk.claimedLeagues[claimKey]) return;

    sdk.claimedLeagues[claimKey] = true;
    sdk.leagueNotified = sdk.leagueNotified || {};
    sdk.leagueNotified[claimKey] = true;
    sdk.crystals = (sdk.crystals || 0) + rew;
    sdk.stats = sdk.stats || {};
    sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + rew;
    window.BastiCore.SDK.save();
    window.BastiCore.SDK._flushCloud?.();
    window.BastiCore.Audio.playChestReward();
    this.checkAchievements(true);
    this.refreshMenuStats();
    this.renderRecordsModal();
  },

  claimAllLeagueRewards() {
    const sdk = window.BastiCore.SDK.data;
    sdk.claimedLeagues = sdk.claimedLeagues || {};
    sdk.leagueNotified = sdk.leagueNotified || {};
    const bestWave = this.getEffectiveBestWave();
    const maxDiff = Math.max(1, Math.floor((bestWave - 1) / (this.WORLDS.length * 10)) + 1);
    let total = 0;

    for (let d = 1; d <= maxDiff; d++) {
      for (let i = 0; i < this.LEAGUE_RANKS.length; i++) {
        const def = this.LEAGUE_RANKS[i];
        const rew = this.getLeagueRewardAmount(def, d);
        const reqW = this.getLeagueAbsWave(def, d);
        const claimKey = this.getLeagueClaimKey(def, d);
        if (rew > 0 && bestWave >= reqW && !sdk.claimedLeagues[claimKey]) {
          sdk.claimedLeagues[claimKey] = true;
          sdk.leagueNotified[claimKey] = true;
          total += rew;
        }
      }
    }

    if (total > 0) {
      sdk.crystals = (sdk.crystals || 0) + total;
      sdk.stats = sdk.stats || {};
      sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + total;
      window.BastiCore.SDK.save();
      window.BastiCore.SDK._flushCloud?.();
      window.BastiCore.Audio.playChestReward();
      this.checkAchievements(true);
      this.refreshMenuStats();
      this.renderRecordsModal();
    }
  },

  getUnclaimedAchCount() {
    let cnt = 0;
    for (const def of this.ACHIEVEMENTS) {
      if (this.getAchState(def).ready) cnt++;
    }
    return cnt;
  },

  refreshRecordsBadges() {
    const T = k => window.BastiCore.I18N.t(k);
    const lg = this.getLeagueStatus();
    const unclaimedAch = this.getUnclaimedAchCount();
    const unclaimedLg = lg.unclaimedCount;
    const totalUnclaimed = unclaimedAch + unclaimedLg;

    const pill = document.getElementById('hud-rank-pill');
    if (pill) {
      const diffTag = lg.diff >= 2 ? `<span class="hud-rk-diff">×${lg.diff}</span>` : '';
      pill.innerHTML = `<span class="hud-rk-word">${T('hud_league_word')}</span> <span class="hud-rk-num">${lg.rank}</span><span class="hud-rk-tot">/${lg.total}</span>${diffTag}`;
    }

    const hudBtn = document.getElementById('btn-hud-records');
    if (hudBtn) {
      hudBtn.classList.toggle('has-reward', totalUnclaimed > 0);
      hudBtn.title = this.getLeagueName(lg.current, lg.diff) + ' (' + T('league_rank_of').replace('{cur}', String(lg.rank)).replace('{tot}', String(lg.total)) + ')';
    }
    const hudDot = document.getElementById('hud-ach-dot');
    if (hudDot) hudDot.classList.toggle('hidden', totalUnclaimed <= 0);

    const menuBadge = document.getElementById('menu-ach-badge');
    if (menuBadge) {
      if (totalUnclaimed > 0) {
        menuBadge.textContent = totalUnclaimed;
        menuBadge.classList.remove('hidden');
      } else {
        menuBadge.classList.add('hidden');
      }
    }

    const achTabBadge = document.getElementById('rec-ach-tab-badge');
    if (achTabBadge) {
      if (unclaimedAch > 0) {
        achTabBadge.textContent = unclaimedAch;
        achTabBadge.classList.remove('hidden');
      } else {
        achTabBadge.classList.add('hidden');
      }
    }

    const lgTabBadge = document.getElementById('rec-league-tab-badge');
    if (lgTabBadge) {
      if (unclaimedLg > 0) {
        lgTabBadge.textContent = unclaimedLg;
        lgTabBadge.classList.remove('hidden');
      } else {
        lgTabBadge.classList.add('hidden');
      }
    }

    const bestBadge = document.getElementById('rec-best-tab-badge');
    if (bestBadge && typeof this.getBestiarySummary === 'function') {
      const bs = this.getBestiarySummary();
      bestBadge.textContent = bs.unlockedCount + '/' + bs.totalCount;
      bestBadge.classList.remove('hidden');
    }
    if (window.BastiCore.V7 && typeof window.BastiCore.V7.badge === 'function') {
      window.BastiCore.V7.badge();
    }
  },
  // === V7.5_LEAGUE_RANKS_END ===

  checkAchievements(silent) {
    const sdk = window.BastiCore.SDK.data;
    if (!sdk) return;
    sdk.achNotified = sdk.achNotified || {};
    let changed = false;

    for (const def of this.ACHIEVEMENTS) {
      const st = this.getAchState(def);
      const notifKey = def.id + '_' + st.tier;
      if (st.ready && !sdk.achNotified[notifKey]) {
        sdk.achNotified[notifKey] = true;
        changed = true;
        window.BastiCore.SDK.unlockPortalAchievement(notifKey);
        if (!silent) {
          const T = k => window.BastiCore.I18N.t(k);
          this.showToast(
            T('ach_toast_title'),
            `${T(def.nameKey)} ${st.stage}  (+${st.reward})`,
            'ach'
          );
          window.BastiCore.Audio.playTierUp();
        }
      }
    }

    if (changed) window.BastiCore.SDK.save();
    this.refreshRecordsBadges();
  },

  claimAchievement(id) {
    const def = this.ACHIEVEMENTS.find(a => a.id === id);
    if (!def) return;
    const st = this.getAchState(def);
    if (!st.ready) return;

    const sdk = window.BastiCore.SDK.data;
    sdk.achTier = sdk.achTier || {};
    sdk.achTier[def.id] = st.tier + 1;
    sdk.crystals = (sdk.crystals || 0) + st.reward;
    sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + st.reward;
    window.BastiCore.SDK.save();
    window.BastiCore.SDK._flushCloud?.();
    window.BastiCore.Audio.playChestReward();
    this.checkAchievements(true);
    this.refreshMenuStats();
    this.renderRecordsModal();
  },

  claimAllAchievements() {
    const sdk = window.BastiCore.SDK.data;
    sdk.achTier = sdk.achTier || {};
    let totalReward = 0;
    let safety = 0;
    let claimedAny = true;

    while (claimedAny && safety < 60) {
      claimedAny = false;
      safety++;
      for (const def of this.ACHIEVEMENTS) {
        const st = this.getAchState(def);
        if (st.ready) {
          sdk.achTier[def.id] = st.tier + 1;
          totalReward += st.reward;
          claimedAny = true;
        }
      }
    }

    if (totalReward > 0) {
      sdk.crystals = (sdk.crystals || 0) + totalReward;
      sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + totalReward;
      window.BastiCore.SDK.save();
      window.BastiCore.SDK._flushCloud?.();
      window.BastiCore.Audio.playChestReward();
      this.checkAchievements(true);
      this.refreshMenuStats();
      this.renderRecordsModal();
    }
  },

  showShortfall(currency, missing) {
    window.BastiCore.Audio.playDenied();
    const t = key => window.BastiCore.I18N.t(key);
    this.showToast(t('need_more'), t('title_' + currency) + ' · ' + this.formatNum(missing), 'info');
  },

  showToast(title, sub, kind) {
    const stack = document.getElementById('game-toast-stack');
    if (!stack) return;
    const item = document.createElement('div');
    item.className = 'g-toast toast-' + (kind || 'info');
    if (document.querySelector('.overlay:not(.hidden)')) item.classList.add('modal-notice');
    const icoKey = kind === 'ach' ? 'crystal' : (kind === 'rank' ? 'trophy' : 'brandCrest');
    item.innerHTML = `
      <span class="gt-ico">${window.BastiCore.Icons.html(icoKey)}</span>
      <div class="gt-body">
        <div class="gt-title">${title}</div>
        <div class="gt-sub">${sub || ''}</div>
      </div>
    `;
    stack.appendChild(item);
    while (stack.children.length > 3) stack.removeChild(stack.firstChild);
    requestAnimationFrame(() => item.classList.add('is-in'));
    setTimeout(() => {
      item.classList.remove('is-in');
      item.classList.add('is-out');
      setTimeout(() => { if (item.parentNode) item.parentNode.removeChild(item); }, 350);
    }, 3100);
  },

  openRecordsModal(returnScreen, tab) {
    this._recordsReturnScreen = returnScreen || 'screen-menu';
    this._recordsPausedBattle = false;
    if (returnScreen === 'battle' && this.state === 'playing') {
      this._recordsPausedBattle = true;
      this.state = 'paused';
      window.BastiCore.Audio.setMusicDucked(true);
      this.hideTutorialHand();
      window.BastiCore.SDK.save();
      window.BastiCore.SDK.gameplayStop();
    }
    this.activeLeagueDiff = null;
    this.activeRecordsTab = tab || (this.getUnclaimedAchCount() > 0 ? 'achievements' : (this.getUnclaimedLeagueCount() > 0 ? 'league' : 'records'));
    this.hideAllOverlays();
    const el = document.getElementById('screen-records');
    if (el) el.classList.remove('hidden');
    this.checkAchievements(true);
    this.checkLeagueRewards(true);
    this.renderRecordsModal();
  },

  closeRecordsModal() {
    const el = document.getElementById('screen-records');
    if (el) el.classList.add('hidden');
    if (this._recordsPausedBattle) {
      this._recordsPausedBattle = false;
      this.state = 'playing';
      window.BastiCore.Audio.setMusicDucked(false);
      this.lastTime = performance.now();
      window.BastiCore.SDK.gameplayStart();
      this.updateHUD();
      this.refreshRecordsBadges();
      return;
    }
    const back = document.getElementById(this._recordsReturnScreen || 'screen-menu');
    if (back) back.classList.remove('hidden');
    this.refreshMenuStats();
  },

  openResetConfirm(returnScreen) {
    this._resetReturnScreen = returnScreen || 'screen-menu';
    this.hideAllOverlays();
    const el = document.getElementById('screen-reset-confirm');
    if (el) el.classList.remove('hidden');
  },

  closeResetConfirm() {
    const el = document.getElementById('screen-reset-confirm');
    if (el) el.classList.add('hidden');
    const back = document.getElementById(this._resetReturnScreen || 'screen-menu');
    if (back) back.classList.remove('hidden');
  },

  performFullReset() {
    window.BastiCore.Allies.clear(this);
    window.BastiCore.Steward.reset();
    this._lastHistoryEntry = null;
    this._lastDefeatCp = null;
    this._lastDefeatDiff = 1;
    this._lastDefeatByBossIncomplete = false;
    this._lastDefeatTurretCount = 0;
    this._metaNudgedThisGameOver = false;
    this._inNudgeMetaVisit = false;
    this.activeLeagueDiff = null;
    this._recordsPausedBattle = false;
    this.cancelPlacement();
    this.clearFocusTarget(false);
    this.clearWallAid();
    this.hideWorldStageBanner();
    window.BastiCore.SDK.gameplayStop();
    window.BastiCore.SDK.resetProgress();
    window.BastiCore.V7.reset(this);window.BastiCore.V7.badge();

    this.state = 'menu';
    this._metaUpgradedInTut = false;
    this._artUpgradedInTut = false;
    this.activeMetaTab = 'upgrades';
    this.hideTutorialHand();
    this.wave = 1;
    this.kills = 0;
    this.rewardKills = 0;
    this.runGold = 0;
    this.runCrystals = 0;
    this._runBossKills = 0;
    this._runPrevRank = 1;
    this._tutLockedTask = null;
    this._tutLockedItemId = null;
    this.activeRecordsTab = 'records';
    this._reviveUsedThisRun = false;
    this._lastDefeatByBossIncomplete = false;
    this._lastDefeatTurretCount = 0;
    this._metaNudgedThisGameOver = false;
    this._inNudgeMetaVisit = false;
    this._doubleUsedThisRun = false;
    this._lastRunEarnedCrystals = 0;
    this._adBusy = false;
    this.difficultyTier = 1;
    this.lastWorldStep = -1;
    this._lastHudWorldIdx = -1;
    this._lastHudDiff = -1;
    this.enemies = [];
    this.bullets = [];
    this.enemySlashes = [];
    this.bossGroundFx = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.particles = [];
    this.deathAnims = [];
    this.bossDeathFx = [];
    this.victoryFx = null;
    this._realmOutroTimer = 0;
    this.bonePieces = [];
    this.lightnings = [];
    this.shockwaves = [];
    this.floatTexts = [];
    this.player = null;

    this.setupWorldVisuals(0);
    this.initRingWallsForRun();
    this.hideAllOverlays();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('bottom-dock').classList.add('hidden');
    document.getElementById('skills-bar').classList.add('hidden');
    const dp = document.getElementById('diff-plate');
    if (dp) { dp.classList.add('hidden'); dp.style.display = 'none'; }
    document.getElementById('screen-menu').classList.remove('hidden');

    this.refreshMenuStats();
    window.BastiCore.Audio.setMusicDucked(false);
    window.BastiCore.Audio.playMusic('menu');
    window.BastiCore.Audio.playClick();
    const T = k => window.BastiCore.I18N.t(k);
    this.showToast(T('reset_done_title'), T('reset_done_sub'), 'info');
  },

  renderRecordsModal() {
    const body = document.getElementById('records-body');
    if (!body) return;
    const T = k => window.BastiCore.I18N.t(k);
    const I = k => window.BastiCore.Icons.html(k);
    const sdk = window.BastiCore.SDK.data;
    const st = sdk.stats || {};

    const crysEl = document.getElementById('rec-crystals-val');
    if (crysEl) crysEl.textContent = this.formatNum(sdk.crystals || 0);

    document.querySelectorAll('.rec-tab').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-rec-tab') === this.activeRecordsTab);
    });
    this.refreshRecordsBadges();

    const recFrame = document.querySelector('#screen-records .records-frame');
    if (recFrame) recFrame.classList.toggle('is-bestiary', this.activeRecordsTab === 'bestiary');

    window.BastiCore.V7.badge();
    if(this.activeRecordsTab==='artifacts'){body.innerHTML=window.BastiCore.V7.collection(this);window.BastiCore.V7.bindCollection(this,body);return;}
    if (this.activeRecordsTab === 'bestiary') {
      body.innerHTML = this.renderBestiaryHtml();
      body.querySelectorAll('[data-best-filter]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.BastiCore.Audio.playUiTab();
          this.activeBestiaryFilter = btn.getAttribute('data-best-filter') || 'all';
          this.renderRecordsModal();
        });
      });
      return;
    }

    if (this.activeRecordsTab === 'records') {
      const bw = Math.max(sdk.bestWave || 1, this.isInActiveRun() ? this.wave : 1);
      const ws = Math.floor((bw - 1) / 10);
      const bWorldNum = (ws % this.WORLDS.length) + 1;
      const bDiff = Math.floor(ws / this.WORLDS.length) + 1;
      const worldLabel = T('world_short') + ' ' + bWorldNum + (bDiff >= 2 ? ' (×' + bDiff + ')' : '');
      const liveBestKills = Math.max(st.bestKills || 0, this.isInActiveRun() ? this.kills : 0);

      const hist = sdk.history || [];
      const histHtml = hist.length
        ? hist.slice(0, 6).map((h, i) => `
            <div class="hist-row">
              <span class="hist-idx">#${i + 1}</span>
              <span class="hist-wave">${T('wave')} <b>${this.displayWave(h.wave)}</b></span>
              <span class="hist-world">${T('world_short')} ${h.world}${h.diff >= 2 ? ' ×' + h.diff : ''}</span>
              <span class="hist-kills"><span class="h-mini-ico">${I('skull')}</span>${this.formatNum(h.kills)}</span>
              <span class="hist-crys"><span class="h-mini-ico">${I('crystal')}</span>+${this.formatNum(h.crystals)}</span>
            </div>
          `).join('')
        : `<div class="hist-empty">${T('history_empty')}</div>`;

      const pkbProf = window.BastiCore.SDK.getPikabuProfile ? window.BastiCore.SDK.getPikabuProfile() : { isPikabu: false };
      const safeName = (sdk.playerName || pkbProf.name || '').replace(/"/g, '&quot;');
      const pkbBarHtml = pkbProf.isPikabu ? `
        <div class="pkb-profile-bar">
          <div class="pkb-prof-left">
            ${pkbProf.avatar ? `<img class="pkb-avatar" src="${pkbProf.avatar.replace(/"/g, '&quot;')}" alt="" draggable="false" onerror="this.style.display='none'"/>` : ''}
            <div class="pkb-prof-txt">
              <span class="pkb-prof-name">${(pkbProf.name || T('pkb_guest_lbl')).replace(/</g, '&lt;')}</span>
              <span class="pkb-prof-sub">${T(pkbProf.isAuthorized ? 'pkb_authed_lbl' : 'pkb_guest_sub')}</span>
            </div>
          </div>
          ${pkbProf.isAuthorized ? '' : `<button type="button" id="btn-pkb-auth" class="tac-btn tac-green pkb-auth-btn">${T('pkb_auth_btn')}</button>`}
        </div>` : '';
      const lgRec = this.getLeagueStatus();
      body.innerHTML = `
        ${pkbBarHtml}
        <div class="nick-bar">
          <label class="nick-lbl" for="input-player-nick">${T('nick_label')}</label>
          <input id="input-player-nick" class="nick-input" type="text" maxlength="16" placeholder="${T('player_default_name')}" value="${safeName}" />
          <button id="btn-save-nick" class="tac-btn tac-green nick-save-btn">${T('nick_save')}</button>
        </div>

        <div class="rec-league-strip tier-${lgRec.current.tier}">
          <span class="rls-emblem">${this.getLeagueEmblemSvg(lgRec.current.tier, lgRec.current.rank)}</span>
          <div class="rls-info">
            <span class="rls-lbl">${T('league_stat_lbl')} • ${T('difficulty_label')} ×${lgRec.diff} • ${T('league_rank_of').replace('{cur}', String(lgRec.rank)).replace('{tot}', String(lgRec.total))}</span>
            <b class="rls-val">${this.getLeagueName(lgRec.current, lgRec.diff)}</b>
          </div>
          <button type="button" id="btn-rec-goto-league" class="tac-btn tac-green rls-btn">${T('tab_league')}${lgRec.unclaimedCount > 0 ? ' (+' + lgRec.unclaimedCount + ')' : ''}</button>
        </div>

        <div class="rec-stats-grid">
          <div class="rec-stat-box">
            <span class="rs-ico">${I('trophy')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_best_wave')}</span><b class="rs-val">${this.displayWave(bw)}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('world' + ((bWorldNum - 1) % this.WORLDS.length))}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_best_world')}</span><b class="rs-val">${worldLabel}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('brandCrest')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_best_diff')}</span><b class="rs-val">×${Math.max(bDiff, this.getMaxUnlockedDiff())}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('skull')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_best_kills')}</span><b class="rs-val">${this.formatNum(liveBestKills)}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('gold')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_total_gold')}</span><b class="rs-val">${this.formatNum(st.totalGoldEarned || 0)}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('crystal')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_total_crystals')}</span><b class="rs-val">${this.formatNum(st.totalCrystals || 0)}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('bossSkull')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_total_bosses')}</span><b class="rs-val">${this.formatNum(st.totalBosses || 0)}</b></div>
          </div>
          <div class="rec-stat-box">
            <span class="rs-ico">${I('tabAttack')}</span>
            <div class="rs-meta"><span class="rs-lbl">${T('stat_total_runs')}</span><b class="rs-val">${this.formatNum(st.totalRuns || 0)}</b></div>
          </div>
        </div>

        <div class="hist-wrap">
          <div class="meta-sec-title">★ ${T('history_title')}</div>
          <div class="hist-list">${histHtml}</div>
        </div>
      `;

      const inp = document.getElementById('input-player-nick');
      const saveBtn = document.getElementById('btn-save-nick');
      const saveNick = () => {
        if (!inp) return;
        sdk.playerName = inp.value.trim().slice(0, 16);
        window.BastiCore.SDK.save();
        window.BastiCore.Audio.playUpgrade();
        this.refreshRecordsBadges();
      };
      if (saveBtn) saveBtn.addEventListener('click', saveNick);
      if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') saveNick(); });
      /* V175_FINAL_PIKABU_FIX_PKB_AUTH_BTN */
      const pkbAuthBtn = document.getElementById('btn-pkb-auth');
      if (pkbAuthBtn) {
        pkbAuthBtn.addEventListener('click', async () => {
          window.BastiCore.Audio.unlock();
          window.BastiCore.Audio.playClick();
          pkbAuthBtn.disabled = true;
          const ok = await window.BastiCore.SDK.openPikabuAuth();
          if (ok) this.renderRecordsModal();
          else pkbAuthBtn.disabled = false;
        });
      }
      const goLgBtn = document.getElementById('btn-rec-goto-league');
      if (goLgBtn) goLgBtn.addEventListener('click', () => { window.BastiCore.Audio.playUiTab(); this.activeRecordsTab = 'league'; this.renderRecordsModal(); });
      return;
    }

    if (this.activeRecordsTab === 'achievements') {
      const items = this.ACHIEVEMENTS.map(def => ({ def, st: this.getAchState(def) }));
      // Готовые к получению награды — всегда сверху!
      items.sort((a, b) => (b.st.ready ? 1 : 0) - (a.st.ready ? 1 : 0));

      let readyCount = 0;
      let readySum = 0;
      for (const it of items) {
        if (it.st.ready) { readyCount++; readySum += it.st.reward; }
      }

      const claimAllBar = readyCount >= 2
        ? `<div class="ach-claim-all-bar">
             <button id="btn-claim-all-ach" class="ach-claim-all-btn">
               <span>★ ${T('ach_claim_all')} (+${this.formatNum(readySum)})</span>
               <span class="btn-crys-ico">${I('crystal')}</span>
             </button>
           </div>`
        : '';

      const achHtml = items.map(({ def, st: s }) => {
        const pct = Math.min(100, Math.round((Math.min(s.cur, s.goal) / Math.max(1, s.goal)) * 100));
        const desc = T(def.descKey).replace('{goal}', this.formatNum(s.goal));
        const actionHtml = def.id==='artifacts'&&s.tier>=7?'<div class="ach-pill">✓ 25 / 25</div>':s.ready
          ? `<button class="ach-claim-btn" data-claim-ach="${def.id}"><span>${T('ach_claim')} +${this.formatNum(s.reward)}</span><span class="btn-crys-ico">${I('crystal')}</span></button>`
          : `<div class="ach-pill is-locked">${this.formatNum(s.cur)} / ${this.formatNum(s.goal)}</div>`;

        return `
          <div class="ach-row ${s.ready ? 'is-ready' : ''}">
            <div class="ach-ico">${I(def.ico)}</div>
            <div class="ach-info">
              <div class="ach-name-row">
                <span class="ach-name">${T(def.nameKey)}</span>
                <span class="ach-stage-pill">${(def.id === 'artifacts' && s.tier >= 7) ? T('max') : (T('ach_stage') + ' ' + s.stage)}</span>
              </div>
              <div class="ach-desc">${desc}</div>
              <div class="ach-bar-shell"><div class="ach-bar-fill" style="width:${pct}%"></div></div>
            </div>
            <div class="ach-right">${actionHtml}</div>
          </div>
        `;
      }).join('');

      body.innerHTML = `${claimAllBar}<div class="ach-list">${achHtml}</div>`;
      const btnAll = document.getElementById('btn-claim-all-ach');
      if (btnAll) {
        btnAll.addEventListener('click', () => {
          window.BastiCore.Audio.unlock();
          this.claimAllAchievements();
        });
      }
      body.querySelectorAll('[data-claim-ach]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.BastiCore.Audio.unlock();
          this.claimAchievement(btn.getAttribute('data-claim-ach'));
        });
      });
      return;
    }

    // Вкладка ЛИГА (15 лиг внутри каждой сложности ×1–×10+, цикл 125 волн)
    const lg = this.getLeagueStatus();
    const curName = this.getLeagueName(lg.current, lg.diff);
    const nextHint = lg.next
      ? T('league_next_hint')
          .replace('{name}', this.getLeagueName(lg.next.def, lg.next.diff))
          .replace('{wave}', String(this.displayWave(lg.next.wave)))
          .replace('{diff}', String(Math.max(1, this.displayWave(lg.next.wave) - this.displayWave(lg.bestWave))))
      : T('league_top1_hint');

    const onlineBtnHtml = window.BastiCore.SDK.hasOnlineLeaderboard()
      ? `<button id="btn-open-gp-lb" class="tac-btn tac-green lb-online-btn">${T('league_online_btn')}</button>`
      : '';

    const diffSwitcherHtml = lg.maxDiff >= 2
      ? `<div class="lg-diff-bar">${Array.from({ length: lg.maxDiff }, (_, idx) => {
          const d = idx + 1;
          const active = d === lg.viewDiff;
          const uCnt = lg.unclaimedByDiff[d] || 0;
          const done = d < lg.diff;
          return `<button type="button" class="lg-diff-btn${active ? ' is-active' : ''}${done ? ' is-done' : ''}" data-lg-diff="${d}"><span>${T('league_diff_short')} ×${d}${done ? ' ✓' : ''}</span>${uCnt > 0 ? `<span class="lg-diff-dot">${uCnt}</span>` : ''}</button>`;
        }).join('')}</div>`
      : '';

    const claimAllHtml = lg.unclaimedCount >= 1
      ? `<button id="btn-claim-all-league" class="ach-claim-all-btn lg-claim-all-btn">
           <span>★ ${T('league_claim_all')} (+${this.formatNum(lg.unclaimedSum)})</span>
           <span class="btn-crys-ico">${I('crystal')}</span>
         </button>`
      : '';

    const rowsHtml = lg.viewRows.slice().reverse().map(row => {
      const def = row.def;
      const ws = Math.floor((row.wave - 1) / 10);
      const wNum = (ws % this.WORLDS.length) + 1;
      const dTier = Math.floor(ws / this.WORLDS.length) + 1;
      const worldTxt = T('world_short') + ' ' + wNum + (dTier >= 2 ? ' ×' + dTier : '');

      let actionHtml = '';
      if (row.reward <= 0) {
        actionHtml = `<span class="lg-pill is-start">✓ ${T('league_start_badge')}</span>`;
      } else if (row.canClaim) {
        actionHtml = `<button type="button" class="ach-claim-btn lg-claim-btn" data-claim-league="${row.key}"><span>${T('ach_claim')} +${this.formatNum(row.reward)}</span><span class="btn-crys-ico">${I('crystal')}</span></button>`;
      } else if (row.unlocked && row.isClaimed) {
        actionHtml = `<span class="lg-pill is-done">✓ ${T('league_claimed_badge')}</span>`;
      } else {
        actionHtml = `<span class="lg-pill is-locked"><span class="lg-lock-ico" aria-hidden="true">🔒</span>+${this.formatNum(row.reward)}<span class="btn-crys-ico">${I('crystal')}</span></span>`;
      }

      const rowCls = 'lg-row tier-' + def.tier
        + (row.isCur ? ' is-current' : '')
        + (row.canClaim ? ' is-ready' : '')
        + (!row.unlocked ? ' is-locked' : '');

      return `
        <div class="${rowCls}">
          <div class="lg-emblem-wrap">${this.getLeagueEmblemSvg(def.tier, def.rank)}</div>
          <div class="lg-row-info">
            <div class="lg-row-title-line">
              <span class="lg-row-name">${this.getLeagueName(def, lg.viewDiff)}</span>
              ${row.isCur ? `<span class="lg-cur-tag">${T('league_current_badge')}</span>` : ''}
            </div>
            <div class="lg-row-sub">${T('wave')} <b>${this.displayWave(row.wave)}</b> • ${worldTxt}</div>
          </div>
          <div class="lg-row-right">${actionHtml}</div>
        </div>
      `;
    }).join('');

    body.innerHTML = `
      <div class="lg-hero-card tier-${lg.current.tier}">
        <div class="lg-hero-emblem">${this.getLeagueEmblemSvg(lg.current.tier, lg.current.rank)}</div>
        <div class="lg-hero-main">
          <div class="lg-hero-kicker">
            <span>${T('league_your_pos')}</span>
            <span class="lg-rank-chip">${T('difficulty_label')} ×${lg.diff} • ${T('league_rank_of').replace('{cur}', String(lg.rank)).replace('{tot}', String(lg.total))}</span>
          </div>
          <div class="lg-hero-name">${curName}</div>
          <div class="lg-hero-prog-row">
            <div class="lg-prog-track"><div class="lg-prog-fill" style="width:${lg.pct}%"></div></div>
            <span class="lg-prog-txt">${this.displayWave(lg.bestWave)} / ${this.displayWave(lg.next.wave)}</span>
          </div>
          <div class="lg-hero-hint">${nextHint}</div>
        </div>
        ${onlineBtnHtml ? `<div class="lg-hero-side">${onlineBtnHtml}</div>` : ''}
      </div>
      ${diffSwitcherHtml}
      ${claimAllHtml}
      <div class="lg-list">${rowsHtml}</div>
      <div class="lg-footnote">${T('league_local_note')}</div>
    `;

    body.querySelectorAll('[data-lg-diff]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.playUiTab();
        this.activeLeagueDiff = Number(btn.getAttribute('data-lg-diff')) || lg.diff;
        this.renderRecordsModal();
      });
    });

    const btnAllLg = document.getElementById('btn-claim-all-league');
    if (btnAllLg) {
      btnAllLg.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        this.claimAllLeagueRewards();
      });
    }

    body.querySelectorAll('[data-claim-league]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        this.claimLeagueReward(btn.getAttribute('data-claim-league'));
      });
    });

    const gpBtn = document.getElementById('btn-open-gp-lb');
    if (gpBtn) {
      gpBtn.addEventListener('click', () => {
        window.BastiCore.Audio.playClick();
        window.BastiCore.SDK.openPortalLeaderboard();
      });
    }
  },
  // === V1.7_HALL_OF_FAME_END ===

  // === V5.9_ENEMIES_UI_START ===
  activeBestiaryFilter: 'all',

  getEnemyBestiaryId(e) {
    if (!e) return null;
    if (e.type === 'boss') {
      const idx = this.WORLD_BOSSES.indexOf(e.bossMeta);
      if (idx >= 0) return 'boss_w' + (idx + 1);
      const sp = e.sprite || '';
      const bySp = this.WORLD_BOSSES.findIndex(b => b.sprite === sp);
      return 'boss_w' + ((bySp >= 0 ? bySp : (this.worldIdx || 0)) + 1);
    }
    return e.type || null;
  },

  _ensureBestiaryRec(id) {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (!sdk || !id) return null;
    if (!sdk.bestiary || typeof sdk.bestiary !== 'object') sdk.bestiary = {};
    if (!sdk.bestiary[id] || typeof sdk.bestiary[id] !== 'object') {
      sdk.bestiary[id] = { seen: 0, kills: 0, hits: 0, maxWave: 0 };
    }
    return sdk.bestiary[id];
  },

  getBestiaryEntryRec(id) {
    const raw = window.BastiCore.SDK?.data?.bestiary?.[id];
    if (!raw || typeof raw !== 'object') return { seen: 0, kills: 0, hits: 0, maxWave: 0 };
    return {
      seen: Number(raw.seen) || 0,
      kills: Number(raw.kills) || 0,
      hits: Number(raw.hits) || 0,
      maxWave: Number(raw.maxWave) || 0
    };
  },

  _recordBestiarySeen(e) {
    const id = this.getEnemyBestiaryId(e);
    const rec = this._ensureBestiaryRec(id);
    if (!rec) return;
    rec.seen = 1;
    const w = this.wave || 1;
    if (w > (rec.maxWave || 0)) rec.maxWave = w;
  },

  _recordBestiaryHit(e) {
    const id = this.getEnemyBestiaryId(e);
    const rec = this._ensureBestiaryRec(id);
    if (!rec) return;
    rec.hits = (rec.hits || 0) + 1;
    if (!rec.seen) rec.seen = 1;
  },

  _recordBestiaryKill(e) {
    const id = this.getEnemyBestiaryId(e);
    const rec = this._ensureBestiaryRec(id);
    if (!rec) return;
    rec.kills = (rec.kills || 0) + 1;
    rec.seen = 1;
  },

  _getSpriteUrl(spriteKey) {
    const assets = window.BastiCore.Assets;
    const sp = assets && assets.sprites && assets.sprites[spriteKey];
    if (sp && sp.src) return assets.spriteUrl(sp.src);
    const man = assets && Array.isArray(assets.manifest) ? assets.manifest.find(it => it.key === spriteKey) : null;
    // Use the same versioned URL as the loader, even for cached image elements.
    if (man) return assets.spriteUrl(man.src);
    return sp && sp.canvas && sp.canvas.src || '';
  },

  _getSpeedLabelKey(effSpeed) {
    if (effSpeed < 46) return 'best_spd_slow';
    if (effSpeed < 64) return 'best_spd_mid';
    if (effSpeed < 80) return 'best_spd_fast';
    return 'best_spd_swift';
  },

  getBestiaryCatalog() {
    const atkCfg = this._ENEMY_ATK_CFG || {};
    const catalog = [];

    // 1. Боссы миров
    for (let i = 0; i < this.WORLD_BOSSES.length; i++) {
      const bm = this.WORLD_BOSSES[i];
      const refWave = i * 10 + 10;
      const sc = this.getEnemyScale(refWave);
      const {tier:bossTier,armor:bossArmor,hp,damage} = this.getBossStats(refWave,sc);
      const gold = Math.round(48 * sc.gold);
      const crystal = this.bossCrystals(refWave);
      const effSpeed = 31 + Math.min(12, Math.floor(bossTier * 0.8));
      const styleCfg = atkCfg[bm.attackStyle] || atkCfg.boss || {};
      const isRanged = !!bm.range;

      catalog.push({
        id: 'boss_w' + (i + 1),
        group: 'boss',
        worldIdx: i,
        worldNum: i + 1,
        unlockWave: refWave,
        refWave,
        sprite: bm.sprite,
        nameKey: bm.nameKey,
        hp,
        damage,
        gold,
        crystal,
        speed: effSpeed,
        armor: bossArmor,
        ranged: isRanged,
        combo: !!styleCfg.hit2T,
        slowResist: 0,
        splash: bm.attackStyle === 'crystal',
        summon: refWave >= 10,
        enrage: true,
        isFinale: (this.WORLD_BOSSES.length % 2 === 1) && (i === this.WORLD_BOSSES.length - 1)
      });
    }

    // 2. 4 базовых врага (Армия Склепа)
    const coreSpecs = [
      { id: 'skeleton', sprite: 'enemySkeleton', nameKey: 'mob_skeleton', unlockWave: 1, refWave: 1, hp: 28, damage: 7,  gold: 3, crystal: 0, speed: 50, armor: 0, ranged: false, combo: false },
      { id: 'raider',   sprite: 'enemyRaider',   nameKey: 'mob_raider',   unlockWave: 1, refWave: 1, hp: 22, damage: 6,  gold: 4, crystal: 0, speed: 70, armor: 0, ranged: false, combo: true  },
      { id: 'brute',    sprite: 'enemyBrute',    nameKey: 'mob_brute',    unlockWave: 2, refWave: 2, hp: 62, damage: 16, gold: 6, crystal: 0, speed: 38, armor: 0, ranged: false, combo: false },
      { id: 'necro',    sprite: 'enemyNecro',    nameKey: 'mob_necro',    unlockWave: 4, refWave: 4, hp: 46, damage: 14, gold: 7, crystal: 1, speed: 46, armor: 0, ranged: true,  combo: false }
    ];
    for (let i = 0; i < coreSpecs.length; i++) {
      const sp = coreSpecs[i];
      const sc = this.getEnemyScale(sp.refWave);
      const effSpeed = sp.speed + ((sp.id === 'skeleton' || sp.id === 'raider') ? Math.min(20, sp.refWave) : 0);
      catalog.push({
        id: sp.id,
        group: 'core',
        worldIdx: 0,
        worldNum: 1,
        unlockWave: sp.unlockWave,
        refWave: sp.refWave,
        sprite: sp.sprite,
        nameKey: sp.nameKey,
        hp: Math.round(sp.hp * sc.hp),
        damage: Math.round(sp.damage * sc.damage),
        gold: Math.max(3, Math.round(sp.gold * sc.gold)),
        crystal: 2 * sp.crystal,
        speed: effSpeed,
        armor: sp.armor,
        ranged: sp.ranged,
        combo: sp.combo,
        slowResist: 0,
        splash: false,
        summon: false,
        enrage: false,
        isFinale: false
      });
    }

    // 3. Монстры миров
    for (let i = 0; i < this.WORLDS.length; i++) {
      const id = 'mob_w' + (i + 1);
      const m = this.REALM_MOBS[id];
      if (!m) continue;
      const refWave = i * 10 + 2;
      const sc = this.getEnemyScale(refWave);
      const mCfg = atkCfg[id] || {};
      catalog.push({
        id,
        group: 'mob',
        worldIdx: i,
        worldNum: i + 1,
        unlockWave: refWave,
        refWave,
        sprite: m.sprite,
        nameKey: id,
        hp: Math.round(m.hp * sc.hp),
        damage: Math.round(m.damage * sc.damage),
        gold: Math.round(m.gold * sc.gold),
        crystal: 0,
        speed: m.speed + Math.min(20, refWave),
        armor: m.armor || 0,
        ranged: !!m.range,
        combo: !!mCfg.hit2T,
        slowResist: m.slowResist || 0,
        splash: false,
        summon: false,
        enrage: false,
        isFinale: false
      });
    }

    for(const m of window.BastiCore.RelicData.specials){
      const sc=this.getEnemyScale(m.wave),i=Math.floor((m.wave-1)/10);
      catalog.push({...m,group:'special',nameKey:m.id,worldIdx:i,worldNum:i+1,refWave:m.wave,unlockWave:m.wave,
        hp:Math.round(m.hp*sc.hp),damage:Math.round(m.damage*sc.damage),gold:m.id==='spec_goblin'?Math.round(this.getWaveGold(m.wave)*.8):Math.round(m.gold*sc.gold),
        crystal:m.id==='spec_goblin'?2:0,ranged:!!m.range});
    }
    return catalog;
  },

  isBestiaryUnlocked(entry, maxWave, maxWorld, hasProgress) {
    const rec = this.getBestiaryEntryRec(entry.id);
    if (rec.seen > 0 || rec.kills > 0 || rec.hits > 0) return true;
    if (!hasProgress) return false;
    if(entry.group==='special')return maxWave>=entry.unlockWave;
    if (entry.group === 'boss') return maxWave >= entry.unlockWave;
    if (entry.group === 'mob') return maxWorld >= entry.worldNum && (entry.worldIdx > 0 || maxWave >= 2);
    return maxWave >= entry.unlockWave;
  },

  getBestiarySummary() {
    const sdk = window.BastiCore.SDK?.data || {};
    const liveWave = this.isInActiveRun() ? (this.wave || 1) : 1;
    const maxWave = Math.max(sdk.bestWave || 1, liveWave);
    const maxWorld = Math.floor((maxWave - 1) / 10) + 1;
    const st = sdk.stats || {};
    const hasProgress = (st.totalKills || 0) > 0 || (st.totalRuns || 0) > 0 || maxWave >= 2 || this.isInActiveRun();
    const cat = this.getBestiaryCatalog();

    let unlockedCount = 0;
    let totalKills = 0;
    let totalHits = 0;
    const counts = { all: [0, cat.length], boss: [0, 0], mob: [0, 0], core: [0, 0], special:[0,0] };

    for (let i = 0; i < cat.length; i++) {
      const e = cat[i];
      const rec = this.getBestiaryEntryRec(e.id);
      const ok = this.isBestiaryUnlocked(e, maxWave, maxWorld, hasProgress);
      counts[e.group][1]++;
      if (ok) {
        unlockedCount++;
        counts.all[0]++;
        counts[e.group][0]++;
      }
      totalKills += rec.kills;
      totalHits += rec.hits;
    }

    return { unlockedCount, totalCount: cat.length, totalKills, totalHits, counts, maxWave, maxWorld, hasProgress, catalog: cat };
  },

  _buildBestiaryCardHtml(entry, unlocked, T, I) {
    const rec = this.getBestiaryEntryRec(entry.id);
    const isBoss = entry.group === 'boss';
    const isCore = entry.group === 'core';
    const cls = 'best-card'
      + (isBoss ? ' is-boss' : (isCore ? ' is-core' : ' is-mob'))
      + (entry.isFinale ? ' is-finale' : '')
      + (unlocked ? '' : ' is-locked');

    const imgUrl = this._getSpriteUrl(entry.sprite);
    const worldIco = I('world' + entry.worldIdx, 'best-biome-ico');
    const worldLbl = T('world_short') + ' ' + entry.worldNum;
    const size = isBoss || entry.group==='special' ? 1 : this.getWavePopulation(entry.refWave) / this.getWaveGroupCount(entry.refWave);
    const stat = value => {
      const lo = Math.floor(value / Math.ceil(size)), hi = Math.ceil(value / Math.floor(size));
      return lo === hi ? this.formatNum(lo) : this.formatNum(lo) + '–' + this.formatNum(hi);
    };
    const waveLbl = T('best_base_wave_lbl').replace('{wv}', String(this.displayWave(entry.refWave)));
    const roleBadge = isBoss
      ? `<span class="best-role-badge">${T('best_boss_tag')}</span>`
      : `<span class="best-role-badge is-wave">${waveLbl}</span>`;

    const traits = [];
    if (unlocked) {
      if(entry.tags)for(const tag of entry.tags[window.BastiCore.I18N.lang==='en'?1:0].split(' • ')) traits.push('<span>'+tag+'</span>');
      if (entry.armor > 0) traits.push(`<span>${T('best_stat_armor')} ${Math.round(entry.armor * 100)}%</span>`);
      if (entry.ranged) traits.push(`<span>${T('best_tag_ranged')}</span>`);
      if (entry.combo) traits.push(`<span>${T('best_tag_combo')}</span>`);
      if (entry.slowResist > 0) traits.push(`<span>${T('best_tag_frost_res')}</span>`);
      if (entry.splash) traits.push(`<span>${T('best_tag_splash')}</span>`);
      if (entry.enrage) traits.push(`<span>${T('best_tag_enrage')}</span>`);
      if (entry.summon) traits.push(`<span>${T('best_tag_escort')}</span>`);
    }
    const traitsHtml = traits.length ? `<div class="best-traits-line">${traits.join('')}</div>` : '';

    const nameHtml = unlocked ? T(entry.nameKey) : '???';
    const subHtml = unlocked
      ? ''
      : `<div class="best-unlock-sub">${T('best_unlock_hint').replace('{w}', String(entry.worldNum)).replace('{wv}', String(this.displayWave(entry.unlockWave)))}</div>`;
    const spdTxt = unlocked ? `${T(this._getSpeedLabelKey(entry.speed))} (${entry.speed})` : '—';
    const goldVal = unlocked
      ? `${I('gold', 'best-mini-ico')}${stat(entry.gold)}${entry.crystal > 0 ? ' ' + I('crystal', 'best-mini-ico') + entry.crystal : ''}`
      : '—';

    return `
      <div class="${cls}">
        <div class="best-card-in">
          <div class="best-portrait">
            <img class="best-sprite-img" src="${imgUrl}" alt="" loading="lazy" decoding="async" draggable="false" />
            ${unlocked ? '' : '<span class="best-lock-q">?</span>'}
          </div>
          <div class="best-info">
            <div class="best-head-row">
              <span class="best-world-pill">${worldIco}<span>${worldLbl}</span></span>
              ${roleBadge}
            </div>
            <div class="best-name">${nameHtml}</div>
            ${subHtml}
            <div class="best-stats-panel">
              <div class="best-st-cell is-hp"><span class="best-st-lbl">${T('best_stat_hp')}</span><b class="best-st-val">${unlocked ? stat(entry.hp) : '—'}</b></div>
              <div class="best-st-cell is-dmg"><span class="best-st-lbl">${T('best_stat_dmg')}</span><b class="best-st-val">${unlocked ? stat(entry.damage) : '—'}</b></div>
              <div class="best-st-cell is-spd"><span class="best-st-lbl">${T('best_stat_spd')}</span><b class="best-st-val">${spdTxt}</b></div>
              <div class="best-st-cell is-gold"><span class="best-st-lbl">${T('best_stat_gold')}</span><b class="best-st-val">${goldVal}</b></div>
            </div>
            ${traitsHtml}
            <div class="best-counters">
              <div class="best-cnt-pill is-kills"><span>${T('best_kills')}:</span><b>${this.formatNum(rec.kills)}</b></div>
              <div class="best-cnt-pill is-hits"><span>${T('best_hits')}:</span><b>${this.formatNum(rec.hits)}</b></div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  renderBestiaryHtml() {
    const T = k => window.BastiCore.I18N.t(k);
    const I = (k, c) => window.BastiCore.Icons.html(k, c);
    const sum = this.getBestiarySummary();
    const filter = this.activeBestiaryFilter || 'all';
    const pct = Math.round((sum.unlockedCount / Math.max(1, sum.totalCount)) * 100);

    const makeFilterBtn = (key, lblKey) => {
      const c = sum.counts[key] || [0, 0];
      return `<button type="button" class="best-filter-btn${filter === key ? ' active' : ''}" data-best-filter="${key}">${T(lblKey)} <span>${c[0]}/${c[1]}</span></button>`;
    };

    const makeSection = (group, titleKey, icoKey, gridCls, isBoss) => {
      if (filter !== 'all' && filter !== group) return '';
      const list = sum.catalog.filter(e => e.group === group);
      const c = sum.counts[group] || [0, 0];
      const cards = list.map(e => this._buildBestiaryCardHtml(e, this.isBestiaryUnlocked(e, sum.maxWave, sum.maxWorld, sum.hasProgress), T, I)).join('');
      return `
        <div class="best-section">
          <div class="best-sec-head">
            <span class="best-sec-title${isBoss ? ' is-boss' : ''}">${I(icoKey, 'best-sec-ico')}<span>${T(titleKey)}</span></span>
            <span class="best-sec-cnt">${c[0]} / ${c[1]}</span>
          </div>
          <div class="${gridCls}">${cards}</div>
        </div>
      `;
    };

    return `
      <div class="best-top-bar">
        <div class="best-summary-row">
          <div class="best-progress-wrap">
            <div class="best-prog-head"><span>${T('best_progress_lbl')}</span><b>${sum.unlockedCount} / ${sum.totalCount} (${pct}%)</b></div>
            <div class="best-prog-track"><div class="best-prog-fill" style="width:${pct}%"></div></div>
          </div>
          <div class="best-kpi-row">
            <div class="best-kpi-pill">${I('skull', 'best-mini-ico')}<span>${T('best_kills')}:</span><b>${this.formatNum(sum.totalKills)}</b></div>
            <div class="best-kpi-pill is-hits"><span>${T('best_hits')}:</span><b>${this.formatNum(sum.totalHits)}</b></div>
          </div>
        </div>
        <div class="best-filter-row">
          ${makeFilterBtn('all', 'best_filter_all')}
          ${makeFilterBtn('boss', 'best_filter_boss')}
          ${makeFilterBtn('mob', 'best_filter_mob')}
          ${makeFilterBtn('core', 'best_filter_core')}
          ${makeFilterBtn('special','best_filter_special')}
        </div>
      </div>
      ${makeSection('boss', 'best_sec_bosses', 'bossSkull', 'best-grid-boss', true)}
      ${makeSection('core', 'best_sec_core', 'skull', 'best-grid-core', false)}
      ${makeSection('mob', 'best_sec_mobs', 'tabAttack', 'best-grid-mob', false)}
      ${makeSection('special','best_sec_special','skull','best-grid-mob',false)}
    `;
  },
  // === V5.9_ENEMIES_UI_END ===

  init() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    window.addEventListener('contextmenu', e => e.preventDefault());

    window.BastiCore.Icons.hydrate(document);
    window.BastiCore.SDK.init();
    // An interrupted second-chance offer ends the run. Loot was already
    // counted in lifetime stats. Transfer only the unbanked balance once.
    const profile = window.BastiCore.SDK.data;
    if (Number.isSafeInteger(profile.pendingReviveCrystals) && profile.pendingReviveCrystals > 0) {
      profile.crystals += profile.pendingReviveCrystals;
      delete profile.pendingReviveCrystals;
      window.BastiCore.SDK.save();
    }
    window.BastiCore.V7.bind(this);
    for(const m of window.BastiCore.RelicData.specials)this.REALM_MOBS[m.id]=m;
    this.difficultyTier = 1;
    this.lastWorldStep = -1;
    this._lastHudDiff = -1;
    this.clearWallAid();
    this.hideWorldStageBanner();
    const _dp = document.getElementById('diff-plate');
    if (_dp) { _dp.classList.add('hidden'); _dp.style.display = 'none'; }
    this.setupWorldVisuals(0);
    this.dayCur = { gr: 255, gg: 255, gb: 255, sr: 255, sg: 255, sb: 255, night: 0, vig: 0 };
    this._initFireflies();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => {
      setTimeout(() => this.resize(), 120);
      setTimeout(() => this.resize(), 360);
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.resize());
    }
    this.bindUI();
    this.bindPointer();
    this.bindKeys();
    this.syncSoundButtons();
    this.checkLeagueRewards(true);
    this.refreshMenuStats();
    const fillEl = document.getElementById('loader-fill');
    const barEl = document.getElementById('asset-loader-bar');
    const retry = document.getElementById('boot-retry');
    const caption = document.getElementById('boot-caption');
    const loadGraphics = async () => {
      retry.hidden = true;
      caption.textContent = window.BastiCore.I18N.lang === 'en' ? 'Loading…' : 'Загрузка…';
      try {
        await window.BastiCore.Assets.loadAll(pct => {
          const percent = Math.floor(pct * 100);
          fillEl.parentElement.setAttribute('aria-valuenow', percent);
          fillEl.style.width = percent + '%';
        });
      } catch (err) {
        console.warn('Graphics not ready', err);
        const en = window.BastiCore.I18N.lang === 'en';
        caption.textContent = en ? 'Could not load graphics' : 'Не удалось загрузить графику';
        retry.textContent = en ? 'Retry' : 'Повторить';
        retry.hidden = false;
        const again = () => {
          window.removeEventListener('online', again);
          retry.onclick = null;
          loadGraphics();
        };
        retry.onclick = again;
        window.addEventListener('online', again);
        return;
      }
      /* V174_PIKABU_RELEASE_AUDIT_BOOT */
      this.syncTurretPositions(1);
      this.initRingWallsForRun();
      try { this.render(); } catch (err) { console.warn('Initial scene render', err); }
      document.documentElement.classList.remove('booting');
      barEl.classList.add('is-done');
      document.getElementById('screen-menu').inert = false;
      this._dailyChestPending = true;
      this.syncRotateHint();
      window.BastiCore.SDK.gameStart();
      window.BastiCore.Audio.playMusic('menu');
      this.lastTime = performance.now();
      requestAnimationFrame(t => this.loop(t));
      setTimeout(() => {
        const art = window.BastiCore.Assets;
        if (art && typeof art.prepare === 'function') {
          art.prepare(['bossImpacts', 'bossSpells', 'bossGreaves', 'enemyBossW2']);
        }
        for (const u of ['assets/icons/boss_portrait_w1.webp?v=134', 'assets/icons/npc_servant.webp?v=67']) {
          const im = new Image(); im.decoding = 'async'; im.src = u;
        }
      }, 900);
      const launch = this._pendingLaunch;
      this._pendingLaunch = null;
      if (launch === 'resumeSavedRun') this.resumeSavedRun();
      else if (launch === 'startRun') this.startRun(this._pendingLaunchWorld || 1, this._pendingLaunchDiff || 1);
    };
    loadGraphics();
  },

  // === V5.3_PROP_GROUND_AND_NIGHT_START ===
  _propDimCache: {},

  _getPropDimCanvas(key, mode) {
    const sp = window.BastiCore.Assets.sprites[key];
    if (!sp || !sp.canvas) return null;
    const ck = mode + '|' + key;
    if (this._propDimCache[ck]) return this._propDimCache[ck];
    try {
      const src = sp.canvas;
      const iw = src.naturalWidth || src.width || 128;
      const ih = src.naturalHeight || src.height || 128;
      const c = document.createElement('canvas');
      c.width = iw;
      c.height = ih;
      const ctx = c.getContext('2d');
      ctx.drawImage(src, 0, 0, iw, ih);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = mode === 'dusk' ? '#241812' : '#0b1428';
      ctx.fillRect(0, 0, iw, ih);
      this._propDimCache[ck] = c;
      return c;
    } catch (e) {
      return null;
    }
  },

  _drawPropTimeShade(ctx, d, flip) {
    const dc = this.dayCur;
    if (!dc) return;
    const luma = (dc.gr * 0.30 + dc.gg * 0.59 + dc.gb * 0.11) / 255;
    const dim = Math.max(0, Math.min(0.58, (1 - luma) * 1.05 + (dc.night || 0) * 0.16));
    if (dim <= 0.015) return;

    const sp = window.BastiCore.Assets.sprites[d.sprite];
    if (!sp) return;
    const mode = (dc.night < 0.55 && dc.gr > dc.gb + 24) ? 'dusk' : 'night';
    const dimCanvas = this._getPropDimCanvas(d.sprite, mode);
    if (!dimCanvas) return;

    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.92;
    const px = sp.padWorldX || 0;
    const py = sp.padWorldY || 0;
    const dw = sp.w + px * 2;
    const dh = sp.h + py * 2;
    const dx = -sp.w / 2 - px;
    const dy = -sp.h * ay - py;

    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.scale(d.scale * flip, d.scale);
    ctx.globalAlpha = dim;
    ctx.drawImage(dimCanvas, dx, dy, dw, dh);
    ctx.restore();
  },

  // === V5.3_PROP_GROUND_AND_NIGHT_END ===

  setupWorldVisuals(wIdx) {
    this.worldIdx = wIdx % this.WORLDS.length;
    this.generateForestForWorld(this.worldIdx);
    this.bakeTerrainForWorld(this.worldIdx);
  },

  bakeTerrainForWorld(wIdx) {
    const c = document.createElement('canvas');
    c.width = c.height = 2400;
    this.terrainEdgeColor = window.BastiCore.Landscape.paint(c.getContext('2d'), wIdx, this.decorProps);
    this.terrainCache = c;
    this.terrainWorldId = wIdx;
  },

  generateForestForWorld(wIdx) {
    // Явная пара [главные высокие ориентиры, второстепенные камни/кристаллы] для каждого из 25 миров
    const worldPropSets = [
      { primary: ['propOak', 'propOak2', 'propPineMeadow', 'propPineMeadow2'], secondary: ['propMossRock', 'propRock2'], isPrimaryRock: false },
      { primary: ['propCactus'],          secondary: ['propSandRock'],        isPrimaryRock: true  },
      { primary: ['propSnowPine'],        secondary: ['propIceCluster'],      isPrimaryRock: false },
      { primary: ['propDeadTree'],        secondary: ['propRuneStone'],       isPrimaryRock: false },
      { primary: ['propObsidian'],        secondary: ['propLavaRock'],        isPrimaryRock: true  },
      { primary: ['propCrystalCluster'],  secondary: ['propStalagmite'],      isPrimaryRock: true  },
      { primary: ['propCoralTree'],       secondary: ['propSunkenPillar'],    isPrimaryRock: false },
      { primary: ['propCrimsonTree'],     secondary: ['propAncientMonolith'], isPrimaryRock: false },
      { primary: ['propSkyColumn'],       secondary: ['propGoldObelisk'],     isPrimaryRock: true  },
      { primary: ['propVoidSpire'],       secondary: ['propAstralRock'],      isPrimaryRock: true  },
      {primary: ['propAmberSpire'], secondary: ['propAncientStump'], isPrimaryRock: true},
      {primary: ['propForgeGear'], secondary: ['propSteamBoiler'], isPrimaryRock: true},
      {primary: ['propGiantCap'], secondary: ['propSporeRock'], isPrimaryRock: false},
      {primary: ['propDragonRibs'], secondary: ['propIvoryFang'], isPrimaryRock: true},
      {primary: ['propMoonArch'], secondary: ['propEclipseRune'], isPrimaryRock: true},
      {primary: ['propBambooCluster'], secondary: ['propStoneLantern'], isPrimaryRock: false},
      {primary: ['propMesaPillar'], secondary: ['propCanyonTotem'], isPrimaryRock: true},
      {primary: ['propSaltArch'], secondary: ['propBrineGeode'], isPrimaryRock: true},
      {primary: ['propStormBeacon'], secondary: ['propAnchorRock'], isPrimaryRock: true},
      {primary: ['propAuroraSpire'], secondary: ['propStarAstrolabe'], isPrimaryRock: true},
      {primary: ['propW21High'], secondary: ['propW21Low'], isPrimaryRock: false},
      {primary: ['propW22High'], secondary: ['propW22Low'], isPrimaryRock: true},
      {primary: ['propW23High'], secondary: ['propW23Low'], isPrimaryRock: true},
      {primary: ['propW24High'], secondary: ['propW24Low'], isPrimaryRock: false},
      {primary: ['propW25High'], secondary: ['propW25Low'], isPrimaryRock: true},
    ];
    const set = worldPropSets[wIdx % worldPropSets.length];
    const prim = set.primary;
    const sec = set.secondary;

    // Детерминированный генератор для каждого мира — выверенная композиция Большой/Средний/Малый без слипаний
    let seed = (wIdx + 1) * 48271 + 137;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const pick = arr => arr[Math.floor(rand() * arr.length) % arr.length];
    const flip = () => (rand() < 0.5 ? 1 : -1);

    this.decorProps = [];
    const minRing = this.RANGE_RADIUS + 54;

    const tryPlace = (sprite, x, y, scale, isRock, minSep) => {
      const dist = Math.hypot(x, y);
      if (dist < minRing) return false;
      if (Math.abs(x) < 195 && y < -225) return false;
      const sep = minSep || 48;
      for (let i = 0; i < this.decorProps.length; i++) {
        const o = this.decorProps[i];
        const req = sep * Math.min(1.15, (scale + o.scale) * 0.5);
        if (Math.hypot(x - o.x, y - o.y) < req) return false;
      }
      this.decorProps.push({ sprite, x, y, scale, flipX: flip(), isRock: !!isRock });
      return true;
    };

    // Асимметричные сектора по кругу (с естественными просветами-полянами между группами)
    const anchors = [
      { deg: -154, d: 465, kind: 'hero_trio' },
      { deg: -124, d: 535, kind: 'rock_outcrop' },
      { deg:  -46, d: 470, kind: 'pair_rock' },
      { deg:  -18, d: 545, kind: 'hero_trio' },
      { deg:   14, d: 485, kind: 'small_accent' },
      { deg:   42, d: 520, kind: 'lone_hero' },
      { deg:   72, d: 472, kind: 'rock_outcrop' },
      { deg:  106, d: 525, kind: 'hero_trio' },
      { deg:  142, d: 468, kind: 'pair_rock' },
      { deg:  168, d: 550, kind: 'grove_duo' },
      { deg: -176, d: 635, kind: 'rock_outcrop' },
      { deg:  -68, d: 560, kind: 'small_accent' },
      // Дополнительное дальнее обрамление для широких мониторов (16:9 / ноутбуки)
      { deg:  -10, d: 670, kind: 'lone_hero' },
      { deg:   28, d: 655, kind: 'pair_rock' },
      { deg:  156, d: 660, kind: 'lone_hero' },
      { deg: -148, d: 665, kind: 'small_accent' }
    ];

    const worldRot = (wIdx * 23) % 360;
    for (let i = 0; i < anchors.length; i++) {
      const slot = anchors[i];
      const ang = ((slot.deg + worldRot + (rand() - 0.5) * 14) * Math.PI) / 180;
      const dist = slot.d + (rand() - 0.5) * 34;
      const bx = Math.cos(ang) * dist;
      const by = Math.sin(ang) * dist;
      const sgn = Math.cos(ang) >= 0 ? -1 : 1;

      if (slot.kind === 'hero_trio') {
        const sBig = 1.18 + rand() * 0.18;
        if (tryPlace(pick(prim), bx, by, sBig, set.isPrimaryRock, 70)) {
          // Средний компаньон сбоку-сзади
          tryPlace(
            pick(prim.length > 1 ? prim : sec),
            bx - sgn * (36 + rand() * 20),
            by - (8 + rand() * 14),
            0.74 + rand() * 0.16,
            prim.length > 1 ? set.isPrimaryRock : true,
            34
          );
          // Маленький камень/кристалл чуть впереди-сбоку для чёткого ритма Б-С-М
          tryPlace(
            pick(sec),
            bx + sgn * (28 + rand() * 16),
            by + (12 + rand() * 14),
            0.50 + rand() * 0.16,
            true,
            26
          );
        }
      } else if (slot.kind === 'grove_duo') {
        const sBig = 1.10 + rand() * 0.16;
        if (tryPlace(pick(prim), bx, by, sBig, set.isPrimaryRock, 66)) {
          tryPlace(
            pick(prim),
            bx + sgn * (38 + rand() * 18),
            by + (10 + rand() * 14),
            0.62 + rand() * 0.16,
            set.isPrimaryRock,
            32
          );
        }
      } else if (slot.kind === 'pair_rock') {
        const sMed = 0.94 + rand() * 0.18;
        if (tryPlace(pick(prim), bx, by, sMed, set.isPrimaryRock, 62)) {
          tryPlace(
            pick(sec),
            bx + sgn * (26 + rand() * 18),
            by + (10 + rand() * 12),
            0.54 + rand() * 0.16,
            true,
            26
          );
        }
      } else if (slot.kind === 'rock_outcrop') {
        // Чистая россыпь камней/кристаллов разного масштаба (ломает однообразие деревьев!)
        const sRock = 0.94 + rand() * 0.22;
        if (tryPlace(pick(sec), bx, by, sRock, true, 56)) {
          tryPlace(
            pick(sec),
            bx + sgn * (26 + rand() * 14),
            by + (8 + rand() * 12),
            0.50 + rand() * 0.16,
            true,
            24
          );
        }
      } else if (slot.kind === 'lone_hero') {
        tryPlace(pick(prim), bx, by, 1.16 + rand() * 0.18, set.isPrimaryRock, 72);
      } else {
        // Малый одиночный акцент (мостик в свободном пространстве)
        const useSec = rand() < 0.72;
        tryPlace(
          useSec ? pick(sec) : pick(prim),
          bx, by,
          0.52 + rand() * 0.18,
          useSec ? true : set.isPrimaryRock,
          44
        );
      }
    }

    this.decorProps.sort((a, b) => a.y - b.y);
  },

  resize() {
    if (this._skTipActiveId) this.hideSkillTooltip();
    this._lightCanvas = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4;
    this._touchCanvas = !!window.matchMedia?.('(pointer: coarse)').matches;
    this.dpr = this._canvasRatio();
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    // Bilinear sampling for the terrain and moving crowd. Reserve the more
    // expensive downsampling filter for the focal artwork.
    this.ctx.imageSmoothingQuality = 'low';

    const isPortraitPhone = this.width <= 680 && this.height > this.width;
    const isShortLandscape = this.height <= 500;
    const isCoarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const isPortraitHandheld = this.width <= 900 && this.height > this.width;
    const isTabletLandscape = !isPortraitHandheld && !isShortLandscape && isCoarse && Math.max(this.width, this.height) <= 1366;

    const dockEl = document.getElementById('bottom-dock');
    const measuredDock = (dockEl && !dockEl.classList.contains('hidden') && dockEl.offsetHeight > 0)
      ? Math.ceil(dockEl.getBoundingClientRect().height)
      : (isShortLandscape ? 116 : (this.width <= 680 ? 236 : 168));
    const hudEl = document.getElementById('hud');
    const measuredTop = (hudEl && !hudEl.classList.contains('hidden') && hudEl.offsetHeight > 0)
      ? Math.min(hudEl.offsetHeight, isPortraitPhone ? 124 : 96)
      : (isPortraitPhone ? 104 : 74);

    // A tall viewport may have had the test controls expanded before rotation.
    if(this.height-measuredDock<355 && this._dockH!==measuredDock)
      document.getElementById('dev-test-panel')?.classList.add('is-collapsed');
    this._dockH = measuredDock;
    this._hudH = measuredTop;
    const freeH = Math.max(170, this.height - measuredDock);
    const topSafe = isShortLandscape ? 12 : measuredTop;
    const playH = Math.max(150, freeH - (isShortLandscape ? topSafe : topSafe * (isPortraitPhone ? 0.65 : 0.60)));

    this.cx = this.width / 2;
    const compactDesktop = !isCoarse && !isShortLandscape && this.width >= 800 && this.width > this.height && this.height <= 850;
    const isHandheld = isPortraitPhone || isShortLandscape || isPortraitHandheld || isTabletLandscape;
    const horizSpan = isPortraitPhone ? 610 : (isPortraitHandheld ? 680 : (isShortLandscape ? 700 : (isTabletLandscape ? 760 : 860)));
    const above = compactDesktop ? 375 : isShortLandscape ? 336 : (isTabletLandscape ? 395 : (isPortraitHandheld ? 365 : 410));
    const below = compactDesktop ? 315 : isShortLandscape ? 250 : (isHandheld ? 280 : window.BastiCore.Landscape.bankExtent);
    const vertNeed = above + below;
    const usableW = this.width - (isPortraitPhone ? 14 : 24);
    const availH = isShortLandscape ? Math.max(150, freeH - 18) : (freeH - 10);
    this.camScale = Math.min(1.16, usableW / horizSpan, (isHandheld || compactDesktop ? availH : playH) / vertNeed, availH / vertNeed);
    const maxCy = freeH - 5 - below * this.camScale;
    const minCy = isPortraitHandheld ? Math.min(maxCy, topSafe + (above - 65) * this.camScale) : 0;
    const centerBias = isShortLandscape ? 46 : (isPortraitHandheld ? 62 : 88);
    this.cy = Math.max(minCy, Math.min(freeH / 2 + centerBias * this.camScale, maxCy));

    // Lower the keep on landscape phones before calculating input and spawn bounds.
    if (isCoarse && this.width > this.height && this.height < 600) {
      this.cy += Math.min(18, 36 * this.camScale);
    }

    // Fit both boss approaches once per viewport, with identical framing on every wave.
    {
      const field = this.height - measuredDock;
      const half = this.width / 2 - 8;
      const room = Math.max(1, field - 16);
      const size = window.BastiCore.BossMotion.size;
      const top = 184 * size, foot = 25 * size, side = 102 * size;
      const far = this.RANGE_RADIUS + 52;
      // Fit the diagonal without shortening the boss's journey on portrait tablets.
      const slope = room / Math.max(1, half);
      const rise = Math.min(far * .74, Math.max(far * .36,
        (slope * (far + side) - top - foot) / (1 + slope * .5)));
      this.camScale = Math.min(this.camScale, half / (Math.sqrt(far*far - rise*rise) + side),
        room / (top + rise + foot));
      this.cy = Math.max(8 + top * this.camScale,
        Math.min(this.cy, field - 8 - (rise + foot) * this.camScale));
    }

    // World-space limits above the dock, shared by guards and siege engines.
    this._syncBattleView();
    if (this.allies?.length) window.BastiCore.Allies.enforceBounds(this);
    for (const e of this.enemies || []) {
      if (e.type === 'spec_catapult') this._containCatapult(e);
      if (e.type === 'boss') this._fitBossFlank(e);
    }

    const wrapEl = document.getElementById('game-wrapper');
    if (wrapEl) wrapEl.style.setProperty('--dock-h', measuredDock + 'px');
    const bottomOffset = (measuredDock + (isShortLandscape ? 8 : 12)) + 'px';
    const skillsBar = document.getElementById('skills-bar');
    if (skillsBar) skillsBar.style.bottom = bottomOffset;

    const toastStack = document.getElementById('game-toast-stack');
    if (toastStack) toastStack.style.bottom = bottomOffset;
    this._lastFitW = 0;
    const _dg = document.getElementById('dock-grid');
    if (_dg && _dg.children.length) {
      if (this.player && _dg.dataset.compact !== String(this.width <= 820)) this.renderDock();
      this._fitDockNames(_dg);
    }
  },

  // === V4.5_LANDSCAPE_GUARD_START ===
  _rotateDismissed: false,
  _rotatePausedBattle: false,

  tryLockLandscape() {
    try {
      const isTouch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (!isTouch) return;
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        screen.orientation.lock('landscape').catch(() => {});
      }
    } catch (e) {}
  },

  // === V9.0_DEV_SLIDERS_JS_START ===
  bindDevTestPanel() {
    if (this._devPanelInit) return;
    this._devPanelInit = true;
    const panel = document.getElementById('dev-test-panel');
    const toggle = document.getElementById('btn-dev-toggle');
    const spdSl = document.getElementById('dev-speed-slider');
    const enmSl = document.getElementById('dev-enemies-slider');
    if (!panel) return;
    panel.classList.add('is-collapsed');

    if (toggle) {
      toggle.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        panel.classList.toggle('is-collapsed');
      });
    }
    if (spdSl) {
      spdSl.addEventListener('input', () => {
        this.setDevSpeed(parseFloat(spdSl.value));
      });
    }
    if (enmSl) {
      enmSl.addEventListener('input', () => {
        this.setDevEnemyMult(parseFloat(enmSl.value));
      });
    }
    panel.querySelectorAll('[data-dev-spd]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        this.setDevSpeed(parseFloat(btn.getAttribute('data-dev-spd')));
      });
    });
    panel.querySelectorAll('[data-dev-jump]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        this.devJumpProgress(btn.getAttribute('data-dev-jump'));
      });
    });
    this.updateDevPanelUI();
  },

  devJumpProgress(mode) {
    if (!this.player || (this.state !== 'playing' && this.state !== 'paused')) return;
    const cycle = this.WORLDS.length * 10;
    const curW = Math.max(1, this.wave || 1);
    let targetWave = this.nextCampaignWave(curW);
    if (mode === 'w1') {
      targetWave = this.nextCampaignWave(curW);
    } else if (mode === 'm1') {
      targetWave = (Math.floor((curW - 1) / 10) + 1) * 10 + 1;
    } else if (mode === 'm5') {
      targetWave = (Math.floor((curW - 1) / 10) + 5) * 10 + 1;
    } else if (mode === 'd1') {
      targetWave = (Math.floor((curW - 1) / cycle) + 1) * cycle + 1;
    }
    targetWave = Math.min(5000, Math.max(1, targetWave));

    this.enemies = [];
    this.bullets = [];
    this.enemySlashes = [];
    this.bossGroundFx = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.lightnings = [];
    this.clearFocusTarget(false);

    const ws = Math.floor((targetWave - 1) / 10);
    const newW = (ws % this.WORLDS.length) + 1;
    const newD = Math.floor(ws / this.WORLDS.length) + 1;
    const biomeChanged = ((newW - 1) !== this.worldIdx) || (newD !== (this.difficultyTier || 1));
    this.difficultyTier = newD;
    this.wave = targetWave;

    const sdk = window.BastiCore.SDK?.data;
    if (sdk) {
      if (targetWave > (sdk.bestWave || 1)) sdk.bestWave = targetWave;
      sdk.stats = sdk.stats || {};
      if (newD > (sdk.stats.bestDiff || 1)) {
        sdk.stats.bestDiff = newD;
        sdk.stats.bestWorld = newW;
      } else if (newD === (sdk.stats.bestDiff || 1) && newW > (sdk.stats.bestWorld || 1)) {
        sdk.stats.bestWorld = newW;
      }
      sdk.unlockedWorld = newD >= 2 ? this.WORLDS.length : Math.max(sdk.unlockedWorld || 1, newW);
      window.BastiCore.SDK.save();
    }

    // Обновляем визуал биома, тест-запас золота и HP сразу при прыжке
    if (biomeChanged) {
      this.setupWorldVisuals(newW - 1);
    }
    this.runGold = Math.max(this.runGold, Math.round(this.getWaveGold(targetWave) * 5));
    if (this.player) {
      this.player.hp = this.player.maxHp;
      this.player.displayHp = this.player.maxHp;
      if (this.player.maxShield > 0) this.player.shield = this.player.maxShield;
    }
    this._lastHudWorldIdx = -1;
    this._lastHudDiff = -1;
    this.lastWorldStep = -1;
    this.startWave(targetWave, false);
    this.renderDock();
    this.updateHUD();
    this.refreshRecordsBadges();
    this.updateDevPanelUI();
    this.saveActiveRun();
  },

  setDevSpeed(val) {
    const s = Math.max(0.5, Math.min(10, Math.round((Number(val) || 1) * 2) / 2));
    this.gameSpeed = s;
    const lbl = document.getElementById('speed-label');
    if (lbl) lbl.textContent = (Number.isInteger(s) ? String(s) : s.toFixed(1)) + 'x';
    const btn = document.getElementById('btn-speed');
    if (btn) btn.classList.toggle('fast', s > 1);
    this.updateDevPanelUI();
  },

  setDevEnemyMult(val) {
    const oldM = Math.max(0.5, Number(this.devEnemyMult) || 1);
    const nextM = Math.max(0.5, Math.min(3.0, Math.round((Number(val) || 1) * 10) / 10));
    this.devEnemyMult = nextM;
    if (this.state === 'playing' && this.waveEnemiesLeft > 0 && Math.abs(nextM - oldM) > 0.001) {
      const ratio = nextM / oldM;
      const prevLeft = this.waveEnemiesLeft;
      this.waveEnemiesLeft = Math.max(1, Math.round(prevLeft * ratio));
      this.waveGroupsLeft = Math.max(1, Math.round((this.waveGroupsLeft || 1) * ratio));
      this.groupSize = this.waveEnemiesLeft / Math.max(1, this.waveGroupsLeft);
      this.waveTotal = Math.max(this.waveSlain + this.waveEnemiesLeft + this.enemies.length, this.waveTotal + (this.waveEnemiesLeft - prevLeft));
      this.updateHUD();
    }
    this.updateDevPanelUI();
  },

  updateDevPanelUI() {
    const spd = Math.max(0.5, Math.min(10, Number(this.gameSpeed) || 1));
    const enm = Math.max(0.5, Math.min(3.0, Number(this.devEnemyMult) || 1));
    const spdVal = document.getElementById('dev-speed-val');
    if (spdVal) spdVal.textContent = spd.toFixed(1) + 'x';
    const spdSl = document.getElementById('dev-speed-slider');
    if (spdSl) {
      spdSl.value = String(spd);
      spdSl.style.setProperty('--val', (((spd - 0.5) / 9.5) * 100).toFixed(1) + '%');
    }
    const enmVal = document.getElementById('dev-enemies-val');
    if (enmVal) enmVal.textContent = '×' + enm.toFixed(1);
    const enmSl = document.getElementById('dev-enemies-slider');
    if (enmSl) {
      enmSl.value = String(enm);
      enmSl.style.setProperty('--val', (((enm - 0.5) / 2.5) * 100).toFixed(1) + '%');
    }
    const dVal = document.getElementById('dev-diff-val');
    if (dVal) dVal.textContent = '×' + (this.difficultyTier || 1);
    const panel = document.getElementById('dev-test-panel');
    if (panel) {
      panel.querySelectorAll('[data-dev-spd]').forEach(b => {
        b.classList.toggle('active', Math.abs(parseFloat(b.getAttribute('data-dev-spd')) - spd) < 0.01);
      });
    }
    const tel = document.getElementById('dev-telemetry');
    if (tel) {
      const wv = Math.max(1, this.wave || 1);
      const ws = Math.floor((wv - 1) / 10);
      const wNum = (ws % this.WORLDS.length) + 1;
      const dTier = Math.floor(ws / this.WORLDS.length) + 1;
      const pop = this.getWavePopulation(wv);
      const isEn = window.BastiCore.I18N && window.BastiCore.I18N.lang === 'en';
      const dPref = dTier >= 2 ? `×${dTier} • ` : '';
      tel.textContent = isEn
        ? `${dPref}W${wNum} • Lv.${this.displayWave(wv)} • Foes: ${pop}`
        : `${dPref}М${wNum} • В${this.displayWave(wv)} • Врагов: ${pop}`;
    }
  },
  // === V9.0_DEV_SLIDERS_JS_END ===

  bindRotateHint() {
    /* V174_PIKABU_RELEASE_AUDIT_ROTATE */
    const skipBtn = document.getElementById('btn-rotate-skip');
    if (skipBtn && !skipBtn.dataset.boundV45) {
      skipBtn.dataset.boundV45 = '1';
      skipBtn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        this._rotateDismissed = true;
        this.syncRotateHint();
        this.resize();
      });
    }
    const onOrient = () => { this.syncRotateHint(); setTimeout(() => this.syncRotateHint(), 180); };
    window.addEventListener('resize', onOrient);
    window.addEventListener('orientationchange', onOrient);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', onOrient);
    this.syncRotateHint();
  },

  syncRotateHint() {
    const ov = document.getElementById('rotate-hint-overlay');
    if (!ov) return;
    const shortSide = Math.min(window.innerWidth || 0, window.innerHeight || 0);
    const isPortraitPhone = !!(
      shortSide < 600 &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse) and (orientation: portrait)').matches &&
      window.innerHeight > window.innerWidth
    );
    const show = isPortraitPhone;
    const changed = ov.classList.contains('hidden') === show;
    ov.classList.toggle('hidden', !show);
    if (!show && this._dailyChestPending) {
      this._dailyChestPending = false;
      window.BastiCore.DailyChest.open(this);
    }
    if (changed) {
      window.BastiCore.Audio.setSystemMuted(show || document.hidden || !!window.BastiCore.SDK._adPlaying || !!window.BastiCore.SDK._authOpening);
    }

    if (show) {
      if (this.state === 'playing') {
        this._rotatePausedBattle = true;
        this.state = 'paused';
        if (this.pointer) { this.pointer.active = false; this.pointer.id = null; }
        this.hideTutorialHand();
        window.BastiCore.SDK.gameplayStop();
      }
    } else if (this._rotatePausedBattle) {
      this._rotatePausedBattle = false;
      const anyModalOpen = ['screen-pause', 'screen-records', 'screen-audio', 'screen-meta', 'screen-revive', 'screen-realm', 'screen-intro', 'screen-reward-claimed', 'screen-prestige']
        .some(id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); });
      if (this.state === 'paused' && !anyModalOpen) {
        this.state = 'playing';
        this.lastTime = performance.now();
        window.BastiCore.SDK.gameplayStart();
      }
    }
  },
  // === V4.5_LANDSCAPE_GUARD_END ===

  // === V4.7_REWARD_MODAL_JS_START ===
  _rewardOnClose: null,

  bindRewardModal() {
    const btn = document.getElementById('btn-reward-ok');
    if (btn && !btn.dataset.boundV47) {
      btn.dataset.boundV47 = '1';
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        this.closeRewardClaimedModal();
      });
    }
  },

  showRewardClaimedModal(opts) {
    const o = opts || {};
    const modal = document.getElementById('screen-reward-claimed');
    if (!modal) {
      if (typeof o.onClose === 'function') o.onClose();
      return;
    }
    const T = k => window.BastiCore.I18N.t(k);
    this._rewardOnClose = typeof o.onClose === 'function' ? o.onClose : null;

    const titleEl = document.getElementById('rc-title');
    if (titleEl) titleEl.textContent = o.titleText || T(o.titleKey || 'reward_doubled_title');

    const subEl = document.getElementById('rc-sub');
    if (subEl) subEl.textContent = o.subText || T('reward_doubled_realm_sub');

    const x2El = document.getElementById('rc-x2-badge');
    if (x2El) x2El.classList.toggle('hidden', o.isDoubled === false);

    const goldVal = Math.max(0, Math.round(o.gold || 0));
    const crysVal = Math.max(0, Math.round(o.crystals || 0));
    const gPill = document.getElementById('rc-gold-pill');
    const cPill = document.getElementById('rc-crys-pill');
    const grid = document.getElementById('rc-loot-grid');

    if (gPill) gPill.classList.toggle('hidden', goldVal <= 0);
    if (cPill) cPill.classList.toggle('hidden', crysVal <= 0);
    if (goldVal > 0) {
      const gv = document.getElementById('rc-gold-val');
      if (gv) gv.textContent = '+' + this.formatNum(goldVal);
    }
    if (crysVal > 0) {
      const cv = document.getElementById('rc-crys-val');
      if (cv) cv.textContent = '+' + this.formatNum(crysVal);
    }
    if (grid) grid.classList.toggle('is-single', (goldVal > 0 ? 1 : 0) + (crysVal > 0 ? 1 : 0) <= 1);

    const btn = document.getElementById('btn-reward-ok');
    if (btn) btn.textContent = o.btnText || T(o.btnKey || 'reward_btn_ok');

    modal.classList.remove('hidden');
    if (this.state === 'gameover') this._guardDefeatPanel(modal);
    if (btn) btn.focus({ preventScroll: true });
  },

  closeRewardClaimedModal() {
    const modal = document.getElementById('screen-reward-claimed');
    if (modal) modal.classList.add('hidden');
    modal?._clearDefeatGuard?.();
    const cb = this._rewardOnClose;
    this._rewardOnClose = null;
    if (typeof cb === 'function') cb();
  },
  // === V4.7_REWARD_MODAL_JS_END ===

  // === V4.8_PRESTIGE_MODAL_JS_START ===
  _prestigeOnClose: null,

  getPrestigeRankTitle(diffTier) {
    const T = k => window.BastiCore.I18N.t(k);
    const d = Math.max(2, Math.floor(diffTier || 2));
    if (d <= 10) return T('prestige_rank_' + d);
    return T('prestige_rank_11').replace('{n}', String(d - 9));
  },

  getPrestigeMedalInfo(diffTier) {
    const T = k => window.BastiCore.I18N.t(k);
    const d = Math.max(2, Math.floor(diffTier || 2));
    const styles = [
      { key: 'prestige_medal_2',  rim: '#ffd859', core: '#e59c1a', gem: '#38bdf8', rib: '#dc2646' },
      { key: 'prestige_medal_3',  rim: '#e2e8f0', core: '#94a3b8', gem: '#60a5fa', rib: '#2563eb' },
      { key: 'prestige_medal_4',  rim: '#fda4af', core: '#e11d48', gem: '#fde047', rib: '#7f1d1d' },
      { key: 'prestige_medal_5',  rim: '#93c5fd', core: '#2563eb', gem: '#a7f3d0', rib: '#1e3a8a' },
      { key: 'prestige_medal_6',  rim: '#d8b4fe', core: '#7e22ce', gem: '#fde047', rib: '#4c1d95' },
      { key: 'prestige_medal_7',  rim: '#86efac', core: '#16a34a', gem: '#fef08a', rib: '#14532d' },
      { key: 'prestige_medal_8',  rim: '#a5f3fc', core: '#0891b2', gem: '#f472b6', rib: '#164e63' },
      { key: 'prestige_medal_9',  rim: '#fdba74', core: '#ea580c', gem: '#fef08a', rib: '#7c2d12' },
      { key: 'prestige_medal_10', rim: '#fff3a8', core: '#d97706', gem: '#f43f5e', rib: '#7f1d1d' },
      { key: 'prestige_medal_11', rim: '#f0abfc', core: '#a21caf', gem: '#fde047', rib: '#581c87' }
    ];
    const st = styles[Math.min(styles.length - 1, d - 2)];
    if (d === 2) return { name: T(st.key), svg: '<img src="assets/icons/royal_order.webp" alt="" draggable="false" style="width:100%;height:100%;object-fit:contain">' };
    const name = d >= 11 ? T(st.key).replace('{n}', String(d - 9)) : T(st.key);
    const svg = `<svg viewBox="0 0 80 80" xmlns="http://www.w3.org/2000/svg">
      <polygon points="24,48 16,74 30,66 36,76 40,54" fill="${st.rib}" stroke="#141820" stroke-width="3" stroke-linejoin="round"/>
      <polygon points="56,48 64,74 50,66 44,76 40,54" fill="${st.rib}" stroke="#141820" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="40" cy="34" r="24" fill="${st.core}" stroke="#141820" stroke-width="4"/>
      <circle cx="40" cy="34" r="19" fill="none" stroke="${st.rim}" stroke-width="3"/>
      <polygon points="40,17 44.8,27.5 56,28.8 47.6,36.5 49.8,47.5 40,42 30.2,47.5 32.4,36.5 24,28.8 35.2,27.5" fill="${st.gem}" stroke="#141820" stroke-width="2.4" stroke-linejoin="round"/>
    </svg>`;
    return { name, svg };
  },

  bindPrestigeModal() {
    const btn = document.getElementById('btn-prestige-go');
    if (btn && !btn.dataset.boundV48) {
      btn.dataset.boundV48 = '1';
      btn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        this.closePrestigeModal();
      });
    }
  },

  showPrestigeModal(diffTier, onClose) {
    const modal = document.getElementById('screen-prestige');
    if (!modal) {
      if (typeof onClose === 'function') onClose();
      return;
    }
    const T = k => window.BastiCore.I18N.t(k);
    const tier = Math.max(2, Math.floor(diffTier || 2));
    const rank = this.getPrestigeRankTitle(tier);
    const medal = this.getPrestigeMedalInfo(tier);
    const crysBonus = Math.round(40 * (tier - 1) * this.getMetaCrystalLuckMult());

    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (sdk) {
      sdk.crystals = (sdk.crystals || 0) + crysBonus;
      sdk.stats = sdk.stats || {};
      sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + crysBonus;
      if (tier > (sdk.stats.bestDiff || 1)) sdk.stats.bestDiff = tier;
      window.BastiCore.SDK.save();
    }

    this.state = 'prestige';
    this._prestigeOnClose = typeof onClose === 'function' ? onClose : null;
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.inert = true;
    });
    window.BastiCore.SDK.gameplayStop();
    window.BastiCore.Audio.setMusicDucked(true);
    window.BastiCore.Audio.playTierUp();
    window.BastiCore.Audio.playChestReward();

    const titleEl = document.getElementById('pr-title');
    if (titleEl) titleEl.textContent = T('prestige_title').replace('{tier}', String(tier));

    const rankEl = document.getElementById('pr-rank-name');
    if (rankEl) rankEl.textContent = rank;

    const medalArtEl = document.getElementById('pr-medal-art');
    if (medalArtEl) medalArtEl.innerHTML = medal.svg;

    const medalNameEl = document.getElementById('pr-medal-name');
    if (medalNameEl) medalNameEl.textContent = medal.name;

    const pillEl = document.getElementById('pr-tier-pill');
    if (pillEl) pillEl.textContent = '★ ' + T('difficulty_label') + ' ×' + tier + ' ★';

    const crysEl = document.getElementById('pr-crys-val');
    if (crysEl) crysEl.textContent = '+' + this.formatNum(crysBonus);

    const msgKey = tier <= 10 ? ('prestige_msg_' + tier) : 'prestige_msg_11';
    const rawMsg = T(msgKey) !== msgKey ? T(msgKey) : T('prestige_msg');
    const msgEl = document.getElementById('pr-steward-msg');
    if (msgEl) {
      msgEl.textContent = rawMsg
        .replace(/\{rank\}/g, rank)
        .replace(/\{medal\}/g, medal.name)
        .replace(/\{tier\}/g, String(tier));
    }

    const btnEl = document.getElementById('btn-prestige-go');
    if (btnEl) btnEl.textContent = T('prestige_btn').replace('{tier}', String(tier));

    modal.classList.remove('hidden');
    if (btnEl) btnEl.focus({ preventScroll: true });
  },

  closePrestigeModal() {
    const modal = document.getElementById('screen-prestige');
    if (modal) modal.classList.add('hidden');
    ['hud', 'skills-bar', 'bottom-dock'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.inert = false;
    });
    const cb = this._prestigeOnClose;
    this._prestigeOnClose = null;
    if (typeof cb === 'function') cb();
  },
  // === V4.8_PRESTIGE_MODAL_JS_END ===

  // === V5.1_RUN_AUTOSAVE_START ===
  hasSavedRun() {
    const r = window.BastiCore.SDK && window.BastiCore.SDK.data && window.BastiCore.SDK.data.activeRun;
    return !!(r && r.wave >= 1 && r.player && r.upgrades && r.player.hp > 0);
  },

  clearSavedRun() {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (!sdk || !sdk.activeRun) return;
    sdk.activeRun = null;
    window.BastiCore.SDK.save();
  },

  // Keep the save compact even at the desktop enemy cap. No live object
  // references, attack targets, projectiles or render caches cross sessions.
  _waveFields: ['waveEnemiesLeft','waveGroupsLeft','groupSize','groupsSent','waveTotal',
    'waveSlain','spawnTimer','spawnSpecialTime','stormTime','barrelTime','overdriveTimer'],
  _enemyFields: ['type','sprite','x','y','radius','hitOffsetY','speed','hp','maxHp',
    'damage','gold','crystal','armor','range','isElite','weight','companion','flying',
    'spawnAnim','wobble','attackCd','slowTimer','freezeTimer','burnTimer','burnDps',
    'siegeHits','keepHits','bossTier','enraged','escortSpawned','_bossAge','_bossEngaged',
    'throwCd','lastBossMove','duration','elapsed','siegeX','siegeY','siegeDist','wheelAngle'],

  _saveWave() {
    if (!['playing','paused','cards'].includes(this.state) || this.pendingDraft ||
        this.lastWorldStep !== Math.floor((this.wave - 1) / 10)) return null;
    const battle = { v: 1, wave: this.wave, queue: [...(this.specialQueue || [])],
      enemies: this.enemies.filter(e => e.hp > 0).map(e => this._enemyFields.map(k => e[k])),
      gold: 0, crystal: 0 };
    for (const key of this._waveFields) battle[key] = this[key];
    for (const item of this.pickups) battle[item.kind] += item.val;
    return battle;
  },

  _validWave(b, wave) {
    return b?.v === 1 && b.wave === wave && Array.isArray(b.enemies) && b.enemies.length <= 240 &&
      this._waveFields.every(k => Number.isFinite(b[k])) &&
      (!b.waveEnemiesLeft || b.waveGroupsLeft > 0) &&
      Array.isArray(b.queue) && b.queue.every(id => this.REALM_MOBS[id]) &&
      b.enemies.every(row => Array.isArray(row) && row.length === this._enemyFields.length &&
        (this.REALM_MOBS[row[0]] || ['boss','brute','necro','raider','skeleton'].includes(row[0])) &&
        row.slice(2,12).every(Number.isFinite) && row[7] > 0 && row[7] <= row[8]);
  },

  _restoreWave(b) {
    for (const key of this._waveFields) this[key] = b[key];
    this.specialQueue = b.queue.slice();
    this._bossGuide = null;
    this.enemies = b.enemies.map(row => {
      const e = { atkState:'idle', atkT:0, atkCombo:0, hitFlash:0, hitStop:0 };
      this._enemyFields.forEach((key,i) => { if (row[i] != null) e[key] = row[i]; });
      if (this.REALM_MOBS[e.type]) e.mob = this.REALM_MOBS[e.type];
      if (e.type === 'boss') {
        e.bossMeta = this.getWorldBossMeta(this.worldIdx);
        e.bossNameKey = e.bossMeta.nameKey;
        e.bossMove = 'weapon';
        e._bossGuideShown = true;
        e.walkBlend = 0;
      }
      return e;
    });
    // Loot in flight was not yet included in the wallet or lifetime stats.
    for (const kind of ['gold','crystal']) if (b[kind] > 0) this.creditLoot(kind,b[kind]);
  },

  saveActiveRun() {
    const sdk = window.BastiCore.SDK && window.BastiCore.SDK.data;
    if (!sdk || !this.player || !this.upgrades) return;
    if (this.player.hp <= 0) return;
    const awaitingPrize = (this.state === 'realm_outro' || this.state === 'realm') && this.wave % 10 === 0;
    if (!awaitingPrize && this.state!=='cards' && this.state !== 'playing' && this.state !== 'paused' && this.state !== 'realm' && this.state !== 'prestige') return;

    // Wave one is resumable even before the first purchase or kill.

    const ringWallRatios = {};
    for (const r of (this.ringWalls || [])) {
      ringWallRatios[r.id] = r.maxHp > 0 ? Math.max(0, Math.min(1, r.hp / r.maxHp)) : 0;
    }

    const p = this.player;
    sdk.activeRun = {
      ver: 1,
      battle: this._saveWave(),
      pendingFinale: sdk.activeRun?.wave === this.wave && !!sdk.activeRun.pendingFinale,
      // The artifact is already in inventory. Only the realm payout is pending.
      realmPrize: awaitingPrize ? {
        rank: this.trophy?.rank, prevRank: this.trophy?.prevRank,
        maxed: !!this.trophy?.maxed, bonusCrystals: this.trophy?.bonusCrystals
      } : null,
      runCards:{...this.runCards},offer:this.offer,lastChoice:this.lastChoice,pendingDraft:!!this.pendingDraft,
      thieves:this.thieves,nextThief:this.nextThief,waveEvent:this.waveEvent,bloodKills:this.bloodKills,goldDust:this.goldDust,
      ts: Date.now(),
      wave: this.wave,
      worldIdx: this.worldIdx,
      difficultyTier: this.difficultyTier || 1,
      runGold: Math.max(0, Math.round(this.runGold || 0)),
      runCrystals: Math.max(0, Math.round(this.runCrystals || 0)),
      kills: Math.max(0, Math.round(this.kills || 0)),
      rewardKills: this.rewardKills,
      runBossKills: this._runBossKills || 0,
      gameSpeed: this.gameSpeed === 2 ? 2 : 1,
      reviveUsed: !!this._reviveUsedThisRun,
      reviveProtection: Math.max(0, p.invulnTimer || 0),
      bossWallAdUsed: this.ringWalls.some(r => r.emergency),
      runBestWaveStart: this._runBestWaveStart || (sdk.bestWave || 1),
      runRecordNotified: !!this._runRecordNotified,
      runPrevRank: this._runPrevRank || 18,
      player: {
        hp: p.hp,
        maxHp: p.maxHp,
        regen: p.regen,
        shield: p.shield,
        maxShield: p.maxShield,
        thorns: p.thorns,
        damage: p.damage,
        fireRate: p.fireRate,
        critChance: p.critChance,
        critMult: p.critMult,
        multishot: p.multishot,
        citadelTier: p.citadelTier || 1,
        citadelColorTier: p.citadelColorTier || 0,
        armorTier: p.armorTier || 0,
        coreTier: p.coreTier || 1,
        coreColorTier: p.coreColorTier || 0
      },
      upgrades: Object.assign({}, this.upgrades),
      turrets: (this.turrets || []).map(t => ({
        slotIdx: t.slotIdx,
        type: t.type || null,
        level: t.level || 0,
        tier: t.tier || 1,
        colorTier: t.colorTier || 0
      })),
      emergencyWall: this.ringWalls.find(r => r.emergency)?.id || null,
      borrowedMoat: this.borrowedMoat,
      ringWallRatios,
      builtWalls:this.ringWalls.map(r=>({id:r.id,maxHp:r.maxHp})),
      allies:window.BastiCore.Allies.save(this),
      metaSnap: {
        ...this.guardMeta,
        baseDmg: this.getMetaLevel('baseDmg'),
        baseHp: this.getMetaLevel('baseHp'),
        skillMastery: this.getMetaLevel('skillMastery')
      },
      skillsCd: {
        meteor: Math.max(0, +(this.skills.meteor.cd || 0).toFixed(2)),
        frost: Math.max(0, +(this.skills.frost.cd || 0).toFixed(2)),
        overdrive: Math.max(0, +(this.skills.overdrive.cd || 0).toFixed(2))
      }
    };
    window.BastiCore.SDK.save();
  },

  syncPlayButtons() {
    const T = k => window.BastiCore.I18N.t(k);
    const saved = this.hasSavedRun() ? window.BastiCore.SDK.data.activeRun : null;
    const playBtn = document.getElementById('btn-play');
    const playTxt = document.getElementById('btn-play-txt');
    const playSub = document.getElementById('btn-play-sub');
    const metaPlayBtn = document.getElementById('btn-meta-play');
    const metaPlayTxt = document.getElementById('btn-meta-play-txt');
    const metaPlaySub = document.getElementById('btn-meta-play-sub');

    if (saved) {
      const ws = Math.floor((Math.max(1, saved.wave) - 1) / 10);
      const wNum = (ws % this.WORLDS.length) + 1;
      const dTier = Math.floor(ws / this.WORLDS.length) + 1;
      const pillText = `${T('world_short')} ${wNum}${dTier >= 2 ? ' ×' + dTier : ''} • ${T('wave')} ${this.displayWave(saved.wave)}`;
      if (playBtn) playBtn.classList.add('is-resume');
      if (playTxt) playTxt.textContent = T('continue_battle');
      if (playSub) { playSub.textContent = pillText; playSub.classList.remove('hidden'); }
      if (metaPlayBtn) metaPlayBtn.classList.add('is-resume');
      if (metaPlayTxt) metaPlayTxt.textContent = T('continue_battle');
      if (metaPlaySub) { metaPlaySub.textContent = pillText; metaPlaySub.classList.remove('hidden'); }
    } else {
      const menuT = this.getDefaultStartTarget('menu');
      const metaT = this.getDefaultStartTarget('meta');
      if (menuT.diff > 1 || menuT.world > 1) {
        const cpWave = this.getWaveForWorldDiff(menuT.world, menuT.diff);
        const cpPill = `${menuT.diff >= 2 ? '×' + menuT.diff + ' • ' : ''}${T('world_short')} ${menuT.world} • ${T('wave')} ${this.displayWave(cpWave)}`;
        if (playBtn) playBtn.classList.add('is-resume');
        if (playTxt) playTxt.textContent = T('play');
        if (playSub) { playSub.textContent = cpPill; playSub.classList.remove('hidden'); }
        } else {
        if (playBtn) playBtn.classList.remove('is-resume');
        if (playTxt) playTxt.textContent = T('play');
        if (playSub) playSub.classList.add('hidden');
      }
      if (metaT.diff > 1 || metaT.world > 1) {
        const mWave = this.getWaveForWorldDiff(metaT.world, metaT.diff);
        const mPill = `${metaT.diff >= 2 ? '×' + metaT.diff + ' • ' : ''}${T('world_short')} ${metaT.world} • ${T('wave')} ${this.displayWave(mWave)}`;
        if (metaPlayBtn) metaPlayBtn.classList.add('is-resume');
        if (metaPlayTxt) metaPlayTxt.textContent = T('play');
        if (metaPlaySub) { metaPlaySub.textContent = mPill; metaPlaySub.classList.remove('hidden'); }
      } else {
        if (metaPlayBtn) metaPlayBtn.classList.remove('is-resume');
        if (metaPlayTxt) metaPlayTxt.textContent = T('play');
        if (metaPlaySub) metaPlaySub.classList.add('hidden');
      }
    }
  },

  resumeSavedRun() {
    if(!window.BastiCore.Assets.ready){
      this._pendingLaunch='resumeSavedRun';
      return;
    }
    if (this._adBusy || this.state === 'realm' || this.state === 'realm_outro' || this.state === 'prestige') return;
    if (!this.hasSavedRun()) {
      this.startRun();
      return;
    }
    const saved = window.BastiCore.SDK.data.activeRun;
    window.BastiCore.V7.reset(this,saved);this.pendingDraft=!!saved.pendingDraft;
    this.tryLockLandscape();
    this.hideAllOverlays();
    window.BastiCore.Steward.reset();

    this._lastHistoryEntry = null;
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('bottom-dock').classList.remove('hidden');
    document.getElementById('skills-bar').classList.remove('hidden');
    const _devShow = document.getElementById('dev-test-panel');
    if (_devShow) {
      const _devOn = this.isDevModeEnabled();
      _devShow.classList.toggle('hidden', !_devOn);
      if (_devOn) { this.bindDevTestPanel(); this.updateDevPanelUI(); }
    }
    document.getElementById('boss-bar-wrap').classList.add('hidden');
    document.getElementById('btn-bonus').classList.add('hidden');
    const dp = document.getElementById('diff-plate');
    if (dp) { dp.classList.add('hidden'); dp.style.display = 'none'; }

    this.gameSpeed = saved.gameSpeed === 2 ? 2 : 1;
    document.getElementById('speed-label').textContent = this.gameSpeed + 'x';
    document.getElementById('btn-speed').classList.toggle('fast', this.gameSpeed === 2);

    this._finishMetaWallsTutIfUsed();
    this.hideSkillTooltip();
    this.clearFocusTarget(false);
    this._pendingBonusGold = 0;
    this._runBossKills = saved.runBossKills || 0;
    this._reviveUsedThisRun = !!saved.reviveUsed;
    this._lastDefeatByBossIncomplete = false;
    this._lastDefeatTurretCount = 0;
    this._metaNudgedThisGameOver = false;
    this._inNudgeMetaVisit = false;
    this._doubleUsedThisRun = false;
    this._lastRunEarnedCrystals = 0;
    this._adBusy = false;
    this._runBestWaveStart = saved.runBestWaveStart || (window.BastiCore.SDK.data.bestWave || 1);
    this._runRecordNotified = !!saved.runRecordNotified;
    this._runPrevRank = saved.runPrevRank || this.getPlayerRankInfo().rank;
    this.clearWallAid();
    this.hideWorldStageBanner();

    const sp = saved.player || {};
    const p = {
      hp: Number(sp.hp) || 160,
      maxHp: Number(sp.maxHp) || 160,
      displayHp: Number(sp.hp) || 160,
      regen: Number(sp.regen) || 0.4,
      shield: Number(sp.shield) || 0,
      maxShield: Number(sp.maxShield) || 0,
      thorns: Number(sp.thorns) || 0,
      damage: Number(sp.damage) || 14,
      fireRate: Number(sp.fireRate) || 1.65,
      critChance: Number(sp.critChance) || 0.05,
      critMult: Number(sp.critMult) || 1.6,
      multishot: Number(sp.multishot) || 1,
      angle: -Math.PI / 2,
      recoil: 0,
      muzzleFlash: 0,
      fireCooldown: 0,
      hitFlash: 0,
      citadelTier: sp.citadelTier || 1,
      citadelColorTier: sp.citadelColorTier || 0,
      armorTier: sp.armorTier || 0,
      coreTier: sp.coreTier || 1,
      coreColorTier: sp.coreColorTier || 0,
      citadelPop: 0,
      corePop: 0,
      invulnTimer: saved.reviveUsed ? Math.max(0, Math.min(this.REVIVE_SECONDS, Number(saved.reviveProtection) || 0)) : 0
    };

    // Если игрок купил постоянные таланты в Усилениях пока был в меню — честно применяем прибавку!
    const snap = saved.metaSnap || {};
    const oldDmgLvl = snap.baseDmg || 0;
    if (this.getMetaLevel('baseDmg') > oldDmgLvl) {
      const oldM = 1 + Math.min(8, oldDmgLvl) * 0.10 + Math.max(0, oldDmgLvl - 8) * 0.05;
      const newM = this.getMetaDamageMult();
      p.damage = Math.max(p.damage, Math.round(p.damage * (newM / Math.max(0.1, oldM))));
    }
    const oldHpLvl = snap.baseHp || 0;
    if (this.getMetaLevel('baseHp') > oldHpLvl) {
      const oldBaseHp = Math.round(160 * (1 + Math.min(8, oldHpLvl) * 0.12 + Math.max(0, oldHpLvl - 8) * 0.06));
      const hpDiff = Math.max(0, this.getMetaBaseHp() - oldBaseHp);
      p.maxHp += hpDiff;
      p.hp = Math.min(p.maxHp, p.hp + hpDiff);
      const oldReg = +(0.4 + Math.min(8, oldHpLvl) * 0.3 + Math.max(0, oldHpLvl - 8) * 0.2).toFixed(1);
      p.regen = +(p.regen + Math.max(0, this.getMetaBaseRegen() - oldReg)).toFixed(1);
    }
    p.hp = Math.max(Math.min(p.maxHp, Math.ceil(p.maxHp * 0.15)), Math.min(p.maxHp, p.hp));
    p.displayHp = p.hp;
    this.player = p;

    this.upgrades = Object.assign({
      dmg: 1, rate: 1, crit: 1, multi: 1,
      hp: 1, regen: 1, shield: 0, thorns: 0,
      ballista: 0, frost: 0, tesla: 0, mortar: 0
    }, saved.upgrades || {});

    if(!this._syncCitadelTier(saved.wave))this.syncTurretPositions(1);
    const savedTurrets = Array.isArray(saved.turrets) ? saved.turrets : [];
    this.turrets = this.TURRET_SLOTS.map((slot, idx) => {
      const st = savedTurrets[idx] || {};
      return {
        slotIdx: idx,
        x: slot.ox,
        y: slot.oy,
        type: st.type || null,
        level: st.level || 0,
        tier: st.tier || 1,
        colorTier: st.colorTier || 0,
        angle: slot.angle,
        cd: 0,
        recoil: 0,
        pop: 0
      };
    });

    this.enemies = [];
    this.deathAnims = [];
    this.bossDeathFx = [];
    this.victoryFx = null;
    this._realmOutroTimer = 0;
    this.bonePieces = [];
    this.bullets = [];
    this.enemySlashes = [];
    this.bossGroundFx = [];
    this.enemyProjectiles = [];
    this.lightnings = [];
    this.shockwaves = [];
    this.pickups = [];
    this.particles = [];
    this.floatTexts = [];
    this.pendingTurretBuild = null;
    document.getElementById('placement-banner').classList.add('hidden');

    const _skCdM = this.getMetaSkillCdMult();
    const scd = saved.skillsCd || {};
    this.skills.meteor.maxCd = Math.max(6, +(14 * _skCdM).toFixed(1));
    this.skills.frost.maxCd = Math.max(7, +(16 * _skCdM).toFixed(1));
    this.skills.overdrive.maxCd = Math.max(8, +(18 * _skCdM).toFixed(1));
    this.skills.meteor.cd = Math.min(this.skills.meteor.maxCd, Math.max(0, Number(scd.meteor) || 0));
    this.skills.frost.cd = Math.min(this.skills.frost.maxCd, Math.max(0, Number(scd.frost) || 0));
    this.skills.overdrive.cd = Math.min(this.skills.overdrive.maxCd, Math.max(0, Number(scd.overdrive) || 0));
    this.overdriveTimer = 0;
    this.bonusTimer = 24;
    this._wallAidLastId = null;
    this._wallAidCycleIdx = 0;
    this.wallAidTimer = 18;
    this.resetTutorialRunState();

    const targetWave = this.campaignWave(this.displayWave(Math.max(1, Math.floor(saved.wave || 1))));
    const worldStep = Math.floor((targetWave - 1) / 10);
    const targetWorld = worldStep % this.WORLDS.length;
    const targetDiff = Math.floor(worldStep / this.WORLDS.length) + 1;

    this.wave = targetWave;
    this.difficultyTier = targetDiff;
    this.lastWorldStep = -1;
    this._lastHudWorldIdx = -1;
    this._lastHudDiff = -1;
    this._dockSignature = '';
    this._earlyProgress = true;
    this.runGold = Math.max(0, Math.round(saved.runGold || 0));
    window.BastiCore.DailyChest.creditGold(this);
    this.runCrystals = Math.max(0, Math.round(saved.runCrystals || 0));
    this.kills = Math.max(0, Math.round(saved.kills || 0));
    this.rewardKills = Math.min(this.kills, Math.max(0, Math.round(saved.rewardKills ?? this.kills)));

    this.setupWorldVisuals(targetWorld);
    this.initRingWallsForRun();
    const wr = saved.ringWallRatios || {};
    const order = ['wallWood', 'wallStone', 'wallIron'];
    // Restore only walls present at save time, including those built by the crew.
    if(Array.isArray(saved.builtWalls)){
      this.ringWalls=this.ringWalls.filter(r=>saved.builtWalls.some(b=>b.id===r.id));
      for(const b of saved.builtWalls){
        if(!order.includes(b.id)||wr[b.id]===undefined)continue;
        let ring=this.ringWalls.find(r=>r.id===b.id);
        if(!ring){ring=this._makeRingSpecObj(b.id);this.ringWalls.push(ring);}
        if(b.maxHp>0)ring.maxHp=b.maxHp;
      }
      this.ringWalls.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
    }
    if (saved.borrowedMoat && !this.moatLevel) {
      this.borrowedMoat = true;
      this.moatLevel = this.getMetaLevel('moat') || 1;
      if (wr.wallWood !== undefined && !this.ringWalls.some(r=>r.id==='wallWood')) {
        this.ringWalls.unshift(this._makeRingSpecObj('wallWood'));
      }
    }
    const emergency = saved.emergencyWall;
    if (saved.bossWallAdUsed && order.includes(emergency) && wr[emergency] !== undefined) {
      const spec = this._makeRingSpecObj(emergency);
      let wall = this.ringWalls.find(r => r.id === emergency);
      if (!wall) {
        wall = spec;
        this.ringWalls.push(wall);
        this.ringWalls.sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id));
      }
      wall.maxHp = Math.max(wall.maxHp, Math.round(spec.maxHp * 1.35));
      wall.emergency = true;
    }
    for (const r of (this.ringWalls || [])) {
      if (wr[r.id] !== undefined) {
        r.hp = Math.round(r.maxHp * Math.max(0, Math.min(1, Number(wr[r.id]))));
      }
    }

    this.state = 'playing';
    window.BastiCore.Allies.reset(this,saved);
    if (saved.realmPrize && targetWave % 10 === 0) {
      const prize = saved.realmPrize;
      this.lastWorldStep = worldStep;
      this.trophy = Number.isInteger(prize.rank) ? {
        ...prize, a: window.BastiCore.RelicData.artifacts[targetWorld]
      } : null;
      this.waveEnemiesLeft = this.waveSlain = 0;
      this.waveTotal = 1;
      this.setActiveTab(this.activeTab || 'attack');
      this.resize();
      window.BastiCore.Steward.clearRealm();
      this.saveActiveRun();
      return;
    }
    if (saved.pendingFinale && targetWorld === 0 && targetDiff > 1 && targetWave % 10 === 1) {
      const adviser = window.BastiCore.Steward;
      adviser.finishCampaign(targetDiff, () => adviser.showRealmStory(0, () => {
        this.state = 'playing';
        this.startWave(targetWave, true);
        this.setActiveTab(this.activeTab || 'attack');
        this.updateHUD();
        this.updateSkillsUI();
        this.resize();
        this.saveActiveRun();
        this.lastTime = performance.now();
        if (this.state === 'playing') window.BastiCore.SDK.gameplayStart();
      }));
      return;
    }
    const battle = this._validWave(saved.battle, targetWave) ? saved.battle : null;
    this.startWave(targetWave, true, battle);
    this.setActiveTab(this.activeTab || 'attack');
    this.updateHUD();
    this.updateSkillsUI();
    this.refreshRecordsBadges();
    this.resize();
    this.saveActiveRun();
    this.lastTime = performance.now();
    if(this.state==='cards')return;
    window.BastiCore.SDK.gameplayStart();

    const T = k => window.BastiCore.I18N.t(k);
    this.showToast(
      T('resume_toast_title'),
      `${T('world_short')} ${targetWorld + 1}${targetDiff >= 2 ? ' ×' + targetDiff : ''} • ${T('wave')} ${this.displayWave(targetWave)}`,
      'info'
    );
  },
  // === V5.1_RUN_AUTOSAVE_END ===

  bindUI() {
    window.addEventListener('pointerdown', () => {
      if (!document.hidden && !window.BastiCore.SDK._adPlaying && !window.BastiCore.SDK._authOpening && window.BastiCore.Audio.systemMuted) window.BastiCore.Audio.setSystemMuted(false);
    }, true);
    /* V174_PIKABU_RELEASE_AUDIT_AUDIO_UNLOCK */
    const ensureAudioUnlocked = () => {
      const au = window.BastiCore.Audio;
      if (!au || document.hidden || window.BastiCore.SDK?._adPlaying || window.BastiCore.SDK?._authOpening) return;
      const needCtx = !au.ctx || au.ctx.state !== 'running';
      const needMus = !au.musicMuted && !au.systemMuted && !au._musicPaused && au._musicDesiredId && (!au._musicActiveEl || au._musicActiveEl.paused);
      if (needCtx || needMus || !au._musicUnlocked) au.unlock();
    };
    window.addEventListener('pointerdown', ensureAudioUnlocked, true);
    window.addEventListener('pointerup', ensureAudioUnlocked, true);
    window.addEventListener('touchend', ensureAudioUnlocked, true);
    window.addEventListener('keydown', ensureAudioUnlocked, true);

    // Use completed clicks for scrollable menus and map nodes. Instant
    // controls already give feedback on press, before the pointer lifts.
    const instantButtons = new WeakSet();
    document.addEventListener('click', e => {
      const btn = e.target.closest?.('button, [role="button"]');
      if (!btn || btn.matches(':disabled, [aria-disabled="true"], .buy-btn, #btn-audio-sfx-ico, #btn-story-next') ||
          instantButtons.has(btn) || window.BastiCore.SDK._adPlaying) return;
      const audio = window.BastiCore.Audio;
      if (!audio.ctx || audio.ctx.state !== 'running') audio.unlock();
      audio.playClick();
      audio._clickEvent = e;
      setTimeout(() => { if (audio._clickEvent === e) audio._clickEvent = null; }, 0);
    }, true);

    const act = fn => () => {
      window.BastiCore.Audio.unlock();
      window.BastiCore.Audio.playClick();
      fn();
    };

    // Keyboard and assistive activation have no preceding pointer press.
    const bindPress = (el, fn) => {
      el.addEventListener('pointerdown', fn);
      el.addEventListener('click', e => { if (e.detail === 0) fn(e); });
    };
    const bindInstant = (el, fn) => {
      if (!el) return;
      instantButtons.add(el);
      bindPress(el, e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        fn();
      });
    };

    window.BastiCore.Steward.bind(act);
    document.getElementById('btn-play').addEventListener('click', act(() => this.launchFromPlayBtn('menu')));
    document.getElementById('btn-restart').addEventListener('click', act(() => {
      if (this._adBusy) return;
      const runFresh = () => { this.clearSavedRun(); this.startRun(); };
      if (window.BastiCore.SDK && typeof window.BastiCore.SDK.canShowFullscreen === 'function' && window.BastiCore.SDK.canShowFullscreen()) {
        this._adBusy = true;
        window.BastiCore.SDK.showFullscreen('gameover_restart').then(() => { this._adBusy = false; runFresh(); }).catch(() => { this._adBusy = false; runFresh(); });
      } else {
        runFresh();
      }
    }));
    document.getElementById('btn-pause').addEventListener('click', act(() => this.togglePause()));
    document.getElementById('btn-resume').addEventListener('click', act(() => this.togglePause(false)));
    document.getElementById('btn-quit').addEventListener('click', act(() => this.goToMenu()));
    document.getElementById('btn-go-menu').addEventListener('click', act(() => {
      if (this._adBusy) return;
      if (window.BastiCore.SDK && typeof window.BastiCore.SDK.canShowFullscreen === 'function' && window.BastiCore.SDK.canShowFullscreen()) {
        this._adBusy = true;
        window.BastiCore.SDK.showFullscreen('gameover_menu').then(() => { this._adBusy = false; this.goToMenu(); }).catch(() => { this._adBusy = false; this.goToMenu(); });
      } else {
        this.goToMenu();
      }
    }));

    const bmm = document.getElementById('btn-menu-meta');
    if (bmm) bmm.addEventListener('click', act(() => this.openMetaShop('screen-menu')));
    const bMenuMap = document.getElementById('btn-menu-map');
    if (bMenuMap) bMenuMap.addEventListener('click', act(() => window.BastiCore.WorldMap?.open('screen-menu')));
    const bPauseMap = document.getElementById('btn-pause-map');
    if (bPauseMap) bPauseMap.addEventListener('click', act(() => window.BastiCore.WorldMap?.open('screen-pause')));
    const bGoMap = document.getElementById('btn-go-map');
    if (bGoMap) bGoMap.addEventListener('click', act(() => window.BastiCore.WorldMap?.open('screen-gameover')));
    const bGoCp = document.getElementById('btn-go-checkpoint');
    if (bGoCp) bGoCp.addEventListener('click', act(() => {
      if (this._adBusy) return;
      const d = Math.max(1, Number(this._lastDefeatDiff) || (this.difficultyTier || 1));
      const cp = (Number.isInteger(this._lastDefeatCp) && this._lastDefeatCp >= 1) ? this._lastDefeatCp : this.getCheckpointForWorld((this.worldIdx || 0) + 1);
      const go = () => this.startFromCheckpoint(cp, d);
      if (window.BastiCore.SDK && typeof window.BastiCore.SDK.canShowFullscreen === 'function' && window.BastiCore.SDK.canShowFullscreen()) {
        this._adBusy = true;
        window.BastiCore.SDK.showFullscreen('gameover_checkpoint').then(() => { this._adBusy = false; go(); }).catch(() => { this._adBusy = false; go(); });
      } else {
        go();
      }
    }));
    const bgm = document.getElementById('btn-go-meta');
    if (bgm) bgm.addEventListener('click', act(() => this.openMetaShop('screen-gameover')));
    const bmc = document.getElementById('btn-meta-close');
    if (bmc) bmc.addEventListener('click', act(() => this.closeMetaShop()));
    const bmp = document.getElementById('btn-meta-play');
    if (bmp) bmp.addEventListener('click', act(() => this.launchFromPlayBtn('meta')));

    const bHudRec = document.getElementById('btn-hud-records');
    if (bHudRec) bHudRec.addEventListener('click', act(() => this.openRecordsModal('battle')));
    const bMenuRec = document.getElementById('btn-menu-records');
    if (bMenuRec) bMenuRec.addEventListener('click', act(() => this.openRecordsModal('screen-menu')));
    const bPauseRec = document.getElementById('btn-pause-records');
    if (bPauseRec) bPauseRec.addEventListener('click', act(() => this.openRecordsModal('screen-pause')));
    const bRecClose = document.getElementById('btn-records-close');
    if (bRecClose) bRecClose.addEventListener('click', act(() => this.closeRecordsModal()));

    const bMenuReset = document.getElementById('btn-menu-reset');
    if (bMenuReset) bMenuReset.addEventListener('click', act(() => this.openResetConfirm('screen-menu')));
    const bResetCancel = document.getElementById('btn-reset-cancel');
    if (bResetCancel) bResetCancel.addEventListener('click', act(() => this.closeResetConfirm()));
    const bResetConfirm = document.getElementById('btn-reset-confirm');
    if (bResetConfirm) bResetConfirm.addEventListener('click', act(() => this.performFullReset()));

    document.querySelectorAll('.rec-tab').forEach(btn => {
      btn.addEventListener('click', act(() => {
        this.activeRecordsTab = btn.getAttribute('data-rec-tab');
        this.renderRecordsModal();
      }));
    });

    // Одна кнопка Звука в HUD и в Главном меню -> открывает компактное окно «Звук и Музыка»
    const bHudSound = document.getElementById('btn-sound');
    if (bHudSound) bHudSound.addEventListener('click', act(() => this.openAudioModal(true)));
    const bMenuSound = document.getElementById('btn-menu-sound');
    if (bMenuSound) bMenuSound.addEventListener('click', act(() => this.openAudioModal(false)));

    const bAudClose = document.getElementById('btn-audio-close');
    if (bAudClose) bAudClose.addEventListener('click', act(() => this.closeAudioModal()));
    const bAudDone = document.getElementById('btn-audio-done');
    if (bAudDone) bAudDone.addEventListener('click', act(() => this.closeAudioModal()));
    const audOverlay = document.getElementById('screen-audio');
    if (audOverlay) {
      audOverlay.addEventListener('pointerdown', e => {
        if (e.target === audOverlay) {
          window.BastiCore.Audio.playClick();
          this.closeAudioModal();
        }
      });
    }

    const bAudSfxIco = document.getElementById('btn-audio-sfx-ico');
    if (bAudSfxIco) {
      bAudSfxIco.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        const m = window.BastiCore.Audio.toggleMute();
        window.BastiCore.SDK.data.sfxMuted = m;
        window.BastiCore.SDK.data.sfxVolume = window.BastiCore.Audio.sfxVolume;
        window.BastiCore.SDK.save();
        if (!m) window.BastiCore.Audio.playClick();
        this.syncSoundButtons();
      });
    }

    const bAudMusIco = document.getElementById('btn-audio-mus-ico');
    if (bAudMusIco) {
      bAudMusIco.addEventListener('click', act(() => {
        const m = window.BastiCore.Audio.toggleMusicMute();
        window.BastiCore.SDK.data.musicMuted = m;
        window.BastiCore.SDK.data.musicVolume = window.BastiCore.Audio.musicVolume;
        window.BastiCore.SDK.save();
        this.syncSoundButtons();
      }));
    }

    const sfxSl = document.getElementById('audio-sfx-slider');
    if (sfxSl) {
      sfxSl.addEventListener('input', () => {
        window.BastiCore.Audio.unlock();
        const v = Math.max(0, Math.min(1, Number(sfxSl.value) / 100));
        window.BastiCore.Audio.setSfxVolume(v);
        window.BastiCore.SDK.data.sfxVolume = v;
        window.BastiCore.SDK.data.sfxMuted = window.BastiCore.Audio.muted;
        window.BastiCore.SDK.save();
        this.syncSoundButtons();
      });
      sfxSl.addEventListener('change', () => {
        if (!window.BastiCore.Audio.muted) window.BastiCore.Audio.playClick();
      });
    }

    const musSl = document.getElementById('audio-music-slider');
    if (musSl) {
      musSl.addEventListener('input', () => {
        window.BastiCore.Audio.unlock();
        const v = Math.max(0, Math.min(1, Number(musSl.value) / 100));
        window.BastiCore.Audio.setMusicVolume(v);
        window.BastiCore.SDK.data.musicVolume = v;
        window.BastiCore.SDK.data.musicMuted = window.BastiCore.Audio.musicMuted;
        window.BastiCore.SDK.save();
        this.syncSoundButtons();
      });
    }

    document.getElementById('btn-speed').addEventListener('click', act(() => {
      this.setDevSpeed(this.gameSpeed === 1 ? 2 : 1);
    }));
    if (this.isDevModeEnabled()) this.bindDevTestPanel();

    bindInstant(document.getElementById('btn-bonus'), () => {
      if (this.state !== 'playing') return;
      if (!this._pendingBonusGold) return;
      const reward = this._pendingBonusGold;
      this._pendingBonusGold = 0;
      this.creditLoot('gold', reward);
      this.bonusTimer = 42;
      document.getElementById('btn-bonus').classList.add('hidden');
      this.markTutAction('claimedBonus');
      window.BastiCore.Audio.playUpgrade();
      this.addFloatText(0, -230, '+' + this.formatNum(reward) + ' G', '#ffdb58', true);
      this.checkAchievements(false);
      this.updateHUD();
      this.renderDock();
    });

    bindInstant(document.getElementById('btn-wall-aid'), () => {
      this.activateWallAid();
    });

    document.getElementById('btn-lang').addEventListener('click', act(() => {
      window.BastiCore.I18N.toggle();
      window.BastiCore.SDK.data.lang = window.BastiCore.I18N.lang;
      window.BastiCore.SDK.save();
      this.syncSoundButtons();
      if (window.BastiCore.V7?.deck) window.BastiCore.V7.deck(this);
      this.updateHUD();
      this.refreshRecordsBadges();
      this.syncPlayButtons();
      if (this.state !== 'menu') this.renderDock();
      const _metaEl = document.getElementById('screen-meta');
      if (_metaEl && !_metaEl.classList.contains('hidden')) this.renderMetaShop();
      const _recEl = document.getElementById('screen-records');
      if (_recEl && !_recEl.classList.contains('hidden')) this.renderRecordsModal();
      if (window.BastiCore.Panels?.fit) window.BastiCore.Panels.fit();
    }));

    const dockGrid = document.getElementById('dock-grid');
    if (dockGrid) {
      bindPress(dockGrid, e => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        if (!this.player || this.state !== 'playing') return;
        let btn = e.target.closest('.buy-btn');
        if (!btn && e.type === 'pointerdown') {
          // Include the raised button's lower lip and small touch misses.
          // Never cross into another card or activate its stats area.
          btn = e.target.closest('.upg-card')?.querySelector('.buy-btn');
          if (!btn) return;
          const r = btn.getBoundingClientRect();
          const pad = e.pointerType === 'touch' ? 7 : 3;
          if (!r.width || !r.height || e.clientX < r.left - pad || e.clientX > r.right + pad ||
              e.clientY < r.top - pad || e.clientY > r.bottom + Math.max(6, pad)) return;
        }
        if (!btn) return;
        e.preventDefault();
        const itemId = btn.getAttribute('data-item-id');
        if (!itemId) return;
        window.BastiCore.Audio.unlock();
        const items = this.getDockItems();
        const item = items.find(it => it.id === itemId);
        if (!item) return;
        if (this.runGold < item.cost) {
          this.showShortfall('gold', item.cost - this.runGold);
          return;
        }
        if (item.isTurret) {
          item.buy();
        } else {
          if (item.isRevive) {
            if (!item.buy()) return;
            this.runGold -= item.cost;
          } else {
            this.runGold -= item.cost;
            const _st = window.BastiCore.SDK.data && window.BastiCore.SDK.data.stats;
            if (_st) _st.totalRunUpgrades = (_st.totalRunUpgrades || 0) + 1;
            item.buy();
          }
          this._earlyProgress = true;
          if (!item.isRevive) this.markTutAction('upgraded', this.activeTab);
          if (this.activeTab === 'defense') this._onLowHpDefUpgrade(item.id);
          this.checkAchievements(false);
          this.updateHUD();
          this.renderDock();
          this.saveActiveRun();
          if (item.isRevive) {
            const t = window.BastiCore.I18N.t.bind(window.BastiCore.I18N);
            this.showToast(item.name + ' +1', t('title_gold') + ' −' + item.cost, 'info');
          }
        }
      });
    }

    document.querySelectorAll('.dock-tab').forEach(btn => {
      bindInstant(btn, () => this.setActiveTab(btn.getAttribute('data-tab')));
    });

    document.getElementById('btn-cancel-place').addEventListener('click', act(() => this.cancelPlacement()));
    document.getElementById('btn-auto-place').addEventListener('click', act(() => {
      if (!this.pendingTurretBuild) return;
      const emptyIdx = this.turrets.findIndex(t => !t.type);
      if (emptyIdx !== -1) this.confirmTurretPlacement(emptyIdx);
    }));

    ['meteor', 'frost', 'overdrive'].forEach(id => {
      bindInstant(document.getElementById('skill-' + id), () => this.castSkill(id));
    });

    // === V3.7_ADS_BIND_START ===
    const bRevAd = document.getElementById('btn-revive-ad');
    if (bRevAd) bRevAd.addEventListener('click', act(() => this.acceptReviveAd()));
    const bRevSkip = document.getElementById('btn-revive-skip');
    if (bRevSkip) bRevSkip.addEventListener('click', act(() => this.declineRevive()));
    const bGoDbl = document.getElementById('btn-go-double-ad');
    if (bGoDbl) bGoDbl.addEventListener('click', act(() => this.claimDoubleCrystalsAd()));
    // === V3.7_ADS_BIND_END ===
    this.bindSkillTooltips();
    this.bindRotateHint();
    this.bindRewardModal();
    this.bindPrestigeModal();
  
    document.querySelectorAll('.meta-tab').forEach(btn => {
      btn.addEventListener('click', act(() => {
        const nextTab = btn.getAttribute('data-meta-tab') || 'upgrades';
        if (nextTab === this.activeMetaTab) return;
        this.activeMetaTab = nextTab;
        this._tutMetaScrolledKey = null;
        this.renderMetaShop();
        const body = document.getElementById('meta-shop-body');
        if (body) body.scrollTop = 0;
        this.updateTutorialHand(0);
      }));
    });
  },

  setActiveTab(tab) {
    const changed = this.activeTab !== tab;
    if(tab==='guard' && this.pendingTurretBuild)this.cancelPlacement();
    this.activeTab = tab;
    document.querySelectorAll('.dock-tab').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    if (changed && this.state === 'playing' && window.BastiCore.Audio) {
      window.BastiCore.Audio.playUiTab();
    }
    this.renderDock();
    if (this._lowHpDefActive && tab === 'defense') this._updateLowHpDefGuide(0);
  },

  syncSoundButtons() {
    const au = window.BastiCore.Audio;
    const sfxMuted = au.muted || au.sfxVolume <= 0.005;
    const musMuted = au.musicMuted || au.musicVolume <= 0.005;
    const allMuted = sfxMuted && musMuted;
    const sfxPct = sfxMuted ? 0 : Math.round(au.sfxVolume * 100);
    const musPct = musMuted ? 0 : Math.round(au.musicVolume * 100);

    const mainSoundHtml = window.BastiCore.Icons.html(allMuted ? 'soundOff' : 'soundOn');
    ['btn-sound', 'btn-menu-sound'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = mainSoundHtml;
      el.classList.toggle('muted', allMuted);
    });

    const sfxHtml = window.BastiCore.Icons.html(sfxMuted ? 'soundOff' : 'soundOn');
    const musSvgOn = `<svg class="music-svg" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M11 20.5V7.5l11-2.5v12.5" fill="none" stroke="#141820" stroke-width="5.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M11 20.5V7.5l11-2.5v12.5" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="8.2" cy="21" r="3.6" fill="#ffd859" stroke="#141820" stroke-width="2.2"/>
      <circle cx="19.2" cy="18.2" r="3.6" fill="#ffd859" stroke="#141820" stroke-width="2.2"/>
    </svg>`;
    const musSvgOff = `<svg class="music-svg" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M11 20.5V7.5l11-2.5v12.5" fill="none" stroke="#94a3b8" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.65"/>
      <circle cx="8.2" cy="21" r="3.4" fill="#94a3b8" stroke="#141820" stroke-width="2" opacity="0.65"/>
      <circle cx="19.2" cy="18.2" r="3.4" fill="#94a3b8" stroke="#141820" stroke-width="2" opacity="0.65"/>
      <line x1="4" y1="4" x2="24" y2="24" stroke="#141820" stroke-width="5.2" stroke-linecap="round"/>
      <line x1="4" y1="4" x2="24" y2="24" stroke="#ff5c77" stroke-width="2.8" stroke-linecap="round"/>
    </svg>`;

    const sfxIcoBtn = document.getElementById('btn-audio-sfx-ico');
    if (sfxIcoBtn) {
      sfxIcoBtn.innerHTML = sfxHtml;
      sfxIcoBtn.classList.toggle('is-off', sfxMuted);
    }
    const musIcoBtn = document.getElementById('btn-audio-mus-ico');
    if (musIcoBtn) {
      musIcoBtn.innerHTML = musMuted ? musSvgOff : musSvgOn;
      musIcoBtn.classList.toggle('is-off', musMuted);
    }

    const sfxSl = document.getElementById('audio-sfx-slider');
    if (sfxSl) {
      sfxSl.value = String(sfxPct);
      sfxSl.style.setProperty('--val', sfxPct + '%');
    }
    const sfxLbl = document.getElementById('audio-sfx-pct');
    if (sfxLbl) sfxLbl.textContent = sfxPct + '%';

    const musSl = document.getElementById('audio-music-slider');
    if (musSl) {
      musSl.value = String(musPct);
      musSl.style.setProperty('--val', musPct + '%');
    }
    const musLbl = document.getElementById('audio-music-pct');
    if (musLbl) musLbl.textContent = musPct + '%';
  },

  // === V4.0_FOCUS_POINTER_START ===
  bindPointer() {
    const toWorld = e => {
      const rect = this.canvas.getBoundingClientRect();
      const wx = (e.clientX - rect.left - this.cx) / this.camScale;
      const wy = (e.clientY - rect.top - this.cy) / this.camScale;
      this.pointer.wx = wx;
      this.pointer.wy = wy;
      return { wx, wy };
    };

    this.canvas.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button === 2) {
        if (this.state === 'playing' && this.focusTarget) {
          this.clearFocusTarget(true);
          if (window.BastiCore.Audio && typeof window.BastiCore.Audio.playTargetLock === 'function') {
            window.BastiCore.Audio.playTargetLock(true);
          }
        }
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      window.BastiCore.Audio.unlock();
      const pos = toWorld(e);

      if (this.state !== 'playing') return;
      const isTouch = e.pointerType !== 'mouse';
      if (isTouch) {
        e.preventDefault();
        this.pointer.hoverActive = false;
        this._hoverEnemy = null;
      } else {
        this.pointer.hoverActive = true;
        this.pointer.hwx = pos.wx;
        this.pointer.hwy = pos.wy;
      }

      if (this.pendingTurretBuild) {
        for (let i = 0; i < this.turrets.length; i++) {
          const t = this.turrets[i];
          if (!t.type && Math.hypot(pos.wx - t.x, pos.wy - t.y) <= 56) {
            this.confirmTurretPlacement(i);
            return;
          }
        }
        return;
      }
    if(window.BastiCore.V7.tap(this,pos.wx,pos.wy))return;

      this.pointer.active = true;
      this.pointer.id = e.pointerId;
      this.pointer.isTouch = isTouch;
      this.tryAcquireFocusTarget(pos.wx, pos.wy, isTouch, false);
    });

    this.canvas.addEventListener('pointermove', e => {
      if (this.state !== 'playing') return;
      const isMouse = e.pointerType === 'mouse';

      if (isMouse) {
        const pos = toWorld(e);
        this.pointer.hoverActive = true;
        this.pointer.hwx = pos.wx;
        this.pointer.hwy = pos.wy;
        if (this.pointer.active && !this.pendingTurretBuild) {
          if (this.pointer.id === null || e.pointerId === this.pointer.id) {
            this.tryAcquireFocusTarget(pos.wx, pos.wy, false, true);
          }
        }
        return;
      }

      // Сенсор: никаких hover-эффектов, только ведение пальца при удержании
      this.pointer.hoverActive = false;
      this._hoverEnemy = null;
      if (!this.pointer.active || this.pendingTurretBuild) return;
      if (this.pointer.id !== null && e.pointerId !== this.pointer.id) return;
      e.preventDefault();
      const pos = toWorld(e);
      this.tryAcquireFocusTarget(pos.wx, pos.wy, true, true);
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.hoverActive = false;
      this._hoverEnemy = null;
      this._syncCanvasCursor();
    });

    const releasePointer = e => {
      if (e && e.pointerId !== undefined && this.pointer.id !== null && e.pointerId !== this.pointer.id) return;
      this.pointer.active = false;
      this.pointer.id = null;
    };

    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', () => {
      this.pointer.active = false;
      this.pointer.id = null;
      this.pointer.hoverActive = false;
      this._hoverEnemy = null;
      this._syncCanvasCursor();
    });
  },
  // === V4.0_FOCUS_POINTER_END ===

  bindKeys() {
    window.addEventListener('keydown', e => {
      if (window.BastiCore.SDK._adPlaying || window.BastiCore.SDK._authOpening || document.querySelector('#pkb-conflict-banner, dialog[open], #rotate-hint-overlay:not(.hidden)')) return;
      const k = e.key.toLowerCase();
      if (this.state === 'intro' && window.BastiCore.Steward && window.BastiCore.Steward.handleKey) {
        if (window.BastiCore.Steward.handleKey(k)) { e.preventDefault(); return; }
      }
      if (k === 'escape') {
        const isOpen = id => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
        const cardsEl = document.getElementById('screen-cards');
        if (cardsEl && !cardsEl.classList.contains('hidden')) {
          if (cardsEl.classList.contains('view-deck') && window.BastiCore.V7?.close) window.BastiCore.V7.close(this);
          return;
        }
        if (isOpen('screen-audio')) { this.closeAudioModal(); return; }
        if (isOpen('screen-reset-confirm')) { this.closeResetConfirm(); return; }
        if (isOpen('screen-world-map')) { window.BastiCore.WorldMap?.close(false); return; }
        if (isOpen('screen-records')) { this.closeRecordsModal(); return; }
        if (isOpen('screen-meta')) { this.closeMetaShop(); return; }
        if (isOpen('screen-pause')) {
          if (!e.repeat && !document.querySelector('#screen-pause.defeat-reading')) this.togglePause(false);
          return;
        }
        if (this.state === 'playing') {
          if (this.pendingTurretBuild) this.cancelPlacement();
          else this.togglePause(true);
        }
        return;
      }
      if (this.state !== 'playing') return;
      if (k === '1') this.setActiveTab('attack');
      else if (k === '2') this.setActiveTab('defense');
      else if (k === '3') this.setActiveTab('turrets');
      else if(k==='4') this.setActiveTab('guard');
      else if (k === 'q' || k === 'й') this.castSkill('meteor');
      else if (k === 'w' || k === 'ц') this.castSkill('frost');
      else if (k === 'e' || k === 'у') this.castSkill('overdrive');
    });
  },

  refreshMenuStats() {
    document.getElementById('menu-best').textContent = this.displayWave(window.BastiCore.SDK.data.bestWave);
    document.getElementById('menu-crystals').textContent = this.formatNum(window.BastiCore.SDK.data.crystals || 0);
    this.refreshMetaBadges();
    this.refreshRecordsBadges();
    this.syncPlayButtons();
  },

  hideAllOverlays() {
    this._rewardOnClose = null;
    this._prestigeOnClose = null;
    ['screen-menu', 'screen-pause', 'screen-gameover', 'screen-meta', 'screen-records', 'screen-world-map', 'screen-cards', 'screen-reset-confirm', 'screen-audio', 'screen-revive', 'screen-intro', 'screen-realm', 'screen-reward-claimed', 'screen-prestige'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
  },

  showWorldStageBanner(worldNum, diffTier, biomeName, wallsRestored) {
    const el = document.getElementById('world-stage-banner');
    if (!el) return;
    const T = k => window.BastiCore.I18N.t(k);
    const numEl = document.getElementById('wsb-world-num');
    const diffEl = document.getElementById('wsb-diff-pill');
    const bioEl = document.getElementById('wsb-biome');
    const noteEl = document.getElementById('wsb-note');

    if (numEl) numEl.textContent = T('world_short') + ' ' + worldNum;
    if (bioEl) {
      bioEl.textContent = biomeName;
      bioEl.insertAdjacentHTML('afterbegin', window.BastiCore.Icons.html(this.WORLDS[worldNum-1].iconKey, 'realm-mark'));
    }

    if (diffEl) {
      if (diffTier >= 2) {
        diffEl.textContent = T('difficulty_label') + ' ×' + diffTier;
        diffEl.classList.remove('hidden');
        el.classList.add('is-prestige');
      } else {
        diffEl.classList.add('hidden');
        el.classList.remove('is-prestige');
      }
    }

    if (noteEl) {
      if (wallsRestored) {
        noteEl.textContent = T('walls_restored');
        noteEl.classList.remove('hidden');
      } else {
        noteEl.classList.add('hidden');
      }
    }

    el.classList.remove('hidden', 'is-fading');
    void el.offsetWidth;
    el.classList.add('is-visible');
    this.worldBannerTimer = diffTier >= 2 ? 3.4 : 2.6;
  },

  hideWorldStageBanner() {
    this.worldBannerTimer = 0;
    const el = document.getElementById('world-stage-banner');
    if (el) el.classList.add('hidden');
    if (el) el.classList.remove('is-visible', 'is-fading');
  },

  creditLoot(kind, amount) {
    const stats = window.BastiCore.SDK.data.stats;
    if (kind === 'gold') {
      this.runGold += amount;
      stats.totalGoldEarned += amount;
    } else {
      this.runCrystals += amount;
      stats.totalCrystals += amount;
    }
  },

  collectPendingLoot() {
    for (const pickup of this.pickups) this.creditLoot(pickup.kind, pickup.val);
    this.pickups.length = 0;
  },

  goToMenu() {
    if (this._adBusy || this.state === 'realm' || this.state === 'realm_outro' || this.state === 'prestige') return;
    window.BastiCore.Steward.reset();
    // Честный зачёт собранных в бою кристаллов и автосохранение активного боя при выходе в меню!
    if (this.state === 'playing' || this.state === 'paused') {
      this.collectPendingLoot();
      const sdk = window.BastiCore.SDK.data;
      if (sdk) {
        sdk.crystals = (sdk.crystals || 0) + this.runCrystals;
        if (this.wave > (sdk.bestWave || 1)) sdk.bestWave = this.wave;
        if (sdk.stats && this.kills > (sdk.stats.bestKills || 0)) sdk.stats.bestKills = this.kills;
        window.BastiCore.SDK.submitScore(this.displayWave(sdk.bestWave), (sdk.stats && sdk.stats.bestKills) || 0);
      }
      this.runCrystals = 0;
      this.saveActiveRun();
    }
    this.state = 'menu';
    this._lastDefeatCp = null;
    this._lastDefeatDiff = 1;
    this.wave = 1;
    this.difficultyTier = 1;
    this.cancelPlacement();
    this.clearFocusTarget(false);
    this.clearWallAid();
    this._pendingBonusGold = 0;
    const _bb = document.getElementById('btn-bonus');
    if (_bb) _bb.classList.add('hidden');
    this.hideWorldStageBanner();
    const diffEl = document.getElementById('diff-plate');
    if (diffEl) { diffEl.classList.add('hidden'); diffEl.style.display = 'none'; }
    window.BastiCore.SDK.save();

    this.enemies = [];
    this.bullets = [];
    this.enemySlashes = [];
    this.bossGroundFx = [];
    this.enemyProjectiles = [];
    this.pickups = [];
    this.particles = [];
    this.deathAnims = [];
    this.bossDeathFx = [];
    this.victoryFx = null;
    this._realmOutroTimer = 0;
    this.bonePieces = [];
    this.lightnings = [];
    this.shockwaves = [];
    this.floatTexts = [];

    window.BastiCore.SDK.gameplayStop();
    this.hideAllOverlays();
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('bottom-dock').classList.add('hidden');
    document.getElementById('skills-bar').classList.add('hidden');
    const _devHide = document.getElementById('dev-test-panel');
    if (_devHide) _devHide.classList.add('hidden');
    document.getElementById('screen-menu').classList.remove('hidden');
    this.initRingWallsForRun();
    this.refreshMenuStats();
    window.BastiCore.Audio.setMusicDucked(false);
    window.BastiCore.Audio.playMusic('menu');
  },

  startRun(startWorldNum = 1, startDiffTier = 1) {
    if(!window.BastiCore.Assets.ready){
      this._pendingLaunch='startRun';
      this._pendingLaunchWorld=startWorldNum;
      this._pendingLaunchDiff=startDiffTier;
      return;
    }
    if (this._adBusy || this.state === 'realm' || this.state === 'realm_outro' || this.state === 'prestige') return;
    const maxDiff = this.getMaxUnlockedDiff();
    const reqDiff = (Number.isInteger(startDiffTier) && startDiffTier >= 1) ? Math.min(maxDiff, startDiffTier) : 1;
    const unlockedInDiff = this.getUnlockedWorldForDiff(reqDiff);
    const reqWorld = (Number.isInteger(startWorldNum) && startWorldNum >= 1 && startWorldNum <= unlockedInDiff)
      ? startWorldNum
      : 1;
    this._pendingStartWorld = reqWorld;
    this._pendingStartDiff = reqDiff;
    this.tryLockLandscape();
    this.hideAllOverlays();
    window.BastiCore.Steward.reset();
    if (!window.BastiCore.SDK.data.introSeen) return window.BastiCore.Steward.intro();
    if (!window.BastiCore.SDK.data.seenBoss1 && window.BastiCore.Steward.introBoss1) return window.BastiCore.Steward.introBoss1();
    this.clearSavedRun();
    window.BastiCore.V7.reset(this);
    this._lastHistoryEntry = null;
    document.getElementById('hud').classList.remove('hidden');
    document.getElementById('bottom-dock').classList.remove('hidden');
    document.getElementById('skills-bar').classList.remove('hidden');
    const _devShowRes = document.getElementById('dev-test-panel');
    if (_devShowRes) {
      const _devOn = this.isDevModeEnabled();
      _devShowRes.classList.toggle('hidden', !_devOn);
      if (_devOn) { this.bindDevTestPanel(); this.updateDevPanelUI(); }
    }
    document.getElementById('boss-bar-wrap').classList.add('hidden');
    document.getElementById('btn-bonus').classList.add('hidden');
    const dp = document.getElementById('diff-plate');
    if (dp) { dp.classList.add('hidden'); dp.style.display = 'none'; }

    this.gameSpeed = 1;
    document.getElementById('speed-label').textContent = '1x';
    document.getElementById('btn-speed').classList.remove('fast');

    // Полный чистый сброс параметров забега (исправляет баг рестарта мира и бонуса!)
    this.difficultyTier = 1;
    this.lastWorldStep = -1;
    this._lastHudWorldIdx = -1;
    this._lastHudDiff = -1;
    this._dockSignature = '';
    this._finishMetaWallsTutIfUsed();
    this.hideSkillTooltip();
    this.clearFocusTarget(false);
    this._pendingBonusGold = 0;
    this._runBossKills = 0;
    this._reviveUsedThisRun = false;
    this._doubleUsedThisRun = false;
    this._lastRunEarnedCrystals = 0;
    this._adBusy = false;
    this._runBestWaveStart = window.BastiCore.SDK.data.bestWave || 1;
    this._runRecordNotified = false;
    this._runPrevRank = this.getPlayerRankInfo().rank;
    this.clearWallAid();
    this.hideWorldStageBanner();

    const _baseHp = Math.round(this.getMetaBaseHp()*(1+this.buff('hp')));
    const _baseRegen = this.getMetaBaseRegen();
    const _baseDmg = Math.round(14 * this.getMetaDamageMult());
    this.player = {
      hp: _baseHp,
      maxHp: _baseHp,
      displayHp: _baseHp,
      regen: _baseRegen,
      shield: 0,
      maxShield: 0,
      thorns: 0,
      damage: _baseDmg,
      fireRate: 1.65,
      critChance: 0.05,
      critMult: 1.6,
      multishot: 1,
      angle: -Math.PI / 2,
      recoil: 0,
      muzzleFlash: 0,
      fireCooldown: 0,
      hitFlash: 0,
      citadelTier: 1,
      citadelColorTier: 0,
      armorTier: 0,
      coreTier: 1,
      coreColorTier: 0,
      citadelPop: 0,
      corePop: 0,
      invulnTimer: 0
    };

    this.upgrades = {
      dmg: 1, rate: 1, crit: 1, multi: 1,
      hp: 1, regen: 1, shield: 0, thorns: 0,
      ballista: 0, frost: 0, tesla: 0, mortar: 0
    };

    this.syncTurretPositions(1);
    this.turrets = this.TURRET_SLOTS.map((slot, idx) => ({
      slotIdx: idx,
      x: slot.ox,
      y: slot.oy,
      type: null,
      level: 0,
      tier: 1,
      colorTier: 0,
      angle: slot.angle,
      cd: 0,
      recoil: 0,
      pop: 0
    }));

    this.enemies = [];
    this.deathAnims = [];
    this.bossDeathFx = [];
    this.victoryFx = null;
    this._realmOutroTimer = 0;
    this.bonePieces = [];
    this.bullets = [];
    this.enemySlashes = [];
    this.bossGroundFx = [];
    this.enemyProjectiles = [];
    this.lightnings = [];
    this.shockwaves = [];
    this.pickups = [];
    this.particles = [];
    this.floatTexts = [];
    this.pendingTurretBuild = null;
    document.getElementById('placement-banner').classList.add('hidden');

    const _skCdM = this.getMetaSkillCdMult();
    this.skills.meteor.maxCd = Math.max(6, +(14 * _skCdM).toFixed(1));
    this.skills.frost.maxCd = Math.max(7, +(16 * _skCdM).toFixed(1));
    this.skills.overdrive.maxCd = Math.max(8, +(18 * _skCdM).toFixed(1));
    this.skills.meteor.cd = 0;
    this.skills.frost.cd = 0;
    this.skills.overdrive.cd = 0;
    this.overdriveTimer = 0;
    this.bonusTimer = 25;
    this.clearWallAid();
    this._wallAidLastId = null;
    this._wallAidCycleIdx = 0;
    this.wallAidTimer = 18;
    this.resetTutorialRunState();

    const _pendD = (Number.isInteger(this._pendingStartDiff) && this._pendingStartDiff >= 1) ? Math.min(this.getMaxUnlockedDiff(), this._pendingStartDiff) : reqDiff;
    const _pendW = (Number.isInteger(this._pendingStartWorld) && this._pendingStartWorld >= 1) ? this._pendingStartWorld : reqWorld;
    const _unlockedD = this.getUnlockedWorldForDiff(_pendD);
    const startW = (Number.isInteger(_pendW) && _pendW >= 1 && _pendW <= _unlockedD) ? _pendW : 1;
    const startDiff = _pendD;
    const startWave = this.getWaveForWorldDiff(startW, startDiff);
    this._pendingStartWorld = 1;
    this._pendingStartDiff = 1;
    this.difficultyTier = startDiff;
    this.wave = startWave;
    this.setupWorldVisuals(startW - 1);
    this._earlyProgress = false;
    this.runGold = this.getMetaStartGold();
    if (startWave > 1) this.applyCheckpointCatchup(startW, startDiff);
    window.BastiCore.DailyChest.creditGold(this);
    this.initRingWallsForRun();
    this.runCrystals = 0;
    this.kills = 0;
    this.rewardKills = 0;

    this.state = 'playing';
    window.BastiCore.Allies.reset(this);
    this.startWave(startWave);
    this.setActiveTab('attack');
    this.updateHUD();
    this.updateSkillsUI();
    this.refreshRecordsBadges();
    this.resize();
    if(this.state==='cards')return;
    window.BastiCore.SDK.gameplayStart();
  },

  startWave(num, isResume, battle = null) {
    this.wave = num;
    const worldStep = Math.floor((num - 1) / 10);
    const newWorld = worldStep % this.WORLDS.length;
    const boss = this.getWorldBossMeta(newWorld);
    const art = window.BastiCore.Assets;
    const tier = this.player.citadelTier || 1;
    const nextBoss = this.getWorldBossMeta(newWorld + 1);
    const keys = [boss.sprite, nextBoss.sprite, 'bossImpacts', 'bossSpells', 'bossGreaves', 'citadelT' + tier, 'citadelT' + (tier + 1)];
    const ready = art.prepare(keys);
    // Assemble the moving layers before the boss arrives. Spawn still handles
    // resumed games, late downloads and browsers that defer idle callbacks.
    if (this.nextCampaignWave(num) % 10 === 0 || (isResume && num % 10 === 0)) {
      ready.then(() => {
        const warm = () => {
          if (this.worldIdx !== newWorld || document.hidden) return;
          const tint = this.getEnemyTintId({type:'boss'});
          const source = tint ? art.getTintedCanvas(boss.sprite, tint) : art.sprites[boss.sprite]?.canvas;
          if (source) window.BastiCore.BossMotion.prepare(source, boss.attackStyle);
        };
        if (window.requestIdleCallback) window.requestIdleCallback(warm, {timeout: 1200});
        else setTimeout(warm, 120);
      });
    }
    const nextPortIdx = ((newWorld + 1) % this.WORLDS.length) + 1;
    const _pImg = new Image(); _pImg.decoding = 'async'; _pImg.src = 'assets/icons/boss_portrait_w' + nextPortIdx + '.webp?v=134';
    const newDiff = Math.floor(worldStep / this.WORLDS.length) + 1;
    const isFirstWave = (this.lastWorldStep === undefined || this.lastWorldStep === -1);
    const worldChanged = (this.lastWorldStep !== worldStep);

    this.lastWorldStep = worldStep;
    this.difficultyTier = newDiff;

    if (worldChanged || isResume) window.BastiCore.WorldMap.prepareJourney(nextPortIdx);
    if (worldChanged) {
      this._syncCitadelTier();
      const w = this.WORLDS[newWorld];

      if (!isFirstWave) {
        if (this.wallAidOffer?.id === 'moat') {
          this.clearWallAid();
          this.wallAidTimer = 18;
        }
        this.setupWorldVisuals(newWorld);
        // Preserve the wall roster and damage state as the world scale changes.
        for(const r of this.ringWalls){
          const spec=this._makeRingSpecObj(r.id);
          const fraction=r.hp/r.maxHp;
          r.maxHp=Math.max(r.maxHp,spec.maxHp);
          r.hp=fraction>0?Math.max(1,Math.round(r.maxHp*fraction)):0;
          r.thorns=Math.max(r.thorns||0,spec.thorns||0);
        }
        window.BastiCore.Audio.playWorldChange();
        if (newDiff > 1 && newWorld === 0) {
          window.BastiCore.Audio.playTierUp();
        }
        const waveCol = newDiff >= 2 ? '#ff5c77' : '#ffd859';
        this.waveFx(0, 0, 24, this.RANGE_RADIUS + 80, waveCol, 0.72, 0.72);
      }

      window.BastiCore.Audio.setMusicDucked(false);
      if (num % 10 !== 0) window.BastiCore.Audio.playMusic('world_' + (newWorld + 1));
      this.bannerTimer = 0;
      this.showWorldStageBanner(newWorld + 1, newDiff, window.BastiCore.I18N.t(w.nameKey), false);
      window.BastiCore.Steward.arrival(newWorld, num);
    }

    if (!worldChanged) {
      if (!isResume) this.repairRingWallsOnWave();
      if (!isResume && window.BastiCore.Allies && window.BastiCore.Allies.healBetweenWaves) {
        window.BastiCore.Allies.healBetweenWaves(this);
      }
    }
    this.waveGroupsLeft = this.getWaveGroupCount(num);
    this.waveEnemiesLeft = this.getWavePopulation(num);
    this.groupSize = this.waveEnemiesLeft / this.waveGroupsLeft;
    this.groupsSent = 0;
    this.waveTotal = this.waveEnemiesLeft + (num % 10 === 0 ? 1 : 0);
    this.waveSlain = 0;
    this.spawnTimer = newDiff >= 2 ? 0.20 : 0.35;

    if (!battle && this.player.maxShield > 0 && !(isResume && this._reviveUsedThisRun)) this.player.shield = this.player.maxShield;

    if (num % 10 === 0 && (!battle || battle.enemies.some(row => row[0] === 'boss'))) {
      const bm = this.getWorldBossMeta(this.worldIdx);
      this.bannerText = window.BastiCore.I18N.t('boss_incoming');
      this.bannerSub = window.BastiCore.I18N.t(bm.nameKey) + (newDiff >= 2 ? ' ×' + newDiff : '');
      this.bannerTimer = 2.4;
      if (!battle) this.spawnEnemy('boss', false);
      window.BastiCore.Audio.playMusic('boss');

    } else if (num > 1 && !worldChanged) {
      window.BastiCore.Audio.playWaveStart();
    }

    const sdk = window.BastiCore.SDK.data;
    const T = k => window.BastiCore.I18N.t(k);
    const prevBestWave = sdk.bestWave || 1;
    const prevUnlocked = sdk.unlockedWorld || 1;
    const curWorldNum = newDiff >= 2 ? this.WORLDS.length : (newWorld + 1);
    const worldNumNow = newWorld + 1;
    let cpToastShown = false;
    if (curWorldNum > prevUnlocked) {
      sdk.unlockedWorld = Math.min(this.WORLDS.length, curWorldNum);
      if (newDiff === 1 && sdk.unlockedWorld > 1 && !isResume) {
        cpToastShown = true;
        this.showToast(
          T('map_cp_unlocked_title').replace('{w}', String(sdk.unlockedWorld)),
          T('map_cp_unlocked_sub')
            .replace('{diff}', '')
            .replace('{w}', String(sdk.unlockedWorld))
            .replace('{wv}', String((sdk.unlockedWorld - 1) * 5 + 1)),
          'ach'
        );
      }
      window.BastiCore.SDK.save();
    }
    if (!cpToastShown && !isResume && newDiff >= 2 && num > prevBestWave && ((num - 1) % 10 === 0)) {
      this.showToast(
        T('map_cp_unlocked_title').replace('{w}', String(worldNumNow)),
        T('map_cp_unlocked_sub')
          .replace('{diff}', `×${newDiff} • `)
          .replace('{w}', String(worldNumNow))
          .replace('{wv}', String(this.displayWave(num))),
        'ach'
      );
    }
    if (num > prevBestWave) {
      sdk.bestWave = num;
      if (newDiff > sdk.stats.bestDiff || (newDiff === sdk.stats.bestDiff && (newWorld + 1) > sdk.stats.bestWorld)) {
        sdk.stats.bestDiff = newDiff;
        sdk.stats.bestWorld = newWorld + 1;
      }
      window.BastiCore.SDK.save();
      if (!this._runRecordNotified && num > Math.max(2, this._runBestWaveStart || 1)) {
        this._runRecordNotified = true;
        this.showToast(T('new_rec_title'), T('wave') + ' ' + this.displayWave(num), 'rank');
      }
    }

    this._runPrevRank = this.getLeagueStatus().rank;

    this.specialSent=false;window.BastiCore.V7.start(this,isResume);
    if (battle) this._restoreWave(battle);
    if (window.BastiCore.SDK?.pkb && (num === 1 || num % 5 === 0 || !window.BastiCore.SDK._pkbRewardedCanShow)) window.BastiCore.SDK.refreshAdAvailability?.();
    this.checkLeagueRewards(!!isResume);
    this.checkAchievements(false);
    this.updateHUD();
    if (typeof this.updateDevPanelUI === 'function') this.updateDevPanelUI();
    if (!isResume && (this.state === 'playing' || this.state === 'cards')) this.saveActiveRun();
  },

  triggerUpgradeEffect(x, y, color, isEvolution, silentSfx) {
    this.addParticles(x, y, color, isEvolution ? 26 : 12, isEvolution ? 190 : 120);
    this.waveFx(x, y, 10, isEvolution ? 95 : 58, color, isEvolution ? 0.5 : 0.3, isEvolution ? 0.5 : 0.3);
    if (silentSfx) return;
    if (isEvolution) {
      window.BastiCore.Audio.playTierUp(true);
      this.addFloatText(x, y - 55, window.BastiCore.I18N.t('tier_up'), '#ffdb58', true);
    } else {
      window.BastiCore.Audio.playUpgrade(true);
    }
  },

  // [minimum campaign world, purchased ranks]. Leave room for non-citadel spending.
  CITADEL_UNLOCKS: [
    [5,38], [6,45], [8,55], [9,61], [11,69],
    [12,74], [14,82], [15,86], [17,94], [18,98],
    [20,104], [21,108], [23,114], [24,117], [25,120]
  ],

  _syncCitadelTier(wave=this.wave) {
    const u=this.upgrades,p=this.player;
    // Keep existing HP unlocks. Count purchased levels only, excluding starting ranks.
    const score=u.hp-1+u.shield+u.thorns+(u.dmg-1)+(u.rate-1);
    let tier=score>=30?5:score>=17?4:u.hp>=7||score>=9?3:u.hp>=3||score>=4?2:1;
    // Use absolute progress so entering the next difficulty never resets the tower.
    const world=Math.ceil(wave/10);
    for(const [minWorld,ranks] of this.CITADEL_UNLOCKS){
      if(world<minWorld || score<ranks)break;
      tier++;
    }
    p.citadelColorTier=0;
    if(tier===p.citadelTier)return false;
    const art = window.BastiCore.Assets;
    art.prepare(['citadelT'+tier]).then(() => {
      if (this.player === p && p.citadelTier === tier) this.syncTurretPositions(1);
    });
    art.prepare(['citadelT'+(tier+1)]);
    p.citadelTier=tier;
    p.citadelPop=1;
    this.syncTurretPositions(1);
    return true;
  },

  recalcCoreVisualTier() {
    const u = this.upgrades;
    const p = this.player;
    const score = (u.dmg - 1) + (u.rate - 1) + (u.multi - 1) * 2;
    const nextTier = score >= 10 ? 3 : (score >= 4 ? 2 : 1);
    const nextColorTier = score >= 15 ? Math.floor((score - 10) / 5) : 0;
    const evolved = this._syncCitadelTier() || (nextTier > p.coreTier) || (nextColorTier > (p.coreColorTier || 0));
    p.coreTier = nextTier;
    p.coreColorTier = nextColorTier;
    p.corePop = 1.0;
    const th = this.getTowerPrestigeTheme(nextColorTier);
    const fxCol = nextColorTier > 0 ? th.ring : (evolved ? '#ffd859' : '#38bdf8');
    this.triggerUpgradeEffect(0, this._getCannonPitCy(0.88), fxCol, evolved);
  },

  recalcCitadelVisualTier(upgradedThorns) {
    const u = this.upgrades;
    const p = this.player;
    let evolved=this._syncCitadelTier();

    const nextArmor = u.thorns >= 5 ? 3 : (u.thorns >= 3 ? 2 : (u.thorns >= 1 ? 1 : 0));
    if (nextArmor > p.armorTier) { p.armorTier = nextArmor; evolved = true; }

    p.citadelPop = 1.0;
    const fxCol = evolved ? '#ffd859' : (upgradedThorns ? '#fb923c' : '#60a5fa');
    this.triggerUpgradeEffect(0, 0, fxCol, evolved);
  },

  getTurretTier(lvl) {
    if (lvl >= 6) return 3;
    if (lvl >= 3) return 2;
    return 1;
  },

  getCost(base, level, mult) {
    return Math.round(base * Math.pow(mult, level));
  },

  getDockItems() {
    const u = this.upgrades;
    const p = this.player;
    const T = k => window.BastiCore.I18N.t(k);
    const perS = T('per_sec');

    if(this.activeTab==='guard')return window.BastiCore.Allies.cards(this,T);
    if (this.activeTab === 'attack') {
      const dmgGain = u.dmg <= 12
        ? Math.max(3, Math.round(p.damage * 0.18))
        : (u.dmg <= 24 ? Math.max(4, Math.round(p.damage * 0.12)) : Math.max(6, Math.round(p.damage * 0.09)));

      const rateGain = u.rate <= 12 ? 0.20 : (u.rate <= 24 ? 0.10 : 0.05);

      const critOver = p.critChance >= 0.80;
      const critGainPct = p.critChance < 0.60 ? 4 : (p.critChance < 0.80 ? 2 : (p.critChance < 0.95 ? 1 : 0));
      const critNextLbl = critOver
        ? (critGainPct > 0 ? `+${critGainPct}% / +0.15x` : '+0.15x')
        : `+${critGainPct}%`;

      const nextVolleyUp = (p.multishot < 5 && (u.multi % 3 === 0))
        || (p.multishot === 5 && u.multi === 18)
        || (p.multishot === 6 && u.multi === 25);
      const multiCritGain = u.multi <= 12 ? 0.25 : 0.20;
      const multiNextLbl = nextVolleyUp
        ? ('+1 ' + T('volley_unit'))
        : (u.multi <= 12 ? `+${multiCritGain.toFixed(2)}x` : `+${multiCritGain.toFixed(2)}x / +4%`);

      return [
        {
          id: 'dmg', icoKey: 'uDmg', frame: 'fr-red', name: T('u_dmg'), desc: T('u_dmg_desc'), lvl: u.dmg,
          tierText: this.formatPrestigeTierLabel(p.coreTier, p.coreColorTier || 0),
          val: this.formatNum(p.damage*(1+this.buff('gun'))*(1+this.buff('all'))), next: '+' + this.formatNum(dmgGain*(1+this.buff('gun'))*(1+this.buff('all'))),
          cost: this.getSoftCost(10, u.dmg - 1, 1.27, 18, 1.20),
          buy: () => { u.dmg++; p.damage += dmgGain; this.recalcCoreVisualTier(); }
        },
        {
          id: 'rate', icoKey: 'uRate', frame: 'fr-gold', name: T(this.width <= 414 ? 'u_rate_short' : 'u_rate'), desc: T('u_rate_desc'), lvl: u.rate,
          tierText: T('lvl_short') + ' ' + u.rate,
          val: (p.fireRate*(1+this.buff('rate'))).toFixed(2) + perS, next: '+' + rateGain.toFixed(2) + perS,
          cost: this.getSoftCost(14, u.rate - 1, 1.35, 14, 1.22),
          buy: () => { u.rate++; p.fireRate = +(p.fireRate + rateGain).toFixed(2); this.recalcCoreVisualTier(); }
        },
        {
          id: 'crit', icoKey: 'uCrit', frame: 'fr-purple', name: T('u_crit'), desc: T('u_crit_desc'), lvl: u.crit,
          tierText: T('lvl_short') + ' ' + u.crit,
          val: Math.round(Math.min(1,p.critChance+this.buff('crit')) * 100) + '%', next: critNextLbl,
          cost: this.getSoftCost(12, u.crit - 1, 1.34, 14, 1.22),
          buy: () => {
            u.crit++;
            if (critGainPct > 0) p.critChance = Math.min(0.95, +(p.critChance + critGainPct / 100).toFixed(2));
            if (critOver) p.critMult = +(p.critMult + 0.15).toFixed(2);
            p.corePop = 0.8;
            this.triggerUpgradeEffect(0, this._getCannonPitCy(0.88), '#c084fc', false);
          }
        },
        {
          id: 'multi', icoKey: 'uMulti', frame: 'fr-blue', name: T('u_multi'), desc: T('u_multi_desc'), lvl: u.multi,
          tierText: p.multishot + 'x',
          val: p.multishot + ' / x' + (p.critMult+this.buff('critical')).toFixed(2), next: multiNextLbl,
          cost: this.getSoftCost(24, u.multi - 1, 1.48, 10, 1.26),
          buy: () => {
            u.multi++;
            if (nextVolleyUp) {
              p.multishot = Math.min(7, p.multishot + 1);
            } else {
              p.critMult = +(p.critMult + multiCritGain).toFixed(2);
              if (u.multi > 13) p.damage = Math.round(p.damage * 1.04);
            }
            this.recalcCoreVisualTier();
          }
        }
      ];
    }

    if (this.activeTab === 'defense') {
      // V9.0 Anti-turtle balance: diminishing returns prevent infinite HP/Shield immortality.
      const hpGain = u.hp <= 8
        ? Math.max(36, Math.round(p.maxHp * 0.10))
        : (u.hp <= 18 ? Math.max(48, Math.round(p.maxHp * 0.068)) : Math.max(65, Math.round(p.maxHp * 0.048)));
      const regGain = u.regen <= 8
        ? Math.max(0.5, +(p.regen * 0.10).toFixed(1))
        : (u.regen <= 18 ? Math.max(0.7, +(p.regen * 0.065).toFixed(1)) : Math.max(1.0, +(p.regen * 0.045).toFixed(1)));
      const shBase = 1 + this.buff('shield');
      const shGain = u.shield <= 8
        ? Math.max(Math.round(40 * shBase), Math.round((p.maxShield || 0) * 0.10))
        : (u.shield <= 18 ? Math.max(Math.round(45 * shBase), Math.round((p.maxShield || 0) * 0.065)) : Math.max(Math.round(55 * shBase), Math.round((p.maxShield || 0) * 0.045)));
      const thGain = Math.max(8, Math.round((p.thorns || 0) * 0.16));

      return [
        {
          id: 'hp', icoKey: 'uHp', frame: 'fr-blue', name: T('u_hp'), desc: T('u_hp_desc'), lvl: u.hp,
          tierText: T('tier_short')+' '+p.citadelTier+'/'+(5+this.CITADEL_UNLOCKS.length),
          val: this.formatNum(Math.ceil(p.hp)) + '/' + this.formatNum(p.maxHp), next: '+' + this.formatNum(hpGain) + ' HP',
          cost: this._defensePrice('hp'),
          buy: () => {
            u.hp++;
            p.maxHp += hpGain;
            p.hp = Math.min(p.maxHp, p.hp + Math.round(hpGain * 0.85));
            this.recalcCitadelVisualTier(false);
          }
        },
        {
          id: 'regen', icoKey: 'uRegen', frame: 'fr-green', name: T('u_regen'), desc: T('u_regen_desc'), lvl: u.regen,
          tierText: T('lvl_short') + ' ' + u.regen,
          val: (p.regen*(1+this.buff('regen'))).toFixed(1) + perS, next: '+' + regGain.toFixed(1) + perS,
          cost: this._defensePrice('regen'),
          buy: () => { u.regen++; p.regen = +(p.regen + regGain).toFixed(1); p.citadelPop = 0.7; this.triggerUpgradeEffect(0, 0, '#4ade80', false); }
        },
        {
          id: 'shield', icoKey: 'uShield', frame: 'fr-blue', name: T('u_shield'), desc: T('u_shield_desc'), lvl: u.shield,
          tierText: p.maxShield > 0 ? (this.formatNum(Math.ceil(p.shield)) + ' HP') : '—',
          val: this.formatNum(Math.ceil(p.shield)) + '/' + this.formatNum(p.maxShield), next: '+' + this.formatNum(shGain),
          cost: this._defensePrice('shield'),
          buy: () => { u.shield++; p.maxShield += shGain; p.shield = p.maxShield; p.citadelPop = 0.8; this.triggerUpgradeEffect(0, 0, '#38bdf8', this._syncCitadelTier() || u.shield === 1); }
        },
        {
          id: 'thorns', icoKey: 'uThorns', frame: 'fr-gold', name: T('u_thorns'), desc: T('u_thorns_desc'), lvl: u.thorns,
          tierText: u.thorns > 5 ? (T('lvl_short') + ' ' + u.thorns) : (T('tier_short') + ' ' + p.armorTier + '/3'),
          val: this.formatNum(p.thorns*(1+this.buff('thorn'))), next: '+' + this.formatNum(thGain),
          cost: this._defensePrice('thorns'),
          buy: () => { u.thorns++; p.thorns += thGain; this.recalcCitadelVisualTier(true); }
        }
      ];
    }

    const turretDefs = [
      { id: 'ballista', icoKey: 'tBallista', frame: 'fr-gold',   name: T('t_ballista'), desc: T('t_ballista_desc'), base: 28 },
      { id: 'frost',    icoKey: 'tFrost',    frame: 'fr-blue',   name: T('t_frost'),    desc: T('t_frost_desc'),    base: 36 },
      { id: 'tesla',    icoKey: 'tTesla',    frame: 'fr-purple', name: T('t_tesla'),    desc: T('t_tesla_desc'),    base: 44 },
      { id: 'mortar',   icoKey: 'tMortar',   frame: 'fr-red',    name: T('t_mortar'),   desc: T('t_mortar_desc'),   base: 52 }
    ];

    return turretDefs.map(td => {
      const lvl = u[td.id];
      const tier = lvl > 0 ? this.getTurretTier(lvl) : 0;
      const cost = this.getSoftCost(td.base, lvl, 1.50, 9, 1.28);
      const isSelecting = this.pendingTurretBuild && this.pendingTurretBuild.type === td.id;
      return {
        id: td.id, icoKey: td.icoKey, frame: td.frame, name: td.name, desc: td.desc, lvl,
        tierText: lvl > 0 ? this.formatPrestigeTierLabel(tier, this.getTurretColorTier(lvl)) : T('build'),
        val: lvl === 0 ? T('build') : (T('lvl_short') + ' ' + lvl),
        next: lvl === 0 ? '' : '-> ' + (lvl + 1),
        cost, isTurret: true, isSelecting,
        buy: () => this.onTurretCardClicked(td.id, cost)
      };
    });
  },

  onTurretCardClicked(type, cost) {
    const lvl = this.upgrades[type];
    if (lvl === 0) {
      if (this.pendingTurretBuild && this.pendingTurretBuild.type === type) {
        const emptyIdx = this.turrets.findIndex(t => !t.type);
        if (emptyIdx !== -1) this.confirmTurretPlacement(emptyIdx);
        return;
      }
      window.BastiCore.Audio.playClick();
      this.pendingTurretBuild = { type, cost };
      document.getElementById('placement-banner').classList.remove('hidden');
      this.renderDock();
    } else {
      if (this.runGold < cost) return;
      this.runGold -= cost;
      this.upgrades[type] += 1;
      const _st = window.BastiCore.SDK.data && window.BastiCore.SDK.data.stats;
      if (_st) _st.totalTowerUpgrades = (_st.totalTowerUpgrades || 0) + 1;
      const slot = this.turrets.find(t => t.type === type);
      if (slot) {
        slot.level = this.upgrades[type];
        const nextTier = this.getTurretTier(slot.level);
        const nextColorTier = this.getTurretColorTier(slot.level);
        const evolved = (nextTier > slot.tier) || (nextColorTier > (slot.colorTier || 0));
        slot.tier = nextTier;
        slot.colorTier = nextColorTier;
        slot.pop = 1.0;
        const th = this.getTowerPrestigeTheme(nextColorTier);
        const fxCol = nextColorTier > 0 ? th.ring : (evolved ? '#ffd859' : '#38bdf8');
        this.triggerUpgradeEffect(slot.x, slot.y, fxCol, evolved);
      }
      this.checkAchievements(false);
      this.updateHUD();
      this.renderDock();
      this.saveActiveRun();
    }
  },

  confirmTurretPlacement(slotIdx) {
    if (!this.pendingTurretBuild) return;
    const { type, cost } = this.pendingTurretBuild;
    if (this.state !== 'playing' || !this.turrets[slotIdx] || this.turrets[slotIdx].type) return;
    if (this.runGold < cost) { this.cancelPlacement(); return; }
    this.runGold -= cost;
    this.upgrades[type] = 1;
    const slot = this.turrets[slotIdx];
    slot.type = type;
    slot.level = 1;
    slot.tier = 1;
    slot.colorTier = 0;
    slot.pop = 1.0;
    const _st = window.BastiCore.SDK.data && window.BastiCore.SDK.data.stats;
    if (_st) _st.totalTowerUpgrades = (_st.totalTowerUpgrades || 0) + 1;
    window.BastiCore.Audio.playTurretBuild();
    this.triggerUpgradeEffect(slot.x, slot.y, '#80db3b', false, true);
    this.cancelPlacement();
    this.markTutAction('builtTower');
    this.checkAchievements(false);
    this.updateHUD();
    this.renderDock();
    this.saveActiveRun();
  },

  cancelPlacement() {
    this.pendingTurretBuild = null;
    document.getElementById('placement-banner').classList.add('hidden');
    if (this.state === 'playing') this.renderDock();
  },

  // Short UI copy only for narrow cards. Keep full labels on the purchase buttons.
  _dockShort: {
    dmg: ['Калибр','Урон пушки','Caliber','Cannon damage'],
    rate: ['Темп огня','Выстрелы в сек.','Fire rate','Shots per sec.'],
    crit: ['Крит','Шанс крита','Crit','Crit chance'],
    multi: ['Залп','Залп и крит','Volley','Shots and crit'],
    hp: ['Крепость','HP и броня','Fort','HP and armor'],
    regen: ['Ремонт','Лечение в сек.','Repair','HP per second'],
    shield: ['Щит','Щит на волну','Shield','Per wave'],
    thorns: ['Шипы','Ответный урон','Thorns','Return damage'],
    ballista: ['Баллиста','Быстрые болты','Ballista','Rapid bolts'],
    frost: ['Крио','Урон и холод','Frost','Hits and slows'],
    tesla: ['Тесла','Цепная молния','Tesla','Chain lightning'],
    mortar: ['Мортира','Урон по зоне','Mortar','Area damage'],
    allyFootman: ['Щитовик','Держит двоих','Guard','Blocks two'],
    allyArcher: ['Стрелок','Бьёт гаргулий','Archer','Hits gargoyles'],
    allyCavalry: ['Всадник','Бьёт осадных','Rider','Targets siege'],
    allyPaladin: ['Паладин','Лечит и бьёт','Paladin','Heals and hits']
  },

  _fitDockNames(grid) {
    if (!grid) return;
    const names = grid.querySelectorAll('.upg-name');
    for (let i = 0; i < names.length; i++) {
      const el = names[i];
      el.style.removeProperty('font-size');
      const avail = el.parentElement ? el.parentElement.clientWidth : el.clientWidth;
      if (avail <= 24) continue;
      let fs = parseFloat(window.getComputedStyle(el).fontSize) || 13;
      let guard = 0;
      while (el.scrollWidth > avail && fs > 9.5 && guard < 12) {
        fs -= 0.5;
        el.style.setProperty('font-size', fs.toFixed(1) + 'px', 'important');
        guard++;
      }
    }
  },

  renderDock() {
    if (!this.player) return;
    const grid = document.getElementById('dock-grid');
    if (!grid) return;
    const items = this.getDockItems();
    const T = k => window.BastiCore.I18N.t(k);
    const I = k => window.BastiCore.Icons.html(k);

    const affordMask=items.reduce((mask,item,i)=>mask|(this.runGold>=item.cost?1<<i:0),0);
    const compact = this.width <= 820;
    const shortIndex = window.BastiCore.I18N.lang === 'en' ? 2 : 0;
    const signature=[compact,this.activeTab,window.BastiCore.I18N.lang,affordMask,this.pendingTurretBuild?.type,
      ...items.map(it=>[it.lvl,it.cost,it.next,it.tierText,it.isHire?'H':'U',it.disabled,this.activeTab!=='defense'?it.val:''].join('/'))].join('|');
    const now=performance.now();
    if(grid.children.length===items.length&&this._dockSignature===signature &&
       (this.activeTab!=='defense'||now-this._lastDockRefresh<250))return;
    this._lastDockRefresh=now;
    this._dockSignature=signature;
    grid.dataset.compact=String(compact);
    const builtCount = this.turrets.filter(t => t.type).length;
    document.getElementById('turret-slots-badge').textContent = builtCount + '/4';

    const langNow = window.BastiCore.I18N.lang;
    const needRebuild = (
      grid.dataset.tab !== this.activeTab ||
      grid.dataset.lang !== langNow ||
      grid.dataset.ver !== '57' ||
      grid.children.length !== items.length
    );

    // Пересобираем DOM ТОЛЬКО при смене вкладки/языка — при подборе монет обновляем текст на месте (клики 100% с 1-го раза!)
    if (needRebuild) {
      grid.dataset.tab = this.activeTab;
      grid.dataset.lang = langNow;
      grid.dataset.ver = '57';
      grid.innerHTML = '';
      items.forEach(item => {
        const card = document.createElement('div');
        const themeClass = 'theme-' + (item.frame || 'fr-blue').replace('fr-', '');
        card.className = 'upg-card ' + themeClass;
        card.innerHTML = `
          <div class="upg-card-inner">
            <div class="upg-top">
              <div class="upg-ico-frame ${item.frame}">
                ${I(item.icoKey)}
                <div class="lvl-hex"></div>
              </div>
              <div class="upg-meta">
                <div class="upg-name"></div>
                <div class="upg-tier-tag"></div>
              </div>
            </div>
            <div class="upg-desc"></div>
            <div class="upg-bottom">
              <div class="upg-stat"><span class="stat-main"></span><small class="stat-next"></small></div>
              <button type="button" class="buy-btn" data-item-id="${item.id}"><span class="btn-cost-txt"></span><span class="btn-coin-svg" data-ico="gold">${I('gold')}</span></button>
            </div>
          </div>
        `;
        grid.appendChild(card);
      });
    }

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const card = grid.children[idx];
      if (!card) continue;
      const canBuy = this.runGold >= item.cost;

      card.classList.toggle('can-buy', canBuy);
      card.classList.toggle('has-fallen', !!item.hasFallen);

      const lvlEl = card.querySelector('.lvl-hex');
      if (lvlEl) lvlEl.textContent = item.lvl > 0 ? item.lvl : '+';

      const nameEl = card.querySelector('.upg-name');
      const short = compact && this._dockShort[item.id];
      if (nameEl) {
        nameEl.textContent = short ? short[shortIndex] : item.name;
        nameEl.title = item.name;
      }

      const tierEl = card.querySelector('.upg-tier-tag');
      if (tierEl) {
        let tier = item.tierText;
        if (compact && item.isTurret && !item.lvl) tier = T('lvl_short') + ' 0';
        if (compact && (item.isTurret || item.id === 'dmg')) tier = tier.split(' • ')[0];
        if (compact && this.activeTab === 'guard') {
          const [count, rank] = tier.split(' · ');
          const n = [1,2,3,4,5,6].find(i => T('guard_rank_' + i) === rank);
          if (n) tier = count + ' · ' + (shortIndex ? 'R' : 'Р') + n;
        }
        tierEl.textContent = tier;
        tierEl.title = item.tierText;
      }

      const descEl = card.querySelector('.upg-desc');
      if (descEl) {
        descEl.textContent = short && !item.hasFallen ? short[shortIndex+1] : item.desc || '';
        descEl.title = item.desc || '';
      }

      const statMain = card.querySelector('.stat-main');
      if (statMain) statMain.textContent = item.val;

      const statNext = card.querySelector('.stat-next');
      if (statNext) {
        const next = item.next || '';
        statNext.textContent = compact && this.activeTab === 'guard'
          ? next.replace(' ' + T('guard_unit'), '') : next;
        statNext.title = next;
        statNext.style.display = item.next ? '' : 'none';
      }

      const btn = card.querySelector('.buy-btn');
      if (btn) {
        btn.setAttribute('data-item-id', item.id);
        btn.setAttribute('aria-label', item.name + ' · ' + (item.isRevive ? T('guard_revive_btn') + ' ' + item.cost : item.isSelecting ? T('auto_place') : this.formatNum(item.cost)));
        btn.classList.toggle('is-selecting', !!item.isSelecting);
        btn.classList.toggle('is-hire', !!item.isHire);
        btn.classList.toggle('is-revive', !!item.isRevive);
        btn.classList.toggle('affordable', !item.isSelecting && canBuy);
        btn.classList.remove('is-max');

        const costTxt = btn.querySelector('.btn-cost-txt');
        const icoSpan = btn.querySelector('.btn-coin-svg');
        if (item.isSelecting) {
          if (costTxt) costTxt.textContent = T('auto_place');
          if (icoSpan && icoSpan.dataset.ico !== 'targetPin') {
            icoSpan.innerHTML = I('targetPin');
            icoSpan.dataset.ico = 'targetPin';
          }
        } else {
          if (costTxt) {
            costTxt.innerHTML = item.isRevive
              ? `<span class="revive-lbl">${T('guard_revive_btn')}</span> ${this.formatNum(item.cost)}`
              : item.isHire
              ? `<span class="hire-lbl">${T('guard_hire_btn')}</span> ${this.formatNum(item.cost)}`
              : this.formatNum(item.cost);
          }
          if (icoSpan && icoSpan.dataset.ico !== 'gold') {
            icoSpan.innerHTML = I('gold');
            icoSpan.dataset.ico = 'gold';
          }
        }
      }
    }

    if (needRebuild || this._lastFitW !== this.width) {
      this._lastFitW = this.width;
      this._fitDockNames(grid);
    }

    const dockEl = document.getElementById('bottom-dock');
    if (dockEl && !dockEl.classList.contains('hidden')) {
      const hNow = Math.ceil(dockEl.getBoundingClientRect().height);
      if (hNow > 0 && Math.abs(hNow - (this._dockH || 0)) > 4) this.resize();
    }
  },

  getSkillDamage(id) {
    const power = this.player ? this.player.damage : 14;
    const shots = this.player ? this.player.multishot : 1;
    // Keep active skills relevant even as critical and turret DPS outgrow the cannon.
    const hp = this.getEnemyScale(Math.max(1, this.wave || 1), true).hp;
    const base = id === 'meteor'
      ? power * 5.8 * (1 + (shots - 1) * 0.25) + hp * 32
      : power * 1.8 + hp * 7;
    return Math.round(base * this.getMetaSkillDmgMult()*(1+this.buff('skill')));
  },

  _launchEnemyFromMeteor(e, tx, ty, radius, powerMul) {
    if (!e || e.hp <= 0 || e.type === 'boss' || e.type === 'spec_goblin') return;
    const dx = e.x - tx;
    const dy = e.y - ty;
    const dist = Math.hypot(dx, dy);
    const ang = dist > 3 ? Math.atan2(dy, dx) : (Math.random() * Math.PI * 2);
    const closeness = Math.max(0.15, 1 - Math.min(0.85, dist / Math.max(60, radius * 1.25)));
    const heavy = e.type === 'brute' || e.type === 'spec_catapult' || e.type === 'spec_banner' || e.type === 'mob_w7' || e.type === 'mob_w12' || e.type === 'mob_w23';
    const light = e.type === 'raider' || e.type === 'skeleton' || e.type === 'mob_w1' || e.type === 'mob_w3' || e.type === 'mob_w5' || e.type === 'mob_w6';
    const wK = heavy ? 0.66 : (light ? 1.16 : 0.96);
    const pwr = (powerMul || 1.0) * wK;

    // V153_SLOW_METEOR_ARC: плавный, весомый разлёт с зависанием в воздухе и спокойным наклоном
    const outSpd = (105 + closeness * 96 + Math.random() * 32) * pwr;
    const upSpd = (202 + closeness * 102 + Math.random() * 32) * pwr;
    const dir = dx >= 0 ? 1 : -1;
    e.airZ = Math.max(e.airZ || 0, 4);
    e.airVx = Math.cos(ang) * outSpd;
    e.airVy = Math.sin(ang) * outSpd * 0.78;
    e.airVz = Math.max(e.airVz || 0, upSpd);
    e.airRot = e.airRot || 0;
    e.airVrot = dir * (1.7 + Math.random() * 1.4) * (heavy ? 0.65 : 1.0);
    e.airBounces = 1;
    e.airTrailT = 0;
    e.airBounceSquash = 0;
    e.atkState = 'idle';
    e.atkT = 0;
    e.atkTargetKind = null;
    e.atkTargetRing = null;
    e.attackCd = Math.max(e.attackCd || 0, 0.45);
  },

  applyMeteorBlast(tx, ty, radius, dmg, isDouble) {
    window.BastiCore.V7.chain(this, tx, ty, radius);
    if (isDouble) {
      window.BastiCore.Audio.playSkillMeteor();
      this.triggerShake(9, 0.28);
    } else {
      window.BastiCore.Audio.playSkillMeteor();
      this.triggerShake(13, 0.36);
    }
    // Многослойная сочная вспышка взрыва метеорита
    this.waveFx(tx, ty, 12, radius * 1.12, '#f97316', 0.48, 0.48);
    this.waveFx(tx, ty, 6, radius * 0.78, '#fde047', 0.34, 0.34);
    this.waveFx(tx, ty, 4, radius * 0.42, '#ffffff', 0.20, 0.20);
    this.addParticles(tx, ty, '#fb923c', isDouble ? 22 : 30, 240, 'dot');
    this.addParticles(tx, ty, '#fde047', isDouble ? 14 : 20, 195, 'shard');
    this.addParticles(tx, ty, '#334155', 10, 125, 'smoke');

    this._meteorBlast = { x: tx, y: ty, r: radius, power: isDouble ? 0.94 : 1.10 };
    try {
      const blastR = radius * 1.24;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        if (!e || e.hp <= 0) continue;
        const dist2 = (e.x - tx) ** 2 + (e.y - ty) ** 2;
        const dmgR = radius + (e.radius || 18);
        let killed = false;
        if (dist2 <= dmgR * dmgR) {
          // Preserve the old full-power core. Outer targets still get launched.
          const falloff = Math.max(0, Math.sqrt(dist2) - 148) / Math.max(1, radius - 148);
          const power = dmg * (1 - .45 * Math.min(1, falloff));
          killed = this.damageEnemy(e, i, Math.round(power * (e.type === 'boss' ? .72 : 1)), true, '#fb923c');
        }
        if (!killed && e.hp > 0) {
          const knockR = blastR + (e.radius || 18);
          if (dist2 <= knockR * knockR) {
            if (e.type === 'boss') {
              e.hitStop = Math.max(e.hitStop || 0, 0.12);
              this.addParticles(e.x, this.getHitY(e), '#fde047', 10, 175, 'shard');
            } else {
              this._launchEnemyFromMeteor(e, tx, ty, radius, isDouble ? 0.88 : 1.05);
            }
          }
        }
      }
    } finally {
      this._meteorBlast = null;
    }
  },

  castSkill(id) {
    if (this.state !== 'playing') return;
    const sk = this.skills[id];
    if (!sk || sk.cd > 0) return;
    if (this._skTipActiveId) this.hideSkillTooltip();

    const sdk = window.BastiCore.SDK.data;
    if (sdk && sdk.stats) sdk.stats.totalSkillsCast = (sdk.stats.totalSkillsCast || 0) + 1;
    this._skillIdleTime[id] = 0;
    if (this._skillNudgeActive === id) {
      this._skillNudgeRestTimer = 3;
      this._skillNudgeActive = null;
      this._skillNudgeShowTimer = 0;
      if (this._tutActiveKey === 'skill_nudge') this.hideTutorialHand();
    }
    this.markTutAction('usedSkill', id);

    const visible = this.enemies.filter(e => e.spawnAnim >= 0.35);
    if (id === 'meteor') {
      sk.cd = sk.maxCd;
      const radius = 365*(1+this.buff('area'));
      let tx = 0, ty = -175;
      const _fMet = this.getActiveFocusTarget();
      if (_fMet && _fMet.spawnAnim >= 0.35) {
        tx = _fMet.x; ty = _fMet.y;
      } else if (visible.length > 0) {
        let bestTarget = visible[0];
        let bestScore = -1;
        // Also compare a central hit when the horde surrounds the keep.
        const center = {x:0, y:0};
        for (const cand of [...visible, center]) {
          let score = cand === center ? 0 : cand.type === 'boss' ? 4 : 1;
          for (const other of visible) {
            if (other !== cand && (other.x-cand.x)**2+(other.y-cand.y)**2<=radius*radius) {
              score += (other.type === 'boss' ? 3 : 1);
            }
          }
          if (score > bestScore) { bestScore = score; bestTarget = cand; }
        }
        tx = bestTarget.x; ty = bestTarget.y;
      }
      const dmg = this.getSkillDamage(id);
      if(this.card('double_meteor'))this.effects.push({x:tx,y:ty,r:radius,dmg:dmg*.75*this.card('double_meteor'),delay:.45,color:'#ff7b32',isMeteor:true});
      this.applyMeteorBlast(tx, ty, radius, dmg, false);
    } else if (id === 'frost') {
      sk.cd = sk.maxCd;
      window.BastiCore.Audio.playSkillFrost();
      this.waveFx(0, 0, 24, this.RANGE_RADIUS + 40, '#38bdf8', 0.55, 0.55);
      this.waveFx(0, 0, 10, this.RANGE_RADIUS + 15, '#e0f2fe', 0.42, 0.42);
      this.addParticles(0, 0, '#bae6fd', 26, 260, 'shard');
      const dmg = this.getSkillDamage(id);
      const sc = this.camScale || 1;
      const dockH = this._dockH || 170;
      const minX = -this.cx / sc + 6;
      const maxX = (this.width - this.cx) / sc - 6;
      const minY = -this.cy / sc + 32 / sc;
      const maxY = (this.height - dockH - this.cy) / sc - 6 / sc;

      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        const rad = e.radius || 18;
        const onScreen = (e.x + rad) >= minX && (e.x - rad) <= maxX && (e.y + rad) >= minY && (e.y - rad) <= maxY;
        if (!onScreen) continue;
        e.spawnAnim = Math.max(e.spawnAnim, 0.85);
        e.freezeTimer = Math.max(e.freezeTimer, (e.type === 'boss' ? 1.4 : 3.2)*(1+this.buff('ice')));
        e.slowTimer = Math.max(e.slowTimer, (e.type === 'boss' ? 3.5 : 5.5)*(1+this.buff('ice')));
        this.damageEnemy(e, i, dmg, false, '#7dd3fc');
      }
    } else if (id === 'overdrive') {
      sk.cd = sk.maxCd;
      this.overdriveTimer = this.getMetaOverdriveDur()*(1+this.buff('skill'));
      window.BastiCore.Audio.playSkillOverdrive();
      this.waveFx(0, 0, 22, 155, '#facc15', 0.42, 0.42);
      this.waveFx(0, 0, 12, 120, '#38bdf8', 0.32, 0.32);
      this.addParticles(0, -56, '#fde047', 18, 190, 'shard');
      for (let lb = 0; lb < 6; lb++) {
        const la = (lb / 6) * Math.PI * 2 + Math.random() * 0.3;
        this.lightnings.push({ x1: 0, y1: -56, x2: Math.cos(la) * 125, y2: -56 + Math.sin(la) * 100, life: 0.24 });
      }
    }
    this.checkAchievements(false);
    this.updateSkillsUI();
  },

  // === V3.8_SKILL_TOOLTIP_ENGINE_START ===
  _skTipTimer: 0,
  _skTipActiveId: null,
  _skTipAnchorEl: null,

  getSkillTooltipData(id) {
    const T = k => window.BastiCore.I18N.t(k);
    const sk = this.skills[id];
    const secSuf = T('sk_sec_short');
    const maxCdVal = +((sk ? sk.maxCd : 14)*this.cooldownScale()).toFixed(1);
    const maxCdStr = String(maxCdVal).replace(/\.0$/, '');
    const cdText = (sk && sk.cd > 0) ? ('⏳ ' + Math.ceil(sk.cd*this.cooldownScale()) + secSuf) : (maxCdStr + secSuf);

    if (id === 'meteor') {
      const dmg = this.getSkillDamage(id);
      return {
        key: 'Q',
        cls: 'is-meteor',
        title: T('sk_meteor_name'),
        cd: cdText,
        rows: [
          { lbl: T('sk_tip_dmg'), val: this.formatNum(dmg), accent: 'val-fire' },
          { lbl: T('sk_tip_effect'), val: T('sk_meteor_eff'), accent: '' }
        ]
      };
    }

    if (id === 'frost') {
      const dmg = this.getSkillDamage(id);
      return {
        key: 'W',
        cls: 'is-frost',
        title: T('sk_frost_name'),
        cd: cdText,
        rows: [
          { lbl: T('sk_tip_dmg'), val: this.formatNum(dmg), accent: 'val-ice' },
          { lbl: T('sk_tip_freeze'), val: T('sk_frost_eff').replace('3.2',(3.2*(1+this.buff('ice'))).toFixed(1)), accent: 'val-ice' }
        ]
      };
    }

    const odDur = (this.getMetaOverdriveDur()*(1+this.buff('skill'))).toFixed(2).replace(/0$/, '').replace(/\.0$/, '');
    return {
      key: 'E',
      cls: 'is-overdrive',
      title: T('sk_overdrive_name'),
      cd: cdText,
      rows: [
        { lbl: T('sk_tip_boost'), val: T('sk_overdrive_val'), accent: 'val-gold' },
        { lbl: T('sk_tip_dur'), val: odDur + ' ' + T('sk_sec_word'), accent: '' }
      ]
    };
  },

  bindSkillTooltips() {
    ['meteor', 'frost', 'overdrive'].forEach(id => {
      const btn = document.getElementById('skill-' + id);
      if (!btn || btn.dataset.tipBound) return;
      btn.dataset.tipBound = '1';

      btn.addEventListener('pointerenter', e => {
        if (e.pointerType === 'touch' || this.state !== 'playing') return;
        clearTimeout(this._skTipTimer);
        this._skTipTimer = setTimeout(() => {
          if (this.state === 'playing') this.showSkillTooltip(id, btn);
        }, 340);
      });

      btn.addEventListener('pointerleave', () => {
        clearTimeout(this._skTipTimer);
        this.hideSkillTooltip();
      });

      btn.addEventListener('pointerdown', () => {
        clearTimeout(this._skTipTimer);
        this.hideSkillTooltip();
      });
    });
  },

  showSkillTooltip(id, btn) {
    const tip = document.getElementById('skill-tooltip');
    if (!tip || !btn || this.state !== 'playing') return;

    this._skTipActiveId = id;
    this._skTipAnchorEl = btn;
    this._renderSkillTooltipContent(id, tip);

    tip.classList.remove('hidden', 'is-meteor', 'is-frost', 'is-overdrive');
    const data = this.getSkillTooltipData(id);
    tip.classList.add(data.cls);

    const r = btn.getBoundingClientRect();
    const bar = document.getElementById('skills-bar').getBoundingClientRect();
    const dockTop = document.getElementById('bottom-dock').getBoundingClientRect().top || this.height;
    tip.style.maxWidth = Math.max(198, bar.left - 26) + 'px';
    const tipW = tip.offsetWidth;
    const tipH = tip.offsetHeight;
    const left = Math.max(10, Math.round(bar.left - tipW - 14));
    const top = Math.max(12, Math.min(dockTop - tipH - 10, Math.round(r.top + r.height / 2 - tipH / 2)));

    tip.style.left = left + 'px';
    tip.style.top = top + 'px';

    const arrow = tip.querySelector('.sk-tip-arrow');
    if (arrow) {
      const ay = Math.max(16, Math.min(tipH - 16, Math.round((r.top + r.height / 2) - top)));
      arrow.style.top = ay + 'px';
    }
  },

  _renderSkillTooltipContent(id, tip) {
    const data = this.getSkillTooltipData(id);
    const kEl = document.getElementById('sk-tip-key');
    const tEl = document.getElementById('sk-tip-title');
    const cEl = document.getElementById('sk-tip-cd');
    const rEl = document.getElementById('sk-tip-rows');

    if (kEl) kEl.textContent = data.key;
    if (tEl) tEl.textContent = data.title;
    if (cEl) cEl.textContent = data.cd;
    if (rEl) {
      rEl.innerHTML = data.rows.map(row =>
        `<div class="sk-tip-row"><span class="sk-tip-lbl">${row.lbl}</span><b class="sk-tip-val ${row.accent}">${row.val}</b></div>`
      ).join('');
    }
  },

  refreshSkillTooltipIfOpen() {
    if (!this._skTipActiveId || !this._skTipAnchorEl) return;
    if (this.state !== 'playing') {
      this.hideSkillTooltip();
      return;
    }
    const tip = document.getElementById('skill-tooltip');
    if (tip && !tip.classList.contains('hidden')) {
      this._renderSkillTooltipContent(this._skTipActiveId, tip);
    }
  },

  hideSkillTooltip() {
    clearTimeout(this._skTipTimer);
    this._skTipActiveId = null;
    this._skTipAnchorEl = null;
    const tip = document.getElementById('skill-tooltip');
    if (tip) tip.classList.add('hidden');
  },
  // === V3.8_SKILL_TOOLTIP_ENGINE_END ===

  updateSkillsUI() {
    ['meteor', 'frost', 'overdrive'].forEach(id => {
      const sk = this.skills[id];
      const btn = document.getElementById('skill-' + id);
      const ov = document.getElementById('cd-' + id);
      if (sk.cd > 0) {
        const pct = Math.min(100, Math.max(0, (sk.cd / sk.maxCd) * 100)).toFixed(1) + '%';
        btn.classList.add('on-cd');
        ov.style.setProperty('--cd-pct', pct);
        const seconds=String(Math.ceil(sk.cd*this.cooldownScale()));
        if(ov.textContent!==seconds)ov.textContent=seconds;
      } else {
        btn.classList.remove('on-cd');
        ov.style.setProperty('--cd-pct', '0%');
        ov.textContent = '';
      }
    });
    this.refreshSkillTooltipIfOpen();
  },

  // === V2.4_AUDIO_MODAL_START ===
  _audioPausedBattle: false,

  openAudioModal(fromBattle) {
    this._audioPausedBattle = false;
    if (fromBattle && this.state === 'playing') {
      this._audioPausedBattle = true;
      this.state = 'paused';
      this.hideTutorialHand();
      window.BastiCore.SDK.gameplayStop();
    }
    const el = document.getElementById('screen-audio');
    if (el) el.classList.remove('hidden');
    this.syncSoundButtons();
  },

  closeAudioModal() {
    const el = document.getElementById('screen-audio');
    if (el) el.classList.add('hidden');
    if (this._audioPausedBattle) {
      this._audioPausedBattle = false;
      this.state = 'playing';
      this.lastTime = performance.now();
      window.BastiCore.SDK.gameplayStart();
    }
  },
  // === V2.4_AUDIO_MODAL_END ===

  // The press that ended a fight must never activate the next panel.
  _guardDefeatPanel(panel) {
    panel._clearDefeatGuard?.();
    const delay = 2000;
    let pressed = null;
    panel.style.setProperty('--reading-time', delay + 'ms');
    panel.classList.add('defeat-reading');
    const locked = () => panel.classList.contains('defeat-reading');
    const timer = setTimeout(() => {
      panel.classList.remove('defeat-reading');
      if (panel.id === 'screen-gameover' && this.state === 'gameover') this.updateTutorialHand(0);
    }, delay);
    const down = e => {
      pressed = !locked() && e.isPrimary ? e.target.closest('button') : null;
    };
    const cancel = () => { pressed = null; };
    const key = e => {
      if ((e.key === 'Enter' || e.key === ' ') && (locked() || e.repeat)) e.preventDefault();
    };
    const click = e => {
      const button = e.target.closest('button');
      if (!button) return;
      if (locked() || (e.detail > 0 && pressed !== button)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      pressed = null;
    };
    const handlers = { pointerdown: down, pointercancel: cancel, keydown: key, click };
    for (const [type, fn] of Object.entries(handlers)) panel.addEventListener(type, fn, true);
    panel._clearDefeatGuard = () => {
      clearTimeout(timer);
      panel.classList.remove('defeat-reading');
      for (const [type, fn] of Object.entries(handlers)) panel.removeEventListener(type, fn, true);
      delete panel._clearDefeatGuard;
    };
  },

  togglePause(forceState, afterRevive = false) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    const shouldPause = typeof forceState === 'boolean' ? forceState : (this.state === 'playing');
    if (shouldPause) {
      this.state = 'paused';
      if (this.pointer) { this.pointer.active = false; this.pointer.id = null; }
      this.hideTutorialHand();
      this.saveActiveRun();
      window.BastiCore.Audio.setMusicDucked(true);
      window.BastiCore.SDK.gameplayStop();
      this.syncSoundButtons();
      const pause = document.getElementById('screen-pause');
      if (afterRevive) {
        pause.classList.add('after-revive');
        this._guardDefeatPanel(pause);
      }
      pause.classList.remove('hidden');
    } else {
      this.state = 'playing';
      window.BastiCore.Audio.setMusicDucked(false);
      const pause = document.getElementById('screen-pause');
      pause.classList.add('hidden');
      pause._clearDefeatGuard?.();
      pause.classList.remove('after-revive');
      this.lastTime = performance.now();
      window.BastiCore.SDK.gameplayStart();
    }
  },

  // === V3.7_REWARDED_FLOW_START ===
  REVIVE_SECONDS: 3,
  _reviveUsedThisRun: false,
  _doubleUsedThisRun: false,
  _lastRunEarnedCrystals: 0,
  _adBusy: false,

  openReviveOffer() {
    if (this.state !== 'playing' || this._reviveUsedThisRun) return;
    this.collectPendingLoot();
    this.state = 'revive';
    const sdk = window.BastiCore.SDK;
    sdk.data.activeRun = null;
    sdk.data.pendingReviveCrystals = this.runCrystals;
    sdk.save();
    sdk._flushCloud();
    this.hideTutorialHand();
    this.cancelPlacement();
    this.clearFocusTarget(false);
    window.BastiCore.Audio.setMusicDucked(true);
    window.BastiCore.SDK.gameplayStop();

    const wEl = document.getElementById('revive-wave-val');
    if (wEl) wEl.textContent = String(this.displayWave(this.wave));

    const btnAd = document.getElementById('btn-revive-ad');
    if (btnAd) btnAd.disabled = false;
    const skip = document.getElementById('btn-revive-skip');
    if (skip) skip.disabled = false;

    const modal = document.getElementById('screen-revive');
    if (modal) {
      this._guardDefeatPanel(modal);
      modal.classList.remove('hidden');
    }
  },

  declineRevive() {
    if (this._adBusy || this.state !== 'revive' || this._reviveUsedThisRun) return;
    const modal = document.getElementById('screen-revive');
    if (modal) modal.classList.add('hidden');
    this.triggerGameOver();
  },

  async acceptReviveAd() {
    if (this._adBusy || this._reviveUsedThisRun || this.state !== 'revive') return;
    const p = this.player;
    const btnAd = document.getElementById('btn-revive-ad');
    const skip = document.getElementById('btn-revive-skip');
    this._adBusy = true;
    if (btnAd) btnAd.disabled = true;
    if (skip) skip.disabled = true;

    let ok = false;
    try {
      ok = await window.BastiCore.SDK.showRewardedVideo('revive');
    } catch (error) {
      console.warn('Revive ad unavailable', error);
    } finally {
      if (this.player === p) {
        this._adBusy = false;
        if (btnAd) btnAd.disabled = !window.BastiCore.SDK.canShowRewarded();
        if (skip) skip.disabled = false;
      }
    }
    if (this.player !== p || this.state !== 'revive' || this._reviveUsedThisRun) return;
    if (!ok) {
      const T = k => window.BastiCore.I18N.t(k);
      const _unav = window.BastiCore.SDK._lastAdReason && window.BastiCore.SDK._lastAdReason !== 'NOT_COMPLETED'; this.showToast(T(_unav ? 'ad_unavail_title' : 'ad_not_done_title'), T(_unav ? 'ad_unavail_sub' : 'ad_not_done_sub'), 'info');
      return;
    }
    this._restoreSecondChance(p);
  },

  _restoreSecondChance(p) {
    this._reviveUsedThisRun = true;
    this._earlyProgress = true;
    this._lastDefeatByBossIncomplete = false;
    this._lastDefeatTurretCount = 0;
    const modal = document.getElementById('screen-revive');
    if (modal) modal.classList.add('hidden');

    p.hp = p.maxHp;
    p.displayHp = p.hp;
    p.shield = Math.ceil(p.maxShield / 2);
    p.hitFlash = 0;
    p.woundTimer = 0;
    p.invulnTimer = this.REVIVE_SECONDS;
    p.citadelPop = 1.0;

    // Outer to inner. Keep existing upgrades and grant missing rings only for this run.
    this.ringWalls = ['wallWood', 'wallStone', 'wallIron'].map(id =>
      this.ringWalls.find(r => r.id === id) || this._makeRingSpecObj(id)
    );
    for (const r of this.ringWalls) {
      r.hp = r.maxHp;
      r.hitFlash = 0;
      r.shake = 0;
      r.burnGlow = 0;
    }
    if (this.wallAidOffer && !this.needsWallAid(this.wallAidOffer.id)) this.clearWallAid();

    if (window.BastiCore.Allies.reviveAll) window.BastiCore.Allies.reviveAll(this);
    window.BastiCore.Allies.enforceBounds(this);
    // Очищающая ударная волна: уничтожает ближних обычных врагов и отбрасывает остальных и босса!
    this.enemyProjectiles = [];
    this.enemySlashes = [];
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      const dist = Math.hypot(e.x, e.y);
      if (e.type !== 'boss' && dist < 265) {
        this.onEnemyKilled(e);
        this.enemies.splice(i, 1);
        continue;
      }
      const targetDist = Math.max(dist + 95, this.RANGE_RADIUS + 20);
      e.x = dist ? (e.x / dist) * targetDist : 0;
      e.y = dist ? (e.y / dist) * targetDist : -targetDist;
      e.siegeHits = 0;
      e.keepHits = 0;
      e.atkState = 'idle';
      e.atkT = 0;
      e.atkTargetKind = null;
      e.atkTargetRing = null;
      if (e.type === 'boss') e.bossMove = 'weapon';
      e.attackCd = 0.6;
      if (e.type === 'boss') {
        e.slowTimer = Math.max(e.slowTimer || 0, 2.5);
      }
    }

    const T = k => window.BastiCore.I18N.t(k);
    this.waveFx(0, 0, 22, this.RANGE_RADIUS + 90, '#ffd859', 0.65, 0.65);
    this.waveFx(0, 0, 10, 280, '#38bdf8', 0.45, 0.45);
    this.addParticles(0, -40, '#fde047', 26, 230, 'shard');
    this.addFloatText(0, -240, T('revive_fx'), '#ffe46b', true);
    this.triggerShake(10, 0.32);
    window.BastiCore.Audio.playTierUp();

    this.state = 'playing';
    this.updateHUD();
    this.renderDock();
    delete window.BastiCore.SDK.data.pendingReviveCrystals;
    // Save immediately, but start the protection timer only on explicit resume.
    this.togglePause(true, true);
    window.BastiCore.SDK._flushCloud();
  },

  _refreshDoubleAdBtn() {
    const btn = document.getElementById('btn-go-double-ad');
    const amtEl = document.getElementById('go-double-amt');
    const lblEl = document.getElementById('go-double-lbl');
    if (!btn) return;
    const T = k => window.BastiCore.I18N.t(k);
    const bonus = this._lastRunEarnedCrystals || 0;

    if (bonus <= 0 || !window.BastiCore.SDK.canShowRewarded()) {
      btn.classList.add('hidden');
      return;
    }

    btn.classList.remove('hidden');
    if (this._doubleUsedThisRun) {
      btn.classList.add('is-claimed');
      btn.disabled = true;
      if (lblEl) lblEl.textContent = T('go_double_done');
      if (amtEl) amtEl.textContent = '+' + this.formatNum(bonus);
    } else {
      btn.classList.remove('is-claimed');
      btn.disabled = false;
      if (lblEl) lblEl.textContent = T('go_double_btn');
      if (amtEl) amtEl.textContent = '+' + this.formatNum(bonus);
    }
  },

  claimDoubleCrystalsAd() {
    if (this._adBusy || this._doubleUsedThisRun || this.state !== 'gameover') return;
    const bonus = this._lastRunEarnedCrystals || 0;
    if (bonus <= 0) return;

    const btn = document.getElementById('btn-go-double-ad');
    this._adBusy = true;
    if (btn) btn.disabled = true;

    window.BastiCore.SDK.showRewardedVideo('double_crystals').then(ok => {
      this._adBusy = false;
      const T = k => window.BastiCore.I18N.t(k);
      if (!ok) {
        this._refreshDoubleAdBtn();
        const _unav = window.BastiCore.SDK._lastAdReason && window.BastiCore.SDK._lastAdReason !== 'NOT_COMPLETED'; this.showToast(T(_unav ? 'ad_unavail_title' : 'ad_not_done_title'), T(_unav ? 'ad_unavail_sub' : 'ad_not_done_sub'), 'info');
        return;
      }

      this._doubleUsedThisRun = true;
      const sdk = window.BastiCore.SDK.data;
      sdk.crystals = (sdk.crystals || 0) + bonus;
      sdk.stats = sdk.stats || {};
      sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + bonus;
      if (Array.isArray(sdk.history) && sdk.history.length > 0) {
        if (sdk.history.includes(this._lastHistoryEntry)) this._lastHistoryEntry.crystals = bonus * 2;
      }
      window.BastiCore.SDK.save();
      window.BastiCore.SDK._flushCloud();

      const totEl = document.getElementById('go-chest-total');
      if (totEl) totEl.textContent = '+' + this.formatNum(bonus * 2);

      this._refreshDoubleAdBtn();
      window.BastiCore.Audio.playChestReward();
      this.checkAchievements(false);
      this.refreshMetaBadges();
      this.refreshMenuStats();
      this.showRewardClaimedModal({
        titleKey: 'reward_crys_doubled_title',
        subText: T('reward_doubled_crys_sub').replace('{bonus}', this.formatNum(bonus)),
        gold: 0,
        crystals: bonus * 2,
        isDoubled: true,
        btnKey: 'reward_btn_ok',
        onClose: null
      });
    });
  },
  // === V3.7_REWARDED_FLOW_END ===

  // ========== ЭКРАН ПОРАЖЕНИЯ + ГАРАНТИРОВАННЫЙ СУНДУК ЗА ПОПЫТКУ ==========
  triggerGameOver() {
    if (this.state !== 'playing' && this.state !== 'revive') return;
    if (this.player.hp > 0 || this.player.invulnTimer > 0 || (this.state === 'revive' && this._adBusy)) return;
    this._declinedRevive = this.state === 'revive';
    window.BastiCore.SDK.data.activeRun = null;
    this.collectPendingLoot();
    this.state = 'gameover';
    this.hideTutorialHand();
    this.cancelPlacement();
    this.clearFocusTarget(false);
    this.clearWallAid();
    this.hideWorldStageBanner();
    window.BastiCore.SDK.gameplayStop();

    const luckMult = this.getMetaCrystalLuckMult()*(1+this.buff('gem'));
    const attemptReward = Math.max(4, Math.round((3 + this.wave * 2 + Math.floor(this.rewardKills / 10)) * luckMult));
    const goldBonusCap = Math.min(185, 35 + Math.floor(this.wave * 0.6));
    const goldBonus = this.runGold >= 15 ? Math.min(goldBonusCap, Math.max(1, Math.floor((this.runGold / 40) * luckMult))) : 0;
    const totalEarned = this.runCrystals + attemptReward + goldBonus;

    const sdk = window.BastiCore.SDK.data;
    delete sdk.pendingReviveCrystals;
    sdk.crystals = (sdk.crystals || 0) + totalEarned;
    sdk.stats = sdk.stats || {};
    sdk.stats.totalRuns = (sdk.stats.totalRuns || 0) + 1;
    sdk.stats.totalCrystals = (sdk.stats.totalCrystals || 0) + attemptReward + goldBonus;
    if (this.kills > (sdk.stats.bestKills || 0)) sdk.stats.bestKills = this.kills;
    if (this.wave > (sdk.bestWave || 1)) sdk.bestWave = this.wave;

    const wNum = this.worldIdx + 1;
    const dTier = this.difficultyTier || 1;
    if (dTier > (sdk.stats.bestDiff || 1) || (dTier === (sdk.stats.bestDiff || 1) && wNum > (sdk.stats.bestWorld || 1))) {
      sdk.stats.bestDiff = dTier;
      sdk.stats.bestWorld = wNum;
    }

    sdk.history = Array.isArray(sdk.history) ? sdk.history : [];
    this._lastHistoryEntry = { wave: this.wave, world: wNum, diff: dTier, kills: this.kills, crystals: totalEarned, ts: Date.now() };
    sdk.history.push(this._lastHistoryEntry);
    sdk.history.sort((a, b) => (b.wave - a.wave) || (b.kills - a.kills));
    sdk.history = sdk.history.slice(0, 8);

    const _cpUnlocked = this.getHighestUnlockedCheckpoint();
    if (dTier >= 2) {
      sdk.unlockedWorld = this.WORLDS.length;
    } else if (wNum > (sdk.unlockedWorld || 1)) {
      sdk.unlockedWorld = Math.min(this.WORLDS.length, wNum);
    }

    sdk.metaAdUsed = {};
    sdk.artAdUsed = {};
    window.BastiCore.SDK.save();
    window.BastiCore.SDK._flushCloud?.();
    window.BastiCore.SDK.submitScore(this.displayWave(sdk.bestWave), sdk.stats.bestKills);

    const T = k => window.BastiCore.I18N.t(k);
    const goCpBtn = document.getElementById('btn-go-checkpoint');
    const goCpSub = document.getElementById('go-cp-sub');
    const goRestartBtn = document.getElementById('btn-restart');
    const goSubHint = document.querySelector('#screen-gameover .go-chest-sub');
    const activeCp = this.getCheckpointForWorld(wNum);
    const activeDiff = dTier;
    this._lastDefeatCp = activeCp;
    this._lastDefeatDiff = activeDiff;
    const hasCpContinue = activeDiff > 1 || activeCp > 1;
    if (goCpBtn) {
      if (hasCpContinue) {
        const cpWave = this.getWaveForWorldDiff(activeCp, activeDiff);
        const diffPref = activeDiff >= 2 ? `×${activeDiff} • ` : '';
        const cpWorldMeta = this.WORLDS[Math.max(0, Math.min(this.WORLDS.length - 1, activeCp - 1))];
        const cpWorldName = cpWorldMeta ? T(cpWorldMeta.nameKey) : '';
        goCpBtn.classList.remove('hidden');
        if (goCpSub) {
          goCpSub.textContent = T('go_checkpoint_sub')
            .replace('{diff}', diffPref)
            .replace('{w}', String(activeCp))
            .replace('{name}', cpWorldName)
            .replace('{wv}', String(this.displayWave(cpWave)));
        }
        if (goRestartBtn) goRestartBtn.textContent = T('go_restart_w1');
        if (goRestartBtn) goRestartBtn.classList.remove('big-play-btn');
        if (goRestartBtn) goRestartBtn.classList.add('sec-game-btn');
      } else {
        goCpBtn.classList.add('hidden');
        if (goRestartBtn) goRestartBtn.textContent = T('play_again');
        if (goRestartBtn) goRestartBtn.classList.add('big-play-btn');
        if (goRestartBtn) goRestartBtn.classList.remove('sec-game-btn');
      }
    }
    if (goSubHint) goSubHint.textContent = T(hasCpContinue ? 'go_cp_keep_hint' : 'go_walls_carry_hint');
    const w = this.WORLDS[this.worldIdx];
    const diffSuffix = dTier >= 2 ? (' (×' + dTier + ')') : '';
    document.getElementById('go-wave').textContent = this.displayWave(this.wave);
    document.getElementById('go-world').textContent = T('world_short') + ' ' + wNum + diffSuffix + ' • ' + T(w.nameKey);
    document.getElementById('go-world').insertAdjacentHTML('afterbegin', window.BastiCore.Icons.html(w.iconKey, 'realm-mark'));
    document.getElementById('go-kills').textContent = this.formatNum(this.kills);
    document.getElementById('go-crystals').textContent = '+' + this.formatNum(this.runCrystals);
    const attEl = document.getElementById('go-attempt-crystals');
    if (attEl) attEl.textContent = '+' + this.formatNum(attemptReward);
    const totEl = document.getElementById('go-chest-total');
    if (totEl) totEl.textContent = '+' + this.formatNum(totalEarned);
    const bcEl = document.getElementById('go-bonus-crystals');
    if (bcEl) bcEl.textContent = '+' + this.formatNum(goldBonus);
    const bcRow = document.getElementById('go-gold-conv-row');
    if (bcRow) bcRow.classList.toggle('hidden', goldBonus <= 0);

    this.runCrystals = 0;
    window.BastiCore.Audio.playChestReward();
    window.BastiCore.Audio.setMusicDucked(false);
    window.BastiCore.Audio.playMusic('menu');
    this.hideSkillTooltip();
    this._lastRunEarnedCrystals = totalEarned;
    this._doubleUsedThisRun = false;
    this._refreshDoubleAdBtn();
    window.BastiCore.SDK.refreshAdAvailability?.(() => {
      if (this.state === 'gameover') this._refreshDoubleAdBtn();
    });
    this.checkLeagueRewards(false);
    this.checkAchievements(false);
    this._metaNudgedThisGameOver = false;
    this._inNudgeMetaVisit = false;
    this.refreshMetaBadges();
    const defeat = document.getElementById('screen-gameover');
    this._guardDefeatPanel(defeat);
    defeat.classList.remove('hidden');
    this.updateTutorialHand(0);
  },

  updateHUD() {
    if (!this.player) return;
    const T = k => window.BastiCore.I18N.t(k);
    const w = this.WORLDS[this.worldIdx];
    const langNow = window.BastiCore.I18N.lang;
    const diffTier = this.difficultyTier || 1;

    const setResVal = (elId, rawNum) => {
      const el = document.getElementById(elId);
      if (!el) return;
      const txt = this.formatNum(rawNum);
      el.textContent = txt;
      el.classList.toggle('is-long', txt.length === 5);
      el.classList.toggle('is-xl', txt.length >= 6);
    };
    setResVal('res-gold', this.runGold);
    setResVal('res-crystals', this.runCrystals);
    setResVal('res-kills', this.kills);
    document.getElementById('wave-num').textContent = this.displayWave(this.wave);

    const _todIdxNow = Math.floor(((Math.max(1, this.wave) - 1) % 8) / 2);
    if (
      this._lastHudWorldIdx !== this.worldIdx ||
      this._lastHudLang !== langNow ||
      this._lastHudTod !== _todIdxNow ||
      this._lastHudDiff !== diffTier
    ) {
      this._lastHudTod = _todIdxNow;
      this._lastHudWorldIdx = this.worldIdx;
      this._lastHudLang = langNow;
      this._lastHudDiff = diffTier;

      document.getElementById('world-icon').innerHTML = window.BastiCore.Icons.html(w.iconKey);
      const wBadge = document.getElementById('world-num-badge');
      if (wBadge) {
        wBadge.textContent = T('world_short') + ' ' + (this.worldIdx + 1);
        if (diffTier >= 2) wBadge.dataset.tier = (this.worldIdx + 1) + ' • ×' + diffTier;
        else delete wBadge.dataset.tier;
      }

      const _tod = this.TIME_MODES[_todIdxNow] || this.TIME_MODES[0];
      const todName = T(_tod.key);
      document.getElementById('world-name').textContent = T(w.nameKey) + ' • ' + todName;

      const diffPlate = document.getElementById('diff-plate');
      const diffTxt = document.getElementById('diff-plate-text');
      if (diffPlate && diffTxt) {
        if (diffTier >= 2) {
          diffTxt.textContent = T('difficulty_label') + ' ×' + diffTier;
          diffPlate.classList.remove('hidden', 'tier-2', 'tier-3');
          diffPlate.classList.add(diffTier >= 3 ? 'tier-3' : 'tier-2');
          diffPlate.style.display = '';
        } else {
          diffPlate.classList.add('hidden');
          diffPlate.style.display = 'none';
        }
      }
    }

    const pct = Math.min(100, (this.waveSlain / Math.max(1, this.waveTotal)) * 100);
    document.getElementById('wave-progress-fill').style.width = pct + '%';

    const boss = this.enemies.find(e => e.type === 'boss');
    const bossWrap = document.getElementById('boss-bar-wrap');
    if (boss) {
      bossWrap.classList.remove('hidden');
      const nameLbl = document.getElementById('boss-name-label');
      if (nameLbl) {
        const bKey = boss.bossNameKey || 'boss_name';
        nameLbl.textContent = T(bKey) + (diffTier >= 2 ? ' ×' + diffTier : '');
      }
      document.getElementById('boss-fill').style.width = Math.max(0, (boss.hp / boss.maxHp) * 100) + '%';
      const hpEl = document.getElementById('boss-hp-text');
      if (hpEl) hpEl.textContent = this.formatNum(Math.max(0, Math.ceil(boss.hp))) + ' / ' + this.formatNum(boss.maxHp);
    } else {
      bossWrap.classList.add('hidden');
    }
  },

  getEnemiesInRange() {
    // Combat uses world coordinates. Camera, HUD and dock cannot mask a live attacker.
    const targets = this._rangeTargets || (this._rangeTargets = []);
    targets.length = 0;
    for (const e of this.enemies) {
      if (e.hp > 0 && (e.spawnAnim >= .4 || e.freezeTimer > 0)) targets.push(e);
    }
    return targets;
  },

  // Stats use the same wave, prestige and elite multipliers as the four core enemies.
  REALM_MOBS: {
    mob_w1:  { sprite: 'enemyMobW1',  hp: 26, damage: 6,  gold: 6, speed: 59, radius: 16, hop: 7,  color: '#b3d45a', accent: '#ffe49a', debris: 'dot' },
    mob_w2:  { sprite: 'enemyMobW2',  hp: 37, damage: 6,  gold: 4, speed: 52, radius: 18, hop: 2,  color: '#ee9b40', accent: '#fff0b1', debris: 'shard' },
    mob_w3:  { sprite: 'enemyMobW3',  hp: 27, damage: 7,  gold: 4, speed: 62, radius: 16, hop: 13, color: '#61cafa', accent: '#eafcff', debris: 'shard', slowResist: 0.55 },
    mob_w4:  { sprite: 'enemyMobW4',  hp: 49, damage: 11, gold: 5, speed: 34, radius: 21, hop: 7,  color: '#87c84d', accent: '#e3ff94', debris: 'dot' },
    mob_w5:  { sprite: 'enemyMobW5',  hp: 27, damage: 7,  gold: 4, speed: 67, radius: 16, hop: 9,  color: '#f9773a', accent: '#ffde72', debris: 'dot' },
    mob_w6:  { sprite: 'enemyMobW6',  hp: 22, damage: 6,  gold: 4, speed: 78, radius: 15, hop: 3,  color: '#58dbd0', accent: '#c6a9ff', debris: 'shard' },
    mob_w7:  { sprite: 'enemyMobW7',  hp: 46, damage: 12, gold: 6, speed: 30, radius: 21, hop: 2,  color: '#ed816c', accent: '#fed2a8', debris: 'shard', armor: 0.15 },
    mob_w8:  { sprite: 'enemyMobW8',  hp: 30, damage: 8,  gold: 5, speed: 73, radius: 18, hop: 6,  color: '#e34355', accent: '#ffca84', debris: 'smoke' },
    mob_w9:  { sprite: 'enemyMobW9',  hp: 33, damage: 9,  gold: 5, speed: 39, radius: 17, hop: 8,  color: '#ffc44d', accent: '#fff8c4', debris: 'dot', range: 196 },
    mob_w10: { sprite: 'enemyMobW10', hp: 32, damage: 8,  gold: 5, speed: 68, radius: 17, hop: 9,  color: '#b675f6', accent: '#f0ceff', debris: 'dot' },
    mob_w11: {sprite: 'enemyMobW11', hp: 44, damage: 9, gold: 6, armor: 0.1, speed: 47, radius: 19, hop: 4, color: '#e1aa50', accent: '#c39b51', debris: 'shard'},
    mob_w12: {sprite: 'enemyMobW12', hp: 53, damage: 12, gold: 7, armor: 0.14, speed: 34, radius: 20, hop: 3, color: '#c99564', accent: '#739b92', debris: 'shard'},
    mob_w13: {sprite: 'enemyMobW13', hp: 35, damage: 8, gold: 5, armor: 0, speed: 49, radius: 16, hop: 11, color: '#88c7ad', accent: '#a88367', debris: 'dot'},
    mob_w14: {sprite: 'enemyMobW14', hp: 30, damage: 9, gold: 5, armor: 0, speed: 72, radius: 17, hop: 8, color: '#e8d4a9', accent: '#d8cea9', debris: 'shard'},
    mob_w15: {sprite: 'enemyMobW15', hp: 46, damage: 10, gold: 7, armor: 0.09, speed: 48, radius: 19, hop: 5, color: '#d5ad61', accent: '#b39b68', debris: 'dot'},
    mob_w16: { sprite: 'enemyMobW16', hp: 42, damage: 10, gold: 7, armor: 0.08, speed: 56, radius: 18, hop: 6, color: '#64c291', accent: '#ff9675', debris: 'shard' },
    mob_w17: { sprite: 'enemyMobW17', hp: 50, damage: 12, gold: 7, armor: 0.14, speed: 38, radius: 20, hop: 3, color: '#df8b5b', accent: '#62d9cd', debris: 'shard' },
    mob_w18: { sprite: 'enemyMobW18', hp: 34, damage: 10, gold: 6, armor: 0, speed: 74, radius: 17, hop: 7, color: '#61d4d6', accent: '#f5b8c7', debris: 'shard' },
    mob_w19: { sprite: 'enemyMobW19', hp: 40, damage: 11, gold: 7, armor: 0.05, speed: 52, radius: 17, hop: 10, color: '#63d8e6', accent: '#ffd375', debris: 'dot', range: 192 },
    mob_w20: { sprite: 'enemyMobW20', hp: 52, damage: 12, gold: 8, armor: 0.12, speed: 60, radius: 19, hop: 5, color: '#63e3b0', accent: '#f5d273', debris: 'shard', slowResist: 0.45 },
    mob_w21: { sprite: 'enemyMobW21', hp: 44, damage: 11, gold: 8, armor: 0.06, speed: 72, radius: 17, hop: 7, color: '#ec527f', accent: '#fff1f6', debris: 'shard', slowResist: .15 },
    mob_w22: { sprite: 'enemyMobW22', hp: 43, damage: 11, gold: 8, armor: 0.08, speed: 48, radius: 18, hop: 4, color: '#34ad51', accent: '#ffd35a', debris: 'shard', range: 186 },
    mob_w23: { sprite: 'enemyMobW23', hp: 64, damage: 14, gold: 9, armor: 0.21, speed: 36, radius: 21, hop: 3, color: '#be743f', accent: '#ffcf50', debris: 'shard', slowResist: .3 },
    mob_w24: { sprite: 'enemyMobW24', hp: 49, damage: 12, gold: 8, armor: 0.1, speed: 61, radius: 18, hop: 6, color: '#e72e46', accent: '#66963f', debris: 'shard' },
    mob_w25: { sprite: 'enemyMobW25', hp: 57, damage: 13, gold: 9, armor: 0.14, speed: 65, radius: 20, hop: 5, color: '#ff8123', accent: '#524960', debris: 'shard', slowResist: .5 },
  },

  // Spatial hash of foot positions. Relax short-range contacts after walking,
  // then project back outside the same wall so neighbours cannot bypass it.
  separateEnemies(citRx, citRy) {
    const units = this._sepUnits || (this._sepUnits = []);
    units.length = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.flying && !(e.airZ > 0) && e.type !== 'spec_goblin' && e.type !== 'spec_catapult') units.push(e);
    }
    if (units.length < 2) return;
    const cells = this._crowdCells || (this._crowdCells = new Map());
    for (const e of units) {
      const block = this.getBlockingRing(e);
      e.stopX = block ? block.rxEff : citRx + Math.min(34, e.radius * .85);
      e.stopY = block ? block.ryEff : citRy + Math.min(26, e.radius * .68);
      e.stopCY = block ? block.ring.cy : 0;
      e.spacing = e.radius + (e.type === 'boss' ? 8 : 10);
    }
    const maxPass = units.length > 90 ? 5 : 10;
    for (let pass = 0; pass < maxPass; pass++) {
      cells.clear();
      let error = 0;
      for (const e of units) {
        const key = Math.floor(e.x / 104) + 128 * Math.floor(e.y / 104);
        for (let row = key-128; row <= key+128; row+=128) {
          for (let col = row-1; col <= row+1; col++) {
            for (let o = cells.get(col); o; o = o.neighbour) {
              let dx = e.x-o.x, dy = e.y-o.y;
              const gap = e.spacing + o.spacing, d2 = dx*dx + dy*dy;
              if (d2 >= gap*gap) continue;
              const d = Math.sqrt(d2);
              if (!d) { dx = 1; dy = 0; }
              const shift = (gap-d) / (d || 1);
              const a = e.freezeTimer > 0 ? .05 : e.type === 'boss' ? .2 : e.atkState === 'idle' ? 1 : .35;
              const b = o.freezeTimer > 0 ? .05 : o.type === 'boss' ? .2 : o.atkState === 'idle' ? 1 : .35;
              const move = shift * a / (a+b);
              e.x += dx*move; e.y += dy*move;
              o.x -= dx*(shift-move); o.y -= dy*(shift-move);
              error = Math.max(error, gap-d);
            }
          }
        }
        e.neighbour = cells.get(key);
        cells.set(key,e);
      }
      if (!error) break;
      for (const e of units) {
        const y = e.y-e.stopCY;
        const norm = (e.x/e.stopX)**2 + (y/e.stopY)**2;
        if (norm < 1 && norm > 0) {
          const scale = 1 / Math.sqrt(norm);
          e.x *= scale; e.y = e.stopCY + y * scale;
        }
      }
      // Spend extra passes only on deep contacts (summons or a sudden wall).
      if (error < 1 || (pass >= 3 && error < 9)) break;
    }
  },

  spawnWaveGroup() {
    // Evenly distribute the extra bodies and defer whole groups at the cap.
    if (!this.waveGroupsLeft) return false;
    const size = this.waveEnemiesLeft - Math.round((this.waveGroupsLeft - 1) * this.groupSize);
    if (this.enemies.length + size > this._getMaxActiveEnemies()) return false;
    const tier = this.difficultyTier || 1;
    const elite = (this.wave >= 35 || tier >= 2) && Math.random() < Math.min(.24, .10 + (tier - 1) * .06);
    this.spawnEnemy(null, elite);
    this.waveEnemiesLeft -= size;
    this.waveGroupsLeft--;
    // Look for a free arc before materialising a formation.
    const leader = this.enemies[this.enemies.length - 1];
    if (this.enemies.length > 1) {
      const start = Math.atan2(leader.y, leader.x), radius = Math.hypot(leader.x, leader.y);
      let best = -1;
      for (let k = 0; k < 16; k++) {
        const a = start + k * 2.39996323;
        const x = radius * Math.cos(a), y = radius * Math.sin(a);
        let gap = Infinity;
        for (const other of this.enemies) {
          if (other === leader) continue;
          gap = Math.min(gap, (x-other.x)**2 + (y-other.y)**2);
          if (gap <= best) break;
        }
        if (gap > best) { best = gap; leader.x = x; leader.y = y; }
        if (gap > (size * 48 + 48)**2) break;
      }
    }
    if (size === 1) return true;

    // One original roll per group, including elite, guaranteed loot and crystal luck.
    const {hp, damage, gold, x, y} = leader;
    const share = (value, i) => Math.floor(value / size) + (i < value % size ? 1 : 0);
    for (let i = 0; i < size; i++) {
      const unit = i ? { ...leader, crystal: 0, companion: true, wobble: Math.random() * 6 } : leader;
      unit.hp = unit.maxHp = share(hp, i);
      unit.damage = share(damage, i);
      unit.gold = share(gold, i);
      if (i) {
        const angle = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .165;
        unit.x = x * Math.cos(angle) - y * Math.sin(angle);
        unit.y = x * Math.sin(angle) + y * Math.cos(angle);
        this.enemies.push(unit);
      }
    }
    return true;
  },

  // === CATAPULT FAR-SIEGE PLACEMENT (outside moat, 100% visible on every viewport) ===
  _catapultMoatClearance(x, y) {
    // Moat outer water shore ellipse from Landscape (rx=374+41=415, ry=290+41=331).
    // Check wheel footprint points so not even the nearest wheel sits in the moat water.
    const rx = 415, ry = 331;
    let minNorm = Math.hypot(x / rx, y / ry);
    const pts = [
      [x - 36, y],
      [x + 36, y],
      [x, y + 6],
      [x, y - 16]
    ];
    for (let i = 0; i < pts.length; i++) {
      const n = Math.hypot(pts[i][0] / rx, pts[i][1] / ry);
      if (n < minNorm) minNorm = n;
    }
    return minNorm;
  },

  _getCatapultBounds() {
    const {sc, rawMinX, rawMaxX, rawMinY, rawMaxY, dockTop} = this.battleView;
    const toWX = sx => (sx - this.cx) / sc;
    const toWY = sy => (sy - this.cy) / sc;

    // Collect actual visible UI chrome rects so catapult sprite & HP bar never hide behind HUD or Q/W/E.
    const blockers = [];
    const addBlocker = (el, padPx) => {
      if (!el || el.classList.contains('hidden')) return;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      blockers.push({
        x0: toWX(r.left - padPx),
        y0: toWY(r.top - padPx),
        x1: toWX(r.right + padPx),
        y1: toWY(r.bottom + padPx)
      });
    };

    const hudSelectors = [
      '#hud .hud-left',
      '#hud .wave-plate',
      '#diff-plate',
      '#boss-bar-wrap',
      '#hud .ctrl-row',
      '#btn-bonus',
      '#btn-wall-aid'
    ];
    for (let i = 0; i < hudSelectors.length; i++) {
      addBlocker(document.querySelector(hudSelectors[i]), 6);
    }
    addBlocker(document.getElementById('skills-bar'), 8);

    return { sc, rawMinX, rawMaxX, rawMinY, rawMaxY, dockTop, blockers };
  },

  _containCatapult(e) {
    const b = this.battleView;
    e.x = Math.max(b.rawMinX + 54, Math.min(b.rawMaxX - 54, e.x));
    e.y = Math.max(b.rawMinY + 106, Math.min(b.rawMaxY - 16, e.y));
  },

  _isCatapultSpotClear(x, y, b, skipBlockers) {
    // Full catapult sprite + HP bar extents relative to ground anchor (e.x, e.y)
    // From catapult-motion.js: width ±44, top HP bar -98, wheel shadow +10.
    const sx0 = x - 54, sx1 = x + 54;
    const sy0 = y - 106, sy1 = y + 16;
    if (sx0 < b.rawMinX || sx1 > b.rawMaxX || sy0 < b.rawMinY || sy1 > b.rawMaxY) return false;
    if (!skipBlockers) {
      for (let i = 0; i < b.blockers.length; i++) {
        const u = b.blockers[i];
        if (sx1 > u.x0 && sx0 < u.x1 && sy1 > u.y0 && sy0 < u.y1) return false;
      }
    }
    return true;
  },

  _pickCatapultSiegePoint(others) {
    const b = this._getCatapultBounds();
    const list = others || [];
    const baseIdx = (this._catFlankSeq = ((this._catFlankSeq || 0) + 1)) % 6;

    // 6 flank/diagonal sectors (side flanks first for wide screens, diagonals first on portrait phones)
    const isNarrow = (b.rawMaxX - b.rawMinX) < 1040;
    const sectors = isNarrow
      ? [
          [-Math.PI + 0.30, -Math.PI * 0.5 - 0.26], // Top-left
          [-Math.PI * 0.5 + 0.26, -0.30],           // Top-right
          [Math.PI * 0.5 + 0.26, Math.PI - 0.30],   // Bottom-left
          [0.30, Math.PI * 0.5 - 0.26],             // Bottom-right
          [Math.PI - 0.32, Math.PI + 0.32],         // Left flank
          [-0.32, 0.32]                             // Right flank
        ]
      : [
          [-0.32, 0.32],                            // Right flank
          [Math.PI - 0.32, Math.PI + 0.32],         // Left flank
          [0.32, Math.PI * 0.5 - 0.42],             // Bottom-right
          [Math.PI * 0.5 + 0.42, Math.PI - 0.32],   // Bottom-left
          [-Math.PI * 0.5 + 0.42, -0.32],           // Top-right
          [-Math.PI + 0.32, -Math.PI * 0.5 - 0.42]  // Top-left
        ];

    const cands = [];
    // Sample structured rings across the outer battlefield (clearly outside moat rx=415, ry=331)
    const radMults = [1.03, 1.09, 1.15, 1.22, 1.29, 1.37, 1.46];
    const perSector = 7;
    for (let s = 0; s < sectors.length; s++) {
      const sIdx = (baseIdx + s) % sectors.length;
      const [a0, a1] = sectors[sIdx];
      for (let ri = 0; ri < radMults.length; ri++) {
        const rm = radMults[ri];
        for (let j = 0; j < perSector; j++) {
          const frac = (j + 0.5) / perSector;
          const ang = a0 + frac * (a1 - a0);
          const x = Math.cos(ang) * 415 * rm;
          const y = Math.sin(ang) * 331 * rm;
          if (!this._isCatapultSpotClear(x, y, b, false)) continue;
          const cNorm = Math.hypot(x / 415, y / 331);
          const mNorm = this._catapultMoatClearance(x, y);
          cands.push({ x, y, ang, s, mNorm, cNorm, absSin: Math.abs(Math.sin(ang)) });
        }
      }
    }

    // Fine grid fallback if ultra-tight phone viewport leaves few sector hits
    if (cands.length < 16) {
      const stepX = Math.max(20, (b.rawMaxX - b.rawMinX - 104) / 16);
      const stepY = Math.max(20, (b.rawMaxY - b.rawMinY - 114) / 16);
      for (let x = b.rawMinX + 50; x <= b.rawMaxX - 50; x += stepX) {
        for (let y = b.rawMinY + 98; y <= b.rawMaxY - 14; y += stepY) {
          if (!this._isCatapultSpotClear(x, y, b, false)) continue;
          const cNorm = Math.hypot(x / 415, y / 331);
          const mNorm = this._catapultMoatClearance(x, y);
          const ang = Math.atan2(y, x);
          cands.push({ x, y, ang, s: 0, mNorm, cNorm, absSin: Math.abs(Math.sin(ang)) });
        }
      }
    }

    // Measure occupied quadrants and separation BEFORE restricting to Tier 1 so tight phones
    // (like 375x667) spread cleanly around the moat instead of stacking in one corner!
    const quadKey = (px, py) => (px >= 0 ? 1 : 0) + (py >= 0 ? 2 : 0);
    const usedQuads = new Set();
    for (let j = 0; j < list.length; j++) {
      const o = list[j];
      usedQuads.add(quadKey(o.siegeX != null ? o.siegeX : o.x, o.siegeY != null ? o.siegeY : o.y));
    }
    const minSepFor = (c) => {
      let minSep = 999;
      for (let j = 0; j < list.length; j++) {
        const o = list[j];
        const ox = o.siegeX != null ? o.siegeX : o.x;
        const oy = o.siegeY != null ? o.siegeY : o.y;
        const d1 = Math.hypot(c.x - ox, c.y - oy);
        const d2 = Math.hypot(c.x - o.x, c.y - o.y);
        if (d1 < minSep) minSep = d1;
        if (d2 < minSep) minSep = d2;
      }
      return minSep;
    };

    // Tiered clearance: prefer well-separated spots past the dirt bank (>=1.12),
    // then well-separated spots strictly outside water (>=1.01), then any spot outside water.
    let pool = cands.filter(c => c.mNorm >= 1.12 && (list.length === 0 || (!usedQuads.has(quadKey(c.x, c.y)) && minSepFor(c) >= 135)));
    if (!pool.length) pool = cands.filter(c => c.mNorm >= 1.01 && (list.length === 0 || (!usedQuads.has(quadKey(c.x, c.y)) && minSepFor(c) >= 135)));
    if (!pool.length) pool = cands.filter(c => c.mNorm >= 1.12 && minSepFor(c) >= 120);
    if (!pool.length) pool = cands.filter(c => c.mNorm >= 1.01 && minSepFor(c) >= 110);
    if (!pool.length) pool = cands.filter(c => c.cNorm >= 1.05 && minSepFor(c) >= 95);
    if (!pool.length) pool = cands.filter(c => c.mNorm >= 1.01);
    if (!pool.length) pool = cands.filter(c => c.cNorm >= 1.02);
    if (!pool.length) pool = cands;

    if (!pool.length) {
      const fx = (baseIdx % 2 === 0 ? 1 : -1) * Math.min(480, b.rawMaxX - 54);
      const fy = Math.max(b.rawMinY + 106, Math.min(b.rawMaxY - 16, 120));
      return { x: fx, y: fy, ang: Math.atan2(fy, fx), dist: Math.hypot(fx, fy), bounds: b };
    }

    let best = null;
    let bestScore = -1e9;
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      const minSep = minSepFor(c);
      const freshQuad = !usedQuads.has(quadKey(c.x, c.y));
      const sepScore = minSep >= 160 ? 320 : (minSep >= 110 ? 180 + (minSep - 110) * 2.2 : minSep * 1.4);
      const quadScore = freshQuad ? 220 : 0;
      const distPref = c.mNorm >= 1.12
        ? (95 - Math.abs(c.mNorm - 1.24) * 140)
        : (c.mNorm * 120);
      const flankBonus = isNarrow ? (c.s < 4 ? 40 : 14) : (c.absSin < 0.72 ? 36 : -10);
      const score = quadScore + sepScore + distPref + flankBonus + Math.random() * 20;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }

    return { x: best.x, y: best.y, ang: best.ang, dist: Math.hypot(best.x, best.y), bounds: b };
  },

  _syncBattleView() {
    const sc = this.camScale, dockTop = this.height - this._dockH;
    this.battleView = {
      sc, dockTop, rawMinX: (8 - this.cx) / sc, rawMaxX: (this.width - 8 - this.cx) / sc,
      rawMinY: (8 - this.cy) / sc, rawMaxY: (dockTop - 8 - this.cy) / sc
    };
  },

  _fitBossFlank(e) {
    const view = this.battleView;
    if (!view) return;
    const size = window.BastiCore.BossMotion.size;
    const d = Math.hypot(e.x, e.y);
    const roomX = Math.max(0, view.rawMaxX - 102 * size);
    const roomY = Math.max(0, view.rawMaxY - 25 * size);
    const high = Math.min(roomY, d * .74);
    const low = Math.max(d * .34, Math.sqrt(Math.max(0, d*d - roomX*roomX)));
    const y = Math.min(high, Math.max(low, e.y));
    if (Math.abs(y-e.y) < .001 && Math.abs(e.x) <= roomX) return;
    e.y = y;
    e.x = (e.x < 0 ? -1 : 1) * Math.min(roomX, Math.sqrt(Math.max(0, d*d-y*y)));
  },

  spawnEnemy(forceType, isElite, customPos) {
    if (this.enemies.length >= this._getMaxActiveEnemies()) return;
    if(forceType?.startsWith('spec_')){
      if(this.wave<this.REALM_MOBS[forceType].wave)return;
      const limit=forceType==='spec_goblin'?1:(forceType==='spec_catapult'?(this.wave>=15?4:3):2);
      if(this.enemies.filter(e=>e.type===forceType).length>=limit)return;
    }
    let x, y;
    let catSiegeX = null, catSiegeY = null, catSiegeDist = null;
    if (customPos) {
      x = customPos.x;
      y = customPos.y;
    } else if (forceType === 'boss') {
      // Preserve travel distance while keeping the shoulders inside the phone viewport.
      const distance=this.RANGE_RADIUS+34+Math.random()*18;
      const side=Math.random()<.5?-1:1;
      y=distance*(.36+Math.random()*.28);
      x=side*Math.sqrt(distance**2-y**2);
    } else if (forceType === 'spec_catapult') {
      const others = this.enemies.filter(o => o.type === 'spec_catapult' && o.hp > 0);
      const pick = this._pickCatapultSiegePoint(others);
      // Shorten the entrance along the same ray when a flank is near the edge.
      const b = pick.bounds;
      const dirX = Math.cos(pick.ang), dirY = Math.sin(pick.ang);
      const travelDist = Math.max(0, Math.min(this.width <= 520 ? 130 : 165 + Math.random() * 45,
        dirX ? ((dirX > 0 ? b.rawMaxX - 54 : b.rawMinX + 54) - pick.x) / dirX : Infinity,
        dirY ? ((dirY > 0 ? b.rawMaxY - 16 : b.rawMinY + 106) - pick.y) / dirY : Infinity));
      x = pick.x + dirX * travelDist;
      y = pick.y + dirY * travelDist;
      catSiegeX = pick.x;
      catSiegeY = pick.y;
      catSiegeDist = pick.dist;
    } else {
      const angle = Math.random() * Math.PI * 2;
      const maxVisX = Math.max(this.RANGE_RADIUS + 26, (this.width / 2 - 26) / this.camScale);
      const maxTopY = Math.max(this.RANGE_RADIUS + 14, ((this.cy - 44) / this.camScale));
      const dockVisBot = (this.height - (this._dockH || 168) - this.cy) / Math.max(0.25, this.camScale) - 4;
      const maxBotY = Math.max(336, Math.min(this.RANGE_RADIUS + 20, dockVisBot));
      const spawnDist = this.RANGE_RADIUS + 34 + Math.random() * 34;
      x = Math.max(-maxVisX, Math.min(maxVisX, Math.cos(angle) * spawnDist));
      const rawY = Math.sin(angle) * spawnDist;
      y = rawY < 0 ? Math.max(-maxTopY, rawY) : Math.min(maxBotY, rawY);
    }

    let type = forceType;
    if (!type && (this.wave - 1) % 10 >= 1 && Math.random() < 0.25) {
      type = 'mob_w' + (this.worldIdx + 1);
    }
    if (!type) {
      const r = Math.random();
      const necroCh = this.wave >= 4 ? Math.min(0.20, (this.wave - 3) * 0.03) : 0;
      const bruteCh = this.wave >= 2 ? Math.min(0.25, (this.wave - 1) * 0.04) : 0;
      const raiderCh = this.wave >= 2 ? 0.26 : 0.12;
      if (r < necroCh) type = 'necro';
      else if (r < necroCh + bruteCh) type = 'brute';
      else if (r < necroCh + bruteCh + raiderCh) type = 'raider';
      else type = 'skeleton';
    }

    const w = this.wave;
    const diffTier = this.difficultyTier || 1;
    const diffSpeedBonus = Math.min(20, (diffTier - 1) * 7);

    const elite = !!isElite && type !== 'boss';
    const eHpM = elite ? 1.95 : 1;
    const eDmgM = elite ? 1.32 : 1;
    const eGoldM = elite ? 1.85 : 1;

    const scale = this.getEnemyScale(w);
    const hpScale = scale.hp * eHpM;
    const dmgScale = scale.damage * eDmgM;
    const goldScale = scale.gold * eGoldM;

    const mob = this.REALM_MOBS[type];
    if (mob) {
      const hp = Math.round(mob.hp * hpScale);
      const spawnedEnt = {
        type, sprite: mob.sprite, mob, x, y, radius: mob.radius + (elite ? 2 : 0),
        hitOffsetY: mob.radius + 9, speed: mob.speed + Math.min(20, w) + diffSpeedBonus,
        hp, maxHp: hp, armor: mob.armor || 0, range: mob.range || 0,
        damage: Math.round(mob.damage * dmgScale), gold: Math.round(mob.gold * goldScale), crystal: 0,
        isElite: elite, weight: 1,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      };
      if (type === 'spec_catapult') {
        spawnedEnt.damage = Math.max(1,Math.round(spawnedEnt.damage*.65));
        spawnedEnt.siegeX = catSiegeX;
        spawnedEnt.siegeY = catSiegeY;
        spawnedEnt.siegeDist = catSiegeDist;
        spawnedEnt.wheelAngle = 0;
        spawnedEnt.isRolling = true;
        spawnedEnt.prevX = x;
        spawnedEnt.prevY = y;
        spawnedEnt._dustT = 0;
        spawnedEnt._deployed = false;
        spawnedEnt._layoutW = this.width;
        spawnedEnt._layoutH = this.height;
        spawnedEnt._layoutDock = Math.round(this._dockH || 0);
        spawnedEnt.attackCd = 0.85;
      }
      this.enemies.push(spawnedEnt);
      window.BastiCore.V7.spawned(this, spawnedEnt);
      this._recordBestiarySeen(spawnedEnt);
      return;
    }

    if (type === 'boss') {
      const {tier:bossTier,armor:bossArmor,hp,damage:bossDmg} = this.getBossStats(w,scale);
      const bossGold = Math.round(48 * goldScale);

      const bm = this.getWorldBossMeta(this.worldIdx);
      const assets = window.BastiCore.Assets;
      // A sprite is only compatible with its own animation rig.
      const spKey = bm.sprite;
      if (!assets.sprites[spKey]) assets.prepare([spKey]);

      this.enemies.push({
        type: 'boss', sprite: spKey, bossMeta: bm, bossNameKey: bm.nameKey, range: bm.range || 0,
        x, y, radius: 64, hitOffsetY: 79*window.BastiCore.BossMotion.size,
        speed: 31 + Math.min(12, Math.floor(bossTier * 0.8)) + Math.floor(diffSpeedBonus * 0.5),
        hp, maxHp: hp, armor: bossArmor, bossTier, enraged: false, escortSpawned: false,
        damage: bossDmg, gold: bossGold, crystal: this.bossCrystals(w, diffTier),
        isElite: false, weight: 1,
        bossMove: 'weapon', lastBossMove: 'weapon',
        throwCd: 1.1 + Math.random() * 1.1,
        weaponInFlight: false, weaponCatchT: 0,
        bossMoving: false, walkBlend: 0,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      });
    } else if (type === 'brute') {
      const hp = Math.round(62 * hpScale);
      this.enemies.push({
        type: 'brute', sprite: 'enemyBrute', x, y, radius: elite ? 25 : 22, hitOffsetY: 36, speed: 38 + Math.floor(diffSpeedBonus * 0.6),
        hp, maxHp: hp, damage: Math.round(16 * dmgScale), gold: Math.max(5, Math.round(6 * goldScale)), crystal: 0,
        isElite: elite, weight: 1,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      });
    } else if (type === 'necro') {
      const hp = Math.round(46 * hpScale);
      this.enemies.push({
        type: 'necro', sprite: 'enemyNecro', range: 235, x, y, radius: elite ? 21 : 19, hitOffsetY: 28, speed: 46 + Math.floor(diffSpeedBonus * 0.7),
        hp, maxHp: hp, damage: Math.round(14 * dmgScale), gold: Math.max(6, Math.round(7 * goldScale)), crystal: 1 + (diffTier >= 2 ? 1 : 0),
        isElite: elite, weight: 1,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      });
    } else if (type === 'raider') {
      const hp = Math.round(22 * hpScale);
      this.enemies.push({
        type: 'raider', sprite: 'enemyRaider', x, y, radius: elite ? 18 : 16, hitOffsetY: 24, speed: 70 + Math.min(22, w) + diffSpeedBonus,
        hp, maxHp: hp, damage: Math.round(6 * dmgScale), gold: Math.max(3, Math.round(4 * goldScale)), crystal: 0,
        isElite: elite, weight: 1,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      });
    } else {
      const hp = Math.round(28 * hpScale);
      this.enemies.push({
        type: 'skeleton', sprite: 'enemySkeleton', x, y, radius: elite ? 19 : 17, hitOffsetY: 26, speed: 50 + Math.min(20, w) + diffSpeedBonus,
        hp, maxHp: hp, damage: Math.round(7 * dmgScale), gold: Math.max(3, Math.round(3 * goldScale)), crystal: 0,
        isElite: elite, weight: 1,
        hitFlash: 0, slowTimer: 0, freezeTimer: 0, attackCd: 0, wobble: Math.random() * 6, spawnAnim: 0,
        atkState: 'idle', atkT: 0, atkTargetKind: null, atkTargetRing: null, atkHitX: 0, atkHitY: 0, atkAngle: 0, atkCombo: 0, atkHitDone: false, atkHit2Done: false, hitStop: 0
      });
    }
    const spawned=this.enemies[this.enemies.length-1];
    if(type==='boss'){
      this._fitBossFlank(spawned);
      if (this.gameSpeed === 10 && this.isDevModeEnabled()) this.setDevSpeed(1);
      this.hideTutorialHand();
      this._tutLockedTask=null;
      spawned._bossGuideShown=true; this._bossGuide={enemy:spawned,time:0,skill:-1,lockedAt:-1}; this._hideLowHpBannerOnly();
      const tint=this.getEnemyTintId(spawned);
      const assets=window.BastiCore.Assets;
      const source=tint?assets.getTintedCanvas(spawned.sprite,tint):assets.sprites[spawned.sprite]?.canvas;
      if (source) window.BastiCore.BossMotion.prepare(source,spawned.bossMeta.attackStyle);
    }
    this._recordBestiarySeen(spawned);
  },

  getHitY(e) {
    return e.y - (e.airZ || 0) - (e.hitOffsetY || 26) * (e.spawnAnim || 1);
  },

  spawnBonePiece(x, y, kind, baseAngle, speedMult) {
    if (this.bonePieces.length >= 48) {
      if (kind === 'bone' || kind === 'ribs') return;
      this.bonePieces.shift();
    }
    const a = baseAngle + (Math.random() - 0.5) * 2.2;
    const spd = (55 + Math.random() * 85) * (speedMult || 1);
    const maxLife = 0.80 + Math.random() * 0.30;
    this.bonePieces.push({
      x, y,
      z: 6 + Math.random() * 12,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      vz: 115 + Math.random() * 110,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 8),
      kind,
      life: maxLife,
      maxLife
    });
  },

  bossDeathFx: [],
  victoryFx: null,
  _realmOutroTimer: 0,

  _isBehindCitadelForPos(x, y) {
    const activeRings = this.ringWalls ? this.ringWalls.filter(r => r.hp > 0).sort((a, b) => a.rx - b.rx) : [];
    const N = activeRings.length;
    return this._getDepthLayer(x, y, activeRings) < (2 * N + 1);
  },

  _spawnBossDeathFx(e) {
    this.bossDeathFx.push({x:e.x,y:this.getHitY(e),t:0,maxLife:2.45,
      col:e.bossMeta.slashCol,phase:Math.random()*Math.PI});
  },

  _beginRealmOutro() {
    if (this.state !== 'playing') return;
    window.BastiCore.V7.award(this);
    this.state = 'realm_outro';
    this._realmOutroTimer = 2.35;
    // Immediately calm the camera, tower, turrets, and walls — zero twitching!
    this.shakeTime = 0;
    this.shakePower = 0;
    this.bannerTimer = 0;
    this.bannerText = '';
    this.bannerSub = '';
    const stLine = document.getElementById('steward-line');
    if (stLine) stLine.classList.add('hidden');
    this.enemyProjectiles = [];
    this.enemySlashes = [];
    this.bullets = [];
    this.lightnings = [];
    this.pointer.active = false;
    this.pointer.id = null;
    this.cancelPlacement();
    this.clearFocusTarget(false);
    this.hideTutorialHand();
    this.hideSkillTooltip();
    this.hideWorldStageBanner();
    this.collectPendingLoot();
    this.saveActiveRun();
    if (this.player) {
      this.player.recoil = 0;
      this.player.muzzleFlash = 0;
      this.player.hitFlash = 0;
      this.player.citadelPop = 0;
      this.player.corePop = 0;
      this.player.aimLockTimer = 0;
    }
    if (this.turrets) {
      for (const t of this.turrets) { t.recoil = 0; t.pop = 0; }
    }
    if (this.ringWalls) {
      for (const r of this.ringWalls) { r.shake = 0; r.hitFlash = 0; }
    }
    this.updateHUD();

    const sparks = [];
    for (let i = 0; i < 32; i++) {
      const side = (Math.random() - 0.5) * 260;
      sparks.push({
        x: side,
        y: 35 - Math.random() * 90,
        vx: (Math.random() - 0.5) * 52,
        vy: -(55 + Math.random() * 115),
        size: 3 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() < 0.5 ? -1 : 1) * 4,
        col: i % 3 === 0 ? '#fef08a' : (i % 3 === 1 ? '#4ade80' : '#ffffff'),
        delay: Math.random() * 0.45,
        life: 0.75 + Math.random() * 0.55
      });
    }
    const label = window.BastiCore.I18N.lang === 'ru' ? 'МИР ОЧИЩЕН!' : 'REALM CLEARED!';
    this.victoryFx = { t: 0, maxLife: 2.35, label, sparks };
    this.waveFx(0, -40, 24, 260, '#fde047', 0.85, 0.85);
    this.waveFx(0, -40, 10, 185, '#4ade80', 0.65, 0.65);
    if (window.BastiCore.Audio && window.BastiCore.Audio.playChestReward) {
      window.BastiCore.Audio.playChestReward();
    }
  },

  _stepVisualFx(dt) {
    for (let i = this.bossDeathFx.length - 1; i >= 0; i--) {
      const fx = this.bossDeathFx[i];
      fx.t += dt;
      if (fx.t >= fx.maxLife) this.bossDeathFx.splice(i, 1);
    }
    this._stepDeathAnims(dt);
    for (let i = this.bonePieces.length - 1; i >= 0; i--) {
      const bp = this.bonePieces[i];
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.z += bp.vz * dt;
      bp.vz -= 540 * dt;
      if (bp.z <= 0) {
        bp.z = 0;
        if (Math.abs(bp.vz) > 48) {
          bp.vz = -bp.vz * 0.42;
          bp.vx *= 0.68;
          bp.vy *= 0.68;
          bp.vrot *= 0.65;
        } else {
          bp.vz = 0;
          bp.vx *= 0.82;
          bp.vy *= 0.82;
          bp.vrot *= 0.72;
        }
      } else {
        bp.vx *= 0.98;
        bp.vy *= 0.98;
      }
      bp.rot += bp.vrot * dt;
      bp.life -= dt;
      if (bp.life <= 0) this.bonePieces.splice(i, 1);
    }
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].life -= dt;
      if (this.lightnings[i].life <= 0) this.lightnings.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.r = Math.max(0.5, sw.maxR * Math.max(0, 1 - sw.life / Math.max(0.001, sw.maxLife)));
      if (sw.life <= 0) {const list=this.shockwaves;this._shockwavePool.push(list[i]);const last=list.pop();if(i<list.length)list[i]=last;}
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.91; pt.vy *= 0.91;
      pt.rot += 5 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this._particlePool.push(pt);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {const list=this.floatTexts;this._floatTextPool.push(list[i]);const last=list.pop();if(i<list.length)list[i]=last;}
    }
  },

  _stepDeathAnims(dt) {
    for (let i = this.deathAnims.length - 1; i >= 0; i--) {
      const d = this.deathAnims[i];
      if (d.isMeteorLaunch) {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.vz -= 460 * dt;
        if (d.bounceSquash > 0) d.bounceSquash = Math.max(0, d.bounceSquash - dt * 4.5);

        if (d.z <= 0) {
          d.z = 0;
          if ((d.bounces || 0) > 0 && Math.abs(d.vz) > 55) {
            d.bounces--;
            d.vz = -d.vz * 0.34;
            d.vx *= 0.64;
            d.vy *= 0.64;
            d.vrot *= 0.66;
            d.bounceSquash = 1.0;
            this.addParticles(d.x, d.y, '#d6c7a1', 4, 85, 'smoke');
            if (this.shockwaves.length < 44) {
              this.waveFx(d.x, d.y, 4, 24, 'rgba(255,214,130,0.55)', 0.18, 0.18);
            }
          } else {
            d.vz = 0;
            d.vx *= Math.pow(0.06, dt);
            d.vy *= Math.pow(0.06, dt);
            d.vrot *= Math.pow(0.08, dt);
          }
        } else {
          d.vx *= Math.pow(0.76, dt);
          d.vy *= Math.pow(0.76, dt);
          d.trailT = (d.trailT || 0) - dt;
          if (d.trailT <= 0 && d.z > 16 && this.particles.length < this.MAX_PARTICLES) {
            d.trailT = 0.048;
            this.addParticles(d.x, d.y - d.z - 12, Math.random() < 0.55 ? '#fb923c' : '#cbd5e1', 1, 36, Math.random() < 0.55 ? 'dot' : 'smoke');
          }
        }
        d.rot += d.vrot * dt;
        d.life -= dt;
        if (d.life <= 0) this.deathAnims.splice(i, 1);
      } else {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 120 * dt;
        d.vx *= 0.93;
        d.rot += d.vrot * dt;
        d.life -= dt;
        if (d.life <= 0) this.deathAnims.splice(i, 1);
      }
    }
  },

  _drawDeathAnimsPass(ctx, behindFilter) {
    for (const d of this.deathAnims) {
      if (behindFilter !== undefined && !!d.behindCitadel !== behindFilter) continue;
      const t = Math.max(0, d.life / d.maxLife);
      ctx.save();
      if (d.isMeteorLaunch) {
        const z = d.z || 0;
        const alpha = t < 0.28 ? (t / 0.28) : 1;
        const shK = Math.max(0.28, 1 - z / 280);
        ctx.globalAlpha = alpha * 0.42 * shK;
        this.drawShadow(ctx, d.x, d.y + 2, 46 * shK, 18 * shK);

        ctx.globalAlpha = alpha;
        const airSc = 1 + Math.min(0.48, z * 0.0021);
        const sq = d.bounceSquash || 0;
        const sx = airSc * (1 + sq * 0.26) * (d.flipX || 1);
        const sy = airSc * (1 - sq * 0.20);
        this.drawSprite(ctx, d.sprite, d.x, d.y - z, sx, sy, d.rot, t > 0.86, 0, 0, d.tintId !== undefined ? d.tintId : this.getEnemyWorldTintId());
      } else {
        ctx.globalAlpha = t;
        const sc = 0.55 + t * 0.55;
        this.drawSprite(ctx, d.sprite, d.x, d.y, sc, sc, d.rot, t > 0.75, 0, 0, d.tintId !== undefined ? d.tintId : this.getEnemyWorldTintId());
      }
      ctx.restore();
    }
  },

  _drawBossDeathFx(ctx) {
    for(let i=0;i<this.bossDeathFx.length;i++)
      window.BastiCore.BossMotion.explosion(ctx,this.bossDeathFx[i]);
  },

  _drawVictoryFx(ctx) {
    const v = this.victoryFx;
    if (!v) return;
    const t = v.t;
    const u = Math.min(1, t / v.maxLife);

    // Calm golden radial glow around the rock-steady Citadel
    const glowA = u < 0.25 ? (u / 0.25) : Math.max(0.2, 1 - (u - 0.25) * 0.75);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
      window.BastiCore.V7.glow(ctx,'gold',0,-68,240,.42*glowA);







    ctx.restore();

    // Rising celebratory sparkles/confetti
    for (let i = 0; i < v.sparks.length; i++) {
      const sp = v.sparks[i];
      const lt = t - sp.delay;
      if (lt <= 0 || lt >= sp.life) continue;
      const p = lt / sp.life;
      const x = sp.x + sp.vx * lt + Math.sin(lt * 5 + i) * 7;
      const y = sp.y + sp.vy * lt;
      ctx.save();
      ctx.globalAlpha = Math.sin(Math.min(1, p * 4) * Math.PI * 0.5) * (1 - p);
      ctx.translate(x, y);
      ctx.rotate(sp.rot + sp.vrot * lt);
      ctx.fillStyle = sp.col;
      if (i % 2 === 0) {
        ctx.fillRect(-sp.size * 0.65, -sp.size * 0.35, sp.size * 1.3, sp.size * 0.7);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, sp.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp victory callout hovering above the calm tower (appears right after boss explosion!)
    if (t > 0.62) {
      const bIn = Math.min(1, (t - 0.62) / 0.26);
      const ease = 1 - Math.pow(1 - bIn, 3);
      ctx.save();
      ctx.globalAlpha = ease;
      ctx.translate(0, -304 - ease * 10);
      ctx.scale(0.92 + 0.08 * ease, 0.92 + 0.08 * ease);
      ctx.font = '900 32px Rubik, Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#141820';
      ctx.strokeText(v.label, 0, 0);
      ctx.fillStyle = '#fde047';
      ctx.fillText(v.label, 0, 0);
      ctx.restore();
    }
  },

  spawnDeathAnimation(e) {
    const mBlast = this._meteorBlast;
    const wasAirborne = (e.airZ || 0) > 2;
    if (!mBlast && !wasAirborne && e.companion && (this.deathAnims.length >= 12 || this.particles.length >= this.MAX_PARTICLES)) return;
    const outAngle = Math.atan2(e.y, e.x);

    if (e.type === 'boss') {
      this._spawnBossDeathFx(e);
      return;
    }

    if ((mBlast || wasAirborne) && this.deathAnims.length < 52) {
      let vx, vy, vz, z0, rot0, vrot;
      if (mBlast) {
        const dx = e.x - mBlast.x;
        const dy = e.y - mBlast.y;
        const dist = Math.hypot(dx, dy);
        const ang = dist > 3 ? Math.atan2(dy, dx) : (Math.random() * Math.PI * 2);
        const closeness = Math.max(0.18, 1 - Math.min(0.82, dist / Math.max(60, mBlast.r + 36)));
        const heavy = e.type === 'brute' || e.type === 'spec_catapult' || e.type === 'spec_banner';
        const wK = (heavy ? 0.72 : 1.12) * (mBlast.power || 1.0);
        const spd = (115 + closeness * 112 + Math.random() * 38) * wK;
        const dir = dx >= 0 ? 1 : -1;
        vx = Math.cos(ang) * spd;
        vy = Math.sin(ang) * spd * 0.80;
        vz = (205 + closeness * 110 + Math.random() * 36) * wK;
        z0 = Math.max(4, e.airZ || 0);
        rot0 = e.airRot || 0;
        vrot = dir * (2.0 + Math.random() * 1.6);
      } else {
        vx = (e.airVx || 0) * 0.92;
        vy = (e.airVy || 0) * 0.92;
        vz = Math.max(120, (e.airVz || 0) + 65);
        z0 = e.airZ || 4;
        rot0 = e.airRot || 0;
        vrot = e.airVrot || ((Math.random() < 0.5 ? -1 : 1) * 2.4);
      }
      const life = 1.48 + Math.random() * 0.36;
      this.deathAnims.push({
        sprite: e.sprite, type: e.type, tintId: this.getEnemyTintId(e),
        x: e.x, y: e.y, z: z0, flipX: e.lastFlipX || 1,
        behindCitadel: false,
        vx, vy, vz, rot: rot0, vrot,
        bounces: 1, bounceSquash: 0, trailT: 0,
        isMeteorLaunch: true,
        life, maxLife: life
      });
      if (e.type === 'skeleton') {
        const bAng = Math.atan2(vy, vx);
        this.spawnBonePiece(e.x, e.y - 8, 'skull', bAng, 1.55);
        this.spawnBonePiece(e.x, e.y, 'sword', bAng + 0.7, 1.5);
        this.spawnBonePiece(e.x, e.y, 'bone', bAng - 0.8, 1.6);
      }
      this.addParticles(e.x, e.y - z0 - 10, '#fb923c', 5, 145, 'dot');
      return;
    }

    if (e.type === 'skeleton') {
      this.spawnBonePiece(e.x, e.y - 10, 'skull', outAngle, 0.9);
      this.spawnBonePiece(e.x, e.y, 'ribs', outAngle + 0.4, 0.75);
      this.spawnBonePiece(e.x - 4, e.y, 'cape', outAngle - 1.2, 0.85);
      this.spawnBonePiece(e.x + 6, e.y - 2, 'sword', outAngle + 0.9, 1.1);
      this.spawnBonePiece(e.x + 4, e.y + 4, 'shield', outAngle - 0.6, 0.95);
      for (let bi = 0; bi < 3; bi++) {
        this.spawnBonePiece(e.x, e.y, 'bone', outAngle + (bi - 1) * 1.1, 1.05);
      }
      this.addParticles(e.x, e.y, '#e2e8f0', 6, 95, 'smoke');
      return;
    }

    const push = 42 + Math.random() * 28;
    this.deathAnims.push({
      sprite: e.sprite, type: e.type, tintId: this.getEnemyTintId(e), x: e.x, y: e.y,
      behindCitadel: this._isBehindCitadelForPos(e.x, e.y),
      vx: Math.cos(outAngle) * push, vy: Math.sin(outAngle) * push - 28,
      rot: 0, vrot: (Math.random() < 0.5 ? -1 : 1) * 5.4,
      life: 0.44, maxLife: 0.44
    });

    if (e.mob) {
      const m = e.mob;
      const y = e.y - 12;
      const burst = e.type === 'mob_w4' || e.type === 'mob_w5' || e.type === 'mob_w10';
      this.addParticles(e.x, y, m.color, burst ? 12 : 7, burst ? 135 : 105, m.debris);
      this.addParticles(e.x, y, m.accent, 5, 145, m.debris === 'shard' ? 'shard' : 'dot');
      if ((burst || e.range) && this.shockwaves.length < 32) {
        this.waveFx(e.x, y, 4, e.type === 'mob_w5' ? 45 : 32, m.color, 0.21, 0.21);
      }
    } else if (e.type === 'raider') {
      this.addParticles(e.x, e.y, '#312e81', 10, 95, 'smoke');
      this.addParticles(e.x, e.y, '#e2e8f0', 5, 150, 'shard');
    } else if (e.type === 'brute') {
      this.addParticles(e.x, e.y, '#94a3b8', 11, 140, 'shard');
      this.waveFx(e.x, e.y, 6, 38, 'rgba(203,213,225,0.65)', 0.25, 0.25);
    } else if (e.type === 'necro') {
      this.waveFx(e.x, e.y, 6, 48, '#c084fc', 0.3, 0.3);
      this.addParticles(e.x, e.y, '#d8b4fe', 14, 145, 'dot');
    }
  },

  damageEnemy(e, index, dmg, isCrit, color, pierce=false) {
    if(!e||e.hp<=0||index<0)return false;
    const boss=e.type==='boss',strong=boss||e.isElite;
    dmg*= (1+this.buff('all')+(strong?this.buff('elite'):0)+(boss?this.buff('boss'):0)+
      (strong||e.type==='spec_catapult'||e.type==='spec_banner'?.22*this.card('boss_slayer'):0))*(e.aura?.85:1);
    if(isCrit&&Math.random()<.12*this.card('gold_crit')){
      this.creditLoot('gold',1);this.addFloatText(e.x,e.y-50,'+1 G','#ffd151',false);
      window.BastiCore.V7.spawnFx(this,'gold_star',e.x,this.getHitY(e));
    }
    let finalDmg = dmg;
    if (!pierce && e.armor > 0) {
      finalDmg = Math.max(1, Math.round(dmg * (1 - e.armor)));
    }
    // Limit only burst damage. Slower builds bank unused damage so isolated
    // critical hits and upgrades retain their value below the pace limit.
    const _turretCnt = this.getBuiltTurretCount();
    const _stageNow = Math.floor((Math.max(1, this.wave || 1) - 1) / 10) + 1;
    if (boss && _stageNow <= 25) {
      const base = 15 + Math.min(_stageNow - 1, 6) * .5 + Math.max(0, _stageNow - 7) * .25;
      const seconds = base * this.bossPaceFactor(_stageNow);
      if (_stageNow > 10) finalDmg = Math.max(1, Math.round(finalDmg * .92));
      const elapsed = e._bossAge || 0;
      if (elapsed < seconds) {
        const floorHp = Math.ceil(e.maxHp * .97 * (1 - elapsed / seconds));
        finalDmg = Math.min(finalDmg, e.hp - floorHp);
        if (finalDmg <= 0) return false;
      }
    } else if (!boss && e.type !== 'spec_goblin' && this.player) {
      const _d2 = e.x * e.x + e.y * e.y;
      // B) С 4-го мира мобы на самом краю экрана слегка крепче, чтобы успевать подойти в бой
      if (_stageNow >= 4 && _d2 > 335 * 335) {
        finalDmg = Math.max(1, Math.round(finalDmg * 0.86));
      }
      // C) При красной тревоге от обычных мобов (<= 25% HP и нет босса) пушки дают отпор ближней орде
      if (_turretCnt >= 1 && this.player.hp <= this.player.maxHp * 0.25 && _d2 < 235 * 235 && !this.enemies.some(o => o.type === 'boss' && o.hp > 0)) {
        finalDmg = Math.max(1, Math.round(finalDmg * 1.65));
      }
    }
    e.hp -= finalDmg;
    e.hitFlash = e.type === 'boss' ? this.BOSS_HIT_DURATION : 0.07;
    /* V171_BOSS_HIT_FX */
    if (boss && e.hp > 0) {
      e.hitCrit = isCrit ? 1 : Math.max(0, (e.hitCrit || 0) * 0.45);
      const nowMs = performance.now();
      if (!e._hitSparkMs || nowMs - e._hitSparkMs >= 58) {
        e._hitSparkMs = nowMs;
        if (!e._hitSparks) e._hitSparks = [];
        if (e._hitSparks.length >= 5) e._hitSparks.shift();
        const maxL = isCrit ? 0.21 : 0.15;
        e._hitSparks.push({
          lx: 84 + Math.random() * 44,
          ly: 68 + Math.random() * 64,
          ang: (Math.random() - 0.5) * 1.4,
          sz: isCrit ? 10.5 : 7.2,
          col: color || (isCrit ? '#ffe46b' : '#fff1b8'),
          crit: !!isCrit,
          life: maxL,
          maxLife: maxL
        });
      }
    }
    this._recordBestiaryHit(e);

    if (isCrit && window.BastiCore.SDK.data && window.BastiCore.SDK.data.stats) {
      window.BastiCore.SDK.data.stats.totalCrits = (window.BastiCore.SDK.data.stats.totalCrits || 0) + 1;
    }

    if (e.hp > 0) {
      window.BastiCore.Audio.playHitTick(isCrit);

      // Механики усиленного босса: призыв эскорта на 50% HP (с 5-й волны) + Ярость на 40% HP!
      if (e.type === 'boss') {
        if (!e.escortSpawned && e.hp <= e.maxHp * 0.50 && this.wave >= 10) {
          e.escortSpawned = true;
          const cnt = Math.max(0, Math.min((this._getMaxActiveEnemies ? this._getMaxActiveEnemies() : this.MAX_ACTIVE_ENEMIES) - this.enemies.length, 5, 2 + Math.floor((e.bossTier || 2) / 3)));
          this.waveTotal += cnt;
          this.waveFx(e.x, e.y, 16, 110, '#c084fc', 0.40, 0.40);
          for (let s = 0; s < cnt; s++) {
            // Summon in a fan behind the boss, clear of its feet and the wall.
            const ang = Math.atan2(e.y, e.x) + (s - (cnt-1)/2) * .63;
            this.spawnEnemy(s % 2 === 0 ? 'raider' : 'skeleton', false, {
              x: e.x + Math.cos(ang) * 104,
              y: e.y + Math.sin(ang) * 104
            });
          }
        }
        if (!e.enraged && e.hp <= e.maxHp * 0.40) {
          e.enraged = true;
          const emperor = e.bossMeta.attackStyle === 'voidBlade';
          e.speed = Math.round(e.speed * (emperor ? 1.42 : 1.26));
          if (emperor) {
            this.triggerShake(6, 0.22);
            this.addParticles(e.x, e.y - 48, '#da8afb', 22, 185, 'shard');
          }
          this.waveFx(e.x, e.y, 18, 135, emperor ? '#de86fa' : '#ef4444', 0.46, 0.46);
          this.addFloatText(e.x, e.y - 165, window.BastiCore.I18N.t('boss_enrage_fx'), '#fb7185', true);
        }
      } else if (!(e.freezeTimer > 0)) {
        // Замороженных врагов НЕ отбрасываем назад
        const dist = Math.hypot(e.x, e.y) || 1;
        const push = e.type === 'brute' ? 1.8 : 3.6;
        e.x += (e.x / dist) * push;
        e.y += (e.y / dist) * push;
        if (e.type === 'spec_catapult') this._containCatapult(e);
      }
    }

    const topOff = e.type === 'boss' ? 146*window.BastiCore.BossMotion.size : (e.radius + 24);
    this.addFloatText(e.x + (Math.random() - 0.5) * 14, e.y - topOff, this.formatNum(finalDmg) + (isCrit ? '!' : ''), color || (isCrit ? '#fde047' : '#ffffff'), isCrit);
    if (e.hp <= 0) {
      this.onEnemyKilled(e);
      this.enemies.splice(index, 1);
      return true;
    }
    return false;
  },

  onEnemyKilled(e) {
    window.BastiCore.V7.killed(this,e);
    if (this._hoverEnemy === e) this._hoverEnemy = null;
    if(this._bossGuide?.enemy===e){
      this._bossGuide=null;
      this.hideTutorialHand();
    }
    if (this.focusTarget === e) {
      this._spawnFocusFadeFx(e.x, this.getHitY(e), e.radius, false);
      this.focusTarget = null;
    }
    const wgt = e.weight || 1;
    this.kills += wgt;
    if (!e.companion) this.rewardKills += wgt;
    this._recordBestiaryKill(e);
    const sdk = window.BastiCore.SDK.data;
    if (sdk && sdk.stats) {
      sdk.stats.totalKills = (sdk.stats.totalKills || 0) + wgt;
      if (this.kills > (sdk.stats.bestKills || 0)) sdk.stats.bestKills = this.kills;
    }

    if (e.type === 'boss') {
      window.BastiCore.Audio.playMusic('world_' + (this.worldIdx + 1));
      this._runBossKills = (this._runBossKills || 0) + 1;

      if (sdk && sdk.stats) sdk.stats.totalBosses = (sdk.stats.totalBosses || 0) + 1;
      if (!window.BastiCore.BossMotion.reduce.matches) this.triggerShake(4, .14);
      window.BastiCore.SDK.save();
    }
    if(!e.mob?.id)this.waveSlain += wgt;
    this.spawnDeathAnimation(e);
    if(!e.mob?.id)window.BastiCore.Audio.playEnemyDeath(e.type);

    if (this.pickups.length < 36) {
      this.pickups.push({ kind: 'gold', x: e.x, y: e.y, val: e.gold, age: 0 });
    } else {
      const gpk = this.pickups.find(pk => pk.kind === 'gold');
      if (gpk) gpk.val += e.gold;
      else {
        this.creditLoot('gold', e.gold);
      }
    }

    const luckMult = this.getMetaCrystalLuckMult()*(1+this.buff('gem'));
    const dropCh = Math.min(0.45, 0.08 + this.getMetaLevel('crystalLuck') * 0.035);
    if (!e.companion && (e.crystal > 0 || Math.random() < dropCh*(this.waveEvent===3?2:1))) {
      // Half as many waves. Keep ordinary crystal income per world comparable.
      const amount = Math.max(1, Math.round(Math.max(1, e.crystal) * luckMult));
      const cVal = e.type === 'spec_goblin' ? e.crystal : e.type === 'boss' ? amount : 2 * amount;
      if (this.pickups.length < 44) {
        this.pickups.push({ kind: 'crystal', x: e.x + 8, y: e.y - 6, val: cVal, age: 0 });
      } else {
        const cpk = this.pickups.find(pk => pk.kind === 'crystal');
        if (cpk) cpk.val += cVal;
        else {
          this.creditLoot('crystal', cVal);
        }
      }
    }

    if (e.type === 'boss' || this.kills % 5 === 0) {
      this.checkAchievements(false);
    }
    if (!e.companion && this.rewardKills % 15 === 0) window.BastiCore.SDK.save();
    // AoE kills in the same frame need only one DOM update.
    if (!this._killHudPending) {
      this._killHudPending = true;
      requestAnimationFrame(() => {
        this._killHudPending = false;
        if (this.state === 'playing') this.updateHUD();
      });
    }
  },

  applyDamageToCitadel(dmg, attacker, isRanged) {
    const p = this.player;
    if (this.state !== 'playing' || p.invulnTimer > 0) return;
    const isBossHit = !!(attacker && attacker.type === 'boss');
    const stageNow = Math.floor((Math.max(1, this.wave || 1) - 1) / 10) + 1;
    const earlyDrama = isBossHit && this.isEarlyBossDrama(attacker);
    const builtCount = this.getBuiltTurretCount();
    const hasAll4Turrets = builtCount >= 4;
    const hasAnyTurret = builtCount >= 1;
    const bossAlive = isBossHit || (this.enemies && this.enemies.some(o => o && o.type === 'boss' && o.hp > 0));

    if (isBossHit && stageNow <= 25) {
      // Only direct attacks on the keep build pressure. Walls have their own ramp.
      const hits = attacker.keepHits || 0;
      attacker.keepHits = hits + 1;
      if (stageNow >= 17) {
        const scale = 1310 + 5 * (this.wave - 161);
        dmg = dmg / (1 + dmg / scale);
      }
      dmg *= 1 + Math.min(.60, hits * .09);
    } else if (attacker) {
      attacker.siegeHits = (attacker.siegeHits || 0) + 1;
      const rampM = isBossHit
        ? (1 + Math.min(1.8, (attacker.siegeHits - 1) * 0.11))
        : (1 + Math.min(1.1, Math.max(0, attacker.siegeHits - 3) * 0.06));
      dmg *= rampM;
    }

    if (earlyDrama) {
      attacker._bossEngaged = true;
      dmg *= .80;
    } else if (isBossHit && stageNow >= 4) {
      // С 4-го мира пробивной урон боссов, усиливающийся после 7-го и 10-го мира (до 6.8% на Мире 25)
      const crushPct = Math.min(0.068, 0.015 + (stageNow - 4) * 0.0018 + Math.max(0, stageNow - 9) * 0.0012);
      dmg += (p.maxHp + (p.maxShield || 0)) * crushPct;
    } else if (!isBossHit && stageNow >= 4 && p.hp > p.maxHp * 0.28) {
      // С 4-го мира обычные враги ощутимо давят на Цитадель без нечестного ваншота
      const gnawPct = Math.min(0.010, 0.0036 + (stageNow - 4) * 0.00030);
      dmg += p.maxHp * gnawPct;
    }

    if (isBossHit && stageNow <= 25) {
      // First hit: at most 8% in world 1, 14% in world 11, 18% in world 25.
      const opening = .08 + Math.min(10, stageNow - 1) * .006 + Math.max(0, stageNow - 11) * .04 / 14;
      const pressure = Math.min(.04, (attacker.keepHits - 1) * .008);
      dmg = Math.min(dmg, Math.floor(p.maxHp * (opening + pressure))) * this.bossSiegeFactor(stageNow);
    }
    dmg = Math.max(1, Math.round(dmg));
    p.woundTimer = Math.max(p.woundTimer || 0, isBossHit ? 2.6 : 1.6);
    if (p.shield > 0) {
      const shMul = isBossHit ? 1.35 : 1.0;
      const shieldEffDmg = Math.round(dmg * shMul);
      const abs = Math.min(p.shield, shieldEffDmg);
      p.shield -= abs;
      if (p.shield <= 0) window.BastiCore.V7.shield(this);
      dmg = Math.max(0, Math.round((shieldEffDmg - abs) / shMul));
      this.shieldHitFlash = 1.0;
      if (!isBossHit) window.BastiCore.Audio.playHitWall(true);
      const ax = attacker ? attacker.x * 0.8 : 0;
      const ay = attacker ? attacker.y * 0.8 : 0;
      this.addParticles(ax, ay, '#38bdf8', 7, 100);
    }
    if (dmg > 0) {
      if (earlyDrama && hasAll4Turrets) {
        const safeFloor = Math.min(p.hp, Math.max(1, Math.ceil(p.maxHp * 0.08)));
        p.hp = Math.max(safeFloor, p.hp - dmg);
      } else if (!isBossHit && !bossAlive && hasAnyTurret) {
        // На обычных волнах (без босса) мобы не добивают до 0 при купленных пушках
        const mobFloor = Math.max(1, Math.ceil(p.maxHp * 0.15));
        if (p.hp <= mobFloor) {
          // На пороге — обычный моб не добивает и не хилит
        } else if (p.hp <= p.maxHp * 0.30 || (p.hp - dmg) < mobFloor) {
          const rem = Math.max(0, p.hp - mobFloor);
          const stepDmg = rem > 0 ? Math.min(dmg, Math.max(1, Math.floor(rem * 0.28))) : 0;
          p.hp = Math.min(p.hp, Math.max(mobFloor, p.hp - stepDmg));
        } else {
          p.hp -= dmg;
        }
      } else {
        // Босс при < 4 башнях, боссы с 4-го мира и игра без пушек — честный урон до 0 HP!
        p.hp -= dmg;
      }
      p.hitFlash = 0.16;
      if (p.hp > 0 && p.hp <= p.maxHp * 0.50 && window.BastiCore.SDK?.pkb && !window.BastiCore.SDK._pkbRewardedCanShow) window.BastiCore.SDK.refreshAdAvailability?.();
      if (!isBossHit) window.BastiCore.Audio.playHitWall(false);
      this.triggerShake(5, 0.15);
      const idx = (!isRanged && attacker && attacker.type !== 'necro' && attacker.hp > 0) ? this.enemies.indexOf(attacker) : -1;
      if (idx !== -1 && p.thorns > 0) {
        this.damageEnemy(attacker, idx, p.thorns*(1+this.buff('thorn')), false, '#fb923c');
      }
      if (p.hp <= 0) {
        p.hp = 0;
        this._lastDefeatByBossIncomplete = !!(bossAlive && builtCount < 4);
        this._lastDefeatTurretCount = builtCount;
        this.updateHUD();
        if (!this._reviveUsedThisRun && window.BastiCore.SDK.canShowRewarded && window.BastiCore.SDK.canShowRewarded()) {
          this.openReviveOffer();
        } else {
          this.triggerGameOver();
        }
        return;
      }
    }
    this.updateHUD();
  },

  addParticles(x, y, color, count, speed, shape) {
    const crowdScale = this.enemies.length > 45 ? 0.45 : (this.enemies.length > 25 ? 0.70 : 1);
    const n = Math.max(1, Math.round(count * crowdScale));
    const cap = this.MAX_PARTICLES || 110;
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= cap) {
        const recycled = this.particles.shift();
        this._particlePool.push(recycled);
      }
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      const pt = this._particlePool.pop() || {};
      pt.x = x; pt.y = y;
      pt.vx = Math.cos(a) * v; pt.vy = Math.sin(a) * v;
      pt.size = shape === 'smoke' ? (5 + Math.random() * 5) : (2.5 + Math.random() * 3.2);
      pt.rot = Math.random() * Math.PI * 2;
      pt.shape = shape || 'dot';
      pt.color = color;
      pt.life = 0.24 + Math.random() * 0.24;
      pt.maxLife = 0.48;
      this.particles.push(pt);
    }
  },

  addFloatText(x, y, text, color, isCrit) {
    if (this.floatTexts.length >= 42) {
      if (!isCrit && this.enemies.length > 35) return;
      this._floatTextPool.push(this.floatTexts.shift());
    }
    const ft=this._floatTextPool.pop()||{};
    ft.x=x;ft.y=y;ft.text=text;ft.color=color;ft.isCrit=isCrit;ft.life=ft.maxLife=.56;
    this.floatTexts.push(ft);
  },

  triggerShake(power, duration) {
    const raw = Math.max(0, power || 0);
    const p = raw <= 3.0 ? raw * 0.75 : Math.min(3.4, 2.25 + (raw - 3.0) * 0.12);
    const d = Math.min(0.24, Math.max(0, duration || 0) * 0.78);
    if (p <= 0.1 || d <= 0.01) return;
    this.shakePower = Math.max(this.shakeTime > 0 ? this.shakePower : 0, p);
    this.shakeTime = Math.max(this.shakeTime, d);
    this.shakeMaxTime = Math.max(this.shakeTime, 0.05);
  },

  _ENEMY_ATK_CFG: {
    skeleton: { windup: 0.26, strike: 0.14, recover: 0.28, cooldown: 0.27, hitT: 0.31 },
    raider:   { windup: 0.17, strike: 0.25, recover: 0.22, cooldown: 0.18, hitT: 0.21, hit2T: 0.34 },
    brute:    { windup: 0.48, strike: 0.16, recover: 0.36, cooldown: 0.40, hitT: 0.54 },
    necro:    { windup: 0.46, strike: 0.18, recover: 0.32, cooldown: 0.39, hitT: 0.51 },
    axe:       {windup:.50, strike:.25, recover:.34, cooldown:.27, hitT:.62},
    khopesh:   {windup:.34, strike:.44, recover:.28, cooldown:.26, hitT:.46, hit2T:.67},
    hammer:    {windup:.64, strike:.24, recover:.40, cooldown:.24, hitT:.76},
    staff:     {windup:.54, strike:.22, recover:.32, cooldown:.28, hitT:.64},
    greatsword:{windup:.50, strike:.28, recover:.34, cooldown:.24, hitT:.64},
    boss:     { windup: 0.46, strike: 0.18, recover: 0.36, cooldown: 0.24, hitT: 0.53 },
    mob_w1:   { windup: 0.20, strike: 0.13, recover: 0.21, cooldown: 0.29, hitT: 0.26 },
    mob_w2:   { windup: 0.16, strike: 0.12, recover: 0.19, cooldown: 0.26, hitT: 0.22 },
    mob_w3:   { windup: 0.26, strike: 0.22, recover: 0.24, cooldown: 0.22, hitT: 0.37 },
    mob_w4:   { windup: 0.34, strike: 0.24, recover: 0.33, cooldown: 0.28, hitT: 0.46 },
    mob_w5:   { windup: 0.19, strike: 0.18, recover: 0.22, cooldown: 0.24, hitT: 0.28 },
    mob_w6:   { windup: 0.15, strike: 0.14, recover: 0.20, cooldown: 0.24, hitT: 0.22 },
    mob_w7:   { windup: 0.39, strike: 0.17, recover: 0.36, cooldown: 0.37, hitT: 0.47 },
    mob_w8:   { windup: 0.18, strike: 0.32, recover: 0.22, cooldown: 0.18, hitT: 0.26, hit2T: 0.42 },
    mob_w9:   { windup: 0.37, strike: 0.18, recover: 0.29, cooldown: 0.36, hitT: 0.43 },
    mob_w10:  { windup: 0.21, strike: 0.19, recover: 0.23, cooldown: 0.24, hitT: 0.30 },
    crystal:  { windup: 0.62, strike: 0.24, recover: 0.38, cooldown: 0.26, hitT: 0.74 },
    trident:  { windup: 0.42, strike: 0.20, recover: 0.32, cooldown: 0.28, hitT: 0.52 },
    scythe:   { windup: 0.34, strike: 0.42, recover: 0.28, cooldown: 0.22, hitT: 0.45, hit2T: 0.66 },
    radiance: { windup: 0.55, strike: 0.20, recover: 0.29, cooldown: 0.26, hitT: 0.62 },
    voidBlade:{ windup: 0.50, strike: 0.24, recover: 0.32, cooldown: 0.22, hitT: 0.62 },
    sapSmash: {windup: 0.56, strike: 0.24, recover: 0.34, cooldown: 0.28, hitT: 0.68},
    mob_w11: {windup: 0.25, strike: 0.18, recover: 0.23, cooldown: 0.24, hitT: 0.34},
    piston: {windup: 0.64, strike: 0.22, recover: 0.38, cooldown: 0.26, hitT: 0.74},
    mob_w12: {windup: 0.39, strike: 0.19, recover: 0.27, cooldown: 0.3, hitT: 0.48},
    sporeCast: {windup: 0.50, strike: 0.22, recover: 0.32, cooldown: 0.32, hitT: 0.61},
    mob_w13: {windup: 0.26, strike: 0.22, recover: 0.25, cooldown: 0.25, hitT: 0.37},
    boneBite: {windup: 0.36, strike: 0.24, recover: 0.26, cooldown: 0.27, hitT: 0.46},
    mob_w14: {windup: 0.16, strike: 0.18, recover: 0.2, cooldown: 0.21, hitT: 0.24},
    crescent: {windup: 0.41, strike: 0.44, recover: 0.28, cooldown: 0.21, hitT: 0.52, hit2T: 0.73},
    mob_w15: {windup: 0.29, strike: 0.26, recover: 0.24, cooldown: 0.24, hitT: 0.39},
    guandao: {windup: 0.46, strike: 0.30, recover: 0.32, cooldown: 0.24, hitT: 0.61},
    mob_w16: {windup: 0.24, strike: 0.23, recover: 0.22, cooldown: 0.21, hitT: 0.33},
    quake: {windup: 0.68, strike: 0.25, recover: 0.40, cooldown: 0.26, hitT: 0.80},
    mob_w17: {windup: 0.4, strike: 0.24, recover: 0.3, cooldown: 0.28, hitT: 0.52},
    prismTwin: {windup: 0.58, strike: 0.24, recover: 0.34, cooldown: 0.32, hitT: 0.66},
    mob_w18: {windup: 0.18, strike: 0.32, recover: 0.22, cooldown: 0.18, hitT: 0.26, hit2T: 0.42},
    tempestBolt: {windup: 0.48, strike: 0.20, recover: 0.34, cooldown: 0.32, hitT: 0.56},
    mob_w19: {windup: 0.34, strike: 0.19, recover: 0.28, cooldown: 0.35, hitT: 0.42},
    auroraNova: {windup: 0.49, strike: 0.32, recover: 0.32, cooldown: 0.24, hitT: 0.64},
    mob_w20: {windup: 0.27, strike: 0.23, recover: 0.23, cooldown: 0.22, hitT: 0.37},
    petalCut: {windup: .34, strike: .40, recover: .30, cooldown: .29, hitT: .43, hit2T: .65},
    mob_w21: {windup: .19, strike: .15, recover: .23, cooldown: .27, hitT: .25},
    jadeVenom: {windup: .48, strike: .24, recover: .35, cooldown: .33, hitT: .60},
    mob_w22: {windup: .36, strike: .21, recover: .27, cooldown: .34, hitT: .45},
    bellCrash: {windup: .58, strike: .32, recover: .32, cooldown: .22, hitT: .73},
    mob_w23: {windup: .40, strike: .22, recover: .28, cooldown: .26, hitT: .50},
    thornCleave: {windup: .50, strike: .32, recover: .30, cooldown: .28, hitT: .64},
    mob_w24: {windup: .23, strike: .33, recover: .24, cooldown: .21, hitT: .29, hit2T: .48},
    sunfall: {windup: .51, strike: .38, recover: .30, cooldown: .20, hitT: .67},
        spec_catapult:{windup:.70,strike:.24,recover:.44,cooldown:2.35,hitT:.78},
    mob_w25: {windup: .24, strike: .19, recover: .24, cooldown: .23, hitT: .32},
  },
  _enemyAttackConfig(e) {
    const base = (e.bossMeta && this._ENEMY_ATK_CFG[e.bossMeta.attackStyle]) ||
      this._ENEMY_ATK_CFG[e.type] || this._ENEMY_ATK_CFG.skeleton;
    if (e.type === 'boss' && e.bossMove && e.bossMove !== 'weapon' && window.BastiCore.BossMotion?.getMoveCfg) {
      return window.BastiCore.BossMotion.getMoveCfg(e.bossMeta.attackStyle, e.bossMove, base);
    }
    return base;
  },

  _enemyAttackRate(e) {
    if (e.type !== 'boss') return 1;
    const pace = this.wave >= 21 ? 1.08 : 1;
    if (!e.enraged) return pace;
    return pace * (e.bossMeta.attackStyle === 'voidBlade' ? 1.55 : 1.25);
  },
  _poseBuf: { ox: 0, oy: 0, sx: 1, sy: 1, rot: 0, shadowScale: 1, castGlow: 0, glintAlpha: 0 },

  _spawnEnemySlash(x, y, ang, radius, sweep, color, innerColor, thickness, life, dir, behindCitadel) {
    if (this.enemySlashes.length >= 45) this.enemySlashes.shift();
    this.enemySlashes.push({
      x, y, ang, radius, sweep, color, innerColor, thickness,
      life, maxLife: life, dir: dir || 1, behindCitadel: !!behindCitadel
    });
  },

  _beginEnemyAttack(e, targetKind, targetRing, hitX, hitY, forcedMove) {
    if (e.type === 'boss') {
      const style = e.bossMeta && e.bossMeta.attackStyle;
      if (forcedMove) {
        e.bossMove = forcedMove;
      } else if (window.BastiCore.BossMotion?.pickCloseMove) {
        e.bossMove = window.BastiCore.BossMotion.pickCloseMove(e, style);
      } else {
        e.bossMove = 'weapon';
      }
    }
    e.atkState = 'windup';
    e.atkT = 0;
    e.atkTargetKind = targetKind;
    e.atkTargetRing = targetRing || null;
    e.atkHitX = hitX;
    e.atkHitY = hitY;
    e.atkAngle = Math.atan2(hitY - e.y, hitX - e.x);
    e.atkHitDone = false;
    e.atkHit2Done = false;
  },

  _executeEnemyStrike(e, hitNum) {
    const ux = Math.cos(e.atkAngle);
    const uy = Math.sin(e.atkAngle);
    const hx = e.atkHitX;
    const hy = e.atkHitY;
    const crowded = this.enemies.length > 55;
    if(e.type==='spec_sapper'){
      e.detonated=true;
      if(this.focusTarget===e)this.clearFocusTarget(false);
      if(this._hoverEnemy===e)this._hoverEnemy=null;
      if(e.atkTargetKind==='ring')this.damageRingWall(e.atkTargetRing,e.damage*3.5,e,hx,hy,true);
      else this.applyDamageToCitadel(Math.round(e.damage*2.0),e,true);
      e.hp=0;this.spawnDeathAnimation(e);
      const si=this.enemies.indexOf(e);if(si!==-1)this.enemies.splice(si,1);
      window.BastiCore.Audio.special(e.type,1);this.waveFx(hx,hy,8,105,'#ff8530',.38,.38);
      return this.state==='playing';
    }

    if (e.type === 'necro' || !!e.mob?.range) {
      const light = !!e.mob?.range;
      const color = light ? e.mob.color : '#c084fc';
      const flipX = (hx - e.x) < -2 ? -1 : 1;
      const { x: sx, y: sy } = this._weaponPoint(e, this._getEnemyAnimPose(e), flipX);
      const ty = hy - 10;
      const siege=e.type==='spec_catapult';
      const dist = Math.hypot(hx - sx, ty - sy) || 1;
      const dur = siege ? Math.max(0.88, Math.min(1.25, dist / 460)) : Math.max(0.24, Math.min(0.48, dist / 285));
      const arc = siege ? Math.max(125, Math.min(185, dist * 0.28 + 18)) : Math.min(28, 12 + dist * 0.08);
      if (this.enemyProjectiles.length >= 40) this.enemyProjectiles.shift();
      this.enemyProjectiles.push({
        kind: siege ? 'catapult_fireball' : 'orb',
        sx, sy, tx: hx, ty, x: sx, y: sy, t: 0, dur, arc,
        dmg: e.damage, targetKind: e.atkTargetKind, ring: e.atkTargetRing,
        attacker: e, radius: siege ? 15 : (light ? 6 : 7),
        col: siege ? '#ff6b1a' : color,
        glowCol: siege ? 'rgba(255, 118, 28, 0.48)' : (light ? color + '66' : 'rgba(168, 85, 247, 0.42)'),
        trailCol: siege ? '#ffd942' : (light ? e.mob.accent : '#e879f9'),
        coreCol: siege ? '#fff3a1' : '#fdf4ff',
        trail: siege ? [{ x: sx, y: sy }] : null,
        rot: 0, vrot: flipX * 5.4, sparkT: 0
      });
      if (siege) {
        // Short wood-chip / smoke puff at the crossbar stop right as the boulder launches!
        this.addParticles(sx, sy + 6, '#e2e8f0', crowded ? 2 : 5, 78, 'smoke');
        this.addParticles(sx, sy, '#ff9c2e', crowded ? 2 : 5, 105, 'shard');
        window.BastiCore.Audio.special(e.type, 2);
      } else {
        if (!crowded) this.addParticles(sx, sy, color, 4, 80);
        window.BastiCore.Audio.playNecroCast();
      }
      return true;
    }

    if (e.atkTargetKind === 'ring') {
      if (!e.atkTargetRing || e.atkTargetRing.hp <= 0) return false;
    }

    // Точка середины клинка ближе к стене, чтобы удар визуально бил точно в кладку при чистой дистанции ног
    const midX = e.x + (hx - e.x) * 0.52;
    const midY = (e.y - 20) + (hy - (e.y - 20)) * 0.52;

    // Both hits share one damage budget, even for an odd attack value.
    const combo = !!this._enemyAttackConfig(e).hit2T;
    // A split one-point attack must not deal a second point on the combo hit.
    if (combo && e.damage === 1 && hitNum === 2) return true;
    const dealDmg = combo ? Math.floor((e.damage + (hitNum === 1 ? 1 : 0)) / 2) : e.damage;
    if(e.atkTargetKind==='ally' && !e.bossMeta)return window.BastiCore.Allies.strike(this,e,dealDmg);
    const slashBehind = e.atkTargetKind === 'ring' && e.atkTargetRing
      ? (e.y < e.atkTargetRing.cy + 8)
      : (e.y < 26);

    if (e.mob) {
      const m = e.mob;
      const dir = hitNum === 2 ? -1 : 1;
      const sting = e.type === 'mob_w2' || e.type === 'mob_w6';
      const heavy = e.type === 'mob_w7' || e.type === 'mob_w12' || e.type === 'mob_w23';
      if (e.type !== 'mob_w4') {
        this._spawnEnemySlash(midX, midY, e.atkAngle + (combo ? dir * 0.35 : 0),
          heavy ? 34 : 26, sting ? 0.58 : (combo ? 1.15 : 1.72), m.color, m.accent,
          heavy ? 11 : 6, sting ? 0.10 : 0.16, dir, slashBehind);
      }
      if ((heavy || e.type === 'mob_w4' || e.type === 'mob_w10') && this.shockwaves.length < 32) {
        this.waveFx(hx, hy - 4, 4, 30, m.color, 0.20, 0.20);
      }
      if (heavy) e.hitStop = 0.045;
      this.addParticles(hx, hy - 8, m.color, crowded ? 2 : (e.type === 'mob_w4' ? 8 : 4), 108, m.debris);
    } else if (e.type === 'raider') {
      const dir = hitNum === 2 ? -1 : 1;
      const angShift = hitNum === 2 ? -0.34 : 0.34;
      this._spawnEnemySlash(midX, midY, e.atkAngle + angShift, 28, 1.65,
        hitNum === 2 ? '#e879f9' : '#c084fc', '#ffffff', 6.5, 0.14, dir, slashBehind);
      if (!crowded) this.addParticles(hx, hy - 8, '#e879f9', 3, 88);
    } else if (e.type === 'brute') {
      this._spawnEnemySlash(hx - ux * 6, hy - 14 - uy * 6, e.atkAngle, 36, 2.2, '#f59e0b', '#fef08a', 10, 0.19, 1, slashBehind);
      this.addParticles(hx, hy - 4, '#d6d3d1', crowded ? 4 : 7, 130, 'shard');
      if (this.shockwaves.length < 32) {
        this.waveFx(hx, hy - 2, 8, crowded ? 26 : 36, '#cbd5e1', 0.22, 0.22);
      }
      e.hitStop = 0.055;
      this.triggerShake(2.2, 0.09);
    } else if (e.type === 'boss') {
      const bm = e.bossMeta || this.WORLD_BOSSES[0];
      const style = bm.attackStyle;
      const flipX = hx - e.x < -2 ? -1 : 1;

      // 1) Дальний бросок оружия с сальто (Мир 5+, только издалека!)
      if (e.bossMove === 'throwWeapon') {
        const poseNow = this._getEnemyAnimPose(e);
        const { x: sx, y: sy } = this._weaponPoint(e, poseNow, flipX);
        const tx = e.atkTargetKind === 'citadel' ? 0 : hx;
        const ty = e.atkTargetKind === 'citadel' ? -52 : hy - 14;
        const dist = Math.hypot(tx - sx, ty - sy) || 1;
        const assets = window.BastiCore.Assets;
        const tint = this.getEnemyTintId(e);
        const src = tint ? assets.getTintedCanvas(e.sprite, tint) : assets.sprites[e.sprite]?.canvas;

        e.weaponInFlight = true;
        e.hitStop = 0.045;
        this.addParticles(sx, sy, bm.sparkCol || '#fde047', 6, 125, 'shard');
        if (this.enemyProjectiles.length >= 40) this.enemyProjectiles.shift();
        this.enemyProjectiles.push({
          kind: 'boss_weapon_throw',
          phase: 'out',
          bossStyle: style,
          source: src,
          flipX,
          sx, sy, tx, ty, x: sx, y: sy,
          t: 0,
          dur: Math.max(0.46, Math.min(0.76, dist / 430)),
          arc: Math.max(76, Math.min(126, dist * 0.32)),
          spin: 0,
          vspin: flipX * 26,
          trail: [{ x: sx, y: sy }],
          sparkT: 0,
          dmg: Math.round(e.damage * 1.05),
          targetKind: e.atkTargetKind,
          ring: e.atkTargetRing,
          attacker: e,
          radius: 18
        });
        window.BastiCore.Audio.playBallista();
        return true;
      }

      // 2) Таран плечом или удар с ноги вблизи (у забора / башни / гвардии)
      if (e.bossMove === 'shoulder' || e.bossMove === 'kick') {
        const isKick = e.bossMove === 'kick';
        const physDmg = Math.round(e.damage * (isKick ? 1.08 : 1.0));
        window.BastiCore.BossMotion.spawnPhysicalImpact(this, e.bossMove, hx, hy, flipX, style);
        e.hitStop = isKick ? 0.070 : 0.065;
        if (!window.BastiCore.BossMotion.reduce.matches) {
          this.triggerShake(isKick ? 2.8 : 3.2, 0.14);
        }
        window.BastiCore.Audio.playBossImpact(e.bossMove, style, e.atkTargetKind === 'ring' ? 'ring' : (this.player && this.player.shield > 0 ? 'shield' : e.atkTargetKind));
        if (e.atkTargetKind === 'ally') {
          return window.BastiCore.Allies.strike(this, e, physDmg);
        }
        if (e.atkTargetKind === 'ring') {
          this.damageRingWall(e.atkTargetRing, physDmg, e, hx, hy, false);
        } else {
          this.applyDamageToCitadel(physDmg, e, false);
        }
        return this.state === 'playing';
      }
      if(hitNum===1 && (!bm.range || style==='prismTwin')){
        this._bossWave(style,hx,hy,e.damage,e.atkTargetKind==='ally'?e.atkTargetRing:null);
      }
      if (style === 'prismTwin') {
        window.BastiCore.Audio.playBossImpact('spell', style, e.atkTargetKind === 'ring' ? 'ring' : (this.player && this.player.shield > 0 ? 'shield' : e.atkTargetKind));
        this._spawnBossGroundFx(style,hx,hy-8,flipX,.42);
        if(!window.BastiCore.BossMotion.reduce.matches) this.triggerShake(2.4, .09);
        e.hitStop = .075;
        if (e.atkTargetKind === 'ally') return window.BastiCore.Allies.strike(this, e, dealDmg);
        if (e.atkTargetKind === 'ring') this.damageRingWall(e.atkTargetRing, e.damage, e, hx, hy, true);
        else this.applyDamageToCitadel(e.damage, e, true);
        return this.state === 'playing';
      }

      if (bm.range) {
        const { x: sx, y: sy } = this._weaponPoint(e, this._getEnemyAnimPose(e), flipX);
        // Aim at the keep itself. Its collision ellipse can start behind the staff tip.
        const tx = e.atkTargetKind==='citadel' ? 0 : hx;
        const ty = e.atkTargetKind==='citadel' ? -54 : hy-12;
        const dist = Math.hypot(tx - sx, ty - sy) || 1;
        const isMush = style === 'sporeCast';
        const isAmber = style === 'sapSmash';
        const isPlague = style === 'staff' || style === 'jadeVenom';
        const isStorm = style === 'tempestBolt';
        const pKind = isMush ? 'boss_mushroom' : (isAmber ? 'boss_amber' : (isPlague ? 'boss_plague' : (isStorm ? 'boss_storm' : 'boss_solar')));
        const dur = isStorm ? Math.max(0.14, dist / 920)
          : (isMush ? Math.max(0.58, Math.min(0.78, dist / 340)) : Math.max(0.26, Math.min(0.46, dist / 330)));
        const arc = isMush ? Math.max(95, Math.min(125, dist * 0.44))
          : 0;
        if (this.enemyProjectiles.length >= 40) this.enemyProjectiles.shift();
        this.enemyProjectiles.push({
          kind:pKind, bossStyle:style, flipX,
          sx, sy, tx, ty, x:sx, y:sy, t:0, dur, arc,
          dmg:e.damage, targetKind:e.atkTargetKind, ring:e.atkTargetRing,
          attacker:e, radius:isMush ? 16 : (isAmber ? 12 : 11)
        });
        window.BastiCore.Audio.playNecroCast();
        e.hitStop = .055;
        return true;
      }

      const motion=window.BastiCore.BossMotion;
      window.BastiCore.Audio.playBossImpact('weapon', style, e.atkTargetKind === 'ring' ? 'ring' : (this.player && this.player.shield > 0 ? 'shield' : e.atkTargetKind));
      const ally=e.atkTargetKind==='ally';
      if(motion.terrain(style)) motion.groundStrike(this,e,style,hx,hy,flipX);
      else this._spawnBossGroundFx(style,hx,hy-(ally?0:12),flipX,
        style==='piston' ? .5 : style==='bellCrash' ? .46 : .34);
      if(ally){
        e.hitStop=combo ? .055:.075;
        return window.BastiCore.Allies.strike(this,e,dealDmg);
      }
      const heavy = style === 'thornCleave' || style === 'sunfall' || style === 'bellCrash' || style === 'quake' || style === 'auroraNova' || style === 'piston' || style === 'sapSmash' || style === 'hammer' || style === 'crystal' || style === 'voidBlade';
      if (style === 'crystal') {
        // The crystal shock can reach the next wall, but cannot bypass a wall to damage the keep.
        if (e.atkTargetKind === 'ring') {
          for (const ring of this.ringWalls) {
            if (ring.hp <= 0 || ring === e.atkTargetRing) continue;
            const a = Math.atan2((hy - ring.cy) / ring.ry, hx / ring.rx);
            const x = Math.cos(a) * ring.rx, y = ring.cy + Math.sin(a) * ring.ry;
            if ((x-hx)**2+(y-hy)**2<84*84) this.damageRingWall(ring, dealDmg * 0.2, e, x, y, true);
          }
        }
      }
      e.hitStop = combo ? .055 : style==='quake' ? .09 :
        (style==='hammer'||style==='piston'||style==='bellCrash'||style==='crystal') ? .085 : .065;
      if(!window.BastiCore.BossMotion.reduce.matches) this.triggerShake(style === 'quake' ? 3.5 : (heavy ? 2.4 : 1.2), style === 'quake' ? 0.16 : 0.13);
    } else {
      const dir = (e.atkCombo++ % 2 === 0) ? 1 : -1;
      this._spawnEnemySlash(midX, midY, e.atkAngle, 30, 1.85, '#e2e8f0', '#ffffff', 7.5, 0.16, dir, slashBehind);
      if (!crowded) this.addParticles(hx, hy - 8, '#fde047', 3, 92);
    }

    if (e.atkTargetKind === 'ring') {
      this.damageRingWall(e.atkTargetRing, dealDmg, e, hx, hy, false);
    } else {
      this.applyDamageToCitadel(dealDmg, e, false);
    }
    return this.state === 'playing';
  },

  _updateEnemyAttack(e, dt) {
    const cfg = this._enemyAttackConfig(e);
    if ((e.atkTargetKind === 'ring' || e.atkTargetKind === 'ally') && (!e.atkTargetRing || e.atkTargetRing.hp <= 0)) {
      e.atkState = 'idle';
      e.atkT = 0;
      e.atkTargetKind = null;
      e.atkTargetRing = null;
      if (e.type === 'boss') e.bossMove = 'weapon';
      e.attackCd = 0.08;
      return true;
    }

    const rate = (e.slowTimer > 0 ? 0.65 + 0.35 * (e.mob && e.mob.slowResist || 0) : 1) * this._enemyAttackRate(e);
    const prevT=e.atkT;
    e.atkT += dt * rate;
    // Land precisely on the weapon contact key before hit-stop, even at low FPS.
    if(e.bossMeta){
      const next=e.atkHitDone?cfg.hit2T:cfg.hitT;
      if(prevT<next && e.atkT>next)e.atkT=next;
    }

    if (e.atkState === 'windup' && e.atkT >= cfg.windup) {
      e.atkState = 'strike';
    }
    if (!e.atkHitDone && e.atkT >= cfg.hitT) {
      e.atkHitDone = true;
      if (!this._executeEnemyStrike(e, 1)) return false;
      if (e.hp <= 0) return true;
    }
    if (cfg.hit2T && !e.atkHit2Done && e.atkT >= cfg.hit2T) {
      e.atkHit2Done = true;
      if (!this._executeEnemyStrike(e, 2)) return false;
      if (e.hp <= 0) return true;
    }

    const strikeEnd = cfg.windup + cfg.strike;
    const totalEnd = strikeEnd + cfg.recover;
    if (e.atkState === 'strike' && e.atkT >= strikeEnd) {
      e.atkState = 'recover';
    }
    if (e.atkT >= totalEnd) {
      e.atkState = 'idle';
      e.atkT = 0;
      e.atkTargetKind = null;
      e.atkTargetRing = null;
      if (e.type === 'boss') e.bossMove = 'weapon';
      e.attackCd = (e.type==='spec_catapult' ? 2.35 : cfg.cooldown) * (0.94 + Math.random() * 0.12);
    }
    return true;
  },

  updateEnemyProjectiles(dt) {
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const p = this.enemyProjectiles[i];
      if (p.kind === 'boss_weapon_throw') {
        p.spin = (p.spin || 0) + (p.vspin || 24) * dt;

        if (p.phase === 'return') {
          const bossAlive = p.attacker && p.attacker.hp > 0 && this.enemies.includes(p.attacker);
          if (!bossAlive) {
            p.dying = true;
            p.fadeOut = (p.fadeOut !== undefined ? p.fadeOut : 1) - dt * 4.5;
            if (p.fadeOut <= 0) this.enemyProjectiles.splice(i, 1);
            continue;
          }
          const hPt = this._weaponPoint(p.attacker, this._getEnemyAnimPose(p.attacker), p.attacker.lastFlipX || p.flipX);
          p.tx = hPt.x;
          p.ty = hPt.y;
        }

        p.t += dt / p.dur;
        const t = Math.min(1, p.t);
        p.x = p.sx + (p.tx - p.sx) * t;
        p.y = p.sy + (p.ty - p.sy) * t - Math.sin(t * Math.PI) * p.arc;
        if (p.trail) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 7) p.trail.shift();
        }
        p.sparkT = (p.sparkT || 0) - dt;
        if (p.sparkT <= 0 && this.particles.length < this.MAX_PARTICLES) {
          p.sparkT = 0.045;
          const mFx = window.BastiCore.BossMotion.STYLE_FX[p.bossStyle];
          this.addParticles(p.x, p.y, mFx ? mFx.spark : '#fde047', 1, 55, 'dot');
        }

        if (p.t >= 1) {
          if (p.phase === 'out') {
            window.BastiCore.Audio.playBossImpact('throwWeapon', p.bossStyle, p.targetKind === 'ring' ? 'ring' : (this.player && this.player.shield > 0 ? 'shield' : 'citadel'));
            const mFx = window.BastiCore.BossMotion.STYLE_FX[p.bossStyle];
            this.addParticles(p.tx, p.ty, mFx ? mFx.col : '#fb923c', 11, 165, 'shard');
            this.waveFx(p.tx, p.ty, 8, 56, mFx ? mFx.ring : '#fde047', 0.30, 0.30);
            if (!window.BastiCore.BossMotion.reduce.matches) this.triggerShake(2.8, 0.13);

            let hitRing = (p.targetKind === 'ring' && p.ring && p.ring.hp > 0) ? p.ring : null;
            if (!hitRing && p.targetKind !== 'ring' && this.ringWalls && this.ringWalls.length) {
              const outer = this.ringWalls.filter(r => r.hp > 0).sort((a, b) => b.rx - a.rx)[0];
              if (outer) hitRing = outer;
            }
            if (hitRing) {
              this.damageRingWall(hitRing, p.dmg, p.attacker, p.tx, p.ty, true);
            } else if (p.targetKind !== 'ring' && this.state === 'playing') {
              this.applyDamageToCitadel(p.dmg, p.attacker, true);
              if (this.state !== 'playing') { this.enemyProjectiles.splice(i, 1); return; }
            }

            const bossAlive = p.attacker && p.attacker.hp > 0 && this.enemies.includes(p.attacker);
            if (bossAlive) {
              p.phase = 'return';
              p.sx = p.x;
              p.sy = p.y;
              p.t = 0;
              p.dur = 0.42;
              p.arc = 58;
              p.vspin = -(p.vspin || 24) * 0.92;
              p.trail = [{ x: p.x, y: p.y }];
            } else {
              this.enemyProjectiles.splice(i, 1);
            }
          } else {
            if (p.attacker && p.attacker.hp > 0) {
              p.attacker.weaponInFlight = false;
              p.attacker.weaponCatchT = 0.22;
              const mFx = window.BastiCore.BossMotion.STYLE_FX[p.bossStyle];
              this.addParticles(p.x, p.y, mFx ? mFx.inCol : '#fef08a', 5, 85, 'dot');
            }
            this.enemyProjectiles.splice(i, 1);
          }
        }
        continue;
      }
      const isCat = p.kind === 'catapult_fireball';
      p.t += dt / p.dur;
      const t = Math.min(1, p.t);
      p.x = p.sx + (p.tx - p.sx) * t;
      p.y = p.sy + (p.ty - p.sy) * t - Math.sin(t * Math.PI) * p.arc;

      if (isCat) {
        p.rot = (p.rot || 0) + (p.vrot || 5.2) * dt;
        if (isCat && p.trail) {
          p.trail.push({ x: p.x, y: p.y });
          if (p.trail.length > 7) p.trail.shift();
        }
        p.sparkT = (p.sparkT || 0) - dt;
        if (p.sparkT <= 0 && this.particles.length < this.MAX_PARTICLES) {
          p.sparkT = isCat ? 0.055 : 0.075;
          const sc = isCat ? (Math.random() < 0.5 ? '#ff8a1f' : '#ffe47a') : (Math.random() < 0.5 ? '#5eead4' : '#c084fc');
          this.addParticles(p.x, p.y, sc, 1, isCat ? 52 : 34, 'dot');
        }
      }

      if (p.t >= 1) {
        this.enemyProjectiles.splice(i, 1);
        if (isCat) {
          // Resolve target safely against mid-flight wall destruction or emergency wall placement!
          let hitRing = (p.targetKind === 'ring' && p.ring && p.ring.hp > 0) ? p.ring : null;
          if (!hitRing && p.targetKind !== 'ring' && this.ringWalls && this.ringWalls.length) {
            const outer = this.ringWalls.filter(r => r.hp > 0).sort((a, b) => b.rx - a.rx)[0];
            if (outer) hitRing = outer;
          }
          // Material-matched debris + 2 solid concentric shockwaves (no dashes!)
          let debrisCol = '#cbd5e1';
          if (hitRing) {
            debrisCol = hitRing.id === 'wallWood' ? '#d49a52' : (hitRing.id === 'wallIron' ? '#7dd3fc' : '#cbd5e1');
          }
          if (this.shockwaves.length < 36) {
            this.waveFx(p.tx, p.ty, 8, 56, '#ff6b1a', 0.34, 0.34);
            this.waveFx(p.tx, p.ty, 4, 38, '#fde047', 0.24, 0.24);
          }
          this.addParticles(p.tx, p.ty, '#ff7327', 9, 165, 'dot');
          this.addParticles(p.tx, p.ty, debrisCol, 7, 150, 'shard');
          this.addParticles(p.tx, p.ty, '#94a3b8', 5, 85, 'smoke');
          this.triggerShake(2.6, 0.13);
          window.BastiCore.Audio.special('spec_catapult', 3);

          if (hitRing) {
            this.damageRingWall(hitRing, p.dmg, p.attacker, p.tx, p.ty, true);
          } else if (p.targetKind === 'ring') {
            // Wall was destroyed while boulder was in the air: visual blast completes cleanly!
          } else if (this.state === 'playing') {
            this.applyDamageToCitadel(p.dmg, p.attacker, true);
            if (this.state !== 'playing') return;
          }
          continue;
        }

        const col = p.col || '#c084fc';
        const isBig = (p.radius || 7) >= 10;
        if (p.bossStyle) {
          window.BastiCore.Audio.playBossImpact('spell', p.bossStyle, p.targetKind === 'ring' ? 'ring' : (this.player && this.player.shield > 0 ? 'shield' : 'citadel'));
          this._bossWave(p.bossStyle,p.tx,p.ty,p.dmg,null);
          this._spawnBossGroundFx(p.bossStyle,p.tx,p.ty,p.flipX,p.arc ? .57 : .42);
        } else {
          this.addParticles(p.tx, p.ty, col, isBig ? 10 : 5, isBig ? 145 : 110);
          if (this.shockwaves.length < 34) {
            this.waveFx(p.tx, p.ty, 4, isBig ? 44 : 22, col, isBig ? 0.26 : 0.18, isBig ? 0.26 : 0.18);
          }
        }
        if (isBig && (!p.bossStyle || !window.BastiCore.BossMotion.reduce.matches)) this.triggerShake(p.bossStyle ? 1.6 : 3.6, 0.11);
        if (p.targetKind === 'ring') {
          if (p.ring && p.ring.hp > 0) {
            this.damageRingWall(p.ring, p.dmg, p.attacker, p.tx, p.ty, true);
          }
        } else if (this.state === 'playing') {
          this.applyDamageToCitadel(p.dmg, p.attacker, true);
          if (this.state !== 'playing') return;
        }
      }
    }
  },

  updateEnemySlashes(dt) {
    for (let i = this.enemySlashes.length - 1; i >= 0; i--) {
      const sl = this.enemySlashes[i];
      sl.life -= dt;
      if (sl.life <= 0) this.enemySlashes.splice(i, 1);
    }
    if (this.bossGroundFx) {
      for (let i = this.bossGroundFx.length - 1; i >= 0; i--) {
        const fx = this.bossGroundFx[i];
        fx.life -= dt;
        if (fx.life <= 0) this.bossGroundFx.splice(i, 1);
      }
    }
  },

  _bossWave(style,x,y,damage,primary) {
    // One hit per attack, independent of the number of decorative ground sprites.
    window.BastiCore.BossMotion.scatter(this,style,x,y);
    window.BastiCore.Allies.bossWave(this,damage,primary);
  },

  _spawnBossGroundFx(style,x,y,flip,life) {
    if (!this.bossGroundFx) this.bossGroundFx=[];
    if (this.bossGroundFx.length >= 128) this.bossGroundFx.shift();
    const fx={style,x,y,flip,life,maxLife:life};
    this.bossGroundFx.push(fx);
    return fx;
  },

  _getEnemyAnimPose(e) {
    const out = this._poseBuf;
    if(e.type==='boss') return window.BastiCore.BossMotion.pose(e,this._enemyAttackConfig(e),out);
    if(e.type==='spec_catapult' && window.BastiCore.CatapultMotion) {
      return window.BastiCore.CatapultMotion.pose(e, this._enemyAttackConfig(e), out);
    }
    out.castGlow = 0;
    out.glintAlpha = 0;
    if (e.atkState === 'idle') {
      const isFrozen = e.freezeTimer > 0;
      const hop = isFrozen ? 0 : Math.abs(Math.sin(e.wobble));
      const tilt = isFrozen ? (e.freezeTimer < 0.40 ? Math.sin(performance.now() * 0.06) * 0.05 : 0) : Math.sin(e.wobble) * 0.07;
      out.ox = 0;
      out.oy = -hop * (e.mob ? e.mob.hop : (e.type === 'boss' ? 4.2 : 5.2));
      const squash = (1 - hop) * (e.type === 'mob_w4' ? 0.14 : 0.045);
      out.sx = 1 + squash;
      out.sy = 1 - squash;
      out.rot = tilt;
      out.shadowScale = 1 - hop * 0.07;
      return out;
    }

    const cfg = this._enemyAttackConfig(e);
    const ux = Math.cos(e.atkAngle);
    const uy = Math.sin(e.atkAngle);
    let lunge = 0, perp = 0, oy = 0, sx = 1, sy = 1, rot = 0;
    const wEnd = cfg.windup;
    const sEnd = wEnd + cfg.strike;
    const t = e.atkT;

    // Аккуратные амплитуды выпада (6..10 px), чтобы ноги врагов НИКОГДА не залезали на стены и Цитадель!
    if (e.mob && !e.range) {
      const prep = Math.min(1, t / wEnd);
      const swing = Math.max(0, Math.min(1, (t - wEnd) / cfg.strike));
      const pulse = Math.abs(Math.sin(swing * Math.PI * (cfg.hit2T ? 2 : 1)));
      const pull = prep * (1 - Math.min(1, swing * 3));
      const impact = Math.sin(swing * Math.PI);
      const soft = e.type === 'mob_w4' || e.type === 'mob_w13';
      lunge = -3 * pull + (soft ? 5 : 8) * pulse;
      oy = -e.mob.hop * pulse;
      perp = cfg.hit2T ? Math.sin(swing * Math.PI * 2) * 4 : 0;
      rot = -0.15 * pull + (soft ? 0.08 : 0.25) * pulse;
      sx = 1 + (soft ? 0.21 : 0.09) * (pull - impact);
      sy = 1 / sx;
    } else if (e.type === 'raider') {
      if (t < wEnd) {
        const u = Math.min(1, t / wEnd);
        const eq = 1 - (1 - u) * (1 - u);
        lunge = -3.0 * eq; rot = -0.18 * eq; sx = 1 + 0.11 * eq; sy = 1 / sx;
      } else if (t < sEnd) {
        const su = (t - wEnd) / cfg.strike;
        if (su < 0.48) {
          const p = Math.sin((su / 0.48) * Math.PI);
          lunge = 6.5 * p; perp = -2.5 * p; rot = 0.28 * p; sx = 1 - 0.08 * p; sy = 1 / sx;
        } else {
          const p = Math.sin(((su - 0.48) / 0.52) * Math.PI);
          lunge = 7.5 * p; perp = 3.2 * p; rot = 0.30 * p; sx = 1 - 0.08 * p; sy = 1 / sx;
        }
      } else {
        const u = Math.min(1, (t - sEnd) / cfg.recover);
        const k = 1 - (0.5 - 0.5 * Math.cos(Math.PI * u));
        lunge = 2.2 * k; rot = 0.07 * k;
      }
    } else if (e.type === 'brute') {
      if (t < wEnd) {
        const u = Math.min(1, t / wEnd);
        const eq = 1 - (1 - u) * (1 - u);
        lunge = -4.0 * eq; oy = -6.0 * eq; rot = -0.24 * eq; sx = 1 + 0.13 * eq; sy = 1 / sx;
      } else if (t < sEnd) {
        const u = Math.min(1, (t - wEnd) / cfg.strike);
        const ex = 1 - Math.pow(2, -10 * u);
        lunge = -4.0 + 12.0 * ex;
        oy = -6.0 * (1 - u) + 3.0 * Math.sin(u * Math.PI);
        rot = -0.24 + 0.50 * ex;
        sx = u < 0.38 ? 0.90 : 1.12;
        sy = 1 / sx;
      } else {
        const u = Math.min(1, (t - sEnd) / cfg.recover);
        const k = 1 - (0.5 - 0.5 * Math.cos(Math.PI * u));
        lunge = 8.0 * k; rot = 0.26 * k; sx = 1 + 0.09 * k; sy = 1 / sx;
      }
    } else if (e.type === 'necro' || !!e.mob?.range) {
      if (t < wEnd) {
        const u = Math.min(1, t / wEnd);
        const eq = 1 - (1 - u) * (1 - u);
        lunge = -2.2 * eq; oy = -6.5 * eq; rot = -0.15 * eq; sx = 1 - 0.06 * eq; sy = 1 / sx;
        out.castGlow = eq;
      } else if (t < sEnd) {
        const u = Math.min(1, (t - wEnd) / cfg.strike);
        const k = 1 - u;
        lunge = 5.0 * k; oy = -4.5 * k; rot = 0.16 * k; sx = 1 + 0.06 * k; sy = 1 / sx;
        out.castGlow = Math.max(0, 1 - u * 2.4);
      } else {
        const u = Math.min(1, (t - sEnd) / cfg.recover);
        const k = 1 - (0.5 - 0.5 * Math.cos(Math.PI * u));
        oy = -2 * k; rot = 0.04 * k;
      }
    } else {
      if (t < wEnd) {
        const u = Math.min(1, t / wEnd);
        const eq = 1 - (1 - u) * (1 - u);
        lunge = -3.0 * eq; rot = -0.22 * eq; sx = 1 + 0.08 * eq; sy = 1 / sx;
      } else if (t < sEnd) {
        const u = Math.min(1, (t - wEnd) / cfg.strike);
        const ex = 1 - Math.pow(2, -10 * u);
        lunge = -3.0 + 9.5 * ex; rot = -0.22 + 0.48 * ex; sx = 0.92; sy = 1.09;
      } else {
        const u = Math.min(1, (t - sEnd) / cfg.recover);
        const k = 1 - (0.5 - 0.5 * Math.cos(Math.PI * u));
        lunge = 6.5 * k; rot = 0.26 * k;
      }
    }

    if (e.freezeTimer > 0 && e.freezeTimer < 0.40) {
      rot += Math.sin(performance.now() * 0.06) * 0.05;
    }

    out.ox = ux * lunge - uy * perp;
    out.oy = oy + uy * lunge + ux * perp;
    out.sx = sx;
    out.sy = sy;
    out.rot = rot;
    out.shadowScale = Math.max(0.84, 1 + oy * 0.012);
    return out;
  },

  _drawEnemySlashes(ctx, behindFilter) {
    for (let i = 0; i < this.enemySlashes.length; i++) {
      const sl = this.enemySlashes[i];
      if (behindFilter !== undefined && !!sl.behindCitadel !== behindFilter) continue;
      const u = Math.max(0, sl.life / sl.maxLife);
      const prog = 1 - u;
      ctx.save();
      ctx.translate(sl.x, sl.y);
      ctx.rotate(sl.ang);
      if (sl.dir < 0) ctx.scale(1, -1);

      const halfSweep = sl.sweep * 0.5;
      const headAng = -halfSweep + sl.sweep * Math.min(1, prog * 1.65);
      const tailAng = -halfSweep + sl.sweep * Math.max(0, prog * 1.15 - 0.35);
      if (headAng > tailAng + 0.04) {
        const rOut = sl.radius;
        const rIn = Math.max(4, sl.radius - sl.thickness * (0.55 + u * 0.55));
        ctx.globalAlpha = Math.min(1, u * 1.35);
        ctx.beginPath();
        ctx.arc(0, 0, rOut, tailAng, headAng, false);
        ctx.arc(0, 0, rIn, headAng, tailAng, true);
        ctx.closePath();
        ctx.fillStyle = sl.color;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#141820';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, (rOut + rIn) * 0.52, tailAng + (headAng - tailAng) * 0.2, headAng, false);
        ctx.lineWidth = Math.max(1.8, sl.thickness * 0.26 * u);
        ctx.lineCap = 'round';
        ctx.strokeStyle = sl.innerColor;
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  _drawEnemyProjectiles(ctx) {
    const catMod = window.BastiCore.CatapultMotion;
    const v7 = window.BastiCore.V7;
    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      const p = this.enemyProjectiles[i];
      const t = Math.min(1, p.t);

      if (p.kind === 'catapult_fireball') {
        const z = Math.sin(t * Math.PI) * p.arc;
        // Ground contact shadow along the straight line (sx, sy) -> (tx, ty)
        const gx = p.sx + (p.tx - p.sx) * t;
        const gy = p.sy + (p.ty - p.sy) * t + 6;
        const shScale = Math.max(0.45, 1.0 - (z / 185) * 0.55);
        ctx.save();
        ctx.globalAlpha = Math.max(0.14, 0.42 * shScale);
        ctx.fillStyle = '#10161d';
        ctx.beginPath();
        ctx.ellipse(gx, gy, 19 * shScale, 8 * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Smooth solid fiery tail from saved trail points (zero dashed lines!)
        if (p.trail && p.trail.length >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          for (let j = 1; j < p.trail.length; j++) {
            const u = j / p.trail.length;
            const a = p.trail[j - 1], b = p.trail[j];
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(255, 102, 24, ${(0.45 * u).toFixed(3)})`;
            ctx.lineWidth = 22 * u;
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 224, 96, ${(0.62 * u).toFixed(3)})`;
            ctx.lineWidth = 10 * u;
            ctx.stroke();
          }
          ctx.restore();
        }

        // Pre-baked warm glow (no ctx.shadowBlur, no runtime gradients!)
        if (v7 && v7.glow) {
          v7.glow(ctx, 'red', p.x, p.y, 34, 0.65);
          v7.glow(ctx, 'gold', p.x, p.y, 20, 0.55);
        }

        const sprite = catMod && catMod.getProjectileCanvas ? catMod.getProjectileCanvas() : null;
        if (sprite) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot || 0);
          ctx.drawImage(sprite, -25, -25, 50, 50);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = '#ff6b1a';
          ctx.strokeStyle = '#141820';
          ctx.lineWidth = 2.6;
          ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#fff3a1';
          ctx.beginPath(); ctx.arc(p.x - 2, p.y - 2, 6, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        continue;
      }

      if (p.bossStyle) {
        window.BastiCore.BossMotion.projectile(ctx,p);
        continue;
      }

      const prevT = Math.max(0, t - 0.14);
      const tx0 = p.sx + (p.tx - p.sx) * prevT;
      const ty0 = p.sy + (p.ty - p.sy) * prevT - Math.sin(prevT * Math.PI) * p.arc;

      const col = p.col || '#c084fc';
      const glowCol = p.glowCol || 'rgba(168, 85, 247, 0.42)';
      const trailCol = p.trailCol || '#e879f9';
      const coreCol = p.coreCol || '#fdf4ff';
      const rad = p.radius || 7;

      ctx.save();
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(p.x, p.y);
      ctx.lineWidth = rad * 1.05;
      ctx.strokeStyle = glowCol;
      ctx.stroke();
      ctx.lineWidth = rad * 0.46;
      ctx.strokeStyle = trailCol;
      ctx.stroke();

      ctx.fillStyle = glowCol;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad * 1.65, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.strokeStyle = '#141820';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = coreCol;
      ctx.beginPath();
      ctx.arc(p.x - rad * 0.22, p.y - rad * 0.22, rad * 0.46, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  },

  // Match drawSprite's scale, reflection and rotation so glints stay on the weapon.
  _weaponPointBuf: { x: 0, y: 0 },
  _weaponPoint(e, pose, flipX) {
    if(e.bossMeta) return window.BastiCore.BossMotion.point(e,pose,flipX,this._weaponPointBuf);
    if(e.type==='spec_catapult' && window.BastiCore.CatapultMotion) {
      return window.BastiCore.CatapultMotion.point(e, pose, flipX, this._weaponPointBuf);
    }
    const isCat = e.type === 'spec_catapult';
    const dx = (isCat ? 10 : (e.mob ? 22 : 29)) * pose.sx;
    const dy = (isCat ? 68 : (e.mob ? 50 : 30)) * pose.sy;
    const sin = Math.sin(pose.rot), cos = Math.cos(pose.rot);
    const p = this._weaponPointBuf;
    p.x = e.x + pose.ox + flipX * (dx * cos + dy * sin);
    p.y = e.y + pose.oy + dx * sin - dy * cos;
    return p;
  },

  _drawNecroChargeOrb(ctx, e, pose, flipX) {
    const glow = pose.castGlow;
    const { x: sx, y: sy } = this._weaponPoint(e, pose, flipX);
    const r = 3.5 + glow * 4.5;
    ctx.save();
    ctx.globalAlpha = 0.4 + glow * 0.55;
    ctx.fillStyle = e.mob ? e.mob.color + '66' : 'rgba(168, 85, 247, 0.45)';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.85, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = e.mob ? e.mob.color : '#d946ef';
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fdf4ff';
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },

  _drawBossWindupGlint(ctx, e, pose, flipX) {
    if(e.bossMeta) window.BastiCore.BossMotion.windup(ctx,e,pose,flipX);
  },

  // === V4.0_FOCUS_TARGET_START ===
  focusTarget: null,
  focusLockAnim: 0,
  _focusFadeFx: null,
  _focusLastSwitchMs: 0,
  _hoverEnemy: null,
  _battleCursorOn: false,
  _hoverCursorOn: false,

  clearFocusTarget(withFx) {
    if (withFx && this.focusTarget && this.focusTarget.hp > 0) {
      this._spawnFocusFadeFx(this.focusTarget.x, this.getHitY(this.focusTarget), this.focusTarget.radius || 20, true);
    }
    this.focusTarget = null;
    this.focusLockAnim = 0;
    this._hoverEnemy = null;
    if (this.pointer) {
      this.pointer.active = false;
      this.pointer.id = null;
    }
    this._syncCanvasCursor();
  },

  _spawnFocusFadeFx(x, y, radius, isCancel) {
    this._focusFadeFx = {
      x,
      y,
      r: Math.max(20, Math.min(54, (radius || 20) * 1.15)),
      life: 0.18,
      maxLife: 0.18,
      isCancel: !!isCancel
    };
  },

  _syncCanvasCursor() {
    const wantBattle = (this.state === 'playing');
    const wantHover = wantBattle && !this.pendingTurretBuild && (!!this._hoverEnemy || !!this._hoverBarrel);
    if (this._battleCursorOn !== wantBattle) {
      this._battleCursorOn = wantBattle;
      if (this.canvas) this.canvas.classList.toggle('is-battle-cursor', wantBattle);
      if (!wantBattle && this.pointer) {
        this.pointer.hoverActive = false;
      }
    }
    if (this._hoverCursorOn !== wantHover) {
      this._hoverCursorOn = wantHover;
      if (this.canvas) this.canvas.classList.toggle('is-hover-enemy', wantHover);
    }
  },

  updateFocusEffects(rawDt) {
    if (this.focusLockAnim > 0) {
      this.focusLockAnim = Math.max(0, this.focusLockAnim - rawDt * 5.6);
    }
    if (this._focusFadeFx) {
      this._focusFadeFx.life -= rawDt;
      if (this._focusFadeFx.life <= 0) this._focusFadeFx = null;
    }
    if (this.focusTarget) {
      if (this.focusTarget.hp <= 0 || this.enemies.indexOf(this.focusTarget) === -1) {
        this.focusTarget = null;
      }
    }
    if (this.state === 'playing' && !this.pendingTurretBuild && this.pointer && this.pointer.hoverActive) {
      const hovBarrel = window.BastiCore.V7?.barrelAt && window.BastiCore.V7.barrelAt(this, this.pointer.hwx, this.pointer.hwy) >= 0;
      this._hoverBarrel = hovBarrel;
      this._hoverEnemy = hovBarrel ? null : this._findBestFocusEnemy(this.pointer.hwx, this.pointer.hwy, false);
    } else {
      this._hoverBarrel = false;
      this._hoverEnemy = null;
    }
    this._syncCanvasCursor();
  },

  _isEnemyVisibleOnScreen(e) {
    const sc = this.camScale || 1;
    const dockH = this._dockH || 170;
    const topPadVis = (this.width <= 680 && this.height > this.width) ? Math.max(32, (this._hudH || 60) * 0.72) : 32;
    const minX = -this.cx / sc + 6;
    const maxX = (this.width - this.cx) / sc - 6;
    const minY = -this.cy / sc + topPadVis / sc;
    const maxY = (this.height - dockH - this.cy) / sc - 6 / sc;
    const rad = e.radius || 18;
    return (e.x + rad) >= minX && (e.x - rad) <= maxX && (e.y + rad) >= minY && (e.y - rad) <= maxY;
  },

  _findBestFocusEnemy(wx, wy, isTouch) {
    if (!this.enemies || !this.enemies.length) return null;
    const sc = Math.max(0.36, this.camScale || 1);
    const snapPad = (isTouch ? 56 : 38) / sc;
    const maxNearSnap = (isTouch ? 88 : 68) / sc;

    let best = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp <= 0 || e.spawnAnim < 0.15) continue;
      if (!this._isEnemyVisibleOnScreen(e)) continue;

      const hitY = this.getHitY(e);
      // A tap on the enlarged head or shoulders also locks the cannons.
      const dy=wy-hitY;
      const dBody = Math.hypot(wx-e.x,e.bossMeta?Math.max(0,Math.abs(dy)-e.hitOffsetY*.65):dy);
      const dFoot = Math.hypot(wx - e.x, wy - e.y);
      const dist = Math.min(dBody, dFoot);
      const limit = Math.max(maxNearSnap, (e.bossMeta ? 42 * window.BastiCore.BossMotion.size : e.radius || 18) + snapPad);

      if (dist <= limit) {
        const prioBonus = e.type === 'boss' ? 18 : (e.isElite ? 8 : (e.range ? 5 : 0));
        const score = dist - prioBonus;
        if (score < bestScore) {
          bestScore = score;
          best = e;
        }
      }
    }
    return best;
  },

  getActiveFocusTarget() {
    const e = this.focusTarget;
    if (!e) return null;
    if (e.hp <= 0 || this.enemies.indexOf(e) === -1) {
      this.focusTarget = null;
      return null;
    }
    return e;
  },

  getShootableFocusTarget(inRange) {
    const e = this.getActiveFocusTarget();
    if (!e) return null;
    if (inRange && inRange.indexOf(e) !== -1) return e;
    return e.spawnAnim >= .25 ? e : null;
  },

  tryAcquireFocusTarget(wx, wy, isTouch, isDrag) {
    if (this.state !== 'playing' || !this.enemies.length) {
      if (!isDrag && this.focusTarget) this.clearFocusTarget(true);
      return false;
    }

    const best = this._findBestFocusEnemy(wx, wy, isTouch);
    if (best) {
      const changed = (this.focusTarget !== best);
      this.focusTarget = best;
      if (changed || !isDrag) {
        this.focusLockAnim = 1.0;
        const now = performance.now();
        if (!isDrag || (now - this._focusLastSwitchMs) > 140) {
          this._focusLastSwitchMs = now;
          if (window.BastiCore.Audio && typeof window.BastiCore.Audio.playTargetLock === 'function') {
            window.BastiCore.Audio.playTargetLock(false);
          }
        }
      }
      return true;
    }

    if (!isDrag && this.focusTarget) {
      this.clearFocusTarget(true);
      if (window.BastiCore.Audio && typeof window.BastiCore.Audio.playTargetLock === 'function') {
        window.BastiCore.Audio.playTargetLock(true);
      }
    }
    return false;
  },

  _drawFocusReticle(ctx) {
    const now = performance.now();

    if (this._focusFadeFx) {
      const fx = this._focusFadeFx;
      const u = Math.max(0, fx.life / fx.maxLife);
      const rad = fx.r * (1 + (1 - u) * 0.26);
      ctx.save();
      ctx.translate(fx.x, fx.y);
      ctx.globalAlpha = u * (fx.isCancel ? 0.36 : 0.50);
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = fx.isCancel ? '#cbd5e1' : '#ffd875';
      ctx.stroke();
      ctx.restore();
    }

    if (this.state !== 'playing') return;

    const locked = this.getActiveFocusTarget();

    // Мягкий предзахват на ПК при наведении мышью (на сенсоре никогда не появляется!)
    const hov = this._hoverEnemy;
    if (hov && hov !== locked && hov.hp > 0 && hov.spawnAnim >= 0.15) {
      const hcx = hov.x;
      const hcy = this.getHitY(hov);
      const hRad = Math.max(19, Math.min(54, (hov.radius || 18) * (hov.type === 'boss' ? 1.14 : 1.28)));
      ctx.save();
      ctx.translate(hcx, hcy);
      ctx.globalAlpha = 0.46;
      ctx.setLineDash([7, 6]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, hRad, 0, Math.PI * 2);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = 'rgba(20, 24, 32, 0.72)';
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#fff2b8';
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    const e = locked;
    if (!e || e.spawnAnim < 0.15) return;

    const cx = e.x;
    const cy = this.getHitY(e);
    const lockK = this.focusLockAnim || 0;
    const easeSnap = 1 + lockK * lockK * 0.36;
    const breathe = 1 + 0.035 * Math.sin(now * 0.0055);
    const baseR = Math.max(20, Math.min(56, (e.radius || 18) * (e.type === 'boss' ? 1.12 : 1.24)));
    const rad = baseR * easeSnap * breathe;
    const alpha = 0.62 + 0.12 * Math.sin(now * 0.0055) + lockK * 0.16;

    // 1. Деликатный маркер под ногами врага
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 1, (e.radius || 18) * 1.18, (e.radius || 18) * 0.46, 0, 0, Math.PI * 2);
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#ff9c6e';
    ctx.stroke();
    ctx.restore();

    // 2. Спокойный 4-сегментный тактический прицел с тёмной обводкой (виден на всех 5 биомах)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(now * 0.00105);
    ctx.globalAlpha = Math.min(0.82, alpha);
    ctx.lineCap = 'round';

    const arcLen = Math.PI * 0.26;
    const tickOut = rad + 4.5;
    const tickIn = Math.max(7, rad - 5.5);

    ctx.strokeStyle = 'rgba(18, 24, 32, 0.74)';
    ctx.lineWidth = 4.0;
    for (let k = 0; k < 4; k++) {
      const a0 = k * (Math.PI * 0.5) - arcLen * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, rad, a0, a0 + arcLen);
      ctx.stroke();
    }
    ctx.lineWidth = 3.6;
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(ca * tickIn, sa * tickIn);
      ctx.lineTo(ca * tickOut, sa * tickOut);
      ctx.stroke();
    }

    ctx.strokeStyle = '#ff9c6e';
    ctx.lineWidth = 1.9;
    for (let k = 0; k < 4; k++) {
      const a0 = k * (Math.PI * 0.5) - arcLen * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, rad, a0, a0 + arcLen);
      ctx.stroke();
    }

    ctx.strokeStyle = '#ffe494';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI * 0.5) + Math.PI * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a);
      ctx.beginPath();
      ctx.moveTo(ca * tickIn, sa * tickIn);
      ctx.lineTo(ca * tickOut, sa * tickOut);
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255, 228, 148, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  },
  // === V4.0_FOCUS_TARGET_END ===

  findNearest(fromX, fromY, list) {
    let best = null, bestD = Infinity;
    for (const e of list) {
      if (e.hp <= 0) continue;
      const d = (e.x - fromX) ** 2 + (e.y - fromY) ** 2;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  },

  _wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  },

  _resolveIsoDir(aimAngle) {
    const a = this._wrapAngle(aimAngle);
    const deg = a * (180 / Math.PI);
    let frame = 2, flip = 1, baseKey = 'E';
    if (deg >= -114 && deg < -66)       { frame = 0; flip =  1; baseKey = 'N';  }
    else if (deg >= -66 && deg < -12)   { frame = 1; flip =  1; baseKey = 'NE'; }
    else if (deg >= -12 && deg <  12)   { frame = 2; flip =  1; baseKey = 'E';  }
    else if (deg >=  12 && deg <  66)   { frame = 3; flip =  1; baseKey = 'SE'; }
    else if (deg >=  66 && deg <= 114)  { frame = 4; flip =  1; baseKey = 'S';  }
    else if (deg >  114 && deg <= 168)  { frame = 3; flip = -1; baseKey = 'SE'; }
    else if (deg >  168 || deg < -168)  { frame = 2; flip = -1; baseKey = 'E';  }
    else                                { frame = 1; flip = -1; baseKey = 'NE'; }
    return { frame, flip, microRot: 0, baseKey };
  },

  _getIsoMuzzle(spKey, cx, cy, aimAngle, scale) {
    const sp = window.BastiCore.Assets.sprites[spKey];
    if (!sp || !sp.muzzlesPx) {
      return { x: cx + Math.cos(aimAngle) * 24, y: cy + Math.sin(aimAngle) * 24 };
    }
    const iso = this._resolveIsoDir(aimAngle);
    const mp = sp.muzzlesPx[iso.baseKey] || [sp.frameW * 0.5, sp.frameH * 0.5];
    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.5;
    const lx = iso.flip * ((mp[0] / sp.frameW) - 0.5) * sp.w * scale;
    const ly = ((mp[1] / sp.frameH) - ay) * sp.h * scale;
    const c = Math.cos(iso.microRot), s = Math.sin(iso.microRot);
    return { x: cx + lx * c - ly * s, y: cy + lx * s + ly * c };
  },

  _getEmitterOrigin(spKey, cx, cy, scale, flipX) {
    const sp = window.BastiCore.Assets.sprites[spKey];
    if (!sp || !sp.emitterPx) return { x: cx, y: cy - 20 };
    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.5;
    const fx = flipX || 1;
    const lx = fx * ((sp.emitterPx[0] / sp.frameW) - 0.5) * sp.w * scale;
    const ly = ((sp.emitterPx[1] / sp.frameH) - ay) * sp.h * scale;
    return { x: cx + lx, y: cy + ly };
  },

  _getCannonPitCy(citScale) {
    const m = this.getCitadelMetrics(1);
    const sc = citScale || m.sc;
    if (m.sp && m.sp.pit) return Math.round(m.sp.pit.ny * m.h * sc);
    return -14;
  },

  fireCoreVolley(targetAngle, targetEnemy, rateBoost) {
    const p = this.player;
    const count = p.multishot;
    const spread = Math.min(0.13, 0.72 / Math.max(1, count));
    let anyCrit = false;

    // Сверхвысокая скорострельность выше 8.5/s конвертируется в чистый урон (0 лагов, 100% рост DPS!)
    const rawRate = p.fireRate * (rateBoost || 1);
    const overflowDmgMult = rawRate > 8.5 ? (rawRate / 8.5) : 1.0;

    const gunScale = 0.88 * (1 + Math.sin(p.corePop * Math.PI) * 0.22);
    const pitCy = this._getCannonPitCy(0.88);
    const muz = this._getIsoMuzzle('coreT' + p.coreTier, 0, pitCy, targetAngle, gunScale);
    const baseShotAngle = targetEnemy
      ? Math.atan2(this.getHitY(targetEnemy) - muz.y, targetEnemy.x - muz.x)
      : targetAngle;
    const distance = targetEnemy ? Math.hypot(targetEnemy.x - muz.x, this.getHitY(targetEnemy) - muz.y) : 0;
    // Keep one shot on axis if an even fan would straddle a distant target.
    const centerShot = count % 2 === 0 && distance * Math.sin(spread / 2) > targetEnemy?.radius ? count / 2 : -1;
    const startAngle = baseShotAngle - ((count - 1) * spread) / 2;

    for (let i = 0; i < count; i++) {

      const a = i === centerShot ? baseShotAngle : startAngle + i * spread;
      const vx = Math.cos(a) * 640;
      const vy = Math.sin(a) * 640;
      const isCrit = Math.random() < Math.min(1,p.critChance+this.buff('crit'));
      if (isCrit) anyCrit = true;
      const dmg = Math.round(p.damage*(1+this.buff('gun')) * overflowDmgMult * (isCrit ? p.critMult+this.buff('critical') : 1));
      { const shot=this.newBullet();
          shot.kind = 'core';
          shot.source = 'core';
          shot.x = muz.x + Math.cos(a) * 8;
          shot.y = muz.y + Math.sin(a) * 8;
          shot.vx = vx;
          shot.vy = vy;
          shot.distTraveled = 0;
          shot.behindStart = vy < -15;
          shot.radius = isCrit ? 6.5 : 5;
          shot.bulletColor = (p.coreColorTier || 0) > 0 ? this.getTowerPrestigeTheme(p.coreColorTier).bullet : null;
          shot.damage = dmg;
          shot.isCrit = isCrit;
          shot.life = Math.max(1.15, distance / 640 + .2);
        }
    }
    p.recoil = 3.0;
    p.muzzleFlash = 0.085;
    window.BastiCore.Audio.playCoreShot(anyCrit);
  },

  updateSideTurrets(dt, inRange, rateBoost, focusedTarget) {
    const p = this.player;
    const pitCy = this._getCannonPitCy(0.88);

    for (const t of this.turrets) {
      if (!t.type) continue;
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 45);
      if (t.pop > 0) t.pop = Math.max(0, t.pop - dt * 3.8);
      t.cd -= dt;

      const ox = t.x;
      const oy = t.y - pitCy;
      const olen = Math.hypot(ox, oy) || 1;
      const ux = ox / olen;
      const uy = oy / olen;

      let target = focusedTarget?.hp > 0 ? focusedTarget : null;
      if (!target) {
        let bestSectorD = Infinity;
        for (const e of inRange) {
          const vx = e.x - t.x;
          const vy = this.getHitY(e) - t.y;
          const d2 = vx * vx + vy * vy;
          if (e.hp <= 0 || d2 >= bestSectorD) continue;
          const dot = vx * ux + vy * uy;
          if (dot >= 0 || dot * dot <= .18 * .18 * d2) {
            bestSectorD = d2;
            target = e;
          }
        }
        if (!target) target = this.findNearest(t.x, t.y, inRange);
      }
      if (!target) continue;

      const thY = this.getHitY(target);
      const aim = Math.atan2(thY - t.y, target.x - t.x);
      let diff = aim - t.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      t.angle += diff * Math.min(1, dt * 24);

      if (t.cd > 0) continue;

      // После девятого уровня урон башни растёт на 14% за уровень.
      const lvlMult = (t.level <= 9
        ? (1 + (t.level - 1) * 0.42)
        : (4.36 * Math.pow(1.14, t.level - 9))) * this.getMetaTowerMult()*(1+this.buff('tower')+
          (t.type==='ballista'?this.buff('bolt'):t.type==='tesla'?this.buff('tesla')+.15*this.card('tesla_arc'):0));
      const spKey = t.type + 'T' + t.tier;
      const isBackSlot = (t.slotIdx === 0 || t.slotIdx === 1);

      if (t.type === 'ballista') {
        const bSpdMult = 1 + Math.min(8, t.level - 1) * 0.08 + Math.max(0, t.level - 9) * 0.025;
        t.cd = Math.max(0.14, (0.46 / rateBoost) / bSpdMult);
        t.angle = aim;
        t.recoil = 2.4;
        const muz = this._getIsoMuzzle(spKey, t.x, t.y, t.angle, 0.94);
        const shotBase = Math.atan2(thY - muz.y, target.x - muz.x);
        const distance = Math.hypot(target.x - muz.x, thY - muz.y);
        const bolts = t.tier;
        const centerBolt = bolts % 2 === 0 && distance * Math.sin(.05) > target.radius ? bolts / 2 : -1;
        const boltDmgMult = bolts === 3 ? 0.52 : (bolts === 2 ? 0.68 : 1.0);
        const boltDmg = Math.max(4, Math.round((7 + p.damage * 0.40) * lvlMult * boltDmgMult));
        for (let bi = 0; bi < bolts; bi++) {

          const a = bi === centerBolt ? shotBase : shotBase + (bi - (bolts - 1) / 2) * 0.1;
          const vx = Math.cos(a) * 690;
          const vy = Math.sin(a) * 690;
          { const shot=this.newBullet();
          shot.kind = 'ballista';
          shot.source = 'turret';
          shot.slotIdx = t.slotIdx;
          shot.x = muz.x + Math.cos(a) * 5;
          shot.y = muz.y + Math.sin(a) * 5;
          shot.vx = vx;
          shot.vy = vy;
          shot.distTraveled = 0;
          shot.behindStart = isBackSlot && vy < 25;
          shot.radius = 4.5;
          shot.bulletColor = t.colorTier > 0 ? this.getTowerPrestigeTheme(t.colorTier).bullet : null;
          shot.damage = boltDmg;
          shot.life = Math.max(1.15, distance / 690 + .2);
        }
        }
        window.BastiCore.Audio.playBallista();
      } else if (t.type === 'frost') {
        t.cd = Math.max(0.55, (1.04 / rateBoost) / (1 + Math.max(0, t.level - 9) * 0.02));
        t.pop = 0.72;
        const orig = this._getEmitterOrigin(spKey, t.x, t.y, 0.95, 1);
        const shotAng = Math.atan2(thY - orig.y, target.x - orig.x);
        const vx = Math.cos(shotAng) * 500;
        const vy = Math.sin(shotAng) * 500;
        const frostCol = t.colorTier > 0 ? this.getTowerPrestigeTheme(t.colorTier).bullet : '#bae6fd';
        this.addParticles(orig.x, orig.y, frostCol, 4, 60);
        { const shot=this.newBullet();
          shot.kind = 'frost';
          shot.source = 'turret';
          shot.slotIdx = t.slotIdx;
          shot.x = orig.x;
          shot.y = orig.y;
          shot.vx = vx;
          shot.vy = vy;
          shot.distTraveled = 0;
          shot.behindStart = isBackSlot && vy < 25;
          shot.radius = 7;
          shot.splash = Math.min(155, 66 + t.tier * 12 + Math.max(0, t.level - 9) * 3);
          shot.bulletColor = t.colorTier > 0 ? this.getTowerPrestigeTheme(t.colorTier).bullet : null;
          shot.damage = Math.round((12 + p.damage * 0.52) * lvlMult);
          shot.life = Math.max(1.35, Math.hypot(target.x - orig.x, thY - orig.y) / 500 + .2);
        }
        window.BastiCore.Audio.playFrost();
      } else if (t.type === 'tesla') {
        t.cd = Math.max(0.58, (1.08 / rateBoost) / (1 + Math.max(0, t.level - 9) * 0.02));
        t.pop = 0.72;
        const chains = 2*this.card('tesla_arc')+Math.min(9, 2 + t.tier + Math.floor(t.level / 2));
        const hitSet = new Set();
        const orig = this._getEmitterOrigin(spKey, t.x, t.y, 0.95, 1);
        let cx = orig.x, cy = orig.y, cur = target;
        this.addParticles(cx, cy, '#fef08a', 5, 75);
        const dmg = Math.round((16 + p.damage * 0.68) * lvlMult);

        for (let c = 0; c < chains && cur; c++) {
          hitSet.add(cur);
          const curHitY = this.getHitY(cur);
          if (this.lightnings.length < 36) this.lightnings.push({ x1: cx, y1: cy, x2: cur.x, y2: curHitY, color: t.colorTier > 0 ? this.getTowerPrestigeTheme(t.colorTier).bullet : '#38bdf8', life: 0.16 });
          cx = cur.x; cy = curHitY;
          const idx = this.enemies.indexOf(cur);
          if (idx !== -1) this.damageEnemy(cur, idx, dmg, false, '#38bdf8');

          let next = null, bestD = 180 * 180;
          for (const e of inRange) {
            if (hitSet.has(e) || e.hp <= 0) continue;
            const d = (e.x - cx) ** 2 + (this.getHitY(e) - cy) ** 2;
            if (d < bestD) { bestD = d; next = e; }
          }
          cur = next;
        }
        window.BastiCore.Audio.playTesla();
      } else if (t.type === 'mortar') {
        t.cd = Math.max(0.85, (1.65 / rateBoost) / (1 + Math.max(0, t.level - 9) * 0.02));
        t.recoil = 7;
        const flip = Math.cos(t.angle) < -0.05 ? -1 : 1;
        const orig = this._getEmitterOrigin(spKey, t.x, t.y, 0.94, flip);
        const destX = target.x;
        const destY = target.y;
        const dist = Math.hypot(destX - orig.x, destY - orig.y);
        const dur = Math.max(0.42, Math.min(0.84, dist / 350));
        const peakZ = Math.max(58, Math.min(138, 42 + dist * 0.28));
        this.addParticles(orig.x, orig.y, '#fde047', 5, 70);
        { const shot=this.newBullet();
          shot.kind = 'mortar';
          shot.startX = orig.x;
          shot.startY = orig.y;
          shot.x = orig.x;
          shot.y = orig.y;
          shot.gx = orig.x;
          shot.gy = orig.y;
          shot.z = 0;
          shot.target = target;
          shot.targetX = destX;
          shot.targetY = destY;
          shot.t = 0;
          shot.dur = dur;
          shot.peakZ = peakZ;
          shot.radius = 7.5 + t.tier;
          shot.splash = (1+this.buff('area'))*Math.min(165, 82 + Math.min(9, t.level) * 9 + Math.max(0, t.level - 9) * 3);
          shot.bulletColor = t.colorTier > 0 ? this.getTowerPrestigeTheme(t.colorTier).bullet : null;
          shot.damage = Math.round((30 + p.damage * 1.15) * lvlMult);
        }
        window.BastiCore.Audio.playMortarLaunch();
      }
    }
  },

  update(rawDt) {
    if(this.state==='cards')return;
    if (this.state === 'realm' || this.state === 'intro' || this.state === 'prestige') return;
    if (this.shakeTime > 0) { this.shakeTime = Math.max(0, this.shakeTime - rawDt); if (this.shakeTime === 0) this.shakePower = 0; }
    if (this.bannerTimer > 0) this.bannerTimer = Math.max(0, this.bannerTimer - rawDt);
    this.updateTimeOfDay(rawDt);
    this.updateFocusEffects(rawDt);

    if (this.state === 'realm_outro') {
      this.shakeTime = 0;
      this.shakePower = 0;
      this._stepVisualFx(rawDt);
      if (this.victoryFx) this.victoryFx.t += rawDt;
      this._realmOutroTimer -= rawDt;
      if (this._realmOutroTimer <= 0) {
        this.deathAnims = [];
        this.bossDeathFx = [];
        this.victoryFx = null;
        window.BastiCore.Steward.clearRealm();
      }
      return;
    }
    if (this.state !== 'playing') { this.updateTutorialHand(rawDt); return; }
    if (this.worldBannerTimer > 0) {
      this.worldBannerTimer = Math.max(0, this.worldBannerTimer - rawDt);
      const _wb = document.getElementById('world-stage-banner');
      if (_wb) {
        if (this.worldBannerTimer <= 0) { _wb.classList.add('hidden'); _wb.classList.remove('is-visible', 'is-fading'); }
        else if (this.worldBannerTimer <= 0.42) { _wb.classList.add('is-fading'); }
      }
    }
    this._lastRawDt = rawDt;
    window.BastiCore.Steward.tick(rawDt);
    this.updateWallAid(rawDt);
    this.updateTutorialHand(rawDt);

    if (this.bonusTimer > 0) {
      this.bonusTimer -= rawDt;
      if (this.bonusTimer <= 0) {
        const reward = this.getBonusChestReward();
        this._pendingBonusGold = reward;
        document.getElementById('bonus-val-text').textContent = '+' + this.formatNum(reward);
        document.getElementById('btn-bonus').classList.remove('hidden');
      }
    }

    // V9.0 Sub-stepping: keeps bullets & collisions 100% accurate even at 5x-10x test speed!
    const totalSimDt = rawDt * Math.max(0.25, Math.min(10, Number(this.gameSpeed) || 1));
    const subSteps = Math.min(12, Math.max(1, Math.ceil(totalSimDt / 0.04)));
    const subDt = totalSimDt / subSteps;
    for (let _step = 0; _step < subSteps; _step++) {
      if (this.state !== 'playing') break;
      this._stepSimulation(subDt);
    }
    // Count active play time once per frame, independent of speed and substeps.
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - rawDt);
  },

  _stepSimulation(dt) {
    const p = this.player;
    window.BastiCore.V7.tick(this, dt);

    if (p.recoil > 0) p.recoil = Math.max(0, p.recoil - dt * 58);
    if (p.muzzleFlash > 0) p.muzzleFlash = Math.max(0, p.muzzleFlash - dt);
    if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
    if (p.citadelPop > 0) p.citadelPop = Math.max(0, p.citadelPop - dt * 3.6);
    if (p.corePop > 0) p.corePop = Math.max(0, p.corePop - dt * 3.8);
    if (p.aimLockTimer > 0) p.aimLockTimer = Math.max(0, p.aimLockTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    if (p.woundTimer > 0) p.woundTimer = Math.max(0, p.woundTimer - dt);
    if (p.hp < p.maxHp && p.regen > 0) {
      const woundMult = p.woundTimer > 0 ? 0.45 : 1.0;
      p.hp = Math.min(p.maxHp, p.hp + p.regen * dt * woundMult * (1 + this.buff('regen')));
    }

    let skChanged = false;
    ['meteor', 'frost', 'overdrive'].forEach(id => {
      if (this.skills[id].cd > 0) {
        this.skills[id].cd = Math.max(0, this.skills[id].cd - dt/this.cooldownScale());
        skChanged = true;
      }
    });
    if (skChanged) this.updateSkillsUI();

    if (this.waveEnemiesLeft > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        // Open with a formation, then trickle in two reinforcements. Spread
        // the time budget across all three arrivals to avoid long idle gaps.
        const bossWave = this.wave % 10 === 0;
        const formation = this.wave === 1 ? 1 : this.wave === 3 ? 2 : bossWave ? (this.wave >= 25 ? 4 : 3) : this.wave <= 6 ? 4 : this.wave <= 15 ? 5 : 6;
        const phase = this.groupsSent % (formation + 2);
        const batch = Math.max(1, formation - phase);
        let sent = 0;
        while (sent < batch && this.spawnWaveGroup()) sent++;
        this.groupsSent += sent;
        const _stagePace = Math.floor((Math.max(1, this.wave) - 1) / 10) + 1;
        const _baseInt = this.wave > 100 ? Math.max(.56, .72 - (this.wave - 101) * .0022) : this.wave >= 3 ? Math.max(.76, 1.12 - this.wave * .0036) : Math.max(.85, 1.44 - this.wave * .004);
        const _worldPace = _stagePace <= 4 ? 1 : Math.min(1.34, 1 + (_stagePace - 4) * 0.024);
        const interval = _baseInt * _worldPace;
        const beats = phase < formation ? sent * (formation + 1) / (2 * formation) : 1 + (formation - 1) / 4;
        this.spawnTimer = sent ? interval * beats * (bossWave ? 1.42 : 1) * (this.wave >= 21 ? .94 : 1) : .09;
      }
    } else if (this.enemies.length === 0 && !this.thieves && !this.effects.length) {
      const clearBonus = this.waveClearGold(this.wave);
      this.creditLoot('gold', clearBonus);
      this.addFloatText(0, -235, '+' + this.formatNum(clearBonus) + ' G', '#ffdb58', true);
      window.BastiCore.Audio.playWaveClear();
      if (this.wave % 10 === 0) {
        this._beginRealmOutro();
        return;
      }
      // Bank loot still travelling to the castle before the next wave autosaves.
      this.collectPendingLoot();
      this.startWave(this.nextCampaignWave(this.wave));
      this.renderDock();
      if(this.state!=='playing')return;
    }

    const inRange = this.getEnemiesInRange();
    const rateBoost = (this.overdriveTimer>0?2.2:1)*(1+this.buff('rate'));
    const focused = this.getShootableFocusTarget(inRange);

    let hasTarget = false;
    let aimAngle = p.angle;
    let aimTarget = null;
    const pitCy = this._getCannonPitCy(0.88);
    if (focused) {
      aimTarget = focused;
      aimAngle = Math.atan2(this.getHitY(focused) - pitCy, focused.x);
      hasTarget = true;
    } else if (inRange.length > 0) {
      const nearest = this.findNearest(0, 0, inRange);
      if (nearest) {
        aimTarget = nearest;
        aimAngle = Math.atan2(this.getHitY(nearest) - pitCy, nearest.x);
        hasTarget = true;
      }
    }

    let diff = aimAngle - p.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (!(p.aimLockTimer > 0)) p.angle += diff * Math.min(1, dt * 24);

    p.fireCooldown -= dt;
    if (hasTarget && p.fireCooldown <= 0) {
      p.angle = aimAngle;
      p.aimLockTimer = 0.22;
      this.fireCoreVolley(p.angle, aimTarget, rateBoost);
      p.fireCooldown = 1 / Math.min(8.5, p.fireRate * rateBoost);
    }

    window.BastiCore.Allies.update(this,dt);
    this.updateSideTurrets(dt, inRange, (this.overdriveTimer>0?2.2:1)*(1+this.buff('speed')), focused);

    // Затухание вспышек и тряски круговых стен
    if (this.ringWalls && this.ringWalls.length) {
      for (let ri = 0; ri < this.ringWalls.length; ri++) {
        const rw = this.ringWalls[ri];
        if (rw.hitFlash > 0) rw.hitFlash = Math.max(0, rw.hitFlash - dt);
        if (rw.burnGlow > 0) rw.burnGlow = Math.max(0, rw.burnGlow - dt);
        if (rw.shake > 0) rw.shake = Math.max(0, rw.shake - dt * 6);
      }
    }

    // Снаряды
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if(b.kind==='ally_bolt'){window.BastiCore.Allies.bolt(this,b,i,dt);continue;}
      if (b.kind === 'mortar') {
        if (b.target && b.target.hp > 0 && b.t < 0.72) {
          b.targetX += (b.target.x - b.targetX) * Math.min(1, dt * 5);
          b.targetY += (b.target.y - b.targetY) * Math.min(1, dt * 5);
        }
        b.t = Math.min(1, b.t + dt / b.dur);
        const gx = b.startX + (b.targetX - b.startX) * b.t;
        const gy = b.startY + (b.targetY - b.startY) * b.t;
        b.z = 4 * b.peakZ * b.t * (1 - b.t);
        b.gx = gx; b.gy = gy;
        b.x = gx; b.y = gy - b.z;

        if (!b.trail) b.trail = [];
        b.trail.push({ x: b.x, y: b.y });
        if (b.trail.length > 6) b.trail.shift();
        if (Math.random() < 0.45) this.addParticles(b.x, b.y, '#94a3b8', 1, 18, 'smoke');

        if (b.t >= 1) {
          window.BastiCore.Audio.playExplosion(false);
          const mCol = b.bulletColor || '#f97316';
          this.waveFx(b.targetX, b.targetY, 8, b.splash, mCol, 0.28, 0.28);
          this.addParticles(b.targetX, b.targetY, b.bulletColor || '#fb923c', 14, 170);
          window.BastiCore.V7.chain(this,b.targetX,b.targetY,b.splash);
          if(this.card('mortar_napalm')){
            window.BastiCore.V7.addNapalm(this,b.targetX,b.targetY,b.splash,b.damage*.21*this.card('mortar_napalm'));
          }
          for (let k = this.enemies.length - 1; k >= 0; k--) {
            const ek = this.enemies[k];
            if ((ek.x-b.targetX)**2+(ek.y-b.targetY)**2<=(b.splash+ek.radius)**2) {
              this.damageEnemy(ek, k, b.damage, false, '#fb923c');
            }
          }
          this.freeBullet(i);
        }
        continue;
      }

      if (!b.trail) b.trail = [];
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 5) b.trail.shift();

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.distTraveled = (b.distTraveled || 0) + Math.hypot(b.vx, b.vy) * dt;
      b.life -= dt;
      if (b.life <= 0) {
        this.freeBullet(i);
        continue;
      }

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (e.spawnAnim < 0.35 || b.hits?.includes(e)) continue;
        const dx = b.x - e.x, r = b.radius + e.radius;
        if (dx > r || dx < -r) continue;
        const ehY = this.getHitY(e), dy = b.y - ehY;
        if (dx * dx + dy * dy <= r * r) {
          if (b.kind === 'frost') {
            const fCol = b.bulletColor || '#38bdf8';
            this.waveFx(b.x, ehY, 6, b.splash, fCol, 0.24, 0.24);
            this.addParticles(b.x, b.y, b.bulletColor || '#7dd3fc', 7, 100);
            for (let k = this.enemies.length - 1; k >= 0; k--) {
              const ek = this.enemies[k];
              if ((ek.x-b.x)**2+(this.getHitY(ek)-b.y)**2<=(b.splash+ek.radius)**2) {
                ek.slowTimer = 2.8*(1+this.buff('ice'));
                this.damageEnemy(ek, k, b.damage, false, '#7dd3fc');
              }
            }
          } else {
            this.addParticles(b.x, b.y, b.isCrit ? '#fde047' : '#38bdf8', 4, 95);
            this.damageEnemy(e, j, b.damage, b.isCrit);
            if(window.BastiCore.V7.impact(this,b,e))break;
          }
          this.freeBullet(i);
          break;
        }
      }
    }

    // Движение врагов и честный штурм овальных боксов круговых стен и увеличенной Цитадели
    const citRx = 114, citRy = 80;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.spawnAnim < 1) {
        e.spawnAnim = Math.min(1, e.spawnAnim + dt * 2.6);
        continue;
      }
      const hopSpeed = (e.type === 'brute' || e.type === 'boss') ? 5.6 : (e.type === 'raider' ? 10.5 : 8.2);
      if (e.type === 'boss') {
        const prevX = e._prevWalkX !== undefined ? e._prevWalkX : e.x;
        const prevY = e._prevWalkY !== undefined ? e._prevWalkY : e.y;
        const movedDist = Math.hypot(e.x - prevX, e.y - prevY);
        e._prevWalkX = e.x;
        e._prevWalkY = e.y;
        const isWalking = e.freezeTimer <= 0 && e.atkState === 'idle' && !(e.hitStop > 0) && movedDist > 0.04;
        e.bossMoving = isWalking;
        const targetBlend = isWalking ? 1 : 0;
        e.walkBlend = (e.walkBlend || 0) + (targetBlend - (e.walkBlend || 0)) * Math.min(1, dt * 8.5);
        if (isWalking) {
          const move = window.BastiCore.BossMotion.rigs[e.bossMeta.attackStyle].moveMode;
          const stepK = e.bossMeta.attackStyle === 'crystal' ? 0.145 : (move === 'heavyMarch' ? 0.125 : (move === 'swiftStride' ? 0.165 : 0.135));
          e.wobble += Math.max(dt * (move === 'heavyMarch' ? 3.2 : 4.2), movedDist * stepK);
        } else if (e.freezeTimer <= 0 && e.atkState === 'idle' && !(e.hitStop > 0)) {
          e.wobble += dt * 1.6;
        }
        if (e.throwCd > 0) e.throwCd -= dt;
        if (e.weaponCatchT > 0) e.weaponCatchT = Math.max(0, e.weaponCatchT - dt);
        e._bossAge = (e._bossAge || 0) + dt;
        if (this.isEarlyBossDrama(e) && !e._bossEngaged &&
            (e.atkState !== 'idle' || e.siegeHits > 0 || Math.hypot(e.x, e.y) <= 190 || e._bossAge >= 10.5)) {
          e._bossEngaged = true;
        }
      } else {
        e.wobble += dt * hopSpeed;
      }
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e._hitSparks && e._hitSparks.length) {
        for (let hi = e._hitSparks.length - 1; hi >= 0; hi--) {
          e._hitSparks[hi].life -= dt;
          if (e._hitSparks[hi].life <= 0) e._hitSparks.splice(hi, 1);
        }
      }
      if (e.slowTimer > 0) e.slowTimer -= dt;
      if (e.airBounceSquash > 0) e.airBounceSquash = Math.max(0, e.airBounceSquash - dt * 5.2);
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e._burnTick = (e._burnTick || 0) + dt;
        if (e._burnTick >= 0.45) {
          e._burnTick = 0;
          this.addParticles(e.x, this.getHitY(e), '#fb923c', 3, 60);
          if (this.damageEnemy(e, i, Math.max(2, e.burnDps || 4), false, '#fb923c')) continue;
        }
      }
      // Живая 2.5D-физика подброшенных взрывом Метеорита врагов!
      if ((e.airZ || 0) > 0 || (e.airVz || 0) > 0) {
        e.x += (e.airVx || 0) * dt;
        e.y += (e.airVy || 0) * dt;
        e.airZ = (e.airZ || 0) + (e.airVz || 0) * dt;
        e.airVz = (e.airVz || 0) - 440 * dt;
        e.airRot = (e.airRot || 0) + (e.airVrot || 0) * dt;
        e.airVx = (e.airVx || 0) * Math.pow(0.74, dt);
        e.airVy = (e.airVy || 0) * Math.pow(0.74, dt);

        // Удерживаем летящего врага в пределах видимой арены и снаружи Цитадели/стен
        const maxR = this.RANGE_RADIUS + 82;
        const curD = Math.hypot(e.x, e.y);
        if (curD > maxR && curD > 0) {
          e.x = (e.x / curD) * maxR;
          e.y = (e.y / curD) * maxR;
          e.airVx *= -0.35;
          e.airVy *= -0.35;
        }
        const bAir = this.getBlockingRing(e);
        const stopRx = bAir ? bAir.rxEff : (citRx + Math.min(34, e.radius * 0.85));
        const stopRy = bAir ? bAir.ryEff : (citRy + Math.min(26, e.radius * 0.68));
        const stopCy = bAir ? bAir.ring.cy : 0;
        const dyA = e.y - stopCy;
        const nAir = (e.x / stopRx) ** 2 + (dyA / stopRy) ** 2;
        if (nAir < 1 && nAir > 0) {
          const scOut = 1.02 / Math.sqrt(nAir);
          e.x *= scOut;
          e.y = stopCy + dyA * scOut;
        }

        e.airTrailT = (e.airTrailT || 0) - dt;
        if (e.airTrailT <= 0 && e.airZ > 18 && this.particles.length < this.MAX_PARTICLES) {
          e.airTrailT = 0.055;
          this.addParticles(e.x, e.y - e.airZ - 10, Math.random() < 0.5 ? '#fb923c' : '#cbd5e1', 1, 34, 'smoke');
        }

        if (e.airZ <= 0) {
          e.airZ = 0;
          if ((e.airBounces || 0) > 0 && Math.abs(e.airVz) > 60) {
            e.airBounces--;
            e.airVz = -e.airVz * 0.32;
            e.airVx *= 0.55;
            e.airVy *= 0.55;
            e.airVrot *= 0.62;
            e.airBounceSquash = 1.0;
            this.addParticles(e.x, e.y, '#d6c7a1', 5, 92, 'smoke');
            if (this.shockwaves.length < 44) {
              this.waveFx(e.x, e.y, 4, 24, 'rgba(255,214,130,0.55)', 0.18, 0.18);
            }
          } else {
            e.airVz = 0; e.airVx = 0; e.airVy = 0; e.airRot = 0; e.airVrot = 0;
            e.airBounceSquash = 0.75;
            e.hitStop = Math.max(e.hitStop || 0, 0.22);
            this.addParticles(e.x, e.y, '#d6c7a1', 4, 72, 'smoke');
          }
        }
        continue;
      }
      if (e.freezeTimer > 0) {
        e.freezeTimer -= dt;
        if (e.freezeTimer <= 0) this.addParticles(e.x, this.getHitY(e), '#bae6fd', 7, 115, 'shard');
        continue;
      }
      if (e.hitStop > 0) {
        e.hitStop = Math.max(0,e.hitStop-dt);
        continue;
      }

      if(e.type==='spec_goblin'){window.BastiCore.V7.moveThief(this,e,i,dt);continue;}
      if (e.atkState !== 'idle') {
        const aliveBefore = this.enemies.length;
        if (!this._updateEnemyAttack(e, dt)) return;
        if (this.enemies.length < aliveBefore && this.enemies[i] !== e) continue;
        if (e.atkState !== 'idle') continue;
      }

      if (e.attackCd > 0) {
        e.attackCd -= dt * this._enemyAttackRate(e);
      }

      if(this.allies.length&&window.BastiCore.Allies.intercept(this,e,dt))continue;
      let spd = e.slowTimer > 0 ? e.speed * (0.55 + 0.45 * (e.mob && e.mob.slowResist || 0)) : e.speed;
      spd *= (e.aura ? 1.22 : 1) * (1 + .08 * this.card('greed') + (this.waveEvent === 3 ? .12 : 0));
      const _stgSpd = Math.floor((Math.max(1, this.wave || 1) - 1) / 10) + 1;
      if (e.type === 'boss') {
        if (this.isEarlyBossDrama(e)) {
          if (!e._bossEngaged) spd *= (this.getBuiltTurretCount() >= 4 ? 1.52 : 1.28);
        } else if (_stgSpd >= 4 && (e.x * e.x + e.y * e.y) > 215 * 215) {
          spd *= 1.10;
        }
      } else if (_stgSpd >= 4 && e.type !== 'spec_catapult' && e.type !== 'spec_goblin' && (e.x * e.x + e.y * e.y) > 205 * 205) {
        spd *= (_stgSpd >= 8 ? 1.16 : 1.10);
      }
      if (!e.flying && this.moatLevel && window.BastiCore.Landscape.contains(e.x, e.y)) {
        spd *= 1 - this.moatSlow(this.moatLevel) / 100;
      }
      const blk = this.getBlockingRing(e);

      // С 5-го мира (волна 41+) ближние боссы с оружием ИНОГДА бросают его с сальто — СТРОГО ИЗДАЛЕКА!
      if (e.type === 'boss' && !e.range && !e.weaponInFlight && e.throwCd <= 0 && e.attackCd <= 0) {
        const bossStage = Math.floor((Math.max(1, this.wave) - 1) / 10) + 1;
        const style = e.bossMeta && e.bossMeta.attackStyle;
        if (bossStage >= 5 && window.BastiCore.BossMotion?.canThrow(style) && this._isEnemyVisibleOnScreen(e) && e.spawnAnim >= 0.95) {
          let edgeX, edgeY, targetKind, targetRing;
          if (blk) {
            const angW = Math.atan2((e.y - blk.ring.cy) / blk.ryEff, e.x / blk.rxEff);
            edgeX = Math.cos(angW) * blk.ring.rx;
            edgeY = blk.ring.cy + Math.sin(angW) * blk.ring.ry;
            targetKind = 'ring';
            targetRing = blk.ring;
          } else {
            const cRxT = citRx + Math.min(34, e.radius * 0.85);
            const cRyT = citRy + Math.min(26, e.radius * 0.68);
            const angC = Math.atan2(e.y / cRyT, e.x / cRxT);
            edgeX = Math.cos(angC) * citRx;
            edgeY = Math.sin(angC) * citRy;
            targetKind = 'citadel';
            targetRing = null;
          }
          const distToEdge = Math.hypot(e.x - edgeX, e.y - edgeY);
          if (distToEdge >= 122 && Math.hypot(e.x, e.y) <= this.RANGE_RADIUS + 42) {
            e.throwCd = 6.5 + Math.random() * 2.2;
            this._beginEnemyAttack(e, targetKind, targetRing, edgeX, edgeY, 'throwWeapon');
            continue;
          }
        }
      }

      if (e.type === 'spec_catapult') {
        const px0 = e.x, py0 = e.y;
        const dockKey = Math.round(this._dockH || 0);
        if (e.siegeX == null || e.siegeY == null || e._layoutW !== this.width || e._layoutH !== this.height || e._layoutDock !== dockKey) {
          const bCat = this._getCatapultBounds();
          const stillValid = e.siegeX != null && e.siegeY != null
            && this._isCatapultSpotClear(e.siegeX, e.siegeY, bCat)
            && this._catapultMoatClearance(e.siegeX, e.siegeY) >= 1.0;
          if (!stillValid) {
            const others = this.enemies.filter(o => o !== e && o.type === 'spec_catapult' && o.hp > 0);
            const np = this._pickCatapultSiegePoint(others);
            e.siegeX = np.x;
            e.siegeY = np.y;
            e.siegeDist = np.dist;
          }
          e._layoutW = this.width;
          e._layoutH = this.height;
          e._layoutDock = dockKey;
        }
        const targetX = e.siegeX;
        const targetY = e.siegeY;
        const distToStop = Math.hypot(targetX - e.x, targetY - e.y);
        const bCur = this.battleView;
        // Once deployed at (siegeX, siegeY), check only viewport/dock bounds so transient popups never cause jitter.
        const onScreen = this._isCatapultSpotClear(e.x, e.y, bCur, true);
        const blkCat = this.getBlockingRing(e);

        // Catapult parks strictly at its far siege spot outside the moat & 100% visible on screen.
        if (!onScreen || distToStop > 10) {
          const dtx = targetX - e.x, dty = targetY - e.y;
          const dm = Math.hypot(dtx, dty) || 1;
          const step = Math.min(dm, spd * dt);
          e.x += (dtx / dm) * step;
          e.y += (dty / dm) * step;
          // Push out if overlapping any ring wall
          const b2 = this.getBlockingRing(e);
          if (b2 && b2.norm < 1.04) {
            const a = Math.atan2((e.y - b2.ring.cy) / b2.ryEff, e.x / b2.rxEff);
            e.x = Math.cos(a) * b2.rxEff * 1.05;
            e.y = b2.ring.cy + Math.sin(a) * b2.ryEff * 1.05;
          }
          this._containCatapult(e);
          const ds = Math.hypot(e.x - px0, e.y - py0);
          const flipNow = (-e.x) < -2 ? -1 : 1;
          if (ds > 0.01) {
            e.wheelAngle = (e.wheelAngle || 0) + (ds / 18) * flipNow;
            e.isRolling = true;
            e._dustT = (e._dustT || 0) - dt;
            if (e._dustT <= 0 && this.particles.length < this.MAX_PARTICLES) {
              e._dustT = 0.22 + Math.random() * 0.14;
              this.addParticles(e.x - flipNow * 14, e.y + 2, '#c8b48a', 1, 28, 'smoke');
            }
          } else {
            e.isRolling = false;
          }
        } else {
          // Arrived at far siege spot outside the moat: wheels lock & brief setup brace before first shot!
          e.isRolling = false;
          if (!e._deployed) {
            e._deployed = true;
            e.attackCd = Math.max(e.attackCd || 0, 0.85 + Math.random() * 0.30);
          }
          if (e.attackCd <= 0) {
            if (blkCat) {
              const ang = Math.atan2((e.y - blkCat.ring.cy) / blkCat.ryEff, e.x / blkCat.rxEff);
              this._beginEnemyAttack(e, 'ring', blkCat.ring, Math.cos(ang) * blkCat.ring.rx, blkCat.ring.cy + Math.sin(ang) * blkCat.ring.ry);
            } else {
              const ang = Math.atan2(e.y / citRy, e.x / citRx);
              this._beginEnemyAttack(e, 'citadel', null, Math.cos(ang) * citRx, Math.sin(ang) * citRy);
            }
          }
        }
        continue;
      }

      if (blk) {
        const ring = blk.ring;
        const rxEff = blk.rxEff;
        const ryEff = blk.ryEff;
        const dxC = e.x;
        const dyC = e.y - ring.cy;
        const distC = Math.hypot(dxC, dyC) || 1;
        const distCenter = e.range ? Math.hypot(e.x, e.y) : 0;
        // Ranged bosses measure the actual distance to the wall on their approach ray.
        let stopNorm = e.range ? 1 + e.range / 980 : 1.02;
        if(e.type==='boss' && e.range){
          const a=Math.atan2(dyC/ryEff,dxC/rxEff);
          const wallDist=Math.hypot(dxC-Math.cos(a)*ring.rx,dyC-Math.sin(a)*ring.ry);
          stopNorm=wallDist>e.range ? 1.03 : blk.norm;
        }
        const needWalk = e.range
          ? ((distCenter > this.RANGE_RADIUS - 28 || blk.norm > stopNorm) && blk.norm > 1.03)
          : (blk.norm > 1.02);

        if (needWalk) {
          const nx = e.x - (dxC / distC) * spd * dt;
          const ny = e.y - (dyC / distC) * spd * dt;
          const nextNorm = (nx/rxEff)**2+((ny-ring.cy)/ryEff)**2;
          if (nextNorm <= 1.0) {
            const ang = Math.atan2((ny - ring.cy) / ryEff, nx / rxEff);
            e.x = Math.cos(ang) * rxEff;
            e.y = ring.cy + Math.sin(ang) * ryEff;
          } else {
            e.x = nx;
            e.y = ny;
          }
        } else {
          const ang = Math.atan2(dyC / ryEff, dxC / rxEff);
          const wx = Math.cos(ang) * ring.rx;
          const wy = ring.cy + Math.sin(ang) * ring.ry;
          if (blk.norm < 1.0) {
            e.x = Math.cos(ang) * rxEff;
            e.y = ring.cy + Math.sin(ang) * ryEff;
          }
          if (e.attackCd <= 0) {
            this._beginEnemyAttack(e, 'ring', ring, wx, wy);
          }
        }
        continue;
      }

      const cRx = citRx + Math.min(34, e.radius * 0.85);
      const cRy = citRy + Math.min(26, e.radius * 0.68);
      const cNorm = Math.hypot(e.x / cRx, e.y / cRy);
      const dist = Math.hypot(e.x, e.y) || 1;
      const needWalkCit = e.range
        ? (dist > Math.min(this.RANGE_RADIUS - 30, e.range) && cNorm > 1.04)
        : (cNorm > 1.02);

      if (needWalkCit) {
        const nx = e.x - (e.x / dist) * spd * dt;
        const ny = e.y - (e.y / dist) * spd * dt;
        if ((nx/cRx)**2+(ny/cRy)**2 <= 1.0) {
          const ang = Math.atan2(ny / cRy, nx / cRx);
          e.x = Math.cos(ang) * cRx;
          e.y = Math.sin(ang) * cRy;
        } else {
          e.x = nx;
          e.y = ny;
        }
      } else {
        const ang = Math.atan2(e.y / cRy, e.x / cRx);
        if (cNorm < 1.0) {
          e.x = Math.cos(ang) * cRx;
          e.y = Math.sin(ang) * cRy;
        }
        if (e.attackCd <= 0) {
          this._beginEnemyAttack(e, 'citadel', null, Math.cos(ang) * citRx, Math.sin(ang) * citRy);
        }
      }
    }

    this.separateEnemies(citRx, citRy);
    if (this.wave % 10 === 0) {
      for (const e of this.enemies) if (e.type === 'boss') this._fitBossFlank(e);
    }
    this.updateEnemyProjectiles(dt);
    if (this.state !== 'playing') return;
    this.updateEnemySlashes(dt);

    // Анимации гибели врагов + взрыв босса + отскакивающие кости
    for (let i = this.bossDeathFx.length - 1; i >= 0; i--) {
      const fx = this.bossDeathFx[i];
      fx.t += dt;
      if (fx.t >= fx.maxLife) this.bossDeathFx.splice(i, 1);
    }
    this._stepDeathAnims(dt);

    for (let i = this.bonePieces.length - 1; i >= 0; i--) {
      const bp = this.bonePieces[i];
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      bp.z += bp.vz * dt;
      bp.vz -= 540 * dt;
      if (bp.z <= 0) {
        bp.z = 0;
        if (Math.abs(bp.vz) > 48) {
          bp.vz = -bp.vz * 0.42;
          bp.vx *= 0.68;
          bp.vy *= 0.68;
          bp.vrot *= 0.65;
        } else {
          bp.vz = 0;
          bp.vx *= 0.82;
          bp.vy *= 0.82;
          bp.vrot *= 0.72;
        }
      } else {
        bp.vx *= 0.98;
        bp.vy *= 0.98;
      }
      bp.rot += bp.vrot * dt;
      bp.life -= dt;
      if (bp.life <= 0) this.bonePieces.splice(i, 1);
    }

    // Лут
    let lootCollected = false;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      const dist = Math.hypot(pk.x, pk.y) || 1;
      const pull = Math.min(540, 80 + pk.age * 380);
      pk.x -= (pk.x / dist) * pull * dt;
      pk.y -= (pk.y / dist) * pull * dt;

      if (dist < 40) {
        this.creditLoot(pk.kind, pk.val);
        window.BastiCore.Audio.playCoin();
        this.pickups.splice(i, 1);
        lootCollected = true;
      }
    }
    if (lootCollected) {
      this.updateHUD();
      this.renderDock();
    }

    // Эффекты
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].life -= dt;
      if (this.lightnings[i].life <= 0) this.lightnings.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      sw.r = Math.max(0.5, sw.maxR * Math.max(0, 1 - sw.life / Math.max(0.001, sw.maxLife)));
      if (sw.life <= 0) {const list=this.shockwaves;this._shockwavePool.push(list[i]);const last=list.pop();if(i<list.length)list[i]=last;}
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vx *= 0.91; pt.vy *= 0.91;
      pt.rot += 5 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this._particlePool.push(pt);
        this.particles.splice(i, 1);
      }
    }
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const ft = this.floatTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) {const list=this.floatTexts;this._floatTextPool.push(list[i]);const last=list.pop();if(i<list.length)list[i]=last;}
    }
  },

  drawShadow(ctx, x, y, w, h) {
    const sh = window.BastiCore.Assets.shadowCanvas;
    if (!sh) return;
    ctx.drawImage(sh, x - w / 2, y - h / 2, w, h);
  },

  BOSS_HIT_DURATION: 0.14,
  drawSprite(ctx, key, x, y, scaleX, scaleY, rotation, flash, frameIdx, freezeAlpha, tintId) {
    if (key.startsWith('citadelT') && !window.BastiCore.Assets.sprites[key]) key = 'citadelT1';
    const sp = window.BastiCore.Assets.sprites[key];
    if (!sp) return;
    const srcCanvas = tintId ? window.BastiCore.Assets.getTintedCanvas(key, tintId) : sp.canvas;
    if (!srcCanvas) return;
    const ay = sp.anchorY !== undefined ? sp.anchorY : 0.5;
    const px = sp.padWorldX || 0;
    const py = sp.padWorldY || 0;
    const dw = sp.w + px * 2;
    const dh = sp.h + py * 2;
    const dx = -sp.w / 2 - px;
    const dy = -sp.h * ay - py;
    const fw = sp.drawFrameW || sp.frameW;
    const fh = sp.drawFrameH || sp.frameH;
    ctx.save();
    ctx.translate(x, y);
    if (rotation) ctx.rotate(rotation);
    if (scaleX !== 1 || scaleY !== 1) ctx.scale(scaleX, scaleY);
    if (key.startsWith('enemyBoss')) {
      flash = false;
      freezeAlpha = 0;
    }
    if (sp.cols > 1) {
      const fr = Math.max(0, Math.min(sp.cols - 1, frameIdx || 0));
      const sx = fr * fw;
      ctx.drawImage(srcCanvas, sx, 0, fw, fh, dx, dy, dw, dh);
      if (flash) {
        if (sp.hitCanvas) {
          ctx.globalAlpha = 0.54;
          ctx.drawImage(sp.hitCanvas, sx, 0, fw, fh, dx, dy, dw, dh);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.45;
          ctx.drawImage(srcCanvas, sx, 0, fw, fh, dx, dy, dw, dh);
        }
      }
    } else {
      ctx.drawImage(srcCanvas, dx, dy, dw, dh);
      if (freezeAlpha > 0 && sp.freezeCanvas === undefined) {
        sp.freezeCanvas = window.BastiCore.Assets._makeFreezeBuffer(sp.canvas);
      }
      if (freezeAlpha > 0 && sp.freezeCanvas) {
        ctx.save();
        ctx.globalAlpha = freezeAlpha;
        ctx.drawImage(sp.freezeCanvas, dx, dy, dw, dh);
        ctx.restore();
      }
      if (flash) {
        const hitAlpha = sp.hitAlpha !== undefined ? sp.hitAlpha : 0.54;
        const mask=sp.lazyHit ? window.BastiCore.Assets.citadelHitMask(sp) : sp.hitCanvas;
        if (mask) {
          ctx.globalAlpha = hitAlpha;
          ctx.drawImage(mask, dx, dy, dw, dh);
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.min(0.45, hitAlpha);
          ctx.drawImage(srcCanvas, dx, dy, dw, dh);
        }
      }
    }
    ctx.restore();
  },

  _drawSingleTurret(ctx, t, sx, sy, pulse) {
    const colorTier = t.colorTier || 0;
    const th = this.getTowerPrestigeTheme(colorTier);

    // === V3.7_TURRET_AURA_START ===
    if (t.tier >= 2 || colorTier > 0) {
      ctx.save();
      if (colorTier > 0 && th.glow) {
      window.BastiCore.V7.glow(ctx,['gold','red','blue','purple','green'][t.colorTier%5]||'gold',sx,sy-8,34,.58+pulse*.18);







      }
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 18 + t.tier * 2 + (colorTier > 0 ? 2 : 0), 12 + t.tier * 1.4 + (colorTier > 0 ? 1 : 0), 0, 0, Math.PI * 2);
      ctx.strokeStyle = colorTier > 0 ? th.ring : (t.tier === 3 ? '#ffd859' : '#38bdf8');
      ctx.lineWidth = colorTier > 0 ? 3.2 : (t.tier === 3 ? 3.0 : 2.4);
      ctx.globalAlpha = 0.78 + pulse * 0.16;
      ctx.stroke();
      ctx.restore();
    }
    // === V3.7_TURRET_AURA_END ===

    const spKey = t.type + 'T' + t.tier;
    const tintId = colorTier > 0 ? th.id : null;
    const popScale = 1 + Math.sin(t.pop * Math.PI) * 0.22;
    if (t.type === 'ballista') {
      const iso = this._resolveIsoDir(t.angle);
      this.drawSprite(ctx, spKey, sx, sy, 0.94 * popScale * iso.flip, 0.94 * popScale, iso.microRot, t.pop > 0.5, iso.frame, 0, tintId);
    } else if (t.type === 'mortar') {
      const flipX = Math.cos(t.angle) < -0.05 ? -1 : 1;
      const sq = Math.min(1, t.recoil / 7);
      const sqX = 1 + sq * 0.18;
      const sqY = 1 - sq * 0.18;
      this.drawSprite(ctx, spKey, sx, sy, 0.94 * popScale * sqX * flipX, 0.94 * popScale * sqY, 0, t.pop > 0.5, 0, 0, tintId);
    } else {
      const pulseX = 1 + Math.sin(t.pop * Math.PI) * 0.14;
      const pulseY = 1 - Math.sin(t.pop * Math.PI) * 0.08;
      this.drawSprite(ctx, spKey, sx, sy, 0.95 * pulseX, 0.95 * pulseY, 0, t.pop > 0.45, 0, 0, tintId);
      if (t.pop > 0.25) {
        const em = this._getEmitterOrigin(spKey, sx, sy, 0.95, 1);
        ctx.save();
        ctx.globalAlpha = t.pop * 0.72;
        ctx.fillStyle = colorTier > 0 ? th.badge : (t.type === 'frost' ? '#7dd3fc' : '#fef08a');
        ctx.beginPath();
        ctx.arc(em.x, em.y, 12 * t.pop, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

  },

  _drawTurretLevelBadge(ctx, t, sx, sy) {
    const colorTier = t.colorTier || 0;
    const th = this.getTowerPrestigeTheme(colorTier);
    const isBack = sy < -150;
    const bx = sx + (sx < -6 ? -15 : 15);
    const by = isBack ? (sy - 6) : (sy + 13);
    ctx.beginPath();
    ctx.arc(bx, by, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = colorTier > 0 ? th.badge : (t.tier === 3 ? '#fde047' : (t.tier === 2 ? '#fed7aa' : '#ffedd5'));
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#141820';
    ctx.stroke();
    ctx.fillStyle = '#141820';
    ctx.font = t.level >= 10 ? '900 10.5px Rubik, Nunito, sans-serif' : '900 11.5px Rubik, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(t.level, bx, by + 0.5);
  },

  drawCitadelHealthBar(ctx) {
    if (!this.player || this.state === 'menu') return;
    const p = this.player;
    const bw = 122, bh = 19;
    const _cm = this.getCitadelMetrics(1);
    const _ay = (_cm.sp && _cm.sp.anchorY !== undefined) ? _cm.sp.anchorY : 0.7788;
    // Поднимаем полоску жизней Цитадели высоко над башней — все 4 пушки и главный ствол 100% открыты!
    const bx = -bw / 2;
    const by = Math.min(-262, -Math.round(_cm.rh * _ay + (p.citadelTier >= 5 ? 60 : 54)));

    if (p.displayHp === undefined) p.displayHp = p.hp;
    if (p.displayHp > p.hp) {
      p.displayHp = Math.max(p.hp, p.displayHp - Math.max(18, p.maxHp * 0.32) * (this._lastRawDt || 0.016));
    } else {
      p.displayHp = p.hp;
    }

    const hpPct = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    const ghostPct = Math.max(hpPct, Math.min(1, p.displayHp / Math.max(1, p.maxHp)));

    ctx.save();
    if (hpPct < 0.30) {
      const warnA = 0.25 + 0.25 * Math.sin(performance.now() * 0.012);
      ctx.fillStyle = `rgba(244, 63, 94, ${warnA})`;
      ctx.beginPath();
      ctx.roundRect(bx - 7, by - 7, bw + 14, bh + 14, 11);
      ctx.fill();
    }

    ctx.fillStyle = '#1c2129';
    ctx.beginPath();
    ctx.roundRect(bx - 3.5, by - 3.5, bw + 7, bh + 7, 9);
    ctx.fill();

    ctx.fillStyle = '#281822';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 6);
    ctx.fill();

    if (ghostPct > hpPct + 0.005) {
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * ghostPct, bh, 6);
      ctx.fill();
    }

    if (hpPct > 0) {
      const grd = ctx.createLinearGradient(0, by, 0, by + bh);
      if (hpPct > 0.5) {
        grd.addColorStop(0, '#ff4d6d');
        grd.addColorStop(1, '#d9163f');
      } else if (hpPct > 0.25) {
        grd.addColorStop(0, '#fb923c');
        grd.addColorStop(1, '#dc2626');
      } else {
        grd.addColorStop(0, '#f43f5e');
        grd.addColorStop(1, '#9f1239');
      }
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.roundRect(bx, by, Math.max(6, bw * hpPct), bh, 6);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.roundRect(bx + 3, by + 2, Math.max(0, bw * hpPct - 6), 5, 3);
      ctx.fill();
    }

    if (p.maxShield > 0 && p.shield > 0) {
      const shPct = Math.min(1, p.shield / p.maxShield);
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(bx + 1, by - 5.5, bw * shPct - 2, 5.5, 3);
      ctx.fill();
      ctx.strokeStyle = '#1c2129';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    const hx = bx - 3, hy = by + bh / 2;
    ctx.fillStyle = '#ff3b5c';
    ctx.strokeStyle = '#1c2129';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 7.5);
    ctx.bezierCurveTo(hx - 11.5, hy, hx - 10.5, hy - 9.5, hx, hy - 4);
    ctx.bezierCurveTo(hx + 10.5, hy - 9.5, hx + 11.5, hy, hx, hy + 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 13.5px Rubik, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#1c2129';
    const label = Math.ceil(p.hp) + (p.shield > 0 ? ' +' + Math.ceil(p.shield) : '');
    ctx.strokeText(label, 4, by + bh / 2 + 0.5);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 4, by + bh / 2 + 0.5);
    ctx.restore();
  },

  _isBulletBehindCitadel(b) {
    if (b.kind === 'mortar') return false;
    const m = this.getCitadelMetrics(1);
    const ay = (m.sp && m.sp.anchorY !== undefined) ? m.sp.anchorY : 0.76;
    const topY = -m.rh * ay;
    const botY = m.rh * (1 - ay);
    const halfW = m.rw * 0.34;

    // 1. Выстрелы главной пушки или задних турелей вверх: скрываются за башней/пушкой, пока не выйдут за верхний край!
    if (b.behindStart && b.vy < -12) {
      if (b.y > topY - 10) return true;
    }

    // 2. Снаряды любых башен, пролетающие вверх/поперёк через корпус Цитадели, прячутся за её стеной
    if (b.vy < -15 && Math.abs(b.x) < halfW && b.y > topY - 4 && b.y < botY - 8) {
      return true;
    }
    return false;
  },

  _drawBulletsPass(ctx, behindPass) {
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i];
      const isBehind = this._isBulletBehindCitadel(b);
      if (behindPass !== isBehind) continue;

      // При старте выстрела строго вверх плавно проявляем снаряд, как только он покидает ствол
      let alphaMult = 1;
      if (behindPass && b.source === 'core' && b.vy < -15 && (b.distTraveled || 0) < 20) {
        alphaMult = Math.max(0, ((b.distTraveled || 0) - 4) / 16);
        if (alphaMult <= 0.02) continue;
      }

      if (b.trail && b.trail.length > 1 && this.bullets.length < 75) {
        ctx.save();
        for (let ti = 0; ti < b.trail.length; ti++) {
          const tp = b.trail[ti];
          const k = (ti + 1) / (b.trail.length + 1);
          ctx.globalAlpha = (b.kind === 'mortar' ? k * 0.38 : k * 0.55) * alphaMult;
          ctx.fillStyle = b.bulletColor || (b.kind === 'mortar' ? '#fdba74' : (b.kind === 'frost' ? '#bae6fd' : (b.isCrit ? '#fde047' : '#60a5fa')));
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, Math.max(1.5, b.radius * k * 0.85), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (b.kind === 'mortar') {
        const shX = b.gx !== undefined ? b.gx : b.x;
        const shY = b.gy !== undefined ? b.gy : b.y + 12;
        const zNorm = Math.max(0, 1 - (b.z || 0) / 210);
        ctx.beginPath();
        ctx.ellipse(shX, shY, b.radius * 1.05 * zNorm, b.radius * 0.48 * zNorm, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(10, 16, 16, ${0.34 * zNorm})`;
        ctx.fill();

        const shellSc = 1 + (b.z || 0) * 0.0028;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.scale(shellSc, shellSc);
        ctx.beginPath(); ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#1e293b'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = b.bulletColor || '#fb923c'; ctx.stroke();
        ctx.beginPath(); ctx.arc(-b.radius * 0.28, -b.radius * 0.28, b.radius * 0.34, 0, Math.PI * 2);
        ctx.fillStyle = '#fdba74'; ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.globalAlpha = alphaMult;

      if (!behindPass) {
        ctx.beginPath();
        ctx.ellipse(b.x + 3, b.y + 14, b.radius * 0.9, b.radius * 0.45, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(10, 16, 16, 0.25)';
        ctx.fill();
      }

      const ang = Math.atan2(b.vy, b.vx);
      ctx.translate(b.x, b.y);
      ctx.rotate(ang);
      if (b.kind === 'ballista'||b.kind==='ally_bolt') {
        if(b.kind==='ally_bolt'){ctx.fillStyle='#56bcff';ctx.fillRect(-18,-2,14,4);}
        ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 4.6;
        ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.strokeStyle = b.bulletColor || '#fde047'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(10, 0); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, 0, b.radius + 2.5, 0, Math.PI * 2);
        ctx.fillStyle = b.kind === 'frost' ? 'rgba(125,211,252,0.35)' : (b.isCrit ? 'rgba(253,224,71,0.35)' : 'rgba(56,189,248,0.35)');
        ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = b.isCrit ? '#fde047' : (b.bulletColor || (b.kind === 'frost' ? '#bae6fd' : '#38bdf8'));
        ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#151c1d'; ctx.stroke();
        ctx.beginPath(); ctx.arc(-b.radius * 0.3, -b.radius * 0.3, b.radius * 0.35, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff'; ctx.fill();
      }
      ctx.restore();
    }
  },

  _renderCitadelAssembly(ctx) {
    const _cTierSh = this.player ? this.player.citadelTier : 1;
    const _cPopSh = this.player ? (1 + Math.sin(this.player.citadelPop * Math.PI) * 0.12) : 1;
    this.drawCitadelShadow(ctx, _cTierSh, _cPopSh);

    // Воздушный прозрачный Энерго-щит рисуется СТРОГО ЗА Цитаделью и пушками — без перекрытия и без нижнего кружка!
    if (this.player && this.player.shield > 0) {
      const shNow = performance.now() * 0.001;
      const shPct = Math.max(0.15, Math.min(1, this.player.shield / Math.max(1, this.player.maxShield)));
      const shFlash = this.shieldHitFlash || 0;
      const shRx = 148;
      const lift=_cTierSh>=5?32:_cTierSh===4?24:0;
      const shRy = 148+lift;
      const shCy = -76-lift;

      ctx.save();
      ctx.translate(0, shCy);

      // Очень мягкая прозрачная сфера-аура (охватывает всю башню включая фундамент и ворота)
      window.BastiCore.V7.glow(ctx,'shield',0,0,shRx,.36+shFlash*.32);

      // Тонкое деликатное вращающееся силовое кольцо по периметру
      ctx.save();
      ctx.rotate(shNow * 0.36);
      ctx.setLineDash([28, 16, 8, 16]);
      ctx.lineWidth = 2.1 + shFlash * 1.6;
      ctx.strokeStyle = shFlash > 0.12
        ? 'rgba(255, 255, 255, 0.78)'
        : `rgba(147, 224, 255, ${(0.30 + shPct * 0.24).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, shRx, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-shNow * 0.68);
      ctx.setLineDash([10, 24]);
      ctx.lineWidth = 1.3;
      ctx.strokeStyle = `rgba(186, 230, 253, ${(0.22 + shFlash * 0.22).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(0, 0, shRx - 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.fillStyle = `rgba(224, 242, 254, ${(0.48 + shFlash * 0.38).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * shRx, Math.sin(a) * shRx, 2.3 + shFlash * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    }

    const citPop = this.player ? (1 + Math.sin(this.player.citadelPop * Math.PI) * 0.12) : 1;
    const cTier = this.player ? this.player.citadelTier : 1;
    const cColorTier = this.player ? (this.player.citadelColorTier || 0) : 0;
    const cTheme = this.getTowerPrestigeTheme(cColorTier);
    const baseHit = this.player && (this.player.hitFlash > 0 || this.player.citadelPop > 0.6);
    this.drawSprite(ctx, 'citadelT' + cTier, 0, 0, 0.88 * citPop, 0.88 * citPop, 0, baseHit, 0, 0, cColorTier > 0 ? cTheme.id : null);

    const m = this.getCitadelMetrics(citPop);
    const bastions = m.sp && m.sp.bastions ? m.sp.bastions : null;
    const list = this.turrets.length ? this.turrets : this.TURRET_SLOTS.map((s, idx) => ({
      slotIdx: idx, x: s.ox, y: s.oy, type: null, level: 0, tier: 1, colorTier: 0, angle: s.angle, recoil: 0, pop: 0
    }));
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.008);
    const ringR = Math.round(0.082 * m.rw);

    const roofItems = [];
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      const b = bastions && bastions[t.slotIdx !== undefined ? t.slotIdx : i];
      const sx = b ? b.nx * m.rw : t.x;
      const sy = b ? b.ny * m.rh : t.y;
      if (!t.type) {
        if (this.pendingTurretBuild) {
          ctx.beginPath();
          ctx.arc(sx, sy, ringR, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(128, 219, 59, ${0.42 + pulse * 0.35})`;
          ctx.fill();
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = '#d9f99d';
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(sx, sy, ringR + 5 + pulse * 4, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(128, 219, 59, 0.72)';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      } else {
        roofItems.push({ kind: 'turret', sortY: sy, t, sx, sy });
      }
    }

    const pitCy = this._getCannonPitCy(0.88 * citPop);
    roofItems.push({ kind: 'core', sortY: pitCy });
    roofItems.sort((a, b) => a.sortY - b.sortY);

    for (let i = 0; i < roofItems.length; i++) {
      const ri = roofItems[i];
      if (ri.kind === 'turret') {
        this._drawSingleTurret(ctx, ri.t, ri.sx, ri.sy, pulse);
      } else {
        const gunTier = this.player ? this.player.coreTier : 1;
        const gunColorTier = this.player ? (this.player.coreColorTier || 0) : 0;
        const gunTheme = this.getTowerPrestigeTheme(gunColorTier);
        const gunTintId = gunColorTier > 0 ? gunTheme.id : null;
        const gunPop = this.player ? (1 + Math.sin(this.player.corePop * Math.PI) * 0.22) : 1;
        const gunKey = 'coreT' + gunTier;
        if (this.player) {
          const aim = this.player.angle;
          const iso = this._resolveIsoDir(aim);
          const sc = 0.88 * gunPop;
          const drawFlash = () => {
            if (!(this.player.muzzleFlash > 0)) return;
            const ft = Math.max(0, Math.min(1, this.player.muzzleFlash / 0.085));
            const muz = this._getIsoMuzzle(gunKey, 0, pitCy, aim, sc);
            ctx.save();
            ctx.globalAlpha = ft;
            ctx.fillStyle = gunColorTier > 0 ? gunTheme.bullet : '#7dd3fc';
            ctx.beginPath();
            ctx.arc(muz.x, muz.y, 11 * ft + 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(muz.x, muz.y, 5.5 * ft + 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          };

          if (iso.baseKey === 'N') drawFlash();
          this.drawSprite(ctx, gunKey, 0, pitCy, sc * iso.flip, sc, iso.microRot, this.player.corePop > 0.55, iso.frame, 0, gunTintId);
          if (iso.baseKey !== 'N') drawFlash();
        } else {
          const menuAim = Math.sin(performance.now() * 0.001) * 0.7 + 0.6;
          const iso = this._resolveIsoDir(menuAim);
          this.drawSprite(ctx, 'coreT1', 0, pitCy, 0.88 * iso.flip, 0.88, iso.microRot, false, iso.frame);
        }
      }
    }
    // Draw turret level badges after all roof sprites so front turrets never cover back badges.
    for (let i = 0; i < roofItems.length; i++) {
      const ri = roofItems[i];
      if (ri.kind === 'turret') {
        this._drawTurretLevelBadge(ctx, ri.t, ri.sx, ri.sy);
      }
    }

    if (this.overdriveTimer > 0) {
      const now = performance.now() * 0.001;
      const pulse = 0.65 + 0.35 * Math.sin(now * 16);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      window.BastiCore.V7.glow(ctx,'blue',0,-62,76,.36*pulse);








      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const stepSeed = Math.floor(now * 18);
      for (let k = 0; k < 4; k++) {
        const a0 = now * 2.2 + k * (Math.PI * 0.5);
        const a1 = a0 + 0.85;
        const rad = 64 + (k % 2) * 9;
        const pts = [];
        for (let s = 0; s <= 4; s++) {
          const frac = s / 4;
          const a = a0 + (a1 - a0) * frac;
          const jit = (s === 0 || s === 4) ? 0 : (Math.sin(stepSeed * 7.3 + k * 5.1 + s * 11.7) * 7.5);
          pts.push([Math.cos(a) * (rad + jit), -60 + Math.sin(a) * (rad * 0.78 + jit)]);
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
        ctx.lineWidth = 4.2;
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
        ctx.stroke();
        ctx.lineWidth = 1.8;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
      ctx.restore();
    }

    if (this.player && this.player.invulnTimer > 0) {
      const ip = 0.55 + 0.35 * Math.sin(performance.now() * 0.018);
      ctx.save();
      ctx.strokeStyle = '#ffe46b';
      ctx.lineWidth = 4;
      ctx.globalAlpha = Math.min(0.9, this.player.invulnTimer * 0.5) * ip;
      ctx.beginPath();
      ctx.arc(0, -76, 152, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    this.drawCitadelHealthBar(ctx);
  },

  _canvasRatio() {
    const native = Math.min(window.devicePixelRatio || 1, 2);
    const bossWave = this._touchCanvas && this.wave > 0 && this.wave % 10 === 0;
    const finalBoss = bossWave && this.worldIdx >= 23;
    const slow = bossWave && this._slowBossFrames;
    if (!this._lightCanvas && !this._dense && !slow && !finalBoss) return native;
    // Keep the tighter limit when a slow boss fight also becomes crowded.
    const cap = slow ? 1.15 : finalBoss ? 1.6 : 2;
    const pixels = slow ? 480000 : this._dense ? 510000 : finalBoss ? 820000 : 850000;
    const floor = this._dense ? .65 : slow ? .8 : 1;
    return Math.min(native, cap, this._lightCanvas ? 1.5 : 2,
      Math.max(floor, Math.sqrt(pixels / (window.innerWidth * window.innerHeight))));
  },

  render() {
    const ctx = this.ctx;
    const nowMs = performance.now();
    const crowded = this.enemies.length > 32;
    // Keep HUD at native resolution. Limit fill cost in dense fights with hysteresis.
    if(this.enemies.length >= (this._lightCanvas ? 56 : 96)) this._dense=true;
    else if(this.enemies.length < (this._lightCanvas ? 36 : 60)) this._dense=false;
    const target = this._canvasRatio();
    if(Math.abs(this.dpr-target)>.01){
      this.dpr=target;
      this.canvas.width=Math.round(this.width*target);
      this.canvas.height=Math.round(this.height*target);
    }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const w = this.WORLDS[this.worldIdx];
    ctx.fillStyle = this.terrainEdgeColor || w.base;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(this.cx, this.cy);
    ctx.scale(this.camScale, this.camScale);

    // 1. Запечённая земля и круг огня
    if (this.terrainCache) {
      const half = this.terrainCache.width / 2;
      ctx.drawImage(this.terrainCache, -half, -half);
    }

    if (this.moatLevel) window.BastiCore.Landscape.drawMoat(ctx);
    this.drawGroundTimeTint(ctx);
    window.BastiCore.V7.draw(this,ctx);

    // 2. Ударные волны
    for (const sw of this.shockwaves) {
      if (!(sw.r > 0) || !(sw.maxLife > 0)) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, sw.life / sw.maxLife));
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, Math.max(0.5, sw.r), 0, Math.PI * 2);
      ctx.lineWidth = 5;
      ctx.strokeStyle = sw.color;
      ctx.stroke();
      ctx.restore();
    }

    // 2.5. Разрушенные кольца (обломки на земле под всеми живыми объектами)
    const activeRings = [];
    for (let i = 0; i < this.ringWalls.length; i++) {
      const r = this.ringWalls[i];
      if (r.hp <= 0) this.drawRingWallHalf(ctx, r, false);
      else activeRings.push(r);
    }
    activeRings.sort((a, b) => a.rx - b.rx);
    for (let i = 0; i < activeRings.length; i++) {
      this.drawRingWallShadow(ctx, activeRings[i]);
    }
    const N = activeRings.length;

    // 3. Честная многослойная 2.5D-сортировка
    const drawList = this._drawList || (this._drawList = []);
    drawList.length = 0;
    const propPool = this._propDrawItems || (this._propDrawItems = []);
    for (let i = 0; i < this.decorProps.length; i++) {
      const d = this.decorProps[i];
      if(Math.abs(d.x)>this.width*.5/this.camScale+110 || d.y< -this.cy/this.camScale-100 || d.y>(this.height-this.cy)/this.camScale+160)continue;
      const pi = propPool[i] || (propPool[i] = { kind: 'prop' });
      pi.layer = this._getDepthLayer(d.x, d.y, activeRings); pi.sortY = d.y; pi.ref = d;
      drawList.push(pi);
    }
    // Keep ground bursts behind nearby bosses even when their feet are farther up the screen.
    if (this.bossGroundFx?.length) {
      const bosses = this._fxBosses || (this._fxBosses = []);
      bosses.length = 0;
      for (const e of this.enemies) if (e.type === 'boss') bosses.push(e);
      for (const fx of this.bossGroundFx) {
        // Only omit decorative copies. Keep every contact effect and simulation event.
        if (fx.field && this._touchCanvas && fx.mobileOmit) continue;
        if (fx.field && !fx.depthSort) {
          window.BastiCore.BossMotion.effect(ctx, fx);
          continue;
        }
        fx.kind = 'terrainFx';
        fx.layer = this._getDepthLayer(fx.x, fx.y, activeRings);
        fx.sortY = fx.y + (fx.field ? -1 : 1);
        for (const boss of bosses) {
          if (Math.abs(fx.x - boss.x) > 160 || fx.y < boss.y - 200 || fx.y > boss.y + 180) continue;
          fx.layer = Math.min(fx.layer, this._getDepthLayer(boss.x, boss.y, activeRings));
          fx.sortY = Math.min(fx.sortY, boss.y - 1);
        }
        drawList.push(fx);
      }
    }
    drawList.push({ kind: 'citadel', layer: 2 * N + 1, sortY: 0, ref: null });
    for (let k = 0; k < N; k++) {
      const r = activeRings[k];
      drawList.push({ kind: 'ringBack',  layer: 2 * (N - 1 - k) + 1, sortY: r.cy - r.ry, ref: r });
      drawList.push({ kind: 'ringFront', layer: 2 * N + 3 + 2 * k,   sortY: r.cy + r.ry, ref: r });
    }
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if(Math.abs(e.x)>this.width*.5/this.camScale+170||e.y< -this.cy/this.camScale-80||e.y>(this.height-this.cy)/this.camScale+210)continue;
      const item=this._drawItems[i]||(this._drawItems[i]={kind:'enemy'});item.ref=e;
      item.layer=this._getDepthLayer(e.x,e.y,activeRings);item.sortY=e.y;drawList.push(item);
    }
    for(const a of this.allies)if(a.hp>0){
      a.layer=this._getDepthLayer(a.x,a.y,activeRings);a.sortY=a.y;drawList.push(a);
    }
    drawList.sort((a, b) => (a.layer - b.layer) || (a.sortY - b.sortY));

    for (let i = 0; i < drawList.length; i++) {
      const item = drawList[i];
      if(item.kind==='ally'){window.BastiCore.Allies.draw(ctx,item);continue;}
      if (item.kind === 'prop') {
        const d = item.ref;
        const sp = window.BastiCore.Assets.sprites[d.sprite];
        const flip = d.flipX || 1;
        const scfg = sp && sp.shadowCfg;
        const shNightA = Math.max(0.35, 1 - ((this.dayCur && this.dayCur.night) || 0) * 0.52);
        ctx.save();
        ctx.globalAlpha = shNightA;
        if (scfg) {
          const shW = scfg.w * d.scale;
          const shH = scfg.h * d.scale;
          const shX = d.x + scfg.ox * d.scale * flip + (d.isRock ? 1.5 : 2.5) * d.scale;
          const shY = d.y + scfg.oy * d.scale;
          this.drawShadow(ctx, shX, shY, shW, shH);
        } else {
          this.drawShadow(ctx, d.x + 1.5 * d.scale, d.y + 1.0 * d.scale, (d.isRock ? 46 : 74) * d.scale, (d.isRock ? 15 : 24) * d.scale);
        }
        ctx.restore();
        this.drawSprite(ctx, d.sprite, d.x, d.y, d.scale * flip, d.scale, 0, false, 0);
        this._drawPropTimeShade(ctx, d, flip);
      } else if (item.kind === 'terrainFx') {
        window.BastiCore.BossMotion.effect(ctx,item);
      } else if (item.kind === 'citadel') {
        this._drawDeathAnimsPass(ctx, true);

        this._drawEnemySlashes(ctx, true);
        this._drawBulletsPass(ctx, true);
        ctx.imageSmoothingQuality = (this._dense || this._slowBossFrames) ? 'low' : 'high';
        this._renderCitadelAssembly(ctx);
        ctx.imageSmoothingQuality = 'low';
      } else if (item.kind === 'ringBack') {
        this.drawRingWallHalf(ctx, item.ref, false);
      } else if (item.kind === 'ringFront') {
        this.drawRingWallHalf(ctx, item.ref, true);

      } else {
        const e = item.ref;
        const sc = e.spawnAnim;
        const faceDx = (e.atkState && e.atkState !== 'idle') ? (e.atkHitX - e.x) : -e.x;
        const flipX = faceDx < -2 ? -1 : 1;
        e.lastFlipX = flipX;

        const isFrozen = e.freezeTimer > 0;
        const isChilled = !isFrozen && e.slowTimer > 0;
        const pose = this._getEnemyAnimPose(e);
        if(e.flying)pose.oy-=28+Math.sin(e.wobble)*5;

        const airZ = e.airZ || 0;
        const airSc = airZ > 0 ? (1 + Math.min(0.44, airZ * 0.0019)) : 1;
        const airSh = airZ > 0 ? Math.max(0.30, 1 - airZ / 260) : 1;
        const bSq = e.airBounceSquash || 0;
        const bSx = bSq > 0 ? (1 + bSq * 0.22) : 1;
        const bSy = bSq > 0 ? (1 - bSq * 0.18) : 1;

        const shadowScale = pose.shadowScale * sc * airSh;
        const shW = (e.type === 'boss' ? 124*window.BastiCore.BossMotion.size : (e.type === 'brute' ? 62 : 46)) * shadowScale;
        const shH = (e.type === 'boss' ? 46*window.BastiCore.BossMotion.size : (e.type === 'brute' ? 24 : 18)) * shadowScale;
        this.drawShadow(ctx, e.x + pose.ox * 0.45, e.y, shW, shH);

        if (e.type === 'boss') {
          window.BastiCore.BossMotion.footing(ctx,e,flipX,pose);
        }

        if (isFrozen || isChilled) {
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(e.x + pose.ox * 0.4, e.y + 1, e.radius * (isFrozen ? 1.12 : 0.88), e.radius * (isFrozen ? 0.44 : 0.34), 0, 0, Math.PI * 2);
          ctx.fillStyle = isFrozen ? 'rgba(56, 189, 248, 0.34)' : 'rgba(56, 189, 248, 0.20)';
          ctx.fill();
          ctx.restore();
        }

        const freezeAlpha = isFrozen ? 0.62 : (isChilled ? 0.32 : 0);
        if (e.type === 'boss') {
          const assets=window.BastiCore.Assets, tint=this.getEnemyTintId(e);
          const source=tint ? assets.getTintedCanvas(e.sprite,tint) : assets.sprites[e.sprite]?.canvas;
          if(source) window.BastiCore.BossMotion.draw(ctx,e,pose,flipX,source,0);
          else if (assets.sprites.enemyBoss) {
            this.drawSprite(ctx,'enemyBoss',e.x,e.y,flipX,1,0,0,0,0,null);
          } else {
            // Keep the target visible even if both image requests failed.
            ctx.save();
            ctx.fillStyle='#542733';
            ctx.strokeStyle='#ffcb73';
            ctx.lineWidth=4;
            ctx.beginPath();
            ctx.arc(e.x,e.y-e.hitOffsetY,e.radius,0,Math.PI*2);
            ctx.fill(); ctx.stroke();
            ctx.fillStyle='#ffcb73'; ctx.font='bold 54px serif'; ctx.textAlign='center';
            ctx.fillText('?',e.x,e.y-e.hitOffsetY+18);
            ctx.restore();
          }
        } else if (e.type === 'spec_catapult' && window.BastiCore.CatapultMotion) {
          const assets=window.BastiCore.Assets, tint=this.getEnemyTintId(e);
          const source=tint ? assets.getTintedCanvas(e.sprite,tint) : assets.sprites[e.sprite]?.canvas;
          if(source) {
            if (airZ > 0) {
              pose.oy -= airZ;
              pose.rot = (e.airRot || 0) * flipX;
            }
            window.BastiCore.CatapultMotion.draw(ctx,e,pose,flipX,source,e.hitFlash>0,freezeAlpha);
          }
        } else {
          const drawRot = airZ > 0 ? (e.airRot || 0) : (pose.rot * flipX);
          this.drawSprite(ctx,e.sprite,e.x+pose.ox,e.y+pose.oy-airZ,sc*pose.sx*airSc*bSx*flipX,sc*pose.sy*airSc*bSy,drawRot,e.hitFlash>0,0,freezeAlpha,this.getEnemyTintId(e));
        }
        if (e.type!=='boss' && pose.castGlow > 0.04) this._drawNecroChargeOrb(ctx, e, pose, flipX);
        if (pose.glintAlpha > 0.04) this._drawBossWindupGlint(ctx, e, pose, flipX);

        if (isFrozen) {
          const ft = performance.now() * 0.004;
          ctx.save();
          ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
          for (let k = 0; k < 3; k++) {
            const ang = ft + k * 2.1 + e.wobble;
            const px = e.x + Math.cos(ang) * (e.radius * 0.85);
            const py = e.y - e.radius * 0.85 + Math.sin(ang * 1.4) * (e.radius * 0.45);
            ctx.beginPath();
            ctx.arc(px, py, 2.0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (e.isElite) {
          ctx.save();
          ctx.globalAlpha = 0.55 * sc;
          ctx.beginPath();
          ctx.ellipse(e.x, e.y + 1, e.radius * 1.12, e.radius * 0.44, 0, 0, Math.PI * 2);
          ctx.lineWidth = 2.4;
          ctx.strokeStyle = '#ff9d2e';
          ctx.stroke();
          ctx.restore();
        }

        if (e.spawnAnim >= 0.8 && e.type !== 'boss' && (e.hp < e.maxHp || e.isElite || (!crowded && (e.type === 'brute' || e.type === 'necro')))) {
          const bw = 36, bh = 5;
          const barY = e.y - airZ - (e.flying ? 104 : (e.type === 'spec_catapult' ? 98 : (e.type === 'spec_banner' ? 88 : (e.type === 'brute' ? 76 : 62))));
          const pct = Math.max(0, e.hp / e.maxHp);
          if (crowded) {
            ctx.fillStyle = '#141820';
            ctx.fillRect(e.x - bw / 2 - 1, barY - 1, bw + 2, bh + 2);
            ctx.fillStyle = e.isElite ? '#fb923c' : '#f43f5e';
            ctx.fillRect(e.x - bw / 2, barY, bw * pct, bh);
          } else {
            ctx.fillStyle = '#141820';
            ctx.beginPath(); ctx.roundRect(e.x - bw / 2 - 1.5, barY - 1.5, bw + 3, bh + 3, 3); ctx.fill();
            ctx.fillStyle = e.isElite ? '#fb923c' : '#f43f5e';
            ctx.beginPath(); ctx.roundRect(e.x - bw / 2, barY, bw * pct, bh, 2); ctx.fill();

            const hpTxt = this.formatNum(Math.ceil(e.hp));
            ctx.fillStyle = e.isElite ? '#ea580c' : '#e11d48';
            ctx.strokeStyle = '#141820';
            ctx.lineWidth = 1.6;
            const pillW = hpTxt.length >= 4 ? 26 : 19;
            ctx.beginPath(); ctx.roundRect(e.x - bw / 2 - pillW + 6, barY - 3, pillW, 11, 4); ctx.fill(); ctx.stroke();
            ctx.font = '900 8.5px Rubik, Nunito, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(hpTxt, e.x - bw / 2 - pillW / 2 + 6, barY + 2.8);
          }
        }
      }
    }

    // 4. Лут
    for (const pk of this.pickups) {
      const bob = Math.sin(pk.age * 9) * 2.5;
      this.drawShadow(ctx, pk.x, pk.y + 8, 18, 8);
      this.drawSprite(ctx, pk.kind === 'gold' ? 'coin' : 'crystal', pk.x, pk.y + bob, 0.9, 0.9, 0, false, 0);
    }

    // 5. Анимации падения и разлёта костей (передний план)
    this._drawDeathAnimsPass(ctx, false);

    for (const bp of this.bonePieces) {
      const alpha = Math.min(1, (bp.life / bp.maxLife) * 2.2);
      ctx.save();
      ctx.globalAlpha = alpha;
      const shScale = Math.max(0.45, 1 - bp.z * 0.014);
      ctx.fillStyle = 'rgba(10, 16, 16, 0.28)';
      ctx.beginPath();
      ctx.ellipse(bp.x + 2, bp.y + 4, 6.5 * shScale, 3 * shScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(bp.x, bp.y - bp.z);
      ctx.rotate(bp.rot);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      if (bp.kind === 'skull') {
        ctx.fillStyle = '#f8faf3'; ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(0, -1, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#151c1d';
        ctx.beginPath(); ctx.arc(-2.6, -1, 1.8, 0, Math.PI * 2); ctx.arc(2.6, -1, 1.8, 0, Math.PI * 2); ctx.fill();
      } else if (bp.kind === 'ribs') {
        ctx.fillStyle = '#334155'; ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(-6, -5, 12, 10, 3); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#f4f6ee'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-4, -1.5); ctx.lineTo(4, -1.5); ctx.moveTo(-4, 2); ctx.lineTo(4, 2); ctx.stroke();
      } else if (bp.kind === 'cape') {
        ctx.fillStyle = '#2563eb'; ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-7, -4); ctx.lineTo(7, -2); ctx.lineTo(4, 6); ctx.lineTo(-6, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (bp.kind === 'sword') {
        ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(7, -2); ctx.lineTo(11, 0); ctx.lineTo(7, 2); ctx.lineTo(-8, 2); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fbbf24'; ctx.fillRect(-6, -4.5, 2.5, 9);
      } else if (bp.kind === 'shield') {
        ctx.fillStyle = '#92400e'; ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 1.6; ctx.stroke();
      } else {
        ctx.strokeStyle = '#151c1d'; ctx.lineWidth = 5.2;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.fillStyle = '#151c1d';
        for (const ex of [-6.5, 6.5]) for (const ey of [-1.8, 1.8]) { ctx.beginPath(); ctx.arc(ex, ey, 2.7, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = '#f8faf3'; ctx.lineWidth = 2.8;
        ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.stroke();
        ctx.fillStyle = '#f8faf3';
        for (const ex of [-6.5, 6.5]) for (const ey of [-1.8, 1.8]) { ctx.beginPath(); ctx.arc(ex, ey, 1.6, 0, Math.PI * 2); ctx.fill(); }
      }
      ctx.restore();
    }

    // 6. Свет времени суток + факелы + светлячки
    this.drawTimeOfDayOverlay(ctx);

    // 7. Цепные молнии Теслы
    for (const ln of this.lightnings) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, ln.life / 0.14);
      ctx.beginPath();
      ctx.moveTo(ln.x1, ln.y1);
      const mx = (ln.x1 + ln.x2) / 2 + (Math.random() - 0.5) * 20;
      const my = (ln.y1 + ln.y2) / 2 + (Math.random() - 0.5) * 20;
      ctx.lineTo(mx, my);
      ctx.lineTo(ln.x2, ln.y2);
      ctx.lineWidth = 5; ctx.strokeStyle = ln.color || '#38bdf8'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      ctx.restore();
    }

    // 8. Снаряды (передний план и навесная мортира) + взмахи и орбы врагов
    this._drawBulletsPass(ctx, false);
    this._drawEnemySlashes(ctx, false);

    this._drawBossDeathFx(ctx);
    this._drawEnemyProjectiles(ctx);
    this._drawFocusReticle(ctx);
    this._drawVictoryFx(ctx);
    window.BastiCore.V7.drawForeground(this,ctx);
    window.BastiCore.V7.fly(this,ctx);

    // 9. Частицы
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'bone') {
        ctx.fillRect(-pt.size * 1.4, -1.5, pt.size * 2.8, 3);
      } else if (pt.shape === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -pt.size); ctx.lineTo(pt.size, pt.size); ctx.lineTo(-pt.size, pt.size * 0.5);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 10. Цифры урона
    ctx.textAlign = 'center';
    for (const ft of this.floatTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = ft.isCrit ? '900 18px Rubik, Nunito, sans-serif' : '900 13.5px Rubik, Nunito, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#141820';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    // Keep tappable barrels visible through floating damage numbers.
    if (this.barrels) for (const barrel of this.barrels) window.BastiCore.V7.drawBarrel(this, ctx, barrel);

    // 11. Баннер Нового мира
    if (this.bannerTimer > 0 && !this.enemies.some(e => e.type === 'boss')) {
      ctx.font = '900 24px Rubik, Nunito, sans-serif';
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#141820';
      ctx.strokeText(this.bannerText, 0, -210);
      ctx.fillStyle = '#ffcf40';
      ctx.fillText(this.bannerText, 0, -210);

      if (this.bannerSub) {
        ctx.font = '900 17px Rubik, Nunito, sans-serif';
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = '#141820';
        ctx.strokeText(this.bannerSub, 0, -182);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(this.bannerSub, 0, -182);
      }
    }

    ctx.restore();
  },

  loop(now) {
    requestAnimationFrame(t => this.loop(t));
    if (document.hidden || window.BastiCore.SDK._adPlaying || window.BastiCore.SDK._authOpening) {
      this.lastTime = now;
      return;
    }
    // Static overlays only need a low-rate background refresh.
    if (this.state !== 'playing' && this.state !== 'realm_outro' && now - this.lastTime < 32) return;
    const raw = (now - (this.lastTime || now)) / 1000;
    const dt = Number.isFinite(raw) ? Math.max(0, Math.min(0.05, raw)) : 0;
    this.lastTime = now;
    // Keep the DOM sharp. Reduce canvas work only after sustained slow frames,
    // then hold the setting until this wave ends to avoid repeated reallocations.
    if (this._touchCanvas && this.state === 'playing' && this.wave % 10 === 0) {
      if (!this._slowBossFrames && raw > 0 && raw < .5) {
        this._slowSamples = Math.max(0, (this._slowSamples || 0) + (raw > .024 ? 1 : -1));
        if (this._slowSamples >= 8) this._slowBossFrames = true;
      }
    } else if (this.wave % 10 !== 0 || this.state === 'menu') {
      this._slowSamples = 0;
      this._slowBossFrames = false;
    }
    try {
      this.update(dt);
      this.render();
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) console.error('[BastiCore loop]', err);
    }
  }
};

window.addEventListener('DOMContentLoaded', async () => {
  window.BastiCore.Assets.preloadTowers();
  await window.BastiCore.SDK.connectPikabu();
  window.BastiCore.Game.init();
});
/* PATCH_V11_RUBEG_LEAGUES_DIFF */
