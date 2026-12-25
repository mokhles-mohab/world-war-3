/**
 * audio.js — محرك صوت «الحرب العالمية الثالثة» (v1.0.0)
 * ES module، صفر اعتماديات، صفر ملفات صوت: كل الأصوات بتتولد بـWebAudio.
 *
 * الواجهة الثابتة:
 *   await init(opts?)         مرة واحدة: بيعمل AudioContext + يولّد كل البفات
 *   play(name, opts?)         يشغّل صوت (بيرجّع true/false)
 *   music('start' | 'stop')   الموسيقى الخلفية
 *   setVolume(0..1)           مستوى الصوت العام
 *   mute(bool)                كتم (بيتخزن في localStorage)
 * إضافات اختيارية: setWave(n) | setTension(0..1) | unlock() | ready() |
 *                  isUnlocked() | names() | dispose()
 *
 * القواعد: مفيش nodes بتتسرب (كل مصدر بيتقفل ويتمسح لوحده)، عدد الأصوات
 * المتزامنة محدود، والصوت المتكرر بيتوقف بعد مدته. مفيش أي اعتماد على
 * Three.js ولا على اللعبة.
 */

const VERSION = '1.0.0';
const STORE_KEY = 'ww3.audio';
const MAX_VOICES = 24;   // سقف الأصوات المتزامنة (موبايل)
const MAX_SAME = 8;      // سقف لنفس الصوت في نفس اللحظة

/* ---------- الحالة ---------- */
let AC = null;            // AudioContext
let master = null, sfxBus = null, musicBus = null;
let buffers = null;       // name -> [AudioBuffer, ...]
let initPromise = null;
let unlocked = false;
let volume = 0.8, muted = false;
let wave = 1, tension = 0;
let voices = [];          // {src, gain, name, stopAt, important}
let musicNodes = null;    // {bed, pulse, high, gBed, gPulse, gHigh}
let lastAt = Object.create(null);
let levels = Object.create(null);   // قياس لكل بافر (للتشخيص والاختبار)

/* ---------- تخزين الإعدادات ---------- */
function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const o = JSON.parse(raw);
    if (typeof o.volume === 'number' && o.volume >= 0 && o.volume <= 1) volume = o.volume;
    if (typeof o.muted === 'boolean') muted = o.muted;
  } catch (e) { /* وضع خاص أو تخزين مقفول: نتجاهل */ }
}
function savePrefs() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ volume, muted, v: 1 })); }
  catch (e) { /* مش مشكلة */ }
}

/* ---------- أدوات صغيرة ---------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (a, b) => a + Math.random() * (b - a);
function now() { return AC ? AC.currentTime : 0; }
function ctxCtor() { return window.OfflineAudioContext || window.webkitOfflineAudioContext; }

/* ---------- أدوات توليد (بتشتغل على OfflineAudioContext) ---------- */
// بافر نويز أبيض بيتعمل مرة لكل عملية توليد
function noiseSrc(c, dur) {
  const n = Math.max(1, Math.ceil(dur * c.sampleRate));
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource();
  s.buffer = buf;
  return s;
}

// مظروف: (gain, t0, attack, decay, peak, sustain, hold)
function env(c, t0, atk, dec, peak, hold) {
  const g = c.createGain();
  const p = Math.max(0.0005, peak);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(p, t0 + atk);
  if (hold) g.gain.setValueAtTime(p, t0 + atk + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + atk + (hold || 0) + dec);
  return g;
}

// نغمة (sine/saw/square) بتردد متحرك
function tone(c, t0, dur, f0, f1, type, peak, atk) {
  const o = c.createOscillator();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f0, t0);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  const g = env(c, t0, atk || 0.004, dur, peak == null ? 0.4 : peak);
  o.connect(g);
  o.start(t0); o.stop(t0 + dur + 0.05);
  return g;
}

// نويز مفلتر بفلتر متحرك: bandpass/lowpass/highpass
function noiseHit(c, t0, dur, type, f0, f1, q, peak, atk) {
  const s = noiseSrc(c, dur + 0.05);
  const f = c.createBiquadFilter();
  f.type = type || 'bandpass';
  f.frequency.setValueAtTime(f0, t0);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  f.Q.value = q == null ? 1 : q;
  const g = env(c, t0, atk || 0.002, dur, peak == null ? 0.5 : peak);
  s.connect(f); f.connect(g);
  s.start(t0); s.stop(t0 + dur + 0.05);
  return g;
}

