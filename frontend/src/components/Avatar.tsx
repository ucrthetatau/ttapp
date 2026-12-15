import { useState } from "react";
import type { RingPlace } from "@ttapp/shared";

// The ring colours for the week's top three, drawn as a gap and then a band around the picture.
const RING_COLORS: Record<RingPlace, string> = {
  gold: "#f2c14e",
  silver: "#d3d8e0",
  bronze: "#cd7f32",
};

// First letter of the first and last word of a name: "Dana Lee" -> "DL", "Cher" -> "C". For an
// email (a member with no name) it uses the part before the @.
function initialsOf(name: string): string {
  const words = name.split("@")[0].trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return (first + last).toUpperCase();
}

// A round avatar: the member's picture if one is given and loads, otherwise their initials on
// maroon. The picture is optional on purpose, so nobody is ever left with a blank circle.
export default function Avatar({
  name,
  picture,
  size = 40,
  ring = null,
}: {
  name: string;
  picture?: string | null;
  size?: number;
  ring?: RingPlace | null;
}) {
  const [broken, setBroken] = useState(false);
  const style: React.CSSProperties = { width: size, height: size };
  if (ring) {
    // A 3px band with a 2px gap showing the background; the margin keeps neighbours off it.
    style.outline = `3px solid ${RING_COLORS[ring]}`;
    style.outlineOffset = 2;
    style.margin = 5;
  }
  // Small circles (the "seen by" row) need smaller letters, or the initials spill out.
  const letterStyle =
    size < 32 ? { ...style, fontSize: Math.round(size * 0.42) } : style;

  if (picture && !broken) {
    return (
      <img
        src={picture}
        alt={ring ? `${ring} ring` : ""}
        style={style}
        // Google's picture host can refuse requests that carry another site as the referrer.
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={letterStyle}
      className="flex shrink-0 items-center justify-center rounded-full bg-gold-tint text-sm font-bold text-gold-400"
    >
      {initialsOf(name)}
    </span>
  );
}
