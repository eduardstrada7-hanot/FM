import { drawGraffiti } from "./graffiti.js";

export const BILL_W = 1400;
export const BILL_H = 640;

export const INK_PRESETS = {
  classic: { label: "Classic green", paper: ["#e7f2d8", "#f4f7ea", "#d5e6c4"], ink: "#1d3b24", accent: "#2f7a3e", band: ["#2f7a3e", "#d7c27a", "#1d3b24", "#8fbf6a"] },
  neon: { label: "Neon glitch", paper: ["#12081f", "#1a1033", "#0b1c2c"], ink: "#f4f0ff", accent: "#ff4fd8", band: ["#ff4fd8", "#3cf0ff", "#b6ff4a", "#7a5cff"] },
  holo: { label: "Holographic foil", paper: ["#f7efe4", "#f3d7ff", "#d7f7ff"], ink: "#2a1848", accent: "#ff4fd8", band: ["#ff4fd8", "#7a5cff", "#3cf0ff", "#b6ff4a", "#ff8a3c"] },
  gold: { label: "Gold leaf", paper: ["#2a2112", "#3a2c14", "#1c160c"], ink: "#ffe7a3", accent: "#f0c14b", band: ["#f0c14b", "#fff1c2", "#b8860b", "#ffe7a3"] },
  chrome: { label: "Chrome", paper: ["#d9dee7", "#f7f9fc", "#b7c0cc"], ink: "#1b2430", accent: "#5c6b7a", band: ["#ffffff", "#9aa7b5", "#e8eef5", "#6d7c8b"] },
  vapor: { label: "Vaporwave", paper: ["#2a1050", "#ff71ce", "#01cdfe"], ink: "#fff6ff", accent: "#05ffa1", band: ["#ff71ce", "#01cdfe", "#b967ff", "#05ffa1"] },
  uv: { label: "Blacklight UV", paper: ["#090414", "#16082a", "#05030c"], ink: "#d7b8ff", accent: "#b6ff4a", band: ["#7a5cff", "#ff4fd8", "#3cf0ff", "#b6ff4a"] },
  mono: { label: "Monochrome", paper: ["#f3f3f3", "#ffffff", "#e4e4e4"], ink: "#161616", accent: "#444444", band: ["#111111", "#777777", "#111111", "#bbbbbb"] },
  blueprint: { label: "Blueprint", paper: ["#0b3a6e", "#0e4c8a", "#082c54"], ink: "#d7ecff", accent: "#7ec8ff", band: ["#7ec8ff", "#ffffff", "#0b3a6e", "#b9dcff"] },
  camo: { label: "Camo", paper: ["#3d4a2a", "#6b7040", "#2a3320"], ink: "#f3f0d8", accent: "#d6c27a", band: ["#6b7040", "#c2b280", "#3d4a2a", "#8a8f55"] },
  night: { label: "Night", paper: ["#12102a", "#1b1640", "#0c1a33"], ink: "#f4f0ff", accent: "#3cf0ff", band: ["#3cf0ff", "#8b5cff", "#ff4fd8", "#ffffff"] },
  lime: { label: "Lime riot", paper: ["#f4ffe8", "#e7ffd0", "#fff6c8"], ink: "#163016", accent: "#3d8b1f", band: ["#b6ff4a", "#3cf0ff", "#ff8a3c", "#ff4fd8"] },
  rose: { label: "Rose gold", paper: ["#3a1d24", "#5a2a32", "#2a1418"], ink: "#ffe4ea", accent: "#f0a3b0", band: ["#f0a3b0", "#ffe4ea", "#c76b7a", "#f7d7c4"] },
  ice: { label: "Ice", paper: ["#e8f6ff", "#f7fcff", "#d3ecfb"], ink: "#12344d", accent: "#1f7aa8", band: ["#7ad7ff", "#ffffff", "#1f7aa8", "#b9ecff"] },
  midnight: { label: "Midnight press", paper: ["#07061a", "#16102e", "#0b1a28"], ink: "#ffe66d", accent: "#3cf0ff", band: ["#3cf0ff", "#ffe66d", "#ff4fd8", "#ffffff"], rare: true },
  candy: { label: "Candy foil", paper: ["#ffe4f6", "#fff4c8", "#d9f7ff"], ink: "#5a1848", accent: "#ff4fd8", band: ["#ff4fd8", "#ffe66d", "#3cf0ff", "#b6ff4a"], rare: true },
};

