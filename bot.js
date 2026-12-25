// ============================================================
// bot.js — بوت بيلعب مكان اللاعب بنفس القوانين
// مش معصوم: نفس الصحة، نفس الذخيرة، مفيش رؤية من ورا الحيطة
// ============================================================
import { D, rad, deg, clamp, angDiff, distXZ, enemyDef, currentWeapon, segBlocked, blockedAt, magOf, resOf } from './state.js';

function skill(level) { return D.bot.skills[level] || D.bot.skills.mid; }

function canSee(S, e, sk, yaw) {
  const p = S.players.p1;
  const d = distXZ(p.pos, e.pos);
  if (d > D.bot.perception.viewRange) return false;
  const dx = e.pos.x - p.pos.x, dz = e.pos.z - p.pos.z;
  const want = Math.atan2(-dx, -dz);
  if (Math.abs(angDiff(want, yaw)) > rad(D.bot.perception.fov / 2)) return false;
  const eye = p.pos.y + (p.crouch ? D.player.crouchEyeHeight : D.player.eyeHeight);
  if (segBlocked(S.colliders, p.pos.x, p.pos.z, e.pos.x, e.pos.z, eye, 1.0)) return false;
  return true;
}

function pickTarget(S, b, sk) {
  const p = S.players.p1;
  let best = null, bestScore = 0;
  for (const e of S.enemies) {
    if (e.state === 'dead' || e.state === 'spawning') continue;
    if (!canSee(S, e, sk, p.yaw)) continue;
    const d = Math.max(1, distXZ(p.pos, e.pos));
    const w = D.bot.threatWeight[e.type] || 1;
    const s = w / d;
    if (s > bestScore) { bestScore = s; best = e; }
  }
  return best;
}

function nearestEnemy(S, b, sk, anyDir) {
  const p = S.players.p1;
  let best = null, bd = 1e9;
  for (const e of S.enemies) {
    if (e.state === 'dead' || e.state === 'spawning') continue;
    const d = distXZ(p.pos, e.pos);
    if (!anyDir && !canSee(S, e, sk, p.yaw)) continue;
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

function questTarget(S) {
  const q = S.quests.list[S.quests.current];
  if (!q || q.state !== 'active') return null;
  if (q.type === 'defend') return { x: q.worldAt.x, z: q.worldAt.z, r: q.radius };
  if (q.type === 'deliver') {
    return q.carrying ? { x: q.worldTo.x, z: q.worldTo.z, r: q.radius }
      : { x: q.worldFrom.x, z: q.worldFrom.z, r: 2.2 };
  }
  return null;
}

// أقرب حاجز يقطع خط النظر بيننا وبين العدو
function findCover(S, e) {
  const p = S.players.p1;
  let best = null, bd = 1e9;
  for (const c of S.colliders) {
    if (c.dead || c.h < 1.0) continue;
    const cx = c.t === 'box' ? c.x : c.x;
    const cz = c.t === 'box' ? c.z : c.z;
    const d = Math.hypot(cx - p.pos.x, cz - p.pos.z);
    if (d > 12 || d < 0.6) continue;
    // نقطة خلف الحاجز بالنسبة للعدو
    const ox = cx - e.pos.x, oz = cz - e.pos.z;
    const ol = Math.max(0.01, Math.hypot(ox, oz));
    const px = cx + (ox / ol) * 1.1, pz = cz + (oz / ol) * 1.1;
    if (d < bd) { bd = d; best = { x: px, z: pz }; }
  }
  return best;
}

function decideState(S, b, sk) {
  const p = S.players.p1;
  const visible = b.target;
  const near = nearestEnemy(S, b, sk, true);
  const nearD = near ? distXZ(p.pos, near.pos) : 999;
  const w = currentWeapon(p);
  const mag = magOf(p, w.id);
  const res = resOf(p, w.id);
  const scores = {};
  scores.retreat = (p.hp < sk.retreatHp ? 100 : 0);
  scores.reload = ((mag === 0 && (res > 0 || w.infiniteReserve)) ||
    (mag < w.magSize * 0.25 && nearD > 15)) ? 80 : 0;
  scores.cover = (p.hp < 60 && S.time - p.lastHit < 2) ? 70 : 0;
  scores.engage = visible ? 60 : 0;
  scores.objective = (questTarget(S) && nearD > 18) ? 45 : 0;
  scores.patrol = 10;

  let bestState = b.state, bestScore = -1;
  for (const d of D.bot.decisions) {
    const s = scores[d.state] || 0;
    if (s > bestScore) { bestScore = s; bestState = d.state; }
  }
  // هيستيريسيس
  if (bestState !== b.state) {
    const cur = scores[b.state] || 0;
    if (S.time - b.stateT < D.bot.hysteresis.minStateTime) return b.state;
    if (bestScore - cur < D.bot.hysteresis.switchMargin && bestState !== 'retreat') return b.state;
    b.stateT = S.time;
  }
  return bestState;
}

function steerTo(S, p, tx, tz, out) {
  const dx = tx - p.pos.x, dz = tz - p.pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.35) { out.mx = 0; out.mz = 0; return; }
  const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw);
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
  const nx = dx / len, nz = dz / len;
  out.mz = nx * fx + nz * fz;
  out.mx = nx * rx + nz * rz;
}

