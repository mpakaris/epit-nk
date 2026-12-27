/* eslint-disable */
export default function initReelKit(k) {
const {$,step,$$,list,t}=k;
const scr=$('.ph .scr');
const shot=id=>`<svg viewBox="0 0 90 70" preserveAspectRatio="xMidYMid slice"><use href="#${id}"/></svg>`;
const own=(step,title,body)=>`<div class="hd"><div class="top"><i>✕</i><em>Step ${step} of 5</em><i style="background:none"></i></div><small>New</small><b>${title}</b></div><div class="bd">${body}</div>`;
const cli=(body,n)=>`<div class="hd"><div class="top"><small class="brand">okosszaki.</small><small>Pre-check</small></div><b>Bathroom renovation</b>${n?`<small style="margin-top:6px">${n}</small>`:''}</div><div class="bd">${body}</div>`;
const dash=$('.dash'),dh=$('.dh',dash).outerHTML,pods=$$('.pd',dash),head=$('.ps',pods[0]).outerHTML,cards=$$('.pc',pods[0]);
const fresh=cards[0].cloneNode(true);$$('li',fresh).forEach((l,i)=>{const dot=$('i',l);if(i===0){dot.innerHTML='<svg><use href="#tick"/></svg>';return}l.classList.add('off');$('u',l).style.background='#DEDBD2';dot.style.background='#ECEAE4';dot.innerHTML=''});
const home=(extra,list)=>`${dh}<div class="pd">${head}${list}</div>${pods[1].outerHTML}${extra}`;
const start=fresh.cloneNode(true),plus=$('li i',start);plus.innerHTML='<svg><use href="#plus"/></svg>';plus.dataset.tap='1.6';
// the talking szaki of the hero, here describing the job
const talker=$('.hs .vA').cloneNode(true);$$('[id]',talker).forEach(x=>x.removeAttribute('id'));
$('header',talker).innerHTML='<small>Pre-Check</small><strong>Describe the job</strong>';
$('.said',talker).innerHTML=t('New bathroom, about 8 m². Old tiles off, new tiles on, shower instead of the bath.').split(' ').map(w=>`<span>${w}</span>`).join(' ');
$('.man ellipse',talker).classList.add('mouth');
Object.assign(k,{scr,shot,own,cli,pods,cards,fresh,home,start,plus,talker});
}
