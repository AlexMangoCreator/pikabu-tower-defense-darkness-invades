// Royal Guard: revive one fallen fighter in place, keeping the squad's upgrades.
window.BastiCore.Allies = (() => {
  const B = window.BastiCore;
  const gateCounts = new Uint8Array(4);
  const gates = [[0, 82], [0, -96], [-112, -8], [112, -8]];
  const defs = [
    { id: 'allyFootman', cost: 40,  growth: 1.48, free: 1, extra: [6, 14], hp: 84,  dmg: 8,  speed: 82,  delay: 7.5,  period: 0.92, size: 89,  reach: 42,  windup: 0.22, recover: 0.24, frame: 'fr-blue' },
    { id: 'allyArcher',  cost: 60,  growth: 1.50, free: 3, extra: [5, 12], hp: 44,  dmg: 13, speed: 92,  delay: 9,    period: 1.12, size: 80,  reach: 215, windup: 0.14, recover: 0.18, frame: 'fr-green' },
    { id: 'allyCavalry', cost: 85,  growth: 1.52, free: 5, extra: [7, 16], hp: 105, dmg: 16, speed: 115, delay: 10.5, period: 1,    size: 121, reach: 63,  windup: 0.18, recover: 0.22, frame: 'fr-gold' },
    { id: 'allyPaladin', cost: 125, growth: 1.55, free: 7, extra: [10],    hp: 160, dmg: 22, speed: 68,  delay: 13,   period: 1.55, size: 110, reach: 51,  windup: 0.38, recover: 0.35, frame: 'fr-purple' }
  ];
  const tints = [null, null, null, 'allyRoyalGold', 'allyAmethyst', 'allyDiamond', 'allyDiamond'];

  function snapshot(g) {
    const m = {};
    for (const d of defs) m[d.id] = g.isRingEnabled(d.id) ? g.getMetaLevel(d.id) : 0;
    return m;
  }

  function stats(d, l, m) {
    const k = defs.indexOf(d), ml = m || 0, n = l + ml;
    const count = l ? (k === 0 ? 2 : 1) + d.extra.filter(x => l >= x).length : +(ml >= d.free);
    const power = 1.22 ** Math.max(0, l - (ml >= d.free ? 0 : 1));
    return {
      d, k, count, m: ml,
      rank: n >= 30 ? 6 : n >= 25 ? 5 : n >= 18 ? 4 : n >= 12 ? 3 : n >= 6 ? 2 : 1,
      maxHp: Math.round(d.hp * power * (1 + 0.08 * ml)),
      damage: Math.round(d.dmg * power * (1 + 0.09 * ml)),
      armor: k === 0 ? Math.min(0.45, 0.2 + 0.01 * n) : 0.08,
      speed: d.speed + (k === 2 ? Math.min(25, n) : 0),
      period: d.period / (k === 1 ? 1 + 0.025 * ml : 1)
    };
  }

  function cards(g, T) {
    return defs.map(d => {
      const id = d.id;
      const l = (g.upgrades && g.upgrades[id]) || 0;
      const m = (g.guardMeta && g.guardMeta[id]) || 0;
      const s = stats(d, l, m);
      const next = stats(d, l + 1, m);
      const squad = g.allies.filter(u => u.d === d);
      const live = squad.filter(u => u.hp > 0).length;
      const fallen = squad.filter(u => u.hp <= 0).length;
      const cap = squad.length > 0 ? squad.length : s.count;
      const upgradeCost = g.getSoftCost ? g.getSoftCost(d.cost, l, d.growth, 9, 1.27) : Math.round(d.cost * d.growth ** l);

      if (fallen > 0) {
        const reviveCost = Math.max(Math.round(d.cost * 0.65), Math.round(upgradeCost * 0.28));
        return {
          id, lvl: l, icoKey: id, frame: d.frame,
          name: T(id), desc: l ? T('guard_level_kept').replace('{n}', String(l)) : T('guard_rank_kept'),
          tierText: live + '/' + cap + ' · ' + T('guard_rank_' + s.rank),
          val: '⚔' + g.formatNum(s.damage) + ' ♥' + g.formatNum(s.maxHp),
          next: T('guard_fallen_hint').replace('{n}', String(fallen)),
          cost: reviveCost,
          isRevive: true,
          hasFallen: true,
          buy() {
            const deadUnit = squad.find(u => u.hp <= 0);
            if (!deadUnit) return false;
            spawn(g, deadUnit);
            badge(g);
            B.Audio.playUpgrade(true);
            return true;
          }
        };
      }

      const firstHire = cap === 0;
      return {
        id, lvl: l, icoKey: id, frame: d.frame,
        name: T(id), desc: T(id + '_role'),
        tierText: (cap > 0 ? live + '/' + cap : '×0') + ' · ' + T('guard_rank_' + s.rank),
        val: '⚔' + g.formatNum(s.damage) + ' ♥' + g.formatNum(s.maxHp),
        next: next.count > s.count
          ? '+' + (next.count - s.count) + ' ' + T('guard_unit')
          : (l || s.count ? '+22%' : T('guard_train')),
        cost: upgradeCost,
        isHire: firstHire,
        hasFallen: false,
        buy() {
          g.upgrades[id] = l + 1;
          const st = B.SDK.data.stats;
          if (!st.guardUpgrades) B.Steward.speak('guard', true);
          st.guardUpgrades = (st.guardUpgrades || 0) + 1;
          const tv = g._getTutV2();
          if (tv && !tv.guardBuy) {
            tv.guardBuy = true;
            g._tutLockedTask = null;
            g.hideTutorialHand();
          }
          sync(g);
          if (next.rank > s.rank) B.Audio.playTierUp(true);
          else B.Audio.playUpgrade(true);
          B.SDK.save();
        }
      };
    });
  }

  function bounds(g, a) {
    const pad = a.d.size * 0.22;
    a.rx = 114 + pad; a.ry = 80 + pad * 0.8; a.cy = 0;
    for (const wall of g.ringWalls) {
      if (wall.hp <= 0 || wall.id === 'moat') continue;
      const rx = wall.rx + pad + (wall.tier === 'stone' ? 22 : 18);
      if (rx <= a.rx) continue;
      a.rx = rx; a.ry = wall.ry + pad * 0.8 + (wall.tier === 'stone' ? 18 : 15);
      a.cy = wall.cy || 0;
    }
  }

  function outside(a) {
    const x = a.x, y = a.y - a.cy;
    const d = Math.hypot(x / a.rx, y / a.ry);
    if (d >= 1) return;
    if (d < 1e-6) { a.x = 0; a.y = a.cy + a.ry; return; }
    a.x = x / d; a.y = a.cy + y / d;
  }

  function contain(g, a) {
    outside(a);
    const b = g.battleView;
    if (!b) return;
    const side = a.d.size * 0.6;
    a.x = Math.max(b.rawMinX + side, Math.min(b.rawMaxX - side, a.x));
    a.y = Math.max(b.rawMinY + a.d.size + 16, Math.min(b.rawMaxY - 16, a.y));
  }

  function enforceBounds(g) {
    for (const a of g.allies) {
      if (a.hp <= 0) continue;
      bounds(g, a); contain(g, a);
    }
  }

  function move(g, a, dx, dy, budget) {
    const x = a.x / a.rx, y = (a.y - a.cy) / a.ry;
    const u = dx / a.rx, v = dy / a.ry;
    const dot = x * u + y * v, len2 = u * u + v * v;
    if (len2 < 1e-12) return;
    const t = Math.max(0, Math.min(1, -dot / len2));
    if ((x + t * u) ** 2 + (y + t * v) ** 2 < 1 - 1e-8) {
      const cross = x * v - y * u;
      if (!a.turn || Math.abs(cross) > 0.35) a.turn = cross < 0 ? -1 : 1;
      const inward = Math.sqrt(Math.max(0, x * x + y * y - 1));
      dx = (-x * inward - a.turn * y) * a.rx;
      dy = (-y * inward + a.turn * x) * a.ry;
    } else a.turn = 0;
    const scale = Math.min(1, budget / Math.hypot(dx, dy));
    const ox = a.x, oy = a.y;
    a.x += dx * scale; a.y += dy * scale;
    contain(g, a);
    const ds = Math.hypot(a.x - ox, a.y - oy);
    a.moving = ds > 0.01;
    if (a.moving) {
      a.walkPhase += ds / (a.k === 2 ? 10 : 7.5);
      if (Math.abs(a.x - ox) > ds * 0.05) a.face = a.x < ox ? -1 : 1;
    }
  }

  function spawn(g, a) {
    let gate = gates[a.slot % 4], best = Infinity;
    const occupied = gateCounts; occupied.fill(0);
    for (const peer of g.allies) if (peer.hp > 0) occupied[peer.gate]++;
    for (const e of g.enemies) {
      if (e.hp <= 0) continue;
      for (const p of gates) {
        const dist = (e.x - p[0]) ** 2 + (e.y - p[1]) ** 2 + occupied[gates.indexOf(p)] * 85000;
        if (dist < best) { best = dist; gate = p; }
      }
    }
    a.gate = gates.indexOf(gate); a.x = gate[0]; a.y = gate[1];
    a.hp = a.maxHp; a.dead = false; a.respawnCd = 0;
    a.turn = 0; bounds(g, a); contain(g, a);
    a.target = null; a.retargetCd = 0; a.cd = 0.15; a.chargeCd = 0; a.charge = false;
    a.moving = a.charged = false; a.hit = a.swing = a.wind = a.aura = a.blocks = 0;
    a.face = a.x < 0 ? -1 : 1;
    g.waveFx(a.x, a.y, 4, 36, '#ffdb73', 0.32, 0.32);
    g.addParticles(a.x, a.y, '#85dbff', 5, 65);
  }

  function sync(g, saved) {
    for (const d of defs) {
      const m = (g.guardMeta && g.guardMeta[d.id]) || 0;
      const s = stats(d, (g.upgrades && g.upgrades[d.id]) || 0, m);
      for (let i = 0; i < s.count; i++) {
        let a = g.allies.find(u => u.d === d && u.i === i);
        if (!a) {
          if (g.allies.length >= 12) break;
          const slot = g.allies.length, angle = slot * Math.PI / 2 + Math.floor(slot / 4) * 0.43;
          a = { kind: 'ally', i, slot, clock: slot, walkPhase: slot, homeX: Math.sin(angle) * 260, homeY: Math.cos(angle) * 205, dead: false, ...s };
          g.allies.push(a);
          const old = saved?.find(u => u.id === d.id && u.i === i);
          if (old && (old.dead || !(old.ratio > 0))) {
            a.x = old.x || 0; a.y = old.y || 82; a.hp = 0; a.dead = true; a.respawnCd = 0;
          } else {
            spawn(g, a);
            if (old) { a.x = old.x; a.y = old.y; a.hp = Math.max(1, old.ratio * s.maxHp); }
          }
        } else {
          const prevMax = Math.max(1, a.maxHp || s.maxHp);
          const keepHp = a.hp > 0 ? Math.min(s.maxHp, a.hp * (s.maxHp / prevMax)) : 0;
          Object.assign(a, s);
          a.hp = keepHp;
          a.dead = keepHp <= 0;
        }
        const layers = B.Assets.sprites[d.id]?.parts;
        a.parts = layers?.[tints[s.rank] || 'base'] || layers?.base;
      }
    }
    enforceBounds(g);
    badge(g);
  }

  function healBetweenWaves(g) {
    for (const a of g.allies) {
      if (a.hp > 0 && a.hp < a.maxHp) {
        a.hp = Math.min(a.maxHp, a.hp + Math.round(a.maxHp * 0.35));
      }
    }
  }

  function reviveAll(g) {
    let any = false;
    for (const a of g.allies) {
      if (a.hp <= 0) { spawn(g, a); any = true; }
      else a.hp = a.maxHp;
    }
    if (any) badge(g);
  }

  function clear(g) {
    g.allies = [];
    g.guardMeta = {};
    if (g.upgrades) for (const d of defs) g.upgrades[d.id] = 0;
    badge(g);
  }

  function reset(g, saved) {
    g.allies = [];
    g.guardMeta = snapshot(g);
    for (const d of defs) g.upgrades[d.id] ??= 0;
    sync(g, saved?.allies);
  }

  function save(g) {
    return g.allies.map(a => ({
      id: a.d.id, i: a.i, x: a.x, y: a.y,
      ratio: a.maxHp > 0 ? a.hp / a.maxHp : 0,
      dead: a.hp <= 0
    }));
  }

  function badge(g) {
    let live = 0;
    for (const a of g.allies) if (a.hp > 0) live++;
    const cap = g.allies.length;
    const hasFallen = cap > 0 && live < cap;
    const text = live + '/' + (cap > 0 ? cap : 12);
    const el = document.getElementById('guard-slots-badge');
    if (el && el.textContent !== text) el.textContent = text;
    const tab = document.querySelector('.dock-tab.tab-guard');
    if (tab) tab.classList.toggle('has-fallen', hasFallen);
    g.guardLive = live;
  }

  const sq = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

  function inView(g, e) {
    const b = g.battleView;
    return !b || (e.x >= b.rawMinX + 20 && e.x <= b.rawMaxX - 20 &&
      e.y >= b.rawMinY + 60 && e.y <= b.rawMaxY - 10);
  }

  function choose(g, a) {
    let best = Infinity, target = null;
    for (const e of g.enemies) {
      if (e.hp <= 0 || e.spawnAnim < 0.35 || !inView(g, e) || (e.flying && a.k !== 1)) continue;
      let score = sq(a, e);
      if (a.k === 0) score += 0.42 * (e.x ** 2 + e.y ** 2);
      if (a.k === 1 && e.flying) score -= 2e6;
      if (a.k === 2 && (e.type === 'spec_catapult' || e.type === 'necro' || e.type === 'spec_banner')) score -= 2e6;
      if (a.k === 3) {
        if (e.type === 'boss' || e.isElite) score -= 5e6;
        else for (const near of g.enemies) if (!near.flying && sq(e, near) < 3364) score -= 12000;
      }
      if ((a.k === 1 || a.k === 2) && e === g.focusTarget) score -= 5e6;
      if (score < best) { best = score; target = e; }
    }
    if (a.target !== target) a.turn = 0;
    a.target = target;
    a.retargetCd = 0.20 + Math.random() * 0.08;
  }

  function damage(g, e, i, power, pierce = false) {
    const crit = Math.random() < Math.min(1, g.player.critChance + g.buff('crit'));
    g.damageEnemy(e, i, Math.round(power * (crit ? (g.player.critMult + g.buff('critical')) : 1)), crit, '#ffde87', pierce);
  }

  function attack(g, a, e) {
    const i = g.enemies.indexOf(e);
    if (i < 0) return;
    a.charged = a.charge; a.swing = a.d.recover; a.cd = a.period; B.Audio.playGuard(a.k);
    if (a.k === 1) {
      const b = g.newBullet();
      b.kind = 'ally_bolt'; b.source = 'guard'; b.target = e; b.damage = a.damage;
      B.AllyMotion.muzzle(a, b); b.radius = 4; b.life = 1.1;
      b.bulletColor = '#ffce55'; b.vx = b.vy = b.distTraveled = 0;
      return;
    }
    if (a.k === 3) {
      const cx = e.x, cy = e.y;
      g.addParticles(cx, cy - 9, '#ffdb68', 9, 118);
      g.waveFx(cx, cy, 6, 58, '#ffce53', 0.33, 0.33);
      for (let j = g.enemies.length - 1; j >= 0; j--) {
        const v = g.enemies[j];
        if (!v.flying && v.spawnAnim >= 0.35 && (v.x - cx) ** 2 + (v.y - cy) ** 2 <= 3364) damage(g, v, j, a.damage);
      }
      return;
    }
    let power = a.damage;
    if (a.k === 0 && e.type !== 'boss' && !e.hitStop) e.hitStop = 0.13;
    if (a.charge) {
      power *= 2.2 + 0.02 * a.m; a.chargeCd = 4.5; a.charge = false;
      if (e.type !== 'boss') {
        const f = 26 / Math.max(1, Math.hypot(e.x - a.x, e.y - a.y));
        e.x += (e.x - a.x) * f; e.y += (e.y - a.y) * f; e.hitStop = 0.18;
        if (e.type === 'spec_catapult') g._containCatapult(e);
      }
      g.waveFx(e.x, e.y, 4, 42, '#8adfff', 0.25, 0.25);
    }
    g.addParticles(e.x, g.getHitY(e), '#ffe697', 2 + a.rank, 90);
    damage(g, e, i, power);
  }

  function bolt(g, b, i, dt) {
    const e = b.target;
    if ((b.life -= dt) <= 0 || !e || e.hp <= 0) { g.freeBullet(i); return; }
    const dx = e.x - b.x, dy = g.getHitY(e) - b.y, dist = Math.hypot(dx, dy);
    if (dist <= dt * 590 + 6) {
      const j = g.enemies.indexOf(e);
      if (j >= 0) { g.addParticles(e.x, g.getHitY(e), '#ffdf78', 4, 80); damage(g, e, j, b.damage, true); }
      g.freeBullet(i); return;
    }
    b.vx = 590 * dx / dist; b.vy = 590 * dy / dist; b.x += b.vx * dt; b.y += b.vy * dt;
  }

  function update(g, dt) {
    if (!g.allies.length) return;
    for (let i = 0; i < g.allies.length; i++) {
      const a = g.allies[i]; a.blocks = 0;
      if (a.hp <= 0) continue;
      for (let j = 0; j < i; j++) {
        const b = g.allies[j];
        if (b.hp <= 0) continue;
        const dx = a.x - b.x || 0.01, dy = a.y - b.y;
        const r2 = dx * dx + dy * dy;
        if (r2 >= 38 * 38) continue;
        const f = (38 / Math.sqrt(r2) - 1) * Math.min(0.5, dt * 6);
        a.x += dx * f; a.y += dy * f; b.x -= dx * f; b.y -= dy * f;
      }
    }
    enforceBounds(g);
    for (const e of g.enemies) {
      if (e.atkTargetKind === 'ally' && e.atkTargetRing && e.atkTargetRing.hp > 0) {
        e.atkTargetRing.blocks++;
      }
    }
    for (const a of g.allies) {
      if (a.hp <= 0) continue;
      a.aura = 0;
      for (const p of g.allies) if (p.k === 3 && p.hp > 0 && p !== a && sq(a, p) <= 15625) a.aura = 0.03 + 0.001 * p.m;
      a.hp = Math.min(a.maxHp, a.hp + dt * a.maxHp * (a.aura + (g.enemies.length ? 0 : 0.05)));
      a.clock += dt; a.cd -= dt; a.chargeCd -= dt; a.hit -= dt; a.swing -= dt; a.retargetCd -= dt;
      if ((a.target && !inView(g, a.target)) || a.target?.hp <= 0 || (a.target?.type === 'spec_goblin' && !g.enemies.includes(a.target))) a.target = null;
      if (!a.wind && a.retargetCd <= 0) choose(g, a);
      const e = a.target;
      const hx = Math.max(260, a.rx + 16), hy = Math.max(205, a.ry + 16);
      const dx = (e ? e.x : a.homeX * hx / 260) - a.x, dy = (e ? e.y : a.cy + a.homeY * hy / 205) - a.y;
      const dist = Math.hypot(dx, dy), range = e ? reach(a, e) : 3;
      if (!a.wind && a.swing <= 0 && Math.abs(dx) > 2) a.face = dx < 0 ? -1 : 1;
      a.moving = false;
      if (a.swing > a.d.recover - 0.095) continue;
      if (a.wind) {
        a.wind = Math.max(0, a.wind - dt);
        if (!a.wind && e && dist < range + 22) attack(g, a, e);
        continue;
      }
      if (!e) a.charge = false;
      if (e && a.k === 2 && dist > 100 && a.chargeCd <= 0) a.charge = true;
      const retreat = e && a.k === 1 && dist < 170 && a.x * a.x + a.y * a.y < 350 ** 2;
      if (dist > range || retreat) {
        const before = a.walkPhase;
        move(g, a, retreat ? -dx : dx, retreat ? -dy : dy, a.speed * dt * (a.charge ? 1.85 : 1));
        if (a.k === 2 && Math.floor(before / 5) !== Math.floor(a.walkPhase / 5)) g.addParticles(a.x - 26 * a.face, a.y, '#dab984', 2, 42);
      }
      if (e && dist <= range && a.cd <= 0) {
        if (Math.abs(dx) > 2) a.face = dx < 0 ? -1 : 1;
        a.wind = a.d.windup;
      }
    }
  }

  function reach(a, e) {
    return a.d.reach + (a.k === 1 ? 0 : Math.min(19, e.radius * 0.48));
  }

  function intercept(g, e, dt) {
    if (e.range || e.flying || e.type === 'necro' || e.type.startsWith('spec_') || e.mob?.range) return false;
    if (e.type === 'boss' && (e.guardTime || 0) > 1.8) return false;
    let best = Infinity, unit = null;
    for (const a of g.allies) {
      if (a.hp <= 0 || a.k === 1 || a.blocks >= (a.k === 3 ? 3 : 2)) continue;
      const dist = sq(a, e);
      if (dist < best && dist <= reach(a, e) ** 2) { best = dist; unit = a; }
    }
    if (!unit) return false;
    unit.blocks++;
    if (e.type === 'boss') e.guardTime = (e.guardTime || 0) + dt;
    if (e.attackCd <= 0) g._beginEnemyAttack(e, 'ally', unit, unit.x, unit.y - unit.d.size * 0.39);
    return true;
  }

  function strike(g, e, dmg) {
    const a = e.atkTargetRing;
    if (!a || a.hp <= 0 || sq(a, e) > (reach(a, e) + 32) ** 2) return true;
    return wound(g,a,dmg*(e.type==='boss' ? .7 : 1));
  }

  function bossWave(g,damage,primary){
    for(const a of g.allies){
      if(a.hp<=0 || a===primary)continue;
      wound(g,a,Math.min(damage*.12,a.maxHp*.03));
    }
  }

  function wound(g,a,dmg){
    a.hp = Math.max(0, a.hp - dmg * Math.max(0,1 - a.armor - (a.aura ? 0.15 : 0)));
    a.hit = 0.09;
    g.addParticles(a.x + (a.k === 0 ? 21 * a.face : 0), a.y - a.d.size * 0.36, '#c7eaff', 3, 95);
    if (!a.hp) {
      a.dead = true;
      a.respawnCd = 0;
      a.target = null;
      a.blocks = 0;
      g.addParticles(a.x, a.y - 22, '#93c5fd', 7, 110, 'smoke');
      g.addFloatText(a.x, a.y - 68, '−1 ' + B.I18N.t(a.d.id), '#fca5a5', false);
      badge(g);
      if (g.activeTab === 'guard') g.renderDock();
      g.saveActiveRun();
    }
    return true;
  }

  const draw = B.AllyMotion.draw;
  return { defs, cards, clear, reset, save, enforceBounds, healBetweenWaves, reviveAll, update, draw, bolt, intercept, strike, bossWave };
})();
