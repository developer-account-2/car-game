// Procedural trees: rounded, smooth-shaded crowns made of several leafy
// clumps, with a dark-inside / sunlit-top colour gradient (fake ambient
// occlusion). Replaces the faceted low-poly cones that read as blocky.
// All geometry is non-indexed with position, normal and colour attributes so
// it can be merged and instanced with the existing prop helpers.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function hash(x, y, z) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/** Paint a geometry with colour = mix(dark, light, shade(x, y, z)). */
function paint(geo, dark, light, shade) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const pos = g.attributes.position;
  const a = new THREE.Color(dark);
  const b = new THREE.Color(light);
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.max(0, Math.min(1, shade(pos.getX(i), pos.getY(i), pos.getZ(i))));
    c.copy(a).lerp(b, t);
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** A lumpy leaf clump: a sphere pushed in and out by noise, smooth normals. */
function clump(r, x, y, z, seed) {
  const g = new THREE.IcosahedronGeometry(r, 2);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = v.clone().normalize();
    const k = 1 + (hash(n.x * 3 + seed, n.y * 3, n.z * 3) - 0.5) * 0.35;
    v.copy(n).multiplyScalar(r * k);
    v.y *= 0.85;
    p.setXYZ(i, v.x + x, v.y + y, v.z + z);
  }
  g.computeVertexNormals();
  return g;
}

function trunk(r0, r1, h, bend = 0) {
  const g = new THREE.CylinderGeometry(r1, r0, h, 8, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) + h / 2;
    p.setXYZ(i, p.getX(i) + bend * (y / h) ** 2, y, p.getZ(i));
  }
  g.computeVertexNormals();
  return g;
}

/** Broadleaf (oak/plane-like) street tree, about 7 m tall. */
export function broadleafGeometry() {
  const bark = (g) => paint(g, 0x3a2a1e, 0x6a5240, (x, y) => 0.3 + y * 0.1);
  const parts = [bark(trunk(0.26, 0.15, 3.6))];
  // Two branches into the crown.
  const br = trunk(0.1, 0.06, 1.8);
  br.rotateZ(0.7);
  br.translate(0.05, 2.9, 0);
  parts.push(bark(br));
  const br2 = trunk(0.1, 0.06, 1.6);
  br2.rotateX(-0.7);
  br2.translate(0, 3.0, 0.05);
  parts.push(bark(br2));
  const cy = 5.0;
  const clumps = [
    [1.9, 0, cy, 0], [1.4, 1.3, cy - 0.5, 0.3], [1.4, -1.2, cy - 0.3, -0.5], [1.3, 0.2, cy - 0.4, 1.3],
    [1.3, -0.4, cy - 0.6, -1.3], [1.2, 0.5, cy + 1.1, -0.3], [1.0, -0.6, cy + 1.0, 0.6],
  ];
  clumps.forEach(([r, x, y, z], i) => {
    parts.push(paint(clump(r, x, y, z, i * 7.3), 0x1f3a16, 0x7da84a, (px, py, pz) => {
      // Light from above and outside; dark underneath and in the core.
      const out = Math.hypot(px, pz) / 2.6;
      return (py - (cy - 2)) / 3.6 * 0.75 + out * 0.35 + hash(px, py, pz) * 0.12;
    }));
  });
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  return g;
}

/** Conifer: drooping, jagged tiers of needles on a straight trunk (~9 m). */
export function pineGeometry() {
  const parts = [paint(trunk(0.3, 0.12, 8.5), 0x3a2a1e, 0x5e4634, (x, y) => 0.2 + y * 0.06)];
  const tiers = 6;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const r = 2.6 * (1 - f * 0.78);
    const h = 2.4 - f * 0.9;
    const base = 1.8 + f * 6.2;
    const cone = new THREE.ConeGeometry(r, h, 16, 2, true);
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i);
      let y = p.getY(i);
      let z = p.getZ(i);
      const rr = Math.hypot(x, z);
      if (rr > 0.01) {
        // Ragged edge and drooping tips.
        const a = Math.atan2(z, x);
        const jag = 1 + (hash(Math.round(a * 8), t, 1) - 0.5) * 0.45;
        x *= jag;
        z *= jag;
        y -= (rr / r) ** 2 * 0.35;
      }
      p.setXYZ(i, x, y + base + h / 2, z);
    }
    cone.computeVertexNormals();
    parts.push(paint(cone, 0x13281a, 0x4f7a3f, (x, y, z) => {
      const out = Math.hypot(x, z) / Math.max(0.3, r);
      return 0.25 + out * 0.55 + f * 0.2 + hash(x, y, z) * 0.1;
    }));
  }
  const g = mergeGeometries(parts, false);
  g.computeBoundingSphere();
  return g;
}

/** Shared material for the track modes' trees (vertex colours, soft light). */
export function treeMaterial() {
  return new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
}
