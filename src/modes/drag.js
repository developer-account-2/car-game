// DRAG RACE: a quarter mile (402 m), two lanes split by a concrete wall,
// a start tree (three ambers, then green). Launch on green: early throttle is
// a red light and loses the race. Timed: reaction, 60 ft, 1/8 mile, ET and
// trap speed. The opponent comes from the DragNet (a BOT offline, a real
// player once the server is connected).
import * as THREE from 'three';
import { TrackMode } from './mode.js';
import { SURF } from '../world/ground.js';
import { respond } from '../world/collision.js';
import { trackMaterials } from './track.js';
import { buildTrafficGeometry } from '../vehicle/model.js';
import { CARS } from '../vehicle/specs.js';
import { BotRun, BOTS, dragNet } from '../net/dragNet.js';

export const STRIP = { quarter: 402.3, eighth: 201.2, sixty: 18.3, length: 1300, lane: 3.2, half: 7, stage: 2.4 };
const REWARD = { 'bot-rookie': 300, 'bot-street': 500, 'bot-tuner': 800, 'bot-legend': 1300 };

/** Pure timing slip for one run (unit-tested). */
export class DragSlip {
  constructor() {
    this.reset();
  }

  reset() {
    this.rt = null;
    this.jump = false;
    this.sixty = null;
    this.eighth = null;
    this.et = null;
    this.trap = null;
    this.prevD = 0;
    this.prevT = 0;
  }

  /** @param t seconds since green (negative before), d metres, v m/s, thr throttle 0..1 */
  update(t, d, v, thr) {
    if (t < 0) {
      if (thr > 0.5) this.jump = true;
      return;
    }
    if (this.rt === null && thr > 0.3) this.rt = t;
    const cross = (mark) => {
      if (this.prevD < mark && d >= mark) {
        const f = (mark - this.prevD) / Math.max(1e-6, d - this.prevD);
        return this.prevT + (t - this.prevT) * f;
      }
      return null;
    };
    this.sixty ??= cross(STRIP.sixty);
    this.eighth ??= cross(STRIP.eighth);
    if (this.et === null) {
      const et = cross(STRIP.quarter);
      if (et !== null) {
        this.et = et;
        this.trap = v * 3.6;
      }
    }
    this.prevD = d;
    this.prevT = t;
  }
}

export class DragMode extends TrackMode {
  constructor(game, opts = {}) {
    super(game, opts);
    this.id = 'drag';
    this.net = opts.net || dragNet();
    this.match = opts.match || null;
    this.opp = (this.match && this.match.opponent) || opts.opponent || BOTS[1];
    this.slip = new DragSlip();
    this.tmp = {};
  }

  heightAt() {
    return 0;
  }

  typeAt(x, z) {
    return Math.abs(x) < STRIP.half + 1 && z < 40 && z > -STRIP.length ? SURF.asphalt : SURF.grass;
  }

  roughness() {
    return 0.05;
  }

  /** Lane walls: the player stays in the left lane. */
  collide(ph) {
    const lo = -STRIP.half + 0.4 + ph.halfW;
    const hi = -0.35 - ph.halfW;
    let impact = 0;
    if (ph.x < lo) {
      const o = lo - ph.x;
      ph.x += o;
      impact = respond(ph, 1, 0, ph.x - ph.halfW, ph.z, 0.1, 0.2);
    } else if (ph.x > hi) {
      const o = ph.x - hi;
      ph.x -= o;
      impact = respond(ph, -1, 0, ph.x + ph.halfW, ph.z, 0.1, 0.2);
    }
    const end = -STRIP.length + 6 + ph.halfL;
    if (ph.z < end) {
      ph.z = end;
      impact = Math.max(impact, respond(ph, 0, 1, ph.x, ph.z - ph.halfL, 0.1, 0.4));
    }
    if (ph.z > 30) {
      ph.z = 30;
      respond(ph, 0, -1, ph.x, ph.z + ph.halfL, 0.05, 0.4);
    }
    return impact;
  }

