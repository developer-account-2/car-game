import { wheelRotation } from '../vehicle/steering.js';
// On-screen driving controls (multi-touch via Pointer Events).
// Steering wheels: every car class has its own wheel (rim, spokes, hub).
// All share the 200x200 frame and the #wheel-rot group the controls rotate.
const WHEELS = {
  // Sport: thick black leather rim, three slim spokes, red 12 o'clock stripe.
  sport: { rim: '#1a1b1f', rimW: 15, stitch: '#c0392b', top: '#e0322b', hub: '#141518', spokes: 'tri', badge: '' },
  // Hyper: flat-bottom carbon rim, yellow stripe, display hub.
  hyper: { rim: '#202227', rimW: 14, stitch: '#f2c230', top: '#f2c230', hub: '#0f1012', spokes: 'tri', flat: true, carbon: true },
  // Comfort sedan / SUV: wide four-spoke with a big airbag hub.
  comfort: { rim: '#2a2725', rimW: 16, stitch: '#5b544c', top: '', hub: '#24221f', spokes: 'four', bigHub: true },
  // Truck / pickup: chunky rim, two heavy spokes.
  truck: { rim: '#26282b', rimW: 18, stitch: '', top: '', hub: '#1e2023', spokes: 'two', bigHub: true },
  // Muscle: wood rim, polished three-spoke with slots.
  muscle: { rim: '#6b3b1e', rimW: 12, stitch: '', top: '', hub: '#b7bcc4', spokes: 'slot', wood: true },
  // Rally / offroad: deep-dish suede, six bolts, orange top marker.
  rally: { rim: '#2c2d30', rimW: 16, stitch: '', top: '#ff7a1a', hub: '#1a1b1e', spokes: 'dish' },
  // Electric: slim two-spoke yoke-like wheel with a light bar.
  electric: { rim: '#e8eaee', rimW: 11, stitch: '', top: '#3fb8ff', hub: '#d9dce1', spokes: 'two', light: true },
};
const WHEEL_OF_BODY = { hyper: 'hyper', coupe: 'sport', hatch: 'sport', sedan: 'comfort', suv: 'electric', police: 'comfort', pickup: 'truck', muscle: 'muscle', offroad: 'rally', rally: 'rally' };

export function wheelSvg(kind = 'sport') {
  const w = WHEELS[kind] || WHEELS.sport;
  const r = 88;
  const ring = w.flat
    ? `<path d="M-60 66 A${r} ${r} 0 1 1 60 66 Z" fill="none" stroke="${w.rim}" stroke-width="${w.rimW}" stroke-linejoin="round"/>`
    : `<circle r="${r}" fill="none" stroke="${w.rim}" stroke-width="${w.rimW}"/>`;
  const grain = w.wood
    ? `<circle r="${r}" fill="none" stroke="#8a5328" stroke-width="${w.rimW - 6}" stroke-dasharray="14 6" opacity="0.55"/>`
    : w.carbon ? `<circle r="${r}" fill="none" stroke="#3a3d44" stroke-width="${w.rimW - 4}" stroke-dasharray="3 3" opacity="0.6"/>` : '';
  const stitch = w.stitch ? `<circle r="${r + w.rimW / 2 - 3}" fill="none" stroke="${w.stitch}" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.8"/><circle r="${r - w.rimW / 2 + 3}" fill="none" stroke="${w.stitch}" stroke-width="1.2" stroke-dasharray="4 4" opacity="0.8"/>` : '';
  const spokeFill = w.wood ? '#c5cad1' : w.light ? '#c9ccd2' : '#2b2e35';
  const spokes = {
    tri: `<path d="M-80 -6 L-26 -10 Q0 -22 26 -10 L80 -6 L80 10 L28 14 Q0 30 -28 14 L-80 10 Z" fill="${spokeFill}"/><path d="M-10 22 L10 22 L13 ${w.flat ? 66 : 80} L-13 ${w.flat ? 66 : 80} Z" fill="${spokeFill}"/>`,
    four: `<path d="M-82 -10 L-30 -14 L-30 6 L-82 2 Z M82 -10 L30 -14 L30 6 L82 2 Z" fill="${spokeFill}"/><path d="M-40 20 L-18 26 L-40 78 L-58 70 Z M40 20 L18 26 L40 78 L58 70 Z" fill="${spokeFill}"/>`,
    two: `<path d="M-84 -4 L-30 -16 L30 -16 L84 -4 L84 16 L30 22 L-30 22 L-84 16 Z" fill="${spokeFill}"/>`,
    slot: `<g fill="${spokeFill}">${[0, 120, 240].map((a) => `<g transform="rotate(${a + 90})"><path d="M-9 20 L9 20 L7 84 L-7 84 Z"/><rect x="-2.5" y="34" width="5" height="40" rx="2.5" fill="#6d727b"/></g>`).join('')}</g>`,
    dish: `<circle r="62" fill="none" stroke="#3a3c41" stroke-width="6" opacity="0.8"/><path d="M-80 -6 L-24 -12 L24 -12 L80 -6 L80 8 L24 12 L-24 12 L-80 8 Z" fill="${spokeFill}"/><path d="M-9 16 L9 16 L11 80 L-11 80 Z" fill="${spokeFill}"/>`,
  }[w.spokes];
  const hubR = w.bigHub ? 32 : 24;
  const bolts = w.spokes === 'dish' ? [0, 60, 120, 180, 240, 300].map((a) => `<circle cx="${Math.cos((a * Math.PI) / 180) * 17}" cy="${Math.sin((a * Math.PI) / 180) * 17}" r="2.4" fill="#9aa0a8"/>`).join('') : '';
  const light = w.light ? `<rect x="-26" y="-4" width="52" height="5" rx="2.5" fill="#3fb8ff" opacity="0.9"/>` : '';
  const top = w.top ? `<rect x="-5" y="${-r - w.rimW / 2}" width="10" height="${w.rimW}" rx="2" fill="${w.top}"/>` : '';
  return `
<svg viewBox="-100 -100 200 200">
  <defs><radialGradient id="whub" cx="50%" cy="30%" r="75%"><stop offset="0" stop-color="#ffffff" stop-opacity="0.18"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
  <g id="wheel-rot">
    ${spokes}
    ${ring}${grain}${stitch}
    <circle r="${r}" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
    <circle r="${hubR}" fill="${w.hub}" stroke="rgba(0,0,0,0.5)" stroke-width="2"/>
    <circle r="${hubR}" fill="url(#whub)"/>
    ${bolts}${light}${top}
  </g>
</svg>`;
}
const WHEEL_SVG = wheelSvg('sport');

