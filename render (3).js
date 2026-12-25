// ============================================================
// render.js — كل الرسم. بيقرا state ومش بيكتب فيه.
// ============================================================
import * as THREE from './three.module.js';
import * as E from './entities.js';
import { D, mapById, enemyDef, currentWeapon, clamp, rad, lerp } from './state.js';

const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 0 && window.innerWidth < 1024);

export function createRender(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: false, powerPreference: 'high-performance', stencil: false
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x0b0f14, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(75, 1, 0.08, 70);
  camera.rotation.order = 'YXZ';

  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  const amb = new THREE.AmbientLight(0x556677, 0.6);
  scene.add(sun, amb);

  let quality = 'auto';
  let shadowsOn = false;
  const R = {
    renderer, scene, camera, sun, amb,
    world: null, enemyMeshes: new Map(), pools: {}, viewmodel: null, muzzle: null,
    shake: 0, shakeT: 0, flashT: 0, dust: null, markers: null,
    stats: { fps: 0, level: 0 }
  };

  // ---------- أحجام ----------
  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? D.perf.pixelRatioMobile : D.perf.pixelRatioDesktop);
    const scale = quality === 'high' ? 1 : quality === 'mid' ? 0.85 : quality === 'low' ? 0.7 : 1;
    renderer.setPixelRatio(dpr * scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function setQualityImpl(q) {
    quality = q;
    shadowsOn = q === 'high' && !isMobile;
    renderer.shadowMap.enabled = shadowsOn;
    sun.castShadow = shadowsOn;
    if (shadowsOn) {
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 60;
      const s = 25;
      sun.shadow.camera.left = -s; sun.shadow.camera.right = s;
      sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s;
    }
    if (R.world) R.world.traverse((o) => { if (o.isMesh) o.castShadow = shadowsOn && o.userData.shadow !== false; });
    resize();
  }

  // ---------- العالم ----------
  function clearWorld() {
    if (!R.world) return;
    scene.remove(R.world);
    R.world.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    R.world = null;
    R.enemyMeshes.clear();
    R.dust = null;
    R.markers = null;
  }

  function buildWorld(state) {
    clearWorld();
    const def = mapById(state.mapId);
    const pal = def.palette;
    const root = new THREE.Group();
    R.world = root;
    scene.add(root);

    scene.fog = new THREE.Fog(new THREE.Color(pal.fog), def.fogNear, def.fogFar);
    sun.color.set(pal.sun).lerp(new THREE.Color(0xffffff), 0.45);
    amb.color.set(pal.ambient).lerp(new THREE.Color(0xffffff), 0.7);
    amb.intensity = pal.ambientIntensity * 2.2;
    sun.intensity = pal.sunIntensity * 1.35;

    // الأرض
    const gTex = E.groundTexture(pal);
    gTex.repeat.set(1, 1);
    const groundGeo = new THREE.PlaneGeometry(def.size, def.size, 24, 24);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const n = Math.sin(x * 0.37) * Math.cos(z * 0.29) * 0.11 + Math.sin((x + z) * 0.11) * 0.06;
      pos.setY(i, n);
    }
    groundGeo.computeVertexNormals();
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshLambertMaterial({ map: gTex }));
    ground.receiveShadow = shadowsOn;
    root.add(ground);

    // حافة الخريطة: خندق داكن عشان ميبانش قطع
    const rimGeo = new THREE.PlaneGeometry(def.size + 60, def.size + 60);
    rimGeo.rotateX(-Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, new THREE.MeshLambertMaterial({ color: new THREE.Color(pal.ground).multiplyScalar(0.7) }));
    rim.position.y = -0.06;
    root.add(rim);

    // السماء
    const skyGeo = new THREE.SphereGeometry(60, 16, 10);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(pal.skyTop) },
        bottom: { value: new THREE.Color(pal.skyBottom) }
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(normalize(vP).y*1.4+0.25,0.0,1.0); gl_FragColor = vec4(mix(bottom, top, h),1.0); }'
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.renderOrder = -1000;
    sky.frustumCulled = false;
    root.add(sky);

    // الشمس
    const sunDir = new THREE.Vector3(-0.5, 0.62, -0.6).normalize();
    sun.position.copy(sunDir).multiplyScalar(40);
    sun.target.position.set(0, 0, 0);
    root.add(sun.target);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    disc.position.copy(sunDir).multiplyScalar(45);
    root.add(disc);
    R.sunDisc = disc;

    // أفق بعيد
    const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
    const skyMat2 = new THREE.MeshBasicMaterial({ color: 0x2a3038, fog: true });
    const skyCount = def.props.skyline || 20;
    const skyline = new THREE.InstancedMesh(skylineGeo, skyMat2, skyCount);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
    for (let i = 0; i < skyCount; i++) {
      const a = (i / skyCount) * Math.PI * 2 + Math.random() * 0.2;
      const r = 42 + Math.random() * 18;
      const h = 7 + Math.random() * 26;
      const w = 4 + Math.random() * 6;
      pv.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r);
      sc.set(w, h, w);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 3);
      m4.compose(pv, q, sc);
      skyline.setMatrixAt(i, m4);
    }
    skyline.instanceMatrix.needsUpdate = true;
    root.add(skyline);

    // السور
    const fenceGeo = E.propGeometry('fence');
    const fenceMat = new THREE.MeshLambertMaterial({ color: 0x5a5a58 });
    const fence = new THREE.InstancedMesh(fenceGeo, fenceMat, state.fence.length);
    state.fence.forEach((f, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), f.rot);
      pv.set(f.x, 0, f.z); sc.set(1, 1, 1);
      m4.compose(pv, q, sc);
      fence.setMatrixAt(i, m4);
    });
    fence.instanceMatrix.needsUpdate = true;
    root.add(fence);

    // الغطا — InstancedMesh لكل نوع
    const woodTex = E.woodTexture();
    const byType = {};
    for (const pr of state.props) (byType[pr.type] = byType[pr.type] || []).push(pr);
    R.propMeshes = {};
    for (const type of Object.keys(byType)) {
      const list = byType[type];
      const geo = E.propGeometry(type);
      const mat = E.propMaterial(type, woodTex);
      const inst = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((pr, i) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), pr.rot);
        pv.set(pr.x, 0, pr.z);
        sc.set(pr.scale, pr.scale, pr.scale);
        m4.compose(pv, q, sc);
        inst.setMatrixAt(i, m4);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.castShadow = shadowsOn;
      inst.receiveShadow = true;
      inst.userData.shadow = true;
      root.add(inst);
      R.propMeshes[type] = inst;
    }

    // غبار
    const dustGeo = new THREE.BufferGeometry();
    const dn = 100;
    const dpos = new Float32Array(dn * 3);
    for (let i = 0; i < dn; i++) {
      dpos[i * 3] = (Math.random() - 0.5) * 30;
      dpos[i * 3 + 1] = Math.random() * 6;
      dpos[i * 3 + 2] = (Math.random() - 0.5) * 30;
    }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
    const dustMat = new THREE.PointsMaterial({ color: 0xd9c9a8, size: 0.11, transparent: true,
      opacity: 0.3, depthWrite: false, map: E.softDotTexture(), sizeAttenuation: true });
    R.dust = new THREE.Points(dustGeo, dustMat);
    R.dust.frustumCulled = false;
    root.add(R.dust);

    buildPools(root);
    buildMarkers(root);
    buildViewmodel();
    resize();
    return root;
  }

  // ---------- البولات ----------
  function buildPools(root) {
    const P = R.pools;
    // خطوط الرصاص
    const tGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true);
    tGeo.rotateX(Math.PI / 2);
    tGeo.translate(0, 0, -0.5);
    P.tracers = [];
    for (let i = 0; i < D.perf.maxTracers; i++) {
      const m = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true,
        opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false;
      root.add(m); P.tracers.push({ mesh: m, life: 0 });
    }
    // انفجارات
    P.explosions = [];
    const exGeo = new THREE.SphereGeometry(1, 6, 4);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(exGeo, new THREE.MeshBasicMaterial({ color: 0xff9a3a, transparent: true,
        opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; root.add(m); P.explosions.push({ mesh: m, life: 0, max: 0.35 });
    }
    // قذائف العدو
    P.projectiles = [];
    const pgGeo = new THREE.SphereGeometry(0.11, 6, 4);
    const pgMat = new THREE.MeshBasicMaterial({ color: 0xff7a5a });
    for (let i = 0; i < D.perf.maxProjectiles; i++) {
      const m = new THREE.Mesh(pgGeo, pgMat);
      m.visible = false; root.add(m); P.projectiles.push(m);
    }
    // آثار الرصاص
    P.decals = [];
    const dGeo = new THREE.CircleGeometry(0.1, 6);
    for (let i = 0; i < 20; i++) {
      const m = new THREE.Mesh(dGeo, new THREE.MeshBasicMaterial({ color: 0x24242a, transparent: true,
        opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.visible = false; root.add(m); P.decals.push({ mesh: m, life: 0 });
    }
    // حلقات الظهور
    P.rings = [];
    const rGeo = new THREE.RingGeometry(0.5, 0.95, 16);
    rGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rGeo, new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true,
        opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.visible = false; root.add(m); P.rings.push(m);
    }
    // شرر واحد مشترك
    const SP = D.perf.maxParticles;
    const sgeo = new THREE.BufferGeometry();
    const sp = new Float32Array(SP * 3);
    sgeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const smat = new THREE.PointsMaterial({ color: 0xffd08a, size: 0.13, transparent: true,
      opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
      map: E.softDotTexture(), sizeAttenuation: true });
    const points = new THREE.Points(sgeo, smat);
    points.frustumCulled = false;
    root.add(points);
    P.sparks = {
      mesh: points, pos: sp,
      vel: new Float32Array(SP * 3), life: new Float32Array(SP), head: 0, count: SP
    };
    // صندوق الملتقطات
    P.pickups = [];
    const aGeo = new THREE.BoxGeometry(0.5, 0.3, 0.35);
    const hGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(aGeo, new THREE.MeshLambertMaterial({ color: 0xd8b23a, emissive: 0x4a3a08 }));
      m.visible = false; root.add(m); P.pickups.push({ mesh: m, kind: 'ammo' });
    }
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(hGeo, new THREE.MeshLambertMaterial({ color: 0x3ac07a, emissive: 0x0a3a22 }));
      m.visible = false; root.add(m); P.pickups.push({ mesh: m, kind: 'health' });
    }
  }

  function buildMarkers(root) {
    const g = new THREE.Group();
    const ringGeo = new THREE.RingGeometry(1.4, 1.8, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true,
      opacity: 0.75, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    ring.position.y = 0.05;
    const colGeo = new THREE.CylinderGeometry(0.22, 0.4, D.quests.markerHeight, 8, 1, true);
    const col = new THREE.Mesh(colGeo, new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true,
      opacity: 0.12, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }));
    col.position.y = D.quests.markerHeight / 2;
    g.add(ring, col);
    g.visible = false;
    root.add(g);
    R.markers = { group: g, ring, col, ringMat: ring.material, colMat: col.material };
  }

  function buildViewmodel() {
    const group = new THREE.Group();
    const mat = E.lambertVC();
    R.vmGeos = {};
    for (const w of D.weapons) R.vmGeos[w.id] = E.makeViewmodelGeo(w.id);
    R.vmMat = mat;
    R.viewmodel = group;
    camera.add(group);
    scene.add(camera);

    const flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34),
      new THREE.MeshBasicMaterial({ map: E.flashTexture(), transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    flash.position.set(0, 0.02, 0.75);
    flash.visible = false;
    R.muzzle = flash;
    group.add(flash);
  }

  function setWeaponModel(id) {
    if (!R.viewmodel || R.vmCurrent === id) return;
    R.vmCurrent = id;
    for (const ch of R.viewmodel.children) {
      if (ch !== R.muzzle) R.viewmodel.remove(ch);
    }
    const mesh = new THREE.Mesh(R.vmGeos[id], R.vmMat);
    mesh.position.set(0.16, -0.17, -0.42);
    mesh.scale.setScalar(0.62);
    mesh.rotation.y = 0.03;
    mesh.userData.isGun = true;
    R.viewmodel.add(mesh);
    R.gunMesh = mesh;
    R.muzzle.position.set(0.16, -0.15, -0.42 + (id === 'sniper' ? -0.45 : id === 'shotgun' ? -0.32 : -0.3));
    R.muzzle.scale.setScalar(0.7);
  }

  // ================= الأعداء =================
  function makeEnemyMesh(type) {
    const group = new THREE.Group();
    const def = enemyDef(type);
    const geo = type === 'tank' ? E.makeTankGeo() : E.makeSoldierGeo(def.color);
    const mat = E.lambertVC();
    const body = new THREE.Mesh(geo, mat);
    group.add(body);
    if (type === 'armored') {
      const sh = new THREE.Mesh(E.makeShieldGeo(), E.lambertVC());
      group.add(sh);
    }
    const shGeo = new THREE.CircleGeometry(type === 'tank' ? 1.7 : 0.5, 8);
    shGeo.rotateX(-Math.PI / 2);
    const blob = new THREE.Mesh(shGeo, new THREE.MeshBasicMaterial({ color: 0x000000,
      transparent: true, opacity: 0.32, depthWrite: false }));
    blob.position.y = 0.03;
    group.add(blob);
    const sc = def.scale || 1;
    body.scale.setScalar(sc);
    return { group, body, mat, blob, type, sc };
  }

  function syncEnemies(state, dt) {
    const seen = new Set();
    for (const e of state.enemies) {
      seen.add(e.id);
      let m = R.enemyMeshes.get(e.id);
      if (!m) { m = makeEnemyMesh(e.type); scene.add(m.group); R.enemyMeshes.set(e.id, m); }
      const g = m.group;
      g.position.set(e.pos.x, 0, e.pos.z);
      g.rotation.y = e.yaw + Math.PI;

      let scale = m.sc;
      if (e.state === 'spawning') {
        const k = 1 - Math.max(0, e.timer) / D.waves.spawnTelegraph;
        scale = m.sc * clamp(k, 0.05, 1);
      }
      m.body.scale.setScalar(scale);

      if (e.state === 'dead') {
        const k = Math.min(1, e.deadT / 0.45);
        m.body.rotation.x = -k * Math.PI * 0.5;
        m.body.position.y = -k * 0.35;
        const fade = clamp(1 - (e.deadT - 0.45) / 0.6, 0, 1);
        m.body.scale.setScalar(scale * (0.4 + 0.6 * fade));
        m.blob.visible = false;
      } else {
        m.body.rotation.x = 0;
        m.body.position.y = 0;
        m.blob.visible = true;
        // بوب وميل حسب الحركة
        const bob = Math.sin(state.time * 8 + e.pos.x) * 0.04;
        m.body.position.y = bob;
        if (e.state === 'windup') m.body.rotation.z = Math.sin(state.time * 30) * 0.06;
        else m.body.rotation.z = 0;
      }
      const flash = e.flash > 0 ? e.flash / 0.12 : 0;
      m.mat.emissive = m.mat.emissive || new THREE.Color(0, 0, 0);
      m.mat.emissive.setRGB(flash * 0.9, flash * 0.5, flash * 0.2);
    }
    for (const [id, m] of R.enemyMeshes) {
      if (!seen.has(id)) {
        scene.remove(m.group);
        m.mat.dispose();
        R.enemyMeshes.delete(id);
      }
    }
  }

  // ================= اللاعب والكاميرا =================
  const tmpV = new THREE.Vector3();
  let vmKick = 0, vmBob = 0;

  function syncPlayer(state, dt) {
    const p = state.players.p1;
    const baseFov = isMobile ? D.player.fovMobile : D.player.fovDesktop;
    const w = currentWeapon(p);
    const adsTarget = p.ads ? baseFov / w.zoom : baseFov;
    camera.fov += (adsTarget - camera.fov) * Math.min(1, dt * 14);
    camera.updateProjectionMatrix();

    const eye = p.pos.y + (p.crouch ? D.player.crouchEyeHeight : D.player.eyeHeight);
    vmBob += dt * (p.moving > 0.1 ? 9 : 2);
    const bobY = Math.sin(vmBob) * 0.022 * (p.moving > 0.1 ? 1 : 0.25);
    const bobX = Math.cos(vmBob * 0.5) * 0.016 * (p.moving > 0.1 ? 1 : 0.2);

    const sh = R.shake;
    camera.position.set(p.pos.x + bobX * 0.4 + (Math.random() - 0.5) * sh * 0.06,
      eye + bobY + (Math.random() - 0.5) * sh * 0.05,
      p.pos.z + (Math.random() - 0.5) * sh * 0.06);
    camera.rotation.set(p.pitch, p.yaw, 0);

    // السلاح في الإيد
    if (R.viewmodel) {
      R.viewmodel.visible = p.alive;
      const g = R.gunMesh;
      if (g) {
        vmKick = Math.max(0, vmKick - dt * 6);
        const reloadK = p.reloadT > 0 ? Math.sin((1 - p.reloadT / w.reloadTime) * Math.PI) : 0;
        g.position.set(0.16 + bobX * 0.5, -0.17 - reloadK * 0.18 + bobY * 0.5, -0.42 + vmKick * 0.06);
        g.rotation.x = vmKick * 0.16 + reloadK * 0.5;
        g.rotation.z = reloadK * 0.35;
      }
      if (R.muzzle.visible) {
        R.muzzle.rotation.z = Math.random() * 6.28;
        R.muzzle.scale.setScalar(0.85 + Math.random() * 0.5);
        R.muzzle.material.opacity = 0.85;
      }
    }
  }

  function addShake(v) { R.shake = Math.min(1.4, R.shake + v); }

  // ================= البولات =================
  function freeTracer() {
    for (const t of R.pools.tracers) if (t.life <= 0) return t;
    return R.pools.tracers[0];
  }

  function showTracer(x1, y1, z1, x2, y2, z2) {
    const t = freeTracer();
    const m = t.mesh;
    m.visible = true;
    m.position.set(x1, y1, z1);
    const dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
    const len = Math.max(0.2, Math.hypot(dx, dy, dz));
    m.lookAt(x2, y2, z2);
    m.scale.set(1, 1, len);
    t.life = 0.06;
  }

  function burst(x, y, z, n, spread, up) {
    const P = R.pools.sparks;
    for (let i = 0; i < n; i++) {
      const idx = P.head;
      P.head = (P.head + 1) % P.count;
      P.pos[idx * 3] = x; P.pos[idx * 3 + 1] = y; P.pos[idx * 3 + 2] = z;
      P.vel[idx * 3] = (Math.random() - 0.5) * spread;
      P.vel[idx * 3 + 1] = Math.random() * spread * (up || 0.7) + 0.4;
      P.vel[idx * 3 + 2] = (Math.random() - 0.5) * spread;
      P.life[idx] = 0.35 + Math.random() * 0.3;
    }
    P.mesh.geometry.attributes.position.needsUpdate = true;
  }

  function explosionAt(x, y, z, radius) {
    for (const e of R.pools.explosions) {
      if (e.life > 0) continue;
      e.mesh.position.set(x, y, z);
      e.mesh.visible = true;
      e.life = 0.35;
      e.max = 0.35;
      e.radius = Math.max(1.5, radius || 2);
      break;
    }
    burst(x, y, z, 26, 9, 1.2);
    addShake(0.9);
  }

  function decal(x, y, z, nx, ny, nz) {
    for (const d of R.pools.decals) {
      if (d.life > 0) continue;
      d.mesh.position.set(x, y, z);
      d.mesh.lookAt(x + nx, y + ny, z + nz);
      d.mesh.visible = true;
      d.life = 6;
      break;
    }
  }

  function updatePools(dt) {
    const P = R.pools;
    for (const t of P.tracers) {
      if (t.life > 0) { t.life -= dt; if (t.life <= 0) t.mesh.visible = false; }
    }
    for (const e of P.explosions) {
      if (e.life > 0) {
        e.life -= dt;
        const k = 1 - e.life / e.max;
        e.mesh.scale.setScalar(0.5 + k * (e.radius || 2));
        e.mesh.material.opacity = Math.max(0, 0.9 * (1 - k));
        if (e.life <= 0) e.mesh.visible = false;
      }
    }
    for (const d of P.decals) {
      if (d.life > 0) { d.life -= dt; if (d.life <= 0) d.mesh.visible = false; }
    }
    // شرر
    const SP = P.sparks;
    let any = false;
    for (let i = 0; i < SP.count; i++) {
      if (SP.life[i] <= 0) continue;
      SP.life[i] -= dt;
      SP.vel[i * 3 + 1] -= 9.8 * dt;
      SP.pos[i * 3] += SP.vel[i * 3] * dt;
      SP.pos[i * 3 + 1] += SP.vel[i * 3 + 1] * dt;
      SP.pos[i * 3 + 2] += SP.vel[i * 3 + 2] * dt;
      if (SP.pos[i * 3 + 1] < 0.02) { SP.pos[i * 3 + 1] = 0.02; SP.vel[i * 3 + 1] *= -0.3; }
      if (SP.life[i] <= 0) { SP.pos[i * 3 + 1] = -50; }
      any = true;
    }
    if (any) SP.mesh.geometry.attributes.position.needsUpdate = true;
    if (R.shake > 0) R.shake = Math.max(0, R.shake - dt * 2.6);
  }

  function syncProjectiles(state) {
    const pool = R.pools.projectiles;
    let i = 0;
    for (const b of state.projectiles) {
      if (i >= pool.length) break;
      const m = pool[i++];
      m.visible = true;
      m.position.set(b.pos.x, b.pos.y, b.pos.z);
      m.scale.setScalar(b.splash ? 1.8 : 1);
    }
    for (; i < pool.length; i++) pool[i].visible = false;
  }

  function syncPickups(state) {
    const pool = R.pools.pickups;
    let i = 0;
    for (const k of state.pickups) {
      if (i >= pool.length) break;
      const m = pool[i++].mesh;
      m.visible = true;
      m.position.set(k.x, 0.45 + Math.sin((k.spin || 0) * 2) * 0.08, k.z);
      m.rotation.y = k.spin || 0;
    }
    for (; i < pool.length; i++) pool[i].mesh.visible = false;
  }

  function syncMarkers(state) {
    const M = R.markers;
    if (!M) return;
    const q = state.quests.list[state.quests.current];
    if (!q || q.state !== 'active') { M.group.visible = false; return; }
    let x = null, z = null, color = 0xff4a3a;
    if (q.type === 'defend') { x = q.worldAt.x; z = q.worldAt.z; color = 0xff4a3a; }
    else if (q.type === 'deliver') {
      if (q.carrying) { x = q.worldTo.x; z = q.worldTo.z; color = 0x3ac07a; }
      else { x = q.worldFrom.x; z = q.worldFrom.z; color = 0xffc23a; }
    }
    if (x === null) { M.group.visible = false; return; }
    M.group.visible = true;
    M.group.position.set(x, 0, z);
    M.ringMat.color.setHex(color);
    M.colMat.color.setHex(color);
    M.ring.rotation.y += 0.02;
    M.ring.scale.setScalar(q.radius ? q.radius / 1.6 : 1);
    if (q.type === 'defend') {
      const k = clamp(q.progress / q.need, 0, 1);
      M.colMat.opacity = 0.08 + k * 0.22;
    }
  }

  function updateDust(state, dt) {
    if (!R.dust) return;
    const p = state.players.p1;
    const pos = R.dust.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) + dt * 0.25;
      let y = pos.getY(i) + dt * 0.12;
      let z = pos.getZ(i) + dt * 0.1;
      if (x - p.pos.x > 15) x -= 30;
      if (x - p.pos.x < -15) x += 30;
      if (z - p.pos.z > 15) z -= 30;
      if (z - p.pos.z < -15) z += 30;
      if (y > 6) y = 0;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
  }

  // ================= الأحداث =================
  function onEvent(e) {
    if (!R.world) return;
    switch (e.t) {
      case 'shot':
        vmKick = 1;
        if (R.muzzle) { R.muzzle.visible = true; R.muzzleT = 0.05; }
        addShake(0.12);
        break;
      case 'tracer': showTracer(e.x1, e.y1, e.z1, e.x2, e.y2, e.z2); break;
      case 'impact':
        burst(e.x, e.y, e.z, 5, 3.4, 0.8);
        if (!e.enemy) decal(e.x, e.y, e.z, 0, 1, 0);
        break;
      case 'enemyHit': burst(e.x, e.y, e.z, e.head ? 8 : 4, 3, 0.9); break;
      case 'kill': burst(e.x, e.y - 0.4, e.z, 14, 5, 1); break;
      case 'explosion': explosionAt(e.x, e.y, e.z, e.r); break;
      case 'hurt': addShake(0.5); break;
      case 'bossDead': addShake(1.2); break;
      case 'waveStart': addShake(0.25); break;
    }
  }

  function project(x, y, z) {
    tmpV.set(x, y, z).project(camera);
    return {
      x: (tmpV.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmpV.y * 0.5 + 0.5) * window.innerHeight,
      visible: tmpV.z < 1 && Math.abs(tmpV.x) < 1 && Math.abs(tmpV.y) < 1
    };
  }

  function frame(state, dt) {
    if (!R.world) return;
    if (R.muzzleT > 0) { R.muzzleT -= dt; if (R.muzzleT <= 0) R.muzzle.visible = false; }
    syncEnemies(state, dt);
    syncProjectiles(state);
    syncPickups(state);
    syncMarkers(state);
    syncPlayer(state, dt);
    updatePools(dt);
    updateDust(state, dt);
    if (R.sunDisc) R.sunDisc.lookAt(camera.position);
    if (R.dust && R.dust.material) R.dust.material.opacity = 0.3;
    renderer.render(scene, camera);
  }

  function setQuality(q) { setQualityImpl(q); }

  return Object.assign(R, {
    resize, setQuality, buildWorld, clearWorld, setWeaponModel, frame, onEvent, project,
    isMobile
  });
}
