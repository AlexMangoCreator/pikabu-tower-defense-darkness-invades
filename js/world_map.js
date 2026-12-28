// BastiCore Interactive 25-World Map & Multi-Difficulty Checkpoints (v11.1)
window.BastiCore = window.BastiCore || {};

window.BastiCore.WorldMap = (() => {
  const MAP_W = 800;
  const MAP_H = 3600;
  const TOTAL_WORLDS = 25;
  /* V172_PORTRAITS_NO_CP */
  const CHECKPOINTS = Array.from({ length: TOTAL_WORLDS }, (_, i) => i + 1);

  const ACTS = [
    { num: 5, ch: 4, worlds: [21, 22, 23, 24, 25], ru: 'ГЛАВА V • ЗАТМЕНИЕ',   en: 'ACT V • ECLIPSE',   col: '#f995c0', bgTop: '#241736', bgBot: '#563954' },
    { num: 4, ch: 3, worlds: [16, 17, 18, 19, 20], ru: 'ГЛАВА IV • ГОРИЗОНТЫ', en: 'ACT IV • HORIZONS', col: '#ff966e', bgTop: '#2d4b5e', bgBot: '#8f5946' },
    { num: 3, ch: 2, worlds: [11, 12, 13, 14, 15], ru: 'ГЛАВА III • ДРЕВНИЕ',  en: 'ACT III • ANCIENTS',col: '#f2c15a', bgTop: '#3a4168', bgBot: '#7a7545' },
    { num: 2, ch: 1, worlds: [6, 7, 8, 9, 10],     ru: 'ГЛАВА II • СТИХИИ',    en: 'ACT II • ELEMENTS', col: '#63e3f2', bgTop: '#2b2847', bgBot: '#39686b' },
    { num: 1, ch: 0, worlds: [1, 2, 3, 4, 5],      ru: 'ГЛАВА I • ИСТОКИ',     en: 'ACT I • ORIGINS',   col: '#7ce374', bgTop: '#4a363c', bgBot: '#4c7d42' }
  ];

  // Плавная S-траектория, выровненная по 5 иллюстрациям глав (800x720 каждая)
  const NODE_POS = (() => {
    const arr = [];
    const xsEven = [255, 535, 265, 535, 285];
    const xsOdd  = [535, 265, 530, 270, 520];
    const ysInAct = [104, 234, 364, 496, 622];
    for (let i = 0; i < TOTAL_WORLDS; i++) {
      const wNum = i + 1;
      const ch = Math.floor(i / 5);
      const posInAct = i % 5;
      const actBottom = (5 - ch) * 720;
      let x = (ch % 2 === 0 ? xsEven : xsOdd)[posInAct];
      if (wNum === 25) x = 400;
      const y = actBottom - ysInAct[posInAct];
      arr.push({ wNum, x, y, cp: false, ch });
    }
    return arr;
  })();

  const ICO_FLAG = '<svg class="wm-svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3v18" stroke="#fff3c4" stroke-width="2.6" stroke-linecap="round"/><path d="M6.5 4.5h11.5l-2.6 4.2 2.6 4.3H6.5z" fill="#ffd954" stroke="#141820" stroke-width="1.8" stroke-linejoin="round"/></svg>';
  const ICO_LOCK = '<svg class="wm-svg-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="#e2e8f0" stroke="#141820" stroke-width="2"/><path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" fill="none" stroke="#e2e8f0" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const ICO_CHECK = '<svg class="wm-svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ICO_STAR = '<svg class="wm-svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.4 6 .8-4.4 4.2 1.1 5.9L12 16.7 6.7 19.5l1.1-5.9-4.4-4.2 6-.8z" fill="#1b1710" stroke="#fff7d6" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  const ICO_PLAY = '<svg class="wm-svg-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5.5l12 6.5-12 6.5z" fill="#ffffff" stroke="#141820" stroke-width="1.8" stroke-linejoin="round"/></svg>';

  let _returnScreen = 'screen-menu';
  let _selectedWorld = 1;
  let _viewDiff = 1;
  let _built = false;
  let _dragBound = false;
  let trip = null;
  const _artReady = {};
  const actSrc = num => `assets/map/map_act_${num}.webp?v=125`;
  const kingSrc = 'assets/icons/map_king.webp?v=3';
  const warm = new Map();

  // Retain only the current route, not every decoded chapter on mobile.
  function prepareJourney(target) {
    const from = target === 1 ? TOTAL_WORLDS : target - 1;
    const urls = new Set([kingSrc, actSrc(NODE_POS[from - 1].ch + 1), actSrc(NODE_POS[target - 1].ch + 1)]);
    for (const url of warm.keys()) if (!urls.has(url)) warm.delete(url);
    for (const url of urls) {
      if (warm.has(url)) continue;
      const image = new Image();
      image.fetchPriority = 'low';
      image.decoding = 'async';
      image.onerror = () => { if (warm.get(url) === image) warm.delete(url); };
      warm.set(url, image);
      image.src = url;
    }
  }

  async function readyImage(img) {
    img.loading = 'eager';
    img.fetchPriority = 'high';
    if (img.decode) {
      try { await img.decode(); } catch { return false; }
    } else if (!img.complete) {
      await new Promise(resolve => {
        img.addEventListener('load', resolve, {once:true});
        img.addEventListener('error', resolve, {once:true});
      });
    }
    return img.naturalWidth > 0;
  }

  async function prepareRoute(stage, body, a, b, king) {
    const view = body.clientHeight * MAP_H / stage.offsetHeight;
    const tops = [a,b].map(pos => Math.max(0, Math.min(MAP_H - view, pos.y - view * .55)));
    const images = [king];
    const band = MAP_H / ACTS.length;
    for (const img of stage.querySelectorAll('img.wm-act-art')) {
      const top = (ACTS.length - Number(img.dataset.actNum)) * band;
      if (tops.some(y => top <= y + view + 4 && top + band >= y - 4)) images.push(img);
    }
    for (const pos of [a,b]) {
      const img = stage.querySelector(`[data-wm-world="${pos.wNum}"] img[data-fallback]`);
      if (img) images.push(img);
    }
    let timer;
    try {
      return await Promise.race([
        Promise.all(images.map(readyImage)).then(results => results.every(Boolean)),
        new Promise(resolve => { timer = setTimeout(() => resolve(false), 4500); })
      ]);
    } finally { clearTimeout(timer); }
  }

  const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));

  function seeded(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function cubicPt(a, b, u) {
    const midY = (a.y + b.y) * 0.5;
    const mu = 1 - u;
    const x = mu * mu * mu * a.x + 3 * mu * mu * u * a.x + 3 * mu * u * u * b.x + u * u * u * b.x;
    const y = mu * mu * mu * a.y + 3 * mu * mu * u * midY + 3 * mu * u * u * midY + u * u * u * b.y;
    const dx = 6 * mu * u * (b.x - a.x);
    const dy = 3 * (mu * mu + u * u) * (midY - a.y);
    return { x, y, ang: Math.atan2(dy, dx) * 180 / Math.PI };
  }

  function segPath(a, b, ox, oy) {
    const midY = Math.round((a.y + b.y) * 0.5);
    return `M ${(a.x + ox).toFixed(1)} ${(a.y + oy).toFixed(1)} C ${(a.x + ox).toFixed(1)} ${(midY + oy).toFixed(1)}, ${(b.x + ox).toFixed(1)} ${(midY + oy).toFixed(1)}, ${(b.x + ox).toFixed(1)} ${(b.y + oy).toFixed(1)}`;
  }

  function getMaxDiff() {
    const g = window.BastiCore.Game;
    return g && typeof g.getMaxUnlockedDiff === 'function' ? g.getMaxUnlockedDiff() : 1;
  }

  function getUnlockedWorldsForView(diffTier) {
    const g = window.BastiCore.Game;
    if (g && typeof g.getUnlockedWorldForDiff === 'function') {
      return Math.max(1, g.getUnlockedWorldForDiff(diffTier));
    }
    return g && typeof g.getHighestUnlockedWorld === 'function' ? g.getHighestUnlockedWorld() : 1;
  }

  function getHighestCp(unlockedWorlds) {
    let best = 1;
    for (const cp of CHECKPOINTS) {
      if (cp <= unlockedWorlds) best = cp;
    }
    return best;
  }

  function getNextCp(wNum) {
    for (const cp of CHECKPOINTS) {
      if (cp > wNum) return cp;
    }
    return null;
  }

  function waveFor(wNum, diffTier) {
    const g = window.BastiCore.Game;
    if (g && typeof g.getWaveForWorldDiff === 'function') {
      return g.getWaveForWorldDiff(wNum, diffTier);
    }
    return ((Math.max(1, diffTier) - 1) * TOTAL_WORLDS + (Math.max(1, wNum) - 1)) * 10 + 1;
  }

  function buildActsStackHtml(prefix) {
    return ACTS.map(act => `
      <div class="wm-act-band wm-act-${act.num}">
        <svg class="wm-act-svg" viewBox="0 0 800 720" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="wmActG_${prefix}_${act.num}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="${act.bgTop}"/>
              <stop offset="100%" stop-color="${act.bgBot}"/>
            </linearGradient>
          </defs>
          <rect width="800" height="720" fill="url(#wmActG_${prefix}_${act.num})"/>
        </svg>
        <img class="wm-act-art${_artReady[act.num] ? ' is-loaded' : ''}" data-act-num="${act.num}" src="${actSrc(act.num)}" alt="" draggable="false" loading="${act.num <= 2 ? 'eager' : 'lazy'}"/>
      </div>`).join('');
  }

  // Естественная протёртая тропа с органическим выветриванием и камнями (60 FPS)
  function buildRoadOverlaySvg(unlockedWorlds, isPastDiff) {
    const highestCp = isPastDiff ? TOTAL_WORLDS : unlockedWorlds;

    const wearSpots = [];
    const underPaths = [];
    const mainPaths = [];
    const stones = [];

    for (let i = 0; i < NODE_POS.length - 1; i++) {
      const a = NODE_POS[i];
      const b = NODE_POS[i + 1];
      const nextW = i + 2;
      let state = 'locked';
      if (isPastDiff || nextW <= highestCp) state = 'secured';
      else if (nextW <= unlockedWorlds) state = 'unsecured';

      const pal = state === 'secured'
        ? {
            bed: '#4a3519', bedOp: 0.30,
            edge: '#8c6528', edgeOp: 0.42,
            core: '#ddb662', coreOp: 0.58,
            hi: '#f7e5ab', hiOp: 0.36,
            stoneA: '#e8cb82', stoneB: '#c29849', stoneRim: '#3d2a12', stoneOp: 0.70
          }
        : state === 'unsecured'
        ? {
            bed: '#332417', bedOp: 0.32,
            edge: '#6b4d2e', edgeOp: 0.42,
            core: '#a48054', coreOp: 0.52,
            hi: '#cfb084', hiOp: 0.28,
            stoneA: '#b89468', stoneB: '#8a6943', stoneRim: '#2e1f12', stoneOp: 0.62
          }
        : {
            bed: '#1a202c', bedOp: 0.32,
            edge: '#3d4759', edgeOp: 0.36,
            core: '#68748a', coreOp: 0.40,
            hi: '#93a0b5', hiOp: 0.20,
            stoneA: '#78849a', stoneB: '#525d70', stoneRim: '#1e2430', stoneOp: 0.48
          };

      const dBase = segPath(a, b, 0, 0);
      const jx = (seeded(i * 11 + 1) - 0.5) * 4.5;
      const jy = (seeded(i * 11 + 2) - 0.5) * 3.5;
      const dScuff = segPath(a, b, jx, jy);
      const dHi = segPath(a, b, -jx * 0.5, -1.5);

      underPaths.push(`<path d="${dBase}" fill="none" stroke="${pal.bed}" stroke-width="23" stroke-linecap="round" opacity="${pal.bedOp}"/>`);
      mainPaths.push(
        `<path d="${dScuff}" fill="none" stroke="${pal.edge}" stroke-width="17.5" stroke-linecap="round" opacity="${pal.edgeOp}"/>` +
        `<path d="${dBase}" fill="none" stroke="${pal.core}" stroke-width="12.5" stroke-linecap="round" opacity="${pal.coreOp}"/>` +
        `<path d="${dHi}" fill="none" stroke="${pal.hi}" stroke-width="5" stroke-linecap="round" opacity="${pal.hiOp}"/>`
      );

      const spotCount = state === 'locked' ? 4 : 3;
      for (let w = 0; w < spotCount; w++) {
        const u = 0.16 + (w + 0.35 + seeded(i * 31 + w * 7) * 0.45) * (0.68 / spotCount);
        const pt = cubicPt(a, b, Math.min(0.86, Math.max(0.14, u)));
        const side = (seeded(i * 19 + w * 5) - 0.5) * 14;
        const rx = 14 + seeded(i * 13 + w * 11) * 15;
        const ry = 8 + seeded(i * 17 + w * 3) * 9;
        const rot = pt.ang + (seeded(i * 7 + w) - 0.5) * 42;
        const gradId = (w % 2 === 0 && state !== 'secured') ? 'wmWearHard' : 'wmWearSoft';
        wearSpots.push(`<ellipse cx="${(pt.x + side).toFixed(1)}" cy="${pt.y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${(pt.x + side).toFixed(1)} ${pt.y.toFixed(1)})" fill="url(#${gradId})"/>`);
      }

      const stoneCount = 6;
      for (let s = 0; s < stoneCount; s++) {
        const rSkip = seeded(i * 41 + s * 13);
        if (state === 'locked' && rSkip < 0.26) continue;
        if (state === 'unsecured' && rSkip < 0.15) continue;
        const u = 0.14 + (s + 0.25 + seeded(i * 29 + s * 3) * 0.5) * (0.72 / stoneCount);
        const pt = cubicPt(a, b, Math.min(0.88, Math.max(0.12, u)));
        const off = (seeded(i * 23 + s * 9) - 0.5) * 11;
        const perpRad = (pt.ang + 90) * Math.PI / 180;
        const sx = pt.x + Math.cos(perpRad) * off;
        const sy = pt.y + Math.sin(perpRad) * off;
        const big = s % 2 === 0;
        const rx = big ? (4.5 + seeded(i * 5 + s) * 2.5) : (2.4 + seeded(i * 9 + s) * 1.6);
        const ry = big ? (2.9 + seeded(i * 6 + s) * 1.5) : (1.7 + seeded(i * 8 + s) * 1.1);
        const rot = pt.ang + (seeded(i * 3 + s * 11) - 0.5) * 35;
        const fill = (s % 3 === 0) ? pal.stoneA : pal.stoneB;
        const op = (pal.stoneOp * (0.70 + seeded(i * 15 + s) * 0.34)).toFixed(2);
        stones.push(`<ellipse cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)})" fill="${fill}" stroke="${pal.stoneRim}" stroke-width="1.1" opacity="${op}"/>`);
        if (big && state !== 'locked') {
          stones.push(`<ellipse cx="${(sx - 0.9).toFixed(1)}" cy="${(sy - 0.8).toFixed(1)}" rx="${(rx * 0.42).toFixed(1)}" ry="${(ry * 0.36).toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${sx.toFixed(1)} ${sy.toFixed(1)})" fill="${pal.hi}" opacity="0.42"/>`);
        }
      }
    }

    return `
    <svg class="wm-road-svg" viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <radialGradient id="wmWearSoft" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#4e4e4e"/>
          <stop offset="55%" stop-color="#a8a8a8"/>
          <stop offset="100%" stop-color="#ffffff"/>
        </radialGradient>
        <radialGradient id="wmWearHard" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#222222"/>
          <stop offset="50%" stop-color="#848484"/>
          <stop offset="100%" stop-color="#ffffff"/>
        </radialGradient>
        <mask id="wmRoadWearMask" maskUnits="userSpaceOnUse" x="0" y="0" width="${MAP_W}" height="${MAP_H}">
          <rect x="0" y="0" width="${MAP_W}" height="${MAP_H}" fill="#ffffff"/>
          ${wearSpots.join('')}
        </mask>
      </defs>
      <g mask="url(#wmRoadWearMask)">
        ${underPaths.join('')}
        ${mainPaths.join('')}
      </g>
      <g>
        ${stones.join('')}
      </g>
    </svg>`;
  }

  // Ленты глав стоят строго в начале каждой главы (Глава I под Миром 1, Глава II между 5 и 6 и т.д.)
  function buildActRibbonsHtml(unlockedWorlds, isPastDiff) {
    const l = window.BastiCore.I18N.lang === 'en' ? 'en' : 'ru';
    return ACTS.map(act => {
      const startW = act.ch * 5 + 1;
      const open = isPastDiff || startW <= unlockedWorlds;
      const topY = act.ch === 0 ? 3572 : (5 - act.ch) * 720;
      const topPct = (topY / MAP_H * 100).toFixed(3);
      return `<div class="wm-act-ribbon${open ? '' : ' is-dormant'}" style="top:${topPct}%;--act-col:${act.col};"><span>${esc(act[l])}</span></div>`;
    }).join('');
  }

  function buildNodesHtml(unlockedWorlds, isPastDiff) {
    const g = window.BastiCore.Game;
    const T = k => window.BastiCore.I18N.t(k);
    const arts = window.BastiCore.SDK?.data?.artifacts || {};
    const inRunHere = !!(g && g.isInActiveRun && g.isInActiveRun() && (g.difficultyTier || 1) === _viewDiff);
    const curRunWorld = trip ? trip.target : inRunHere ? ((g.worldIdx || 0) + 1) : 0;
    const highestCp = isPastDiff ? TOTAL_WORLDS : unlockedWorlds;
    const nextCp = null;

    return NODE_POS.map((pos, idx) => {
      const wNum = pos.wNum;
      const wMeta = g.WORLDS[idx];
      const isUnlocked = isPastDiff || wNum <= unlockedWorlds;
      const isCleared = isPastDiff || (wNum < unlockedWorlds);
      const isSecured = isPastDiff || (wNum <= highestCp);
      const isUnsecured = isUnlocked && !isSecured;
      const isCurrent = curRunWorld ? (wNum === curRunWorld) : false;
      const isStartCp = !curRunWorld && (wNum === highestCp);
      const isStumbled = !curRunWorld && isUnsecured && (wNum === unlockedWorlds);
      const isNextCp = !isUnlocked && (wNum === nextCp);
      const artRank = arts['art_w' + wNum] || 0;
      const spriteFallback = idx === 0 ? 'assets/sprites/enemy_boss.webp?v=132' : `assets/sprites/enemy_boss_w${wNum}.webp?v=132`;
      const worldName = esc(T(wMeta.nameKey));

      const cls = [
        'wm-node',
        pos.cp ? 'is-cp' : '',
        isUnlocked ? 'is-unlocked' : 'is-locked',
        isCleared ? 'is-cleared' : '',
        isSecured && isUnlocked ? 'is-secured' : '',
        isUnsecured ? 'is-unsecured' : '',
        isCurrent ? 'is-current' : '',
        isStartCp ? 'is-start-cp' : '',
        isStumbled ? 'is-stumbled' : '',
        isNextCp ? 'is-next-cp' : '',
        wNum === _selectedWorld ? 'is-selected' : '',
        wNum === 25 ? 'is-summit' : ''
      ].filter(Boolean).join(' ');

      const leftPct = (pos.x / MAP_W * 100).toFixed(2);
      const topPct = (pos.y / MAP_H * 100).toFixed(2);

      let stateBadge = '';
      if (!isUnlocked) {
        stateBadge = `<span class="wm-state-ico is-lock" aria-hidden="true">${ICO_LOCK}</span>`;
      } else if (isCurrent) {
        stateBadge = `<span class="wm-state-ico is-cur" aria-hidden="true">${ICO_STAR}</span>`;
      } else if (isStartCp) {
        stateBadge = `<span class="wm-state-ico is-start" aria-hidden="true">${ICO_PLAY}</span>`;
      } else if (isSecured && isCleared) {
        stateBadge = `<span class="wm-state-ico is-ok" aria-hidden="true">${ICO_CHECK}</span>`;
      } else if (isUnsecured && isCleared) {
        stateBadge = `<span class="wm-state-ico is-unsec-ok" aria-hidden="true">${ICO_CHECK}</span>`;
      } else if (isUnsecured) {
        stateBadge = `<span class="wm-state-ico is-unsec-front" aria-hidden="true">${ICO_STAR}</span>`;
      }

      return `
        <button type="button" class="${cls}" data-wm-world="${wNum}" style="left:${leftPct}%;top:${topPct}%;" aria-label="${esc(T('world_short') + ' ' + wNum + ' — ' + T(wMeta.nameKey))}">
          <span class="wm-node-glow" aria-hidden="true"></span>
          ${pos.cp ? `<span class="wm-cp-flag">${ICO_FLAG}<span>${esc(T('map_cp_short'))}</span></span>` : ''}
          <span class="wm-medal">
            <span class="wm-medal-rim">
              <img src="assets/icons/boss_portrait_w${wNum}.webp?v=134" data-fallback="${spriteFallback}" alt="" draggable="false" loading="${wNum <= 10 ? 'eager' : 'lazy'}"/>
              <span class="wm-medal-sheen" aria-hidden="true"></span>
            </span>
            <span class="wm-num">${wNum}</span>
            ${stateBadge}
            ${artRank > 0 ? `<span class="wm-art-pill">${esc(T('lvl_short'))} ${artRank}</span>` : ''}
          </span>
          <span class="wm-label">${worldName}</span>
        </button>`;
    }).join('');
  }

  function computeRevealStyle(unlockedWorlds, isPastDiff) {
    if (isPastDiff || unlockedWorlds >= TOTAL_WORLDS) {
      return { maskStyle: '', frontierTopPct: null, fullyAlive: true };
    }
    const curNode = NODE_POS[Math.max(0, Math.min(TOTAL_WORLDS - 1, unlockedWorlds - 1))];
    const distFromBottom = MAP_H - curNode.y;
    const solidPx = Math.min(MAP_H, distFromBottom + 56);
    const fadePx = Math.min(MAP_H, distFromBottom + 275);
    const solidPct = (solidPx / MAP_H * 100).toFixed(2);
    const fadePct = (fadePx / MAP_H * 100).toFixed(2);
    const grad = `linear-gradient(to top, #000 0%, #000 ${solidPct}%, transparent ${fadePct}%, transparent 100%)`;
    const frontierY = Math.max(24, curNode.y - 78);
    return {
      maskStyle: `-webkit-mask-image:${grad};mask-image:${grad};`,
      frontierTopPct: (frontierY / MAP_H * 100).toFixed(3),
      fullyAlive: false
    };
  }

  function renderInspector() {
    const g = window.BastiCore.Game;
    const T = k => window.BastiCore.I18N.t(k);
    const l = window.BastiCore.I18N.lang === 'en' ? 1 : 0;
    const foot = document.getElementById('wm-footer');
    if (!foot || !g) return;

    const maxDiff = getMaxDiff();
    const isPastDiff = _viewDiff < maxDiff;
    const unlockedWorlds = getUnlockedWorldsForView(_viewDiff);
    const diffPrefix = _viewDiff >= 2 ? `×${_viewDiff} • ` : '';

    const idx = Math.max(0, Math.min(TOTAL_WORLDS - 1, _selectedWorld - 1));
    const wNum = idx + 1;
    const wMeta = g.WORLDS[idx];
    const bMeta = g.WORLD_BOSSES[idx];
    const isUnlocked = isPastDiff || wNum <= unlockedWorlds;
    const isCleared = isPastDiff || (wNum < unlockedWorlds);
    const isCp = false;
    const isUnsecured = false;
    const artDef = window.BastiCore.RelicData?.artifacts?.[idx];
    const artRank = (window.BastiCore.SDK?.data?.artifacts?.['art_w' + wNum]) || 0;
    const waveStart = g.displayWave(waveFor(wNum, _viewDiff));
    const waveEnd = waveStart + 4;
    const actualCpWave = waveStart;
    const spriteFallback = idx === 0 ? 'assets/sprites/enemy_boss.webp?v=132' : `assets/sprites/enemy_boss_w${wNum}.webp?v=132`;

    let statusTxt = T('map_status_locked');
    let statusCls = 'is-locked';
    let noteHtml = '';
    let btnTxt = '';
    let btnDisabled = false;
    let targetCp = wNum;

    if (!isUnlocked) {
      statusTxt = T('map_status_locked');
      statusCls = 'is-locked';
      btnDisabled = true;
      btnTxt = T('map_locked_btn').replace('{w}', String(Math.max(1, wNum - 1)));
    } else if (!isPastDiff && wNum === unlockedWorlds) {
      statusTxt = T('map_status_current');
      statusCls = 'is-active-cp';
      targetCp = wNum;
      noteHtml = `<div class="wm-insp-note is-cleared-note">${esc(T('map_between_hint'))}</div>`;
      btnTxt = T('map_start_cp_btn')
        .replace('{diff}', diffPrefix)
        .replace('{w}', String(wNum))
        .replace('{wv}', String(waveStart));
    } else {
      statusTxt = T('map_status_cleared');
      statusCls = 'is-cleared';
      targetCp = wNum;
      noteHtml = `<div class="wm-insp-note is-cleared-note">${esc(T('map_cleared_hint'))}</div>`;
      btnTxt = T('map_start_cp_btn')
        .replace('{diff}', diffPrefix)
        .replace('{w}', String(wNum))
        .replace('{wv}', String(waveStart));
    }

    const artLine = artRank > 0 && artDef
      ? T('map_art_owned').replace('{name}', artDef.name[l]).replace('{lvl}', String(artRank))
      : T('map_art_none');

    foot.innerHTML = `
      <div class="wm-insp">
        <div class="wm-insp-ava ${isUnlocked ? (isUnsecured ? 'is-unsecured' : '') : 'is-locked'}">
          <img src="assets/icons/boss_portrait_w${wNum}.webp?v=134" data-fallback="${spriteFallback}" alt="" draggable="false"/>
        </div>
        <div class="wm-insp-body">
          <div class="wm-insp-top">
            <span class="wm-insp-world">${esc(diffPrefix + T('world_short') + ' ' + wNum)} • ${esc(T(wMeta.nameKey))}</span>
            ${isCp ? `<span class="wm-insp-cp">${ICO_FLAG}<span>${esc(T('map_cp_badge'))}</span></span>` : ''}
            <span class="wm-insp-status ${statusCls}">${esc(statusTxt)}</span>
          </div>
          <div class="wm-insp-meta">
            <span>${esc(T('map_waves_range').replace('{a}', String(waveStart)).replace('{b}', String(waveEnd)))}</span>
            <span>•</span>
            <span>${esc(T('map_boss_lbl'))} <b>${esc(T(bMeta.nameKey))}</b></span>
          </div>
          ${noteHtml}
          <div class="wm-insp-art ${artRank > 0 ? 'has-art' : ''}">${artRank > 0 ? '★ ' : ''}${esc(artLine)}</div>
        </div>
      </div>
      <div class="wm-foot-actions">
        <button type="button" id="btn-wm-launch" class="big-play-btn wm-launch-btn" ${btnDisabled ? 'disabled' : ''} data-cp="${targetCp}" data-diff="${_viewDiff}">
          ${btnDisabled ? ICO_LOCK : '<span class="wm-play-tri" aria-hidden="true">▶</span>'}
          <span class="wm-full">${esc(btnTxt)}</span>
          <span class="wm-short">${esc(btnDisabled ? btnTxt : T('wave') + ' ' + actualCpWave)}</span>
        </button>
        <button type="button" id="btn-wm-close" class="sec-game-btn wm-close-btn">${esc(T('meta_close'))}</button>
      </div>`;

    const img = foot.querySelector('.wm-insp-ava img');
    if (img) {
      img.onerror = function () {
        this.onerror = null;
        this.src = this.getAttribute('data-fallback');
      };
    }
    const launchBtn = document.getElementById('btn-wm-launch');
    if (launchBtn && !btnDisabled) {
      launchBtn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        close(true);
        g.startFromCheckpoint(targetCp, _viewDiff);
      });
    }
    const closeBtn = document.getElementById('btn-wm-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        close(false);
      });
    }
  }

  function render() {
    const g = window.BastiCore.Game;
    const T = k => window.BastiCore.I18N.t(k);
    const stage = document.getElementById('world-map-stage');
    const progEl = document.getElementById('wm-progress-pill');
    const diffBar = document.getElementById('wm-diff-bar');
    const chapRow = document.getElementById('wm-chapter-bar');
    if (!stage || !g) return;

    const maxDiff = getMaxDiff();
    if (!trip && (_viewDiff < 1 || _viewDiff > maxDiff)) _viewDiff = maxDiff;
    const isPastDiff = !trip && _viewDiff < maxDiff;
    const unlockedWorlds = trip ? trip.target : getUnlockedWorldsForView(_viewDiff);
    if (progEl) {
      const diffBadge = maxDiff >= 2 ? `<span class="wm-diff-pill-tag">×${_viewDiff}</span><span class="wm-dot">•</span>` : '';
      progEl.innerHTML = `${diffBadge}<span>${esc(T('map_progress_worlds').replace('{cur}', String(unlockedWorlds)))}</span>`;
    }

    if (diffBar && !trip) {
      if (maxDiff >= 2) {
        diffBar.classList.remove('hidden');
        const btns = [];
        for (let d = 1; d <= maxDiff; d++) {
          const done = d < maxDiff;
          const active = d === _viewDiff;
          const lbl = T('map_diff_btn').replace('{d}', String(d)) + (done ? ' ✓' : '');
          btns.push(`<button type="button" class="wm-diff-btn${active ? ' is-active' : ''}${done ? ' is-done' : ''}" data-wm-diff="${d}">${esc(lbl)}</button>`);
        }
        diffBar.innerHTML = btns.join('');
        diffBar.querySelectorAll('[data-wm-diff]').forEach(btn => {
          btn.addEventListener('click', () => {
            window.BastiCore.Audio.unlock();
            window.BastiCore.Audio.playClick();
            const d = Number(btn.getAttribute('data-wm-diff')) || 1;
            if (d === _viewDiff) return;
            _viewDiff = d;
            const uNext = getUnlockedWorldsForView(_viewDiff);
            _selectedWorld = (g.isInActiveRun && g.isInActiveRun() && (g.difficultyTier || 1) === _viewDiff)
              ? ((g.worldIdx || 0) + 1)
              : uNext;
            render();
            requestAnimationFrame(() => scrollToWorld(_selectedWorld, 'auto'));
          });
        });
      } else {
        diffBar.classList.add('hidden');
        diffBar.innerHTML = '';
      }
    }

    if (chapRow && !trip) {
      const selCh = Math.floor((_selectedWorld - 1) / 5);
      chapRow.innerHTML = [0, 1, 2, 3, 4].map(ch => {
        const startW = ch * 5 + 1;
        const open = isPastDiff || startW <= unlockedWorlds;
        const active = ch === selCh;
        return `<button type="button" class="wm-chap-btn ${open ? 'is-open' : 'is-locked'} ${active ? 'is-active' : ''}" data-wm-chap="${ch}"><span class="wm-full">${esc(T('map_chapter_' + (ch + 1)))}</span><span class="wm-short">${startW}–${startW+4}</span></button>`;
      }).join('');
      chapRow.querySelectorAll('[data-wm-chap]').forEach(btn => {
        btn.addEventListener('click', () => {
          window.BastiCore.Audio.unlock();
          window.BastiCore.Audio.playClick();
          const ch = Number(btn.getAttribute('data-wm-chap')) || 0;
          chapRow.querySelectorAll('.wm-chap-btn').forEach(b => b.classList.toggle('is-active', b === btn));
          scrollToWorld(ch * 5 + 3, 'smooth');
        });
      });
    }

    const reveal = computeRevealStyle(unlockedWorlds, isPastDiff);
    const frontierHtml = !reveal.fullyAlive && reveal.frontierTopPct
      ? `<div class="wm-frontier-glow" style="top:${reveal.frontierTopPct}%;"></div>`
      : '';

    stage.innerHTML = `
      <div class="wm-bg-layer wm-bg-dormant" aria-hidden="true">${buildActsStackHtml('dorm')}</div>
      <div class="wm-bg-layer wm-bg-alive" style="${reveal.maskStyle}" aria-hidden="true">${buildActsStackHtml('live')}</div>
      ${frontierHtml}
      ${buildRoadOverlaySvg(unlockedWorlds, isPastDiff)}
      <div class="wm-ribbons-layer" aria-hidden="true">${buildActRibbonsHtml(unlockedWorlds, isPastDiff)}</div>
      <div class="wm-nodes-layer">${buildNodesHtml(unlockedWorlds, isPastDiff)}</div>`;

    stage.querySelectorAll('img.wm-act-art').forEach(img => {
      img.addEventListener('load', () => {
        _artReady[Number(img.getAttribute('data-act-num'))] = true;
        img.classList.add('is-loaded');
      });
      img.addEventListener('error', () => {
        _artReady[Number(img.getAttribute('data-act-num'))] = false;
        img.remove();
      });
    });

    stage.querySelectorAll('img[data-fallback]').forEach(img => {
      img.onerror = function () {
        this.onerror = null;
        this.src = this.getAttribute('data-fallback');
      };
    });

    if (trip) return;
    stage.querySelectorAll('[data-wm-world]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (stage._wasDragged) return;
        window.BastiCore.Audio.unlock();
        window.BastiCore.Audio.playClick();
        _selectedWorld = Number(btn.getAttribute('data-wm-world')) || 1;
        stage.querySelectorAll('.wm-node.is-selected').forEach(n => n.classList.remove('is-selected'));
        btn.classList.add('is-selected');
        const selCh = Math.floor((_selectedWorld - 1) / 5);
        document.querySelectorAll('#wm-chapter-bar .wm-chap-btn').forEach(b => {
          b.classList.toggle('is-active', Number(b.getAttribute('data-wm-chap')) === selCh);
        });
        renderInspector();
      });
    });

    renderInspector();
  }

  function scrollToWorld(wNum, behavior = 'auto') {
    const body = document.getElementById('world-map-body');
    const stage = document.getElementById('world-map-stage');
    if (!body || !stage) return;
    const clampedW = Math.max(1, Math.min(TOTAL_WORLDS, Math.floor(Number(wNum) || 1)));
    const pos = NODE_POS[clampedW - 1];
    const stageH = stage.offsetHeight || body.scrollHeight;
    const viewH = body.clientHeight || 400;
    const nodeY = (pos.y / MAP_H) * stageH;
    const targetTop = Math.max(0, Math.min(Math.max(0, stageH - viewH), Math.round(nodeY - viewH * 0.54)));
    try {
      body.scrollTo({ top: targetTop, behavior });
    } catch (e) {
      body.scrollTop = targetTop;
    }
  }

  function bindMouseDrag() {
    if (_dragBound) return;
    _dragBound = true;
    const body = document.getElementById('world-map-body');
    const stage = document.getElementById('world-map-stage');
    if (!body || !stage) return;

    let dragging = false;
    let startY = 0;
    let startScroll = 0;

    body.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = true;
      stage._wasDragged = false;
      startY = e.clientY;
      startScroll = body.scrollTop;
      body.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', e => {
      if (!dragging) return;
      const dy = e.clientY - startY;
      if (Math.abs(dy) > 5) stage._wasDragged = true;
      if (stage._wasDragged) {
        body.scrollTop = startScroll - dy;
      }
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      body.classList.remove('is-dragging');
      if (stage._wasDragged) {
        setTimeout(() => { stage._wasDragged = false; }, 60);
      }
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  // The trip is a view of the current run. It never writes checkpoint progress.
  async function journey(target, tier, onContinue) {
    if (trip) return;
    const B = window.BastiCore;
    const overlay = document.getElementById('screen-world-map');
    const stage = document.getElementById('world-map-stage');
    const body = document.getElementById('world-map-body');
    const footer = document.getElementById('wm-footer');
    if (!overlay || !stage || !footer || !body) return onContinue();
    const en = B.I18N.lang === 'en';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = target === 1 ? TOTAL_WORLDS : target - 1;
    const a = NODE_POS[from - 1], b = NODE_POS[target - 1];
    const run = trip = {target};
    _viewDiff = tier;
    _selectedWorld = target;
    body.classList.add('wm-loading');
    body.setAttribute('aria-busy', 'true');
    body.dataset.loading = en ? 'Loading map…' : 'Загрузка карты…';
    overlay.classList.add('wm-journey');
    overlay.classList.remove('hidden');
    const heading = document.createElement('div');
    heading.className = 'wm-victory';
    heading.textContent = (en ? 'VICTORY!' : 'ПОБЕДА!') + '  ·  ' +
      (target === 1 ? (en ? 'New journey' : 'Новый поход') : B.I18N.t('world_short') + ' ' + from) +
      (tier > 1 ? (en ? '  ·  Difficulty ×' : '  ·  Сложность ×') + tier : '');
    body.before(heading);
    footer.innerHTML = '<button type="button" class="big-play-btn wm-launch-btn" id="wm-continue">' +
      ICO_PLAY + (en ? 'BATTLE!' : 'В БОЙ!') + '</button>';
    const go = footer.firstElementChild;
    go.disabled = true;
    stage.inert = true;
    render();
    bindMouseDrag();
    B.Panels?.fit();
    const dest = stage.querySelector('.wm-node.is-current');
    const alive = stage.querySelector('.wm-bg-alive');
    const pawn = document.createElement('div');
    pawn.className = 'wm-pawn';
    pawn.setAttribute('aria-hidden', 'true');
    pawn.innerHTML = `<img src="${kingSrc}" width="156" height="230" alt="" draggable="false">`;
    stage.append(pawn);
    const place = (p, lift, side = 0) => {
      pawn.style.left = p.x / MAP_W * 100 + '%';
      pawn.style.top = p.y / MAP_H * 100 + '%';
      pawn.style.transform = 'translate(calc(-50% + ' + side + 'px),calc(-95% - ' + lift + 'px))';
    };
    const wrap = target === 1;
    const king = pawn.firstElementChild;
    const facing = !wrap && b.x < a.x ? -1 : 1;
    const old = stage.querySelector('[data-wm-world="' + from + '"]');
    const frontier = stage.querySelector('.wm-frontier-glow');
    const offset = () => (b.x > 400 || b.x === 400 && a.x < b.x ? -1 : 1) *
      (dest.querySelector('.wm-medal').offsetWidth / 2 + pawn.offsetWidth * .6);
    const finish = () => {
      alive.style.cssText = computeRevealStyle(target, false).maskStyle;
      dest.classList.remove('wm-waiting');
      place(b, 0, offset());
      if (reduced || !ready) pawn.remove();
      else {
        dest.classList.add('wm-arrived');
        pawn.classList.add('wm-fade');
        pawn.addEventListener('animationend', () => pawn.remove(), {once:true});
      }
      go.disabled = false;
      go.focus({preventScroll:true});
    };
    go.onclick = () => {
      if (trip !== run || go.disabled) return;
      trip = null;
      overlay.classList.add('hidden');
      overlay.classList.remove('wm-journey');
      heading.remove();
      stage.inert = false;
      stage.replaceChildren();
      footer.replaceChildren();
      B.Audio.playClick();
      onContinue();
    };
    body.scrollTop = 0;
    const ready = await prepareRoute(stage, body, a, b, king);
    if (trip !== run) return;
    body.classList.remove('wm-loading');
    body.removeAttribute('aria-busy');
    if (reduced || !ready) {
      scrollToWorld(target);
      finish();
      return;
    }
    // At the end of a circuit, fade through the summit instead of crossing all 25 nodes.
    if (wrap) {
      alive.style.cssText = '';
      old.classList.replace('is-locked','is-cleared');
      old.querySelector('.wm-state-ico').innerHTML = ICO_CHECK;
      old.querySelector('.wm-state-ico').className = 'wm-state-ico is-ok';
    }
    dest.classList.add('wm-waiting');
    let follow = true;
    const stopFollow = () => { follow = false; };
    body.addEventListener('pointerdown', stopFollow);
    body.addEventListener('wheel', stopFollow);
    const start = performance.now();
    const clamp = v => Math.max(0, Math.min(1, v));
    const frame = now => {
      if (trip !== run) return;
      const t = clamp((now - start - 240) / 1450);
      const u = t*t*(3-2*t);
      const p = wrap ? (t < .5 ? a : b) : cubicPt(a,b,u);
      if (follow) body.scrollTop = p.y / MAP_H * stage.offsetHeight - body.clientHeight * .55;
      if (wrap) {
        stage.style.opacity = clamp((Math.abs(t - .5) - .035) * 5);
        if (t >= .5 && old.classList.contains('is-cleared')) {
          old.classList.replace('is-cleared','is-locked');
          old.querySelector('.wm-state-ico').innerHTML = ICO_LOCK;
          old.querySelector('.wm-state-ico').className = 'wm-state-ico is-lock';
        }
      }
      if (!wrap || t >= .5) {
        const y = wrap ? b.y + (1-u)*300 : p.y;
        const edge = (MAP_H - y + 56) / MAP_H * 100;
        const mask = 'linear-gradient(to top, black ' + edge + '%, transparent ' + (edge+6.1) + '%)';
        alive.style.webkitMaskImage = alive.style.maskImage = mask;
        if (frontier) frontier.style.top = (y-78)/MAP_H*100 + '%';
      }
      const endOffset = offset();
      const approach = wrap ? 1 : (p.x-a.x)/(b.x-a.x);
      const step = (t * 4) % 1;
      const hop = 4 * step * (1 - step);
      const direction = wrap && t >= .5 ? 1 : facing;
      king.style.transform = 'translateY(' + (-14 * hop) + 'px) scaleX(' + direction + ') rotate(' + (4 * hop) + 'deg)';
      place(p, 0, endOffset*approach);
      if (t < 1) return requestAnimationFrame(frame);
      body.removeEventListener('pointerdown', stopFollow);
      body.removeEventListener('wheel', stopFollow);
      stage.style.opacity = '';
      finish();
    };
    frame(start);
  }

  function open(returnScreen) {
    if (trip) return;
    const g = window.BastiCore.Game;
    const overlay = document.getElementById('screen-world-map');
    if (!overlay || !g) return;

    _returnScreen = returnScreen || 'screen-menu';
    const maxDiff = getMaxDiff();
    const inRun = !!(g.isInActiveRun && g.isInActiveRun());
    _viewDiff = inRun ? Math.max(1, Math.min(maxDiff, g.difficultyTier || 1)) : maxDiff;
    const unlockedWorlds = getUnlockedWorldsForView(_viewDiff);
    _selectedWorld = inRun ? ((g.worldIdx || 0) + 1) : unlockedWorlds;
    if (_selectedWorld < 1 || _selectedWorld > TOTAL_WORLDS) _selectedWorld = 1;

    ['screen-menu', 'screen-pause', 'screen-gameover', 'screen-meta', 'screen-records', 'screen-cards'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.classList.add('hidden');
    });
    overlay.classList.remove('hidden');
    render();
    bindMouseDrag();

    if (window.BastiCore.Panels && window.BastiCore.Panels.fit) window.BastiCore.Panels.fit();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => scrollToWorld(_selectedWorld, 'auto'));
    });

    if (!_built) {
      _built = true;
      window.addEventListener('resize', () => {
        if (trip || overlay.classList.contains('hidden')) return;
        requestAnimationFrame(() => {
          if (!trip && !overlay.classList.contains('hidden')) scrollToWorld(_selectedWorld);
        });
      });
      const xBtn = document.getElementById('btn-wm-x');
      if (xBtn) {
        xBtn.addEventListener('click', () => {
          window.BastiCore.Audio.unlock();
          window.BastiCore.Audio.playClick();
          close(false);
        });
      }
      overlay.addEventListener('click', e => {
        if (e.target === overlay) {
          window.BastiCore.Audio.unlock();
          window.BastiCore.Audio.playClick();
          close(false);
        }
      });
    }
  }

  function close(launched) {
    if (trip) return;
    const overlay = document.getElementById('screen-world-map');
    if (overlay) overlay.classList.add('hidden');
    if (launched) return;
    const ret = document.getElementById(_returnScreen);
    if (ret) {
      ret.classList.remove('hidden');
      if (window.BastiCore.Panels && window.BastiCore.Panels.fit) window.BastiCore.Panels.fit();
    }
  }

  return { CHECKPOINTS, NODE_POS, ACTS, open, close, render, scrollToWorld, prepareJourney, journey };
})();
