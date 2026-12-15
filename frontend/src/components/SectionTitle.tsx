import type { ReactNode } from "react";

// A section's title, set above its card (not inside it): a small, quiet, spaced-out label in
// capitals, left-aligned, with room above so sections read as separate blocks. The page title
// is the one big bold line; sections stay out of its way.
export default function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-7 mb-2.5 px-1 text-[12px] font-bold tracking-[0.14em] text-muted uppercase">
      {children}
    </h2>
  );
}
