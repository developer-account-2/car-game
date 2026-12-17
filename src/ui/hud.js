// Heads-up display (DOM): speedometer, cash, clock, minimap, street names,
// job panel, toasts, speech bubbles and the district banner.
import { KMH } from '../config.js';

const ARC_LEN = 251; // length of the rpm arc path below

export class Hud {
  constructor(root, mapRenderer) {
    this.map = mapRenderer;
    this.el = document.createElement('div');
    this.el.id = 'hud';
    this.el.innerHTML = `
      <div class="speedlines"></div>
      <div class="mode-panel glass hidden"></div>
      <div class="hud-top-left">
        <canvas id="minimap" width="150" height="150" class="tap"></canvas>
        <div class="street"><span class="st-name"></span><small class="st-district"></small></div>
      </div>
      <div class="hud-top-right">
        <div style="text-align:right"><div class="cash">$0</div><div class="clock">00:00</div></div>
        <div class="icon-btn tap" data-act="pause">&#10073;&#10073;</div>
      </div>
      <div class="repair hidden tap" data-act="repair">
        <svg viewBox="0 0 24 24" width="22" height="22"><path fill="currentColor" d="M22.7 19.3l-6.1-6.1c.6-1.6.3-3.5-1-4.8-1.4-1.4-3.4-1.7-5-1l2.9 2.9-2.1 2.1-2.9-2.9c-.8 1.6-.4 3.6 1 5 1.3 1.3 3.2 1.6 4.8 1l6.1 6.1c.3.3.7.3 1 0l1.3-1.3c.3-.3.3-.8 0-1z"/></svg>
        <div><b class="rp-cost">REPAIR $0</b><div class="rp-bar"><i></i></div></div>
      </div>
      <div class="job glass hidden"><div class="label"></div><div class="meta"></div></div>
      <svg class="arrow hidden" viewBox="-20 -20 40 40"><path d="M0 -16 L12 10 L0 4 L-12 10 Z" fill="#ffb454" stroke="#1a1208" stroke-width="2"/></svg>
      <div class="speech"></div>
      <div class="drift hidden"></div>
      <div class="climb-timer hidden"></div>
      <div id="toasts"></div>
      <div class="banner"><small></small><span></span></div>
      <div class="radio-tag"></div>
      <div class="pc-card"><div class="pc-k">Postcard discovered</div><div class="pc-n"></div><div class="pc-r"></div></div>
      <div class="speedo">
        <svg viewBox="0 0 190 112">
          <path d="M 15 100 A 80 80 0 0 1 175 100" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="8" stroke-linecap="round"/>
          <path class="rpm" d="M 15 100 A 80 80 0 0 1 175 100" fill="none" stroke="url(#rg)" stroke-width="8" stroke-linecap="round" stroke-dasharray="0 ${ARC_LEN}"/>
          <defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="#6fd3ff"/><stop offset="0.7" stop-color="#ffb454"/><stop offset="1" stop-color="#ff4a3a"/></linearGradient></defs>
        </svg>
        <div class="gear">N</div>
        <div class="num">0</div>
        <div class="unit">KM/H</div>
        <div class="nitro-bar" title="Nitro (Shift)"><i></i></div>
      </div>`;
    root.appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.$ = {
      mini: q('#minimap'), name: q('.st-name'), district: q('.st-district'), cash: q('.cash'), clock: q('.clock'),
      job: q('.job'), jobLabel: q('.job .label'), jobMeta: q('.job .meta'), arrow: q('.arrow'), speech: q('.speech'),
      drift: q('.drift'), timer: q('.climb-timer'), toasts: q('#toasts'), banner: q('.banner'), bannerKicker: q('.banner small'), bannerText: q('.banner span'),
      radio: q('.radio-tag'), pcCard: q('.pc-card'), lines: q('.speedlines'), modePanel: q('.mode-panel'), topLeft: q('.hud-top-left'), nitroFill: q('.nitro-bar i'), pcName: q('.pc-n'), pcReward: q('.pc-r'), rpm: q('.rpm'), gear: q('.gear'), num: q('.num'), unit: q('.unit'), pause: q('[data-act=pause]'), repair: q('.repair'), rpCost: q('.rp-cost'), rpBar: q('.rp-bar i'),
    };
    this.miniCtx = this.$.mini.getContext('2d');
    // Warm-up: the first minimap draw uploads the whole city image (~0.2 s
    // on a slow device). Do it here, on the loading screen, not mid-drive.
    if (this.map) this.map.drawMini(this.miniCtx, 150, 0, 0, 0, { zoom: 1.5 });
    this.lastCash = null;
    this.units = 'kmh';
    this.miniTimer = 0;
    this.textTimer = 0;
    this.speechTimer = 0;
  }

