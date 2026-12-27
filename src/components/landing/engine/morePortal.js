/* eslint-disable */
export default function initMorePortal(k) {
const {list,pRow,pjShots,t,pNote,pjGal}=k;
/* 4 · what the client sees */
const pod=(icon,title,body,cls='')=>`<div class="acx-pod ${cls}"><div class="acx-ph"><i>${icon}</i><b>${title}</b></div><div class="acx-pb">${body}</div></div>`;
const portal=list('0:0,1.6:0,2.8:.6,4:.6,5.2:1',`<div class="acx-hi">Welcome! · <b>kovacs.anna@gmail.com</b></div>`+
 pod('▤','Quotes',`<div class="acx-q"><div class="acx-top"><em class="acx-type">Offer</em><em class="acx-pill">● Accepted</em><b>574 040 Ft</b></div><h4>Kovács bathroom</h4></div>`)+
 pod('▦','Costs',`<div class="acx-q">${pRow('Tiles and adhesive','84 200')}${pRow('Helper, tile work','40 000')}</div>`,'wx-pj')+
 pod('✎','Diary',`<div class="acx-q"><div class="acx-meta">27/12/2026<span>Tiling</span></div><h4>Shower wall is tiled</h4><p class="wx-note">We are progressing as planned. All goes very nicely.</p>${pjShots.replace('<svg','<svg data-tap="6.6"')}</div>`,'wx-pj'));
// shifts every time in a piece of screen by d seconds
const later=(html,d)=>html.replace(/data-win="([\d.]+),/g,(m,a)=>`data-win="${+(+a+d).toFixed(1)},`).replace(/data-swap="([^"]*)"/g,(m,v)=>`data-swap="${v.split('~').map(x=>{const [t,h]=x.split('|');return `${+(+t+d).toFixed(1)}|${h}`}).join('~')}"`);
const cp=[
 [2.8,1,`<div class="bd">${pNote(.4,2.1,'✉','News from your tradesperson','Tiling · Kovács bathroom')}</div>`,'acx'],
 [17.6,1,`<div class="acx-bar"><b class="acx-brand">okosszaki<span>.</span></b><em>Log out</em></div>${portal}${later(pjGal,4)}`,'acx']];
Object.assign(k,{later,cp});
}
