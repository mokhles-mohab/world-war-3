// ============================================================
// state.js — كل أرقام اللعبة + المنطق الخالص
// ممنوع أي كائن THREE هنا. المواقع {x,y,z} أرقام عادية.
// ============================================================

export const D = {
  meta: { title: 'الحرب العالمية الثالثة', threeVersion: '0.160.0' },

  player: {
    hp: 100, regenDelay: 6, regenRate: 6, moveSpeed: 5.0, adsSpeedMult: 0.55,
    crouchSpeedMult: 0.5, eyeHeight: 1.65, crouchEyeHeight: 1.1, radius: 0.4,
    fovMobile: 80, fovDesktop: 75, touchSensitivity: 0.22, mouseSensitivity: 0.12,
    pitchLimit: 85, weaponSwitchTime: 0.4, pickupRadius: 1.2
  },

  weapons: [
    { id: 'rifle', name: 'الرشاش', slot: 1, auto: true, damage: 18, pellets: 1, fireInterval: 0.1,
      magSize: 30, reserveStart: 210, reserveMax: 240, reloadTime: 1.8, reloadType: 'mag',
      spreadHip: 1.6, spreadAds: 0.5, spreadPerShot: 0.35, spreadMax: 4.5,
      recoilKick: 0.9, recoilRecovery: 9.0, headshotMult: 2.0,
      falloffStart: 25, falloffEnd: 60, minDamageMult: 0.6, shieldPierce: 0,
      zoom: 1.25, ammoPerPickup: 90, color: '#2b2f36' },
    { id: 'shotgun', name: 'الشوزن', slot: 2, auto: false, damage: 11, pellets: 8, fireInterval: 0.75,
      magSize: 6, reserveStart: 48, reserveMax: 60, reloadTime: 2.6, reloadType: 'full',
      spreadHip: 7.0, spreadAds: 5.5, spreadPerShot: 0, spreadMax: 7.0,
      recoilKick: 3.5, recoilRecovery: 12.0, headshotMult: 1.5,
      falloffStart: 8, falloffEnd: 18, minDamageMult: 0.15, shieldPierce: 0,
      zoom: 1.1, ammoPerPickup: 18, color: '#4a3a2a' },
    { id: 'sniper', name: 'القناص', slot: 3, auto: false, damage: 130, pellets: 1, fireInterval: 1.4,
      magSize: 5, reserveStart: 25, reserveMax: 30, reloadTime: 2.8, reloadType: 'mag',
      spreadHip: 4.0, spreadAds: 0.02, spreadPerShot: 2.0, spreadMax: 6.0,
      recoilKick: 5.0, recoilRecovery: 6.0, headshotMult: 2.5,
      falloffStart: 100, falloffEnd: 120, minDamageMult: 0.9, shieldPierce: 0.75,
      zoom: 3.0, ammoPerPickup: 10, color: '#20303a' },
    { id: 'pistol', name: 'المسدس', slot: 4, auto: false, damage: 22, pellets: 1, fireInterval: 0.28,
      magSize: 12, reserveStart: 999, reserveMax: 999, infiniteReserve: true, reloadTime: 1.4,
      reloadType: 'mag', spreadHip: 1.8, spreadAds: 0.9, spreadPerShot: 0.5, spreadMax: 5.0,
      recoilKick: 1.2, recoilRecovery: 10.0, headshotMult: 2.0,
      falloffStart: 15, falloffEnd: 40, minDamageMult: 0.5, shieldPierce: 0,
      zoom: 1.15, ammoPerPickup: 0, color: '#2a2a30' }
  ],

  enemies: [
    { id: 'rusher', name: 'المهاجم', hp: 60, speed: 3.6, radius: 0.4, damage: 12,
      attackInterval: 1.2, attackRange: 1.8, telegraph: 0.25, score: 100,
      color: '#8a3b3b', behavior: 'seek', ranged: false, scale: 1.0 },
    { id: 'shooter', name: 'الرامي', hp: 50, speed: 2.2, radius: 0.4, damage: 8,
      attackInterval: 2.0, attackRange: 25, keepDistance: [12, 18], telegraph: 0.5,
      projectileSpeed: 35, score: 150, color: '#3b5a8a', behavior: 'keepDistance',
      ranged: true, scale: 1.0 },
    { id: 'armored', name: 'الحصني', hp: 160, speed: 1.6, radius: 0.55, damage: 22,
      attackInterval: 1.8, attackRange: 2.2, telegraph: 0.4, frontDamageMult: 0.35,
      shieldArc: 120, score: 300, color: '#4a4a52', behavior: 'seek', ranged: false, scale: 1.2 },
    { id: 'fast', name: 'الشبح', hp: 35, speed: 6.0, radius: 0.35, damage: 8,
      attackInterval: 0.8, attackRange: 1.8, telegraph: 0.15, zigzag: 1.6, score: 120,
      color: '#5a7a3b', behavior: 'zigzag', ranged: false, scale: 0.9 }
  ],

  boss: {
    id: 'tank', name: 'الدبابة', hp: 900, speed: 1.2, radius: 1.6, score: 2000, color: '#3a3a40',
    damage: 30, attackRange: 40, telegraph: 0.9, attackInterval: 3.0, scale: 1,
    cannon: { damage: 30, splashRadius: 3.5, splashMinMult: 0.3, interval: 3.0,
      projectileSpeed: 22, range: 40, telegraph: 0.9 },
    machineGun: { damage: 6, interval: 0.22, range: 20, spread: 2.0, burst: 6, burstCooldown: 2.5 },
    weakPoint: { mult: 2.0, arc: 90, side: 'back' }
  },

  waves: {
    hpMultPerWave: 0.07, dmgMultPerWave: 0.04, spawnInterval: 1.2, respawnDelay: 1.5,
    spawnTelegraph: 0.8, betweenWaveTime: 12,
    list: [
      { n: 1, name: 'طلعة فجر', rusher: 4, shooter: 0, fast: 0, armored: 0, boss: 0, maxAlive: 6 },
      { n: 2, name: 'عيون في الرمل', rusher: 5, shooter: 2, fast: 0, armored: 0, boss: 0, maxAlive: 7 },
      { n: 3, name: 'موجة غبار', rusher: 6, shooter: 3, fast: 1, armored: 0, boss: 0, maxAlive: 8 },
      { n: 4, name: 'الحديد جاي', rusher: 6, shooter: 3, fast: 3, armored: 1, boss: 0, maxAlive: 9 },
      { n: 5, name: 'ليل طويل', rusher: 8, shooter: 4, fast: 3, armored: 2, boss: 0, maxAlive: 10 },
      { n: 6, name: 'العاصفة', rusher: 8, shooter: 5, fast: 4, armored: 3, boss: 0, maxAlive: 11 },
      { n: 7, name: 'آخر خط', rusher: 10, shooter: 6, fast: 5, armored: 3, boss: 0, maxAlive: 12 },
      { n: 8, name: 'الوحش', rusher: 6, shooter: 4, fast: 2, armored: 0, boss: 1, maxAlive: 12 }
    ]
  },

  maps: [
    { id: 'port', name: 'الميناء القديم', desc: 'حاويات وممرات. مساحة للحركة، وغطا كتير.',
      size: 48, seed: 10427, difficultyMult: 1.0, fogNear: 20, fogFar: 55,
      playerStart: [0, 0, 14], playerYaw: 0,
      spawnPoints: [[-20, -20], [0, -22], [20, -20], [-22, 0], [22, 0], [0, 22]],
      palette: { ground: '#6b6b63', groundDetail: '#7d7d74', skyTop: '#24344d', skyBottom: '#8fa3b8',
        fog: '#7e8b96', sun: '#ffe9c9', sunIntensity: 1.6, ambient: '#4a5a6a', ambientIntensity: 0.55 },
      props: { crateWood: 24, crateSteel: 16, barrier: 12, barrel: 14, explosiveBarrel: 4, pipe: 8,
        building: 4, tower: 2, fence: 40, skyline: 24, rock: 6, sandbag: 0, palm: 0 } },
    { id: 'factory', name: 'المصنع المهجور', desc: 'ممرات ضيقة. الشوزن هنا بتبقى وحش.',
      size: 40, seed: 20913, difficultyMult: 1.15, fogNear: 14, fogFar: 42,
      playerStart: [0, 0, 12], playerYaw: 0,
      spawnPoints: [[-17, -17], [-6, -18], [6, -18], [17, -17], [-18, 0], [18, 0], [-17, 17], [17, 17]],
      palette: { ground: '#4a4a4a', groundDetail: '#585858', skyTop: '#1a1f2a', skyBottom: '#6b7480',
        fog: '#4a5058', sun: '#dfe6ef', sunIntensity: 1.2, ambient: '#3a4048', ambientIntensity: 0.6 },
      props: { crateWood: 10, crateSteel: 22, barrier: 18, barrel: 12, explosiveBarrel: 5, pipe: 14,
        building: 5, tower: 1, fence: 32, skyline: 18, rock: 0, sandbag: 0, palm: 0 } },
    { id: 'valley', name: 'قاعدة الوادي', desc: 'مفتوح وواسع. القناص هو الحكم.',
      size: 56, seed: 30211, difficultyMult: 1.3, fogNear: 25, fogFar: 65,
      playerStart: [0, 0, 18], playerYaw: 0,
      spawnPoints: [[-24, -24], [0, -26], [24, -24], [-26, 0], [26, 0], [0, 26]],
      palette: { ground: '#b08a5a', groundDetail: '#c29a66', skyTop: '#3b5a86', skyBottom: '#e0b884',
        fog: '#d6b98c', sun: '#fff0d0', sunIntensity: 1.9, ambient: '#8a7a5a', ambientIntensity: 0.5 },
      props: { crateWood: 12, crateSteel: 6, barrier: 8, barrel: 8, explosiveBarrel: 3, pipe: 4,
        building: 3, tower: 3, fence: 36, skyline: 14, rock: 24, sandbag: 30, palm: 10 } }
  ],

  scoring: {
    headshotMult: 1.5, waveClearBase: 250, waveClearPerWave: 250, noDamageWaveBonus: 500,
    accuracyBonusMax: 1000, mapClearBonus: 5000,
    streak: { 2: 50, 3: 100, 4: 200, 5: 400 }
  },

  pickups: { ammoDropChance: 0.15, healthDropChance: 0.1, healthAmount: 25, dropLifetime: 20,
    waveCrateAmmoMags: 3, waveCrateHealth: 40 },

  perf: { targetFps: 60, minFps: 30, maxTrianglesPerFrame: 60000, maxDrawCalls: 70,
    maxEnemiesAlive: 12, maxLights: 2, pixelRatioMobile: 1.5, pixelRatioDesktop: 2.0,
    cameraFar: 70, maxParticles: 200, maxTracers: 12, maxProjectiles: 16, textureMaxSize: 512,
    adaptive: [{ fpsBelow: 45, action: 'pixelRatio=1.0' }, { fpsBelow: 38, action: 'disableShadows' },
      { fpsBelow: 32, action: 'fogFar-=10, particles=80' }] },

  quests: {
    trackLength: 5, markerHeight: 3.5,
    rules: { defendLeaveGrace: 5, deliverCarrySpeedMult: 0.85, deliverNoAds: true },
    templates: {
      kill: { title: 'نضّف المنطقة', reward: 300 },
      headshot: { title: 'خدهم في الدماغ', reward: 400 },
      defend: { title: 'متسيبش النقطة', reward: 600 },
      deliver: { title: 'وصّل الشنطة', reward: 700 },
      survive: { title: 'انجُ', reward: 900 }
    },
    byMap: {
      port: [
        { type: 'kill', n: 8, reward: 300 },
        { type: 'headshot', n: 3, reward: 400 },
        { type: 'defend', at: [-0.42, -0.42], radius: 6, time: 45, reward: 600 },
        { type: 'deliver', from: [-0.45, 0.45], to: [0.45, 0.45], radius: 4, time: 90, reward: 700 },
        { type: 'survive', time: 45, spawnMult: 2, reward: 900 }
      ],
      factory: [
        { type: 'kill', n: 10, reward: 300 },
        { type: 'headshot', n: 4, reward: 400 },
        { type: 'defend', at: [0.35, 0.35], radius: 5, time: 45, reward: 600 },
        { type: 'deliver', from: [-0.4, -0.35], to: [0.4, -0.35], radius: 4, time: 90, reward: 700 },
        { type: 'survive', time: 50, spawnMult: 2, reward: 900 }
      ],
      valley: [
        { type: 'kill', n: 12, reward: 300 },
        { type: 'headshot', n: 5, reward: 400 },
        { type: 'defend', at: [0, 0.45], radius: 7, time: 50, reward: 600 },
        { type: 'deliver', from: [-0.45, -0.4], to: [0.45, -0.4], radius: 5, time: 90, reward: 700 },
        { type: 'survive', time: 55, spawnMult: 2, reward: 900 }
      ]
    }
  },

  bot: {
    skills: {
      easy: { aimErrorBase: 4.0, aimErrorPerM: 0.2, reaction: 0.45, thinkHz: 2, turnSpeed: 150, spreadMult: 1.4, retreatHp: 45, burst: 4 },
      mid: { aimErrorBase: 2.5, aimErrorPerM: 0.12, reaction: 0.28, thinkHz: 4, turnSpeed: 220, spreadMult: 1.0, retreatHp: 35, burst: 6 },
      hard: { aimErrorBase: 1.4, aimErrorPerM: 0.07, reaction: 0.16, thinkHz: 6, turnSpeed: 300, spreadMult: 0.8, retreatHp: 30, burst: 8 }
    },
    perception: { viewRange: 40, fov: 100, memoryTime: 1.5 },
    decisions: [
      { state: 'retreat', score: 100 }, { state: 'reload', score: 80 }, { state: 'cover', score: 70 },
      { state: 'engage', score: 60 }, { state: 'objective', score: 45 }, { state: 'patrol', score: 10 }
    ],
    hysteresis: { minStateTime: 0.6, switchMargin: 8 },
    threatWeight: { rusher: 1.4, fast: 1.3, shooter: 1.0, armored: 0.8, tank: 1.2 },
    weapons: { closeRange: 8, longRange: 25 },
    burstGap: 0.35,
    stuck: { minMove: 0.5, window: 1.5, escapeTime: 1.0 }
  },

  content: {
    waveNames: ['طلعة فجر', 'عيون في الرمل', 'موجة غبار', 'الحديد جاي', 'ليل طويل', 'العاصفة', 'آخر خط', 'الوحش'],
    hints: ['جامد. كمّل كده.', 'الموجة دي عدّت أسرع من اللي قبلها.', 'خلّي عينك على الذخيرة.',
      'الدرع بيحمي من قدام بس. لُف حواليه.', 'القناص بيخلّص الحصني في طلقتين.',
      'الشوزن للقريب. متضيّعش بيها من بعيد.', 'لو الصحة قلّت، استخبى ٦ ثواني وهترجع.',
      'البرميل الأحمر بينفجر. خلّي العدو جنبه.', 'الرامي بيلمّح قبل ما يضرب. اتغطى.',
      'الشبح سريع، بس ضعيف. رشّة واحدة تكفيه.', 'متقفش في نص الشارع.',
      'الموجة اللي جاية فيها حديد. جهّز القناص.', 'خلصت نص الخريطة. كمّل.',
      'آخر موجة. متخليش حد يقرّب.', 'النتيجة دي أحسن من اللي قبلها.'],
    streaks: ['اتنين ورا بعض', 'تلاتة', 'أربعة', 'خمسة. جامد', 'مسحتها'],
    victory: ['خلصت. الخريطة بقت تحت السيطرة، والوحدة طلعت منها كاملة.',
      'آخر موجة عدّت. العدو انسحب، وأنت لسه واقف.',
      'الخريطة اتمسحت. تقريرك رايح للقيادة، وفيه رقم واحد بس: نجحت.'],
    victoryPerfect: 'ولا خدشة. الخريطة اتمسحت من غير ما تخسر نقطة صحة.',
    defeat: ['الصحة خلصت. الوحدة اتكسرت، والعدو خد الأرض.',
      'الذخيرة خلصت في أسوأ وقت. حصل اللي كان متوقع.',
      'الموجة كانت أكبر من التجهيز. جرّب تاني بخطة تانية.',
      'وقفت في نص الشارع مرة كتير.']
  }
};

