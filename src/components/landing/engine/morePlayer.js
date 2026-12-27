/* eslint-disable */
export default function initMorePlayer(k) {
const {tm,tc,wb,cp,$,box,$$,localize,pointer,faces,gabor,t,verbs,total,clamp,HOLD_END,SPIN,spin,requestAnimationFrame,cancelAnimationFrame,items,home,desk,wx,RM,MutationObserver,on,IntersectionObserver}=k;
const reelsW=[tm,tc,wb,cp],clock=['18:20','9:15','19:40','12:05'];
const phone=document.createElement('div');phone.className='ph';
phone.innerHTML='<div class="scr flow"></div>';$('.wx-ph',box).appendChild(phone);
const scr=$('.scr',phone),bar=$('.ph .sb').cloneNode(true);$$('[id]',bar).forEach(x=>x.removeAttribute('id'));bar.removeAttribute('id');scr.appendChild(bar);
const time=$$('*',bar).find(x=>!x.children.length&&/\d:\d\d/.test(x.textContent));
const who=document.createElement('span');who.className='who';scr.appendChild(who);
const els=reelsW.map(m=>{const r=document.createElement('div');r.className='pf';r.hidden=true;r.innerHTML=m.map(x=>`<div class="s ${x[3]}">${x[2]}</div>`).join('');scr.appendChild(r);return {r,s:$$('.s',r),total:m.reduce((a,x)=>a+x[0],0)}});
localize(scr);
const mini=pointer(scr),people=[faces[0],faces[1],gabor];
let cur=-1,t0=0,raf=0,seen=false;
const draw=t=>{const m=reelsW[cur],r=els[cur];let k=0;while(k<m.length-1&&t>=m[k][0])t-=m[k++][0];
 r.s.forEach((e,i)=>e.classList.toggle('on',i===k));const e=r.s[k],w=m[k][1];
 phone.classList.toggle('hers',w===1);if(who.dataset.p!==''+w){who.dataset.p=w;who.innerHTML=people[w]}
 verbs(e,t);mini.point(e,t)};
const wrap=$('.wx-ph',box);
const tick=now=>{const t=(now-t0)/1000,total=els[cur].total,p=clamp((t-total-HOLD_END)/SPIN);
 draw(t<total?t:p<.5?total-.01:0);spin(wrap,p);if(p>=1)t0=now;raf=requestAnimationFrame(tick)};
const stop=()=>{cancelAnimationFrame(raf);raf=0;mini.hide();spin(wrap,0)};
const sync=()=>{const i=items.findIndex(x=>x.classList.contains('open'));
 const home=desk.matches?wx:(i<0?null:$('.wx-slot',items[i]));if(home&&box.parentNode!==home)home.appendChild(box);
 box.hidden=!home;
 if(i!==cur){stop();cur=i;els.forEach((x,k)=>x.r.hidden=k!==i);
  if(i>=0){time.textContent=clock[i];wx.style.setProperty('--on',items[i].style.getPropertyValue('--c'));wx.dataset.openat=i}}
 if(cur<0)return;
 if(seen&&!RM){if(!raf){t0=performance.now();raf=requestAnimationFrame(tick)}}
 else{stop();draw(RM?els[cur].total-.1:0)}};
items.forEach(x=>new MutationObserver(sync).observe(x,{attributes:true,attributeFilter:['class']}));
on(desk,'change',sync);
new IntersectionObserver(([x])=>{seen=x.isIntersecting;sync()},{threshold:.1}).observe(wx);
sync()
Object.assign(k,{scr,cur,t0,raf,seen,tick,stop,sync});
}
