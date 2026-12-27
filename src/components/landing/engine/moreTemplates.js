/* eslint-disable */
export default function initMoreTemplates(k) {
const {top,tabs,list,sheet}=k;
/* 1 · templates from old quotes */
const files=['Tóth_kitchen.pdf','Bakos_terrace.docx','IMG_2093.jpg','quote_final.pdf','Horváth_bath.pdf'];
const fileRows=files.map((f,i)=>`<div class="wx-row" data-add="${2.2+i*.45}"><i>📄</i><span>${f}</span><b>✓</b></div>`).join('');
const tpl=(at,icon,name,sub,tap)=>`<div class="wx-row wx-big" data-add="${at}"${tap?` data-tap="${tap}"`:''}><i>${icon}</i><span>${name}<small>${sub}</small></span><em>AI</em></div>`;
const tplList=tpl(0,'🧹','Prepare','6 items')+tpl(0,'🔧','Fix and tile','9 items')+tpl(0,'✨','Clean up','4 items');
const tm=[
 [8.2,0,`${top('Work templates','Templates',tabs(0))}${list('0:0','<div class="wx-ai" data-tap="1"><i>✦</i><span><b>AI Template Generator</b><small>Upload your quotes</small></span></div>'+['Tiling','Painting','Plumbing','Drywall'].map(n=>`<div class="wx-row wx-big"><i>▤</i><span>${n}<small>Platform templates</small></span></div>`).join(''))}
 ${sheet(1.4,9,`<b>Quote Gallery</b><span class="wx-mut">Upload at least 5 past quotes. Recurring work becomes a template.</span>${fileRows}<div class="wx-count"><span data-swap="2.2|1 / 20 quotes~2.65|2 / 20 quotes~3.1|3 / 20 quotes~3.55|4 / 20 quotes~4|5 / 20 quotes">0 / 20 quotes</span></div><div class="btn2" data-tap="5.6">Generate templates</div>`)}
 <div class="wx-work" data-win="6,9"><div class="sv-spin"></div><b>Generating templates</b><span data-swap="6.9|Grouping work items…~7.6|Assembling templates…">Analysing your quotes…</span></div>`,'tm'],
 [2.6,0,`${top('Work templates','Templates',tabs(1))}${list('0:0',`<div class="note" data-in=".2"><i>✓</i><span>Done! Templates saved.</span></div>`+tpl(.5,'🧹','Prepare','6 items')+tpl(.9,'🔧','Fix and tile','9 items',1.9)+tpl(1.3,'✨','Clean up','4 items'))}`,'tm'],
 [3.8,0,`${top('Work templates','Templates',tabs(1))}${list('0:0',tplList)}
 ${sheet(.1,9,`<b>Fix and tile</b>${['Level the floor','Waterproof the shower','Lay wall tiles','Lay floor tiles','Grout and seal'].map(n=>`<div class="sv-row">${n}<small>✎</small></div>`).join('')}<div class="btn2" data-tap="2.6">Use in a quote</div>`)}`,'tm']];
Object.assign(k,{tm});
}