// ---------- أدوات ----------
export const STEP = 1 / 60;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
export const distXZ = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function weaponById(id) { return D.weapons.find((w) => w.id === id) || D.weapons[0]; }
export function enemyDef(type) { return type === 'tank' ? D.boss : D.enemies.find((e) => e.id === type); }
export function mapById(id) { return D.maps.find((m) => m.id === id) || D.maps[0]; }

// زاوية مختصرة في المدى [-PI, PI]
export function angDiff(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// ============================================================
// توليد الخريطة — بذرة ثابتة، نفس الشكل كل مرة
// ============================================================

const PROP_DEF = {
  crateWood: { hw: 0.6, hd: 0.6, h: 1.2, kind: 'box', solid: true },
  crateSteel: { hw: 0.8, hd: 0.6, h: 1.2, kind: 'box', solid: true },
  barrier: { hw: 1.5, hd: 0.25, h: 1.1, kind: 'box', solid: true },
  sandbag: { hw: 0.45, hd: 0.25, h: 1.05, kind: 'box', solid: true },
  barrel: { r: 0.38, h: 1.05, kind: 'circ', solid: true },
  explosiveBarrel: { r: 0.38, h: 1.05, kind: 'circ', solid: true, explosive: true },
  pipe: { r: 0.25, h: 0.5, kind: 'circ', solid: true, low: true },
  rock: { r: 1.0, h: 1.5, kind: 'circ', solid: true },
  building: { hw: 4, hd: 4, h: 5, kind: 'box', solid: true },
  tower: { hw: 1.3, hd: 1.3, h: 3.2, kind: 'box', solid: true },
  palm: { r: 0.3, h: 4.2, kind: 'circ', solid: true }
};

function near(a, b, d) { return Math.hypot(a[0] - b[0], a[1] - b[1]) < d; }

function overlapCollider(c, px, pz, pad) {
  if (c.kind === 'box') return Math.abs(px - c.x) < c.hw + pad && Math.abs(pz - c.z) < c.hd + pad;
  return Math.hypot(px - c.x, pz - c.z) < c.r + pad;
}

export function buildMap(def) {
  const rng = mulberry32(def.seed);
  const colliders = [];
  const props = []; // للرسم: {type,x,z,rot,scale}
  const half = def.size / 2;
  const counts = Object.assign({}, def.props);
  const types = Object.keys(PROP_DEF).filter((t) => (counts[t] || 0) > 0);
  const order = [];
  for (const t of types) for (let i = 0; i < counts[t]; i++) order.push(t);
  // خلط ثابت
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }

  let placed = 0;
  const step = def.id === 'factory' ? 4 : 4.5;
  for (let x = -half + 4; x <= half - 4 && placed < order.length; x += step) {
    for (let z = -half + 4; z <= half - 4 && placed < order.length; z += step) {
      if (rng() > 0.9) continue;
      const type = order[placed];
      const P = PROP_DEF[type];
      const px = x + (rng() - 0.5) * (step * 0.55);
      const pz = z + (rng() - 0.5) * (step * 0.55);
      const rot = rng() < 0.5 ? 0 : Math.PI / 2;
      const sc = type === 'rock' ? 0.7 + rng() * 0.9 : 1;

      // قواعد إجبارية
      if (near([px, pz], [def.playerStart[0], def.playerStart[2]], 5.5)) continue;
      if (def.spawnPoints.some((s) => near([px, pz], s, 4.5))) continue;

      const c = P.kind === 'box'
        ? { t: 'box', x: px, z: pz, hw: (rot ? P.hd : P.hw) * (type === 'rock' ? sc : 1),
            hd: (rot ? P.hw : P.hd) * (type === 'rock' ? sc : 1), y: 0, h: P.h, prop: type }
        : { t: 'circ', x: px, z: pz, r: P.r * sc, y: 0, h: P.h, prop: type };
      if (P.explosive) c.explosive = true;

      // مسافة بين القطع (ممر ١.٤م على الأقل)
      let clash = false;
      for (const o of colliders) {
        const need = (c.t === 'box' ? Math.max(c.hw, c.hd) : c.r) + (o.t === 'box' ? Math.max(o.hw, o.hd) : o.r) + 0.55;
        if (Math.hypot(c.x - o.x, c.z - o.z) < need) { clash = true; break; }
      }
      if (clash) continue;

      colliders.push(c);
      props.push({ type, x: px, z: pz, rot, scale: sc, h: P.h, r: P.r, hw: P.hw, hd: P.hd });
      placed++;
    }
  }

  // سور المحيط
  const fence = [];
  for (let s = -half; s <= half; s += 2.2) {
    fence.push({ x: s, z: -half, rot: 0 });
    fence.push({ x: s, z: half, rot: 0 });
    fence.push({ x: -half, z: s, rot: Math.PI / 2 });
    fence.push({ x: half, z: s, rot: Math.PI / 2 });
  }
  return { colliders, props, fence, half };
}

