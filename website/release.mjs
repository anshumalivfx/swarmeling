import {writeFileSync} from 'node:fs'
export const repo='https://github.com/anshumalivfx/swarmeling'
export const fallback={version:'v0.1.0-alpha.1',date:'2027-01-01',size:122492251,url:repo+'/releases/download/v0.1.0-alpha.1/Swarmeling-0.1.0-arm64.dmg',digest:'ef8c1da6d92d8011150c328892c794b36dc809dfdefc9e2fb69e8345e9728749'}
export function resolve(list){
 const r=list.find(x=>!x.draft && /^v[\w.-]+$/.test(x.tag_name))
 const a=r?.assets.find(x=>x.state==='uploaded' && /^Swarmeling-[\w.-]+-arm64\.dmg$/.test(x.name))
 if(!a || a.browser_download_url!==repo+'/releases/download/'+r.tag_name+'/'+a.name || !a.size) return fallback
 return {version:r.tag_name,date:r.published_at.slice(0,10),size:a.size,url:a.browser_download_url,digest:a.digest?.split(':')[1],downloads:a.download_count}
}
if(import.meta.main){
 const get=async path=>{
  const response=await fetch('https://api.github.com/repos/anshumalivfx/swarmeling'+path,{signal:AbortSignal.timeout(8000)})
  if(!response.ok)throw Error(String(response.status))
  return response.json()
 }
 let data=fallback
 try{
  const [repository,list]=await Promise.all([get(''),get('/releases')])
  data={...resolve(list.sort((a,b)=>b.published_at?.localeCompare(a.published_at))),stars:repository.stargazers_count,forks:repository.forks_count,asOf:new Date().toISOString().slice(0,10)}
 }catch{console.warn('GitHub unavailable. Using verified alpha snapshot.')}
 writeFileSync('src/release.json', JSON.stringify(data))
}
