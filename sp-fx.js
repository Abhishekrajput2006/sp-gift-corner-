(()=>{
const sel='.grid__item,.hcf-card,.hcf-ftile,.hcf-cat__link,.hcf-promo,.hcf-faq__a,.hcf-footer__col,.hcf-footer__brand,.collection-hero,.banner,main h2';
if('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches){
 const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;const t=e.target;io.unobserve(t);
  t.classList.remove('sp-l','sp-r');setTimeout(()=>t.classList.remove('sp-t'),900);}));
 let i=0;document.querySelectorAll(sel).forEach(el=>{
  if(el.parentElement.closest(sel))return;
  el.classList.add(i++%2?'sp-r':'sp-l');requestAnimationFrame(()=>el.classList.add('sp-t'));io.observe(el);});
}
// Pages not added yet: open a WhatsApp enquiry instead of a 404
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href]');if(!a)return;
 const m=a.getAttribute('href').match(/^\/(products|collections)\/([a-z0-9-]+)/);if(!m)return;
 e.preventDefault();e.stopImmediatePropagation();
 location.href='https://wa.me/918873295280?text='+encodeURIComponent('Hello SP Gift Corner, mujhe ye chahiye: '+m[2].replace(/-/g,' '));
},true);
})();
