(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const set=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{alert('Browser storage full ya band hai.');return false}};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
document.head.append(el('style',`
.header__inline-menu .list-menu--inline{flex-wrap:nowrap;justify-content:center}
.header__inline-menu .header__menu-item{white-space:nowrap;padding-left:.6rem;padding-right:.6rem}
@media(min-width:990px){.header__inline-menu{overflow-x:auto;min-width:0;max-width:100%}.header__inline-menu .header__menu-item{font-size:clamp(1.1rem,1vw,1.4rem)}}
.sp-box{max-width:900px;margin:0 auto;padding:3rem 1.5rem}.sp-box input{display:block;width:100%;padding:1.2rem;margin:0 0 1rem;font-size:1.6rem}
.hc-pin,.hc-zoom{display:none!important}.sp-btn{padding:1.1rem 2rem;margin:0 1rem 1rem 0;border:0;border-radius:99px;background:#44200e;color:#fff;font-size:1.5rem;cursor:pointer}
.sp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:2rem;padding:0}
.sp-row{display:flex;gap:1.5rem;align-items:center;padding:1.5rem 0;border-bottom:1px solid #ddd;font-size:1.5rem}.sp-row img{width:80px;height:80px;object-fit:cover}
.hc-upload__box.sp-full{background-size:cover;background-position:center}.sp-full .hc-upload__plus{visibility:hidden}.sp-full .hc-upload__remove{display:block!important}`));

// product page: photo preview + add to cart
const form=$('.hc-form');
if(form){
 const updatePrice=()=>{const selected=$('.hc-size input:checked',form);if(!selected)return;const label=selected.closest('.hc-size');const price=$('.hc-size__price',label);const display=$('.hc-price');if(price&&display)display.textContent=price.textContent.trim();const variant=$('[data-hc-variant]',form);if(variant)variant.value=selected.value;};
 $$('.hc-size input',form).forEach(i=>i.addEventListener('change',updatePrice));updatePrice();

 const inputs=$$('input[type=file]',form),count=$('[data-hc-count]',form),err=$('[data-hc-photo-error]',form);
 const done=()=>inputs.filter(i=>i.parentElement.dataset.thumb).length;
 const update=()=>{count&&(count.textContent=done()+'/'+inputs.length);err.style.display=done()<inputs.length&&err.dataset.show?'block':'none'};
 spDemo(inputs,update);
 form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation();
  if(done()<inputs.length){err.dataset.show=1;update();return}
  const size=$('.hc-size input:checked',form).closest('label'),cart=get('spCart',[]);
  cart.push({personal:window.spPersonalData?window.spPersonalData():null,title:$('.hc-title').textContent.trim(),size:$('.hc-size__name',size).textContent,price:+$('.hc-size__price',size).textContent.replace(/[^\d.]/g,'').replace(/^\./,''),img:$('.hc-main-image').getAttribute('src'),photos:inputs.length,thumb:inputs[0].parentElement.dataset.thumb});
  if(set('spCart',cart))location.href='cart.html';
 },true);
}
// cart
const box=$('#sp-cart');
const draw=()=>{const c=get('spCart',[]);box.replaceChildren();
 if(!c.length){const a=el('a','Frames dekhiye');a.href='collections-all.html';box.append(el('p','Cart khali hai.'),a);return}
 c.forEach((p,n)=>{const r=el('div','','sp-row'),m=el('img'),x=el('button','Remove','sp-btn');m.src=p.thumb||p.img;
  x.onclick=()=>{c.splice(n,1);set('spCart',c);draw()};r.append(m,el('div',`${p.title} | ${p.size} | Rs. ${p.price} | ${p.photos} photos${p.personal?' | '+Object.entries(p.personal).map(([k,v])=>k+': '+v).join(', '):''}`),x);box.append(r)});
 const total=c.reduce((s,p)=>s+p.price,0),b=el('button','Order on WhatsApp','sp-btn');
 b.onclick=()=>{const u=get('spUser',null);window.open('https://wa.me/918873295280?text='+encodeURIComponent('Order - SP Gift Corner\n'+c.map(p=>`${p.title}, ${p.size}, Rs. ${p.price}, ${p.photos} photos${p.personal?' | '+Object.entries(p.personal).map(([k,v])=>k+': '+v).join(', '):''}`).join('\n')+`\nTotal: Rs. ${total}`+(u?`\nName: ${u.name}, Mobile: ${u.mobile}`:'')+'\nPhotos isi chat me bhej raha/rahi hoon.'),'_blank')};
 box.append(el('h2','Total: Rs. '+total),el('p','Order bhejne ke baad apni original photos WhatsApp chat me attach kijiye.'),b)};
