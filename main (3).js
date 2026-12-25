// ============================================================
// main.js — التشغيل: الحلقة، المدخلات، ربط الحالة بالرسم
// ============================================================
import * as THREE from './three.module.js';
import { D, createState, tick, STEP, currentWeapon, mapById, rad, clamp, hurtPlayer } from './state.js';
import { createRender } from './render.js';
import { createUI, ar, getBest, setBest } from './ui.js';
import * as audio from './audio.js';
import { botUpdate } from './bot.js';

const canvas = document.getElementById('gl');
const render = createRender(canvas);

let S = null;
let running = false;
let mapIndex = 0;
let lastResult = null;

const keys = Object.create(null);
let mouseDown = false, mouseRight = false;
let pointerLocked = false;

const ui = createUI({
  onStart: () => { audio.play('ui'); ui.show('maps'); },
  onMapPick: (id) => { audio.play('ui'); startGame(id); },
  onResume: () => { resume(); },
  onRestart: () => { startGame(S ? S.mapId : D.maps[mapIndex].id); },
  onExit: () => { quitToMenu(); },
  onRetry: () => { startGame(lastResult ? lastResult.mapId : D.maps[mapIndex].id); },
  onNextMap: () => {
    const i = lastResult ? lastResult.index : 0;
    const next = Math.min(D.maps.length - 1, i + 1);
    startGame(D.maps[next].id);
  },
  onMenu: () => { quitToMenu(); },
  onQuests: () => {
    if (!S) return;
    ui.renderQuests(S);
    ui.show('quests');
    if (S.phase === 'playing') S.phase = 'paused';
  },
  onQuestsBack: () => {
    if (S && S.phase === 'paused') { S.phase = 'playing'; ui.show('play'); }
    else ui.show('start');
  },
  onBotToggle: () => {
    if (!S) return;
    const on = !S.bot.enabled;
    S.bot.enabled = on;
    S.bot.stateT = S.time;
    ui.setBotUI(on);
    ui.toast(on ? 'البوت شغال. أي لمسة ترجّعلك التحكم.' : 'رجعلك التحكم');
    if (S.phase === 'paused') resume();
    audio.play('ui');
  },
  onPlayTouch: () => {
    if (S && S.bot.enabled) {
      S.bot.enabled = false;
      ui.setBotUI(false);
      ui.toast('خدت التحكم');
    }
  },
  onSettings: (st) => {
    audio.setVolume(st.vol);
    audio.mute(st.vol <= 0);
    if (st.quality !== 'auto') render.setQuality(st.quality);
    else render.setQuality('auto');
  }
});

// ---------------- تشغيل جولة ----------------
function startGame(mapId) {
  const idx = D.maps.findIndex((m) => m.id === mapId);
  mapIndex = idx < 0 ? 0 : idx;
  const def = D.maps[mapIndex];
  S = createState(def.id, { botLevel: ui.settings.botLevel, quality: ui.settings.quality });
  S.players.p1.jitter = 0;
  render.buildWorld(S);
  render.setWeaponModel(S.players.p1.weapon);
  render.setQuality(ui.settings.quality === 'auto' ? (render.isMobile ? 'auto' : 'high') : ui.settings.quality);
  ui.setBotUI(S.bot.enabled);
  ui.resetInput();
  ui.show('play');
  ui.updateHUD(S);
  running = true;
  lastResult = null;
  fpsWatch = { frames: 0, t: performance.now(), level: 0 };
  audio.init();
  audio.unlock();
  audio.setVolume(ui.settings.vol);
  audio.mute(ui.settings.vol <= 0);
  audio.music('start');
  audio.setWave(1);
  audio.play('wave_start');
  ui.announce('الموجة ١ / ٨');
  if (document.documentElement.requestFullscreen) { /* اختياري، بنسيبه للمستخدم */ }
  lockLandscape();
}

function quitToMenu() {
  running = false;
  S = null;
  audio.music('stop');
  ui.show('start');
  ui.buildMaps();
}

