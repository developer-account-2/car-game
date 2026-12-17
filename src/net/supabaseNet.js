// Online Drag Race on Supabase: anonymous sign-in (no account), racer names
// in `players`, who is online via Realtime presence, challenges in the
// `challenges` table (live), car positions over a broadcast channel per match.
// Same interface as OfflineDragNet; practice bots are listed after real
// players and are always marked BOT.
import { createClient } from '@supabase/supabase-js';
import { BOTS, validName } from './dragNet.js';

export class SupabaseDragNet {
  constructor({ url, key }) {
    this.online = false;
    this.name = '';
    this.uid = null;
    this.offset = 0; // server clock - local clock (ms)
    this.sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true }, realtime: { params: { eventsPerSecond: 20 } } });
    this.status = 'idle';
    this.car = '';
    this.challengeCbs = [];
    this.matches = new Map();
    this.readyP = this.init().catch((e) => {
      this.error = e.message || String(e);
      this.online = false;
    });
  }

  ready() {
    return this.readyP;
  }

  async init() {
    let { data } = await this.sb.auth.getSession();
    if (!data.session) {
      const r = await this.sb.auth.signInAnonymously();
      if (r.error) throw r.error;
      data = r.data;
    }
    this.uid = data.session ? data.session.user.id : data.user.id;
    const t0 = Date.now();
    const now = await this.sb.rpc('server_now');
    if (!now.error) this.offset = Date.parse(now.data) - (t0 + Date.now()) / 2;
    const me = await this.sb.from('players').select('name,car').eq('id', this.uid).maybeSingle();
    if (me.data) this.name = me.data.name;
    this.online = true;
    this.joinLobby();
    this.listenChallenges();
  }

  serverNow() {
    return Date.now() + this.offset;
  }

  joinLobby() {
    this.lobby = this.sb.channel('drag:lobby', { config: { presence: { key: this.uid } } });
    this.lobby.subscribe((st) => {
      if (st === 'SUBSCRIBED') this.track();
    });
  }

  track() {
    if (this.lobby && this.name) this.lobby.track({ name: this.name, car: this.car, status: this.status }).catch(() => {});
  }

  setStatus(status, car) {
    this.status = status;
    if (car) this.car = car;
    this.track();
  }

  /** Erase this player's online profile, races and anonymous account. */
  async deleteMyData() {
    await this.ready();
    if (!this.uid) return;
    const r = await this.sb.rpc('delete_my_data');
    if (r.error) throw new Error(r.error.message);
    await this.sb.auth.signOut().catch(() => {});
    this.uid = null;
    this.name = '';
  }

  async setName(name) {
    const n = String(name || '').trim();
    if (!validName(n)) throw new Error('3-16 letters, numbers or _');
    await this.ready();
    if (!this.online) throw new Error('Offline: check your internet');
    const r = await this.sb.from('players').upsert({ id: this.uid, name: n, car: this.car || null, last_seen: new Date().toISOString() });
    if (r.error) throw new Error(r.error.code === '23505' ? 'That name is taken' : r.error.message);
    this.name = n;
    this.track();
    return n;
  }

  onlineMap() {
    const out = new Map();
    const st = this.lobby ? this.lobby.presenceState() : {};
    for (const [id, metas] of Object.entries(st)) {
      const m = metas[metas.length - 1];
      if (id !== this.uid && m && m.name) out.set(id, { id, name: m.name, car: m.car, status: m.status || 'idle' });
    }
    return out;
  }

  async listPlayers() {
    await this.ready();
    const online = [...this.onlineMap().values()].sort((a, b) => a.name.localeCompare(b.name));
    return [...online, ...BOTS.map((b) => ({ ...b, status: 'idle' }))];
  }

  async search(q) {
    await this.ready();
    const s = String(q || '').trim();
    const on = this.onlineMap();
    let found = [];
    if (this.online && s) {
      const r = await this.sb.from('players').select('id,name,car').ilike('name', `%${s.replace(/[%_]/g, (c) => '\\' + c)}%`).neq('id', this.uid).limit(20);
      found = (r.data || []).map((p) => ({ ...p, status: on.has(p.id) ? on.get(p.id).status : 'offline' }));
    }
    const bots = BOTS.filter((b) => b.name.toLowerCase().includes(s.toLowerCase())).map((b) => ({ ...b, status: 'idle' }));
    return [...found, ...bots];
  }

  /** Challenge a player and wait (up to 30 s) for them to accept. */
  async challenge(id, car, onWait) {
    const bot = BOTS.find((b) => b.id === id);
    if (bot) return { matchId: `local-${Date.now()}`, opponent: bot, startAt: Date.now() + 500, seed: 1 };
    await this.ready();
    const ins = await this.sb.from('challenges').insert({ from_id: this.uid, to_id: id, from_car: car }).select().single();
    if (ins.error) throw new Error(ins.error.message);
    const c = ins.data;
    const other = await this.sb.from('players').select('id,name,car').eq('id', id).single();
    return new Promise((resolve, reject) => {
      let done = false;
      const finish = (fn) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        clearInterval(poll);
        this.sb.removeChannel(ch);
        fn();
      };
      const check = (row) => {
        if (!row || row.id !== c.id) return;
        if (row.status === 'accepted') {
          finish(() => resolve(this.matchFrom(row, { ...other.data, car: row.to_car || (other.data && other.data.car) })));
        } else if (row.status === 'declined' || row.status === 'expired') finish(() => reject(new Error(`${other.data ? other.data.name : 'Player'} declined`)));
      };
      const ch = this.sb.channel(`ch:${c.id}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'challenges', filter: `id=eq.${c.id}` }, (p) => check(p.new)).subscribe();
      const poll = setInterval(async () => {
        const r = await this.sb.from('challenges').select('*').eq('id', c.id).single();
        check(r.data);
      }, 2500);
      const timer = setTimeout(() => finish(() => {
        this.sb.rpc('cancel_challenge', { cid: c.id });
        reject(new Error('No answer'));
      }), 30000);
      this.cancelWait = () => finish(() => {
        this.sb.rpc('cancel_challenge', { cid: c.id });
        reject(new Error('Cancelled'));
      });
      if (onWait) onWait(other.data);
    });
  }

  matchFrom(row, opponent) {
    // Convert the server start time to the local clock.
    const startAt = Date.parse(row.start_at) - this.offset;
    return { matchId: row.id, opponent: { id: opponent.id, name: opponent.name, car: opponent.car, bot: false }, startAt, seed: row.seed };
  }

  listenChallenges() {
    this.inbox = this.sb.channel(`inbox:${this.uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'challenges', filter: `to_id=eq.${this.uid}` }, async (p) => {
        const row = p.new;
        if (row.status !== 'pending') return;
        const from = await this.sb.from('players').select('id,name,car').eq('id', row.from_id).single();
        if (!from.data) return;
        const opp = { ...from.data, car: row.from_car || from.data.car };
        const offer = {
          id: row.id,
          from: opp,
          accept: async (car) => {
            const r = await this.sb.rpc('respond_challenge', { cid: row.id, accept: true, car });
            if (r.error) throw new Error(r.error.message);
            return this.matchFrom(r.data, opp);
          },
          decline: () => this.sb.rpc('respond_challenge', { cid: row.id, accept: false }),
        };
        for (const cb of this.challengeCbs) cb(offer);
      })
      .subscribe();
  }

  onChallenge(cb) {
    this.challengeCbs = [cb];
  }

  matchChannel(matchId) {
    let m = this.matches.get(matchId);
    if (!m) {
      const cbs = [];
      const ch = this.sb.channel(`drag:match:${matchId}`, { config: { broadcast: { self: false } } })
        .on('broadcast', { event: 'p' }, ({ payload }) => {
          if (payload && payload.u !== this.uid) for (const cb of cbs) cb(payload);
        })
        .subscribe();
      m = { ch, cbs, last: 0 };
      this.matches.set(matchId, m);
    }
    return m;
  }

  sendProgress(matchId, s) {
    if (String(matchId).startsWith('local-')) return;
    const m = this.matchChannel(matchId);
    const now = performance.now();
    if (now - m.last < 90) return; // ~10 per second
    m.last = now;
    m.ch.send({ type: 'broadcast', event: 'p', payload: { u: this.uid, t: +s.t.toFixed(3), d: +s.d.toFixed(2), v: +s.v.toFixed(2) } });
  }

  onProgress(matchId, cb) {
    if (String(matchId).startsWith('local-')) return;
    this.matchChannel(matchId).cbs.push(cb);
  }

  async finish(matchId, res) {
    if (String(matchId).startsWith('local-')) return;
    await this.sb.from('results').insert({ match_id: matchId, et: res.et, trap: res.trap, rt: res.rt, jump: !!res.jump });
  }

  leave() {
    for (const m of this.matches.values()) this.sb.removeChannel(m.ch);
    this.matches.clear();
    this.setStatus('idle');
  }
}
