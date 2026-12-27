/* eslint-disable */
export default function initReelPrecheck(k) {
const {talker,home,start,cards,own,cli,shot,fresh}=k;
const mic='<svg viewBox="0 0 24 24"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v4"/></svg>';
const say=talker.innerHTML+'<div class="btn2" data-tap="4">Generate questions</div>';
const movies={};
movies[0]=[
 // [seconds, whose phone, markup, extra class]
 [2.4,0,home('',start.outerHTML+cards[1].outerHTML),'home'],
 [4.6,0,say,'hs say'],
 [2.4,0,own(4,'Review questions',`<span class="mut">The client will see these.</span><div class="w" data-in=".2"><b>1. Which floor, and is there a lift?</b></div><div class="w" data-in=".5"><b>2. How old are the water pipes?</b></div><div class="w" data-in=".8"><b>3. Is there a window in the bathroom?</b></div><div class="btn2" data-tap="1.9">Continue</div>`)],
 [3,0,own(5,'Send link',`<div class="note" data-in="2"><i>✓</i><span>Email sent!</span></div><div class="w"><span class="l">Send by email</span><div class="f" data-type="kovacs.anna@gmail.com" data-at0=".3" data-dur="1"></div><div class="btn2" data-tap="1.6">Send</div></div><div class="w"><span class="l">SMS / Viber / WhatsApp</span><div class="btn2">Copy link</div></div>`)],
 [1.2,1,'','turn'],
 [2.4,1,cli(`<div class="mid"><b style="font:700 21px var(--disp)">A few short questions about the job</b><span class="mut">About 2–3 minutes. You can add photos.</span></div><div class="btn2" data-tap="1.8">Let’s start</div>`)],
 [2.8,1,cli(`<b style="font:700 19px/1.3 var(--disp)">Is there a window in the bathroom?</b><div class="opt" data-pick="1">Yes</div><div class="opt">No</div><div class="opt">I don’t know</div><div class="btn2" data-tap="2.2">Next</div>`,'3 / 4')],
 [3.6,1,cli(`<b style="font:700 19px var(--disp)">Photos & note</b><div class="ph3"><div data-in=".6">${shot('tiles')}</div><div data-in="1">${shot('pipe')}</div><div class="vid" data-in="1.5">▶ Video</div></div><div class="upl" data-tap=".3">📷 Add photos / videos</div><div class="f" data-type="The drain is slow." data-at0="1.8" data-dur=".8"></div><div class="btn2" data-tap="3">Submit</div>`,'4 / 4')],
 [1.8,1,`<div class="mid"><div class="ring">✓</div><b style="font:700 25px var(--disp)">Thank you!</b><span class="mut">Your answers have reached your tradesperson.</span></div>`],
 [1.2,0,'','turn'],
 [2.8,0,home('<div class="note" data-in=".4" data-tap="1.9"><i>🔔</i><span>Pre-check answered<small>Tap to open</small></span></div>',fresh.outerHTML+cards[1].outerHTML),'home'],
 [3.8,0,`<div class="hd"><div class="top"><i>‹</i><i>⋯</i></div><small>Client request</small><b>Bathroom renovation</b><small style="margin-top:6px">Submitted</small></div><div class="bd"><div class="w qa" data-in=".3"><div><span>Which floor, and is there a lift?</span><b>Second floor, no lift</b></div><div><span>Is there a window?</span><b>Yes</b></div></div><div class="w" data-in="1.4"><span class="l">Photos & Videos (3)</span><div class="ph3"><div>${shot('tiles')}</div><div>${shot('pipe')}</div><div class="vid">▶ Video</div></div></div></div>`]];
Object.assign(k,{movies});
}
