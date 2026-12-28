window.BastiCore = window.BastiCore || {};

window.BastiCore.Icons = {
  files: {
    tabGuard:'ico_tab_guard',
    allyFootman:'ico_ally_footman',
    allyArcher:'ico_ally_archer',
    allyCavalry:'ico_ally_cavalry',
    allyPaladin:'ico_ally_paladin',

    gold: 'ico_coin',
    crystal: 'ico_gem',
    skull: 'ico_skull',
    bossSkull: 'ico_boss_skull',
    soundOn: 'ico_sound_on',
    soundOff: 'ico_sound_off',
    pause: 'ico_pause',
    chest: 'ico_chest',
    globe: 'ico_globe',
    trophy: 'ico_trophy',
    brandCrest: 'ico_crest',
    targetPin: 'ico_target',
    world0: 'ico_biome_0',
    world1: 'ico_biome_1',
    world2: 'ico_biome_2',
    world3: 'ico_biome_3',
    world4: 'ico_biome_4',
    world5: 'ico_biome_5',
    world6: 'ico_biome_6',
    world7: 'ico_biome_7',
    world8: 'ico_biome_8',
    world9: 'ico_biome_9',
    bossRescueWall: 'ico_boss_rescue_wall',
    world10: 'ico_biome_10',
    world11: 'ico_biome_11',
    world12: 'ico_biome_12',
    world13: 'ico_biome_13',
    world14: 'ico_biome_14',
    world15: 'ico_biome_15',
    world16: 'ico_biome_16',
    world17: 'ico_biome_17',
    world18: 'ico_biome_18',
    world19: 'ico_biome_19',
    world20: 'ico_biome_20',
    world21: 'ico_biome_21',
    world22: 'ico_biome_22',
    world23: 'ico_biome_23',
    world24: 'ico_biome_24',
    servant: 'npc_servant',
    tabAttack: 'ico_tab_attack',
    tabDefense: 'ico_tab_defense',
    tabTurrets: 'ico_tab_turrets',
    uDmg: 'ico_dmg',
    uRate: 'ico_rate',
    uCrit: 'ico_crit',
    uMulti: 'ico_multi',
    uHp: 'ico_hp',
    uRegen: 'ico_regen',
    uShield: 'ico_u_shield',
    uThorns: 'ico_thorns',
    tBallista: 'ico_ballista',
    tFrost: 'ico_frost',
    tTesla: 'ico_tesla',
    tMortar: 'ico_mortar',
    skMeteor: 'ico_bomb',
    skFrost: 'ico_shield',
    skOverdrive: 'ico_lightning',
    metaRelic: 'art_w25',
    metaDeck: 'card_fast_skills',
    metaGuild: 'card_barrels'
  },

  cache: new Map(),
  pending: [],
  failed: new Set(),
  url(file) {
    const src = 'assets/icons/' + file + '.webp?v=' + (/^(art_w|card_)/.test(file) ? 92 : 107);
    return this.cache.get(src)?.getAttribute('src') || src;
  },
  warm(src) {
    if (this.cache.has(src)) return this.cache.get(src);
    const img = new Image();
    this.cache.set(src, img);
    this.pending.push(this._load(src, img));
    return img;
  },
  async _load(src, img) {
    const ok = await window.BastiCore.Assets.loadImage(img, src);
    if (!ok) {
      this.failed.add(src);
      return;
    }
    this.failed.delete(src);
    const resolved = img.getAttribute('src');
    for (const node of document.images) {
      if (node.getAttribute('src') === src && node.complete && !node.naturalWidth) node.src = resolved;
    }
  },
  async finishLoading() {
    const tasks = this.pending.splice(0);
    for (const src of this.failed) {
      tasks.push(this._load(src, this.cache.get(src)));
    }
    await Promise.all(tasks);
  },
  preloadAll() {
    for (const file of Object.values(this.files)) this.warm(this.url(file));
    this.warm('assets/icons/marsh_moat.webp?v=1');
  },

  html(name, cls) {
    const c = cls || 'ui-svg';
    const file = this.files[name];
    if (!file) return '';
    return `<img class="${c}" src="${this.url(file)}" alt="" decoding="async" draggable="false" />`;
  },

  hydrate(root) {
    if (!this._preloadQueued) {
      this._preloadQueued = true;
      this.preloadAll();
    }
    const scope = root || document;
    scope.querySelectorAll('[data-ui-icon]').forEach(el => {
      const key = el.getAttribute('data-ui-icon');
      const cls = el.getAttribute('data-ui-icon-class') || 'ui-svg';
      el.innerHTML = this.html(key, cls);
    });
  }
};
