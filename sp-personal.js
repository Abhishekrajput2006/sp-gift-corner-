
(()=>{
const form=document.querySelector('.hc-form');if(!form || form.querySelector('.sp-personal'))return;
const fields=[['event','Event text','Happy Birthday'],['name','Name','e.g. Anamika'],['wishes','Wishes','On Your Special Day,'],['line','Wish line','Happy Birthday!']];
const section=document.createElement('section');section.className='sp-personal';
section.innerHTML=`<h3>Personalise your text</h3><div class="sp-person-grid">${fields.map(([k,l,p])=>`<label>${l} <span>*</span><input name="sp_${k}" placeholder="${p}" ${k==='event'?'value="Happy Birthday"':''} required maxlength="100"></label>`).join('')}</div><h3>Select your special date for the calendar</h3><label><input type="date" name="sp_date" required></label><p>Your date will be marked with a heart ♥ on the calendar.</p><p class="sp-person-error" hidden>Please complete the personalisation details.</p>`;
const anchor=form.querySelector('[data-hc-submit]');anchor.before(section);
const style=document.createElement('style');style.textContent=`.sp-personal{margin:2rem 0;color:inherit}.sp-personal h3{font-size:1.8rem;margin:1.6rem 0 1rem}.sp-person-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.2rem}.sp-personal label{display:block;font-size:1.4rem;font-weight:600}.sp-personal label span{color:#a22}.sp-personal input{box-sizing:border-box;display:block;width:100%;min-width:0;margin-top:.5rem;border:1px solid #b9aaa0;border-radius:8px;padding:1.1rem;font:inherit;background:#fff;color:#261c18}.sp-personal p{font-size:1.3rem}.sp-person-error{color:#a22}.sp-person-preview{padding:1rem;text-align:center;overflow-wrap:anywhere}.sp-person-preview p{margin:.4rem 0}.sp-personal input:focus{outline:2px solid #754529}`;
document.head.append(style);
const data=()=>Object.fromEntries([...fields.map(([k])=>k),'date'].map(k=>[k,form.elements['sp_'+k].value.trim()]));
window.spPersonalData=data;
document.addEventListener('submit',e=>{if(e.target!==form)return;const invalid=[...section.querySelectorAll('input')].find(i=>!i.value.trim());section.querySelector('.sp-person-error').hidden=!invalid;if(invalid){e.preventDefault();e.stopImmediatePropagation();invalid.focus();}},true);
document.querySelectorAll('[data-hc-preview]').forEach(b=>b.addEventListener('click',()=>{
 // Existing preview opens a dialog synchronously; append details as text, not HTML.
 const d=[...document.querySelectorAll('dialog.sp-dlg[open]')].pop();if(!d)return;
 const v=data(),p=document.createElement('div');p.className='sp-person-preview';
 for(const k of ['event','name','wishes','line']){if(v[k]){const t=document.createElement('p');t.textContent=v[k];p.append(t)}}
 if(v.date){const [y,m,day]=v.date.split('-').map(Number),date=new Date(y,m-1,day);const t=document.createElement('p');t.textContent='♥ '+date.toLocaleDateString('en-IN',{day:'numeric',month:'long',year:'numeric'});p.append(t)}
 d.append(p);
}));
})();
