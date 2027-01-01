import { drawGraffiti } from "./graffiti.js";

const BILL_W = 1400;
const BILL_H = 640;

const INKS = {
  holo: {
    paper: ["#f7efe4", "#f3d7ff", "#d7f7ff"],
    ink: "#2a1848",
    accent: "#ff4fd8",
    band: ["#ff4fd8", "#7a5cff", "#3cf0ff", "#b6ff4a", "#ff8a3c"],
  },
  night: {
    paper: ["#12102a", "#1b1640", "#0c1a33"],
    ink: "#f4f0ff",
    accent: "#3cf0ff",
    band: ["#3cf0ff", "#8b5cff", "#ff4fd8", "#ffffff", "#3cf0ff"],
  },
  lime: {
    paper: ["#f4ffe8", "#e7ffd0", "#fff6c8"],
    ink: "#163016",
    accent: "#3d8b1f",
    band: ["#b6ff4a", "#3cf0ff", "#ff8a3c", "#ff4fd8", "#b6ff4a"],
  },
};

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

function drawGuilloche(ctx, ink, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 18; i += 1) {
    ctx.beginPath();
    for (let x = 40; x <= BILL_W - 40; x += 6) {
      const y =
        BILL_H / 2 +
        Math.sin(x * 0.018 + i * 0.45) * (70 + i * 4) +
        Math.sin(x * 0.041 + i) * 18;
      if (x === 40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawCoin(ctx, logo, cx, cy, r) {
  const size = r * 2;
  ctx.save();
  ctx.drawImage(logo, cx - r, cy - r, size, size);
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 6;
  ctx.strokeRect(cx - r, cy - r, size, size);
  ctx.restore();
}

function fitText(ctx, text, maxWidth, startSize, font) {
  let size = startSize;
  ctx.font = font.replace("{size}", String(size));
  while (size > 18 && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = font.replace("{size}", String(size));
  }
  return size;
}

export function renderBill(canvas, logo, options) {
  const ctx = canvas.getContext("2d");
  const ink = INKS[options.ink] || INKS.holo;
  const name = (options.name || "WE THE PEOPLE").trim() || "WE THE PEOPLE";
  const face = (options.face || "IN FUN WE TRUST").trim() || "IN FUN WE TRUST";
  const graffitiName = (options.graffitiName || "").trim() || name;
  const denom = String(options.denom || "100");
  const serial = options.serial || "FM-000000";

  canvas.width = BILL_W;
  canvas.height = BILL_H;
  ctx.clearRect(0, 0, BILL_W, BILL_H);

  const paper = ctx.createLinearGradient(0, 0, BILL_W, BILL_H);
  paper.addColorStop(0, ink.paper[0]);
  paper.addColorStop(0.5, ink.paper[1]);
  paper.addColorStop(1, ink.paper[2]);
  roundRect(ctx, 16, 16, BILL_W - 32, BILL_H - 32, 28);
  ctx.fillStyle = paper;
  ctx.fill();

  ctx.save();
  roundRect(ctx, 16, 16, BILL_W - 32, BILL_H - 32, 28);
  ctx.clip();

  if (logo) {
    const side = 520;
    ctx.save();
    ctx.globalAlpha = options.ink === "night" ? 0.22 : 0.14;
    ctx.drawImage(logo, (BILL_W - side) / 2, (BILL_H - side) / 2, side, side);
    ctx.restore();
  }

  drawGuilloche(ctx, ink.ink, options.ink === "night" ? 0.22 : 0.16);

  const band = ctx.createLinearGradient(0, 0, BILL_W, 0);
  ink.band.forEach((color, i) => band.addColorStop(i / (ink.band.length - 1), color));
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = band;
  ctx.fillRect(16, 16, BILL_W - 32, 18);
  ctx.fillRect(16, BILL_H - 34, BILL_W - 32, 18);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = ink.ink;
  ctx.lineWidth = 3;
  roundRect(ctx, 36, 48, BILL_W - 72, BILL_H - 96, 18);
  ctx.stroke();
  ctx.lineWidth = 1;
  roundRect(ctx, 46, 58, BILL_W - 92, BILL_H - 116, 14);
  ctx.stroke();

  if (logo) {
    drawCoin(ctx, logo, 168, 320, 92);
    drawCoin(ctx, logo, 1232, 320, 92);
  }

  ctx.fillStyle = ink.ink;
  ctx.textAlign = "center";
  ctx.font = "700 28px 'IBM Plex Mono', monospace";
  ctx.fillText("FUNYMUNY  ·  WE THE PEOPLE'S MONEY PRINTER", BILL_W / 2, 108);

  ctx.font = "700 22px 'IBM Plex Mono', monospace";
  ctx.fillStyle = ink.accent;
  ctx.fillText("SATIRICAL MEME NOTE  ·  NOT LEGAL TENDER", BILL_W / 2, 142);

  ctx.fillStyle = ink.ink;
  const nameSize = fitText(ctx, name.toUpperCase(), 760, 64, "700 {size}px Fraunces, serif");
  ctx.font = `700 ${nameSize}px Fraunces, serif`;
  ctx.fillText(name.toUpperCase(), BILL_W / 2, 300);

  const faceSize = fitText(ctx, face.toUpperCase(), 760, 32, "600 {size}px 'IBM Plex Mono', monospace");
  ctx.font = `600 ${faceSize}px 'IBM Plex Mono', monospace`;
  ctx.fillText(face.toUpperCase(), BILL_W / 2, 352);

  ctx.font = "800 92px 'Bricolage Grotesque', sans-serif";
  ctx.fillStyle = ink.accent;
  ctx.fillText(denom, 168, 150);
  ctx.fillText(denom, 1232, 530);

  ctx.fillStyle = ink.ink;
  ctx.font = "700 28px 'Bricolage Grotesque', sans-serif";
  ctx.fillText("$FM", 168, 188);
  ctx.fillText("$FM", 1232, 568);

  ctx.font = "600 20px 'IBM Plex Mono', monospace";
  ctx.fillText(serial, BILL_W / 2, 430);
  ctx.font = "600 18px 'IBM Plex Mono', monospace";
  ctx.fillText("FUNNY MONEY  ·  SERIOUS MISSION  ·  DYOR", BILL_W / 2, 500);
  ctx.font = "700 26px 'Bricolage Grotesque', sans-serif";
  ctx.fillText("FUNYMUNY", BILL_W / 2, 548);

  if (options.graffiti) {
    drawGraffiti(ctx, {
      name: graffitiName,
      style: options.graffitiStyle,
      seed: options.graffitiSeed,
    });
    ctx.fillStyle = ink.ink;
    ctx.textAlign = "center";
    ctx.font = "600 20px 'IBM Plex Mono', monospace";
    ctx.fillText(serial, BILL_W / 2, 430);
  }

  ctx.restore();
}

export function billSerial() {
  const n = Math.floor(Math.random() * 900000 + 100000);
  return `FM-${n}`;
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
