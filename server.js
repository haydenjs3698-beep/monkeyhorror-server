// Scary Monkey online server. Passes messages between the player who opened a room and the friends who join it by code.
// Players only ever connect here, so nobody can see anyone else's home address. Nothing is stored.
const http = require('http'), { WebSocketServer } = require('ws');
const MAX_GUESTS = 19, MAX_ROOMS = 200, MAX_PER_IP = 24, VOICE = 0x7fffffff, accounts = require('./accounts'), info = require('./pages'), rooms = new Map(), perIp = new Map(), misses = new Map();
const page = require('fs').readFileSync(require('path').join(__dirname, 'owner.html'));
const web = http.createServer((q, r) => {
  if (q.url.startsWith('/api/')) return accounts(q, r, address(q));
  if (q.url === '/owner') { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'" }); return r.end(page); }
  const text = q.url === '/status' ? null : info(q.url);
  if (text) { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' }); return r.end(text); }
  r.writeHead(200, { 'content-type': 'text/plain' }); r.end(`Scary Monkey server is running. Rooms open: ${rooms.size}. Codes and VIP: ${accounts.ready() ? 'ready' : 'not set up yet'}\n`);
});
const wss = new WebSocketServer({ server: web, maxPayload: 65536 });
const address = q => String(q.headers['x-forwarded-for'] || q.socket.remoteAddress).split(',')[0].trim();
const say = (w, o) => { if (w.readyState === 1) w.send(JSON.stringify(o)); };
const no = (w, why) => { w.done = true; say(w, { t: why }); setTimeout(() => w.close(), 1500); }; // give the answer time to arrive before hanging up
const pass = (w, b) => { if (w.readyState === 1 && w.bufferedAmount < 1e6) w.send(b); };

wss.on('connection', (ws, req) => {
  const ip = address(req);
  perIp.set(ip, (perIp.get(ip) || 0) + 1); ws.alive = true; ws.count = 0;
  const hello = setTimeout(() => { if (!ws.room) ws.terminate(); }, 10000);
  ws.on('pong', () => ws.alive = true); ws.on('error', () => {});
  if (perIp.get(ip) > MAX_PER_IP) ws.close();
  ws.on('message', (data, binary) => {
    ws.alive = true;
    if (++ws.count > 1500) return ws.terminate(); // flooding: reset every 2 seconds below
    if (!binary) return control(ws, data, ip);
    const room = ws.room; if (!room || data.length < 5) return;
    const to = data.readInt32LE(0);
    if (to === VOICE) { // talking: straight to the players in earshot, and only ever inside this room
      const n = data[4], end = 5 + n * 4; if (n > 19 || data.length < end + 1 || data.length > end + 1200 || room.quiet.has(ws.id)) return;
      const out = Buffer.allocUnsafe(8 + data.length - end); out.writeInt32LE(VOICE, 0); out.writeInt32LE(ws.id, 4); data.copy(out, 8, end);
      for (let i = 0; i < n; i++) { const id = data.readInt32LE(5 + i * 4), w = id === 1 ? room.host : room.guests.get(id); if (w && w !== ws) pass(w, out); }
      return;
    }
    if (ws === room.host) { data.writeInt32LE(1, 0); // the host may talk to one guest, all of them, or all but one
      if (to > 0) { const g = room.guests.get(to); if (g) pass(g, data); }
      else for (const [id, g] of room.guests) if (id !== -to) pass(g, data);
    } else { data.writeInt32LE(ws.id, 0); pass(room.host, data); } // guests reach only the host, under their real number
  });
  ws.on('close', () => {
    clearTimeout(hello); const n = perIp.get(ip) - 1; n > 0 ? perIp.set(ip, n) : perIp.delete(ip); const room = ws.room; if (!room) return;
    if (ws === room.host) { if (rooms.get(room.code) === room) rooms.delete(room.code); for (const g of room.guests.values()) g.close(); }
    else if (room.guests.delete(ws.id)) say(room.host, { t: 'gone', id: ws.id });
  });
});
function control(ws, data, ip) {
  if (ws.done) return;
  let m; try { m = JSON.parse(data); } catch { return ws.terminate(); }
  if (!m || typeof m !== 'object') return ws.terminate();
  if (ws.room) {
    if (m.t === 'quiet' && ws === ws.room.host && Array.isArray(m.ids)) ws.room.quiet = new Set(m.ids.slice(0, 40)); // muted by staff
    if (m.t === 'kick' && ws === ws.room.host) { const g = ws.room.guests.get(m.id); if (g) g.close(); } return; }
  const code = String(m.code || ''); if (!/^[A-Z0-9]{3,6}$/.test(code)) return ws.terminate();
  if (m.t === 'host') {
    const key = String(m.key || ''), old = rooms.get(code);
    if (old) { if (!key || old.key !== key) return no(ws, 'taken'); rooms.delete(code); old.host.terminate(); for (const g of old.guests.values()) g.close(); }
    if (rooms.size >= MAX_ROOMS) return no(ws, 'busy');
    ws.room = { code, key, host: ws, guests: new Map(), quiet: new Set() }; ws.id = 1; rooms.set(code, ws.room); say(ws, { t: 'ready', id: 1 });
  } else if (m.t === 'join') {
    const room = rooms.get(code), bad = misses.get(ip) || 0;
    if (bad > 30) return no(ws, 'slow'); // stops people guessing codes
    if (!room) { misses.set(ip, bad + 1); return no(ws, 'none'); }
    if (room.guests.size >= MAX_GUESTS) return no(ws, 'full');
    do { ws.id = 2 + Math.floor(Math.random() * 2147483000); } while (room.guests.has(ws.id));
    ws.room = room; room.guests.set(ws.id, ws); say(ws, { t: 'ready', id: ws.id }); say(room.host, { t: 'peer', id: ws.id });
  } else ws.terminate();
}
setInterval(() => { for (const w of wss.clients) w.count = 0; }, 2000);
setInterval(() => { for (const w of wss.clients) { if (!w.alive) { w.terminate(); continue; } w.alive = false; w.ping(); } }, 20000);
setInterval(() => misses.clear(), 600000);
accounts.rooms({ say: text => { for (const r of rooms.values()) say(r.host, { t: 'say', text }); return rooms.size; } });
web.listen(process.env.PORT || 10000, '0.0.0.0', () => console.log('ready'));
