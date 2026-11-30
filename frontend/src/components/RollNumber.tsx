import { useState } from "react";

type Drawn = { value: number; text: string };

// A number that changes one digit at a time. Only the digits that differ move: the new one
// rises in through a faint blur while the old one leaves the same way, all upward when the value
// grew and all downward when it shrank. Digits sit in fixed-width cells (tabular-nums), so
// nothing beside them shifts. Screen readers get the whole number once, from the hidden text.
// `value` sets the direction; `text` is what to show (so "62.5" works as well as "91").
export default function RollNumber({
  value,
  text,
}: {
  value: number;
  text: string;
}) {
  // What is drawn now, and what was drawn before it. When the number changes, the old one is
  // kept for comparing; this is React's pattern for "the previous value" (no refs while
  // rendering).
  const [current, setCurrent] = useState<Drawn>({ value, text });
  const [old, setOld] = useState<Drawn>({ value, text });
  if (current.value !== value || current.text !== text) {
    setOld(current);
    setCurrent({ value, text });
  }

  const up = value >= old.value;
  const changedAny = text !== old.text;

  // Line the old and new text up from the right, so ones meet ones and tens meet tens.
  const cells = text.split("").map((char, index, all) => {
    const fromRight = all.length - 1 - index;
    const oldChar = old.text[old.text.length - 1 - fromRight];
    return {
      char,
      oldChar,
      fromRight,
      changed: changedAny && char !== oldChar,
    };
  });

  return (
    <span className="tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {cells.map(({ char, oldChar, fromRight, changed }) => (
          <span
            key={fromRight}
            className="relative inline-block whitespace-pre"
          >
            <span
              key={`${char}-${changed}`}
              className={
                changed ? (up ? "roll-in-up" : "roll-in-down") : undefined
              }
              style={changed ? { display: "inline-block" } : undefined}
            >
              {char}
            </span>
            {changed && oldChar !== undefined && (
              <span
                className={`absolute inset-0 ${up ? "roll-out-up" : "roll-out-down"}`}
              >
                {oldChar}
              </span>
            )}
          </span>
        ))}
      </span>
    </span>
  );
}
