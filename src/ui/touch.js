import { wheelRotation } from '../vehicle/steering.js';
// On-screen driving controls (multi-touch via Pointer Events).
const WHEEL_SVG = `
<svg viewBox="-100 -100 200 200">
  <defs>
    <radialGradient id="wg" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#4a4f5c"/><stop offset="1" stop-color="#16181e"/></radialGradient>
  </defs>
  <g id="wheel-rot">
    <circle r="92" fill="none" stroke="url(#wg)" stroke-width="16"/>
    <circle r="92" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1"/>
    <path d="M-84 -8 L-28 -12 Q0 -30 28 -12 L84 -8 L84 10 L30 14 Q0 40 -30 14 L-84 10 Z" fill="#23262e" stroke="rgba(255,255,255,0.12)"/>
    <path d="M-12 18 L12 18 L16 84 L-16 84 Z" fill="#23262e" stroke="rgba(255,255,255,0.12)"/>
    <circle r="22" fill="#1b1d23" stroke="rgba(255,180,84,0.7)" stroke-width="2"/>
    <text y="5" text-anchor="middle" font-size="13" font-weight="800" fill="#ffb454" font-family="sans-serif">SB</text>
    <rect x="-4" y="-100" width="8" height="14" rx="2" fill="#ffb454"/>
  </g>
</svg>`;

