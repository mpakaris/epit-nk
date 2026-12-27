/* eslint-disable */
export default function initDictatedQuote(k) {
const {localize,$$,$,raf,t0,tick,speak,requestAnimationFrame,sync,RM,cancelAnimationFrame,MutationObserver}=k;
/* the dictated quote: the same talking tradesperson as in the hero */
{const s=$$('.qs',$$('#qpods .qp')[1])[1],typed=$('[data-type]',s);
 const man=$('.hs .vA').cloneNode(true);$$('[id]',man).forEach(x=>x.removeAttribute('id'));
 $('header',man).innerHTML='<small>Dictation</small><strong>Tell me about the work</strong>';
 $('.said',man).innerHTML=typed.dataset.type.split(' ').map(w=>`<span>${w}</span>`).join(' ');
 $('.man ellipse',man).classList.add('mouth');
 s.innerHTML=`<div class="pf"><div class="s say on">${man.innerHTML}<div class="btn2" data-tap>Continue to details</div></div></div>`;
 localize(s);s.classList.add('say-q');s.dataset.dur=4.8;
 let raf=0,t0=0;const tick=now=>{speak(s,(now-t0)/1000);raf=requestAnimationFrame(tick)};
 const sync=()=>{if(s.classList.contains('on')&&!RM){if(!raf){t0=performance.now();raf=requestAnimationFrame(tick)}}
  else{cancelAnimationFrame(raf);raf=0;if(RM)speak(s,9)}};
 new MutationObserver(sync).observe(s,{attributes:true,attributeFilter:['class']});sync()}
}