// ============================================================
// التصادم والرؤية
// ============================================================

export function blockedAt(colliders, x, z, r) {
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.dead) continue;
    if (c.t === 'box') {
      const cx = clamp(x, c.x - c.hw, c.x + c.hw);
      const cz = clamp(z, c.z - c.hd, c.z + c.hd);
      if ((x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) return c;
    } else {
      const dx = x - c.x, dz = z - c.z;
      const rr = c.r + r;
      if (dx * dx + dz * dz < rr * rr) return c;
    }
  }
  return null;
}

// حركة بدايرة + انزلاق على الحواجز
export function moveCircle(colliders, pos, dx, dz, r) {
  if (dx) {
    const nx = pos.x + dx;
    if (!blockedAt(colliders, nx, pos.z, r)) pos.x = nx;
  }
  if (dz) {
    const nz = pos.z + dz;
    if (!blockedAt(colliders, pos.x, nz, r)) pos.z = nz;
  }
}

// خط نظر: هل فيه حاجز بين نقطتين؟ (ارتفاع الحاجز لازم يعدّي النطاق)
export function segBlocked(colliders, x1, z1, x2, z2, yTop, yBot) {
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  if (len < 0.0001) return false;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.dead) continue;
    if (c.y >= yTop || c.y + c.h <= yBot) continue; // واطي أو عالي: مش بيحجب
    if (c.t === 'box') {
      const hw = c.hw, hd = c.hd;
      let tmin = 0, tmax = 1;
      // محور x
      if (Math.abs(dx) < 1e-6) { if (x1 < c.x - hw || x1 > c.x + hw) continue; }
      else {
        let t1 = (c.x - hw - x1) / dx, t2 = (c.x + hw - x1) / dx;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-6) { if (z1 < c.z - hd || z1 > c.z + hd) continue; }
      else {
        let t1 = (c.z - hd - z1) / dz, t2 = (c.z + hd - z1) / dz;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin <= tmax && tmax > 0 && tmin < 1) return true;
    } else {
      const fx = x1 - c.x, fz = z1 - c.z;
      const a = dx * dx + dz * dz;
      const b = 2 * (fx * dx + fz * dz);
      const cc = fx * fx + fz * fz - c.r * c.r;
      const disc = b * b - 4 * a * cc;
      if (disc < 0) continue;
      const s = Math.sqrt(disc);
      const t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a);
      if ((t1 >= 0 && t1 <= 1) || (t2 >= 0 && t2 <= 1)) return true;
    }
  }
  return false;
}

