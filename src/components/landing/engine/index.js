import initCore from './core';
import initHeroPhone from './heroPhone';
import initAccordion from './accordion';
import initStory from './story';
import initJuggle from './juggle';
import initQuotePhones from './quotePhones';
import initPlumb from './plumb';
import initReelKit from './reelKit';
import initReelPrecheck from './reelPrecheck';
import initReelSurvey from './reelSurvey';
import initReelOffer from './reelOffer';
import initReelAccept from './reelAccept';
import initReelProject from './reelProject';
import initReelFollowup from './reelFollowup';
import initReelPlayer from './reelPlayer';
import initMoreKit from './moreKit';
import initMoreTemplates from './moreTemplates';
import initMoreTeam from './moreTeam';
import initMoreWebsite from './moreWebsite';
import initMorePortal from './morePortal';
import initMorePlayer from './morePlayer';
import initDictatedQuote from './dictatedQuote';
import initHeader from './header';
import { createEnv } from './env';

// order matters: a later part reads what an earlier one put on the shared object
const PARTS = [
  initCore, initHeroPhone, initAccordion, initStory, initJuggle, initQuotePhones, initPlumb,
  initReelKit, initReelPrecheck, initReelSurvey, initReelOffer, initReelAccept, initReelProject,
  initReelFollowup, initReelPlayer, initMoreKit, initMoreTemplates, initMoreTeam, initMoreWebsite,
  initMorePortal, initMorePlayer, initDictatedQuote, initHeader,
];

/** Starts every animation inside `root`; the returned function stops them all. */
export function startLanding(root, i18n) {
  const { env, destroy } = createEnv();
  const k = { ...env, root, t: i18n.t, localize: i18n.localize };
  try {
    PARTS.forEach((init) => init(k));
  } catch (error) {
    destroy();
    throw error;
  }
  return destroy;
}