// Controls the player can drag anywhere (positions saved as screen fractions).
export const MOVABLE = ['nitro', 'hb', 'side-btns', 'wheel', 'gas', 'brake', 'arrows'];

export class TouchControls {
  constructor(root, input, callbacks) {
    this.input = input;
    this.cb = callbacks;
    this.mode = 'wheel';
    this.el = document.createElement('div');
    this.el.id = 'controls';
    this.el.innerHTML = `
      <div class="ctl wheel" data-move="wheel">${WHEEL_SVG}</div>
      <div class="ctl arrows hidden" data-move="arrows"><div class="ab" data-dir="-1">&#9664;</div><div class="ab" data-dir="1">&#9654;</div></div>
      <div class="ctl pedal brake" data-move="brake"><i class="pfill"></i><span>BRAKE</span></div>
      <div class="ctl pedal gas" data-move="gas"><i class="pfill"></i><span>GAS</span></div>
      <div class="ctl cbtn hb" data-move="hb">HAND<br>BRAKE</div>
      <div class="ctl nitro" data-move="nitro"><svg viewBox="0 0 64 64"><circle class="nt-track" cx="32" cy="32" r="28"/><circle class="nt-fill" cx="32" cy="32" r="28"/></svg><span>NITRO</span></div>
      <div class="ctl side-btns" data-move="side-btns">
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

  /** Swap the steering wheel artwork for this car (keeps the current angle). */
  setWheelStyle(body) {
    const kind = WHEEL_OF_BODY[body] || 'sport';
    if (kind === this.wheelKind) return;
    this.wheelKind = kind;
    this.wheelEl.innerHTML = wheelSvg(kind);
    this.wheelRot = this.el.querySelector('#wheel-rot');
    this.wheelRot.setAttribute('transform', `rotate(${(this.angle || 0).toFixed(1)})`);
  }

  /** Wheel size multiplier from Settings (0.7-1.5). */
  setWheelScale(k) {
    this.el.style.setProperty('--wheel-scale', String(k || 1));
    if (this.layout) requestAnimationFrame(() => this.applyLayout(this.layout));
  }

  /** Place moved controls: layout = { key: { x, y } } as screen fractions (centre). */
  applyLayout(layout = {}) {
    this.layout = layout;
    for (const el of this.el.querySelectorAll('[data-move]')) {
      const p = layout[el.dataset.move];
      if (!p) {
        for (const k of ['left', 'top', 'right', 'bottom', 'marginLeft', 'marginTop']) el.style[k] = '';
        continue;
      }
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.left = `${(p.x * 100).toFixed(2)}%`;
      el.style.top = `${(p.y * 100).toFixed(2)}%`;
      el.style.marginLeft = `${-el.offsetWidth / 2}px`;
      el.style.marginTop = `${-el.offsetHeight / 2}px`;
    }
  }

  /**
   * Layout editor: every control becomes draggable; the controls do nothing
   * while editing. onChange(layout) is called after each drop.
   */
  editLayout(on, onChange) {
    this.editing = on;
    this.el.classList.toggle('editing', on);
    if (this.editHandler) {
      this.el.removeEventListener('pointerdown', this.editHandler, true);
      this.editHandler = null;
    }
    if (!on) return;
    this.releaseAll();
    const layout = { ...(this.layout || {}) };
    this.editHandler = (e) => {
      const el = e.target.closest('[data-move]');
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const W = window.innerWidth;
      const H = window.innerHeight;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      el.classList.add('dragging');
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const hw = r.width / 2 / W;
        const hh = r.height / 2 / H;
        const x = Math.min(1 - hw, Math.max(hw, (ev.clientX - dx) / W));
        const y = Math.min(1 - hh, Math.max(hh, (ev.clientY - dy) / H));
        layout[el.dataset.move] = { x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 };
        this.applyLayout(layout);
      };
      const up = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        el.classList.remove('dragging');
        onChange({ ...layout });
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    };
    this.el.addEventListener('pointerdown', this.editHandler, true);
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