// راي على العالم: بيرجّع t (المسافة على اتجاه الوحدة) أو Infinity
export function rayWorld(colliders, ox, oy, oz, dx, dy, dz, maxT) {
  let best = maxT;
  // الأرض
  if (dy < -1e-6) {
    const t = -oy / dy;
    if (t > 0 && t < best) best = t;
  }
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.dead) continue;
    if (c.t === 'box') {
      let tmin = 0, tmax = best;
      // x
      if (Math.abs(dx) < 1e-6) { if (ox < c.x - c.hw || ox > c.x + c.hw) continue; }
      else {
        let t1 = (c.x - c.hw - ox) / dx, t2 = (c.x + c.hw - ox) / dx;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      // y
      if (Math.abs(dy) < 1e-6) { if (oy < c.y || oy > c.y + c.h) continue; }
      else {
        let t1 = (c.y - oy) / dy, t2 = (c.y + c.h - oy) / dy;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      // z
      if (Math.abs(dz) < 1e-6) { if (oz < c.z - c.hd || oz > c.z + c.hd) continue; }
      else {
        let t1 = (c.z - c.hd - oz) / dz, t2 = (c.z + c.hd - oz) / dz;
        if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
        tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmin > 0 && tmin < best) best = tmin;
    } else {
      const a = dx * dx + dz * dz;
      if (a < 1e-9) continue;
      const fx = ox - c.x, fz = oz - c.z;
      const b = 2 * (fx * dx + fz * dz);
      const cc = fx * fx + fz * fz - c.r * c.r;
      const disc = b * b - 4 * a * cc;
      if (disc < 0) continue;
      const s = Math.sqrt(disc);
      let t = (-b - s) / (2 * a);
      if (t < 0) t = (-b + s) / (2 * a);
      if (t <= 0 || t >= best) continue;
      const hy = oy + dy * t;
      if (hy < c.y || hy > c.y + c.h) continue;
      best = t;
    }
  }
  return best;
}

// راي على كورة (راس أو جسم عدو)
function raySphere(ox, oy, oz, dx, dy, dz, cx, cy, cz, r) {
  const fx = ox - cx, fy = oy - cy, fz = oz - cz;
  const b = 2 * (fx * dx + fy * dy + fz * dz);
  const c = fx * fx + fy * fy + fz * fz - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return -1;
  const s = Math.sqrt(disc);
  let t = (-b - s) / 2;
  if (t < 0) t = (-b + s) / 2;
  return t > 0 ? t : -1;
}

// ============================================================
// إنشاء الحالة
// ============================================================

export function createState(mapId, opts = {}) {
  const def = mapById(mapId);
  const world = buildMap(def);
  const rng = mulberry32(def.seed * 7 + 13);
  const start = { x: def.playerStart[0], y: 0, z: def.playerStart[2] };
  const ammo = {};
  for (const w of D.weapons) ammo[w.id] = [w.magSize, w.reserveStart];

  const quests = D.quests.byMap[def.id].map((q, i) => makeQuest(q, i, def, D.quests.templates[q.type]));
  if (quests.length) quests[0].state = 'active';

  return {
    tick: 0, time: 0, phase: 'playing', rng,
    mapId: def.id, mapSize: def.size,
    colliders: world.colliders, props: world.props, fence: world.fence,
    players: {
      p1: {
        id: 'p1', pos: start, yaw: def.playerYaw || 0, pitch: 0,
        hp: D.player.hp, weapon: 'rifle', ammo, alive: true, isBot: false,
        bloom: 0, fireCd: 0, reloadT: 0, switchT: 0, lastHit: -99, crouch: false, recoil: 0,
        ads: false, carrying: false, moving: 0, bob: 0
      }
    },
    enemies: [], projectiles: [], pickups: [], events: [],
    waves: { index: 0, active: false, restT: 3, queue: [], spawnT: 0, maxAlive: 6,
      total: 0, killed: 0, name: '', dmgTaken: 0 },
    quests: { list: quests, current: 0 },
    score: { total: 0, kills: 0, headshots: 0, shots: 0, hits: 0, streak: 0, lastKill: -99 },
    bot: { enabled: !!opts.bot, level: opts.botLevel || 'mid', state: 'patrol', stateT: 0,
      thinkT: 0, targetId: null, seenAt: 0, burstLeft: 0, burstT: 0, escT: 0, escDir: 0,
      lastPos: { x: start.x, z: start.z }, stuckT: 0, strafeT: 0, strafeDir: 1, fireHeld: 0 },
    settings: { quality: opts.quality || 'auto', sens: 1 },
    outcome: null, ended: false
  };
}

function makeQuest(q, i, def, tpl) {
  const S = def.size;
  const o = {
    index: i, type: q.type, title: tpl.title, reward: q.reward || tpl.reward,
    need: 0, progress: 0, state: i === 0 ? 'active' : 'locked', grace: 0,
    radius: q.radius || 4, time: q.time || 45, spawnMult: q.spawnMult || 1,
    carrying: false, carryT: 0
  };
  if (q.type === 'kill' || q.type === 'headshot') { o.need = q.n; o.desc = q.type === 'kill' ? `اقتل ${q.n} أعداء` : `${q.n} هيدشوت`; }
  if (q.type === 'defend') {
    o.need = o.time; o.worldAt = { x: q.at[0] * S, z: q.at[1] * S };
    o.desc = `اقف في النقطة ${q.time} ثانية`;
  }
  if (q.type === 'deliver') {
    o.worldFrom = { x: q.from[0] * S, z: q.from[1] * S };
    o.worldTo = { x: q.to[0] * S, z: q.to[1] * S };
    o.need = 1; o.desc = 'خد الصندوق ووصّله للنقطة الخضرا';
  }
  if (q.type === 'survive') { o.need = o.time; o.desc = `استحمل ${q.time} ثانية والعدو بيطلع مضاعف`; }
  return o;
}

// ============================================================
// اللاعب: حركة، تصويب، سلاح
// ============================================================

export function currentWeapon(p) { return weaponById(p.weapon); }
export function magOf(p, id) { return p.ammo[id] ? p.ammo[id][0] : 0; }
export function resOf(p, id) { return p.ammo[id] ? p.ammo[id][1] : 0; }

function startReload(S, p) {
  const w = currentWeapon(p);
  if (p.reloadT > 0 || p.switchT > 0) return;
  const a = p.ammo[w.id];
  if (a[0] >= w.magSize) return;
  if (!w.infiniteReserve && a[1] <= 0) return;
  p.reloadT = w.reloadTime;
  S.events.push({ t: 'reload', w: w.id });
}

function finishReload(p) {
  const w = currentWeapon(p);
  const a = p.ammo[w.id];
  const need = w.magSize - a[0];
  if (w.infiniteReserve) { a[0] = w.magSize; return; }
  const take = Math.min(need, a[1]);
  a[0] += take; a[1] -= take;
}

export function switchWeapon(S, p, id) {
  if (!p.ammo[id] || p.weapon === id || p.switchT > 0) return;
  p.weapon = id; p.switchT = D.player.weaponSwitchTime; p.reloadT = 0;
  S.events.push({ t: 'switch', w: id });
}

