import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createApp } from './server.js'
let base, app, cookie
const call = async (path, { method = 'GET', body, as = cookie, headers = {} } = {}) => { const r = await fetch(base + path, { method, headers: { ...(as && { cookie: as }), ...(body && { 'content-type': 'application/json' }), ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, set: r.headers.get('set-cookie'), data: await r.json() } }
const sample = (e, n = 1) => Object.fromEntries(e.fields.filter(f => f.type !== 'ref' && f.type !== 'items').map(f => [f.name, { money: 5000, number: 5, yesno: true, choice: f.options?.at(f.options.includes('published') ? 1 : 0), date: '2027-01-10', datetime: '2027-01-10T09:00:00Z', time: '10:00', email: 'a@b.co', phone: '9000000001', url: 'https://x.org', image: '/uploads/a.jpg', images: ['/uploads/a.jpg'] }[f.type] ?? `${f.name} ${n}`]))
before(async () => { app = createApp({ database: ':memory:' }); await app.addStaff({ name: 'O', email: 'o@x.co', password: 'long-enough-1', role: 'owner' }); await app.addStaff({ name: 'S', email: 's@x.co', password: 'long-enough-1', role: 'staff' }); await new Promise(r => app.server.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${app.server.address().port}`; cookie = (await call('/api/login', { method: 'POST', body: { email: 'o@x.co', password: 'long-enough-1' }, as: null })).set.split(';')[0] })
after(() => app.server.close())
test('the admin is closed without a login', async () => { assert.equal((await call('/api/admin/today', { as: null })).status, 401); assert.equal((await call('/api/login', { method: 'POST', body: { email: 'o@x.co', password: 'wrong' }, as: null })).status, 401); assert.equal((await call('/api/admin/today', { headers: { cookie: 'session=' + 'a'.repeat(64) }, as: null })).status, 401) })
test('every list can be added to, viewed, edited, deleted and put back', async () => {
  for (const [i, e] of app.schema.entities.entries()) {
    const a = await call(`/api/admin/${e.slug}`, { method: 'POST', body: sample(e, i) }); assert.equal(a.status, 201, e.name + JSON.stringify(a.data)); const at = `/api/admin/${e.slug}/${a.data.id}`
    assert.equal((await call(at)).data.record.id, a.data.id)
    const f = e.fields.find(f => f.type === 'text'); if (f) { assert.equal((await call(at, { method: 'PATCH', body: { [f.name]: 'changed' } })).data.record[f.name], 'changed'); assert.equal((await call(at)).data.history[0].kind, 'edit'); assert.equal((await call(`/api/admin/${e.slug}?search=chang`)).data.total, 1) }
    assert.equal((await call(at + '?forever=1', { method: 'DELETE' })).status, 409); assert.equal((await call(at, { method: 'DELETE' })).status, 200); assert.equal((await call(`/api/admin/${e.slug}`)).data.total, 0); assert.equal((await call(`/api/admin/${e.slug}?trash=1`)).data.total, 1); await call(at + '/restore', { method: 'POST', body: {} }); assert.equal((await call(`/api/admin/${e.slug}`)).data.total, 1)
  }
})
test('visitors see only public lists and no private fields', async () => {
  for (const e of app.schema.entities) { const r = await call('/api/' + e.slug, { as: null }); assert.equal(r.status, e.publicRead ? 200 : 404, e.name); if (e.publicRead) for (const row of r.data) for (const f of e.fields) if (f.private) assert.equal(f.name in row, false) }
})
test('visitors cannot set a status, and bad input is explained', async () => {
  for (const e of app.schema.entities.filter(e => e.publicCreate && app.schema.order?.entity !== e.name)) { const s = e.fields.find(f => f.name === 'status'); const r = await call('/api/' + e.slug, { method: 'POST', as: null, body: { ...sample(e), status: s?.options.at(-1) } }); assert.equal(r.status, 201, e.name + JSON.stringify(r.data)); if (s) assert.equal(r.data.status, s.options[0]); assert.equal((await call('/api/' + e.slug, { method: 'POST', as: null, body: {} })).status, 422) }
})
test('orders use the price in the database and the stock that is there', async t => {
  if (!app.schema.order) return t.skip('this site has no basket')
  const goods = app.named(app.schema.order.sells), order = app.named(app.schema.order.entity), g = (await call(`/api/admin/${goods.slug}`, { method: 'POST', body: sample(goods, 99) })).data.id, customer = { name: 'Ravi', phone: '9000000002' }
  const r = await call('/api/' + order.slug, { method: 'POST', as: null, body: { customer, address: 'Lake Road', total: 1, items: [{ id: g, quantity: 2, price: 1 }] } }); assert.equal(r.status, 201, JSON.stringify(r.data)); assert.equal(r.data.total, 10000)
  if (goods.fields.some(f => f.name === 'stock')) { assert.equal((await call('/api/' + order.slug, { method: 'POST', as: null, body: { customer, address: 'x', items: [{ id: g, quantity: 4 }] } })).status, 409); await call(`/api/admin/${order.slug}/${r.data.id}`, { method: 'PATCH', body: { status: 'cancelled' } }); assert.equal((await call(`/api/admin/${goods.slug}/${g}`)).data.record.stock, 5) }
  assert.equal((await call('/api/' + order.slug, { method: 'POST', as: null, body: { customer, items: [{ id: g, quantity: -1 }] } })).status, 422)
  const c = (await call('/api/admin/customers?search=Ravi')).data.rows; assert.equal(c.length, 1); assert.ok((await call('/api/admin/customers/' + c[0].id)).data.linked.some(l => l.list === order.slug))
})
test('staff cannot do owner work, and other sites cannot post', async () => {
  const s = (await call('/api/login', { method: 'POST', body: { email: 's@x.co', password: 'long-enough-1' }, as: null })).set.split(';')[0]
  for (const p of ['/api/admin/staff', '/api/admin/activity?kind=login']) { assert.equal((await call(p, { as: s })).status, 403); assert.equal((await call(p)).status, 200) }
  assert.equal((await call('/api/admin/staff/1', { method: 'PATCH', body: { active: false } })).status, 409)
  assert.equal((await call('/api/admin/settings', { method: 'PUT', body: { phone: '1' }, headers: { origin: 'https://evil.example' } })).status, 403)
  const id = (await call('/api/admin/staff')).data.rows.find(u => u.email === 's@x.co').id; await call('/api/admin/staff/' + id, { method: 'PATCH', body: { active: false } }); assert.equal((await call('/api/admin/today', { as: s })).status, 401)
})
test('only real photos can be uploaded and files outside the site stay hidden', async () => {
  const up = b => fetch(base + '/api/admin/upload', { method: 'POST', headers: { cookie }, body: b }); assert.equal((await up('<script>')).status, 415)
  for (const p of ['/..%2fschema.json', '/server.js', '/data/site.db', '/admin/..%2f..%2fserver.js', '/uploads/..%2fserver.js', '/.env']) assert.equal((await fetch(base + p)).status, 404, p)
})
test('password guessing is slowed down', async () => { let s; for (let i = 0; i < 12; i++) s = (await call('/api/login', { method: 'POST', body: { email: 'o@x.co', password: 'no' }, as: null })).status; assert.equal(s, 429) })
