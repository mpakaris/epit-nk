// Timers, frames, observers and listeners that can all be stopped at once.
export function createEnv() {
  let dead = false;
  const frames = new Set();
  const timers = new Set();
  const observers = new Set();
  const listeners = [];

  const tracked = (Native) => class extends Native {
    constructor(...args) { super(...args); observers.add(this); }
  };

  const env = {
    dead: () => dead,
    requestAnimationFrame: (fn) => {
      if (dead) return 0;
      const id = window.requestAnimationFrame((now) => { frames.delete(id); if (!dead) fn(now); });
      frames.add(id);
      return id;
    },
    cancelAnimationFrame: (id) => { frames.delete(id); window.cancelAnimationFrame(id); },
    setTimeout: (fn, ms, ...args) => {
      if (dead) return 0;
      const id = window.setTimeout(() => { timers.delete(id); if (!dead) fn(...args); }, ms);
      timers.add(id);
      return id;
    },
    clearTimeout: (id) => { timers.delete(id); window.clearTimeout(id); },
    IntersectionObserver: tracked(window.IntersectionObserver),
    MutationObserver: tracked(window.MutationObserver),
    ResizeObserver: tracked(window.ResizeObserver),
    on: (target, type, fn, options) => {
      target.addEventListener(type, fn, options);
      listeners.push([target, type, fn, options]);
    },
  };

  const destroy = () => {
    dead = true;
    frames.forEach((id) => window.cancelAnimationFrame(id));
    timers.forEach((id) => window.clearTimeout(id));
    observers.forEach((o) => o.disconnect());
    listeners.forEach(([target, type, fn, options]) => target.removeEventListener(type, fn, options));
  };

  return { env, destroy };
}
