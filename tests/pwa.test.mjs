import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";
const read=file=>readFileSync(new URL("../public/"+file,import.meta.url),"utf8");
test("Turnstile script is permitted by static deployment CSP",()=>{
 const headers=read("_headers");assert.match(headers,/script-src 'self' https:\/\/challenges\.cloudflare\.com/);
 assert.match(headers,/frame-src https:\/\/challenges\.cloudflare\.com/);
});
test("offline shell caches only public resources, not private data",()=>{
 const worker=read("service-worker.js");assert.match(worker,/req\.method!=="GET"/);assert.match(worker,/URLS\.includes\(url\.pathname\)/);
 assert.doesNotMatch(worker,/\/api\/admin\/|\/api\/public\/leads|sessionStorage|ADMIN_TOKEN/);
});
test("PWA install icon exists and manifest links to SVG",()=>{
 const manifest=JSON.parse(read("manifest.webmanifest"));
 assert.equal(manifest.icons[0].src,"/icon.svg");assert.match(read("icon.svg"),/<svg/);
 assert.match(read("app.js"),/serviceWorker\.register/);
});


test("separate public activity pages retain guarded marketing disclosures",()=>{
 const sea=read("snorkeling.html"),island=read("island-tour.html"),home=read("index.html");
 assert.match(sea,/Snorkeling Nusa Penida.*Manta Bay/);
 assert.match(island,/Island Tour/);
 assert.match(sea,/index, follow/);
 assert.match(island,/index, follow/);
 assert.match(home,/snorkeling\.html/);
 assert.match(home,/island-tour\.html/);
 assert.match(island,/maksim(?:um|al).*(?:7|tujuh)|6–7/i);
 assert.match(sea,/konfirmasi/);
});
test("public marketing resources never promise unattended booking",()=>{
 const worker=readFileSync(new URL("../src/worker.mjs",import.meta.url),"utf8");
 const cms=readFileSync(new URL("../src/website-cms.mjs",import.meta.url),"utf8");
 const wrangler=readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8");
 const home=read("index.html");
 assert.match(worker,/path==="\/robots\.txt"/);
 assert.match(worker,/Disallow: \/api\//);
 assert.match(worker,/path==="\/sitemap\.xml"/);
 assert.match(cms,/renderWebsiteSitemap/);
 assert.match(cms,/snorkeling\.html/);
 assert.match(cms,/island-tour\.html/);
 assert.match(cms,/en\/experiences\//);
 assert.match(wrangler,/\/sitemap\.xml/);
 assert.match(home,/index, follow/);
 assert.doesNotMatch(home,/BANK_ACCOUNT_NUMBER|api_key|secret_key/);
});

test("guest tour guides show experiences instead of private supplier calculations",()=>{
 const island=read("island-tour.html"),west=read("west-tour.html"),east=read("east-tour.html"),sea=read("snorkeling.html");
 assert.match(island,/Wisata Barat/);assert.match(island,/Wisata Timur/);
 assert.match(west,/Kelingking/);assert.match(west,/Broken Beach/);assert.match(west,/Crystal Bay/);
 assert.match(east,/Diamond Beach/);assert.match(east,/Atuh Beach/);
 for(const page of [island,west,east,sea]){
  assert.doesNotMatch(page,/Tarif net awal|margin minimum|keuntungan minimum agen|Harga minimum per booking|Net mobil \/ guest|Hitung Sharing tanpa menebak/i);
 }
 assert.doesNotMatch(island,/Rp600.000|Rp700.000|Rp85.715|pricing-table|PENIVARA/);
});
test("selling prices appear on photo previews, are clear about their units and editable by owner",()=>{
 const home=read("index.html"),css=read("styles.css"),i18n=read("language.js");
 assert.equal((home.match(/data-copy="price.snorkeling"/g)||[]).length,2);
 for(const key of ["price.island","price.west","price.east"])assert.equal((home.match(new RegExp('data-copy="'+key+'"','g'))||[]).length,1);
 assert.match(home,/Rp 350.000\/orang/);
 assert.match(home,/Rp 450.000\/orang/);
 assert.match(home,/class="price-preview package-price"/);
 assert.match(home,/class="price-preview" data-copy="price.west"/);
 assert.match(home,/penawaran mulai dan belum mengikat/);
 assert.match(css,/\.spot-cover>\.price-preview/);
 assert.match(i18n,/price\.snorkeling/);
 assert.match(i18n,/Rp 350\.000\/person/);
 assert.match(i18n,/Rp 450\.000\/person/);
 assert.doesNotMatch(i18n,/Tarif net awal mobil adalah Rp600.000|Rp600,000 for a full vehicle/);
});

test("all Wikimedia gallery photos credit actual photographers",()=>{
 for(const path of ["snorkeling.html","west-tour.html","east-tour.html"]){const html=read(path);
  const imageCount=html.split('src="/photos/').length-1,credits=(html.match(/Wikimedia Commons/g)||[]).length;
  assert.ok(imageCount>=3, path+" missing image gallery");assert.ok(credits>=imageCount,path+" attribution missing");
 }
});

test("official Nusa Penida Experiences branding is consistent across PWA",()=>{const home=read("index.html"),tour=read("island-tour.html"),icon=read("icon.svg");assert.match(home,/NUSA PENIDA/);assert.match(tour,/NUSA PENIDA/);assert.match(icon,/airplane, cliff and ocean waves/);assert.doesNotMatch(home,/PENIVARA/)});

test("gallery CSP allows only Wikimedia Commons and upload thumbnail hosts, plus local site assets",()=>{
 const policy=read("_headers");
 assert.match(policy,/img-src 'self' data: https:\/\/commons\.wikimedia\.org https:\/\/upload\.wikimedia\.org/);
 for(const page of ["index.html","island-tour.html","west-tour.html","east-tour.html","snorkeling.html"]){
  const content=read(page);
  const srcs=[...content.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map(x=>x[1]);
  assert.ok(srcs.length>0, "Expected destination photos on "+page);
  for(const src of srcs)assert.ok(src==="/icon.svg"||/^\/photos\/[a-z-]+(?:\?v=4)?$/.test(src),"Unexpected external/unlicensed image "+src);
 }
});

test("photo galleries use same-origin image gateway, recover locally and retain Commons credits",()=>{
 const loader=read("photo-loader.js"),fallback=read("photo-unavailable.svg");
 assert.match(loader,/localPhotoFailed/);assert.match(loader,/photo-unavailable.svg/);assert.match(fallback,/Foto sementara tidak tersedia/);
 for(const page of ["index.html","island-tour.html","west-tour.html","east-tour.html","snorkeling.html"]){const h=read(page);
  assert.match(h,/src="\/photos\//);assert.match(h,/photo-loader.js/);assert.doesNotMatch(h,/src="https:\/\/commons\.wikimedia\.org\/wiki\/Special:FilePath\//);
 }
});

test("brand icon appears in all guest pages and bilingual picker is included",()=>{
 const mainPages=["index.html","snorkeling.html","island-tour.html","west-tour.html","east-tour.html"];
 for(const file of mainPages){
  const html=read(file);
  assert.match(html, /class="brandLogo"[^>]*src="\/icon\.svg"/);
  assert.match(html, /src="\/language\.js"/);
 }
 const i18n=read("language.js"),app=read("app.js");
 assert.match(i18n,/navigator\.languages/);assert.match(i18n,/localStorage/);
 assert.match(i18n,/api\/public\/site-content/);
 assert.match(app,/admin\/site-content/);
 assert.match(read("dashboard.html"),/id="cmsValue"/);
 assert.doesNotMatch(read("service-worker.js"),/\/api\/public\/site-content/);
});

test("premium tourism visuals use real credited destination images and honest actions",()=>{
 const home=read("index.html"),css=read("styles.css"),logo=read("icon.svg");
 assert.match(home,/class="hero premiumHero"/);
 assert.match(css,/\.premiumHero/);
 assert.match(css,/\/photos\/kelingking/);
 assert.match(home,/id="tour-regions"/);
 for(const path of ["/west-tour.html","/east-tour.html","/snorkeling.html"])assert.ok(home.includes(path));
 assert.match(home,/class="tour-showcase-grid"/);
 assert.match(home,/Wikimedia Commons/);
 assert.match(logo,/Approved transparent logo/);
 assert.match(read("dashboard.html"),/id="quickSave"/);
 assert.match(read("app.js"),/admin\/site-content/);
 assert.match(home,/Hubungi kami melalui WhatsApp untuk permintaan informasi dan pemesanan/);
 assert.match(home,/id="reviewForm"/);assert.doesNotMatch(home,/id="leadForm"/);
});
test("all large cover images render as genuine img elements with safe mobile fallbacks",()=>{
 const home=read("index.html"),css=read("styles.css"),loader=read("photo-loader.js");
 assert.equal((home.match(/class="heroBackdrop"/g)||[]).length,1,"hero cover must use img");
 assert.equal((home.match(/class="package-cover-image"/g)||[]).length,2,"both package covers must use img");
 assert.equal((home.match(/class="spot-cover-image"/g)||[]).length,3,"West, East, and snorkeling covers must use img");
 assert.doesNotMatch(home,/--spot-photo|--tour-photo/,"do not rely on CSS variables for critical photos");
 for(const slug of ["kelingking","broken-beach","diamond-beach","manta-point","manta-bay"]){
  assert.match(home,new RegExp('src="/photos/'+slug+'"'));
 }
 assert.match(css,/\.spot-cover \.spot-cover-image\{[^}]*object-fit:cover/);
 assert.match(css,/\.packageArt \.package-cover-image\{[^}]*object-fit:cover/);
 assert.match(css,/\.premiumHero \.heroBackdrop\{[^}]*object-fit:cover/);
 assert.match(css,/\.spot-cover:after\{/);
 assert.match(css,/background:#063c58!important/);
 assert.match(loader,/photoFallbackStage/);
 assert.match(loader,/photo-unavailable\.svg/);
 assert.match(read("service-worker.js"),/public-v36/);
});

test("dashboard boot and tab interactions execute in a browser-like DOM, including token login",async()=>{
 const {runInNewContext}=await import("node:vm");
 const html=read("dashboard.html"),app=read("app.js").replace(/^import .*content-order\.mjs";\n/m,"");
 const layoutModule=await import("../public/content-order.mjs");
 const tabs=[...html.matchAll(/<button data-tab="([^"]+)"/g)].map(x=>x[1]);
 const routes=[...html.matchAll(/data-go-tab="([^"]+)"/g)].map(x=>x[1]);
 const contentNames=[...html.matchAll(/id="tab-([a-z-]+)" class="tabcontent"/g)].map(x=>x[1]);
 assert.ok(tabs.length>=8,"expected functional admin tab buttons");
 assert.ok(routes.length>=8,"expected dashboard shortcut tiles");
 const elements=new Map();
 function element(selector,dataset={}){
  const listeners=new Map();
  const classes=new Set();
  return {selector,id:selector.startsWith("#")?selector.slice(1):selector,dataset,listeners,classes,
   style:{},hidden:selector==="#adminContent"||selector.startsWith("#tab-")&&selector!=="#tab-summary",
   value:"",textContent:"",innerHTML:"",checked:false,disabled:false,
   classList:{toggle(c,active){if(active)classes.add(c);else classes.delete(c);return classes.has(c)},add(c){classes.add(c)},remove(c){classes.delete(c)},contains(c){return classes.has(c)}},
   setAttribute(name,value){this[name]=String(value)},
   addEventListener(name,fn){listeners.set(name,fn)},
   querySelector(){return null},
   querySelectorAll(){return []},
   scrollIntoView(){this.scrolled=true},
   click(){const fn=listeners.get("click")||this.onclick;assert.equal(typeof fn,"function",selector+" missing click handler");return fn()},
  };
 }
 function get(selector){
  if(!elements.has(selector))elements.set(selector,element(selector));
  return elements.get(selector);
 }
 const tabButtons=tabs.map((tab,i)=>element("tab:"+i,{tab}));
 const shortcuts=routes.map((goTab,i)=>element("tile:"+i,{goTab}));
 const tabContents=contentNames.map(tab=>{const x=element("#tab-"+tab);elements.set("#tab-"+tab,x);return x});
 const session=new Map();
 const OWNER="test-owner-token-not-used-in-production";
 let hasSession=false;
 const fakeFetch=async(url,opts={})=>{
  const address=String(url); const p=address.startsWith("/api/")?address.slice(5):address;
  const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
  if(p==="admin/session/login"){
   if(JSON.parse(opts.body||"{}").token!==OWNER)return respond({error:"Unauthorized"},401);
   hasSession=true;return respond({authenticated:true});
  }
  if(p==="admin/session")return respond(hasSession?{authenticated:true}:{authenticated:false},hasSession?200:401);
  if(p==="admin/session/logout"){hasSession=false;return respond({logged_out:true});}
  if(p.startsWith("admin/")&&!hasSession)return respond({error:"Unauthorized"},401);
  let body;
  if(p==="public/readiness")body={accepting_leads:false,business_contact:null};
  else if(p==="admin/summary")body={operators:0,leads:0,quotes:0,bookings:0};
  else if(p==="admin/site-content")body={fields:[["hero.title","Title"]],items:[]};
  else if(p==="admin/finance")body={payables:[],changes:[]};
  else if(p==="admin/business")body={business:null};
  else if(p==="admin/seo/keywords")body={rank_review:{checked_at:"2026-11-28T08:00:00Z",final_status:"NO_ROWS",fresh_status:"MEASURED",coverage:1,top10:0,quick_wins:0,recover:0,early:1,pairs:[{query:"nusa penida west island tour",path:"/en/tours/west",position:11,impressions:1,clicks:0,mode:"FRESH",action:"EARLY_QUICK_WIN",recommendation:"Sinyal awal, pantau."}],pages:[{path:"/en/tours/west",indexing:"INDEXED",target_keywords:["West Nusa Penida tour"],action:"EARLY_QUICK_WIN",recommendation:"Pantau."}]},plans:[{id:"test-kw",keyword:"West Nusa Penida tour",normalized:"west nusa penida tour",active:1,locale:"en",cluster:"west",intent:"BUY",priority:2,origin:"SEED",target_path:"/en/tours/west",manual:{}}],paths:["/en/tours/west"],observations:[],gsc_configured:true};
  else if(p.startsWith("admin/seo/rank-history?")){const rows=Array.from({length:12},(_,i)=>({keyword:"Target "+(i+1),kind:"TARGET",locale:"en",path:i===11?null:"/en/tours/west",target_path:i===11?null:"/en/tours/west",position:i===0?9:null,impressions:i===0?2:null,clicks:i===0?0:null,action:i===11?"MAP":"NO_DATA",recommendation:"Pantau."}));rows.push({keyword:"Actual quick",kind:"OBSERVED",path:"/en/tours/west",position:11,impressions:1,clicks:0,action:"EARLY",recommendation:"Pantau."},{keyword:"Actual top",kind:"OBSERVED",path:"/en/tours/west",position:4,impressions:1,clicks:0,action:"EARLY",recommendation:"Pantau."});rows.push({keyword:"Historical dream",kind:"HISTORICAL",path:"/en/tours/west",position:null,impressions:null,clicks:null,action:"NO_DATA",recommendation:"Pantau.",prior_top10:{position:5,impressions:1,period:"7d:fresh",checked_at:"2026-11-29T02:00:00Z",status:"NO_CURRENT_DATA"}});body={items:rows,counts:{targets:12,observed:3,top10:2,quick:1,unmapped:1,watch:1},period:"7d:fresh",status:"MEASURED"};}
  else if(p==="admin/seo/keywords/competitors")body={rows:[{cluster:"west",keyword:"nusa penida west tour",target_path:"/en/tours/west",source:"WEB_RESEARCH",rank:null,checked:"2026-11-26",result_type:"OPERATOR",name:"Example",url:"https://example.com/tour",evidence:"Public price",opportunity:"Clarify price"}]};
  else if(p.startsWith("admin/seo/keywords/planner"))body={status:"APPROVAL_REQUIRED",scope:{market:"GLOBAL",locale:"en",network:"GOOGLE_SEARCH"}};
  else if(p.startsWith("admin/seo/keywords/performance"))body={status:"DONE",range:{mode:"fresh",start:"2026-11-25",end:"2026-11-26"},sections:{total:{status:"MEASURED",rows:[{impressions:1,clicks:0,position:64,ctr:0}]},queries:{status:"MEASURED",rows:[{query:"nusa penida west island tour",impressions:1,clicks:0,position:64,ctr:0}]}}};
  else if(p==="admin/seo/keywords/research")body={status:"DONE",gsc_status:"ERROR",gsc_error:"ACCESS",rows:0};
  else body={items:[]};
  return new Response(JSON.stringify(body),{status:200,headers:{"content-type":"application/json"}});
 };
 const document={
  querySelector:get,
  getElementById:id=>get("#"+id),
  querySelectorAll(selector){
   if(selector===".tabs button")return tabButtons;
   if(selector==="[data-go-tab]")return shortcuts;
   if(selector===".tabcontent")return tabContents;
   return [];
  },
  addEventListener(){},
 };
 const navListeners={},entries=[null];let historyIndex=0;
 const history={get state(){return entries[historyIndex]},get length(){return entries.length},replaceState(state){entries[historyIndex]=state;},pushState(state){entries.splice(historyIndex+1);entries.push(state);historyIndex++;},back(){if(historyIndex>0){historyIndex--;navListeners.popstate?.({state:entries[historyIndex]});}}};
 const context={...layoutModule,history,document,window:{addEventListener(k,v){navListeners[k]=v;},NusaLanguage:{defaults:()=>({}),resetCache(){},async apply(){}}},navigator:{},
  sessionStorage:{getItem:key=>session.get(key)||null,setItem:(key,val)=>session.set(key,val),removeItem:key=>session.delete(key)},
  location:{href:"https://tour.example/",origin:"https://tour.example"},fetch:fakeFetch,Response,URL,URLSearchParams,
  Intl,Date,Number,Array,Object,Map,String,console,confirm:()=>true,prompt:()=>null};
 assert.doesNotThrow(()=>runInNewContext(app,context,{filename:"public/app.js"}),"app bootstrap must not crash before binding owner login");
 assert.equal(get("#adminArea").hidden,false,"Dashboard is the landing page; no public toggle needed");
 assert.equal(typeof get("#dashMenuToggle").onclick,"function");
 assert.ok(tabButtons.every(btn=>btn.listeners.has("click")),"every sidebar tab must bind a click");
 assert.ok(shortcuts.every(btn=>btn.listeners.has("click")),"every dashboard shortcut must bind a click");
 tabButtons.find(x=>x.dataset.tab==="bookings").click();
 assert.equal(get("#tab-bookings").hidden,false);
 assert.equal(get("#tab-summary").hidden,true);
 shortcuts.find(x=>x.dataset.goTab==="rates").click();
 assert.equal(get("#tab-rates").hidden,false);
 assert.equal(get("#tab-bookings").hidden,true);
 assert.equal(typeof get("#unlock").onclick,"function","owner login handler missing");
 get("#adminToken").value=OWNER;
 await get("#unlock").click();
 assert.equal(get("#adminContent").hidden,false,"verified owner should access dashboard");
 assert.equal(get("#unlockPanel").hidden,true,"login form should close after successful owner auth");
 assert.equal(session.has("tourAdmin"),false,"raw token is never stored");
 assert.equal(hasSession,true,"persistent cookie-backed session should be active");
 assert.ok(get("#stats").innerHTML.includes("Operator"),"live summary cards did not render");
 tabButtons.find(x=>x.dataset.tab==="keywords").click();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(get("#tab-keywords").hidden,false);assert.equal(get("#dashHeadingTitle").textContent,"Konten yang menghasilkan");
 assert.match(get("#kwRankReviewPairs").innerHTML,/Sinyal awal peluang/);assert.match(get("#kwRankReviewPages").innerHTML,/West Nusa Penida tour/);assert.match(get("#kwList").innerHTML,/West Nusa Penida tour/);assert.match(get("#kwStatus").textContent,/GSC terkonfigurasi/);
 assert.equal(get("#kwView-overview").hidden,false);assert.equal(get("#kwView-ranking").hidden,true);assert.equal(get("#kwView-manage").hidden,true);
 get("#kwNav-ranking").click();assert.equal(get("#kwView-ranking").hidden,false);assert.equal(get("#kwView-overview").hidden,true);assert.equal(get("#kwNav-ranking")["aria-pressed"],"true");
 get("#kwNav-strategy").click();assert.equal(get("#kwView-ranking").hidden,true);assert.equal(get("#kwView-strategy").hidden,false);history.back();assert.equal(get("#kwView-ranking").hidden,false);assert.equal(hasSession,true);
 get("#kwNav-manage").click();assert.equal(get("#kwView-manage").hidden,false);assert.match(get("#kwList").innerHTML,/West Nusa Penida tour/);get("#kwNav-ranking").click();
 assert.equal(get("#rankCount-targets").textContent,"12");assert.equal(get("#rankCount-measured").textContent,"3");assert.equal(get("#rankCount-top10").textContent,"2");assert.equal(get("#rankCount-quick").textContent,"1");assert.equal(get("#rankCount-unmapped").textContent,"1");
 assert.equal(get("#rankGroupPanel").hidden,true);assert.equal(get("#rankList").innerHTML,"");
 get("#rankGroup-targets").click();assert.equal(get("#rankGroupPanel").hidden,false);assert.equal(get("#rankGroup-targets")["aria-pressed"],"true");assert.match(get("#rankList").innerHTML,/Target 10</);assert.doesNotMatch(get("#rankList").innerHTML,/Target 11<|Actual quick/);assert.equal(get("#rankPageLabel").textContent,"1 / 2");
 get("#rankNext").click();assert.match(get("#rankList").innerHTML,/Target 12</);assert.doesNotMatch(get("#rankList").innerHTML,/Target 1</);assert.equal(get("#rankNext").disabled,true);
 get("#rankPrev").click();assert.equal(get("#rankPageLabel").textContent,"1 / 2");
 get("#rankGroup-measured").click();assert.match(get("#rankList").innerHTML,/Actual quick/);assert.match(get("#rankList").innerHTML,/Target 1</);assert.doesNotMatch(get("#rankList").innerHTML,/Target 2</);
 get("#rankGroup-top10").click();assert.match(get("#rankList").innerHTML,/Actual top/);assert.doesNotMatch(get("#rankList").innerHTML,/Actual quick/);
 get("#rankGroup-watch").click();assert.equal(get("#rankCount-watch").textContent,"1");assert.match(get("#rankList").innerHTML,/Historical dream/);assert.match(get("#rankList").innerHTML,/Belum ada data periode pilihan/);assert.doesNotMatch(get("#rankList").innerHTML,/Actual quick/);
 get("#rankGroup-quick").click();assert.match(get("#rankList").innerHTML,/Actual quick/);assert.doesNotMatch(get("#rankList").innerHTML,/Actual top/);
 get("#rankGroup-unmapped").click();assert.match(get("#rankList").innerHTML,/Target 12</);assert.doesNotMatch(get("#rankList").innerHTML,/Actual top/);
 get("#rankSearch").value="not found";get("#rankSearch").oninput();assert.equal(get("#rankList").innerHTML,"");assert.match(get("#rankGroupStatus").textContent,/Tidak ada hasil/);
 get("#rankGroupClose").click();assert.equal(get("#rankGroupPanel").hidden,true);assert.equal(get("#rankList").innerHTML,"");assert.equal(get("#rankGroup-unmapped")["aria-pressed"],"false");
 assert.ok(get("#kwCompetitorPanel"));assert.ok(get("#kwCompetitorReload"));
 assert.ok(get("#kwPlannerRun"));assert.ok(get("#kwPlannerMarket"));
 await get("#kwPerfRun").click();assert.match(get("#kwPerfMetrics").innerHTML,/64/);assert.match(get("#kwPerfQueries").innerHTML,/Keyword baru terdeteksi/);
 await get("#kwRun").click();assert.match(get("#kwFeedback").textContent,/GSC ERROR.*Periksa akses/);assert.equal(get("#kwRun").disabled,false);
 tabButtons.find(x=>x.dataset.tab==="bookings").click();
 tabButtons.find(x=>x.dataset.tab==="rates").click();
 history.back();assert.equal(get("#tab-bookings").hidden,false);assert.equal(hasSession,true,"Back must not revoke the session");
 await get("#lock").click();
 assert.equal(hasSession,false,"explicit logout revokes persistent session");
 assert.equal(get("#adminContent").hidden,true);
 assert.equal(get("#unlockPanel").hidden,false);
 assert.equal(session.has("tourAdmin"),false);
});

test("official WhatsApp Business contact and catalog links are visible, separate and accessible to guests",()=>{
 const home=read("index.html"),dashboard=read("dashboard.html"),lang=read("language.js"),css=read("styles.css"),app=read("app.js");
 const number="628561752525";
 const link="https://wa.me/"+number,catalog="https://wa.me/c/"+number;
 assert.match(home,/id="whatsapp"/);
 assert.match(home,/id="request"/);
 assert.match(home,/class="wa-contact-card"/);
 assert.match(home,/class="wa-floating"/);
 assert.match(home,/data-whatsapp-chat/);
 assert.match(dashboard,/id="tab-whatsapp"/);
 assert.match(dashboard,/data-go-tab="whatsapp"/);
 assert.match(dashboard,/data-tab="whatsapp"/);
 assert.ok(home.includes(link), "Direct chat link missing");
 assert.ok(home.includes(catalog), "Official catalog link missing");
 assert.equal((home.match(/data-whatsapp-chat/g)||[]).length,5);
 for(const service of ["Nusa Lembongan Island Tour","Fast Boat Tickets"])assert.ok(home.includes('data-whatsapp-package="'+service+'"'));
 for(const file of ["snorkeling.html","island-tour.html","west-tour.html","east-tour.html"]){
  const page=read(file);
  assert.ok(page.includes('data-whatsapp-chat'),file+" direct chat CTA missing");
  assert.ok(page.includes(catalog),file+" catalog CTA missing");
 }
 assert.match(css,/\.wa-floating\{/);
 assert.match(css,/\.wa-tour-links\{/);
 assert.match(lang,/whatsapp\.heading/);
 assert.match(lang,/\[data-whatsapp-chat\]/);
 assert.match(lang,/encodeURIComponent\(personalized\)/);
 assert.match(lang,/View WhatsApp Catalog/);
 assert.match(app,/\[data-wa-copy\]/);
 assert.match(dashboard,/Koneksi otomatis ke inbox WhatsApp/);
 assert.match(dashboard,/Tidak ada pengiriman otomatis/);
 assert.doesNotMatch(home,/WhatsApp API sudah terhubung|Balasan terkirim secara otomatis/);
});

test("official WhatsApp inbox management is prepared but never falsely shown as connected",()=>{
 const h=read("dashboard.html"),js=read("app.js"),css=read("styles.css"),privacy=read("privacy.html");
 for(const id of ["waRefresh","waConnectionStatus","waThreadList","waMessages","waComposer","waDraftAI","waCopyComposer","waSendApproved"]){
  assert.ok(h.includes('id="'+id+'"'),"WhatsApp UI missing "+id);
 }
 assert.match(h,/id="waSendApproved" disabled/);
 assert.match(h,/Tidak ada pesan yang dibaca atau dikirim sebelum integrasi aktif/);
 assert.match(h,/Tidak ada pengiriman otomatis/);
 assert.match(js,/waSendingEnabled=cfg.sending_enabled===true/);
 assert.match(js,/client_nonce:crypto.randomUUID\(\)/);
 assert.match(js,/owner_confirmed:true/);
 assert.match(css,/\.wa-inbox-grid/);
 assert.match(privacy,/WhatsApp Business/);
});

test("owner WhatsApp dashboard links directly to the Indonesian setup guide",()=>{
 const html=read("dashboard.html");
 assert.match(html,/id="waSetupGuideId"/);
 assert.match(html,/Panduan Hubungkan WhatsApp \(Bahasa Indonesia\)/);
 assert.match(html,/href="https:\/\/github.com\/rama160\/Marketing-turism\/blob\/main\/docs\/WHATSAPP_SETUP.md"/);
 assert.match(html,/id="waSendApproved" disabled/);
});

test("owner marketing organic autopilot is transparent and gated",()=>{
 const html=read("dashboard.html"),app=read("app.js");
 assert.doesNotMatch(html,/id="prepareMarketingWeek"/);
 assert.match(html,/Kampanye manual/);
 assert.match(html,/Hubungkan Instagram & Facebook/);
 assert.match(html,/Antrean publikasi draf yang disetujui tetap tersedia/);
 assert.doesNotMatch(app,/admin\/marketing\/prepare-week/);
 assert.match(app,/owner_confirmed:true/);
});

test("autonomous marketing learning is owner-only and rejects fabricated analytics UI",()=>{
 const html=read("dashboard.html"),app=read("app.js");
 assert.match(html,/id="marketingMetricsForm"/);
 assert.match(html,/id="marketingInsights"/);
 assert.match(html,/id="marketingObservedOn"/);
 assert.match(html,/statistik akun/);
 assert.match(app,/admin\/marketing\/intelligence/);
 assert.match(app,/admin\/marketing\/observations/);
 assert.match(app,/owner_verified=true/);
});

test("marketing independent Meta Graph queue does not pretend to be connected",()=>{
 const home=read("dashboard.html"),app=read("app.js");
 assert.match(home,/id="refreshMetaQueue"/);
 assert.match(home,/id="marketingPublicationQueue"/);
 assert.match(app,/admin\/marketing\/publications/);
 assert.match(home,/belum aktif|belum diaktifkan/);
});

test("campaign dashboard separates historic drafts and flags invalid Meta credentials clearly",()=>{
 const app=read("app.js"),sw=read("service-worker.js");
 assert.match(app,/Riwayat draf lama/);
 assert.match(app,/Buat draf baru sebelum menyetujui materi lama/);
 assert.match(app,/META_PAGE_ACCESS_TOKEN/);
 assert.match(app,/\b401\b/);
 assert.match(app,/Asia\/Makassar/);
 assert.match(sw,/marketing-turism-public-v36/);
});

test("owner campaign review has licensed photos, full captions and explicit rejection UI",()=>{
 const app=read("app.js"),style=read("styles.css");
 assert.match(app,/campaignPreviewCard/);
 assert.match(app,/campaignVisual/);
 assert.match(app,/campaignCaption/);
 assert.match(app,/preview_photo/);
 assert.match(app,/data-action="rejectCampaign"/);
 assert.match(app,/Tolak Draf/);
 assert.match(app,/status:"REJECTED"/);
 assert.match(app,/owner_confirmed:true/);
 assert.match(app,/Tidak ada draf pengganti otomatis/);
 assert.match(app,/Data diperbarui|Data diperbarui/);
 assert.match(style,/\.campaignVisual img/);
 assert.match(style,/\.campaignReviewActions/);
 assert.match(read("service-worker.js"),/public-v36/);
});

test("owner can deliberately schedule an old approved post without silently posting it",()=>{
 const app=read("app.js");
 assert.match(app,/data-action="scheduleApproved"/);
 assert.match(app,/Jadwalkan otomatis/);
 assert.match(app,/a==="scheduleApproved"/);
 assert.match(app,/\/schedule"/);
 assert.match(app,/Batalkan jadwal/);
});

test("owner can add and choose her own photos on mobile without leaking uploads in offline app cache",()=>{
 const html=read("dashboard.html"),js=read("app.js"),sw=read("service-worker.js");
 assert.match(html,/id="ownerPhotoForm"/);
 assert.match(html,/id="ownerPhotoFile"[^>]*type="file"|id="ownerPhotoFile"[^>]*name="file"/);
 assert.match(html,/\+ Add Foto/);
 assert.match(html,/id="ownerPhotoRights"/);
 assert.match(js,/async function compressOwnerPhoto/);
 assert.match(js,/\/api\/admin\/photos/);
 assert.match(js,/data-action="applyOwnerPhoto"/);
 assert.match(js,/ownerPhotos/);
 assert.match(js,/preview_photo/);
 assert.doesNotMatch(sw,/\/photos\/owner\//);
 assert.doesNotMatch(sw,/\/api\/admin\/photos/);
});

test("growth acquisition dashboard is owner-only, source credited, click-tracking is aggregate, and public brochures indexable",()=>{
 const html=read("dashboard.html"),script=read("app.js"),lang=read("language.js");
 const privacy=read("privacy.html");
 assert.match(html,/data-tab="growth"/);
 assert.match(html,/id="tab-growth"/);
 assert.match(html,/id="growthResearch"/);
 assert.match(html,/id="growthOpportunities"/);
 assert.match(html,/id="growthStats"/);
 assert.match(script,/api\("admin\/growth"\)/);
 assert.match(script,/OSM_PUBLIC_BUSINESSES/);
 assert.match(script,/OpenStreetMap contributors/);
 assert.match(script,/No|tidak|belum/);
 const tracking=read("website-content.js");
 assert.match(tracking,/a\[data-whatsapp-chat\]/);
 assert.match(tracking,/\/api\/public\/intent/);
 assert.match(tracking,/navigator\.sendBeacon/);
 assert.doesNotMatch(lang,/navigator\.sendBeacon/);
 assert.match(privacy,/tidak menyimpan IP/);
 for(const path of ["index.html","snorkeling.html","island-tour.html","west-tour.html","east-tour.html"]){
  const contents=read(path);
  assert.match(contents,/<meta name="robots" content="index, follow"/);
  assert.doesNotMatch(contents,/noindex, follow/);
 }
});

test("only the Worker serves canonical robots and sitemap; static duplicate files stay removed",()=>{
 const worker=readFileSync(new URL("../src/worker.mjs",import.meta.url),"utf8");
 const sw=read("service-worker.js");
 assert.ok(worker.includes('path==="/robots.txt"'));
 assert.ok(worker.includes('path==="/sitemap.xml"'));
 assert.ok(!sw.includes('"/robots.txt"'));
 assert.ok(!sw.includes('"/sitemap.xml"'));
});

test("guest tour SEO exposes bilingual useful FAQs without claims of unverified availability",()=>{
 const tours=["index.html","snorkeling.html","island-tour.html","west-tour.html","east-tour.html"];
 for(const name of tours){
  const html=read(name);
  assert.match(html,/class="section npeFaq"/);
  assert.match(html,/data-npe-lang="en"/);
  assert.match(html,/data-npe-lang="id"/);
  assert.match(html,/class="npeFaqItem"/);
  assert.match(html,/rel="canonical"/);
  const images=[...html.matchAll(/<img\b[^>]*>/g)].map(x=>x[0]);
  for(const img of images){assert.match(img,/\bwidth="\d+"/,name);assert.match(img,/\bheight="\d+"/,name);}
  const seoTitle=html.match(/<title>([^<]*)<\/title>/)?.[1];
  const ogTitle=html.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
  assert.equal(ogTitle,seoTitle,name+" OG title differs from search title");
  const seoDescription=html.match(/<meta name="description" content="([^"]*)"/)?.[1];
  const ogDescription=html.match(/<meta property="og:description" content="([^"]*)"/)?.[1];
  assert.equal(ogDescription,seoDescription,name+" OG description differs from search description");
  assert.doesNotMatch(html,/Formulir publik belum diaktifkan|Formulir guest belum aktif/);
 }
 const home=read("index.html");
 assert.match(home,/npeAboutProcess/);
 assert.match(home,/mitra operator lokal/);
 const lang=read("language.js");
 assert.match(lang,/dataset\.whatsappPackage/);
 for(const name of tours.filter(n=>n!=="index.html"))assert.match(read(name),/data-whatsapp-package=/);
 const css=read("styles.css");
 assert.match(css,/\[data-npe-lang="en"\]/);
 assert.match(css,/\.npeFaqGrid/);
});

test("English and Indonesian tour URLs use explicit routes and isolated non-HTML source assets",()=>{
 const wrangler=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
 assert.ok(wrangler.assets.run_worker_first.includes("/en/tours"));
 assert.ok(wrangler.assets.run_worker_first.includes("/en/tours/*"));
 const original=["index.html","snorkeling.html","island-tour.html","west-tour.html","east-tour.html"];
 for(const file of original){
  const page=read(file);
  assert.match(page,/hreflang="en"/);
  assert.match(page,/hreflang="id"/);
  assert.match(page,/class="npeEnglishLink"/);
 }
 assert.ok(wrangler.assets.run_worker_first.includes("/"));
 assert.ok(wrangler.assets.run_worker_first.includes("/index.html"));
 assert.ok(wrangler.assets.run_worker_first.includes("/__npe_templates/*"));
});
