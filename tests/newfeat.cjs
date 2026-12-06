const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, logout } = H; const st=[];
(async()=>{ await w.__run(); await login('01711000000','1234');
 // 4-decimal unit price in checkout
 await click('বিক্রি'); for(let i=0;i<10;i++){ qa('.tile')[0].click(); await wait(3);} await click('দাম দিন');
 await click(qa('.amt')[0]); for(let i=0;i<6;i++){ qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(3);}
 await pk(['০','দশমিক','০','২','৮','৫']); st.push('keypad shows: '+q('.kp-val').textContent); await click(qa('.sheet button').filter(b=>b.textContent.trim()==='ঠিক আছে').pop());
 st.push('line: '+(qa('.warn').map(x=>x.textContent.slice(0,20)).join('|')));
 await click('বিক্রি শেষ'); st.push('memo text: '+q('.memo').textContent.slice(0,260)); st.push('memo no + line: '+(q('.memo').textContent.match(/নং [A-Z]+-[০-৯]+/)||[''])[0]+' | '+(q('.memo').textContent.match(/৳০\.০২৮৪?|৳০\.০২৮/)||['no price'])[0]);
 // supplier address
 await more('মাল কেনা (GRN)'); 
 // SR: production cost hidden
 await logout(); await login('01811111111','1111'); await more('মাল তৈরি'); st.push('SR job card: '+(qa('.card.list .li .tiny').map(x=>x.textContent).join(' || ')));
 await click('নতুন কাজ'); qa('.sheet .li')[0].click(); await wait(); st.push('SR new job cost line shown: '+H.doc.body.textContent.includes('প্রতিটির যন্ত্রাংশ খরচ'));
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,3)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,3)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
