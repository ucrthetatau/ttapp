import type { ReactNode } from "react";

// A section's title, set above its card (not inside it): bold, left-aligned, with room above so
// sections read as separate blocks.
export default function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-8 mb-3 px-1 text-2xl font-bold tracking-[-0.01em] text-ink">
      {children}
    </h2>
  );
}