export function cycleWeapon(S, p) {
  const ids = D.weapons.map((w) => w.id);
  const i = ids.indexOf(p.weapon);
  for (let k = 1; k <= ids.length; k++) {
    const id = ids[(i + k) % ids.length];
    if (p.ammo[id]) { switchWeapon(S, p, id); return; }
  }
}

function updatePlayer(S, p, inp, dt) {
  if (!p.alive) return;
  const t = S.time;

  // ---- بص ----
  p.yaw -= inp.dYaw || 0;
  p.pitch = clamp(p.pitch - (inp.dPitch || 0), -rad(D.player.pitchLimit), rad(D.player.pitchLimit));
  if (p.yaw > Math.PI) p.yaw -= Math.PI * 2;
  if (p.yaw < -Math.PI) p.yaw += Math.PI * 2;

  // ---- قرفصاء / تصويب ----
  p.crouch = !!inp.crouch;
  const carrying = !!p.carrying;
  const w = currentWeapon(p);
  p.ads = !!inp.ads && !carrying && p.reloadT <= 0;

  // ---- حركة ----
  const mx = clamp(inp.mx || 0, -1, 1);
  const mz = clamp(inp.mz || 0, -1, 1);
  const mag = Math.min(1, Math.hypot(mx, mz));
  let speed = D.player.moveSpeed;
  if (p.crouch) speed *= D.player.crouchSpeedMult;
  if (p.ads) speed *= D.player.adsSpeedMult;
  if (carrying) speed *= D.quests.rules.deliverCarrySpeedMult;
  p.moving = mag > 0.05 ? mag : 0;

  if (mag > 0.05) {
    const fwdX = -Math.sin(p.yaw), fwdZ = -Math.cos(p.yaw);
    const rgtX = Math.cos(p.yaw), rgtZ = -Math.sin(p.yaw);
    const nx = (mx / (mag || 1)), nz = (mz / (mag || 1));
    const vx = (fwdX * nz + rgtX * nx) * speed * mag;
    const vz = (fwdZ * nz + rgtZ * nx) * speed * mag;
    moveCircle(S.colliders, p.pos, vx * dt, vz * dt, D.player.radius);
    p.bob += dt * 9 * mag;
  } else {
    p.bob += dt * 1.5;
  }
  const lim = S.mapSize / 2 - 0.6;
  p.pos.x = clamp(p.pos.x, -lim, lim);
  p.pos.z = clamp(p.pos.z, -lim, lim);

  // ---- ارتداد وانتشار ----
  if (p.recoil > 0) {
    const rec = Math.min(p.recoil, rad(w.recoilRecovery) * dt);
    p.pitch -= rec; p.recoil -= rec;
  }
  p.bloom = Math.max(0, p.bloom - w.recoilRecovery * 0.35 * dt);
  if (p.fireCd > 0) p.fireCd -= dt;
  if (p.switchT > 0) p.switchT -= dt;

  // ---- تلقيم ----
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) { p.reloadT = 0; finishReload(p); S.events.push({ t: 'reloadDone', w: w.id }); }
  }

  // ---- أوامر ----
  if (inp.reload) startReload(S, p);
  if (inp.cycle) cycleWeapon(S, p);
  if (inp.slot) { const ww = D.weapons[inp.slot - 1]; if (ww) switchWeapon(S, p, ww.id); }

  // ---- ضرب ----
  const canFire = p.fireCd <= 0 && p.reloadT <= 0 && p.switchT <= 0;
  if (inp.fire && canFire) {
    if (p.ammo[w.id][0] > 0) fire(S, p, w);
    else if (inp.firePressed) { S.events.push({ t: 'dry', w: w.id }); startReload(S, p); }
  }
  // تلقيم تلقائي لما المخزن يفضى
  if (p.ammo[w.id][0] <= 0 && p.reloadT <= 0 && p.switchT <= 0) startReload(S, p);

  // ---- رجوع الصحة ----
  if (t - p.lastHit > D.player.regenDelay && p.hp < D.player.hp) {
    p.hp = Math.min(D.player.hp, p.hp + D.player.regenRate * dt);
  }
}

// الضرر حسب التصميم: ضعف مسافة + هيدشوت + درع + ضهر
export function damageOf(w, dist, isHead, isBack, type) {
  const t = clamp((dist - w.falloffStart) / (w.falloffEnd - w.falloffStart), 0, 1);
  let d = w.damage * lerp(1, w.minDamageMult, t);
  if (isHead) d *= w.headshotMult;
  if (type === 'armored' && !isBack) d *= 0.35 + (1 - 0.35) * (w.shieldPierce || 0);
  if (type === 'tank' && isBack) d *= D.boss.weakPoint.mult;
  return Math.round(d);
}

function isBehind(e, fromX, fromZ) {
  const dx = fromX - e.pos.x, dz = fromZ - e.pos.z;
  const toShooter = Math.atan2(-dx, -dz);
  const a = Math.abs(angDiff(toShooter, e.yaw));
  const arc = e.type === 'tank' ? D.boss.weakPoint.arc : (enemyDef(e.type).shieldArc || 120);
  return a > rad(arc / 2);
}

function fire(S, p, w) {
  const a = p.ammo[w.id];
  a[0]--;
  p.fireCd = w.fireInterval;
  p.bloom = Math.min(w.spreadMax, p.bloom + w.spreadPerShot);
  const kick = rad(w.recoilKick) * (p.ads ? 0.6 : 1);
  p.pitch += kick; p.recoil = (p.recoil || 0) + kick;
  S.score.shots++;

  const eyeY = p.pos.y + (p.crouch ? D.player.crouchEyeHeight : D.player.eyeHeight);
  const ox = p.pos.x, oy = eyeY, oz = p.pos.z;
  const jit = p.jitter || 0;
  const baseYaw = p.yaw + (jit ? (Math.random() * 2 - 1) * jit : 0);
  const basePitch = p.pitch + (jit ? (Math.random() * 2 - 1) * jit : 0);
  S.events.push({ t: 'shot', w: w.id, by: p.id });

  let anyHit = false;
  for (let i = 0; i < w.pellets; i++) {
    const sp = rad(p.ads ? w.spreadAds : w.spreadHip + p.bloom);
    const yaw = baseYaw + (Math.random() - 0.5) * 2 * sp;
    const pitch = basePitch + (Math.random() - 0.5) * 2 * sp;
    const dx = -Math.sin(yaw) * Math.cos(pitch);
    const dy = Math.sin(pitch);
    const dz = -Math.cos(yaw) * Math.cos(pitch);

    // أقرب عدو
    let bestT = Infinity, bestE = null, bestHead = false;
    for (const e of S.enemies) {
      if (e.state === 'dead' || e.state === 'spawning') continue;
      const def = enemyDef(e.type);
      const sc = def.scale || 1;
      const chestY = e.pos.y + 1.15 * sc;
      const headY = e.pos.y + 1.85 * sc;
      const tBody = raySphere(ox, oy, oz, dx, dy, dz, e.pos.x, chestY, e.pos.z, (def.radius || 0.4) + 0.22);
      const tHead = raySphere(ox, oy, oz, dx, dy, dz, e.pos.x, headY, e.pos.z, 0.2 * sc);
      let tt = -1, head = false;
      if (tHead > 0 && (tBody < 0 || tHead <= tBody + 0.05)) { tt = tHead; head = true; }
      else if (tBody > 0) { tt = tBody; head = false; }
      if (tt > 0 && tt < bestT) { bestT = tt; bestE = e; bestHead = head; }
    }

    const tWorld = rayWorld(S.colliders, ox, oy, oz, dx, dy, dz, 140);
    const endT = Math.min(bestT, tWorld, 140);
    const ex = ox + dx * endT, ey = oy + dy * endT, ez = oz + dz * endT;

    if (bestE && bestT <= tWorld) {
      const back = isBehind(bestE, ox, oz);
      const dmg = damageOf(w, bestT, bestHead, back, bestE.type);
      applyDamage(S, bestE, dmg, bestHead, p);
      anyHit = true;
      S.events.push({ t: 'impact', x: ex, y: ey, z: ez, enemy: true });
    } else {
      S.events.push({ t: 'impact', x: ex, y: ey, z: ez, enemy: false });
      for (const c of S.colliders) {
        if (!c.explosive || c.dead) continue;
        if (Math.hypot(c.x - ex, c.z - ez) < (c.r || 0.4) + 0.35) explodeBarrel(S, c);
      }
    }
    S.events.push({ t: 'tracer', x1: ox, y1: oy - 0.12, z1: oz, x2: ex, y2: ey, z2: ez });
  }
  if (anyHit) S.score.hits++;
}

