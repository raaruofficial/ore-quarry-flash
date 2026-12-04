import { createScene } from './scene.js';
import { createRoundState, applyEvent, EventPlayer, loadFixtureRound, makeGhostOverlay, formatSol, formatOre } from './feed.js';

const $ = (id) => document.getElementById(id);
const fetchJson = (url) => fetch(url).then((r) => r.json());
const scene = createScene($('pit'));

let mode = 'present';
let state = createRoundState();
let player = null;
let minersById = new Map();
let deployedMiners = new Set();
let lastTotalByMiner = new Map();
let roundCache = new Map();
let emitted = 0;
let ghostApplied = false;
let currentName = null;
let totalEvents = 0;
let cycleIdx = 0;
let scrubActive = false;

const CYCLE = ['round-ordinary-1', 'round-ordinary-2', 'round-crowded', 'round-ordinary-3', 'round-motherlode'];
const modeButtons = document.querySelectorAll('.mode-btn');
const replayControls = $('replay-controls');
const replaySelect = $('replay-select');
const btnPlay = $('btn-play');
const scrub = $('scrub');
const speed = $('speed');

async function ensureMiners() {
  if (minersById.size) return;
  const data = await fetchJson(import.meta.env.BASE_URL + 'fixtures/miners.json');
  const miners = Array.isArray(data) ? data : (data && data.miners) || [];
  minersById = new Map();
  for (const m of miners) minersById.set(m.id ?? m.miner ?? m.address, m);
  scene.setMiners(miners);
}

function indexMiners(miners) {
  const list = Array.isArray(miners) ? miners : (miners && miners.miners) || [];
  minersById = new Map();
  for (const m of list) minersById.set(m.id ?? m.miner ?? m.address, m);
  scene.setMiners(list);
  return list;
}

async function loadRound(name) {
  player = null;
  let entry = roundCache.get(name);
  if (!entry) {
    const result = await loadFixtureRound(fetchJson, name);
    entry = { events: result.events, miners: result.miners };
    roundCache.set(name, entry);
  }
  indexMiners(entry.miners);
  state = createRoundState();
  deployedMiners.clear();
  lastTotalByMiner.clear();
  scene.setGhost(null);
  ghostApplied = false;
  emitted = 0;
  totalEvents = entry.events.length;
  currentName = name;
  player = new EventPlayer(entry.events);
  player.setSpeed(parseFloat(speed.value) || 1);
  player.onEvent(handleEvent);
  player.play();
  if (btnPlay) btnPlay.textContent = 'Pause';
}

function handleEvent(ev) {
  applyEvent(state, ev);
  scene.applyEvent(ev);
  if (ev.kind === 'deploy') {
    deployedMiners.add(ev.miner);
    lastTotalByMiner.set(ev.miner, ev.miner_round_total_lamports);
  }
  emitted++;
  if (mode === 'ghost' && !ghostApplied && totalEvents > 0 && emitted * 2 >= totalEvents) {
    scene.setGhost(makeGhostOverlay(state, state.round || 1).tiles);
    ghostApplied = true;
  }
  if (ev.kind === 'round_close') scene.setGhost(null);
  updateFacts();
}

function updateFacts() {
  $('fact-round').textContent = state.round ?? '—';
  $('fact-deployed').textContent = formatSol(state.total_deployed_lamports) + ' SOL';
  $('fact-miners').textContent = String(deployedMiners.size);
  $('fact-winner').textContent = state.closed ? 'Tile ' + state.winning_tile : '—';
  $('fact-motherlode').textContent = state.motherlode ? formatOre(state.motherlode.amount_ore_atomic) + ' ORE' : '—';
  $('tile-grid').innerHTML = state.tiles.map((t) =>
    '<div class="trow' + (state.closed && state.winning_tile === t.tile ? ' win' : '') + '"><span>T' + t.tile + '</span><span>' + formatSol(t.deployed_lamports) + ' SOL</span><span>' + t.miner_count + ' miners</span></div>'
  ).join('');
}

scene.onPick((hit) => {
  if (!hit) return;
  if (hit.tile != null) {
    const t = state.tiles[hit.tile];
    if (!t) return;
    $('detail-title').textContent = 'Tile ' + hit.tile;
    const share = state.total_deployed_lamports ? (100 * t.deployed_lamports / state.total_deployed_lamports).toFixed(1) : '0.0';
    $('detail-body').innerHTML = 'Deployed: ' + formatSol(t.deployed_lamports) + ' SOL<br>Miners: ' + t.miner_count + '<br>Share: ' + share + '%';
    return;
  }
  if (hit.miner != null) {
    const m = minersById.get(hit.miner);
    if (!m) {
      $('detail-title').textContent = hit.miner;
      $('detail-body').textContent = 'Unknown miner';
      return;
    }
    $('detail-title').textContent = m.handle;
    $('detail-body').innerHTML = 'Rank #' + m.global_rank + '<br>Lifetime deployed: ' + formatSol(m.lifetime_deployed_lamports) + ' SOL<br>Lifetime rewards: ' + formatOre(m.lifetime_rewards_ore_atomic) + ' ORE<br>This round: ' + formatSol(lastTotalByMiner.get(hit.miner) || 0) + ' SOL';
  }
});

function setMode(m) {
  mode = m;
  modeButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.mode === m));
  document.body.classList.toggle('ambient', m === 'ambient');
  scene.setAmbient(m === 'ambient');
  if (replayControls) replayControls.style.display = (m === 'replay' || m === 'ghost') ? 'flex' : 'none';
  if (m === 'replay' || m === 'ghost') {
    loadRound(replaySelect.value);
  } else {
    startCycle();
  }
}

function startCycle() {
  loadRound(CYCLE[cycleIdx % CYCLE.length]);
}

modeButtons.forEach((btn) => {
  btn.addEventListener('click', () => setMode(btn.dataset.mode));
});

if (btnPlay) {
  btnPlay.addEventListener('click', () => {
    if (!player) return;
    if (player.playing) {
      player.pause();
      btnPlay.textContent = 'Play';
    } else {
      player.play();
      btnPlay.textContent = 'Pause';
    }
  });
}

if (replaySelect) {
  replaySelect.addEventListener('change', () => {
    if (mode === 'replay' || mode === 'ghost') loadRound(replaySelect.value);
  });
}

if (speed) {
  speed.addEventListener('change', () => {
    if (player) player.setSpeed(parseFloat(speed.value) || 1);
  });
}

if (scrub) {
  scrub.addEventListener('input', () => {
    if (!player || !(player.durationMs > 0)) return;
    state = createRoundState();
    deployedMiners.clear();
    lastTotalByMiner.clear();
    scene.setGhost(null);
    ghostApplied = false;
    emitted = 0;
    updateFacts();
    player.seek(player.durationMs * Number(scrub.value) / 1000);
  });
  scrub.addEventListener('pointerdown', () => { scrubActive = true; });
  scrub.addEventListener('pointerup', () => { scrubActive = false; });
  scrub.addEventListener('pointercancel', () => { scrubActive = false; });
  window.addEventListener('pointerup', () => { scrubActive = false; });
}

function frame(now) {
  if (player) player.tick(now);
  if ((mode === 'present' || mode === 'ambient') && player && player.finished) {
    cycleIdx++;
    startCycle();
  }
  if (player && (mode === 'replay' || mode === 'ghost') && !scrubActive) {
    scrub.value = player.durationMs ? String(Math.round(1000 * player.offsetMs / player.durationMs)) : '0';
  }
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

ensureMiners().then(() => {
  setMode('present');
  scene.start();
});