// رندر بافر واحد من دالة بتوصّل على destination
async function render(dur, sr, fn) {
  const OAC = ctxCtor();
  if (!OAC) throw new Error('OfflineAudioContext غير متاح');
  const c = new OAC(1, Math.max(1, Math.ceil(dur * sr)), sr);
  fn(c);
  return await c.startRendering();
}

// لوب سلس: بيعمل crossfade بين آخر 0.25 ثانية وأولها
function seam(buf, sec) {
  const n = Math.min(Math.floor(sec * buf.sampleRate), Math.floor(buf.length / 4));
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const k = i / n, a = d[buf.length - n + i], b = d[i];
    d[i] = b * k + a * (1 - k);
    d[buf.length - n + i] = 0;
  }
  return buf;
}

/* ---------- توليد الطلقات ---------- */
// طلقة = كليك حاد + دفعة نويز مفلترة + ثَمب منخفض + ذيل
function shot(p) {
  return (c) => {
    const D = c.destination;
    noiseHit(c, 0, 0.018, 'highpass', 3800, 3200, 0.7, p.click).connect(D);
    noiseHit(c, 0, p.body, 'bandpass', p.f0, p.f1, p.q, p.noise).connect(D);
    tone(c, 0, p.thump, p.tf0, p.tf1, 'sine', p.low, 0.002).connect(D);
    if (p.tail) noiseHit(c, 0.008, p.tail, 'lowpass', p.tailF, p.tailF1, 0.7, p.tailG, 0.01).connect(D);
  };
}

const SHOT = {
  rifle:   { body: 0.10, f0: 2600, f1: 900,  q: 1.2, noise: 0.55, thump: 0.08, tf0: 150, tf1: 70, low: 0.45, click: 0.28, tail: 0.12, tailF: 900,  tailF1: 300, tailG: 0.08 },
  shotgun: { body: 0.22, f0: 1700, f1: 240,  q: 0.8, noise: 0.75, thump: 0.18, tf0: 90,  tf1: 45, low: 0.60, click: 0.35, tail: 0.35, tailF: 1200, tailF1: 200, tailG: 0.15 },
  sniper:  { body: 0.16, f0: 4200, f1: 700,  q: 1.6, noise: 0.70, thump: 0.12, tf0: 120, tf1: 55, low: 0.50, click: 0.45, tail: 1.05, tailF: 2000, tailF1: 250, tailG: 0.10 },
  pistol:  { body: 0.07, f0: 3000, f1: 1200, q: 1.4, noise: 0.50, thump: 0.06, tf0: 200, tf1: 90, low: 0.35, click: 0.25, tail: 0.08, tailF: 1400, tailF1: 500, tailG: 0.06 }
};
const SHOT_DUR = { rifle: 0.30, shotgun: 0.68, sniper: 1.30, pistol: 0.24 };

// نسخة متغيرة شوية من نفس السلاح (عشان الرشاش ميبقاش مسطرة)
function shotVariant(base, j) {
  const p = Object.assign({}, base);
  const k = 1 + (j - 1) * 0.06;                 // -6% / 0 / +6%
  p.f0 *= k; p.f1 *= k; p.tf0 *= 1 + (j - 1) * 0.08;
  p.q *= 1 + (j - 1) * 0.05; p.low *= 1 + (j - 1) * 0.05;
  return p;
}

/* ---------- تذخير / تبديل / طلقة فاضية ---------- */
function reloadSound(c) {
  const D = c.destination;
  // ماسورة / كليك أول
  noiseHit(c, 0.03, 0.02, 'highpass', 3200, 2600, 0.8, 0.30).connect(D);
  tone(c, 0.03, 0.05, 420, 260, 'square', 0.08, 0.002).connect(D);
  // سحب المخزن
  noiseHit(c, 0.22, 0.05, 'bandpass', 1400, 900, 1.2, 0.18).connect(D);
  // دخول المخزن (ثَمب)
  tone(c, 0.62, 0.09, 180, 90, 'sine', 0.45, 0.003).connect(D);
  noiseHit(c, 0.62, 0.05, 'bandpass', 900, 500, 1.0, 0.25).connect(D);
  // سحب الترباس
  noiseHit(c, 0.92, 0.06, 'highpass', 2600, 1800, 0.9, 0.22).connect(D);
  noiseHit(c, 1.10, 0.04, 'highpass', 3000, 2200, 0.9, 0.26).connect(D);
  // قفل
  tone(c, 1.28, 0.06, 300, 170, 'square', 0.07, 0.002).connect(D);
  noiseHit(c, 1.28, 0.03, 'highpass', 2400, 2000, 0.8, 0.22).connect(D);
}

