window.BastiCore = window.BastiCore || {};

window.BastiCore.Assets = {
  sprites: {},
  shadowCanvas: null,
  ready: false,
  progress: 0,

  // === V4.6_OUTLINE_SYSTEM_START ===
  PREBAKED_OUTLINES: true,

  _getRuntimeOutlineSpec(item) {
    const k = item.key || '';
    if (item.ringCfg) return null;
    if (k.startsWith('frost') || k.startsWith('tesla')) {
      return { mode: 'hero', worldPx: 1.05, drawScale: 0.95, alpha: 0.90 };
    }
    if (k === 'crystal') {
      return { mode: 'hero', worldPx: 0.95, drawScale: 0.90, alpha: 0.85 };
    }
    return null;
  },

  _applyRuntimeOutline(img, item, baseW, baseH, cols) {
    try {
      const spec = this._getRuntimeOutlineSpec(item);
      if (!spec) return null;
      const iw = img.naturalWidth || img.width || 128;
      const ih = img.naturalHeight || img.height || 128;
      const fw = Math.floor(iw / cols);
      const fh = ih;
      const effW = Math.max(16, baseW * (spec.drawScale || 1));
      const rad = Math.max(1.0, Math.min(8, spec.worldPx * (fw / effW)));
      const pad = Math.ceil(rad) + 2;
      const nfw = fw + pad * 2;
      const nfh = fh + pad * 2;

      const out = document.createElement('canvas');
      out.width = nfw * cols;
      out.height = nfh;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';

      const sil = document.createElement('canvas');
      sil.width = fw;
      sil.height = fh;
      const sctx = sil.getContext('2d');

      for (let c = 0; c < cols; c++) {
        sctx.clearRect(0, 0, fw, fh);
        sctx.globalCompositeOperation = 'source-over';
        sctx.drawImage(img, c * fw, 0, fw, fh, 0, 0, fw, fh);
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = '#141820';
        sctx.fillRect(0, 0, fw, fh);
        sctx.globalCompositeOperation = 'source-over';

        const ox = c * nfw + pad;
        const oy = pad;
        octx.globalAlpha = spec.alpha;
        const steps = 16;
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2;
          octx.drawImage(sil, ox + Math.cos(a) * rad, oy + Math.sin(a) * rad);
        }
        octx.globalAlpha = 1.0;
        octx.drawImage(img, c * fw, 0, fw, fh, ox, oy, fw, fh);
      }
      if (img.src) out.src = img.src;
      return {
        canvas: out,
        padWorldX: pad * (baseW / fw),
        padWorldY: pad * (baseH / fh),
        drawFrameW: nfw,
        drawFrameH: nfh
      };
    } catch (e) {
      return null;
    }
  },
  // === V4.6_OUTLINE_SYSTEM_END ===

  // === V4.9_PROP_SHADOW_METRICS_START ===
  PROP_METRICS: {
    propW21High: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 70, h: 21}},
    propW21Low: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 55, h: 16}},
    propW22High: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 69, h: 21}},
    propW22Low: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 55, h: 16}},
    propW23High: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 76, h: 23}},
    propW23Low: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 55, h: 16}},
    propW24High: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 72, h: 22}},
    propW24Low: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 55, h: 16}},
    propW25High: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 88, h: 26}},
    propW25Low: {anchorY: 0.875, shadow: {ox: 0, oy: -1, w: 55, h: 16}},
    propBambooCluster: {anchorY: 0.875, shadow: {ox: 2.36, oy: -0.86, w: 46.91, h: 14.07}},
    propStoneLantern: {anchorY: 0.875, shadow: {ox: -0.58, oy: -0.58, w: 58.22, h: 17.47}},
    propMesaPillar: {anchorY: 0.85547, shadow: {ox: -2.9, oy: -0.83, w: 85.15, h: 25.54}},
    propCanyonTotem: {anchorY: 0.875, shadow: {ox: -0.58, oy: -0.58, w: 58.83, h: 17.65}},
    propSaltArch: {anchorY: 0.85547, shadow: {ox: 0.41, oy: -0.83, w: 89.54, h: 26.86}},
    propBrineGeode: {anchorY: 0.85547, shadow: {ox: -0.84, oy: -0.56, w: 44.12, h: 13.24}},
    propStormBeacon: {anchorY: 0.875, shadow: {ox: -0.63, oy: -0.84, w: 80.05, h: 24.01}},
    propAnchorRock: {anchorY: 0.85938, shadow: {ox: -2.6, oy: -0.58, w: 56.99, h: 17.1}},
    propAuroraSpire: {anchorY: 0.875, shadow: {ox: 0.0, oy: -0.88, w: 92.75, h: 27.82}},
    propStarAstrolabe: {anchorY: 0.875, shadow: {ox: 0.43, oy: -0.58, w: 48.72, h: 14.62}},
    propAmberSpire: {"anchorY": 0.875, "shadow": {"ox": -0.21, "oy": -0.83, "w": 86.46, "h": 25.94}},
    propForgeGear: {"anchorY": 0.875, "shadow": {"ox": 0.0, "oy": -0.83, "w": 79.88, "h": 23.96}},
    propGiantCap: {"anchorY": 0.87109, "shadow": {"ox": 0.21, "oy": -0.83, "w": 67.15, "h": 20.15}},
    propDragonRibs: {"anchorY": 0.87109, "shadow": {"ox": -0.83, "oy": -0.83, "w": 86.03, "h": 25.81}},
    propMoonArch: {"anchorY": 0.87109, "shadow": {"ox": -0.21, "oy": -0.83, "w": 86.46, "h": 25.94}},
    propAncientStump: {"anchorY": 0.85547, "shadow": {"ox": -0.7, "oy": -0.56, "w": 40.84, "h": 12.25}},
    propSteamBoiler: {"anchorY": 0.875, "shadow": {"ox": 0.0, "oy": -0.56, "w": 58.43, "h": 17.53}},
    propSporeRock: {"anchorY": 0.85547, "shadow": {"ox": 0.7, "oy": -0.56, "w": 48.0, "h": 14.4}},
    propIvoryFang: {"anchorY": 0.85547, "shadow": {"ox": -1.97, "oy": -0.56, "w": 56.64, "h": 16.99}},
    propEclipseRune: {"anchorY": 0.875, "shadow": {"ox": 0.0, "oy": -0.56, "w": 57.24, "h": 17.17}},
    propOak: {"anchorY": 0.85547, "shadow": {"ox": 0.44, "oy": -0.88, "w": 47.09, "h": 14.13}},
    propOak2: {"anchorY": 0.85938, "shadow": {"ox": -1.36, "oy": -0.91, "w": 49.25, "h": 14.77}},
    propPineMeadow: {"anchorY": 0.875, "shadow": {"ox": 0.42, "oy": -0.84, "w": 52.77, "h": 15.83}},
    propPineMeadow2: {"anchorY": 0.875, "shadow": {"ox": 0.86, "oy": -0.86, "w": 44.02, "h": 13.21}},
    propMossRock: {"anchorY": 0.86719, "shadow": {"ox": -0.41, "oy": -0.55, "w": 41.45, "h": 12.43}},
    propRock2: {"anchorY": 0.85547, "shadow": {"ox": -0.29, "oy": -0.58, "w": 53.31, "h": 15.99}},
    propCactus: {"anchorY": 0.875, "shadow": {"ox": 0.36, "oy": -0.72, "w": 36.81, "h": 11.04}},
    propSandRock: {"anchorY": 0.85547, "shadow": {"ox": -2.19, "oy": -0.55, "w": 51.01, "h": 15.3}},
    propSnowPine: {"anchorY": 0.875, "shadow": {"ox": 0.0, "oy": -0.84, "w": 43.22, "h": 12.97}},
    propIceCluster: {"anchorY": 0.875, "shadow": {"ox": -0.46, "oy": -0.61, "w": 49.41, "h": 14.82}},
    propDeadTree: {"anchorY": 0.86719, "shadow": {"ox": 1.79, "oy": -0.8, "w": 71.38, "h": 21.41}},
    propRuneStone: {"anchorY": 0.875, "shadow": {"ox": 0.58, "oy": -0.58, "w": 55.15, "h": 16.55}},
    propObsidian: {"anchorY": 0.875, "shadow": {"ox": -0.62, "oy": -0.62, "w": 51.01, "h": 15.3}},
    propLavaRock: {"anchorY": 0.85547, "shadow": {"ox": -0.55, "oy": -0.55, "w": 41.74, "h": 12.52}},
    propCrystalCluster: {"anchorY": 0.875, "shadow": {"ox": 0.38, "oy": -0.77, "w": 67.36, "h": 20.21}},
    propStalagmite: {"anchorY": 0.875, "shadow": {"ox": -2.46, "oy": -0.66, "w": 55.3, "h": 16.59}},
    propCoralTree: {"anchorY": 0.85547, "shadow": {"ox": 0.21, "oy": -0.84, "w": 46.95, "h": 14.09}},
    propSunkenPillar: {"anchorY": 0.87109, "shadow": {"ox": -2.11, "oy": -0.7, "w": 59.63, "h": 17.89}},
    propCrimsonTree: {"anchorY": 0.85547, "shadow": {"ox": -2.04, "oy": -0.91, "w": 52.35, "h": 15.71}},
    propAncientMonolith: {"anchorY": 0.875, "shadow": {"ox": -0.35, "oy": -0.7, "w": 73.04, "h": 21.91}},
    propSkyColumn: {"anchorY": 0.875, "shadow": {"ox": -4.85, "oy": -0.84, "w": 76.47, "h": 22.94}},
    propGoldObelisk: {"anchorY": 0.875, "shadow": {"ox": -0.67, "oy": -0.67, "w": 54.13, "h": 16.24}},
    propVoidSpire: {"anchorY": 0.875, "shadow": {"ox": -1.24, "oy": -0.83, "w": 82.51, "h": 24.75}},
    propAstralRock: {"anchorY": 0.87109, "shadow": {"ox": 2.4, "oy": -0.64, "w": 47.19, "h": 14.16}}
  },
  // === V4.9_PROP_SHADOW_METRICS_END ===

  manifest: [
    {key:'bossGreaves',src:'assets/sprites/boss_greaves.webp',w:360,h:360},
    {key:'bossImpacts',src:'assets/sprites/boss_impacts.webp',w:1254,h:1254},
    {key:'bossSpells',src:'assets/sprites/boss_spells.webp',w:1254,h:1254},
    ...['goblin','sapper','gargoyle','banner','catapult'].map((key,i)=>{
      const w=[78,80,86,96,112][i];
      return {key:'spec_'+key,src:'assets/sprites/enemy_spec_'+key+'.webp',w,h:w,anchorY:.90,bakeHit:true};
    }),
    {key:'powderBarrel',src:'assets/sprites/prop_powder_barrel.webp',w:96,h:96,anchorY:.90,bakeHit:true},
    {key: 'enemyBossW16', src: 'assets/sprites/enemy_boss_w16.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW16', src: 'assets/sprites/enemy_w16_oni.webp', w: 68, h: 68, anchorY: 0.9, bakeHit: true},
    {key: 'enemyBossW17', src: 'assets/sprites/enemy_boss_w17.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW17', src: 'assets/sprites/enemy_w17_armadillo.webp', w: 70, h: 70, anchorY: 0.9, bakeHit: true},
    {key: 'enemyBossW18', src: 'assets/sprites/enemy_boss_w18.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW18', src: 'assets/sprites/enemy_w18_mantis.webp', w: 66, h: 66, anchorY: 0.9, bakeHit: true},
    {key: 'enemyBossW19', src: 'assets/sprites/enemy_boss_w19.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW19', src: 'assets/sprites/enemy_w19_wisp.webp', w: 68, h: 68, anchorY: 0.9, bakeHit: true},
    {key: 'enemyBossW20', src: 'assets/sprites/enemy_boss_w20.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW20', src: 'assets/sprites/enemy_w20_sentinel.webp', w: 70, h: 70, anchorY: 0.9, bakeHit: true},
    {key: 'propW21High', src: 'assets/sprites/prop_w21_high.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propW21Low', src: 'assets/sprites/prop_w21_low.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'enemyBossW21', src: 'assets/sprites/enemy_boss_w21.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW21', src: 'assets/sprites/enemy_w21.webp', w: 70, h: 70, anchorY: 0.9, bakeHit: true},
    {key: 'propW22High', src: 'assets/sprites/prop_w22_high.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propW22Low', src: 'assets/sprites/prop_w22_low.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'enemyBossW22', src: 'assets/sprites/enemy_boss_w22.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW22', src: 'assets/sprites/enemy_w22.webp', w: 68, h: 68, anchorY: 0.9, bakeHit: true},
    {key: 'propW23High', src: 'assets/sprites/prop_w23_high.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propW23Low', src: 'assets/sprites/prop_w23_low.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'enemyBossW23', src: 'assets/sprites/enemy_boss_w23.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW23', src: 'assets/sprites/enemy_w23.webp', w: 74, h: 74, anchorY: 0.9, bakeHit: true},
    {key: 'propW24High', src: 'assets/sprites/prop_w24_high.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propW24Low', src: 'assets/sprites/prop_w24_low.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'enemyBossW24', src: 'assets/sprites/enemy_boss_w24.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW24', src: 'assets/sprites/enemy_w24.webp', w: 68, h: 68, anchorY: 0.9, bakeHit: true},
    {key: 'propW25High', src: 'assets/sprites/prop_w25_high.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propW25Low', src: 'assets/sprites/prop_w25_low.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'enemyBossW25', src: 'assets/sprites/enemy_boss_w25.webp', w: 196, h: 196, anchorY: 0.9, bakeHit: true},
    {key: 'enemyMobW25', src: 'assets/sprites/enemy_w25.webp', w: 74, h: 74, anchorY: 0.9, bakeHit: true},
    {key: 'propBambooCluster', src: 'assets/sprites/prop_bamboo_cluster.webp', w: 110, h: 110, anchorY: 0.875, bakeHit: false},
    {key: 'propStoneLantern', src: 'assets/sprites/prop_stone_lantern.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'propMesaPillar', src: 'assets/sprites/prop_mesa_pillar.webp', w: 106, h: 106, anchorY: 0.85547, bakeHit: false},
    {key: 'propCanyonTotem', src: 'assets/sprites/prop_canyon_totem.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {key: 'propSaltArch', src: 'assets/sprites/prop_salt_arch.webp', w: 106, h: 106, anchorY: 0.85547, bakeHit: false},
    {key: 'propBrineGeode', src: 'assets/sprites/prop_brine_geode.webp', w: 72, h: 72, anchorY: 0.85547, bakeHit: false},
    {key: 'propStormBeacon', src: 'assets/sprites/prop_storm_beacon.webp', w: 108, h: 108, anchorY: 0.875, bakeHit: false},
    {key: 'propAnchorRock', src: 'assets/sprites/prop_anchor_rock.webp', w: 74, h: 74, anchorY: 0.85938, bakeHit: false},
    {key: 'propAuroraSpire', src: 'assets/sprites/prop_aurora_spire.webp', w: 112, h: 112, anchorY: 0.875, bakeHit: false},
    {key: 'propStarAstrolabe', src: 'assets/sprites/prop_star_astrolabe.webp', w: 74, h: 74, anchorY: 0.875, bakeHit: false},
    {"key": "enemyBossW11", "src": "assets/sprites/enemy_boss_w11.webp", "w": 196, "h": 196, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyBossW12", "src": "assets/sprites/enemy_boss_w12.webp", "w": 196, "h": 196, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyBossW13", "src": "assets/sprites/enemy_boss_w13.webp", "w": 196, "h": 196, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyBossW14", "src": "assets/sprites/enemy_boss_w14.webp", "w": 196, "h": 196, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyBossW15", "src": "assets/sprites/enemy_boss_w15.webp", "w": 196, "h": 196, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyMobW11", "src": "assets/sprites/enemy_w11_beetle.webp", "w": 64, "h": 64, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyMobW12", "src": "assets/sprites/enemy_w12_automaton.webp", "w": 64, "h": 64, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyMobW13", "src": "assets/sprites/enemy_w13_spore.webp", "w": 64, "h": 64, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyMobW14", "src": "assets/sprites/enemy_w14_hound.webp", "w": 64, "h": 64, "anchorY": 0.9, "bakeHit": true},
    {"key": "enemyMobW15", "src": "assets/sprites/enemy_w15_knight.webp", "w": 64, "h": 64, "anchorY": 0.9, "bakeHit": true},
    {"key": "propAmberSpire", "src": "assets/sprites/prop_amber_spire.webp", "w": 106, "h": 106, "anchorY": 0.9062, "bakeHit": false},
    {"key": "propForgeGear", "src": "assets/sprites/prop_forge_gear.webp", "w": 106, "h": 106, "anchorY": 0.9062, "bakeHit": false},
    {"key": "propGiantCap", "src": "assets/sprites/prop_giant_cap.webp", "w": 106, "h": 106, "anchorY": 0.9023, "bakeHit": false},
    {"key": "propDragonRibs", "src": "assets/sprites/prop_dragon_ribs.webp", "w": 106, "h": 106, "anchorY": 0.9023, "bakeHit": false},
    {"key": "propMoonArch", "src": "assets/sprites/prop_moon_arch.webp", "w": 106, "h": 106, "anchorY": 0.9023, "bakeHit": false},
    {"key": "propAncientStump", "src": "assets/sprites/prop_ancient_stump.webp", "w": 72, "h": 72, "anchorY": 0.9062, "bakeHit": false},
    {"key": "propSteamBoiler", "src": "assets/sprites/prop_steam_boiler.webp", "w": 72, "h": 72, "anchorY": 0.9062, "bakeHit": false},
    {"key": "propSporeRock", "src": "assets/sprites/prop_spore_rock.webp", "w": 72, "h": 72, "anchorY": 0.9023, "bakeHit": false},
    {"key": "propIvoryFang", "src": "assets/sprites/prop_ivory_fang.webp", "w": 72, "h": 72, "anchorY": 0.9023, "bakeHit": false},
    {"key": "propEclipseRune", "src": "assets/sprites/prop_eclipse_rune.webp", "w": 72, "h": 72, "anchorY": 0.9062, "bakeHit": false},
    // Цитадель (512x512 WebP, ромб N/E/S/W) с точными координатами 4 площадок + и центрального помоста
    {
      key: 'citadelT1', src: 'assets/sprites/tower_base.webp', w: 320, h: 320, anchorY: 0.7788, bakeHit: true,
      bastions: [
        { angle: -Math.PI * 0.75, nx: -0.2498, ny: -0.6547 },
        { angle: -Math.PI * 0.25, nx: +0.2454, ny: -0.6556 },
        { angle:  Math.PI * 0.25, nx: +0.2581, ny: -0.3944 },
        { angle:  Math.PI * 0.75, nx: -0.2635, ny: -0.3912 }
      ],
      pit: { nx: -0.0020, ny: -0.5416 }
    },
    {
      key: 'citadelT2', src: 'assets/sprites/tower_base_t2.webp', w: 320, h: 320, anchorY: 0.7788, bakeHit: true,
      bastions: [
        { angle: -Math.PI * 0.75, nx: -0.2313, ny: -0.6447 },
        { angle: -Math.PI * 0.25, nx: +0.2260, ny: -0.6439 },
        { angle:  Math.PI * 0.25, nx: +0.2510, ny: -0.4039 },
        { angle:  Math.PI * 0.75, nx: -0.2511, ny: -0.4036 }
      ],
      pit: { nx: +0.0000, ny: -0.5369 }
    },
    {
      key: 'citadelT3', src: 'assets/sprites/tower_base_t3.webp', w: 320, h: 320, anchorY: 0.7788, bakeHit: true,
      bastions: [
        { angle: -Math.PI * 0.75, nx: -0.2445, ny: -0.6550 },
        { angle: -Math.PI * 0.25, nx: +0.2410, ny: -0.6547 },
        { angle:  Math.PI * 0.25, nx: +0.2627, ny: -0.3935 },
        { angle:  Math.PI * 0.75, nx: -0.2622, ny: -0.3950 }
      ],
      pit: { nx: -0.0010, ny: -0.5459 }
    },
    // Roof centres are measured in the original atlas. Both footings end at +56.
    ...[
      {tier:4, crop:[118,32,600,940], w:237,h:358, pitY:197,
       pads:[[240,99],[597,99],[613,301],[222,301]]},
      {tier:5, crop:[799,12,640,960], w:239,h:379, pitY:177,
       pads:[[935,74],[1306,74],[1321,281],[919,281]]}
    ].map(({tier,crop,w,h,pitY,pads})=>{
      const [x,y,sw,sh]=crop;
      const anchorY=(958-y)/sh-56/h;
      const ny=py=>(py-y)/sh-anchorY;
      return {key:'citadelT'+tier,src:'assets/sprites/citadel_royal.webp',
        crop,w,h,anchorY,bakeHit:true,pit:{nx:0,ny:ny(pitY)},
        bastions:pads.map(([px,py],i)=>({nx:(px-x)/sw-.5,ny:ny(py),angle:(i-1.5)*Math.PI/2}))};
    }),

    // Cropped sheet coordinates: width, height, footing, pit, rear and front pad centres.
    ...[
      [552,856,846,142,164,51,182,241],
      [552,856,845,141,162,51,177,231],
      [552,856,842,143,160,55,177,233],
      [552,856,843,144,161,52,177,233],
      [528,840,829,142,157,52,172,234]
    ].flatMap(([sw,sh,foot,pit,rearX,rearY,frontX,frontY],row)=>{
      const w=235,h=379,anchorY=foot/sh-56/h;
      const ny=y=>y/sh-anchorY;
      return [0,1,2].map(col=>{
        const tier=6+row*3+col;
        return {key:'citadelT'+tier,src:'assets/sprites/citadel_t'+tier+'.webp',
          w,h,anchorY,lazyHit:true,pit:{nx:0,ny:ny(pit)},
          bastions:[[-rearX,rearY],[rearX,rearY],[frontX,frontY],[-frontX,frontY]]
            .map(([x,y],i)=>({nx:x/sw,ny:ny(y),angle:(i-1.5)*Math.PI/2}))};
      });
    }),

    // Главная пушка T1/T2/T3
    {
      key: 'coreT1', src: 'assets/sprites/tower_cannon_dirs.webp', cols: 5,
      w: 156, h: 156, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [128.0, 16.0], NE: [189.4, 34.2], E: [216.0, 82.0], SE: [194.0, 110.0], S: [128.0, 144.0] }
    },
    {
      key: 'coreT2', src: 'assets/sprites/tower_cannon_t2_dirs.webp', cols: 5,
      w: 162, h: 162, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [128.0, 26.0], NE: [185.1, 45.0], E: [212.0, 92.0], SE: [194.0, 110.0], S: [128.0, 144.0] }
    },
    {
      key: 'coreT3', src: 'assets/sprites/tower_cannon_t3_dirs.webp', cols: 5,
      w: 168, h: 168, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [128.0, 32.0], NE: [201.3, 68.0], E: [218.0, 90.0], SE: [192.0, 130.0], S: [128.0, 156.0] }
    },

    // Боковая Баллиста
    {
      key: 'ballistaT1', src: 'assets/sprites/turret_ballista_dirs.webp', cols: 5,
      w: 96, h: 96, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [128.0, 14.0], NE: [190.9, 32.4], E: [229.0, 79.0], SE: [192.0, 148.0], S: [128.0, 162.0] }
    },
    {
      key: 'ballistaT2', src: 'assets/sprites/turret_ballista_t2_dirs.webp', cols: 5,
      w: 102, h: 102, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [128.0, 32.0], NE: [184.6, 34.3], E: [223.0, 81.0], SE: [192.0, 148.0], S: [128.0, 162.0] }
    },
    {
      key: 'ballistaT3', src: 'assets/sprites/turret_ballista_t3_dirs.webp', cols: 5,
      w: 108, h: 108, anchorY: 0.6484, bakeHit: true,
      muzzlesPx: { N: [122.0, 46.0], NE: [198.6, 48.1], E: [225.0, 93.0], SE: [192.0, 148.0], S: [128.0, 162.0] }
    },

    // Вертикальные башни
    { key: 'frostT1',  src: 'assets/sprites/turret_cryo.webp',      w: 96, h: 96, anchorY: 0.75, emitterPx: [127, 43], bakeHit: true },
    { key: 'frostT2',  src: 'assets/sprites/turret_cryo_t2.webp',   w: 102, h: 102, anchorY: 0.75, emitterPx: [125, 43], bakeHit: true },
    { key: 'frostT3',  src: 'assets/sprites/turret_cryo_t3.webp',   w: 108, h: 108, anchorY: 0.75, emitterPx: [134, 41], bakeHit: true },

    { key: 'teslaT1',  src: 'assets/sprites/turret_tesla.webp',     w: 96, h: 96, anchorY: 0.75, emitterPx: [127, 41], bakeHit: true },
    { key: 'teslaT2',  src: 'assets/sprites/turret_tesla_t2.webp',  w: 102, h: 102, anchorY: 0.75, emitterPx: [127, 41], bakeHit: true },
    { key: 'teslaT3',  src: 'assets/sprites/turret_tesla_t3.webp',  w: 108, h: 108, anchorY: 0.75, emitterPx: [127, 41], bakeHit: true },

    { key: 'mortarT1', src: 'assets/sprites/turret_mortar.webp',    w: 96, h: 96, anchorY: 0.72, emitterPx: [191, 41], bakeHit: true },
    { key: 'mortarT2', src: 'assets/sprites/turret_mortar_t2.webp', w: 102, h: 102, anchorY: 0.72, emitterPx: [201, 41], bakeHit: true },
    { key: 'mortarT3', src: 'assets/sprites/turret_mortar_t3.webp', w: 108, h: 108, anchorY: 0.72, emitterPx: [204, 48], bakeHit: true },

    // Враги
    { key:'allyFootman', src:'assets/sprites/ally_footman.webp', w:89, h:89, anchorY:.90, bakeHit:true },
    { key:'allyArcher', src:'assets/sprites/ally_archer.webp', w:80, h:80, anchorY:.90, bakeHit:true },
    { key:'allyCavalry', src:'assets/sprites/ally_cavalry.webp', w:121, h:121, anchorY:.90, bakeHit:true },
    { key:'allyPaladin', src:'assets/sprites/ally_paladin.webp', w:110, h:110, anchorY:.90, bakeHit:true },
    { key: 'enemySkeleton', src: 'assets/sprites/enemy_skeleton.webp', w: 72,  h: 72,  anchorY: 0.90, bakeHit: true },
    { key: 'enemyRaider',   src: 'assets/sprites/enemy_assassin.webp', w: 66,  h: 66,  anchorY: 0.90, bakeHit: true },
    { key: 'enemyBrute',    src: 'assets/sprites/enemy_golem.webp',    w: 92,  h: 92,  anchorY: 0.90, bakeHit: true },
    { key: 'enemyNecro',    src: 'assets/sprites/enemy_necro.webp',    w: 76,  h: 76,  anchorY: 0.90, bakeHit: true },
    { key: 'enemyBoss',     src: 'assets/sprites/enemy_boss.webp',     w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW2',   src: 'assets/sprites/enemy_boss_w2.webp',  w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW3',   src: 'assets/sprites/enemy_boss_w3.webp',  w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW4',   src: 'assets/sprites/enemy_boss_w4.webp',  w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW5',   src: 'assets/sprites/enemy_boss_w5.webp',  w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW6', src: 'assets/sprites/enemy_boss_w6.webp', w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW7', src: 'assets/sprites/enemy_boss_w7.webp', w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW8', src: 'assets/sprites/enemy_boss_w8.webp', w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW9', src: 'assets/sprites/enemy_boss_w9.webp', w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyBossW10', src: 'assets/sprites/enemy_boss_w10.webp', w: 196, h: 196, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW1', src: 'assets/sprites/enemy_w1_goblin.webp', w: 66, h: 66, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW2', src: 'assets/sprites/enemy_w2_scorpion.webp', w: 72, h: 72, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW3', src: 'assets/sprites/enemy_w3_imp.webp', w: 68, h: 68, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW4', src: 'assets/sprites/enemy_w4_slime.webp', w: 72, h: 72, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW5', src: 'assets/sprites/enemy_w5_ember.webp', w: 68, h: 68, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW6', src: 'assets/sprites/enemy_w6_spider.webp', w: 62, h: 62, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW7', src: 'assets/sprites/enemy_w7_crab.webp', w: 76, h: 76, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW8', src: 'assets/sprites/enemy_w8_wolf.webp', w: 74, h: 74, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW9', src: 'assets/sprites/enemy_w9_acolyte.webp', w: 72, h: 72, anchorY: 0.90, bakeHit: true },
    { key: 'enemyMobW10', src: 'assets/sprites/enemy_w10_voidling.webp', w: 64, h: 64, anchorY: 0.90, bakeHit: true },
    { key: 'propCrystalCluster', src: 'assets/sprites/prop_crystal_cluster.webp', w: 98, h: 98, anchorY: 0.90, bakeHit: false },
    { key: 'propStalagmite', src: 'assets/sprites/prop_stalagmite.webp', w: 84, h: 84, anchorY: 0.90, bakeHit: false },
    { key: 'propCoralTree', src: 'assets/sprites/prop_coral_tree.webp', w: 108, h: 108, anchorY: 0.90, bakeHit: false },
    { key: 'propSunkenPillar', src: 'assets/sprites/prop_sunken_pillar.webp', w: 90, h: 90, anchorY: 0.90, bakeHit: false },
    { key: 'propCrimsonTree', src: 'assets/sprites/prop_crimson_tree.webp', w: 116, h: 116, anchorY: 0.90, bakeHit: false },
    { key: 'propAncientMonolith', src: 'assets/sprites/prop_ancient_monolith.webp', w: 90, h: 90, anchorY: 0.90, bakeHit: false },
    { key: 'propSkyColumn', src: 'assets/sprites/prop_sky_column.webp', w: 108, h: 108, anchorY: 0.90, bakeHit: false },
    { key: 'propGoldObelisk', src: 'assets/sprites/prop_gold_obelisk.webp', w: 86, h: 86, anchorY: 0.90, bakeHit: false },
    { key: 'propVoidSpire', src: 'assets/sprites/prop_void_spire.webp', w: 106, h: 106, anchorY: 0.90, bakeHit: false },
    { key: 'propAstralRock', src: 'assets/sprites/prop_astral_rock.webp', w: 82, h: 82, anchorY: 0.90, bakeHit: false },

    // Окружение 5 миров
    { key: 'propOak',         src: 'assets/sprites/tree_round_1.webp',     w: 112, h: 112, anchorY: 0.92, bakeHit: false },
    { key: 'propOak2',        src: 'assets/sprites/tree_round_2.webp',     w: 116, h: 116, anchorY: 0.92, bakeHit: false },
    { key: 'propPineMeadow',  src: 'assets/sprites/tree_pine_1.webp',      w: 108, h: 108, anchorY: 0.92, bakeHit: false },
    { key: 'propPineMeadow2', src: 'assets/sprites/tree_pine_2.webp',      w: 110, h: 110, anchorY: 0.92, bakeHit: false },
    { key: 'propMossRock',    src: 'assets/sprites/rock_1.webp',           w: 70,  h: 70,  anchorY: 0.92, bakeHit: false },
    { key: 'propRock2',       src: 'assets/sprites/rock_2.webp',           w: 74,  h: 74,  anchorY: 0.92, bakeHit: false },
    { key: 'propCactus',      src: 'assets/sprites/prop_cactus.webp',      w: 92,  h: 92,  anchorY: 0.92, bakeHit: false },
    { key: 'propSandRock',    src: 'assets/sprites/prop_sand_rock.webp',   w: 70,  h: 70,  anchorY: 0.92, bakeHit: false },
    { key: 'propSnowPine',    src: 'assets/sprites/prop_snow_pine.webp',   w: 108, h: 108, anchorY: 0.92, bakeHit: false },
    { key: 'propIceCluster',  src: 'assets/sprites/prop_ice_cluster.webp', w: 78,  h: 78,  anchorY: 0.92, bakeHit: false },
    { key: 'propDeadTree',    src: 'assets/sprites/prop_dead_tree.webp',   w: 102, h: 102, anchorY: 0.92, bakeHit: false },
    { key: 'propRuneStone',   src: 'assets/sprites/prop_rune_stone.webp',  w: 74,  h: 74,  anchorY: 0.92, bakeHit: false },
    { key: 'propObsidian',    src: 'assets/sprites/prop_obsidian.webp',    w: 80,  h: 80,  anchorY: 0.92, bakeHit: false },
    { key: 'propLavaRock',    src: 'assets/sprites/prop_lava_rock.webp',   w: 70,  h: 70,  anchorY: 0.92, bakeHit: false },

    // Лут
    { key: 'coin',    src: 'assets/sprites/coin.webp',    w: 26, h: 26, anchorY: 0.50, bakeHit: false },
    { key: 'crystal', src: 'assets/sprites/crystal.webp', w: 24, h: 24, anchorY: 0.50, bakeHit: false },

    // 3 цельные круговые изометрические стены (точные пропорции keepAspect + измеренные footprint-боксы)
    { key: 'wallRingWood', src: 'assets/sprites/wall_ring_wood.webp', w: 642, h: 640, anchorY: 0.6409, bakeHit: true, bakeOutline: false, fixClippedSides: false, keepAspect: true, footprint: {"rx": 302, "ry": 220, "cy": 0, "splitY": -74, "sideSplitY": -82, "innerRx": 260, "barY": 228}, ringCfg: { tier: 'wood', rx: 302, ry: 220 } },
    { key: 'wallRingStone', src: 'assets/sprites/wall_ring_stone.webp', w: 554, h: 528, anchorY: 0.6404, bakeHit: true, bakeOutline: false, fixClippedSides: false, keepAspect: true, footprint: {"rx": 242, "ry": 164, "cy": 0, "splitY": -76, "sideSplitY": -84, "innerRx": 175, "barY": 172}, ringCfg: { tier: 'stone', rx: 242, ry: 164 } },
    { key: 'wallRingIron', src: 'assets/sprites/wall_ring_iron.webp', w: 370, h: 328, anchorY: 0.6304, bakeHit: true, bakeOutline: false, fixClippedSides: false, keepAspect: true, footprint: {"rx": 149, "ry": 104, "cy": 0, "splitY": -48, "sideSplitY": -56, "innerRx": 109, "barY": 112}, ringCfg: { tier: 'iron', rx: 149, ry: 104 } }
  ],

  // === V1.9_TINT_ENGINE_START ===
  tintCache: {},
  TINT_PRESETS: {
    allyRoyalGold: {filter:'saturate(1.13) brightness(1.08)',soft:'#ffbc38',softAlpha:.27},
    allyAmethyst: {filter:'hue-rotate(26deg) brightness(1.07)',soft:'#9944ea',softAlpha:.22},
    allyDiamond: {filter:'saturate(.72) brightness(1.2)',screen:'#ceefff',screenAlpha:.12},
    // 8 естественных ювелирных палитр башен (насыщенность 1.05..1.10 + деликатный soft-light — никаких кислотных пятен и розовой меди!)
    towerEmerald:  { filter: 'hue-rotate(-36deg) saturate(1.06) brightness(1.03) contrast(1.04)', soft: '#10b981', softAlpha: 0.14, citSoft: '#10b981', citSoftAlpha: 0.22 },
    towerSapphire: { filter: 'hue-rotate(28deg)  saturate(1.10) brightness(1.04) contrast(1.05)', soft: '#3b82f6', softAlpha: 0.14, citSoft: '#3b82f6', citSoftAlpha: 0.22 },
    towerAmethyst: { filter: 'hue-rotate(78deg)  saturate(1.06) brightness(1.04) contrast(1.05)', soft: '#9333ea', softAlpha: 0.14, citSoft: '#9333ea', citSoftAlpha: 0.22 },
    towerCrimson:  { filter: 'hue-rotate(150deg) saturate(1.10) brightness(1.03) contrast(1.06)', soft: '#e11d48', softAlpha: 0.15, citSoft: '#e11d48', citSoftAlpha: 0.22 },
    towerSolar:    { filter: 'hue-rotate(192deg) saturate(1.08) brightness(1.05) contrast(1.05)', soft: '#f59e0b', softAlpha: 0.14, citSoft: '#f59e0b', citSoftAlpha: 0.22 },
    towerGold:     { filter: 'hue-rotate(220deg) saturate(1.06) brightness(1.07) contrast(1.06)', soft: '#eab308', softAlpha: 0.14, citSoft: '#eab308', citSoftAlpha: 0.24 },
    towerDiamond:  { filter: 'saturate(0.90)     brightness(1.16) contrast(1.10)', screen: '#dff7ff', screenAlpha: 0.12, citSoft: '#7dd3fc', citSoftAlpha: 0.20 },
    towerMythic:   { filter: 'hue-rotate(115deg) saturate(1.08) brightness(1.05) contrast(1.06)', soft: '#ec4899', softAlpha: 0.14, citSoft: '#ec4899', citSoftAlpha: 0.22 },

    // Совместимость со старыми ID
    towerCopper:   { filter: 'hue-rotate(-36deg) saturate(1.06) brightness(1.03) contrast(1.04)', soft: '#10b981', softAlpha: 0.14, citSoft: '#10b981', citSoftAlpha: 0.22 },
    towerPlatinum: { filter: 'saturate(0.90)     brightness(1.16) contrast(1.10)', screen: '#dff7ff', screenAlpha: 0.12, citSoft: '#7dd3fc', citSoftAlpha: 0.20 },

    // Сдержанные, естественные палитры врагов по 5 мирам
    enemyW1Vet:    { filter: 'hue-rotate(-14deg) saturate(1.08) brightness(1.03) contrast(1.04)' },
    enemyW2Desert: { filter: 'hue-rotate(-26deg) saturate(1.12) brightness(1.04) contrast(1.04)' },
    enemyW3Frost:  { filter: 'hue-rotate(152deg) saturate(1.10) brightness(1.06) contrast(1.04)' },
    enemyW4Swamp:  { filter: 'hue-rotate(60deg)  saturate(1.12) brightness(1.03) contrast(1.05)' },
    enemyW5Lava:   { filter: 'hue-rotate(-44deg) saturate(1.16) brightness(1.03) contrast(1.06)' },

    // Благородные престиж-палитры боссов на Сложности ×2..×6
    bossDiff2:     { filter: 'hue-rotate(64deg)  saturate(1.14) brightness(1.04) contrast(1.05)' },
    bossDiff3:     { filter: 'hue-rotate(140deg) saturate(1.15) brightness(1.04) contrast(1.05)' },
    bossDiff4:     { filter: 'hue-rotate(210deg) saturate(1.14) brightness(1.05) contrast(1.05)' },
    bossDiff5:     { filter: 'hue-rotate(282deg) saturate(1.15) brightness(1.05) contrast(1.05)' },
    bossDiff6:     { filter: 'hue-rotate(322deg) saturate(1.16) brightness(1.08) contrast(1.06)', screen: '#e0faff', screenAlpha: 0.08 }
  },

  // The browser may discard a detached canvas while a mobile tab is suspended.
  // Keep the decoded image as a fallback without touching wall HP or ownership.
  restoreWallArt() {
    const game = window.BastiCore.Game;
    if (game) game._ringShadowCache = {};
    for (const item of this.manifest) {
      if (!item.ringCfg) continue;
      const sp = this.sprites[item.key];
      if (!sp) {
        this._loadSource(item.src);
        continue;
      }
      try {
        if (sp.wallSource?.naturalWidth) {
          sp.canvas = this._enhanceWallRingCanvas(sp.wallSource, item.ringCfg.tier, sp.canvas);
        } else if (sp.isProcedural) {
          this._install(item, null);
        }
      } catch (err) {
        console.warn('Wall artwork unavailable', item.key, err);
      }
    }
  },

  _enhanceWallRingCanvas(img, tier, previous) {
    try {
      const iw = img.naturalWidth || img.width || 256;
      const ih = img.naturalHeight || img.height || 256;
      const c = previous instanceof HTMLCanvasElement ? previous : document.createElement('canvas');
      if (c.width !== iw) c.width = iw;
      if (c.height !== ih) c.height = ih;
      const ctx = c.getContext('2d');
      if (!ctx || ctx.isContextLost?.()) return img;
      ctx.clearRect(0, 0, iw, ih);
      if (typeof ctx.filter === 'string') {
        ctx.filter = tier === 'iron'
          ? 'brightness(1.18) contrast(1.08) saturate(1.22)'
          : (tier === 'stone'
            ? 'brightness(1.12) contrast(1.07) saturate(1.14)'
            : 'brightness(1.12) contrast(1.06) saturate(1.20)');
      }
      ctx.drawImage(img, 0, 0, iw, ih);
      if (typeof ctx.filter === 'string') ctx.filter = 'none';
      if (c !== previous) {
        c.addEventListener('contextlost', () => {
          const wall = Object.values(this.sprites).find(sp => sp?.canvas === c);
          if (wall) wall.canvas = img;
        });
      }
      if (img.src) c.src = img.src;
      return c;
    } catch (e) {
      return img;
    }
  },

  getTintedCanvas(key, presetId) {
    const sp = this.sprites[key];
    if (!sp || !sp.canvas) return null;
    if (!presetId) return sp.canvas;
    const preset = this.TINT_PRESETS[presetId];
    if (!preset) return sp.canvas;

    const cacheKey = 'v37|' + key + '|' + presetId;
    if (this.tintCache[cacheKey]) return this.tintCache[cacheKey];

    try {
      const src = sp.canvas;
      const iw = src.naturalWidth || src.width || 128;
      const ih = src.naturalHeight || src.height || 128;
      const c = document.createElement('canvas');
      c.width = iw;
      c.height = ih;
      const ctx = c.getContext('2d');
      const hasFilter = typeof ctx.filter === 'string';

      if (hasFilter && preset.filter) {
        ctx.filter = preset.filter;
      }
      ctx.drawImage(src, 0, 0, iw, ih);
      if (hasFilter) ctx.filter = 'none';

      // Мягкий естественный soft-light (добавляет глубину камню и металлу, никогда не делает цвет кислотным!)
      if (key.startsWith('citadel') && preset.citSoft && preset.citSoftAlpha > 0) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = preset.citSoftAlpha;
        ctx.fillStyle = preset.citSoft;
        ctx.fillRect(0, 0, iw, ih);
      } else if (preset.soft && preset.softAlpha > 0) {
        ctx.globalCompositeOperation = 'soft-light';
        ctx.globalAlpha = hasFilter ? preset.softAlpha : Math.min(0.42, preset.softAlpha * 2.2);
        ctx.fillStyle = preset.soft;
        ctx.fillRect(0, 0, iw, ih);
      }

      if (preset.screen && preset.screenAlpha > 0) {
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = preset.screenAlpha;
        ctx.fillStyle = preset.screen;
        ctx.fillRect(0, 0, iw, ih);
      }

      // Точное восстановление исходной альфы (чистые чёрные контуры без ореолов)
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = 1.0;
      ctx.drawImage(src, 0, 0, iw, ih);
      ctx.globalCompositeOperation = 'source-over';

      this.tintCache[cacheKey] = c;
      return c;
    } catch (e) {
      return sp.canvas;
    }
  },
  // === V1.9_TINT_ENGINE_END ===

  _makeShadowSprite() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 32;
    const ctx = c.getContext('2d');
    ctx.save();
    ctx.translate(32, 16);
    ctx.scale(1, 0.5);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 30);
    g.addColorStop(0, 'rgba(10, 14, 18, 0.34)');
    g.addColorStop(0.60, 'rgba(10, 14, 18, 0.16)');
    g.addColorStop(1, 'rgba(10, 14, 18, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return c;
  },

  // Запекаем качественное 3/4 изометрическое круговое кольцо (1 раз при загрузке -> 60 FPS в бою!)
  _bakeProceduralRing(w, h, anchorY, tier, rx, ry) {
    const scale = 2;
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    const cx = w / 2;
    const cy = h * anchorY;
    ctx.translate(cx, cy);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Мягкая круговая тень на земле под стеной
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 8, rx + 11, ry + 10, 0, 0, Math.PI * 2);
    ctx.lineWidth = 18;
    ctx.strokeStyle = 'rgba(14, 34, 14, 0.30)';
    ctx.stroke();
    ctx.restore();

    if (tier === 'wood') {
      // ДЕРЕВЯННЫЙ ЧАСТОКОЛ: 56 вертикальных заострённых брёвен по эллипсу + 2 ремня-перекладины
      const count = 56;
      const posts = [];
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const x = Math.cos(a) * rx;
        const y = Math.sin(a) * ry;
        const isMain = (i % 7 === 0);
        posts.push({ a, x, y, isMain, shade: i % 3 });
      }
      // Сортируем строго по Y (дальние брёвна сначала, ближние поверх!)
      posts.sort((p1, p2) => p1.y - p2.y);

      const tones = ['#b87338', '#a3612b', '#c68245'];
      const drawBeam = (yOff, isFront) => {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, yOff, rx + 2, ry + 1.5, 0, isFront ? 0 : Math.PI, isFront ? Math.PI : Math.PI * 2);
        ctx.lineWidth = 8.5;
        ctx.strokeStyle = '#1c2129';
        ctx.stroke();
        ctx.lineWidth = 4.6;
        ctx.strokeStyle = '#7c451d';
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#d49456';
        ctx.stroke();
        ctx.restore();
      };

      // Задняя перекладина
      drawBeam(-7, false);
      drawBeam(-16, false);

      for (const p of posts) {
        const pw = p.isMain ? 11.5 : 9.4;
        const ph = p.isMain ? 28 : 23;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = p.isMain ? '#945423' : tones[p.shade];
        ctx.strokeStyle = '#1c2129';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-pw / 2, 2);
        ctx.lineTo(-pw / 2, -ph + 6);
        ctx.lineTo(0, -ph - 3);
        ctx.lineTo(pw / 2, -ph + 6);
        ctx.lineTo(pw / 2, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Блик на бревне
        ctx.strokeStyle = 'rgba(255, 224, 178, 0.42)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-pw * 0.18, -ph + 7);
        ctx.lineTo(-pw * 0.18, -1);
        ctx.stroke();
        ctx.restore();
      }

      // Передние перекладины поверх ближних брёвен
      drawBeam(-7, true);
      drawBeam(-16, true);
    } else if (tier === 'stone') {
      // КАМЕННЫЙ КРЕПОСТНОЙ ВАЛ: толстая 3D-кладка с бойницами и зубцами-мерлонами!
      const wallH = 22;
      const thick = 13;

      // Объёмный фасад стены (вертикальная экструзия вниз)
      for (let step = wallH; step >= 0; step -= 2.2) {
        const k = step / wallH;
        ctx.beginPath();
        ctx.ellipse(0, -wallH + step, rx, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = thick + 4.5;
        ctx.strokeStyle = '#1c2129';
        ctx.stroke();
        ctx.lineWidth = thick;
        ctx.strokeStyle = k > 0.65 ? '#586475' : (k > 0.25 ? '#758294' : '#9aa6b8');
        ctx.stroke();
      }

      // Верхняя плоская кромка (каменный парапет)
      ctx.beginPath();
      ctx.ellipse(0, -wallH, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick + 4;
      ctx.strokeStyle = '#1c2129';
      ctx.stroke();
      ctx.lineWidth = thick - 1;
      ctx.strokeStyle = '#aeb9c8';
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#dbe3ee';
      ctx.stroke();

      // Швы каменной кладки по переднему фасаду
      ctx.save();
      ctx.strokeStyle = 'rgba(28, 33, 41, 0.48)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const ox = Math.cos(a) * (rx + thick * 0.42);
        const oy = Math.sin(a) * (ry + thick * 0.42);
        ctx.beginPath();
        ctx.moveTo(ox, oy - wallH + 3);
        ctx.lineTo(ox, oy - 1);
        ctx.stroke();
      }
      ctx.restore();

      // 20 объёмных зубцов (мерлонов) строго по кругу с Y-сортировкой
      const merlons = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        merlons.push({ a, x: Math.cos(a) * rx, y: Math.sin(a) * ry });
      }
      merlons.sort((m1, m2) => m1.y - m2.y);

      for (const m of merlons) {
        ctx.save();
        ctx.translate(m.x, m.y - wallH);
        ctx.fillStyle = '#9aa7b8';
        ctx.strokeStyle = '#1c2129';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-8.5, -10, 17, 13, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d3dce8';
        ctx.fillRect(-6, -8, 12, 4.5);
        ctx.restore();
      }
    } else {
      // СТАЛЬНОЙ ШИПАСТЫЙ БАСТИОН: тяжёлая кованая броня + бронзовые заклёпки + раскалённые шипы!
      const wallH = 21;
      const thick = 14;

      for (let step = wallH; step >= 0; step -= 2.2) {
        const k = step / wallH;
        ctx.beginPath();
        ctx.ellipse(0, -wallH + step, rx, ry, 0, 0, Math.PI * 2);
        ctx.lineWidth = thick + 4.8;
        ctx.strokeStyle = '#141921';
        ctx.stroke();
        ctx.lineWidth = thick;
        ctx.strokeStyle = k > 0.6 ? '#2d3748' : (k > 0.25 ? '#475569' : '#64748b');
        ctx.stroke();
      }

      // Бронзовая броневая полоса и верхний скос
      ctx.beginPath();
      ctx.ellipse(0, -wallH * 0.45, rx + 2, ry + 1.5, 0, 0, Math.PI);
      ctx.lineWidth = 4.2;
      ctx.strokeStyle = '#c88d3a';
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, -wallH, rx, ry, 0, 0, Math.PI * 2);
      ctx.lineWidth = thick + 4.2;
      ctx.strokeStyle = '#141921';
      ctx.stroke();
      ctx.lineWidth = thick - 1;
      ctx.strokeStyle = '#64748b';
      ctx.stroke();
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      // 20 мощных наружных стальных шипов + рунические огненные заклёпки
      const spikes = [];
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * Math.PI * 2;
        spikes.push({ a, x: Math.cos(a) * rx, y: Math.sin(a) * ry });
      }
      spikes.sort((s1, s2) => s1.y - s2.y);

      for (const s of spikes) {
        const nx = Math.cos(s.a);
        const ny = Math.sin(s.a) * (ry / rx);
        const nl = Math.hypot(nx, ny) || 1;
        const ux = nx / nl, uy = ny / nl;
        const px = -uy, py = ux;

        // Наружный кованый шип
        const bx = s.x + ux * (thick * 0.35);
        const by = s.y - wallH * 0.55 + uy * (thick * 0.35);
        const tx = bx + ux * 15;
        const ty = by + uy * 13 - 2;

        ctx.fillStyle = '#e2e8f0';
        ctx.strokeStyle = '#141921';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(bx + px * 5, by + py * 4);
        ctx.lineTo(tx, ty);
        ctx.lineTo(bx - px * 5, by - py * 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Огненный кончик шипа
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(bx + ux * 11, by + uy * 9.5 - 1.5, 2.2, 0, Math.PI * 2);
        ctx.fill();

        // Верхняя броневая пластина с золотой заклёпкой
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#141921';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(s.x, s.y - wallH, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(s.x, s.y - wallH, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    return c;
  },

  _makeFreezeBuffer(img) {
    try {
      const iw = img.naturalWidth || img.width || 128;
      const ih = img.naturalHeight || img.height || 128;
      const c = document.createElement('canvas');
      c.width = iw;
      c.height = ih;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, iw, ih);
      ctx.globalCompositeOperation = 'source-in';
      const g = ctx.createLinearGradient(0, 0, 0, ih);
      g.addColorStop(0, '#c2f3ff');
      g.addColorStop(0.5, '#38bdf8');
      g.addColorStop(1, '#0284c7');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, iw, ih);
      return c;
    } catch (e) {
      return null;
    }
  },

  _makeOutlinedSprite(img, color) {
    try {
      const iw = img.naturalWidth || img.width || 128;
      const ih = img.naturalHeight || img.height || 128;
      const rad = Math.max(1.2, Math.min(2.1, iw * 0.0020));
      const pad = Math.ceil(rad) + 3;

      const sil = document.createElement('canvas');
      sil.width = iw;
      sil.height = ih;
      const sctx = sil.getContext('2d');
      sctx.drawImage(img, 0, 0, iw, ih);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = color || '#1e242c';
      sctx.fillRect(0, 0, iw, ih);

      const out = document.createElement('canvas');
      out.width = iw + pad * 2;
      out.height = ih + pad * 2;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';

      // Мягкая тонкая обводка по 12 направлениям (гармонирует с деревьями и Цитаделью)
      octx.globalAlpha = 0.78;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        octx.drawImage(sil, pad + Math.cos(a) * rad, pad + Math.sin(a) * rad);
      }
      octx.globalAlpha = 1.0;
      octx.drawImage(img, pad, pad, iw, ih);
      if (img.src) out.src = img.src;
      return { canvas: out, pad, iw, ih };
    } catch (e) {
      return null;
    }
  },

  _processRingSprite(img, fixSides, addThinOutline) {
    try {
      const iw = img.naturalWidth || img.width || 128;
      const ih = img.naturalHeight || img.height || 128;

      // Шаг 1: безопасное скругление срезанных левого/правого углов, если Pillow не обрабатывал файл
      let work = img;
      if (fixSides) {
        const mc = document.createElement('canvas');
        mc.width = iw;
        mc.height = ih;
        const mctx = mc.getContext('2d');
        mctx.drawImage(img, 0, 0, iw, ih);
        mctx.globalCompositeOperation = 'destination-in';
        mctx.fillStyle = '#000000';
        mctx.beginPath();
        // Плавная овальная маска слегка снимает плоские боковые углы сверху и снизу
        mctx.ellipse(iw * 0.5, ih * 0.51, iw * 0.492, ih * 0.495, 0, 0, Math.PI * 2);
        mctx.fill();
        work = mc;
      }

      if (!addThinOutline) {
        if (img.src && !work.src) work.src = img.src;
        return { canvas: work, pad: 0, iw, ih };
      }

      // Шаг 2: очень аккуратная тонкая тёмная обводка (~1.1px в игре) — закрывает край без жирной каймы
      const rad = Math.max(1.0, Math.min(1.6, iw * 0.0016));
      const pad = Math.ceil(rad) + 4;

      const sil = document.createElement('canvas');
      sil.width = iw;
      sil.height = ih;
      const sctx = sil.getContext('2d');
      sctx.drawImage(work, 0, 0, iw, ih);
      sctx.globalCompositeOperation = 'source-in';
      sctx.fillStyle = '#1c222a';
      sctx.fillRect(0, 0, iw, ih);

      const out = document.createElement('canvas');
      out.width = iw + pad * 2;
      out.height = ih + pad * 2;
      const octx = out.getContext('2d');
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';

      octx.globalAlpha = 0.72;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        octx.drawImage(sil, pad + Math.cos(a) * rad, pad + Math.sin(a) * rad);
      }
      octx.globalAlpha = 1.0;
      octx.drawImage(work, pad, pad, iw, ih);
      if (img.src) out.src = img.src;
      return { canvas: out, pad, iw, ih };
    } catch (e) {
      return null;
    }
  },


  // Keep one white flash mask for the active late-game citadel, including resumed runs.
  citadelHitMask(sp) {
    if(this._citadelMaskSource !== sp.canvas){
      this._citadelMaskSource=sp.canvas;
      this._citadelMask=this._makeHitBuffer(sp.canvas);
    }
    return this._citadelMask;
  },

  _makeHitBuffer(img) {
    try {
      const iw = img.naturalWidth || img.width || 128;
      const ih = img.naturalHeight || img.height || 128;
      const c = document.createElement('canvas');
      c.width = iw;
      c.height = ih;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, iw, ih);
      ctx.globalCompositeOperation = 'source-in';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, iw, ih);
      return c;
    } catch (e) {
      return null;
    }
  },

  spriteUrl(src) {
    const graded = /\/enemy_w\d+(?:_\w+)?\.webp$/.test(src);
    const version = src.includes('/citadel_t') ? '12281210' : src.includes('/ally_') ? '108' : graded || /enemy_spec_|powder_barrel/.test(src) ? '103' : src.includes('/enemy_boss') ? '134' : /\/prop_w2[1-5][_.]/.test(src) ? '82' : '58';
    return src + (src.includes('?') ? '&' : '?') + 'v=' + version;
  },

  _install(item, img) {
    let isProc = false;
    if ((!img || !img.naturalWidth) && item.ringCfg && typeof this._bakeProceduralRing === 'function') {
      img = this._bakeProceduralRing(item.w, item.h, item.anchorY || 0.56, item.ringCfg.tier, item.ringCfg.rx, item.ringCfg.ry);
      isProc = true;
    }
    if (img && (img.naturalWidth > 0 || img.width > 0)) {
      if(item.crop){
        const [x,y,w,h]=item.crop;
        const tile=document.createElement('canvas');
        tile.width=w;tile.height=h;
        tile.getContext('2d').drawImage(img,x,y,w,h,0,0,w,h);
        img=tile;
      }
      const cols = item.cols || 1;
      const natW = img.naturalWidth || img.width;
      const natH = img.naturalHeight || img.height;

      const baseW = item.w;
      const baseH = (item.keepAspect && cols === 1 && natW > 0)
        ? Math.round(item.w * (natH / natW))
        : item.h;

      let finalImg = (item.ringCfg && !isProc && typeof this._enhanceWallRingCanvas === 'function') ? this._enhanceWallRingCanvas(img, item.ringCfg.tier) : img;
      let outW = baseW;
      let outH = baseH;
      const propM = this.PROP_METRICS && this.PROP_METRICS[item.key];
      let outAnchorY = (propM && propM.anchorY !== undefined) ? propM.anchorY : (item.anchorY !== undefined ? item.anchorY : 0.5);

      const origFw = Math.floor((finalImg.naturalWidth || finalImg.width) / cols);
      const origFh = finalImg.naturalHeight || finalImg.height;
      const rtOut = (!this.PREBAKED_OUTLINES && !isProc && typeof this._applyRuntimeOutline === 'function')
        ? this._applyRuntimeOutline(finalImg, item, baseW, baseH, cols)
        : null;
      if (rtOut && rtOut.canvas) finalImg = rtOut.canvas;
      this.sprites[item.key] = Object.assign({}, item, {
        canvas: finalImg,
        hitCanvas: item.bakeHit && !item.key.startsWith('enemyBoss') ? this._makeHitBuffer(finalImg) : null,
        freezeCanvas: /^(ally|enemy|spec_)/.test(item.key) ? undefined : null,
        w: outW,
        h: outH,
        baseW,
        baseH,
        cols,
        frameW: origFw,
        frameH: origFh,
        drawFrameW: rtOut ? rtOut.drawFrameW : origFw,
        drawFrameH: rtOut ? rtOut.drawFrameH : origFh,
        padWorldX: rtOut ? rtOut.padWorldX : 0,
        padWorldY: rtOut ? rtOut.padWorldY : 0,
        anchorY: outAnchorY,
        shadowCfg: (propM && propM.shadow) ? propM.shadow : null,
        muzzlesPx: item.muzzlesPx || null,
        emitterPx: item.emitterPx || null,
        bastions: item.bastions || null,
        pit: item.pit || null,
        footprint: item.footprint || null,
        wallSource: item.ringCfg && !isProc ? img : null,
        isProcedural: isProc
      });
    }
  },

  // The timeout is a failure, never permission to start with a missing sprite.
  async loadImage(img, url, priority = 'auto') {
    img.decoding = 'async';
    img.fetchPriority = priority;
    for (let n = 0; n < 3; n++) {
      if (n) await new Promise(resolve => setTimeout(resolve, n === 1 ? 350 : 1400));
      const result = await new Promise(resolve => {
        let settled = false;
        const finish = status => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          img.onload = img.onerror = null;
          resolve(status);
        };
        const timer = setTimeout(() => finish('timeout'), 35000);
        img.onerror = () => finish('error');
        img.onload = async () => {
          try {
            if (img.decode) await img.decode();
            finish(img.naturalWidth && img.naturalHeight ? 'ready' : 'error');
          } catch { finish('error'); }
        };
        img.src = n ? url + (url.includes('?') ? '&' : '?') + 'retry=' + n : url;
      });
      if (result === 'ready') return true;
      if (result === 'timeout' || navigator.onLine === false) break;
    }
    return false;
  },

  _requests: new Map(),
  _failedSources: new Set(),
  _isTower(key) {
    return /^(citadel|core|ballista|frost|tesla|mortar)T\d+$/.test(key);
  },
  _loadSource(src) {
    const group = this.manifest.filter(item => item.src === src);
    if (!group.length || group.every(item => this.sprites[item.key])) return Promise.resolve();
    if (this._requests.has(src)) return this._requests.get(src);
    const img = new Image();
    const priority = group.some(item => this._isTower(item.key)) ? 'high' : 'auto';
    const task = this.loadImage(img, this.spriteUrl(src), priority).then(ok => {
      for (const item of group) {
        if (this.sprites[item.key]) continue;
        try { this._install(item, ok ? img : null); }
        catch (err) { console.warn('Sprite unavailable', item.key, err); }
      }
      if (group.every(item => this.sprites[item.key])) this._failedSources.delete(src);
      else this._failedSources.add(src);
    }).finally(() => this._requests.delete(src));
    this._requests.set(src, task);
    return task;
  },

  preloadTowers() {
    return this.prepare(this.manifest.filter(i => this._isTower(i.key)).map(i => i.key));
  },

  prepare(keys) {
    const wanted = new Set(keys);
    const sources = this.manifest.filter(i => wanted.has(i.key)).map(i => i.src);
    return Promise.all([...new Set(sources)].map(src => this._loadSource(src)));
  },

  async loadAll(onProgress) {
    if (!this.shadowCanvas) {
      this.shadowCanvas = this._makeShadowSprite();
      let pending = false;
      const refreshWalls = () => {
        if (document.hidden || pending) return;
        pending = true;
        requestAnimationFrame(() => {
          pending = false;
          if (!document.hidden) this.restoreWallArt();
        });
      };
      document.addEventListener('visibilitychange', refreshWalls);
      window.addEventListener('pageshow', refreshWalls);
      window.addEventListener('focus', refreshWalls);
      document.getElementById('game-canvas')?.addEventListener('contextrestored', refreshWalls);
      window.addEventListener('online', () => {
        for (const src of this._failedSources) this._loadSource(src);
      });
    }
    const saved = window.BastiCore.SDK.data?.activeRun;
    const world = Math.floor(((saved?.wave || 1) - 1) / 10);
    const boss = window.BastiCore.Game.getWorldBossMeta(world).sprite;
    // Later bosses are preloaded by startWave; all tower levels are available immediately.
    // On a fresh run, the menu and startWave already warm these before the first boss.
    const initial = this.manifest.filter(({key}) => {
      if (!saved && /^(bossImpacts|bossSpells|bossGreaves)$/.test(key)) return false;
      return key === boss || !/^enemyBossW\d+$/.test(key);
    });
    const sources = [...new Set(initial.map(i => i.src))];
    let loaded = 0;
    const advance = () => {
      this.progress = ++loaded / (sources.length + 2);
      onProgress?.(this.progress);
    };
    const tasks = sources.map(src => this._loadSource(src).then(advance));
    const icons = window.BastiCore.Icons;
    tasks.push(icons.finishLoading().then(advance));
    await Promise.all(tasks);
    if (icons.failed.size) throw new Error('Missing icons: ' + [...icons.failed].join(', '));
    const missing = initial.filter(item => !this.sprites[item.key]);
    if (missing.length) throw new Error('Missing sprites: ' + missing.map(i => i.key).join(', '));
    try { window.BastiCore.AllyMotion.init(); }
    catch (err) { console.warn('Guard animation unavailable, using static sprites',err); }
    this.ready = true;
    this.progress = 1;
    onProgress?.(1);
  }
};
