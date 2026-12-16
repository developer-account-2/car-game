// Camera modes: chase (far/near), bumper, cinematic roadside, and a free
// orbit used on the title screen and garage.
import * as THREE from 'three';
import { clamp, damp, lerp, wrapAngle } from '../core/rng.js';

export const CAM_MODES = ['chase', 'near', 'cockpit', 'bumper', 'cinematic'];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 'chase';
    this.yaw = 0;
    this.pos = new THREE.Vector3(0, 5, 10);
    this.look = new THREE.Vector3();
    this.shake = 0;
    this.lookBack = false;
    this.cine = { pos: new THREE.Vector3(), timer: 0 };
    this.orbit = { angle: 0, radius: 9, height: 2.6, target: new THREE.Vector3() };
    this.fovBase = 62;
    this.tmp = new THREE.Vector3();
    this.collision = null;
  }

  cycle() {
    const i = CAM_MODES.indexOf(this.mode);
    this.mode = CAM_MODES[(i + 1) % CAM_MODES.length];
    this.cine.timer = 0;
    return this.mode;
  }

  addShake(amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  snap(car) {
    this.yaw = car.physics.yaw;
    this.update(1, car, true);
  }

  update(dt, car, snap = false) {
    const p = car.physics;
    const cam = this.camera;
    const speed = p.speed;
    const carPos = car.position;
    // Chase direction follows the velocity when moving, the nose when slow.
    let targetYaw = p.yaw;
    if (speed > 3 && p.forwardSpeed > 0) {
      const velYaw = Math.atan2(-p.vx, -p.vz);
      targetYaw = p.yaw + clamp(wrapAngle(velYaw - p.yaw), -0.6, 0.6) * 0.6;
    }
    if (p.gear < 0 && speed > 1) targetYaw = p.yaw;
    const dy = wrapAngle(targetYaw - this.yaw);
    this.yaw = snap ? targetYaw : this.yaw + dy * (1 - Math.exp(-dt * (3.2 + speed * 0.05)));
    const yaw = this.lookBack ? this.yaw + Math.PI : this.yaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);

    let fov = this.fovBase;
    if (this.mode === 'chase' || this.mode === 'near') {
      const near = this.mode === 'near';
      // Parking assist eases the camera up into a near-overhead view.
      this.assist = damp(this.assist || 0, this.parkingAssist ? 1 : 0, 2.5, dt);
      // Low, tight chase camera (racing-game framing, not a drone shot).
      // G-forces move it: it trails back under acceleration, surges in
      // under braking and swings out in corners.
      const g = this.gforce(dt, p, snap);
      const L = car.spec.dims.length;
      const Hc = car.spec.dims.height;
      const dist = (near ? 3.6 : 4.6) + L * 0.42 + clamp(speed * 0.02, 0, 1.4) + clamp(g.lon * 0.09, -0.5, 0.9) - this.assist * 1.2;
      const height = (near ? 0.95 : 1.25) + Hc * 0.42 - clamp(speed * 0.0025, 0, 0.25) + clamp(-g.lon * 0.02, -0.08, 0.12) + this.assist * 4.6;
      const rx = -fz;
      const rz = fx;
      const swing = clamp(g.lat * 0.06, -0.55, 0.55); // swings to the outside of the turn
      const want = this.tmp.set(carPos.x - fx * dist + rx * swing, carPos.y + height, carPos.z - fz * dist + rz * swing);
      this.pullIn(carPos, want);
      if (snap) this.pos.copy(want);
      else {
        // Stiffer follow at very high speed so a 400 km/h car doesn't shrink
        // into the distance (lag ≈ v / stiffness).
        const k = 1 - Math.exp(-dt * (8 + Math.min(14, Math.max(0, speed - 30) * 0.25)));
        this.pos.lerp(want, k);
        // Never let the camera lag too far behind at high speed.
        this.pos.y = lerp(this.pos.y, want.y, 1 - Math.exp(-dt * 6));
      }
      const ahead = 4 + clamp(speed * 0.04, 0, 3);
      this.look.set(carPos.x + fx * ahead * (1 - this.assist * 0.3), carPos.y + Hc * 0.62 - this.assist * 0.6, carPos.z + fz * ahead * (1 - this.assist * 0.3));
      // Speed widens the view; a hard launch kicks it a little wider still.
      fov = this.fovBase + clamp((speed - 8) * 0.2, 0, 14) + clamp(g.lon * 0.15, 0, 2);
      this.roll = clamp(-g.lat * 0.0045, -0.05, 0.05); // leans out of the turn
    } else if (this.mode === 'cockpit') {
      const g = this.gforce(dt, p, snap);
      this.roll = clamp(-g.lat * 0.003, -0.035, 0.035);
      // Driver's eye, riding the suspension; looks back with the mirror key.
      const it = car.model.interior;
      car.model.body.updateMatrixWorld();
      this.pos.copy(it.head);
      car.model.body.localToWorld(this.pos);
      this.tmp.set(it.head.x, it.head.y - 0.9, it.head.z + (this.lookBack ? 12 : -12));
      car.model.body.localToWorld(this.tmp);
      this.look.copy(this.tmp);
      fov = 72 + clamp((speed - 10) * 0.12, 0, 6);
    } else if (this.mode === 'bumper') {
      this.roll = 0;
      const fy = -Math.sin(p.yaw + (this.lookBack ? Math.PI : 0));
      const fzz = -Math.cos(p.yaw + (this.lookBack ? Math.PI : 0));
      // Low on the front bumper, just ahead of the bodywork (never inside it).
      const h = Math.min(0.75, car.spec.dims.height * 0.42);
      const nose = car.spec.dims.length * 0.5 + 0.12;
      this.pos.set(carPos.x + fy * nose, carPos.y + h, carPos.z + fzz * nose);
      this.look.set(carPos.x + fy * (nose + 25), carPos.y + h - 0.2, carPos.z + fzz * (nose + 25));
      fov = 70 + clamp((speed - 10) * 0.3, 0, 15);
    } else if (this.mode === 'cinematic') {
      this.roll = 0;
      // Roadside shots that re-place themselves ahead of the car.
      this.cine.timer -= dt;
      const d = this.cine.pos.distanceTo(carPos);
      const pfx0 = -Math.sin(p.yaw);
      const pfz0 = -Math.cos(p.yaw);
      // How far the car is past the camera (positive once it has gone by).
      const past = (carPos.x - this.cine.pos.x) * pfx0 + (carPos.z - this.cine.pos.z) * pfz0;
      if (this.cine.timer <= 0 && (past > 15 || d > 160) || past > 45 || d > 260) {
        const ahead = 25 + Math.min(speed, 70) * 1.6;
        const side = (Math.random() > 0.5 ? 1 : -1) * (5 + Math.random() * 6);
        const rx = Math.cos(p.yaw);
        const rz = -Math.sin(p.yaw);
        const pfx = -Math.sin(p.yaw);
        const pfz = -Math.cos(p.yaw);
        this.cine.pos.set(carPos.x + pfx * ahead + rx * side, carPos.y + 1 + Math.random() * 3, carPos.z + pfz * ahead + rz * side);
        this.cine.timer = 5 + Math.random() * 3;
      }
      this.pos.copy(this.cine.pos);
      this.look.set(carPos.x, carPos.y + 0.8, carPos.z);
      // Smooth zoom (no snapping) and a camera that eases rather than jumps.
      fov = clamp(68 - d * 0.35, 24, 60);
    }

    // Nitro: wider FOV punch (eased in/out) for the sense of speed.
    this.boostFx = damp(this.boostFx || 0, this.boost ? 1 : 0, this.boost ? 5 : 2.5, dt);
    if (this.mode !== 'cinematic') fov += this.boostFx * 12;

    // Shake: impacts plus a little high-speed buzz.
    // Camera motion: smooth layered noise, not per-frame random jitter.
    //  - road vibration rising with speed (much stronger off tarmac)
    //  - impacts, landings and gear shifts via addShake()
    this.shake = damp(this.shake, 0, 5, dt);
    this.t = (this.t || 0) + dt;
    const t = this.t;
    const rough = car.surfaceRough ?? 0.15;
    const vib = clamp(speed / 45, 0, 1) * (0.004 + rough * 0.03) + this.boostFx * 0.008;
    const hit = this.shake * 0.22;
    const f = 1 + Math.min(speed, 30) * 0.02; // gentle, capped: no strobing at 30 fps
    const nx = Math.sin(t * 13.1 * f) * 0.5 + Math.sin(t * 23.7 * f + 1.3) * 0.3 + Math.sin(t * 5.3 + 0.7) * 0.2;
    const ny = Math.sin(t * 17.3 * f + 2.1) * 0.5 + Math.sin(t * 29.9 * f) * 0.3 + Math.sin(t * 7.1 + 1.9) * 0.2;
    const hx = Math.sin(t * 41) * 0.6 + Math.sin(t * 67 + 0.4) * 0.4;
    const hy = Math.sin(t * 37 + 1.1) * 0.6 + Math.sin(t * 59 + 2.3) * 0.4;
    cam.position.copy(this.pos);
    cam.position.x += nx * vib * 0.6 + hx * hit;
    cam.position.y += ny * vib + hy * hit;
    cam.lookAt(this.look);
    const r = this.roll || 0;
    if (r) cam.rotateZ(r);
    const near = this.mode === 'cockpit' ? 0.06 : this.mode === 'bumper' ? 0.1 : 0.3;
    if (Math.abs(cam.fov - fov) > 0.05 || cam.near !== near) {
      cam.fov = snap ? fov : damp(cam.fov, fov, 3, dt);
      cam.near = near;
      cam.updateProjectionMatrix();
    }
  }

  // Pull the camera toward the car if a building sits in between.
  /** Smoothed longitudinal / lateral acceleration of the car (m/s^2). */
  gforce(dt, p, snap) {
    const g = this.g || (this.g = { lon: 0, lat: 0, v: 0 });
    const v = p.forwardSpeed || 0;
    if (snap || dt <= 0) {
      g.v = v;
      g.lon = 0;
      g.lat = 0;
      return g;
    }
    const lon = clamp((v - g.v) / dt, -30, 30);
    g.v = v;
    const lat = clamp((p.r || 0) * v, -30, 30); // centripetal: yaw rate x speed
    g.lon = damp(g.lon, lon, 3, dt);
    g.lat = damp(g.lat, lat, 2.5, dt);
    return g;
  }

  pullIn(from, to) {
    if (!this.collision) return;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (to.x - from.x) * t;
      const z = from.z + (to.z - from.z) * t;
      if (this.collision.pointInside(x, z)) {
        const k = Math.max(0.25, (i - 1) / steps);
        to.x = from.x + (to.x - from.x) * k;
        to.z = from.z + (to.z - from.z) * k;
        to.y = from.y + (to.y - from.y) * Math.max(k, 0.6) + 0.5;
        return;
      }
    }
  }

  // Slow orbit around a point (title/garage).
  updateOrbit(dt, target, speed = 0.12, shift = 0) {
    const o = this.orbit;
    o.angle += dt * speed;
    o.target.lerp(target, 1 - Math.exp(-dt * 4));
    this.camera.position.set(o.target.x + Math.sin(o.angle) * o.radius, o.target.y + o.height, o.target.z + Math.cos(o.angle) * o.radius);
    // Optional sideways shift keeps the subject clear of a left-hand UI panel.
    const rx = Math.cos(o.angle);
    const rz = -Math.sin(o.angle);
    this.camera.lookAt(o.target.x - rx * shift, o.target.y + 0.7, o.target.z - rz * shift);
    const fov = Math.max(30, Math.min(55, 38 + o.radius * 0.6));
    if (Math.abs(this.camera.fov - fov) > 0.1) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}
