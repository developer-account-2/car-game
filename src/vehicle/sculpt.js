// Sculpted cars: smooth, original body designs lofted from cross-sections.
//
// Every body is one continuous surface swept along the car: each station is
// a rounded section (rocker, door, shoulder, glasshouse, roof) whose width
// and heights follow a few keyframed curves per style. Wheel arches are cut
// by raising the section floor around each axle, so the fenders hug the
// tyres. Lamps are offset patches of the body surface, so they wrap round
// the corners like real light clusters.
//
// Local frame (same as model.js): the car faces -z, origin at the centre of
// gravity on the ground, front axle at z = -a, rear axle at z = +b.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

/** Keyframed curve [[t, v], ...] with smoothstep easing between keys. */
function curve(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      if (t <= t1) {
        const [t0, v0] = keys[i - 1];
        const u = (t - t0) / Math.max(1e-6, t1 - t0);
        return lerp(v0, v1, i === 1 && keys[0][0] === 0 && v1 > v0 ? Math.sin(u * Math.PI / 2) : smooth(u));
      }
    }
    return keys[keys.length - 1][1];
  };
}

// Style parameters. Heights are fractions of the overall height H, t runs
// from the nose (0) to the tail (1).
//   ovF: share of the total overhang in front of the front axle
//   nose/hood/belt/tail: shoulder heights; tA..tD: windscreen base, roof
//   front, roof rear, rear-glass base; roofW: roof half-width / body
//   half-width; crown: hood/roof crown (m); noseR/tailR: plan rounding.
export const STYLES = {
  hyper: { dip: true, ovF: 0.52, nose: 0.3, hood: 0.52, belt: 0.6, tail: 0.68, tA: 0.32, tB: 0.45, tC: 0.57, tD: 0.84, roofW: 0.6, crown: 0.05, noseR: 0.13, tailR: 0.08, flare: 0.035, skirt: true, wing: 'hyper', intakes: true, diffuser: true, lamp: 'blade', rim: 'y', caliper: 0xffc21a, tyreW: 0.3 },
  coupe: { dip: true, ovF: 0.48, nose: 0.36, hood: 0.54, belt: 0.6, tail: 0.66, tA: 0.33, tB: 0.47, tC: 0.6, tD: 0.86, roofW: 0.62, crown: 0.05, noseR: 0.14, tailR: 0.1, flare: 0.04, skirt: true, wing: 'lip', lamp: 'blade', rim: 'mesh', caliper: 0xd8261c, tyreW: 0.27 },
  muscle: { ovF: 0.46, nose: 0.5, hood: 0.6, belt: 0.62, tail: 0.66, tA: 0.4, tB: 0.52, tC: 0.66, tD: 0.84, roofW: 0.66, crown: 0.05, noseR: 0.1, tailR: 0.06, flare: 0.03, scoop: true, wing: 'duck', lamp: 'twin', rim: 'five', caliper: 0x222222, tyreW: 0.29 },
  sedan: { ovF: 0.47, nose: 0.44, hood: 0.56, belt: 0.6, tail: 0.62, tA: 0.3, tB: 0.42, tC: 0.66, tD: 0.8, roofW: 0.7, crown: 0.05, noseR: 0.16, tailR: 0.1, flare: 0.015, lamp: 'blade', rim: 'multi', chromeLine: true, tyreW: 0.24 },
  police: { ovF: 0.47, nose: 0.44, hood: 0.56, belt: 0.6, tail: 0.62, tA: 0.3, tB: 0.42, tC: 0.66, tD: 0.8, roofW: 0.7, crown: 0.05, noseR: 0.14, tailR: 0.1, flare: 0.015, lamp: 'blade', rim: 'steel', lightbar: true, pushbar: true, tyreW: 0.25 },
  taxi: { ovF: 0.47, nose: 0.44, hood: 0.56, belt: 0.6, tail: 0.62, tA: 0.3, tB: 0.42, tC: 0.66, tD: 0.8, roofW: 0.7, crown: 0.05, noseR: 0.14, tailR: 0.1, flare: 0.015, lamp: 'twin', rim: 'steel', taxiSign: true, tyreW: 0.23 },
  ev: { ovF: 0.47, nose: 0.42, hood: 0.54, belt: 0.6, tail: 0.64, tA: 0.27, tB: 0.4, tC: 0.66, tD: 0.86, roofW: 0.68, crown: 0.06, noseR: 0.2, tailR: 0.12, flare: 0.015, lamp: 'bar', rim: 'aero', smoothNose: true, tyreW: 0.24 },
  hatch: { ovF: 0.56, nose: 0.42, hood: 0.55, belt: 0.6, tail: 0.66, tA: 0.27, tB: 0.42, tC: 0.84, tD: 0.97, roofW: 0.72, crown: 0.05, noseR: 0.16, tailR: 0.12, flare: 0.02, lamp: 'twin', rim: 'five', tyreW: 0.22 },
  suv: { ovF: 0.5, nose: 0.55, hood: 0.62, belt: 0.64, tail: 0.66, tA: 0.27, tB: 0.39, tC: 0.86, tD: 0.97, roofW: 0.76, crown: 0.05, noseR: 0.12, tailR: 0.08, flare: 0.03, cladding: true, rails: true, lamp: 'bar', rim: 'multi', tyreW: 0.27 },
  pickup: { ovF: 0.46, nose: 0.6, hood: 0.66, belt: 0.66, tail: 0.66, tA: 0.3, tB: 0.39, tC: 0.56, tD: 0.6, roofW: 0.78, crown: 0.04, noseR: 0.08, tailR: 0.03, flare: 0.045, cladding: true, bed: true, lamp: 'twin', rim: 'six', tyreW: 0.3, lugs: true },
  offroad: { ovF: 0.44, nose: 0.62, hood: 0.66, belt: 0.66, tail: 0.68, tA: 0.3, tB: 0.37, tC: 0.9, tD: 0.98, roofW: 0.82, crown: 0.03, noseR: 0.06, tailR: 0.04, flare: 0.07, cladding: true, spare: true, rack: true, bullbar: true, lamp: 'round', rim: 'beadlock', tyreW: 0.34, lugs: true, boxy: true },
  rally: { ovF: 0.5, nose: 0.42, hood: 0.56, belt: 0.62, tail: 0.66, tA: 0.3, tB: 0.43, tC: 0.78, tD: 0.93, roofW: 0.68, crown: 0.05, noseR: 0.14, tailR: 0.1, flare: 0.07, skirt: true, wing: 'rally', scoop: true, lamp: 'twin', rim: 'five', caliper: 0x1e5cff, tyreW: 0.28, spots: true },
  van: { ovF: 0.38, nose: 0.48, hood: 0.52, belt: 0.55, tail: 0.95, tA: 0.16, tB: 0.27, tC: 0.995, tD: 1, roofW: 0.88, crown: 0.03, noseR: 0.12, tailR: 0.03, flare: 0.01, lamp: 'twin', rim: 'steel', boxy: true, tyreW: 0.24 },
  bus: { ovF: 0.32, nose: 0.36, hood: 0.36, belt: 0.4, tail: 0.95, tA: 0.005, tB: 0.03, tC: 0.995, tD: 1, roofW: 0.92, crown: 0.04, noseR: 0.04, tailR: 0.02, flare: 0, lamp: 'twin', rim: 'steel', boxy: true, bus: true, tyreW: 0.3 },
};

