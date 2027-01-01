// Draws every screen from schema.json. To change a screen for one list, add a function to CUSTOM below.
const $ = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (v === true) e.setAttribute(k, ''); else if (k.startsWith('on')) e[k] = v; else if (v !== undefined && v !== null && v !== false) e.setAttribute(k === 'cls' ? 'class' : k, v); e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false)); return e }
const CUSTOM = {} // example: CUSTOM.orders = async (main, api) => { ... }
const app = document.getElementById('app')
let me, S, dirty = false
async function api(path, method = 'GET', body) {
  const raw = body instanceof Blob
  const r = await fetch('/api/' + path, { method, headers: body && !raw ? { 'content-type': 'application/json' } : {}, body: raw ? body : body && JSON.stringify(body) }).catch(() => { throw new Error('No connection. Check the internet and try again.') })
  const d = await r.json().catch(() => ({}))
  if (r.status === 401 && path !== 'login') { me = null; login(); }
  if (!r.ok) throw Object.assign(new Error(d.error || 'That did not work'), { fields: d.fields || {} })
  return d
}
const money = n => n == null ? '' : new Intl.NumberFormat(S.site.locale, { style: 'currency', currency: S.site.currency, minimumFractionDigits: n % 100 ? 2 : 0 }).format(n / 100)
const when = (v, time = true) => v ? new Intl.DateTimeFormat(S.site.locale, { dateStyle: 'medium', ...(time && { timeStyle: 'short' }) }).format(new Date(v)) : ''
const say = (text, act, fn) => { const s = document.getElementById('say'); s.replaceChildren($('div', {}, text, act && $('button', { onclick: () => { s.replaceChildren(); fn() } }, act))); clearTimeout(say.t); say.t = setTimeout(() => s.replaceChildren(), act ? 8000 : 4000) }
const T = (e, r) => String(r._titles?.[e.title] ?? (e.fields.find(f => f.name === e.title).type === 'ref' ? null : r[e.title]) ?? `${e.one} ${r.id}`)
const ent = slug => S.entities.find(e => e.slug === slug)
const tone = v => /^(paid|published|live|delivered|completed|confirmed|active|accepted|available|open|done|received|receipt sent|checked|sold)$/.test(v) ? 'ok' : /^(cancelled|failed|declined|rejected|refunded|closed|ended|returned)$/.test(v) ? 'no' : /^(new|pending|draft|unchecked)$/.test(v) ? 'go' : ''
function show(e, f, r, full) {
  const v = r[f.name]; if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return full ? $('span', { style: 'color:var(--muted)' }, 'Not filled') : ''
  if (f.type === 'money') return money(v); if (f.type === 'yesno') return v ? 'Yes' : 'No'; if (f.type === 'choice') return $('span', { cls: 'st ' + tone(v) }, v)
  if (f.type === 'datetime') return when(v); if (f.type === 'date') return when(v, false)
  if (f.type === 'ref') { const t = S.entities.find(x => x.name === f.to); return $('a', { href: `#/${t.slug}/${v}` }, r._titles?.[f.name] || `${t.one} ${v}`) }
  if (f.type === 'image' || f.type === 'images') { const l = [v].flat(); return full ? l.map(s => $('img', { src: s, alt: '', loading: 'lazy' })) : $('img', { src: l[0], alt: '', loading: 'lazy' }) }
  if (f.type === 'items') return full ? $('ul', { cls: 'plain' }, v.map(i => $('li', {}, `${i.quantity} × ${i.name ?? i.id}`, i.price != null ? `, ${money(i.price * i.quantity)}` : ''))) : v.map(i => `${i.quantity} × ${i.name ?? i.id}`).join(', ')
  if (f.type === 'phone' && full) return $('a', { href: 'tel:' + v.replace(/[^\d+]/g, '') }, v); if (f.type === 'email' && full) return $('a', { href: 'mailto:' + v }, v)
  if (f.type === 'url' && full && /^https?:/.test(v)) return $('a', { href: v, rel: 'noopener', target: '_blank' }, v)
  return full || String(v).length < 70 ? String(v) : String(v).slice(0, 68) + '…'
}
const ask = (title, text, yes, bad) => new Promise(done => { const d = $('dialog', { onclose: () => { done(d.returnValue === 'yes'); d.remove() } }, $('form', { method: 'dialog' }, $('h2', {}, title), $('p', {}, text), $('div', { cls: 'row' }, $('button', { cls: 'btn', value: 'no', autofocus: true }, 'Cancel'), $('button', { cls: 'btn ' + (bad ? 'bad' : 'main'), value: 'yes' }, yes)))); document.body.append(d); d.showModal() })

