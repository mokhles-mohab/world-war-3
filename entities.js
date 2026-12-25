// ============================================================
// entities.js — كل الأشكال بتتولد بالكود. صفر ملفات.
// ============================================================
import * as THREE from './three.module.js';

// ---------- أدوات دمج ----------
function part(w, h, d, x, y, z, color, ry) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  const ng = g.toNonIndexed();
  g.dispose();
  const n = ng.attributes.position.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color(color); // ColorManagement بيحوّل من sRGB للخطي مرة واحدة
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

function mergeParts(list) {
  let total = 0;
  for (const g of list) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  let o = 0;
  for (const g of list) {
    const p = g.attributes.position.array, nn = g.attributes.normal.array, cc = g.attributes.color.array;
    pos.set(p, o * 3); nor.set(nn, o * 3); col.set(cc, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeBoundingSphere();
  return geo;
}

export const lambertVC = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// ---------- الجندي ----------
export function makeSoldierGeo(tint) {
  const parts = [
    part(0.50, 0.70, 0.30, 0, 1.20, 0, tint),
    part(0.56, 0.34, 0.36, 0, 1.55, 0, tint),
    part(0.26, 0.26, 0.26, 0, 1.82, 0, '#c8a882'),
    part(0.30, 0.16, 0.30, 0, 1.92, 0, '#2f2f33'),
    part(0.16, 0.55, 0.16, -0.33, 1.35, 0.02, tint),
    part(0.16, 0.55, 0.16, 0.33, 1.35, 0.02, tint),
    part(0.18, 0.75, 0.20, -0.14, 0.42, 0, '#3a3a3e'),
    part(0.18, 0.75, 0.20, 0.14, 0.42, 0, '#3a3a3e'),
    part(0.34, 0.40, 0.20, 0, 1.28, -0.24, '#2a2a2e'),
    part(0.10, 0.12, 0.70, 0.28, 1.30, 0.35, '#22222a')
  ];
  return mergeParts(parts);
}

// درع الحصني
export function makeShieldGeo() {
  return mergeParts([
    part(0.10, 0.85, 0.72, 0, 1.25, 0.34, '#6a6a72'),
    part(0.06, 0.22, 0.60, 0.05, 1.70, 0.34, '#8a8a92')
  ]);
}

// ---------- الدبابة ----------
export function makeTankGeo() {
  const body = '#3a3a40', dark = '#26262b', track = '#1e1e22';
  const parts = [
    part(3.0, 1.2, 4.0, 0, 0.95, 0, body),
    part(2.0, 0.9, 2.0, 0, 1.85, -0.2, '#45454c'),
    part(0.26, 0.26, 2.6, 0, 2.0, 1.5, dark),
    part(0.5, 0.5, 0.5, 0, 2.0, 2.7, dark),
    part(0.4, 0.8, 4.1, -1.35, 0.45, 0, track),
    part(0.4, 0.8, 4.1, 1.35, 0.45, 0, track),
    part(0.5, 0.4, 0.5, -0.8, 1.75, -0.9, dark),
    part(0.5, 0.4, 0.5, 0.8, 1.75, -0.9, dark),
    part(1.2, 0.25, 0.4, 0, 1.35, -2.05, dark),
    part(0.12, 0.9, 0.12, -1.1, 2.6, -1.2, '#5a5a62'),
    part(0.6, 0.3, 0.6, 1.0, 1.7, -1.4, '#2e2e33'),
    part(0.9, 0.12, 0.5, 0, 2.32, -0.2, '#202024')
  ];
  return mergeParts(parts);
}

// ---------- السلاح في الإيد ----------
export function makeViewmodelGeo(id) {
  const metal = '#5a6270', dark = '#3a4048', wood = '#6b5236', hand = '#c8a882';
  let parts;
  if (id === 'shotgun') {
    parts = [
      part(0.11, 0.13, 0.95, 0, 0, 0, dark),
      part(0.07, 0.07, 0.55, 0, 0.03, 0.62, metal),
      part(0.13, 0.10, 0.30, 0, -0.02, -0.30, wood),
      part(0.10, 0.22, 0.14, 0, -0.14, 0.12, hand),
      part(0.09, 0.20, 0.12, 0, -0.13, -0.34, hand)
    ];
  } else if (id === 'sniper') {
    parts = [
      part(0.09, 0.11, 1.35, 0, 0, 0.1, dark),
      part(0.05, 0.05, 0.75, 0, 0.02, 0.95, metal),
      part(0.08, 0.16, 0.20, 0, -0.10, -0.18, wood),
      part(0.06, 0.10, 0.36, 0, 0.12, 0.05, '#101418'),
      part(0.10, 0.20, 0.12, 0, -0.14, 0.22, hand),
      part(0.10, 0.18, 0.11, 0, -0.12, -0.28, hand)
    ];
  } else if (id === 'pistol') {
    parts = [
      part(0.07, 0.10, 0.30, 0, 0.03, 0.05, dark),
      part(0.06, 0.16, 0.09, 0, -0.08, -0.06, '#22262c'),
      part(0.08, 0.14, 0.10, 0, -0.10, 0.02, hand)
    ];
  } else {
    parts = [
      part(0.09, 0.12, 0.85, 0, 0, 0.05, metal),
      part(0.06, 0.06, 0.45, 0, 0.02, 0.62, dark),
      part(0.07, 0.22, 0.13, 0, -0.15, 0.02, dark),
      part(0.09, 0.09, 0.22, 0, 0.02, -0.34, '#1b1f24'),
      part(0.10, 0.20, 0.12, 0, -0.13, 0.24, hand),
      part(0.10, 0.18, 0.11, 0, -0.12, -0.20, hand)
    ];
  }
  return mergeParts(parts);
}

// ---------- تكستشرات كانفس ----------
function canvasTex(size, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat, repeat);
  t.anisotropy = 1;
  return t;
}

export function groundTexture(palette) {
  return canvasTex(256, (g, s) => {
    g.fillStyle = palette.ground;
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const r = Math.random();
      g.fillStyle = r > 0.5 ? palette.groundDetail : 'rgba(0,0,0,.16)';
      const w = 1 + Math.random() * 2.4;
      g.fillRect(Math.random() * s, Math.random() * s, w, w);
    }
    for (let i = 0; i < 26; i++) {
      g.strokeStyle = 'rgba(0,0,0,.12)';
      g.lineWidth = 0.6 + Math.random() * 1.4;
      g.beginPath();
      let x = Math.random() * s, y = Math.random() * s;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; g.lineTo(x, y); }
      g.stroke();
    }
  }, 10);
}

