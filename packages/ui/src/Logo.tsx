import React from "react";
import logoUrl from "./assets/logo.png";

/** Naveen's Kitchen logo (cropped from the brand artwork). `size` is the rendered width in px. */
export function Logo({ size = 180 }: { size?: number }) {
  return <img src={logoUrl} alt="Naveen's Kitchen" width={size} height={size * (157 / 361)} style={{ height: "auto" }} />;
}
