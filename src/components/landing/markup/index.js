import { PRICE_EUR, formatEur, approxHuf } from '@/lib/prices';
import symbols from './symbols';
import topbar from './topbar';
import hero from './hero';
import reviews from './reviews';
import offers from './offers';
import kit from './kit';
import allin from './allin';
import story from './story';
import band from './band';
import more from './more';
import price from './price';
import faq from './faq';
import end from './end';
import footer from './footer';

const SEATS_S = 3;

function priceValues(locale) {
  const eur = (amount) => formatEur(amount, locale);
  const seat = PRICE_EUR.s / SEATS_S;
  return {
    zero: eur(0),
    basic: eur(PRICE_EUR.basic), basicHuf: approxHuf(PRICE_EUR.basic),
    premium: eur(PRICE_EUR.premium), premiumHuf: approxHuf(PRICE_EUR.premium),
    seat: eur(seat), seatHuf: approxHuf(seat),
    s: eur(PRICE_EUR.s), m: eur(PRICE_EUR.m), l: eur(PRICE_EUR.l),
  };
}

/** The whole page in English; `localize` translates it once it is in the document. */
export function landingHtml({ locale, cookieLabel }) {
  const values = priceValues(locale);
  const prices = price.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key]);
  const main = [hero, reviews, offers, kit, allin, story, band, more, prices, faq, end].join('\n');
  return `${symbols}${topbar}<main>${main}</main>${footer({ locale, cookieLabel })}`;
}
