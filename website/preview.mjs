import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// Build the same browser-only preview as the desktop project's documented
// npm run preview. No Electron binary is needed to build static browser files.
const root = fileURLToPath(new URL('../', import.meta.url))
const npm = process.env.npm_execpath
assert(npm, 'Run this through npm run build in website/')
const run = (...args) => execFileSync(process.execPath, [npm, ...args], {
  cwd: root, stdio: 'inherit',
})
run('ci', '--ignore-scripts', '--no-fund', '--no-audit')
run('run', 'preview')

const source = join(root, 'dist/preview')
const target = join(root, 'website/public/demo')
rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
cpSync(source, target, { recursive: true })

const path = join(target, 'index.html')
let html = readFileSync(path, 'utf8')
assert(html.includes('<title>Swarmeling</title>'))
assert(html.includes("connect-src 'self'"))
assert(html.includes('<div id="root"></div>'))

// Make the hosted simulation unambiguous before a visitor starts a run.
// The existing browser bridge has no provider or filesystem capability;
// disallow fetch/XHR/WebSocket connections as a second line of defence.
html = html.replace('<title>Swarmeling</title>', '<title>Swarmeling · Simulated browser demo</title>\n<meta name="description" content="Interactive simulated Swarmeling task graph, 3D workspace and code diff. No Codex or local repository access.">\n<meta name="robots" content="noindex,follow">')
  .replace("connect-src 'self'", "connect-src 'none'")
  .replace('</head>', `<style>
    body{display:flex;flex-direction:column;height:100dvh;overflow:hidden}
    #browser-demo-notice{flex:none;display:flex;align-items:center;gap:10px 22px;flex-wrap:wrap;padding:10px 16px;background:#18231f;border-bottom:1px solid #315044;color:#d7e9df;font:500 13px/1.45 system-ui,sans-serif}
    #browser-demo-notice a{color:#85e7cb;font-weight:650;text-decoration:none;white-space:nowrap}
    #browser-demo-notice strong{color:#85e7cb}
    #root{min-height:0;flex:1}
    #root .shell{height:100%}
    @media(max-width:600px){#browser-demo-notice{font-size:12px;padding:8px 12px;gap:4px 12px}}
  </style></head>`)
  .replace('<div id="root"></div>', `<div id="browser-demo-notice" role="note"><a href="../">← Swarmeling home</a><span><strong>Browser simulation.</strong> Select Run demo to explore sample tasks and changes. No Codex calls or local files.</span></div><div id="root"></div>`)
writeFileSync(path, html)
console.log('Generated browser-only simulation at website/public/demo/')
