import {load} from 'cheerio'
import {readFileSync as read, writeFileSync as write, existsSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {repo,resolve,fallback} from './release.mjs'
const origin='https://anshumalivfx.github.io/swarmeling/'
const releases=JSON.parse(read('src/release.json'))
assert.equal(resolve([]),fallback)
assert.equal(resolve([{draft:true}]),fallback)
assert.equal(resolve([{tag_name:'v2',assets:[{name:'Swarmeling-a-arm64.dmg',state:'uploaded',size:4,browser_download_url:'https://example.com/a'}]}]),fallback)
const routes=['','parallel-codex-agents/','features/','download/','docs/','faq/','changelog/','privacy/']
const titles=new Set()
const linked=new Set()
for(const route of [...routes,'404/']){
 const $=load(read('dist/'+route+'index.html'))
 assert.equal($('main h1').length,1)
 assert(!titles.has($('title').text()))
 titles.add($('title').text())
 assert($('meta[name=description]').attr('content'))
 if(route!=='404/'){
 assert(!$('meta[name=robots]').attr('content')?.includes('noindex'))
 assert.equal($('meta[property="og:url"]').attr('content'),origin+route)
 assert.equal($('[rel=canonical]').attr('href'),origin+route)
 const data=JSON.parse($('script[type="application/ld+json"]').text())
 assert(data['@graph'].some(x=>x['@type']==='WebPage'&&x.url===origin+route))
 if(route==='faq/')assert.equal(data['@graph'].find(x=>x['@type']==='FAQPage').mainEntity.length,12)
 }
 for(const el of $('[href],[src],[data-src]')){
 const val=el.attribs.href||el.attribs.src||el.attribs['data-src']
 if(val.startsWith('#')){assert($(val).length);continue}
 if(val.startsWith('https://'))continue
 if(el.tagName==='a' && route!=='404/')linked.add(val.slice(12))
 assert(val.startsWith('/swarmeling/'),val)
 assert(existsSync('dist/'+val.slice(12)+(val.endsWith('/')?'index.html':'')),val)
 }
 if(route==='download/')assert.equal($('[data-event="download_clicked"]').attr('href'),releases.url)
}
for(const route of routes)assert(linked.has(route),'Missing internal link to '+route)
const demo=load(read('dist/demo/index.html'))
assert(demo('title').text().includes('Simulated'))
assert(demo('#browser-demo-notice').text().includes('No Codex calls'))
assert(demo('meta[http-equiv=Content-Security-Policy]').attr('content').includes("connect-src 'none'"))
for(const el of demo('script[src],link[href]')){
 const val=el.attribs.src||el.attribs.href
 assert(val.startsWith('./'),val)
 assert(existsSync('dist/demo/'+val.slice(2)),val)
}
copyFileSync('dist/404/index.html','dist/404.html')
write('dist/sitemap.xml','<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+routes.map(p=>'<url><loc>'+origin+p+'</loc></url>').join('')+'</urlset>')
write('dist/robots.txt','User-agent: *\nAllow: /\nSitemap: '+origin+'sitemap.xml\n')
write('dist/llms.txt',`# Swarmeling
> Local-first multi-agent coding workspace and CLI for independent Codex sessions.

- [Source](${repo})
- [Parallel Codex agents and Git worktrees](${origin}parallel-codex-agents/)
- [Interactive simulated demo](${origin}demo/)\n- [Quickstart](${origin}docs/)
- [Questions](${origin}faq/)
- [Architecture](${repo}/blob/main/ARCHITECTURE.md)
- [Configuration](${repo}/blob/main/docs/configuration.md)
- [macOS ARM64 preview and safety information](${origin}download/)
- [DMG ${releases.version}](${releases.url})
- [MIT license](${repo}/blob/main/LICENSE)

The local scheduler assigns a dependency graph to independent CLI processes. Editing tasks use Git worktrees. SQLite retains event history. The animated desktop displays task progress, terminal output and provider-reported usage where available. Human acceptance records a decision without merging. The offline demo is simulated.
`)
console.log('Checked routes, metadata, release fallback, JSON-LD and internal links')
