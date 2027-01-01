// Small backend with no packages to install. Node.js 22.13 or newer. Everything it stores is described in schema.json.
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { promisify } from 'node:util'

const HERE = import.meta.dirname
const hash = async (password, salt = randomBytes(16).toString('hex')) => `${salt}:${(await promisify(scrypt)(password, salt, 64)).toString('hex')}`
const matches = async (password, stored) => { const [salt, want] = stored.split(':'); return timingSafeEqual(Buffer.from((await hash(password, salt)).split(':')[1]), Buffer.from(want)) }
const sha = s => createHash('sha256').update(s).digest('hex')
const now = () => new Date().toISOString()
class Problem extends Error { constructor(status, message, fields) { super(message); this.status = status; this.fields = fields } }
const q = n => `"${n}"`

export function createApp({ dir = HERE, database = join(dir, 'data', 'site.db'), secure = process.env.NODE_ENV === 'production', trustProxy = process.env.TRUST_PROXY === '1' } = {}) {
  const schema = JSON.parse(readFileSync(join(dir, 'schema.json'), 'utf8'))
  if (database !== ':memory:') mkdirSync(join(dir, 'data'), { recursive: true })
  const db = new DatabaseSync(database)
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000')
  db.exec(`CREATE TABLE IF NOT EXISTS _staff(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, createdAt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS _sessions(token TEXT PRIMARY KEY, staffId INTEGER NOT NULL REFERENCES _staff(id), endsAt TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS _activity(id INTEGER PRIMARY KEY, at TEXT NOT NULL, who TEXT, kind TEXT NOT NULL, list TEXT, recordId INTEGER, detail TEXT, address TEXT);
    CREATE INDEX IF NOT EXISTS _activity_record ON _activity(list, recordId);
    CREATE TABLE IF NOT EXISTS _settings(key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
  const column = f => ['money', 'number', 'yesno', 'ref'].includes(f.type) ? (f.name === 'weight' ? 'REAL' : 'INTEGER') : 'TEXT'
  for (const e of schema.entities) {
    db.exec(`CREATE TABLE IF NOT EXISTS ${q(e.name)}(id INTEGER PRIMARY KEY, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL, deletedAt TEXT)`)
    const have = db.prepare(`PRAGMA table_info(${q(e.name)})`).all().map(c => c.name)
    for (const f of e.fields) if (!have.includes(f.name)) db.exec(`ALTER TABLE ${q(e.name)} ADD COLUMN ${q(f.name)} ${column(f)}${f.type === 'ref' ? ` REFERENCES ${q(f.to)}(id)` : ''}`)
    if (e.fields.some(f => f.name === 'slug')) db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ${q(e.name + '_slug')} ON ${q(e.name)}(slug) WHERE slug IS NOT NULL`)
  }
  const entity = slug => schema.entities.find(e => e.slug === slug) || (() => { throw new Problem(404, 'Nothing here') })()
  const named = name => schema.entities.find(e => e.name === name)
  const log = (who, kind, e, id, detail, address) => db.prepare('INSERT INTO _activity(at,who,kind,list,recordId,detail,address) VALUES(?,?,?,?,?,?,?)').run(now(), who, kind, e?.slug ?? null, id ?? null, detail ? JSON.stringify(detail) : null, address ?? null)
  const all = fn => { db.exec('BEGIN IMMEDIATE'); try { const r = fn(); db.exec('COMMIT'); return r } catch (x) { db.exec('ROLLBACK'); throw x } }

  // ---- reading and checking values ----
  const out = (e, row, publicOnly) => {
    const r = { id: row.id }
    if (!publicOnly) Object.assign(r, { createdAt: row.createdAt, updatedAt: row.updatedAt, deletedAt: row.deletedAt })
    for (const f of e.fields) { if (publicOnly && f.private) continue; let v = row[f.name]; if (f.type === 'yesno') v = !!v; if (['images', 'items'].includes(f.type)) v = v ? JSON.parse(v) : []; r[f.name] = v ?? null }
    return r
  }
  const titleOf = (e, id, deep = 0) => { const r = id && db.prepare(`SELECT ${q(e.title)} t FROM ${q(e.name)} WHERE id=?`).get(id), f = e.fields.find(f => f.name === e.title); return !r ? null : f.type === 'ref' && deep < 3 && titleOf(named(f.to), r.t, deep + 1) || (f.type !== 'ref' && r.t != null ? String(r.t) : `${e.one} ${id}`) }
  const safeLink = v => /^(https?:\/\/|\/(?!\/)|[\w][\w./ -]*$)/i.test(v)
  function clean(e, body, { partial = false, visitor = false } = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Problem(400, 'Send the fields as JSON')
    const values = {}, bad = {}
    for (const f of e.fields) {
      if (visitor && f.serverOnly) continue
      const given = Object.hasOwn(body, f.name); let v = body[f.name]
      if (!given) { if (!partial && f.required && f.type !== 'items') bad[f.name] = 'Fill this in'; continue }
      if (typeof v === 'string') v = v.trim()
      if (v === '' || v === null || v === undefined) { if (f.required) bad[f.name] = 'Fill this in'; values[f.name] = null; continue }
      const no = m => { bad[f.name] = m }
      if (f.type === 'money' || f.type === 'number') { const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e13) no('Use a number, 0 or more'); else if (f.name !== 'weight' && !Number.isInteger(n)) no('Use a whole number'); values[f.name] = n }
      else if (f.type === 'yesno') values[f.name] = v === true || v === 1 || v === 'true' ? 1 : 0
      else if (f.type === 'choice') { if (!f.options.includes(v)) no(`Choose one of: ${f.options.join(', ')}`); values[f.name] = v }
      else if (f.type === 'ref') { const t = named(f.to), row = Number.isInteger(Number(v)) && db.prepare(`SELECT * FROM ${q(f.to)} WHERE id=? AND deletedAt IS NULL`).get(Number(v)); if (!row || (visitor && !(t.publicRead && visible(t, row)))) no('This choice is no longer there'); values[f.name] = Number(v) }
      else if (f.type === 'images') { const l = Array.isArray(v) ? v : [v]; if (l.length > 30 || l.some(x => typeof x !== 'string' || !safeLink(x))) no('Use uploaded photos or https links'); values[f.name] = JSON.stringify(l) }
      else if (f.type === 'items') { if (visitor) continue; if (!Array.isArray(v)) no('Send a list'); values[f.name] = JSON.stringify(v) }
      else {
        if (typeof v !== 'string' && typeof v !== 'number') { no('Use text'); continue }
        v = String(v); const max = f.type === 'long' ? 20000 : 300
        if (v.length > max) no(`Keep it under ${max} letters`)
        if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) no('Check the email address')
        if (f.type === 'phone' && !/^\+?[\d\s()-]{7,20}$/.test(v)) no('Check the phone number')
        if ((f.type === 'url' || f.type === 'image') && !safeLink(v)) no('Use an https link')
        if (['date', 'datetime'].includes(f.type) && Number.isNaN(Date.parse(v))) no('Check the date')
        values[f.name] = v
      }
    }
    if (Object.keys(bad).length) throw new Problem(422, 'Some fields need a look', bad)
    return values
  }
  const visible = (e, row) => !row.deletedAt && !e.fields.some(f => (f.name === 'active' || f.name === 'available') && !row[f.name]) && row.status !== 'draft' && row.verification !== 'rejected'
  const insert = (e, v) => {
    const t = now(), k = Object.keys(v)
    if (k.includes('slug') && v.slug) v.slug = v.slug.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
    try { return Number(db.prepare(`INSERT INTO ${q(e.name)}(createdAt,updatedAt${k.map(x => ',' + q(x)).join('')}) VALUES(?,?${k.map(() => ',?').join('')})`).run(t, t, ...k.map(x => v[x])).lastInsertRowid) } catch (x) { throw taken(x) }
  }
  const taken = x => /UNIQUE/.test(x.message) ? new Problem(409, 'That web address is used already', { slug: 'Choose another' }) : x
  const firstStatus = (e, v) => { const s = e.fields.find(f => f.name === 'status'); if (s && !v.status) v.status = s.options[0]; return v }

  // ---- visitors ----
  function placeOrder(e, body, address) {
    const goods = named(schema.order.sells), c = body.customer || {}, customer = named('Customer')
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) throw new Problem(422, 'The basket is empty', { items: 'Add something first' })
    return all(() => {
      const lines = new Map()
      for (const i of body.items) { const n = Number(i?.quantity); if (!Number.isInteger(n) || n < 1 || n > 999) throw new Problem(422, 'Check the quantities'); lines.set(Number(i.id), (lines.get(Number(i.id)) || 0) + n) }
      let total = 0; const items = []
      for (const [id, quantity] of lines) {
        const g = Number.isInteger(id) && db.prepare(`SELECT * FROM ${q(goods.name)} WHERE id=?`).get(id)
        if (!g || !visible(goods, g) || g.price == null) throw new Problem(409, 'Something in the basket is no longer sold')
        if ('stock' in g && g.stock != null) { const r = db.prepare(`UPDATE ${q(goods.name)} SET stock=stock-? WHERE id=? AND stock>=?`).run(quantity, id, quantity); if (!r.changes) throw new Problem(409, `Only ${g.stock} left of ${g[goods.title]}`) }
        total += g.price * quantity; items.push({ id, name: g[goods.title], price: g.price, quantity })
      }
      const { items: _, ...rest } = body, v = clean(e, rest, { visitor: true, partial: true })
      if (customer && e.fields.some(f => f.name === 'customerId')) {
        const who = clean(customer, { name: c.name, phone: c.phone, email: c.email })
        if (!who.phone) throw new Problem(422, 'We need a phone number', { phone: 'Fill this in' })
        const same = db.prepare('SELECT id FROM "Customer" WHERE phone=? AND deletedAt IS NULL').get(who.phone)
        v.customerId = same ? same.id : insert(customer, who)
      }
      Object.assign(v, { items: JSON.stringify(items), total }); if (e.fields.some(f => f.name === 'number')) v.number = `${new Date().getFullYear() % 100}-${randomBytes(4).toString('hex').toUpperCase()}`
      const id = insert(e, firstStatus(e, v)); log('visitor', 'create', e, id, { total }, address)
      return { id, number: v.number ?? null, total, status: v.status ?? null }
    })
  }
  // ---- admin ----
  const limit = new Map()
  const slow = (key, max, ms) => { const t = Date.now(), l = (limit.get(key) || []).filter(x => x > t - ms); l.push(t); limit.set(key, l); if (limit.size > 5000) for (const [k, v] of limit) if (v.at(-1) < t - 36e5) limit.delete(k); if (l.length > max) throw new Problem(429, 'Too many tries. Wait a few minutes.') }
  const session = req => { const t = /(?:^|; )session=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1]; return t && db.prepare('SELECT s.token, u.id, u.name, u.email, u.role FROM _sessions s JOIN _staff u ON u.id=s.staffId WHERE s.token=? AND s.endsAt>? AND u.active=1').get(sha(t), now()) }
  const owner = u => { if (u.role !== 'owner') throw new Problem(403, 'Only the owner can do this') }
  const addStaff = async ({ name, email, password, role }) => {
    const bad = {}; if (!name?.trim()) bad.name = 'Fill this in'; if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '')) bad.email = 'Check the email address'; if ((password || '').length < 10) bad.password = 'Use 10 letters or more'; if (!['owner', 'staff'].includes(role)) bad.role = 'Choose owner or staff'
    if (Object.keys(bad).length) throw new Problem(422, 'Some fields need a look', bad)
    try { return Number(db.prepare('INSERT INTO _staff(name,email,password,role,createdAt) VALUES(?,?,?,?,?)').run(name.trim(), email.trim().toLowerCase(), await hash(password), role, now()).lastInsertRowid) } catch (x) { throw /UNIQUE/.test(x.message) ? new Problem(409, 'This email has an account already', { email: 'Already used' }) : x }
  }
  const settings = () => Object.fromEntries(db.prepare('SELECT key,value FROM _settings').all().map(r => [r.key, r.value]))
  const withTitles = (e, r) => { r._titles = {}; for (const f of e.fields) if (f.type === 'ref' && r[f.name]) r._titles[f.name] = titleOf(named(f.to), r[f.name]); return r }

  function list(e, p) {
    const where = [p.get('trash') ? 'deletedAt IS NOT NULL' : 'deletedAt IS NULL'], a = []
    const s = (p.get('search') || '').trim().slice(0, 100)
    if (s) { const cols = e.fields.filter(f => ['text', 'long', 'email', 'phone'].includes(f.type)); const like = '%' + s.replace(/[\\%_]/g, '\\$&') + '%'; const parts = cols.map(f => { a.push(like); return `${q(f.name)} LIKE ? ESCAPE '\\'` }); for (const f of e.fields.filter(f => f.type === 'ref')) { const t = named(f.to); parts.push(`${q(f.name)} IN (SELECT id FROM ${q(t.name)} WHERE ${q(t.title)} LIKE ? ESCAPE '\\')`); a.push(like) } if (parts.length) where.push(`(${parts.join(' OR ')})`) }
    const st = p.get('status'); if (st && e.fields.some(f => f.name === 'status')) { where.push('status=?'); a.push(st) }
    const size = 25, page = Math.max(1, Number.parseInt(p.get('page')) || 1), w = where.join(' AND ')
    const order = e.fields.some(f => f.name === 'position') ? 'position IS NULL, position, id' : 'id DESC'
    return { total: db.prepare(`SELECT count(*) n FROM ${q(e.name)} WHERE ${w}`).get(...a).n, page, size, rows: db.prepare(`SELECT * FROM ${q(e.name)} WHERE ${w} ORDER BY ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`).all(...a).map(r => withTitles(e, out(e, r))) }
  }
  function view(e, row) {
    const linked = schema.entities.flatMap(x => x.fields.filter(f => f.type === 'ref' && f.to === e.name).map(f => { const rows = db.prepare(`SELECT * FROM ${q(x.name)} WHERE ${q(f.name)}=? AND deletedAt IS NULL ORDER BY id DESC LIMIT 50`).all(row.id).map(r => withTitles(x, out(x, r))); return { list: x.slug, label: x.label, rows } })).filter(l => l.rows.length)
    return { record: withTitles(e, out(e, row)), linked, history: db.prepare('SELECT at,who,kind,detail FROM _activity WHERE list=? AND recordId=? ORDER BY id DESC LIMIT 50').all(e.slug, row.id).map(h => ({ ...h, detail: h.detail && JSON.parse(h.detail) })) }
  }
  function today() {
    const waiting = schema.entities.filter(e => e.publicCreate).map(e => { const s = e.fields.find(f => f.name === 'status')?.options[0]; return s ? { list: e.slug, label: e.label, status: s, count: db.prepare(`SELECT count(*) n FROM ${q(e.name)} WHERE status=? AND deletedAt IS NULL`).get(s).n, rows: db.prepare(`SELECT * FROM ${q(e.name)} WHERE status=? AND deletedAt IS NULL ORDER BY id LIMIT 6`).all(s).map(r => withTitles(e, out(e, r))) } : null }).filter(Boolean)
    const pay = named('Payment'); let money = null
    if (pay) { const since = d => new Date(Date.now() - d * 864e5).toISOString(), sum = (a, b) => db.prepare('SELECT coalesce(sum(amount),0) n FROM "Payment" WHERE status=\'paid\' AND deletedAt IS NULL AND coalesce(paidAt,createdAt)>=? AND coalesce(paidAt,createdAt)<?').get(a, b).n; money = { last30: sum(since(30), '9'), before30: sum(since(60), since(30)), pending: db.prepare('SELECT count(*) c, coalesce(sum(amount),0) n FROM "Payment" WHERE status=\'pending\' AND deletedAt IS NULL').get() } }
    return { waiting, money }
  }
  const kinds = { jpg: b => b[0] === 255 && b[1] === 216, png: b => b.subarray(1, 4).toString() === 'PNG', webp: b => b.subarray(8, 12).toString() === 'WEBP', avif: b => b.subarray(4, 12).toString() === 'ftypavif' }

  async function read(req, max = 200_000) { const parts = []; let n = 0; for await (const c of req) { n += c.length; if (n > max) throw new Problem(413, 'That is too big'); parts.push(c) } return Buffer.concat(parts) }
  const body = async req => { if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Problem(415, 'Send JSON'); try { return JSON.parse(await read(req)) } catch (x) { if (x instanceof Problem) throw x; throw new Problem(400, 'That is not valid JSON') } }

  async function api(req, res, url) {
    const m = req.method, parts = url.pathname.slice(5).split('/').filter(Boolean)
    const address = (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress
    const send = (data, status = 200) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(data)) }
    if (m !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new Problem(403, 'This request came from another site')
    const cookie = (v, age) => res.setHeader('set-cookie', `session=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure ? '; Secure' : ''}`)
    if (parts[0] === 'login' && m === 'POST') {
      slow('login ' + address, 10, 9e5); const b = await body(req), email = String(b.email || '').trim().toLowerCase(); slow('login ' + email, 10, 9e5)
      const u = db.prepare('SELECT * FROM _staff WHERE email=? AND active=1').get(email)
      const ok = await matches(String(b.password || ''), u?.password || `${'0'.repeat(32)}:${'0'.repeat(128)}`) && u
      if (!ok) { log(email.slice(0, 100), 'login failed', null, null, null, address); throw new Problem(401, 'Email or password is wrong') }
      const t = randomBytes(32).toString('hex'); db.prepare('DELETE FROM _sessions WHERE endsAt<?').run(now()); db.prepare('INSERT INTO _sessions VALUES(?,?,?)').run(sha(t), u.id, new Date(Date.now() + 7 * 864e5).toISOString())
      log(u.email, 'login', null, null, null, address); cookie(t, 604800); return send({ name: u.name, email: u.email, role: u.role })
    }
    if (parts[0] === 'settings' && m === 'GET') return send(settings())
    if (parts[0] === 'me' || parts[0] === 'logout' || parts[0] === 'admin') {
      const u = session(req); if (!u) throw new Problem(401, 'Please sign in')
      if (parts[0] === 'me') return send({ name: u.name, email: u.email, role: u.role, schema })
      if (parts[0] === 'logout' && m === 'POST') { db.prepare('DELETE FROM _sessions WHERE token=?').run(u.token); log(u.email, 'logout', null, null, null, address); cookie('', 0); return send({ ok: true }) }
      const [, what, idText, extra] = parts
      if (what === 'today') return send(today())
      if (what === 'activity') { const k = url.searchParams.get('kind'), page = Math.max(1, Number.parseInt(url.searchParams.get('page')) || 1); if (k === 'login') owner(u); const w = k === 'login' ? "kind IN ('login','login failed','logout')" : "kind NOT IN ('login','login failed','logout')"; return send({ total: db.prepare(`SELECT count(*) n FROM _activity WHERE ${w}`).get().n, page, size: 50, rows: db.prepare(`SELECT * FROM _activity WHERE ${w} ORDER BY id DESC LIMIT 50 OFFSET ?`).all((page - 1) * 50).map(r => ({ ...r, title: r.list && schema.entities.some(e => e.slug === r.list) ? titleOf(entity(r.list), r.recordId) : null, detail: r.detail && JSON.parse(r.detail) })) }) }
      if (what === 'settings' && m === 'PUT') { owner(u); const b = await body(req); for (const [k, v] of Object.entries(b)) { if (!/^[a-z][a-zA-Z0-9]{0,40}$/.test(k) || typeof v !== 'string' || v.length > 5000) throw new Problem(422, 'Check the settings', { [k.slice(0, 40)]: 'Use text' }); db.prepare('INSERT INTO _settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value').run(k, v) } log(u.email, 'settings', null, null, { changed: Object.keys(b) }, address); return send(settings()) }
      if (what === 'upload' && m === 'POST') { const b = await read(req, 8_000_000), type = Object.keys(kinds).find(k => kinds[k](b)); if (!type) throw new Problem(415, 'Use a JPG, PNG, WebP or AVIF photo'); mkdirSync(join(dir, 'uploads'), { recursive: true }); const f = `${randomBytes(12).toString('hex')}.${type}`; writeFileSync(join(dir, 'uploads', f), b); log(u.email, 'upload', null, null, { file: f }, address); return send({ url: `/uploads/${f}` }, 201) }
      if (what === 'staff') {
        owner(u); if (m === 'GET') return send({ rows: db.prepare('SELECT id,name,email,role,active,createdAt,(SELECT max(at) FROM _activity WHERE who=email AND kind=\'login\') lastLogin FROM _staff ORDER BY id').all() })
        const b = await body(req)
        if (m === 'POST') { const id = await addStaff(b); log(u.email, 'staff added', null, null, { email: b.email }, address); return send({ id }, 201) }
        if (m === 'PATCH') { const id = Number(idText), t = db.prepare('SELECT * FROM _staff WHERE id=?').get(id); if (!t) throw new Problem(404, 'Nobody here'); const role = b.role ?? t.role, active = b.active === undefined ? t.active : b.active ? 1 : 0; if (!['owner', 'staff'].includes(role)) throw new Problem(422, 'Choose owner or staff'); if (t.role === 'owner' && t.active && (role !== 'owner' || !active) && db.prepare("SELECT count(*) n FROM _staff WHERE role='owner' AND active=1").get().n < 2) throw new Problem(409, 'The site needs at least one owner'); if (b.password !== undefined && String(b.password).length < 10) throw new Problem(422, 'Use 10 letters or more', { password: 'Use 10 letters or more' }); db.prepare('UPDATE _staff SET role=?, active=?, password=? WHERE id=?').run(role, active, b.password ? await hash(String(b.password)) : t.password, id); if (!active || b.password) db.prepare('DELETE FROM _sessions WHERE staffId=?').run(id); log(u.email, 'staff changed', null, null, { email: t.email, role, active: !!active }, address); return send({ ok: true }) }
        throw new Problem(405, 'Not possible here')
      }
      const e = entity(what)
      if (!idText) {
        if (m === 'GET') return send(list(e, url.searchParams))
        if (m === 'POST') { const v = firstStatus(e, clean(e, await body(req))), id = insert(e, v); log(u.email, 'create', e, id, null, address); return send({ id }, 201) }
      } else {
        const id = Number(idText), row = Number.isInteger(id) && db.prepare(`SELECT * FROM ${q(e.name)} WHERE id=?`).get(id); if (!row) throw new Problem(404, 'This record is gone')
        if (m === 'GET') return send(view(e, row))
        if (m === 'PATCH') {
          const v = clean(e, await body(req), { partial: true }), k = Object.keys(v).filter(x => (v[x] ?? null) !== (row[x] ?? null))
          if (e.name === 'Payment' && v.status === 'paid' && !row.paidAt && !v.paidAt) { v.paidAt = now(); if (!k.includes('paidAt')) k.push('paidAt') }
          if (k.length) { all(() => {
            try { db.prepare(`UPDATE ${q(e.name)} SET updatedAt=?${k.map(x => `,${q(x)}=?`).join('')} WHERE id=?`).run(now(), ...k.map(x => v[x]), id) } catch (x) { throw taken(x) }
            if (schema.order?.entity === e.name && v.status === 'cancelled' && row.status !== 'cancelled') { const g = named(schema.order.sells); if (g.fields.some(f => f.name === 'stock')) for (const i of JSON.parse(row.items || '[]')) db.prepare(`UPDATE ${q(g.name)} SET stock=stock+? WHERE id=? AND stock IS NOT NULL`).run(i.quantity, i.id) }
            log(u.email, 'edit', e, id, Object.fromEntries(k.map(x => [x, [row[x] ?? null, v[x]]])), address)
          }) }
          return send(view(e, db.prepare(`SELECT * FROM ${q(e.name)} WHERE id=?`).get(id)))
        }
        if (m === 'POST' && extra === 'restore') { db.prepare(`UPDATE ${q(e.name)} SET deletedAt=NULL WHERE id=?`).run(id); log(u.email, 'restore', e, id, null, address); return send({ ok: true }) }
        if (m === 'DELETE') {
          if (url.searchParams.get('forever')) { owner(u); if (!row.deletedAt) throw new Problem(409, 'Move it to the bin first'); try { db.prepare(`DELETE FROM ${q(e.name)} WHERE id=?`).run(id) } catch { throw new Problem(409, 'Other records still point to this one') } log(u.email, 'delete for good', e, id, { title: row[e.title] }, address) }
          else { db.prepare(`UPDATE ${q(e.name)} SET deletedAt=? WHERE id=?`).run(now(), id); log(u.email, 'delete', e, id, null, address) }
          return send({ ok: true })
        }
      }
      throw new Problem(405, 'Not possible here')
    }
    const e = entity(parts[0])
    if (m === 'GET' && e.publicRead) {
      if (parts[1]) { const row = db.prepare(`SELECT * FROM ${q(e.name)} WHERE ${/^\d+$/.test(parts[1]) ? 'id' : e.fields.some(f => f.name === 'slug') ? 'slug' : 'id'}=?`).get(decodeURIComponent(parts[1])); if (!row || !visible(e, row)) throw new Problem(404, 'Nothing here'); return send(out(e, row, true)) }
      const order = e.fields.some(f => f.name === 'position') ? 'position IS NULL, position, id' : 'id DESC'
      return send(db.prepare(`SELECT * FROM ${q(e.name)} WHERE deletedAt IS NULL ORDER BY ${order} LIMIT 500`).all().filter(r => visible(e, r)).map(r => out(e, r, true)))
    }
    if (m === 'POST' && e.publicCreate) {
      slow('form ' + address, 20, 6e5); const b = await body(req)
      if (b.website) return send({ ok: true }, 201) // hidden field that only bots fill
      if (schema.order?.entity === e.name) return send(placeOrder(e, b, address), 201)
      const v = firstStatus(e, clean(e, b, { visitor: true })), id = insert(e, v); log('visitor', 'create', e, id, null, address); return send({ id, status: v.status ?? null }, 201)
    }
    throw new Problem(404, 'Nothing here')
  }

  const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.pdf': 'application/pdf', '.mp4': 'video/mp4' }
  function files(req, res, url) {
    let path; try { path = normalize(decodeURIComponent(url.pathname)) } catch { throw new Problem(400, 'Bad address') }
    const first = path.split(sep)[1], root = first === 'admin' || first === 'uploads' ? dir : join(dir, 'public')
    let f = join(root, path); if (!f.startsWith(root + sep) && f !== root) throw new Problem(404, 'Nothing here')
    if (path.includes(sep + '.')) throw new Problem(404, 'Nothing here')
    if (existsSync(f) && statSync(f).isDirectory()) { if (!url.pathname.endsWith('/')) { res.writeHead(301, { location: url.pathname.replace(/^\/+/, '/') + '/' }); return res.end() } f = join(f, 'index.html') }
    if (!existsSync(f) && existsSync(f + '.html')) f += '.html'
    if (!existsSync(f)) { const nf = join(dir, 'public', '404.html'); res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }); return res.end(existsSync(nf) ? readFileSync(nf) : 'Page not found') }
    res.writeHead(200, { 'content-type': TYPES[extname(f).toLowerCase()] || 'application/octet-stream', 'cache-control': first === 'uploads' ? 'public, max-age=31536000, immutable' : 'no-cache' })
    req.method === 'HEAD' ? res.end() : createReadStream(f).pipe(res)
  }
  const server = createServer(async (req, res) => {
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('x-frame-options', 'SAMEORIGIN'); res.setHeader('referrer-policy', 'strict-origin-when-cross-origin')
    try {
      const url = new URL(req.url, 'http://x')
      if (url.pathname.startsWith('/api/')) await api(req, res, url)
      else if (['GET', 'HEAD'].includes(req.method)) files(req, res, url)
      else throw new Problem(405, 'Not possible here')
    } catch (x) {
      if (!(x instanceof Problem)) console.error(x)
      if (res.headersSent) return res.destroy()
      res.writeHead(x.status || 500, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify({ error: x instanceof Problem ? x.message : 'Something broke on our side. Try again.', fields: x.fields }))
    }
  })
  return { server, db, schema, addStaff, insert, named }
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const app = createApp()
  if (process.argv[2] === 'setup') {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const name = await rl.question('Your name: '), email = await rl.question('Email: '), password = await rl.question('Password (10 letters or more): '); rl.close()
    try { await app.addStaff({ name, email, password, role: 'owner' }); console.log('Done. Run "npm start" and open /admin/') } catch (x) { console.error(x.message, x.fields || ''); process.exitCode = 1 }
  } else {
    const port = Number(process.env.PORT) || 4000
    app.server.listen(port, () => { console.log(`Site  http://localhost:${port}\nAdmin http://localhost:${port}/admin/`); if (!app.db.prepare('SELECT 1 FROM _staff').get()) console.log('No admin yet. Run: npm run setup') })
  }
}
