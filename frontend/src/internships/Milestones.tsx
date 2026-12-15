import type { Milestone } from "@ttapp/shared";
import { useState } from "react";
import { ICONS } from "./icons.tsx";

export default function Milestones({ items }: { items: Milestone[] }) {
  const [picked, setPicked] = useState<string | null>(null);
  const current = items.find((item) => item.key === picked) ?? null;

  return (
    <div>
      <ul className="flex flex-wrap gap-2" aria-label="Milestones">
        {items.map((m) => (
          <li key={m.key}>
            <button
              type="button"
              title={m.reached ? m.label : `${m.label} (not yet)`}
              aria-label={`${m.label}${m.reached ? "" : ", not yet reached"}`}
              aria-pressed={picked === m.key}
              onClick={() => setPicked((now) => (now === m.key ? null : m.key))}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-gold-300 focus-visible:outline-none ${
                m.reached
                  ? "bg-gold-400 text-maroon-900"
                  : "bg-ink/10 text-ink/40"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                width="22"
                height="22"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {ICONS[m.key]}
              </svg>
            </button>
          </li>
        ))}
      </ul>
      {current && (
        <p className="mt-2 text-[15px] text-ink/70" role="status">
          <span className="font-semibold text-ink">{current.label}</span>
          {current.reached ? "" : " · not yet"}
        </p>
      )}
    </div>
  );
}
