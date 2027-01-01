import { lookup } from 'node:dns/promises'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, extname, isAbsolute, join, relative, resolve } from 'node:path'
import { isIP } from 'node:net'

const UA = 'shipd/0.1 (+https://github.com/Mrkittunaik/shipd)'
async function getJson(url, headers = {}) {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw new Error(`${new URL(url).hostname} answered ${r.status}`)
  return r.json()
}
const q = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString()

const photo = {
  async pexels({ query, count, orientation }, key) {
    const d = await getJson('https://api.pexels.com/v1/search?' + q({ query, per_page: count, orientation }), { Authorization: key })
    return d.photos.map(p => ({ source: 'Pexels', url: p.src.large2x, page: p.url, alt: p.alt, width: p.width, height: p.height, licence: 'Pexels License', credit: `Photo by ${p.photographer} on Pexels`, use: 'download' }))
  },
  async unsplash({ query, count, orientation }, key) {
    const d = await getJson('https://api.unsplash.com/search/photos?' + q({ query, per_page: count, orientation: orientation === 'square' ? 'squarish' : orientation }), { Authorization: `Client-ID ${key}` })
    return d.results.map(p => ({ source: 'Unsplash', url: p.urls.regular, page: p.links.html, alt: p.alt_description || '', width: p.width, height: p.height, licence: 'Unsplash License', credit: `Photo by ${p.user.name} on Unsplash`, creditUrl: p.user.links.html, use: 'hotlink', track: p.links.download_location }))
  },
  async pixabay({ query, count, orientation }, key) {
    const d = await getJson('https://pixabay.com/api/?' + q({ key, q: query, image_type: 'photo', safesearch: 'true', per_page: Math.max(3, count), orientation: { landscape: 'horizontal', portrait: 'vertical' }[orientation] }))
    return d.hits.slice(0, count).map(p => ({ source: 'Pixabay', url: p.largeImageURL, page: p.pageURL, alt: p.tags, width: p.imageWidth, height: p.imageHeight, licence: 'Pixabay Content License', credit: `Image by ${p.user} on Pixabay`, use: 'download' }))
  },
  async commons({ query, count, orientation }) {
    // Wikimedia Commons: no key. Ask for a standard thumbnail width, as its rules want.
    const d = await getJson('https://commons.wikimedia.org/w/api.php?' + q({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${query} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 40, prop: 'imageinfo', iiprop: 'url|extmetadata|size', iiurlwidth: 960 }))
    if (d.error) throw new Error(`commons.wikimedia.org: ${d.error.code}`)
    const plain = v => String(v?.value || '').replace(/<[^>]*>/g, '').trim()
    const shape = (w, h) => !orientation || (orientation === 'landscape' ? w > h : orientation === 'portrait' ? h > w : Math.abs(w - h) < w * .1)
    return Object.values(d.query?.pages || {}).sort((a, b) => a.index - b.index).flatMap(p => {
      const i = p.imageinfo?.[0], m = i?.extmetadata || {}, licence = plain(m.LicenseShortName)
      if (!i || !/^(CC0|CC BY(-SA)? [\d.]+|Public domain)/i.test(licence) || !/\.(jpe?g|png|webp)(\?|$)/i.test(i.thumburl) || !shape(i.width, i.height)) return []
      return [{ source: 'Wikimedia Commons', url: i.thumburl, page: i.descriptionurl, alt: p.title.replace(/^File:|\.\w+$/g, ''), width: i.width, height: i.height, licence, licenceUrl: m.LicenseUrl?.value, credit: `${plain(m.Artist) || 'Unknown author'}, ${licence}, Wikimedia Commons`, use: 'download' }]
    }).slice(0, count)
  },
  async openverse({ query, count, orientation }) {
    const d = await getJson('https://api.openverse.org/v1/images/?' + q({ q: query, page_size: count, license_type: 'commercial,modification', aspect_ratio: { landscape: 'wide', portrait: 'tall', square: 'square' }[orientation] }))
    return d.results.map(p => ({ source: 'Openverse', url: p.url, page: p.foreign_landing_url, alt: p.title || '', width: p.width, height: p.height, licence: `${String(p.license).toUpperCase()} ${p.license_version || ''}`.trim(), licenceUrl: p.license_url, credit: p.attribution || `${p.title} by ${p.creator}`, use: 'download' }))
  }
}
const KEYS = { pexels: 'PEXELS_API_KEY', unsplash: 'UNSPLASH_ACCESS_KEY', pixabay: 'PIXABAY_API_KEY' }

