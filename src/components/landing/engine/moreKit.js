/* eslint-disable */
export default function initMoreKit(k) {
const {$,$$,svSheet,on}=k;
const wx=$('#wx'),items=$$('.wx-it',wx),box=$('.wx-fit',wx);
const sheet=(a,b,body)=>svSheet(a,b,body);
const top=(small,title,extra='')=>`<div class="hd"><div class="top"><i>‹</i><i>⋯</i></div><small>${small}</small><b>${title}</b>${extra}</div>`;
const list=(scroll,body)=>`<div class="sv-view"><div class="sv-list" data-scroll="${scroll}">${body}</div></div>`;
const tabs=on=>`<div class="wx-tabs"><i${on?'':' class="on"'}>Platform templates</i><i${on?' class="on"':''}>My templates</i></div>`;
Object.assign(k,{wx,items,box,sheet,top,list,tabs});
}