if(box)draw();
// account (saved only in this browser)
const acc=$('#sp-account');
const hash=async s=>{if(!window.crypto?.subtle){let n=5381;for(const c of s)n=(n*33+c.charCodeAt(0))>>>0;return 'x'+n}return[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('')};
const account=make=>{acc.replaceChildren();const me=get('spUser',null);
 const btn=(t,f,type='button')=>{const b=el('button',t,'sp-btn');b.type=type;if(f)b.onclick=f;return b};
 if(me){acc.append(el('p',`Namaste ${me.name} (${me.mobile}), aap login hain.`),btn('Cart dekhiye',()=>location.href='cart.html'),btn('Frames dekhiye',()=>location.href='collections-all.html'),btn('Logout',()=>{localStorage.removeItem('spUser');account()}));return}
 const tabs=el('div'),l=btn('Login',()=>account(false)),c=btn('Create account',()=>account(true));(make?l:c).style.opacity=.45;tabs.append(l,c);
 const f=(p,t)=>{const i=el('input');i.placeholder=p;i.type=t;i.setAttribute('aria-label',p);return i};
 const name=f('Aapka naam','text'),mob=f('Mobile number','tel'),pw=f('Password (kam se kam 6 akshar)','password'),msg=el('p'),fm=el('form');
 fm.noValidate=true;fm.append(...(make?[name]:[]),mob,pw,btn(make?'Account banaiye':'Login kijiye',null,'submit'),msg);
 fm.onsubmit=async e=>{e.preventDefault();const users=get('spUsers',{}),m=mob.value.trim();
  if(!/^\d{10}$/.test(m)||pw.value.length<6)return msg.textContent='10 digit mobile aur 6+ akshar ka password daaliye.';
  const h=await hash(m+':'+pw.value);
  if(make){if(users[m])return msg.textContent='Is number ka account pehle se hai, Login kijiye.';if(!name.value.trim())return msg.textContent='Naam daaliye.';users[m]={name:name.value.trim(),h};if(!set('spUsers',users))return}
  else if(users[m]?.h!==h)return msg.textContent='Account nahi mila ya password galat hai.';
  set('spUser',{name:users[m].name,mobile:m});account()};
 acc.append(tabs,fm)};
if(acc)account(false);
// search
const q=$('#sp-q');
if(q){const run=()=>$$('.sp-grid>li').forEach(li=>li.hidden=!li.textContent.toLowerCase().includes(q.value.trim().toLowerCase()));q.value=new URLSearchParams(location.search).get('q')||'';q.oninput=run;run()}
// theme forms that need a server
document.addEventListener('submit',e=>{const a=e.target.getAttribute('action')||'';
 if(a.startsWith('/search')){e.preventDefault();location.href='search.html?q='+encodeURIComponent(e.target.querySelector('[name=q]')?.value||'')}
 else if(a.startsWith('/contact')){e.preventDefault();const v=e.target.querySelector('input[type=email]')?.value||'';window.open('https://wa.me/918873295280?text='+encodeURIComponent('Mujhe naye offers bhejiye. '+v),'_blank')}},true);
const n=get('spCart',[]).length;$$('[data-hcbn-count]').forEach(b=>{b.textContent=n;b.hidden=!n});
})();

// bottom bar: highlight current page, tap effect, open page
(()=>{
const nav=document.querySelector('.hcbn');if(!nav)return;
const items=[...nav.querySelectorAll('.hcbn__item')],sheet=document.querySelector('.hcbn-sheet');
const file=location.pathname.split('/').pop()||'index.html';
const current=()=>/^(collections|product)-/.test(file)?1:Math.max(-1,['index.html','','search.html','cart.html','account.html'].indexOf(file));
const mark=n=>items.forEach((a,i)=>{a.classList.toggle('is-active',i===n);i===n?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')});
const css=document.createElement('style');css.textContent=`.hcbn{z-index:999!important}.hcbn__item{touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.hcbn__item.sp-tap .hcbn__icon{animation:sp-tap .35s ease}@keyframes sp-tap{50%{scale:1.35;rotate:-8deg}}`;document.head.append(css);
mark(current());addEventListener('load',()=>mark(current()));addEventListener('pageshow',()=>mark(current()));
sheet?.addEventListener('close',()=>mark(current()));
addEventListener('click',e=>{const a=e.target.closest?.('.hcbn__item');if(!a)return;
 e.preventDefault();e.stopImmediatePropagation();const n=items.indexOf(a);mark(n);
 a.classList.remove('sp-tap');void a.offsetWidth;a.classList.add('sp-tap');
 const href=a.getAttribute('href');
 if(href)setTimeout(()=>location.href=href,220);
 else if(sheet&&!sheet.open)sheet.showModal()},true);
sheet?.addEventListener('click',e=>{if(e.target===sheet||e.target.closest('[data-hcbn-close]'))sheet.close()});
})();
