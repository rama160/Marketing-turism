import {spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
const origin="https://nusapenidaexperiences.com",paths=["/","/en/tours/snorkeling","/en/tours/west","/en/experiences/nusa-lembongan-island-tour","/en/articles/penida-snorkel-preparation-628af79d","/en/experiences/boat-ticket"];
mkdirSync("seo-speed-results",{recursive:true});
const summaries=[],stamp=new Date().toISOString();
const account=process.env.CLOUDFLARE_ACCOUNT_ID,token=process.env.CLOUDFLARE_API_TOKEN;
const request=async body=>{const r=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/d2409026-8e01-43b0-8e4c-8fa0617f45dc/query",{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const j=await r.json();if(!r.ok||!j.success||j.result?.some(x=>!x.success))throw Error("D1 audit HTTP "+r.status);};
if(!account||!token)throw Error("Existing scoped D1 credentials unavailable");
await request({sql:"CREATE TABLE IF NOT EXISTS seo_speed_audits(id TEXT PRIMARY KEY,path TEXT NOT NULL,checked_at TEXT NOT NULL,report_json TEXT NOT NULL)"});
for(const [i,path] of paths.entries()){
 const file="seo-speed-results/"+i+".json";
 const result=spawnSync("npx",["--yes","lighthouse@13.0.0",origin+path,"--only-categories=performance","--output=json","--output-path="+file,"--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage","--quiet"],{stdio:"inherit",timeout:120000});
 let summary={path,status:"FAILED",checked_at:stamp};
 if(result.status===0){try{const r=JSON.parse(readFileSync(file,"utf8")),a=r.audits;const metric=k=>Number.isFinite(a[k]?.numericValue)?a[k].numericValue:null;const opportunities=Object.values(a).filter(x=>x.score!==null&&x.score<0.9&&(x.details?.type==="opportunity"||Number(x.details?.overallSavingsMs)>0||Number(x.metricSavings?.LCP)>0||Number(x.metricSavings?.FCP)>0)).map(x=>({id:x.id,title:x.title,display:x.displayValue||null,savings_ms:x.details?.overallSavingsMs??x.metricSavings?.LCP??null,images:x.id==="image-delivery-insight"?(x.details?.items||[]).filter(i=>typeof i.url==="string"&&i.url.startsWith(origin+"/photos/")).slice(0,12).map(i=>({url:i.url,total_bytes:i.totalBytes??null,wasted_bytes:i.wastedBytes??null})):undefined})).slice(0,10);summary={path,checked_at:stamp,status:r.runtimeError?"FAILED":"MEASURED",source:"LIGHTHOUSE_MOBILE_LAB",version:r.lighthouseVersion,score:Math.round(r.categories.performance.score*100),lcp_ms:metric("largest-contentful-paint"),cls:metric("cumulative-layout-shift"),tbt_ms:metric("total-blocking-time"),fcp_ms:metric("first-contentful-paint"),speed_index_ms:metric("speed-index"),ttfb_ms:metric("server-response-time"),opportunities,final_url:r.finalDisplayedUrl||r.finalUrl,field_inp:null};}catch{}}
 summaries.push(summary);
 await request({sql:"INSERT OR REPLACE INTO seo_speed_audits(id,path,checked_at,report_json) VALUES(?,?,?,?)",params:[stamp+"|"+path,path,stamp,JSON.stringify(summary)]});
 console.log(JSON.stringify(summary));
}
writeFileSync("seo-speed-results/summary.json",JSON.stringify(summaries,null,2));
if(summaries.some(x=>x.status!=="MEASURED"))throw Error("One or more lab pages failed; partial results saved");
