const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, logout, expected, typeN } = H; const st=[];
(async()=>{ await w.__run();
 // ---- 5. PIN lock ----
 await typeN('01811111111'); for(let i=0;i<5;i++) await typeN('0000');
 st.push('5 after 5 wrong: '+(q('.lg-err')||{}).textContent); await typeN('1111'); st.push('5 right pin while locked: '+(q('.lg-err')||{}).textContent+' still login '+!!q('.login'));
 // owner sees alert
 for(let i=0;i<11;i++){ qa('.lg-keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(5);} q('.lg-phone').click(); await wait();
 for(let i=0;i<11;i++){ qa('.lg-keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(5);}
 await login('01711000000','1234'); st.push('5 owner alert: '+(qa('.alert').find(a=>a.textContent.includes('ভুল পিন'))||{}).textContent);
 // ---- 6. over-limit: শাপলা limit 30000, due 25000 ----
 await click('বিক্রি'); for(let i=0;i<40;i++){ qa('.tile')[0].click(); await wait(3);} await click('দাম দিন');
 await click(qa('.card.li')[0]); qa('.sheet .li').find(b=>b.textContent.includes('শাপলা')).click(); await wait();
 await click('পুরো বাকি'); await click('বিক্রি শেষ');
 // ---- 3. expense: SR has no খরচ; give সুমন the switch; he writes one; owner reviews ----
 await more('স্টাফ ও অনুমতি'); qa('.card.list .li').find(b=>b.textContent.includes('সুমন')).click(); await wait();
 if (btn('এই জনের জন্য বদলান')) await click('এই জনের জন্য বদলান');
 qa('.sheet label').find(l=>l.textContent.trim().startsWith('খরচ লেখা')).querySelector('input').click(); await wait(); await click(qa('.sheet .btn-pri')[0]);
 await logout(); await login('01811111111','1111').catch(()=>{});
 st.push('3/4 sumon logged? '+!q('.login')+' err '+(q('.lg-err')||{}).textContent);
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
