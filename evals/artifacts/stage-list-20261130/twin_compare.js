// Compares the product-drawn twin (twin_make.js) with the mock, element by element.
// usage: node twin_compare.js MOCK.html TWIN.html [SHOTDIR]
// env: SIZES=1920x1080,... SCREENS=SL1,... OPEN=job,job (rows opened by a press) SHOW=n REPORT=file.json
const {chromium}=require('playwright'),path=require('path'),fs=require('fs');
const [,, mock, twin, shots]=process.argv;
const SIZES=(process.env.SIZES||'1920x1080,1366x768,420x800').split(',').map(s=>s.split('x').map(Number));
const SCREENS=(process.env.SCREENS||'SL1,SL2,SL3,SL4,SL5,SL6,SL7').split(',');
const snap=()=>{
  const root=document.querySelector('#ees-work-content'),base=root.getBoundingClientRect(),out=[];
  const walk=el=>{
    const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')return;
    const r=el.getBoundingClientRect();
    const own=[...el.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).filter(Boolean).join(' ');
    out.push({sig:el.tagName.toLowerCase()+'.'+[...el.classList].sort().join('.'),text:own,x:Math.round(r.left-base.left),y:Math.round(r.top-base.top+root.scrollTop),w:Math.round(r.width),h:Math.round(r.height),
      color:cs.color,bg:cs.backgroundColor,font:cs.fontWeight+' '+cs.fontSize+'/'+cs.lineHeight,border:cs.borderTopWidth+' '+cs.borderTopColor,radius:cs.borderTopLeftRadius,opacity:cs.opacity,disabled:el.disabled===true});
    for(const child of el.children)walk(child);
  };
  walk(root);return out;
};
(async()=>{
  const browser=await chromium.launch();let total=0,bad=0;const report=[];
  for(const [w,h] of SIZES)for(const id of SCREENS){
    const got={};
    for(const [name,file] of [['mock',mock],['twin',twin]]){
      const page=await browser.newPage({viewport:{width:w,height:h}});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
      await page.goto('file://'+path.resolve(file)+'#screen='+id);await page.evaluate(()=>document.fonts.ready);
      for(const step of (process.env.OPEN||'').split(',').filter(Boolean)){await page.locator(`[data-stage-job="${step}"] .ew-run-state`).first().click();}
      got[name]=await page.evaluate(snap);if(errors.length)console.log(name,id,errors.slice(0,2));
      if(shots){fs.mkdirSync(shots,{recursive:true});await page.screenshot({path:path.join(shots,`${name}-${id}-${w}.png`)});}
      await page.close();
    }
    const a=got.mock,b=got.twin,diffs=[];
    if(a.length!==b.length)diffs.push(`count mock ${a.length} twin ${b.length}`);
    for(let i=0;i<Math.min(a.length,b.length);i++){
      const keys=Object.keys(a[i]).filter(k=>JSON.stringify(a[i][k])!==JSON.stringify(b[i][k]));
      if(keys.length)diffs.push(`#${i} ${a[i].sig} "${a[i].text.slice(0,18)}" `+keys.map(k=>`${k}: ${JSON.stringify(a[i][k])} -> ${JSON.stringify(b[i][k])}`).join('; '));
    }
    total+=Math.max(a.length,b.length);bad+=diffs.length;
    report.push({size:w+'x'+h,screen:id,elements:a.length,diffs});
    console.log(`${w}x${h} ${id}: ${a.length} elements, ${diffs.length} differences`);for(const d of diffs.slice(0,Number(process.env.SHOW||8)))console.log('   '+d);
  }
  await browser.close();console.log(`TOTAL elements ${total}, differences ${bad}`);
  if(process.env.REPORT)fs.writeFileSync(process.env.REPORT,JSON.stringify(report,null,1));
})();
