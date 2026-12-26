// One lock for all dialogs and sheets. Counted: closing the top one must not unlock the page
// while another is still open.

let locks = 0;
let scrollY = 0;

const set = (overflow, position, width, top) =>
  Object.assign(document.body.style, { overflow, position, width, top });

export function lockScroll() {
  if (locks++ === 0) {
    scrollY = window.scrollY;
    set('hidden', 'fixed', '100%', `-${scrollY}px`);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--locks === 0) {
      set('', '', '', '');
      window.scrollTo(0, scrollY);
    }
  };
}
