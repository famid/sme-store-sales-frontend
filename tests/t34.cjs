const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, logout } = H; const st=[];
(async()=>{ await w.__run(); await login('01711000000','1234');
 // ---- 4. cancel then back out: old memo untouched ----
 await click('বিক্রি'); qa('.tile')[0].click(); await wait(); await click('দাম দিন'); await click('বিক্রি শেষ');
 const memoNo = q('.memo').textContent.match(/নং ([A-Z]+-[০-৯]+)/)[1];
 await click('বাতিল করে নতুন মেমো'); sv(q('.sheet input'),'ভুল দাম'); await wait(); await click('বাতিল করে নতুন মেমো খুলুন');
 st.push('4 checkout note: '+(q('.h-sub')||{}).textContent);
 q('[aria-label="ফিরে যান"]').click(); await wait(200);
 st.push('4 after back: memo '+memoNo+' tags '+(qa('.tag').map(t=>t.textContent).join(',')||'none')+' | stamp '+((q('.memo')||{}).textContent||'').includes('বাতিল মেমো'));
 // cancel and finish
 await click('বাতিল করে নতুন মেমো'); sv(q('.sheet input'),'ভুল দাম'); await wait(); await click('বাতিল করে নতুন মেমো খুলুন'); await click('বিক্রি শেষ');
 st.push('4 after finish: new memo says '+(q('.memo').textContent.match(/বাতিল মেমো [A-Z]+-[০-৯]+ এর বদলে/)||[''])[0]);
 // ---- 3. SR cash refund → owner review ----
 await logout(); await login('01811111111','1111');
 await more('ফেরত'); await click('মাল ফেরত'); await click('মেমো নম্বর দিন'); await pk(['১','০','০','৩']); await click('ঠিক আছে');
 await click('নগদ ফেরত'); await click(qa('.btn-pri').pop());
 await logout(); await login('01711000000','1234'); await more('ক্যাশ মেলানো');
 st.push('3 review: '+qa('.card.list .row').filter(r=>r.textContent.includes('নগদ ফেরত')).map(r=>r.textContent.slice(0,80)).join(' || '));
 const ok=qa('.card.list .row').find(r=>r.textContent.includes('নগদ ফেরত')).querySelector('button'); ok.click(); await wait(100);
 st.push('3 after ঠিক আছে: '+qa('.card.list .row').filter(r=>r.textContent.includes('নগদ ফেরত')).length);
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},150000);
