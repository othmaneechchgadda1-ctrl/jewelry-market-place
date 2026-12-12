/**
 * Generates elegant illustrative product images (SVG → WebP) for FICTIONAL seed data.
 * Real boutiques must upload real photographs.
 */
import sharp from "sharp";

const metals: Record<string, [string, string, string]> = {
  GOLD_18K: ["#f3dc9c", "#c9a24f", "#8d6a2a"],
  GOLD_PLATED: ["#f0d79a", "#c8a458", "#957338"],
  SILVER_925: ["#f6f6f6", "#bfc3c8", "#80858c"],
  PLATINUM_950: ["#f2f3f5", "#c9ccd2", "#8f939b"],
};
const gems: Record<string, string> = { DIAMOND: "#ffffff", ZIRCON: "#f4f7ff", EMERALD: "#2e8b62", RUBY: "#b3223a", SAPPHIRE: "#2a4fa0", PEARL: "#f7f1e6", AMBER: "#d98c1d", CORAL: "#e0664f", TURQUOISE: "#3fb5b0", NONE: "" };
const backgrounds = [
  ["#fbf8f3", "#efe5d4"],
  ["#f8f4ee", "#e7dccb"],
  ["#faf6f0", "#eee2d0"],
  ["#f6f1ea", "#e3d6c2"],
];

function defs(metal: string, bg: number) {
  const [a, b, c] = metals[metal] ?? metals.GOLD_18K;
  const [b1, b2] = backgrounds[bg % backgrounds.length];
  return `<defs>
  <radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></radialGradient>
  <linearGradient id="m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
  <linearGradient id="m2" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".6" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
  <radialGradient id="shadow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#5a4a35" stop-opacity=".22"/><stop offset="1" stop-color="#5a4a35" stop-opacity="0"/></radialGradient>
  <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
</defs>`;
}

function gem(cx: number, cy: number, r: number, color: string) {
  if (!color) return "";
  return `<g><circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" stroke="#ffffff" stroke-opacity=".7" stroke-width="2"/>
  <path d="M${cx - r * 0.6} ${cy - r * 0.2} L${cx} ${cy - r * 0.75} L${cx + r * 0.6} ${cy - r * 0.2} Z" fill="#fff" opacity=".55"/>
  <circle cx="${cx - r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.18}" fill="#fff" opacity=".9"/></g>`;
}