function login() {
  dirty = false
  const err = $('p', { cls: 'err', role: 'alert', style: 'color:#a3231a;margin:0' })
  app.replaceChildren($('div', { cls: 'login' }, $('form', { onsubmit: async ev => { ev.preventDefault(); const b = ev.target.querySelector('button'); b.disabled = true; err.textContent = ''; try { await api('login', 'POST', Object.fromEntries(new FormData(ev.target))); await start() } catch (x) { err.textContent = x.message; b.disabled = false } } },
    $('h1', {}, 'Sign in'), $('div', { cls: 'f' }, $('label', { for: 'em' }, 'Email'), $('input', { id: 'em', name: 'email', type: 'email', required: true, autocomplete: 'username' })), $('div', { cls: 'f' }, $('label', { for: 'pw' }, 'Password'), $('input', { id: 'pw', name: 'password', type: 'password', required: true, autocomplete: 'current-password' })), err, $('button', { cls: 'btn main' }, 'Sign in'))))
}
function shell() {
  const link = (href, text) => $('a', { href, 'data-nav': href.slice(2).split('/')[0] }, text)
  const box = $('div', { cls: 'shell' }, $('div', { cls: 'topbar' }, $('span', {}, S.site.name), $('button', { cls: 'btn small', 'aria-expanded': 'false', onclick: ev => { const o = box.classList.toggle('open'); ev.currentTarget.setAttribute('aria-expanded', o); ev.currentTarget.textContent = o ? 'Close' : 'Menu' } }, 'Menu')),
    $('nav', { cls: 'side', 'aria-label': 'Admin' }, $('strong', {}, S.site.name), link('#/today', 'Today'), S.entities.map(e => link(`#/${e.slug}`, e.label)), $('hr'), link('#/changes', 'Change history'), me.role === 'owner' && [link('#/logins', 'Who signed in'), link('#/staff', 'Staff'), link('#/settings', 'Site text')],
      $('div', { cls: 'who' }, me.name, $('br'), $('button', { cls: 'btn small', onclick: async () => { await api('logout', 'POST', {}).catch(() => {}); login() } }, 'Sign out'))), $('main', { id: 'main', tabindex: '-1' }))
  app.replaceChildren(box)
}
const head = (title, sub, ...acts) => $('div', { cls: 'head' }, $('div', {}, $('h1', {}, title), sub && $('p', {}, sub)), $('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, acts))
const empty = (title, text, act) => $('div', { cls: 'empty' }, $('h2', {}, title), $('p', {}, text), act)
const pager = (d, go) => d.total > d.size ? $('div', { cls: 'pages' }, $('button', { cls: 'btn small', disabled: d.page < 2, onclick: () => go(d.page - 1) }, 'Newer'), `Page ${d.page} of ${Math.ceil(d.total / d.size)}`, $('button', { cls: 'btn small', disabled: d.page * d.size >= d.total, onclick: () => go(d.page + 1) }, 'Older')) : ''

async function today(m) {
  const d = await api('admin/today')
  m.replaceChildren(head('Today', when(new Date(), false)), $('div', { cls: 'today' }, $('div', {}, d.waiting.length ? d.waiting.map(w => $('section', { cls: 'work' }, $('h2', {}, w.count ? `${w.label}: ${w.count} ${w.status}` : `${w.label}: nothing waiting`), $('ul', {}, w.rows.map(r => $('li', {}, $('a', { href: `#/${w.list}/${r.id}` }, $('span', {}, T(ent(w.list), r), r._titles?.customerId ? `, ${r._titles.customerId}` : ''), $('small', {}, r.total != null ? money(r.total) : when(r.createdAt)))))), w.count > 6 && $('a', { cls: 'btn small', style: 'margin-top:10px', href: `#/${w.list}?status=${encodeURIComponent(w.status)}` }, 'See all'))) : empty('All quiet', 'New orders and messages from the site will show here.')),
    d.money && $('aside', { cls: 'money' }, $('h2', {}, 'Payments received'), $('b', {}, money(d.money.last30)), $('p', {}, `last 30 days. The 30 days before: ${money(d.money.before30)}`), $('a', { href: '#/payments?status=pending' }, `${d.money.pending.c} pending, ${money(d.money.pending.n)}`))))
}
async function remove(e, r, after) {
  const name = T(e, r)
  if (!await ask(`Delete ${name}?`, e.publicRead ? 'It leaves the site now. You can put it back from the bin.' : 'It moves to the bin. You can put it back from there.', 'Delete', true)) return
  try { await api(`admin/${e.slug}/${r.id}`, 'DELETE'); after(); say(`${name} is in the bin`, 'Put back', async () => { await api(`admin/${e.slug}/${r.id}/restore`, 'POST', {}); say('Put back'); route() }) } catch (x) { say(x.message) }
}
async function list(m, e, p) {
  const bin = p.get('trash'), go = ch => { const n = new URLSearchParams(p); for (const [k, v] of Object.entries(ch)) v ? n.set(k, v) : n.delete(k); location.hash = `/${e.slug}${n.size ? '?' + n : ''}` }
  const d = await api(`admin/${e.slug}?${p}`), st = e.fields.find(f => f.name === 'status')
  const pick = e.fields.filter(f => !['long', 'slug'].includes(f.type) && f.name !== 'slug'), first = pick.find(f => f.name === e.title)
  const cols = [first, ...pick.filter(f => f !== first && (f.type === 'image' || f.type === 'images') && d.rows.some(r => r[f.name]?.length)).slice(0, 1), ...pick.filter(f => f !== first && !['image', 'images', 'choice', 'money'].includes(f.type)).slice(0, 2), ...pick.filter(f => f.type === 'money').slice(0, 1), ...pick.filter(f => f.type === 'choice').slice(-1)]
  let t; const search = $('input', { type: 'search', 'aria-label': `Search ${e.label.toLowerCase()}`, placeholder: `Search ${e.label.toLowerCase()}`, value: p.get('search') || '', oninput: ev => { clearTimeout(t); const v = ev.target.value; t = setTimeout(() => { list.wasTyping = true; go({ search: v.trim(), page: '' }) }, 350) } })
  m.replaceChildren(head(bin ? `${e.label} in the bin` : e.label, `${d.total} ${d.total === 1 ? e.one.toLowerCase() : e.label.toLowerCase()}`, $('a', { cls: 'btn', href: `#/${e.slug}${bin ? '' : '?trash=1'}` }, bin ? 'Back to list' : 'Bin'), !bin && $('a', { cls: 'btn main', href: `#/${e.slug}/new` }, `Add ${e.one.toLowerCase()}`)),
    $('div', { cls: 'tools' }, search, st && $('select', { 'aria-label': 'Status', onchange: ev => go({ status: ev.target.value, page: '' }) }, $('option', { value: '' }, 'Any status'), st.options.map(o => $('option', { value: o, selected: p.get('status') === o }, o[0].toUpperCase() + o.slice(1))))),
    d.rows.length ? $('table', { cls: 'list' }, $('thead', {}, $('tr', {}, cols.map(f => $('th', { cls: f.type === 'money' ? 'num' : null }, f.label)), $('th', {}, $('span', { hidden: true }, 'Actions')))), $('tbody', {}, d.rows.map(r => $('tr', {}, cols.map((f, i) => $('td', { 'data-l': f.label, cls: i ? f.type === 'money' ? 'num' : null : 'first' }, i ? show(e, f, r) : $('a', { cls: 't', href: `#/${e.slug}/${r.id}` }, T(e, r)))),
      $('td', { cls: 'acts' }, bin ? [$('button', { cls: 'btn small', onclick: async () => { await api(`admin/${e.slug}/${r.id}/restore`, 'POST', {}); say('Put back'); route() } }, 'Put back'), me.role === 'owner' && $('button', { cls: 'btn small bad', onclick: async () => { if (await ask('Delete for good?', 'This cannot be undone.', 'Delete for good', true)) try { await api(`admin/${e.slug}/${r.id}?forever=1`, 'DELETE'); route() } catch (x) { say(x.message) } } }, 'Delete for good')] : [$('a', { cls: 'btn small', href: `#/${e.slug}/${r.id}` }, 'View'), $('a', { cls: 'btn small', href: `#/${e.slug}/${r.id}/edit` }, 'Edit'), $('button', { cls: 'btn small bad', onclick: () => remove(e, r, route) }, 'Delete')]))))) :
      p.get('search') || p.get('status') ? empty('Nothing matches', 'Try fewer letters, or any status.', $('button', { cls: 'btn', onclick: () => go({ search: '', status: '', page: '' }) }, 'Clear search')) : bin ? empty('The bin is empty', 'Deleted records wait here until an owner removes them for good.') : empty(`No ${e.label.toLowerCase()} yet`, e.publicCreate ? 'They arrive here when someone uses the form on the site.' : e.publicRead ? 'Add the first one and it shows on the site.' : 'Add the first one when you need it.', $('a', { cls: 'btn main', href: `#/${e.slug}/new` }, `Add ${e.one.toLowerCase()}`)), pager(d, n => go({ page: String(n) })))
}
const did = h => h.kind === 'edit' && h.detail ? Object.entries(h.detail).map(([k, [a, b]]) => `${k}: ${a ?? 'empty'} to ${b ?? 'empty'}`).join(', ') : ({ create: 'Created', delete: 'Moved to the bin', restore: 'Put back', 'delete for good': 'Deleted for good', upload: 'Added a photo', settings: 'Changed site text', 'staff added': `Added ${h.detail?.email}`, 'staff changed': `Changed ${h.detail?.email}` })[h.kind] || h.kind
async function view(m, e, id) {
  const d = await api(`admin/${e.slug}/${id}`), r = d.record, st = e.fields.find(f => f.name === 'status')
  m.replaceChildren(head(T(e, r), `${e.one}, added ${when(r.createdAt)}`, $('a', { cls: 'btn', href: `#/${e.slug}` }, 'All ' + e.label.toLowerCase()), !r.deletedAt && [$('a', { cls: 'btn main', href: `#/${e.slug}/${id}/edit` }, 'Edit'), $('button', { cls: 'btn bad', onclick: () => remove(e, r, () => { location.hash = '/' + e.slug }) }, 'Delete')]),
    $('div', { cls: 'view' }, $('div', {}, st && !r.deletedAt && $('div', { cls: 'tools', style: 'align-items:center' }, $('label', { for: 'st', style: 'font-weight:600' }, 'Status'), $('select', { id: 'st', onchange: async ev => { try { await api(`admin/${e.slug}/${id}`, 'PATCH', { status: ev.target.value }); say('Status saved'); view(m, e, id) } catch (x) { say(x.message) } } }, st.options.map(o => $('option', { selected: o === r.status }, o)))),
      $('dl', { cls: 'facts' }, e.fields.map(f => $('div', {}, $('dt', {}, f.label), $('dd', {}, show(e, f, r, true))))),
      d.linked.map(l => { const x = ent(l.list), f = x.fields.find(f => f.type === 'money'); const sum = f && l.rows.reduce((n, r) => n + (r[f.name] || 0), 0); return $('section', { cls: 'part work' }, $('h2', {}, `${l.label}: ${l.rows.length}${f && !/price/.test(f.name) ? `, ${money(sum)}` : ''}`), $('ul', {}, l.rows.map(r => $('li', {}, $('a', { href: `#/${l.list}/${r.id}` }, $('span', {}, T(x, r), r.status ? `, ${r.status}` : ''), $('small', {}, f ? money(r[f.name]) + ' ' : '', when(r.createdAt, false))))))) })),
      $('aside', {}, $('section', { cls: 'part' }, $('h2', {}, 'History'), $('ul', { cls: 'plain time' }, d.history.length ? d.history.map(h => $('li', {}, did(h), $('small', {}, `${h.who}, ${when(h.at)}`))) : $('li', {}, 'Nothing yet'))))))
}
async function options(name) { const t = S.entities.find(x => x.name === name), d = await api(`admin/${t.slug}`); let rows = d.rows; for (let p = 2; p <= 8 && rows.length < d.total; p++) rows = rows.concat((await api(`admin/${t.slug}?page=${p}`)).rows); return rows.map(r => [r.id, T(t, r)]) }
async function input(f, v) {
  const id = 'f-' + f.name, a = { id, name: f.name, required: f.required }
  if (f.type === 'yesno') return $('div', { cls: 'f check' }, $('input', { ...a, required: false, type: 'checkbox', checked: v === undefined ? f.name === 'active' || f.name === 'available' : v }), $('label', { for: id }, f.label))
  let c, wide = ['long', 'images', 'image', 'items'].includes(f.type)
  if (f.type === 'choice') c = $('select', a, f.options.map(o => $('option', { selected: o === v }, o)))
  else if (f.type === 'ref') c = $('select', a, $('option', { value: '' }, 'None'), (await options(f.to)).map(([i, t]) => $('option', { value: i, selected: i === v }, t)))
  else if (f.type === 'long') c = $('textarea', a, v ?? '')
  else if (f.type === 'image' || f.type === 'images') {
    let l = [v ?? []].flat(); const many = f.type === 'images', pics = $('div', { cls: 'pics' }), draw = () => pics.replaceChildren(...l.map((s, i) => $('div', {}, $('img', { src: s, alt: `Photo ${i + 1}` }), $('button', { type: 'button', cls: 'btn small', onclick: () => { l.splice(i, 1); dirty = true; draw() } }, 'Remove')))); draw()
    c = $('div', {}, pics, $('input', { id, type: 'file', accept: 'image/jpeg,image/png,image/webp,image/avif', multiple: many, onchange: async ev => { for (const x of ev.target.files) try { const { url } = await api('admin/upload', 'POST', x); l = many ? [...l, url] : [url]; dirty = true; draw() } catch (x) { say(x.message) } ev.target.value = '' } })); c.value_ = () => many ? l : l[0] ?? null; c.dataset.name = f.name
  } else if (f.type === 'items') { c = $('p', { style: 'margin:0;color:var(--muted)' }, (v || []).map(i => `${i.quantity} × ${i.name ?? i.id}`).join(', ') || 'Items come from the site') }
  else c = $('input', { ...a, type: { money: 'number', number: 'number', date: 'date', time: 'time', datetime: 'datetime-local', email: 'email', phone: 'tel', url: 'text' }[f.type] || 'text', step: f.type === 'money' ? '0.01' : f.name === 'weight' ? 'any' : null, min: ['money', 'number'].includes(f.type) ? '0' : null, value: v == null ? '' : f.type === 'money' ? v / 100 : f.type === 'datetime' ? new Date(new Date(v) - new Date(v).getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : v })
  return $('div', { cls: 'f' + (wide ? ' wide' : '') }, $(f.type === 'items' ? 'span' : 'label', f.type === 'items' ? {} : { for: id }, f.label + (f.type === 'money' ? ` (${S.site.currency})` : '') + (f.required ? '' : ', optional')), c)
}
async function edit(m, e, id) {
  const r = id ? (await api(`admin/${e.slug}/${id}`)).record : {}, fields = await Promise.all(e.fields.map(f => input(f, id ? r[f.name] : undefined)))
  const form = $('form', { cls: 'form', novalidate: true, oninput: () => { dirty = true }, onsubmit: async ev => {
    ev.preventDefault(); const b = {}, btn = form.querySelector('button.main'); form.querySelectorAll('.err').forEach(x => x.remove()); form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'))
    for (const f of e.fields) { if (f.type === 'items') continue; const c = form.elements[f.name]; if (['image', 'images'].includes(f.type)) b[f.name] = form.querySelector(`[data-name="${f.name}"]`).value_(); else if (f.type === 'yesno') b[f.name] = c.checked; else if (f.type === 'money') b[f.name] = c.value === '' ? null : Math.round(Number(c.value) * 100); else if (f.type === 'datetime') b[f.name] = c.value ? new Date(c.value).toISOString() : null; else b[f.name] = c.value === '' ? null : c.value }
    btn.disabled = true
    try { const x = await api(`admin/${e.slug}${id ? '/' + id : ''}`, id ? 'PATCH' : 'POST', b); dirty = false; say('Saved'); location.hash = `/${e.slug}/${id || x.id}` } catch (x) { btn.disabled = false; say(x.message); let first; for (const [k, t] of Object.entries(x.fields || {})) { const c = form.querySelector('#f-' + CSS.escape(k)); if (!c) continue; c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', 'e-' + k); c.closest('.f').append($('p', { cls: 'err', id: 'e-' + k }, t)); first ??= c } first?.focus() }
  } }, fields, $('div', { cls: 'foot' }, $('button', { cls: 'btn main' }, 'Save'), $('a', { cls: 'btn', href: `#/${e.slug}${id ? '/' + id : ''}` }, 'Cancel')))
  m.replaceChildren(head(id ? `Edit ${T(e, r)}` : `Add ${e.one.toLowerCase()}`), form)
}
async function activity(m, kind, p) {
  const d = await api(`admin/activity?page=${p.get('page') || 1}${kind === 'login' ? '&kind=login' : ''}`), L = kind === 'login'
  m.replaceChildren(head(L ? 'Who signed in' : 'Change history', L ? 'Includes wrong passwords. Many from one address means someone is guessing.' : 'Who changed what, newest first.'), d.rows.length ? $('table', { cls: 'list' }, $('thead', {}, $('tr', {}, (L ? ['Who', 'What', 'Address', 'When'] : ['What', 'Change', 'Who', 'When']).map(t => $('th', {}, t)))), $('tbody', {}, d.rows.map(r => $('tr', {}, L ? [$('td', { cls: 'first' }, r.who), $('td', { 'data-l': 'What' }, $('span', { cls: 'st ' + (r.kind === 'login failed' ? 'no' : 'ok') }, r.kind === 'login failed' ? 'wrong password' : r.kind === 'login' ? 'signed in' : 'signed out')), $('td', { 'data-l': 'Address' }, r.address || '')] : [$('td', { cls: 'first' }, r.title ? $('a', { cls: 't', href: `#/${r.list}/${r.recordId}` }, r.title) : ent(r.list)?.one || 'Site'), $('td', { 'data-l': 'Change' }, did(r)), $('td', { 'data-l': 'Who' }, r.who)], $('td', { 'data-l': 'When' }, when(r.at)))))) : empty('Nothing yet', 'Changes show here as people work.'), pager(d, n => { location.hash = `/${L ? 'logins' : 'changes'}?page=${n}` }))
}
async function staff(m) {
  const d = await api('admin/staff'), err = $('p', { cls: 'err wide', role: 'alert', style: 'color:#a3231a;margin:0' })
  const change = async (u, b, t) => { try { await api(`admin/staff/${u.id}`, 'PATCH', b); say(t); staff(m) } catch (x) { say(x.message) } }
  m.replaceChildren(head('Staff', 'Owners can delete for good, see sign-ins and manage staff. Staff do the daily work.'), $('table', { cls: 'list' }, $('thead', {}, $('tr', {}, ['Name', 'Email', 'Role', 'Last signed in', ''].map(t => $('th', {}, t)))), $('tbody', {}, d.rows.map(u => $('tr', {}, $('td', { cls: 'first' }, u.name), $('td', { 'data-l': 'Email' }, u.email), $('td', { 'data-l': 'Role' }, u.active ? u.role : 'blocked'), $('td', { 'data-l': 'Last signed in' }, when(u.lastLogin) || 'Never'), $('td', { cls: 'acts' }, $('button', { cls: 'btn small', onclick: () => change(u, { role: u.role === 'owner' ? 'staff' : 'owner' }, 'Role changed') }, u.role === 'owner' ? 'Make staff' : 'Make owner'), $('button', { cls: 'btn small', onclick: () => change(u, { active: !u.active }, u.active ? 'Blocked and signed out' : 'Allowed again') }, u.active ? 'Block' : 'Allow')))))),
    $('section', { cls: 'part' }, $('h2', {}, 'Add a person'), $('form', { cls: 'form', style: 'margin-top:12px', onsubmit: async ev => { ev.preventDefault(); err.textContent = ''; try { await api('admin/staff', 'POST', Object.fromEntries(new FormData(ev.target))); say('Added'); staff(m) } catch (x) { err.textContent = Object.values(x.fields || {}).join('. ') || x.message } } }, [['name', 'Name', 'text'], ['email', 'Email', 'email'], ['password', 'First password, 10 letters or more', 'password']].map(([n, l, t]) => $('div', { cls: 'f' }, $('label', { for: 's-' + n }, l), $('input', { id: 's-' + n, name: n, type: t, required: true, autocomplete: 'off' }))), $('div', { cls: 'f' }, $('label', { for: 's-role' }, 'Role'), $('select', { id: 's-role', name: 'role' }, $('option', {}, 'staff'), $('option', {}, 'owner'))), err, $('div', { cls: 'wide' }, $('button', { cls: 'btn main' }, 'Add person')))))
}
async function settings(m) {
  const d = await api('settings'), F = [['phone', 'Phone'], ['whatsapp', 'WhatsApp number'], ['email', 'Email'], ['address', 'Address'], ['hours', 'Opening hours'], ['notice', 'Notice at the top of the site'], ...Object.keys(d).filter(k => !['phone', 'whatsapp', 'email', 'address', 'hours', 'notice'].includes(k)).map(k => [k, k])]
  m.replaceChildren(head('Site text', 'Changes show on the site at once.'), $('form', { cls: 'form', oninput: () => { dirty = true }, onsubmit: async ev => { ev.preventDefault(); try { await api('admin/settings', 'PUT', Object.fromEntries(new FormData(ev.target))); dirty = false; say('Saved') } catch (x) { say(x.message) } } }, F.map(([k, l]) => { const long = ['address', 'hours', 'notice'].includes(k) || (d[k] || '').length > 80; return $('div', { cls: 'f' + (long ? ' wide' : '') }, $('label', { for: 'x-' + k }, l), long ? $('textarea', { id: 'x-' + k, name: k, style: 'min-height:80px' }, d[k] || '') : $('input', { id: 'x-' + k, name: k, value: d[k] || '' })) }), $('div', { cls: 'foot' }, $('button', { cls: 'btn main' }, 'Save'))))
}
let here = location.hash
async function route() {
  if (!me) return
  if (dirty && location.hash !== here) { const want = location.hash; history.replaceState(null, '', here || '#/today'); if (!await ask('Leave without saving?', 'Your changes on this screen will be lost.', 'Leave', true)) return; dirty = false; history.pushState(null, '', want) }
  here = location.hash
  const [path, qs] = (location.hash.slice(2) || 'today').split('?'), [a, b, c] = path.split('/'), p = new URLSearchParams(qs || ''), m = document.getElementById('main'), turn = route.n = (route.n || 0) + 1
  const box = document.querySelector('.shell'); box.classList.remove('open'); box.querySelector('.topbar button').textContent = 'Menu'; box.querySelector('.topbar button').setAttribute('aria-expanded', 'false')
  document.querySelectorAll('[data-nav]').forEach(x => x.dataset.nav === a ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'))
  const wait = setTimeout(() => { if (turn === route.n) m.replaceChildren(...Array.from({ length: 6 }, () => $('div', { cls: 'skel' }))) }, 250), page = $('div')
  try {
    const e = ent(a)
    if (a === 'today') await today(page); else if (a === 'changes') await activity(page, 'change', p); else if (a === 'logins') await activity(page, 'login', p); else if (a === 'staff') await staff(page); else if (a === 'settings') await settings(page)
    else if (!e) page.append(empty('No such screen', 'Pick one from the menu.')); else if (CUSTOM[a] && !b) await CUSTOM[a](page, api); else if (!b) await list(page, e, p); else if (b === 'new') await edit(page, e); else if (c === 'edit') await edit(page, e, b); else await view(page, e, b)
  } catch (x) { page.replaceChildren(empty('This did not load', x.message, $('button', { cls: 'btn', onclick: route }, 'Try again'))) }
  clearTimeout(wait); if (turn !== route.n || !me) return
  m.replaceChildren(page); document.title = `${page.querySelector('h1')?.textContent || 'Admin'}, ${S.site.name}`
  const s = list.wasTyping && page.querySelector('input[type=search]'); if (s) { s.focus(); s.setSelectionRange(99, 99) } list.wasTyping = false; if (!s) scrollTo(0, 0)
}
async function start() { const d = await api('me'); me = d; S = d.schema; shell(); await route() }
addEventListener('hashchange', route); addEventListener('beforeunload', e => { if (dirty) e.preventDefault() })
start().catch(() => login())