function switchSound(c) {
  const D = c.destination;
  noiseHit(c, 0, 0.07, 'lowpass', 1100, 500, 0.7, 0.14).connect(D);   // هدوم/حركة
  noiseHit(c, 0.06, 0.02, 'highpass', 3000, 2400, 0.8, 0.24).connect(D);
  tone(c, 0.07, 0.04, 520, 320, 'square', 0.06, 0.002).connect(D);
  noiseHit(c, 0.14, 0.02, 'highpass', 3400, 2800, 0.8, 0.18).connect(D);
}

function emptySound(c) {
  const D = c.destination;
  noiseHit(c, 0, 0.012, 'highpass', 4200, 3800, 0.9, 0.30).connect(D);
  tone(c, 0, 0.03, 1900, 1100, 'square', 0.05, 0.001).connect(D);
}

/* ---------- إصابات وقتل ---------- */
function hitSound(c, head) {
  const D = c.destination;
  noiseHit(c, 0, 0.05, 'lowpass', head ? 2600 : 1500, head ? 900 : 400, 0.9, 0.34).connect(D);
  tone(c, 0, 0.06, head ? 900 : 320, head ? 500 : 160, 'triangle', 0.22, 0.002).connect(D);
  if (head) tone(c, 0.005, 0.12, 2400, 2000, 'sine', 0.12, 0.002).connect(D); // رنة الهيدشوت
}

function killSound(c) {
  const D = c.destination;
  tone(c, 0, 0.35, 300, 70, 'sawtooth', 0.20, 0.004).connect(D);
  noiseHit(c, 0, 0.22, 'lowpass', 1400, 200, 0.8, 0.30).connect(D);
  tone(c, 0.02, 0.10, 120, 55, 'sine', 0.35, 0.004).connect(D);
}

function playerHitSound(c) {
  const D = c.destination;
  tone(c, 0, 0.16, 110, 55, 'sine', 0.55, 0.003).connect(D);
  noiseHit(c, 0, 0.12, 'lowpass', 700, 180, 0.8, 0.40).connect(D);
  noiseHit(c, 0, 0.03, 'bandpass', 1800, 1200, 1.0, 0.18).connect(D);
}

function playerDeathSound(c) {
  const D = c.destination;
  tone(c, 0, 1.4, 220, 38, 'sawtooth', 0.28, 0.01).connect(D);
  tone(c, 0.05, 1.2, 110, 30, 'sine', 0.35, 0.02).connect(D);
  noiseHit(c, 0, 1.0, 'lowpass', 1200, 120, 0.7, 0.28, 0.02).connect(D);
  noiseHit(c, 0.35, 0.6, 'lowpass', 500, 80, 0.6, 0.18, 0.05).connect(D);
}

function bossHitSound(c) {
  const D = c.destination;
  // رنة معدن: 3 بارشالز مش متناغمة
  tone(c, 0, 0.45, 410, 380, 'square', 0.10, 0.002).connect(D);
  tone(c, 0, 0.38, 617, 590, 'square', 0.07, 0.002).connect(D);
  tone(c, 0, 0.30, 883, 860, 'square', 0.05, 0.002).connect(D);
  noiseHit(c, 0, 0.12, 'bandpass', 2200, 900, 1.4, 0.30).connect(D);
  tone(c, 0, 0.20, 95, 50, 'sine', 0.45, 0.003).connect(D);
}

/* ---------- الموجات ---------- */
function waveStartSound(c) {
  const D = c.destination;
  // نفَس صاعد + بوق منخفض
  noiseHit(c, 0.05, 0.9, 'bandpass', 300, 2400, 0.8, 0.16, 0.5).connect(D);
  tone(c, 0.05, 0.9, 70, 110, 'sawtooth', 0.18, 0.5).connect(D);
  tone(c, 0.05, 0.9, 105, 165, 'sine', 0.14, 0.5).connect(D);
  // ضربة الإعلان
  tone(c, 0.85, 0.30, 120, 45, 'sine', 0.50, 0.004).connect(D);
  noiseHit(c, 0.85, 0.18, 'lowpass', 1600, 200, 0.8, 0.30).connect(D);
}