export const STAMP_CHOICES = [
  { id: "approved", label: "APPROVED" },
  { id: "hodl", label: "HODL" },
  { id: "wagmi", label: "WAGMI" },
  { id: "fm", label: "$FM" },
  { id: "hands", label: "💎🙌" },
  { id: "diamond", label: "DIAMOND HANDS" },
  { id: "dyor", label: "DYOR" },
  { id: "moon", label: "WEN MOON" },
  { id: "bank", label: "NOT A BANK" },
  { id: "joke", label: "SERIOUS JOKE" },
  { id: "print", label: "🖨️" },
  { id: "rocket", label: "🚀" },
  { id: "people", label: "WE THE PEOPLE" },
  { id: "brrr", label: "BRRR", rare: true },
  { id: "streak", label: "ON A STREAK", rare: true },
  { id: "fresh", label: "FRESH INK", rare: true },
  { id: "cash", label: "FUNNY MONEY", pack: "press" },
  { id: "nightshift", label: "NIGHT SHIFT", pack: "press" },
  { id: "hot", label: "HOT OFF PRESS", pack: "press" },
  { id: "smile", label: "SMILE", pack: "party" },
  { id: "party", label: "PARTY NOTE", pack: "party" },
  { id: "confetti", label: "CONFETTI", pack: "party" },
  { id: "star", label: "GOLD STAR", pack: "party" },
  { id: "void", label: "VOID JOKE", pack: "office" },
  { id: "copy", label: "COPY", pack: "office" },
  { id: "paid", label: "PAID IN FUN", pack: "office" },
];

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export const BILL_FONTS = [
  ["fraunces", "Fraunces, serif", "Banknote serif"],
  ["cinzel", "Cinzel, serif", "Engraved"],
  ["rye", "Rye, serif", "Western"],
  ["spray", "'Rubik Spray Paint', sans-serif", "Graffiti"],
  ["pixel", "'Press Start 2P', monospace", "Pixel"],
  ["bangers", "Bangers, sans-serif", "Comic"],
  ["gothic", "UnifrakturMaguntia, serif", "Gothic"],
  ["retro", "Righteous, sans-serif", "Retro"],
  ["mono", "'IBM Plex Mono', monospace", "Mono"],
  ["grotesk", "'Bricolage Grotesque', sans-serif", "Grotesk"],
];

export function billFontStack(id) {
  return (BILL_FONTS.find((item) => item[0] === id) || BILL_FONTS[0])[1];
}