export class TouchControls {
  constructor(root, input, callbacks) {
    this.input = input;
    this.cb = callbacks;
    this.mode = 'wheel';
    this.el = document.createElement('div');
    this.el.id = 'controls';
    this.el.innerHTML = `
      <div class="ctl wheel">${WHEEL_SVG}</div>
      <div class="ctl arrows hidden"><div class="ab" data-dir="-1">&#9664;</div><div class="ab" data-dir="1">&#9654;</div></div>
      <div class="ctl pedal brake"><i class="pfill"></i><span>BRAKE</span></div>
      <div class="ctl pedal gas"><i class="pfill"></i><span>GAS</span></div>
      <div class="ctl cbtn hb">HAND<br>BRAKE</div>
      <div class="ctl nitro"><svg viewBox="0 0 64 64"><circle class="nt-track" cx="32" cy="32" r="28"/><circle class="nt-fill" cx="32" cy="32" r="28"/></svg><span>NITRO</span></div>
      <div class="ctl side-btns">
        <div class="cbtn" data-act="horn">HORN</div>
        <div class="cbtn" data-act="cam">CAM</div>
        <div class="cbtn" data-act="radio">FM</div>
        <div class="cbtn" data-act="lights">LIGHT</div>
      </div>`;
    root.appendChild(this.el);
    this.wheelEl = this.el.querySelector('.wheel');
    this.wheelRot = this.el.querySelector('#wheel-rot');
    this.arrowsEl = this.el.querySelector('.arrows');
    this.angle = 0; // degrees
    this.wheelPointer = null;
    this.bindWheel();
    // Never leave a pedal or the wheel held when the app is backgrounded.
    const release = () => { this.releaseAll(); this.input.touch.steer = 0; };
    document.addEventListener('visibilitychange', () => { if (document.hidden) release(); });
    window.addEventListener('blur', release);
    this.bindArrows();
    this.bindPedal(this.el.querySelector('.gas'), 'throttle');
    this.bindPedal(this.el.querySelector('.brake'), 'brake');
    this.bindHold(this.el.querySelector('.hb'), (on) => { input.touch.handbrake = on; });
    this.nitroEl = this.el.querySelector('.nitro');
    this.nitroFill = this.el.querySelector('.nt-fill');
    this.bindHold(this.nitroEl, (on) => {
      input.touch.boost = on;
      if (on && this.cb.haptic) this.cb.haptic(15);
    });
    for (const b of this.el.querySelectorAll('.side-btns .cbtn')) {
      const act = b.dataset.act;
      if (act === 'horn') this.bindHold(b, (on) => this.cb.horn(on));
      else {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          this.cb[act]();
        });
      }
    }
  }

  setMode(mode) {
    this.mode = mode;
    this.wheelEl.classList.toggle('hidden', mode !== 'wheel');
    this.arrowsEl.classList.toggle('hidden', mode !== 'buttons');
    this.input.tilt.enabled = mode === 'tilt';
    if (mode === 'tilt') this.input.enableTilt();
    this.input.touch.steer = 0;
  }

  show(on) {
    this.el.classList.toggle('hidden', !on);
    if (!on) {
      this.releaseAll();
      this.input.touch.steer = 0;
    }
  }

  /** Nitro button state: tank level 0..1 and whether it is firing. */
  setNitro(tank, active) {
    const q = Math.round(tank * 50);
    if (q !== this.lastNitro) {
      this.lastNitro = q;
      // Circumference 2*pi*28 = 175.9
      this.nitroFill.setAttribute('stroke-dasharray', `${(tank * 175.9).toFixed(1)} 175.9`);
    }
    if (active !== this.lastNitroOn) {
      this.lastNitroOn = active;
      this.nitroEl.classList.toggle('firing', active);
    }
    this.nitroEl.classList.toggle('low', tank < 0.15);
  }

  /** Touch-wheel rotation (deg) that gives full lock after sensitivity scaling. */
  lockDeg() {
    return wheelRotation() / Math.max(0.5, this.input.sensitivity || 1);
  }

  bindWheel() {
    const el = this.wheelEl;
    let lastAng = 0;
    const angleOf = (e) => {
      const r = el.getBoundingClientRect();
      return (Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI;
    };
    // Finger distance from the hub as a fraction of the wheel radius: near
    // the hub atan2 jumps wildly, which made the wheel snap or seem stuck.
    const radiusFrac = (e) => {
      const r = el.getBoundingClientRect();
      return Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) / (r.width / 2);
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.wheelPointer !== null) return; // keep the finger already steering
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ }
      this.wheelPointer = e.pointerId;
      lastAng = angleOf(e);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.wheelPointer) return;
      const a = angleOf(e);
      if (radiusFrac(e) < 0.18) {
        lastAng = a;
        return;
      }
      let d = a - lastAng;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      lastAng = a;
      const lim = this.lockDeg();
      this.angle = Math.max(-lim, Math.min(lim, this.angle + d));
    });
    const up = (e) => {
      if (e.pointerId !== this.wheelPointer) return;
      this.wheelPointer = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    // Android WebView can drop pointer capture (system gesture, notification
    // shade, a menu opening) without a pointerup: the wheel then never let
    // go and stopped self-centring. Treat a lost capture as a release.
    el.addEventListener('lostpointercapture', up);
  }

  /** Release every control (pause, menus, app sent to background). */
  releaseAll() {
    this.wheelPointer = null;
    if (this.heldArrows) this.heldArrows.clear();
    for (const r of this.releasers || []) r();
    const t = this.input.touch;
    t.throttle = 0;
    t.brake = 0;
    t.handbrake = false;
    t.boost = false;
  }

  bindArrows() {
    const held = new Map();
    for (const b of this.arrowsEl.querySelectorAll('.ab')) {
      const dir = Number(b.dataset.dir);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        held.set(e.pointerId, dir);
        b.classList.add('on');
      });
      const up = (e) => {
        held.delete(e.pointerId);
        b.classList.remove('on');
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }
    this.heldArrows = held;
  }

  /**
   * Analog pedal. A light touch gives a gentle, part pedal; sliding the
   * finger up the pedal presses it further, up to full at the top travel.
   * The travel is relative to where the finger landed, so it works wherever
   * the thumb hits the pedal.
   */
  bindPedal(el, key) {
    const BASE = key === 'throttle' ? 0.22 : 0.35; // value on first touch
    const fill = el.querySelector('.pfill');
    const ptrs = new Map(); // pointerId -> startY
    let value = 0;
    const set = (v) => {
      value = v;
      this.input.touch[key] = v;
      el.classList.toggle('on', v > 0);
      if (fill) fill.style.transform = `scaleY(${v.toFixed(3)})`;
    };
    const travel = () => Math.max(60, el.getBoundingClientRect().height * 0.75);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
      ptrs.set(e.pointerId, e.clientY);
      if (ptrs.size === 1) set(BASE);
      this.cb.haptic && this.cb.haptic(8);
    });
    el.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      const dy = ptrs.get(e.pointerId) - e.clientY; // up = positive
      const v = Math.min(1, Math.max(BASE, BASE + (dy / travel()) * (1 - BASE)));
      if (Math.abs(v - value) > 0.01) set(v);
    });
    const up = (e) => {
      if (!ptrs.delete(e.pointerId)) return;
      if (!ptrs.size) set(0);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    (this.releasers ||= []).push(() => { ptrs.clear(); set(0); });
  }

  bindHold(el, fn) {
    const ptrs = new Set();
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* gone */ }
      ptrs.add(e.pointerId);
      el.classList.add('on');
      fn(true);
    });
    const up = (e) => {
      if (!ptrs.delete(e.pointerId) || ptrs.size) return;
      el.classList.remove('on');
      fn(false);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    (this.releasers ||= []).push(() => {
      if (!ptrs.size) return;
      ptrs.clear();
      el.classList.remove('on');
      fn(false);
    });
  }

  update(dt) {
    const t = this.input.touch;
    if (this.mode === 'wheel') {
      if (this.wheelPointer === null) {
        // Self-centring, like a real steering rack.
        this.angle *= Math.exp(-dt * 9);
        if (Math.abs(this.angle) < 0.5) this.angle = 0;
      }
      this.wheelRot.setAttribute('transform', `rotate(${this.angle.toFixed(1)})`);
      t.steer = Math.max(-1, Math.min(1, this.angle / wheelRotation()));
    } else if (this.mode === 'buttons') {
      let target = 0;
      for (const d of this.heldArrows.values()) target += d;
      target = Math.max(-1, Math.min(1, target));
      const rate = target === 0 ? 8 : 3.5;
      t.steer += (target - t.steer) * (1 - Math.exp(-dt * rate));
    }
  }
}
