import test from "node:test";
import assert from "node:assert/strict";
import {evaluateAction} from "../src/seo-actions.mjs";
import {selectTitleArticle,requestedTitleLocale,titleMatchesMaster} from "../src/seo-articles.mjs";
test("owner title chooses supported links and rejects wrong island or unsupported topic",()=>{
 assert.deepEqual(selectTitleArticle("Panduan snorkeling Nusa Penida").links,["snorkeling"]);
 assert.deepEqual(selectTitleArticle("Tips fast boat Sanur ke Lembongan",new Set(["boat-ticket","nusa-lembongan-island-tour"])).links,["boat","lembongan"]);
 assert.throws(()=>selectTitleArticle("Dream Beach Nusa Penida"),/Lembongan/);
 assert.throws(()=>selectTitleArticle("How to fix a motorcycle"),/wisata/);
});
test("evaluation requires separate periods and sufficient impressions; improvement is association",()=>{
 const baseline={range:{start:"2026-09-01",end:"2026-09-28"},metrics:{position:22,impressions:40,clicks:1}},current={range:{start:"2026-10-02",end:"2026-10-29"},metrics:{position:9,impressions:50,clicks:3}};
 assert.equal(evaluateAction(baseline,current,"2026-10-01T00:00:00Z").result,"IMPROVED");
 assert.equal(evaluateAction(baseline,{...current,metrics:{...current.metrics,impressions:1}},"2026-10-01").status,"WAITING_COMPARABLE_DATA");
 assert.equal(evaluateAction(baseline,current,"2026-10-02").status,"WAITING_COMPARABLE_DATA");
});

test("manual titles retain locale and reject irrelevant generated topics",()=>{assert.equal(requestedTitleLocale("Tips snorkeling Nusa Penida"),"id");assert.equal(requestedTitleLocale("Guide to snorkeling Nusa Penida"),"en");assert.equal(titleMatchesMaster("Tips snorkeling Nusa Penida",{title_en:"Nusa Penida travel guide",body_en:"Travel advice"}),false);assert.equal(titleMatchesMaster("Tips snorkeling Nusa Penida",{title_en:"Nusa Penida snorkeling tips",body_en:"Snorkeling advice"}),true);});
