const PALETTE = ["#ff4fd8", "#3cf0ff", "#b6ff4a", "#ff8a3c", "#7a5cff", "#ffe66d", "#ff6ad5", "#ffffff"];

export const GRAFFITI_STYLES = {
  spray: { font: "Rubik Spray Paint", weight: "400", drips: 2, overspray: 46, outline: true },
  drip: { font: "Rubik Wet Paint", weight: "400", drips: 7, overspray: 28, outline: false },
  marker: { font: "Permanent Marker", weight: "400", drips: 1, overspray: 12, outline: true },
  throwie: { font: "Sedgwick Ave Display", weight: "400", drips: 4, overspray: 34, outline: true },
  wild: { font: "Rock Salt", weight: "400", drips: 3, overspray: 22, outline: true },
  bubble: { font: "Sedgwick Ave Display", weight: "400", drips: 0, overspray: 10, outline: true },
  stencil: { font: "IBM Plex Mono", weight: "600", drips: 0, overspray: 8, outline: false },
  ghost: { font: "Permanent Marker", weight: "400", drips: 1, overspray: 16, outline: true },
  chrome: { font: "IBM Plex Mono", weight: "600", drips: 0, overspray: 6, outline: true },
  goldtag: { font: "Permanent Marker", weight: "400", drips: 2, overspray: 18, outline: true },
};

function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, list) {
  return list[Math.floor(rand() * list.length)];
}

function drip(ctx, x, y, color, rand, scale) {
  const len = (16 + rand() * 54) * scale;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = (2.2 + rand() * 3.4) * scale;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + (rand() - 0.5) * 10, y + len * 0.55, x + (rand() - 0.5) * 4, y + len);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y + len, (2.2 + rand() * 2.4) * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function overspray(ctx, x, y, w, h, color, rand, count) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    ctx.globalAlpha = 0.12 + rand() * 0.38;
    const px = x + (rand() - 0.5) * w * 1.35;
    const py = y + (rand() - 0.5) * h * 1.5;
    const r = 0.6 + rand() * 2.4;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawGraffiti(ctx, options) {
  const name = (options.name || "").trim();
  if (!name) return;
  const style = GRAFFITI_STYLES[options.style] || GRAFFITI_STYLES.spray;
  const rand = mulberry32(options.seed || 1);
  const label = name.toUpperCase();
  const tags = 11 + Math.floor(rand() * 5);

  ctx.save();
  for (let i = 0; i < tags; i += 1) {
    const size = 34 + rand() * 78;
    const x = 90 + rand() * 1220;
    const y = 90 + rand() * 470;
    const angle = ((rand() - 0.5) * 56 * Math.PI) / 180;
    const color = pick(rand, PALETTE);
    const alt = pick(rand, PALETTE);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `${style.weight} ${size}px "${style.font}", "Permanent Marker", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const width = Math.max(ctx.measureText(label).width, size);
    if (style.overspray) overspray(ctx, 0, 0, width, size, color, rand, style.overspray);
    ctx.lineJoin = "round";
    ctx.miterLimit = 2;
    if (options.style === "stencil") {
      ctx.fillStyle = color;
      ctx.fillRect(-width / 2 - 10, -size * 0.55, width + 20, size * 1.15);
      ctx.fillStyle = "#120c1c";
      ctx.fillText(label, 0, 0);
    } else if (options.style === "ghost") {
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = Math.max(3, size * 0.08);
      ctx.strokeStyle = "#ffffff";
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = "rgba(255,255,255,0.18)";
      ctx.fillText(label, 0, 0);
      ctx.globalAlpha = 1;
    } else if (options.style === "bubble") {
      ctx.lineWidth = Math.max(10, size * 0.28);
      ctx.strokeStyle = alt;
      ctx.strokeText(label, 0, 0);
      ctx.fillStyle = color;
      ctx.fillText(label, 0, 0);
    } else {
      const chrome = options.style === "chrome";
      const gold = options.style === "goldtag";
      if (style.outline) {
        ctx.lineWidth = Math.max(4, size * (options.style === "wild" ? 0.18 : chrome || gold ? 0.16 : 0.12));
        ctx.strokeStyle = chrome ? "#1b2430" : gold ? "#7a4b00" : alt;
        ctx.strokeText(label, 0, 0);
      }
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = chrome ? "#f4f7fb" : gold ? "#ffd76a" : color;
      ctx.fillText(label, 0, 0);
      ctx.globalAlpha = 1;
    }
    const drips = style.drips + Math.floor(rand() * 3);
    for (let d = 0; d < drips; d += 1) {
      drip(ctx, (rand() - 0.5) * width * 0.8, size * 0.28, color, rand, size / 64);
    }
    ctx.restore();
  }

  // A couple of wild tags in the spare marker faces, still the same name.
  for (let i = 0; i < 3; i += 1) {
    const size = 28 + rand() * 26;
    ctx.save();
    ctx.translate(160 + rand() * 1080, 120 + rand() * 400);
    ctx.rotate(((rand() - 0.5) * 40 * Math.PI) / 180);
    ctx.font = `400 ${size}px "Rock Salt", "Permanent Marker", sans-serif`;
    ctx.fillStyle = pick(rand, PALETTE);
    ctx.textAlign = "center";
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

export async function loadGraffitiFonts() {
  const faces = [
    "64px 'Rubik Spray Paint'",
    "64px 'Rubik Wet Paint'",
    "64px 'Permanent Marker'",
    "64px 'Sedgwick Ave Display'",
    "48px 'Rock Salt'",
  ];
  await Promise.all(faces.map((face) => document.fonts.load(face).catch(() => [])));
}