export function applyDamage(S, e, dmg, head, by) {
  if (e.state === 'dead') return;
  e.hp -= dmg;
  e.flash = 0.12;
  S.events.push({ t: 'enemyHit', x: e.pos.x, y: e.pos.y + 1.4, z: e.pos.z, dmg, head, type: e.type });
  if (e.hp <= 0) killEnemy(S, e, head);
  else if (dmg > 40) { e.state = 'stagger'; e.timer = 0.18; }
}

function killEnemy(S, e, head) {
  e.state = 'dead'; e.deadT = 0; e.hp = 0;
  const def = enemyDef(e.type);
  let pts = def.score || 100;
  if (head) { pts = Math.round(pts * D.scoring.headshotMult); S.score.headshots++; }
  addScore(S, pts);
  S.score.kills++;
  S.waves.killed++;
  S.score.streak++;
  S.score.lastKill = S.time;
  const st = D.scoring.streak[Math.min(5, S.score.streak)];
  if (S.score.streak >= 2 && st) { addScore(S, st); S.events.push({ t: 'streak', n: S.score.streak }); }
  S.events.push({ t: 'kill', x: e.pos.x, y: e.pos.y + 1.4, z: e.pos.z, type: e.type, head });

  // إسقاط
  const r = S.rng();
  if (r < D.pickups.ammoDropChance) dropPickup(S, 'ammo', e.pos.x, e.pos.z);
  else if (r < D.pickups.ammoDropChance + D.pickups.healthDropChance) dropPickup(S, 'health', e.pos.x, e.pos.z);

  questEvent(S, 'kill', head);
  if (e.type === 'tank') S.events.push({ t: 'bossDead' });
}

export function addScore(S, pts) { S.score.total += pts; }

function dropPickup(S, kind, x, z) {
  S.pickups.push({ id: 'k' + (S.tick + Math.floor(S.rng() * 1e6)), kind, x, z,
    y: 0.4, ttl: D.pickups.dropLifetime, spin: 0 });
}

export function hurtPlayer(S, dmg, fromX, fromZ) {
  const p = S.players.p1;
  if (!p.alive || S.phase !== 'playing') return;
  p.hp -= dmg;
  p.lastHit = S.time;
  S.waves.dmgTaken += dmg;
  S.events.push({ t: 'hurt', dmg, hp: p.hp });
  if (p.hp <= 0) {
    p.hp = 0; p.alive = false;
    S.events.push({ t: 'death' });
    endGame(S, false);
  }
}

export function endGame(S, win) {
  if (S.ended) return;
  S.ended = true;
  S.phase = 'over';
  S.outcome = win ? 'victory' : 'defeat';
  const acc = S.score.shots ? S.score.hits / S.score.shots : 0;
  S.score.accuracy = Math.round(acc * 100);
  if (win) S.score.total += D.scoring.mapClearBonus + Math.round(acc * D.scoring.accuracyBonusMax);
  S.events.push({ t: win ? 'victory' : 'defeat' });
}

// ============================================================
// الأعداء
// ============================================================

function spawnEnemy(S, type) {
  const pts = mapById(S.mapId).spawnPoints;
  let idx = Math.floor(S.rng() * pts.length);
  if (S.lastSpawn === idx) idx = (idx + 1) % pts.length;
  S.lastSpawn = idx;
  const sp = pts[idx];
  const def = enemyDef(type);
  const wave = S.waves.index;
  const hpMult = 1 + D.waves.hpMultPerWave * (wave - 1);
  const dmgMult = 1 + D.waves.dmgMultPerWave * (wave - 1);
  const mapMult = mapById(S.mapId).difficultyMult;
  const e = {
    id: 'e' + (S.tick + '_' + Math.floor(S.rng() * 1e6)),
    type, pos: { x: sp[0], y: 0, z: sp[1] }, yaw: 0,
    hp: Math.round((def.hp || 100) * hpMult * mapMult), maxHp: 1,
    state: 'spawning', timer: D.waves.spawnTelegraph, atkCd: 0.6 + S.rng() * 0.8,
    dmgMult, zig: S.rng() * 6.28, flash: 0, deadT: 0, strafe: S.rng() < 0.5 ? 1 : -1,
    mgBurst: 0, mgT: 0
  };
  e.maxHp = e.hp;
  S.enemies.push(e);
  S.events.push({ t: 'spawn', x: sp[0], z: sp[1], type });
}

function enemySees(S, e) {
  const p = S.players.p1;
  if (!p.alive) return false;
  const d = distXZ(e.pos, p.pos);
  if (d > 45) return false;
  return !segBlocked(S.colliders, e.pos.x, e.pos.z, p.pos.x, p.pos.z, 1.7, 1.0);
}

function enemyMove(S, e, vx, vz, dt) {
  moveCircle(S.colliders, e.pos, vx * dt, vz * dt, enemyDef(e.type).radius || 0.4);
  const lim = S.mapSize / 2 - 0.8;
  e.pos.x = clamp(e.pos.x, -lim, lim);
  e.pos.z = clamp(e.pos.z, -lim, lim);
}