function waveClearSound(c) {
  const D = c.destination;
  const notes = [523.25, 659.25, 783.99];      // C5 E5 G5
  notes.forEach((f, i) => {
    const t = i * 0.11;
    tone(c, t, 0.30, f, f, 'sine', 0.22, 0.006).connect(D);
    tone(c, t, 0.22, f * 2, f * 2, 'triangle', 0.05, 0.006).connect(D);
  });
  tone(c, 0.33, 0.35, 1046.5, 1046.5, 'sine', 0.14, 0.008).connect(D);
}

function mapClearSound(c) {
  const D = c.destination;
  // كورد منخفض صاعد
  [130.81, 164.81, 196.0].forEach((f) => tone(c, 0.02, 1.0, f, f * 1.02, 'sawtooth', 0.10, 0.25).connect(D));
  // أربيجيو
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t = 0.15 + i * 0.14;
    tone(c, t, 0.45, f, f, 'sine', 0.20, 0.008).connect(D);
    tone(c, t, 0.30, f * 2, f * 2, 'triangle', 0.05, 0.008).connect(D);
  });
  // ذيل
  noiseHit(c, 0.2, 1.6, 'lowpass', 1800, 200, 0.6, 0.06, 0.2).connect(D);
  tone(c, 0.7, 0.9, 65, 45, 'sine', 0.25, 0.05).connect(D);
}

/* ---------- إضافات صغيرة ---------- */
function explosionSound(c) {
  const D = c.destination;
  noiseHit(c, 0, 0.55, 'lowpass', 2400, 90, 0.7, 0.75, 0.004).connect(D);
  tone(c, 0, 0.45, 90, 32, 'sine', 0.60, 0.004).connect(D);
  noiseHit(c, 0.15, 0.5, 'lowpass', 700, 80, 0.6, 0.25, 0.02).connect(D);
}

function pickupSound(c) {
  const D = c.destination;
  tone(c, 0, 0.08, 880, 880, 'sine', 0.18, 0.004).connect(D);
  tone(c, 0.07, 0.10, 1320, 1320, 'sine', 0.16, 0.004).connect(D);
}

/* ---------- الموسيقى: 3 طبقات لوب 8 ثواني ---------- */
const MUSIC_SR = 22050;
const MUSIC_LEN = 8;

// الطبقة الأساسية: درون + ريح بعيدة (توتر منخفض)
function bedMusic(c) {
  const D = c.destination;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 420; lp.Q.value = 0.6;
  lp.connect(D);
  // 55Hz و 82.5Hz: عدد دورات صحيح في 8 ثواني = لوب نضيف
  [55, 82.5, 110].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = i === 2 ? 'triangle' : 'sine';
    o.frequency.value = f;
    const g = c.createGain();
    g.gain.value = i === 2 ? 0.05 : 0.16;
    // LFO بطيء: دورة واحدة كل 8 ثواني
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.125 * (i + 1);
    const lg = c.createGain(); lg.gain.value = 0.05;
    lfo.connect(lg); lg.connect(g.gain);
    o.connect(g); g.connect(lp);
    o.start(0); o.stop(MUSIC_LEN + 0.1);
    lfo.start(0); lfo.stop(MUSIC_LEN + 0.1);
  });
  // ريح: نويز مفلتر
  const s = noiseSrc(c, MUSIC_LEN + 0.2);
  const bp = c.createBiquadFilter();
  bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5;
  const g = c.createGain(); g.gain.value = 0.035;
  s.connect(bp); bp.connect(g); g.connect(D);
  s.start(0); s.stop(MUSIC_LEN + 0.1);
}

// الطبقة الوسطى: نبض قلب (بيبان مع التوتر)
function pulseMusic(c) {
  const D = c.destination;
  for (let i = 0; i < MUSIC_LEN; i++) {
    const t = i;
    const g = env(c, t, 0.01, 0.22, 0.5);
    const o = c.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    o.connect(g); g.connect(D);
    o.start(t); o.stop(t + 0.3);
    // نبضة تانية أقصر (دقة القلب)
    const g2 = env(c, t + 0.22, 0.008, 0.12, 0.22);
    const o2 = c.createOscillator();
    o2.type = 'sine'; o2.frequency.setValueAtTime(58, t + 0.22);
    o2.connect(g2); g2.connect(D);
    o2.start(t + 0.22); o2.stop(t + 0.4);
  }
}

