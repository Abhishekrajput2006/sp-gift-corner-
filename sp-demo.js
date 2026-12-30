const SP_FRAMES={"customize-photo-frame-copy-1":[6,[[31,33.6,69.7,66.9]]],"family-memories-photo-collage-frame-6":[13,[[25.0,36.8,39.8,50.8],[40.6,36.8,47.6,51.1],[48.5,36.8,57.8,51.1],[62.4,37.2,75.7,47.2],[24.8,52.3,37.4,66.6],[38.8,52.3,51.7,66.9]]],"happy-anniversary-dear-hexagon-photo-collage-frame-7":[2,[[29.6,33.8,71.9,68.0,"heart"]]],"happy-anniversary-forever-and-always-photo-frame-with-calendar-8":[4,[[35.0,36.7,63.6,60.1,"heart"]]],"happy-anniversary-photo-collage-frame-with-calendar-4":[8,[[29.4,34.1,49.7,63.4]]],"happy-birthday-10-photo-collage-frame-with-calendar-14":[15,[[41.8,40.2,60.4,68.6],[29.3,41.1,40.8,49.8],[29.6,50.6,41.2,58.3],[29.8,59.0,41.2,67.6],[61.4,40.2,72.6,48.1],[61.4,48.6,73.1,56.6],[61.4,57.3,72.6,67.1]]],"happy-birthday-butterfly-photo-collage-frame-with-calendar-13":[5,[[29.1,32.4,40.8,41.3],[60.7,32.1,72.4,40.9],[29.1,42.3,42.0,50.5],[60.7,41.9,71.3,50.1],[43.0,42.5,59.5,65.1],[32.7,51.5,42.5,60.0],[60.5,51.1,70.4,59.3],[32.7,60.7,42.5,67.5],[60.5,60.0,70.4,67.5]]],"happy-birthday-my-love-photo-frame-9":[12,[[35.2,32.6,63.6,63.9]]],"happy-birthday-photo-collage-frame-with-calendar-1":[15,[[41.8,40.2,60.4,68.6],[29.3,41.1,40.8,49.8],[29.6,50.6,41.2,58.3],[29.8,59.0,41.2,67.6],[61.4,40.2,72.6,48.1],[61.4,48.6,73.1,56.6],[61.4,57.3,72.6,67.1]]],"happy-birthday-photo-collage-frame-with-calendar-2":[9,[[32.8,33.1,44.9,60.0],[56.5,33.6,69.0,60.1]]],"happy-birthday-photo-collage-frame-with-golden-calendar-11":[8,[[29.4,34.1,49.7,63.4]]],"happy-marriage-life-photo-collage-frame-with-calendar-3":[0,[[31.8,33.6,69.9,66.9]]],"our-love-story-timeline-photo-frame-5":[3,[[29.6,31.6,55.1,49.4],[58.0,31.6,72.8,46.5],[28.9,52.2,55.1,68.5],[58.0,49.3,72.8,68.3]]],"personalised-newborn-baby-birth-details-photo-frame-15":[7,[[35.4,35.8,57.3,64.1]]],"together-forever-couple-name-photo-frame-10":[14,[[32.7,39.6,70.7,65.1]]],"wedding-memories-photo-collage-frame-12":[1,[[37.4,34.6,64.1,65.9]]]};
function spDemo(inputs,update){
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e};
const [frame,rects]=SP_FRAMES[location.pathname.split('/').pop().replace(/^product-|\.html$/g,'')]||[null,[]];
if(!rects.length){
 if(!document.body.dataset.extraFrame)return;
 const box=inputs[0].parentElement, input=inputs[0];
 const updateBox=()=>update();
 input.addEventListener('change',()=>{const f=input.files[0];if(!f)return;const reader=new FileReader();reader.onload=()=>{const im=new Image();im.onload=()=>{const c=document.createElement('canvas');const k=Math.min(1,800/Math.max(im.width,im.height));c.width=im.width*k;c.height=im.height*k;c.getContext('2d').drawImage(im,0,0,c.width,c.height);const url=c.toDataURL('image/jpeg',.8);box.dataset.thumb=url;box.style.backgroundImage=`url(${url})`;box.classList.add('sp-full');updateBox()};im.src=reader.result};reader.readAsDataURL(f)});
 box.querySelector('.hc-upload__remove').onclick=()=>{delete box.dataset.thumb;box.style.backgroundImage='';box.classList.remove('sp-full');input.value='';updateBox()};
 box.querySelector('.hc-upload__edit').onclick=()=>input.click();
 document.querySelectorAll('[data-hc-preview]').forEach(b=>b.onclick=()=>{const d=document.createElement('dialog');d.className='sp-dlg';const img=document.createElement('img');img.src=box.dataset.thumb||document.querySelector('.hc-main-image').src;img.style.maxWidth='100%';img.style.maxHeight='60vh';const close=document.createElement('button');close.type='button';close.textContent='Band karein';close.onclick=()=>d.close();d.append(img,close);document.body.append(d);d.onclose=()=>d.remove();d.showModal()});return;
}
while(inputs.length<rects.length){const n=inputs.length+1,c=inputs[n-2].closest('.hc-upload').cloneNode(true),i=c.querySelector('input'),l=c.querySelector('label');
 i.id=i.id.replace(/\d+$/,n);i.name=`properties[Photo ${n}]`;l.htmlFor=i.id;l.textContent='Photo '+n;inputs[n-2].closest('.hc-upload').after(c);inputs.push(i)}
