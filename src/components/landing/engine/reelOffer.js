/* eslint-disable */
export default function initReelOffer(k) {
const {rows,T1,T2,T3,svSheet,movies,svPage,done,done2,svCard,svItem}=k;
/* Offer: made from the survey, two prices changed, sent */
const swap=(at,from,to)=>`<span data-swap="${at}|${to}">${from}</span>`;
const ofRow=(name,calc,sum,cls='')=>`<div class="of-it ${cls}"><span>${name}<small>${calc}</small></span><b>${sum}</b></div>`;
const ofCard=(n,name,rows)=>`<div class="sv-card"><div class="sv-h"><i>${n}</i><span>${name}</span></div>${rows}</div>`;
const ofHead=`<div class="hd"><div class="top"><i>‹</i><i>⋯</i></div><small>Offer</small><b>Kovács bathroom</b></div>`;
const ofCards=ofCard(1,T1,ofRow('Remove the bathtub','1 pc × 25 000 Ft','25 000')+`<div class="of-it" data-tap="1.6"><span>Fit the shower tray<small>1 pc × ${swap(3.5,'45 000','48 000')} Ft</small></span><b>${swap(3.5,'45 000','48 000')}</b></div>`+ofRow('Fit the glass screen','1 pc × 60 000 Ft','60 000'))
 +ofCard(2,T2,ofRow('Move the drain','1 pc × 45 000 Ft','45 000')+ofRow('New supply pipes','6 m × 6 000 Ft','36 000'))
 +ofCard(3,T3,`<div class="of-it" data-tap="5.4"><span>Lay wall tiles<small>18 m² × ${swap(7.3,'9 500','9 000')} Ft</small></span><b>${swap(7.3,'171 000','162 000')}</b></div>`+ofRow('Lay floor tiles','8 m² × 9 500 Ft','76 000'));
const ofTotal=v=>`<div class="of-total"><span>Gross total<small>27% VAT included</small></span><b>${v} Ft</b></div>`;
const ofPrice=(a,b,name,from,to)=>svSheet(a,b,`<b>${name}</b><span class="l">Unit price (Ft)</span><div class="f" data-type="${to}" data-at0="${a+.5}" data-dur=".7">${from}</div><div class="btn2" data-tap="${b-.4}">Save</div>`);
movies[2]=[
 [2.8,0,svPage('0:.5,1.4:1',done+done2+svCard(0,3,T3,svItem(0,'Lay wall tiles','18 m²')+svItem(0,'Lay floor tiles','8 m²'))).replace(/<div class="sv-new"[^>]*>\+ New section<\/div>/,'<div class="of-make" data-tap="2.1">Create offer</div>'),'sur'],
 [9.6,0,`${ofHead}<div class="sv-view"><div class="sv-list" data-scroll="0:0,4.4:0,5.2:1,8:1,8.8:0">${ofCards}</div></div>${ofTotal('<span data-swap="3.5|585 470~7.3|574 040">581 660</span>')}<div class="btn2 of-send" data-tap="9.2">Send offer</div>${ofPrice(1.8,3.5,'Fit the shower tray','45 000','48 000')}${ofPrice(5.6,7.3,'Lay wall tiles','9 500','9 000')}`,'ofr'],
 [3.8,0,`${ofHead}<div class="bd">${ofTotal('574 040')}<div class="note" data-in="2"><i>✓</i><span>Offer sent<small>Mrs Kovács can accept it on her phone</small></span></div><div class="w"><span class="l">Send by email</span><div class="f" data-type="kovacs.anna@gmail.com" data-at0=".3" data-dur=".8"></div><div class="btn2" data-tap="1.6">Send</div></div></div>`,'ofr']];
Object.assign(k,{ofHead,ofTotal});
}
