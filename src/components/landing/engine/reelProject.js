/* eslint-disable */
export default function initReelProject(k) {
const {box,shot,T1,T2,T3,accCard,$$,$,movies,home,cards,svSheet,pNote}=k;
/* Project: made from the card; an invoice, a labour cost, a diary entry; she reads it */
const pjHead=`<div class="hd"><div class="top"><i>‹</i><i>⋯</i></div><small>Project</small><b>Kovács bathroom</b><small style="margin-top:6px">Mrs Kovács · Active</small></div>`;
const pjPod=(title,body)=>`<div class="pj-pod"><b class="pj-t">${title}</b>${body}</div>`;
const pjCost=(at,icon,name,sub,sum)=>`<div class="pj-row" data-add="${at}"><i>${icon}</i><span>${name}<small>${sub}</small></span><b>${sum} Ft</b></div>`;
const pjRoom=(cls,box)=>`<svg class="${cls}" viewBox="${box}" preserveAspectRatio="xMidYMid slice"><rect width="720" height="240" fill="#DCE6EA"/><g stroke="#B9C7CE" stroke-width="2"><path d="M40 0V190"/><path d="M80 0V190"/><path d="M120 0V190"/><path d="M160 0V190"/><path d="M200 0V190"/><path d="M240 0V190"/><path d="M280 0V190"/><path d="M320 0V190"/><path d="M360 0V190"/><path d="M400 0V190"/><path d="M440 0V190"/><path d="M480 0V190"/><path d="M520 0V190"/><path d="M560 0V190"/><path d="M600 0V190"/><path d="M640 0V190"/><path d="M680 0V190"/><path d="M0 38H720"/><path d="M0 76H720"/><path d="M0 114H720"/><path d="M0 152H720"/></g><rect y="190" width="720" height="50" fill="#8C8579"/><rect x="30" y="182" width="190" height="16" rx="5" fill="#fff"/><path d="M70 40V150M70 40h34" stroke="#6E747C" stroke-width="6" fill="none"/><path d="M92 40h28l-5 12h-18z" fill="#6E747C"/><rect x="150" y="28" width="66" height="154" fill="#BFE3F2" opacity=".55" stroke="#6E747C" stroke-width="3"/><rect x="316" y="30" width="96" height="88" rx="44" fill="#F4FAFC" stroke="#263248" stroke-width="5"/><path d="M340 60l24-20M344 82l40-34" stroke="#fff" stroke-width="5"/><path d="M304 140h120l-14 26h-92z" fill="#fff"/><path d="M364 140v-16h16" stroke="#6E747C" stroke-width="6" fill="none"/><rect x="316" y="166" width="96" height="32" fill="#7A5B43"/><path d="M468 74h58" stroke="#6E747C" stroke-width="5"/><rect x="478" y="76" width="36" height="62" rx="4" fill="#0891B2"/><rect x="588" y="96" width="70" height="46" rx="8" fill="#fff"/><path d="M576 140h76q0 34-30 40v18h-30v-18q-16-8-16-40z" fill="#fff" stroke="#D6D3CB" stroke-width="2"/></svg>`;
const pjShots=`<div class="sv-ph pj-media">${shot('tiles')}${shot('pipe')}<div class="pj-vid">${pjRoom('','0 0 240 240')}<i>▶</i><small>0:05</small></div></div>`;
const pjEntry=at=>`<div class="pj-entry" data-add="${at}"><em>27/12/2026</em><em class="g">Tiling</em><b>Shower wall is tiled</b><p>We are progressing as planned. All goes very nicely.</p>${pjShots}</div>`;
const pjPage=(scroll,spent,labour,costs,diary,sheets='',tapInv='',tapLab='',tapDia='')=>`${pjHead}<div class="pj-sum"><div>Total expenses<b>${spent}</b></div><div>Labour<b>${labour}</b></div><div>Quote<b>452 000</b></div></div>
<div class="sv-view"><div class="sv-list" data-scroll="${scroll}">
${pjPod('Sections',[T1,T2,T3].map((n,i)=>`<div class="pj-sec"><i>${i+1}</i>${n}</div>`).join(''))}
${pjPod('Invoices &amp; details',costs+`<div class="pj-two"><div class="sv-btn" ${tapInv}>+ New Invoice</div><div class="sv-btn" ${tapLab}>+ Add expense</div></div>`)}
${pjPod('Diary',diary+`<div class="sv-btn" ${tapDia}>+ Add Entry</div>`)}
</div></div>${sheets}`;
const pjF=(label,text,a,d=.8)=>`<span class="l">${label}</span><div class="f"${a?` data-type="${text}" data-at0="${a}" data-dur="${d}"`:''}>${a?'':text}</div>`;
const pjInv=pjCost(0,'🧾','Tiles and adhesive','Tiling · invoice','84 200');
const pjLab=pjCost(0,'🛠','Helper, tile work','Tiling · labour','40 000');
const pjCard=accCard.cloneNode(true),pjPlus=$$('li i',pjCard)[3];$$('li',pjCard)[3].classList.remove('off');$('u',$$('li',pjCard)[3]).style.background=pjPlus.style.background='#263248';pjPlus.innerHTML='<svg><use href="#plus"/></svg>';pjPlus.dataset.tap='1.6';
// her gallery: two photos, then the clip, which plays
const pjBig=id=>shot(id).replace('<svg','<svg class="pj-big"');
const pjClip=`<div class="pj-film" data-win="7.9,99">${pjRoom('pj-pan','0 0 720 240')}<span class="pj-play">▶</span></div><div class="pj-line"><u data-win="7.9,99"></u></div><small class="pj-time" data-swap="8.9|0:01 / 0:05~9.9|0:02 / 0:05~10.9|0:03 / 0:05~11.9|0:04 / 0:05~12.6|0:05 / 0:05">0:00 / 0:05</small>`;
const pjGal=`<div class="pj-gal" data-win="2.9,99"><div class="pj-gtop"><span data-swap="5|2 / 3~7.2|3 / 3">1 / 3</span><i>✕</i></div><div class="pj-stage">
<div class="pj-slide" data-win="2.9,99">${pjBig('tiles')}</div><div class="pj-slide" data-win="5,99">${pjBig('pipe')}</div><div class="pj-slide" data-win="7.2,99">${pjClip}</div></div></div>`;
movies[4]=[
 [2.4,0,home('',pjCard.outerHTML+cards[1].outerHTML),'home'],
 [2.6,0,`<div class="hd"><div class="top"><i>✕</i><i style="background:none"></i></div><small>Project</small><b>Create new project</b></div><div class="bd"><div class="w">${pjF('Name','Kovács bathroom')}${pjF('Client','Mrs Kovács')}${pjF('Linked offer','Kovács bathroom · 452 000 Ft')}</div><div class="btn2" data-tap="1.9">Create project</div></div>`,'pj'],
 // the invoice: photographed, read automatically, saved
 [11,0,pjPage('0:0,.6:0,1.4:.3','<span data-swap="10|84 200">0</span>','0',pjCost(10,'🧾','Tiles and adhesive','Tiling · invoice','84 200'),'',
   svSheet(2.1,3.5,`<b>Record invoice</b><span class="pj-mut">Take a photo or upload the invoice</span><div class="pj-two"><div class="pj-pick" data-tap="3">📷<br>Camera</div><div class="pj-pick">📄<br>File</div></div>`)+
   `<div class="pj-cam" data-win="3.5,7.6"><div class="pj-view"><div class="pj-paper"><strong>TILE STORE</strong><small>Invoice 2026/1184</small><p>Wall tiles, 18 m²<span>62 400</span></p><p>Tile adhesive<span>16 200</span></p><p>Grout<span>5 600</span></p><p class="t">Total<span>84 200 Ft</span></p><s class="pj-scan" data-win="5.4,7.6"></s></div><u></u><u></u><u></u><u></u></div>
    <div class="pj-say" data-swap="5.3|Reading the invoice...">Place the invoice in the frame</div><div class="pj-shutter" data-tap="4.8"></div><s class="pj-flash" data-win="4.95,5.15"></s></div>`+
   svSheet(7.6,9.9,`<b>Record invoice</b><span class="pj-mut">✓ Read from the photo</span><span class="l">Amount (HUF)</span><div class="f pj-amt">84 200</div><span class="l">Description</span><div class="f">Tiles and adhesive</div><span class="l">Section</span><div class="f">Tiling</div><div class="btn2" data-tap="9.3">Save</div>`),'data-tap="1.8"'),'pj'],
 // the labour cost, typed
 [6,0,pjPage('0:.3','84 200','<span data-swap="4.8|40 000">0</span>',pjInv+pjCost(4.8,'🛠','Helper, tile work','Tiling · labour','40 000'),'',
   svSheet(1,4.7,`<b>Add expense</b>${pjF('Category','Labour')}${pjF('Description','Helper, tile work',1.5,1.1)}${pjF('Amount (HUF)','40 000',2.9,.6)}${pjF('Section','Tiling')}<div class="btn2" data-tap="4.2">Save</div>`),'','data-tap=".6"'),'pj'],
 // the diary entry, shared with her
 [9.4,0,pjPage('0:.3,1:1,9:1','84 200','40 000',pjInv+pjLab,pjEntry(7.6),
   svSheet(1.9,7.5,`<b>Add Entry</b>${pjF('Title','Shower wall is tiled',2.3,.9)}${pjF('Message to client','We are progressing as planned. All goes very nicely.',3.4,1.5)}<div class="pj-pub" data-tap="5"><span class="pj-sw" data-swap="5.1|<i class=on></i>Public — client can see this"><i></i>Private — only you see this</span></div><div data-add="5.8">${pjShots}</div><div class="btn2" data-tap="6.9">Save</div>`),'','','data-tap="1.5"'),'pj'],
 [1.2,1,'','turn'],
 [3,1,pNote(.4,2.1,'✉','New diary entry: Kovács bathroom','Shower wall is tiled'),'acx'],
 [13,1,`<div class="acx-bar"><b class="acx-brand">okosszaki<span>.</span></b><em>Log out</em></div><div class="pj-portal"><small>‹ Back to projects</small><b>Kovács bathroom</b><div class="pj-tabs"><i>Quote</i><i class="on">Diary</i></div></div><div class="pj-client">${pjEntry(0).replace('<svg','<svg data-tap="2.6"')}</div>${pjGal}`,'acx dash2']];
Object.assign(k,{pjShots,pjGal});
}