  show(on) {
    this.el.classList.toggle('hidden', !on);
  }

  /** Track modes: hide the city minimap/street label, show the mode panel. */
  setTrackMode(on) {
    this.trackMode = on;
    this.$.topLeft.classList.toggle('hidden', on);
    this.$.modePanel.classList.toggle('hidden', !on);
    this.$.arrow.classList.add('hidden');
    if (!on) this.$.modePanel.innerHTML = '';
  }

  modePanel(html) {
    if (html !== this.lastPanel) {
      this.lastPanel = html;
      this.$.modePanel.innerHTML = html;
    }
  }

  /** Nitro meter + speed-line overlay (GPU-composited CSS, no per-frame paint). */
  nitro(tank, active) {
    const pct = Math.round(tank * 100);
    if (pct !== this.lastNitroPct) {
      this.lastNitroPct = pct;
      this.$.nitroFill.style.width = `${pct}%`;
    }
    if (active !== this.lastLines) {
      this.lastLines = active;
      this.$.lines.classList.toggle('on', active);
      this.$.nitroFill.parentElement.classList.toggle('firing', active);
    }
  }

  setUnits(u) {
    this.units = u;
    this.$.unit.textContent = u === 'mph' ? 'MPH' : 'KM/H';
  }

  /** Damage 0..100 and the one-tap repair price; hidden while the car is fine. */
  setDamage(dmg, cost) {
    const show = dmg >= 6;
    this.$.repair.classList.toggle('hidden', !show);
    if (!show) return;
    const key = Math.round(dmg) + ':' + cost;
    if (key === this.dmgKey) return;
    this.dmgKey = key;
    this.$.rpCost.textContent = `REPAIR $${cost}`;
    this.$.rpBar.style.width = `${100 - dmg}%`;
    this.$.rpBar.style.background = dmg > 60 ? '#ff4a3a' : dmg > 30 ? '#ffb454' : '#7be07b';
  }

