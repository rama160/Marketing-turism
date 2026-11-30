// Private evidence-driven strategy; no public CMS writes, backlinks, or direct Google scraping.
const DAY=86400000,MONTH_LIMIT=208,DAY_LIMIT=7;
const norm=x=>String(x??"").normalize("NFKC").toLowerCase().replace(/[’‘]/g,"'").trim().replace(/\s+/g," ");
const safeQuery=q=>typeof q==="string"&&q.length>=3&&q.length<=140&&!/[@<>\\]|https?:|www\.|\d{7,}|[\u0000-\u001f]/i.test(q);
const pairKey=(q,p)=>norm(q)+"|"+p;
const parse=(x,fallback=null)=>{try{return JSON.parse(x)}catch{return fallback}};
const okRow=x=>typeof x?.query==="string"&&safeQuery(x.query)&&typeof x.path==="string"&&Number.isFinite(x.position)&&x.position>=1&&Number.isInteger(x.impressions)&&x.impressions>0&&Number.isInteger(x.clicks)&&x.clicks>=0&&x.clicks<=x.impressions;
const rows=r=>r?.sections?.pairs?.status==="MEASURED"?(r.sections.pairs.rows||[]).filter(okRow):[];
const date=x=>Number.isFinite(Date.parse(x));
const fresh=(r,now,days)=>date(r?.checked_at)&&Date.parse(r.checked_at)<=now+300000&&Date.parse(r.checked_at)>=now-days*DAY;
const wrongIsland=(q,p)=>/dream beach|devil.?s tears?|mangrove|panorama point|mahagiri|yellow bridge/.test(norm(q))&&/\bnusa penida\b/.test(norm(q))&&!/\bnusa lembongan\b/.test(norm(q))&&/nusa-lembongan|snorkeling-mangrove-point/.test(p||"");
const brand=q=>/\bnusa\s*penida\s*experiences\b|nusapenidaexperiences/.test(norm(q));
const topicCatalog={
 west:[["penida-west-day-route","West tour satu hari"],["penida-west-east-choice","Memilih Barat atau Timur"]],
 east:[["penida-east-day-route","East tour: viewpoint atau turun ke pantai"],["penida-viewpoints-access","Akses destinasi dan mobilitas"]],
 penida:[["penida-west-east-choice","Memilih Barat atau Timur"],["penida-viewpoints-access","Akses destinasi dan mobilitas"]],
 snorkeling:[["penida-snorkel-preparation","Persiapan snorkeling"],["penida-manta-guide","Manta Bay vs Manta Point"]],
 lembongan:[["lembongan-two-days","Itinerary dua hari"],["lembongan-coastal-viewpoints","Panduan viewpoint pesisir"],["lembongan-mangrove-visit","Mangrove darat vs snorkeling"]],
 boat:[["sanur-boat-preparation","Check-in dan bagasi fast boat"],["gili-boat-planning","Transfer Lembongan–Gili"]]
};
const articleLink={west:"west",east:"east",penida:"island",snorkeling:"snorkeling",lembongan:"lembongan",boat:"boat"};
const ownHost=h=>h==="nusapenidaexperiences.com"||h==="www.nusapenidaexperiences.com";
function ownResult(results,path){const own=results.filter(x=>{try{return ownHost(new URL(x.url).hostname)}catch{return false}});return {position:own[0]?.rank??null,target_position:own.find(x=>new URL(x.url).pathname===path)?.rank??null,own_url:own[0]?.url??null};}
export function validateSerpResults(input){
 if(!input||typeof input!=="object"||!Array.isArray(input.results)||input.results.length<1||input.results.length>10||typeof input.complete!=="boolean")throw Error("Sertakan 1–10 hasil organik dan status kelengkapan.");
 const seen=new Set(),out=input.results.map(x=>{const rank=x.rank;if(!Number.isInteger(rank)||rank<1||rank>10||seen.has(rank))throw Error("Posisi organik harus unik, 1–10.");seen.add(rank);
  let u;try{u=new URL(x.url)}catch{throw Error("URL hasil tidak valid.");}
  if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.port||!u.hostname.includes(".")||u.href.length>1500)throw Error("URL hasil harus URL web publik.");
  return {rank,url:u.href,title:String(x.title||"").slice(0,200)};
 }).sort((a,b)=>a.rank-b.rank);
 if(input.complete&&(out.length!==10||out.some((x,i)=>x.rank!==i+1)))throw Error("Top 10 lengkap harus memuat posisi 1 sampai 10.");
 return {results:out,complete:input.complete};
}
function providerConfig(env){
 // Licensed provider contract, intentionally not a scraping vendor default. Secret config only.
 if(env.SEO_SERP_ENABLED!=="true")return {status:"DISABLED"};
 if(env.SEO_SERP_AUTHORIZED!=="true"||env.SEO_SERP_FREE_HARD_CAP!=="true")return {status:"APPROVAL_REQUIRED"};
 if(!env.SEO_SERP_FEED_URL||!env.SEO_SERP_FEED_TOKEN)return {status:"NOT_CONFIGURED"};
 try{const u=new URL(env.SEO_SERP_FEED_URL);if(u.protocol!=="https:"||u.username||u.password||u.hash||u.search||u.port||!u.hostname.includes(".")||/(^|\.)google\.(?:com|co\.id|com\.au|co\.uk)$/.test(u.hostname)||u.hostname==="localhost")throw Error();return {status:"READY",url:u.href};}catch{return {status:"INVALID_CONFIG"};}
}
export async function saveManualSerp(db,input,now=Date.now()){
 if(input?.owner_confirmed!==true)throw Error("Konfirmasi bahwa hasil berasal dari pencarian organik manual diperlukan.");
 const p=await db.prepare("SELECT id,keyword,locale FROM seo_keyword_plans WHERE id=? AND active=1").bind(String(input.plan_id||"")).first();
 if(!p||!safeQuery(p.keyword))throw Error("Keyword aktif tidak ditemukan.");
 const country=String(input.country||"").toUpperCase(),device=String(input.device||""),checked=String(input.checked_at||"");
 if(!/^[A-Z]{2}$/.test(country)||!["mobile","desktop"].includes(device)||!date(checked)||Date.parse(checked)>now+300000||Date.parse(checked)<now-90*DAY)throw Error("Negara, perangkat dan waktu pemeriksaan tidak valid.");
 const r=validateSerpResults(input);
 await db.prepare("INSERT OR IGNORE INTO seo_serp_snapshots(id,plan_id,keyword,locale,country,device,checked_at,source,results_json,complete) VALUES(?,?,?,?,?,?,?,'GOOGLE_MANUAL',?,?)").bind(crypto.randomUUID(),p.id,p.keyword,p.locale,country,device,new Date(checked).toISOString(),JSON.stringify(r.results),Number(r.complete)).run();
 return {saved:true,source:"GOOGLE_MANUAL",...ownResult(r.results,null)};
}
export async function collectLicensedSerp(db,env,{now=Date.now(),request=fetch}={}){
 const cfg=providerConfig(env);if(cfg.status!=="READY")return {status:cfg.status,attempted:0};
 const day=new Date(now).toISOString().slice(0,10),month=day.slice(0,7),stamp=new Date(now).toISOString();
 // Only individually approved public keyword phrases leave the application, not raw GSC queries.
 const approved=parse(env.SEO_SERP_APPROVED_KEYWORDS,[]);if(!Array.isArray(approved)||!approved.length)return {status:"KEYWORDS_NOT_APPROVED",attempted:0};
 const allow=new Set(approved.filter(safeQuery).map(norm)),country=String(env.SEO_SERP_COUNTRY||"ID").toUpperCase();
 if(!/^[A-Z]{2}$/.test(country))return {status:"INVALID_CONFIG",attempted:0};
 const plans=(await db.prepare("SELECT p.id,p.keyword,p.locale,p.priority,MAX(a.created_at) AS last_attempt FROM seo_keyword_plans p LEFT JOIN seo_serp_attempts a ON a.plan_id=p.id WHERE p.active=1 GROUP BY p.id ORDER BY last_attempt ASC,p.priority,p.id").all()).results||[];
 let attempted=0,saved=0,status="DONE";
 for(const p of plans){if(attempted>=DAY_LIMIT)break;if(!allow.has(norm(p.keyword))||!safeQuery(p.keyword)||!["id","en"].includes(p.locale))continue;
  if(date(p.last_attempt)&&Date.parse(p.last_attempt)>now-7*DAY)continue;
  const id=crypto.randomUUID();
  const claim=await db.prepare("INSERT OR IGNORE INTO seo_serp_attempts(id,day,month,plan_id,created_at,state) SELECT ?,?,?,?,?,'RESERVED' WHERE (SELECT count(*) FROM seo_serp_attempts WHERE month=?)<? AND (SELECT count(*) FROM seo_serp_attempts WHERE day=?)<?").bind(id,day,month,p.id,stamp,month,MONTH_LIMIT,day,DAY_LIMIT).run();
  if(claim.meta?.changes!==1)continue;
  attempted++;
  try{
   const response=await request(cfg.url,{method:"POST",redirect:"error",headers:{authorization:"Bearer "+env.SEO_SERP_FEED_TOKEN,"content-type":"application/json",accept:"application/json"},body:JSON.stringify({keyword:p.keyword,language:p.locale,country,device:"mobile",limit:10}),signal:AbortSignal.timeout(12000)});
   if(!response.ok)throw Error(response.status===429?"QUOTA":"PROVIDER_ERROR");
   const raw=await response.json();
   if(raw?.engine!=="google"||norm(raw.keyword)!==norm(p.keyword)||raw.country!==country||raw.language!==p.locale||raw.device!=="mobile"||!date(raw.checked_at)||Date.parse(raw.checked_at)>now+300000||Date.parse(raw.checked_at)<now-DAY)throw Error("SCOPE_MISMATCH");
   const r=validateSerpResults(raw);
   await db.batch([db.prepare("INSERT OR IGNORE INTO seo_serp_snapshots(id,plan_id,keyword,locale,country,device,checked_at,source,results_json,complete) VALUES(?,?,?,?,?,?,?,'LICENSED_FEED',?,?)").bind(id,p.id,p.keyword,p.locale,country,"mobile",new Date(raw.checked_at).toISOString(),JSON.stringify(r.results),Number(r.complete)),db.prepare("UPDATE seo_serp_attempts SET state='SAVED' WHERE id=?").bind(id)]);
   saved++;
  }catch(e){status=["QUOTA","SCOPE_MISMATCH"].includes(e?.message)?e.message:"PROVIDER_ERROR";await db.prepare("UPDATE seo_serp_attempts SET state=? WHERE id=?").bind(status,id).run();break;}
 }
 return {status,attempted,saved};
}
export function buildIntelligence({plans=[],paths=[],final=null,weekly=null,previous=null,indexes=[],evidence=[],articles=[],serps=[],now=Date.now()}={}){
 const allowed=new Set(paths),idx=new Map(indexes.map(x=>[String(x.url||"").replace(/^https:\/\/nusapenidaexperiences\.com/,""),x.status]));
 const finalRows=fresh(final,now,3)?rows(final):[],weekRows=fresh(weekly,now,3)?rows(weekly):[],prevRows=rows(previous),finalMap=new Map(finalRows.map(x=>[pairKey(x.query,x.path),x])),weekMap=new Map(weekRows.map(x=>[pairKey(x.query,x.path),x])),prevMap=new Map(prevRows.map(x=>[pairKey(x.query,x.path),x]));
 const validPrevious=previous?.range?.end&&final?.range?.start&&previous.range.end<final.range.start&&Date.parse(previous.range.end)-Date.parse(previous.range.start)===27*DAY&&Date.parse(final.range.end)-Date.parse(final.range.start)===27*DAY;
 const occupied=new Set(articles.filter(x=>x.published||x.review!=="REJECTED").map(x=>x.topic).filter(Boolean));
 const latestSerp=new Map();for(const s of serps){if(!latestSerp.has(s.plan_id))latestSerp.set(s.plan_id,s);}
 const targets=plans.filter(p=>p.active),mappedQueries=new Set(targets.map(p=>norm(p.keyword)));
 const items=targets.map(p=>{
  const path=allowed.has(p.target_path)?p.target_path:null,k=pairKey(p.keyword,path),f=finalMap.get(k),w=weekMap.get(k),old=validPrevious?prevMap.get(k):null,actual=w||f;
  const alternatives=weekRows.filter(x=>norm(x.query)===norm(p.keyword)&&x.path!==path).map(x=>({path:x.path,position:x.position,impressions:x.impressions}));
  const stable=!!(f&&old&&f.impressions>=30&&old.impressions>=30&&f.position<=10&&old.position<=10&&idx.get(path)==="INDEXED"&&!wrongIsland(p.keyword,path));
  const recovered=!!(f&&old&&f.impressions>=30&&old.impressions>=30&&old.position<=10&&f.position>10);
  const gapRows=evidence.filter(x=>norm(x.keyword)===norm(p.keyword)&&x.target_path===path).slice(0,3);
  const context=gapRows.length?gapRows:evidence.filter(x=>x.cluster===p.cluster&&x.target_path===path).slice(0,2);
  const availableTopics=topicCatalog[p.cluster]||[];
  const guide=availableTopics.find(([topic])=>topic===p.topic&&!occupied.has(topic))||availableTopics.find(([topic])=>!occupied.has(topic));
  const links=articles.filter(x=>x.published&&x.links?.includes(articleLink[p.cluster])).slice(0,4).map(x=>({title:x.title,slug:x.slug,path:"/"+p.locale+"/articles/"+x.slug}));
  const s=latestSerp.get(p.id),serpValid=s&&norm(s.keyword)===norm(p.keyword)&&s.locale===p.locale,serp=serpValid?{source:s.source,country:s.country,locale:s.locale,device:s.device,checked_at:s.checked_at,complete:!!s.complete,stale:!fresh(s,now,8),...ownResult(s.results,path),competitors:s.results.filter(r=>!ownHost(new URL(r.url).hostname)).slice(0,10).map(r=>({...r,intent_hint:/\b(guide|things to do|how to|itinerary|panduan|tips|cara)\b/i.test(r.title)?"GUIDE_HINT":/\b(book|tour|ticket|price|paket|harga|tiket|booking)\b/i.test(r.title)?"BOOKING_HINT":"UNKNOWN",audit_scope:"TITLE_URL_ONLY"}))}:null;
  let action="NO_DATA";
  if(wrongIsland(p.keyword,path))action="CHECK_INTENT";
  else if(!path)action="MAP";
  else if(["NOT_INDEXED","ALTERNATE"].includes(idx.get(path)))action="TECHNICAL";
  else if(recovered)action="RECOVER";
  else if(stable)action="PROTECT";
  else if(alternatives.length&&(!actual||alternatives.some(x=>x.position<actual.position)))action="CHECK_INTENT";
  else if(actual?.position<=10)action="EARLY_TOP10";
  else if(actual?.position<=30)action="QUICK_WIN";
  else if(actual)action="SUPPORT";
  else if(serp&&!serp.stale&&serp.position!=null)action="SERP_VISIBLE";
  const recommendation={CHECK_INTENT:"Tinjau relevansi destinasi, bahasa, dan canonical. Jangan optimalkan pencarian salah lokasi.",MAP:"Tentukan sasaran sesuai layanan yang benar; jangan membuat halaman duplikat.",TECHNICAL:"Periksa penyebab indexing, canonical dan status HTTP.",RECOVER:"Bandingkan dua periode final, indeks dan bukti persaingan; usulkan pemulihan selektif.",PROTECT:"Pertahankan halaman dan pantau. Tidak ada perubahan otomatis.",EARLY_TOP10:"Sinyal awal, belum stabil. Lindungi isi dan kumpulkan bukti.",QUICK_WIN:"Tinjau kebutuhan pencarian; usulkan artikel pendukung bila ada gap terverifikasi.",SUPPORT:"Bangun panduan yang membantu wisatawan; cek bukti kompetitor dan internal link.",SERP_VISIBLE:"Terlihat pada pemeriksaan SERP tertentu; belum berarti stabil.",NO_DATA:"Belum ada data target. Pantau indeks dan periksa intent."}[action];
  return {id:p.id,keyword:p.keyword,locale:p.locale,cluster:p.cluster,intent:p.intent,path,action,recommendation,indexing:idx.get(path)||"UNCHECKED",weekly:w?{position:w.position,impressions:w.impressions,clicks:w.clicks}:null,final:f?{position:f.position,impressions:f.impressions,clicks:f.clicks}:null,previous:old?{position:old.position,impressions:old.impressions,clicks:old.clicks}:null,stable,alternatives,serp,gaps:context.map(x=>({source:x.source,checked:x.checked,name:x.name,url:x.url,opportunity:String(x.opportunity||"").slice(0,500),scope:gapRows.length?"EXACT":"PAGE_CONTEXT"})),guide:guide?{topic:guide[0],title:guide[1],explicit_topic:guide[0]===p.topic,status:"CANDIDATE_REVIEW"}:null,related_articles:links};
 });
 const candidates=weekRows.filter(x=>!mappedQueries.has(norm(x.query))&&!brand(x.query)&&allowed.has(x.path)&&/\b(penida|lembongan|ceningan|sanur|gili|kelingking|manta|snorkel|dream beach|devil|mahagiri|yellow bridge)\b/i.test(x.query)).map(x=>({keyword:x.query,path:x.path,position:x.position,impressions:x.impressions,status:wrongIsland(x.query,x.path)?"REJECT_LOCATION":"REVIEW_INTENT"}));
 const order={TECHNICAL:0,RECOVER:1,CHECK_INTENT:2,QUICK_WIN:3,EARLY_TOP10:4,SERP_VISIBLE:5,SUPPORT:6,MAP:7,NO_DATA:8,PROTECT:9};
 items.sort((a,b)=>order[a.action]-order[b.action]||Number(b.intent==="BUY")-Number(a.intent==="BUY")||(b.weekly?.impressions||0)-(a.weekly?.impressions||0)||a.keyword.localeCompare(b.keyword));
 const counts={targets:items.length,stable:items.filter(x=>x.stable).length,early:items.filter(x=>x.action==="EARLY_TOP10").length,quick:items.filter(x=>x.action==="QUICK_WIN").length,needs_work:items.filter(x=>!x.stable).length,mapped:items.filter(x=>x.path).length,serp_current:items.filter(x=>x.serp&&!x.serp.stale).length,with_evidence:items.filter(x=>x.gaps.length).length,expansion:candidates.length};
 return {checked_at:new Date(now).toISOString(),counts,items,candidates,periods:{final:final?.range||null,weekly:weekly?.range||null,previous:validPrevious?previous.range:null},content_locked:true};
}
async function inputs(db,paths,now){
 const q=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results||[];
 const plans=await q("SELECT id,keyword,locale,cluster,intent,topic,target_path,active FROM seo_keyword_plans WHERE active=1 ORDER BY keyword LIMIT 500");
 const reports=await q("SELECT cache_key,report_json FROM seo_performance_reports WHERE cache_key IN ('7d:fresh','28d:final') AND status IN ('DONE','PARTIAL')");
 const map=new Map(reports.map(x=>[x.cache_key,parse(x.report_json)])),final=map.get("28d:final"),weekly=map.get("7d:fresh");
 let previous=null;if(final?.range?.start){const a=await q("SELECT report_json FROM seo_rank_history WHERE period='28d:final' AND json_extract(report_json,'$.range.end')<? AND json_extract(report_json,'$.sections.pairs.status')='MEASURED' ORDER BY checked_at DESC LIMIT 1",final.range.start);previous=parse(a[0]?.report_json);}
 const indexes=await q("SELECT url,status FROM seo_indexing_checks");
 const evidence=await q("SELECT keyword,cluster,target_path,source,checked,name,url,opportunity FROM seo_competitor_evidence ORDER BY checked DESC LIMIT 500");
 const articles=(await q("SELECT slug,draft_json,published_json FROM seo_articles")).map(x=>{const d=parse(x.draft_json,{}),p=parse(x.published_json,{});return {slug:x.slug,published:!!x.published_json,topic:d._research?.topic||null,review:d._review,title:p.title_en||d.title_en||x.slug,links:p.links||[]};});
 const serps=(await q("SELECT s.* FROM seo_serp_snapshots s JOIN (SELECT plan_id,MAX(checked_at) AS latest FROM seo_serp_snapshots GROUP BY plan_id) m ON s.plan_id=m.plan_id AND s.checked_at=m.latest ORDER BY s.checked_at DESC,s.id")).map(x=>({...x,results:parse(x.results_json,[])}));
 return {plans,paths,final,weekly,previous,indexes,evidence,articles,serps,now};
}
export async function readIntelligence(db,env,paths,now=Date.now()){
 const report=buildIntelligence(await inputs(db,paths,now));
 const month=new Date(now).toISOString().slice(0,7),count=await db.prepare("SELECT count(*) AS n FROM seo_serp_attempts WHERE month=?").bind(month).first();
 return {...report,provider:{status:providerConfig(env).status,credentials_present:!!(env.SEO_SERP_FEED_URL&&env.SEO_SERP_FEED_TOKEN),monthly_attempts:Number(count?.n||0),monthly_limit:MONTH_LIMIT,daily_limit:DAY_LIMIT,market:env.SEO_SERP_COUNTRY||"ID"},notice:"SERP tidak sama dengan posisi GSC. Bukti kompetitor tercatat bukan analisis halaman live. Gap dan artikel merupakan usulan, bukan perubahan publik."};
}
export async function refreshIntelligence(db,env,paths,now=Date.now()){
 const r=await readIntelligence(db,env,paths,now),day=r.checked_at.slice(0,10);
 // Persist aggregate evaluation only; per-keyword GSC history already lives in rank archive.
 await db.batch([db.prepare("INSERT INTO seo_intelligence_runs(day,checked_at,report_json) VALUES(?,?,?) ON CONFLICT(day) DO UPDATE SET checked_at=excluded.checked_at,report_json=excluded.report_json WHERE excluded.checked_at>=seo_intelligence_runs.checked_at").bind(day,r.checked_at,JSON.stringify({counts:r.counts,periods:r.periods,provider:r.provider})),db.prepare("DELETE FROM seo_intelligence_runs WHERE day<?").bind(new Date(now-90*DAY).toISOString().slice(0,10)),db.prepare("DELETE FROM seo_serp_snapshots WHERE checked_at<?").bind(new Date(now-90*DAY).toISOString()),db.prepare("DELETE FROM seo_serp_attempts WHERE day<?").bind(new Date(now-90*DAY).toISOString().slice(0,10))]);
 return r;
}
export async function intelligenceArticleRecommendations(db,now=Date.now()){
 // Only non-public ranking/evidence recommendations guide existing weekly draft selection.
 try{const paths=(await db.prepare("SELECT DISTINCT target_path FROM seo_keyword_plans WHERE active=1 AND target_path<>''").all()).results.map(x=>x.target_path);
 const r=buildIntelligence(await inputs(db,paths,now)),out={};
 for(const x of r.items){if(!x.guide||["PROTECT","CHECK_INTENT","TECHNICAL"].includes(x.action)||x.action==="MAP"&&(!["PLAN","LEARN"].includes(x.intent)||!x.guide.explicit_topic))continue;const score=x.action==="RECOVER"?5:x.action==="QUICK_WIN"?4:x.action==="MAP"?4:x.action==="SUPPORT"?3:x.action==="SERP_VISIBLE"?2:1;const current=out[x.guide.topic];if(!current||score>current.score){out[x.guide.topic]={score,topic:x.guide.topic,title:x.guide.title,target_keyword:x.keyword,target_path:x.path,reason:x.action,recommendation:x.recommendation,evidence:x.gaps.map(g=>({source:g.source,checked:g.checked,url:g.url,opportunity:g.opportunity,scope:g.scope})),checked_at:r.checked_at};}}
 return out;}catch{return {};}
}

export async function intelligenceTopicSignals(db){return Object.fromEntries(Object.entries(await intelligenceArticleRecommendations(db)).map(([k,v])=>[k,v.score]));}
