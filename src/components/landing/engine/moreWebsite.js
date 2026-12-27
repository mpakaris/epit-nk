/* eslint-disable */
export default function initMoreWebsite(k) {
const {top,list}=k;
const IMG=["/landing/site-1.webp", "/landing/site-2.webp", "/landing/site-3.webp"];
/* 3 · a website in three steps */
const img=(i,cls='')=>`<img class="${cls}" src="${IMG[i]}" alt="">`;
const step=n=>`<div class="wx-steps">${[1,2,3].map(i=>`<i class="${i<=n?'on':''}"></i>`).join('')}<span>Step ${n} of 3</span></div>`;
const tog=(name,at)=>`<div class="wx-row" data-tap="${at}"><span>${name}</span><span class="wx-tog" data-swap="${at+.15}|<u class=on></u>"><u></u></span></div>`;
const web=`<div class="wx-hero">${img(0)}<div><em>Renovation</em><b>Nemes Péter</b><span>Reliable renovation, on time and with a guarantee</span></div></div>
<div class="wx-site"><h5>About me</h5><p>I have worked in construction since 2009. Tiling, drywall, painting and full flat renovations.</p>
<h5>Services</h5><div class="wx-grid">${['Tiling','Drywall','Painting','Demolition','Full renovation','Repairs'].map(n=>`<i>${n}</i>`).join('')}</div>
<h5>My work</h5>${img(1)}${img(2)}
<h5>Prices</h5>${[['Floor tiling','4 500 Ft / m²'],['Wall tiling','5 200 Ft / m²'],['Painting','1 800 Ft / m²']].map(([n,v])=>`<div class="wx-price"><span>${n}</span><b>${v}</b></div>`).join('')}
<h5>Reviews</h5><div class="wx-quote">★★★★★<span>“On site on time, at the quoted price, and the quality is excellent.”</span><small>Péter Bakos</small></div>
<h5>Certificates</h5>${[['Qualified tiler','2010'],['Drywall course, Knauf','2013'],['Waterproofing, Mapei','2019']].map(([n,y])=>`<div class="wx-price"><span>${n}</span><b>${y}</b></div>`).join('')}
<h5>Where I work</h5><div class="wx-map"><svg viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice"><rect width="240" height="150" fill="#E6E2D8"/><path d="M118-5c-14 34 16 52 4 84s-2 52-12 78" stroke="#A9CBE0" stroke-width="11" fill="none"/><path d="M0 46l240 40M22 150L190 0M0 112l240-64" stroke="#fff" stroke-width="3" fill="none"/><circle cx="122" cy="75" r="60" fill="#8E3524" fill-opacity=".16" stroke="#8E3524" stroke-width="2"/><circle cx="122" cy="75" r="6" fill="#8E3524"/></svg><b>Budapest and 40 km around</b></div>
<h5>Questions</h5><div class="wx-faq"><b>Is the first visit free?<i>−</i></b><p>Yes, the visit and the offer are free in and around Budapest.</p></div>${['How long does a bathroom take?','What guarantee do you give?'].map(q=>`<div class="wx-faq"><b>${q}<i>+</i></b></div>`).join('')}
<h5>Contact me</h5><div class="w"><span class="l">Name</span><div class="f" data-type="Anna Kovács" data-at0="10.3" data-dur=".8"></div><span class="l">Phone</span><div class="f" data-type="+36 30 555 0142" data-at0="11.2" data-dur=".8"></div><span class="l">Message</span><div class="f" data-type="Could you look at our bathroom?" data-at0="12.1" data-dur="1.4"></div><div class="btn2" data-tap="14">Send</div></div>
<div class="note" data-add="14.3"><i>✓</i><span>Message sent<small>Nemes Péter will call you back</small></span></div></div>`;
const wb=[
 [3.8,0,`${top('My landing page','Your address')}<div class="bd">${step(1)}<div class="w"><span class="l">Your link</span><div class="f" data-type="okosszaki.hu/pro/nemes-peter" data-at0=".5" data-dur="1.5"></div><span class="l">Trade</span><div class="f" data-type="Renovation" data-at0="2.2" data-dur=".5"></div></div><div class="btn2" data-tap="3.1">Next</div></div>`,'wb'],
 [4.4,0,`${top('My landing page','Your content')}<div class="bd">${step(2)}<div class="w">${['Intro header','Services','Gallery','Price list','Work area','Contact form'].map((n,i)=>tog(n,+(.5+i*.45).toFixed(2))).join('')}</div><div class="btn2" data-tap="3.7">Next</div></div>`,'wb'],
 [3,0,`${top('My landing page','Publish')}<div class="bd">${step(3)}<div class="w"><div class="wx-thumb">${img(0)}<b>Nemes Péter</b></div></div><div class="note" data-in="1.6"><i>✓</i><span>Published<small>okosszaki.hu/pro/nemes-peter</small></span></div><div class="btn2" data-tap="1.2">Publish</div></div>`,'wb'],
 [17,0,list('0:0,1.2:0,9.6:1,14.2:1,14.8:1',web),'wb wx-page']];
Object.assign(k,{step,wb});
}
