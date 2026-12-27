/* eslint-disable */
export default function initPlumb(k) {
const {box,$,$$,MutationObserver,ResizeObserver}=k;
/* plumb line */
{const box=$('.caps'),pl=$('.plumb'),cs=$$('.cap');let last=-1;
const hang=()=>{const i=Math.max(0,cs.findIndex(c=>c.classList.contains('cur')));
  // the tip of the bob ends where the text of the open step ends
  const c=cs[i],p=$('.x>*',c);
  $('#stage').style.setProperty('--on',getComputedStyle(c).getPropertyValue('--col'));
  pl.style.setProperty('--y',c.offsetTop+p.offsetTop+p.offsetHeight-38+'px');
  if(i!==last){last=i;pl.classList.remove('swing');void pl.offsetWidth;pl.classList.add('swing')}};
const mo=new MutationObserver(hang),ro=new ResizeObserver(hang);
cs.forEach(c=>{mo.observe(c,{attributes:true,attributeFilter:['class']});ro.observe(c)});ro.observe(box);hang()}
}
