#!/usr/bin/env node
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir, platform } from 'node:os'
import { dirname, join, resolve } from 'node:path'

const [cmd = process.stdin.isTTY ? 'help' : 'mcp', ...rest] = process.argv.slice(2)
const FROM = process.env.SHIPD_PACKAGE || 'github:Mrkittunaik/shipd'
const entry = { command: platform() === 'win32' ? 'cmd' : 'npx', args: [...(platform() === 'win32' ? ['/c', 'npx'] : []), '-y', FROM, 'mcp'] }
const desktop = () => platform() === 'darwin' ? join(homedir(), 'Library/Application Support/Claude/claude_desktop_config.json') : platform() === 'win32' ? join(process.env.APPDATA || join(homedir(), 'AppData/Roaming'), 'Claude/claude_desktop_config.json') : join(homedir(), '.config/Claude/claude_desktop_config.json')
const apps = {
  'claude-code': { name: 'Claude Code (this project)', file: () => resolve('.mcp.json'), key: 'mcpServers', skill: () => resolve('.claude/skills/shipd') },
  'claude-desktop': { name: 'Claude Desktop', file: desktop, key: 'mcpServers' },
  cursor: { name: 'Cursor (this project)', file: () => resolve('.cursor/mcp.json'), key: 'mcpServers' },
  vscode: { name: 'VS Code (this project)', file: () => resolve('.vscode/mcp.json'), key: 'servers', extra: { type: 'stdio' } }
}
const help = `Shipd, a website builder agent for the AI app you already use.

  shipd init <app>      connect it: ${Object.keys(apps).join(', ')}
  shipd audit [path]    find signs of generated design and accessibility gaps
  shipd check <file>    photograph a page on phone and desktop
  shipd doctor          show what is set up
  shipd mcp             run the server (your AI app does this)

Without installing: npx -y ${FROM} init claude-code`

async function init(id) {
  const app = apps[id]
  if (!app) throw new Error(`Say which app: ${Object.keys(apps).join(', ')}`)
  const file = app.file()
  let conf = {}
  if (existsSync(file)) {
    const raw = await readFile(file, 'utf8')
    try { conf = raw.trim() ? JSON.parse(raw) : {} } catch { throw new Error(`${file} is not plain JSON, so it was left alone. Add this under "${app.key}":\n${JSON.stringify({ shipd: { ...app.extra, ...entry } }, null, 2)}`) }
    await writeFile(file + '.before-shipd', raw)
  }
  conf[app.key] = { ...conf[app.key], shipd: { ...app.extra, ...entry, ...(conf[app.key]?.shipd?.env ? { env: conf[app.key].shipd.env } : {}) } }
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file + '.tmp', JSON.stringify(conf, null, 2) + '\n'); await rename(file + '.tmp', file)
  console.log(`Connected to ${app.name}\n  ${file}`)
  if (app.skill) { const { ROOT } = await import('../src/lib.js'); await cp(join(ROOT, 'skills/shipd'), app.skill(), { recursive: true }); console.log(`  ${app.skill()}`) }
  console.log('\nRestart the app, then ask: "Build a website for my bakery in Warangal with Shipd"')
}
try {
  if (cmd === 'mcp') await (await import('../src/server.js')).run()
  else if (cmd === 'init') await init(rest[0])
  else if (cmd === 'audit') {
    const r = await (await import('../src/audit.js')).audit(resolve(rest[0] || '.'))
    for (const f of r.findings) console.log(`${f.level.padEnd(5)} ${f.file}:${f.line}  ${f.why}${f.times > 1 ? ` (${f.times} times)` : ''}`)
    console.log(r.files ? `\n${r.files} files, ${r.errors} errors, ${r.warnings} warnings` : 'No web files found'); process.exitCode = r.pass ? 0 : 1
  } else if (cmd === 'check') {
    for (const x of await (await import('../src/check.js')).checkPage({ target: rest[0] || 'index.html' })) { await writeFile(`shipd-${x.size}.jpg`, Buffer.from(x.image, 'base64')); console.log(`shipd-${x.size}.jpg`, JSON.stringify(x.facts)) }
  } else if (cmd === 'doctor') {
    const { findBrowser } = await import('../src/check.js')
    console.log(`Node      ${process.version}\nBrowser   ${findBrowser() || 'not found, so page checks will not work'}\nPhotos    Openverse${['PEXELS_API_KEY', 'UNSPLASH_ACCESS_KEY', 'PIXABAY_API_KEY'].filter(k => process.env[k]).map(k => ', ' + k.split('_')[0].toLowerCase()).join('')}`)
  } else { console.log(help); if (!['help', '--help', '-h'].includes(cmd)) process.exitCode = 1 }
} catch (e) { console.error(e.message); process.exitCode = 1 }