// الطبقة العليا: تكات معدنية سريعة (توتر عالي)
function highMusic(c) {
  const D = c.destination;
  const step = 0.5;                    // 16 تكة في اللوب
  for (let t = 0; t < MUSIC_LEN; t += step) {
    noiseHit(c, t, 0.05, 'highpass', 5200, 4600, 1.2, 0.10).connect(D);
    tone(c, t, 0.04, 1400, 1200, 'triangle', 0.035, 0.002).connect(D);
  }
  // نويز صاعد خفيف في النص
  noiseHit(c, 3.0, 2.5, 'bandpass', 600, 3000, 0.7, 0.05, 1.2).connect(D);
}

/* ---------- سجل الأصوات ---------- */
// dur = المدة بالثواني | gen = دالة التوليد | gain = مستوى | gap = أقل فاصل بين تشغيلين (ms)
// max = أقصى عدد متزامن لنفس الصوت | imp = يقدر يزحزح صوت أقدم لو السقف اتملى
const SOUNDS = {
  shot_rifle:   { dur: SHOT_DUR.rifle,   gain: 0.85, gap: 25, max: 6, imp: false, gen: shot(shotVariant(SHOT.rifle, 1)),   variants: 3 },
  shot_shotgun: { dur: SHOT_DUR.shotgun, gain: 1.00, gap: 60, max: 3, imp: false, gen: shot(SHOT.shotgun),               variants: 2 },
  shot_sniper:  { dur: SHOT_DUR.sniper,  gain: 1.00, gap: 80, max: 2, imp: false, gen: shot(SHOT.sniper),                variants: 2 },
  shot_pistol:  { dur: SHOT_DUR.pistol,  gain: 0.80, gap: 40, max: 4, imp: false, gen: shot(shotVariant(SHOT.pistol, 1)), variants: 3 },
  reload:       { dur: 1.60, gain: 0.70, gap: 120, max: 2, imp: false, gen: reloadSound },
  switch:       { dur: 0.30, gain: 0.60, gap: 90,  max: 2, imp: false, gen: switchSound },
  empty:        { dur: 0.10, gain: 0.70, gap: 70,  max: 2, imp: false, gen: emptySound },
  hit:          { dur: 0.18, gain: 0.80, gap: 25,  max: 6, imp: false, gen: (c) => hitSound(c, false) },
  headshot:     { dur: 0.20, gain: 0.85, gap: 40,  max: 3, imp: false, gen: (c) => hitSound(c, true) },
  kill:         { dur: 0.45, gain: 0.90, gap: 45,  max: 4, imp: false, gen: killSound },
  player_hit:   { dur: 0.22, gain: 1.00, gap: 90,  max: 2, imp: true,  gen: playerHitSound },
  player_death: { dur: 1.60, gain: 1.00, gap: 400, max: 1, imp: true,  gen: playerDeathSound },
  boss_hit:     { dur: 0.55, gain: 0.90, gap: 60,  max: 3, imp: true,  gen: bossHitSound },
  wave_start:   { dur: 1.40, gain: 0.90, gap: 300, max: 1, imp: true,  gen: waveStartSound },
  wave_clear:   { dur: 0.90, gain: 0.80, gap: 300, max: 1, imp: true,  gen: waveClearSound },
  map_clear:    { dur: 2.30, gain: 0.90, gap: 500, max: 1, imp: true,  gen: mapClearSound },
  explosion:    { dur: 0.80, gain: 1.00, gap: 60,  max: 3, imp: true,  gen: explosionSound },
  pickup:       { dur: 0.22, gain: 0.50, gap: 60,  max: 2, imp: false, gen: pickupSound }
};

// أسماء بديلة: play('rifle') = play('shot_rifle')، play('shot',{weapon:'sniper'}) كذلك
const ALIAS = {
  rifle: 'shot_rifle', shotgun: 'shot_shotgun', sniper: 'shot_sniper', pistol: 'shot_pistol',
  fire: 'shot_rifle', dry: 'empty', dryfire: 'empty', empty_click: 'empty',
  enemy_hit: 'hit', enemy_kill: 'kill', death: 'player_death', hurt: 'player_hit',
  boss: 'boss_hit', wave: 'wave_start', wave_end: 'wave_clear', victory: 'map_clear',
  boom: 'explosion', ammo: 'pickup', health: 'pickup'
};
const WEAPON_SOUND = { rifle: 'shot_rifle', shotgun: 'shot_shotgun', sniper: 'shot_sniper', pistol: 'shot_pistol' };

function resolveName(name, opts) {
  if (name === 'shot' || name === 'fire') {
    const w = opts && opts.weapon;
    if (w && WEAPON_SOUND[w]) return WEAPON_SOUND[w];
  }
  if (SOUNDS[name]) return name;
  return ALIAS[name] || null;
}

