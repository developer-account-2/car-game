// MISSIONS career: numbered levels built on the city jobs (taxi, parcels,
// parking, sprints) with extra driving rules: no crashes, speed limits, red
// lights. Each level earns 1-3 stars; a star unlocks the next level.
import { PAY_SCALE } from './economy.js';

const kmh = (v) => v * 3.6;

/**
 * rules: noCrash (any crash fails), maxCrashes, speedLimit (km/h; three
 * warnings fail), noRed (a red light fails), timeScale (parking/delivery
 * clock), vip (taxi comfort floor). stars: [two, three] checks on the stats.
 */
export const LEVELS = [
  { kind: 'parking', title: 'Parking Lesson', brief: 'Park inside the marked bay. Take your time, do not touch the other cars.',
    stars: [(s) => s.t < 40, (s) => s.t < 22], hint: ['Under 40 s', 'Under 22 s'] },
  { kind: 'taxi', title: 'First Fare', brief: 'Pick up your passenger and drop them off. Smooth driving keeps them happy.',
    stars: [(s) => s.comfort >= 70, (s) => s.comfort >= 90], hint: ['Comfort 70%+', 'Comfort 90%+'] },
  { kind: 'taxi', title: 'Obey the Lights', brief: 'Same fare, new rule: run a single red light and the mission fails.', rules: { noRed: true },
    stars: [(s) => s.crashes === 0, (s) => s.crashes === 0 && s.comfort >= 85], hint: ['No crashes', 'No crashes, comfort 85%+'] },
  { kind: 'delivery', title: 'Speed Limit 60', brief: 'Deliver the parcels without going over 60 km/h. Three speeding warnings and you fail.', rules: { speedLimit: 60 },
    stars: [(s) => s.crashes === 0, (s) => s.crashes === 0 && s.speeding === 0], hint: ['No crashes', 'No crashes, no warnings'] },
  { kind: 'delivery', title: 'Fragile Cargo', brief: 'Glassware on board. One crash and the whole load is lost.', rules: { noCrash: true },
    stars: [(s) => s.timeLeft > 20, (s) => s.timeLeft > 45], hint: ['20 s to spare', '45 s to spare'] },
  { kind: 'sprint', title: 'Street Sprint', brief: 'Hit every checkpoint as fast as you can. Bronze to pass.',
    stars: [(s) => s.medal === 'silver' || s.medal === 'gold', (s) => s.medal === 'gold'], hint: ['Silver', 'Gold'] },
  { kind: 'parking', title: 'Tight Squeeze', brief: 'Only 45 seconds on the clock. Park clean and quick.', rules: { timeScale: 0.6 },
    stars: [(s) => s.t < 28, (s) => s.t < 17], hint: ['Under 28 s', 'Under 17 s'] },
  { kind: 'taxi', title: 'VIP Client', brief: 'A very important client. Comfort under 55% and they walk away.', rules: { vip: true, noRed: true },
    stars: [(s) => s.comfort >= 80, (s) => s.comfort >= 92], hint: ['Comfort 80%+', 'Comfort 92%+'] },
  { kind: 'delivery', title: 'Rush Hour', brief: 'Three parcels, 70 km/h limit and every light matters.', rules: { speedLimit: 70, noRed: true },
    stars: [(s) => s.timeLeft > 15, (s) => s.timeLeft > 35 && s.crashes === 0], hint: ['15 s to spare', '35 s to spare, no crashes'] },
  { kind: 'sprint', title: 'Clean Sprint', brief: 'A sprint where one crash ends the run.', rules: { noCrash: true },
    stars: [(s) => s.medal === 'silver' || s.medal === 'gold', (s) => s.medal === 'gold'], hint: ['Silver', 'Gold'] },
  { kind: 'taxi', title: 'School Zone', brief: 'Kids around: 50 km/h limit, no red lights, gentle on the brakes.', rules: { speedLimit: 50, noRed: true },
    stars: [(s) => s.comfort >= 80, (s) => s.comfort >= 92 && s.speeding === 0], hint: ['Comfort 80%+', 'Comfort 92%+, no warnings'] },
  { kind: 'sprint', title: 'Master Run', brief: 'The final test: no crashes, no red lights, silver or better.', rules: { noCrash: true, noRed: true, minMedal: 'silver' },
    stars: [(s) => s.medal === 'gold', (s) => s.medal === 'gold' && s.t < s.gold * 0.95], hint: ['Gold', 'Beat gold by 5%'] },
].map((l, i) => ({ id: i + 1, rules: {}, ...l }));

export const STAR_PAY = [0, 400, 700, 1100];

/** A level is open when the one before it has at least one star. */
export function unlocked(career, id) {
  return id === 1 || (career[id - 1] || 0) > 0;
}

export function totalStars(career) {
  return Object.values(career || {}).reduce((a, b) => a + (b || 0), 0);
}

/** Rule tracker for one level run. */
export class CareerRun {
  constructor(level) {
    this.level = level;
    this.stats = { t: 0, crashes: 0, reds: 0, speeding: 0, comfort: 100, timeLeft: 0, medal: null };
    this.overT = 0;
    this.warnCool = 0;
  }

  /** @returns {null | {fail:string} | {warn:string}} */
  update(dt, p, ev, job) {
    const r = this.level.rules;
    const s = this.stats;
    s.t = job ? job.t : s.t;
    this.warnCool -= dt;
    if (ev.impact > 2) {
      s.crashes++;
      if (r.noCrash) return { fail: 'You crashed' };
      if (r.maxCrashes !== undefined && s.crashes > r.maxCrashes) return { fail: 'Too many crashes' };
    }
    if (ev.ranRed) {
      s.reds++;
      if (r.noRed) return { fail: 'You ran a red light' };
    }
    if (r.speedLimit) {
      if (kmh(p.speed) > r.speedLimit + 3) this.overT += dt;
      else this.overT = Math.max(0, this.overT - dt * 0.5);
      if (this.overT > 1.2 && this.warnCool <= 0) {
        s.speeding++;
        this.overT = 0;
        this.warnCool = 3;
        if (s.speeding >= 3) return { fail: `Speeding: over ${r.speedLimit} km/h three times` };
        return { warn: `SPEEDING ${s.speeding}/3 - limit ${r.speedLimit} km/h` };
      }
    }
    return null;
  }

  /** Stars (0-3) for a finished job result. */
  score(result) {
    const s = this.stats;
    const j = result.job;
    s.t = j.t;
    if (result.comfort !== undefined) s.comfort = result.comfort;
    if (j.timeLeft !== undefined) s.timeLeft = Math.max(0, j.timeLeft);
    if (result.medal) s.medal = result.medal;
    if (j.offer.gold) s.gold = j.offer.gold;
    if (!result.success) return 0;
    const min = this.level.rules.minMedal;
    if (min === 'silver' && !(s.medal === 'silver' || s.medal === 'gold')) return 0;
    let n = 1;
    if (this.level.stars[0](s)) n = 2;
    if (n === 2 && this.level.stars[1](s)) n = 3;
    return n;
  }

  /** Cash for the run: pay only for stars better than the saved best. */
  reward(stars, best) {
    let cash = 0;
    for (let k = (best || 0) + 1; k <= stars; k++) cash += STAR_PAY[k];
    return Math.round(cash * PAY_SCALE);
  }
}