function updateEnemies(S, dt) {
  const p = S.players.p1;
  for (let i = S.enemies.length - 1; i >= 0; i--) {
    const e = S.enemies[i];
    const def = enemyDef(e.type);
    if (e.flash > 0) e.flash -= dt;

    if (e.state === 'dead') {
      e.deadT += dt;
      if (e.deadT > 1.1) S.enemies.splice(i, 1);
      continue;
    }
    if (e.state === 'spawning') {
      e.timer -= dt;
      if (e.timer <= 0) { e.state = 'seek'; }
      continue;
    }
    if (e.type === 'tank') { updateBoss(S, e, dt); continue; }

    const dist = distXZ(e.pos, p.pos);
    const sees = enemySees(S, e);
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
    const len = Math.max(0.001, Math.hypot(dx, dz));
    const ux = dx / len, uz = dz / len;

    // دوران ناحية اللاعب
    const wantYaw = Math.atan2(-dx, -dz);
    e.yaw += clamp(angDiff(wantYaw, e.yaw), -rad(220) * dt, rad(220) * dt);

    if (e.state === 'stagger') {
      e.timer -= dt;
      if (e.timer <= 0) e.state = 'seek';
      continue;
    }
    if (e.state === 'windup') {
      e.timer -= dt;
      if (e.timer <= 0) {
        // الضربة
        if (def.ranged) {
          if (sees && dist < def.attackRange) {
            spawnProjectile(S, e, p, def.damage * e.dmgMult, def.projectileSpeed || 30, 0);
          }
        } else if (dist <= def.attackRange * 1.25 && sees) {
          hurtPlayer(S, def.damage * e.dmgMult, e.pos.x, e.pos.z);
        }
        e.state = 'seek'; e.atkCd = def.attackInterval;
      }
      continue;
    }
    if (e.atkCd > 0) e.atkCd -= dt;

    // حركة حسب السلوك
    if (def.ranged) {
      const [near, far] = def.keepDistance;
      let vx = 0, vz = 0;
      if (dist > far) { vx = ux; vz = uz; }
      else if (dist < near) { vx = -ux; vz = -uz; }
      else { vx = -uz * e.strafe; vz = ux * e.strafe; }
      const sp = def.speed;
      enemyMove(S, e, vx * sp, vz * sp, dt);
      if (dist < def.attackRange && sees && e.atkCd <= 0) { e.state = 'windup'; e.timer = def.telegraph; }
    } else if (def.behavior === 'zigzag') {
      e.zig += dt * 3.2;
      const side = Math.sin(e.zig) * 1.6;
      const vx = ux * def.speed + (-uz) * side;
      const vz = uz * def.speed + (ux) * side;
      enemyMove(S, e, vx, vz, dt);
      if (dist <= def.attackRange && sees && e.atkCd <= 0) { e.state = 'windup'; e.timer = def.telegraph; }
    } else {
      enemyMove(S, e, ux * def.speed, uz * def.speed, dt);
      if (dist <= def.attackRange && sees && e.atkCd <= 0) { e.state = 'windup'; e.timer = def.telegraph; }
    }
  }
  // تفريق بسيط عشان ميتكدسوش
  for (let i = 0; i < S.enemies.length; i++) {
    const a = S.enemies[i];
    if (a.state === 'dead') continue;
    for (let j = i + 1; j < S.enemies.length; j++) {
      const b = S.enemies[j];
      if (b.state === 'dead') continue;
      const d = distXZ(a.pos, b.pos);
      const min = (enemyDef(a.type).radius || 0.4) + (enemyDef(b.type).radius || 0.4);
      if (d < min && d > 0.0001) {
        const push = (min - d) * 0.5;
        const nx = (a.pos.x - b.pos.x) / d, nz = (a.pos.z - b.pos.z) / d;
        moveCircle(S.colliders, a.pos, nx * push, nz * push, enemyDef(a.type).radius || 0.4);
        moveCircle(S.colliders, b.pos, -nx * push, -nz * push, enemyDef(b.type).radius || 0.4);
      }
    }
  }
}

function updateBoss(S, e, dt) {
  const p = S.players.p1;
  const def = D.boss;
  const dist = distXZ(e.pos, p.pos);
  const sees = enemySees(S, e);
  const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const ux = dx / len, uz = dz / len;
  const wantYaw = Math.atan2(-dx, -dz);
  e.yaw += clamp(angDiff(wantYaw, e.yaw), -rad(55) * dt, rad(55) * dt);

  if (e.state === 'windup') {
    e.timer -= dt;
    if (e.timer <= 0) {
      if (sees) spawnProjectile(S, e, p, def.cannon.damage * e.dmgMult, def.cannon.projectileSpeed, def.cannon.splashRadius);
      e.state = 'seek'; e.atkCd = def.cannon.interval;
    }
    return;
  }
  if (e.atkCd > 0) e.atkCd -= dt;
  if (e.mgT > 0) {
    e.mgT -= dt;
    if (e.mgT <= 0 && e.mgBurst > 0 && sees && dist < def.machineGun.range) {
      e.mgBurst--;
      e.mgT = def.machineGun.interval;
      const sp = rad(def.machineGun.spread);
      const yaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 2 * sp;
      spawnProjectile(S, e, p, def.machineGun.damage * e.dmgMult, 60, 0, yaw);
    }
  }
  // حركة: يقرّب لحد 20م وبعدها يلف حوالين
  if (dist > 20) enemyMove(S, e, ux * def.speed, uz * def.speed, dt);
  else if (dist < 12) enemyMove(S, e, -ux * def.speed * 0.6, -uz * def.speed * 0.6, dt);
  else enemyMove(S, e, -uz * def.speed * 0.5, ux * def.speed * 0.5, dt);

  if (sees && dist < def.cannon.range && e.atkCd <= 0) { e.state = 'windup'; e.timer = def.cannon.telegraph; }
  if (e.mgBurst <= 0 && sees && dist < def.machineGun.range && e.atkCd < def.cannon.interval - 1) {
    e.mgBurst = def.machineGun.burst; e.mgT = 0.05;
  }
}

function spawnProjectile(S, e, p, dmg, speed, splash, yawOverride) {
  const px = e.pos.x, pz = e.pos.z;
  const py = e.pos.y + (e.type === 'tank' ? 1.9 : 1.35);
  const tx = p.pos.x, tz = p.pos.z;
  const ty = p.pos.y + 1.0;
  let yaw = yawOverride !== undefined ? yawOverride : Math.atan2(-(tx - px), -(tz - pz));
  const dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const horiz = Math.max(0.01, Math.hypot(tx - px, tz - pz));
  const vy = ((ty - py) / horiz) * speed * 0.9;
  S.projectiles.push({
    id: 'b' + (S.tick + Math.floor(S.rng() * 1e6)),
    pos: { x: px + dx * 0.8, y: py, z: pz + dz * 0.8 },
    vel: { x: dx * speed, y: vy, z: dz * speed },
    dmg, splash: splash || 0, ttl: 3.0, owner: e.id
  });
  S.events.push({ t: 'enemyShot', x: px, y: py, z: pz });
}

function updateProjectiles(S, dt) {
  const p = S.players.p1;
  for (let i = S.projectiles.length - 1; i >= 0; i--) {
    const b = S.projectiles[i];
    const nx = b.pos.x + b.vel.x * dt;
    const ny = b.pos.y + b.vel.y * dt;
    const nz = b.pos.z + b.vel.z * dt;
    b.ttl -= dt;
    let hit = false;

    // اللاعب
    if (p.alive) {
      const d = Math.hypot(nx - p.pos.x, nz - p.pos.z);
      if (d < 0.55 && ny > 0 && ny < 1.85) {
        hurtPlayer(S, b.dmg, b.pos.x, b.pos.z);
        if (b.splash) splashAt(S, nx, nz, b.splash, b.dmg * 0.5);
        hit = true;
      }
    }
    // العالم
    if (!hit) {
      const vl = Math.max(0.001, Math.hypot(b.vel.x, b.vel.y, b.vel.z));
      const ux = b.vel.x / vl, uy = b.vel.y / vl, uz = b.vel.z / vl;
      const stepLen = vl * dt + 0.05;
      const tWorld = rayWorld(S.colliders, b.pos.x, b.pos.y, b.pos.z, ux, uy, uz, stepLen);
      if (tWorld < stepLen) {
        const hx = b.pos.x + dir.x * tWorld, hz = b.pos.z + dir.z * tWorld;
        if (b.splash) splashAt(S, hx, hz, b.splash, b.dmg);
        S.events.push({ t: 'explosion', x: hx, y: 0.6, z: hz, r: b.splash || 0.6 });
        hit = true;
      }
    }
    if (ny < 0.02) {
      if (b.splash) splashAt(S, nx, nz, b.splash, b.dmg);
      S.events.push({ t: 'explosion', x: nx, y: 0.2, z: nz, r: b.splash || 0.6 });
      hit = true;
    }
    if (hit || b.ttl <= 0) { S.projectiles.splice(i, 1); continue; }
    b.pos.x = nx; b.pos.y = ny; b.pos.z = nz;
  }
}