// قياس بسيط: أعلى قيمة + RMS (بيستخدم في التشخيص والاختبار)
function measure(buf) {
  const d = buf.getChannelData(0);
  const step = Math.max(1, Math.floor(d.length / 40000));
  let peak = 0, sum = 0, n = 0, zc = 0, prev = 0;
  for (let i = 0; i < d.length; i += step) {
    const v = d[i], a = v < 0 ? -v : v;
    if (a > peak) peak = a;
    sum += v * v; n++;
    if ((v >= 0) !== (prev >= 0)) zc++;
    prev = v;
  }
  // منع القص: أي بافر أعلى من 0.9 بيتظبط (القص بيبوّظ الصوت على سماعة الموبايل)
  if (peak > 0.9) {
    const k = 0.9 / peak;
    for (let i = 0; i < d.length; i++) d[i] *= k;
    peak = 0.9;
  }
  return {
    peak: +peak.toFixed(3),
    rms: +Math.sqrt(sum / Math.max(1, n)).toFixed(3),
    dur: +buf.duration.toFixed(3),
    zcr: +(zc / Math.max(1, n)).toFixed(4)   // مؤشر «سطوع» الصوت للمقارنة بين الأسلحة
  };
}

// توليد كل البفات مرة واحدة (مفيش توليد وقت التشغيل)
async function buildBuffers() {
  const sr = Math.min(AC.sampleRate || 44100, 48000);
  const out = Object.create(null);
  const names = Object.keys(SOUNDS);
  for (const name of names) {
    const def = SOUNDS[name];
    const n = def.variants || 1;
    const list = [];
    for (let i = 0; i < n; i++) {
      const gen = n > 1 ? shot(shotVariant(SHOT[name.replace('shot_', '')], i)) : def.gen;
      const b = await render(def.dur, sr, gen);
      list.push(b);
      if (i === 0) levels[name] = measure(b);
    }
    out[name] = list;
  }
  // الموسيقى
  const music = {};
  music.bed = seam(await render(MUSIC_LEN, MUSIC_SR, bedMusic), 0.25);
  music.pulse = seam(await render(MUSIC_LEN, MUSIC_SR, pulseMusic), 0.25);
  music.high = seam(await render(MUSIC_LEN, MUSIC_SR, highMusic), 0.25);
  levels.__music = { bed: measure(music.bed), pulse: measure(music.pulse), high: measure(music.high) };
  out.__music = music;
  return out;
}

/* ---------- init + فتح الصوت بأول لمسة ---------- */
function applyMaster(when) {
  if (!master) return;
  const target = muted ? 0.0001 : Math.max(0.0001, volume);
  const t = when == null ? now() : when;
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(target, t, 0.02);
}

function attachUnlock() {
  const evs = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'keydown', 'click'];
  const handler = () => { unlock(); };
  evs.forEach((e) => window.addEventListener(e, handler, { passive: true, capture: true }));
  const detach = () => evs.forEach((e) => window.removeEventListener(e, handler, { capture: true }));
  window.__ww3AudioDetach = detach;
  return detach;
}

export function unlock() {
  if (!AC) return Promise.resolve(false);
  if (AC.state === 'running') {
    unlocked = true;
    if (window.__ww3AudioDetach) { window.__ww3AudioDetach(); window.__ww3AudioDetach = null; }
    return Promise.resolve(true);
  }
  return AC.resume().then(() => {
    unlocked = AC.state === 'running';
    if (unlocked && window.__ww3AudioDetach) { window.__ww3AudioDetach(); window.__ww3AudioDetach = null; }
    return unlocked;
  }).catch(() => false);
}

export function init(opts) {
  if (initPromise) return initPromise;
  const o = opts || {};
  initPromise = (async () => {
    loadPrefs();
    if (typeof o.volume === 'number') volume = clamp(o.volume, 0, 1);
    if (typeof o.muted === 'boolean') muted = o.muted;
    try {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) throw new Error('WebAudio مش مدعوم');
      try { AC = new C({ latencyHint: 'interactive' }); }
      catch (e) { AC = new C(); }        // سفاري القديم مش بيقبل الخيارات
    } catch (e) {
      AC = null;
      return false;                    // اللعبة تفضل شغالة من غير صوت
    }
    master = AC.createGain();
    master.gain.value = muted ? 0.0001 : Math.max(0.0001, volume);
    master.connect(AC.destination);
    sfxBus = AC.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);
    musicBus = AC.createGain(); musicBus.gain.value = 0.55; musicBus.connect(master);

    if (o.autoUnlock !== false) attachUnlock();
    document.addEventListener('visibilitychange', onVisibility);

    try {
      buffers = await buildBuffers();
    } catch (e) {
      buffers = null;                  // من غير بفات: play بترجع false بهدوء
      return false;
    }
    if (typeof o.tension === 'number') tension = clamp(o.tension, 0, 1);
    return true;
  })();
  return initPromise;
}

