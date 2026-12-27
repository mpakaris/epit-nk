/* eslint-disable */
export default function initReelSurvey(k) {
const {shot,fresh,$$,$,cards,plus,talker,t,movies,home}=k;
/* Survey: a blank survey from the card, then three sections filled three ways */
const svItem=(at,name,qty)=>`<div class="sv-it" data-add="${at}"><i>🔧</i><span>${name}</span><b>${qty}</b></div>`;
const svShots=(at,a,b)=>`<div class="sv-ph" data-add="${at}">${shot(a)}${shot(b)}</div>`;
const svCard=(at,n,name,body)=>`<div class="sv-card" data-add="${at}"><div class="sv-h"><i>${n}</i><span>${name}</span><em>⋯</em></div>${body}</div>`;
const svHead=`<div class="hd"><div class="top"><i>‹</i><i>⋯</i></div><small>Survey</small><b>Kovács bathroom</b><small style="margin-top:6px">Mrs Kovács · Active</small></div>`;
const svSheet=(a,b,body)=>`<div class="sv-over" data-win="${a},${b}"><div class="sv-sheet">${body}</div></div>`;
const surCard=fresh.cloneNode(true),sp=$$('li',surCard)[1],sd=$('i',sp);sp.classList.remove('off');$('u',sp).style.background='#0A7F72';sd.style.background='#0A7F72';sd.innerHTML='<svg><use href="#plus"/></svg>';sd.dataset.tap='1.8';
const svName=(a,b,name)=>svSheet(a,b,`<b>New section</b><span class="l">Section name</span><div class="f" data-type="${name}" data-at0="${a+.3}" data-dur="1"></div><div class="btn2" data-tap="${b-.4}">Add section</div>`);
const svPage=(scroll,cards,sheets='',plus='')=>`${svHead}<div class="sv-view"><div class="sv-list" data-scroll="${scroll}">${cards}<div class="sv-new" ${plus}>+ New section</div></div></div>${sheets}`;
const T1='Exchange tub to shower',T2='Plumbing',T3='Tiling';
// the three sections as they stand once they are filled
const one=svItem(0,'Remove the bathtub','1 pc')+svItem(0,'Fit the shower tray','1 pc')+svItem(0,'Fit the glass screen','1 pc');
const two=svItem(0,'Move the drain','1 pc')+svItem(0,'New supply pipes','6 m')+svShots(0,'pipe','pipe');
const done=svCard(0,1,T1,one),done2=svCard(0,2,T2,two);
const talk2=talker.cloneNode(true);
$('header',talk2).innerHTML=`<small>${T1}</small><strong>Describe work</strong>`;
$('.said',talk2).innerHTML=t('Take the bathtub out and put in a shower with a glass screen.').split(' ').map(w=>`<span>${w}</span>`).join(' ');
movies[1]=[
 [2.2,0,home('',surCard.outerHTML+cards[1].outerHTML),'home'],
 [2.6,0,`<div class="hd"><div class="top"><i>✕</i><em>Step 2 of 3</em><i style="background:none"></i></div><small>New survey</small><b>How do we start?</b></div><div class="bd"><div class="w" data-tap="1.8"><span class="l">Blank survey</span>Start from scratch</div><div class="w"><span class="l">Duplicate</span>Copy from an existing survey</div><div class="w"><span class="l">With AI</span>Dictate voice notes, the AI does the work</div></div>`,'sur'],
 // section 1: dictated to the AI
 [3.6,0,svPage('0:0','',svName(1,3.2,T1),'data-tap=".8"'),'sur'],
 [1.6,0,svPage('0:0',svCard(0,1,T1,'<div class="sv-btn" data-tap=".8">🎤 Describe work</div>')),'sur'],
 [4.8,0,talk2.innerHTML+'<div class="btn2" data-tap="4.2">Generate work items</div>','hs say sur'],
 [1.4,0,`<div class="mid"><div class="sv-spin"></div><b style="font:700 19px var(--disp)">The AI is writing your work items</b></div>`,'sur'],
 // section 2: from a template, one row deleted, two photos
 [6.6,0,svPage('0:0',svCard(.3,1,T1,svItem(.3,'Remove the bathtub','1 pc')+svItem(.7,'Fit the shower tray','1 pc')+svItem(1.1,'Fit the glass screen','1 pc')),svName(3.4,6,T2),'data-tap="3"'),'sur'],
 [11.6,0,svPage('0:0,5:0,6:1',done+svCard(0,2,T2,svItem(5.3,'Move the drain','1 pc')+svItem(5.6,'New supply pipes','6 m')+svItem(5.9,'New shower tap','1 pc').replace('class="sv-it"','class="sv-it" data-del="7.6"')+'<div class="sv-btn" data-tap=".5">▤ Use template</div><div class="sv-btn" data-tap="9">📷 Photo / video</div>'+svShots(9.6,'pipe','pipe')),
   svSheet(1,3.2,`<b>Choose template</b><div class="sv-tabs"><i>Platform</i><i>Mine</i></div><div class="f">Search…</div><div class="sv-tpl" data-tap="1.9">Shower plumbing<small>3 items</small></div><div class="sv-tpl">Bathroom electrics<small>5 items</small></div><div class="sv-tpl">Waterproofing<small>2 items</small></div>`)+
   svSheet(3.2,5.2,`<b>Shower plumbing</b><div class="sv-row">Move the drain<small>1 pc</small></div><div class="sv-row">New supply pipes<small>6 m</small></div><div class="sv-row">New shower tap<small>1 pc</small></div><div class="btn2" data-tap="4.7">Apply</div>`)),'sur'],
 // section 3: items added by hand
 [3.6,0,svPage('0:1',done+done2,svName(1,3.2,T3),'data-tap=".8"'),'sur'],
 [8.4,0,svPage('0:1',done+done2+svCard(0,3,T3,svItem(4,'Lay wall tiles','18 m²')+svItem(7.6,'Lay floor tiles','8 m²')+'<div class="sv-btn" data-tap=".4">+ Add item</div>'),
   svSheet(.7,3.8,`<b>New item · ${T3}</b><span class="l">Description</span><div class="f" data-type="Lay wall tiles" data-at0="1.1" data-dur=".9"></div><span class="l">Quantity</span><div class="f" data-type="18 m²" data-at0="2.3" data-dur=".5"></div><div class="btn2" data-tap="3.3">Save</div>`)+
   svSheet(4.8,7.4,`<b>New item · ${T3}</b><span class="l">Description</span><div class="f" data-type="Lay floor tiles" data-at0="5.1" data-dur=".9"></div><span class="l">Quantity</span><div class="f" data-type="8 m²" data-at0="6.2" data-dur=".4"></div><div class="btn2" data-tap="6.9">Save</div>`)),'sur'],
 // up to the top and down again
 [4,0,svPage('0:1,.4:1,1.8:0,2.3:0,3.7:1',done+done2+svCard(0,3,T3,svItem(0,'Lay wall tiles','18 m²')+svItem(0,'Lay floor tiles','8 m²'))),'sur']];
Object.assign(k,{svItem,svCard,svSheet,svPage,T1,T2,T3,done,done2});
}