function pause() {
  if (!S || S.phase !== 'playing') return;
  S.phase = 'paused';
  ui.show('pause');
  audio.music('stop');
  if (document.exitPointerLock && pointerLocked) document.exitPointerLock();
}

function resume() {
  if (!S) return;
  S.phase = 'playing';
  ui.show('play');
  audio.unlock();
  audio.music('start');
  audio.setWave(S.waves.index);
  last = performance.now();
  acc = 0;
}

function endRound() {
  if (!S || S.phase !== 'over' || lastResult) return;
  running = false;
  const isBot = !!S.bot.enabled;
  const best = setBest(S.mapId, S.score.total, isBot);
  lastResult = { mapId: S.mapId, index: mapIndex, score: S.score.total, isBot };
  audio.music('stop');
  audio.play(S.outcome === 'victory' ? 'map_clear' : 'player_death');
  ui.showResult(S, isBot, best);
}

// ---------------- مدخلات ----------------
function humanInput() {
  const look = ui.consumeLook();
  let mx = ui.input.mx, mz = ui.input.mz;
  if (keys['KeyW'] || keys['ArrowUp']) mz += 1;
  if (keys['KeyS'] || keys['ArrowDown']) mz -= 1;
  if (keys['KeyD'] || keys['ArrowRight']) mx += 1;
  if (keys['KeyA'] || keys['ArrowLeft']) mx -= 1;
  const inp = {
    mx, mz,
    dYaw: look.dYaw + mouseLook.dYaw, dPitch: look.dPitch + mouseLook.dPitch,
    fire: ui.input.fire || mouseDown,
    firePressed: ui.input.firePressed,
    reload: ui.input.reload || !!keys['KeyR'],
    cycle: ui.input.cycle,
    crouch: ui.input.crouch || !!keys['ShiftLeft'] || !!keys['ShiftRight'],
    ads: mouseRight,
    slot: ui.input.slot
  };
  mouseLook.dYaw = 0; mouseLook.dPitch = 0;
  ui.input.reload = false; ui.input.cycle = false; ui.input.firePressed = false; ui.input.slot = 0;
  return inp;
}
const mouseLook = { dYaw: 0, dPitch: 0 };

// ---------------- الحلقة ----------------
let last = performance.now();
let acc = 0;
let fpsWatch = { frames: 0, t: performance.now(), level: 0 };
let fps = 60;

function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  if (S && S.phase === 'over' && !lastResult) endRound();

  if (S && S.phase === 'playing') {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < 5) {
      const inp = S.bot.enabled ? botUpdate(S, STEP) : humanInput();
      tick(S, STEP, inp);
      acc -= STEP; n++;
    }
    drainEvents();
    render.frame(S, dt);
    ui.updateHUD(S);
    updateArrow();
    ui.tick(dt);
    if (S.phase === 'over') endRound();
    autoQuality(now);
  } else if (S) {
    render.frame(S, Math.min(dt, 0.05));
    ui.tick(dt);
  } else {
    // شاشة البداية: منظر ثابت
    render.frame(idleState, Math.min(dt, 0.05));
  }
}

// ---------------- الأحداث ----------------
function drainEvents() {
  if (!S) return;
  const events = S.events;
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    render.onEvent(e);
    handleEvent(e);
  }
  events.length = 0;
}

