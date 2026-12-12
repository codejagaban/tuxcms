import { useCallback, useEffect, useRef, useState } from 'react';

/** A result that clears itself: [done, flash(word)]. */
export function useDone(ms = 2500) {
  const [done, setDone] = useState(null);
  const timer = useRef(null);

  const flash = useCallback((word, hold = ms) => {
    clearTimeout(timer.current);
    setDone(word);
    timer.current = setTimeout(() => setDone(null), hold);
  }, [ms]);

  useEffect(() => () => clearTimeout(timer.current), []);

  return [done, flash];
}
