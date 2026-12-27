/* eslint-disable */
export default function initReelPlayer(k) {
const {scr,$,movies,$$,localize,clamp,spot,t,RM,step,put,speak,HOLD_END,SPIN,spin,requestAnimationFrame,cancelAnimationFrame,MutationObserver,IntersectionObserver}=k;
const face=(bg,body)=>`<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="30" fill="${bg}"/>${body}</svg>`;
const faces=[face('#DDF3F8','<path d="M12 60q0-15 18-15t18 15z" fill="#3458B3"/><path d="M16 22h28v14q0 14-14 14T16 36z" fill="#EDBC96"/><path d="M16 24v-4q1-13 14-13t14 13v4z" fill="#B8352A"/><path d="M14 22h32q2 0 2 2t-2 2H14q-2 0-2-2t2-2z" fill="#8F261D"/><circle cx="24" cy="32" r="1.8" fill="#23262D"/><circle cx="36" cy="32" r="1.8" fill="#23262D"/><path d="M22 41q4-4 8-1.5q4-2.5 8 1.5q-4 2-8 0q-4 2-8 0z" fill="#5B3A25"/>'),
 face('#FDE68A','<path d="M12 36q-3-29 18-29t18 29q1 9-5 11H17q-6-2-5-11z" fill="#5B3A25"/><path d="M12 60q0-14 18-14t18 14z" fill="#0A7F72"/><path d="M18 26q9-1 16-9q3 7 8 9v8q0 13-12 13T18 34z" fill="#EDBC96"/><circle cx="24" cy="31" r="1.8" fill="#23262D"/><circle cx="36" cy="31" r="1.8" fill="#23262D"/><path d="M25 39q5 4 10 0" fill="none" stroke="#B4534B" stroke-width="2.2" stroke-linecap="round"/><circle cx="17" cy="37" r="1.8" fill="#F2C14E"/><circle cx="43" cy="37" r="1.8" fill="#F2C14E"/>')];
const who=document.createElement('span');who.className='who';who.setAttribute('aria-hidden','true');
const pf=document.createElement('div');pf.className='pf';pf.setAttribute('aria-hidden','true');
scr.insertBefore(who,$('.strip',scr));
const reels={};for(const k in movies){const r=pf.cloneNode();r.innerHTML=movies[k].map(x=>`<div class="s${x[1]?' cl':''} ${x[3]||''}">${x[2]}</div>`).join('');scr.appendChild(r);reels[k]={el:r,scenes:movies[k],els:$$('.s',r),total:movies[k].reduce((a,x)=>a+x[0],0)}}
localize(scr);
let scenes,els,total,cur=-1;
for(let z=16;z>0;z--){const d=document.createElement('i');d.className='side';d.style.transform=`translateZ(${-z}px)`;d.style.setProperty('--z',z);$('.ph').prepend(d)}
const ph=$('.ph'),ease=v=>{v=clamp(v);return v*v*(3-2*v)};
// a: how far the phone is turned, in degrees
const turn=a=>{ph.style.transform=a?`scale(${+getComputedStyle(ph).getPropertyValue('--s')||1}) translate(163px,342px) perspective(1100px) rotateY(${a}deg) translate(-163px,-342px)`:''};
let t0=0,raf=0,seen=false;
// the pointer from the hero: slides to whatever is pressed next, presses, leaves a ripple
const pointer=scr=>{const dot=document.createElement('div'),rip=document.createElement('div');dot.className='fg sfg';rip.className='sfg-rip';scr.append(rip,dot);
const LEAD=.7,TAIL=.45;
const spot=el=>{const a=scr.getBoundingClientRect(),b=el.getBoundingClientRect(),k=a.width/scr.offsetWidth||1;return b.width?[(b.left+b.width/2-a.left)/k,(b.top+b.height/2-a.top)/k]:null};
const point=(e,t)=>{dot.style.opacity=rip.style.opacity=0;if(RM)return;
 const all=$$('[data-tap],[data-pick],[data-del]',e).map(el=>({el,at:+(el.dataset.tap??el.dataset.pick??el.dataset.del-.15)})).sort((a,b)=>a.at-b.at);
 const i=all.findIndex(x=>t<x.at+TAIL);if(i<0)return;
 const {el,at}=all[i],d=t-at,prev=all[i-1],near=prev&&at-prev.at<1.6;
 if(d<-LEAD&&!near)return;
 const to=spot(el);if(!to)return;
 // from the last press if it was just now, otherwise in from the lower right
 const from=(near&&spot(prev.el))||[to[0]+46,to[1]+70],k=clamp((d+LEAD)/(LEAD-.15)),m=1-Math.pow(1-k,3);
 dot.style.opacity=near?1:clamp((d+LEAD)/.2);if(d>.2)dot.style.opacity=1-clamp((d-.2)/(TAIL-.2));
 dot.style.transform=`translate(${from[0]+(to[0]-from[0])*m}px,${from[1]+(to[1]-from[1])*m}px) scale(${d>-.06&&d<.14?.76:1})`;
 if(d>=0){const r=clamp(d/TAIL);rip.style.opacity=1-r;rip.style.transform=`translate(${to[0]}px,${to[1]}px) scale(${1+r*1.7})`}};
return {point,hide:()=>{dot.style.opacity=rip.style.opacity=0}}};
const story=pointer(scr);
const verbs=(e,t)=>{
 $$('[data-add]',e).forEach(x=>x.hidden=t<+x.dataset.add);
 $$('[data-swap]',e).forEach(x=>{x.dataset.was??=x.innerHTML;let v=x.dataset.was;for(const step of x.dataset.swap.split('~')){const [at,to]=step.split('|');if(t>=+at)v=to}if(x.innerHTML!==v)x.innerHTML=v});
 $$('[data-del]',e).forEach(x=>{const d=+x.dataset.del;x.classList.toggle('gone',t>=d);if(t>=d+.6)x.hidden=true});
 $$('[data-win]',e).forEach(x=>{const [a,b]=x.dataset.win.split(',');x.classList.toggle('open',t>=+a&&t<+b)});
 $$('[data-scroll]',e).forEach(x=>{const k=x.dataset.scroll.split(',').map(p=>p.split(':').map(Number));let j=k.findIndex(p=>p[0]>t);if(j<0)j=k.length;const [a,va]=k[Math.max(j-1,0)],[b,vb]=k[Math.min(j,k.length-1)];
  x.style.transform=`translateY(${-Math.max(0,x.offsetHeight-x.parentNode.clientHeight)*(va+(vb-va)*ease(b>a?(t-a)/(b-a):1))}px)`});
 $$('[data-in]',e).forEach(x=>x.classList.toggle('in',t>=+x.dataset.in));
 $$('[data-tap]',e).forEach(x=>x.classList.toggle('tap',t>=+x.dataset.tap&&t<+x.dataset.tap+.25));
 $$('[data-pick]',e).forEach(x=>x.classList.toggle('sel',t>=+x.dataset.pick));
 $$('[data-rec]',e).forEach(x=>{const [a,b]=x.dataset.rec.split(',');x.classList.toggle('rec',t>a&&t<b)});
 $$('[data-type]',e).forEach(x=>put(x,x.dataset.type.slice(0,Math.round(x.dataset.type.length*clamp((t-x.dataset.at0)/x.dataset.dur)))))};
const draw=t=>{let k=0;while(k<scenes.length-1&&t>=scenes[k][0])t-=scenes[k++][0];
 if(scenes[k][3]==='turn'){const half=t<.6;turn(half?90*ease(t/.6):-90*(1-ease((t-.6)/.6)));k+=half?-1:1;t=half?99:0}else turn(0);
 ph.classList.toggle('hers',!!scenes[k][1]);
 els.forEach((e,i)=>e.classList.toggle('on',i===k));const e=els[k];
 if(who.dataset.p!==''+scenes[k][1]){who.dataset.p=scenes[k][1];who.innerHTML=faces[scenes[k][1]]}who.classList.toggle('client',!!scenes[k][1]);
 if($('.said',e))speak(e,t);
 verbs(e,t);story.point(e,t)};
const speed=[1,1.4,1,1.15,1.15,1.15];
const tick=now=>{const v=speed[cur]||1,t=(now-t0)/1000*v,p=clamp(((t-total)/v-HOLD_END)/SPIN);
 draw(t<total?t:p<.5?total-.01:0);spin(ph.parentNode,p);if(p>=1)t0=now;raf=requestAnimationFrame(tick)};
const stop=()=>{cancelAnimationFrame(raf);raf=0;turn(0);ph.classList.remove('hers');story.hide();spin(ph.parentNode,0)};
const sync=()=>{const i=$$('.cap').findIndex(c=>c.classList.contains('cur')),m=reels[i];
 if(i!==cur){cur=i;stop();for(const k in reels)reels[k].el.hidden=+k!==i;if(m)({scenes,els,total}=m)}
 scr.classList.toggle('flow',!!m);if(!m)return;
 if(seen&&!RM){if(!raf){t0=performance.now();raf=requestAnimationFrame(tick)}}
 else{stop();draw(RM?total-.1:0)}};
$$('.cap').forEach(c=>new MutationObserver(sync).observe(c,{attributes:true,attributeFilter:['class']}));
new IntersectionObserver(([x])=>{seen=x.isIntersecting;sync()},{threshold:.3}).observe($('.ph'));
sync()
Object.assign(k,{face,faces,total,cur,turn,t0,raf,seen,pointer,verbs,tick,stop,sync});
}
