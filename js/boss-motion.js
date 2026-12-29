// BossMotion v150: Studio Art-Direction & Motion Design
// - Monumental rigid proportions for ALL 25 bosses (ZERO squash/stretch or diagonal shear!)
// - Heroic full-body windups with planted back-heel pivot (front leg lifts clearly off the ground!)
// - Full-map stratified Boss VFX (ZERO clumping!), Big-Medium-Small scale hierarchy, syncopated rhythm
// - 4-stage Ground-Eruption + Elastic Air-Hop & Bounce animation for all 25 unique boss impacts
// Coordinates are measured in a 200-unit square, soles at (100,180).
window.BastiCore.BossMotion = (() => {
  const size = 1.46 * 1.5;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  function ease(t){ t = clamp(t); return t * t * (3 - 2 * t); }
  function easeOutCubic(t){ t = clamp(t); return 1 - Math.pow(1 - t, 3); }
  function easeInExpo(t){ t = clamp(t); return t <= 0 ? 0 : Math.pow(t, 2.55); }
  function easeOutBack(t){
    t = clamp(t);
    const c1 = 1.56, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  function hash(n){
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  const rigs = {};
  // Wrist, tip, anticipation, contact, elbow travel, silhouette and backing.
  function joint(x, y, tx, ty, back, hit, reach, path, patch = '', color = '#252234'){
    return { x, y, tx, ty, back, hit, reach, path, patch, color };
  }
  function rig(id, moveMode, action, hand, off){
    rigs[id] = { moveMode, action, hand, off };
  }

  const march = 'heavyMarch', swift = 'swiftStride', hover = 'hoverGlide';
  rig('axe', march, 'chop', joint(139,94,153,41,-.96,1.84,17,
    'M128 25H169V82H147L151 100L144 105L137 135L134 135L130 128L131 122L133 103L130 100L132 87L137 84L138 64L136 57L129 58Z',
    'M130 88Q137 92 133 102L126 102Z M126 99Q137 117 141 142L130 138Z','#611e2b'));
  rig('khopesh', swift, 'cross', joint(143,96,146,17,-.90,1.76,17,
    'M142 12H168V86L155 117L146 129L130 127L136 106Q130 100 135 91L140 86L139 73L138 68L135 42Z',
    'M132 91L139 93L138 106L131 105Z','#a45a22'));
  rig('hammer', march, 'smash', joint(143,92,151,40,-1.14,1.88,17,
    'M129 24H178V61L154 63L153 83L155 87L154 103L145 104L143 119L139 131L137 131L133 124L133 116L136 101Q133 94 137 84L139 82L141 58L129 55L127 47Z',
    'M133 89L141 87L140 101L132 103Z M128 99Q137 111 143 138L132 134Z','#203655'));
  rig('staff', hover, 'curse', joint(145,91,150,39,-.28,.58,3,
    'M130 10H165V59L152 74L157 99L148 103L144 133L145 176L134 176L136 139L138 116L141 100L138 96L137 79L141 79L141 62L134 50Z',
    'M135 90L142 90L141 101L135 103Z M132 100L144 125L146 151L133 139Z','#455523'));
  rig('greatsword', march, 'cleave', joint(140,103,162,16,-1.00,1.78,18,
    'M148 12H171V100L152 106L147 114L141 115L137 129L134 129L131 120L134 112Q129 109 132 100L134 97L130 93L133 89L135 88Z',
    'M129 99L138 101L135 111L129 111Z M128 108L141 132L130 134Z','#541829'));
  rig('crystal', march, 'quake', joint(152,101,157,129,-1.34,.48,12,
    'M134 106Q152 83 170 101L178 139L146 145L139 128L132 123Z',
    'M131 102Q150 80 165 101L163 111L143 116Z','#42455b'),
    joint(50,101,58,130,-1.18,.42,11,
    'M31 104Q46 85 69 98L71 108L80 119L79 132L68 141L47 146L30 123Z',
    'M32 98Q50 78 68 103L70 108L51 111Z M66 110L78 111L92 128L82 140L64 142L57 125Z','#42455b'));
  rig('trident', hover, 'thrust', joint(143,97,149,16,1.14,1.46,23,
    'M129 12H166V58L150 83L154 99L148 108L140 184H129L136 111L138 104L134 101L134 89L139 87L140 63L131 59Z',
    'M132 94L140 93L139 106L133 108Z','#186d82'));
  rig('scythe', hover, 'reap', joint(140,89,72,37,-.84,1.94,17,
    'M68 10H168V46L152 47L146 78L151 83L149 98L143 110L133 179L125 177L134 106L135 96L132 89L132 81L135 78L139 40L136 40L130 34L100 31L83 37L67 45Z',
    'M131 84L141 84L144 137L136 130L132 145L124 117Z','#721426'));
  rig('radiance', hover, 'solar', joint(135,92,137,32,-.20,.46,3,
    'M119 10H164V105H134L133 181H127L129 105H122V104Q120 92 124 78Z',
    'M115 70Q132 76 130 112Q122 120 112 112Z','#e8d5af'));
  rig('voidBlade', swift, 'cleave', joint(140,101,158,15,-1.02,1.82,19,
    'M144 10H169V94L151 100L146 111L139 126L134 124L131 117L133 108Q129 104 133 95L127 91L128 81L134 81Z',
    'M128 96L138 96L137 108H130Z','#432560'));
  rig('sapSmash', march, 'amber', joint(148,99,151,45,-.32,.56,4,
    'M139 22H168V81L161 112L150 115L150 181H136L137.6 169L138 151L138 114L144 109L140 106L139 88L141 83L140 68L135 61L134 42Z',
    'M136 89L146 92L147 109L134 111Z','#744021'));
  rig('piston', march, 'smash', joint(144,86,147,32,-1.10,1.86,17,
    'M121 9H179V54L149 56V73L158 76V100H150L149 153L151 157V180H135.7V156L137 152L139 98Q131 96 134 76L139 74L139 51L128 49L121 44Z',
    'M129 81L137 79L140 96L129 99Z','#53424a'));
  rig('sporeCast', swift, 'throw', joint(145,92,149,28,-.44,.76,5,
    'M127 11H174V125L150 129L144 136L145 181H135L138 136L139 130L133 125L135 119L139 118L138 111L140 102Q134 95 136 81L142 79L133 63L135 55L141 49L140 41L131 37L126 33Z',
    'M131 87L141 85L140 102L130 104Z M133 114L141 123L144 147L135 142Z','#1c5547'));
  rig('boneBite', swift, 'bite', joint(132,61,163,70,-.56,.60,12,
    'M105 11H176V93H151L141 80L135 72L127 68L126 62L115 62L120 55L114 50L123 50L117 42L111 36Z',
    'M115 59Q132 38 138 60L135 74L119 72Z','#b68b65'));
  rig('crescent', hover, 'cross', joint(139,89,147,41,-.92,1.78,16,
    'M127 15H164V66L147 69L146 76L149 82L146 98L141 99L137 157L141 164L134 180L130 162L133 157L135 96Q130 91 132 81L136 79V69L130 60Z',
    'M128 84L135 83L136 95L127 95Z M133 116L139 129L137 147L131 149Z','#4a216b'));
  rig('guandao', swift, 'sweep', joint(138,108,136,16,-.96,1.84,17,
    'M131 10H164V100L147 106L145 115L140 118L141 181H131L131.5 166L133 138L134 114Q128 111 132 101L134 99L135 72L133 59Z',
    'M129 103L137 104L137 116L128 115Z M129 115L145 140L141 156L131 142Z','#631626'));
  rig('quake', march, 'smash', joint(152,95,156,33,-1.16,1.90,18,
    'M125 6H200V56L161 58L161 78L170 86L164 111L155 112L160 179H141L143 161L145 107Q139 100 141 85L142 79L144 55L127 55L125 45Z',
    'M135 86L146 84L149 105L141 109L133 103Z','#4a4952'));
  rig('prismTwin', hover, 'lightning', joint(143,97,161,36,-.64,1.06,5,
    'M152 32H169V83L156 93L150 94L146 108L139 121L131 117L137 103L134 96L138 88L136 82L142 79Z',
    'M129 81Q144 82 153 94L153 114L141 127L130 116Z','#beccbf'),
    joint(68,97,48,36,.64,-1.06,-5,
    'M43 32H52L66 74L69 81L74 82L71 89L74 98L79 118L71 121L66 106L59 102L58 94L52 84L58 81L46 58Z',
    'M49 85L70 72L77 98L67 125L49 135L52 102Z','#beccbf'));
  rig('tempestBolt', march, 'storm', joint(150,99,151,28,-.42,.68,5,
    'M127 11H175V67L157 86L163 96L158 111L154 114L155 179H148L143.6 164L145 161L145 111Q136 106 140 92L144 85L144 57L132 54Z',
    'M134 94L147 92L147 110L139 114Z','#182947'));
  rig('auroraNova', march, 'sweep', joint(142,95,142,24,-.98,1.84,17,
    'M120 45L136 11H167V79L151 93L148 104L145 179H133L135 140L138 102Q132 98 136 91L137 88L137 59L120 55Z',
    'M131 92L142 93L139 103L134 104Z','#b19a57'));
  rig('petalCut', swift, 'cross', joint(151,98,152,17,-.90,1.74,17,
    'M143 10H162V125H142L144 107Q139 101 143 91Z',
    'M139 95L147 94L147 105L139 106Z','#b82e46'));
  rig('jadeVenom', hover, 'venom', joint(155,89,155,37,-.28,.66,4,
    'M136 14H174V180H144L149 151L150 99Q144 95 147 80L150 78V60L137 44Z',
    'M143 86L151 85L151 98L144 99Z','#176743'));
  rig('bellCrash', march, 'smash', joint(156,86,156,33,-1.10,1.88,17,
    'M131 11H182V55L161 60L161 74L168 77V98L161 101L160 151L167 165L166 180H147.5V160L150 151L151 97L147 95L146 77L151 74L150 60L131 52Z',
    'M142 80L151 81L152 95L142 98Z','#502481'));
  rig('thornCleave', march, 'sweep', joint(142,96,145,19,-1.02,1.86,17,
    'M123 42L134 10H171V73L149 84L152 103L146 105L143 179H134L136 116L138 103L134 100L135 89L137 88L138 65L124 65Z',
    'M130 89L141 89L140 102L132 104Z','#5d1f24'));
  rig('sunfall', march, 'cleave', joint(149,99,149,18,-1.02,1.84,18,
    'M139 9H170V127H142V106Q138 96 142 91L140 86L134 83L132 80L139 78Z',
    'M136 95L144 95L145 106L137 108Z','#2c2747'));

  // V152_BOSS_LEGS_MOVES_METEOR: Per-boss color harmony, controlled opacity,
  // 2.5D depth sorting, ground-eruption, hop physics & full 2-leg walk cycle for all 25 bosses.
  const STYLE_FX = {
    axe:         { glow:'red',    ring:'#ff6b4a', col:'#ef4444', inCol:'#fef08a', spark:'#fb923c', arch:'slash',     depth:true,  dur:1.12, baseSz:82, hop:28, fxAlpha:.84, glowAlpha:.34 },
    khopesh:     { glow:'gold',   ring:'#facc15', col:'#eab308', inCol:'#fef9c3', spark:'#2dd4bf', arch:'sandSlash', depth:true,  dur:1.16, baseSz:82, hop:30, fxAlpha:.82, glowAlpha:.32 },
    hammer:      { glow:'blue',   ring:'#7dd3fc', col:'#38bdf8', inCol:'#f0f9ff', spark:'#bae6fd', arch:'iceSpire',  depth:true,  dur:1.42, baseSz:86, hop:12, fxAlpha:.84, glowAlpha:.32 },
    staff:       { glow:'green',  ring:'#86efac', col:'#4ade80', inCol:'#ecfccb', spark:'#a3e635', arch:'acid',      depth:true,  dur:1.28, baseSz:82, hop:22, fxAlpha:.62, glowAlpha:.22 },
    greatsword:  { glow:'red',    ring:'#fb923c', col:'#f97316', inCol:'#fef08a', spark:'#fde047', arch:'flame',     depth:true,  dur:1.38, baseSz:84, hop:16, fxAlpha:.76, glowAlpha:.28 },
    crystal:     { glow:'green',  ring:'#5eead4', col:'#10b981', inCol:'#d1fae5', spark:'#6ee7b7', arch:'crystal',   depth:true,  dur:1.44, baseSz:88, hop:12, fxAlpha:.82, glowAlpha:.30 },
    trident:     { glow:'blue',   ring:'#67e8f9', col:'#06b6d4', inCol:'#ecfeff', spark:'#e0f2fe', arch:'wave',      depth:true,  dur:1.26, baseSz:86, hop:24, fxAlpha:.80, glowAlpha:.30 },
    scythe:      { glow:'red',    ring:'#fb7185', col:'#e11d48', inCol:'#fde047', spark:'#fda4af', arch:'slash',     depth:true,  dur:1.12, baseSz:82, hop:28, fxAlpha:.82, glowAlpha:.32 },
    radiance:    { glow:'gold',   ring:'#fde047', col:'#f4b740', inCol:'#ffffed', spark:'#fef08a', arch:'solar',     depth:true,  dur:1.26, baseSz:86, hop:26, fxAlpha:.66, glowAlpha:.24 },
    voidBlade:   { glow:'purple', ring:'#c084fc', col:'#9333ea', inCol:'#f3e8ff', spark:'#d8b4fe', arch:'voidRift',  depth:true,  dur:1.30, baseSz:84, hop:24, fxAlpha:.78, glowAlpha:.28 },
    sapSmash:    { glow:'gold',   ring:'#fbbf24', col:'#f59e0b', inCol:'#fff4c2', spark:'#84cc16', arch:'amber',     depth:true,  dur:1.26, baseSz:84, hop:26, fxAlpha:.70, glowAlpha:.26 },
    piston:      { glow:'gold',   ring:'#fdba74', col:'#cbd5e1', inCol:'#ffe4c1', spark:'#fbbf24', arch:'steam',     depth:true,  dur:1.28, baseSz:84, hop:28, fxAlpha:.82, glowAlpha:.30 },
    sporeCast:   { glow:'purple', ring:'#5eead4', col:'#a855f7', inCol:'#e6fff9', spark:'#5eead4', arch:'mushroom',  depth:true,  dur:1.42, baseSz:84, hop:22, fxAlpha:.68, glowAlpha:.24 },
    boneBite:    { glow:'gold',   ring:'#fde68a', col:'#f59e0b', inCol:'#fffbeb', spark:'#fde047', arch:'claw',      depth:true,  dur:1.12, baseSz:82, hop:26, fxAlpha:.84, glowAlpha:.32 },
    crescent:    { glow:'blue',   ring:'#93c5fd', col:'#60a5fa', inCol:'#fef08a', spark:'#fde047', arch:'lunar',     depth:true,  dur:1.26, baseSz:82, hop:28, fxAlpha:.78, glowAlpha:.28 },
    guandao:     { glow:'green',  ring:'#6ee7b7', col:'#10b981', inCol:'#d1fae5', spark:'#a7f3d0', arch:'slash',     depth:true,  dur:1.14, baseSz:82, hop:28, fxAlpha:.80, glowAlpha:.28 },
    quake:       { glow:'blue',   ring:'#5eead4', col:'#38bdf8', inCol:'#e0f2fe', spark:'#94a3b8', arch:'fissure',   depth:false, dur:1.40, baseSz:100, hop:0, fxAlpha:.84, glowAlpha:.30 },
    prismTwin:   { glow:'purple', ring:'#67e8f9', col:'#22d3ee', inCol:'#f472b6', spark:'#f472b6', arch:'lightning', depth:true,  dur:1.14, baseSz:84, hop:14, fxAlpha:.68, glowAlpha:.26 },
    tempestBolt: { glow:'blue',   ring:'#7dd3fc', col:'#38bdf8', inCol:'#fff6d6', spark:'#bae6fd', arch:'storm',     depth:true,  dur:1.26, baseSz:84, hop:24, fxAlpha:.70, glowAlpha:.26 },
    auroraNova:  { glow:'gold',   ring:'#6ee7b7', col:'#34d399', inCol:'#fffbeb', spark:'#fde047', arch:'aurora',    depth:true,  dur:1.30, baseSz:86, hop:26, fxAlpha:.74, glowAlpha:.28 },
    petalCut:    { glow:'red',    ring:'#f9a8d4', col:'#f472b6', inCol:'#ffe4ef', spark:'#fbcfe8', arch:'sakura',    depth:true,  dur:1.30, baseSz:84, hop:28, fxAlpha:.78, glowAlpha:.28 },
    jadeVenom:   { glow:'green',  ring:'#6ee7b7', col:'#4ade80', inCol:'#d6fff0', spark:'#86efac', arch:'acid',      depth:true,  dur:1.28, baseSz:82, hop:22, fxAlpha:.62, glowAlpha:.22 },
    bellCrash:   { glow:'gold',   ring:'#fde047', col:'#ffc356', inCol:'#fffbeb', spark:'#fde047', arch:'bell',      depth:true,  dur:1.26, baseSz:86, hop:24, fxAlpha:.76, glowAlpha:.28 },
    thornCleave: { glow:'red',    ring:'#fb7185', col:'#dc2626', inCol:'#fde047', spark:'#fb7185', arch:'thorn',     depth:true,  dur:1.42, baseSz:86, hop:12, fxAlpha:.82, glowAlpha:.30 },
    sunfall:     { glow:'gold',   ring:'#fb923c', col:'#f97316', inCol:'#ffe189', spark:'#fde047', arch:'eclipse',   depth:true,  dur:1.38, baseSz:88, hop:26, fxAlpha:.74, glowAlpha:.28 }
  };

  // Staff casters that fire a clean glowing magic orb (not a giant green splat from the staff).
  const ORB_CASTERS = new Set(['staff', 'jadeVenom']);

  // Curated boss move rosters (Art-Direction verified):
  /* V173_BOSS_ANIM_BALANCE */
  const SHOULDER_STYLES = new Set([
    'axe', 'khopesh', 'hammer', 'greatsword', 'crystal', 'trident', 'scythe', 'voidBlade',
    'piston', 'boneBite', 'crescent', 'guandao', 'quake', 'auroraNova', 'petalCut', 'bellCrash', 'thornCleave', 'sunfall'
  ]);
  // V173: Все 18 ближних боссов чередуют удар оружием (с подъёмом ноги), таран плечом и удар с ноги!
  const KICK_STYLES = new Set([
    'axe', 'khopesh', 'hammer', 'greatsword', 'crystal', 'trident', 'scythe', 'voidBlade',
    'piston', 'boneBite', 'crescent', 'guandao', 'quake', 'auroraNova', 'petalCut', 'bellCrash', 'thornCleave', 'sunfall'
  ]);
  const THROW_STYLES = new Set([
    'axe', 'khopesh', 'hammer', 'greatsword', 'trident', 'scythe', 'voidBlade', 'piston',
    'crescent', 'guandao', 'quake', 'auroraNova', 'petalCut', 'bellCrash', 'thornCleave', 'sunfall'
  ]);
  const ROBED_LEG_STYLES = new Set([
    'staff', 'radiance', 'scythe', 'crescent', 'prismTwin', 'jadeVenom', 'sporeCast'
  ]);

  // Painted joints in 200x200 rig space. Each outline follows one shin and
  // foot, leaving the coat, belt, tail and weapon on their own layers.
  // [atlas cell, [pivot x, pivot y, guard width, foot outline], ...]
  const GAIT = {
    axe: [0,[85,140,21,'M73 140H96L90 152L90 183H60L70 159Z'],[119,139,19,'M109 139H127L124 151L128 159L145 168V181H104L109 157Z']],
    khopesh: [1,[80,144,21,'M65 144H92L90 185H56Z'],[125,140,19,'M114 140H138L147 181H105L110 149Z']],
    hammer: [2,[83,139,21,'M71 139H93L90 152L90 184H58L69 155Z'],[121,140,18,'M110 140H130L125 154L127 158L146 167V182H105L109 159Z']],
    staff: [3,[75,171,0,'M66 171L76 169L85 173L84 183H60Z'],[126,170,0,'M115 171L123 168L132 169L138 180H110Z']],
    greatsword: [4,[85,141,22,'M71 141H97L91 154L91 184H60L68 160L72 154Z'],[119,141,19,'M110 141H130L125 151L128 157L144 167V180H104L110 157Z']],
    crystal: [5,[78,142,24,'M50 142H97L99 182H43Z'],[134,141,19,'M104 141H149L159 182H104Z']],
    trident: [6],
    scythe: [7],
    radiance: [8,[76,170,0,'M68 168L83 171L87 182H65Z'],[115,170,0,'M107 170L121 168L129 180H105Z']],
    voidBlade: [9,[85,142,20,'M73 142H95L90 155L90 184H62L72 155Z'],[118,143,18,'M108 143H126L124 153L125 158L144 166V181H104L109 161Z']],
    sapSmash: [10,[83,146,21,'M70 146H93L91 156L94 184H54L65 156Z'],[122,143,21,'M110 143H136L138 166L139 183H99L107 158Z']],
    piston: [11,[78,138,24,'M56 138H92L90 184H52Z'],[120,137,19,'M98 137H132L137 182H94Z']],
    sporeCast: [12,[73,166,0,'M64 166L74 161L83 166L86 184H59Z'],[122,166,0,'M110 169L122 163L131 167L140 179H108Z']],
    boneBite: [13,[104,151,12,'M98 151H111L116 153L133 156L135 179H106L99 163Z'],[147,147,11,'M136 147H158L177 157V175H135Z']],
    crescent: [14,[83,138,18,'M72 138H94L90 155L88 163L91 183H61L68 160Z'],[116,140,16,'M107 140H124L119 154L121 160L133 172V181H101L107 160Z']],
    guandao: [15,[83,149,18,'M72 149H94L89 158L89 183H62L70 159Z'],[119,148,16,'M110 148H126L124 154L135 165V181H102L107 158Z']],
    quake: [16,[78,143,24,'M52 143H93L94 184H47Z'],[121,145,26,'M111 145H137L146 181H98L102 151L111 148Z']],
    prismTwin: [17,[88,137,15,'M79 137H95L90 152L87 163L89 183H62L74 154Z'],[126,137,14,'M120 137H131L128 151L127 158L146 167V181H113L118 154Z']],
    tempestBolt: [18,[85,149,18,'M74 149H96L96 184H63L70 165Z'],[126,150,17,'M116 150H138L144 167L149 181H106L113 158Z']],
    auroraNova: [19,[89,143,18,'M80 143H98L94 156L94 184H64L75 160Z'],[122,142,15,'M115 142H128L125 156L131 164L139 179H106L110 157Z']],
    petalCut: [20,[88,148,18,'M78 148H98L95 184H65L74 155Z'],[125,148,14,'M114 148H133L144 178H108Z']],
    jadeVenom: [21,[84,150,17,'M74 150H95L90 161L91 183H62L71 159Z'],[124,148,16,'M112 148H137L147 179H108Z']],
    bellCrash: [22,[84,140,21,'M70 140H95L94 184H58L68 156Z'],[126,139,20,'M110 139H137L149 181H104Z']],
    thornCleave: [23,[84,142,18,'M74 142H94L90 156L90 183H62L72 158Z'],[114,142,16,'M105 142H124L120 156L129 165L134 182H101L106 159Z']],
    sunfall: [24,[90,145,19,'M79 145H101L96 158L96 184H65L77 157Z'],[123,145,16,'M115 145H131L146 180H108L113 157Z']]
  };

  const MOVE_CFGS = {
    shoulder:    { windup: 0.44, strike: 0.22, recover: 0.34, cooldown: 0.28, hitT: 0.50 },
    kick:        { windup: 0.38, strike: 0.22, recover: 0.32, cooldown: 0.26, hitT: 0.45 },
    throwWeapon: { windup: 0.56, strike: 0.20, recover: 0.30, cooldown: 0.34, hitT: 0.62 }
  };

  function canShoulder(style){ return SHOULDER_STYLES.has(style); }
  function canKick(style){ return KICK_STYLES.has(style); }
  function canThrow(style){ return THROW_STYLES.has(style); }

  function getMoveCfg(style, move, baseCfg){
    if (move && MOVE_CFGS[move]) return MOVE_CFGS[move];
    return baseCfg;
  }

  function pickCloseMove(e, style){
    if (e.range) return 'weapon';
    const okSh = SHOULDER_STYLES.has(style);
    const okKk = KICK_STYLES.has(style);
    if (e.weaponInFlight) {
      if (okSh && okKk) {
        const pick = e.lastBossMove === 'shoulder' ? 'kick' : 'shoulder';
        e.lastBossMove = pick;
        return pick;
      }
      return okSh ? 'shoulder' : (okKk ? 'kick' : 'weapon');
    }
    if (!okSh && !okKk) return 'weapon';

    e._moveSeq = (e._moveSeq || 0) + 1;
    const prev = e.lastBossMove || '';
    if (e._moveSeq === 1) {
      e.lastBossMove = 'weapon';
      e._weaponStreak = 1;
      return 'weapon';
    }
    if ((e._weaponStreak || 0) >= 2) {
      const pick = (e._lastSpecial === 'shoulder') ? 'kick' : (e._lastSpecial === 'kick' ? 'shoulder' : (Math.random() < 0.5 ? 'shoulder' : 'kick'));
      e.lastBossMove = pick;
      e._lastSpecial = pick;
      e._weaponStreak = 0;
      return pick;
    }

    let wWeapon = 0.50;
    let wShoulder = okSh ? (prev === 'shoulder' ? 0.0 : 0.26) : 0;
    let wKick = okKk ? (prev === 'kick' ? 0.0 : 0.26) : 0;
    if (prev === 'shoulder') { wWeapon = 0.64; wKick = 0.36; }
    else if (prev === 'kick') { wWeapon = 0.64; wShoulder = 0.36; }
    const roll = Math.random() * (wWeapon + wShoulder + wKick);
    const pick = roll < wWeapon ? 'weapon' : (roll < wWeapon + wShoulder ? 'shoulder' : 'kick');
    e.lastBossMove = pick;
    if (pick === 'weapon') {
      e._weaponStreak = (e._weaponStreak || 0) + 1;
    } else {
      e._weaponStreak = 0;
      e._lastSpecial = pick;
    }
    return pick;
  }

  function syncFootPivot(p, floating){
    if (floating) { p.pivX = 100; return; }
    p.pivX = 100 + clamp(p.rot * 110, -22, 18);
  }

  // Компактные, естественные углы замаха (без отрыва руки от плеча и без артефактов!)
  function compactAngle(h, pull, hit, rev, amp, style){
    if (style === 'boneBite') {
      return amp * (-0.30 * pull + 0.38 * hit);
    }
    if (style === 'crystal') {
      return amp * (clamp(h.back, -0.70, 0.70) * 0.90 * pull + clamp(h.hit, -0.50, 0.50) * 0.90 * hit);
    }
    if (style === 'prismTwin') {
      return amp * (h.back * 0.66 * pull + h.hit * 0.62 * hit);
    }
    if (style === 'trident') {
      return amp * (0.42 * pull + 0.78 * hit);
    }
    const bLim = clamp(h.back * 0.48, -0.56, 0.56);
    const hLim = clamp(h.hit * 0.46, -0.52, 0.86);
    const rLim = bLim * 0.78;
    return amp * (bLim * pull + hLim * hit + rLim * (rev || 0));
  }

  const _legLBuf = { x: 0, y: 0, rot: 0 };
  const _legRBuf = { x: 0, y: 0, rot: 0 };
  function setLeg(dst, x, y, rot){
    dst.x = x; dst.y = y; dst.rot = rot;
    return dst;
  }

  function pose(e, cfg, p){
    const style = e.bossMeta.attackStyle;
    const r = rigs[style], action = r.action;
    const amp = reduce.matches ? .28 : 1;
    const w = e.wobble;
    const floating = r.moveMode === hover;
    const robed = ROBED_LEG_STYLES.has(style);
    const cast = !!e.range;
    const walking = e.atkState === 'idle' && e.attackCd <= 0 && !(e.freezeTimer > 0);
    const t = e.atkT;
    const floatY = floating ? -4.0 - 2.6 * Math.sin(.82 * w) : 0;

    p.sx = 1;
    p.sy = 1;
    p.pivX = 100;
    p.smear = 0; p.smearDir = 1; p.smearFrom = 0; p.smearTo = 0;
    p.thrustFx = 0; p.shX = 0; p.shY = 0;
    p.stride = 0; p.lift = 0;
    p.castGlow = 0;
    p.shoulderFx = 0;
    p.kick = 0; p.kickRot = 0; p.kickX = 0; p.kickY = 0; p.kickSmear = 0; p.kickFront = false;
    p.throwCharge = 0;
    p.walkBlend = 0;
    p.legL = setLeg(_legLBuf, 0, 0, 0);
    p.legR = setLeg(_legRBuf, 0, 0, 0);

    // 1. ЖИВАЯ ДВУНОГАЯ ХОДЬБА (аккуратный шаг ног + перенос веса + противоход оружия!)
    if (e.atkState === 'idle') {
      const isHeavy = r.moveMode === march;
      const isSwift = r.moveMode === swift;
      const isMage  = r.moveMode === hover;
      const rawBlend = e.walkBlend !== undefined ? clamp(e.walkBlend) : (walking ? 1 : 0);
      const wb = (e.freezeTimer > 0) ? 0 : rawBlend;

      const sinW = Math.sin(w);
      const cosW = Math.cos(w);
      const stepArc = Math.abs(sinW);
      const stompBounce = Math.pow(stepArc, isHeavy ? 0.72 : 0.84);

      p.pivX = isMage ? 100 : (100 + amp * sinW * (isHeavy ? 10 : (isSwift ? 9 : 5)) * wb);

      const bob = (isHeavy ? 3.8 : (isSwift ? 3.4 : 1.8)) * stompBounce * wb;
      const idleBreath = (1 - wb) * Math.sin(w * 1.4) * 1.1;
      const leanFwd = (isHeavy ? 0.024 : (isSwift ? 0.042 : 0.015)) * wb;
      const weightRoll = sinW * (isHeavy ? 0.042 : (isSwift ? 0.036 : 0.016)) * wb;
      const hoverFloat = isMage ? (-2.8 - 2.0 * Math.sin(w * 0.85)) : 0;

      p.walkBlend = wb;
      p.ox = amp * (cosW * (isHeavy ? 2.0 : (isSwift ? 1.8 : 1.0)) * wb);
      p.oy = amp * (hoverFloat - bob - idleBreath);
      p.rot = amp * (leanFwd + weightRoll);

      const stX = robed ? 3.4 : (isSwift ? 6.4 : 5.4);
      const stY = robed ? 3.6 : (isSwift ? 6.2 : 5.6);
      const stR = robed ? 0.08 : (isSwift ? 0.16 : 0.13);
      const lLift = Math.max(0, -cosW);
      const rLift = Math.max(0, cosW);
      setLeg(_legLBuf, amp * (-sinW * stX) * wb, amp * (-lLift * stY) * wb, amp * (sinW * stR) * wb);
      setLeg(_legRBuf, amp * ( sinW * stX) * wb, amp * (-rLift * stY) * wb, amp * (-sinW * stR) * wb);

      const armSwing = -cosW * wb;
      p.ax = amp * (armSwing * (isHeavy ? 3.0 : (isSwift ? 2.8 : 1.8)));
      p.ay = amp * (-bob * 0.45 - idleBreath * 0.40);
      p.angle = amp * (armSwing * (isHeavy ? 0.095 : (isSwift ? 0.085 : 0.055)) + (1 - wb) * Math.sin(w * 1.4) * 0.02);
      p.other = r.off ? -p.angle : 0;

      p.stride = amp * (-cosW) * wb;
      p.lift = amp * sinW * wb;
      p.load = 0; p.force = 0; p.reverse = 0;
      p.glintAlpha = 0;
      p.shadowScale = 1 + p.oy * .006;
      return p;
    }

    // 2. МАГИ / ДАЛЬНОБОЙНЫЕ БОССЫ (аккуратный замах посохом/клинками + подъём передней ноги!)
    if (cast) {
      const last = cfg.hit2T || cfg.hitT;
      const wind = easeOutCubic(t / Math.max(.06, cfg.windup - .055));
      const snap = easeInExpo((t - cfg.windup) / Math.max(.04, cfg.hitT - cfg.windup));
      const settle = ease((t - last - .032) / Math.max(.08, cfg.windup + cfg.strike + cfg.recover - last - .032));
      const pull = wind * (1 - snap);
      const hit = snap * (1 - settle);
      const tiltBack = floating ? .058 : .080;
      const tiltFwd = floating ? .056 : .076;
      p.ox = amp * (Math.cos(e.atkAngle) * (4.0 * hit - 4.0 * pull));
      p.oy = amp * (floatY - pull * 4.5 + hit * 1.5);
      p.rot = amp * (-pull * tiltBack + hit * tiltFwd);
      p.ax = amp * (Math.min(6, r.hand.reach) * hit - pull * 3.0);
      p.ay = amp * (2.5 * hit - pull * 6.5);
      p.shX = p.ax * .40; p.shY = p.ay * .40;
      p.load = pull; p.force = hit; p.reverse = 0;
      p.angle = compactAngle(r.hand, pull, hit, 0, amp, style);
      p.angle *= .35 + .65 * ease((Math.abs(e.atkHitX - e.x) - 50) / 78);
      p.other = r.off ? compactAngle(r.off, pull, hit, 0, amp, style) : 0;
      setLeg(_legLBuf, amp * (1.2 * pull), 0, amp * (-0.04 * pull));
      setLeg(_legRBuf, amp * (-2.0 * pull + 3.0 * hit), amp * (-(robed ? 6.5 : 9.0) * pull), amp * ((robed ? 0.14 : 0.20) * pull - 0.08 * hit));
      p.glintAlpha = pull;
      p.shadowScale = 1 + p.oy * .007;
      syncFootPivot(p, floating);
      return p;
    }

    // 3. БЛИЖНИЕ БОССЫ: ЧЕРЕДОВАНИЕ 3 УДАРОВ (ОРУЖИЕ С ПОДЪЁМОМ НОГИ + ПЛЕЧО + УДАР С НОГИ!)
    const totalEnd = cfg.windup + cfg.strike + cfg.recover;
    const hitT = cfg.hitT;
    const hit2T = cfg.hit2T || 0;
    const ux = Math.cos(e.atkAngle || 0);
    const uy = Math.sin(e.atkAngle || 0);

    // 3A. ТАРАН ПЛЕЧОМ (shoulder)
    if (e.bossMove === 'shoulder') {
      const wU = easeOutCubic(t / Math.max(.06, cfg.windup * .86));
      const sU = clamp((t - cfg.windup) / Math.max(.04, hitT - cfg.windup));
      const charge = easeInExpo(sU);
      const rec = ease((t - hitT - .04) / Math.max(.08, totalEnd - hitT - .04));
      const rebound = Math.sin(clamp((t - hitT) / .16) * Math.PI) * 5.0;
      const pull = wU * (1 - charge);
      const hit = charge * (1 - rec);

      p.ox = amp * (ux * (-12 * pull + 24 * hit - rebound));
      p.oy = amp * (floatY + uy * (-4 * pull + 8 * hit) - 3.0 * pull + 3.0 * hit);
      p.rot = amp * (-0.16 * pull + 0.19 * hit);
      p.ax = amp * (-6.5 * pull - 5.5 * hit);
      p.ay = amp * (3.0 * pull + 4.5 * hit);
      p.shX = amp * (-4 * pull + 5 * hit);
      p.shY = amp * (2 * pull + 3 * hit);
      p.angle = amp * (-0.34 * pull - 0.28 * hit);
      p.other = r.off ? amp * (-0.30 * pull - 0.25 * hit) : 0;
      setLeg(_legLBuf, amp * (-4.0 * hit), 0, amp * (0.14 * hit - 0.06 * pull));
      setLeg(_legRBuf, amp * (-2.0 * pull + 6.5 * hit), amp * (-7.5 * pull), amp * (0.18 * pull - 0.14 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = pull * .58;
      p.shoulderFx = (sU > .08 && t < hitT + .14) ? Math.sin(clamp((t - cfg.windup) / Math.max(.08, hitT - cfg.windup + .13)) * Math.PI) * amp : 0;
      p.shadowScale = 1 + p.oy * .007;
      syncFootPivot(p, floating);
      return p;
    }

    // 3B. УДАР С НОГИ (kick — для всех ближних боссов!)
    if (e.bossMove === 'kick') {
      const wU = easeOutCubic(t / Math.max(.06, cfg.windup * .84));
      const sU = clamp((t - cfg.windup) / Math.max(.04, hitT - cfg.windup));
      const snap = easeInExpo(sU);
      const rec = ease((t - hitT - .045) / Math.max(.08, totalEnd - hitT - .045));
      const pull = wU * (1 - snap);
      const hit = snap * (1 - rec);

      p.ox = amp * (ux * (-8 * pull + 14 * hit));
      p.oy = amp * (uy * (-2.5 * pull + 4 * hit) - 3.0 * pull - 2.0 * hit);
      p.rot = amp * (-0.13 * pull - 0.17 * hit);
      p.pivX = 76;
      p.ax = amp * (-5.5 * pull - 6.5 * hit);
      p.ay = amp * (-3.5 * pull - 4.5 * hit);
      p.shX = p.ax * .42; p.shY = p.ay * .42;
      p.angle = amp * (-0.30 * pull - 0.36 * hit);
      p.other = r.off ? amp * (-0.28 * pull - 0.32 * hit) : 0;

      const kLift = robed ? 0.80 : 1.0;
      setLeg(_legLBuf, amp * (-2.0 * pull - 3.0 * hit), 0, amp * (0.06 * pull + 0.10 * hit));
      setLeg(
        _legRBuf,
        amp * (-4.5 * pull + 16.0 * hit) * kLift,
        amp * (-10.5 * pull - 12.5 * hit) * kLift,
        amp * (0.34 * pull - 0.78 * hit) * kLift
      );
      p.kick = clamp(pull + hit);
      p.kickFront = hit > 0.24;
      p.kickSmear = (sU > .10 && t < hitT + .12) ? Math.sin(clamp((t - cfg.windup) / Math.max(.07, hitT - cfg.windup + .11)) * Math.PI) * amp : 0;

      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = 0;
      p.shadowScale = 1 + p.oy * .008;
      return p;
    }

    // 3C. ДАЛЬНИЙ БРОСОК ОРУЖИЯ (Мир 5+, только издалека!)
    if (e.bossMove === 'throwWeapon') {
      const wU = easeOutCubic(t / Math.max(.06, cfg.windup * .82));
      const tremor = (t >= cfg.windup * .76 && t < cfg.windup) ? Math.sin(t * 70) * 1.0 * amp : 0;
      const sU = clamp((t - cfg.windup) / Math.max(.04, hitT - cfg.windup));
      const snap = easeInExpo(sU);
      const rec = ease((t - hitT - .04) / Math.max(.08, totalEnd - hitT - .04));
      const pull = wU * (1 - snap);
      const hit = snap * (1 - rec);

      p.ox = amp * (ux * (-11 * pull + 14 * hit) + tremor);
      p.oy = amp * (floatY + uy * (-3 * pull + 4 * hit) - 5.0 * pull + 2.0 * hit);
      p.rot = amp * (-0.17 * pull + 0.18 * hit);
      p.ax = amp * (-7.0 * pull + 8.5 * hit);
      p.ay = amp * (-8.0 * pull + 3.0 * hit);
      p.shX = p.ax * .45; p.shY = p.ay * .45;
      p.angle = compactAngle(r.hand, pull * 1.10, hit * 1.02, 0, amp, style);
      p.other = r.off ? compactAngle(r.off, pull, hit, 0, amp, style) : 0;
      setLeg(_legLBuf, amp * (1.5 * pull - 2.0 * hit), 0, amp * (-0.05 * pull + 0.08 * hit));
      setLeg(_legRBuf, amp * (-2.5 * pull + 5.5 * hit), amp * (-11.0 * pull), amp * (0.24 * pull - 0.12 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = clamp(pull * 1.10);
      p.throwCharge = pull;
      p.shadowScale = 1 + p.oy * .008;
      syncFootPivot(p, floating);
      return p;
    }

    // 3D. КОСТЯНОЙ ДРАКОН (укус пастью с подъёмом передних лап)
    if (action === 'bite') {
      const wP = easeOutCubic(t / Math.max(.06, cfg.windup * .85));
      const strikeU = clamp((t - cfg.windup) / Math.max(.05, hitT - cfg.windup));
      const snap = easeInExpo(strikeU);
      const rec = ease((t - hitT - .03) / Math.max(.08, totalEnd - hitT - .03));
      const pull = wP * (1 - snap);
      const hit = snap * (1 - rec);
      p.ox = amp * (ux * (16 * hit - 9 * pull));
      p.oy = amp * (uy * (6 * hit - 3.5 * pull) - 5.5 * pull + 2.5 * hit);
      p.rot = amp * (-0.18 * pull + 0.19 * hit);
      p.ax = amp * (-4.0 * pull + 6.5 * hit);
      p.ay = amp * (-4.0 * pull + 4.0 * hit);
      p.angle = compactAngle(r.hand, pull, hit, 0, amp, style);
      setLeg(_legLBuf, amp * (1.5 * pull - 2.0 * hit), 0, amp * (-0.04 * pull));
      setLeg(_legRBuf, amp * (-2.0 * pull + 5.0 * hit), amp * (-10.5 * pull), amp * (0.22 * pull - 0.10 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = pull * .82;
      p.shadowScale = 1 + p.oy * .007;
      syncFootPivot(p, false);
      return p;
    }

    // 3E. КРИСТАЛЬНЫЙ ТИТАН (подъём обоих кулаков + замах ногой -> сокрушительный удар!)
    if (action === 'quake') {
      const riseU = easeOutCubic(t / Math.max(.08, cfg.windup * .78));
      const hangShake = (t > cfg.windup * .74 && t < cfg.windup) ? Math.sin(t * 72) * 1.2 * amp : 0;
      const slamU = clamp((t - cfg.windup) / Math.max(.05, hitT - cfg.windup));
      const slam = easeInExpo(slamU);
      const rec = ease((t - hitT - .045) / Math.max(.10, totalEnd - hitT - .045));
      const pull = riseU * (1 - slam);
      const hit = slam * (1 - rec);

      p.ox = amp * (ux * (12 * hit - 8 * pull) + hangShake);
      p.oy = amp * (-7.5 * pull + 4.5 * hit);
      p.rot = amp * (-0.15 * pull + 0.17 * hit);
      p.ax = amp * (-3.5 * pull + 6.0 * hit);
      p.ay = amp * (-9.5 * pull + 7.5 * hit);
      p.shX = p.ax * .45; p.shY = p.ay * .45;
      p.stride = amp * (-0.50 * pull + 0.42 * hit);
      p.lift = amp * (0.90 * pull);
      p.angle = compactAngle(r.hand, pull, hit, 0, amp, style);
      p.other = r.off ? compactAngle(r.off, pull, hit, 0, amp, style) : 0;
      setLeg(_legLBuf, amp * (1.5 * pull - 2.0 * hit), 0, amp * (-0.05 * pull + 0.06 * hit));
      setLeg(_legRBuf, amp * (-2.5 * pull + 5.5 * hit), amp * (-12.5 * pull), amp * (0.24 * pull - 0.12 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = pull * .90;
      p.shadowScale = 1 + p.oy * .008;
      syncFootPivot(p, false);
      return p;
    }

    // 3F. ТРЕЗУБЕЦ (выпад с замахом и подъёмом ноги -> хлёсткий укол!)
    if (action === 'thrust') {
      const windU = easeOutCubic(t / Math.max(.06, cfg.windup * .82));
      const stabU = clamp((t - cfg.windup) / Math.max(.04, hitT - cfg.windup));
      const stab = easeInExpo(stabU);
      const rec = ease((t - hitT - .04) / Math.max(.08, totalEnd - hitT - .04));
      const pull = windU * (1 - stab);
      const hit = stab * (1 - rec);

      p.ox = amp * (ux * (19 * hit - 11 * pull));
      p.oy = amp * (floatY + uy * (8 * hit - 4.5 * pull) - 2.5 * pull + 1.5 * hit);
      p.rot = amp * (-0.15 * pull + 0.17 * hit);
      p.ax = amp * (-7.0 * pull + 9.5 * hit);
      p.ay = amp * (2.5 * pull + 1.0 * hit);
      p.shX = p.ax * .45; p.shY = p.ay * .35;
      p.angle = compactAngle(r.hand, pull, hit, 0, amp, style);
      setLeg(_legLBuf, amp * (1.5 * pull - 3.0 * hit), 0, amp * (-0.04 * pull + 0.08 * hit));
      setLeg(_legRBuf, amp * (-2.5 * pull + 6.0 * hit), amp * (-10.0 * pull), amp * (0.22 * pull - 0.12 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.thrustFx = (stabU > .12 && t < hitT + .10) ? Math.sin(clamp((t - cfg.windup) / Math.max(.08, hitT - cfg.windup + .09)) * Math.PI) * amp : 0;
      p.glintAlpha = pull * .92;
      p.shadowScale = 1 + p.oy * .006;
      syncFootPivot(p, false);
      return p;
    }

    // 3G. ТЯЖЁЛЫЕ МОЛОТЫ / БУЛАВЫ (весомый компактный замах + подъём ноги -> мощный удар сверху!)
    if (action === 'smash') {
      const riseU = easeOutCubic(t / Math.max(.08, cfg.windup * .78));
      const tremor = (t >= cfg.windup * .75 && t < cfg.windup) ? Math.sin(t * 70) * 1.1 * amp : 0;
      const strikeU = clamp((t - cfg.windup) / Math.max(.05, hitT - cfg.windup));
      const snap = easeInExpo(strikeU);
      const overshoot = Math.sin(clamp((t - hitT) / .09) * Math.PI) * .08;
      const rec = ease((t - hitT - .055) / Math.max(.10, totalEnd - hitT - .055));
      const pull = riseU * (1 - snap);
      const hit = snap * (1 - rec);

      p.ox = amp * (ux * (14 * hit - 10 * pull) + tremor);
      p.oy = amp * (uy * (5.5 * hit - 3.5 * pull) - 5.0 * pull + 3.5 * hit);
      p.rot = amp * (-0.17 * pull + 0.18 * hit + overshoot * .22);
      p.ax = amp * (-6.5 * pull + 8.0 * hit);
      p.ay = amp * (-8.5 * pull + 7.5 * hit);
      p.shX = p.ax * .46; p.shY = p.ay * .46;
      p.angle = compactAngle(r.hand, pull, hit, 0, amp, style) + amp * overshoot * hit;
      setLeg(_legLBuf, amp * (1.8 * pull - 2.5 * hit), 0, amp * (-0.05 * pull + 0.08 * hit));
      setLeg(_legRBuf, amp * (-2.8 * pull + 6.0 * hit), amp * (-13.0 * pull), amp * (0.26 * pull - 0.12 * hit));
      p.load = pull; p.force = hit; p.reverse = 0;
      p.glintAlpha = clamp(pull * 1.12);
      p.shadowScale = 1 + p.oy * .008;
      syncFootPivot(p, false);

      if (strikeU > .12 && t < hitT + .11) {
        const smearU = clamp((t - cfg.windup) / Math.max(.08, hitT - cfg.windup + .10));
        const bA = clamp(r.hand.back * 0.48, -0.56, 0.56);
        const hA = clamp(r.hand.hit * 0.46, -0.52, 0.86);
        p.smear = Math.sin(smearU * Math.PI) * amp;
        p.smearDir = 1;
        p.smearFrom = amp * lerp(bA, hA, Math.max(0, strikeU - .56));
        p.smearTo = p.angle;
      }
      return p;
    }

    // 3H. КОМБО-КЛИНКИ И КОСЫ (khopesh, scythe, crescent, petalCut — замах с подъёмом ноги + 2 быстрых удара!)
    if (hit2T > 0) {
      const w1 = easeOutCubic(t / Math.max(.06, cfg.windup * .84));
      const s1U = clamp((t - cfg.windup) / Math.max(.04, hitT - cfg.windup));
      const s1 = easeInExpo(s1U);
      const midPause = hitT + .04;
      const s2Dur = Math.max(.06, hit2T - midPause);
      const s2U = clamp((t - midPause) / s2Dur);
      const s2 = easeInExpo(s2U);
      const rec = ease((t - hit2T - .04) / Math.max(.09, totalEnd - hit2T - .04));

      const pull1 = w1 * (1 - s1);
      const hit1 = s1 * (1 - s2) * (1 - rec);
      const hit2 = s2 * (1 - rec);
      const coilMid = Math.sin(clamp((t - hitT) / Math.max(.06, hit2T - hitT)) * Math.PI) * .35;

      p.ox = amp * (ux * (-10 * pull1 + 14 * hit1 + 16 * hit2));
      p.oy = amp * (floatY + uy * (-3.5 * pull1 + 5 * hit1 + 3.5 * hit2) - 4.0 * pull1 + 2.8 * hit1 - 4.0 * hit2);
      p.rot = amp * (-0.16 * pull1 + 0.17 * hit1 - 0.11 * hit2);

      p.ax = amp * (-6.0 * pull1 + 7.5 * hit1 + 7.0 * hit2);
      p.ay = amp * (-6.5 * pull1 + 6.0 * hit1 - 6.0 * hit2);
      p.shX = p.ax * .46; p.shY = p.ay * .46;

      p.angle = compactAngle(r.hand, pull1, hit1, hit2, amp, style);
      const legK = robed ? 0.78 : 1.0;
      setLeg(_legLBuf, amp * (1.5 * pull1 - 2.0 * hit1) * legK, 0, amp * (-0.05 * pull1 + 0.06 * hit1));
      setLeg(_legRBuf, amp * (-2.5 * pull1 + 5.5 * hit1 + 4.5 * hit2) * legK, amp * (-11.5 * pull1 - 4.5 * hit2) * legK, amp * (0.24 * pull1 - 0.12 * hit1 + 0.10 * hit2) * legK);
      p.load = pull1; p.force = Math.max(hit1, hit2); p.reverse = hit2;
      p.glintAlpha = clamp(pull1 * .92 + coilMid * .65);
      p.shadowScale = 1 + p.oy * .007;
      syncFootPivot(p, false);

      const bA = clamp(r.hand.back * 0.48, -0.56, 0.56);
      const hA = clamp(r.hand.hit * 0.46, -0.52, 0.86);
      const revA = bA * 0.78;
      if (s1U > .12 && t < hitT + .09) {
        p.smear = Math.sin(clamp((t - cfg.windup) / Math.max(.06, hitT - cfg.windup + .08)) * Math.PI) * amp;
        p.smearDir = 1;
        p.smearFrom = amp * lerp(bA, hA, Math.max(0, s1U - .60));
        p.smearTo = p.angle;
      } else if (s2U > .10 && t < hit2T + .10) {
        p.smear = Math.sin(clamp((t - midPause) / Math.max(.06, hit2T - midPause + .09)) * Math.PI) * amp;
        p.smearDir = -1;
        p.smearFrom = p.angle;
        p.smearTo = amp * lerp(hA, revA, Math.max(0, s2U - .55));
      }
      return p;
    }

    // 3I. ТОПОРЫ, СЕКИРЫ, ДВУРУЧНИКИ, АЛЕБАРДЫ (аккуратный мощный замах + подъём ноги -> рубящий удар!)
    const windU = easeOutCubic(t / Math.max(.06, cfg.windup * .82));
    const tremor = (t >= cfg.windup * .78 && t < cfg.windup) ? Math.sin(t * 68) * .8 * amp : 0;
    const strikeU = clamp((t - cfg.windup) / Math.max(.05, hitT - cfg.windup));
    const snap = easeInExpo(strikeU);
    const overshoot = Math.sin(clamp((t - hitT) / .09) * Math.PI) * .08;
    const rec = ease((t - hitT - .045) / Math.max(.09, totalEnd - hitT - .045));
    const pull = windU * (1 - snap);
    const hit = snap * (1 - rec);

    p.ox = amp * (ux * (14 * hit - 10 * pull) + tremor);
    p.oy = amp * (floatY + uy * (5 * hit - 3.5 * pull) - 4.5 * pull + 3.0 * hit);
    p.rot = amp * (-0.16 * pull + 0.18 * hit + overshoot * .20);
    p.ax = amp * (-6.5 * pull + 8.0 * hit);
    p.ay = amp * (-7.0 * pull + 5.5 * hit);
    p.shX = p.ax * .46; p.shY = p.ay * .46;
    p.angle = compactAngle(r.hand, pull, hit, 0, amp, style) + amp * overshoot * hit;
    p.other = r.off ? compactAngle(r.off, pull, hit, 0, amp, style) : 0;
    setLeg(_legLBuf, amp * (1.8 * pull - 2.5 * hit), 0, amp * (-0.05 * pull + 0.08 * hit));
    setLeg(_legRBuf, amp * (-2.8 * pull + 6.0 * hit), amp * (-12.0 * pull), amp * (0.25 * pull - 0.12 * hit));
    p.load = pull; p.force = hit; p.reverse = 0;
    p.glintAlpha = clamp(pull * 1.05);
    p.shadowScale = 1 + p.oy * .007;
    syncFootPivot(p, false);

    if (strikeU > .12 && t < hitT + .10) {
      const smearU = clamp((t - cfg.windup) / Math.max(.07, hitT - cfg.windup + .09));
      const bA = clamp(r.hand.back * 0.48, -0.56, 0.56);
      const hA = clamp(r.hand.hit * 0.46, -0.52, 0.86);
      p.smear = Math.sin(smearU * Math.PI) * amp;
      p.smearDir = 1;
      p.smearFrom = amp * lerp(bA, hA, Math.max(0, strikeU - .58));
      p.smearTo = p.angle;
    }
    return p;
  }

  function angle(h, p, amp){
    return amp * (clamp(h.back * 0.48, -0.56, 0.56) * p.load + clamp(h.hit * 0.46, -0.52, 0.86) * p.force + .18 * p.reverse);
  }

  function point(e, p, flip, dst){
    const h = rigs[e.bossMeta.attackStyle].hand;
    const dx = h.tx - h.x, dy = h.ty - h.y;
    const pivX = p.pivX || 100;
    const rx = (h.x + p.ax + dx * Math.cos(p.angle) - dy * Math.sin(p.angle)) - pivX;
    const ry = (h.y + p.ay + dx * Math.sin(p.angle) + dy * Math.cos(p.angle)) - 180;
    const lx = (pivX - 100) + rx * Math.cos(p.rot) - ry * Math.sin(p.rot);
    const ly = rx * Math.sin(p.rot) + ry * Math.cos(p.rot);
    dst.x = e.x + p.ox + flip * size * e.spawnAnim * lx;
    dst.y = e.y + p.oy + size * e.spawnAnim * ly;
    return dst;
  }

  // Keep the tip of the cape and the upper pauldron fixed to the torso.
  const trimPaths = {
    sporeCast: 'M144 137L148 137L151 164L145 162Z M128 38L135 43L136 48L133 51L127 44Z',
    crystal: 'M131 119L137 125L137 128H130Z',
    auroraNova: 'M130 133L136 145L137 178H129Z',
    staff: 'M132 168L136 170L136 178H132Z',
    thornCleave: 'M129 140H134.4V176H129Z'
  };

  // The asset registry owns the source sprites for the entire session.
  // Keep only recent animation layers, never evict a source sprite.
  const cache = new Map();
  function surface(sz){
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = sz;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    return c;
  }

  function cutWeaponLayer(bodyCtx, jointSpec, trimPathStr){
    const layerCtx = surface(400);
    const mask = new Path2D(jointSpec.path);
    const trim = trimPathStr ? new Path2D(trimPathStr) : null;

    layerCtx.save();
    layerCtx.clip(mask);
    layerCtx.drawImage(bodyCtx.canvas, 0, 0, 200, 200);
    layerCtx.restore();
    if (trim) {
      layerCtx.save();
      layerCtx.globalCompositeOperation = 'destination-out';
      layerCtx.fill(trim);
      layerCtx.restore();
    }

    const cutMask = surface(400);
    cutMask.fillStyle = '#000';
    cutMask.fill(mask);
    if (trim) {
      cutMask.globalCompositeOperation = 'destination-out';
      cutMask.fill(trim);
    }
    bodyCtx.save();
    bodyCtx.globalCompositeOperation = 'destination-out';
    bodyCtx.drawImage(cutMask.canvas, 0, 0, 200, 200);
    bodyCtx.restore();

    bodyCtx.save();
    bodyCtx.globalCompositeOperation = 'destination-over';
    bodyCtx.lineJoin = 'round';
    bodyCtx.lineWidth = 2.6;
    bodyCtx.strokeStyle = ink;
    bodyCtx.fillStyle = jointSpec.color || '#252234';
    if (jointSpec.patch) {
      const patch = new Path2D(jointSpec.patch);
      bodyCtx.fill(patch);
      bodyCtx.stroke(patch);
    }
    bodyCtx.beginPath();
    bodyCtx.arc(jointSpec.x - (jointSpec.x >= 100 ? 5 : -5), jointSpec.y, 6.2, 0, Math.PI * 2);
    bodyCtx.fill();
    bodyCtx.stroke();
    bodyCtx.restore();

    return layerCtx.canvas;
  }

  function prepare(source, style){
    if (cache.has(source)) return cache.get(source);
    if (cache.size >= 3) cache.delete(cache.keys().next().value);
    let parts;
    try {
      parts = assemble(source, style);
    } catch (error) {
      // Canvas allocation can fail under memory pressure. Keep the original art.
      console.warn('Boss layers unavailable', style, error);
      parts = { flat: true };
    }
    cache.set(source, parts);
    return parts;
  }

  function assemble(source, style){
    const r = rigs[style];
    const bodyCtx = surface(400);
    bodyCtx.drawImage(source, 0, 0, 200, 200);

    // Шаг 1: Сначала вырезаем оружие (посохи/топоры/молоты уходят на слой hand -> ноги их никогда не порежут!)
    const hand = r.hand ? cutWeaponLayer(bodyCtx, r.hand, trimPaths[style]) : null;
    // Keep the second prism sword painted on the wing so it cannot slip behind it.
    const off = r.off && style !== 'prismTwin' ? cutWeaponLayer(bodyCtx, r.off, '') : null;

    const [cell, left, right] = GAIT[style];
    function separateShin(spec) {
      if (!spec) return null;
      const [x,y,width,path] = spec;
      const mask = new Path2D(path);
      const layer = surface(400);
      layer.save();
      layer.clip(mask);
      layer.drawImage(bodyCtx.canvas,0,0,200,200);
      layer.restore();
      bodyCtx.save();
      bodyCtx.globalCompositeOperation = 'destination-out';
      bodyCtx.fill(mask);
      bodyCtx.restore();
      return {image:layer.canvas,x,y,width,cell};
    }
    const parts = {
      body: bodyCtx.canvas, hand, off,
      leftLeg: separateShin(left),
      rightLeg: separateShin(right),
      weaponCx: (r.hand.x + r.hand.tx) * 0.5,
      weaponCy: (r.hand.y + r.hand.ty) * 0.5
    };
    // Subpixel corners where a boot originally touched a staff. These
    // are transparent outside the articulated silhouettes.
    const edge = {
      radiance:[124,164], sapSmash:[135,166], piston:[133,164],
      guandao:[130,159], tempestBolt:[140,159], auroraNova:[131,163],
      bellCrash:[142,162], thornCleave:[127,161], crescent:[132,163],
      prismTwin:[121,158]
    }[style];
    if (edge) bodyCtx.clearRect(edge[0],edge[1],200-edge[0],200-edge[1]);
    return parts;
  }
  function paintHand(c, h, layer, ang, x, y){
    c.save(); c.translate(h.x + x, h.y + y); c.rotate(ang);
    c.drawImage(layer, -h.x, -h.y, 200, 200); c.restore();
  }

  function paintLeg(c, joint, leg, kick) {
    if (!joint) return;
    const {x,y,width,cell,image} = joint;
    // Keep the knee seated. Foot travel comes from the shin's rotation,
    // with a little foreshortening on the lifted half of the step.
    const angle = leg.rot - leg.x * (.010 + .006 * kick);
    const bend = Math.max(-1.05, Math.min(.95,angle));
    c.save();
    c.translate(x,y);
    // The top edge stays welded to the thigh through the whole stride.
    // The foot swings around the knee and lifts on its return stroke.
    const reach = width ? 1 : .48;
    const swing = bend * kick * (cell === 16 ? .7 : 1);
    c.rotate(swing);
    c.transform(1,0,-Math.sin(bend-swing)*reach,
      1+Math.min(0,leg.y)*.018*reach*(1-kick),0,0);
    c.drawImage(image,-x,-y,200,200);
    c.restore();
    const sheet = window.BastiCore.Assets.sprites.bossGreaves?.canvas;
    if (sheet && width) {
      c.save();
      c.translate(x,y);
      c.rotate(leg.rot*.45);
      c.drawImage(sheet,(cell%5)*72,Math.floor(cell/5)*72,72,72,
        -width*.57,-width*.54,width*1.14,width*1.08);
      c.restore();
    }
  }

  function drawArmBridge(c, shX, shY, wx, wy, col){
    const mx = (shX + wx) * .5;
    const my = (shY + wy) * .5 + 2.0;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath(); c.moveTo(shX, shY); c.quadraticCurveTo(mx, my, wx, wy);
    stroke(c, ink, 11.2);
    stroke(c, col, 7.6);
    c.restore();
  }

  function drawWeaponSmear(c, r, p, bm){
    const h = r.hand;
    const wx = h.x + p.ax, wy = h.y + p.ay;
    const dist = Math.hypot(h.tx - h.x, h.ty - h.y);

    if (p.thrustFx > .04) {
      const a = Math.atan2(h.ty - h.y, h.tx - h.x) + p.angle;
      const tipX = wx + Math.cos(a) * dist;
      const tipY = wy + Math.sin(a) * dist;
      c.save();
      c.translate(tipX, tipY);
      c.rotate(a);
      c.globalAlpha *= p.thrustFx * .84;
      c.fillStyle = bm.slashCol;
      c.beginPath();
      c.moveTo(28, 0);
      c.lineTo(-46, -14);
      c.lineTo(-27, 0);
      c.lineTo(-46, 14);
      c.closePath();
      c.fill();
      c.fillStyle = bm.slashIn;
      c.beginPath();
      c.moveTo(24, 0);
      c.lineTo(-28, -5.8);
      c.lineTo(-16, 0);
      c.lineTo(-28, 5.8);
      c.closePath();
      c.fill();
      c.restore();
      return;
    }

    if (!(p.smear > .04) || dist < 34) return;
    const baseA = Math.atan2(h.ty - h.y, h.tx - h.x);
    const a0 = baseA + p.smearFrom;
    const a1 = baseA + p.smearTo;
    const anticlock = a1 < a0;
    const span = Math.abs(a1 - a0);
    if (span < .10) return;
    const outerR = dist + 10;
    const thick = (r.action === 'smash' ? 28 : 22) * (.65 + .35 * p.smear);
    const innerR = Math.max(12, outerR - thick);

    c.save();
    c.translate(wx, wy);
    c.globalAlpha *= p.smear * .70;
    c.beginPath();
    c.arc(0, 0, outerR, a0, a1, anticlock);
    c.arc(0, 0, innerR, a1, a0, !anticlock);
    c.closePath();
    c.fillStyle = bm.slashCol;
    c.fill();
    c.lineWidth = 2.0;
    c.strokeStyle = ink;
    c.stroke();

    c.globalAlpha *= 1.25;
    c.beginPath();
    c.arc(0, 0, (outerR + innerR) * .54, lerp(a0, a1, .22), a1, anticlock);
    c.lineWidth = Math.max(3, thick * .28);
    c.lineCap = 'round';
    c.strokeStyle = bm.slashIn;
    c.stroke();
    c.restore();
  }

  function drawShoulderChargeFx(c, p, bm){
    if (!(p.shoulderFx > .04)) return;
    const a = p.shoulderFx;
    c.save();
    c.translate(128, 92);
    c.globalAlpha *= a * .82;
    c.fillStyle = bm.slashCol || '#fb923c';
    c.beginPath();
    c.moveTo(28, 0);
    c.quadraticCurveTo(8, -26, -24, -34);
    c.quadraticCurveTo(0, -14, 12, 0);
    c.quadraticCurveTo(0, 14, -24, 34);
    c.quadraticCurveTo(8, 26, 28, 0);
    c.closePath();
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 2.2;
    c.stroke();
    c.strokeStyle = bm.slashIn || '#fef08a';
    c.lineWidth = 3.2;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-4, -22); c.quadraticCurveTo(18, 0, -4, 22);
    c.stroke();
    c.lineWidth = 2.0;
    for (let i = -1; i <= 1; i++) {
      c.beginPath();
      c.moveTo(-18 - Math.abs(i) * 8, i * 16);
      c.lineTo(-42 - Math.abs(i) * 10, i * 16);
      c.stroke();
    }
    c.restore();
  }

  function drawKickSmearFx(c, p, bm){
    if (!(p.kickSmear > .04)) return;
    const a = p.kickSmear;
    c.save();
    c.translate(126, 152);
    c.globalAlpha *= a * .80;
    c.beginPath();
    c.arc(0, 0, 44, -0.56, 0.70, false);
    c.arc(0, 0, 24, 0.70, -0.56, true);
    c.closePath();
    c.fillStyle = bm.slashCol || '#fbbf24';
    c.fill();
    c.strokeStyle = ink;
    c.lineWidth = 2.0;
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 36, -0.44, 0.54, false);
    c.strokeStyle = bm.slashIn || '#fffbeb';
    c.lineWidth = 4.0;
    c.lineCap = 'round';
    c.stroke();
    c.restore();
  }

  function drawBossBackAura(c, r, p, bm, e){
    if (!bm || !e) return;
    const style = bm.attackStyle;
    const meta = STYLE_FX[style] || STYLE_FX.axe;
    const amp = reduce.matches ? 0 : 1;
    const t = e.wobble || 0;
    const winged = style === 'radiance' || style === 'prismTwin' || style === 'boneBite';
    const floating = r.moveMode === hover;
    const charge = Math.max(p.load || 0, p.glintAlpha || 0);

    if (window.BastiCore.V7?.glow && (winged || floating || e.enraged || charge > 0.18)) {
      const a = (winged ? 0.28 : (floating ? 0.18 : 0.12)) + charge * 0.26 + (e.enraged ? 0.14 : 0);
      const rad = (winged ? 74 : 62) * (1 + 0.06 * Math.sin(t * 2.4) * amp);
      window.BastiCore.V7.glow(c, meta.glow, 100, 96, rad, Math.min(0.62, a));
    }

    if (amp && (winged || floating)) {
      const count = winged ? 5 : 3;
      c.save();
      for (let i = 0; i < count; i++) {
        const cyc = ((t * 0.22 + i * (1 / count)) % 1 + 1) % 1;
        const side = (i % 2 === 0 ? -1 : 1);
        const bx = 100 + side * (26 + (i * 9) % 24) + Math.sin(t * 1.9 + i * 2.1) * 7;
        const by = 68 + cyc * 92;
        const alpha = Math.sin(cyc * Math.PI) * (winged ? 0.72 : 0.52);
        c.globalAlpha = alpha;
        c.fillStyle = i % 2 === 0 ? meta.inCol : meta.spark;
        c.save();
        c.translate(bx, by);
        c.rotate(side * (0.35 + cyc * 0.9));
        if (style === 'radiance') {
          c.beginPath();
          c.ellipse(0, 0, 4.8, 1.8, 0, 0, Math.PI * 2);
          c.fill();
        } else {
          const sz = 2.4 + (1 - cyc) * 1.6;
          c.beginPath();
          c.moveTo(0, -sz); c.lineTo(sz * 0.65, 0); c.lineTo(0, sz); c.lineTo(-sz * 0.65, 0);
          c.closePath(); c.fill();
        }
        c.restore();
      }
      c.restore();
    }
  }

  function drawWeaponCharge(c, r, p, bm, e){
    if (!bm) return;
    const style = bm.attackStyle;
    const meta = STYLE_FX[style] || STYLE_FX.axe;
    const amp = reduce.matches ? 0 : 1;
    const charge = Math.max(p.glintAlpha || 0, (p.load || 0) * 0.85);
    const idleMagic = (r.moveMode === hover || style === 'radiance' || style === 'prismTwin' || style === 'crystal');
    if (charge < 0.06 && !idleMagic) return;

    const h = r.hand;
    const dx = h.tx - h.x, dy = h.ty - h.y;
    const tipX = h.x + (p.ax || 0) + dx * Math.cos(p.angle || 0) - dy * Math.sin(p.angle || 0);
    const tipY = h.y + (p.ay || 0) + dx * Math.sin(p.angle || 0) + dy * Math.cos(p.angle || 0);
    const tips = [[tipX, tipY]];
    if (style === 'prismTwin') {
      tips.push([r.off.tx, r.off.ty]);
    } else if (r.off && style === 'crystal') {
      const o = r.off;
      const odx = o.tx - o.x, ody = o.ty - o.y;
      const oa = p.other || 0;
      tips.push([
        o.x - (p.ax || 0) * 0.5 + odx * Math.cos(oa) - ody * Math.sin(oa),
        o.y + (p.ay || 0) * 0.8 + odx * Math.sin(oa) + ody * Math.cos(oa)
      ]);
    }
    const nowT = (e && e.wobble) || 0;

    for (let i = 0; i < tips.length; i++) {
      const tx = tips[i][0], ty = tips[i][1];
      const baseGlow = idleMagic ? (0.22 + 0.10 * Math.sin(nowT * 3.2 + i)) : 0;
      const a = Math.min(0.92, baseGlow + charge * 0.78);
      if (a <= 0.04) continue;

      if (window.BastiCore.V7?.glow) {
        window.BastiCore.V7.glow(c, meta.glow, tx, ty, 18 + charge * 18, a * 0.58);
      }

      if (charge > 0.10) {
        const starR = (7 + charge * 12) * (1 + 0.12 * Math.sin(nowT * 10) * amp);
        c.save();
        c.translate(tx, ty);
        c.rotate((nowT * 2.2 + i) * amp);
        c.globalAlpha = charge * 0.88;
        c.fillStyle = meta.inCol;
        c.strokeStyle = meta.col;
        c.lineWidth = 1.6;
        c.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = k * (Math.PI / 4);
          const rad = k % 2 === 0 ? starR : starR * 0.30;
          if (k === 0) c.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        c.closePath();
        c.fill();
        c.stroke();
        c.restore();
      }
    }
  }

  /* V171_BOSS_HIT_FX */
  function drawBossHitSparks(c, e){
    const list = e && e._hitSparks;
    if (!list || !list.length) return;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < list.length; i++) {
      const sp = list[i];
      const u = clamp(sp.life / Math.max(0.01, sp.maxLife));
      const prog = 1 - u;
      const r = sp.sz * (0.55 + 0.55 * Math.sin(Math.min(1, prog * 2.4) * Math.PI * 0.5)) * (0.45 + 0.55 * u);
      c.save();
      c.translate(sp.lx, sp.ly);
      c.rotate(sp.ang + prog * 0.55);
      c.globalAlpha *= Math.min(0.92, u * 1.45);
      c.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = k * (Math.PI / 4);
        const rad = (k % 2 === 0) ? r : r * 0.26;
        if (k === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      c.closePath();
      c.fillStyle = sp.col;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = ink;
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.arc(0, 0, Math.max(1.2, r * 0.22), 0, Math.PI * 2);
      c.fill();
      if (!reduce.matches) {
        const dist = 4 + prog * (sp.crit ? 15 : 11);
        const len = (sp.crit ? 5.5 : 3.8) * u;
        for (let j = 0; j < 2; j++) {
          const da = (j === 0 ? -0.62 : 0.58) + sp.ang * 0.35;
          const cs = Math.cos(da), sn = Math.sin(da);
          c.beginPath();
          c.moveTo(cs * dist, sn * dist);
          c.lineTo(cs * (dist + len), sn * (dist + len));
          c.lineWidth = 2.6;
          c.strokeStyle = ink;
          c.stroke();
          c.lineWidth = 1.3;
          c.strokeStyle = sp.col;
          c.stroke();
        }
      }
      c.restore();
    }
    c.restore();
  }

  function drawRig(c, r, parts, p, bm, e){
    const style = bm && bm.attackStyle;
    drawBossBackAura(c, r, p, bm, e);

    if (parts.off && r.off) {
      paintHand(c, r.off, parts.off, p.other || 0, -(p.ax || 0) * 0.5, (p.ay || 0) * 0.85);
    }

    if (parts.leftLeg) {
      c.drawImage(parts.body, 0, 0, 200, 200);
      paintLeg(c, parts.leftLeg, p.legL, 0);
      paintLeg(c, parts.rightLeg, p.legR, p.kick);
    } else {
      // A single flexible tail or cloak, with no artificial knees.
      const hinge = style === 'trident' ? 126 : 116;
      const sway = p.stride * .065 + p.lift * .035 + p.kick * .22;
      c.drawImage(parts.body,0,0,400,2*hinge,0,0,200,hinge);
      c.save();
      c.translate(0,hinge);
      c.transform(1,0,sway,1,0,0);
      c.drawImage(parts.body,0,2*hinge-2,400,402-2*hinge,0,-1,200,201-hinge);
      c.restore();
    }

    if (parts.hand && r.hand) {
      const h = r.hand;
      const moveAmt = Math.hypot(p.ax || 0, p.ay || 0);
      if (style !== 'boneBite' && (moveAmt > 1.4 || Math.abs(p.angle || 0) > 0.08)) {
        const shX = h.x - (h.x >= 100 ? 9 : -9);
        const shY = h.y - 2;
        drawArmBridge(c, shX, shY, h.x + (p.ax || 0), h.y + (p.ay || 0), h.color || '#252234');
      }
      paintHand(c, h, parts.hand, p.angle || 0, p.ax || 0, p.ay || 0);
    }

    if (bm && p.shoulderFx > .04) drawShoulderChargeFx(c, p, bm);
    if (bm && p.kickSmear > .04) drawKickSmearFx(c, p, bm);
    if (bm && (p.smear > .04 || p.thrustFx > .04)) drawWeaponSmear(c, r, p, bm);
    drawWeaponCharge(c, r, p, bm, e);

    if (e && e.weaponCatchT > 0 && window.BastiCore.V7?.glow) {
      const meta = STYLE_FX[style] || STYLE_FX.axe;
      const cf = clamp(e.weaponCatchT / 0.22);
      window.BastiCore.V7.glow(c, meta.glow, r.hand.tx, r.hand.ty, 28 * (1.25 - cf * .3), cf * .72);
    }
    drawBossHitSparks(c, e);
  }

  const ink = '#141820';
  function stroke(c, color, width){ c.strokeStyle = color; c.lineWidth = width; c.stroke(); }

  function draw(ctx, e, p, flip, source, freezeAlpha){
    const bm = e.bossMeta, r = rigs[bm.attackStyle], parts = prepare(source, bm.attackStyle);
    const uScale = size * e.spawnAnim;
    const pivX = p.pivX || 100;
    const hitDur = window.BastiCore.Game?.BOSS_HIT_DURATION || 0.14;
    const hitK = e && e.hitFlash > 0 ? clamp(e.hitFlash / hitDur) : 0;
    const hitRecoil = (!reduce.matches && hitK > 0)
      ? -Math.sin((1 - hitK) * Math.PI * 2.5) * 1.75 * hitK
      : 0;
    ctx.save();
    ctx.translate(e.x + p.ox + hitRecoil * flip, e.y + p.oy);
    ctx.scale(flip * uScale, uScale);
    ctx.translate(pivX - 100, 0);
    ctx.rotate(p.rot);
    ctx.translate(-pivX, -180);

    if (parts.flat) ctx.drawImage(source, 0, 0, 200, 200);
    else drawRig(ctx, r, parts, p, bm, e);

    ctx.restore();
  }

  // Pixel-verified trim boxes on assets/sprites/boss_impacts.webp (1254x1254, 5x5 = 25 icons)
  // and assets/sprites/boss_spells.webp (1254x1254, 4x4 = 16 icons).
  const impacts = [
    [10,20,227,216],[266,20,225,212],[505,10,233,225],[757,24,226,214],[1022,5,225,234],
    [17,262,217,214],[262,268,228,214],[510,269,228,210],[754,256,244,239],[1022,268,228,223],
    [6,513,237,219],[272,513,230,223],[502,521,232,211],[760,519,243,222],[1003,524,233,206],
    [6,775,236,196],[256,786,239,176],[540,755,212,235],[752,773,231,188],[1003,755,240,248],
    [6,1008,233,214],[258,1010,244,214],[502,1013,250,211],[752,1003,237,217],[1004,1003,246,235]
  ];
  const spells = [
    [21,77,269,163],[339,75,255,177],[646,86,271,157],[949,64,272,196],
    [43,360,247,224],[327,391,282,154],[682,363,201,212],[982,356,230,226],
    [31,642,252,271],[344,640,252,275],[657,642,254,272],[971,641,252,273],
    [21,1025,276,160],[321,949,289,259],[641,967,285,244],[957,967,273,240]
  ];
  const frames = {
    axe:0, khopesh:1, hammer:2, staff:3, greatsword:4,
    crystal:5, trident:6, scythe:7, radiance:8, voidBlade:9,
    sapSmash:10, piston:11, sporeCast:12, boneBite:13, crescent:14,
    guandao:15, quake:16, prismTwin:17, tempestBolt:18, auroraNova:19,
    petalCut:20, jadeVenom:21, bellCrash:22, thornCleave:23, sunfall:24
  };
  const shots = { staff:0, radiance:1, sapSmash:2, tempestBolt:3, sporeCast:4, jadeVenom:5 };

  const cellCache = {};
  function getCellCanvas(atlas, box){
    const raw = window.BastiCore.Assets.sprites[atlas]?.canvas;
    if (!raw) return null;
    const key = atlas + ':' + box[0] + ',' + box[1];
    if (cellCache[key]) return cellCache[key];
    const [sx, sy, sw, sh] = box;
    const pad = 2;
    const c = document.createElement('canvas');
    c.width = sw + pad * 2;
    c.height = sh + pad * 2;
    const ctx = c.getContext('2d');
    ctx.drawImage(raw, sx, sy, sw, sh, pad, pad, sw, sh);
    cellCache[key] = c;
    return c;
  }

  function stamp(c, box, x, y, w, h, alpha, rotation = 0, ax = .5, ay = .5, atlas = 'bossSpells'){
    if (alpha <= .005) return;
    const cell = getCellCanvas(atlas, box);
    if (!cell) return;
    c.save();
    c.translate(x, y);
    if (rotation) c.rotate(rotation);
    c.globalAlpha *= clamp(alpha);
    c.drawImage(cell, -w * ax, -h * ay, w, h);
    c.restore();
  }

  function seal(style){
    switch(style){
      case 'crystal': case 'staff': case 'jadeVenom': case 'guandao': return 8;
      case 'hammer': case 'trident': case 'tempestBolt': case 'auroraNova': case 'crescent': return 10;
      case 'prismTwin': case 'voidBlade': case 'sporeCast': case 'scythe': case 'sunfall': return 11;
      default: return 9;
    }
  }

  function footing(c, e, flip, p){
    const sc = size * e.spawnAnim, style = e.bossMeta.attackStyle;
    stamp(c, spells[e.enraged ? 9 : seal(style)], e.x, e.y, 122 * sc, 46 * sc, e.enraged ? .34 : .16);
    if (!reduce.matches && !e.freezeTimer && (p.walkBlend || 0) > 0.22 && rigs[style].moveMode !== hover) {
      const phase = ((e.wobble % Math.PI) + Math.PI) % Math.PI;
      const u = phase / 1.15;
      if (u < 1) {
        const dust = ease(u / .16) * (1 - ease((u - .16) / .84)) * p.walkBlend;
        const isHeavy = rigs[style].moveMode === march;
        const front = Math.cos(e.wobble) < 0;
        const dw = (isHeavy ? 50 : 38) * (.82 + .35 * u);
        const dh = (isHeavy ? 23 : 17) * (.82 + .25 * u);
        stamp(c, spells[12], e.x + flip * size * (front ? 30 : -22), e.y - (front ? 5 : 2), dw, dh, dust * (isHeavy ? .44 : .28));
      }
    }
  }

  function windup(c, e, p, flip){
    const style = e.bossMeta.attackStyle, a = p.glintAlpha;
    if (e.bossMove === 'shoulder' || e.bossMove === 'kick') return;
    if (style === 'prismTwin') {
      stamp(c, spells[11], e.atkHitX, e.atkHitY - 8, 84, 34, a * .62);
      return;
    }
    const tip = point(e, p, flip, {});
    if (Math.abs(tip.x - e.x) < size * 63 && tip.y > e.y - size * 164) return;
    const meta = STYLE_FX[style] || STYLE_FX.axe;
    const isHeavy = rigs[style].action === 'smash' || rigs[style].action === 'quake';
    const sz = (e.range ? 36 : (isHeavy ? 40 : 32)) * (.62 + .42 * a);
    if (window.BastiCore.V7?.glow) {
      window.BastiCore.V7.glow(c, meta.glow, tip.x, tip.y, sz * .85, a * (e.range ? .28 : .38));
    }
    const frame = e.range ? seal(style) : (seal(style) === 10 ? 7 : 6);
    stamp(c, spells[frame], tip.x, tip.y, sz, sz, a * (e.range ? .58 : .88), reduce.matches ? 0 : a * .95 * flip);
  }

  function drawMagicOrb(c, p, meta, t, fade){
    const r = p.radius || 11;
    const pulse = 1 + (reduce.matches ? 0 : Math.sin(t * 26) * .08);

    if (!reduce.matches && fade > .1) {
      c.save();
      for (let i = 1; i <= 4; i++) {
        const pt = Math.max(0, t - i * .036);
        const px = p.sx + (p.tx - p.sx) * pt;
        const py = p.sy + (p.ty - p.sy) * pt - Math.sin(pt * Math.PI) * (p.arc || 0);
        c.globalAlpha = fade * (.38 - i * .07);
        c.fillStyle = i % 2 ? meta.spark : meta.col;
        c.beginPath();
        c.arc(px, py, Math.max(1.8, r * (.42 - i * .07)), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    if (window.BastiCore.V7?.glow) {
      window.BastiCore.V7.glow(c, meta.glow, p.x, p.y, r * 2.1, fade * .32);
    }

    c.save();
    c.translate(p.x, p.y);
    c.scale(pulse, pulse);
    c.globalAlpha *= fade * .92;
    c.fillStyle = meta.col;
    c.strokeStyle = ink;
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    c.strokeStyle = meta.ring;
    c.lineWidth = 1.6;
    c.globalAlpha *= .75;
    c.beginPath();
    c.arc(0, 0, r * .62, 0, Math.PI * 2);
    c.stroke();

    c.globalAlpha = fade * .92;
    c.fillStyle = meta.inCol;
    c.beginPath();
    c.arc(-r * .25, -r * .25, r * .38, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function drawThrownWeapon(c, p){
    const style = p.bossStyle;
    const r = rigs[style] || rigs.axe;
    const meta = STYLE_FX[style] || STYLE_FX.axe;

    const t = clamp(p.t);
    const z = Math.sin(t * Math.PI) * (p.arc || 90);
    const gx = p.sx + (p.tx - p.sx) * t;
    const gy = p.sy + (p.ty - p.sy) * t + 12;
    const shK = clamp(1 - z / 170, .42, 1.0);
    const alpha = p.dying ? clamp(p.fadeOut || 0) : 1;

    c.save();
    c.globalAlpha = .34 * shK * alpha;
    c.fillStyle = '#0f1620';
    c.beginPath();
    c.ellipse(gx, gy, 24 * shK, 9 * shK, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    if (!reduce.matches && p.trail && p.trail.length >= 2) {
      c.save();
      c.lineCap = 'round';
      for (let i = 1; i < p.trail.length; i++) {
        const u = i / p.trail.length;
        c.globalAlpha = u * .46 * alpha;
        c.strokeStyle = meta.col;
        c.lineWidth = 14 * u;
        c.beginPath();
        c.moveTo(p.trail[i - 1].x, p.trail[i - 1].y);
        c.lineTo(p.trail[i].x, p.trail[i].y);
        c.stroke();
        c.globalAlpha = u * .56 * alpha;
        c.strokeStyle = meta.inCol;
        c.lineWidth = 5 * u;
        c.stroke();
      }
      c.restore();
    }

    if (window.BastiCore.V7?.glow) {
      window.BastiCore.V7.glow(c, meta.glow, p.x, p.y, 46, .48 * alpha);
    }

    c.save();
    c.translate(p.x, p.y);
    c.globalAlpha *= alpha;

    const spin = p.spin || 0;
    const ringR = 34;
    c.save();
    c.rotate(spin);
    c.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const a0 = k * Math.PI;
      c.globalAlpha = .62 * alpha;
      c.strokeStyle = meta.col;
      c.lineWidth = 8.5;
      c.beginPath(); c.arc(0, 0, ringR, a0, a0 + 1.85); c.stroke();
      c.globalAlpha = .82 * alpha;
      c.strokeStyle = meta.inCol;
      c.lineWidth = 3.2;
      c.beginPath(); c.arc(0, 0, ringR, a0 + .35, a0 + 1.75); c.stroke();
    }
    c.restore();

    // Чёткая стилизованная энергетическая проекция оружия (подходит к каждому типу босса)
    c.rotate(spin);
    const sc = 1.05 + Math.sin(t * Math.PI) * 0.14;
    c.scale((p.flipX || 1) * sc, sc);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = ink;
    c.lineWidth = 3.2;

    if (r.action === 'smash') {
      // Энергетический боевой молот
      c.fillStyle = '#5c4632';
      c.beginPath(); c.roundRect(-4, -10, 8, 38, 3); c.fill(); c.stroke();
      c.fillStyle = meta.col;
      c.beginPath(); c.roundRect(-22, -26, 44, 22, 6); c.fill(); c.stroke();
      c.fillStyle = meta.inCol;
      c.beginPath(); c.roundRect(-15, -21, 30, 10, 3); c.fill();
    } else if (r.action === 'thrust') {
      // Энергетический трезубец
      c.fillStyle = meta.col;
      c.beginPath();
      c.moveTo(0, -34); c.lineTo(7, -14); c.lineTo(18, -26); c.lineTo(14, -6);
      c.lineTo(4, -4); c.lineTo(4, 30); c.lineTo(-4, 30); c.lineTo(-4, -4);
      c.lineTo(-14, -6); c.lineTo(-18, -26); c.lineTo(-7, -14);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = meta.inCol;
      c.beginPath(); c.moveTo(0, -28); c.lineTo(4, -12); c.lineTo(-4, -12); c.closePath(); c.fill();
    } else if (r.action === 'reap' || r.action === 'cross') {
      // Энергетический серп/коса
      c.fillStyle = meta.col;
      c.beginPath();
      c.moveTo(-26, -10);
      c.quadraticCurveTo(4, -36, 28, -4);
      c.quadraticCurveTo(6, -12, -16, 4);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = meta.inCol;
      c.beginPath();
      c.moveTo(-18, -8); c.quadraticCurveTo(4, -26, 21, -6); c.quadraticCurveTo(4, -16, -18, -8);
      c.fill();
    } else {
      // Энергетический клинок / секира
      c.fillStyle = meta.col;
      c.beginPath();
      c.moveTo(0, -34); c.lineTo(13, -12); c.lineTo(9, 14); c.lineTo(16, 16);
      c.lineTo(16, 22); c.lineTo(4, 22); c.lineTo(4, 32); c.lineTo(-4, 32);
      c.lineTo(-4, 22); c.lineTo(-16, 22); c.lineTo(-16, 16); c.lineTo(-9, 14);
      c.lineTo(-13, -12); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = meta.inCol;
      c.beginPath(); c.moveTo(0, -28); c.lineTo(5, -10); c.lineTo(0, 10); c.lineTo(-5, -10); c.closePath(); c.fill();
    }
    c.restore();
  }

  function projectile(c, p){
    if (p.kind === 'boss_weapon_throw') {
      drawThrownWeapon(c, p);
      return;
    }
    const n = shots[p.bossStyle], mush = n === 4;
    const t = clamp(p.t), fade = ease(t / .10) * (1 - ease((t - .92) / .08));
    const meta = STYLE_FX[p.bossStyle] || STYLE_FX.radiance;

    if (ORB_CASTERS.has(p.bossStyle)) {
      drawMagicOrb(c, p, meta, t, fade);
      return;
    }

    const ang = mush ? (reduce.matches ? 0 : t * 4.5 * p.flipX) : Math.atan2(p.ty - p.sy, p.tx - p.sx);
    const opMult = meta.fxAlpha ? Math.min(.88, meta.fxAlpha + .16) : .88;

    if (!reduce.matches && fade > .1) {
      c.save();
      for (let i = 1; i <= 4; i++) {
        const pt = Math.max(0, t - i * .038);
        const px = p.sx + (p.tx - p.sx) * pt;
        const py = p.sy + (p.ty - p.sy) * pt - Math.sin(pt * Math.PI) * (p.arc || 0);
        const sway = Math.sin(t * 22 + i * 2.1) * (2.5 + i * 1.4);
        c.globalAlpha = fade * (0.44 - i * 0.08) * opMult;
        c.fillStyle = i % 2 ? meta.spark : meta.col;
        c.beginPath();
        c.arc(px + sway * .5, py + sway, Math.max(1.8, 5.0 - i * .8), 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    if (window.BastiCore.V7?.glow) {
      window.BastiCore.V7.glow(c, meta.glow, p.x, p.y, mush ? 28 : 32, fade * (meta.glowAlpha || .36));
    }
    stamp(c, spells[n], p.x, p.y, mush ? 46 : 54, mush ? 44 : 34, fade * opMult, ang, mush ? .5 : .73);
  }

  function spawnPhysicalImpact(game, move, hx, hy, flip, style){
    const meta = STYLE_FX[style] || STYLE_FX.axe;
    const isKick = move === 'kick';
    if (game.shockwaves.length < 36) {
      game.waveFx(hx, hy - 8, 6, isKick ? 56 : 64, isKick ? meta.inCol : '#fde047', 0.30, 0.30);
      game.waveFx(hx, hy - 8, 4, isKick ? 38 : 42, meta.ring, 0.22, 0.22);
    }
    game.addParticles(hx, hy - 10, isKick ? meta.inCol : '#e2e8f0', 9, isKick ? 175 : 155, 'shard');
    game.addParticles(hx, hy - 4, '#d6c7a1', 6, 95, 'smoke');
    game._spawnEnemySlash(
      hx, hy - 14, Math.atan2(0, flip), isKick ? 36 : 42, isKick ? 1.55 : 1.95,
      isKick ? meta.col : '#f59e0b', isKick ? meta.inCol : '#fffbeb', isKick ? 9 : 11, 0.16, 1, false
    );
  }

  const spikes = {
    crystal: [0,250,131,126,'M94 51L131 7L168 50L152 126H103Z',
      'M17 204L34 188L62 192L79 179L99 182L109 196L121 191L140 195L158 176L174 172L190 180L202 198L233 201V229H17Z'],
    hammer: [500,0,131,122,'M104 121L127 69L188 5L181 94L163 124Z',
      'M0 224L33 208L52 212L82 201L96 214L109 213L125 220L144 215L162 215L184 204L225 218V239H0Z'],
    thornCleave: [750,1000,108,124,'M88 125L95 99L78 111L78 72L96 92L103 64L79 20L110 44L136 0L126 48L149 49L124 66L122 72L149 97L118 90L115 124Z',
      'M6 203L40 193L69 182L80 190L100 188L118 169L144 178L153 196L170 190L215 200V226H6Z']
  };
  for (const a of Object.values(spikes)) {
    a[4] = new Path2D(a[4]); a[5] = new Path2D(a[5]);
  }

  function groundStrike(game, e, style, hx, hy, flip){
    const ring = e.atkTargetKind === 'ring' ? e.atkTargetRing : null;
    const cluster = !!spikes[style];
    const side = Math.random() < .5 ? -1 : 1;
    const a = ring ? Math.atan2((hy - ring.cy) / ring.ry, hx / ring.rx) : e.atkAngle;
    const cos = Math.cos(a), sin = Math.sin(a);
    const jitter = () => Math.random() - .5;
    const origin = cluster ? jitter() * 11 : 0;
    for (let i = 0; i < (cluster ? 3 : 1); i++) {
      let along = 0;
      if (cluster) {
        if (!ring) along = side * [0, 44, -40][i];
        else if (Math.abs(cos) < .58) along = side * [58, -56, 98][i];
        else along = Math.sign(cos) * [40, 80, -8][i];
        along += origin + jitter() * 6;
      }
      const depth = cluster ? jitter() * 9 : 0;
      let x, y;
      if (ring) {
        const theta = a + along / Math.hypot(ring.rx * sin, ring.ry * cos);
        const u = Math.cos(theta), v = Math.sin(theta);
        const len = Math.hypot(u / ring.rx, v / ring.ry);
        const offset = (cluster ? [38, 32, 46][i] : 28) + depth;
        x = u * (ring.rx + offset / (ring.rx * len));
        y = ring.cy + v * (ring.ry + offset / (ring.ry * len));
      } else {
        x = e.x + flip * 56 - along * sin + depth * cos;
        y = e.y + 8 + along * cos * .58 + depth * sin;
      }
      const delay = i === 0 ? 0 : i === 1 ? .08 + jitter() * .03 : .17 + jitter() * .04;
      const duration = cluster ? 1.08 - i * .07 : style === 'quake' ? 1.06 : 1.02;
      const fx = game._spawnBossGroundFx(style, x, y, flip, duration + delay);
      fx.delay = delay;
      fx.size = cluster ? [1.04, .78, .58][i] + jitter() * .05 : 1.18;
      fx.strength = cluster ? [.92, .84, .76][i] : .92;
      fx.lean = cluster ? jitter() * .16 : 0;
      fx.seed = Math.random() * 100;
      fx.hopMul = 0.85;
      fx.depthSort = true;
    }
  }

  // Articulated 3-spire eruption with staggered spring pop & subtle upward bounce!
  // The atlas and both silhouettes are static. Clip each once, not for
  // every animated shard on every frame of a ground attack.
  const spikeLayers = new WeakMap();
  function spikeLayer(art, path, sx, sy) {
    let layer = spikeLayers.get(path);
    if (!layer) {
      layer = document.createElement('canvas');
      layer.width = layer.height = 250;
      const ctx = layer.getContext('2d');
      ctx.clip(path);
      ctx.drawImage(art, sx, sy, 250, 250, 0, 0, 250, 250);
      spikeLayers.set(path, layer);
    }
    return layer;
  }
  const eruptionBuffer = surface(240);
  function eruption(ctx, fx, t, hopY){
    const c = eruptionBuffer;
    c.clearRect(0, 0, 120, 120); c.save(); c.translate(60, 84);
    const [sx, sy, cx, base, tip, stones] = spikes[fx.style];
    const art = window.BastiCore.Assets.sprites.bossImpacts?.canvas;
    if (!art) { c.restore(); return; }
    const seed = fx.seed || 1;
    const amp = reduce.matches ? 0 : 1;
    const isThorn = fx.style === 'thornCleave';

    function part(path, x, y, ang, sc, ox, oy){
      c.save(); c.translate(x, y); c.rotate(ang);
      c.scale(sc, sc);
      c.drawImage(spikeLayer(art, path, sx, sy), -ox, -oy);
      c.restore();
    }

    const fall = amp ? ease((t - .72) / .28) : 0;
    const delays = [.08, .035, 0];
    const xs = [-16, 16, 0];
    const hs = [27, 36, 50];

    for (let i = 0; i < 3; i++) {
      const st = clamp((t - delays[i]) / .22);
      if (st <= 0) continue;
      const grow = amp ? easeOutBack(st) : 1;
      const x = xs[i], h = hs[i];
      const sway = amp ? (
        isThorn
          ? Math.sin(t * 14 + seed + i * 1.9) * .09 * (1 - fall)
          : Math.sin(t * 36 + seed + i * 2.4) * .020 * (1 - clamp(t * 1.4))
      ) : 0;
      const ang = x * .022 + (fx.lean || 0) + sway + (fx.style === 'hammer' ? -.44 : isThorn ? -.18 : 0);
      c.save();
      c.beginPath(); c.rect(-56, -78, 112, fx.style === 'hammer' ? 75 : 72); c.clip();
      part(tip, x, -2 + (1 - Math.min(1.10, grow) + .88 * fall) * h - (hopY || 0) * .42, ang, h / 106, cx, base - 6);
      c.restore();
    }

    const stoneGrow = amp ? easeOutCubic(clamp(t / .15)) : 1;
    const stoneFade = 1 - fall * .55;
    c.save();
    c.globalAlpha = stoneFade;
    part(stones, 0, -4 + (1 - stoneGrow) * 9 - (hopY || 0) * .18, 0, .33 * (.85 + .15 * stoneGrow), 119, 204);
    c.restore();
    c.restore();

    // Avoid double-scaling when effect() already applied fx.scale for field spawns!
    const k = fx.field ? 1 : (fx.size || 1);
    ctx.globalAlpha *= ease(t / .09) * (1 - ease((t - .76) / .24));
    ctx.drawImage(c.canvas, -60 * k, -84 * k, 120 * k, 120 * k);
  }

  function terrain(style){
    return !!spikes[style] || style === 'quake' || style === 'greatsword';
  }

  function isCleanFxSpot(game, px, py, placed, bossRef, minSep){
    // Keep Citadel keep & HP bar clean
    if (((px * px) / (156 * 156) + ((py + 46) * (py + 46)) / (148 * 148)) < 1) return false;
    if (Math.abs(px) < 124 && py < -165 && py > -325) return false;
    if (game.moatLevel && window.BastiCore.Landscape?.contains) {
      if (window.BastiCore.Landscape.contains(px, py)) return false;
    }
    if (game.ringWalls) {
      for (let i = 0; i < game.ringWalls.length; i++) {
        const r = game.ringWalls[i];
        if (r.hp <= 0) continue;
        const norm = Math.hypot(px / r.rx, (py - r.cy) / r.ry);
        if (Math.abs(norm - 1) < .085) return false;
      }
    }
    if (game.decorProps) {
      for (let i = 0; i < game.decorProps.length; i++) {
        const d = game.decorProps[i];
        const minR = 46 * Math.max(.72, d.scale || 1);
        if ((px - d.x) ** 2 + (py - d.y) ** 2 < minR * minR) return false;
      }
    }
    if (game.barrels) {
      for (let i = 0; i < game.barrels.length; i++) {
        const b = game.barrels[i];
        if ((px - b.x) ** 2 + (py - b.y) ** 2 < 52 * 52) return false;
      }
    }
    if (bossRef && (px - bossRef.x) ** 2 + (py - bossRef.y) ** 2 < 86 * 86) return false;
    const sep2 = minSep * minSep;
    for (let i = 0; i < placed.length; i++) {
      const o = placed[i];
      if ((px - o.x) ** 2 + (py - o.y) ** 2 < sep2) return false;
    }
    return true;
  }

  // FULL-MAP STRATIFIED SCATTER (Art Director composition):
  // - Covers EVERY quadrant & flank of the entire visible arena (ZERO bunching/clumping!)
  // - True Big / Medium / Small visual hierarchy (0.44x .. 1.52x)
  // - Syncopated multi-beat rhythm & varied animation tempo (never monotonous!)
  function scatter(game, style, x, y){
    const sc = Math.max(.25, game.camScale || 1);
    const marginX = 46 / sc;
    const minX = -game.cx / sc + marginX;
    const maxX = (game.width - game.cx) / sc - marginX;
    const topSafePx = Math.max(game._hudH || 84, 72);
    const minY = (topSafePx - game.cy) / sc + 18 / sc;
    const maxY = (game.height - (game._dockH || 150) - game.cy) / sc - 18 / sc;
    if (maxX <= minX + 40 || maxY <= minY + 40) return;

    const isNarrow = game.width < 700;
    const hudLeftMaxX = ((isNarrow ? 195 : 295) - game.cx) / sc;
    const hudLeftMaxY = ((isNarrow ? 145 : 172) - game.cy) / sc;
    const hudRightMinX = (game.width - (isNarrow ? 165 : 225) - game.cx) / sc;
    const hudRightMaxY = ((isNarrow ? 110 : 132) - game.cy) / sc;
    const skillsMinX = (game.width - (isNarrow ? 72 : 106) - game.cx) / sc;
    const skillsMinY = (game.height - (game._dockH || 150) - (isNarrow ? 110 : 265) - game.cy) / sc;

    const bossRef = game.enemies ? game.enemies.find(e => e.type === 'boss' && e.hp > 0) : null;
    const meta = STYLE_FX[style] || STYLE_FX.axe;

    const cols = isNarrow ? 4 : 6;
    const rows = 3;
    const cellW = (maxX - minX) / cols;
    const cellH = (maxY - minY) / rows;
    const maxDist = Math.max(460, Math.hypot(maxX - minX, maxY - minY) * .78);

    // Build & shuffle all viewport sectors so EVERY corner & flank gets coverage!
    const cells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) cells.push({ c, r });
    }
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = cells[i]; cells[i] = cells[j]; cells[j] = tmp;
    }

    const maxSpawns = reduce.matches ? 6 : (isNarrow ? 10 : 15);
    const minSep = isNarrow ? 94 : 118;

    // Deliberate Big (30%) / Medium (40%) / Small (30%) size deck — shuffled!
    const sizeDeck = [];
    for (let i = 0; i < cells.length; i++) {
      const m = i % 10;
      if (m === 0 || m === 3 || m === 7) sizeDeck.push({ tier: 2, sc: 1.22 + Math.random() * .30, durM: 1.18, hopM: 1.14 });
      else if (m === 1 || m === 4 || m === 6 || m === 9) sizeDeck.push({ tier: 1, sc: .78 + Math.random() * .26, durM: 1.00, hopM: 1.00 });
      else sizeDeck.push({ tier: 0, sc: .44 + Math.random() * .22, durM: .78, hopM: .84 });
    }
    for (let i = sizeDeck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = sizeDeck[i]; sizeDeck[i] = sizeDeck[j]; sizeDeck[j] = tmp;
    }

    // Syncopated musical rhythm beats (varied timing across the arena!)
    const beats = [0.00, 0.07, 0.17, 0.29, 0.43, 0.56];
    const placed = [];

    for (let ci = 0; ci < cells.length && placed.length < maxSpawns; ci++) {
      const cell = cells[ci];
      const spec = sizeDeck[ci];
      let chosen = null;

      for (let attempt = 0; attempt < 16; attempt++) {
        const px = minX + (cell.c + .12 + Math.random() * .76) * cellW;
        const py = minY + (cell.r + .12 + Math.random() * .76) * cellH;
        if (px < hudLeftMaxX && py < hudLeftMaxY) continue;
        if (px > hudRightMinX && py < hudRightMaxY) continue;
        if (px > skillsMinX && py > skillsMinY) continue;
        if (!isCleanFxSpot(game, px, py, placed, bossRef, minSep)) continue;
        // Keep HERO BIG effects gracefully spaced from other HERO BIG effects
        if (spec.tier === 2) {
          let tooCloseBig = false;
          for (let k = 0; k < placed.length; k++) {
            if (placed[k].tier === 2 && (px - placed[k].x) ** 2 + (py - placed[k].y) ** 2 < 235 * 235) {
              tooCloseBig = true; break;
            }
          }
          if (tooCloseBig && attempt < 11) continue;
        }
        chosen = { x: px, y: py, tier: spec.tier };
        break;
      }

      if (!chosen) continue;

      const dFromHit = Math.hypot(chosen.x - x, chosen.y - y);
      const distNorm = clamp(dFromHit / maxDist);
      const beat = beats[(ci + Math.floor(Math.random() * 2)) % beats.length];
      // Blend outward travel + syncopated musical beat + organic jitter!
      const delay = reduce.matches ? 0 : Math.max(0, beat * .68 + distNorm * .24 + (Math.random() - .5) * .07);
      const duration = (meta.dur || 1.20) * spec.durM * (.88 + Math.random() * .24);

      const fx = game._spawnBossGroundFx(style, chosen.x, chosen.y, Math.random() < .5 ? -1 : 1, delay + duration);
      fx.field = true;
      // Preserve the shuffled positions and random sequence on all devices.
      fx.mobileOmit = placed.length >= (game._lightCanvas || game._slowBossFrames ? 5 : 8);
      fx.depthSort = !!meta.depth;
      fx.delay = delay;
      fx.telegraph = reduce.matches ? 0 : (.14 + Math.random() * .10);
      fx.scale = spec.sc;
      fx.size = 1;
      fx.sizeTier = spec.tier;
      fx.hopMul = spec.hopM * (.86 + Math.random() * .32);
      const styleAlpha = meta.fxAlpha || .86;
      fx.strength = (spec.tier === 2 ? .95 : (spec.tier === 1 ? .86 : .76)) * styleAlpha * (reduce.matches ? .68 : 1);
      fx.lean = (Math.random() - .5) * .28;
      fx.seed = Math.random() * 100;
      placed.push(chosen);
    }
  }

  // Ballistic Air-Hop + Crisp Micro-Bounce curve for ground-emerging VFX!
  function computeHopMotion(t, hopH, amp){
    if (!amp || hopH <= 0) return { hopY: 0, bouncePulse: 0, sx: 1, sy: 1 };
    let hopY = 0;
    let bouncePulse = 0;
    let sx = 1, sy = 1;

    // 1. Explosive upward launch stretch right as it shoots out of the cracked soil
    if (t < .22) {
      const lu = Math.sin((t / .22) * Math.PI);
      sx = 1 - .10 * lu;
      sy = 1 + .14 * lu;
    }
    // 2. Primary ballistic hop upward into the air (t = 0.08 .. 0.54)
    if (t >= .08 && t <= .54) {
      const hu = (t - .08) / .46;
      hopY = Math.sin(hu * Math.PI) * hopH;
    }
    // 3. Snappy secondary micro-bounce (t = 0.54 .. 0.74)
    else if (t > .54 && t <= .74) {
      const bu = (t - .54) / .20;
      hopY = Math.sin(bu * Math.PI) * (hopH * .27);
    }
    // 4. Crisp elastic cushion right at first touchdown (t = 0.49 .. 0.61)
    if (t >= .49 && t <= .61) {
      bouncePulse = Math.sin(((t - .49) / .12) * Math.PI);
      sx = 1 + .10 * bouncePulse;
      sy = 1 - .09 * bouncePulse;
    }
    return { hopY, bouncePulse, sx, sy };
  }

  // Stage 0: Procedural pre-eruption ground fracture / elemental rune telegraph
  function drawTelegraph(c, fx, meta, u){
    const r = (fx.scale || 1) * 32;
    const pulse = .55 + .45 * Math.sin(u * Math.PI * 3.5);
    c.save();
    c.translate(fx.x, fx.y);
    if (window.BastiCore.V7?.glow) {
      window.BastiCore.V7.glow(c, meta.glow, 0, 0, r * 1.18, u * .38);
    }
    c.globalAlpha = u * .82;
    c.strokeStyle = ink;
    c.lineWidth = 3.4;
    c.beginPath();
    c.ellipse(0, 1, r * (.30 + .70 * u), r * .35 * (.30 + .70 * u), 0, 0, Math.PI * 2);
    c.stroke();

    c.strokeStyle = meta.ring;
    c.lineWidth = 2.1;
    c.globalAlpha = u * (.68 + .30 * pulse);
    c.beginPath();
    c.ellipse(0, 1, r * (.30 + .70 * u), r * .35 * (.30 + .70 * u), 0, 0, Math.PI * 2);
    c.stroke();

    const seed = fx.seed || 1;
    for (let i = 0; i < 4; i++) {
      const a = seed + i * 1.57;
      const len = r * (.42 + .58 * u);
      c.beginPath();
      c.moveTo(0, 1);
      c.lineTo(Math.cos(a) * len, 1 + Math.sin(a) * len * .42);
      c.stroke();
    }
    c.fillStyle = meta.inCol;
    for (let i = 0; i < 3; i++) {
      const a = seed * 2 + i * 2.1;
      const sx = Math.cos(a) * r * .45;
      const sy = -u * (11 + i * 5);
      c.beginPath();
      c.arc(sx, sy, 2.3 * u, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  // Procedural living secondary particles per archetype (zero allocations -> 60 FPS!)
  function drawLivingParticles(c, fx, meta, t, fade){
    if (reduce.matches) return;
    const arch = meta.arch;
    const seed = fx.seed || 1;
    const isSmall = fx.sizeTier === 0;
    c.save();

    if (arch === 'flame' || arch === 'mushroom' || arch === 'acid' || arch === 'solar' || arch === 'eclipse') {
      const count = isSmall ? 4 : 6;
      for (let i = 0; i < count; i++) {
        const lt = clamp((t - i * .055) / .78);
        if (lt <= 0 || lt >= 1) continue;
        const h1 = hash(seed + i * 3.1), h2 = hash(seed + i * 7.3);
        const spread = (h1 - .5) * 54;
        const drift = Math.sin(t * (arch === 'flame' ? 16 : 9) + i * 2.3 + seed) * (arch === 'mushroom' ? 10 : 6);
        const px = spread + drift;
        const py = -10 - lt * (arch === 'flame' ? 92 : arch === 'mushroom' ? 78 : 66) - h2 * 14;
        const a = Math.sin(lt * Math.PI) * fade;
        c.globalAlpha = a * .92;
        if (arch === 'acid') {
          const br = (2.6 + h2 * 3.4) * (1 - lt * .3);
          c.fillStyle = meta.col;
          c.strokeStyle = ink;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(px, py, br, 0, Math.PI * 2); c.fill(); c.stroke();
          c.fillStyle = meta.inCol;
          c.beginPath(); c.arc(px - br * .3, py - br * .3, br * .36, 0, Math.PI * 2); c.fill();
        } else {
          const r = (2.2 + h2 * 2.8) * (1 - lt * .45);
          c.fillStyle = i % 2 === 0 ? meta.inCol : meta.spark;
          c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
        }
      }
    } else if (arch === 'iceSpire' || arch === 'crystal' || arch === 'thorn' || arch === 'fissure' || arch === 'steam') {
      const count = isSmall ? 4 : 6;
      for (let i = 0; i < count; i++) {
        const lt = clamp((t - i * .03) / .68);
        if (lt <= 0 || lt >= 1) continue;
        const h1 = hash(seed + i * 4.7), h2 = hash(seed + i * 9.1);
        const vx = (h1 - .5) * (arch === 'fissure' ? 98 : 80);
        const vy = -(58 + h2 * 58);
        const px = vx * lt;
        const py = -6 + vy * lt + 132 * lt * lt;
        const sz = (3.0 + h2 * 3.2) * (1 - lt * .35);
        c.save();
        c.globalAlpha = (1 - lt * lt) * fade * .95;
        c.translate(px, py);
        c.rotate(lt * 8 * (i % 2 ? 1 : -1) + seed);
        c.fillStyle = i % 2 === 0 ? meta.spark : meta.inCol;
        c.strokeStyle = ink;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(0, -sz); c.lineTo(sz * .72, sz * .6); c.lineTo(-sz * .65, sz * .35);
        c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
    } else if (arch === 'sakura' || arch === 'amber') {
      const count = isSmall ? 4 : 7;
      for (let i = 0; i < count; i++) {
        const lt = clamp((t - i * .04) / .88);
        if (lt <= 0 || lt >= 1) continue;
        const h1 = hash(seed + i * 5.3), h2 = hash(seed + i * 8.9);
        const ang = seed + i * 1.15 + lt * 2.9;
        const rad = 14 + lt * (38 + h1 * 28);
        const px = Math.cos(ang) * rad;
        const py = -18 - lt * 36 + Math.sin(ang * 1.5) * 14;
        c.save();
        c.globalAlpha = Math.sin(lt * Math.PI) * fade * .95;
        c.translate(px, py);
        c.rotate(ang * 1.6);
        c.fillStyle = i % 2 === 0 ? meta.spark : meta.inCol;
        c.strokeStyle = ink;
        c.lineWidth = 1.0;
        c.beginPath();
        c.ellipse(0, 0, 4.6 + h2 * 2, 2.3, 0, 0, Math.PI * 2);
        c.fill(); c.stroke();
        c.restore();
      }
    } else if (arch === 'lightning' || arch === 'storm') {
      const stepSeed = Math.floor(t * 22 + seed * 7);
      const count = isSmall ? 2 : 3;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (let i = 0; i < count; i++) {
        const a = hash(stepSeed + i * 13.7) * Math.PI * 2;
        const len = 24 + hash(stepSeed + i * 5.1) * 26;
        const mx = Math.cos(a) * len * .5 + (hash(stepSeed + i * 9.3) - .5) * 14;
        const my = -16 + Math.sin(a) * len * .32 + (hash(stepSeed + i * 2.9) - .5) * 12;
        const ex = Math.cos(a) * len;
        const ey = -8 + Math.sin(a) * len * .38;
        c.globalAlpha = fade * .88;
        c.strokeStyle = i % 2 === 0 ? meta.col : meta.spark;
        c.lineWidth = 3.2;
        c.beginPath(); c.moveTo(0, -14); c.lineTo(mx, my); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.3;
        c.stroke();
      }
    } else if (arch === 'lunar' || arch === 'aurora' || arch === 'voidRift' || arch === 'bell') {
      if (arch === 'bell') {
        for (let k = 0; k < 2; k++) {
          const rp = clamp((t - k * .14) / .72);
          if (rp <= 0 || rp >= 1) continue;
          c.globalAlpha = (1 - rp) * fade * .75;
          c.strokeStyle = k === 0 ? meta.ring : meta.inCol;
          c.lineWidth = 2.6 - rp * 1.4;
          c.beginPath();
          c.ellipse(0, -22, 22 + rp * 48, 12 + rp * 24, 0, 0, Math.PI * 2);
          c.stroke();
        }
      } else {
        const count = isSmall ? 3 : 5;
        for (let i = 0; i < count; i++) {
          const a = seed + i * (Math.PI * 2 / count) + t * (arch === 'voidRift' ? -3.4 : 2.6);
          const rad = arch === 'voidRift' ? (42 * (1 - t * .55)) : (18 + t * 28);
          const px = Math.cos(a) * rad;
          const py = -24 + Math.sin(a) * rad * .55;
          const tw = .5 + .5 * Math.sin(t * 24 + i * 2.1);
          const sz = (3.4 + tw * 2.6) * fade;
          c.globalAlpha = fade * (.55 + .45 * tw);
          c.fillStyle = i % 2 === 0 ? meta.inCol : meta.spark;
          c.beginPath();
          c.moveTo(px, py - sz); c.lineTo(px + sz * .3, py - sz * .3);
          c.lineTo(px + sz, py); c.lineTo(px + sz * .3, py + sz * .3);
          c.lineTo(px, py + sz); c.lineTo(px - sz * .3, py + sz * .3);
          c.lineTo(px - sz, py); c.lineTo(px - sz * .3, py - sz * .3);
          c.closePath(); c.fill();
        }
      }
    } else {
      // Ballistic soil/spark spray for rising slashes, claws & waves
      const count = isSmall ? 4 : 6;
      for (let i = 0; i < count; i++) {
        const lt = clamp((t - i * .03) / .72);
        if (lt <= 0 || lt >= 1) continue;
        const h1 = hash(seed + i * 6.1), h2 = hash(seed + i * 11.3);
        const px = (h1 - .45) * 74 * lt;
        const py = -12 - (44 + h2 * 42) * lt + 92 * lt * lt;
        c.globalAlpha = (1 - lt) * fade * .92;
        c.fillStyle = i % 2 === 0 ? meta.inCol : meta.spark;
        c.beginPath();
        c.arc(px, py, (2.3 + h2 * 2.6) * (1 - lt * .35), 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function effect(c, fx){
    const delay = fx.delay || 0;
    const age = fx.maxLife - fx.life;
    const meta = STYLE_FX[fx.style] || STYLE_FX.axe;

    // Stage 0: Telegraph soil crack / elemental rune before erupting
    if (age < delay) {
      const tele = fx.telegraph || 0;
      if (tele > 0 && delay - age <= tele) {
        const u = clamp(1 - (delay - age) / tele);
        drawTelegraph(c, fx, meta, u);
      }
      return;
    }

    const activeDur = Math.max(.08, fx.maxLife - delay);
    const t = clamp((age - delay) / activeDur);
    if (t <= 0 || t >= 1) return;

    const amp = reduce.matches ? 0 : 1;
    const n = frames[fx.style];
    const arch = meta.arch;
    const seed = fx.seed || 1;
    const rise = easeOutBack(clamp(t / .22));
    const emerge = easeOutCubic(clamp(t / .20));
    const fade = ease(t / .08) * (1 - ease((t - .70) / .30));
    const retract = amp ? ease((t - .76) / .24) : 0;

    // Compute Ground-Eruption + Ballistic Air-Hop + Secondary Bounce physics!
    const hopH = (meta.hop || 0) * (fx.hopMul || 1);
    const hop = computeHopMotion(t, hopH, amp);
    const hopY = hop.hopY;

    c.save();
    c.translate(fx.x, fx.y);
    c.scale(fx.flip, 1);
    if (fx.field) c.scale(fx.scale || 1, fx.scale || 1);

    // Stage 1: Ground fissure base + height-reactive contact shadow + elemental glow + shock rings!
    const baseR = spikes[fx.style] ? 38 : (arch === 'fissure' ? 46 : 33);
    const shK = clamp(1 - hopY / 92, .52, 1.0);
    c.save();
    c.globalAlpha *= fade * .34 * shK;
    c.fillStyle = '#0d131c';
    c.beginPath();
    c.ellipse(0, 2, baseR * (.80 + .20 * clamp(rise, 0, 1.08)) * shK, baseR * .31 * shK, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    // Glowing soil-split seam where the effect bursts out of the earth!
    if (arch !== 'fissure') {
      const seamA = fade * (1 - clamp(t * .95) * .55) * .72;
      if (seamA > .02) {
        c.save();
        c.globalAlpha *= seamA;
        c.fillStyle = ink;
        c.beginPath();
        c.ellipse(0, 2, baseR * .74 * clamp(emerge * 1.15), baseR * .20 * clamp(emerge * 1.15), 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = meta.ring;
        c.lineWidth = 1.9;
        c.stroke();
        c.restore();
      }
    }

    if (window.BastiCore.V7?.glow) {
      const glowPulse = 1 + .15 * Math.sin(t * 18 + seed) * amp;
      window.BastiCore.V7.glow(c, meta.glow, 0, -10 - hopY * .45, baseR * 1.48 * glowPulse, fade * (meta.glowAlpha || .32));
    }

    // Primary expanding shockwave ring on emergence
    const ringP = easeOutCubic(clamp(t / .50));
    const ringA = fade * (1 - ringP * .80) * .62 * (meta.fxAlpha || .85);
    if (ringA > .02) {
      c.save();
      c.globalAlpha *= ringA;
      c.strokeStyle = meta.ring;
      c.lineWidth = 2.4 - ringP * 1.1;
      c.beginPath();
      c.ellipse(0, 2, baseR * (.42 + .92 * ringP), baseR * .26 * (.42 + .92 * ringP), 0, 0, Math.PI * 2);
      c.stroke();
      c.restore();
    }

    // Secondary crisp ground ripple right when the bouncing effect touches down!
    if (amp && hopH > 14 && t > .52 && t < .82) {
      const bRingP = easeOutCubic(clamp((t - .52) / .30));
      const bRingA = (1 - bRingP) * fade * .46;
      if (bRingA > .02) {
        c.save();
        c.globalAlpha *= bRingA;
        c.strokeStyle = meta.inCol;
        c.lineWidth = 1.6;
        c.beginPath();
        c.ellipse(0, 2, baseR * (.40 + .70 * bRingP), baseR * .20 * (.40 + .70 * bRingP), 0, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
    }

    // Ground dust puff bursting around the fissure as the effect erupts upward!
    if (amp && t < .40 && arch !== 'lightning') {
      const du = clamp(t / .40);
      const da = ease(du / .16) * (1 - ease((du - .26) / .74)) * .46;
      stamp(c, spells[12], 0, 4 - du * 6, 70 * (.72 + .46 * du), 32 * (.72 + .34 * du), da, 0, .5, .75);
    }

    // Bright ignition star flash for lightning & celestial/bell bursts
    if (amp && t < .25 && (arch === 'lightning' || arch === 'solar' || arch === 'eclipse' || arch === 'aurora' || arch === 'bell')) {
      const fu = clamp(t / .25);
      const fa = (1 - fu) * .58 * (meta.fxAlpha || .85);
      stamp(c, spells[15], 0, -20 - hopY * .5, 76 * (.6 + .7 * fu), 70 * (.6 + .7 * fu), fa, seed + fu * .5);
    }

    // Stage 2 & 3: Ground-emerging clipped sprite + elastic hop + living secondary motion!
    c.save();
    c.globalAlpha *= (fx.strength || (meta.fxAlpha || .82));
    const sz = meta.baseSz || 84;
    // Ground-plane clip mask (y <= 5) so EVERY ground eruption genuinely grows UP out of the earth!
    const emergeOffset = (1 - emerge + .88 * retract) * sz * .92;

    if (spikes[fx.style]) {
      eruption(c, fx, t, hopY);
    }
    else if (arch === 'fissure') {
      const quakeX = amp * Math.sin(t * 64 + seed) * 3.2 * Math.max(0, 1 - t * 2.2);
      const popSc = .62 + .40 * clamp(rise, 0, 1.06);
      stamp(c, impacts[n], quakeX, 0, sz * popSc, sz * .58 * popSc, fade, (fx.lean || 0) * .4, .5, .62, 'bossImpacts');
    }
    else if (arch === 'lightning') {
      const boltFade = ease(t / .06) * (1 - ease((t - .36) / .64));
      const flicker = amp ? (.80 + .20 * Math.sin(t * 88 + seed)) : 1;
      const dropY = (1 - clamp(t / .08)) * -48 * amp - hopY * .35;
      stamp(c, impacts[n], 0, dropY, sz * 1.04, sz * 1.65, boltFade * flicker, -.20 + (fx.lean || 0) * .5, .36, .95, 'bossImpacts');
    }
    else {
      // ALL other 20 boss impact archetypes physically emerge UP out of the cracked earth and HOP!
      c.save();
      c.beginPath();
      c.rect(-sz * 1.6, -sz * 2.2, sz * 3.2, sz * 2.2 + 5);
      c.clip();

      c.translate(0, 4 + emergeOffset - hopY);
      c.scale(hop.sx, hop.sy);

      if (arch === 'flame') {
        const flickX = 1 + amp * Math.sin(t * 29 + seed) * .07;
        const flickY = 1 + amp * Math.cos(t * 24 + seed) * .08;
        const sway = amp * Math.sin(t * 21 + seed) * .085;
        c.scale(flickX, flickY);
        stamp(c, impacts[n], 0, 0, sz * .95, sz * 1.08, fade, sway + (fx.lean || 0) * .4, .5, 1, 'bossImpacts');
      }
      else if (arch === 'mushroom') {
        const bX = 1 + amp * Math.sin(t * 15 + seed) * .065;
        const bY = 1 - amp * Math.sin(t * 15 + seed) * .060;
        const sway = amp * Math.sin(t * 11 + seed) * .08;
        c.scale(bX, bY);
        stamp(c, impacts[n], 0, 0, sz, sz * .96, fade, sway + (fx.lean || 0) * .5, .5, 1, 'bossImpacts');
      }
      else if (arch === 'acid') {
        const wX = 1 + amp * Math.sin(t * 20 + seed) * .08;
        const wY = 1 + amp * Math.cos(t * 18 + seed) * .08;
        const sway = amp * Math.sin(t * 14 + seed) * .06;
        c.scale(wX, wY);
        stamp(c, impacts[n], 0, 0, sz, sz * .96, fade, sway, .5, 1, 'bossImpacts');
      }
      else if (arch === 'wave') {
        const surgeX = amp * (-10 + 24 * easeOutCubic(t));
        const pitch = amp * (-.16 + .28 * t + Math.sin(t * 16 + seed) * .04);
        stamp(c, impacts[n], surgeX, 0, sz * 1.04, sz * .96, fade, pitch, .5, 1, 'bossImpacts');
      }
      else if (arch === 'storm') {
        const jitX = amp * Math.sin(t * 48 + seed) * 2.0 * (1 - t * .5);
        stamp(c, impacts[n], jitX, 0, sz * 1.05, sz * .92, fade, (fx.lean || 0) * .5, .5, 1, 'bossImpacts');
      }
      else if (arch === 'steam') {
        const puff = .76 + .40 * easeOutCubic(t);
        const sway = amp * Math.sin(t * 10 + seed) * .06;
        stamp(c, impacts[n], 0, -4, sz * puff, sz * puff * .96, fade, sway, .5, .92, 'bossImpacts');
      }
      else if (arch === 'eclipse' || arch === 'aurora' || arch === 'solar') {
        const pulse = 1 + amp * Math.sin(t * 19 + seed) * .07;
        const rot = amp * (t * (arch === 'aurora' ? 1.5 : 1.05) * (seed % 2 > 1 ? 1 : -1));
        stamp(c, impacts[n], 0, -sz * .44, sz * pulse, sz * pulse, fade, rot, .5, .5, 'bossImpacts');
      }
      else if (arch === 'lunar') {
        const glideX = amp * (-8 + 18 * easeOutCubic(t));
        const rot = amp * (-.26 + .48 * t + Math.sin(t * 9 + seed) * .08);
        stamp(c, impacts[n], glideX, -sz * .44, sz, sz * .92, fade, rot, .5, .5, 'bossImpacts');
      }
      else if (arch === 'bell') {
        const vibX = 1 + amp * Math.sin(t * 36 + seed) * .08;
        const vibY = 1 + amp * Math.cos(t * 32 + seed) * .06;
        const grow = .82 + .34 * easeOutCubic(t);
        c.scale(vibX, vibY);
        stamp(c, impacts[n], 0, -sz * .44, sz * grow, sz * grow * .92, fade, (fx.lean || 0) * .4, .5, .5, 'bossImpacts');
      }
      else if (arch === 'voidRift') {
        const pulse = 1 + amp * Math.sin(t * 22 + seed) * .09;
        const sway = amp * Math.sin(t * 14 + seed) * .09;
        stamp(c, impacts[n], 0, -sz * .44, sz * pulse, sz * pulse, fade, sway + (fx.lean || 0), .5, .5, 'bossImpacts');
      }
      else if (arch === 'sakura' || arch === 'amber') {
        const rot = amp * (arch === 'sakura' ? t * 2.0 : Math.sin(t * 14 + seed) * .14);
        stamp(c, impacts[n], 0, -sz * .44, sz * (1 + .10 * t * amp), sz * (1 + .10 * t * amp), fade, rot + (fx.lean || 0), .5, .5, 'bossImpacts');
      }
      else {
        // Slashes & Claws (axe, khopesh, scythe, boneBite, guandao):
        // Burst straight UP out of the split ground, hop high with dynamic carve & bounce!
        const travelX = amp * (arch === 'claw' ? (1 - clamp(rise)) * 6 : (-8 + 20 * easeOutCubic(t)));
        const rot = amp * (arch === 'claw' ? ((fx.lean || 0) * .6) : ((.44 - t * .66) + (fx.lean || 0)));
        if (arch !== 'claw') c.scale(-1, 1);
        stamp(c, impacts[n], travelX, -sz * .44, sz, sz, fade, rot, .5, .5, 'bossImpacts');
      }
      c.restore();
    }
    c.restore();

    drawLivingParticles(c, fx, meta, t, fade * (meta.fxAlpha || .85));
    c.restore();
  }

  function explosion(c, fx){
    const t = fx.t, maxL = Math.max(1.2, fx.maxLife || 2.45), u = clamp(t / maxL), amp = reduce.matches ? 0 : 1;
    c.save(); c.translate(fx.x, fx.y);
    const sz = 244 * (1 - .52 * (1 - ease(t / .20)) * amp);
    if (fx.col && t < .95) {
      const rp = easeOutCubic(clamp(t / .85));
      c.save();
      c.globalAlpha = (1 - rp) * .84;
      c.strokeStyle = fx.col;
      c.lineWidth = 7 * (1 - rp * .62);
      c.beginPath(); c.arc(0, 0, 26 + rp * 185, 0, Math.PI * 2); c.stroke();
      const rp2 = easeOutCubic(clamp(t / .60));
      c.globalAlpha = (1 - rp2) * .72;
      c.strokeStyle = '#ffde71';
      c.lineWidth = 4.5 * (1 - rp2 * .65);
      c.beginPath(); c.arc(0, 0, 18 + rp2 * 130, 0, Math.PI * 2); c.stroke();
      c.restore();
    }
    if (t < 1.25) {
      c.save();
      c.globalAlpha *= .78;
      stamp(c, spells[14], 0, -44 * clamp(t / 1.15) * amp, 232, 196, ease(t / .26) * (1 - ease((t - .52) / .68)));
      stamp(c, spells[13], 0, 0, sz, sz * .9, ease(t / .06) * (1 - ease((t - .28) / .52)));
      stamp(c, spells[15], 0, 0, 178, 156, ease(t / .038) * (1 - ease(t / .28)));
      c.restore();
    }
    // Надпись «БОСС ПОВЕРЖЕН!» появляется ярко, уверенно держится ~1.7 с и мягко тает к 2.45 с
    const fadeStart = Math.max(1.25, maxL - .60);
    const labelAlpha = ease(t / .20) * (1 - ease((t - fadeStart) / Math.max(.25, maxL - fadeStart)));
    if (labelAlpha > .01) {
      const pop = 1 + .14 * Math.sin(clamp(t / .24) * Math.PI) * amp;
      const lift = 34 * easeOutCubic(u) * amp;
      c.save();
      c.translate(0, -104 - lift);
      c.scale(pop, pop);
      c.globalAlpha = labelAlpha;
      c.font = '900 24px Rubik, Nunito, sans-serif'; c.textAlign = 'center'; c.lineJoin = 'round';
      c.lineWidth = 5.5; c.strokeStyle = ink; c.fillStyle = '#ffde71';
      const label = window.BastiCore.I18N.lang === 'en' ? 'BOSS DEFEATED!' : 'БОСС ПОВЕРЖЕН!';
      c.strokeText(label, 0, 0); c.fillText(label, 0, 0);
      c.restore();
    }
    c.restore();
  }

  return {
    size, scatter, groundStrike, terrain, prepare, explosion, effect,
    pose, point, draw, rigs, reduce, projectile, windup, footing, STYLE_FX,
    canShoulder, canKick, canThrow, getMoveCfg, pickCloseMove, spawnPhysicalImpact
  };
})();
