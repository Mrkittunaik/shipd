import { readdir, readFile, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'

const SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', '.astro', 'vendor', 'coverage'])
const OK = /\.(html?|css|scss|jsx?|tsx?|vue|svelte|astro)$/i
async function walk(p, out = []) {
  const s = await stat(p)
  if (s.isFile()) return [p]
  for (const e of await readdir(p, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP.has(e.name)) await walk(join(p, e.name), out) } else if (e.isFile() && OK.test(e.name) && !/\.min\./.test(e.name)) out.push(join(p, e.name))
  }
  return out
}
const line = (t, i) => t.slice(0, i).split('\n').length
const markup = /\.(html?|jsx|tsx|vue|svelte|astro)$/i
// level: error = broken for someone, warn = looks generated or weak
export const rules = [
  ['purple-gradient', 'warn', /(linear|radial)-gradient\([^;]*(#(667eea|764ba2|6366f1|8b5cf6|a855f7|7c3aed)|indigo|purple|violet)|(from|via)-(indigo|purple|violet)-\d+/i, 'Purple-to-blue gradient, the most common sign of a generated page. Use the colours of this business.'],
  ['gradient-text', 'warn', /background-clip:\s*text|bg-clip-text/i, 'Gradient text. Make the heading strong with size and a plain colour.'],
  ['emoji-icon', 'warn', /<(div|span|i)[^>]*(icon)[^>]*>\s*\p{Extended_Pictographic}/iu, 'Emoji used as an icon. Use an SVG or no icon.', markup],
  ['stock-phrase', 'warn', /\b(unlock (your|the) potential|elevate your|seamless(ly)? (experience|integrat)|take your [\w ]{2,20} to the next level|cutting-edge|revolutioni[sz]e|one-stop (shop|solution)|in today's fast-paced)/i, 'Stock phrase. Say what this business does in plain words.'],
  ['placeholder', 'error', /lorem ipsum|your (text|title|company) here|placeholder text/i, 'Placeholder text is still on the page.'],
  ['unproven-number', 'warn', />\s*(\d{1,3}(,\d{3})+|\d+[kKmM]|\d{2,})\+\s*</, 'A round number with a plus. Keep it only if the owner gave you the figure.', markup],
  ['transition-all', 'warn', /transition:\s*all|\btransition-all\b/i, 'transition: all animates layout by accident. Name the properties.'],
  ['no-focus', 'error', /outline:\s*(none|0)\b/i, 'Focus outline removed. Keyboard users lose their place unless :focus-visible is styled.', null, t => !/:focus-visible/.test(t)],
  ['img-alt', 'error', /<img\b(?![^>]*\balt\s*=)[^>]*>/i, 'Picture without alt text.', markup],
  ['tiny-text', 'warn', /font-size:\s*(?:[0-9]|1[01])px|\btext-\[(?:[0-9]|1[01])px\]/i, 'Text under 12px is hard to read on a phone.'],
  ['full-vh', 'warn', /(?<!min-|max-)height:\s*100vh/i, '100vh is cut off by phone browser bars. Use min-height: 100svh.'],
  ['div-button', 'error', /<div[^>]*\bon(c|C)lick/, 'A clickable div does not work with a keyboard. Use a button or a link.', markup],
  ['dead-link', 'warn', /href=["']#["']/i, 'Link that goes nowhere.', markup]
]
export async function audit(path) {
  const files = (await walk(path)).filter(f => OK.test(f)), found = []
  let all = ''
  for (const f of files) {
    const t = await readFile(f, 'utf8'); all += t + '\n'
    const file = relative(path, f) || f
    for (const [id, level, re, why, only, when] of rules) {
      if ((only && !only.test(f)) || (when && !when(t))) continue
      const ms = [...t.matchAll(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g'))]
      if (ms.length) found.push({ id, level, file, line: line(t, ms[0].index), times: ms.length, why })
    }
    if (/<html/i.test(t) && /\.html?$/i.test(f)) {
      const need = (ok, id, level, why) => ok || found.push({ id, level, file, line: 1, times: 1, why })
      need(/<html[^>]*\blang=/i.test(t), 'lang', 'error', 'Add lang to <html>, such as lang="te" or lang="en".')
      need(/name=["']viewport["']/i.test(t), 'viewport', 'error', 'No viewport tag, so phones show a shrunken desktop page.')
      need(/<title>[^<]{3,}/i.test(t), 'title', 'error', 'No page title.')
      need(/name=["']description["']/i.test(t), 'description', 'warn', 'No description for search results.')
      const h1 = (t.match(/<h1\b/gi) || []).length
      need(h1 === 1, 'one-h1', 'warn', `The page has ${h1} h1 headings. Use one.`)
    }
  }
  if (/@keyframes|\banimate-|gsap|framer-motion|from ['"]motion/.test(all) && !/prefers-reduced-motion|useReducedMotion|motion-reduce/.test(all)) found.push({ id: 'reduced-motion', level: 'error', file: '(project)', line: 1, times: 1, why: 'There are animations but nothing for people who ask for less motion.' })
  const fonts = [...all.matchAll(/font-family:\s*["']?([A-Za-z][\w ]+)/g)].map(m => m[1].trim().toLowerCase())
  if (fonts.length && fonts.every(f => ['inter', 'roboto', 'arial', 'system-ui', 'sans-serif', 'inherit'].includes(f))) found.push({ id: 'default-font', level: 'warn', file: '(project)', line: 1, times: 1, why: 'Only default fonts. Pick a display face that fits this business.' })
  const errors = found.filter(f => f.level === 'error').length
  return { files: files.length, errors, warnings: found.length - errors, pass: files.length > 0 && errors === 0, findings: found.sort((a, b) => a.level.localeCompare(b.level)) }
}