function handleEvent(e) {
  switch (e.t) {
    case 'shot':
      audio.play('shot_' + e.w);
      break;
    case 'dry': audio.play('dry'); break;
    case 'reload': audio.play('reload'); break;
    case 'switch': audio.play('switch'); render.setWeaponModel(e.w); break;
    case 'enemyHit': {
      audio.play('enemy_hit');
      const pt = render.project(e.x, e.y, e.z);
      if (pt.visible) ui.damageNumber(pt.x, pt.y, e.dmg, e.head ? 'head' : '');
      ui.hitmarker(e.head);
      if (e.head) audio.play('headshot');
      else audio.play('hit');
      break;
    }
    case 'kill': {
      audio.play('enemy_kill');
      const pt = render.project(e.x, e.y, e.z);
      if (pt.visible) ui.damageNumber(pt.x, pt.y - 18, '☠', 'kill');
      break;
    }
    case 'streak':
      ui.streak(D.content.streaks[Math.min(4, e.n - 2)] || '');
      break;
    case 'hurt':
      ui.vignette(0.75);
      audio.play('player_hit');
      if (ui.settings.vibe === 'on' && navigator.vibrate) navigator.vibrate(35);
      break;
    case 'death': audio.play('player_death'); break;
    case 'explosion':
      audio.play('explosion');
      break;
    case 'spawn': break;
    case 'waveStart':
      audio.play('wave_start');
      ui.announce(`الموجة ${ar(e.n)}: ${e.name}`);
      audio.setWave(e.n);
      break;
    case 'waveClear':
      audio.play('wave_clear');
      ui.announce(`خلصت الموجة ${ar(e.n)}`, 1400);
      setTimeout(() => ui.toast(D.content.hints[Math.floor(Math.random() * D.content.hints.length)], 'good'), 600);
      break;
    case 'questDone':
      audio.play('quest');
      ui.toast(`خلصت: ${e.title}  +${ar(e.reward)}`, 'good');
      break;
    case 'questStart':
      ui.toast(`مهمة جديدة: ${e.title}`);
      break;
    case 'carry': ui.toast('شايل الشنطة. وصّلها للنقطة الخضرا'); break;
    case 'carryFail': ui.toast('الوقت خلص على الشنطة'); break;
    case 'pickup': audio.play('pickup'); break;
    case 'victory': break;
    case 'defeat': break;
  }
}

// ---------------- سهم المهمة ----------------
const arrowV = new THREE.Vector3();
function updateArrow() {
  if (!S) return;
  const q = S.quests.list[S.quests.current];
  if (!q || q.state !== 'active') { ui.setArrow(null); return; }
  let x = null, z = null;
  if (q.type === 'defend') { x = q.worldAt.x; z = q.worldAt.z; }
  else if (q.type === 'deliver') {
    if (q.carrying) { x = q.worldTo.x; z = q.worldTo.z; }
    else { x = q.worldFrom.x; z = q.worldFrom.z; }
  }
  if (x === null) { ui.setArrow(null); return; }
  const p = S.players.p1;
  const dist = Math.hypot(x - p.pos.x, z - p.pos.z);
  const pt = render.project(x, D.quests.markerHeight * 0.6, z);
  const W = window.innerWidth, H = window.innerHeight;
  if (pt.visible && pt.x > 40 && pt.x < W - 40 && pt.y > 60 && pt.y < H - 60) { ui.setArrow(null); return; }
  const cx = W / 2, cy = H / 2;
  let dx = pt.x - cx, dy = pt.y - cy;
  if (!isFinite(dx) || !isFinite(dy) || (dx === 0 && dy === 0)) { dx = 0; dy = -1; }
  const ang = Math.atan2(dy, dx);
  const margin = 44;
  const rx = (W / 2 - margin), ry = (H / 2 - margin);
  const k = Math.min(rx / Math.max(1, Math.abs(dx)), ry / Math.max(1, Math.abs(dy)));
  ui.setArrow({
    x: cx + dx * Math.min(k, 1), y: cy + dy * Math.min(k, 1),
    dist, angle: ang + Math.PI / 2
  });
}

// ---------------- جودة تلقائية ----------------
function autoQuality(now) {
  fpsWatch.frames++;
  if (now - fpsWatch.t < 2000) return;
  fps = (fpsWatch.frames * 1000) / (now - fpsWatch.t);
  fpsWatch.frames = 0; fpsWatch.t = now;
  if (ui.settings.quality !== 'auto') return;
  const lv = fpsWatch.level;
  if (fps < 45 && lv < 1) { render.setQuality('mid'); fpsWatch.level = 1; }
  if (fps < 38 && lv < 2) { render.setQuality('low'); fpsWatch.level = 2; }
  if (fps < 30 && lv < 3) { render.setQuality('low'); fpsWatch.level = 3; }
}
window.__ww3fps = () => fps;