  onRepair(fn) {
    this.$.repair.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); fn(); });
  }

  onPause(fn) {
    this.$.pause.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fn();
    });
  }

  onMinimap(fn) {
    this.$.mini.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      fn();
    });
  }

  setCash(v) {
    if (v === this.lastCash) return;
    const up = this.lastCash !== null && v > this.lastCash;
    this.lastCash = v;
    this.$.cash.textContent = `$${v.toLocaleString('en-US')}`;
    if (up) {
      this.$.cash.classList.remove('bump');
      void this.$.cash.offsetWidth;
      this.$.cash.classList.add('bump');
    }
  }

  toast(text, tone = 'info') {
    const t = document.createElement('div');
    t.className = `toast ${tone}`;
    t.textContent = text;
    this.$.toasts.appendChild(t);
    while (this.$.toasts.children.length > 3) this.$.toasts.firstChild.remove();
    setTimeout(() => t.remove(), 2300);
  }

  banner(kicker, text) {
    this.$.bannerKicker.textContent = kicker;
    this.$.bannerText.textContent = text;
    this.$.banner.classList.add('show');
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => this.$.banner.classList.remove('show'), 3800);
  }

  say(who, text) {
    this.$.speech.innerHTML = `<b>${who}:</b> ${text}`;
    this.$.speech.classList.add('show');
    this.speechTimer = 3.5;
  }

  postcard(name, reward, count, total) {
    this.$.pcName.textContent = name;
    this.$.pcReward.textContent = `+$${reward}  \u2022  ${count} of ${total}`;
    this.$.pcCard.classList.add('show');
    clearTimeout(this.pcT);
    this.pcT = setTimeout(() => this.$.pcCard.classList.remove('show'), 5200);
  }

  radio(name) {
    this.$.radio.textContent = `♪ ${name}`;
    this.$.radio.classList.add('show');
    clearTimeout(this.radioT);
    this.radioT = setTimeout(() => this.$.radio.classList.remove('show'), 2600);
  }

  timer(text) {
    if (text === this.lastTimer) return;
    this.lastTimer = text;
    this.$.timer.textContent = text;
    this.$.timer.classList.toggle('hidden', !text);
  }

  drift(points) {
    if (points > 0) {
      this.$.drift.classList.remove('hidden');
      this.$.drift.textContent = `DRIFT ${Math.round(points)}`;
    } else this.$.drift.classList.add('hidden');
  }

  /**
   * @param {object} s {p, hour, street, district, job, target, dt, mapState}
   */
  update(s) {
    const p = s.p;
    const dt = s.dt;
    // Speedometer every frame (cheap: textContent only when changed).
    const sp = Math.round(p.speed * (this.units === 'mph' ? 2.237 : KMH));
    if (sp !== this.lastSp) {
      this.$.num.textContent = sp;
      this.lastSp = sp;
    }
    const ratio = Math.min(1, p.rpm / (p.spec.electric ? 15000 : p.spec.redline));
    // Only touch the SVG when the arc visibly moves (avoids a repaint per frame).
    const arc = Math.round(ratio * ARC_LEN);
    if (arc !== this.lastArc) {
      this.lastArc = arc;
      this.$.rpm.setAttribute('stroke-dasharray', `${arc} ${ARC_LEN}`);
    }
    const gear = p.gear < 0 ? 'R' : p.spec.electric ? 'D' : String(p.gear);
    if (gear !== this.lastGear) {
      this.$.gear.textContent = gear;
      this.$.gear.classList.toggle('rev', gear === 'R');
      this.lastGear = gear;
    }
    // Slower-changing text at 4 Hz.
    this.textTimer -= dt;
    if (this.textTimer <= 0) {
      this.textTimer = 0.25;
      const h = Math.floor(s.hour);
      const m = Math.floor((s.hour - h) * 60);
      this.$.clock.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      this.$.name.textContent = s.street || '';
      this.$.district.textContent = s.district || '';
      const job = s.job;
      this.$.job.classList.toggle('hidden', !job);
      if (job) {
        this.$.jobLabel.textContent = job.label;
        const meta = [];
        if (job.timeLeft !== undefined) meta.push(`<span>Time <b>${Math.max(0, job.timeLeft).toFixed(0)}s</b></span>`);
        if (job.kind === 'sprint') meta.push(`<span>Clock <b>${job.t.toFixed(1)}s</b></span>`);
        if (job.dist !== undefined) meta.push(`<span><b>${job.dist > 1000 ? (job.dist / 1000).toFixed(1) + ' km' : Math.round(job.dist) + ' m'}</b></span>`);
        if (job.kind === 'taxi' && job.phase === 1) meta.push(`<span>Comfort<span class="meter"><i style="width:${job.comfort}%;background-position:${100 - job.comfort}% 0"></i></span></span>`);
        if (job.kind === 'delivery') meta.push(`<span>Cargo<span class="meter"><i style="width:${Math.max(0, job.cargo)}%"></i></span></span>`);
        if (job.kind === 'parking') meta.push(`<span>Precision <b>${Math.round((job.precision || 0) * 100)}%</b></span>`);
        this.$.jobMeta.innerHTML = meta.join('');
      }
    }
    // Target arrow relative to the car heading.
    if (s.target) {
      const dx = s.target.x - p.x;
      const dz = s.target.z - p.z;
      const ang = Math.atan2(dx, -dz) + p.yaw;
      this.$.arrow.classList.remove('hidden');
      this.$.arrow.style.transform = `translateX(-50%) rotate(${ang}rad)`;
    } else this.$.arrow.classList.add('hidden');
    if (this.speechTimer > 0) {
      this.speechTimer -= dt;
      if (this.speechTimer <= 0) this.$.speech.classList.remove('show');
    }
    // Minimap at ~15 Hz.
    this.miniTimer -= dt;
    if (this.miniTimer <= 0 && this.map && !this.trackMode) {
      this.miniTimer = 0.066;
      const zoom = 1.9 - Math.min(0.9, p.speed / 40);
      this.map.drawMini(this.miniCtx, 150, p.x, p.z, p.yaw, { ...s.mapState, zoom });
    }
  }
}