function drawBillText(ctx, text, x, y, font, size, finish, ink, arc) {
  ctx.save();
  ctx.font = `700 ${size}px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const paint = (dx, dy, color) => {
    ctx.fillStyle = color;
    if (!arc) {
      ctx.fillText(text, x + dx, y + dy);
      return;
    }
    const chars = [...text];
    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const total = widths.reduce((sum, width) => sum + width, 0);
    const radius = Math.max(820, total * 2.35);
    let angle = -total / radius / 2;
    ctx.save();
    ctx.translate(x + dx, y + dy + radius);
    chars.forEach((ch, index) => {
      const step = widths[index] / radius;
      angle += step / 2;
      ctx.save();
      ctx.rotate(angle);
      ctx.fillText(ch, 0, -radius);
      ctx.restore();
      angle += step / 2;
    });
    ctx.restore();
  };
  if (finish === "emboss") {
    paint(1.5, 1.5, "rgba(0,0,0,0.35)");
    paint(-1, -1, "rgba(255,255,255,0.55)");
    paint(0, 0, ink.ink);
  } else if (finish === "foil") {
    paint(0, 0, ink.accent);
    paint(-0.6, -0.6, "rgba(255,255,255,0.45)");
  } else {
    paint(0, 0, ink.ink);
  }
  ctx.restore();
}

function fitText(ctx, text, maxWidth, startSize, font) {
  let size = startSize;
  ctx.font = font.replace("{size}", String(size));
  while (size > 16 && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = font.replace("{size}", String(size));
  }
  return size;
}

export function resolveInk(options) {
  const preset = INK_PRESETS[options.ink] || INK_PRESETS.holo;
  if (options.ink !== "custom") return preset;
  return {
    label: "Custom",
    paper: [options.secondary || preset.paper[0], "#ffffff", options.secondary || preset.paper[2]],
    ink: options.primary || preset.ink,
    accent: options.accent || preset.accent,
    band: [options.accent || preset.accent, options.primary || preset.ink, options.secondary || preset.paper[1], options.accent || preset.accent],
  };
}

export function formatDenom(value) {
  const raw = String(value || "100").replace(/[^\d]/g, "") || "100";
  return raw.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function isLuckySerial(serial) {
  const text = String(serial || "").toUpperCase();
  const digits = text.replace(/\D/g, "");
  return text.includes("777") || text.includes("420") || digits === "000001" || (digits.length >= 4 && /^(\d)\1+$/.test(digits));
}

export function billSerial(forceLucky = false) {
  if (forceLucky || Math.random() < 0.04) return "FM-777777";
  const n = Math.floor(Math.random() * 900000 + 100000);
  return `FM-${n}`;
}

export function billId(options) {
  const stable = {
    name: options.name,
    face: options.face,
    denom: options.denom,
    ink: options.ink,
    primary: options.primary,
    secondary: options.secondary,
    accent: options.accent,
    paper: options.paper,
    border: options.border,
    guilloche: options.guilloche,
    guillocheSeed: options.guillocheSeed,
    serial: options.serial,
    seal: options.seal,
    faceMode: options.faceMode,
    faceFilter: options.faceFilter,
    mascot: options.mascot,
    photo: Boolean(options.photo),
    stamps: (options.stamps || []).map((stamp) => [stamp.label, Math.round(stamp.x), Math.round(stamp.y)]),
    graffiti: options.graffiti,
    graffitiStyle: options.graffitiStyle,
    graffitiSeed: options.graffitiSeed,
    graffitiName: options.graffitiName,
    effects: options.effects,
    watermark: options.watermark,
    signature: (options.signature || []).map((stroke) => stroke.length),
  };
  const text = JSON.stringify(stable);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `FM-${(hash >>> 0).toString(36).toUpperCase().padStart(6, "0").slice(0, 6)}`;
}

function drawPaper(ctx, ink, paper, logo, seed) {
  const rand = mulberry32(seed || 1);
  const gradient = ctx.createLinearGradient(0, 0, BILL_W, BILL_H);
  gradient.addColorStop(0, ink.paper[0]);
  gradient.addColorStop(0.5, ink.paper[1] || ink.paper[0]);
  gradient.addColorStop(1, ink.paper[2] || ink.paper[0]);
  roundRect(ctx, 16, 16, BILL_W - 32, BILL_H - 32, 28);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.save();
  roundRect(ctx, 16, 16, BILL_W - 32, BILL_H - 32, 28);
  ctx.clip();

  if (paper === "glitch" && logo) {
    ctx.save();
    ctx.globalAlpha = 0.28;
    for (let y = 16; y < BILL_H - 16; y += 18) {
      const shift = Math.sin(y * 0.08 + seed) * 26;
      ctx.drawImage(logo, 0, (y % logo.height) * 0.2, logo.width, 18, shift, y, BILL_W, 18);
    }
    ctx.restore();
  } else if (logo) {
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.drawImage(logo, (BILL_W - 520) / 2, (BILL_H - 520) / 2, 520, 520);
    ctx.restore();
  }

  if (paper === "aged" || paper === "crumpled" || paper === "burnt") {
    ctx.fillStyle = paper === "burnt" ? "rgba(80, 32, 8, 0.18)" : "rgba(120, 78, 28, 0.12)";
    ctx.fillRect(16, 16, BILL_W - 32, BILL_H - 32);
    for (let i = 0; i < 180; i += 1) {
      ctx.fillStyle = `rgba(70, 40, 10, ${0.04 + rand() * 0.08})`;
      ctx.fillRect(20 + rand() * 1360, 20 + rand() * 600, 1 + rand() * 2, 1 + rand() * 2);
    }
  }

  if (paper === "crumpled") {
    ctx.strokeStyle = "rgba(40, 24, 12, 0.16)";
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 16; i += 1) {
      ctx.beginPath();
      ctx.moveTo(rand() * BILL_W, rand() * BILL_H);
      ctx.lineTo(rand() * BILL_W, rand() * BILL_H);
      ctx.stroke();
    }
  }

  if (paper === "burnt") {
    const burn = ctx.createRadialGradient(BILL_W / 2, BILL_H / 2, 180, BILL_W / 2, BILL_H / 2, 760);
    burn.addColorStop(0, "rgba(0,0,0,0)");
    burn.addColorStop(0.72, "rgba(60, 24, 8, 0.08)");
    burn.addColorStop(1, "rgba(28, 10, 4, 0.72)");
    ctx.fillStyle = burn;
    ctx.fillRect(16, 16, BILL_W - 32, BILL_H - 32);
  }

  if (paper === "foil") {
    const shine = ctx.createLinearGradient(0, 0, BILL_W, BILL_H);
    shine.addColorStop(0, "rgba(255,255,255,0)");
    shine.addColorStop(0.45, "rgba(255,255,255,0.28)");
    shine.addColorStop(0.55, "rgba(255,255,255,0)");
    ctx.fillStyle = shine;
    ctx.fillRect(16, 16, BILL_W - 32, BILL_H - 32);
  }

  ctx.restore();
}

function drawGuilloche(ctx, ink, kind, seed) {
  const rand = mulberry32(seed || 7);
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.1;
  if (kind === "spiro") {
    for (let n = 0; n < 2; n += 1) {
      const R = 120 + rand() * 70;
      const r = 28 + rand() * 36;
      const d = 40 + rand() * 50;
      ctx.beginPath();
      for (let t = 0; t < Math.PI * 2 * 10; t += 0.07) {
        const x = BILL_W / 2 + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t);
        const y = BILL_H / 2 + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t);
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  } else if (kind === "lattice") {
    const tilt = 40 + rand() * 70;
    const gap = 22 + rand() * 12;
    for (let x = 40; x < BILL_W; x += gap) {
      ctx.beginPath();
      ctx.moveTo(x, 64);
      ctx.lineTo(x + tilt, BILL_H - 64);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, BILL_H - 64);
      ctx.lineTo(x + tilt, 64);
      ctx.stroke();
    }
  } else if (kind === "rings") {
    const spin = rand() * 0.8;
    for (let i = 0; i < 12; i += 1) {
      ctx.beginPath();
      ctx.ellipse(BILL_W / 2, BILL_H / 2, 70 + i * 40, 34 + i * 20, spin + i * 0.04, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else {
    const freq = 0.014 + rand() * 0.012;
    for (let i = 0; i < 18; i += 1) {
      ctx.beginPath();
      for (let x = 40; x <= BILL_W - 40; x += 6) {
        const y = BILL_H / 2 + Math.sin(x * freq + i * 0.45 + seed * 0.0001) * (64 + i * 4) + Math.sin(x * 0.041 + i) * 18;
        if (x === 40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBorder(ctx, ink, border) {
  ctx.save();
  ctx.strokeStyle = ink.ink;
  if (border === "ticket") {
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 3;
    roundRect(ctx, 34, 46, BILL_W - 68, BILL_H - 92, 8);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (border === "ornate") {
    ctx.lineWidth = 4;
    roundRect(ctx, 32, 44, BILL_W - 64, BILL_H - 88, 22);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    roundRect(ctx, 44, 56, BILL_W - 88, BILL_H - 112, 16);
    ctx.stroke();
    for (let x = 70; x < BILL_W - 70; x += 36) {
      ctx.beginPath();
      ctx.arc(x, 50, 5, 0, Math.PI * 2);
      ctx.arc(x, BILL_H - 50, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (border === "deco") {
    ctx.lineWidth = 2;
    ctx.strokeRect(40, 52, BILL_W - 80, BILL_H - 104);
    ctx.strokeRect(52, 64, BILL_W - 104, BILL_H - 128);
    ctx.beginPath();
    ctx.moveTo(40, 90);
    ctx.lineTo(78, 52);
    ctx.moveTo(BILL_W - 40, 90);
    ctx.lineTo(BILL_W - 78, 52);
    ctx.moveTo(40, BILL_H - 90);
    ctx.lineTo(78, BILL_H - 52);
    ctx.moveTo(BILL_W - 40, BILL_H - 90);
    ctx.lineTo(BILL_W - 78, BILL_H - 52);
    ctx.stroke();
  } else {
    ctx.lineWidth = 3;
    roundRect(ctx, 36, 48, BILL_W - 72, BILL_H - 96, 18);
    ctx.stroke();
    ctx.lineWidth = 1;
    roundRect(ctx, 46, 58, BILL_W - 92, BILL_H - 116, 14);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSeal(ctx, logo, x, y, size) {
  if (!logo) return;
  ctx.save();
  ctx.drawImage(logo, x - size / 2, y - size / 2, size, size);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 5;
  ctx.strokeRect(x - size / 2, y - size / 2, size, size);
  ctx.restore();
}

function drawMascot(ctx, kind, ink) {
  ctx.save();
  ctx.translate(BILL_W / 2, 292);
  ctx.fillStyle = ink.accent;
  ctx.beginPath();
  ctx.arc(0, 0, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink.ink;
  ctx.strokeStyle = ink.ink;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  if (kind === "diamond") {
    ctx.beginPath();
    ctx.moveTo(0, -28);
    ctx.lineTo(26, 0);
    ctx.lineTo(0, 28);
    ctx.lineTo(-26, 0);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "wink") {
    ctx.beginPath();
    ctx.arc(-16, -8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -8);
    ctx.lineTo(24, -8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 10, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (kind === "coin") {
    ctx.strokeStyle = ink.ink;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = "800 28px 'Bricolage Grotesque', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$FM", 0, 2);
  } else {
    ctx.beginPath();
    ctx.arc(-16, -8, 6, 0, Math.PI * 2);
    ctx.arc(16, -8, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 8, 18, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }
  ctx.restore();
}

function coverDraw(ctx, image, size, crop = {}) {
  const zoom = Math.max(1, Math.min(4, Number(crop.zoom) || 1));
  const rotate = ((Number(crop.rotate) || 0) * Math.PI) / 180;
  const panX = Math.max(-1, Math.min(1, Number(crop.panX) || 0));
  const panY = Math.max(-1, Math.min(1, Number(crop.panY) || 0));
  const scale = Math.max(size / image.width, size / image.height) * zoom;
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.save();
  ctx.translate(size / 2 + panX * size * 0.5, size / 2 + panY * size * 0.5);
  ctx.rotate(rotate);
  ctx.drawImage(image, -w / 2, -h / 2, w, h);
  ctx.restore();
}

function hexToRgb(hex) {
  const value = String(hex || "#221133").replace("#", "");
  const full = value.length === 3 ? value.split("").map((ch) => ch + ch).join("") : value.padEnd(6, "0");
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

function luminance(rgb) {
  return rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
}

function duotonePair(ink) {
  let shadow = hexToRgb(ink.ink);
  let highlight = hexToRgb(ink.accent);
  if (Math.abs(luminance(shadow) - luminance(highlight)) < 72) {
    highlight = hexToRgb(ink.paper?.[1] || ink.paper?.[0] || "#f7f3ea");
  }
  if (luminance(shadow) > luminance(highlight)) {
    const swap = shadow;
    shadow = highlight;
    highlight = swap;
  }
  if (luminance(shadow) > 88) shadow = shadow.map((channel) => Math.round(channel * 0.32));
  if (luminance(highlight) < 168) highlight = highlight.map((channel) => Math.min(255, Math.round(channel + (255 - channel) * 0.45)));
  return [shadow, highlight];
}

export function processFace(image, filter, ink, crop) {
  const size = 440;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = ink.paper?.[0] || "#f4efe6";
  ctx.fillRect(0, 0, size, size);
  coverDraw(ctx, image, size, crop);
  const frame = ctx.getImageData(0, 0, size, size);
  const data = frame.data;
  const primary = ink.ink;
  const [dark, light] = duotonePair(ink);
  for (let i = 0; i < data.length; i += 4) {
    const gray = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
    if (filter === "engrave") {
      const tone = gray > 210 ? 232 : gray > 160 ? 168 : gray > 100 ? 104 : gray > 50 ? 56 : 24;
      data[i] = data[i + 1] = data[i + 2] = tone;
    } else if (filter === "duotone") {
      const t = Math.min(1, Math.max(0, (gray - 18) / 210));
      data[i] = dark[0] + (light[0] - dark[0]) * t;
      data[i + 1] = dark[1] + (light[1] - dark[1]) * t;
      data[i + 2] = dark[2] + (light[2] - dark[2]) * t;
    } else if (filter === "pixel") {
      // handled below
    } else if (filter === "halftone") {
      data[i] = data[i + 1] = data[i + 2] = gray;
    }
  }
  ctx.putImageData(frame, 0, 0);
  if (filter === "pixel") {
    const small = document.createElement("canvas");
    small.width = 28;
    small.height = 28;
    const sctx = small.getContext("2d");
    sctx.imageSmoothingEnabled = false;
    sctx.drawImage(canvas, 0, 0, 28, 28);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = ink.paper?.[0] || "#f4efe6";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(small, 0, 0, size, size);
  }
  if (filter === "halftone") {
    const src = ctx.getImageData(0, 0, size, size);
    ctx.fillStyle = ink.paper?.[0] || "#f4efe6";
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = primary;
    for (let y = 0; y < size; y += 6) {
      for (let x = 0; x < size; x += 6) {
        const i = (y * size + x) * 4;
        const gray = src.data[i];
        const r = (1 - gray / 255) * 3.2;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return canvas;
}

function drawFaceArt(ctx, logo, options, ink) {
  if (options.faceMode === "photo" && options.photo) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(BILL_W / 2, 292, 78, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = ink.paper[1] || ink.paper[0];
    ctx.fillRect(BILL_W / 2 - 78, 214, 156, 156);
    ctx.drawImage(options.photo, BILL_W / 2 - 78, 214, 156, 156);
    ctx.restore();
    ctx.strokeStyle = ink.ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(BILL_W / 2, 292, 78, 0, Math.PI * 2);
    ctx.stroke();
  } else if (options.faceMode === "mascot") {
    drawMascot(ctx, options.mascot || "grin", ink);
  } else if (options.faceMode === "logo" && logo) {
    drawSeal(ctx, logo, BILL_W / 2, 292, 150);
  }
}

function drawStamps(ctx, stamps, ink) {
  (stamps || []).forEach((stamp) => {
    ctx.save();
    ctx.translate(stamp.x, stamp.y);
    ctx.rotate(stamp.rot || -0.2);
    ctx.strokeStyle = ink.accent;
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 4;
    ctx.font = "800 28px 'Bricolage Grotesque', sans-serif";
    const width = Math.max(120, ctx.measureText(stamp.label).width + 28);
    ctx.strokeRect(-width / 2, -24, width, 48);
    ctx.fillStyle = ink.accent;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stamp.label, 0, 1);
    ctx.restore();
  });
}

function drawSignature(ctx, strokes, ink) {
  if (!strokes?.length) return;
  ctx.save();
  ctx.strokeStyle = ink.ink;
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  strokes.forEach((stroke) => {
    if (stroke.length < 2) return;
    ctx.beginPath();
    stroke.forEach((point, index) => {
      const x = 980 + point.x * 280;
      const y = 500 + point.y * 70;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
  ctx.restore();
}

function applyHalftone(ctx) {
  const src = ctx.getImageData(0, 0, BILL_W, BILL_H);
  ctx.save();
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = "#111111";
  for (let y = 20; y < BILL_H - 20; y += 8) {
    for (let x = 20; x < BILL_W - 20; x += 8) {
      const i = (y * BILL_W + x) * 4;
      const gray = src.data[i] * 0.3 + src.data[i + 1] * 0.59 + src.data[i + 2] * 0.11;
      const r = (1 - gray / 255) * 2.8;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  ctx.restore();
}

function applyGlitch(ctx) {
  const slice = ctx.getImageData(0, 180, BILL_W, 80);
  ctx.putImageData(slice, 12, 180);
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  ctx.globalAlpha = 0.28;
  ctx.drawImage(ctx.canvas, 8, 0);
  ctx.fillStyle = "rgba(255,0,80,0.16)";
  ctx.fillRect(10, 0, BILL_W, BILL_H);
  ctx.fillStyle = "rgba(0,220,255,0.16)";
  ctx.fillRect(-10, 0, BILL_W, BILL_H);
  ctx.restore();
}

export function renderBill(canvas, logo, options) {
  const ctx = canvas.getContext("2d");
  const ink = resolveInk(options);
  const name = (options.name || "WE THE PEOPLE").trim() || "WE THE PEOPLE";
  const face = (options.face || "IN FUN WE TRUST").trim() || "IN FUN WE TRUST";
  const graffitiName = (options.graffitiName || "").trim() || name;
  const denom = formatDenom(options.denom || "100");
  const serial = (options.serial || "FM-000000").trim() || "FM-000000";
  const effects = options.effects || {};

  canvas.width = BILL_W;
  canvas.height = BILL_H;
  ctx.clearRect(0, 0, BILL_W, BILL_H);

  drawPaper(ctx, ink, options.paper || "crisp", logo, options.guillocheSeed || 1);

  ctx.save();
  roundRect(ctx, 16, 16, BILL_W - 32, BILL_H - 32, 28);
  ctx.clip();

  drawGuilloche(ctx, ink.ink, options.guilloche || "wave", options.guillocheSeed || 1);

  const band = ctx.createLinearGradient(0, 0, BILL_W, 0);
  ink.band.forEach((color, i) => band.addColorStop(i / Math.max(1, ink.band.length - 1), color));
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = band;
  ctx.fillRect(16, 16, BILL_W - 32, 18);
  ctx.fillRect(16, BILL_H - 34, BILL_W - 32, 18);
  ctx.globalAlpha = 1;

  drawBorder(ctx, ink, options.border || "classic");

  const seal = options.seal || "both";
  if (logo && (seal === "both" || seal === "left")) drawSeal(ctx, logo, 168, 320, 168);
  if (logo && (seal === "both" || seal === "right")) drawSeal(ctx, logo, 1232, 320, 168);
  if (logo && seal === "corners") {
    drawSeal(ctx, logo, 118, 248, 72);
    drawSeal(ctx, logo, 1282, 248, 72);
    drawSeal(ctx, logo, 118, 430, 72);
    drawSeal(ctx, logo, 1282, 430, 72);
  }

  drawFaceArt(ctx, logo, options, ink);

  ctx.fillStyle = ink.ink;
  ctx.textAlign = "center";
  ctx.font = "700 28px 'IBM Plex Mono', monospace";
  ctx.fillText("FUNYMUNY  ·  WE THE PEOPLE'S MONEY PRINTER", BILL_W / 2, 108);

  ctx.font = "700 22px 'IBM Plex Mono', monospace";
  ctx.fillStyle = ink.accent;
  ctx.fillText("SATIRICAL MEME NOTE  ·  NOT LEGAL TENDER", BILL_W / 2, 142);

  const portrait = (options.faceMode === "photo" && options.photo) || options.faceMode === "mascot" || options.faceMode === "logo";
  const nameFont = billFontStack(options.nameFont);
  const faceFont = billFontStack(options.faceFont || "mono");
  const finish = options.textFinish || "flat";
  ctx.fillStyle = ink.ink;
  const nameSize = fitText(ctx, name.toUpperCase(), portrait ? 620 : 760, portrait ? 48 : 64, `700 {size}px ${nameFont}`);
  drawBillText(ctx, name.toUpperCase(), BILL_W / 2, portrait ? 430 : 300, nameFont, nameSize, finish, ink, Boolean(options.nameArc));

  if (!portrait) {
    const faceSize = fitText(ctx, face.toUpperCase(), 760, 32, `600 {size}px ${faceFont}`);
    drawBillText(ctx, face.toUpperCase(), BILL_W / 2, 352, faceFont, faceSize, finish, ink, Boolean(options.faceArc));
  } else {
    drawBillText(ctx, face.toUpperCase(), BILL_W / 2, 462, faceFont, 20, finish, ink, Boolean(options.faceArc));
  }

  ctx.font = "800 72px 'Bricolage Grotesque', sans-serif";
  ctx.fillStyle = ink.accent;
  const denomSize = fitText(ctx, denom, 200, denom.length > 6 ? 42 : 72, "800 {size}px 'Bricolage Grotesque', sans-serif");
  ctx.font = `800 ${denomSize}px 'Bricolage Grotesque', sans-serif`;
  ctx.fillText(denom, 168, 150);
  ctx.fillText(denom, 1232, 530);

  ctx.fillStyle = ink.ink;
  ctx.font = "700 28px 'Bricolage Grotesque', sans-serif";
  ctx.fillText("$FM", 168, 188);
  ctx.fillText("$FM", 1232, 568);

  ctx.font = "600 20px 'IBM Plex Mono', monospace";
  const serialY = portrait ? 488 : 424;
  const luckyY = portrait ? 512 : 448;
  ctx.fillText(serial, BILL_W / 2, serialY);
  if (isLuckySerial(serial)) {
    ctx.fillStyle = ink.accent;
    ctx.font = "800 18px 'Bricolage Grotesque', sans-serif";
    ctx.fillText("LUCKY SERIAL", BILL_W / 2, luckyY);
    ctx.fillStyle = ink.ink;
  }
  ctx.font = "600 18px 'IBM Plex Mono', monospace";
  ctx.fillText("FUNNY MONEY  ·  SERIOUS MISSION  ·  DYOR", BILL_W / 2, 542);
  ctx.font = "700 20px 'Bricolage Grotesque', sans-serif";
  ctx.fillText(options.billId || billId(options), BILL_W / 2, 568);

  const layers = Array.isArray(options.layerOrder) && options.layerOrder.length
    ? options.layerOrder
    : ["graffiti", "signature", "stamps", "watermark"];
  layers.forEach((layer) => {
    if (layer === "graffiti" && options.graffiti) {
      drawGraffiti(ctx, {
        name: graffitiName,
        style: options.graffitiStyle,
        seed: options.graffitiSeed,
      });
      ctx.fillStyle = ink.ink;
      ctx.textAlign = "center";
      ctx.font = "600 20px 'IBM Plex Mono', monospace";
      ctx.fillText(serial, BILL_W / 2, serialY);
      ctx.font = "700 20px 'Bricolage Grotesque', sans-serif";
      ctx.fillText(options.billId || billId(options), BILL_W / 2, 568);
    }
    if (layer === "signature") drawSignature(ctx, options.signature, ink);
    if (layer === "stamps") drawStamps(ctx, options.stamps, ink);
    if (layer === "watermark" && effects.watermark) {
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = ink.ink;
      ctx.font = "800 92px 'Bricolage Grotesque', sans-serif";
      ctx.translate(BILL_W / 2, BILL_H / 2);
      ctx.rotate(-0.3);
      ctx.fillText(options.watermark || "FUNYMUNY", 0, 0);
      ctx.restore();
    }
  });

  if (effects.holo) {
    const shimmer = ctx.createLinearGradient(0, 0, BILL_W, BILL_H);
    shimmer.addColorStop(0, "rgba(255,79,216,0.18)");
    shimmer.addColorStop(0.28, "rgba(60,240,255,0.16)");
    shimmer.addColorStop(0.55, "rgba(255,255,255,0.2)");
    shimmer.addColorStop(0.78, "rgba(182,255,74,0.14)");
    shimmer.addColorStop(1, "rgba(255,138,60,0.18)");
    ctx.fillStyle = shimmer;
    ctx.fillRect(16, 16, BILL_W - 32, BILL_H - 32);
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = "#ffffff";
    for (let x = -80; x < BILL_W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, 16);
      ctx.lineTo(x + 36, 16);
      ctx.lineTo(x + 160, BILL_H - 16);
      ctx.lineTo(x + 124, BILL_H - 16);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  if (effects.halftone) applyHalftone(ctx);
  if (effects.glitch) applyGlitch(ctx);

  ctx.restore();
}

export function downloadCanvas(canvas, filename) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Could not make the bill image"));
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      resolve(blob);
    }, "image/png");
  });
}
