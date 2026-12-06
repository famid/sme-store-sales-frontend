const H=require('./common.cjs')(); const { w, errs, wait, q, qa, btn, click, sv, pk, navTo, more, login, expected } = H; const st=[];
const okBtn=()=>qa('.sheet button').filter(b=>b.textContent.trim()==='ঠিক আছে').pop();
(async()=>{ await w.__run(); await login('01711000000','1234');
 await more('ক্যাশ মেলানো'); const e0=expected();
 await click(H.q('[aria-label="আরো কাজ"]')); await click('ড্রয়ারে টাকা রাখলাম'); await click(q('.sheet .amt')); await pk(['৫','০','০']); await click(okBtn()); sv(q('.sheet input'),'ভাংতির জন্য'); await wait(); await click(qa('.sheet .btn-pri').pop());
 await click(H.q('[aria-label="আরো কাজ"]')); await click('ড্রয়ার থেকে টাকা নিলাম'); await click(q('.sheet .amt')); await pk(['২','০','০']); await click(okBtn()); await click(qa('.sheet .btn-pri').pop());
 await click('কীভাবে হলো?'); st.push('cash in/out: '+e0+' → '+expected()+' | breakdown: '+qa('.card.list .row.small').map(r=>r.textContent).join(' | '));
 await click('দোকান বন্ধ'); st.push('close w/o count asks: '+(q('.sheet-t')||{}).textContent); await click('গুনে দিচ্ছি');
 const plus=qa('.step button.pl')[0]; for(let i=0;i<30;i++){ plus.click(); await wait(3);} st.push('result: '+(qa('.card.cardpad.row').find(c=>c.textContent.includes('গুনে পেলাম'))||{}).textContent); // 30 × ৳1000
 await click('দোকান বন্ধ'); st.push('closed: '+(qa('.card.cardpad.stack').find(c=>c.textContent.includes('দোকান বন্ধ হয়েছে'))||{}).textContent.slice(0,70)+' | bar: '+H.q('.bar').textContent);
 await click('ঠিক করুন'); await click(qa('.sheet .amt')[0]); for(let i=0;i<6;i++){ qa('.sheet .keys button').find(b=>b.getAttribute('aria-label')==='মুছুন').click(); await wait(3);} await pk(['৩','১','০','০','০']); await click(okBtn());
 st.push('fix needs reason: '+qa('.sheet .btn-pri').pop().disabled); sv(q('.sheet input'),'একটা বান্ডিল বাদ পড়েছিল'); await wait(); await click(qa('.sheet .btn-pri').pop());
 st.push('after fix: '+(qa('.tiny.muted').find(x=>x.textContent.includes('ঠিক করলেন'))||{}).textContent);
 // late sale after closing
 await navTo('হোম'); await click('বিক্রি'); qa('.tile')[0].click(); await wait(); await click('দাম দিন'); await click('বিক্রি শেষ');
 await more('ক্যাশ মেলানো'); st.push('late note: '+(qa('.tiny').find(x=>x.textContent.includes('বন্ধের পরে'))||{}).textContent); st.push('steps: '+qa('.b').filter(b=>b.querySelector('span')&&/^[✓০-৯]/.test(b.textContent)).map(b=>b.textContent).join(' / '));
 await more('মেমো তালিকা'); st.push('memo list: '+(q('.card.cardpad.row.small')||{}).textContent);
 console.log(st.join('\n')); console.log('ERRORS', errs.length, errs.slice(0,4)); process.exit(0);
})().catch(e=>{console.log('FAIL', e.message); console.log(st.join('\n')); console.log(errs.slice(0,4)); process.exit(1);});
setTimeout(()=>{console.log('TIMEOUT'); console.log(st.join('\n')); process.exit(1)},120000);
