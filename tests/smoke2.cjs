const { JSDOM } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM('<!doctype html><div id="root"></div>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://x.test/' });
const w = dom.window; w.scrollTo=()=>{}; w.open=()=>{}; w.print=()=>{};
const errs=[]; w.console.error=(...a)=>errs.push(a.join(' ').slice(0,200)); w.addEventListener('error',e=>errs.push('ERR '+e.message));
w.eval(fs.readFileSync('bundle.js','utf8')); const doc=w.document; const wait=(ms=40)=>new Promise(r=>setTimeout(r,ms)); const q=(s)=>doc.querySelector(s); const qa=(s)=>[...doc.querySelectorAll(s)];
const typeN=async(str)=>{ for(const c of str){ qa('.lg-keys button').find(b=>b.getAttribute('aria-label')==='০১২৩৪৫৬৭৮৯'[c]).click(); await wait(10);} await wait(250); };
const toNav=async()=>{ for(let i=0;i<8 && !qa('.nav button').length;i++){ const b=q('[aria-label="ফিরে যান"]'); if(!b) break; b.click(); await wait(); } };
const out=[];
const tour=async(who)=>{ await toNav(); qa('.nav button').find(b=>b.textContent.includes('আরো')).click(); await wait();
  const names=qa('.qa').map(b=>b.textContent.trim());
  for(const n of names){ await toNav(); qa('.nav button').find(b=>b.textContent.includes('আরো')).click(); await wait(); const b=qa('.qa').find(x=>x.textContent.trim()===n); b.click(); await wait(80);
    const t=(q('.h-title')||{}).textContent; if(!t || t==='অনুমতি নেই') out.push(who+' ✗ '+n+' → '+t);
    // open first list row if any
    const row=qa('.card.list .li')[0]; if(row){ row.click(); await wait(60); } }
  // home tiles
  await toNav(); qa('.nav button').find(b=>b.textContent.includes('হোম')).click(); await wait();
  const tiles=qa('.qa').map(b=>b.textContent.trim());
  for(const n of tiles){ await toNav(); qa('.nav button').find(b=>b.textContent.includes('হোম')).click(); await wait(); const b=qa('.qa').find(x=>x.textContent.trim()===n); b.click(); await wait(80); const t=(q('.h-title')||{}).textContent; if(t==='অনুমতি নেই') out.push(who+' ✗ home '+n); }
  out.push(who+': '+names.length+' menu items, '+tiles.length+' home tiles visited');
  await toNav(); qa('.nav button').find(b=>b.textContent.includes('আরো')).click(); await wait(); qa('button').find(b=>b.textContent.includes('বের হন')).click(); await wait(); };
(async()=>{ await w.__run();
 await typeN('01711000000'); await typeN('1234'); await tour('মালিক');
 await typeN('01811111111'); await typeN('1111'); await tour('SR');
 await typeN('01911222222'); await typeN('2222'); await tour('DSR');
 console.log(out.join('\n')); console.log('ERRORS', errs.length); errs.slice(0,6).forEach(e=>console.log(' -',e)); process.exit(0); })().catch(e=>{console.log('FAIL',e.message, out.join('\n')); console.log(errs.slice(0,5)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT', out.join('\n')); process.exit(1)},150000);
