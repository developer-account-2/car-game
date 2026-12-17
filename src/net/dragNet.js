// Drag Race networking. The game only talks to this interface; the offline
// implementation below runs today (practice bots, clearly marked BOT), and a
// Supabase implementation plugs in later with the same methods
// (see docs/DRAG_RACE_BACKEND.md).
//
// Interface (all async unless noted):
//   online            boolean (sync): a real server is connected
//   setName(name)     claim a username (3-16 chars, letters/digits/_)
//   listPlayers()     [{id, name, car, status:'idle'|'racing', bot?}]
//   search(q)         same shape, filtered by name
//   challenge(id, car) -> {matchId, opponent, startAt (ms epoch), seed}
//   onChallenge(cb)   incoming challenge -> cb({from, accept(), decline()})
//   sendProgress(matchId, sample)  sample = {t, d, v} (time since green, metres, m/s)
//   onProgress(matchId, cb)        opponent samples
//   finish(matchId, result)        {et, trap, rt, jump}
//   leave()

export const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export function validName(name) {
  return NAME_RE.test(String(name || '').trim());
}

/** Practice opponents. Times are for a quarter mile (402 m). */
export const BOTS = [
  { id: 'bot-rookie', name: 'Rookie', car: 'Pip', bot: true, reaction: 0.42, et: 16.8, trap: 140 },
  { id: 'bot-street', name: 'StreetKing', car: 'Marlin', bot: true, reaction: 0.3, et: 13.4, trap: 175 },
  { id: 'bot-tuner', name: 'TunerTom', car: 'Vesper', bot: true, reaction: 0.24, et: 11.6, trap: 205 },
  { id: 'bot-legend', name: 'Legend', car: 'Apex', bot: true, reaction: 0.18, et: 9.6, trap: 250 },
];

/**
 * Kinematic opponent run that hits a target ET and trap speed over 402 m
 * (pure; unit-tested). v(t) = vmax (1 - e^(-t/tau)) after the reaction time.
 */
export class BotRun {
  constructor(bot, rng = Math.random) {
    const jitter = () => 1 + (rng() - 0.5) * 0.06;
    this.reaction = bot.reaction * jitter();
    this.vmax = (bot.trap / 3.6) * 1.12;
    // Solve tau so distance(et) = 402 m with this vmax.
    const et = bot.et * jitter();
    let lo = 0.1;
    let hi = 40;
    for (let i = 0; i < 50; i++) {
      const tau = (lo + hi) / 2;
      if (this.dist(et, tau) > 402.3) lo = tau;
      else hi = tau;
    }
    this.tau = (lo + hi) / 2;
  }

  dist(t, tau = this.tau) {
    if (t <= 0) return 0;
    return this.vmax * (t - tau * (1 - Math.exp(-t / tau)));
  }

  /** Sample at time t since the green light. */
  at(t) {
    const tt = t - this.reaction;
    return { t, d: this.dist(tt), v: tt > 0 ? this.vmax * (1 - Math.exp(-tt / this.tau)) : 0 };
  }
}

const KEY = 'solacebay.drag.name';

/** Offline stand-in: no other players, bots for practice. */
export class OfflineDragNet {
  constructor(storage = globalThis.localStorage) {
    this.online = false;
    this.storage = storage;
    this.name = (storage && storage.getItem(KEY)) || '';
  }

  ready() {
    return Promise.resolve();
  }

  async setName(name) {
    const n = String(name || '').trim();
    if (!validName(n)) throw new Error('3-16 letters, numbers or _');
    this.name = n;
    if (this.storage) this.storage.setItem(KEY, n);
    return n;
  }

  async listPlayers() {
    return BOTS.map((b) => ({ ...b, status: 'idle' }));
  }

  async search(q) {
    const s = String(q || '').toLowerCase();
    return (await this.listPlayers()).filter((p) => p.name.toLowerCase().includes(s));
  }

  async challenge(id) {
    const opponent = BOTS.find((b) => b.id === id);
    if (!opponent) throw new Error('Player not found');
    return { matchId: `local-${Date.now()}`, opponent, startAt: Date.now() + 500, seed: Math.floor(Math.random() * 1e9) };
  }

  onChallenge() {}

  sendProgress() {}

  onProgress() {}

  async finish() {}

  leave() {}
}

let net = null;
let factory = null;
/** Install the online implementation (main.js does this when configured). */
let onlineFactory = null;
export function setDragNetFactory(fn) {
  if (fn) onlineFactory = fn;
  factory = fn;
  net = null;
}
/** After an offline fallback, try the online backend again (next lobby visit). */
export function retryOnline() {
  if (onlineFactory && factory !== onlineFactory) {
    factory = onlineFactory;
    net = null;
  }
}
/** Forget the active connection (after deleting online data). */
export function resetNet() {
  net = null;
}
/** The active DragNet (Supabase when configured, otherwise offline). */
export function dragNet() {
  if (!net) {
    try {
      net = factory ? factory() : new OfflineDragNet();
    } catch (e) {
      net = new OfflineDragNet();
    }
  }
  return net;
}
