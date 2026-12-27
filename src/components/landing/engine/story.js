/* eslint-disable */
export default function initStory(k) {
const {$,$$,put,clamp,ft,cancelAnimationFrame,IntersectionObserver,RM,t0,requestAnimationFrame,home,desk,flat,on,dead}=k;
/* story */
const track=$('#track'),stage=$('#stage'),caps=$$('.cap'),scs=$$('.sc'),steps=$$('#steps button'),N=6,stepOf=[0,1,2,2,3],capOf=[0,1,2,4];
const clocks=['7:40','16:10','17:05','20:15','11:30','10:05'];
const say=$('#say'),full=say.dataset.say;
let idx=-1;
const setState=(i,p)=>{
  if(i!==idx){
    idx=i;
    [caps,scs].forEach(l=>l.forEach((e,k)=>{e.classList.toggle('cur',k===i);e.classList.toggle('prev',k<i)}));
    scs.forEach((e,k)=>e.inert=k!==i);
        steps.forEach((b,k)=>{const s=stepOf[i];b.classList.toggle('on',k<=s);b.classList.toggle('now',k===s);b.setAttribute('aria-current',k===s?'step':'false')});
    put($('#clock'),clocks[i]);
  }
  (scs[i]?$$('[data-at]',scs[i]):[]).forEach(e=>e.classList.toggle('on',p>=+e.dataset.at));
  if(i===1)put(say,full.slice(0,Math.round(full.length*clamp((p-.04)/.42))));
  if(i===2)put($('#total'),ft(524764*(1-Math.pow(1-clamp((p-.08)/.42),2))));
  $('#big').classList.toggle('fin',i>3||i===3&&p>=.4);
};
let playRaf=0;
const STEP=3.2,HOLD=1.4;
const haltStory=()=>{cancelAnimationFrame(playRaf);playRaf=0};
new IntersectionObserver(([e])=>{
  if(!e.isIntersecting)haltStory();
},{threshold:.35}).observe(stage);
const pick=i=>{haltStory();go(i)};
// phones: nothing moves on by itself, only the screen of the open step plays once
const playOnce=i=>{
  haltStory();if(RM){setState(i,1);return}
  const t0=performance.now();setState(i,0);
  const f=now=>{const p=Math.min(1,(now-t0)/1000/STEP);setState(i,p);playRaf=p<1?requestAnimationFrame(f):0};
  playRaf=requestAnimationFrame(f);
};
const fit=$('.fit'),place=()=>{const home=desk.matches?stage:caps[Math.max(idx,0)];if(fit.parentNode!==home)home.insertBefore(fit,desk.matches?null:$('.hit',home))};
new IntersectionObserver(([e],o)=>{if(!desk.matches&&e.isIntersecting){o.disconnect();playOnce(Math.max(idx,0))}},{threshold:.5}).observe(fit);
const go=i=>{
  if(i>=N){$('#more').scrollIntoView({behavior:RM?'auto':'smooth'});return}
  i=clamp(i,0,N-1);
  if(!desk.matches){const y=caps[i].getBoundingClientRect().top;playOnce(i);place();scrollBy({top:caps[i].getBoundingClientRect().top-y,behavior:'instant'});return}
  if(flat){playOnce(i);return}
  const r=track.getBoundingClientRect(),len=track.offsetHeight-stage.offsetHeight;
  scrollTo({top:scrollY+r.top+len*(i+.8)/N,behavior:'smooth'});
};
$$('[data-go]').forEach(b=>b.onclick=()=>pick(+b.dataset.go));
steps.forEach((b,k)=>b.onclick=()=>pick(capOf[k]));
caps.forEach((c,k)=>$('.hit',c).onclick=()=>pick(k));
let tx=null,ty=0;const ph=$('#ph');
ph.addEventListener('touchstart',e=>{tx=e.touches[0].clientX;ty=e.touches[0].clientY},{passive:true});
ph.addEventListener('touchend',e=>{if(tx===null)return;const dx=e.changedTouches[0].clientX-tx,dy=e.changedTouches[0].clientY-ty;tx=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.5)pick(idx+(dx<0?1:-1))},{passive:true});
/* size of the story phone */
const layout=()=>{
  const d=desk.matches,vh=stage.clientHeight;
  const ch=206;stage.style.setProperty('--ch',ch+'px');
  const s=!d?Math.min(.822,($('.caps').clientWidth-58)/326):flat?.822:d?clamp((vh-72-48)/570,.7,1.3):clamp(Math.min((vh-ch-14)/570,(innerWidth-28)/326),.7,1.15);
  stage.style.setProperty('--s',s.toFixed(3));$('.fit').style.setProperty('--s',s.toFixed(3));place();
};
const start=()=>{idx=-1;layout();setState(0,RM?1:0)};
start();
let vw=innerWidth,vhh=innerHeight;
// the address bar of a phone changes the height a little: only then keep the current step
on(window,'resize',()=>{if(innerWidth===vw&&Math.abs(innerHeight-vhh)<130){layout();return}vw=innerWidth;vhh=innerHeight;start()});
document.fonts.ready.then(()=>{if(!dead())layout()});
Object.assign(k,{full,place,tx,ty,start});
}
