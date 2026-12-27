const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1262,height:900}});
await p.route(/jsdelivr|arcgis|openstreetmap/,r=>r.abort());
await p.goto('http://127.0.0.1:8811/index.html');await p.evaluate(()=>localStorage.clear());await p.goto('http://127.0.0.1:8811/index.html#home');await p.waitForTimeout(1200);
await p.addStyleTag({content:'.hm-bub{display:none}.hm-panel{visibility:hidden}.nav,.tools{visibility:hidden}'});
const r=await p.evaluate(()=>{const f=document.querySelector('.frame').getBoundingClientRect();return {x:f.x+5,y:f.y+5,w:f.width-10}});
await p.screenshot({path:'og_new.png',clip:{x:r.x,y:r.y,width:1200,height:630}});await b.close();})();
