const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, expected } = H; const st=[];
(async()=>{ await w.__run(); await login('01711000000','1234');
 // ---- 8. product form below cost ----
 await navTo('মাল'); await click('নতুন মাল'); sv(qa('input')[0],'লস টেস্ট মাল'); await wait();
 const setAmt=async(i,ds)=>{ await click(qa('.amt')[i]); await pk(ds); await click('ঠিক আছে'); };
 await setAmt(0,['১','০','০']); await setAmt(1,['৯','০']); await setAmt(2,['১','২','০']);
 await click('মাল রাখুন'); st.push('8a sheet: '+(q('.sheet-t')||{}).textContent+' | '+(q('.sheet .warn')||{}).textContent);
 await click('তবুও রাখুন'); st.push('8a saved → '+(q('.h-title')||{}).textContent);
 // checkout below cost note (price 95 < cost of a known product): use first tile
 await navTo('হোম'); await click('বিক্রি'); qa('.tile')[0].click(); await wait(); await click('দাম দিন');
 await click(qa('.amt')[0]); for(let i=0;i<4;i++){ qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(5);} await pk(['৫','০']); await click('ঠিক আছে');
 st.push('8b checkout notes: '+qa('.warn').map(x=>x.textContent).join(' | '));
 await click('বিক্রি শেষ'); 
 // ---- 6. over-limit credit flag ----
 await navTo('হোম'); await click('বিক্রি'); for(let i=0;i<40;i++){ qa('.tile')[1].click(); await wait(3);} await click('দাম দিন');
 await click(qa('.card.li')[0]); const mother=qa('.sheet .li').find(b=>b.textContent.includes('মা মোবাইল')); (mother||qa('.sheet .li')[1]).click(); await wait();
 await click('পুরো বাকি'); st.push('6 warn shown: '+qa('.warn').map(x=>x.textContent.slice(0,40)).join(' | ')); await click('বিক্রি শেষ');
 await more('ক্যাশ মেলানো');
 st.push('review: '+qa('.card.cardpad.stack .row.small').map(r=>r.textContent.slice(0,70)).join(' || '));
 // ---- 2. morning cash: close with out ----
 const e=expected(); st.push('2 expected today '+e+' line: '+qa('.tiny.muted').find(x=>x.textContent.startsWith('সকালে'))?.textContent);
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
