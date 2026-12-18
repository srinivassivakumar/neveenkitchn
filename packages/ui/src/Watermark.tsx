import React from "react";

/** "Built by Sri" credit pinned to the top-right corner. Non-interactive. */
export function Watermark() {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none fixed right-3 select-none text-sm font-bold tracking-wide text-ink/65"
      style={{ top: "max(0.35rem, env(safe-area-inset-top))", zIndex: 50 }}
    >
      Built by Sri
    </span>
  );
}
