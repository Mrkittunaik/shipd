import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { components, matchRecipe, matchStyles, recipes, ROOT, tokens } from './lib.js'
import { apiNotes, buildSchema } from './schema.js'

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
export async function startProject({ project, name, brief = '', kind, style, brandColour, corners, currency, locale, parts = ['site', 'admin', 'backend'] }) {
  if (!isAbsolute(project)) throw new Error('Give the full path of the project folder')
  const r = recipes.find(x => x.id === kind) || matchRecipe(brief), styleId = style || matchStyles(brief, r.id)[0].id
  const site = tokens(styleId, brandColour, corners), admin = tokens('control-room', brandColour || site.palette.accent)
  await mkdir(project, { recursive: true })
  const made = [], kept = []
  const put = async (file, text) => { const to = join(project, file); if (existsSync(to)) { kept.push(file); return } await mkdir(join(to, '..'), { recursive: true }); await writeFile(to, text); made.push(file) }
  const schema = buildSchema(r, { name, currency, locale })
  if (parts.includes('site')) {
    await put('public/style.css', `@import url("${site.fontUrl}");\n${site.css}\n`)
    await put('public/site.js', await readFile(join(ROOT, 'starter/public/site.js'), 'utf8'))
    await put('public/index.html', `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(name)}</title>\n<meta name="description" content="">\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n${r.sections.map(([id, job]) => `<!-- ${id}: ${job.replace(/--/g, '-')} -->`).join('\n')}\n<script type="module" src="site.js"></script>\n</body>\n</html>\n`)
  }
  if (parts.includes('admin')) { for (const f of await readdir(join(ROOT, 'starter/admin'))) await put('admin/' + f, await readFile(join(ROOT, 'starter/admin', f), 'utf8')); await put('admin/theme.css', `@import url("${admin.fontUrl}");\n${admin.css}\n`) }
  if (parts.includes('admin') || parts.includes('backend')) { await put('schema.json', JSON.stringify(schema, null, 2) + '\n'); await put('API.md', apiNotes(schema)) }
  if (parts.includes('backend')) {
    for (const f of ['server.js', 'server.test.js']) await put(f, await readFile(join(ROOT, 'starter', f), 'utf8'))
    await put('package.json', JSON.stringify({ name: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'site', private: true, type: 'module', engines: { node: '>=22.13' }, scripts: { start: 'node server.js', setup: 'node server.js setup', test: 'node --test' } }, null, 2) + '\n')
    await put('.gitignore', 'node_modules\ndata\nuploads\n.env\n')
  }
  await put('shipd.md', `# ${name}\n\nBrief: ${brief || 'not written yet'}\nKind: ${r.id}. Style: ${styleId}.${corners ? ` Corners: ${corners}.` : ''}${brandColour ? ` Brand colour: ${brandColour}.` : ''}\n\n${r.look}\n\n## Sections\n${r.sections.map(([a, b]) => `- [ ] ${a}: ${b}`).join('\n')}\n\n## Pages\n${r.pages.map(p => `- [ ] ${p}`).join('\n')}\n`)
  return { made, keptAsTheyWere: kept, kind: r.id, style: styleId, look: r.look, sections: r.sections.map(([id, job]) => ({ id, job })), lists: schema.entities.map(e => e.slug), run: 'npm run setup (makes the owner login, ask the person to type it), then npm start', next: `Write the whole home page in one pass into public/index.html using the variables in style.css. Get the code of several components with one find_components call (ids). ${components.length} are available. Then one check_page.` }
}
