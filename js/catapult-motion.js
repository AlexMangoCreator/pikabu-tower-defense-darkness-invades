// 2.5D layered rig for the Siege Catapult (enemy_spec_catapult.webp, 256 x 256 art space).
// Ground anchor is (128, 230.4) matching svg_assets.js (w: 112, h: 112, anchorY: 0.90).
// The source WebP stays untouched for the Bestiary UI.
// Zero per-frame allocations, zero gradients/filters in draw(), zero dashed lines.
window.BastiCore = window.BastiCore || {};
window.BastiCore.CatapultMotion = (() => {
  const ART = 256;
  const ANCHOR_X = 128;
  const ANCHOR_Y = 230.4; // 256 * 0.90
  const WORLD_W = 112;
  const BASE_SCALE = WORLD_W / ART;

  // Pivot sits inside the torsion rope drum behind the front iron clamp.
  const PIVOT_X = 148;
  const PIVOT_Y = 122;
  // Center of the empty wooden/iron cup in rest orientation (before rotation).
  const CUP_X = 87;
  const CUP_Y = 74;

  // 2.5D perspective wheel discs (hub/spokes rotate inside the fixed metal rim so
  // the 3D thickness never wobbles or leaves transparent gaps).
  const FRONT_WHEELS = [
    { cx: 48,  cy: 197, rx: 14.2, ry: 21.2, tilt: -0.14, rim: '#9a6a32', wood: '#c9934d', spoke: '#6b421c', hub: '#9aa4b2' },
    { cx: 127, cy: 201, rx: 15.0, ry: 22.0, tilt: -0.13, rim: '#9a6a32', wood: '#cb964f', spoke: '#6b421c', hub: '#a4aebc' }
  ];
  const BACK_WHEELS = [
    { cx: 101, cy: 205, rx: 10.0, ry: 8.5,  tilt: -0.10, rim: '#5b3c1f', wood: '#7b552c', spoke: '#3e2712', hub: '#5e6672' },
    { cx: 197, cy: 197, rx: 13.8, ry: 17.6, tilt: -0.12, rim: '#5b3c1f', wood: '#875c2f', spoke: '#3e2712', hub: '#66707d' }
  ];

  // Silhouette mask of the front A-frame strut + torsion iron clamp + front bottom beam.
  // Drawn OVER the throwing arm so the arm swings physically inside the catapult frame.
  const FRONT_FRAME_MASK = 'M122 112L141 101L162 108L181 174L225 166L227 195L203 205L172 207L144 198L121 176L131 124Z';

  // Full upper mask that completely clears the baked-in flame, boulder, cup, and arm from backFrame.
  const ARM_REMOVE_MASK = 'M18 10L142 10L142 92L155 113L142 133L110 112L86 122L48 112L24 88Z';

  // Clean mask for cutting just the wooden beam + lower half of the original cup (no flame/boulder).
  const ARM_BEAM_MASK = 'M50 76L128 76L132 95L154 114L142 133L114 108L94 118L62 110L48 88Z';

  // Tight mask to clear the static flame + stone out of the cup top.
  const PAYLOAD_CLEAR_MASK = 'M18 10L142 10L142 84L114 82L84 86L56 80L24 74Z';

  const reduce = (typeof matchMedia === 'function')
    ? matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeInOutCubic = x => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const easeOutCubic = x => { x = clamp(x); return 1 - Math.pow(1 - x, 3); };

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function makeTintOverlay(srcCanvas, color) {
    const c = makeCanvas(srcCanvas.width, srcCanvas.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(srcCanvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function bakePayloadSprite() {
    // Pre-baked glowing lava boulder (used both inside the cup and in flight!).
    const S = 128;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    const cx = S / 2, cy = S / 2;

    // Soft outer fiery bloom (baked once — zero runtime gradient allocations!)
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 58);
    g.addColorStop(0, 'rgba(255, 244, 170, 0.92)');
    g.addColorStop(0.32, 'rgba(255, 138, 28, 0.62)');
    g.addColorStop(0.68, 'rgba(239, 68, 32, 0.24)');
    g.addColorStop(1, 'rgba(239, 68, 32, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 58, 0, Math.PI * 2);
    ctx.fill();

    // Jagged comic flame crown around boulder
    ctx.fillStyle = '#ff5a14';
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy + 4);
    ctx.quadraticCurveTo(cx - 34, cy - 18, cx - 18, cy - 30);
    ctx.quadraticCurveTo(cx - 10, cy - 18, cx - 4, cy - 38);
    ctx.quadraticCurveTo(cx + 8, cy - 22, cx + 16, cy - 31);
    ctx.quadraticCurveTo(cx + 30, cy - 14, cx + 26, cy + 8);
    ctx.quadraticCurveTo(cx + 12, cy + 28, cx, cy + 26);
    ctx.quadraticCurveTo(cx - 16, cy + 28, cx - 26, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner yellow flame tongue
    ctx.fillStyle = '#ffd942';
    ctx.beginPath();
    ctx.moveTo(cx - 17, cy + 2);
    ctx.quadraticCurveTo(cx - 20, cy - 14, cx - 8, cy - 24);
    ctx.quadraticCurveTo(cx + 2, cy - 14, cx + 8, cy - 22);
    ctx.quadraticCurveTo(cx + 20, cy - 10, cx + 17, cy + 6);
    ctx.quadraticCurveTo(cx, cy + 20, cx - 17, cy + 2);
    ctx.closePath();
    ctx.fill();

    // Dark heavy stone core with glowing magma cracks
    ctx.fillStyle = '#4c464a';
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 19, cy + 6);
    ctx.lineTo(cx - 14, cy - 10);
    ctx.lineTo(cx + 2, cy - 16);
    ctx.lineTo(cx + 17, cy - 8);
    ctx.lineTo(cx + 20, cy + 9);
    ctx.lineTo(cx + 8, cy + 20);
    ctx.lineTo(cx - 10, cy + 19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Stone facet highlight
    ctx.fillStyle = '#736a6e';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 8);
    ctx.lineTo(cx + 1, cy - 12);
    ctx.lineTo(cx + 11, cy - 5);
    ctx.lineTo(cx - 2, cy + 3);
    ctx.closePath();
    ctx.fill();

    // Molten veins
    ctx.strokeStyle = '#ff9c2e';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 14);
    ctx.lineTo(cx - 2, cy + 5);
    ctx.lineTo(cx + 10, cy + 9);
    ctx.moveTo(cx - 2, cy + 5);
    ctx.lineTo(cx + 3, cy - 4);
    ctx.stroke();

    ctx.strokeStyle = '#fff5ad';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 4, cy + 8);
    ctx.lineTo(cx - 1, cy + 3);
    ctx.lineTo(cx + 6, cy + 6);
    ctx.stroke();

    return c;
  }

  function bakeCupFlameSprite() {
    // Flame licking up inside the cup (replaces the static baked flame from source WebP).
    const S = 128;
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    const cx = S / 2, cy = S / 2 + 12;

    const g = ctx.createRadialGradient(cx, cy - 10, 6, cx, cy - 10, 56);
    g.addColorStop(0, 'rgba(255, 240, 140, 0.85)');
    g.addColorStop(0.45, 'rgba(255, 118, 22, 0.42)');
    g.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy - 10, 56, 0, Math.PI * 2);
    ctx.fill();

    // Bold comic flames pointing left-up (matches original sprite aesthetic!)
    ctx.fillStyle = '#ff6218';
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 3.8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy + 8);
    ctx.quadraticCurveTo(cx - 42, cy - 8, cx - 30, cy - 28);
    ctx.quadraticCurveTo(cx - 42, cy - 36, cx - 36, cy - 48);
    ctx.quadraticCurveTo(cx - 18, cy - 44, cx - 10, cy - 26);
    ctx.quadraticCurveTo(cx - 12, cy - 46, cx + 2, cy - 52);
    ctx.quadraticCurveTo(cx + 10, cy - 36, cx + 16, cy - 28);
    ctx.quadraticCurveTo(cx + 28, cy - 34, cx + 28, cy - 14);
    ctx.quadraticCurveTo(cx + 28, cy + 2, cx + 18, cy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffd93d';
    ctx.beginPath();
    ctx.moveTo(cx - 16, cy + 6);
    ctx.quadraticCurveTo(cx - 28, cy - 8, cx - 18, cy - 26);
    ctx.quadraticCurveTo(cx - 10, cy - 14, cx - 2, cy - 36);
    ctx.quadraticCurveTo(cx + 8, cy - 18, cx + 16, cy - 12);
    ctx.quadraticCurveTo(cx + 20, cy + 2, cx + 12, cy + 10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff9c4';
    ctx.beginPath();
    ctx.moveTo(cx - 8, cy + 6);
    ctx.quadraticCurveTo(cx - 12, cy - 6, cx - 2, cy - 18);
    ctx.quadraticCurveTo(cx + 6, cy - 6, cx + 8, cy + 6);
    ctx.closePath();
    ctx.fill();

    // Heavy stone boulder sitting inside the flame
    ctx.fillStyle = '#534c4e';
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy + 12);
    ctx.lineTo(cx - 22, cy - 2);
    ctx.lineTo(cx - 10, cy - 18);
    ctx.lineTo(cx + 8, cy - 16);
    ctx.lineTo(cx + 22, cy - 2);
    ctx.lineTo(cx + 16, cy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#7e767a';
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy - 13);
    ctx.lineTo(cx + 6, cy - 11);
    ctx.lineTo(cx + 14, cy - 2);
    ctx.lineTo(cx - 4, cy + 4);
    ctx.lineTo(cx - 14, cy - 2);
    ctx.closePath();
    ctx.fill();

    // Subtle ember glow at bottom crack
    ctx.strokeStyle = '#ff9824';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - 6, cy + 8);
    ctx.lineTo(cx + 2, cy + 2);
    ctx.lineTo(cx + 10, cy + 6);
    ctx.stroke();

    return c;
  }

  let cached = null;
  let cachedProjectile = null;
  let cachedCupFlame = null;

  function getProjectileCanvas() {
    if (!cachedProjectile) cachedProjectile = bakePayloadSprite();
    return cachedProjectile;
  }

  function bake(source) {
    // 1) backFrame: full chassis minus throwing arm and minus front A-frame strut.
    const backC = makeCanvas(ART, ART);
    const backCtx = backC.getContext('2d');
    backCtx.drawImage(source, 0, 0, ART, ART);

    const armRemove = new Path2D(ARM_REMOVE_MASK);
    const armMask = new Path2D(ARM_BEAM_MASK);
    const frontMask = new Path2D(FRONT_FRAME_MASK);

    // 2) arm: throwing beam + clean 3D EMPTY cup (static flame & boulder completely removed).
    const armC = makeCanvas(ART, ART);
    const armCtx = armC.getContext('2d');
    armCtx.save();
    armCtx.clip(armMask);
    armCtx.drawImage(source, 0, 0, ART, ART);
    armCtx.restore();

    // Remove the front iron clamp corner that overlaps the arm's lower right side
    armCtx.save();
    armCtx.globalCompositeOperation = 'destination-out';
    armCtx.fill(frontMask);
    armCtx.restore();

    // Cleanly remove the baked-in flame & boulder above the cup rim
    const clearPayload = new Path2D(PAYLOAD_CLEAR_MASK);
    armCtx.save();
    armCtx.globalCompositeOperation = 'destination-out';
    armCtx.fill(clearPayload);
    armCtx.restore();

    // Draw a crisp concave inner bowl behind the lower cup rim so empty cup reads solid in 3D!
    armCtx.save();
    armCtx.globalCompositeOperation = 'destination-over';
    armCtx.fillStyle = '#473b3a';
    armCtx.strokeStyle = '#141820';
    armCtx.lineWidth = 4;
    armCtx.beginPath();
    armCtx.ellipse(89, 77, 29, 13, -0.26, 0, Math.PI * 2);
    armCtx.fill();
    armCtx.stroke();
    armCtx.fillStyle = '#2d2526';
    armCtx.beginPath();
    armCtx.ellipse(89, 77, 22, 8.5, -0.26, 0, Math.PI * 2);
    armCtx.fill();
    armCtx.restore();

    // Extend the wooden beam cleanly into the torsion drum so rotation never reveals a gap!
    armCtx.save();
    armCtx.globalCompositeOperation = 'destination-over';
    armCtx.fillStyle = '#c88e42';
    armCtx.strokeStyle = '#141820';
    armCtx.lineWidth = 4;
    armCtx.beginPath();
    armCtx.moveTo(116, 94);
    armCtx.lineTo(156, 116);
    armCtx.lineTo(146, 134);
    armCtx.lineTo(106, 108);
    armCtx.closePath();
    armCtx.fill();
    armCtx.stroke();
    armCtx.restore();

    // 3) frontFrame: front A-frame strut + iron torsion clamp + front corner beam.
    const frontC = makeCanvas(ART, ART);
    const frontCtx = frontC.getContext('2d');
    frontCtx.save();
    frontCtx.clip(frontMask);
    frontCtx.drawImage(source, 0, 0, ART, ART);
    frontCtx.restore();

    // Remove detached arm, flame, and front A-frame from backFrame cleanly!
    backCtx.save();
    backCtx.globalCompositeOperation = 'destination-out';
    backCtx.fill(armRemove);
    backCtx.fill(frontMask);
    backCtx.restore();

    // Patch backFrame behind the removed arm/front-clamp strictly inside the frame silhouette
    // (torsion rope core + rear strut shadow) so no dark bulge protrudes past the bumper!
    backCtx.save();
    backCtx.globalCompositeOperation = 'destination-over';
    backCtx.fillStyle = '#6e4722';
    backCtx.strokeStyle = '#141820';
    backCtx.lineWidth = 4;
    backCtx.beginPath();
    backCtx.moveTo(130, 118);
    backCtx.lineTo(170, 102);
    backCtx.lineTo(182, 166);
    backCtx.lineTo(142, 174);
    backCtx.closePath();
    backCtx.fill();
    backCtx.stroke();
    backCtx.fillStyle = '#b9934c';
    backCtx.beginPath();
    backCtx.ellipse(152, 122, 16, 14, 0.22, 0, Math.PI * 2);
    backCtx.fill();
    backCtx.stroke();
    backCtx.restore();

    // Pre-bake hit flashes and frost overlays per layer (zero stationary ghost silhouettes!).
    const makeFX = c => ({
      hit: makeTintOverlay(c, '#ffffff'),
      freeze: makeTintOverlay(c, '#7dd3fc')
    });

    if (!cachedCupFlame) cachedCupFlame = bakeCupFlameSprite();

    return {
      source,
      back: backC,
      arm: armC,
      front: frontC,
      fxBack: makeFX(backC),
      fxArm: makeFX(armC),
      fxFront: makeFX(frontC)
    };
  }

  function drawWheelFace(ctx, w, angle, hitFlash, freezeAlpha) {
    ctx.save();
    ctx.translate(w.cx, w.cy);
    ctx.rotate(w.tilt);
    ctx.scale(w.rx, w.ry);

    // Clip cleanly inside the elliptical wooden disc face
    ctx.beginPath();
    ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
    ctx.clip();

    // Base wooden disc
    ctx.fillStyle = w.wood;
    ctx.fillRect(-1.1, -1.1, 2.2, 2.2);

    // Rotate 4 crisp spokes + plank seams strictly according to wheelAngle (ground-locked!)
    ctx.save();
    ctx.rotate(angle);

    ctx.strokeStyle = w.spoke;
    ctx.lineWidth = 0.22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.96, 0); ctx.lineTo(0.96, 0);
    ctx.moveTo(0, -0.96); ctx.lineTo(0, 0.96);
    ctx.stroke();

    // Subtle secondary diagonal wood grain
    ctx.strokeStyle = 'rgba(255, 232, 182, 0.28)';
    ctx.lineWidth = 0.11;
    ctx.beginPath();
    ctx.moveTo(-0.68, -0.68); ctx.lineTo(0.68, 0.68);
    ctx.stroke();

    // 4 rivets near the rim so rolling speed reads instantly even on phones!
    ctx.fillStyle = '#3b2412';
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI * 0.5 + 0.4;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0.11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Inner bevel shadow ring (fixed light from top-left!)
    ctx.strokeStyle = 'rgba(20, 24, 32, 0.48)';
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, 0.95, 0, Math.PI * 2);
    ctx.stroke();

    // Fixed metal hub cap + dark ink ring
    ctx.fillStyle = w.hub;
    ctx.strokeStyle = '#141820';
    ctx.lineWidth = 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, 0.30, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small hub highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(-0.08, -0.09, 0.11, 0, Math.PI * 2);
    ctx.fill();

    // Keep hit/freeze tint synchronized with the body
    if (freezeAlpha > 0) {
      ctx.fillStyle = `rgba(125, 211, 252, ${Math.min(0.65, freezeAlpha).toFixed(3)})`;
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    }
    if (hitFlash) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillRect(-1.1, -1.1, 2.2, 2.2);
    }

    ctx.restore();
  }

  function pose(e, cfg, out) {
    const amp = reduce.matches ? 0.35 : 1.0;
    const t = e.atkT || 0;
    const state = e.atkState || 'idle';
    const rolling = !!e.isRolling && e.freezeTimer <= 0 && !e.hitStop;

    let armAngle = -0.06;
    let ox = 0;
    let oy = 0;
    let rot = 0;
    let chargeAlpha = 0;

    if (state === 'idle') {
      // Heavy siege engine: NO cartoonish hop! Only tiny suspension rumble while rolling.
      if (rolling) {
        const rumble = Math.sin((e.wheelAngle || 0) * 2.1);
        oy = rumble * 1.15 * amp;
        rot = Math.cos((e.wheelAngle || 0) * 1.05) * 0.012 * amp;
      }
      // Show a faint ember warming up shortly before the next windup begins
      if (!rolling && e.attackCd <= 0.65) {
        chargeAlpha = 0.25 + 0.30 * clamp(1 - e.attackCd / 0.65);
      }
    } else if (state === 'windup') {
      const u = easeInOutCubic(t / Math.max(0.05, cfg.windup));
      armAngle = -0.06 - 0.56 * u;         // Pull firmly back (anticipation!)
      ox = -2.2 * u * amp;                 // Chassis braces backward slightly
      oy = 1.4 * u * amp;                  // Settles slightly heavier on axles
      rot = -0.028 * u * amp;
      chargeAlpha = 0.45 + 0.55 * clamp(u * 1.25);
    } else if (state === 'strike') {
      const uRaw = (t - cfg.windup) / Math.max(0.05, cfg.strike);
      const u = clamp(uRaw);
      const snap = easeOutCubic(Math.min(1, u * 1.35));
      armAngle = -0.62 + 1.48 * snap;      // Fast whip forward to the crossbar stop!
      const recoil = Math.sin(clamp((t - cfg.hitT) / 0.16) * Math.PI);
      const ux = Math.cos(e.atkAngle || 0);
      const uy = Math.sin(e.atkAngle || 0);
      if (t >= cfg.hitT) {
        ox = -ux * 4.5 * recoil * amp;
        oy = -uy * 2.2 * recoil * amp - 1.0 * recoil * amp;
        rot = 0.042 * (1 - u) * amp;
      } else {
        ox = (2.0 * snap - 2.2) * amp;
        rot = (-0.028 + 0.068 * snap) * amp;
      }
      chargeAlpha = e.atkHitDone ? 0 : 1.0;
    } else {
      // recover: damped spring overshoot settle + smooth chassis return
      const u = clamp((t - (cfg.windup + cfg.strike)) / Math.max(0.05, cfg.recover));
      const settle = Math.exp(-u * 4.2) * Math.cos(u * Math.PI * 3.0) * 0.14;
      armAngle = (0.86 * (1 - easeInOutCubic(u))) + (-0.06 * easeInOutCubic(u)) + settle * amp;
      const push = (1 - easeOutCubic(Math.min(1, u * 1.6)));
      const ux = Math.cos(e.atkAngle || 0);
      const uy = Math.sin(e.atkAngle || 0);
      ox = -ux * 3.4 * push * amp;
      oy = -uy * 1.6 * push * amp;
      rot = 0.024 * push * amp;
      chargeAlpha = 0; // Cup is empty after firing!
    }

    out.ox = ox;
    out.oy = oy;
    out.sx = 1;
    out.sy = 1;
    out.rot = rot;
    out.armAngle = armAngle;
    out.chargeAlpha = e.atkHitDone ? 0 : chargeAlpha;
    out.shadowScale = 1.12;
    out.castGlow = 0;
    out.glintAlpha = 0;
    return out;
  }

  // Exact world-space center of the cup (transforms from art space -> arm pivot -> body -> flipX -> world).
  function point(e, p, flipX, dst) {
    const dx = CUP_X - PIVOT_X;
    const dy = CUP_Y - PIVOT_Y;
    const a = p.armAngle || 0;
    const ca = Math.cos(a), sa = Math.sin(a);
    const localX = (PIVOT_X + dx * ca - dy * sa) - ANCHOR_X;
    const localY = (PIVOT_Y + dx * sa + dy * ca) - ANCHOR_Y;

    const s = BASE_SCALE * (e.spawnAnim || 1);
    const br = (p.rot || 0) * flipX;
    const cr = Math.cos(br), sr = Math.sin(br);
    const rx = (localX * flipX) * s;
    const ry = localY * s;

    dst.x = e.x + (p.ox || 0) + rx * cr - ry * sr;
    dst.y = e.y + (p.oy || 0) + rx * sr + ry * cr;
    return dst;
  }

  function paintLayer(ctx, img, fx, hitFlash, freezeAlpha) {
    ctx.drawImage(img, 0, 0, ART, ART);
    if (freezeAlpha > 0 && fx.freeze) {
      ctx.save();
      ctx.globalAlpha *= Math.min(0.62, freezeAlpha);
      ctx.drawImage(fx.freeze, 0, 0, ART, ART);
      ctx.restore();
    }
    if (hitFlash && fx.hit) {
      ctx.save();
      ctx.globalAlpha *= 0.54;
      ctx.drawImage(fx.hit, 0, 0, ART, ART);
      ctx.restore();
    }
  }

  function draw(ctx, e, p, flipX, source, hitFlash, freezeAlpha) {
    if (!cached || cached.source !== source) cached = bake(source);
    const c = cached;
    const s = BASE_SCALE * (e.spawnAnim || 1);
    const wAng = e.wheelAngle || 0;

    ctx.save();
    ctx.translate(e.x + (p.ox || 0), e.y + (p.oy || 0));
    if (p.rot) ctx.rotate(p.rot * flipX);
    ctx.scale(flipX * s, s);
    ctx.translate(-ANCHOR_X, -ANCHOR_Y);

    // 1. Back frame + chassis + far wheels
    paintLayer(ctx, c.back, c.fxBack, hitFlash, freezeAlpha);
    for (let i = 0; i < BACK_WHEELS.length; i++) {
      drawWheelFace(ctx, BACK_WHEELS[i], wAng, hitFlash, freezeAlpha);
    }

    // 2. Throwing arm + dynamic fiery boulder seated cleanly inside the cup!
    ctx.save();
    ctx.translate(PIVOT_X, PIVOT_Y);
    ctx.rotate(p.armAngle || 0);
    ctx.translate(-PIVOT_X, -PIVOT_Y);

    paintLayer(ctx, c.arm, c.fxArm, hitFlash, freezeAlpha);

    if (p.chargeAlpha > 0.03 && cachedCupFlame) {
      const ca = clamp(p.chargeAlpha);
      const pulse = reduce.matches ? 1.0 : (0.95 + 0.07 * Math.sin(performance.now() * 0.015 + (e.wobble || 0)));
      const sz = (78 + 24 * ca) * pulse;
      ctx.save();
      ctx.translate(CUP_X, CUP_Y - 10);
      // Counter-rotate slightly so flames always lick upward into the sky!
      ctx.rotate(-(p.armAngle || 0) * 0.72);
      ctx.globalAlpha *= Math.min(1, 0.40 + 0.60 * ca);
      ctx.drawImage(cachedCupFlame, -sz * 0.5, -sz * 0.58, sz, sz);
      ctx.restore();
    }

    ctx.restore();

    // 3. Front A-frame strut + torsion clamp + front near wheels (always in front of arm!)
    paintLayer(ctx, c.front, c.fxFront, hitFlash, freezeAlpha);
    for (let i = 0; i < FRONT_WHEELS.length; i++) {
      drawWheelFace(ctx, FRONT_WHEELS[i], wAng, hitFlash, freezeAlpha);
    }

    ctx.restore();
  }

  return { bake, pose, draw, point, getProjectileCanvas, ART, ANCHOR_X, ANCHOR_Y, BASE_SCALE };
})();
