/* eslint-disable */
export default function initMoreTeam(k) {
const {face,rows,top,sheet,list,svCard,T2}=k;
/* 2 · a second szaki on the job */
const gabor=face('#E4EDF3','<path d="M12 60q0-15 18-15t18 15z" fill="#3F5F78"/><path d="M17 23h26v13q0 13-13 13T17 36z" fill="#D9A27A"/><path d="M14 24q2-14 16-14t16 14z" fill="#F2B705"/><circle cx="24" cy="32" r="2" fill="#20252F"/><circle cx="36" cy="32" r="2" fill="#20252F"/><path d="M24 41q6 4 12 0" stroke="#20252F" stroke-width="2" fill="none"/>');
const member=(initial,name,role,add)=>`<div class="wx-row wx-big"${add?` data-add="${add}"`:''}><i>${initial}</i><span>${name}<small>${role}</small></span></div>`;
const crew=(rows,extra='')=>`${top('Collective','Bathroom crew','<small class="wx-sub">Our team space</small>')}<div class="bd"><span class="wx-sec">Members</span>${rows}${extra}</div>`;
const by='<em class="wx-by">Gábor</em>';
const gItem=(at,name,qty)=>`<div class="sv-it" data-add="${at}"><i>🔧</i><span>${name}</span>${by}<b>${qty}</b></div>`;
const tc=[
 [6.4,0,crew(member('👑','You','Owner')+`<div class="wx-row wx-big wx-wait" data-add="4.9"><i>✉</i><span>gabor@example.com<small>Invitation sent</small></span></div>`,'<div class="btn2" data-tap="1.2">+ Invite</div>')+
   sheet(1.6,4.6,`<b>Invite member</b><span class="wx-mut">Bathroom crew</span><span class="l">Invitee’s email</span><div class="f" data-type="gabor@example.com" data-at0="2.1" data-dur="1.1"></div><div class="btn2" data-tap="4.1">Invite</div>`),'tc'],
 [3.4,2,`${top('Invitation','Bathroom crew')}<div class="bd"><div class="w" data-in=".3"><b class="wx-t">You are invited</b><span class="wx-mut">Join the Bathroom crew as a contributor. Your own jobs stay private.</span><div class="btn2" data-tap="2.4">Accept</div></div></div>`,'tc'],
 [8.4,2,`${top('Survey · Bathroom crew','Kovács bathroom')}${list('0:0,3:0,4.4:1',svCard(0,2,T2,gItem(1,'Move the drain','1 pc')+gItem(1.8,'New supply pipes','6 m')+'<div class="sv-new" data-tap=".6">+ Add item</div>')+
   `<div class="sv-card"><div class="sv-h"><i>🧾</i><span>Invoices</span></div><div class="sv-it" data-add="6.4"><i>🧾</i><span>Pipes and fittings</span>${by}<b>38 500</b></div><div class="sv-new" data-tap="5.6">+ New Invoice</div></div>`)}`,'tc'],
 [4,0,crew(member('👑','You','Owner')+member('G','Gábor','Contributor'),`<div class="note" data-in=".8"><i>✓</i><span>Gábor added 2 items and an invoice<small>Kovács bathroom</small></span></div>`),'tc']];
Object.assign(k,{gabor,tc});
}
