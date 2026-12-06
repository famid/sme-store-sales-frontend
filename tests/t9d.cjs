const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, logout, expected } = H; const st=[];
(async()=>{ await w.__run(); await login('01711000000','1234');
 // over-limit sale for review
 await click('বিক্রি'); for(let i=0;i<40;i++){ qa('.tile')[0].click(); await wait(3);} await click('দাম দিন');
 await click(qa('.card.li')[0]); qa('.sheet .li').find(b=>b.textContent.includes('শাপলা')).click(); await wait();
 st.push('6 checkout warn: '+(qa('.warn').map(x=>x.textContent.slice(0,30)).join('|')||'—')); await click('পুরো বাকি'); await click('বিক্রি শেষ');
 // give সুমন expense switch
 await more('স্টাফ ও অনুমতি'); qa('.card.list .li').find(b=>b.textContent.includes('সুমন')).click(); await wait();
 if (btn('এই জনের জন্য বদলান')) await click('এই জনের জন্য বদলান');
 qa('.sheet label').find(l=>l.textContent.trim().startsWith('খরচ লেখা')).querySelector('input').click(); await wait(); await click(qa('.sheet .btn-pri')[0]);
 await logout(); await login('01811111111','1111');
 st.push('3 sumon home tiles: '+qa('.qa').map(b=>b.textContent).join(','));
 await click('খরচ'); await click(qa('.amt')[0]); await pk(['৫','০','০']); await click('ঠিক আছে'); await click(qa('.bar .btn-pri')[0] || btn('লিখে রাখুন'));
 // 4. সুমন collects 2000 cash in market
 await navTo('খাতা'); qa('.card.list .li').find(b=>b.textContent.includes('মা মোবাইল')).click(); await wait();
 await click('টাকা পেলাম'); await pk(['২','০','০','০']); st.push('4 where default: '+(qa('.sheet .seg button.on').map(b=>b.textContent).join('|'))); await click('যোগ করুন');
 await logout(); await login('01711000000','1234');
 await more('ক্যাশ মেলানো'); const e0=expected();
 st.push('4 held line: '+(qa('.card.cardpad.row').find(r=>r.textContent.includes('সুমনএর হাতে'))||{}).textContent);
 st.push('3/6 review: '+qa('.card.list .row').filter(r=>/সীমার|খরচ/.test(r.textContent)).map(r=>r.textContent.slice(0,60)).join(' || '));
 await click(qa('button').find(b=>b.textContent==='বুঝে পেলাম')); st.push('4 sheet: '+qa('.sheet-t').map(x=>x.textContent).join('/')+' amts '+qa('.sheet .amt').length); await click(q('.sheet .amt')); for(let i=0;i<5;i++){ qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(5);} await pk(['১','৮','০','০']); await click(qa('.sheet button').filter(b=>b.textContent.trim()==='ঠিক আছে').pop());
 st.push('4 sheet short: '+(q('.sheet .small.out')||{}).textContent); await click(qa('.sheet .btn-pri')[0]);
 st.push('4 drawer '+e0+' → '+expected()+' | line: '+((await click('কীভাবে হলো?'), qa('.card.list .row.small').find(c=>c.textContent.includes('স্টাফের আদায় থেকে')))||{}).textContent);
 // 2. close with take-home
 await click(qa('.card.list .amt').pop()); await pk(['১','০','০','০']); await click(qa('.sheet button').filter(b=>b.textContent.trim()==='ঠিক আছে').pop());
 st.push('2 tomorrow line: '+(qa('.tiny.muted').find(x=>x.textContent.includes('কাল সকালে'))||{textContent:'(needs a count first)'}).textContent);
 // 7. save failure banner
 const orig = w.localStorage.setItem.bind(w.localStorage); w.Storage.prototype.setItem = function(){ throw new Error('full'); };
 await navTo('হোম'); await click('খরচ'); await click(qa('.amt')[0]); await pk(['১','০']); await click('ঠিক আছে'); await click(qa('.bar .btn-pri')[0] || btn('লিখে রাখুন')); await wait(100);
 st.push('7 banner: '+(q('[role=alert]')||{}).textContent);
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},150000);
