import {checkDemo} from "./demo-smoke.mjs"
import {checkConsent} from "./consent.mjs"
import {chromium} from 'playwright-core'
const browser=await chromium.launch({channel:'chrome',headless:true,...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {})})
try{
for(const width of [1440,390]){
 const p=await browser.newPage({viewport:{width,height:width===390?844:960}})
 p.on('pageerror',err=>console.log(err.message))
 const base=process.argv[2]||'http://127.0.0.1:4141/swarmeling/'
 await p.goto(base);await p.evaluate(()=>document.fonts.ready)
 await p.screenshot({path:'reports/view'+width+'.png'})
 await p.click('#play',{timeout:4000});await p.waitForTimeout(650);console.log('demo time',await p.locator('video').evaluate(v=>v.currentTime));await p.keyboard.press('Escape')
 for(const path of ['','parallel-codex-agents/','features/','download/','faq/','docs/','privacy/','changelog/']){
 const r=await p.goto(base+path)
 if(!r.ok()||await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth||Array.from(document.images).some(i=>!i.naturalWidth)))throw Error(path);console.log(width,path,r.status(),await p.evaluate(()=>[document.documentElement.scrollWidth,...Array.from(document.images).map(i=>i.naturalWidth)]))
 }
}
await checkDemo(browser,process.argv[2]||"http://127.0.0.1:4141/swarmeling/")
await checkConsent(browser,process.argv[2]||"http://127.0.0.1:4141/swarmeling/")
}finally{await browser.close()}
