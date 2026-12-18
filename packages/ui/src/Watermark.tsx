import React from "react";

/** Tiny, faint "sri" mark pinned to the top-right corner. Non-interactive. */
export function Watermark() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none fixed right-2 select-none text-[9px] font-medium lowercase tracking-wide text-ink/20"
      style={{ top: "max(0.25rem, env(safe-area-inset-top))", zIndex: 50 }}
    >
      sri
    </span>
  );
}
