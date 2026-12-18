import React from "react";
import logoUrl from "./assets/logo.png";

// logo.png is 425x157 (see scripts/make-logo.mjs and scripts/add-pan-handle.mjs).
const RATIO = 157 / 425;

/** Naveen's Kitchen logo. `size` is the rendered width in px. */
export function Logo({ size = 180 }: { size?: number }) {
  return <img src={logoUrl} alt="Naveen's Kitchen" width={size} height={size * RATIO} style={{ height: "auto" }} />;
}