inputs.splice(rects.length).forEach(i=>i.closest('.hc-upload').remove());
const head=document.querySelector('.hc-upload-title');if(head)head.textContent=`Upload ${rects.length} photo${rects.length>1?'s':''}`;
update();
const css=el('style');css.textContent=`.hc-main-img{aspect-ratio:auto!important;height:auto!important}
.sp-stage{position:relative;width:100%}.sp-stage>img.hc-main-image{position:static!important;display:block;width:100%!important;height:auto!important;transform:none!important}
.sp-slot{position:absolute;overflow:hidden;z-index:2;cursor:pointer;display:flex;align-items:center;justify-content:center;border:1px dashed #fff;color:#fff;text-shadow:0 0 3px #000;font:700 1.2rem sans-serif}
.sp-slot img{position:absolute;inset:0;width:100%;height:100%}.sp-slot.on{border:0}
.sp-h{clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}.sp-o{clip-path:polygon(29% 0,71% 0,100% 29%,100% 71%,71% 100%,29% 100%,0 71%,0 29%)}.sp-c{clip-path:circle(50%)}.sp-heart{clip-path:polygon(50% 17%,62% 4%,77% 0,92% 6%,100% 22%,98% 43%,82% 66%,50% 100%,18% 66%,2% 43%,0 22%,8% 6%,23% 0,38% 4%)}
.sp-dlg{border:0;border-radius:16px;padding:1.5rem;width:min(94vw,600px);max-height:94vh;text-align:center;font-size:1.5rem}.sp-dlg::backdrop{background:rgb(0 0 0/.75)}
.sp-dlg canvas{max-width:100%;max-height:55vh;touch-action:none;cursor:move;background:#eee}.sp-dlg input{width:100%;margin:1.5rem 0}`;document.head.append(css);
const main=document.querySelector('.hc-main-image'),stage=el('div','sp-stage');main.removeAttribute('srcset');main.src=`generated-card-frames/frame-${frame}.jpg`;main.alt=document.querySelector('.hc-title').textContent.trim();main.before(stage);stage.append(main);
const slots=rects.map((r,n)=>{const [x,y,X,Y,s]=r,d=el('div','sp-slot'+(s?' sp-'+s:''),String(n+1));
 Object.assign(d.style,{left:x+'%',top:y+'%',width:(X-x)+'%',height:(Y-y)+'%'});d.onclick=()=>inputs[n].parentElement.dataset.thumb?adjust(n):inputs[n].click();stage.append(d);return d});