function splashAt(S, x, z, radius, dmg) {
  const p = S.players.p1;
  const d = Math.hypot(p.pos.x - x, p.pos.z - z);
  if (p.alive && d < radius) {
    const mult = lerp(1, D.boss.cannon.splashMinMult, clamp(d / radius, 0, 1));
    hurtPlayer(S, dmg * mult, x, z);
  }
  for (const e of S.enemies) {
    if (e.state === 'dead') continue;
    const de = distXZ(e.pos, { x, z });
    if (de < radius) {
      const mult = lerp(1, D.boss.cannon.splashMinMult, clamp(de / radius, 0, 1));
      applyDamage(S, e, Math.round(dmg * mult), false, null);
    }
  }
  // براميل جنبها بتولّع
  for (const c of S.colliders) {
    if (!c.explosive || c.dead) continue;
    if (Math.hypot(c.x - x, c.z - z) < radius + 0.5) explodeBarrel(S, c);
  }
}

export function explodeBarrel(S, c) {
  if (c.dead) return;
  c.dead = true;
  S.events.push({ t: 'explosion', x: c.x, y: 0.6, z: c.z, r: 4 });
  splashAt(S, c.x, c.z, 4, 80);
}

// ============================================================
// الموجات
// ============================================================

function aliveCount(S) {
  let n = 0;
  for (const e of S.enemies) if (e.state !== 'dead') n++;
  return n;
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

export function startWave(S, n) {
  const list = D.waves.list;
  if (n > list.length) { endGame(S, true); return; }
  const row = list[n - 1];
  const w = S.waves;
  w.index = n; w.name = row.name; w.active = true; w.restT = 0; w.spawnT = 0;
  w.dmgTaken = 0; w.killed = 0;
  const map = { rusher: 'rusher', shooter: 'shooter', fast: 'fast', armored: 'armored', tank: 'boss' };
  const queue = [];
  for (const t of Object.keys(map)) {
    for (let i = 0; i < (row[map[t]] || 0); i++) queue.push(t);
  }
  shuffle(queue, S.rng);
  const q = S.quests.list[S.quests.current];
  const surv = q && q.type === 'survive' && q.state === 'active' ? q.spawnMult : 1;
  if (surv > 1) { const extra = queue.slice(); for (const e of extra) queue.push(e); }
  w.queue = queue; w.total = queue.length;
  w.maxAlive = Math.min(12, Math.round(row.maxAlive * (surv > 1 ? 1.3 : 1)));
  S.events.push({ t: 'waveStart', n, name: w.name, total: queue.length });
}

function updateWaves(S, dt) {
  const w = S.waves;
  if (S.phase !== 'playing') return;

  if (!w.active) {
    w.restT -= dt;
    if (w.restT <= 0) startWave(S, w.index + 1);
    return;
  }

  const alive = aliveCount(S);
  if (w.queue.length > 0 && alive < w.maxAlive) {
    w.spawnT -= dt;
    if (w.spawnT <= 0) {
      spawnEnemy(S, w.queue.shift());
      w.spawnT = D.waves.spawnInterval;
    }
  }

  if (w.queue.length === 0 && alive === 0) {
    // خلصت الموجة
    w.active = false;
    let bonus = D.scoring.waveClearBase + D.scoring.waveClearPerWave * (w.index - 1);
    let perfect = false;
    if (w.dmgTaken <= 0) { bonus += D.scoring.noDamageWaveBonus; perfect = true; }
    addScore(S, bonus);
    S.events.push({ t: 'waveClear', n: w.index, bonus, perfect });
    if (w.index >= D.waves.list.length) { endGame(S, true); return; }
    w.restT = D.waves.betweenWaveTime;
    // صناديق الراحة
    const p = S.players.p1;
    dropPickup(S, 'ammo', p.pos.x + 1.6, p.pos.z + 0.6);
    dropPickup(S, 'health', p.pos.x - 1.6, p.pos.z + 0.6);
    for (const wp of D.weapons) {
      if (wp.infiniteReserve) continue;
      const a = p.ammo[wp.id];
      a[1] = Math.min(wp.reserveMax, a[1] + wp.magSize * D.pickups.waveCrateAmmoMags);
    }
    p.hp = Math.min(D.player.hp, p.hp + D.pickups.waveCrateHealth);
  }
}

// ============================================================
// المهام
// ============================================================

export function questEvent(S, kind, head) {
  const q = S.quests.list[S.quests.current];
  if (!q || q.state !== 'active') return;
  if (q.type === 'kill') q.progress++;
  if (q.type === 'headshot' && head) q.progress++;
  checkQuestDone(S, q);
}

function checkQuestDone(S, q) {
  if (q.progress >= q.need) completeQuest(S, q);
}

function completeQuest(S, q) {
  q.state = 'done';
  addScore(S, q.reward);
  S.events.push({ t: 'questDone', title: q.title, reward: q.reward, index: q.index });
  const next = S.quests.list[S.quests.current + 1];
  if (next) { next.state = 'active'; S.quests.current++; S.events.push({ t: 'questStart', title: next.title, index: next.index }); }
}

function updateQuests(S, dt) {
  const q = S.quests.list[S.quests.current];
  const p = S.players.p1;
  if (!q || q.state !== 'active') return;
  if (!S.waves.active) return; // العدادات في الموجات بس

  if (q.type === 'defend') {
    const inside = Math.hypot(p.pos.x - q.worldAt.x, p.pos.z - q.worldAt.z) <= q.radius;
    q.grace = inside ? 0 : q.grace + dt;
    if (q.grace < D.quests.rules.defendLeaveGrace) q.progress += dt;
    checkQuestDone(S, q);
  } else if (q.type === 'survive') {
    q.progress += dt;
    checkQuestDone(S, q);
  } else if (q.type === 'deliver') {
    if (!q.carrying && Math.hypot(p.pos.x - q.worldFrom.x, p.pos.z - q.worldFrom.z) < 2.2) {
      q.carrying = true; q.carryT = q.time; p.carrying = true;
      S.events.push({ t: 'carry' });
    }
    if (q.carrying) {
      q.carryT -= dt;
      if (Math.hypot(p.pos.x - q.worldTo.x, p.pos.z - q.worldTo.z) <= q.radius) {
        q.progress = 1; q.carrying = false; p.carrying = false;
        checkQuestDone(S, q);
      } else if (q.carryT <= 0) {
        q.carrying = false; p.carrying = false;
        S.events.push({ t: 'carryFail' });
      }
    }
  }
}

// ============================================================
// الملتقطات
// ============================================================

function updatePickups(S, dt) {
  const p = S.players.p1;
  for (let i = S.pickups.length - 1; i >= 0; i--) {
    const k = S.pickups[i];
    k.ttl -= dt;
    k.spin = (k.spin || 0) + dt * 1.5;
    if (k.ttl <= 0) { S.pickups.splice(i, 1); continue; }
    if (!p.alive) continue;
    if (Math.hypot(p.pos.x - k.x, p.pos.z - k.z) < D.player.pickupRadius) {
      if (k.kind === 'health') {
        p.hp = Math.min(D.player.hp, p.hp + D.pickups.healthAmount);
        S.events.push({ t: 'pickup', kind: 'health' });
      } else {
        for (const w of D.weapons) {
          if (w.infiniteReserve) continue;
          p.ammo[w.id][1] = Math.min(w.reserveMax, p.ammo[w.id][1] + w.ammoPerPickup);
        }
        S.events.push({ t: 'pickup', kind: 'ammo' });
      }
      S.pickups.splice(i, 1);
    }
  }
}

// ============================================================
// الحلقة
// ============================================================

export function tick(S, dt, input) {
  if (S.phase !== 'playing') return;
  S.tick++;
  S.time += dt;
  updatePlayer(S, S.players.p1, input || {}, dt);
  updateEnemies(S, dt);
  updateProjectiles(S, dt);
  updateWaves(S, dt);
  updateQuests(S, dt);
  updatePickups(S, dt);
  if (S.events.length > 200) S.events.splice(0, 100);
}
