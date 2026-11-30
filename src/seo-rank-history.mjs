// Owner-only reporting and suggestions; this module never writes public content.
const DAY=86400000;
const modes=["24h","7d:fresh","28d:final"];
const norm=x=>String(x??"").normalize("NFKC").trim().toLowerCase().replace(/[’‘]/g,"'").replace(/\s+/g," ");
const key=(q,p)=>norm(q)+"|"+p;
const measured=x=>x&&Number.isFinite(x.position)&&x.position>=1&&Number.isInteger(x.impressions)&&x.impressions>0&&Number.isInteger(x.clicks)&&x.clicks>=0&&x.clicks<=x.impressions;
const usable=r=>["MEASURED","NO_ROWS","FILTERED"].includes(r?.sections?.pairs?.status)&&Number.isFinite(Date.parse(r?.checked_at));
const allowedQuery=q=>q.length>=3&&q.length<=140&&!/[@<>\\]|https?:|www\.|\d{7,}|[\u0000-\u001f]/i.test(q);
const pairRows=r=>r?.sections?.pairs?.status==="MEASURED"&&Array.isArray(r.sections.pairs.rows)?r.sections.pairs.rows.filter(x=>measured(x)&&typeof x.query==="string"&&allowedQuery(x.query)&&typeof x.path==="string"):[];
const asPoint=(checked_at,range,observation,source,status)=>({checked_at,range,position:measured(observation)?observation.position:null,impressions:measured(observation)?observation.impressions:null,clicks:measured(observation)?observation.clicks:null,source,status});
export async function archiveRankReports(db,now=Date.now()){
 const rows=(await db.prepare("SELECT cache_key,report_json FROM seo_performance_reports WHERE cache_key IN ('24h','7d:fresh','28d:final') AND status IN ('DONE','PARTIAL')").all()).results||[];
 const writes=[];
 for(const x of rows){const r=JSON.parse(x.report_json);if(!usable(r)||Date.parse(r.checked_at)<now-90*DAY)continue;
  // Persist Top10 before the daily snapshot is overwritten. Each row contains its actual report scope.
  const top=pairRows(r).filter(x=>x.position<=10).map(x=>({...x,normalized:norm(x.query)}));
  if(top.length)writes.push(db.prepare("INSERT INTO seo_top10_watch(normalized,path,period,checked_at,range_json,observation_json) SELECT json_extract(value,'$.normalized'),json_extract(value,'$.path'),?,?,?,value FROM json_each(?) WHERE 1 ON CONFLICT(normalized,path,period) DO UPDATE SET checked_at=excluded.checked_at,range_json=excluded.range_json,observation_json=excluded.observation_json WHERE excluded.checked_at>seo_top10_watch.checked_at").bind(x.cache_key,r.checked_at,JSON.stringify(r.range),JSON.stringify(top)));
  writes.push(db.prepare("INSERT INTO seo_rank_history(day,period,checked_at,report_json) VALUES(?,?,?,?) ON CONFLICT(day,period) DO UPDATE SET checked_at=excluded.checked_at,report_json=excluded.report_json WHERE excluded.checked_at>seo_rank_history.checked_at").bind(r.checked_at.slice(0,10),x.cache_key,r.checked_at,x.report_json));
 }
 writes.push(db.prepare("DELETE FROM seo_rank_history WHERE day<?").bind(new Date(now-90*DAY).toISOString().slice(0,10)));
 writes.push(db.prepare("DELETE FROM seo_top10_watch WHERE checked_at<?").bind(new Date(now-90*DAY).toISOString()));
 await db.batch(writes);
}
const locationMismatch=(q,p)=>/dream beach|devil.?s tears?/.test(norm(q))&&/\bnusa penida\b/.test(norm(q))&&!/\bnusa lembongan\b/.test(norm(q))&&p.includes("nusa-lembongan-island-tour");
const reason={
 HOLD:"Pertahankan isi, URL, harga, foto dan penawaran. Pantau klik serta indexing.",
 EARLY:"Sinyal awal: jangan ubah halaman berdasarkan sampel kecil atau data sementara.",
 SUPPORT:"Cari kebutuhan wisatawan yang belum terjawab; usulkan artikel pendukung berbeda intent dan tautkan ke halaman utama.",
 RECOVER:"Periksa indeks, bukti kompetitor dan periode sebelumnya. Usulkan tindakan; jangan mengganti halaman publik.",
 MAP:"Petakan intent dan bahasa ke canonical yang tepat; jangan paksa keyword ke aktivitas yang tidak tersedia.",
 TECHNICAL:"Periksa alasan indeks/canonical terlebih dahulu; tidak ada pengajuan indeks otomatis.",
 NO_DATA:"Belum ada pasangan terukur. Pertahankan halaman, cek indexing dan riset intent.",
 CHECK_INTENT:"Periksa lokasi, bahasa atau target URL; jangan mengejar pencarian yang tidak sesuai.",
 REVIEW:"Tinjau bukti kompetitor dan kebutuhan pencarian; usulkan artikel/tautan yang relevan, bukan penulisan ulang."
};
export function buildRankDashboard({paths=[],plans=[],report=null,review=null,indexes=[],competitors=[],watch=[],period="7d:fresh",now=Date.now()}={}){
 const allowed=new Set(paths),rows=pairRows(report).filter(x=>allowed.has(x.path)),observed=new Map(rows.map(x=>[key(x.query,x.path),x]));
 const byQuery=new Map(),targets=new Map(),indexMap=new Map(indexes.map(x=>[x.url?.replace(/^https:\/\/nusapenidaexperiences\.com/,""),x.status]));
 const reviewMap=new Map((review?.pairs||[]).map(x=>[key(x.query,x.path),x]));
 const out=[],covered=new Set();
 for(const p of plans){if(!p.active)continue;const n=norm(p.keyword);if(!byQuery.has(n))byQuery.set(n,[]);byQuery.get(n).push(p);if(p.target_path&&allowed.has(p.target_path))targets.set(key(p.keyword,p.target_path),p);}
 function entry(p,o,path){
  const query=p?.keyword||o.query,planPath=p?.target_path||"",mapped=!!p&&allowed.has(planPath),idx=indexMap.get(path)||"UNCHECKED",rv=reviewMap.get(key(query,path));
  const related=competitors.filter(x=>norm(x.keyword)===norm(query)||(p?.cluster&&x.cluster===p.cluster));
  const exact=related.filter(x=>norm(x.keyword)===norm(query)&&x.target_path===path);
  const recent=exact.filter(x=>Number.isFinite(Date.parse(x.checked))&&Date.parse(x.checked)>=now-30*DAY);
  const competitor=recent[0]||exact[0]||related[0];
  let action=!mapped?"MAP":!o?"NO_DATA":o.position<=10?"HOLD":"SUPPORT";
  if(o&&(locationMismatch(query,path)||(!p&&byQuery.has(norm(query)))||(p&&path!==planPath)))action="CHECK_INTENT";
  else if(mapped&&["NOT_INDEXED","ALTERNATE"].includes(idx))action="TECHNICAL";
  else if(mapped&&o){if(rv?.action==="RECOVER_TOP10")action="RECOVER";else if(report?.range?.mode!=="final"||o.impressions<30)action=o.position<=30?"EARLY":"REVIEW";}
  const targetMatch=mapped&&path===planPath;
  return {keyword:query,locale:p?.locale||null,cluster:p?.cluster||null,intent:p?.intent||null,kind:p?"TARGET":"OBSERVED",path:path||null,target_path:planPath||null,target_match:targetMatch,indexing:idx,position:o?.position??null,impressions:o?.impressions??null,clicks:o?.clicks??null,ctr:o?o.clicks/o.impressions:null,action,recommendation:reason[action],competitor:competitor?{source:competitor.source,checked:competitor.checked,name:competitor.name,opportunity:String(competitor.opportunity||"").slice(0,450),scope:recent.includes(competitor)?"EXACT_RECENT":exact.includes(competitor)?"EXACT_OLDER":"CLUSTER_CONTEXT"}:null,competitor_count:exact.length};
 }
 for(const p of plans){if(!p.active)continue;const path=allowed.has(p.target_path)?p.target_path:null,o=path?observed.get(key(p.keyword,path)):null;out.push(entry(p,o,path));if(o)covered.add(key(o.query,o.path));}
 for(const o of rows){if(!covered.has(key(o.query,o.path)))out.push(entry(null,o,o.path));}
 const order={TECHNICAL:0,RECOVER:1,CHECK_INTENT:2,EARLY:3,HOLD:4,SUPPORT:5,REVIEW:6,MAP:7,NO_DATA:8};
 // Match historical observations by exact query + URL, never treat other periods as the current position.
 const history=new Map();
 for(const x of [...watch,...rows.filter(x=>x.position<=10).map(x=>({...x,period,checked_at:report?.checked_at,range:report?.range}))]){
  if(!measured(x)||x.position>10||!allowedQuery(x.query)||!allowed.has(x.path)||!modes.includes(x.period)||!Number.isFinite(Date.parse(x.checked_at))||Date.parse(x.checked_at)<now-90*DAY||Date.parse(x.checked_at)>now+300000)continue;
  const k=key(x.query,x.path),old=history.get(k);
  if(!old||x.checked_at>old.checked_at||(x.checked_at===old.checked_at&&x.period===period))history.set(k,x);
 }
 const watchInfo=(x,current)=>({position:x.position,impressions:x.impressions,clicks:x.clicks,period:x.period,checked_at:x.checked_at,range:x.range,location_mismatch:locationMismatch(x.query,x.path),status:!usable(report)?"REPORT_UNAVAILABLE":current?(current.position<=10?"CURRENT_TOP10":"CURRENT_OUTSIDE_TOP10"):"NO_CURRENT_DATA"});
 const existing=new Map(out.filter(x=>x.path).map(x=>[key(x.keyword,x.path),x]));
 const historic=[];
 for(const [k,x] of history){
  let item=existing.get(k);const current=observed.get(k);
  if(!item){item=entry(null,{query:x.query},x.path);item.kind="HISTORICAL";item.position=null;item.impressions=null;item.clicks=null;item.ctr=null;item.action=locationMismatch(x.query,x.path)?"CHECK_INTENT":"NO_DATA";item.recommendation=locationMismatch(x.query,x.path)?"Lokasi pencarian tidak sesuai; pantau historis saja, optimalkan destinasi yang benar.":"Pernah Top 10, belum ada pasangan terukur pada periode pilihan. Jangan anggap turun.";historic.push(item);}
  item.prior_top10=watchInfo(x,current);
  if(item.prior_top10.location_mismatch)item.recommendation="Lokasi pencarian tidak sesuai; pantau historis saja, optimalkan destinasi yang benar.";
  else if(!current)item.recommendation="Pernah Top 10; data periode pilihan belum tersedia. Pantau indeks dan data baru, jangan anggap turun.";
 }

 out.sort((a,b)=>order[a.action]-order[b.action]||Number(b.intent==="BUY")-Number(a.intent==="BUY")||(b.impressions??-1)-(a.impressions??-1)||a.keyword.localeCompare(b.keyword));
 out.push(...historic.sort((a,b)=>b.prior_top10.checked_at.localeCompare(a.prior_top10.checked_at)));
 return {items:out,counts:{watch:history.size,targets:plans.filter(p=>p.active).length,observed:rows.length,top10:rows.filter(x=>x.position<=10).length,quick:rows.filter(x=>x.position>10&&x.position<=30).length,unmapped:out.filter(x=>x.kind==="TARGET"&&!x.target_path).length},checked_at:report?.checked_at||null,range:report?.range||null,status:report?.sections?.pairs?.status||"NOT_RUN",provisional:report?.range?.mode!=="final",truncated:!!report?.sections?.pairs?.truncated,content_lock:true};
}
export async function readRankDashboard(db,paths,input={},now=Date.now()){
 const period=String(input.period||"7d:fresh");if(!modes.includes(period))throw Error("Periode ranking tidak valid.");
 const query=String(input.keyword||"").trim(),path=String(input.path||"").trim();
 if(query||path){
  if(!allowedQuery(query)||!paths.includes(path))throw Error("Pilih pasangan keyword dan URL publik.");
  const since=new Date(now-90*DAY).toISOString().slice(0,10);
  // Filter in SQLite to avoid returning large reports to the mobile browser.
  const compare="lower(trim(replace(replace(json_extract(value,'$.query'),'’',''''),'‘','''')))=? AND json_extract(value,'$.path')=?";
  const sql="SELECT day,checked_at,json_extract(report_json,'$.range') AS range_json,json_extract(report_json,'$.sections.pairs.status') AS status,(SELECT value FROM json_each(report_json,'$.sections.pairs.rows') WHERE "+compare+" LIMIT 1) AS observation FROM seo_rank_history WHERE period=? AND day>=? ORDER BY day";
  const rows=(await db.prepare(sql).bind(norm(query),path,period,since).all()).results||[];
  const points=new Map(rows.map(x=>[x.day,asPoint(x.checked_at,JSON.parse(x.range_json||"null"),x.observation?JSON.parse(x.observation):null,"ARCHIVE",x.status)]));
  // Earlier rank-agent reviews can contain partial observations. Only use matching period and mode,
  // never replace an actual archived report or infer absence from a partial review.
  const mode=period==="28d:final"?"FINAL":"FRESH",field=mode==="FINAL"?"final_period":"fresh_period";
  const older=(await db.prepare("SELECT day,checked_at,json_extract(report_json,'$."+field+"') AS range_json,(SELECT value FROM json_each(report_json,'$.pairs') WHERE "+compare+" AND json_extract(value,'$.mode')=? AND json_extract(value,'$.position') IS NOT NULL LIMIT 1) AS observation FROM seo_rank_reviews WHERE day>=? ORDER BY day").bind(norm(query),path,mode,since).all()).results||[];
  for(const x of older){if(points.has(x.day)||!x.observation||!x.range_json)continue;const range=JSON.parse(x.range_json),k=range.key||(range.preset==="24h"?"24h":range.preset+":"+range.mode);if(k!==period)continue;points.set(x.day,asPoint(x.checked_at,range,JSON.parse(x.observation),"LEGACY_PARTIAL","MEASURED"));}
  return {period,keyword:query,path,points:[...points.values()].sort((a,b)=>a.checked_at.localeCompare(b.checked_at)),retention_days:90};
 }
 const cached=await db.prepare("SELECT status,report_json FROM seo_performance_reports WHERE cache_key=?").bind(period).first();
 let report=cached&&["DONE","PARTIAL"].includes(cached.status)?JSON.parse(cached.report_json):null;
 let fallback=false;
 if(!usable(report)){const old=await db.prepare("SELECT report_json FROM seo_rank_history WHERE period=? ORDER BY checked_at DESC LIMIT 1").bind(period).first();report=old?JSON.parse(old.report_json):null;fallback=!!report;}
 const plans=(await db.prepare("SELECT id,keyword,normalized,locale,cluster,intent,target_path,active FROM seo_keyword_plans WHERE active=1 ORDER BY keyword LIMIT 500").all()).results||[];
 const indexes=(await db.prepare("SELECT url,status FROM seo_indexing_checks").all()).results||[];
 const competitors=(await db.prepare("SELECT keyword,cluster,target_path,source,checked,name,opportunity FROM seo_competitor_evidence ORDER BY checked DESC LIMIT 500").all()).results||[];
 const latest=await db.prepare("SELECT report_json FROM seo_rank_reviews ORDER BY day DESC LIMIT 1").first();
 const archived=(await db.prepare("SELECT period,checked_at,range_json,observation_json FROM seo_top10_watch WHERE checked_at>=? ORDER BY checked_at DESC").bind(new Date(now-90*DAY).toISOString()).all()).results||[];
 const watch=archived.map(x=>({...JSON.parse(x.observation_json),period:x.period,checked_at:x.checked_at,range:JSON.parse(x.range_json)}));
 return {...buildRankDashboard({paths,plans,report,review:latest?JSON.parse(latest.report_json):null,indexes,competitors,watch,period,now}),period,fallback,cache_status:cached?.status||"NOT_RUN"};
}
// Map only explicitly planned informational topics to a uniquely published article, not commercial keywords.
export async function mapPublishedGuideKeywords(db){
 const a=(await db.prepare("SELECT slug,json_extract(draft_json,'$._research.topic') AS topic FROM seo_articles WHERE published_json IS NOT NULL").all()).results||[];
 const topics=new Map();
 for(const x of a){if(!x.topic||!/^[-a-z0-9]+$/.test(x.slug)||!x.slug.startsWith(x.topic+"-"))continue;const values=topics.get(x.topic)||[];values.push(x.slug);topics.set(x.topic,values);}
 const writes=[];
 for(const [topic,slugs] of topics){if(slugs.length!==1)continue;for(const locale of ["id","en"]){writes.push(db.prepare("UPDATE seo_keyword_plans SET target_path=?,version=version+1,updated_at=CURRENT_TIMESTAMP WHERE active=1 AND target_path='' AND topic=? AND locale=? AND intent IN ('PLAN','LEARN')").bind("/"+locale+"/articles/"+slugs[0],topic,locale));}}
 if(writes.length)await db.batch(writes);
}
