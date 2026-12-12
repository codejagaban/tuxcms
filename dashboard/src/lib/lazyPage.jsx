import { lazy } from 'react';

const all = [];

/**
 * A screen whose code loads on its own, like React's lazy, except that once
 * the code is here the screen renders straight away. React's lazy suspends
 * on every first mount and then holds its fallback for at least 300ms, so a
 * screen visited for the first time showed a skeleton that long even with
 * its code already loaded. preloadPages() fetches every screen while idle.
 */
export function lazyPage(load) {
  let Loaded = null;
  const fetch = () => load().then((module) => { Loaded = module.default; return module; });
  const Lazy = lazy(fetch);
  function Page(props) {
    return Loaded ? <Loaded {...props} /> : <Lazy {...props} />;
  }
  all.push(fetch);
  return Page;
}

/** Loads every screen's code, a little at a time, when the browser is idle. */
export function preloadPages() {
  const later = window.requestIdleCallback || ((run) => setTimeout(run, 200));
  const next = (index) => {
    if (index >= all.length) return;
    all[index]().catch(() => {}).finally(() => later(() => next(index + 1)));
  };
  later(() => next(0));
}
