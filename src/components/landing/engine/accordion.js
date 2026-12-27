/* eslint-disable */
export default function initAccordion(k) {
const {root,$$,sync,$,top,desk,t0,requestAnimationFrame,on}=k;
/* one open at a time, like the pods in the app */
const acc=(root,item,btn,active=()=>true)=>{
  const all=$$(item,root);
  const sync=()=>all.forEach(x=>$(btn,x).setAttribute('aria-expanded',!active()||x.classList.contains('open')));
  all.forEach(x=>$(btn,x).onclick=()=>{
    if(!active())return;
    const top=$(btn,x).getBoundingClientRect().top,was=x.classList.contains('open');
    all.forEach(y=>y.classList.toggle('open',y===x&&!(was&&!desk.matches)));
    sync();
    // a pod closing above must not push the tapped one off the screen
    if(!desk.matches){const t0=performance.now();const keep=()=>{const d=$(btn,x).getBoundingClientRect().top-top;if(Math.abs(d)>.5)scrollBy(0,d);if(performance.now()-t0<560)requestAnimationFrame(keep)};keep()}
  });
  sync();on(desk,'change',sync);
};
acc($('#wx'),'.wx-it','.wx-hd');
acc($('#qpods'),'.wx-it','.wx-hd');
acc($('#plans'),'.pl','.ph1',()=>!desk.matches);
}