function onVisibility() {
  if (!AC) return;
  if (document.hidden) {
    if (AC.state === 'running') { AC.suspend().catch(() => {}); }
  } else if (unlocked) {
    AC.resume().catch(() => {});
  }
}

/* ---------- التشغيل ---------- */
function prune() {
  const t = now();
  for (let i = voices.length - 1; i >= 0; i--) {
    if (voices[i].stopAt <= t) {
      const v = voices[i];
      try { v.gain.disconnect(); } catch (e) {}
      voices.splice(i, 1);
    }
  }
}

function countName(name) {
  let n = 0;
  for (let i = 0; i < voices.length; i++) if (voices[i].name === name) n++;
  return n;
}

function evictOldest(importantOnly) {
  let idx = -1, best = Infinity;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    if (importantOnly && v.imp) continue;
    if (v.stopAt < best) { best = v.stopAt; idx = i; }
  }
  if (idx < 0) return false;
  const v = voices[idx];
  try { v.src.stop(); } catch (e) {}
  try { v.gain.disconnect(); } catch (e) {}
  voices.splice(idx, 1);
  return true;
}

export function play(name, opts) {
  const o = opts || {};
  if (!AC || !buffers) return false;
  if (AC.state !== 'running') return false;          // مفيش صوت قبل أول لمسة
  const key = resolveName(name, o);
  if (!key || !buffers[key]) return false;
  const def = SOUNDS[key];
  const t = now();

  prune();
  // أقل فاصل بين تشغيلين لنفس الصوت (بيمنع التراكب عند الرشاش)
  const gap = (def.gap || 40) / 1000;
  if (lastAt[key] != null && t - lastAt[key] < gap) return false;
  if (countName(key) >= (def.max || 4)) return false;
  if (voices.length >= MAX_VOICES && !(def.imp && evictOldest(true))) return false;

  const list = buffers[key];
  const buf = list.length > 1 ? list[(Math.random() * list.length) | 0] : list[0];
  const src = AC.createBufferSource();
  src.buffer = buf;
  const jitter = def.variants ? 1 : 1 + rnd(-0.02, 0.02);
  src.playbackRate.value = clamp((o.rate || 1) * jitter, 0.25, 4);
  const g = AC.createGain();
  g.gain.value = clamp(def.gain * (o.volume == null ? 1 : o.volume), 0, 4);
  src.connect(g); g.connect(sfxBus);

  const delay = Math.max(0, o.delay || 0);
  const start = t + delay;
  const dur = def.dur / src.playbackRate.value;
  const stopAt = start + dur + 0.05;
  const voice = { src, gain: g, name: key, stopAt, imp: !!def.imp };

  src.onended = () => {
    const i = voices.indexOf(voice);
    if (i >= 0) voices.splice(i, 1);
    try { g.disconnect(); } catch (e) {}
    try { src.disconnect(); } catch (e) {}
  };

  try {
    src.start(start);
    src.stop(stopAt);              // حماية: الصوت بيتوقف بعد مدته مهما حصل
  } catch (e) {
    try { g.disconnect(); } catch (e2) {}
    return false;
  }
  voices.push(voice);
  lastAt[key] = start;
  return true;
}

/* ---------- الموسيقى ---------- */
function musicTargets() {
  const t = clamp(tension, 0, 1);
  return { bed: 0.85, pulse: 0.10 + 0.60 * t, high: 0.02 + 0.30 * t };
}

function applyMusicGains(when, tau) {
  if (!musicNodes) return;
  const g = musicTargets();
  const t = when == null ? now() : when;
  const k = tau == null ? 0.35 : tau;
  musicNodes.gBed.gain.setTargetAtTime(g.bed, t, k);
  musicNodes.gPulse.gain.setTargetAtTime(g.pulse, t, k);
  musicNodes.gHigh.gain.setTargetAtTime(g.high, t, k);
}