export function createBotInput() {
  return { mx: 0, mz: 0, dYaw: 0, dPitch: 0, fire: false, reload: false, slot: 0, cycle: false, crouch: false, ads: false, firePressed: false };
}

export function botUpdate(S, dt) {
  const b = S.bot, p = S.players.p1, sk = skill(b.level);
  const inp = createBotInput();
  if (!p.alive) return inp;

  // ---- تفكير بعدد مرات في الثانية ----
  b.thinkT += dt;
  if (b.thinkT >= 1 / sk.thinkHz) {
    b.thinkT = 0;
    b.target = pickTarget(S, b, sk);
    b.state = decideState(S, b, sk);
  }
  const t = b.target && b.target.state !== 'dead' ? b.target : null;
  if (t) { if (b.targetId !== t.id) { b.targetId = t.id; b.seenAt = S.time; } }
  else { b.targetId = null; }

  // ---- تصويب ----
  const eye = p.pos.y + (p.crouch ? D.player.crouchEyeHeight : D.player.eyeHeight);
  if (t) {
    const def = enemyDef(t.type);
    const sc = def.scale || 1;
    const ty = t.pos.y + 1.15 * sc;
    const dx = t.pos.x - p.pos.x, dz = t.pos.z - p.pos.z;
    const dy = ty - eye;
    const dist = Math.hypot(dx, dz);
    const wantYaw = Math.atan2(-dx, -dz);
    const wantPitch = Math.atan2(dy, dist);
    const maxTurn = rad(sk.turnSpeed) * dt;
    inp.dYaw = clamp(angDiff(p.yaw, wantYaw), -maxTurn, maxTurn);
    inp.dPitch = clamp(p.pitch - wantPitch, -maxTurn, maxTurn);
    // خطأ التصويب: بيتحسب لكل طلقة، وبيكبر مع المسافة
    p.jitter = rad(sk.aimErrorBase + sk.aimErrorPerM * dist);
    b.aimErr = Math.abs(angDiff(p.yaw, wantYaw));
    b.dist = dist;
  } else {
    p.jitter = 0;
    b.aimErr = 999;
    // مفيش هدف ظاهر: لف ناحية أقرب عدو عشان تلاقيه، أو ناحية المهمة
    const near = nearestEnemy(S, b, sk, true);
    const qt = questTarget(S);
    let wantYaw = null;
    if (near) wantYaw = Math.atan2(-(near.pos.x - p.pos.x), -(near.pos.z - p.pos.z));
    else if (qt) wantYaw = Math.atan2(-(qt.x - p.pos.x), -(qt.z - p.pos.z));
    if (wantYaw !== null) {
      const maxTurn = rad(sk.turnSpeed) * dt;
      inp.dYaw = clamp(angDiff(p.yaw, wantYaw), -maxTurn, maxTurn);
    }
  }

  // ---- اختيار السلاح ----
  if (b.state === 'engage' || b.state === 'retreat') {
    const d = b.dist || 20;
    let want = d < D.bot.weapons.closeRange ? 'shotgun' : d > D.bot.weapons.longRange ? 'sniper' : 'rifle';
    if (magOf(p, want) === 0 && resOf(p, want) === 0 && !currentWeapon(p).infiniteReserve) want = 'pistol';
    if (p.weapon !== want && p.switchT <= 0) {
      const slot = D.weapons.find((w) => w.id === want).slot;
      inp.slot = slot;
    }
  }

  // ---- حركة حسب الحالة ----
  const w = currentWeapon(p);
  const mag = magOf(p, w.id);
  if (b.state === 'engage' && t) {
    b.strafeT += dt;
    if (b.strafeT > 1.2) { b.strafeT = 0; b.strafeDir *= -1; }
    const d = b.dist || 20;
    if (d < 7) { inp.mx = -b.strafeDir * 0.5; inp.mz = -1; }
    else if (d < 13) { inp.mx = b.strafeDir; inp.mz = -0.35; }
    else if (d > 26) { inp.mz = 0.9; inp.mx = b.strafeDir * 0.35; }
    else { inp.mx = b.strafeDir; inp.mz = 0.1; }
    inp.ads = d > 25 && w.id === 'sniper';
  } else if (b.state === 'retreat') {
    const near = nearestEnemy(S, b, sk, true);
    if (near) {
      let ax = p.pos.x - near.pos.x, az = p.pos.z - near.pos.z;
      const l = Math.max(0.01, Math.hypot(ax, az));
      ax /= l; az /= l;
      const tx = p.pos.x + ax * 10, tz = p.pos.z + az * 10;
      steerTo(S, p, tx, tz, inp);
    }
  } else if (b.state === 'cover') {
    const near = nearestEnemy(S, b, sk, true);
    const c = near ? findCover(S, near) : null;
    if (c) steerTo(S, p, c.x, c.z, inp);
    else if (near) {
      const ax = p.pos.x - near.pos.x, az = p.pos.z - near.pos.z;
      const l = Math.max(0.01, Math.hypot(ax, az));
      steerTo(S, p, p.pos.x + (ax / l) * 8, p.pos.z + (az / l) * 8, inp);
    }
    inp.crouch = true;
  } else if (b.state === 'objective') {
    const qt = questTarget(S);
    if (qt) steerTo(S, p, qt.x, qt.z, inp);
  } else if (b.state === 'reload') {
    inp.reload = true;
  } else {
    // دورية: اتحرك ناحية أقرب عدو مش ظاهر
    const near = nearestEnemy(S, b, sk, true);
    if (near) steerTo(S, p, near.pos.x, near.pos.z, inp);
  }

  // ---- ضرب ----
  const ready = t && (S.time - b.seenAt) > sk.reaction && b.aimErr < rad(6);
  if (ready && b.state !== 'reload') {
    if (w.auto) {
      if (b.burstLeft > 0) {
        inp.fire = true;
        if (p.fireCd <= 0) {
          b.burstLeft--;
          if (b.burstLeft <= 0) b.burstT = D.bot.burstGap;
        }
      } else {
        b.burstT -= dt;
        if (b.burstT <= 0) b.burstLeft = sk.burst;
      }
    } else {
      inp.fire = true;
    }
  }
  if (mag === 0) inp.reload = true;

  // ---- لو معلق ----
  const moved = Math.hypot(p.pos.x - b.lastPos.x, p.pos.z - b.lastPos.z);
  b.lastPos = b.lastPos || { x: p.pos.x, z: p.pos.z };
  if (moved < 0.02 && (inp.mx || inp.mz)) {
    b.stuckT += dt;
  } else {
    b.stuckT = Math.max(0, b.stuckT - dt * 0.5);
  }
  if (b.stuckT > D.bot.stuck.window) {
    // اختار أوسع اتجاه فاضي حوالين اللاعب
    let bestDir = null, bestOpen = -1;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      let open = 0;
      for (let d = 1; d <= 5; d++) {
        if (blockedAt(S.colliders, p.pos.x + dx * d, p.pos.z + dz * d, D.player.radius + 0.25)) break;
        open = d;
      }
      if (open > bestOpen) { bestOpen = open; bestDir = a; }
    }
    b.escT = D.bot.stuck.escapeTime * 1.3;
    b.escDir = bestDir === null ? Math.random() * Math.PI * 2 : bestDir;
    b.stuckT = 0;
  }
  if (b.escT > 0) {
    b.escT -= dt;
    inp.mx = Math.cos(b.escDir);
    inp.mz = Math.sin(b.escDir);
    inp.fire = false;
  }
  b.lastPos.x = p.pos.x; b.lastPos.z = p.pos.z;
  return inp;
}

export function setBotLevel(S, level) { S.bot.level = level; }