function shape(kind: string, stone: string, variant: number): string {
  const g = gems[stone] ?? "";
  switch (kind) {
    case "ring":
      return `<ellipse cx="400" cy="640" rx="210" ry="34" fill="url(#shadow)"/>
        <ellipse cx="400" cy="440" rx="170" ry="${150 + variant * 6}" fill="none" stroke="url(#m)" stroke-width="${30 + variant * 4}"/>
        <ellipse cx="400" cy="440" rx="170" ry="${150 + variant * 6}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="4" transform="translate(-6 -8)"/>
        ${g ? `<path d="M360 300 L400 262 L440 300 Z" fill="url(#m2)"/>${gem(400, 262, 44, g)}` : ""}`;
    case "bracelet":
      return `<ellipse cx="400" cy="640" rx="260" ry="36" fill="url(#shadow)"/>
        <ellipse cx="400" cy="420" rx="240" ry="160" fill="none" stroke="url(#m)" stroke-width="${variant % 2 ? 22 : 40}"/>
        ${variant % 2 ? Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * Math.PI * 2; return `<circle cx="${400 + 240 * Math.cos(a)}" cy="${420 + 160 * Math.sin(a)}" r="16" fill="url(#m2)"/>`; }).join("") : ""}
        ${g ? [0.25, 0.5, 0.75].map((t) => gem(400 + 240 * Math.cos(Math.PI * t), 420 + 160 * Math.sin(Math.PI * t), 20, g)).join("") : ""}`;
    case "necklace":
    case "chain":
      return `<path d="M170 160 C 190 520, 610 520, 630 160" fill="none" stroke="url(#m)" stroke-width="${kind === "chain" ? 14 : 8}" stroke-dasharray="${kind === "chain" ? "22 8" : "0"}"/>
        ${kind === "necklace" ? `<path d="M400 452 l-46 70 l46 90 l46 -90 z" fill="url(#m2)"/>${gem(400, 545, 34, g || "#f7f1e6")}` : ""}
        <ellipse cx="400" cy="680" rx="200" ry="26" fill="url(#shadow)"/>`;
    case "pendant":
      return `<path d="M260 150 C 300 360, 500 360, 540 150" fill="none" stroke="url(#m)" stroke-width="6"/>
        <circle cx="400" cy="380" r="18" fill="none" stroke="url(#m)" stroke-width="8"/>
        <path d="M400 400 C 300 440, 300 600, 400 640 C 500 600, 500 440, 400 400 Z" fill="url(#m2)"/>
        ${gem(400, 520, 40, g || "#ffffff")}
        <ellipse cx="400" cy="690" rx="160" ry="22" fill="url(#shadow)"/>`;
    case "earrings":
      return [300, 500].map((x) => `<circle cx="${x}" cy="250" r="16" fill="url(#m)"/>
          ${variant % 2 ? `<circle cx="${x}" cy="400" r="110" fill="none" stroke="url(#m)" stroke-width="18"/>` : `<path d="M${x} 266 L${x} 360" stroke="url(#m)" stroke-width="8"/><path d="M${x} 360 C ${x - 70} 420, ${x - 50} 540, ${x} 560 C ${x + 50} 540, ${x + 70} 420, ${x} 360 Z" fill="url(#m2)"/>${gem(x, 470, 30, g)}`}`).join("") +
        `<ellipse cx="400" cy="660" rx="230" ry="26" fill="url(#shadow)"/>`;
    case "set":
      return `<path d="M200 150 C 220 460, 580 460, 600 150" fill="none" stroke="url(#m)" stroke-width="10"/>
        <path d="M400 400 l-40 60 l40 80 l40 -80 z" fill="url(#m2)"/>${gem(400, 480, 28, g || "#b3223a")}
        ${[230, 570].map((x) => `<circle cx="${x}" cy="560" r="12" fill="url(#m)"/><path d="M${x} 572 C ${x - 40} 610, ${x - 30} 680, ${x} 690 C ${x + 30} 680, ${x + 40} 610, ${x} 572 Z" fill="url(#m2)"/>`).join("")}`;
    case "amazigh":
      return `<ellipse cx="400" cy="660" rx="240" ry="30" fill="url(#shadow)"/>
        <path d="M400 170 L610 400 L400 630 L190 400 Z" fill="none" stroke="url(#m)" stroke-width="26"/>
        <path d="M400 260 L520 400 L400 540 L280 400 Z" fill="url(#m2)" opacity=".9"/>
        ${[[400, 170], [610, 400], [400, 630], [190, 400]].map(([x, y]) => gem(x, y, 22, g || "#e0664f")).join("")}
        ${gem(400, 400, 40, g || "#3fb5b0")}`;
    default:
      return `<circle cx="400" cy="400" r="150" fill="none" stroke="url(#m)" stroke-width="30"/>`;
  }
}

export async function renderProductImage(kind: string, metal: string, stone: string, variant: number): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  ${defs(metal, variant)}
  <rect width="800" height="800" fill="url(#bg)"/>
  <g transform="rotate(${(variant % 3) * 6 - 6} 400 420)">${shape(kind, stone, variant)}</g>
</svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 85 }).toBuffer();
}

export async function renderBanner(text: string, sub: string): Promise<Buffer> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  ${defs("GOLD_18K", 1)}
  <rect width="1600" height="900" fill="url(#bg)"/>
  <g transform="translate(700 40) scale(1.05)">${shape("necklace", "EMERALD", 1)}</g>
  <g transform="translate(980 380) scale(.55)">${shape("ring", "DIAMOND", 2)}</g>
  <text x="0" y="0" font-size="1" fill="none">${text}${sub}</text>
</svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 85 }).toBuffer();
}

export async function renderLogo(initials: string, hue: number): Promise<Buffer> {
  const colors = ["#2a2826", "#5b4630", "#3d4a3f", "#4a3b45", "#2f3d4c"];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
    <rect width="300" height="300" rx="150" fill="${colors[hue % colors.length]}"/>
    <circle cx="150" cy="150" r="128" fill="none" stroke="#c6a66b" stroke-width="4"/>
    <text x="150" y="178" text-anchor="middle" font-family="Georgia, serif" font-size="92" fill="#e9dbb9" letter-spacing="4">${initials}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).webp({ quality: 90 }).toBuffer();
}