  async build() {
    const g = this.group;
    const mats = await trackMaterials(this.game && this.game.assets);
    const L = STRIP.length;
    const plane = (w, d, x, z, mat, y) => {
      const geo = new THREE.PlaneGeometry(w, d);
      geo.rotateX(-Math.PI / 2);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.receiveShadow = true;
      g.add(m);
      return m;
    };
    plane(900, L + 600, 0, -L / 2, mats.grass, -0.02);
    plane(STRIP.half * 2 + 2, L + 60, 0, -L / 2 + 30, mats.asphalt, 0.01);
    // Rubbered launch pads: darker strips in each lane for the first 60 m.
    const rubber = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.75, transparent: true, opacity: 0.55, depthWrite: false });
    for (const x of [-STRIP.lane, STRIP.lane]) plane(2.4, 80, x, -30, rubber, 0.02);
    // Markings: lane lines, start line, 60 ft / 1/8 / finish lines.
    const white = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
    const stripe = (z, color = white, w = 0.5) => plane(STRIP.half * 2 - 1, w, 0, z, color, 0.03);
    stripe(0);
    stripe(-STRIP.eighth, white, 0.3);
    const fin = new THREE.MeshBasicMaterial({ color: 0xffffff });
    stripe(-STRIP.quarter, fin, 1.2);
    for (const x of [-STRIP.half + 0.3, STRIP.half - 0.3]) plane(0.18, L, x, -L / 2, white, 0.03);
    // Concrete walls: centre divider and the outer walls.
    const concrete = mats.concrete;
    const wall = (x, h, w) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, L), concrete);
      m.position.set(x, h / 2, -L / 2 + 10);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    };
    wall(0, 0.9, 0.5);
    wall(-STRIP.half - 0.4, 1.1, 0.6);
    wall(STRIP.half + 0.4, 1.1, 0.6);
    // Distance boards and the finish gantry with the time displays.
    this.boards = [];
    for (const [z, label] of [[-STRIP.eighth, '1/8 MILE'], [-STRIP.quarter, 'FINISH']]) {
      const b = banner(label, STRIP.half * 2 + 3, z === -STRIP.quarter ? '#ffb454' : '#59b8ff');
      b.position.set(0, 0, z);
      g.add(b);
    }
    // Grandstands along the first 300 m.
    const stand = new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.8 });
    const crowd = new THREE.MeshStandardMaterial({ color: 0x5a6a80, roughness: 0.9 });
    for (let z = -20; z > -300; z -= 46) {
      for (const sx of [-1, 1]) {
        const s = new THREE.Group();
        for (let r = 0; r < 5; r++) {
          const step = new THREE.Mesh(new THREE.BoxGeometry(5, 0.6, 42), r % 2 ? crowd : stand);
          step.position.set(sx * (r * 2.2), 0.6 + r * 0.9, 0);
          s.add(step);
        }
        s.position.set(sx * (STRIP.half + 9), 0, z);
        g.add(s);
      }
    }
    // Light poles.
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x3a3d42 });
    for (let z = 0; z > -L; z -= 120) {
      for (const sx of [-1, 1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 14, 6), poleMat);
        p.position.set(sx * (STRIP.half + 3), 7, z);
        g.add(p);
      }
    }
    this.buildTree(g);
    // Opponent car (traffic-style model, tinted).
    const spec = CARS.find((c) => c.name === this.opp.car) || CARS[3] || CARS[0];
    const geo = buildTrafficGeometry(spec.body, spec.dims, true).geometry;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.38 });
    if (this.game && this.game.envMapper && this.game.envMapper.envMap) mat.envMap = this.game.envMapper.envMap;
    this.oppMesh = new THREE.InstancedMesh(geo, mat, 1);
    this.oppMesh.setColorAt(0, new THREE.Color(this.opp.bot ? 0xd8262f : 0x2f7bff));
    this.oppMesh.castShadow = true;
    this.oppMesh.frustumCulled = false;
    this.oppHalfL = spec.dims.length / 2;
    g.add(this.oppMesh);
    this.spawn = { x: -STRIP.lane, z: STRIP.stage, yaw: 0 };
  }

  buildTree(g) {
    const tree = new THREE.Group();
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.4, 0.35), new THREE.MeshStandardMaterial({ color: 0x1d1f23 }));
    post.position.y = 1.7;
    tree.add(post);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.3), new THREE.MeshStandardMaterial({ color: 0x15161a }));
    head.position.y = 3.9;
    tree.add(head);
    this.bulbs = { amber: [], green: [], red: [] };
    const bulb = (kind, x, y, color) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.2, 14), new THREE.MeshBasicMaterial({ color: 0x222222 }));
      m.position.set(x, y, 0.16);
      m.userData.on = color;
      tree.add(m);
      this.bulbs[kind].push(m);
    };
    for (const x of [-0.4, 0.4]) {
      for (let i = 0; i < 3; i++) bulb('amber', x, 4.8 - i * 0.5, 0xffb020);
      bulb('green', x, 3.3, 0x30ff50);
      bulb('red', x, 2.8, 0xff2020);
    }
    tree.position.set(0, 0, -9);
    g.add(tree);
  }

  lightTree(ambers, green, red) {
    const set = (list, on) => list.forEach((m) => m.material.color.setHex(on ? m.userData.on : 0x222222));
    this.bulbs.amber.forEach((m, i) => set([m], ambers > i % 3));
    set(this.bulbs.green, green);
    set(this.bulbs.red, red);
  }

  start() {
    this.slip.reset();
    this.phase = 'stage';
    this.t = -STRIP.stage - 1.5; // seconds to green (negative)
    this.finished = false;
    this.cash = 0;
    this.oppSample = { t: 0, d: 0, v: 0 };
    this.oppEt = null;
    this.oppTrap = null;
    this.overT = 0;
    this.bot = this.opp.bot ? new BotRun(this.opp) : null;
    this.lastBeep = 99;
    this.sentFinal = false;
    this.lightTree(0, false, false);
    // Online: both phones go green at the server's start time.
    if (!this.bot && this.match && this.match.startAt) {
      this.t = Math.min(-1.6, (Date.now() - this.match.startAt) / 1000);
      if (this.net.setStatus) this.net.setStatus('racing');
    }
    if (!this.bot && this.match) {
      this.net.onProgress(this.match.matchId, (s) => {
        this.oppSample = s;
      });
    }
    this.placeOpp(0);
    return this.spawn;
  }

  /** Before green the car is held; the throttle still counts as a jump start. */
  holdInput() {
    return this.t < 0;
  }

  placeOpp(d) {
    const m4 = new THREE.Matrix4();
    m4.makeTranslation(STRIP.lane, 0, STRIP.stage - d);
    this.oppMesh.setMatrixAt(0, m4);
    this.oppMesh.instanceMatrix.needsUpdate = true;
  }

  update(dt, ctx) {
    const p = ctx.p;
    this.t += dt;
    const t = this.t;
    const thr = ctx.input ? ctx.input.throttle : 0;
    // Tree: ambers 1.5 s, 1.0 s, 0.5 s before green.
    if (t < 0) {
      const ambers = t > -0.5 ? 3 : t > -1 ? 2 : t > -1.5 ? 1 : 0;
      if (ambers !== this.lastBeep && ambers > 0) {
        this.lastBeep = ambers;
        ctx.events.push({ type: 'beep' });
      }
      this.lightTree(ambers, false, this.slip.jump);
    } else if (this.phase === 'stage') {
      this.phase = 'run';
      this.lightTree(0, !this.slip.jump, this.slip.jump);
      ctx.events.push({ type: this.slip.jump ? 'toast' : 'go', text: 'RED LIGHT - jump start', tone: 'bad' });
    }
    const d = STRIP.stage - p.z;
    this.slip.update(t, d, p.speed, thr);
    if (t >= 0 && this.match && !this.bot && !this.sentFinal) {
      this.net.sendProgress(this.match.matchId, { t, d, v: p.speed });
      if (d > STRIP.quarter + 20) this.sentFinal = true;
    }
    // Opponent.
    if (this.bot) this.oppSample = this.bot.at(Math.max(0, t));
    const od = this.oppSample.d;
    if (this.oppEt === null && od >= STRIP.quarter) {
      this.oppEt = this.bot ? findEt(this.bot) : this.oppSample.t - (this.oppSample.d - STRIP.quarter) / Math.max(1, this.oppSample.v);
      this.oppTrap = this.oppSample.v * 3.6;
    }
    this.placeOpp(Math.min(od, STRIP.length - 40));
    // Done: both crossed (or the player has and 6 s have passed).
    if (this.phase === 'run' && this.slip.et !== null && (this.oppEt !== null || t - this.slip.et > 6)) {
      this.phase = 'over';
      this.decide(ctx);
    }
    if (this.phase === 'over' && !this.finished) {
      this.overT += dt;
      if (p.forwardSpeed < 6 || this.overT > 6) this.finished = true;
    }
  }

  decide(ctx) {
    const s = this.slip;
    const mine = s.jump ? Infinity : s.et + 0; // ET from green: reaction is included
    const theirs = this.oppEt ?? Infinity;
    this.won = !s.jump && mine < theirs;
    this.cash = this.won ? REWARD[this.opp.id] || 600 : 80;
    if (this.match && !this.bot) this.net.finish(this.match.matchId, { et: s.et, trap: s.trap, rt: s.rt, jump: s.jump });
    ctx.events.push({ type: 'toast', text: this.won ? `YOU WIN  ${s.et.toFixed(3)} s` : s.jump ? 'RED LIGHT - you lose' : `${this.opp.name} WINS`, tone: this.won ? 'gold' : 'bad' });
  }

  panel() {
    if (this.t < 0) return `<b class="mp-big">${this.slip.jump ? 'RED' : 'STAGED'}</b><span>vs ${esc(this.opp.name)}${this.opp.bot ? ' (BOT)' : ''} - launch on green</span>`;
    const s = this.slip;
    const me = Math.max(0, STRIP.stage - this.game.player.physics.z);
    const gap = me - this.oppSample.d;
    return `<div class="mp-row"><span>Time</span><b>${(s.et ?? this.t).toFixed(3)} s</b></div>
      <div class="mp-row"><span>Reaction</span><b>${s.jump ? 'RED' : s.rt !== null ? s.rt.toFixed(3) : '...'}</b></div>
      <div class="mp-row"><span>${gap >= 0 ? 'Ahead' : 'Behind'}</span><b>${Math.abs(gap).toFixed(1)} m</b></div>
      <div class="mp-row"><span>To finish</span><b>${Math.max(0, Math.round(STRIP.quarter - me))} m</b></div>`;
  }

  result() {
    const s = this.slip;
    const f = (v, u = ' s') => (v === null || v === undefined ? '—' : v.toFixed(3) + u);
    return {
      title: `Drag Race vs ${this.opp.name}${this.opp.bot ? ' (BOT)' : ''}`,
      rows: [
        ['Result', this.won ? 'WIN' : s.jump ? 'Red light' : 'Loss'],
        ['Reaction', s.jump ? 'Jump start' : f(s.rt)],
        ['60 ft', f(s.sixty)],
        ['1/8 mile', f(s.eighth)],
        ['1/4 mile ET', f(s.et)],
        ['Trap speed', s.trap ? `${Math.round(s.trap)} km/h` : '—'],
        [`${this.opp.name} ET`, f(this.oppEt)],
      ],
      cash: this.cash,
      retry: this.bot ? 'track' : 'lobby',
      record: { key: 'drag', time: s.jump ? null : s.et },
    };
  }

  dispose() {
    if (this.match && this.net) this.net.leave();
    super.dispose();
  }
}

function findEt(bot) {
  let lo = 0;
  let hi = 60;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (bot.at(m).d >= STRIP.quarter) hi = m;
    else lo = m;
  }
  return hi;
}

function banner(text, width, color) {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#111317';
  x.fillRect(0, 0, 512, 64);
  x.fillStyle = color;
  x.fillRect(0, 56, 512, 8);
  x.font = 'bold 40px sans-serif';
  x.textAlign = 'center';
  x.fillStyle = color;
  x.fillText(text, 256, 44);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const b = new THREE.Mesh(new THREE.PlaneGeometry(width, width / 8), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
  b.position.y = 6.5;
  g.add(b);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x24262b });
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.4, 7, 0.4), postMat);
    p.position.set(sx * (width / 2), 3.5, 0);
    g.add(p);
  }
  return g;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}
