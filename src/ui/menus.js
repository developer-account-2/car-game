// Full-screen menus: title, pause, jobs, map, garage, settings, results.
import { tierLocked } from '../core/device.js';
import { CARS, ratings } from '../vehicle/specs.js';
import { JOB_TYPES } from '../gameplay/jobs.js';
import { LEVELS, STAR_PAY, unlocked, totalStars } from '../gameplay/career.js';
import { PAY_SCALE } from '../gameplay/economy.js';
import { dragNet, validName, setDragNetFactory, retryOnline, resetNet } from '../net/dragNet.js';
import { POSTCARDS } from '../gameplay/discovery.js';
import { QUALITY } from '../config.js';

const REWARD_NOTE = { taxi: '+ tips', delivery: '+ time bonus', parking: '+ medal bonus', sprint: '+ medal bonus' };

// Dashboard game modes (1.2). Parking and Mission run on the existing job
// system; the four track modes get their gameplay in the next update.
const svg = (body) => `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const GAME_MODES = [
  { id: 'highway', name: 'Highway', color: '#59b8ff', ready: true, track: true, rules: ['Endless: the motorway never ends', 'Cash for distance, more the faster you go', 'Near misses above 90 km/h pay out and refill nitro', 'Three heavy crashes and the run is over'], desc: 'Flat out on the coastal motorway',
    long: 'A long, fast motorway out of the bay: weave through traffic, chain near misses and keep the nitro lit.',
    icon: svg('<path d="M18 6 L8 42"/><path d="M30 6 L40 42"/><path d="M24 8 v5 M24 19 v6 M24 31 v8"/>') },
  { id: 'mountain', name: 'Mountains', color: '#d8a24a', ready: true, track: true, rules: ['Point-to-point climb from the sea to the summit', 'Narrow gravel road on a cliff edge: timber rails on the drop side', 'Six checkpoints, medal times for the summit', 'Go over the edge and you restart at the last checkpoint'], desc: 'Cliff road from the sea to the summit',
    long: 'A narrow gravel road cut into the sea cliffs, climbing north to the summit. Big drops, no room for mistakes. SUVs and the Raider shine here.',
    icon: svg('<path d="M4 40 L18 14 L26 26 L32 18 L44 40 Z"/><path d="M4 44 h40" stroke-width="2"/><path d="M14 34 q6 -4 10 0 t10 -2" stroke-width="2"/>') },
  { id: 'offroad', name: 'Offroad Track', color: '#c9a35a', ready: true, track: true, rules: ['Two laps of a hilly dirt loop with jumps', 'Hit the checkpoints in order', 'Less grip, more bounce: the Raider loves it', 'Leave the course and you are put back on track'], desc: 'Dirt, jumps and hill climbs',
    long: 'A rough trail up through the hills behind the city: loose dirt, jumps and steep climbs. Bring the Raider.',
    icon: svg('<path d="M4 38 L16 20 L24 30 L31 18 L44 38 Z"/><circle cx="31" cy="11" r="3"/>') },
  { id: 'drift', name: 'Drift Cuts', color: '#ff6fae', ready: true, track: true, rules: ['90-second drift session on a wide, tight circuit', 'Keep the slide going to raise the combo multiplier (up to x8)', 'Link drifts within 1.5 s to keep the combo', 'Hitting the tyre walls loses the current drift'], desc: 'Link corners, score combos',
    long: 'Tight harbour-front corners built for sliding: hold angle, link the cuts and build your multiplier.',
    icon: svg('<path d="M8 36 C 8 20, 22 26, 22 14 S 34 8, 40 12"/><path d="M34 6 L40 12 L33 16"/><path d="M6 42 h8 M16 42 h4" stroke-width="2"/>') },
  { id: 'speed', name: 'Speed Test', color: '#ffb454', ready: true, track: true, rules: ['3 km airstrip, launch on green', 'Highest top speed before the runway ends wins', '0-100, 0-200 and 0-300 km/h are timed', 'Two nitro canisters on the first kilometre'], desc: 'Top speed and 0-100 runs',
    long: 'A measured strip for top-speed and acceleration runs with split times. See what 400 km/h feels like.',
    icon: svg('<path d="M8 32 A16 16 0 1 1 40 32"/><path d="M24 30 L33 19"/><circle cx="24" cy="31" r="2.2" fill="currentColor"/>') },
  { id: 'parking', name: 'Parking', color: '#7be08f', ready: true, rules: [], desc: 'Precision parking in tight bays',
    long: 'Squeeze into marked bays between parked cars against the clock.',
    icon: svg('<rect x="9" y="7" width="30" height="34" rx="6"/><path d="M20 33 V15 h6 a5 5 0 0 1 0 10 h-6"/>') },
  { id: 'mission', name: 'Mission', color: '#ff8a5c', ready: true, rules: [], desc: 'Taxi fares, deliveries, sprints',
    long: 'Pick a job from the board: taxi fares, parcel runs, parking and street sprints.',
    icon: svg('<path d="M12 42 V6"/><path d="M12 8 h22 l-5 7 5 7 H12"/>') },
];

const fmtT = (t) => `${Math.floor(t / 60)}:${(t % 60 < 10 ? '0' : '') + (t % 60).toFixed(1)}`;

/** Result-screen speedometer: arc to the top speed, 0-100 time below. */
function speedGauge(top, t100) {
  const max = 420;
  const a0 = Math.PI * 0.8;
  const a1 = Math.PI * 2.2;
  const pt = (a, r) => `${(100 + Math.cos(a) * r).toFixed(1)} ${(100 + Math.sin(a) * r).toFixed(1)}`;
  const at = a0 + (a1 - a0) * Math.min(1, top / max);
  const ticks = [];
  for (let v = 0; v <= max; v += 50) {
    const a = a0 + (a1 - a0) * (v / max);
    ticks.push(`<path d="M ${pt(a, 70)} L ${pt(a, 80)}" stroke="rgba(255,255,255,0.5)" stroke-width="2"/>`);
    if (v % 100 === 0) ticks.push(`<text x="${(100 + Math.cos(a) * 58).toFixed(1)}" y="${(104 + Math.sin(a) * 58).toFixed(1)}" fill="rgba(255,255,255,0.6)" font-size="9" text-anchor="middle">${v}</text>`);
  }
  return `<svg class="gauge" viewBox="0 0 200 170">
    <path d="M ${pt(a0, 86)} A 86 86 0 1 1 ${pt(a1, 86)}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="10" stroke-linecap="round"/>
    <path d="M ${pt(a0, 86)} A 86 86 0 ${at - a0 > Math.PI ? 1 : 0} 1 ${pt(at, 86)}" fill="none" stroke="url(#gg)" stroke-width="10" stroke-linecap="round"/>
    <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#6fd3ff"/><stop offset="0.6" stop-color="#ffb454"/><stop offset="1" stop-color="#ff4a3a"/></linearGradient></defs>
    ${ticks.join('')}
    <path d="M 100 100 L ${pt(at, 66)}" stroke="#ff6a3a" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="100" cy="100" r="6" fill="#ff6a3a"/>
    <text x="100" y="134" text-anchor="middle" fill="#fff" font-size="26" font-weight="800">${top}</text>
    <text x="100" y="148" text-anchor="middle" fill="rgba(255,255,255,0.6)" font-size="8" letter-spacing="2">TOP KM/H</text>
    <text x="100" y="165" text-anchor="middle" fill="#ffb454" font-size="11" font-weight="700">0-100 km/h  ${t100 ? t100.toFixed(2) + ' s' : '—'}</text>
  </svg>`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Menus {
  constructor(root, game) {
    this.game = game;
    this.root = root;
    this.el = document.createElement('div');
    this.el.id = 'screens';
    root.appendChild(this.el);
    this.current = null;
  }

  click() {
    this.game.audio.ui('click');
  }

  close() {
    this.el.innerHTML = '';
    this.current = null;
  }

  mount(name, html, cls = '') {
    this.current = name;
    this.el.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    return this.el.firstElementChild;
  }

  on(scr, sel, fn) {
    for (const el of scr.querySelectorAll(sel)) {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        this.click();
        fn(el, e);
      });
    }
  }

  // ---------------- title / dashboard ----------------
  title() {
    const g = this.game;
    const car = CARS.find((c) => c.id === g.save.car) || CARS[0];
    const r = ratings(car);
    const byId = (id) => GAME_MODES.find((m) => m.id === id);
    // Main line-up, in the order the player sees it.
    const MAIN = [
      { mode: 'highway', name: 'Highway', desc: 'Endless motorway, traffic, near misses' },
      { mode: 'mountain', name: 'Mountains', desc: 'Cliff road from the sea to the summit' },
      { mode: 'drag', name: 'Drag Race', desc: 'Race real players, 1 vs 1', color: '#ff3b5c', online: true },
      { mode: 'mission', name: 'Missions', desc: 'Parking, deliveries, taxi, sprints' },
      { mode: 'city', name: 'City Drive', desc: 'Free roam the whole city', color: '#3fe0b0' },
    ];
    const cityIcon = svg('<path d="M6 42 V22 h10 V42"/><path d="M16 42 V10 h12 V42"/><path d="M28 42 V18 h12 V42"/><path d="M20 16 h4 M20 22 h4 M20 28 h4 M32 24 h4 M32 30 h4"/>');
    const dragIcon = svg('<path d="M6 30 h8 l4 -8 h14 l6 8 h4 v6 H6 Z"/><circle cx="14" cy="37" r="3.5"/><circle cx="34" cy="37" r="3.5"/><path d="M4 16 h10 M8 22 h6 M2 10 h14" stroke-width="2"/>');
    const cards = MAIN.map((c, i) => {
      const m = byId(c.mode) || {};
      const color = c.color || m.color;
      const icon = c.mode === 'city' ? cityIcon : c.mode === 'drag' ? dragIcon : m.icon;
      return `
      <button class="dcard" data-main="${c.mode}" style="--mc:${color}; --i:${i}">
        <span class="dcard-num">0${i + 1}</span>
        ${c.online ? '<span class="dcard-live"><i></i>ONLINE</span>' : ''}
        <span class="dcard-icon">${icon}</span>
        <span class="dcard-name">${esc(c.name)}</span>
        <span class="dcard-desc">${esc(c.desc)}</span>
        <span class="dcard-go">PLAY</span>
      </button>`;
    }).join('');
    const extras = ['offroad', 'drift', 'speed'].map((id) => {
      const m = byId(id);
      return `<button class="chip" data-mode="${id}" style="--mc:${m.color}">${m.icon}<span>${esc(m.name)}</span></button>`;
    }).join('');
    const scr = this.mount('title', `
      <div class="dash2">
        <header class="d2-top">
          <div class="d2-logo"><i>REAL CAR DRIVING</i><b>SOLACE</b><span>BAY</span></div>
          <div class="d2-right">
            <button class="d2-car" data-a="garage">
              <span class="d2-k">YOUR CAR</span>
              <b>${esc(car.name)}</b>
              <small>${esc(car.class)} • ${r.topSpeedKmh} KM/H</small>
            </button>
            <div class="d2-cash"><span class="d2-k">CASH</span><b>$${g.save.cash.toLocaleString('en-US')}</b></div>
            <button class="d2-gear" data-a="settings" aria-label="Settings">${svg('<circle cx="24" cy="24" r="6"/><path d="M24 4 v6 M24 38 v6 M4 24 h6 M38 24 h6 M10 10 l4 4 M34 34 l4 4 M10 38 l4 -4 M34 14 l4 -4"/>')}</button>
          </div>
        </header>
        <div class="d2-cards">${cards}</div>
        <footer class="d2-bottom">
          <button class="btn primary skew" data-a="garage"><span>GARAGE</span></button>
          <div class="d2-extras"><span class="d2-k">ARCADE</span>${extras}</div>
        </footer>
      </div>`, 'title-screen');
    this.on(scr, '[data-a=garage]', () => g.openGarage('title'));
    this.on(scr, '[data-a=settings]', () => this.settings('title'));
    const play = (id) => {
      if (id === 'city') return this.cityLobby();
      if (id === 'mission') return this.missions();
      if (id === 'drag') return this.dragLobby();
      const m = byId(id);
      if (m.track) this.modeLobby(m);
      else if (m.ready) g.startMode(m.id);
      else this.comingSoon(m);
    };
    this.on(scr, '[data-main]', (el) => play(el.dataset.main));
    this.on(scr, '[data-mode]', (el) => play(el.dataset.mode));
  }

  // ---------------- Drag Race lobby ----------------
  async dragLobby(query = '') {
    const g = this.game;
    retryOnline();
    let net = dragNet();
    if (!net.uid && net.online === false && net.readyP) this.loading('Connecting...');
    await net.ready();
    if (net.error) {
      // No connection: practise against the bots offline.
      setDragNetFactory(null);
      net = dragNet();
    }
    if (!net.name) return this.dragName();
    const carName = (CARS.find((c) => c.id === g.save.car) || CARS[0]).name;
    if (net.setStatus) net.setStatus('idle', carName);
    net.onChallenge((offer) => this.dragIncoming(offer));
    const players = query ? await net.search(query) : await net.listPlayers();
    const rows = players.map((p) => `
      <div class="pl-row">
        <span class="pl-dot ${p.status}"></span>
        <b>${esc(p.name)}</b>${p.bot ? '<span class="pl-bot">BOT</span>' : ''}
        <small>${esc(p.car || '')}${p.et ? ` • ${p.et.toFixed(1)} s` : ''}</small>
        <button class="btn small primary" data-race="${esc(p.id)}">Race</button>
      </div>`).join('');
    const scr = this.mount('lobby', `
      <div class="panel glass lobby drag-lobby" style="--mc:#ff3b5c">
        <div class="lobby-head">
          <div><div class="kicker">1 vs 1 • quarter mile</div><h2>Drag Race</h2></div>
          <button class="d2-car" data-a="name"><span class="d2-k">RACING AS</span><b>${esc(net.name)}</b><small>change</small></button>
        </div>
        <div class="net-state ${net.online ? 'on' : ''}"><i></i>${net.online ? `Online \u2022 ${players.filter((p) => !p.bot && p.status !== 'offline').length} players here` : 'Offline: no connection. Practice against bots.'}</div>
        <div class="pl-search"><input type="search" placeholder="Search player name" value="${esc(query)}" maxlength="16" data-q><button class="btn small" data-a="find">Search</button></div>
        <div class="pl-list">${rows || '<div class="kicker">No players found</div>'}</div>
        ${net.online ? '<button class="btn small" data-a="refresh" style="margin-top:6px">Refresh</button>' : ''}
        <ul class="lobby-rules"><li>Launch on green: throttle before it is a red light and you lose</li><li>Your car vs theirs, same strip, best ET wins</li></ul>
        <div style="margin-top:10px;display:flex;justify-content:flex-end"><button class="btn" data-a="back">Back</button></div>
      </div>`);
    const q = scr.querySelector('[data-q]');
    this.on(scr, '[data-a=find]', () => this.dragLobby(q.value.trim()));
    q.addEventListener('keydown', (e) => e.key === 'Enter' && this.dragLobby(q.value.trim()));
    this.on(scr, '[data-a=name]', () => this.dragName());
    this.on(scr, '[data-a=refresh]', () => this.dragLobby(q.value.trim()));
    this.on(scr, '[data-a=back]', () => {
      net.onChallenge(() => {});
      this.title();
    });
    this.on(scr, '[data-race]', async (el) => {
      const p = players.find((x) => x.id === el.dataset.race);
      try {
        const match = await net.challenge(el.dataset.race, carName, (other) => this.dragWaiting(other || p));
        g.enterTrack('drag', { title: 'Drag Race', match, net });
      } catch (e) {
        this.dragLobby();
        this.dragNotice(e.message || 'Could not start the race');
      }
    });
  }

  dragWaiting(p) {
    const net = dragNet();
    const scr = this.mount('lobby', `
      <div class="panel glass lobby drag-lobby" style="--mc:#ff3b5c">
        <div class="kicker">Challenge sent</div>
        <h2>Waiting for ${esc(p ? p.name : 'player')}</h2>
        <div class="spinner"></div>
        <p class="blurb">They have 30 seconds to accept.</p>
        <div style="display:flex;justify-content:flex-end"><button class="btn" data-a="cancel">Cancel</button></div>
      </div>`);
    this.on(scr, '[data-a=cancel]', () => net.cancelWait && net.cancelWait());
  }

  dragIncoming(offer) {
    const g = this.game;
    const carName = (CARS.find((c) => c.id === g.save.car) || CARS[0]).name;
    const scr = this.mount('lobby', `
      <div class="panel glass lobby drag-lobby" style="--mc:#ff3b5c">
        <div class="kicker">Challenge!</div>
        <h2>${esc(offer.from.name)} wants to race</h2>
        <p class="blurb">Their car: <b>${esc(offer.from.car || '?')}</b>. Yours: <b>${esc(carName)}</b>. Quarter mile, best ET wins.</p>
        <div style="display:flex;gap:10px;justify-content:flex-end">
          <button class="btn" data-a="no">Decline</button>
          <button class="btn primary" data-a="yes">Accept</button>
        </div>
      </div>`);
    this.on(scr, '[data-a=no]', () => {
      offer.decline();
      this.dragLobby();
    });
    this.on(scr, '[data-a=yes]', async () => {
      try {
        const match = await offer.accept(carName);
        g.enterTrack('drag', { title: 'Drag Race', match, net: dragNet() });
      } catch (e) {
        this.dragLobby();
        this.dragNotice(e.message || 'Challenge expired');
      }
    });
  }

  dragNotice(text) {
    if (this.game.hud) this.game.hud.toast(text, 'bad');
  }

  dragName() {
    const net = dragNet();
    const scr = this.mount('lobby', `
      <div class="panel glass lobby drag-lobby" style="--mc:#ff3b5c">
        <div class="kicker">Drag Race</div>
        <h2>Pick your racer name</h2>
        <p class="blurb">Other players see and search this name. No account needed.</p>
        <div class="pl-search"><input type="text" placeholder="3-16 letters, numbers or _" value="${esc(net.name)}" maxlength="16" data-n><button class="btn primary" data-a="ok">Save</button></div>
        <div class="kicker" data-err></div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end"><button class="btn" data-a="back">Back</button></div>
      </div>`);
    const inp = scr.querySelector('[data-n]');
    const err = scr.querySelector('[data-err]');
    const save = async () => {
      if (!validName(inp.value)) {
        err.textContent = 'Use 3-16 letters, numbers or _';
        return;
      }
      try {
        await net.setName(inp.value);
        this.dragLobby();
      } catch (e) {
        err.textContent = e.message;
      }
    };
    this.on(scr, '[data-a=ok]', save);
    inp.addEventListener('keydown', (e) => e.key === 'Enter' && save());
    this.on(scr, '[data-a=back]', () => (net.name ? this.dragLobby() : this.title()));
  }

  // ---------------- City Drive lobby ----------------
  cityLobby() {
    const g = this.game;
    const st = (this.cityOpts = this.cityOpts || { start: g.save.pos ? 'last' : 'strip', hour: null, traffic: 'normal' });
    const starts = [['last', 'Where I left'], ['strip', 'Sunset Strip'], ['downtown', 'Downtown'], ['marina', 'Marina Heights'], ['harbor', 'Old Harbor'], ['hills', 'Hillcrest']];
    const hours = [[null, 'Now'], [8, 'Morning'], [13, 'Midday'], [18.3, 'Sunset'], [22.5, 'Night']];
    const traffic = [['light', 'Light'], ['normal', 'Normal'], ['heavy', 'Heavy']];
    const row = (key, opts) => opts.map(([v, label]) => `<button class="opt${st[key] === v ? ' on' : ''}" data-k="${key}" data-v="${v}">${label}</button>`).join('');
    const scr = this.mount('lobby', `
      <div class="panel glass lobby city-lobby" style="--mc:#3fe0b0">
        <div class="lobby-head">
          <div><div class="kicker">Free roam</div><h2>City Drive</h2></div>
        </div>
        <p class="blurb">Cruise the whole of Solace Bay: downtown towers, the new Marina Heights district, the harbour and the beach road. Traffic lights, real traffic, no timer.</p>
        <div class="opt-group"><span class="d2-k">START</span><div class="opts">${row('start', starts)}</div></div>
        <div class="opt-group"><span class="d2-k">TIME</span><div class="opts">${row('hour', hours)}</div></div>
        <div class="opt-group"><span class="d2-k">TRAFFIC</span><div class="opts">${row('traffic', traffic)}</div></div>
        <div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end">
          <button class="btn" data-a="back">Back</button>
          <button class="btn primary" data-a="go">Drive</button>
        </div>
      </div>`);
    this.on(scr, '[data-k]', (el) => {
      const k = el.dataset.k;
      const v = el.dataset.v;
      st[k] = k === 'hour' ? (v === 'null' ? null : Number(v)) : v;
      this.cityLobby();
    });
    this.on(scr, '[data-a=back]', () => this.title());
    this.on(scr, '[data-a=go]', () => g.startCity(st));
  }

  // ---------------- Missions career ----------------
  missions(from = 'title') {
    const g = this.game;
    const car = g.save.career || {};
    const starRow = (n) => [1, 2, 3].map((k) => `<i class="st${k <= n ? ' on' : ''}"></i>`).join('');
    const tiles = LEVELS.map((l) => {
      const open = unlocked(car, l.id);
      const t = JOB_TYPES[l.kind];
      return `<button class="lv${open ? '' : ' locked'}" data-lv="${l.id}" style="--lc:${t.color}" ${open ? '' : 'disabled'}>
        <span class="lv-n">${l.id}</span>
        <span class="lv-t">${esc(l.title)}</span>
        <span class="lv-k">${esc(t.label)}</span>
        <span class="lv-s">${open ? starRow(car[l.id] || 0) : '<b class="lv-lock">LOCKED</b>'}</span>
      </button>`;
    }).join('');
    const scr = this.mount('missions', `
      <div class="panel glass missions">
        <div class="ms-head">
          <div><div class="kicker">Career</div><h2>Missions</h2></div>
          <div class="ms-stars"><i class="st on"></i><b>${totalStars(car)}</b><span>/ ${LEVELS.length * 3}</span></div>
        </div>
        <div class="lv-grid">${tiles}</div>
        <div style="margin-top:12px;display:flex;gap:10px;justify-content:space-between">
          <button class="btn small" data-a="board">Free job board</button>
          <button class="btn" data-a="back">Back</button>
        </div>
      </div>`);
    this.on(scr, '[data-lv]', (el) => this.missionBrief(Number(el.dataset.lv), from));
    this.on(scr, '[data-a=back]', () => (from === 'title' ? this.title() : this.pause()));
    this.on(scr, '[data-a=board]', () => (from === 'title' ? g.startMode('mission') : this.jobs()));
  }

  missionBrief(id, from) {
    const g = this.game;
    const l = LEVELS.find((x) => x.id === id);
    const best = (g.save.career || {})[id] || 0;
    const rules = [];
    if (l.rules.noCrash) rules.push('One crash fails the mission');
    if (l.rules.noRed) rules.push('Running a red light fails the mission');
    if (l.rules.speedLimit) rules.push(`Speed limit ${l.rules.speedLimit} km/h (3 warnings fail)`);
    if (l.rules.vip) rules.push('Passenger comfort must stay above 55%');
    if (l.rules.minMedal) rules.push(`At least a ${l.rules.minMedal} medal to pass`);
    const pay = (k) => `$${Math.round(STAR_PAY[k] * PAY_SCALE).toLocaleString('en-US')}`;
    const scr = this.mount('brief', `
      <div class="panel glass brief" style="--lc:${JOB_TYPES[l.kind].color}">
        <div class="kicker">Mission ${l.id} • ${esc(JOB_TYPES[l.kind].label)}</div>
        <h2>${esc(l.title)}</h2>
        <p class="blurb">${esc(l.brief)}</p>
        ${rules.length ? `<ul class="lobby-rules">${rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        <div class="goals">
          <div class="goal"><span>${[1].map(() => '<i class="st on"></i>').join('')}</span><b>Complete</b><small>${pay(1)}</small></div>
          <div class="goal"><span><i class="st on"></i><i class="st on"></i></span><b>${esc(l.hint[0])}</b><small>${pay(2)}</small></div>
          <div class="goal"><span><i class="st on"></i><i class="st on"></i><i class="st on"></i></span><b>${esc(l.hint[1])}</b><small>${pay(3)}</small></div>
        </div>
        <div class="kicker">${best ? `Best: ${best} star${best > 1 ? 's' : ''}` : 'Not completed yet'}</div>
        <div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end">
          <button class="btn" data-a="back">Back</button>
          <button class="btn primary" data-a="go">Start mission</button>
        </div>
      </div>`);
    this.on(scr, '[data-a=back]', () => this.missions(from));
    this.on(scr, '[data-a=go]', () => g.startCareer(id));
  }

  careerResult(r) {
    const g = this.game;
    const l = r.level;
    const stars = [1, 2, 3].map((k) => `<i class="st big${k <= r.stars ? ' on' : ''}" style="--d:${k * 0.18}s"></i>`).join('');
    const next = LEVELS.find((x) => x.id === l.id + 1);
    const canNext = next && unlocked(g.save.career || {}, next.id);
    const scr = this.mount('result', `
      <div class="result glass career-res">
        <div class="kicker">Mission ${l.id} • ${esc(l.title)}</div>
        <div class="big">${r.success && r.stars ? 'Mission complete' : 'Mission failed'}</div>
        <div class="res-stars">${stars}</div>
        <div class="kicker" style="margin-top:6px">${esc(r.text)}</div>
        ${r.success ? `<div class="pay">+$${(r.pay + (r.bonus2 || 0)).toLocaleString('en-US')}</div>` : ''}
        ${r.bonus2 ? `<div class="kicker">Star bonus $${r.bonus2.toLocaleString('en-US')}</div>` : ''}
        <div style="margin-top:16px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap">
          <button class="btn" data-a="list">Missions</button>
          <button class="btn" data-a="retry">Retry</button>
          ${canNext ? '<button class="btn primary" data-a="next">Next mission</button>' : '<button class="btn primary" data-a="ok">Keep driving</button>'}
        </div>
      </div>`, 'clear');
    this.on(scr, '[data-a=retry]', () => g.startCareer(l.id));
    this.on(scr, '[data-a=next]', () => g.startCareer(next.id));
    this.on(scr, '[data-a=ok]', () => g.resume());
    this.on(scr, '[data-a=list]', () => {
      g.pause(false);
      this.missions('pause');
    });
  }

  // ---------------- track modes: loading, lobby, results ----------------
  loading(text) {
    this.mount('loading', `<div class="panel glass loading-panel"><div class="spinner"></div><div class="kicker">${esc(text)}</div></div>`);
  }

  modeLobby(m) {
    const g = this.game;
    const rec = (g.save.modes || {})[m.id] || {};
    const car = CARS.find((c) => c.id === g.save.car) || CARS[0];
    const density = g.save.settings.trafficDensity ?? 50;
    const recLine = {
      highway: rec.dist ? `Best run: ${(rec.dist / 1000).toFixed(2)} km \u2022 $${(rec.cash || 0).toLocaleString('en-US')}` : 'No runs yet',
      mountain: rec.time ? `Best climb: ${fmtT(rec.time)}` : 'No summits yet',
      offroad: rec.time ? `Best time: ${fmtT(rec.time)}` : 'No finishes yet',
      drift: rec.score ? `Best score: ${Math.round(rec.score).toLocaleString('en-US')}` : 'No sessions yet',
      speed: rec.top ? `Best: ${rec.top} km/h${rec.t100 ? ` \u2022 0-100 in ${rec.t100.toFixed(2)} s` : ''}` : 'No runs yet',
    }[m.id] || '';
    const extra = m.id === 'highway'
      ? `<div class="set-row"><span>Traffic density <small class="kicker"><b data-show="density">${density}%</b></small></span><input type="range" min="0" max="100" step="5" value="${density}" data-density></div>`
      : '';
    const scr = this.mount('lobby', `
      <div class="panel glass lobby" style="--mc:${m.color}">
        <div class="lobby-head">
          <div class="mode-icon big">${m.icon}</div>
          <div><div class="kicker">Game mode</div><h2>${esc(m.name)}</h2></div>
        </div>
        <p class="blurb">${esc(m.long)}</p>
        <ul class="lobby-rules">${m.rules.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        ${extra}
        <div class="set-row"><span>Car</span><span><b>${esc(car.name)}</b> <small class="kicker">${esc(car.class)}</small> <button class="btn small" data-a="garage">Change</button></span></div>
        <div class="kicker">${esc(recLine)}</div>
        <div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end">
          <button class="btn" data-a="back">Back</button>
          <button class="btn primary" data-a="start">Start</button>
        </div>
      </div>`);
    const slider = scr.querySelector('[data-density]');
    if (slider) {
      slider.addEventListener('input', () => {
        g.save.settings.trafficDensity = Number(slider.value);
        scr.querySelector('[data-show=density]').textContent = `${slider.value}%`;
      });
    }
    this.on(scr, '[data-a=back]', () => this.title());
    this.on(scr, '[data-a=garage]', () => g.openGarage('title'));
    this.on(scr, '[data-a=start]', () => {
      g.persist();
      g.enterTrack(m.id, { title: m.name, density: (g.save.settings.trafficDensity ?? 50) / 100 });
    });
  }

  modeResult(r) {
    const g = this.game;
    const gauge = r.big ? speedGauge(r.big.top, r.big.t100) : '';
    const rows = r.rows.map(([k, v]) => `<div class="res-row"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
    const scr = this.mount('mode-result', `
      <div class="result glass mode-result">
        <div class="kicker">${esc(r.title)}${r.newRecord ? ' \u2022 <span class="new-rec">New record!</span>' : ''}</div>
        ${gauge}
        <div class="res-rows">${rows}</div>
        <div class="pay">+$${r.cash.toLocaleString('en-US')}</div>
        <div style="margin-top:12px;display:flex;gap:10px;justify-content:center">
          <button class="btn" data-a="dash">Dashboard</button>
          <button class="btn primary" data-a="retry">Retry</button>
        </div>
      </div>`, 'clear');
    this.on(scr, '[data-a=retry]', () => {
      if (r.retry === 'lobby') {
        g.toTitle();
        this.dragLobby();
      } else g.restartTrack();
    });
    this.on(scr, '[data-a=dash]', () => g.toTitle());
  }

  trackPause() {
    const g = this.game;
    const endLabel = g.trackId === 'highway' ? 'End run &amp; collect' : 'Restart';
    const scr = this.mount('pause', `
      <div class="panel glass">
        <div class="kicker">Paused</div>
        <h2>${esc(g.track.name || 'Track')}</h2>
        <div class="pause-grid">
          <button class="btn primary" data-a="resume">Resume</button>
          <button class="btn" data-a="end">${endLabel}</button>
          ${g.trackId === 'highway' ? '<button class="btn" data-a="restart">Restart</button>' : ''}
          <button class="btn" data-a="settings">Settings</button>
          <button class="btn" data-a="quit">Quit to dashboard</button>
        </div>
      </div>`);
    this.on(scr, '[data-a=resume]', () => g.resume());
    this.on(scr, '[data-a=restart]', () => g.restartTrack());
    this.on(scr, '[data-a=end]', () => {
      if (g.trackId === 'highway') {
        g.track.finished = true;
        g.state = 'drive';
        g.finishTrack();
      } else g.restartTrack();
    });
    this.on(scr, '[data-a=settings]', () => this.settings('pause'));
    this.on(scr, '[data-a=quit]', () => g.toTitle());
  }

  comingSoon(m) {
    const g = this.game;
    const scr = this.mount('soon', `
      <div class="panel glass soon-panel" style="--mc:${m.color}">
        <div class="mode-icon big">${m.icon}</div>
        <div class="kicker">Game mode \u2022 coming soon</div>
        <h2>${esc(m.name)}</h2>
        <p class="blurb">${esc(m.long)}</p>
        <p class="kicker">This track is still being built and arrives in the next update. Free roam is open in the meantime.</p>
        <div style="margin-top:14px;display:flex;gap:10px;justify-content:flex-end">
          <button class="btn" data-a="back">Back</button>
          <button class="btn primary" data-a="drive">Free roam</button>
        </div>
      </div>`);
    this.on(scr, '[data-a=back]', () => this.title());
    this.on(scr, '[data-a=drive]', () => g.beginDrive());
  }

  // ---------------- pause ----------------
  pause() {
    const g = this.game;
    if (g.track) {
      this.trackPause();
      return;
    }
    const st = g.save.stats;
    const scr = this.mount('pause', `
      <div class="panel glass">
        <div class="kicker">Paused</div>
        <h2>Real Car Driving: Solace Bay</h2>
        <div class="pause-grid">
          <button class="btn primary" data-a="resume">Resume</button>
          <button class="btn" data-a="jobs">Missions</button>
          <button class="btn" data-a="map">City map</button>
          <button class="btn" data-a="garage">Garage</button>
          <button class="btn" data-a="settings">Settings</button>
          <button class="btn" data-a="reset">Recover car</button>
          <button class="btn" data-a="photo">Photo mode</button>
          <button class="btn" data-a="album">Postcards</button>
        </div>
        <div class="pause-stats">
          <div class="stat"><b>${(st.distance / 1000).toFixed(1)} km</b><span>Driven</span></div>
          <div class="stat"><b>${st.jobs}</b><span>Jobs done</span></div>
          <div class="stat"><b>${g.discovery.count}/${POSTCARDS.length}</b><span>Postcards</span></div>
          <div class="stat"><b>${Math.round(st.topSpeed * 3.6)} km/h</b><span>Top speed</span></div>
          <div class="stat"><b>${g.save.owned.length}/${CARS.length}</b><span>Cars owned</span></div>
          <div class="stat"><b>${Math.round(st.bestDrift)}</b><span>Best drift</span></div>
          <div class="stat"><b>${Object.keys(g.save.traps || {}).length}/6</b><span>Speed traps</span></div>
          <div class="stat"><b>${Math.max(0, ...Object.values(g.save.traps || {}))} km/h</b><span>Best trap</span></div>
          <div class="stat"><b>${Math.floor(st.playTime / 60)} min</b><span>Time driven</span></div>
          <div class="stat"><b>${g.save.climb && g.save.climb.best ? g.save.climb.best + 's' : '\u2014'}</b><span>Hill climb${g.save.climb && g.save.climb.medal ? ' \u2022 ' + g.save.climb.medal : ''}</span></div>
        </div>
        <div style="margin-top:14px;text-align:right"><button class="btn small" data-a="title">Save &amp; exit to title</button></div>
      </div>`);
    this.on(scr, '[data-a=resume]', () => g.resume());
    this.on(scr, '[data-a=jobs]', () => this.missions('pause'));
    this.on(scr, '[data-a=map]', () => this.map());
    this.on(scr, '[data-a=garage]', () => g.openGarage('pause'));
    this.on(scr, '[data-a=settings]', () => this.settings('pause'));
    this.on(scr, '[data-a=reset]', () => {
      g.recoverCar();
      g.resume();
    });
    this.on(scr, '[data-a=title]', () => g.toTitle());
    this.on(scr, '[data-a=photo]', () => g.photoMode());
    this.on(scr, '[data-a=album]', () => this.album());
  }

  // ---------------- postcard album ----------------
  album() {
    const g = this.game;
    const found = g.discovery.found;
    const cards = POSTCARDS.map((p) => (found.has(p.id)
      ? `<div class="pc found"><b>${esc(p.name)}</b>${esc(p.text)}</div>`
      : `<div class="pc"><b>? ? ?</b>Somewhere ${p.z < -660 ? 'up in the hills' : p.z > 250 ? 'by the water' : p.x < -400 ? 'out west' : p.x > 400 ? 'out east' : 'in the city'}. Look for the ? on the map.</div>`)).join('');
    const scr = this.mount('album', `
      <div class="panel glass">
        <div class="kicker">${found.size} of ${POSTCARDS.length} discovered</div>
        <h2>Postcards from Solace Bay</h2>
        <div class="album">${cards}</div>
        <div style="margin-top:14px;text-align:right"><button class="btn small" data-a="back">Back</button></div>
      </div>`);
    this.on(scr, '[data-a=back]', () => this.pause());
  }

  // ---------------- photo mode ----------------
  photo() {
    const g = this.game;
    const scr = this.mount('photo', `
      <div class="photo-ui">
        <div class="seg">
          <button class="btn small" data-h="6.6">Dawn</button>
          <button class="btn small" data-h="12.5">Noon</button>
          <button class="btn small" data-h="17.7">Sunset</button>
          <button class="btn small" data-h="22">Night</button>
          <button class="btn small" data-a="rain">Rain</button>
        </div>
        <div class="kicker photo-hint">Drag to orbit • pinch / scroll to zoom</div>
        <button class="btn small primary" data-a="done">Done</button>
      </div>`, 'clear photo');
    this.on(scr, '[data-h]', (el) => { g.hour = Number(el.dataset.h); });
    this.on(scr, '[data-a=rain]', () => {
      const w = g.weather;
      w.target = w.target > 0 ? 0 : 1;
      w.timer = 300;
    });
    this.on(scr, '[data-a=done]', () => g.exitPhotoMode());
    // Orbit controls on the whole screen.
    const pts = new Map();
    let pinch0 = 0;
    let r0 = 0;
    const o = g.rig.orbit;
    scr.addEventListener('pointerdown', (e) => {
      if (e.target.closest('.btn')) return;
      scr.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
        r0 = o.radius;
      }
    });
    scr.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      if (pts.size === 1) {
        o.angle -= (cur.x - prev.x) * 0.008;
        o.height = Math.max(0.4, Math.min(30, o.height + (cur.y - prev.y) * 0.03));
      }
      pts.set(e.pointerId, cur);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        o.radius = Math.max(3.5, Math.min(40, r0 * pinch0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))));
      }
    });
    const up = (e) => pts.delete(e.pointerId);
    scr.addEventListener('pointerup', up);
    scr.addEventListener('pointercancel', up);
    scr.addEventListener('wheel', (e) => {
      o.radius = Math.max(3.5, Math.min(40, o.radius * (e.deltaY > 0 ? 1.1 : 0.9)));
    }, { passive: true });
  }

  // ---------------- jobs ----------------
  jobs() {
    const g = this.game;
    const active = g.jobs.active;
    const offers = g.jobs.offers;
    const cards = offers.map((o, i) => {
      const t = JOB_TYPES[o.kind];
      const d = Math.hypot(o.start.x - g.player.physics.x, o.start.z - g.player.physics.z);
      return `<div class="job-card">
        <div class="type" style="color:${t.color}">${t.label}</div>
        <div class="tt">${esc(o.title)}</div>
        <div class="dd">${esc(o.desc)}<br><span style="opacity:.7">${Math.round(d)} m away</span></div>
        <div class="pp">$${o.pay.toLocaleString('en-US')}<span style="font-size:11px;font-weight:600;opacity:.75"> ${REWARD_NOTE[o.kind]}</span></div>
        <button class="btn small primary" data-i="${i}">Set GPS</button>
      </div>`;
    }).join('');
    const scr = this.mount('jobs', `
      <div class="panel glass">
        <div class="kicker">Work around the bay</div>
        <h2>Job board</h2>
        ${active ? `<div class="job-card" style="margin-bottom:12px"><div class="type">Active</div><div class="tt">${esc(active.label)}</div><button class="btn small" data-a="cancel">Abandon job</button></div>` : ''}
        <div class="jobs">${cards || '<div class="dd">No offers right now. Drive around and check back.</div>'}</div>
        <div style="margin-top:14px;display:flex;gap:10px;justify-content:space-between">
          <button class="btn small" data-a="refresh">New offers</button>
          <button class="btn small" data-a="back">Back</button>
        </div>
      </div>`);
    this.on(scr, '[data-i]', (el) => {
      g.setWaypointToOffer(offers[Number(el.dataset.i)]);
      g.resume();
    });
    this.on(scr, '[data-a=cancel]', () => {
      g.jobs.cancel();
      this.jobs();
    });
    this.on(scr, '[data-a=refresh]', () => {
      g.jobs.refreshOffers(g.player.physics.x, g.player.physics.z);
      this.jobs();
    });
    this.on(scr, '[data-a=back]', () => this.pause());
  }

  // ---------------- map ----------------
  map(from = 'pause') {
    const g = this.game;
    const scr = this.mount('map', `
      <div class="map-wrap">
        <canvas id="bigmap"></canvas>
        <div class="map-hint glass">Tap to set a GPS waypoint • drag to pan • pinch / wheel to zoom</div>
        <div class="map-legend glass">
          ${Object.values(JOB_TYPES).map((t) => `<span><b style="color:${t.color}">●</b> ${t.label}</span>`).join('')}
          <span><b style="color:#ff9ad0">●</b> Postcard</span><span><b style="color:#ffb454">■</b> Speed trap</span><span><b>⚑</b> Hill climb</span><span><b style="color:#ffb454">▲</b> You</span>
        </div>
        <button class="btn small map-close" data-a="back">Back</button>
      </div>`);
    const cv = scr.querySelector('#bigmap');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const r = cv.getBoundingClientRect();
      cv.width = r.width * dpr;
      cv.height = r.height * dpr;
    };
    resize();
    const W = () => cv.width;
    const H = () => cv.height;
    const view = g.mapRenderer.fitView(W(), H());
    const p = g.player.physics;
    const draw = () => g.mapRenderer.drawFull(cv.getContext('2d'), W(), H(), view, p.x, p.z, p.yaw, g.mapState());
    draw();
    // Pan / pinch / tap.
    const pts = new Map();
    let moved = 0;
    let pinch0 = 0;
    let zoom0 = 1;
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture(e.pointerId);
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      moved = 0;
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
        zoom0 = view.zoom;
      }
    });
    cv.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId);
      if (!prev) return;
      const cur = { x: e.clientX, y: e.clientY };
      if (pts.size === 1) {
        view.cx -= ((cur.x - prev.x) * dpr) / view.zoom;
        view.cz -= ((cur.y - prev.y) * dpr) / view.zoom;
        moved += Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
      }
      pts.set(e.pointerId, cur);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        view.zoom = Math.min(view.max, Math.max(view.min, zoom0 * (d / pinch0)));
        moved += 10;
      }
      draw();
    });
    cv.addEventListener('pointerup', (e) => {
      const had = pts.size;
      pts.delete(e.pointerId);
      if (had === 1 && moved < 8) {
        const r = cv.getBoundingClientRect();
        const w = g.mapRenderer.screenToWorld((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr, W(), H(), view);
        // Tapping near a job offer selects it.
        const offer = g.jobs.offers.find((o) => Math.hypot(o.start.x - w.x, o.start.z - w.z) < 40 / view.zoom * 1.5);
        if (offer) g.setWaypointToOffer(offer);
        else g.setWaypoint(w.x, w.z);
        this.click();
        draw();
      }
    });
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      view.zoom = Math.min(view.max, Math.max(view.min, view.zoom * (e.deltaY < 0 ? 1.15 : 0.87)));
      draw();
    }, { passive: false });
    this.on(scr, '[data-a=back]', () => (from === 'hud' ? g.resume() : this.pause()));
  }

  // ---------------- garage ----------------
  garage(index, from) {
    const g = this.game;
    const spec = CARS[index];
    const owned = g.save.owned.includes(spec.id);
    const r = ratings(spec);
    const colorIdx = g.garageColor ?? (g.save.colors[spec.id] || 0);
    const canBuy = g.save.cash >= spec.price;
    const bar = (label, v) => `<div class="bar"><span>${label}</span><div class="t"><i style="width:${Math.round(v * 100)}%"></i></div></div>`;
    const scr = this.mount('garage', `
      <div class="info glass">
        <div class="kicker">${esc(spec.maker)} • ${esc(spec.class)} • ${spec.drive}</div>
        <div class="name">${esc(spec.name)}</div>
        <div class="blurb">${esc(spec.blurb)}</div>
        <div class="bars">${bar('Speed', r.speed)}${bar('Accel', r.accel)}${bar('Handling', r.handling)}${bar('Braking', r.braking)}</div>
        <div class="kicker">Top speed ~${r.topSpeedKmh} km/h • ${spec.electric ? 'Electric' : `${spec.sound.cyl}-cyl, ${spec.torque} Nm`}</div>
        <div class="swatches">${spec.colors.map((c, i) => `<div class="swatch ${i === colorIdx ? 'sel' : ''}" data-c="${i}" style="background:#${c.toString(16).padStart(6, '0')}"></div>`).join('')}</div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          ${owned
            ? `<button class="btn primary" data-a="select">${g.save.car === spec.id && g.garageColor === undefined ? 'Selected' : 'Drive this'}</button>`
            : `<span class="price ${canBuy ? '' : 'locked'}">$${spec.price.toLocaleString('en-US')}</span><button class="btn primary" data-a="buy" ${canBuy ? '' : 'disabled'}>Buy</button>`}
          <span class="kicker">Cash $${g.save.cash.toLocaleString('en-US')}</span>
        </div>
      </div>
      <div class="garage-nav">
        <button class="btn" data-a="prev">&#9664;</button>
        <span class="kicker">${index + 1} / ${CARS.length}</span>
        <button class="btn" data-a="next">&#9654;</button>
        <button class="btn" data-a="details">Specs</button>
        <button class="btn" data-a="back">Done</button>
      </div>`, 'garage clear');
    g.previewCar(spec, spec.colors[colorIdx]);
    this.on(scr, '[data-a=prev]', () => { g.garageColor = undefined; this.garage((index + CARS.length - 1) % CARS.length, from); });
    this.on(scr, '[data-a=next]', () => { g.garageColor = undefined; this.garage((index + 1) % CARS.length, from); });
    this.on(scr, '[data-c]', (el) => {
      g.garageColor = Number(el.dataset.c);
      this.garage(index, from);
    });
    this.on(scr, '[data-a=buy]', () => {
      if (g.buyCar(spec)) {
        g.audio.ui('cash');
        this.garage(index, from);
      }
    });
    this.on(scr, '[data-a=select]', () => {
      g.selectCar(spec, colorIdx);
      g.garageColor = undefined;
      g.openDetailsNext = true;
      this.garage(index, from);
    });
    this.on(scr, '[data-a=back]', () => {
      g.garageColor = undefined;
      g.closeGarage(from);
    });
    this.on(scr, '[data-a=details]', () => this.carDetails(scr, spec, r));
    if (g.openDetailsNext) { g.openDetailsNext = false; this.carDetails(scr, spec, r); }
  }

  /** Full spec sheet: slides in, numbers count up, bars fill one by one. */
  carDetails(scr, spec, r) {
    const g = this.game;
    const old = scr.querySelector('.spec-sheet');
    if (old) old.remove();
    const d = carFacts(spec, r);
    const dmg = Math.round((g.save.damage && g.save.damage[spec.id]) || 0);
    const rows = [
      ['Engine', d.engine], ['Power', `<b data-n="${d.hp}">0</b> hp`], ['Torque', `<b data-n="${spec.torque}">0</b> Nm`],
      ['0-100 km/h', `<b data-n="${d.zeroTo100}" data-f="1">0</b> s`], ['Top speed', `<b data-n="${r.topSpeedKmh}">0</b> km/h`],
      ['Weight', `<b data-n="${spec.mass}">0</b> kg`], ['Drive', d.drive], ['Gearbox', `${spec.gears.length}-speed`],
      ['Length', `${spec.dims.length.toFixed(2)} m`], ['Width', `${spec.dims.width.toFixed(2)} m`],
      ['Redline', `<b data-n="${spec.redline}">0</b> rpm`], ['Condition', `<b data-n="${100 - dmg}">0</b> %`],
    ];
    const bars = [['Speed', r.speed], ['Acceleration', r.accel], ['Handling', r.handling], ['Braking', r.braking], ['Off-road', spec.offroad || 0.15]];
    const el = document.createElement('div');
    el.className = 'spec-sheet';
    el.innerHTML = `
      <div class="ss-head">
        <div><div class="kicker">${esc(spec.maker)} • ${esc(spec.class)}</div><div class="ss-name">${esc(spec.name)}</div></div>
        <button class="btn small" data-x>&#10005;</button>
      </div>
      <div class="ss-blurb">${esc(spec.blurb)}</div>
      <div class="ss-grid">${rows.map(([k, v], i) => `<div class="ss-row" style="animation-delay:${0.15 + i * 0.04}s"><span>${k}</span><em>${v}</em></div>`).join('')}</div>
      <div class="ss-bars">${bars.map(([k, v], i) => `<div class="ss-bar"><span>${k}</span><div class="t"><i style="--w:${Math.round(v * 100)}%;animation-delay:${0.4 + i * 0.1}s"></i></div></div>`).join('')}</div>`;
    scr.appendChild(el);
    scr.classList.add('specs-open');
    el.querySelector('[data-x]').addEventListener('pointerdown', (e) => { e.stopPropagation(); el.classList.add('out'); scr.classList.remove('specs-open'); setTimeout(() => el.remove(), 250); });
    // Count-up numbers.
    const nums = [...el.querySelectorAll('[data-n]')];
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 900);
      const e = 1 - Math.pow(1 - k, 3);
      for (const n of nums) {
        const v = Number(n.dataset.n) * e;
        n.textContent = n.dataset.f ? v.toFixed(1) : Math.round(v).toLocaleString('en-US');
      }
      if (k < 1 && el.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    g.audio.ui('whoosh');
  }

  // ---------------- settings ----------------
  settings(from) {
    const g = this.game;
    const s = g.save.settings;
    const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="btn ${String(s[key]) === String(v) ? 'sel' : ''}" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
    const scr = this.mount('settings', `
      <div class="panel glass">
        <div class="kicker">Settings</div>
        <h2>Make it yours</h2>
        <div class="set-row"><span>Graphics <small class="kicker">(now: ${QUALITY[g.qualityName].label} · this phone: up to ${QUALITY[g.device.tier].label}, ${g.device.scaleCap}x sharp)</small></span><div class="seg">${[['null', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']].map(([v, l]) => {
          const locked = v !== 'null' && tierLocked(v, g.device.tier);
          return `<button class="btn ${String(s.quality) === String(v) ? 'sel' : ''} ${locked ? 'locked' : ''}" ${locked ? 'disabled title="Too heavy for this phone"' : `data-k="quality" data-v="${v}"`}>${locked ? '🔒 ' : ''}${l}</button>`;
        }).join('')}</div></div>
        <div class="set-row"><span>Frame rate <small class="kicker">(Auto caps at a steady 30 if 60 isn't reachable)</small></span>${seg('fpsCap', [['auto', 'Auto'], ['30', '30'], ['60', '60']])}</div>
        <div class="set-row"><span>Bloom &amp; glow</span>${seg('bloom', [['null', 'Auto'], ['true', 'On'], ['false', 'Off']])}</div>
        <div class="set-row"><span>Steering</span>${seg('steering', [['wheel', 'Wheel'], ['buttons', 'Buttons'], ['tilt', 'Tilt']])}</div>
        <div class="set-row"><span>Wheel rotation <small class="kicker">how far the wheel turns to full lock: <b data-show="wheelRotation">${s.wheelRotation}°</b></small></span><input type="range" min="90" max="900" step="30" value="${s.wheelRotation}" data-r="wheelRotation" data-unit="°"></div>
        <div class="set-row"><span>Steering wheel size <small class="kicker"><b data-show="wheelSize">${Number(s.wheelSize ?? 1).toFixed(2)}x</b></small></span><input type="range" min="0.7" max="1.5" step="0.05" value="${s.wheelSize ?? 1}" data-r="wheelSize" data-unit="x"></div>
        <div class="set-row"><span>Control layout <small class="kicker">move nitro, handbrake, wheel, pedals anywhere</small></span><div class="seg"><button class="btn" data-a="layout">Move buttons</button></div></div>
        <div class="set-row"><span>Online data <small class="kicker">drag race name, races and online ID</small></span><div class="seg"><button class="btn" data-a="deldata">Delete my online data</button></div></div>
        <div class="set-row"><span>Privacy policy</span><div class="seg"><button class="btn" data-a="privacy">Read</button></div></div>
        <div class="set-row"><span>Steering sensitivity <small class="kicker"><b data-show="sensitivity">${Number(s.sensitivity).toFixed(2)}x</b></small></span><input type="range" min="0.5" max="1.5" step="0.05" value="${s.sensitivity}" data-r="sensitivity" data-unit="x"></div>
        <div class="set-row"><span>Music</span><input type="range" min="0" max="1" step="0.05" value="${s.music}" data-r="music"></div>
        <div class="set-row"><span>Sound effects</span><input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-r="sfx"></div>
        <div class="set-row"><span>Speed units</span>${seg('units', [['kmh', 'km/h'], ['mph', 'mph']])}</div>
        <div class="set-row"><span>Time of day</span>${seg('timeFlow', [['true', 'Flowing'], ['false', 'Frozen']])}</div>
        <div class="set-row"><span>Jump to</span><div class="seg"><button class="btn" data-h="7">Dawn</button><button class="btn" data-h="13">Noon</button><button class="btn" data-h="17.6">Golden hour</button><button class="btn" data-h="21.5">Night</button></div></div>
        <div class="set-row"><span>Vibration</span>${seg('vibration', [['true', 'On'], ['false', 'Off']])}</div>
        <div class="set-row"><span>Show FPS</span>${seg('showFps', [['true', 'On'], ['false', 'Off']])}</div>
        <div class="set-row"><span>Progress</span><button class="btn small" data-a="wipe">Reset all progress</button></div>
        <div style="margin-top:14px;display:flex;justify-content:space-between;align-items:center;gap:10px">
          <span class="kicker">Real Car Driving: Solace Bay v${__VERSION__} \u2022 CC0 art: Quaternius, Kenney, Poly Haven \u2022 sound made in code</span>
          <button class="btn primary" data-a="back">Done</button>
        </div>
      </div>`);
    this.on(scr, '[data-k]', (el) => {
      const k = el.dataset.k;
      let v = el.dataset.v;
      if (v === 'null') v = null;
      else if (v === 'true') v = true;
      else if (v === 'false') v = false;
      g.applySetting(k, v);
      this.settings(from);
    });
    for (const r of scr.querySelectorAll('[data-r]')) {
      r.addEventListener('input', () => {
        g.applySetting(r.dataset.r, Number(r.value));
        const label = scr.querySelector(`[data-show="${r.dataset.r}"]`);
        if (label) label.textContent = r.dataset.unit === 'x' ? `${Number(r.value).toFixed(2)}x` : `${r.value}${r.dataset.unit || ''}`;
      });
    }
    this.on(scr, '[data-h]', (el) => {
      g.hour = Number(el.dataset.h);
    });
    this.on(scr, '[data-a=wipe]', (el) => {
      if (el.dataset.confirm) {
        g.wipeProgress();
      } else {
        el.dataset.confirm = '1';
        el.textContent = 'Tap again to confirm';
      }
    });
    this.on(scr, '[data-a=deldata]', async (el) => {
      if (!el.dataset.sure) {
        el.dataset.sure = '1';
        el.textContent = 'Tap again to delete';
        return;
      }
      el.textContent = 'Deleting...';
      try {
        const net = dragNet();
        if (net.deleteMyData) await net.deleteMyData();
        resetNet();
        el.textContent = 'Deleted';
      } catch (e) {
        el.textContent = 'Failed - check internet';
        delete el.dataset.sure;
      }
    });
    this.on(scr, '[data-a=privacy]', () => {
      const ov = document.createElement('div');
      ov.className = 'privacy-ov';
      ov.innerHTML = '<iframe src="privacy.html"></iframe><button class="btn primary">Close</button>';
      ov.querySelector('button').addEventListener('click', () => ov.remove());
      document.body.appendChild(ov);
    });
    this.on(scr, '[data-a=layout]', () => {
      this.close();
      g.editControls(() => this.settings(from));
    });
    this.on(scr, '[data-a=back]', () => (from === 'title' ? this.title() : this.pause()));
  }

  // ---------------- results ----------------
  result(r) {
    const g = this.game;
    const medal = r.medal ? `<div class="medal ${r.medal}">${r.medal} medal</div>` : '';
    const extra = [];
    if (r.tip !== undefined) extra.push(`Tip $${r.tip} • Comfort ${r.comfort}%`);
    if (r.bonus !== undefined) extra.push(`Time bonus $${r.bonus} • Cargo ${r.cargo}%`);
    const scr = this.mount('result', `
      <div class="result glass">
        <div class="kicker">${JOB_TYPES[r.job.kind].label}</div>
        <div class="big">${r.success ? 'Job complete' : 'Job failed'}</div>
        ${medal}
        <div class="kicker" style="margin-top:6px">${esc(r.text)}</div>
        ${r.success ? `<div class="pay">+$${r.pay.toLocaleString('en-US')}</div>` : ''}
        <div class="kicker">${extra.join('<br>')}</div>
        <div style="margin-top:16px;display:flex;gap:10px;justify-content:center">
          <button class="btn primary" data-a="ok">Keep driving</button>
          <button class="btn" data-a="jobs">More jobs</button>
        </div>
      </div>`, 'clear');
    this.on(scr, '[data-a=ok]', () => g.resume());
    this.on(scr, '[data-a=jobs]', () => {
      g.pause(false);
      this.jobs();
    });
  }

  postcard(pc, reward) {
    const g = this.game;
    const scr = this.mount('postcard', `
      <div class="postcard glass">
        <div class="pc-top"><h3>${esc(pc.name)}</h3></div>
        <div class="pc-body">
          <div class="kicker">Postcard ${g.discovery.count} of ${POSTCARDS.length} discovered</div>
          <p>${esc(pc.text)}</p>
          <b>+$${reward}</b>
          <div style="text-align:right;margin-top:8px"><button class="btn small primary" data-a="ok">Lovely</button></div>
        </div>
      </div>`, 'clear');
    this.on(scr, '[data-a=ok]', () => g.resume());
  }
}

/** Derived showroom numbers for a spec (pure). */
export function carFacts(spec, r) {
  const kw = (spec.torque * spec.peakRpm) / 9549;
  const hp = Math.round(kw * 1.341);
  const drive = { AWD: 'All-wheel drive', RWD: 'Rear-wheel drive', FWD: 'Front-wheel drive' }[spec.drive] || spec.drive;
  const traction = spec.drive === 'AWD' ? 0.9 : spec.drive === 'RWD' ? 0.62 : 0.55;
  const v = 27.78;
  const tPower = (spec.mass * v * v) / (2 * kw * 1000) * 1.6;
  const tGrip = v / (spec.grip * 9.81 * traction);
  const zeroTo100 = Math.round((Math.max(tPower, tGrip) + 0.4) * 10) / 10;
  const engine = spec.electric ? 'Dual electric motors' : `${spec.sound.cyl}-cylinder${spec.sound.hyper ? ' hybrid' : ''}`;
  void r;
  return { hp, drive, zeroTo100, engine };
}
