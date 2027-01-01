// Small helpers for the public pages. Works with the addresses in API.md.
export const api = async (path, body) => {
  const r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}), d = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(d.error || 'That did not work. Try again.'), { fields: d.fields || {} })
  return d
}
// <form data-send="enquiries">: sends the fields, shows errors beside them, and the text in data-done afterwards.
for (const form of document.querySelectorAll('form[data-send]')) form.addEventListener('submit', async e => {
  e.preventDefault(); const b = form.querySelector('[type=submit],button:not([type])'), note = form.querySelector('[role=status]') || form.appendChild(Object.assign(document.createElement('p'), { role: 'status' })); b.disabled = true; note.textContent = ''
  form.querySelectorAll('[data-err]').forEach(x => x.remove()); form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'))
  try { await api(form.dataset.send, Object.fromEntries(new FormData(form))); form.reset(); note.textContent = form.dataset.done || 'Sent. We will contact you soon.' } catch (x) { note.textContent = x.message; for (const [k, t] of Object.entries(x.fields || {})) { const c = form.elements[k]; if (!c) continue; c.setAttribute('aria-invalid', 'true'); c.insertAdjacentElement('afterend', Object.assign(document.createElement('small'), { textContent: t })).dataset.err = '' } form.querySelector('[aria-invalid]')?.focus() }
  b.disabled = false
})
// Anything with data-setting="phone" takes its text from Admin > Site text.
if (document.querySelector('[data-setting]')) api('settings').then(s => document.querySelectorAll('[data-setting]').forEach(e => { if (s[e.dataset.setting]) { e.textContent = s[e.dataset.setting]; e.hidden = false } })).catch(() => {})
// Basket kept in this browser. basket.add(id), basket.set(id, n), basket.items()
const KEY = 'basket', read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
export const basket = { items: () => Object.entries(read()).map(([id, quantity]) => ({ id: Number(id), quantity })), count: () => Object.values(read()).reduce((a, b) => a + b, 0), set(id, n) { const b = read(); n > 0 ? b[id] = n : delete b[id]; try { localStorage.setItem(KEY, JSON.stringify(b)) } catch {} dispatchEvent(new Event('basket')) }, add(id, n = 1) { this.set(id, (read()[id] || 0) + n) }, clear() { try { localStorage.removeItem(KEY) } catch {} dispatchEvent(new Event('basket')) } }
