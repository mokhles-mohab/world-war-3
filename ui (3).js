// ============================================================
// ui.js — الواجهة العربية، الـHUD، تحكم اللمس، الحفظ
// ============================================================
import { D, mapById, currentWeapon, clamp, rad } from './state.js';

const $ = (id) => document.getElementById(id);
const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR[+d]);

const LS_KEY = 'ww3.v1';
const DEF_SETTINGS = { sens: 1, quality: 'auto', botLevel: 'mid', vol: 0.7, vibe: 'on' };

export function loadStore() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || '{}'); } catch (e) { return {}; }
}
export function saveStore(s) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch (e) {}
}
export function getSettings() {
  const s = loadStore();
  return Object.assign({}, DEF_SETTINGS, s.settings || {});
}
export function saveSettings(patch) {
  const s = loadStore();
  s.settings = Object.assign({}, DEF_SETTINGS, s.settings || {}, patch);
  saveStore(s);
  return s.settings;
}
export function getBest(mapId, isBot) {
  const s = loadStore();
  const b = s.best || {};
  return (b[isBot ? mapId + ':bot' : mapId] || 0);
}
export function setBest(mapId, score, isBot) {
  const s = loadStore();
  s.best = s.best || {};
  const key = isBot ? mapId + ':bot' : mapId;
  const prev = s.best[key] || 0;
  if (score > prev) { s.best[key] = score; saveStore(s); return true; }
  return false;
}

