const $=(id:string)=>document.getElementById(id)
const {ga,clarity,version}=document.documentElement.dataset
const win=window as any
const enabled=/^G-[A-Z0-9]+$/.test(ga||'')||/^[a-z0-9]+$/i.test(clarity||'')
const blocked=navigator.doNotTrack==='1'||win.navigator.globalPrivacyControl
const pref='swarmeling.analytics.v1'
let accepted=false
try{accepted=Number(localStorage.getItem(pref))>Date.now()}catch{}
function choose(yes:boolean){
 try{localStorage.setItem(pref,String((yes?1:-1)*(Date.now()+180*86400000)));location.reload()}
 catch{$('status')!.textContent='Storage unavailable. Tracking defaults to off.'}
}
if($('status')){
 $('status')!.textContent=!enabled?'No measurement IDs configured. Tracking is off.':blocked?'Your browser has disabled analytics.':accepted?'Analytics enabled.':'Analytics off.'
 $('allow')!.hidden=!enabled||blocked
 $('allow')!.onclick=()=>choose(true)
 $('deny')!.onclick=()=>choose(false)
}
const platform=win.navigator.userAgentData?.platform||navigator.platform||''
const os=/Mac/i.test(platform)?'macOS':/Win/i.test(platform)?'Windows':/Linux/i.test(platform)?'Linux':'Other'
let arch='unknown'
if($('platform')&&os==='macOS'&&navigator.maxTouchPoints<2){
 win.navigator.userAgentData?.getHighEntropyValues(['architecture']).then(({architecture})=>{
 arch=architecture||'unknown'
 if(arch==='arm')$('platform')!.textContent='Recommended for this Apple Silicon Mac.'
 }).catch(()=>{})
}
let track=(event:string,params:Record<string,string>={})=>{}
if(enabled&&accepted&&!blocked){
 const script=(url:string)=>{const s=document.createElement('script');s.async=true;s.src=url;document.head.append(s)}
 const clean=(s:string)=>/^[a-z0-9_-]{1,60}$/i.test(s)?s:''
 const query=new URLSearchParams(location.search)
 const campaign=Object.fromEntries(['source','medium','campaign','content','term'].map(k=>['campaign_'+(k==='campaign'?'name':k),clean(query.get('utm_'+k)||'')]).filter(([,v])=>v))
 let source=''
 try{source=new URL(document.referrer).hostname}catch{}
 if(ga&&/^G-[A-Z0-9]+$/.test(ga)){
 win.dataLayer=win.dataLayer||[]
 win.gtag=function(){win.dataLayer.push(arguments)}
 win.gtag('js',new Date())
 win.gtag('config',ga,{page_location:location.origin+location.pathname,page_referrer:source?'https://'+source+'/':'',allow_google_signals:false,allow_ad_personalization_signals:false,cookie_expires:15552000,cookie_update:false,...campaign})
 script('https://www.googletagmanager.com/gtag/js?id='+ga)
 }
 if(clarity&&/^[a-z0-9]+$/i.test(clarity)&&!location.search&&!location.hash){
 win.clarity=function(){(win.clarity.q=win.clarity.q||[]).push(arguments)}
 win.clarity('consentv2',{ad_Storage:'denied',analytics_Storage:'granted'})
 script('https://www.clarity.ms/tag/'+clarity)
 }
 track=(event,params={})=>{
 win.gtag?.('event',event,{release_version:version,visitor_os:os,architecture:arch,referral_source:campaign.campaign_source||source||'direct',...params})
 win.clarity?.('event',event)
 }
 if('IntersectionObserver' in window){
 const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){track('feature_viewed',{feature:(e.target as HTMLElement).dataset.feature!});observer.unobserve(e.target)}}),{threshold:.5})
 document.querySelectorAll('[data-feature]').forEach(el=>observer.observe(el))
 }
 if(location.pathname.endsWith('/docs/'))track('documentation_viewed')
 if(location.pathname.endsWith('/changelog/'))track('release_notes_viewed')
}
document.addEventListener('click',e=>{
 const a=(e.target as Element).closest('a')
 if(!a)return
 const params={button_location:a.closest<HTMLElement>('[data-location]')?.dataset.location||'body'}
 if(a.dataset.event==='browser_demo_clicked'){
 track('browser_demo_clicked',params)
 }else if(a.dataset.event==='download_clicked'){
 const target={...params,target_os:'macOS',target_arch:'arm64'}
 track('platform_selected',target);track('download_clicked',target)
 }else if(a.hostname==='buymeacoffee.com')track('donation_clicked',params)
 else if(a.hostname==='github.com'){
 track('github_clicked',params)
 if(a.dataset.event)track(a.dataset.event,params)
 if(a.pathname.includes('/releases/tag/'))track('release_notes_viewed',params)
 if(a.pathname.includes('/docs/'))track('documentation_viewed',params)
 }
})
document.querySelectorAll<HTMLElement>('[data-platform]').forEach(d=>d.ontoggle=()=>{if(d.hasAttribute('open'))track('platform_selected',{target_os:d.dataset.platform!})})
if($('copy'))$('copy')!.onclick=async()=>{
 try{await navigator.clipboard.writeText(document.querySelector('pre')!.innerText);$('feedback')!.textContent='Copied.';track('installation_command_copied',{button_location:'source'})}
 catch{$('feedback')!.textContent='Select the commands above to copy manually.'}
}
const dialog=document.querySelector('dialog'),video=document.querySelector('video')
if(dialog&&video){
 $('play')!.onclick=()=>{dialog.showModal();video.src=video.dataset.src!;video.loop=!matchMedia('(prefers-reduced-motion: reduce)').matches;video.play().catch(()=>{})}
 video.onplaying=()=>track('demo_played',{button_location:'hero'})
 dialog.onclose=()=>video.pause()
}
document.querySelectorAll('.workflow details').forEach((d,index)=>d.addEventListener('toggle',()=>{
 if(d.hasAttribute('open')){
 track('feature_viewed',{feature:'step_'+index})
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)document.querySelectorAll<HTMLElement>('.bots i').forEach((bot,i)=>bot.animate([{transform:'none'},{transform:'translate('+ (10+index*8)+'px,-15px) rotate(8deg)'},{transform:'none'}],{duration:650,delay:110*i}))
 }
}))
if(enabled&&!blocked&&!$('status')){
 try{
 const previous=localStorage.getItem(pref)
 if(!previous||Math.abs(Number(previous))<Date.now()){
 $('consent')!.hidden=false
 $('yes')!.onclick=()=>choose(true)
 $('no')!.onclick=()=>choose(false)
 }
 }catch{}
}