export async function findImages({ query, count = 6, orientation, provider }, env = process.env) {
  const order = provider ? [provider] : [...Object.keys(KEYS).filter(p => env[KEYS[p]]), 'openverse', 'commons']
  const problems = []
  for (const p of order) {
    if (!photo[p]) throw new Error(`Unknown provider ${p}`)
    if (KEYS[p] && !env[KEYS[p]]) { problems.push(`${p} needs ${KEYS[p]}`); continue }
    try { const images = await photo[p]({ query, count, orientation }, env[KEYS[p]]); if (images.length) return { images, problems } } catch (e) { problems.push(`${p}: ${e.message}`) }
  }
  return { images: [], problems }
}

const privateIp = ip => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1?$|f[cd]|fe80|::ffff:)/i.test(ip)
export async function safeUrl(u, look = lookup) {
  const url = new URL(u)
  if (url.protocol !== 'https:') throw new Error('Only https links are allowed')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  const ips = isIP(host) ? [host] : (await look(host, { all: true })).map(a => a.address)
  if (!ips.length || ips.some(privateIp)) throw new Error('That address is not a public website')
  return url
}
export function inside(project, file) {
  const root = resolve(project), full = resolve(root, file), rel = relative(root, full)
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('The file must be inside the project folder')
  return full
}
export async function saveImage({ project, file, image }, env = process.env, look) {
  const out = { page: image.page, credit: image.credit, licence: image.licence, source: image.source }
  if (image.use === 'hotlink' || image.source === 'Unsplash') {
    if (image.track && env.UNSPLASH_ACCESS_KEY && new URL(image.track).hostname === 'api.unsplash.com') await getJson(image.track, { Authorization: `Client-ID ${env.UNSPLASH_ACCESS_KEY}` })
    out.src = image.url
  } else {
    if (!/^\.(jpe?g|png|webp|avif|gif)$/i.test(extname(file))) throw new Error('Save images as jpg, png, webp, avif or gif')
    let url = await safeUrl(image.url, look), r
    for (let i = 0; i < 4; i++) {
      r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'manual', signal: AbortSignal.timeout(30000) })
      if (r.status < 300 || r.status > 399) break
      url = await safeUrl(new URL(r.headers.get('location'), url).href, look)
    }
    if (!r.ok) throw new Error(`The image host answered ${r.status}`)
    if (!/^image\/(jpeg|png|webp|avif|gif)/.test(r.headers.get('content-type') || '')) throw new Error('That link is not a photo file')
    if (+r.headers.get('content-length') > 15e6) throw new Error('The image is over 15 MB')
    const data = Buffer.from(await r.arrayBuffer())
    if (data.length > 15e6) throw new Error('The image is over 15 MB')
    const full = inside(project, file)
    await mkdir(dirname(full), { recursive: true }); await writeFile(full, data)
    out.src = file
  }
  const credits = join(resolve(project), 'credits.json')
  let list = []
  try { list = JSON.parse(await readFile(credits, 'utf8')) } catch (e) { if (e.code !== 'ENOENT') throw new Error('credits.json could not be read, so nothing was added to it') }
  await writeFile(credits, JSON.stringify([...list.filter(c => c.src !== out.src), out], null, 2) + '\n')
  return out
}

export async function findIcons({ query, count = 12 }) {
  const d = await getJson('https://api.iconify.design/search?' + q({ query, limit: Math.max(32, count) }))
  return d.icons.slice(0, count).map(id => { const [set, name] = id.split(':'), c = d.collections?.[set]; return { id, svg: `https://api.iconify.design/${set}/${name}.svg`, set: c?.name || set, licence: c?.license?.title || 'check the set' } })
}

let models
export async function find3d({ query, count = 6, type = 'models' }) {
  models ??= {}
  models[type] ??= await getJson('https://api.polyhaven.com/assets?' + q({ type }))
  const w = query.toLowerCase().match(/[a-z0-9]+/g) || []
  const found = Object.entries(models[type]).map(([id, a]) => [id, a, w.filter(x => `${id} ${a.name} ${(a.tags || []).join(' ')} ${(a.categories || []).join(' ')}`.toLowerCase().includes(x)).length]).filter(x => x[2]).sort((a, b) => b[2] - a[2] || (b[1].download_count || 0) - (a[1].download_count || 0)).slice(0, count)
  return { results: found.map(([id, a]) => ({ id, name: a.name, page: `https://polyhaven.com/a/${id}`, files: `https://api.polyhaven.com/files/${id}`, licence: 'CC0', polygons: a.polycount })),
    forBuildings: 'Realistic whole buildings are rare here. Ask the owner for a GLB from their architect first, then look on Sketchfab (login and credit needed) or Kenney and Quaternius for low-poly ones.' }
}
