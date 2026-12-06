const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, logout, expected } = H; const st=[];
(async()=>{ await w.__run(); await login('01711000000','1234');
 // ---- 1. cancel & reissue keeps cash + bKash + due ----
 await click('বিক্রি'); for(let i=0;i<10;i++){ qa('.tile')[0].click(); await wait(5);} await click('দাম দিন');
 await click(qa('.card.li')[0]); qa('.sheet .li')[2].click(); await wait();
 await click('কিছু বাকি'); sv(q('.cashbox input'),'৫০০'); await wait();
 await click('বিকাশ/ব্যাংকে পেলাম'); await pk(['৩','০','০']); sv(q('.sheet input[aria-label="TrxID"]'),'R1'); await wait(); await click('যোগ করুন');
 const before = qa('.card.cardpad').pop().textContent; await click('বিক্রি শেষ');
 await click('বাতিল করে নতুন মেমো'); sv(q('.sheet input'),'ভুল দাম'); await wait(); await click('বাতিল করে নতুন মেমো খুলুন');
 st.push('1. old: '+before+' | new tab '+q('.seg button.on')?.textContent+' cash '+q('.cashbox input').value+' lines '+qa('.card.list .row').filter(r=>r.textContent.includes('বিকাশ')).map(r=>r.textContent).join('')+' | '+qa('.card.cardpad').pop().textContent);
 await click('বিক্রি শেষ'); await navTo('হোম');
 // ---- 8. below-cost: product form + checkout + closing flag ----
 await navTo('মাল'); await click('নতুন মাল'); const ins=qa('input'); sv(ins[0],'লস টেস্ট মাল'); await wait();
 const amts=qa('.amt'); await click(amts[0]); await pk(['১','০','০']); await click('ঠিক আছে'); // cost? first amount field order
 st.push('8. form amounts labels '+qa('.lbl').filter(l=>l.querySelector('.amt')).map(l=>l.textContent.slice(0,14)).join('|'));
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
