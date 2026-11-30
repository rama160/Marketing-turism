import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {buildRankDashboard,archiveRankReports,readRankDashboard,mapPublishedGuideKeywords} from "../src/seo-rank-history.mjs";
const a="/en/tours/west",b="/id/experiences/boat-ticket",c="/en/experiences/boat-ticket",q="nusa penida west tour";
const row=(query,path,position,impressions=1)=>({query,path,position,impressions,clicks:0});
const report=(stamp,rows,period="7d:fresh")=>({checked_at:stamp,range:{key:period,preset:period==="24h"?"24h":period.split(":")[0],mode:period==="28d:final"?"final":"fresh",start:"2026-11-22",end:"2026-11-28"},sections:{pairs:{status:"MEASURED",rows}}});
const plan=(keyword,target_path)=>({keyword,target_path,locale:"en",cluster:"west",intent:"BUY",active:1});
test("all active keyword plans retain N/A; actual wrong URL is distinct; provisional Top10 not a stable claim",()=>{
 const r=buildRankDashboard({paths:[a,b,c],plans:[plan(q,a),plan("gili to nusa lembongan",c),plan("unmapped tour","")],report:report("2026-11-29T00:00:00Z",[row(q,a,9),row("gili to nusa lembongan",b,41)])});
 assert.equal(r.counts.targets,3);assert.equal(r.counts.observed,2);assert.equal(r.counts.top10,1);
 assert.equal(r.items.find(x=>x.keyword===q).action,"EARLY");assert.equal(r.items.find(x=>x.path===c).position,null);assert.equal(r.items.find(x=>x.path===b).action,"CHECK_INTENT");assert.equal(r.content_lock,true);
});
test("D1 archives distinct periods, updates only newer report, preserves missing point and legacy partial",async()=>{
 const s=new DatabaseSync(":memory:");s.exec("CREATE TABLE seo_performance_reports(cache_key TEXT PRIMARY KEY,status TEXT,report_json TEXT);CREATE TABLE seo_rank_reviews(day TEXT PRIMARY KEY,checked_at TEXT,report_json TEXT);CREATE TABLE seo_keyword_plans(id TEXT,keyword TEXT,normalized TEXT,locale TEXT,cluster TEXT,intent TEXT,target_path TEXT,active INTEGER,topic TEXT,version INTEGER,updated_at TEXT);CREATE TABLE seo_indexing_checks(url TEXT,status TEXT);CREATE TABLE seo_competitor_evidence(keyword TEXT,cluster TEXT,target_path TEXT,source TEXT,checked TEXT,name TEXT,opportunity TEXT);CREATE TABLE seo_articles(slug TEXT,draft_json TEXT,published_json TEXT);");
 s.exec(readFileSync("database/migrations/0034_seo_rank_history.sql","utf8"));s.exec(readFileSync("database/migrations/0039_seo_top10_watch.sql","utf8"));
 const db={prepare(sql){const st=s.prepare(sql),w=args=>({first:async()=>st.get(...args),all:async()=>({results:st.all(...args)}),run:async()=>({meta:{changes:st.run(...args).changes}})});return {...w([]),bind:(...args)=>w(args)};},async batch(stmts){for(const st of stmts)await st.run();}};
 const put=(period,stamp,rows)=>s.prepare("INSERT OR REPLACE INTO seo_performance_reports VALUES(?,'DONE',?)").run(period,JSON.stringify(report(stamp,rows,period)));
 try{
 put("7d:fresh","2026-11-28T01:00:00Z",[row(q,a,12)]);put("24h","2026-11-28T01:00:00Z",[row(q,a,60)]);await archiveRankReports(db,Date.parse("2026-11-28T02:00:00Z"));
 put("7d:fresh","2026-11-28T03:00:00Z",[row(q,a,9)]);await archiveRankReports(db,Date.parse("2026-11-28T04:00:00Z"));
 put("7d:fresh","2026-11-29T01:00:00Z",[row("other",a,42)]);await archiveRankReports(db,Date.parse("2026-11-29T02:00:00Z"));
 const h=await readRankDashboard(db,[a],{period:"7d:fresh",keyword:q,path:a},Date.parse("2026-11-29T03:00:00Z"));
 assert.deepEqual(h.points.map(x=>x.position),[9,null]);assert.equal(h.retention_days,90);
 const h2=await readRankDashboard(db,[a],{period:"24h",keyword:q,path:a},Date.parse("2026-11-29T03:00:00Z"));assert.deepEqual(h2.points.map(x=>x.position),[60]);
 const current=await readRankDashboard(db,[a],{period:"7d:fresh"},Date.parse("2026-11-29T03:00:00Z"));assert.equal(current.items[0].keyword,"other");const historic=current.items.find(x=>x.keyword===q);assert.equal(historic.kind,"HISTORICAL");assert.equal(historic.position,null);assert.equal(historic.prior_top10.position,9);assert.equal(historic.prior_top10.status,"NO_CURRENT_DATA");assert.equal(current.counts.top10,0);assert.equal(current.counts.watch,1);
 await assert.rejects(()=>readRankDashboard(db,[a],{period:"7d:fresh",keyword:q,path:"https://evil.example"}));
 s.prepare("INSERT INTO seo_articles VALUES(?,?,?)").run("guide-one",JSON.stringify({_research:{topic:"guide"}}),"{}");
 s.exec("INSERT INTO seo_keyword_plans VALUES('1','info','info','en','west','PLAN','',1,'guide',1,'');INSERT INTO seo_keyword_plans VALUES('2','buy','buy','en','west','BUY','',1,'guide',1,'');");
 await mapPublishedGuideKeywords(db);assert.equal(s.prepare("SELECT target_path FROM seo_keyword_plans WHERE id='1'").get().target_path,"/en/articles/guide-one");assert.equal(s.prepare("SELECT target_path FROM seo_keyword_plans WHERE id='2'").get().target_path,"");
 }finally{s.close();}
});

test("prior Top10 from another scope never becomes the selected period position; wrong location is flagged",()=>{
 const p="/en/experiences/nusa-lembongan-island-tour-dream-beach",q="dream beach nusa penida",stamp="2026-11-28T03:00:00Z",now=Date.parse("2026-11-30T03:00:00Z");
 const watch=[{...row(q,p,5),period:"7d:fresh",checked_at:stamp,range:{start:"2026-11-22",end:"2026-11-28"}}];
 const r=buildRankDashboard({paths:[p],report:report("2026-11-30T01:00:00Z",[],"24h"),watch,period:"24h",now});
 assert.equal(r.counts.top10,0);assert.equal(r.counts.watch,1);assert.equal(r.items[0].position,null);assert.equal(r.items[0].action,"CHECK_INTENT");assert.equal(r.items[0].prior_top10.location_mismatch,true);assert.equal(r.items[0].prior_top10.period,"7d:fresh");
 const next=buildRankDashboard({paths:[p],report:report("2026-11-30T01:00:00Z",[row(q,p,32)],"24h"),watch,period:"24h",now});assert.equal(next.items[0].position,32);assert.equal(next.items[0].prior_top10.status,"CURRENT_OUTSIDE_TOP10");
});
