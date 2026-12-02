import { epitoanyagAdapter } from './epitoanyag.js';
import { bauhausAdapter } from './bauhaus.js';
import { praktikerAdapter } from './praktiker.js';
import { kezertuzepAdapter } from './kezertuzep.js';
import { ujhazAdapter } from './ujhaz.js';
import { marteamAdapter } from './marteam.js';
import { gepeszAdapter } from './gepesz.js';
import { aversAdapter } from './avers.js';

/** All registered adapters, keyed by source slug */
export const ADAPTERS = {
  epitoanyag: epitoanyagAdapter,
  bauhaus: bauhausAdapter,
  praktiker: praktikerAdapter,
  kezertuzep: kezertuzepAdapter,
  ujhaz: ujhazAdapter,
  marteam: marteamAdapter,
  gepesz: gepeszAdapter,
  aversepitoanyag: aversAdapter,
  // merkapt, anda, etc. — to be built
};

export function getAdapter(slug) {
  return ADAPTERS[slug] || null;
}

export function getActiveAdapters() {
  return Object.values(ADAPTERS);
}
