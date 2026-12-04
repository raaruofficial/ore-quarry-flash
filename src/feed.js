export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sortEvents(events) {
  return events
    .map((ev, i) => ({ ev, i }))
    .sort((a, b) => a.ev.seq - b.ev.seq || a.i - b.i)
    .map(x => x.ev);
}

function makeTiles() {
  return Array.from({ length: 25 }, (_, tile) => ({
    tile,
    deployed_lamports: 0,
    miner_count: 0,
    miners: new Set()
  }));
}

export function createRoundState() {
  return {
    round: null,
    miners: new Map(),
    tiles: makeTiles(),
    total_deployed_lamports: 0,
    closed: false,
    winning_tile: null,
    motherlode: null,
    applied: 0
  };
}

export function applyEvent(state, ev) {
  if (ev && ev.kind === "round_open") {
    state.round = ev.round;
    state.miners = new Map((ev.miners || []).map(m => [m.id, m]));
    state.tiles = makeTiles();
    if (ev.tiles) {
      for (const t of ev.tiles) {
        const dst = state.tiles[t.tile];
        if (dst) {
          dst.deployed_lamports = t.deployed_lamports || 0;
          dst.miner_count = t.miner_count || 0;
        }
      }
    }
    state.total_deployed_lamports = 0;
    state.closed = false;
    state.winning_tile = null;
    state.motherlode = null;
  } else if (ev && ev.kind === "deploy") {
    const tile = state.tiles[ev.tile];
    if (tile) {
      tile.deployed_lamports += ev.amount_lamports;
      if (!tile.miners.has(ev.miner)) {
        tile.miners.add(ev.miner);
        tile.miner_count += 1;
      }
      state.total_deployed_lamports += ev.amount_lamports;
    }
  } else if (ev && ev.kind === "round_close") {
    state.closed = true;
    state.winning_tile = ev.winning_tile;
  } else if (ev && ev.kind === "motherlode") {
    state.motherlode = { tile: ev.tile, amount_ore_atomic: ev.amount_ore_atomic };
  }
  state.applied += 1;
  return state;
}

export class EventPlayer {
  constructor(events) {
    this.events = sortEvents(events || []);
    this._firstT = this.events.length ? this.events[0].t : 0;
    const lastT = this.events.length ? this.events[this.events.length - 1].t : this._firstT;
    this.duration_ms = this.events.length > 1 ? lastT - this._firstT : 0;
    this._offsetMs = 0;
    this._speed = 1;
    this._playing = false;
    this._emitted = new Set();
    this._listeners = [];
    this._lastTickMs = null;
  }

  onEvent(fn) {
    this._listeners.push(fn);
  }

  play() {
    this._playing = true;
    this._lastTickMs = null;
  }

  pause() {
    this._playing = false;
  }

  get playing() {
    return this._playing;
  }

  seek(offsetMs) {
    this._offsetMs = offsetMs;
    this._emitted = new Set();
    this._emitUpTo(offsetMs);
  }

  tick(nowMs) {
    if (!this._playing) return;
    if (this._lastTickMs === null) {
      this._lastTickMs = nowMs;
    } else {
      const delta = nowMs - this._lastTickMs;
      this._lastTickMs = nowMs;
      this._offsetMs += delta * this._speed;
    }
    this._emitUpTo(this._offsetMs);
    if (this._emitted.size >= this.events.length) this._playing = false;
  }

  setSpeed(x) {
    this._speed = x;
  }

  get offsetMs() {
    return this._offsetMs;
  }

  get durationMs() {
    return this.duration_ms;
  }

  get finished() {
    return this._emitted.size >= this.events.length;
  }

  _emitUpTo(offsetMs) {
    for (let i = 0; i < this.events.length; i++) {
      if (this._emitted.has(i)) continue;
      const ev = this.events[i];
      if (ev.t - this._firstT <= offsetMs) {
        this._emitted.add(i);
        for (let j = 0; j < this._listeners.length; j++) {
          this._listeners[j](ev);
        }
      }
    }
    if (this._emitted.size >= this.events.length) this._playing = false;
  }
}

export async function loadFixtureRound(fetchJson, name) {
  const [events, miners] = await Promise.all([
    fetchJson(import.meta.env.BASE_URL + "fixtures/rounds/" + name + ".json"),
    fetchJson(import.meta.env.BASE_URL + "fixtures/miners.json")
  ]);
  return { events, miners };
}

export function makeGhostOverlay(state, seed) {
  const rand = mulberry32(seed);
  const tiles = {};
  const arr = state && state.tiles ? state.tiles : [];
  let highTile = 0;
  let highVal = -Infinity;
  for (let i = 0; i < 25; i++) {
    const val = arr[i] ? arr[i].deployed_lamports : 0;
    if (val > highVal) {
      highVal = val;
      highTile = i;
    }
  }
  for (let i = 0; i < 25; i++) {
    let score = 8500 + Math.floor(rand() * 3500);
    if (i === highTile && score >= 9500) score = 8800;
    tiles[i] = score;
  }
  return { tiles, expires_at: Date.now() + 60000 };
}

export function formatSol(lamports) {
  return (lamports / 1e9).toFixed(4);
}

export function formatOre(atomic) {
  return (atomic / 1e11).toFixed(2);
}