const STYLE_OF = { hatch: 'hatch', sedan: 'sedan', taxi: 'taxi', pickup: 'pickup', suv: 'suv', ev: 'ev', police: 'police', muscle: 'muscle', offroad: 'offroad', rally: 'rally', coupe: 'coupe', hyper: 'hyper', van: 'van', bus: 'bus' };

/**
 * Build a sculpted car.
 * @param {string} body body style id
 * @param {{length,width,height,wheelbase,track,wheelR}} dims
 * @param {{a?:number,b?:number,lod?:number}} opts lod 0 = player detail, 1 = traffic
 * @returns geometry groups + metrics (see end of function)
 */
export function sculptCar(body, dims, opts = {}) {
  const st = STYLES[STYLE_OF[body] || 'sedan'];
  const lod = opts.lod || 0;
  const L = dims.length;
  const W = dims.width;
  const H = dims.height;
  const R = dims.wheelR;
  const wb = dims.wheelbase;
  const a = opts.a ?? wb / 2;
  const b = opts.b ?? wb / 2;
  const ov = Math.max(0.3, L - wb);
  const zN = -a - ov * st.ovF; // nose
  const zT = b + ov * (1 - st.ovF); // tail
  const tOf = (z) => (z - zN) / (zT - zN);
  const zOf = (t) => zN + t * (zT - zN);
  const tyreW = st.tyreW * (lod ? 0.95 : 1);
  const clear = Math.max(0.1, R * 0.42 + (st.boxy ? 0.06 : 0));
  const axles = [-a, b];
  const archR = R + 0.045 + (st.lugs ? 0.03 : 0);

  // ---- profiles along the car ----
  const beltY = H * st.belt;
  const shoulder = curve([
    [0, H * st.nose],
    [st.tA, H * st.hood],
    [Math.min(st.tD, st.tA + 0.12), beltY],
    [st.tD, beltY],
    [0.97, H * st.tail],
    [1, H * st.tail - 0.04],
  ]);
  const roofTop = H - 0.01;
  // Square-backed bodies (SUV, hatch, van): the roof runs to the tail and
  // the rear glass sits on the tailgate (end cap) instead of sloping.
  const squareBack = st.tD >= 0.95;
  const top = curve(squareBack ? [
    [0, H * st.nose + st.crown * 0.4],
    [st.tA, H * st.hood + st.crown],
    [st.tB, roofTop],
    [st.tC, roofTop - 0.015],
    [1, roofTop - 0.05],
  ] : [
    [0, H * st.nose + st.crown * 0.4],
    [st.tA, H * st.hood + st.crown],
    [st.tB, roofTop],
    [st.tC, roofTop - 0.015],
    [st.tD, H * st.tail + st.crown],
    [1, H * st.tail + st.crown * 0.3],
  ]);
  const half = (t) => {
    const n = 1 - Math.min(1, t / 0.16);
    const r = 1 - Math.min(1, (1 - t) / 0.13);
    let w = W / 2 * (1 - st.noseR * n * n - st.tailR * r * r);
    // Fender bulge over each axle.
    for (const za of axles) {
      const d = (zOf(t) - za) / (R * 2.2);
      w += W / 2 * st.flare * Math.exp(-d * d * 2.5);
    }
    return Math.min(w, W / 2 + 0.03);
  };
  const floorBase = (t) => clear + (st.bus ? 0.05 : 0) + 0.07 * Math.max(0, 1 - t / 0.06) + 0.06 * Math.max(0, 1 - (1 - t) / 0.05);
  const floor = (t) => {
    const z = zOf(t);
    let y = floorBase(t);
    for (const za of axles) {
      const dz = z - za;
      if (Math.abs(dz) < archR) y = Math.max(y, R + Math.sqrt(archR * archR - dz * dz));
    }
    return y;
  };

  // ---- cross-section control points (half, bottom centre -> top centre) ----
  // Height the fender must clear over the tyre at this station.
  const archTop = (t) => {
    const z = zOf(t);
    let y = 0;
    for (const za of axles) {
      const dz = z - za;
      const r = archR + 0.05;
      if (Math.abs(dz) < r) y = Math.max(y, R + Math.sqrt(r * r - dz * dz) + 0.03);
    }
    return y;
  };
  const xIn = dims.track / 2 - tyreW / 2 - 0.05; // inner wall of the wheel well
  const section = (t) => {
    const w = half(t);
    const yB = floorBase(t);
    const yA = floor(t); // top of the wheel opening at the body side
    const k = clamp((yA - yB) / 0.06, 0, 1); // 1 inside a wheel opening
    const yS = Math.max(shoulder(t), yB + 0.1);
    const yR = Math.max(top(t), yS + 0.02);
    // Fenders rise over the tyres; the bonnet between them stays low.
    const yF = Math.max(yS, archTop(t));
    const cab = clamp((yR - yS - st.crown) / 0.28, 0, 1);
    const wr = w * st.roofW;
    const h = yF - yB;
    const bx = st.boxy ? 1 : 0;
    const y3 = Math.max(yB + h * 0.55, yA + 0.01);
    const y4 = Math.max(yB + h * 0.88, y3 + 0.02);
    const pts = [
      [0, yB],
      [lerp(w * lerp(0.8, 0.9, bx), xIn, k), yB],
      [lerp(w * lerp(0.965, 0.99, bx), xIn, k), lerp(yB + h * 0.16, yA, k)],
      [w, y3],
      [w * lerp(0.975, 0.995, bx), y4],
      [w * lerp(0.91, 0.96, bx), Math.max(yF, y4 + 0.01)],
      // Inner fender wall: over a wheel it drops at the well's inner wall so
      // the bonnet never cuts through the tyre.
      [Math.min(w * lerp(lerp(0.8, 0.9, bx), lerp(0.86, 0.94, bx), cab), lerp(w, xIn - 0.04, clamp((yF - yS) / 0.05, 0, 1))), lerp(Math.max(yS, yF - 0.02), yS + 0.02, cab)],
      [lerp(w * 0.62, wr, cab), lerp(yS + st.crown * 0.75, yR - lerp(0.07, 0.035, bx), cab)],
      [lerp(w * 0.34, wr * 0.6, cab), lerp(yS + st.crown * (st.dip ? 0.6 : 0.96), yR - 0.006, cab)],
      [0, lerp(yS + st.crown * (st.dip ? 0.5 : 1), yR, cab)],
    ];
    return { pts, cab, yB, yS: yF, yR, w, wr };
  };

  // Subdivide the control polygon with Catmull-Rom (per-segment sample counts).
  // Player cars get a dense profile so the body reads as smooth curves, not facets.
  const SEG = lod ? [1, 1, 2, 2, 2, 1, 2, 2, 2] : [3, 3, 5, 5, 5, 2, 4, 5, 5];
  const halfCurve = (pts) => {
    const out = [];
    const segOf = [];
    const P = (i) => pts[clamp(i, 0, pts.length - 1)];
    for (let i = 0; i < pts.length - 1; i++) {
      const n = SEG[i];
      for (let k = 0; k < n; k++) {
        const u = k / n;
        const p0 = P(i - 1);
        const p1 = P(i);
        const p2 = P(i + 1);
        const p3 = P(i + 2);
        const cr = (c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u * u * u);
        // Sharp corners where the glasshouse meets the shoulder: linear there.
        const lin = i === 5 || i === 6;
        out.push(lin ? [lerp(p1[0], p2[0], u), lerp(p1[1], p2[1], u)] : [cr(0), cr(1)]);
        segOf.push(i);
      }
    }
    out.push(pts[pts.length - 1]);
    segOf.push(pts.length - 2);
    for (const p of out) p[0] = Math.max(0, p[0]);
    return { out, segOf };
  };

  // ---- stations: denser at the ends and around the arches ----
  const ts = new Set();
  const nBase = lod ? 26 : 96;
  for (let i = 0; i <= nBase; i++) ts.add(+(i / nBase).toFixed(4));
  for (let i = 1; i <= (lod ? 3 : 6); i++) {
    ts.add(+(0.06 * (i / 7) ** 1.5).toFixed(4));
    ts.add(+(1 - 0.05 * (i / 7) ** 1.5).toFixed(4));
  }
  for (const za of axles) {
    const n = lod ? 8 : 16;
    for (let i = -n; i <= n; i++) ts.add(+tOf(za + (archR * 1.02 * i) / n).toFixed(4));
  }
  for (const k of ['tA', 'tB', 'tC', 'tD']) ts.add(st[k]);
  const T = [...ts].filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y);

  // ---- loft the body ----
  const pos = [];
  const sections = [];
  let K = 0;
  let segOf = null;
  for (const t of T) {
    const s = section(t);
    const hc = halfCurve(s.pts);
    K = hc.out.length;
    segOf = hc.segOf;
    s.half = hc.out;
    s.t = t;
    s.z = zOf(t);
    sections.push(s);
  }
  // Ring: right side bottom -> top (K points) then left side top -> bottom (K-2).
  const ringN = 2 * K - 2;
  const ringSeg = [];
  for (const s of sections) {
    for (let j = 0; j < K; j++) pos.push(s.half[j][0], s.half[j][1], s.z);
    for (let j = K - 2; j >= 1; j--) pos.push(-s.half[j][0], s.half[j][1], s.z);
  }
  for (let j = 0; j < K; j++) ringSeg.push(segOf[Math.min(j, K - 2)]);
  for (let j = K - 2; j >= 1; j--) ringSeg.push(segOf[j - 1]);

  const groups = { paint: [], glass: [], trim: [] };
  const pillarT = (st.tB + st.tC) / 2;
  const classify = (i, j) => {
    const s0 = sections[i];
    const s1 = sections[i + 1];
    const seg = ringSeg[j];
    const tm = (s0.t + s1.t) / 2;
    const cab = Math.min(s0.cab, s1.cab);
    if (seg === 0) return 'trim';
    if (seg === 1 && (st.skirt || st.cladding)) return 'trim';
    if (st.cladding && seg === 2 && (tm < 0.08 || tm > 0.93)) return 'trim';
    if (seg === 6) {
      if (cab < 0.55) return 'paint';
      if (Math.abs(tm - pillarT) < 0.018 && st.tC - st.tB > 0.15) return 'trim';
      if (tm < st.tA + 0.03 || tm > st.tD - 0.02) return 'trim';
      return 'glass';
    }
    if (seg >= 7 && cab > 0.1) {
      if (tm > st.tA - 0.005 && tm < st.tB + 0.005) return 'glass';
      if (tm > st.tC - 0.005 && tm < st.tD + 0.01) return st.bed ? 'paint' : 'glass';
    }
    if (st.bed && seg >= 6 && tm > st.tD + 0.02 && tm < 0.985) return 'trim';
    return 'paint';
  };
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j = 0; j < ringN; j++) {
      const jn = (j + 1) % ringN;
      const a0 = i * ringN + j;
      const a1 = i * ringN + jn;
      const b0 = (i + 1) * ringN + j;
      const b1 = (i + 1) * ringN + jn;
      // Outward winding: ring goes right-side up, stations go nose -> tail (+z).
      groups[classify(i, j)].push(a0, a1, b0, a1, b1, b0);
    }
  }
  // End caps (fan to the section centroid).
  const cap = (i, flip) => {
    const s = sections[i];
    const base = i * ringN;
    let cy = 0;
    for (let j = 0; j < ringN; j++) cy += pos[(base + j) * 3 + 1];
    cy /= ringN;
    const c = pos.length / 3;
    pos.push(0, cy, s.z);
    for (let j = 0; j < ringN; j++) {
      const jn = (j + 1) % ringN;
      if (flip) groups.paint.push(c, base + jn, base + j);
      else groups.paint.push(c, base + j, base + jn);
    }
  };
  cap(0, true);
  cap(sections.length - 1, false);

  const bodyGeo = new THREE.BufferGeometry();
  bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const idx = [...groups.paint, ...groups.glass, ...groups.trim];
  bodyGeo.setIndex(idx);
  bodyGeo.computeVertexNormals();
  const nrm = bodyGeo.attributes.normal.array;
  const sub = (list) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', bodyGeo.attributes.position);
    g.setAttribute('normal', bodyGeo.attributes.normal);
    g.setIndex(list);
    return g.toNonIndexed();
  };

  const out = { paint: [sub(groups.paint)], glass: [sub(groups.glass)], trim: [sub(groups.trim)], chrome: [], head: [], tail: [], rubber: [], amber: [], plate: [] };

  // ---- surface patches (lamps, cladding) ----
  const stationAt = (t) => {
    let best = 0;
    for (let i = 0; i < sections.length; i++) if (Math.abs(sections[i].t - t) < Math.abs(sections[best].t - t)) best = i;
    return best;
  };
  const patch = (t0, t1, segs, off, list, { both = true, frac = null } = {}) => {
    const i0 = stationAt(t0);
    const i1 = Math.max(i0 + 1, stationAt(t1));
    const cols = [];
    for (let j = 0; j < K; j++) if (segs.includes(segOf[Math.min(j, K - 2)])) cols.push(j);
    if (cols.length < 2) return;
    let c0 = cols[0];
    let c1 = cols[cols.length - 1];
    if (frac) {
      const n = c1 - c0;
      c1 = c0 + Math.round(n * frac[1]);
      c0 = c0 + Math.round(n * frac[0]);
      if (c1 <= c0) c1 = c0 + 1;
    }
    for (const sd of both ? [1, -1] : [1]) {
      const p = [];
      for (let i = i0; i <= i1; i++) {
        for (let j = c0; j <= c1; j++) {
          const vi = i * ringN + (sd > 0 ? j : j === 0 || j === K - 1 ? j : ringN - j);
          const x = pos[vi * 3];
          const y = pos[vi * 3 + 1];
          const z = pos[vi * 3 + 2];
          p.push(x + nrm[vi * 3] * off, y + nrm[vi * 3 + 1] * off, z + nrm[vi * 3 + 2] * off);
        }
      }
      const cw = c1 - c0 + 1;
      const id = [];
      for (let i = 0; i < i1 - i0; i++) {
        for (let j = 0; j < cw - 1; j++) {
          const q0 = i * cw + j;
          const q1 = q0 + 1;
          const r0 = q0 + cw;
          const r1 = r0 + 1;
          if (sd > 0) id.push(q0, q1, r0, q1, r1, r0);
          else id.push(q0, r0, q1, q1, r0, r1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(id);
      g.computeVertexNormals();
      list.push(g.toNonIndexed());
    }
  };

  // Headlights wrap the front corners; tail lights the rear corners.
  const lampOff = 0.006;
  if (st.lamp === 'round') {
    for (const sd of [-1, 1]) {
      const s0 = sections[0];
      const ring = new THREE.CylinderGeometry(0.12, 0.12, 0.05, lod ? 10 : 20);
      ring.rotateX(Math.PI / 2);
      ring.translate(sd * s0.w * 0.62, s0.yS - 0.16, zN - 0.02);
      out.chrome.push(ring);
      const lens = new THREE.CircleGeometry(0.095, lod ? 10 : 20);
      lens.rotateY(Math.PI);
      lens.translate(sd * s0.w * 0.62, s0.yS - 0.16, zN - 0.046);
      out.head.push(lens);
    }
  } else {
    const hl = st.lamp === 'blade' ? [0.0, 0.07, [0.35, 1]] : st.lamp === 'bar' ? [0.0, 0.05, [0.2, 1]] : [0.0, 0.06, [0.1, 1]];
    patch(hl[0], hl[1], [3, 4], lampOff, out.chrome, { frac: [0, 1] });
    patch(hl[0], hl[1] * 0.75, [4], lampOff * 1.6, out.head, { frac: hl[2] });
  }
  if (!st.bus) {
    patch(0.955, 1, [4, 5], lampOff, out.tail, { frac: [0.15, 1] });
    patch(0.93, 0.958, [4], lampOff, out.amber, { frac: [0.4, 1] });
  }

  // ---- front and rear fascia details (on the end caps) ----
  const s0 = sections[0];
  const sE = sections[sections.length - 1];
  const plate = (w, h, x, y, z, list, depth = 0.03) => {
    const g = new THREE.BoxGeometry(w, h, depth);
    g.translate(x, y, z);
    list.push(g);
    return g;
  };
  // Grille / intake.
  {
    const gw = s0.w * (st.lamp === 'round' ? 0.62 : st.smoothNose ? 0.9 : 1.1);
    const gy = st.smoothNose ? s0.yB + 0.08 : (s0.yB + s0.yS) / 2 - 0.02;
    const gh = st.smoothNose ? 0.05 : Math.max(0.07, (s0.yS - s0.yB) * 0.3);
    plate(gw, gh, 0, gy, zN - 0.004, out.trim, 0.012);
    if (!lod && !st.smoothNose) {
      const n = st.boxy || st.bed ? 3 : 2;
      for (let k = 1; k <= n; k++) plate(gw * 0.96, 0.012, 0, gy - gh / 2 + (gh * k) / (n + 1), zN - 0.01, st.wing === 'hyper' || st.intakes ? out.trim : out.chrome, 0.008);
    }
    // Chrome surround on trucks and the muscle car.
    if (!lod && (st.boxy || st.bed || st.wing === 'duck')) {
      plate(gw + 0.04, 0.02, 0, gy + gh / 2, zN - 0.008, out.chrome, 0.012);
      plate(gw + 0.04, 0.02, 0, gy - gh / 2, zN - 0.008, out.chrome, 0.012);
    }
    if (st.lamp === 'blade' || st.intakes) {
      for (const sd of [-1, 1]) plate(s0.w * 0.36, 0.07, sd * s0.w * 0.62, s0.yB + 0.07, zN - 0.002, out.trim, 0.012);
    }
  }
  if (squareBack && !st.bus) {
    const ww = sE.w * 1.22;
    const wh = Math.max(0.16, (sE.yR - sE.yS) * 0.45);
    plate(ww, wh, 0, sE.yS + (sE.yR - sE.yS) * 0.6, zT + 0.006, out.glass, 0.012);
  }
  // Number plates.
  plate(0.5, 0.11, 0, s0.yB + 0.12, zN - 0.02, out.plate, 0.01);
  plate(0.5, 0.11, 0, (sE.yB + sE.yS) / 2, zT + 0.02, out.plate, 0.01);
  plate(0.53, 0.13, 0, s0.yB + 0.12, zN - 0.014, out.trim, 0.006);
  plate(0.53, 0.13, 0, (sE.yB + sE.yS) / 2, zT + 0.014, out.trim, 0.006);
  // Light bar across the tail.
  if (st.lamp === 'blade' || st.lamp === 'bar') plate(sE.w * 1.5, 0.035, 0, sE.yS - 0.08, zT + 0.012, out.tail, 0.012);
  // Exhausts.
  if (!st.bus && !STYLE_OF[body]?.startsWith('ev') && body !== 'ev') {
    const n = st.wing || st.diffuser ? 2 : 1;
    for (let k = 0; k < n; k++) {
      for (const sd of n === 2 || st.wing ? [-1, 1] : [1]) {
        const r = st.diffuser ? 0.05 : 0.035;
        const e = new THREE.CylinderGeometry(r, r, 0.16, lod ? 6 : 14, 1, true);
        e.rotateX(Math.PI / 2);
        e.translate(sd * (st.diffuser ? 0.12 + k * 0.13 : sE.w * 0.55 + k * 0.1), sE.yB + 0.06, zT - 0.02);
        out.chrome.push(e);
      }
      if (st.diffuser) break;
    }
  }
  // Rear diffuser fins.
  if (st.diffuser) {
    plate(sE.w * 1.6, 0.03, 0, sE.yB + 0.005, zT - 0.15, out.trim, 0.3);
    if (!lod) for (let k = -3; k <= 3; k++) plate(0.012, 0.1, k * 0.16, sE.yB + 0.05, zT - 0.12, out.trim, 0.26);
  }

  // ---- underbody, wheel wells, mirrors, handles ----
  plate(dims.track - tyreW - 0.06, 0.06, 0, clear + 0.03, (zN + zT) / 2, out.trim, (zT - zN) * 0.92);
  for (const za of axles) {
    const t = tOf(za);
    const s = sections[stationAt(t)];
    // Wheel-well liner: a dark half tube over each wheel.
    for (const sd of [-1, 1]) {
      const liner = new THREE.CylinderGeometry(archR, archR, tyreW + 0.08, lod ? 8 : 18, 1, true, Math.PI / 2, Math.PI);
      liner.rotateZ(Math.PI / 2);
      liner.rotateY(0);
      liner.translate(sd * dims.track / 2, R, za);
      // rotateZ maps the open half to face down only after this flip:
      out.trim.push(liner);
    }
    // Arch flares / cladding.
    if (st.cladding || st.flare >= 0.04) {
      for (const sd of [-1, 1]) {
        const fl = new THREE.TorusGeometry(archR + 0.02, st.cladding ? 0.045 : 0.03, 5, lod ? 8 : 16, Math.PI);
        fl.scale(1, 1, st.cladding ? 1.6 : 1.2);
        fl.rotateY(Math.PI / 2);
        fl.translate(sd * (half(t) - 0.015), R, za);
        (st.cladding ? out.trim : out.paint).push(fl);
      }
    }
  }
  const tm = st.tA + 0.025;
  const sm = sections[stationAt(tm)];
  if (!st.bus) {
    for (const sd of [-1, 1]) {
      const m = new THREE.SphereGeometry(0.09, lod ? 6 : 12, lod ? 4 : 8);
      m.scale(1.1, 0.62, 0.75);
      m.translate(sd * (sm.w * 0.95 + 0.07), sm.yS + 0.1, sm.z + 0.05);
      out.paint.push(m);
      const arm = new THREE.BoxGeometry(0.1, 0.03, 0.05);
      arm.translate(sd * (sm.w * 0.93 + 0.02), sm.yS + 0.07, sm.z + 0.07);
      out.trim.push(arm);
      if (!lod) {
        const glass = new THREE.CircleGeometry(0.06, 10);
        glass.scale(1.3, 0.75, 1);
        glass.translate(sd * (sm.w * 0.95 + 0.07), sm.yS + 0.1, sm.z + 0.12);
        out.chrome.push(glass);
      }
    }
  }
  // Door handles + chrome window line.
  if (!lod) {
    const handleTs = st.tC - st.tB > 0.2 ? [st.tB + 0.06, (st.tB + st.tC) / 2 + 0.06] : [st.tB + 0.05];
    for (const ht of handleTs) {
      const s = sections[stationAt(ht)];
      for (const sd of [-1, 1]) {
        const hd = new THREE.BoxGeometry(0.02, 0.025, 0.16);
        hd.translate(sd * (s.w * 0.975 + 0.008), s.yS - 0.08, s.z);
        out.chrome.push(hd);
      }
    }
    if (st.chromeLine) patch(st.tA + 0.03, st.tD - 0.02, [5], 0.004, out.chrome, { frac: [0.75, 1] });
  }

  // ---- style extras ----
  const sRoof = sections[stationAt((st.tB + st.tC) / 2)];
  const sTail = sections[stationAt(0.92)];
  if (st.wing === 'hyper' || st.wing === 'rally') {
    const span = sTail.w * (st.wing === 'rally' ? 1.85 : 1.7);
    const y = sTail.yR + (st.wing === 'rally' ? 0.3 : 0.2);
    const z = sTail.z + 0.05;
    const blade = new THREE.BoxGeometry(span, 0.03, 0.3);
    blade.rotateX(-0.12);
    blade.translate(0, y, z);
    out.trim.push(blade);
    for (const sd of [-1, 1]) {
      plate(0.02, 0.18, sd * span / 2, y - 0.02, z, out.trim, 0.36);
      const strut = new THREE.BoxGeometry(0.025, y - sTail.yR + 0.04, 0.08);
      strut.translate(sd * span * 0.3, (y + sTail.yR) / 2 - 0.02, z + 0.02);
      out.trim.push(strut);
    }
  } else if (st.wing === 'lip' || st.wing === 'duck') {
    const s = sections[stationAt(0.985)];
    const lip = new THREE.BoxGeometry(s.w * 1.75, 0.035, st.wing === 'duck' ? 0.14 : 0.08);
    lip.rotateX(-0.25);
    lip.translate(0, s.yR + 0.02, s.z - 0.04);
    out.trim.push(lip);
  }
  if (st.scoop) {
    const s = sections[stationAt(st.tA * 0.55)];
    const sc = new THREE.BoxGeometry(0.42, 0.09, 0.5);
    sc.translate(0, s.yR + 0.02, s.z);
    out.paint.push(sc);
    plate(0.36, 0.06, 0, s.yR + 0.03, s.z - 0.25, out.trim, 0.01);
  }
  if (st.intakes) {
    patch(st.tC + 0.01, st.tC + 0.08, [3], 0.004, out.trim, { frac: [0.1, 0.9] });
  }
  if (st.lightbar) {
    plate(sRoof.wr * 1.4, 0.08, 0, sRoof.yR + 0.05, sRoof.z, out.trim, 0.25);
    for (const sd of [-1, 1]) {
      const lb = new THREE.BoxGeometry(sRoof.wr * 0.62, 0.07, 0.22);
      lb.translate(sd * sRoof.wr * 0.36, sRoof.yR + 0.1, sRoof.z);
      (sd < 0 ? out.tail : out.head).push(lb);
    }
  }
  if (st.taxiSign) {
    const sg = new THREE.BoxGeometry(0.62, 0.16, 0.2);
    sg.translate(0, sRoof.yR + 0.09, sRoof.z);
    out.amber.push(sg);
  }
  if (st.pushbar) {
    for (const sd of [-1, 1]) plate(0.06, 0.32, sd * 0.3, s0.yB + 0.2, zN - 0.08, out.trim, 0.06);
    plate(0.72, 0.06, 0, s0.yB + 0.3, zN - 0.08, out.trim, 0.06);
  }
  if (st.rails || st.rack) {
    const r0 = sections[stationAt(st.tB + 0.02)];
    const r1 = sections[stationAt(st.tC - 0.02)];
    const len = r1.z - r0.z;
    for (const sd of [-1, 1]) plate(0.04, 0.05, sd * r0.wr * 0.85, r0.yR + 0.05, (r0.z + r1.z) / 2, st.rack ? out.trim : out.chrome, len);
    if (st.rack) {
      for (let k = 0; k <= 4; k++) plate(r0.wr * 1.7, 0.035, 0, r0.yR + 0.09, r0.z + (len * k) / 4, out.trim, 0.035);
    }
  }
  if (st.spots) {
    for (const sd of [-1, 1]) {
      const sp = new THREE.CylinderGeometry(0.09, 0.09, 0.08, lod ? 8 : 16);
      sp.rotateX(Math.PI / 2);
      sp.translate(sd * 0.26, s0.yS - 0.02, zN - 0.08);
      out.trim.push(sp);
      const ln = new THREE.CircleGeometry(0.075, lod ? 8 : 16);
      ln.rotateY(Math.PI);
      ln.translate(sd * 0.26, s0.yS - 0.02, zN - 0.121);
      out.head.push(ln);
    }
  }
  if (st.bullbar) {
    const y0 = s0.yB + 0.08;
    const tube = (x0, y0_, x1, y1, z) => {
      const len = Math.hypot(x1 - x0, y1 - y0_);
      const c = new THREE.CylinderGeometry(0.035, 0.035, len, lod ? 5 : 10);
      c.rotateZ(-Math.atan2(x1 - x0, y1 - y0_));
      c.translate((x0 + x1) / 2, (y0_ + y1) / 2, z);
      out.trim.push(c);
    };
    const z = zN - 0.14;
    tube(-0.45, y0, -0.45, s0.yS + 0.02, z);
    tube(0.45, y0, 0.45, s0.yS + 0.02, z);
    tube(-0.45, s0.yS + 0.02, 0.45, s0.yS + 0.02, z);
    tube(-0.6, y0 + 0.1, 0.6, y0 + 0.1, z + 0.02);
    // Steel bumper.
    plate(s0.w * 2.05, 0.16, 0, s0.yB + 0.02, zN - 0.05, out.trim, 0.16);
    plate(sE.w * 2.05, 0.16, 0, sE.yB + 0.1, zT + 0.05, out.trim, 0.16);
    // Bonnet vents.
  }
  if (st.bed) {
    // Open load bed: dark floor below the rails and a tailgate edge.
    const sb = sections[stationAt((st.tD + 1) / 2)];
    plate(sb.w * 1.7, 0.02, 0, sb.yS - 0.25, sb.z, out.trim, (zT - zOf(st.tD)) * 0.85);
    for (const sd of [-1, 1]) plate(0.04, 0.05, sd * sb.w * 0.9, sb.yS + 0.04, sb.z, out.chrome, (zT - zOf(st.tD)) * 0.88);
  }
  if (st.bus) {
    // Window band along the sides.
    patch(0.04, 0.96, [5, 6], 0.004, out.glass, { frac: [0, 1] });
  }

  // ---- wheels ----
  const wheels = [];
  for (const za of axles) {
    for (const sd of [-1, 1]) wheels.push({ x: sd * dims.track / 2, y: R, z: za, front: za < 0, side: sd });
  }
  if (st.spare) {
    // Rear-mounted spare wheel (static, part of the body).
    const sw = wheelParts(R * 0.94, tyreW, { lod, rim: st.rim, lugs: st.lugs, side: 1 });
    const m4 = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0, (sE.yB + sE.yS) / 2 + 0.08, zT + tyreW / 2 + 0.06);
    for (const [k, g] of Object.entries(sw)) if (g) out[k === 'tire' ? 'rubber' : k === 'caliper' || k === 'disc' ? 'trim' : 'chrome'].push(g.applyMatrix4(m4));
  }

  const ms = (list) => (list.length ? mergeGeometries(list.map(norm), false) : null);
  const cabinS = sections[stationAt((st.tB + st.tC) / 2)];
  return {
    style: st,
    paint: ms(out.paint),
    glass: ms(out.glass),
    trim: ms(out.trim),
    chrome: ms(out.chrome),
    headlight: ms(out.head),
    taillight: ms(out.tail),
    amber: ms(out.amber),
    rubber: ms(out.rubber),
    plate: ms(out.plate),
    wheels,
    tyreW,
    noseZ: zN,
    tailZ: zT,
    lightY: s0.yS - 0.1,
    exhaust: new THREE.Vector3(sE.w * 0.55, sE.yB + 0.06, zT + 0.12),
    cabin: { beltY: beltY, roofY: cabinS.yR, wsZ: zOf(st.tA), roofFZ: zOf(st.tB), roofRZ: zOf(st.tC), width: W },
  };
}

/** Keep only position + normal, non-indexed (so everything merges). */
function norm(g) {
  const geo = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal'].includes(k)) geo.deleteAttribute(k);
  if (!geo.attributes.normal) geo.computeVertexNormals();
  return geo;
}

/**
 * Wheel geometry around the origin, axle along x, outer face towards +x*side.
 * Returns { tire, rim, disc, caliper } geometries (rim includes spokes).
 */
export function wheelParts(R, width, { lod = 0, rim = 'five', lugs = false, side = 1 } = {}) {
  const seg = lod ? 12 : 32;
  // Tyre: lathe of a rounded sidewall profile (radius, axial).
  const rIn = R * (lugs ? 0.6 : 0.68);
  const w2 = width / 2;
  const prof = [];
  const n = lod ? 3 : 7;
  prof.push(new THREE.Vector2(rIn, -w2 * 0.9));
  for (let i = 0; i <= n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI / 2;
    prof.push(new THREE.Vector2(R - 0.035 + Math.cos(a) * 0.035, -w2 + 0.035 + Math.sin(a) * 0.035 + 0.035));
  }
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI / 2;
    prof.push(new THREE.Vector2(R - 0.035 + Math.cos(a) * 0.035, w2 - 0.035 + Math.sin(a) * 0.035 - 0.035 * (1 - Math.cos(a)) * 0));
  }
  prof.push(new THREE.Vector2(rIn, w2 * 0.9));
  // Lathe revolves around y: build with y = axial, then rotate so the axle is x.
  const tire = new THREE.LatheGeometry(prof.map((p) => new THREE.Vector2(p.x, p.y)), seg);
  tire.rotateZ(Math.PI / 2);
  const tires = [tire];
  if (lugs && !lod) {
    for (let k = 0; k < 22; k++) {
      const lug = new THREE.BoxGeometry(width * 0.4, 0.022, 0.06);
      lug.translate((k % 2 ? 1 : -1) * width * 0.22, R - 0.004, 0);
      lug.rotateX((k / 22) * Math.PI * 2);
      tires.push(lug);
    }
  }
  // Rim: dish + barrel + spokes + centre cap, on the outer face.
  const face = side * (w2 - 0.03);
  const rr = rIn * 0.98;
  const parts = [];
  const barrel = new THREE.CylinderGeometry(rr, rr, width * 0.85, seg, 1, true);
  barrel.rotateZ(Math.PI / 2);
  parts.push(barrel);
  const lip = new THREE.TorusGeometry(rr, 0.012, 4, seg);
  lip.rotateY(Math.PI / 2);
  lip.translate(face, 0, 0);
  parts.push(lip);
  const dish = new THREE.CircleGeometry(rr * 0.98, seg);
  dish.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
  dish.translate(face - side * 0.06, 0, 0);
  const counts = { five: 5, multi: 10, mesh: 14, y: 5, six: 6, steel: 0, aero: 0, beadlock: 8 };
  const nSp = lod ? Math.min(5, counts[rim] ?? 5) : counts[rim] ?? 5;
  if (rim === 'steel' || rim === 'aero') {
    const d = new THREE.CylinderGeometry(rr * 0.96, rr * 0.7, 0.04, seg);
    d.rotateZ(Math.PI / 2);
    d.translate(face - side * 0.02, 0, 0);
    parts.push(d);
    if (rim === 'steel' && !lod) {
      for (let k = 0; k < 6; k++) {
        const h = new THREE.CircleGeometry(0.03, 8);
        h.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
        const a = (k / 6) * Math.PI * 2;
        h.translate(face + side * 0.005, Math.sin(a) * rr * 0.6, Math.cos(a) * rr * 0.6);
        parts.push(h);
      }
    }
  } else {
    const spokeW = rim === 'mesh' ? 0.018 : rim === 'multi' ? 0.024 : rim === 'y' ? 0.032 : 0.05;
    for (let k = 0; k < nSp; k++) {
      const a = (k / nSp) * Math.PI * 2;
      const legs = rim === 'y' ? [-0.18, 0.18] : rim === 'mesh' ? [-0.3, 0.3] : [0];
      for (const da of legs) {
        const sp = new THREE.BoxGeometry(0.035, rr * 0.88, spokeW);
        sp.translate(0, rr * 0.5, 0);
        sp.rotateZ(0);
        sp.rotateX(a + da);
        sp.translate(face - side * 0.02, 0, 0);
        parts.push(sp);
      }
    }
    if (rim === 'beadlock') {
      const ring = new THREE.TorusGeometry(rr * 0.92, 0.022, 4, seg);
      ring.rotateY(Math.PI / 2);
      ring.translate(face + side * 0.01, 0, 0);
      parts.push(ring);
    }
  }
  const capG = new THREE.CylinderGeometry(rr * 0.2, rr * 0.24, 0.05, lod ? 8 : 16);
  capG.rotateZ(Math.PI / 2);
  capG.translate(face, 0, 0);
  parts.push(capG);
  const res = { tire: mergeGeometries(tires.map(norm), false), rim: mergeGeometries(parts.map(norm), false), disc: null, caliper: null };
  if (!lod) {
    const disc = new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, 0.03, 24);
    disc.rotateZ(Math.PI / 2);
    disc.translate(face - side * 0.1, 0, 0);
    res.disc = norm(disc);
    const cal = new THREE.BoxGeometry(0.06, rr * 0.5, rr * 0.32);
    cal.translate(face - side * 0.085, rr * 0.55, 0);
    cal.rotateX(-0.5);
    res.caliper = norm(cal);
  }
  return res;
}
