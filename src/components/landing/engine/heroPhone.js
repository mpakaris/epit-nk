/* eslint-disable */
export default function initHeroPhone(k) {
const {$,t,$$,on,put,clamp,ft,RM,requestAnimationFrame,IntersectionObserver}=k;
/* ── hero phone: dashboard, talk to the AI, first draft, add a template, send, and the client gets it ──
   Everything is a function of the time t, so pausing and looping are free. */
const hs=$('#hs'),fg=$('#hfg'),env=$('#henv'),O=5.45,BACK=11.9,END=12.45,LEN=O+12.5; // O: length of the opening
$('#htx').innerHTML=t('Old bathroom, 25 square metres of tiles off, new ones on, and move the drain.').split(' ').map(w=>`<span>${w}</span>`).join(' ');
$('#hbars').innerHTML='<i></i>'.repeat(12);
const words=$$('#htx span'),bars=$$('#hbars i'),hli=$$('#hli li'),mouth=$('#hmouth'),blk=$('#hblk'),mic=$('#hmic');
// [time of the tap, what is tapped]
const taps=[[-.25,$('#hgo')],[.8,$('#hnew')],[4.1,mic],[6.7,blk],[7.9,$('#hsend')]];
const spot=e=>{let x=e.offsetWidth/2,y=e.offsetHeight/2;while(e&&e!==hs){x+=e.offsetLeft;y+=e.offsetTop;e=e.offsetParent}return[x,y]};
const rows=[[5.2,111125],[5.4,301625],[5.6,57150],[6.85,54864]]; // [appears at, amount with 27% VAT]
const LAND=10.8,URL='www.okosszaki.hu',url=$('#hurl'),caret=$('.url u'),keys=$$('.kb [data-k]');
const hrip=document.createElement('div');hrip.className='rip';fg.before(hrip);
const hero=T=>{
  const t=T-O;
  const on=(c,v)=>hs.classList.toggle(c,v);
  // opening: a late night at the laptop, an angry client, an idea, then the address is typed into the browser
  on('n',T<1.4||T>=2.5&&T<4.3||t>=BACK);on('i',T>=2.95&&T<5.5);on('w',T<4.3||t>=END);
  on('b',T>=3.85&&T<5.9);on('e',T>=5.3&&T<5.9);on('m',T<O);
  put($('#htm'),T<1.4||T>=2.5&&T<5.3||t>=BACK+.2?'23:40':'14:10');
  $('#hman').style.transform=`translateY(${(T>=2.95&&T<5.5?-9*Math.abs(Math.sin((T-2.95)*7))*Math.exp(-(T-2.95)*3.2):2.5+2.5*Math.sin(T*2.6)).toFixed(2)}px)`;
  $('#hsweat').style.transform=`translateY(${((T*14)%16).toFixed(1)}px)`;
  $('#hgrr').style.transform=T<O?`translate(${(2.5*Math.sin(T*17)).toFixed(1)}px,${(2*Math.sin(T*23)).toFixed(1)}px)`:'none';
  const n=Math.ceil(clamp((T-4.15)/.9)*URL.length),key=T>4.15&&T<5.05?URL[n-1]:'';
  put(url,URL.slice(0,n));keys.forEach(e=>e.classList.toggle('on',e.dataset.k===key));
  caret.style.opacity=T<5.1||T%.6<.3?1:0;
  // the story
  on('a',t>=1&&t<END);on('q',t>=5&&t<END);on('x',t>=5.6||t<.5);
  on('g',t>=4.2&&t<5.6);on('k',t>=5.8&&t<END);on('sent',t>=8.02&&t<END);
  on('f',t>=8.5&&t<END);on('c',t>=9.25&&t<END);on('y',t>=9.8||t<.5);on('l',t>=LAND&&t<END);
  // talking
  const talk=t>1.4&&t<3.95,work=t>=4.2&&t<5.6;
  words.forEach((w,i)=>w.classList.toggle('on',t>=1.5+i*.16&&t<END));
  bars.forEach((b,i)=>b.style.transform=`scaleY(${(.1+(talk?.85*Math.abs(Math.sin(t*7.3+i*1.9)*Math.sin(t*2.7+i*.55)):0)).toFixed(3)})`);
  mouth.style.transform=`scaleY(${(talk?.35+.75*Math.abs(Math.sin(t*9)*Math.sin(t*3.1+1)):.25).toFixed(3)})`;
  mic.style.setProperty('--k',talk||work?(.6+.4*Math.sin(t*6)).toFixed(3):0);
  // the quote fills up
  blk.classList.toggle('in',t>=6.82&&t<END);
  let sum=0;
  hli.forEach((l,i)=>{const [at,ft]=rows[i];l.classList.toggle('on',t>=at&&t<END);sum+=ft*clamp((t-at)/.5)});
  put($('#htot'),ft(t<END?sum:0));
  // the envelope leaves the phone, then comes in through the bathroom window into the client's hands
  const pop=clamp((t-8.55)/.3),out=t<9.55,u=out?clamp((t-8.8)/.52):clamp((t-9.7)/(LAND-9.7)),s=out?u*u:u*u*(3-2*u),r=1-s;
  const at=(p,q,w,z)=>r*r*r*p+3*r*r*s*q+3*r*s*s*w+s*s*s*z;
  const [ex,ey,rot,sc]=out?[at(175,205,120,14),at(215,130,60,52),-22*s,(.4+.6*pop*(2-pop))*(1-.7*s)]
    :[at(92,104,112,208),at(84,60,250,320),20*Math.sin(s*Math.PI*1.5)*r,.13+.72*s];
  env.style.opacity=out?clamp((t-8.55)/.12)*(1-clamp((t-9.2)/.12)):t<LAND?clamp((t-9.7)/.1):0;
  env.style.transform=`translate(${ex.toFixed(1)}px,${ey.toFixed(1)}px) rotate(${rot.toFixed(1)}deg) scale(${sc.toFixed(3)})`;
  // finger
  let o=0;hrip.style.opacity=0;
  for(const a of taps){
    const [at,el]=a,d=t-at;el.classList.toggle('tap',d>=0&&d<.12);
    if(d>=0&&d<.45){const [x,y]=a[2]||spot(el),r=d/.45;hrip.style.opacity=1-r;hrip.style.transform=`translate(${x}px,${y}px) scale(${1+r*1.7})`}
    if(d>-.75&&d<.4){
      if(d<0||!a[2])a[2]=spot(el);
      const [x,y]=a[2],k=clamp((d+.75)/.6),e=1-Math.pow(1-k,3);
      o=d<0?clamp((d+.75)/.2):1-clamp((d-.12)/.25);
      fg.style.transform=`translate(${x+(1-e)*46}px,${y+(1-e)*70}px) scale(${d>-.06&&d<.14?.76:1})`;
    }
  }
  fg.style.opacity=o;
};
let ht=0,playing=!RM,seen=true,prevT=0,again=false;
const CUT=O+BACK,DARK=2.2,dark=document.createElement('div'); // the story ends here, then the screen goes dark
dark.className='hero-dark';dark.innerHTML='okosszaki<b>.</b>hu<span class="again"><em></em><u></u></span>';hs.appendChild(dark);
const tick=now=>{
  const dt=Math.min(.05,(now-prevT)/1000);prevT=now;
  if(!playing||!seen||document.hidden)return void(run=false);
  ht+=dt;if(ht>=CUT+DARK){ht=0;again=true}
  hero(Math.min(ht,CUT-.01));
  dark.classList.toggle('show',ht>CUT||again&&ht<.3);
  dark.style.opacity=ht>CUT?clamp((ht-CUT)/.25):again?1-clamp(ht/.3):0;
  requestAnimationFrame(tick);
};
let run=false;
const play=()=>{if(playing&&seen&&!run){run=true;prevT=performance.now();requestAnimationFrame(tick)}};
const toggle=()=>{if(RM)return;playing=!playing;play()};
$('#hp').onclick=toggle;$('#hp').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle()}};
if(RM){$('#hp').setAttribute('role','img');$('#hp').removeAttribute('tabindex')}
on(document,'visibilitychange',play);
new IntersectionObserver(e=>{seen=e[0].isIntersecting;play()}).observe($('#hp'));
const hats=new IntersectionObserver(es=>es.forEach(e=>e.target.classList.toggle('live',e.isIntersecting)),{threshold:.5});
$$('.hats>li,.wear').forEach(x=>hats.observe(x));
hero(RM?O+8.3:0);
Object.assign(k,{spot,rows,seen,tick,play});
}
