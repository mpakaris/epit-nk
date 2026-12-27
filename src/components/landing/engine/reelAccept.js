/* eslint-disable */
export default function initReelAccept(k) {
const {T1,T2,T3,fresh,$,$$,movies,home,cards,ofHead,ofTotal}=k;
/* Accept: she logs in with email and code, reads the offer, accepts; he is told */
const pLogo=`<div class="acx-logo">okosszaki<span>.</span></div>`;
const pNote=(at,tap,icon,title,sub)=>`<div class="note" data-in="${at}"${tap?` data-tap="${tap}"`:''}><i>${icon}</i><span>${title}<small>${sub}</small></span></div>`;
const pLogin=(title,sub,label,field,hint,btn,tap)=>`${pLogo}<div class="w acx-card"><b class="acx-t">${title}</b><span class="acx-mut">${sub}</span><span class="l">${label}</span>${field}${hint?`<small class="acx-mut">${hint}</small>`:''}<div class="btn2" data-tap="${tap}">${btn}</div></div>`;
const pRow=(name,sum)=>`<div class="acx-e"><span>${name}</span><b>${sum} Ft</b></div>`;
const pHead=name=>`<div class="acx-s">🏠 ${name}</div>`;
const pPill=(at)=>`<em class="acx-pill" data-swap="${at}|● Accepted">● Sent</em>`;
const pDash=`<div class="acx-bar"><b class="acx-brand">okosszaki<span>.</span></b><em>Log out</em></div><div class="acx-hi">Welcome! · <b>kovacs.anna@gmail.com</b></div>
<div class="sv-view"><div class="sv-list" data-scroll="0:0,2.2:0,3.8:1,4.6:1,5.8:0"><div class="acx-pod"><div class="acx-ph"><i>▤</i><b>Quotes</b><em>1</em></div><div class="acx-pb"><div class="acx-q">
<div class="acx-top"><em class="acx-type">Offer</em>${pPill(9.3)}<b>574 040 Ft</b></div><h4>Kovács bathroom</h4><div class="acx-meta">📅 27/12/2026<span>7 Items</span></div>
<div class="acx-btns"><i data-tap=".8">Details</i><i class="blue">Download PDF</i></div>
<div class="acx-btns acx-act" data-del="9.3"><i class="red">Decline</i><i class="green" data-tap="6.4">Accept</i></div>
<div class="acx-list" data-add="1.1">${pHead(T1)}${pRow('Remove the bathtub','25 000')}${pRow('Fit the shower tray','48 000')}${pRow('Fit the glass screen','60 000')}${pHead(T2)}${pRow('Move the drain','45 000')}${pRow('New supply pipes','36 000')}${pHead(T3)}${pRow('Lay wall tiles','162 000')}${pRow('Lay floor tiles','76 000')}
<div class="acx-tot"><p>Net:<span>452 000 Ft</span></p><p>VAT 27%<span>122 040 Ft</span></p><p class="g">Gross total<span>574 040 Ft</span></p></div></div></div></div></div></div></div>`;
const accCard=fresh.cloneNode(true),doneMark=$('li i',accCard).innerHTML;
[[1,'#0A7F72'],[2,'#6D3FD1']].forEach(([n,c])=>{const li=$$('li',accCard)[n],i=$('i',li);li.classList.remove('off');$('u',li).style.background=c;i.style.background=c;i.innerHTML=doneMark});
movies[3]=[
 [3,1,pNote(.4,2.2,'✉','New offer from your tradesperson','Tap to open the client portal'),'acx'],
 [3.4,1,pLogin('Client Portal','Enter your email address to log in','Email','<div class="f" data-type="kovacs.anna@gmail.com" data-at0=".4" data-dur="1.4"></div>','','Send login code →',2.6),'acx'],
 [4.8,1,pLogin('6-digit login code','Code sent to: kovacs.anna@gmail.com','Code','<div class="f acx-code" data-type="482915" data-at0="2" data-dur="1.2"></div>','The code is valid for 10 minutes.','Log in →',4)+pNote(.6,0,'✉','482915','Your okosszaki login code'),'acx'],
 [11,1,pDash+`<div class="sv-over acx-mid" data-win="6.7,9.1"><div class="sv-sheet"><b>✅ Accept quote</b><span>Are you sure you want to accept this quote?<br><strong>Kovács bathroom</strong><br><strong>574 040 Ft</strong></span><small class="acx-mut">The contractor will be notified of your acceptance.</small><span class="l">Comment (optional)</span><div class="f acx-ta">E.g. I would like to discuss the start date…</div><div class="acx-foot"><i>Cancel</i><i class="yes" data-tap="8.5">Yes, accept</i></div></div></div>`,'acx dash2'],
 [1.2,0,'','turn'],
 [2.8,0,home(pNote(.4,1.9,'🔔','Offer accepted','Mrs Kovács said yes'),accCard.outerHTML+cards[1].outerHTML),'home'],
 [3.6,0,`${ofHead}<div class="bd"><div class="w"><div class="acx-top"><b class="acx-t">Mrs Kovács</b><em class="acx-pill ok">Accepted</em></div><span class="acx-mut">You can now plan the work.</span></div>${ofTotal('574 040')}</div>`,'ofr']];
Object.assign(k,{pLogo,pNote,pRow,accCard,doneMark});
}
