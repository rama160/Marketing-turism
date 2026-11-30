import test from "node:test";
import assert from "node:assert/strict";
import {buildIntelligence,validateSerpResults,collectLicensedSerp} from "../src/seo-intelligence.mjs";
const now=Date.parse("2026-11-30T10:00:00Z"),path="/en/tours/west",other="/west-tour.html";
const plan=(id,keyword,target_path=path)=>({id,keyword,target_path,locale:"en",cluster:"west",intent:"BUY",active:1});
const report=(start,end,rows)=>({checked_at:new Date(now).toISOString(),range:{start,end},sections:{pairs:{status:"MEASURED",rows}}});
const row=(query,path,position,impressions)=>({query,path,position,impressions,clicks:0});
test("stable requires two nonoverlapping final periods, sufficient impressions, indexed target and relevance",()=>{
 const q="west tour",s="other west tour",f=report("2026-10-30","2026-11-26",[row(q,path,7,40),row(s,path,8,1)]),p=report("2026-10-02","2026-10-29",[row(q,path,9,35),row(s,path,4,1)]);
 const r=buildIntelligence({now,paths:[path,other],plans:[plan("1",q),plan("2",s),plan("3","unmapped","")],final:f,weekly:f,previous:p,indexes:[{url:"https://nusapenidaexperiences.com"+path,status:"INDEXED"}]});
 assert.equal(r.counts.stable,1);assert.equal(r.items.find(x=>x.id==="2").action,"EARLY_TOP10");assert.equal(r.items.find(x=>x.id==="3").action,"MAP");assert.equal(r.content_locked,true);
 assert.equal(buildIntelligence({now,paths:[path],plans:[plan("1",q)],final:f,previous:f,indexes:[{url:"https://nusapenidaexperiences.com"+path,status:"INDEXED"}]}).counts.stable,0);
});
test("wrong destination excluded; actual alternate URL and gaps not invented",()=>{
 const beach="/en/experiences/nusa-lembongan-island-tour-dream-beach",r=buildIntelligence({now,paths:[beach,path,other],plans:[plan("1","dream beach nusa penida",beach),plan("2","west tour")],weekly:report("2026-11-23","2026-11-29",[row("dream beach nusa penida",beach,5,1),row("west tour",other,12,2)]),evidence:[{keyword:"west tour",target_path:path,source:"WEB_RESEARCH",name:"Reference",opportunity:"Verify capacity"}]});
 assert.equal(r.items.find(x=>x.id==="1").action,"CHECK_INTENT");assert.equal(r.items.find(x=>x.id==="2").alternatives.length,1);assert.equal(r.items.find(x=>x.id==="2").gaps[0].scope,"EXACT");
});
test("SERP complete absence requires ten positions; source scoped and disabled collector never calls DB",async()=>{
 assert.throws(()=>validateSerpResults({complete:true,results:[{rank:1,url:"https://example.com"}]}),/Top 10 lengkap/);
 assert.throws(()=>validateSerpResults({complete:false,results:[{rank:1,url:"javascript:alert(1)"}]}));
 assert.equal(validateSerpResults({complete:false,results:[{rank:1,url:"https://example.com"}]}).results.length,1);
 assert.equal((await collectLicensedSerp(null,{},{})).status,"DISABLED");
 assert.equal((await collectLicensedSerp(null,{SEO_SERP_ENABLED:"true"},{})).status,"APPROVAL_REQUIRED");
});
