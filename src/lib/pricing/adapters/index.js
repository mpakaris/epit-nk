import { epitoanyagAdapter } from './epitoanyag.js';

/** All registered adapters, keyed by source slug */
export const ADAPTERS = {
  epitoanyag: epitoanyagAdapter,
  // bauhaus, praktiker, etc. — to be built
};

export function getAdapter(slug) {
  return ADAPTERS[slug] || null;
}

export function getActiveAdapters() {
  return Object.values(ADAPTERS);
}
