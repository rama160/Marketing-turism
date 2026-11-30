import {readIntelligence} from "./seo-intelligence.mjs";
const DAY=86400000;
const parse=s=>{try{return JSON.parse(s)}catch{return null}};
const norm=s=>String(s??"").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");
const measured=x=>x&&Number.isFinite(x.position)&&x.position>=1&&Number.isInteger(x.impressions)&&x.impressions>=30&&Number.isInteger(x.clicks)&&x.clicks>=0&&x.clicks<=x.impressions;
const duration=r=>Date.parse(r?.end)-Date.parse(r?.start)===27*DAY;
export function evaluateAction(baseline,current,appliedAt){
 const applied=String(appliedAt||"").slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(applied)||!duration(baseline?.range)||!duration(current?.range)||baseline.range.end>=applied||current.range.start<=applied||!measured(baseline.metrics)||!measured(current.metrics))return {status:"WAITING_COMPARABLE_DATA"};
 const change=baseline.metrics.position-current.metrics.position;
 return {status:"MEASURED",before:baseline,after:current,position_change:change,click_change:current.metrics.clicks-baseline.metrics.clicks,impression_change:current.metrics.impressions-baseline.metrics.impressions,result:change>=3?"IMPROVED":change<=-3?"DECLINED":"MONITOR",notice:"Association only; cannot attribute ranking changes solely to this action."};
}
const actionTopic=x=>(["SUPPORT","QUICK_WIN","RECOVER","NO_DATA","SERP_VISIBLE"].includes(x.action)||x.action==="MAP"&&["PLAN","LEARN"].includes(x.intent)&&x.guide?.explicit_topic)?x.guide?.topic||"":"";
export async function syncActions(db,env,paths,now=Date.now()){
 const r=await readIntelligence(db,env,paths,now),stamp=new Date(now).toISOString();
 // All pending recommendations are deduplicated. Owner-started and completed actions are retained.
 const writes=[];
 for(const x of r.items){const topic=actionTopic(x),path=x.path||"";
  writes.push(db.prepare("INSERT OR IGNORE INTO seo_action_items(id,plan_id,keyword,path,action,topic,recommendation,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'OPEN',?,?)").bind(crypto.randomUUID(),x.id,x.keyword,path,x.action,topic,x.recommendation,stamp,stamp));
  writes.push(db.prepare("UPDATE seo_action_items SET status='SUPERSEDED',version=version+1,updated_at=? WHERE plan_id=? AND status='OPEN' AND NOT(keyword=? AND path=? AND action=? AND topic=?)").bind(stamp,x.id,x.keyword,path,x.action,topic));
  writes.push(db.prepare("UPDATE seo_action_items SET status='OPEN',recommendation=?,version=version+1,updated_at=? WHERE plan_id=? AND keyword=? AND path=? AND action=? AND topic=? AND status='SUPERSEDED'").bind(x.recommendation,stamp,x.id,x.keyword,path,x.action,topic));
 }
 for(let i=0;i<writes.length;i+=45)await db.batch(writes.slice(i,i+45));
 await db.prepare("UPDATE seo_action_items SET status='SUPERSEDED',version=version+1,updated_at=? WHERE status='OPEN' AND plan_id NOT IN (SELECT id FROM seo_keyword_plans WHERE active=1)").bind(stamp).run();
 const pending=(await db.prepare("SELECT id,keyword,path,baseline_json,applied_at FROM seo_action_items WHERE status='APPLIED' AND (outcome_json IS NULL OR json_extract(outcome_json,'$.status')!='MEASURED') ORDER BY applied_at LIMIT 100").all()).results||[];
 const cache=await db.prepare("SELECT report_json FROM seo_performance_reports WHERE cache_key='28d:final' AND status IN ('DONE','PARTIAL')").first(),final=parse(cache?.report_json);
 const points=final?.sections?.pairs?.status==="MEASURED"?final.sections.pairs.rows||[]:[];
 for(const a of pending){const point=points.find(x=>norm(x.query)===norm(a.keyword)&&x.path===a.path),outcome=evaluateAction(parse(a.baseline_json),{range:final?.range,metrics:point?{position:point.position,impressions:point.impressions,clicks:point.clicks}:null},a.applied_at);
  await db.prepare("UPDATE seo_action_items SET outcome_json=? WHERE id=? AND status='APPLIED'").bind(JSON.stringify(outcome),a.id).run();}
 return {status:"DONE",targets:r.items.length};
}
export async function listActions(db){
 const rows=(await db.prepare("SELECT * FROM seo_action_items WHERE status!='SUPERSEDED' ORDER BY CASE status WHEN 'OPEN' THEN 0 WHEN 'IN_PROGRESS' THEN 1 WHEN 'APPLIED' THEN 2 ELSE 3 END,updated_at DESC,keyword LIMIT 1000").all()).results||[];
 return {items:rows.map(x=>({...x,baseline:parse(x.baseline_json),outcome:parse(x.outcome_json)}))};
}
export async function updateAction(db,id,input,now=Date.now()){
 if(!Number.isSafeInteger(input?.expected_version)||!["IN_PROGRESS","APPLIED","DISMISSED"].includes(input.status))throw Error("Status atau versi tindakan tidak valid.");
 const row=await db.prepare("SELECT * FROM seo_action_items WHERE id=? AND version=?").bind(id,input.expected_version).first();
 if(!row||!["OPEN","IN_PROGRESS"].includes(row.status))throw Error("Tindakan berubah atau sudah selesai.");
 const note=String(input.note||"").trim().slice(0,500);
 if(input.status==="APPLIED"&&!note)throw Error("Catat tindakan yang benar-benar telah dilakukan sebelum evaluasi.");
 const stamp=new Date(now).toISOString();
 let baseline=null;if(input.status==="APPLIED"){
  const c=await db.prepare("SELECT report_json FROM seo_performance_reports WHERE cache_key='28d:final' AND status IN ('DONE','PARTIAL')").first(),r=parse(c?.report_json);
  const p=r?.sections?.pairs?.status==="MEASURED"?r.sections.pairs.rows?.find(x=>norm(x.query)===norm(row.keyword)&&x.path===row.path):null;
  if(p&&duration(r.range)&&r.range.end<stamp.slice(0,10))baseline={range:r.range,metrics:{position:p.position,impressions:p.impressions,clicks:p.clicks}};
 }
 const result=await db.prepare("UPDATE seo_action_items SET status=?,note=?,version=version+1,updated_at=?,applied_at=?,baseline_json=?,outcome_json=? WHERE id=? AND version=? AND status IN ('OPEN','IN_PROGRESS')").bind(input.status,note,stamp,input.status==="APPLIED"?stamp:null,baseline?JSON.stringify(baseline):null,input.status==="APPLIED"?JSON.stringify({status:"WAITING_COMPARABLE_DATA"}):null,id,input.expected_version).run();
 if(result.meta?.changes!==1)throw Error("Tindakan berubah. Muat ulang.");return {saved:true};
}
