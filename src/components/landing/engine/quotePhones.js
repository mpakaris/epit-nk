/* eslint-disable */
export default function initQuotePhones(k) {
const {root,$,$$,scr,tm,later,setTimeout,put,full,turn,clamp,SPIN,spin,requestAnimationFrame,HOLD_END,stop,clearTimeout,cancelAnimationFrame,t,RM,pods,seen,cur,play,IntersectionObserver,MutationObserver,wx,items,box,place,desk,home,on}=k;
/* four ways to write a quote: each phone plays its screens while the section is in view */
{const root=$('#offers'),phones=$$('.qp',root);
const reset=p=>{$$('.qs',p).forEach(s=>s.classList.remove('on'));$$('.picked,.tapping',p).forEach(e=>e.classList.remove('picked','tapping'))};
const players=phones.map(p=>{
  const scr=$$('.qs',p);let tm=[],whirl=0;const later=(f,s)=>tm.push(setTimeout(f,s*1000));
  const show=i=>{
    if(i===0)reset(p);
    scr.forEach((s,k)=>s.classList.toggle('on',k===i));
    const s=scr[i],dur=+s.dataset.dur,type=$('[data-type]',s),tap=$('[data-tap]',s);
    const sum=$('[data-from]',s);
    if(sum){const to=+(sum.dataset.to||=sum.textContent.replace(/\D/g,'')),from=+sum.dataset.from,put=v=>sum.textContent=String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g,' ')+' Ft';
      put(from);for(let c=1;c<=20;c++)later(()=>put(from+(to-from)*c/20),.25+c*.04)}
    if(type){const full=type.dataset.type;type.textContent='';
      for(let c=1;c<=full.length;c++)later(()=>type.textContent=full.slice(0,c),.3+c*(dur-1.2)/full.length)}
    if(tap){later(()=>{tap.classList.add('tapping');if('sel' in tap.dataset)tap.classList.add('picked')},dur-.45);later(()=>tap.classList.remove('tapping'),dur-.2)}
    $$('.qdot,.qrip',p).forEach(e=>e.remove());
    if(tap){const dot=document.createElement('div'),rip=document.createElement('div');dot.className='fg qdot';rip.className='rip qrip';
      let to;
      later(()=>{const a=s.getBoundingClientRect(),b=tap.getBoundingClientRect(),k=a.width/s.offsetWidth||1;to=[(b.left+b.width/2-a.left)/k,(b.top+b.height/2-a.top)/k];
        dot.style.transform=`translate(${to[0]+46}px,${to[1]+70}px)`;s.append(rip,dot);dot.getBoundingClientRect();
        dot.style.opacity=1;dot.style.transform=`translate(${to[0]}px,${to[1]}px)`},Math.max(0,dur-1.15));
      later(()=>{dot.style.transform=`translate(${to[0]}px,${to[1]}px) scale(.76)`;rip.style.translate=`${to[0]}px ${to[1]}px`;rip.classList.add('go')},dur-.45);
      later(()=>dot.style.opacity=0,dur-.2)}
    if(i<scr.length-1)later(()=>show(i+1),dur);
    else later(()=>{const from=performance.now();let restarted=false;
      const turn=now=>{const q=clamp((now-from)/1000/SPIN);spin(p,q);
        if(q>=.8&&!restarted){restarted=true;show(0)}
        if(q<1)whirl=requestAnimationFrame(turn)};
      whirl=requestAnimationFrame(turn)},dur+HOLD_END);
  };
  const stop=()=>{tm.forEach(clearTimeout);tm=[];cancelAnimationFrame(whirl);spin(p,0);$$('.qdot,.qrip',p).forEach(e=>e.remove())};
  return {start:()=>{if(!tm.length)show(0)},stop,still:()=>{stop();scr.forEach((s,k)=>s.classList.toggle('on',k===scr.length-1))},
    at:i=>{stop();show(i);stop();const t=$('[data-type]',scr[i]);if(t)t.textContent=t.dataset.type}};
});
if(RM)players.forEach(p=>p.still());
else{const pods=$$('#qpods .wx-it');let seen=false,cur=-1;
  const play=()=>{const i=seen?pods.findIndex(x=>x.classList.contains('open')):-1;
    if(i===cur)return;cur=i;players.forEach(p=>p.stop());if(i>=0)players[i].start()};
  phones.forEach((p,i)=>players[i].at(0));
  const io=new IntersectionObserver(([e])=>{seen=e.isIntersecting;play()},{threshold:.15});io.observe(root);
  pods.forEach(x=>new MutationObserver(play).observe(x,{attributes:true,attributeFilter:['class']}));}}
{const wx=$('#qpods'),items=$$('.wx-it',wx),box=$('.wx-fit',wx),phones=$$('.qp',box);
const place=()=>{const d=desk.matches,open=items.findIndex(x=>x.classList.contains('open'));
 phones.forEach((p,i)=>{const home=d?box:$('.wx-slot',items[i]);if(p.parentNode!==home)home.appendChild(p);p.hidden=d&&i!==open});
 box.hidden=!d;if(open>=0)wx.dataset.openat=open};
items.forEach(x=>new MutationObserver(place).observe(x,{attributes:true,attributeFilter:['class']}));
on(desk,'change',place);place()}
}