const state=[];
const button=(t,f)=>{const b=el('button','sp-btn',t);b.type='button';b.onclick=f;return b};
const dialog=()=>{const d=el('dialog','sp-dlg');document.body.append(d);d.onclose=()=>d.remove();return d};
function adjust(n){
 const s=state[n];if(!s)return;const [x,y,X,Y]=rects[n],ratio=(X-x)/(Y-y)*(main.naturalWidth/main.naturalHeight||1);
 const d=dialog(),c=el('canvas'),z=el('input'),g=c.getContext('2d');c.width=ratio>=1?800:800*ratio;c.height=ratio>=1?800/ratio:800;
 Object.assign(z,{type:'range',min:1,max:4,step:.01,value:s.z});z.setAttribute('aria-label','Zoom');
 let {z:zoom,px,py,rot}=s;
 const draw=()=>{const side=rot%180,w=side?s.img.height:s.img.width,h=side?s.img.width:s.img.height,k=Math.max(c.width/w,c.height/h)*zoom;
  const mx=(w*k-c.width)/2,my=(h*k-c.height)/2;px=Math.max(-mx,Math.min(mx,px));py=Math.max(-my,Math.min(my,py));
  g.clearRect(0,0,c.width,c.height);g.save();g.translate(c.width/2+px,c.height/2+py);g.rotate(rot*Math.PI/180);g.scale(k,k);g.drawImage(s.img,-s.img.width/2,-s.img.height/2);g.restore()};
 let last;c.onpointerdown=e=>{last=e;c.setPointerCapture(e.pointerId)};c.onpointerup=c.onpointercancel=()=>last=null;
 c.onpointermove=e=>{if(!last)return;const f=c.width/c.clientWidth;px+=(e.clientX-last.clientX)*f;py+=(e.clientY-last.clientY)*f;last=e;draw()};
 z.oninput=()=>{zoom=+z.value;draw()};
 d.append(el('p','',`Photo ${n+1}: ungli/mouse se khiskaiye, neeche se zoom kijiye`),c,z,
  button('Ghumaiye',()=>{rot=(rot+90)%360;draw()}),
  button('Lagaiye',()=>{Object.assign(s,{z:zoom,px,py,rot});const url=c.toDataURL('image/jpeg',.85),im=el('img');im.src=url;
   slots[n].replaceChildren(im);slots[n].classList.add('on');
   const box=inputs[n].parentElement;box.style.backgroundImage=`url(${url})`;box.dataset.thumb=url;box.classList.add('sp-full');update();d.close()}),
  button('Band karein',()=>d.close()));
 d.showModal();draw()}
inputs.forEach((i,n)=>{const box=i.parentElement;
 i.addEventListener('change',()=>{const f=i.files[0];if(!f)return;const img=new Image();
  img.onload=()=>{state[n]={img,z:1,px:0,py:0,rot:0};adjust(n)};img.onerror=()=>alert('Ye photo nahi khuli, JPG ya PNG chuniye.');img.src=URL.createObjectURL(f);i.value=''});
 box.querySelector('.hc-upload__remove').onclick=()=>{delete state[n];box.style.backgroundImage='';delete box.dataset.thumb;box.classList.remove('sp-full');slots[n].classList.remove('on');slots[n].replaceChildren(String(n+1));update()};
 box.querySelector('.hc-upload__edit').onclick=()=>adjust(n);
});
const pre=document.querySelector('.hc-form [data-hc-preview]');
if(pre){pre.textContent='Demo dekhiye';const demo=()=>{const d=dialog(),copy=stage.cloneNode(true);copy.style.pointerEvents='none';d.append(copy,button('Band karein',()=>d.close()));d.showModal()};document.querySelectorAll('[data-hc-preview]').forEach(b=>b.onclick=demo)}
}
