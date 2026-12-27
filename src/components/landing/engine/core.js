/* eslint-disable */
export default function initCore(k) {
const {root,t}=k;
const $=(s,r=root)=>r.querySelector(s),$$=(s,r=root)=>[...r.querySelectorAll(s)];
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const desk=matchMedia('(min-width:768px)');
// no pinned scenes with reduced motion, or on a phone held sideways
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const ft=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g,'\u00a0')+'\u00a0Ft';
const put=(e,s)=>{if(e.textContent!==s)e.textContent=s};
// end of an animation: hold the last screen, turn the phone to its logo, turn back and start again
const HOLD_END=.5,SPIN=2.5; // half a second over, 1.5 on the logo and play button, half a second back
const spin=(el,p)=>{const e=x=>x<.5?2*x*x:1-2*(1-x)*(1-x),a=p>0&&p<1?180*(p<.2?e(p*5):p>.8?e((1-p)*5):1):0;
 // the side of the phone: thin layers behind the front, like on the story phone
 if(a&&!el.querySelector(':scope>.slab'))for(let z=16;z>0;z--){const d=document.createElement('i');d.className='slab';d.style.transform=`translateZ(${-z}px)`;el.prepend(d)}
 if(a&&!el.querySelector(':scope>.flip-back'))el.insertAdjacentHTML('beforeend','<i class="flip-back" aria-hidden="true"><span>okosszaki<b>.</b>hu</span><span class="again"><em></em><u></u></span></i>');
 el.style.transform=a?`perspective(1100px) rotateY(${a}deg)`:'';el.classList.toggle('spinning',!!a);el.classList.toggle('spin-back',a>90)};
// someone talking: the words appear, the voice bars, mouth and microphone move
const speak=(e,t)=>{const talk=t>.3&&t<3.4;
  $$('.said span',e).forEach((w,i)=>w.classList.toggle('on',t>=.4+i*.17));
  $$('.bars i',e).forEach((b,i)=>b.style.transform=`scaleY(${(.1+(talk?.85*Math.abs(Math.sin(t*7.3+i*1.9)*Math.sin(t*2.7+i*.55)):0)).toFixed(3)})`);
  $('.mouth',e).style.transform=`scaleY(${(talk?.35+.75*Math.abs(Math.sin(t*9)*Math.sin(t*3.1+1)):.25).toFixed(3)})`;
  $('.rec',e).style.setProperty('--k',talk?(.6+.4*Math.sin(t*6)).toFixed(3):0)};
const flat=true; // no pinned scenes: the story moves by tapping
root.classList.toggle('rm',RM);root.classList.add('flat');
Object.assign(k,{$,$$,RM,desk,clamp,ft,put,HOLD_END,SPIN,spin,speak,flat});
}