export function woodTexture() {
  return canvasTex(128, (g, s) => {
    g.fillStyle = '#8a6a44';
    g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      g.fillStyle = 'rgba(0,0,0,.16)';
      g.fillRect(0, y, s, 2);
      g.fillStyle = 'rgba(255,255,255,.05)';
      g.fillRect(0, y + 3, s, 2);
    }
    g.strokeStyle = 'rgba(0,0,0,.35)';
    g.lineWidth = 4;
    g.strokeRect(2, 2, s - 4, s - 4);
  }, 1);
}

export function softDotTexture() {
  return canvasTex(32, (g, s) => {
    const r = s / 2;
    const grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.4, 'rgba(255,255,255,.7)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });
}

export function flashTexture() {
  return canvasTex(64, (g, s) => {
    const r = s / 2;
    const grd = g.createRadialGradient(r, r, 0, r, r, r);
    grd.addColorStop(0, 'rgba(255,255,235,1)');
    grd.addColorStop(0.25, 'rgba(255,215,130,.95)');
    grd.addColorStop(0.7, 'rgba(255,160,40,.35)');
    grd.addColorStop(1, 'rgba(255,120,0,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(r, 2); g.lineTo(s - 2, r); g.lineTo(r, s - 2); g.lineTo(2, r);
    g.closePath(); g.fill();
  });
}

// ---------- الغطا ----------
export function propGeometry(type) {
  switch (type) {
    case 'crateWood': return new THREE.BoxGeometry(1.2, 1.2, 1.2).translate(0, 0.6, 0);
    case 'crateSteel': return new THREE.BoxGeometry(1.6, 1.2, 1.2).translate(0, 0.6, 0);
    case 'barrier': return new THREE.BoxGeometry(3.0, 1.1, 0.5).translate(0, 0.55, 0);
    case 'sandbag': return mergeParts([
      new THREE.BoxGeometry(0.9, 0.35, 0.45).translate(0, 0.175, 0).toNonIndexed(),
      new THREE.BoxGeometry(0.9, 0.35, 0.45).translate(0.18, 0.525, 0).toNonIndexed(),
      new THREE.BoxGeometry(0.9, 0.35, 0.45).translate(-0.1, 0.875, 0).toNonIndexed()
    ].map((g) => { const n = g.attributes.position.count; const a = new Float32Array(n * 3); a.fill(1); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }));
    case 'barrel':
    case 'explosiveBarrel': return new THREE.CylinderGeometry(0.38, 0.38, 1.05, 10, 1).translate(0, 0.525, 0);
    case 'pipe': return new THREE.CylinderGeometry(0.25, 0.25, 4, 8, 1).rotateZ(Math.PI / 2).translate(0, 0.3, 0);
    case 'rock': return new THREE.IcosahedronGeometry(1, 0).translate(0, 0.55, 0);
    case 'building': return mergeParts([
      part(8, 5, 8, 0, 2.5, 0, '#6f6a60'),
      part(5, 1.2, 5, 1, 5.6, 1, '#5d5850'),
      part(1.6, 2.2, 0.1, -2, 1.1, 4.02, '#2a2a2a')
    ]);
    case 'tower': return mergeParts([
      part(0.18, 3.2, 0.18, -1.0, 1.6, -1.0, '#5f5a52'),
      part(0.18, 3.2, 0.18, 1.0, 1.6, -1.0, '#5f5a52'),
      part(0.18, 3.2, 0.18, -1.0, 1.6, 1.0, '#5f5a52'),
      part(0.18, 3.2, 0.18, 1.0, 1.6, 1.0, '#5f5a52'),
      part(2.2, 0.2, 2.2, 0, 3.3, 0, '#6a6459'),
      part(2.6, 0.15, 2.6, 0, 3.9, 0, '#4c4740')
    ]);
    case 'palm': return mergeParts([
      part(0.36, 4.2, 0.36, 0, 2.1, 0, '#7a6440'),
      part(2.2, 0.08, 0.35, 0.8, 4.0, 0, '#6b7a4a', 0.25),
      part(2.2, 0.08, 0.35, -0.8, 4.0, 0, '#6b7a4a', -0.25),
      part(2.2, 0.08, 0.35, 0, 4.0, 0.8, '#6b7a4a', 0.25),
      part(2.2, 0.08, 0.35, 0, 4.0, -0.8, '#6b7a4a', -0.25),
      part(1.6, 0.07, 0.3, 0.6, 4.25, 0.6, '#5f6e42', 0.6),
      part(1.6, 0.07, 0.3, -0.6, 4.25, -0.6, '#5f6e42', -0.6)
    ]);
    case 'fence': return new THREE.BoxGeometry(0.08, 1.6, 2.2).translate(0, 0.8, 0);
    default: return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  }
}

export function propMaterial(type, tex) {
  if (type === 'crateWood') return new THREE.MeshLambertMaterial({ map: tex, color: '#b08a5e' });
  if (type === 'explosiveBarrel') return new THREE.MeshLambertMaterial({ color: '#b23a2a', emissive: '#3a0d06' });
  if (type === 'barrel') return new THREE.MeshLambertMaterial({ color: '#6a7a5a' });
  if (type === 'crateSteel') return new THREE.MeshLambertMaterial({ color: '#5c6670' });
  if (type === 'barrier') return new THREE.MeshLambertMaterial({ color: '#9a9a92' });
  if (type === 'sandbag') return new THREE.MeshLambertMaterial({ color: '#a89464', vertexColors: true });
  if (type === 'rock') return new THREE.MeshLambertMaterial({ color: '#8a8070', flatShading: true });
  if (type === 'pipe') return new THREE.MeshLambertMaterial({ color: '#7a6a55' });
  if (type === 'fence') return new THREE.MeshLambertMaterial({ color: '#5a5a58' });
  return new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
}
