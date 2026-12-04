import * as THREE from 'three';
import { createParticles } from './particles.js';

function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function hashString(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
function liveryColor(seed) {
  const r = mulberry32(seed);
  return new THREE.Color().setHSL(r(), 0.65, 0.55);
}

export function createScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  let renderScale = 1;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0e14);
  scene.fog = new THREE.Fog(0x0b0e14, 30, 70);
  const camera = new THREE.PerspectiveCamera(50, (canvas.clientWidth / (canvas.clientHeight || 1)) || 1, 0.1, 300);

  function applySize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * renderScale);
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  applySize();

  scene.add(new THREE.AmbientLight(0x8899bb, 0.7));
  const dir = new THREE.DirectionalLight(0xffffff, 1.2);
  dir.position.set(8, 14, 6);
  scene.add(dir);

  const terraces = [
    [17, 0.5, 17, -0.55, 0x141926],
    [14.5, 0.5, 14.5, -0.35, 0x182031],
    [12, 0.5, 12, -0.15, 0x1c2537]
  ];
  for (const [w, h, d, top, color] of terraces) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color }));
    m.position.y = top - h / 2;
    scene.add(m);
  }

  const dummy = new THREE.Object3D();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
  const tileGeo = new THREE.BoxGeometry(1.8, 0.3, 1.8);
  const tileMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, 25);
  const tileX = new Float32Array(25);
  const tileZ = new Float32Array(25);
  const baseTileColor = new THREE.Color(0x14313a);
  const tealTileColor = new THREE.Color(0x2ee6a8);
  const goldTileColor = new THREE.Color(0xffd76a);
  const closedTileColor = new THREE.Color(0x2a2d33);
  for (let i = 0; i < 25; i++) {
    const x = (i % 5 - 2) * 2.1;
    const z = (Math.floor(i / 5) - 2) * 2.1;
    tileX[i] = x;
    tileZ[i] = z;
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    tiles.setMatrixAt(i, dummy.matrix);
    tiles.setColorAt(i, baseTileColor);
  }
  tiles.instanceMatrix.needsUpdate = true;
  tiles.instanceColor.needsUpdate = true;
  scene.add(tiles);

  const stackGeo = new THREE.BoxGeometry(0.52, 0.16, 0.52);
  const stackMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const stacks = new THREE.InstancedMesh(stackGeo, stackMat, 5500);
  for (let i = 0; i < 5500; i++) {
    stacks.setMatrixAt(i, zeroMat);
    const c = new THREE.Color(0xffb454);
    c.offsetHSL(0, 0, (i % 7) * 0.02 - 0.06);
    stacks.setColorAt(i, c);
  }
  stacks.instanceMatrix.needsUpdate = true;
  stacks.instanceColor.needsUpdate = true;
  scene.add(stacks);

  const shown = new Float64Array(25);
  const vel = new Float64Array(25);
  const lastBuilt = new Float64Array(25).fill(-1);

  const ghostGeo = new THREE.BoxGeometry(0.6, 0.16, 0.6);
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x9a7bff, transparent: true, opacity: 0.35, depthWrite: false });
  const ghostMesh = new THREE.InstancedMesh(ghostGeo, ghostMat, 1000);
  for (let i = 0; i < 1000; i++) ghostMesh.setMatrixAt(i, zeroMat);
  ghostMesh.instanceMatrix.needsUpdate = true;
  const ghostGroup = new THREE.Group();
  ghostGroup.add(ghostMesh);
  ghostGroup.visible = false;
  scene.add(ghostGroup);
  let ghost = null;

  const rigGeo = new THREE.BoxGeometry(0.62, 0.5, 0.95);
  const rigMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const rigsMesh = new THREE.InstancedMesh(rigGeo, rigMat, 300);
  for (let i = 0; i < 300; i++) rigsMesh.setMatrixAt(i, zeroMat);
  rigsMesh.instanceMatrix.needsUpdate = true;
  scene.add(rigsMesh);
  let rigs = [];
  const rigDummy = new THREE.Object3D();

  const fx = createParticles(scene);

  const minersMap = new Map();
  const tileDeployed = new Float64Array(25);
  const tileTargets = new Float64Array(25);
  let closed = false;
  let winningTile = -1;
  let tilesDirty = true;
  let shake = 0;
  let ambient = false;
  let dragging = false;
  let lastPX = 0;
  let lastPY = 0;
  let azT = 0.7, polT = 0.95, radT = 17;
  let az = azT, pol = polT, rad = radT;
  let pickCb = null;
  let running = false;
  let rafId = 0;
  let frameCount = 0;
  const dtHistory = [];
  const clock = new THREE.Clock();

  function setMiners(miners) {
    minersMap.clear();
    if (miners) for (const m of miners) minersMap.set(m.id, m);
  }

  function ensureRig(ev) {
    if (ev.tile < 0 || ev.tile >= 25) return;
    const key = ev.miner + '@' + ev.tile;
    for (const r of rigs) if (r.key === key) return;
    if (rigs.length >= 300) return;
    const miner = minersMap.get(ev.miner) || { id: ev.miner, livery_seed: 0 };
    const seed = miner.livery_seed || 0;
    const color = liveryColor(seed);
    const angle = (hashString(ev.miner) % 628) / 100;
    const from = new THREE.Vector3(Math.cos(angle) * 13, 0.25, Math.sin(angle) * 13);
    const tx = tileX[ev.tile];
    const tz = tileZ[ev.tile];
    const to = new THREE.Vector3(tx + (from.x - tx) * 0.3, 0.4, tz + (from.z - tz) * 0.3);
    const phase = seed % 6.28;
    const rig = { key, miner: ev.miner, tile: ev.tile, color, startTime: clock.elapsedTime, from, to, phase };
    rigs.push(rig);
    rigsMesh.setColorAt(rigs.length - 1, color);
    rigsMesh.instanceColor.needsUpdate = true;
  }

  function setGhost(g) {
    ghost = g;
    ghostGroup.visible = g != null;
    if (!g) return;
    const scores = Array.isArray(g) ? g : (g.scores || null);
    for (let t = 0; t < 25; t++) {
      let score = 0;
      if (scores) score = scores[t] || 0;
      else if (typeof g === 'number') score = g;
      else if (typeof g.score === 'number') score = g.score;
      else if (g[t] != null) score = g[t];
      const n = Math.max(0, Math.min(40, Math.round((score - 8000) / 150)));
      for (let s = 0; s < 40; s++) {
        const idx = t * 40 + s;
        if (s < n) {
          const gx = s % 3, gz = Math.floor(s / 3) % 3, level = Math.floor(s / 9);
          rigDummy.position.set(tileX[t] + (gx - 1) * 0.58, 0.24 + level * 0.17, tileZ[t] + (gz - 1) * 0.58);
          rigDummy.rotation.set(0, 0, 0);
          rigDummy.scale.set(1, 1, 1);
          rigDummy.updateMatrix();
          ghostMesh.setMatrixAt(idx, rigDummy.matrix);
        } else {
          ghostMesh.setMatrixAt(idx, zeroMat);
        }
      }
    }
    ghostMesh.instanceMatrix.needsUpdate = true;
  }

  function applyEvent(ev) {
    if (!ev) return;
    if (ev.kind === 'round_open') {
      if (ev.miners) setMiners(ev.miners);
      tileDeployed.fill(0);
      tileTargets.fill(0);
      shown.fill(0);
      vel.fill(0);
      lastBuilt.fill(-1);
      rigs = [];
      closed = false;
      winningTile = -1;
      setGhost(null);
      tilesDirty = true;
      for (let i = 0; i < 300; i++) rigsMesh.setMatrixAt(i, zeroMat);
      rigsMesh.instanceMatrix.needsUpdate = true;
    } else if (ev.kind === 'deploy') {
      if (ev.tile >= 0 && ev.tile < 25) tileDeployed[ev.tile] += ev.amount_lamports;
      ensureRig(ev);
      tilesDirty = true;
    } else if (ev.kind === 'round_close') {
      closed = true;
      winningTile = ev.winning_tile;
      if (winningTile >= 0 && winningTile < 25) {
        fx.spawnBurst(tileX[winningTile], 0.3, tileZ[winningTile], 0xffcf5e, 350, 5, 6, 1.2);
      }
      tilesDirty = true;
    } else if (ev.kind === 'motherlode') {
      if (ev.tile >= 0 && ev.tile < 25) {
        const x = tileX[ev.tile];
        const z = tileZ[ev.tile];
        fx.spawnBurst(x, 0.3, z, 0xbdf3ff, 1100, 7, 11, 1.6);
        fx.spawnBurst(x, 0.5, z, 0xffffff, 150, 3, 5, 0.7);
      }
      shake = 0.9;
    }
  }

  function onPick(fn) { pickCb = fn; }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  canvas.addEventListener('click', (event) => {
    if (!pickCb) return;
    const r = canvas.getBoundingClientRect();
    ndc.x = ((event.clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((event.clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(tiles, false);
    if (hits.length && hits[0].instanceId != null) {
      pickCb({ type: 'tile', tile: hits[0].instanceId });
      return;
    }
    const rigHits = raycaster.intersectObject(rigsMesh, false);
    if (rigHits.length && rigHits[0].instanceId != null) {
      const rig = rigs[rigHits[0].instanceId];
      if (rig) pickCb({ type: 'miner', miner: rig.miner, tile: rig.tile });
    }
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (ambient) return;
    dragging = true;
    lastPX = e.clientX;
    lastPY = e.clientY;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPX;
    const dy = e.clientY - lastPY;
    lastPX = e.clientX;
    lastPY = e.clientY;
    azT -= dx * 0.005;
    polT = Math.max(0.25, Math.min(1.35, polT - dy * 0.005));
  });
  window.addEventListener('pointerup', () => { dragging = false; });
  window.addEventListener('pointercancel', () => { dragging = false; });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    radT = Math.max(9, Math.min(30, radT + e.deltaY * 0.02));
  }, { passive: false });

  function setAmbient(v) { ambient = !!v; }
  function resize() { applySize(); }
  window.addEventListener('resize', resize);

  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const now = clock.elapsedTime;

    for (let t = 0; t < 25; t++) {
      const target = Math.min(220, Math.ceil(tileDeployed[t] / 2500000));
      tileTargets[t] = target;
      vel[t] += (target - shown[t]) * 90 * dt;
      vel[t] *= Math.exp(-8 * dt);
      shown[t] += vel[t] * dt;
    }

    let stacksDirty = false;
    for (let t = 0; t < 25; t++) {
      if (Math.abs(shown[t] - lastBuilt[t]) >= 0.05) {
        const n = Math.max(0, Math.min(220, Math.round(shown[t])));
        for (let s = 0; s < 220; s++) {
          const idx = t * 220 + s;
          if (s < n) {
            const gx = s % 3, gz = Math.floor(s / 3) % 3, level = Math.floor(s / 9);
            dummy.position.set(tileX[t] + (gx - 1) * 0.58, 0.24 + level * 0.17, tileZ[t] + (gz - 1) * 0.58);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            stacks.setMatrixAt(idx, dummy.matrix);
          } else {
            stacks.setMatrixAt(idx, zeroMat);
          }
        }
        lastBuilt[t] = shown[t];
        stacksDirty = true;
      }
    }
    if (stacksDirty) stacks.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < 300; i++) {
      if (i < rigs.length) {
        const r = rigs[i];
        const p = Math.max(0, Math.min(1, (now - r.startTime) / 0.7));
        const e = 1 - Math.pow(1 - p, 3);
        rigDummy.position.lerpVectors(r.from, r.to, e);
        if (p >= 1) rigDummy.position.y += Math.sin(now * 2 + r.phase) * 0.03;
        rigDummy.quaternion.identity();
        rigDummy.scale.set(1, 1, 1);
        rigDummy.updateMatrix();
        rigsMesh.setMatrixAt(i, rigDummy.matrix);
      } else {
        rigsMesh.setMatrixAt(i, zeroMat);
      }
    }
    rigsMesh.instanceMatrix.needsUpdate = true;

    if (tilesDirty) {
      let maxDeployed = 0;
      for (let t = 0; t < 25; t++) if (tileDeployed[t] > maxDeployed) maxDeployed = tileDeployed[t];
      const c = new THREE.Color();
      for (let t = 0; t < 25; t++) {
        if (closed && t !== winningTile) {
          c.copy(closedTileColor);
        } else if (closed && t === winningTile) {
          c.copy(baseTileColor).lerp(goldTileColor, 0.7);
        } else {
          const ratio = maxDeployed > 0 ? tileDeployed[t] / maxDeployed : 0;
          c.copy(baseTileColor).lerp(tealTileColor, ratio);
        }
        tiles.setColorAt(t, c);
      }
      tiles.instanceColor.needsUpdate = true;
      tilesDirty = false;
    }

    fx.update(dt);

    if (ambient) azT += dt * 0.05;
    az += (azT - az) * Math.min(1, dt * 6);
    pol += (polT - pol) * Math.min(1, dt * 6);
    rad += (radT - rad) * Math.min(1, dt * 6);
    camera.position.set(
      rad * Math.sin(pol) * Math.sin(az),
      rad * Math.cos(pol),
      rad * Math.sin(pol) * Math.cos(az)
    );
    camera.lookAt(0, 0.4, 0);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * 0.3 * shake;
      camera.position.y += (Math.random() - 0.5) * 0.3 * shake;
      shake = Math.max(0, shake - dt);
    }

    frameCount++;
    dtHistory.push(dt);
    if (dtHistory.length > 60) dtHistory.shift();
    if (frameCount % 90 === 0 && dtHistory.length) {
      let sum = 0;
      for (const v of dtHistory) sum += v;
      const avg = sum / dtHistory.length;
      if (avg > 0.019 && renderScale > 0.6) {
        renderScale = Math.max(0.6, renderScale - 0.15);
        applySize();
        fx.setCountScale(renderScale);
      } else if (avg < 0.0135 && renderScale < 1) {
        renderScale = Math.min(1, renderScale + 0.15);
        applySize();
        fx.setCountScale(renderScale);
      }
    }

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(frame);
  }

  function start() {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(frame);
  }
  function stop() {
    running = false;
    cancelAnimationFrame(rafId);
  }

  return { setMiners, applyEvent, setGhost, onPick, setAmbient, start, stop, resize };
}