// ---------------- مشهد البداية ----------------
const idleState = createState('port', {});
idleState.phase = 'menu';
idleState.players.p1.pos = { x: 0, y: 0, z: 12 };
render.buildWorld(idleState);
render.setQuality('auto');
render.frame(idleState, 0.016);

// ---------------- أحداث الإدخال ----------------
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (!S) return;
  if (e.code === 'Escape') { if (S.phase === 'playing') pause(); else if (S.phase === 'paused') resume(); }
  if (S.phase !== 'playing') return;
  if (e.code === 'KeyR') ui.input.reload = true;
  if (e.code === 'KeyQ') ui.input.cycle = true;
  if (e.code === 'Digit1') ui.input.slot = 1;
  if (e.code === 'Digit2') ui.input.slot = 2;
  if (e.code === 'Digit3') ui.input.slot = 3;
  if (e.code === 'Digit4') ui.input.slot = 4;
  if (e.code === 'KeyM') {
    const m = !audio.isMuted();
    audio.mute(m);
    ui.toast(m ? 'الصوت مقفول' : 'الصوت مفتوح');
  }
  if (S.bot.enabled) {
    S.bot.enabled = false; ui.setBotUI(false); ui.toast('خدت التحكم');
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

window.addEventListener('pointerdown', () => { audio.init(); audio.unlock(); }, { once: true });
window.addEventListener('keydown', () => { audio.init(); audio.unlock(); }, { once: true });

canvas.addEventListener('mousedown', (e) => {
  if (!S || S.phase !== 'playing') return;
  if (S.bot.enabled) { S.bot.enabled = false; ui.setBotUI(false); ui.toast('خدت التحكم'); }
  if (e.button === 0) mouseDown = true;
  if (e.button === 2) mouseRight = true;
  if (!pointerLocked && canvas.requestPointerLock) canvas.requestPointerLock();
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 0) mouseDown = false;
  if (e.button === 2) mouseRight = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === canvas; });
window.addEventListener('mousemove', (e) => {
  if (!S || S.phase !== 'playing') return;
  const s = rad(D.player.mouseSensitivity) * (ui.settings.sens || 1);
  mouseLook.dYaw += e.movementX * s;
  mouseLook.dPitch += e.movementY * s;
});
window.addEventListener('resize', () => { render.resize(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S && S.phase === 'playing') pause(); });

// زرار الوقفة
const pauseBtn = document.getElementById('btn-pause');
if (pauseBtn) pauseBtn.addEventListener('click', (e) => { e.preventDefault(); pause(); });

// تلميح الاتجاه في الوضع الرأسي
let hintShown = false, hintAt = 0;
function checkOrientation() {
  const hint = document.getElementById('rotate-hint');
  if (!hint) return;
  const portrait = window.innerHeight > window.innerWidth;
  const want = portrait && ui.touch && S && S.phase === 'playing' && !hintShown;
  if (want && hintAt === 0) hintAt = performance.now();
  if (hintAt && performance.now() - hintAt > 6000) { hintShown = true; }
  hint.classList.toggle('hidden', !(want && !hintShown));
}

function lockLandscape() {
  try {
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  } catch (e) {}
  checkOrientation();
}
window.addEventListener('orientationchange', () => setTimeout(checkOrientation, 200));
setInterval(checkOrientation, 1500);

requestAnimationFrame(loop);

// واجهة للتشخيص والاختبار
window.__ww3 = {
  get state() { return S; },
  start: (id) => startGame(id),
  pause, resume,
  ui, render,
  bot: (on) => { if (!S) return; S.bot.enabled = on; ui.setBotUI(on); },
  hurt: (n) => { if (S) hurtPlayer(S, n || 999, 0, 0); },
  fps: () => fps
};
