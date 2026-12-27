/* eslint-disable */
export default function initJuggle(k) {
const {$,$$,tm,raf,t0,t,tx,ty,requestAnimationFrame,stop,cancelAnimationFrame,list,setTimeout,RM,IntersectionObserver,clearTimeout}=k;
/* the jobs are juggled and fall; he takes out the phone and they are all on the dashboard */
{const el=$('#allin'),balls=$$('.chip',el);let tm=[],raf=0,t0=0;
const R=106,CX=153,CY=166,FLOOR=374,DROP=3.8,
  REST=[[4,374],[50,374],[26,340],[70,342],[302,374],[256,374],[280,340],[236,342]]; // where each one ends up, clear of him
const juggle=now=>{const t=(now-t0)/1000,held=Math.min(t,DROP);
  balls.forEach((b,i)=>{const a=(i/balls.length+held*.17)*Math.PI*2;
    let x=CX+R*Math.sin(a),y=CY-R*Math.cos(a),r=Math.sin(a)*14;
    const f=t-DROP-i*.05; // each one lets go a moment after the other, then bounces once
    if(f>0){const y0=y,T=Math.sqrt(2*(FLOOR-y0)/900),g=f-T,[tx,ty]=REST[i],m=Math.min(f/.8,1);
      y=g<0?y0+450*f*f:FLOOR-Math.max(0,150*g-450*g*g);x+=(tx-x)*m;y+=(ty-FLOOR)*m*m;r+=(i%2?50:-50)*Math.min(f,T)}
    b.style.transform=`translate(${x}px,${y}px) rotate(${r}deg)`});
  raf=requestAnimationFrame(juggle)};
const stop=()=>{cancelAnimationFrame(raf);raf=0};
const set=c=>{el.classList.remove('tidy','angry','phone','pile');
  const list=c?c.split(' '):[];el.classList.add(...list);
  if(list.includes('tidy'))stop();
  else if(!c){stop();t0=performance.now();juggle(t0)}};
const loop=()=>{set();tm=[[3000,'pile'],[4300,'pile angry'],[5700,'pile phone angry'],[6900,'tidy']].map(([t,c])=>setTimeout(set,t,c));tm.push(setTimeout(loop,12500))};
if(RM)set('tidy');
else{new IntersectionObserver(([e])=>{
  if(e.intersectionRatio>=.5&&!tm.length)loop();else if(!e.isIntersecting){tm.forEach(clearTimeout);tm=[];stop()}
},{threshold:[0,.5]}).observe($('.arena',el));
}}
}
