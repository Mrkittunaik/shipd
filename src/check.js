import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const PLACES = [process.env.SHIPD_BROWSER, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium', '/usr/bin/microsoft-edge',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  ...['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].flatMap(k => process.env[k] ? [`${process.env[k]}\\Google\\Chrome\\Application\\chrome.exe`, `${process.env[k]}\\Microsoft\\Edge\\Application\\msedge.exe`] : [])]
export const findBrowser = () => PLACES.find(p => p && existsSync(p))

export function pageUrl(target) {
  if (/^https?:\/\//i.test(target)) {
    const h = new URL(target).hostname
    if (!['localhost', '127.0.0.1', '[::1]'].includes(h)) throw new Error('check_page opens only files and localhost pages that you are building')
    return target
  }
  const f = resolve(target)
  if (!existsSync(f) || !/\.html?$/i.test(f)) throw new Error(`No HTML file at ${f}`)
  return pathToFileURL(f).href
}
const look = () => {
  const w = document.documentElement.clientWidth, name = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '')
  const seen = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && e.checkVisibility?.({ opacityProperty: true }) !== false }
  const box = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const rgba = c => { box.clearRect(0, 0, 1, 1); box.fillStyle = c; box.fillRect(0, 0, 1, 1); return [...box.getImageData(0, 0, 1, 1).data] }
  const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b }
  const behind = e => { for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' || ['absolute', 'fixed'].includes(s.position)) return null; const c = rgba(s.backgroundColor); if (c[3] > 250) return c; if (c[3]) return null } return [255, 255, 255, 255] }
  const wide = document.documentElement.scrollWidth > w + 1, weak = [], tiny = [], cut = []
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !seen(e) || ['SCRIPT', 'STYLE', 'OPTION'].includes(e.tagName)) continue
    const s = getComputedStyle(e), size = parseFloat(s.fontSize), words = e.textContent.trim().slice(0, 30)
    if (size < 12) tiny.push(`${name(e)} "${words}" ${size}px`)
    if (e.scrollWidth > e.clientWidth + 2 && s.overflowX === 'hidden' && s.textOverflow !== 'ellipsis' && s.display !== 'inline') cut.push(`${name(e)} "${words}"`)
    const b = behind(e), c = rgba(s.color); if (b && c[3] > 250 && !e.disabled) { const [x, y] = [lum(c), lum(b)].sort((p, q) => q - p), r = (x + .05) / (y + .05); if (r < (size >= 24 || (size >= 18.6 && +s.fontWeight >= 700) ? 3 : 4.5)) weak.push(`${name(e)} "${words}" ${r.toFixed(1)}`) }
  }
  // One button size and one section spacing across the page.
  const painted = e => { const s = getComputedStyle(e); return rgba(s.backgroundColor)[3] > 0 || parseFloat(s.borderTopWidth) > 0 }
  const distinct = list => [...new Set(list)].sort((a, b) => a - b)
  const buttonHeights = distinct([...document.querySelectorAll('button, a, input[type=submit]')].filter(e => seen(e) && getComputedStyle(e).display !== 'inline' && painted(e) && e.textContent.trim().length > 1).map(e => Math.round(e.getBoundingClientRect().height / 2) * 2))
  const sectionSpacing = distinct([...document.querySelectorAll('main > section')].filter(seen).map(e => Math.round(parseFloat(getComputedStyle(e).paddingTop))))
  return { height: document.documentElement.scrollHeight,
    unevenButtons: buttonHeights.length > 1 ? buttonHeights.map(h => `${h}px`) : [], unevenSections: sectionSpacing.length > 1 ? sectionSpacing.map(h => `${h}px`) : [], sidewaysScroll: wide, tooWide: wide ? [...document.querySelectorAll('body *')].filter(e => seen(e) && e.getBoundingClientRect().right > w + 1).slice(0, 5).map(name) : [],
    brokenPictures: [...document.images].filter(i => i.complete && !i.naturalWidth && i.getAttribute('src')).map(i => i.getAttribute('src')).slice(0, 8),
    smallTapTargets: [...document.querySelectorAll('button, a, input, select')].filter(e => { const r = e.getBoundingClientRect(); return seen(e) && getComputedStyle(e).display !== 'inline' && (r.height < 24 || r.width < 24) }).slice(0, 5).map(name),
    tinyText: tiny.slice(0, 5), weakContrast: weak.slice(0, 6), cutOffText: cut.slice(0, 5) }
}
// The whole page in one picture: cut into columns, so one look costs one image.
async function sheet(browser, shot, width, height) {
  const phone = width < 600, col = phone ? 300 : 640, scale = col / width, full = height * scale, rows = phone ? 1300 : 1500, n = Math.min(phone ? 5 : 2, Math.max(1, Math.ceil(full / rows))), h = Math.min(rows, Math.ceil(full))
  const p = await browser.newPage({ viewport: { width: n * (col + 12) - 12, height: h } })
  await p.setContent(`<style>body{margin:0;display:flex;gap:12px;background:#888}i{flex:0 0 ${col}px;height:${h}px;background:#888 url(data:image/jpeg;base64,${shot.toString('base64')}) 0 0/${col}px ${full}px no-repeat}</style>${Array.from({ length: n }, (_, k) => `<i style="background-position:0 ${-k * rows}px"></i>`).join('')}`, { waitUntil: 'load' })
  const image = await p.screenshot({ type: 'jpeg', quality: 82 }); await p.close()
  return { image, notShown: full > n * rows ? `The last ${Math.round((full - n * rows) / scale)}px are not in the picture. Use selector to see them.` : undefined }
}
export async function checkPage({ target, selector, sizes = ['phone', 'desktop'], motion = false }) {
  const url = pageUrl(target), exe = findBrowser()
  if (!exe) throw new Error('No Chrome, Edge or Chromium found. Install one, or set SHIPD_BROWSER to its path.')
  const { chromium } = await import('playwright-core')
  const browser = await chromium.launch({ executablePath: exe, args: process.getuid?.() === 0 ? ['--no-sandbox'] : [] })
  try {
    return await Promise.all(sizes.map(async size => {
      const phone = size === 'phone', width = phone ? 390 : 1440
      const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, isMobile: phone, hasTouch: phone, reducedMotion: motion ? 'no-preference' : 'reduce' })
      const page = await ctx.newPage(), errors = []
      page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
      await page.goto(url, { waitUntil: 'load', timeout: 30000 })
      // Walk down once so lazy pictures load.
      await page.evaluate(async () => { for (let y = 0; y < Math.min(document.documentElement.scrollHeight, 20000); y += 700) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)) } scrollTo(0, 0) }); await page.waitForTimeout(400)
      const facts = await page.evaluate(look); if (!phone) delete facts.smallTapTargets
      // Sticky bars would float over the middle of a full-page picture.
      if (!selector) await page.evaluate(() => { for (const e of document.querySelectorAll('body *')) if (getComputedStyle(e).position === 'sticky') e.style.position = 'relative', e.style.inset = 'auto' })
      let image
      if (selector) image = await page.locator(selector).first().screenshot({ type: 'jpeg', quality: 80 })
      else { const s = await sheet(browser, await page.screenshot({ type: 'jpeg', quality: 85, fullPage: true }), width, facts.height); image = s.image; if (s.notShown) facts.notShown = s.notShown }
      for (const k in facts) if (Array.isArray(facts[k]) && !facts[k].length) delete facts[k]
      await ctx.close()
      return { size, facts: { ...facts, ...(errors.length && { errors: [...new Set(errors)].slice(0, 5) }) }, image: image.toString('base64') }
    }))
  } finally { await browser.close() }
}
