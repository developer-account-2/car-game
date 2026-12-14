// MOUNTAINS: a point-to-point gravel climb on a coastal cliff road. The road
// starts low above the sea, hugs the cliff edge north and then switches
// inland to the summit. Timber guard rails line the drop side; leave the road
// (or go over the edge) and you are put back at the last checkpoint.
import * as THREE from 'three';
import { TrackMode, fmtTime } from './mode.js';
import { CollisionWorld, respond } from '../world/collision.js';
import { SURF } from '../world/ground.js';
import { createWaterMaterial } from '../world/environment.js';
import { TrackPath, ribbonGeometry, terrainTiles, trackMaterials, gateMesh, fbm, noise2 } from './track.js';

export const MOUNTAIN = {
  half: 4.6, // gravel road half-width (narrow, like a real cliff road)
  blend: 10,
  rail: 5.6, // guard rail offset on the drop side
  checkpoints: 6,
  outOfBounds: 26,
  sea: 0,
};

export const MOUNTAIN_POINTS = [
  [80, 60], [76, -100], [98, -250], [70, -410], [96, -570], [132, -715], [100, -870], [82, -1030],
  [116, -1190], [92, -1350], [122, -1500], [190, -1610], [280, -1640], [350, -1590], [420, -1640],
  [440, -1760], [400, -1880], [440, -2000], [520, -2060],
].map(([x, z]) => ({ x, z }));

/** Coastal mountain: sea for x < 0, a cliff that grows taller to the north
 *  and a range rising inland (metres). */
export function terrain(x, z) {
  const north = Math.min(1, Math.max(0, -z / 1900));
  const cliff = 34 + 150 * north * north * (3 - 2 * north);
  const n = 10 * fbm(x / 140 + 3, z / 140 - 7, 3) + 3 * fbm(x / 30, z / 30, 5);
  if (x < 0) return Math.max(-18, -4 + x * 0.35) + n * 0.25;
  const rise = cliff * (1 - Math.exp(-x / 38));
  const range = 260 * Math.max(0, 1 - Math.exp(-(x - 140) / 420)) * (0.6 + 0.4 * north);
  return rise + range + n * Math.min(1, x / 30) - 4 * Math.exp(-x / 6);
}

/** Medal times for the climb (s): gold at ~68 km/h average. */
export function mountainMedals(length) {
  const gold = Math.round(length / 19);
  return { gold, silver: Math.round(gold * 1.15), bronze: Math.round(gold * 1.35) };
}

export class MountainMode extends TrackMode {
  constructor(game, opts) {
    super(game, opts);
    this.id = 'mountain';
    this.path = new TrackPath(MOUNTAIN_POINTS, { closed: false, step: 2 });
    const L = this.path.length;
    this.cps = Array.from({ length: MOUNTAIN.checkpoints }, (_, i) => ((i + 1) * L) / (MOUNTAIN.checkpoints + 1));
    this.finishS = L - 40;
    this.medals = mountainMedals(this.finishS);
    this.tmpP = {};
    this.prepareRoad();
    this.phase = 'countdown';
    this.world.ground.suspension = { k: 36, c: 4.8, heave: 46, heaveC: 5.2 };
  }