export function music(cmd) {
  if (cmd === 'start' || cmd === true) {
    if (!AC || !buffers || !buffers.__music) return false;
    if (musicNodes) { applyMusicGains(); return true; }
    if (AC.state !== 'running') return false;
    const m = buffers.__music;
    const mk = (buf, gainNode) => {
      const s = AC.createBufferSource();
      s.buffer = buf; s.loop = true;
      s.connect(gainNode);
      s.start(now());
      return s;
    };
    const gBed = AC.createGain(), gPulse = AC.createGain(), gHigh = AC.createGain();
    gBed.gain.value = 0.0001; gPulse.gain.value = 0.0001; gHigh.gain.value = 0.0001;
    gBed.connect(musicBus); gPulse.connect(musicBus); gHigh.connect(musicBus);
    const nodes = { bed: mk(m.bed, gBed), pulse: mk(m.pulse, gPulse), high: mk(m.high, gHigh), gBed, gPulse, gHigh, dying: false };
    musicNodes = nodes;
    applyMusicGains(now(), 0.8);
    return true;
  }
  if (cmd === 'stop' || cmd === false) {
    if (!musicNodes) return true;
    const nodes = musicNodes;
    musicNodes = null;
    nodes.dying = true;
    const t = now();
    [nodes.gBed, nodes.gPulse, nodes.gHigh].forEach((g) => {
      try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0.0001, t, 0.25); } catch (e) {}
    });
    setTimeout(() => {
      [nodes.bed, nodes.pulse, nodes.high].forEach((s) => { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
      [nodes.gBed, nodes.gPulse, nodes.gHigh].forEach((g) => { try { g.disconnect(); } catch (e) {} });
    }, 900);
    return true;
  }
  return false;
}

export function setWave(n) {
  const w = clamp(Math.round(n || 1), 1, 8);
  wave = w;
  tension = (w - 1) / 7;
  applyMusicGains();
  return tension;
}

export function setTension(t) {
  tension = clamp(typeof t === 'number' ? t : 0, 0, 1);
  applyMusicGains();
  return tension;
}

/* ---------- الصوت العام ---------- */
export function setVolume(v) {
  volume = clamp(typeof v === 'number' ? v : 0, 0, 1);
  applyMaster();
  savePrefs();
  return volume;
}

export function getVolume() { return volume; }

export function mute(on) {
  muted = !!on;
  applyMaster();
  savePrefs();
  return muted;
}

export function isMuted() { return muted; }

/* ---------- معلومات / تنظيف ---------- */
export function ready() { return !!(AC && buffers); }
export function isUnlocked() { return !!(AC && AC.state === 'running' && unlocked); }
export function names() { return Object.keys(SOUNDS); }
export function stats() {
  prune();
  return {
    state: AC ? AC.state : 'none',
    unlocked,
    voices: voices.length,
    maxVoices: MAX_VOICES,
    music: !!musicNodes,
    musicGains: musicNodes ? {
      bed: +musicNodes.gBed.gain.value.toFixed(3),
      pulse: +musicNodes.gPulse.gain.value.toFixed(3),
      high: +musicNodes.gHigh.gain.value.toFixed(3)
    } : null,
    wave, tension,
    volume, muted,
    buffers: buffers ? Object.keys(buffers).length : 0,
    levels
  };
}

export function stopAll() {
  const t = now();
  for (let i = voices.length - 1; i >= 0; i--) {
    const v = voices[i];
    try { v.src.stop(t); } catch (e) {}
    try { v.gain.disconnect(); } catch (e) {}
  }
  voices.length = 0;
  return true;
}

export function dispose() {
  stopAll();
  if (musicNodes) {
    const nodes = musicNodes;
    musicNodes = null;
    [nodes.bed, nodes.pulse, nodes.high].forEach((s) => { try { s.stop(); } catch (e) {} try { s.disconnect(); } catch (e) {} });
    [nodes.gBed, nodes.gPulse, nodes.gHigh].forEach((g) => { try { g.disconnect(); } catch (e) {} });
  }
  document.removeEventListener('visibilitychange', onVisibility);
  if (window.__ww3AudioDetach) { window.__ww3AudioDetach(); window.__ww3AudioDetach = null; }
  if (AC && AC.state !== 'closed') { AC.close().catch(() => {}); }
  AC = null; master = null; sfxBus = null; musicBus = null;
  buffers = null; initPromise = null; unlocked = false; voices = []; lastAt = Object.create(null); levels = Object.create(null);
}

export const VERSION_ = VERSION;

export default { init, play, music, setVolume, mute, unlock, setWave, setTension,
  getVolume, isMuted, ready, isUnlocked, names, stats, stopAll, dispose, version: VERSION };
