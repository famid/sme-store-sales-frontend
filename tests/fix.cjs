const { JSDOM } = require('jsdom'); const fs = require('fs');
const dom = new JSDOM('<!doctype html><div id="root"></div>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://x.test/' });
const w = dom.window; w.scrollTo=()=>{}; w.open=()=>{}; w.print=()=>{};
const errs=[]; w.console.error=(...a)=>errs.push(a.join(' ').slice(0,200)); w.addEventListener('error',e=>errs.push('ERR '+e.message));
w.eval(fs.readFileSync('bundle.js','utf8')); const doc=w.document; const wait=(ms=40)=>new Promise(r=>setTimeout(r,ms)); const q=(s)=>doc.querySelector(s); const qa=(s)=>[...doc.querySelectorAll(s)];
const all=()=>[...doc.querySelectorAll('button,a,label')];
const btn=(t)=>all().find(b=>b.textContent.trim()===t)||all().find(b=>b.textContent.trim().startsWith(t))||all().find(b=>b.textContent.trim().includes(t));
const click=async(t)=>{const b=typeof t==='string'?btn(t):t; if(!b) throw new Error('no button: '+t); b.click(); await wait(); await wait(850);};
const sv=(el,v)=>{const s=Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype,'value').set; s.call(el,v); el.dispatchEvent(new w.Event('input',{bubbles:true}));};
const typeN=async(str)=>{ for(const c of str){ qa('.lg-keys button').find(b=>b.getAttribute('aria-label')==='০১২৩৪৫৬৭৮৯'[c]).click(); await wait(10);} await wait(250); };
const pk=async(ds)=>{ for(const d of ds){ qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')===d).click(); await wait(); } };
const toNav=async()=>{ for(let i=0;i<8 && !qa('.nav button').length;i++){ const b=q('[aria-label="ফিরে যান"]')||q('[aria-label="হোমে যান"]'); if(!b) break; b.click(); await wait(); } };
const navTo=async(t)=>{ await toNav(); qa('.nav button').find(b=>b.textContent.includes(t)).click(); await wait(); };
const more=async(t)=>{ await navTo('আরো'); await click(qa('.qa').find(b=>b.textContent.trim()===t)); };
const expected=()=>{ const n=qa('.card.cardpad .num')[0]; return n? n.textContent:'?'; };
const st=[];
(async()=>{ await w.__run();
 // ---------- point 2 ----------
 await typeN('01911222222'); await typeN('2222');
 await click('ডেলিভারি'); let row=qa('.card.list .li').find(b=>!b.querySelector('.tag')); row.click(); await wait();
 await click('টাকা পেলাম'); await pk(['১','০','০','০']); await click('যোগ করুন'); await click('পৌঁছে দিলাম');
 row=qa('.card.list .li').find(b=>!b.querySelector('.tag')); if(row){ row.click(); await wait(); await click('দোকান বন্ধ'); await click('কাল যাবো'); }
 await navTo('আরো'); await click(qa('button').find(b=>b.textContent.includes('বের হন')));
 await typeN('01711000000'); await typeN('1234');
 await more('ক্যাশ মেলানো'); const e0=expected();
 await more('ডেলিভারি'); await click('পথে'); qa('.card.list .li')[0].click(); await wait();
 await click(qa('.card.list .amt')[0]); for(const d of ['মুছুন','মুছুন','মুছুন','মুছুন']) { const k=qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')===d); if(k){k.click(); await wait();} } await pk(['৮','০','০']); await click('ঠিক আছে');
 st.push('P2 trip close shows: '+qa('.card.list .row').filter(r=>/কম|বেশি/.test(r.textContent)).map(r=>r.textContent).join(' | '));
 await click('ট্রিপ বন্ধ করুন');
 await more('ক্যাশ মেলানো'); st.push('P2 drawer before '+e0+' after '+expected()+' | line: '+(qa('.card.cardpad.small').find(c=>c.textContent.includes('ট্রিপ থেকে পেলাম'))||{}).textContent);
 // ---------- point 4 ----------
 await navTo('খাতা'); qa('.card.list .li')[0].click(); await wait(); const due0=(q('.num.out')||q('.num')).textContent;
 await click('টাকা পেলাম'); await click(qa('.paytiles button').find(b=>b.textContent.includes('বিকাশ'))); await pk(['৫','০','০','০']); sv(q('.sheet input[aria-label="TrxID"]'),'FAKE1'); await wait(); await click('যোগ করুন');
 const due1=(q('.num.out')||q('.num')).textContent; st.push('P4 due '+due0+' → after online '+due1);
 await navTo('হোম'); st.push('P4 home alert: '+(qa('.alert').find(a=>a.textContent.includes('অনলাইন'))||{}).textContent);
 await more('ক্যাশ মেলানো'); const pb=qa('button').filter(b=>b.textContent==='পাইনি'); st.push('P4 পাইনি buttons '+pb.length); pb[pb.length-1].click(); await wait();
 st.push('P4 sheet save disabled before choice: '+qa('.sheet .btn-danger')[0].disabled);
 qa('.sheet .li')[0].click(); await wait(); sv(q('.sheet input'),'দোকান পাঠায়নি'); await wait(); await click(qa('.sheet .btn-danger')[0]);
 await navTo('খাতা'); qa('.card.list .li')[0].click(); await wait(); st.push('P4 due after পাইনি(revert) '+(q('.num.out')||q('.num')).textContent+' | ledger: '+(qa('.kr').find(r=>r.textContent.includes('পাইনি'))||{}).textContent);
 // ---------- point 3 ----------
 await more('ফেরত'); await click('মাল ফেরত'); await click('মেমো নম্বর দিন'); await pk(['১','০','০','৩']); await click('ঠিক আছে');
 st.push('P3 lines: '+qa('.card.list .li .tiny').filter(x=>/ফেরত হতে পারে|সব ফেরত/.test(x.textContent)).map(x=>x.textContent).join(' | '));
 const plus=qa('.step button.pl')[0]; for(let i=0;i<30;i++){ plus.click(); await wait(5);} st.push('P3 stepper after 30 taps '+q('.step').textContent);
 await click(qa('.btn-pri').pop());
 await more('ফেরত'); await click('মাল ফেরত'); await click('মেমো নম্বর দিন'); await pk(['১','০','০','৩']); await click('ঠিক আছে');
 st.push('P3 after return: '+qa('.card.list .li .tiny').filter(x=>/ফেরত হতে পারে|সব ফেরত/.test(x.textContent)).map(x=>x.textContent).join(' | '));
 fs.writeFileSync('state.json', w.localStorage.getItem('dokan-pos-demo-v19')); console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