  /** Road height per sample (smoothed terrain) and which side drops away. */
  prepareRoad() {
    const P = this.path;
    const n = P.n;
    let y = new Float32Array(n);
    for (let i = 0; i < n; i++) y[i] = terrain(P.x[i], P.z[i]);
    const smooth = (src, w) => {
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let sum = 0;
        let c = 0;
        for (let k = -w; k <= w; k++) {
          const j = i + k;
          if (j < 0 || j >= n) continue;
          sum += src[j];
          c++;
        }
        out[i] = sum / c;
      }
      return out;
    };
    y = smooth(smooth(y, 16), 12);
    this.roadY = y;
    // Drop side per sample: -1 left, +1 right, 0 none (cutting both sides).
    this.drop = new Int8Array(n);
    for (let i = 0; i < n; i++) {
      const rx = -P.tz[i];
      const rz = P.tx[i];
      const o = MOUNTAIN.half + 9;
      const l = terrain(P.x[i] - rx * o, P.z[i] - rz * o);
      const r = terrain(P.x[i] + rx * o, P.z[i] + rz * o);
      const lo = Math.min(l, r);
      this.drop[i] = y[i] - lo > 3 ? (l < r ? -1 : 1) : 0;
    }
  }

  roadHeight(n) {
    const P = this.path;
    const i = Math.min(n.i, P.n - 1);
    const j = Math.min(i + 1, P.n - 1);
    const f = Math.max(0, Math.min(1, n.s / P.step - i));
    return this.roadY[i] + (this.roadY[j] - this.roadY[i]) * (Number.isFinite(f) ? f : 0);
  }

  baseHeight(x, z) {
    const n = this.path.nearest(x, z, MOUNTAIN.half + MOUNTAIN.blend + 8);
    if (n.d === Infinity) return terrain(x, z);
    const road = this.roadHeight(n);
    if (n.d <= MOUNTAIN.half + 1.2) return road;
    const t = Math.min(1, (n.d - MOUNTAIN.half - 1.2) / MOUNTAIN.blend);
    const sm = t * t * (3 - 2 * t);
    // A shoulder on the drop side stays near road level a little longer, then
    // the slope falls away (a cliff edge rather than a gentle verge).
    return road + (terrain(x, z) - road) * sm;
  }

  heightAt(x, z) {
    return this.baseHeight(x, z);
  }

  typeAt(x, z) {
    const n = this.path.nearest(x, z, 20);
    return n.d <= MOUNTAIN.half + 0.6 ? SURF.dirt : SURF.grass;
  }

  roughness(x, z) {
    const n = this.path.nearest(x, z, 20);
    return n.d <= MOUNTAIN.half + 0.6 ? 0.5 : 0.9;
  }

  /** Guard rails on the drop side; the start and the summit are closed off. */
  collide(ph) {
    const P = this.path;
    const n = P.nearest(ph.x, ph.z, 24);
    if (n.d === Infinity) return 0;
    let impact = 0;
    const side = this.drop[Math.min(n.i, P.n - 1)];
    const limit = MOUNTAIN.rail - 0.25 - ph.halfW;
    if (side !== 0 && n.lat * side > limit && n.lat * side < limit + 3) {
      const p = P.at(n.s, this.tmpP);
      const rx = -p.tz * side;
      const rz = p.tx * side;
      const over = n.lat * side - limit;
      ph.x -= rx * over;
      ph.z -= rz * over;
      impact = respond(ph, -rx, -rz, ph.x + rx * ph.halfW, ph.z + rz * ph.halfW, 0.12, 0.3);
    }
    const ends = [[6 + ph.halfL, 1], [P.length - 6 - ph.halfL, -1]];
    for (const [lim, dir] of ends) {
      const over = dir > 0 ? lim - n.s : n.s - lim;
      if (over <= 0) continue;
      const p = P.at(n.s, this.tmpP);
      ph.x += p.tx * over * dir;
      ph.z += p.tz * over * dir;
      respond(ph, p.tx * dir, p.tz * dir, ph.x - p.tx * ph.halfL * dir, ph.z - p.tz * ph.halfL * dir, 0.05, 0.4);
    }
    return impact;
  }

  async build() {
    const g = this.group;
    const P = this.path;
    const mats = await trackMaterials(this.game && this.game.assets);
    let x0 = Infinity; let x1 = -Infinity; let z0 = Infinity; let z1 = -Infinity;
    for (let i = 0; i < P.n; i++) {
      x0 = Math.min(x0, P.x[i]); x1 = Math.max(x1, P.x[i]);
      z0 = Math.min(z0, P.z[i]); z1 = Math.max(z1, P.z[i]);
    }
    const B = { x0: -260, x1: Math.ceil((x1 + 520) / 10) * 10, z0: Math.floor((z0 - 360) / 10) * 10, z1: Math.ceil((z1 + 260) / 10) * 10 };
    this.bounds = B;
    // Sea.
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 1, 1), createWaterMaterial(0x0b3550, 0x2a8a96));
    sea.rotation.x = -Math.PI / 2;
    sea.position.set(-1500, MOUNTAIN.sea, (z0 + z1) / 2);
    g.add(sea);
    // Terrain: dry grass on the gentle ground, bare rock on steep faces.
    const terr = mats.grass.clone();
    terr.vertexColors = true;
    const RIB = MOUNTAIN.half + 3;
    const h = (x, z) => this.baseHeight(x, z) - (P.nearest(x, z, RIB + 8).d < RIB + 5 ? 1.0 : 0.05);
    const color = (x, z) => {
      const e = 3;
      const sx = (terrain(x + e, z) - terrain(x - e, z)) / (2 * e);
      const sz = (terrain(x, z + e) - terrain(x, z - e)) / (2 * e);
      const steep = Math.min(1, Math.max(0, (Math.hypot(sx, sz) - 0.55) / 0.6));
      const y = terrain(x, z);
      const sand = y < 3 ? 1 - Math.max(0, y) / 3 : 0;
      const dry = 0.5 + 0.5 * noise2(x / 60, z / 60, 3);
      const gr = [0.95 + 0.2 * dry, 0.92 + 0.05 * dry, 0.62 + 0.1 * dry];
      const rock = [0.78, 0.7, 0.62];
      const sd = [1.25, 1.1, 0.85];
      const c = gr.map((v, k) => v + (rock[k] - v) * steep);
      return c.map((v, k) => v + (sd[k] - v) * sand);
    };
    g.add(terrainTiles({ ...B, cell: 7, tile: 168, material: terr, heightFn: h, colorFn: color }));
    // Gravel road with worn tyre tracks (vertex colour).
    const road = new THREE.Mesh(ribbonGeometry(P, { lat0: -RIB, lat1: RIB, cols: 12, yOff: 0.04, heightFn: (x, z) => this.baseHeight(x, z),
      color: (i, lat) => {
        const a = Math.abs(lat);
        const rut = Math.abs(a - 1.7) < 0.55 ? 0.86 : 1;
        const edge = a > MOUNTAIN.half ? 1.12 : 1;
        return [rut * edge, rut * edge * 0.97, rut * edge * 0.92];
      } }), mats.dirt.clone());
    road.material.vertexColors = true;
    road.receiveShadow = true;
    g.add(road);
    this.buildRails(g);
    // Gates.
    g.add(lift(gateMesh(P, 26, MOUNTAIN.half * 2 + 3, { label: 'START', checker: true }), this, P, 26));
    g.add(lift(gateMesh(P, this.finishS, MOUNTAIN.half * 2 + 3, { label: 'SUMMIT', checker: true }), this, P, this.finishS));
    this.cps.forEach((s, i) => g.add(lift(gateMesh(P, s, MOUNTAIN.half * 2 + 3, { color: 0xffb454, label: `CHECKPOINT ${i + 1}` }), this, P, s)));
    this.buildNature(g, B);
    // Far ranges behind the playable terrain.
    const far = new THREE.MeshStandardMaterial({ color: 0x6d7a86, roughness: 1, flatShading: true });
    const rng = mulberry(9);
    for (let k = 0; k < 14; k++) {
      const r = 260 + rng() * 260;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(r, r * (0.7 + rng() * 0.5), 7), far);
      cone.position.set(B.x1 + 150 + rng() * 500, r * 0.25 + 120, B.z0 + (k / 13) * (B.z1 - B.z0) + rng() * 80);
      cone.rotation.y = rng() * 3;
      g.add(cone);
    }
    // Nitro canisters.
    for (const f of [0.18, 0.46, 0.74]) {
      const p = P.at(f * P.length);
      this.pickups.add(p.x, p.z, this.baseHeight(p.x, p.z));
    }
    const sp = P.at(14);
    this.spawn = { x: sp.x, z: sp.z, yaw: sp.yaw };
  }

  /** Timber posts with a double beam on every drop-side stretch. */
  buildRails(g) {
    const P = this.path;
    const posts = [];
    const beams = [];
    const every = 3; // samples (6 m)
    for (let i = 4; i < P.n - 4; i += every) {
      const side = this.drop[i];
      if (!side) continue;
      const rx = -P.tz[i] * side;
      const rz = P.tx[i] * side;
      const x = P.x[i] + rx * MOUNTAIN.rail;
      const z = P.z[i] + rz * MOUNTAIN.rail;
      const y = this.baseHeight(x, z);
      posts.push({ x, y, z });
      const j = i + every;
      if (j < P.n && this.drop[j] === side) {
        const x2 = P.x[j] + -P.tz[j] * side * MOUNTAIN.rail;
        const z2 = P.z[j] + P.tx[j] * side * MOUNTAIN.rail;
        beams.push({ x, y, z, x2, y2: this.baseHeight(x2, z2), z2 });
      }
    }
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4f37, roughness: 0.92 });
    const postGeo = new THREE.BoxGeometry(0.22, 1.1, 0.22);
    postGeo.translate(0, 0.45, 0);
    g.add(instanced(postGeo, wood, posts, (p, m4) => m4.compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1))));
    const beamGeo = new THREE.BoxGeometry(0.1, 0.2, 1);
    const reflect = new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.6 });
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    const place = (yy) => (b, m4) => {
      const d = new THREE.Vector3(b.x2 - b.x, b.y2 - b.y, b.z2 - b.z);
      const len = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m4.compose(new THREE.Vector3((b.x + b.x2) / 2, (b.y + b.y2) / 2 + yy, (b.z + b.z2) / 2), q, new THREE.Vector3(1, 1, len));
    };
    g.add(instanced(beamGeo, wood, beams, place(0.78)));
    g.add(instanced(beamGeo, reflect, beams, place(0.42)));
  }

  buildNature(g, B) {
    const P = this.path;
    const rng = mulberry(41);
    const rocks = [];
    const trees = [];
    const bushes = [];
    for (let k = 0; k < 2600; k++) {
      const x = 4 + rng() * (B.x1 - 4);
      const z = B.z0 + rng() * (B.z1 - B.z0);
      const n = P.nearest(x, z, 40);
      if (n.d < MOUNTAIN.half + 7) continue;
      const y = terrain(x, z);
      if (y < 4) continue;
      const v = noise2(x / 70, z / 70, 4);
      if (v > 0.58 && x > 60) trees.push({ x, z, s: 0.7 + rng() * 0.8 });
      else if (v > 0.38) bushes.push({ x, z, s: 0.5 + rng() * 0.9 });
      else if (rng() < 0.35) rocks.push({ x, z, s: 0.5 + rng() * 2.2 });
    }
    // Boulders along the cut on the uphill side.
    for (let i = 10; i < P.n - 10; i += 7) {
      if (rng() < 0.5) continue;
      const side = this.drop[i] ? -this.drop[i] : rng() < 0.5 ? -1 : 1;
      const lat = MOUNTAIN.half + 2.2 + rng() * 3;
      rocks.push({ x: P.x[i] + -P.tz[i] * side * lat, z: P.z[i] + P.tx[i] * side * lat, s: 0.4 + rng() * 0.8 });
    }
    const hb = (x, z) => this.baseHeight(x, z);
    g.add(instanced(new THREE.DodecahedronGeometry(1.1, 0), new THREE.MeshStandardMaterial({ color: 0x8c8276, roughness: 0.95, flatShading: true }), rocks, (r, m4) => {
      m4.compose(new THREE.Vector3(r.x, hb(r.x, r.z) + 0.25 * r.s, r.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(r.s, r.x, r.z)), new THREE.Vector3(r.s * 1.3, r.s * 0.75, r.s));
    }));
    g.add(instanced(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x5f6b34, roughness: 0.95, flatShading: true }), bushes, (b, m4) => {
      m4.compose(new THREE.Vector3(b.x, hb(b.x, b.z) + 0.3 * b.s, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, b.x, 0)), new THREE.Vector3(b.s * 1.4, b.s * 0.8, b.s * 1.2));
    }));
    const pine = new THREE.ConeGeometry(2.2, 7, 7);
    pine.translate(0, 5.6, 0);
    const trunk = new THREE.CylinderGeometry(0.26, 0.34, 2.4, 6);
    trunk.translate(0, 1.2, 0);
    const placeTree = (t, m4) => m4.compose(new THREE.Vector3(t.x, hb(t.x, t.z) - 0.1, t.z), new THREE.Quaternion(), new THREE.Vector3(t.s, t.s, t.s));
    g.add(instanced(pine, new THREE.MeshStandardMaterial({ color: 0x3a5a34, roughness: 0.9, flatShading: true }), trees, placeTree));
    g.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: 0x5a4030, roughness: 0.9 }), trees, placeTree));
    const circles = [];
    for (const r of rocks) if (P.nearest(r.x, r.z, 24).d < 24) circles.push({ x: r.x, z: r.z, r: 1.0 * r.s });
    for (const t of trees) if (P.nearest(t.x, t.z, 24).d < 24) circles.push({ x: t.x, z: t.z, r: 0.45 * t.s });
    this.collision = new CollisionWorld([], circles);
  }

  start() {
    this.phase = 'countdown';
    this.count = 3.5;
    this.lastBeep = 4;
    this.raceTime = 0;
    this.finished = false;
    this.cash = 0;
    this.offTime = 0;
    this.next = 0;
    this.splits = [];
    this.lastS = null;
    this.lastCp = { ...this.spawn };
    return this.spawn;
  }

  holdInput() {
    return this.phase === 'countdown';
  }

  update(dt, ctx) {
    const p = ctx.p;
    if (this.phase === 'countdown') {
      this.count -= dt;
      const c = Math.ceil(this.count);
      if (c < this.lastBeep && c > 0) {
        this.lastBeep = c;
        ctx.events.push({ type: 'beep' });
      }
      if (this.count <= 0) {
        this.phase = 'run';
        ctx.events.push({ type: 'go' });
      }
      return;
    }
    if (this.phase !== 'run') return;
    this.raceTime += dt;
    const n = this.path.nearest(p.x, p.z, 60);
    const onRoad = n.d < MOUNTAIN.half + 8;
    const prev = this.lastS;
    this.lastS = onRoad ? n.s : null;
    const crossed = (c) => prev !== null && onRoad && prev < c && n.s >= c && n.s - prev < 40;
    if (this.next < this.cps.length && crossed(this.cps[this.next])) {
      const s = this.cps[this.next];
      this.next++;
      this.splits.push(this.raceTime);
      const cp = this.path.at(s);
      this.lastCp = { x: cp.x, z: cp.z, yaw: cp.yaw };
      ctx.events.push({ type: 'checkpoint', text: `CHECKPOINT ${this.next}/${this.cps.length}  ${fmtTime(this.raceTime)}` });
    } else if (this.next >= this.cps.length && crossed(this.finishS)) {
      this.phase = 'over';
      this.finished = true;
      const t = this.raceTime;
      this.medal = t <= this.medals.gold ? 'gold' : t <= this.medals.silver ? 'silver' : t <= this.medals.bronze ? 'bronze' : null;
      this.cash += 700 + ({ gold: 1100, silver: 600, bronze: 300 }[this.medal] || 0);
      ctx.events.push({ type: 'toast', text: `SUMMIT  ${fmtTime(t)}${this.medal ? '  ' + this.medal.toUpperCase() : ''}`, tone: 'gold' });
      return;
    }
    // Off the road, or over the edge: back to the last checkpoint.
    const below = n.d !== Infinity && ctx.player.groundY < this.roadHeight(n) - 7;
    if (n.d > MOUNTAIN.outOfBounds || below) this.offTime += dt;
    else this.offTime = 0;
    if (this.offTime > (below ? 0.8 : 1.5)) {
      this.offTime = 0;
      this.lastS = null;
      ctx.events.push({ type: 'reset', ...this.lastCp, text: 'Back on the road' });
    }
    if (this.pickups.update(dt, p.x, ctx.player.groundY, p.z)) ctx.events.push({ type: 'nitro' });
  }

  /** Climb progress 0..1 and altitude, for the panel. */
  progress(s) {
    return Math.max(0, Math.min(1, s / this.finishS));
  }

  panel() {
    if (this.phase === 'countdown') return `<b class="mp-big">${Math.max(1, Math.ceil(this.count))}</b><span>Summit run... go on green</span>`;
    const pl = this.game && this.game.player;
    const alt = pl ? Math.max(0, Math.round(pl.groundY)) : 0;
    return `<div class="mp-row"><span>Time</span><b>${fmtTime(this.raceTime)}</b></div>
      <div class="mp-row"><span>Checkpoint</span><b>${Math.min(this.next, this.cps.length)}/${this.cps.length}</b></div>
      <div class="mp-row"><span>Altitude</span><b>${alt} m</b></div>
      <div class="mp-row"><span>Gold</span><b>${fmtTime(this.medals.gold)}</b></div>`;
  }

  result() {
    return {
      title: 'Mountains',
      rows: [['Time', fmtTime(this.raceTime)], ['Medal', this.medal ? this.medal[0].toUpperCase() + this.medal.slice(1) : 'None'],
        ...this.splits.map((t, i) => [`Checkpoint ${i + 1}`, fmtTime(t)]),
        ['Gold / Silver / Bronze', `${fmtTime(this.medals.gold)} / ${fmtTime(this.medals.silver)} / ${fmtTime(this.medals.bronze)}`]],
      cash: this.cash,
      record: { key: 'mountain', time: this.finished ? this.raceTime : null },
    };
  }
}

function lift(gate, mode, P, s) {
  const p = P.at(s);
  gate.position.y = mode.baseHeight(p.x, p.z);
  return gate;
}

function instanced(geo, mat, items, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m4 = new THREE.Matrix4();
  items.forEach((it, i) => {
    place(it, m4);
    mesh.setMatrixAt(i, m4);
  });
  mesh.count = items.length;
  mesh.castShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
