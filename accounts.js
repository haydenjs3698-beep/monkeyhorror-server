// Accounts, ranks and one-time codes. Everything permanent lives in the database (Upstash Redis), because a free server forgets when it sleeps.
const crypto = require('crypto');
const LEVEL = { staff: 2, moderator: 3, developer: 4, administrator: 5, owner: 6 }, ERA = 2; // raising ERA cancels every rank and code made before it. VIPs stay.
// The two owner codes, stored scrambled so nobody reading this file can work them out. Each belongs to one account at a time.
const SALT = '03acce721a0e5fded9165de02ae8ce09', OWNERS = ["fe6e177befcd07d5cf1c1da46b0313d306a44445e007f0bae98798e04913ec17", "7ec5877f4f285a7badb3b62e6be2edab516bca389f177b89c5de14ccbc73182b"];
const VIP_BANANAS = 10000, A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const URL_ = process.env.UPSTASH_REDIS_REST_URL, TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN, KEY = loadKey(process.env.PASS_KEY);
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function loadKey(b) { try { return crypto.createPrivateKey({ key: Buffer.from(b || '', 'base64'), format: 'der', type: 'pkcs8' }); } catch { return null; } }
const ready = () => !!(URL_ && TOKEN && KEY);
async function db(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { authorization: 'Bearer ' + TOKEN, 'content-type': 'application/json' }, body: JSON.stringify(cmd), signal: AbortSignal.timeout(8000) });
  const j = await r.json(); if (!r.ok || j.error) throw new Error('database'); return j.result;
}
const sign = t => crypto.sign('sha256', Buffer.from(t), KEY).toString('hex');
let line = Promise.resolve(); // changes happen strictly one at a time
const oneAtATime = f => { const p = line.then(f, f); line = p.catch(() => {}); return p; };
const tries = new Map(); setInterval(() => tries.clear(), 600000).unref();
const tooMany = (k, n) => { tries.set(k, (tries.get(k) || 0) + 1); return tries.get(k) > n; };
const blank = () => ({ rank: '', vip: false, name: '', gifts: {}, era: ERA });
const open = s => { const a = { ...blank(), era: 1, ...JSON.parse(s) }; if (a.era !== ERA) { a.rank = ''; a.era = ERA; } return a; };
const load = async id => { const s = await db('GET', 'acct:' + id); return s ? open(s) : blank(); };
const level = a => Object.hasOwn(LEVEL, a.rank) ? LEVEL[a.rank] : 0;
// what the player's own headset is told. The card is signed, so editing the save file can't fake a rank.
const view = (id, a) => ({ ok: true, acct: id, rank: a.rank, level: level(a), vip: a.vip, card: sign(`card${ERA}|${id}|${level(a)}|${a.vip ? 1 : 0}`), gifts: Object.entries(a.gifts).filter(([, g]) => !g.taken).map(([k, g]) => ({ id: k, bananas: g.bananas })) });

const giveVip = a => { a.vip = true; if (!a.gifts['vip-welcome']) a.gifts['vip-welcome'] = { bananas: VIP_BANANAS, taken: false }; };
const owner = async id => level(await load(id)) === LEVEL.owner;
const links = new Map(); // short codes that sign a PC in
let rooms = { say: () => 0, count: () => 0 };