export function createUI(cb) {
  const ui = {
    input: { mx: 0, mz: 0, dYaw: 0, dPitch: 0, fire: false, firePressed: false,
      reload: false, cycle: false, crouch: false, ads: false, slot: 0 },
    settings: getSettings(),
    screen: 'start',
    touch: ('ontouchstart' in window) || navigator.maxTouchPoints > 0,
    announceT: 0, hitT: 0, vignetteT: 0, botOn: false
  };

  if (ui.touch) document.body.classList.add('touch');

  // ---------------- الشاشات ----------------
  const screens = ['start', 'maps', 'pause', 'quests', 'result', 'settings'];
  function show(name) {
    for (const s of screens) {
      const el = $('screen-' + s);
      if (el) el.classList.toggle('hidden', s !== name);
    }
    $('hud').classList.toggle('hidden', name !== 'play');
    ui.screen = name;
  }
  ui.show = show;

  // ---------------- كروت الخرايط ----------------
  function stars(mult) {
    const n = mult <= 1.0 ? 1 : mult <= 1.15 ? 2 : 3;
    return '★'.repeat(n) + '☆'.repeat(3 - n);
  }
  function buildMaps() {
    const wrap = $('map-cards');
    wrap.innerHTML = '';
    D.maps.forEach((m, i) => {
      const b = document.createElement('button');
      b.className = 'map-card';
      b.type = 'button';
      b.style.setProperty('--mc', m.palette.ground);
      const best = getBest(m.id, false);
      const bestBot = getBest(m.id, true);
      b.innerHTML = `<span class="mc-name">${m.name}</span>
        <span class="mc-desc">${m.desc}</span>
        <span class="mc-meta"><span class="stars">${stars(m.difficultyMult)}</span>
        <span class="best">${best ? 'أفضل: ' + ar(best) : 'لسه مفيش'}</span></span>
        <span class="mc-desc">${bestBot ? 'بوت: ' + ar(bestBot) : 'بوت: —'}</span>`;
      b.addEventListener('click', () => cb.onMapPick(m.id, i));
      wrap.appendChild(b);
    });
    const mini = $('map-mini');
    if (mini) {
      mini.innerHTML = '';
      D.maps.forEach((m) => {
        const d = document.createElement('div');
        d.className = 'mm';
        d.innerHTML = `<b>${m.name}</b><span>${m.desc}</span>`;
        mini.appendChild(d);
      });
    }
  }
  ui.buildMaps = buildMaps;

  // ---------------- HUD ----------------
  const el = {
    hp: $('hp-num'), hpFill: $('hp-fill'), ammo: $('ammo-val'), wpn: $('wpn-name'),
    wave: $('wave-label'), waveLeft: $('wave-left'), score: $('score-val'),
    qcIndex: $('qc-index'), qcTitle: $('qc-title'), qcFill: $('qc-fill'), qcProg: $('qc-prog'),
    cross: $('crosshair'), hit: $('hitmarker'), ann: $('announce'), streak: $('streak'),
    toast: $('toast-wrap'), dmg: $('dmg-layer'), vig: $('vignette'),
    botBtn: $('bot-btn'), botLabel: $('bot-btn-label'), botPill: $('bot-pill'), botFrame: $('bot-frame'),
    arrow: $('quest-arrow'), arrowDist: $('quest-dist'), arrowIcon: $('quest-arrow').querySelector('.arr')
  };

  ui.updateHUD = function (S) {
    const p = S.players.p1;
    const hp = Math.max(0, Math.round(p.hp));
    el.hp.textContent = ar(hp);
    el.hpFill.style.width = clamp(hp, 0, 100) + '%';
    el.hpFill.classList.toggle('low', hp <= 30);
    const w = currentWeapon(p);
    const mag = p.ammo[w.id][0];
    const res = p.ammo[w.id][1];
    el.ammo.innerHTML = `<b>${ar(mag)}</b><span>/</span><em>${w.infiniteReserve ? '∞' : ar(res)}</em>`;
    el.ammo.classList.toggle('empty', mag === 0);
    el.wpn.textContent = w.name;
    const total = D.waves.list.length;
    el.wave.textContent = `الموجة ${ar(Math.max(1, S.waves.index))} / ${ar(total)}`;
    const left = S.enemies.filter((e) => e.state !== 'dead').length + S.waves.queue.length;
    el.waveLeft.textContent = S.waves.active ? `فاضل ${ar(left)}` : `استعد، الموجة الجاية في ${ar(Math.ceil(S.waves.restT))}`;
    el.score.textContent = ar(S.score.total);

    const q = S.quests.list[S.quests.current];
    if (q) {
      el.qcIndex.textContent = `المهمة ${ar(q.index + 1)}/${ar(S.quests.list.length)}`;
      el.qcTitle.textContent = q.title;
      const pct = clamp((q.progress / q.need) * 100, 0, 100);
      el.qcFill.style.width = pct + '%';
      el.qcProg.textContent = q.type === 'kill' || q.type === 'headshot'
        ? `${ar(Math.min(q.progress, q.need))}/${ar(q.need)}`
        : `${ar(Math.floor(q.progress))}/${ar(q.need)}${q.type === 'survive' || q.type === 'defend' ? ' ث' : ''}`;
    }
    // التصويب بيتوسع مع الانتشار
    const spread = (p.ads ? w.spreadAds : w.spreadHip + p.bloom);
    const gap = clamp(4 + spread * 1.6, 4, 22);
    const ch = el.cross.children;
    ch[0].style.top = (12 - gap) + 'px';
    ch[1].style.bottom = (12 - gap) + 'px';
    ch[2].style.left = (12 - gap) + 'px';
    ch[3].style.right = (12 - gap) + 'px';
    el.cross.classList.remove('hidden');
  };

  ui.setBotUI = function (on) {
    ui.botOn = on;
    el.botLabel.textContent = on ? 'خد التحكم' : 'شغّل البوت';
    el.botBtn.classList.toggle('on', on);
    el.botPill.classList.toggle('hidden', !on);
    el.botFrame.classList.toggle('hidden', !on);
  };

  ui.announce = function (text, ms) {
    el.ann.textContent = text;
    el.ann.classList.remove('hidden');
    el.ann.style.animation = 'none';
    void el.ann.offsetWidth;
    el.ann.style.animation = '';
    ui.announceT = (ms || 1500) / 1000;
  };
  ui.streak = function (text) {
    el.streak.textContent = text;
    el.streak.classList.remove('hidden');
    ui.streakT = 1.2;
  };
  ui.toast = function (text, kind) {
    const d = document.createElement('div');
    d.className = 'toast' + (kind === 'good' ? ' good' : '');
    d.textContent = text;
    el.toast.appendChild(d);
    setTimeout(() => d.remove(), 2600);
    while (el.toast.children.length > 3) el.toast.firstChild.remove();
  };
  ui.hitmarker = function (head) {
    el.hit.classList.toggle('head', !!head);
    el.hit.classList.remove('hidden');
    ui.hitT = 0.12;
  };
  ui.vignette = function (strength) {
    ui.vignetteT = 0.55;
    el.vig.style.opacity = String(clamp(strength || 0.6, 0, 1));
  };
  ui.damageNumber = function (x, y, dmg, kind) {
    const d = document.createElement('div');
    d.className = 'dmg' + (kind ? ' ' + kind : '');
    d.textContent = ar(dmg);
    d.style.left = x + 'px';
    d.style.top = y + 'px';
    el.dmg.appendChild(d);
    setTimeout(() => d.remove(), 620);
  };
  ui.setArrow = function (info) {
    if (!info) { el.arrow.classList.add('hidden'); return; }
    el.arrow.classList.remove('hidden');
    el.arrow.style.left = info.x + 'px';
    el.arrow.style.top = info.y + 'px';
    el.arrowDist.textContent = ar(Math.round(info.dist)) + ' م';
    el.arrowIcon.style.transform = `rotate(${info.angle}rad)`;
  };

  ui.tick = function (dt) {
    if (ui.announceT > 0) { ui.announceT -= dt; if (ui.announceT <= 0) el.ann.classList.add('hidden'); }
    if (ui.hitT > 0) { ui.hitT -= dt; if (ui.hitT <= 0) el.hit.classList.add('hidden'); }
    if (ui.streakT > 0) { ui.streakT -= dt; if (ui.streakT <= 0) el.streak.classList.add('hidden'); }
    if (ui.vignetteT > 0) { ui.vignetteT -= dt; if (ui.vignetteT <= 0) el.vig.style.opacity = '0'; }
  };

  // ---------------- شاشة المهام ----------------
  ui.renderQuests = function (S) {
    const list = $('quest-list');
    list.innerHTML = '';
    S.quests.list.forEach((q) => {
      const d = document.createElement('div');
      d.className = 'qitem ' + (q.state === 'active' ? 'active' : q.state === 'done' ? 'done' : '');
      const stateTxt = q.state === 'done' ? 'خلصت' : q.state === 'active' ? 'شغالة' : 'مقفولة';
      const pct = clamp((q.progress / q.need) * 100, 0, 100);
      d.innerHTML = `<div class="qh"><span class="qt">${ar(q.index + 1)}. ${q.title}</span>
        <span class="qs">${stateTxt} · ${ar(q.reward)} نقطة</span></div>
        <div class="qd">${q.desc}</div>
        <div class="qbar"><i style="width:${pct}%"></i></div>`;
      list.appendChild(d);
    });
  };

  // ---------------- النتيجة ----------------
  ui.showResult = function (S, isBot, newBest) {
    const win = S.outcome === 'victory';
    $('res-title').textContent = win ? 'خلصت' : 'الصحة خلصت';
    let line;
    if (win) {
      line = S.players.p1.hp >= 99.5 ? D.content.victoryPerfect
        : D.content.victory[Math.floor(Math.random() * D.content.victory.length)];
    } else {
      line = D.content.defeat[Math.floor(Math.random() * D.content.defeat.length)];
    }
    $('res-line').textContent = line;
    const secs = Math.round(S.time);
    const qDone = S.quests.list.filter((q) => q.state === 'done').length;
    const cells = [
      ['القتلات', ar(S.score.kills)],
      ['هيدشوت', ar(S.score.headshots)],
      ['الدقة', ar(S.score.accuracy || 0) + '٪'],
      ['الوقت', `${ar(Math.floor(secs / 60))}:${ar(String(secs % 60).padStart(2, '0'))}`],
      ['المهام', `${ar(qDone)}/${ar(S.quests.list.length)}`],
      ['النقاط', ar(S.score.total)]
    ];
    $('res-grid').innerHTML = cells.map((c) => `<div class="cell"><b>${c[1]}</b><span>${c[0]}</span></div>`).join('');
    const bestTxt = isBot ? 'أفضل نتيجة (بوت): ' : 'أفضل نتيجة: ';
    const best = getBest(S.mapId, isBot);
    $('res-best').innerHTML = newBest
      ? `<span class="${isBot ? 'bot' : ''}">${bestTxt}${ar(best)} — رقم جديد</span>`
      : `${bestTxt}${ar(best)}`;
    show('result');
  };

  // ---------------- تحكم اللمس ----------------
  const joyZone = $('joy-zone'), lookZone = $('look-zone');
  const joyBase = $('joy-base'), joyKnob = $('joy-knob');
  const fireBtn = $('btn-fire'), switchBtn = $('btn-switch'), reloadBtn = $('btn-reload'), crouchBtn = $('btn-crouch');
  let joyId = null, lookId = null, joyStart = { x: 0, y: 0 };

  function sensRad() { return rad(D.player.touchSensitivity) * (ui.settings.sens || 1); }

  function onJoyDown(ev) {
    if (joyId !== null) return;
    joyId = ev.pointerId;
    joyStart.x = ev.clientX; joyStart.y = ev.clientY;
    joyBase.style.left = ev.clientX + 'px';
    joyBase.style.top = ev.clientY + 'px';
    joyBase.classList.remove('hidden');
    joyKnob.style.transform = 'translate(0,0)';
    joyZone.setPointerCapture(ev.pointerId);
    cb.onPlayTouch && cb.onPlayTouch();
    ev.preventDefault();
  }
  function onJoyMove(ev) {
    if (ev.pointerId !== joyId) return;
    const dx = ev.clientX - joyStart.x;
    const dy = ev.clientY - joyStart.y;
    const max = 56;
    const len = Math.hypot(dx, dy);
    const k = len > max ? max / len : 1;
    joyKnob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    ui.input.mx = clamp((dx * k) / max, -1, 1);
    ui.input.mz = clamp((-dy * k) / max, -1, 1);
    ev.preventDefault();
  }
  function onJoyUp(ev) {
    if (ev.pointerId !== joyId) return;
    joyId = null;
    ui.input.mx = 0; ui.input.mz = 0;
    joyBase.classList.add('hidden');
  }
  function onLookDown(ev) {
    if (lookId !== null) return;
    lookId = ev.pointerId;
    lookZone.setPointerCapture(ev.pointerId);
    cb.onPlayTouch && cb.onPlayTouch();
    ev.preventDefault();
  }
  function onLookMove(ev) {
    if (ev.pointerId !== lookId) return;
    const s = sensRad();
    ui.input.dYaw += ev.movementX !== undefined && ev.movementX !== 0 ? ev.movementX * s : (ev.clientX - (ui._lx || ev.clientX)) * s;
    ui.input.dPitch += ev.movementY !== undefined && ev.movementY !== 0 ? ev.movementY * s : (ev.clientY - (ui._ly || ev.clientY)) * s;
    ui._lx = ev.clientX; ui._ly = ev.clientY;
    ev.preventDefault();
  }
  function onLookUp(ev) {
    if (ev.pointerId !== lookId) return;
    lookId = null; ui._lx = null; ui._ly = null;
  }

  if (joyZone) {
    joyZone.addEventListener('pointerdown', onJoyDown);
    joyZone.addEventListener('pointermove', onJoyMove);
    joyZone.addEventListener('pointerup', onJoyUp);
    joyZone.addEventListener('pointercancel', onJoyUp);
    lookZone.addEventListener('pointerdown', onLookDown);
    lookZone.addEventListener('pointermove', onLookMove);
    lookZone.addEventListener('pointerup', onLookUp);
    lookZone.addEventListener('pointercancel', onLookUp);
  }
  function holdBtn(btn, on, off) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault(); btn.classList.add('held');
      cb.onPlayTouch && cb.onPlayTouch();
      on && on();
    });
    const up = (e) => { btn.classList.remove('held'); off && off(); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  }
  holdBtn(fireBtn, () => { ui.input.fire = true; ui.input.firePressed = true; }, () => { ui.input.fire = false; });
  holdBtn(crouchBtn, () => { ui.input.crouch = true; }, () => { ui.input.crouch = false; });
  holdBtn(switchBtn, () => { ui.input.cycle = true; }, null);
  holdBtn(reloadBtn, () => { ui.input.reload = true; }, null);

  // ---------------- أزرار عامة ----------------
  const bind = (id, fn) => { const e = $(id); if (e) e.addEventListener('click', (ev) => { ev.preventDefault(); fn(ev); }); };
  bind('btn-start', () => cb.onStart());
  bind('btn-settings-top', () => openSettings('start'));
  bind('btn-maps-back', () => show('start'));
  bind('btn-maps-settings', () => openSettings('maps'));
  bind('btn-resume', () => cb.onResume());
  bind('btn-pause-bot', () => cb.onBotToggle());
  bind('btn-pause-quests', () => cb.onQuests());
  bind('btn-pause-settings', () => openSettings('pause'));
  bind('btn-restart', () => cb.onRestart());
  bind('btn-exit', () => cb.onExit());
  bind('btn-quests-back', () => cb.onQuestsBack());
  bind('btn-retry', () => cb.onRetry());
  bind('btn-nextmap', () => cb.onNextMap());
  bind('btn-res-menu', () => cb.onMenu());
  bind('btn-settings-back', () => show(ui._settingsFrom || 'start'));
  bind('btn-wipe', () => { const s = loadStore(); s.best = {}; saveStore(s); buildMaps(); ui.toast('أفضل النتائج اتمسحت'); });
  bind('btn-rotate-ok', () => $('rotate-hint').classList.add('hidden'));
  bind('bot-btn', () => cb.onBotToggle());
  bind('quest-card', () => cb.onQuests());

  // ---------------- الإعدادات ----------------
  const setSens = $('set-sens'), setVol = $('set-vol');
  function syncSettingsUI() {
    const s = ui.settings;
    setSens.value = s.sens;
    $('set-sens-out').textContent = ar(Number(s.sens).toFixed(2));
    setVol.value = s.vol;
    $('set-vol-out').textContent = ar(Math.round(s.vol * 100)) + '٪';
    document.querySelectorAll('#set-quality button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.quality));
    document.querySelectorAll('#set-botlevel button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.botLevel));
    document.querySelectorAll('#set-vibe button').forEach((b) => b.classList.toggle('on', b.dataset.v === s.vibe));
  }
  function openSettings(from) {
    ui._settingsFrom = from;
    syncSettingsUI();
    show('settings');
  }
  ui.openSettings = openSettings;
  if (setSens) {
    setSens.addEventListener('input', () => {
      ui.settings = saveSettings({ sens: Number(setSens.value) });
      $('set-sens-out').textContent = ar(Number(setSens.value).toFixed(2));
      cb.onSettings && cb.onSettings(ui.settings);
    });
    setVol.addEventListener('input', () => {
      ui.settings = saveSettings({ vol: Number(setVol.value) });
      $('set-vol-out').textContent = ar(Math.round(setVol.value * 100)) + '٪';
      cb.onSettings && cb.onSettings(ui.settings);
    });
  }
  function segBind(id, key) {
    const box = $(id);
    if (!box) return;
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      ui.settings = saveSettings({ [key]: b.dataset.v });
      syncSettingsUI();
      cb.onSettings && cb.onSettings(ui.settings);
    });
  }
  segBind('set-quality', 'quality');
  segBind('set-botlevel', 'botLevel');
  segBind('set-vibe', 'vibe');
  syncSettingsUI();

  ui.resetInput = function () {
    ui.input.mx = 0; ui.input.mz = 0; ui.input.dYaw = 0; ui.input.dPitch = 0;
    ui.input.fire = false; ui.input.firePressed = false;
    ui.input.reload = false; ui.input.cycle = false; ui.input.crouch = false;
    ui.input.ads = false; ui.input.slot = 0;
  };

  ui.consumeLook = function () {
    const d = { dYaw: ui.input.dYaw, dPitch: ui.input.dPitch };
    ui.input.dYaw = 0; ui.input.dPitch = 0;
    return d;
  };

  buildMaps();
  show('start');
  return ui;
}
