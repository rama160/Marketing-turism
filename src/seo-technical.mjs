// Read-only checks of the first-party public documents. No third-party scraping or paid tools.
import {indexingInventory} from "./seo-indexing.mjs";
const ORIGIN="https://nusapenidaexperiences.com",DAY=86400000;
const decode=s=>String(s||"").replace(/&amp;/gi,"&").replace(/&quot;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">");
const text=s=>decode(String(s||"").replace(/<[^>]*>/g," ")).trim().replace(/\s+/g," ");
const attrs=tag=>Object.fromEntries([...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(m=>[m[1].toLowerCase(),decode(m[2]??m[3]??m[4])]));
const tags=(html,tag)=>[...html.matchAll(new RegExp("<"+tag+"\\b[^>]*>","gi"))].map(m=>attrs(m[0]));
const urlOf=(value,base)=>{try{const u=new URL(value,base);return u.origin===ORIGIN&&!u.username&&!u.password?u:null;}catch{return null;}};
const normalizedPath=(value,base)=>urlOf(value,base)?.pathname||null;
export function inspectDocument(url,html,{status=200,headers={},elapsed=null}={}){
 const p=new URL(url).pathname,lang=p.startsWith("/en/")?"en":"id",issues=[];
 const issue=(code,severity,detail)=>issues.push({code,severity,detail});
 const links=tags(html,"link"),meta=tags(html,"meta"),canonical=links.filter(x=>(x.rel||"").toLowerCase().split(/\s+/).includes("canonical")).map(x=>x.href);
 const alternates=links.filter(x=>(x.rel||"").toLowerCase()==="alternate"&&x.hreflang&&x.href).map(x=>({lang:x.hreflang.toLowerCase(),href:x.href}));
 const titles=[...html.matchAll(/<title\b[^>]*>([\s\S]*?)<\/title>/gi)].map(m=>text(m[1]));
 const descriptions=meta.filter(x=>(x.name||"").toLowerCase()==="description").map(x=>x.content||"");
 const headings=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(m=>text(m[1]));
 const robots=meta.filter(x=>["robots","googlebot"].includes((x.name||"").toLowerCase())).map(x=>x.content||"").join(" ")+ " "+(headers["x-robots-tag"]||"");
 const declared=tags(html,"html")[0]?.lang||"";
 const body=html.replace(/<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)>/gi,"");
 const anchorPaths=[...new Set(tags(body,"a").filter(x=>x.href).map(x=>normalizedPath(x.href,url)).filter(Boolean))].filter(x=>x!==p).slice(0,250);
 const images=tags(body,"img");
 const missingAlt=images.filter(i=>!Object.hasOwn(i,"alt")).length;
 if(status!==200)issue("HTTP_STATUS","HIGH","HTTP "+status);
 else if(!/text\/html/i.test(headers["content-type"]||"text/html"))issue("CONTENT_TYPE","HIGH","Respons bukan HTML.");
 if(canonical.length!==1||canonical[0]!==url)issue("CANONICAL","HIGH","Canonical perlu satu URL absolut sesuai halaman.");
 if(/\bnoindex\b|\bnone\b/i.test(robots))issue("NOINDEX","HIGH","Direktif noindex terdeteksi.");
 if(!titles[0]||titles.length!==1)issue("TITLE","HIGH","Judul kosong atau ganda.");
 if(!descriptions[0]||descriptions.length!==1)issue("META_DESCRIPTION","MEDIUM","Deskripsi kosong atau ganda.");
 if(headings.length!==1||!headings[0])issue("H1","MEDIUM","H1 kosong atau jumlah bukan satu.");
 if(declared.split("-")[0]!==lang)issue("HTML_LANGUAGE","MEDIUM","Bahasa HTML tidak sesuai URL.");
 if(missingAlt)issue("IMAGE_ALT","MEDIUM",missingAlt+" gambar tidak memiliki atribut alt; alt kosong dekoratif tidak ditandai.");
 return {path:p,url,lang,status,canonical,alternates,title:titles[0]||"",description:descriptions[0]||"",headings,links:anchorPaths,images:images.length,missing_alt:missingAlt,html_bytes:new TextEncoder().encode(html).length,render_ms:elapsed,issues};
}
const expectedPeer=p=>{
 if(/^\/(en|id)\/(?:experiences\/|articles(?:\/|$))/.test(p))return p.replace(/^\/(en|id)\//,(_,l)=>"/"+(l==="en"?"id":"en")+"/");
 const pairs={"/west-tour.html":"/en/tours/west","/east-tour.html":"/en/tours/east","/island-tour.html":"/en/tours/island","/snorkeling.html":"/en/tours/snorkeling"};
 return pairs[p]||Object.keys(pairs).find(k=>pairs[k]===p)||null;
};
export function summarizeAudit(inventory,rows,now=Date.now()){
 const paths=new Set(inventory),byPath=new Map(rows.filter(x=>paths.has(x.path)&&now-Date.parse(x.checked_at)<=8*DAY).map(x=>[x.path,x]));
 const inbound=new Map(inventory.map(p=>[p,0]));for(const x of byPath.values())if(x.status===200)for(const p of x.links||[])if(inbound.has(p))inbound.set(p,inbound.get(p)+1);
 const complete=inventory.every(p=>byPath.has(p)&&byPath.get(p).status===200);
 const items=inventory.map(p=>{const x=byPath.get(p);if(!x)return {path:p,status:null,issues:[],inbound:null,checked_at:null};
  const issues=[...(x.issues||[])],peer=expectedPeer(p);
  if(peer&&paths.has(peer)&&x.status===200){const href=ORIGIN+peer,expected=peer.startsWith("/en/")?"en":"id",other=byPath.get(peer);
   if(!(x.alternates||[]).some(a=>a.lang===expected&&a.href===href))issues.push({code:"HREFLANG",severity:"HIGH",detail:"Alternate "+expected+" tidak cocok dengan "+peer});
   else if(other?.status===200&&!(other.alternates||[]).some(a=>a.href===ORIGIN+p&&a.lang===x.lang))issues.push({code:"HREFLANG_RECIPROCAL",severity:"HIGH",detail:"Alternate belum saling merujuk."});
  }
  for(const target of x.links||[]){const linked=byPath.get(target);if(linked&&linked.status>=400)issues.push({code:"INTERNAL_HTTP",severity:"HIGH",detail:"Tautan menuju "+target+" (HTTP "+linked.status+")"});}
  if(complete&&p!=="/"&&inbound.get(p)===0)issues.push({code:"ORPHAN_CANDIDATE",severity:"MEDIUM",detail:"Tidak ada tautan masuk dari dokumen sitemap yang diperiksa; tautan dinamis JS belum diperiksa."});
  return {...x,issues,inbound:inbound.get(p)};
 });
 const duplicates=(field,code)=>{const map=new Map();for(const x of items){if(x.status!==200||!x[field])continue;const k=x.lang+"|"+x[field].toLowerCase();const list=map.get(k)||[];list.push(x);map.set(k,list);}for(const list of map.values())if(list.length>1)for(const x of list)x.issues.push({code,severity:"MEDIUM",detail:"Sama dengan "+list.filter(y=>y!==x).map(y=>y.path).join(", ")});};
 duplicates("title","DUPLICATE_TITLE");duplicates("description","DUPLICATE_DESCRIPTION");
 return {total:inventory.length,checked:items.filter(x=>x.checked_at).length,complete,high:items.filter(x=>x.issues.some(i=>i.severity==="HIGH")).length,medium:items.filter(x=>x.issues.some(i=>i.severity==="MEDIUM")).length,items};
}
export function ctrCandidates(report){
 if(report?.range?.mode!=="final"||report?.sections?.pairs?.status!=="MEASURED")return [];
 return (report.sections.pairs.rows||[]).filter(x=>x.impressions>=30&&x.clicks===0&&x.position>=1&&x.position<=10).map(x=>({keyword:x.query,path:x.path,position:x.position,impressions:x.impressions,clicks:x.clicks,reason:"Final Top 10 dengan ≥30 impresi, tanpa klik; tinjau intent dan snippet."}));
}
const parse=s=>{try{return JSON.parse(s)}catch{return null}};
export async function readAudit(db,paths,now=Date.now()){
 const raw=(await db.prepare("SELECT path,checked_at,report_json FROM seo_technical_checks").all()).results||[];
 const report=summarizeAudit(paths,raw.map(x=>({...parse(x.report_json),checked_at:x.checked_at})),now);
 const cache=await db.prepare("SELECT report_json FROM seo_performance_reports WHERE cache_key='28d:final' AND status IN ('DONE','PARTIAL')").first();
 const counts=await Promise.all(["leads","quotes","bookings"].map(async t=>({entity:t,rows:(await db.prepare("SELECT status,count(*) AS n FROM "+t+" GROUP BY status").all()).results||[]})));
 return {...report,ctr:ctrCandidates(parse(cache?.report_json)),conversion:{totals:counts,organic_attribution:null,whatsapp_clicks:null,note:"Jumlah CRM semua sumber; GA4 read API belum terhubung. Klik WhatsApp bukan booking; rasio organik belum dapat dihitung."},notice:"HTML dokumen publik, bukan rendering browser. Waktu render bukan Core Web Vitals. Internal links dibatasi inventaris sitemap."};
}
export async function collectAudit(db,paths,request,{now=Date.now(),limit=4}={}){
 const stamp=new Date(now).toISOString(),key=stamp.slice(0,13);
 const lock=await db.prepare("INSERT OR IGNORE INTO seo_technical_runs(hour_key,checked_at) VALUES(?,?)").bind(key,stamp).run();if(lock.meta?.changes!==1)return {status:"RECENT",checked:0};
 const existing=(await db.prepare("SELECT path,checked_at FROM seo_technical_checks").all()).results||[],map=new Map(existing.map(x=>[x.path,x.checked_at]));
 const due=paths.filter(p=>!map.has(p)||now-Date.parse(map.get(p))>=DAY).sort((a,b)=>(map.get(a)||"").localeCompare(map.get(b)||"")).slice(0,Math.min(8,limit));
 for(const path of due){const url=ORIGIN+path,start=Date.now();let r;try{const res=await request(url);r=inspectDocument(url,await res.text(),{status:res.status,headers:Object.fromEntries(res.headers),elapsed:Date.now()-start});}catch{r={path,url,status:null,issues:[{code:"AUDIT_REQUEST",severity:"HIGH",detail:"Pemeriksaan gagal; bukan bukti halaman 404."}],links:[],alternates:[]};}
  await db.prepare("INSERT INTO seo_technical_checks(path,checked_at,report_json) VALUES(?,?,?) ON CONFLICT(path) DO UPDATE SET checked_at=excluded.checked_at,report_json=excluded.report_json WHERE excluded.checked_at>=seo_technical_checks.checked_at").bind(path,stamp,JSON.stringify(r)).run();}
 await db.prepare("DELETE FROM seo_technical_runs WHERE checked_at<?").bind(new Date(now-8*DAY).toISOString()).run();
 return {status:"DONE",checked:due.length};
}
export {indexingInventory};