const api = {
  async login(id, b) { return view(id, await load(id)); },
  // proof for a room's host, good for one question from one host in one room
  async pass(id, b) {
    const room = String(b.room), nonce = String(b.nonce), dev = String(b.dev);
    if (!/^[A-Z0-9]{3,6}$/.test(room) || !/^[0-9a-f]{64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(dev)) return { ok: false, why: 'bad' };
    const a = await load(id); return { ok: true, level: level(a), vip: a.vip, sig: sign(`pass${ERA}|${room}|${nonce}|${dev}|${level(a)}|${a.vip ? 1 : 0}`) };
  },
  async redeem(id, b, ip) {
    if (tooMany('r' + ip, 60) || tooMany('r' + id, 15)) return { ok: false, why: 'slow' };
    const code = norm(b.code), h = sha('mhb2-code' + ERA + ':' + code), name = norm(b.name).slice(0, 14);
    if (code.length < 8) return { ok: false, why: 'bad' };
    const a = await load(id);
    if (code.length === 14 && OWNERS.includes(crypto.scryptSync(code, Buffer.from(SALT, 'hex'), 32).toString('hex'))) { // owner code: full control, and VIP too
      const who = await db('SET', 'claim' + ERA + ':' + h, id, 'NX') ? id : await db('GET', 'claim' + ERA + ':' + h);
      if (who !== id) { // the same code on a new headset or after a reinstall: the role moves here and leaves the old account
        const o = await load(who); o.rank = ''; o.vip = false; await db('MSET', 'acct:' + who, JSON.stringify(o), 'claim' + ERA + ':' + h, id);
      }
      const again = a.rank === 'owner'; a.rank = 'owner'; a.name = name; giveVip(a); await db('MSET', 'acct:' + id, JSON.stringify(a)); await db('SADD', 'members', id); return { ...view(id, a), got: 'owner', again };
    }
    const raw = await db('GET', 'code' + ERA + ':' + h); if (!raw) return { ok: false, why: 'bad' };
    const c = JSON.parse(raw); if (c.used && c.used !== id) return { ok: false, why: 'used' };
    if (c.used === id) return { ...view(id, a), got: c.rank, again: true };
    if (c.rank === 'vip' ? a.vip : level(a) >= LEVEL[c.rank]) return { ok: false, why: 'have' }; // keep the code for somebody else
    const first = await db('SET', 'claim' + ERA + ':' + h, id, 'NX'); // the database lets exactly one account through, ever
    if (!first && await db('GET', 'claim' + ERA + ':' + h) !== id) return { ok: false, why: 'used' };
    if (c.rank === 'vip') giveVip(a); else a.rank = c.rank;
    a.name = name; c.used = id; c.at = Date.now();
    await db('MSET', 'acct:' + id, JSON.stringify(a), 'code' + ERA + ':' + h, JSON.stringify(c)); // both or neither
    await db('SADD', 'members', id); return { ...view(id, a), got: c.rank };
  },
  // a player reports another. Moderators and up can read the last hundred
  async report(id, b, ip) {
    if (tooMany('t' + ip, 30) || tooMany('t' + id, 12)) return { ok: false, why: 'slow' };
    const clean = (s, n) => String(s || '').replace(/[^A-Za-z0-9 ]/g, '').slice(0, n);
    if (!/^[0-9a-f]{64}$/.test(String(b.who)) || b.who === id) return { ok: false, why: 'bad' };
    await db('LPUSH', 'reports', JSON.stringify({ who: b.who, name: clean(b.name, 14), why: clean(b.why, 24), by: clean(b.by, 14), room: clean(b.room, 6), at: Date.now() }));
    await db('LTRIM', 'reports', 0, 99); return { ok: true };
  },
  async reports(id) {
    if (level(await load(id)) < 3) return { ok: false, why: 'owner' };
    const L = (await db('LRANGE', 'reports', 0, 99) || []).map(x => JSON.parse(x)), m = t => { const s = Math.max(1, Math.round((Date.now() - t) / 60000)); return s < 60 ? s + ' min ago' : s < 1440 ? Math.round(s / 60) + ' h ago' : Math.round(s / 1440) + ' days ago'; };
    return { ok: true, list: L.map(q => ({ ...q, ago: m(q.at) })) };
  },
  // a player deletes their account: rank, VIP, gifts, name and any reports about them. A code they used stays used
  async forget(id, b, ip) {
    if (tooMany('f' + ip, 20)) return { ok: false, why: 'slow' };
    await db('DEL', 'acct:' + id); await db('SREM', 'members', id);
    for (const x of await db('LRANGE', 'reports', 0, 99) || []) if (JSON.parse(x).who === id) await db('LREM', 'reports', 0, x);
    return { ok: true };
  },
  // the headset says "saved" only after the bananas are safely in its save file
  async took(id, b) { const a = await load(id), g = a.gifts[String(b.gift)]; if (g && !g.taken) { g.taken = true; await db('SET', 'acct:' + id, JSON.stringify(a)); } return { ok: true }; },
  async gen(id, b) {
    if (!await owner(id)) return { ok: false, why: 'owner' }; if (tooMany('g' + id, 60)) return { ok: false, why: 'slow' };
    const rank = String(b.rank); if (rank !== 'vip' && !Object.hasOwn(LEVEL, rank)) return { ok: false, why: 'bad' };
    let code = ''; while (code.length < 10) code += A[crypto.randomInt(A.length)];
    const h = sha('mhb2-code' + ERA + ':' + code); await db('SET', 'code' + ERA + ':' + h, JSON.stringify({ rank, by: id, made: Date.now(), used: '' })); return { ok: true, code, rank };
  },
  async members(id) {
    if (!await owner(id)) return { ok: false, why: 'owner' };
    const ids = await db('SMEMBERS', 'members'), all = ids.length ? await db('MGET', ...ids.map(i => 'acct:' + i)) : [];
    return { ok: true, list: ids.map((i, n) => ({ i, a: all[n] ? open(all[n]) : blank() })).filter(x => x.a.rank || x.a.vip).map(({ i, a }) => ({ id: i, name: a.name || '?', rank: a.rank, vip: a.vip })) };
  },
  async remove(id, b) {
    if (!await owner(id)) return { ok: false, why: 'owner' }; const who = String(b.who); if (!/^[0-9a-f]{64}$/.test(who) || who === id) return { ok: false, why: 'bad' };
    const a = await load(who); if (a.rank === 'owner' && b.what !== 'vip') return { ok: false, why: 'peer' }; if (b.what === 'vip') a.vip = false; else a.rank = ''; await db('SET', 'acct:' + who, JSON.stringify(a)); return { ok: true };
  },
  // an owner gives a role to somebody in the room: no code to type. Up or down, but never over another owner
  async grant(id, b) {
    if (!await owner(id)) return { ok: false, why: 'owner' }; if (tooMany('g' + id, 60)) return { ok: false, why: 'slow' };
    const who = String(b.who), rank = String(b.rank); if (!/^[0-9a-f]{64}$/.test(who) || who === id || (rank !== 'vip' && !Object.hasOwn(LEVEL, rank))) return { ok: false, why: 'bad' };
    const a = await load(who); if (rank !== 'vip' && a.rank === 'owner') return { ok: false, why: 'peer' };
    if (rank === 'vip') giveVip(a); else a.rank = rank; a.name = norm(b.name).slice(0, 14) || a.name;
    await db('SET', 'acct:' + who, JSON.stringify(a)); await db('SADD', 'members', who); return { ok: true, rank: a.rank, vip: a.vip };
  },
  // a message to every open online room at once
  async say(id, b) {
    if (!await owner(id)) return { ok: false, why: 'owner' }; if (tooMany('s' + id, 40)) return { ok: false, why: 'slow' };
    const text = String(b.text || '').replace(/[^\x20-\x7e]/g, '').trim().slice(0, 120); if (!text) return { ok: false, why: 'bad' };
    return { ok: true, rooms: rooms.say(text) };
  },
  // the headset asks for a short code, the PC types it in within ten minutes
  async link(id) {
    if (!await owner(id)) return { ok: false, why: 'owner' }; for (const [k, l] of links) if (l.id === id || l.till < Date.now()) links.delete(k);
    let code = ''; while (code.length < 8) code += A[crypto.randomInt(A.length)]; links.set(code, { id, till: Date.now() + 600000 }); return { ok: true, code };
  },
};
const PC = ['gen', 'members', 'remove', 'say']; // what the PC page may do
const cookie = q => (/(?:^|; )mhb=([0-9a-f]{64})/.exec(q.headers.cookie || '') || [])[1];
module.exports = (req, res, ip) => {
  const send = (o, more = {}) => { res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...more }); res.end(JSON.stringify(o)); };
  const name = req.url.slice(5), f = Object.hasOwn(api, name) ? api[name] : null; let body = '';
  const web = name === 'pclogin' || name === 'pclogout';
  if ((!f && !web) || req.method !== 'POST') return send({ ok: false, why: 'bad' });
  if (!ready()) return send({ ok: false, why: 'setup' });
  if (tooMany('a' + ip, 600)) return send({ ok: false, why: 'slow' });
  req.on('data', d => { body += d; if (body.length > 4000) req.destroy(); });
  req.on('end', async () => {
    let b; try { b = JSON.parse(body); } catch { return send({ ok: false, why: 'bad' }); }
    if (!b || typeof b !== 'object') return send({ ok: false, why: 'bad' });
    try {
      if (web || b.pc) { // from the web page: signed in by a private cookie, never by the headset's secret
        if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return send({ ok: false, why: 'bad' });
        if (name === 'pclogin') {
          if (tooMany('p' + ip, 10) || tooMany('pc', 200)) return send({ ok: false, why: 'slow' });
          const l = links.get(norm(b.code)); if (!l || l.till < Date.now() || !await owner(l.id)) return send({ ok: false, why: 'bad' });
          links.delete(norm(b.code)); const t = crypto.randomBytes(32).toString('hex'); await db('SET', 'pc:' + sha(t), l.id, 'EX', 2592000);
          return send({ ok: true }, { 'set-cookie': `mhb=${t}; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=2592000` });
        }
        const t = cookie(req), who = t ? await db('GET', 'pc:' + sha(t)) : null;
        if (name === 'pclogout') { if (t) await db('DEL', 'pc:' + sha(t)); return send({ ok: true }, { 'set-cookie': 'mhb=; HttpOnly; Secure; SameSite=Strict; Path=/api; Max-Age=0' }); }
        if (!who || !PC.includes(name)) return send({ ok: false, why: 'signin' });
        return send(await (name === 'members' ? f(who, b, ip) : oneAtATime(() => f(who, b, ip))));
      }
    } catch (e) { return send({ ok: false, why: 'busy' }); }
    if (!/^[0-9a-f]{64}$/.test(String(b.secret))) return send({ ok: false, why: 'bad' });
    const id = sha('acct:' + b.secret); // the headset's secret is never stored, only its fingerprint
    try { send(await (['login', 'pass', 'members'].includes(name) ? f(id, b, ip) : oneAtATime(() => f(id, b, ip)))); } catch (e) { send({ ok: false, why: 'busy' }); }
  });
};
module.exports.ready = ready;
module.exports.rooms = r => { rooms = r; };
