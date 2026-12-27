/* eslint-disable */
export default function initHeader(k) {
const {$,clamp,on}=k;
/* header on desktop: the cloth turns white while the hero scrolls away.
   At 22% white, white and black text are equally readable (about 4.5:1), so the colour changes there. */
const tb=$('#topbar'),heroEl=$('#top');
const head=()=>{const h=clamp(scrollY/(heroEl.offsetHeight-tb.offsetHeight));tb.style.setProperty('--h',h.toFixed(3));tb.style.setProperty('--hc',h<.22?'#fff':'#000');tb.classList.toggle('afloat',scrollY>8)};
on(window,'scroll',head,{passive:true});on(window,'resize',head);head();
}
