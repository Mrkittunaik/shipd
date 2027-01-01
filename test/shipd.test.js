import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { audit } from '../src/audit.js'
import { findImages, inside, safeUrl, saveImage } from '../src/assets.js'
import { findBrowser, pageUrl } from '../src/check.js'
import { components, contrast, CORNERS, findFonts, fonts, designData, guide, libraries, matchRecipe, matchStyles, plan, readSkill, recipes, ROOT, searchDesign, skills, styles, tokens } from '../src/lib.js'
import { GUIDES } from '../src/server.js'
import { startProject } from '../src/start.js'

const run = promisify(execFile), BIN = join(ROOT, 'bin/shipd.js')
const tmp = () => mkdtemp(join(tmpdir(), 'shipd-'))

test('briefs reach the right plan', () => {
  for (const [b, k] of [['a bakery that sells bread online', 'shop'], ['restaurant with table booking', 'restaurant'], ['villa project with a 3D building', 'property'], ['ai saas tool', 'saas'], ['wedding photographer portfolio', 'portfolio'], ['charity trust donations', 'ngo'], ['telugu matrimony website', 'matrimony'], ['an informative website about farming laws', 'information'], ['dental clinic', 'clinic'], ['cnc laser cutting factory', 'manufacturer'], ['study abroad consultancy', 'consultancy'], ['hotel rooms booking', 'hotel'], ['cctv technician service', 'home-services'], ['job portal', 'jobs'], ['interior design studio', 'interiors'], ['college website', 'school'], ['hostel rooms rent', 'marketplace'], ['zzz', 'service']]) assert.equal(matchRecipe(b).id, k, b)
  assert.deepEqual(matchStyles('bakery', 'shop').map(s => s.id).slice(0, 2), ['aurora', 'market-stall']); assert.equal(matchStyles('dark premium gym', 'gym')[0].id, 'midnight')
  const p = plan('saree shop', { stack: 'Python' }); assert.equal(p.stack, 'Python'); assert.equal(p.phases.length, 3); assert.equal(p.styleOptions[1].id, 'heritage-craft')
})
test('every style is readable, and any brand colour becomes readable', () => {
  for (const s of styles) {
    for (const brand of [undefined, '#ffff00', '#ff8800', '#000', '#ffffff', '#7a7a7a']) for (const [k, v] of Object.entries(tokens(s.id, brand).checks)) assert.ok(v >= 4.5, `${s.id} ${brand} ${k} ${v}`)
  }
  assert.match(tokens('heritage-craft').css, /font-weight: 400; line-height: 1.05/); assert.match(tokens('blueprint').fontUrl, /wght@/)
  assert.throws(() => tokens('quiet-lab', 'red;}')); assert.equal(Math.round(contrast('#000', '#fff')), 21)
})
test('components and guides are complete', () => {
  assert.equal(new Set(components.map(c => c.id)).size, components.length)
  for (const c of components) assert.ok(c.name && c.use && c.code.includes('<'), c.id)
  const ids = new Set(components.map(c => c.id)); for (const s of styles) for (const b of s.buttons) assert.ok(ids.has(b), `${s.id} ${b}`)
  for (const g of GUIDES) assert.ok(guide(g).length > 400)
  for (const r of recipes) assert.ok(r.sections.length > 4 && r.admin.length && Object.keys(r.entities).length)
})
test('our own components pass our own audit', async () => { const r = await audit(join(ROOT, 'components')); assert.deepEqual(r.findings.filter(f => f.level === 'error'), []) })
test('audit finds generated design and passes a clean page', async () => {
  const d = await tmp()
  await writeFile(join(d, 'bad.html'), '<html><style>h1{background:linear-gradient(90deg,#8b5cf6,#3b82f6);background-clip:text;font-family:Inter}a{outline:none}</style><h1>Elevate your day</h1><img src="a.jpg"><b>10,000+</b><div onclick="x()">Go</div></html>')
  const ids = (await audit(d)).findings.map(f => f.id); for (const i of ['purple-gradient', 'gradient-text', 'stock-phrase', 'unproven-number', 'img-alt', 'no-focus', 'div-button', 'viewport', 'lang', 'default-font']) assert.ok(ids.includes(i), i)
  const e = await tmp(); await writeFile(join(e, 'ok.html'), '<html lang="en"><head><meta name="viewport" content="width=device-width"><title>Lake Road Bakery</title><meta name="description" content="Bread in Warangal"></head><style>h1{font-family:Gloock}</style><h1>Bread at 7 am</h1><img src="a.jpg" alt="Loaf"></html>')
  const r = await audit(e); assert.equal(r.pass, true); assert.deepEqual(r.findings, [])
})
test('photo search uses keys when set and falls back to Openverse', async t => {
  const calls = []; t.mock.method(globalThis, 'fetch', async u => { calls.push(String(u)); return String(u).includes('pexels') ? new Response('', { status: 429 }) : Response.json({ results: [{ title: 'Loaf', url: 'https://x.org/a.jpg', license: 'by', license_version: '2.0', attribution: 'Loaf by A', foreign_landing_url: 'https://x.org' }] }) })
  const r = await findImages({ query: 'loaf' }, { PEXELS_API_KEY: 'k' }); assert.equal(r.images[0].licence, 'BY 2.0'); assert.match(r.problems[0], /429/); assert.match(calls[1], /license_type=commercial%2Cmodification/)
})
test('saving a photo keeps its credit, stays in the project and refuses private addresses', async t => {
  const d = await tmp(), pub = async () => [{ address: '93.184.216.34' }]
  t.mock.method(globalThis, 'fetch', async () => new Response('img', { headers: { 'content-type': 'image/jpeg' } }))
  const image = { source: 'Openverse', url: 'https://x.org/a.jpg', credit: 'Loaf by A', licence: 'BY 2.0', use: 'download' }
  await saveImage({ project: d, file: 'public/a.jpg', image }, {}, pub); await saveImage({ project: d, file: 'public/a.jpg', image }, {}, pub)
  const c = JSON.parse(await readFile(join(d, 'credits.json'), 'utf8')); assert.equal(c.length, 1); assert.equal(c[0].credit, 'Loaf by A')
  await assert.rejects(saveImage({ project: d, file: '../a.jpg', image }, {}, pub)); await assert.rejects(saveImage({ project: d, file: 'a.js', image }, {}, pub))
  for (const u of ['http://x.org/a.jpg', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://169.254.169.254/a']) await assert.rejects(safeUrl(u))
  await assert.rejects(safeUrl('https://inner.example', async () => [{ address: '10.0.0.4' }])); assert.throws(() => inside(d, '/etc/passwd')); assert.throws(() => pageUrl('https://example.com'))
})
test('init keeps other servers and never overwrites a broken config', async () => {
  const d = await tmp(); await writeFile(join(d, '.mcp.json'), '{"mcpServers":{"other":{"command":"x"}}}')
  await run('node', [BIN, 'init', 'claude-code'], { cwd: d }); const c = JSON.parse(await readFile(join(d, '.mcp.json'), 'utf8'))
  assert.ok(c.mcpServers.other && c.mcpServers.shipd.args.includes('mcp')); assert.match(await readFile(join(d, '.claude/skills/shipd/SKILL.md'), 'utf8'), /^---\nname: shipd/)
  await mkdir(join(d, '.cursor')); await writeFile(join(d, '.cursor/mcp.json'), '{ // mine\n}'); await assert.rejects(run('node', [BIN, 'init', 'cursor'], { cwd: d })); assert.equal(await readFile(join(d, '.cursor/mcp.json'), 'utf8'), '{ // mine\n}')
})
test('the server works through a real MCP client', async () => {
  const c = new Client({ name: 't', version: '1' }); await c.connect(new StdioClientTransport({ command: 'node', args: [BIN, 'mcp'] }))
  try {
    assert.equal((await c.listTools()).tools.length, 16)
    const call = async (name, a) => c.callTool({ name, arguments: a })
    assert.equal(JSON.parse((await call('plan_site', { brief: 'grocery shop' })).content[0].text).kind, 'shop')
    assert.match((await call('get_style', { style: 'blueprint', brandColour: '#ff0' })).content[0].text, /--accent/)
    assert.match((await call('find_components', { ids: ['building-viewer', 'solid'] })).content[0].text, /GLTFLoader/); assert.equal((await call('find_components', { ids: ['nope'] })).isError, true)
    assert.match((await c.readResource({ uri: 'shipd://guide/seo' })).contents[0].text, /Search/); assert.match((await c.getPrompt({ name: 'build-website', arguments: { brief: 'tea stall' } })).messages[0].content.text, /tea stall/)
  } finally { await c.close() }
})
test('check_page photographs a page and finds sideways scroll', { skip: !findBrowser() && 'no browser' }, async () => {
  const { checkPage } = await import('../src/check.js'), d = await tmp(), f = join(d, 'i.html'); await writeFile(f, '<meta name=viewport content="width=device-width"><div id=wide style="width:900px;height:9px">x</div>')
  const [p, k] = await checkPage({ target: f }); assert.equal(p.facts.sidewaysScroll, true); assert.ok(p.facts.tooWide.includes('div#wide')); assert.equal(k.facts.sidewaysScroll, false); assert.ok(p.image.length > 500)
})
test('the library holds what the README says', () => {
  assert.ok(Object.keys(fonts).length >= 250); assert.ok(findFonts({ script: 'telugu' }).length >= 20); assert.ok(components.filter(c => c.kind === 'button').length >= 40); assert.equal(recipes.length, 32); assert.equal(styles.length, 23)
  for (const l of libraries.libraries) assert.ok(l.licence && l.url.startsWith('https://'), l.name)
  for (const s of styles) for (const f of Object.values(s.fonts)) assert.ok(fonts[f], `${s.id} ${f}`)
  const ids = new Set(styles.map(s => s.id)); for (const r of recipes) { assert.ok(r.look && r.styles.every(x => ids.has(x)), r.id) }
  for (const c of Object.keys(CORNERS)) assert.match(tokens('quiet-lab', undefined, c).css, /--radius-button: /)
})
test('start_project writes a site whose own tests pass, for every kind, and keeps existing files', { timeout: 300000 }, async () => {
  await Promise.all(recipes.map(async r => { const d = await tmp(); await writeFile(join(d, 'shipd.md'), 'mine'); const out = await startProject({ project: d, name: 'A "quoted" <name>', kind: r.id }); assert.deepEqual(out.keptAsTheyWere, ['shipd.md']); assert.equal(await readFile(join(d, 'shipd.md'), 'utf8'), 'mine'); assert.doesNotMatch(await readFile(join(d, 'public/index.html'), 'utf8'), /<name>/); await run('node', ['--test'], { cwd: d, env: { ...process.env, NODE_TEST_CONTEXT: undefined } }) }))
})
test('every outside skill opens, names its author and ships its licence', async () => {
  assert.ok(skills.length >= 24)
  for (const s of skills) { assert.match(readSkill(s.id), new RegExp(`by ${s.by}, ${s.licence}`)); for (const f of s.files) assert.ok((await readFile(join(ROOT, 'library', f), 'utf8')).length > 200); assert.match(await readFile(join(ROOT, 'library', s.files[0].split('/')[0], 'LICENSE'), 'utf8'), /MIT License|Apache License/) }
  assert.match(readSkill('emil-design-eng', 'recipes.md'), /button/i); assert.throws(() => readSkill('../../etc')); assert.throws(() => readSkill('layout', '../LICENSE'))
  for (const k of designData) assert.ok(searchDesign(k, 'modern dashboard form button premium color chart animation').length, k)
})

test('find_images reads Wikimedia Commons and keeps only reusable licences', async t => {
  const page = (index, licence) => ({ index, title: `File:Dish ${index}.jpg`, imageinfo: [{ thumburl: `https://thumb.wikimedia.org/${index}.jpg?utm=1`, descriptionurl: 'https://commons.wikimedia.org/x', width: 1600, height: 1200, extmetadata: { LicenseShortName: { value: licence }, Artist: { value: '<a>Asha</a>' } } }] })
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ query: { pages: { 1: page(2, 'CC BY-SA 4.0'), 2: page(1, 'CC BY-NC 2.0') } } }), { headers: { 'content-type': 'application/json' } }))
  const r = await findImages({ query: 'biryani', provider: 'commons' }, {})
  assert.equal(r.images.length, 1); assert.equal(r.images[0].credit, 'Asha, CC BY-SA 4.0, Wikimedia Commons')
})
