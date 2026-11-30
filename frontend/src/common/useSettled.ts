import { useEffect, useRef, useState } from "react";

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// What each keyed value last settled on, so coming back to a screen starts from there. Home is
// opened many times a day: the intro plays once, and after that only a real change moves.
const lastSettled = new Map<string, number>();

// The value to draw. On the first visit it starts at 0 and, a moment after the first paint,
// becomes `target`, so a CSS transition (the bar) and a digit roll (the number) both play once
// from "nothing" to the real value, instead of counting through every number in between. With
// a `key` it remembers where it settled between visits; without one (a pop-up) it starts at 0
// each time it opens. A phone with "Reduce Motion" on gets the target straight away.
export function useSettled(target: number, key?: string): number {
  const reduced = reducedMotion();
  const [value, setValue] = useState(
    (key ? lastSettled.get(key) : undefined) ?? 0,
  );
  const latest = useRef(target);

  useEffect(() => {
    latest.current = target;
    if (reducedMotion()) return;
    // Two frames, so the browser has painted the starting value before the change.
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setValue(target));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [target]);

  // Leaving the screen: remember the value, so the next visit starts from here.
  useEffect(
    () => () => {
      if (key) lastSettled.set(key, latest.current);
    },
    [key],
  );

  return reduced ? target : value;
}
