// Turns a site plan into a typed data model that the starter backend, its admin panel and the API notes all read.
const MONEY = /^(price|total|amount|fee|rate|value|priceFrom|pricePerSqft|salaryFrom|salaryTo)$/
const YESNO = /^(active|available|veg|free|consentOnFile)$/
const NUMBER = /^(stock|position|minutes|beds|guests|seats|places|year|kilometres|quantity|travellers|months|contactViews|rooms|weight|minimumOrder|age)$/
const LONG = /^(body|about|message|details|included|specs|route|address|bio|notes|reason|need|summary|limits|sources|skills|resume)$/
const PRIVATE = /^(phone|email|notes|consentOnFile|address|senderName|receiverName)$/
const SERVER_ONLY = /^(number|total|status|paidAt|verification|technicianId|paymentId|trackingNumber|customerId|active|consentOnFile|free|position)$/
const words = s => s.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/\b(id)$/i, '').trim().toLowerCase()
export const label = s => { const w = words(s); return w[0].toUpperCase() + w.slice(1) }
export const plural = s => /(s|x|ch|sh)$/.test(s) ? s + 'es' : /[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : s + 's'
export const slug = s => words(s).replace(/\s+/g, '-')

function statuses(name, isPublic, isCreate) {
  if (name === 'Payment') return ['pending', 'paid', 'failed', 'refunded']
  if (name === 'Profile') return ['new', 'checked', 'live', 'hidden', 'rejected']
  if (name === 'Order') return ['new', 'accepted', 'packed', 'sent', 'delivered', 'cancelled']
  if (/Booking|Appointment|Visit|Consultation|TestDrive|Reservation/.test(name)) return ['new', 'confirmed', 'completed', 'cancelled']
  if (/Subscription|Member|Enrolment/.test(name)) return ['new', 'active', 'paused', 'ended']
  if (/Invoice|Quote$/.test(name)) return ['draft', 'sent', 'accepted', 'paid', 'cancelled']
  if (/Departure|Batch|Job$/.test(name)) return ['draft', 'open', 'full', 'closed']
  if (/Listing|Vehicle/.test(name)) return ['draft', 'available', 'reserved', 'sold']
  if (/Shipment/.test(name)) return ['booked', 'collected', 'in transit', 'delivered', 'returned']
  if (/Interest/.test(name)) return ['sent', 'accepted', 'declined']
  if (/Donation/.test(name)) return ['new', 'received', 'receipt sent', 'cancelled']
  if (isPublic) return ['draft', 'published']
  return ['new', 'in progress', 'done', 'closed']
}
function field(name, entity, all, pub, create) {
  const f = { name, label: label(name) }
  const ref = name.match(/^(.*)Id$/)
  if (ref) { const t = all.find(e => e.toLowerCase() === ref[1].toLowerCase()) || all.find(e => ref[1].toLowerCase().endsWith(e.toLowerCase())); if (t) Object.assign(f, { type: 'ref', to: t }); else f.type = 'text' }
  else if (name === 'status') Object.assign(f, { type: 'choice', options: statuses(entity, pub.includes(entity), create.includes(entity)) })
  else if (name === 'verification') Object.assign(f, { type: 'choice', options: ['unchecked', 'checked', 'rejected'] })
  else if (name === 'method') Object.assign(f, { type: 'choice', options: ['UPI', 'card', 'bank transfer', 'cash'] })
  else if (name === 'items') f.type = 'items'
  else if (MONEY.test(name) && !(entity === 'Coupon' && name === 'value')) f.type = 'money'
  else if (YESNO.test(name)) f.type = 'yesno'
  else if (/^(images|photos|media)$/.test(name)) f.type = 'images'
  else if (/^(image|photo|logo)$/.test(name)) f.type = 'image'
  else if (/(At)$/.test(name)) f.type = 'datetime'
  else if (/^(date|birthDate|arriveDate|leaveDate)$/.test(name)) f.type = 'date'
  else if (name === 'time') f.type = 'time'
  else if (name === 'email') f.type = 'email'
  else if (name === 'phone') f.type = 'phone'
  else if (/url$/i.test(name)) f.type = 'url'
  else if (NUMBER.test(name) || name === 'value' || (name === 'days' && !/Doctor|Stylist|Teacher/.test(entity))) f.type = 'number'
  else if (LONG.test(name)) f.type = 'long'
  else f.type = 'text'
  if (PRIVATE.test(name) && !/Location|Event/.test(entity)) f.private = true
  if (SERVER_ONLY.test(name)) f.serverOnly = true
  return f
}
export function buildSchema(recipe, { name = 'My site', currency = 'INR', locale = 'en-IN' } = {}) {
  const all = Object.keys(recipe.entities), pub = recipe.publicRead || [], create = recipe.publicCreate || []
  const entities = all.map(e => {
    const fields = recipe.entities[e].map(n => field(n, e, all, pub, create))
    const title = (fields.find(f => /^(number|reference|title|name|patientName|guestName|studentName|company|code|trackingNumber)$/.test(f.name)) || fields.find(f => f.type === 'text' || f.type === 'long') || fields[0])
    if (title.type !== 'ref') title.required = true
    if (create.includes(e)) for (const f of fields) if (/^(name|phone|patientName|guestName|studentName|items|amount|message|reason)$/.test(f.name)) f.required = true
    return { name: e, slug: slug(plural(e)), label: label(plural(e)), one: label(e), title: title.name, publicRead: pub.includes(e), publicCreate: create.includes(e), fields }
  })
  const order = entities.find(e => e.fields.some(f => f.type === 'items'))
  const sold = order && entities.find(e => e.publicRead && e.fields.some(f => f.name === 'price'))
  // What the owner does first in the morning goes first in the menu.
  const main = entities.filter(e => e.publicCreate).concat(entities.filter(e => !e.publicCreate && e.name !== 'Payment' && !e.publicRead), entities.filter(e => e.name === 'Payment'), entities.filter(e => e.publicRead))
  return { site: { name, kind: recipe.id, currency, locale }, order: order && sold ? { entity: order.name, sells: sold.name } : null, entities: [...new Set(main)] }
}
export function apiNotes(s) {
  const row = e => `| ${e.label} | \`/api/${e.slug}\` | ${e.publicRead ? 'yes' : 'no'} | ${e.publicCreate ? 'yes' : 'no'} |`
  return `# API

The admin panel and the site only use these addresses. Rewrite the backend in any language and keep them, and both keep working.

Money is a whole number in the smallest unit (paise, cents). Dates are ISO text. Errors are \`{"error": "plain words", "fields": {"phone": "what is wrong"}}\`.

## For visitors

| What | Address | GET list and GET /:id | POST |
|---|---|---|---|
${s.entities.filter(e => e.publicRead || e.publicCreate).map(row).join('\n')}

\`GET /api/settings\` gives the site's own text and contact details.
${s.order ? `
\`POST /api/${s.entities.find(e => e.name === s.order.entity).slug}\` takes \`{"customer": {"name", "phone", "email"}, "address", "items": [{"id", "quantity"}]}\`. The server looks up the prices and works out the total. A price sent by the browser is ignored.
` : ''}
## For the admin panel

Sign in with \`POST /api/login {"email","password"}\`. The server sets an HttpOnly cookie. \`GET /api/me\`, \`POST /api/logout\`.

| Do | Request |
|---|---|
| List | \`GET /api/admin/:list?search=&status=&page=&trash=1\` |
| View with linked records and history | \`GET /api/admin/:list/:id\` |
| Create | \`POST /api/admin/:list\` |
| Edit | \`PATCH /api/admin/:list/:id\` |
| Delete (goes to the bin) | \`DELETE /api/admin/:list/:id\` |
| Put back | \`POST /api/admin/:list/:id/restore\` |
| Delete for good (owner only, from the bin) | \`DELETE /api/admin/:list/:id?forever=1\` |
| Today's work | \`GET /api/admin/today\` |
| Who signed in, who changed what | \`GET /api/admin/activity?kind=login\` |
| Staff (owner only) | \`GET, POST /api/admin/staff\`, \`PATCH /api/admin/staff/:id\` |
| Site text | \`PUT /api/admin/settings\` |
| Upload a photo | \`POST /api/admin/upload\` with the file as the body |
`
}
