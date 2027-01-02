import { blip, isMuted, setMuted } from "./spin-wheel.js";

const BEST_KEY = "funymuny-press-best";
const STAGE_SECONDS = 18;
const STAGES = [
  { id: "night", name: "Night press", sky: ["#1a1440", "#0b0820"], spawn: 0.48, rug: 0.16 },
  { id: "storm", name: "Money Storm", sky: ["#12324a", "#071820"], spawn: 0.28, rug: 0.1 },
  { id: "rug", name: "Rug Pull wave", sky: ["#3a1428", "#140814"], spawn: 0.34, rug: 0.38 },
];
const UPGRADES = [
  { id: "wide", label: "Wider wallet" },
  { id: "magnet", label: "Start with magnet" },
  { id: "slow", label: "Slower rugs" },
];
const MAX_PARTICLES = 90;

function aerScore(caught, gold, power) {
  return Math.min(3600, caught * 40 + gold * 80 + power * 50);
}

function readBest() {
  try {
    const value = Number(localStorage.getItem(BEST_KEY) || "0");
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  } catch {
    return 0;
  }
}

function writeBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // Private mode can block storage. The round still counts on screen.
  }
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

export function mountPressGame({ logo, reducedMotion, shareHref, onCatch, onRound, onRoundStart }) {
  const root = document.getElementById("pressGame");
  const canvas = document.getElementById("pressCanvas");
  const stage = document.getElementById("pressStage");
  if (!root || !canvas || !stage) return;

  const scoreEl = document.getElementById("pressScore");
  const timeEl = document.getElementById("pressTime");
  const comboEl = document.getElementById("pressCombo");
  const bestEl = document.getElementById("pressBest");
  const comboFill = document.getElementById("pressComboFill");
  const powerEl = document.getElementById("pressPower");
  const startEl = document.getElementById("pressStart");
  const overEl = document.getElementById("pressOver");
  const countEl = document.getElementById("pressCount");
  const countNum = document.getElementById("pressCountNum");
  const pauseEl = document.getElementById("pressPause");
  const finalEl = document.getElementById("pressFinal");
  const shareEl = document.getElementById("pressShare");
  const statusEl = document.getElementById("pressStatus");

  const ctx = canvas.getContext("2d", { alpha: false });
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 860;
  const maxBills = coarse ? 16 : 22;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let bills = [];
  let pops = [];
  let particles = [];
  let score = 0;
  let combo = 0;
  let bestCombo = 0;
  let caught = 0;
  let goldCaught = 0;
  let powerCaught = 0;
  let playedMs = 0;
  let best = readBest();
  let timeLeft = STAGE_SECONDS;
  let stageIndex = 0;
  let upgrade = "";
  let wide = 0;
  let slowRugs = false;
  let phase = "idle";
  let countdown = 0;
  let visible = true;
  let pageHidden = document.hidden;
  let raf = 0;
  let last = 0;
  let spawnWait = 0;
  let walletX = 0;
  let pointerX = 0;
  let pointerDown = false;
  let shake = 0;
  let magnet = 0;
  let slowmo = 0;
  let doubled = 0;
  let flash = 0;

  bestEl.textContent = String(best);
  timeEl.textContent = String(STAGE_SECONDS);
  const muteBtn = document.getElementById("pressMute");
  const stageEl = document.getElementById("pressStageName");
  const upgradeEl = document.getElementById("pressUpgrade");
  if (muteBtn) muteBtn.textContent = isMuted() ? "Unmute" : "Mute";

  function multiplier() {
    return Math.min(5, 1 + Math.floor(combo / 3));
  }

  function progress() {
    return clamp(stageIndex / STAGES.length + (1 - timeLeft / STAGE_SECONDS) / STAGES.length, 0, 1);
  }

  function paintHud() {
    score = aerScore(caught, goldCaught, powerCaught);
    scoreEl.textContent = String(score);
    timeEl.textContent = String(Math.max(0, Math.ceil(timeLeft)));
    comboEl.textContent = `x${multiplier()}`;
    bestEl.textContent = String(best);
    if (stageEl) stageEl.textContent = STAGES[stageIndex]?.name || "Night press";
    if (comboFill) comboFill.style.width = `${((combo % 3) / 3) * 100}%`;
    if (powerEl) {
      const bits = [];
      if (magnet > 0) bits.push(`Magnet ${magnet.toFixed(1)}s`);
      if (slowmo > 0) bits.push(`Slow-mo ${slowmo.toFixed(1)}s`);
      if (doubled > 0) bits.push(`Wide catch ${doubled.toFixed(1)}s`);
      powerEl.textContent = bits.join(" · ") || "No power-up";
      powerEl.classList.toggle("hot", bits.length > 0);
    }
  }

  function resize() {
    const nextW = Math.max(280, Math.floor(stage.clientWidth));
    const nextH = Math.max(320, Math.floor(stage.clientHeight));
    const ratio = walletX && width ? walletX / width : 0.5;
    width = nextW;
    height = nextH;
    dpr = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    walletX = clamp(ratio * width, coarse ? 72 : 56, width - (coarse ? 72 : 56));
    pointerX = walletX;
    draw();
  }

  function walletBox() {
    const w = (coarse ? 148 : 108) + wide + (doubled > 0 ? 28 : 0);
    const h = coarse ? 68 : 56;
    return { x: walletX - w / 2, y: height - h - 14, w, h };
  }

  function maxFallers() {
    return maxBills;
  }

  function spawn() {
    if (bills.length >= maxFallers()) return;
    const ramp = progress();
    const stage = STAGES[stageIndex] || STAGES[0];
    const roll = Math.random();
    let kind = "bill";
    if (roll < 0.08 + ramp * 0.04) kind = "gold";
    else if (roll < stage.rug + ramp * 0.08) kind = "rug";
    else if (roll < stage.rug + 0.1) kind = Math.random() < 0.34 ? "magnet" : Math.random() < 0.5 ? "slow" : "double";
    const power = kind === "magnet" || kind === "slow" || kind === "double";
    const size = kind === "gold" ? (coarse ? 80 : 104) : power ? (coarse ? 58 : 72) : coarse ? 74 : 96;
    const base = reducedMotion ? 36 : 108;
    const rugSlow = slowRugs && kind === "rug" ? 0.62 : 1;
    const speed = (base + Math.random() * (reducedMotion ? 18 : 70) + ramp * (reducedMotion ? 18 : 150)) * (kind === "gold" ? 0.92 : 1) * rugSlow;
    bills.push({
      kind,
      x: 18 + Math.random() * Math.max(20, width - size - 36),
      y: -size - rand(0, 90),
      w: size,
      h: power ? size : Math.round(size * 0.54),
      vy: speed,
      vx: reducedMotion ? 0 : rand(-18, 18),
      rot: reducedMotion ? 0 : rand(-0.4, 0.4),
      spin: reducedMotion ? 0 : rand(-1.1, 1.1),
      sway: rand(0, Math.PI * 2),
      swaySpeed: rand(1.4, 2.6),
      flip: rand(0, Math.PI * 2),
      flipSpeed: reducedMotion ? 0.6 : rand(1.8, 3.4),
      caught: false,
    });
  }

  function pop(x, y, text, color) {
    pops.push({ x, y, text, color, life: 1.05, max: 1.05 });
  }

  function burst(x, y, color, count) {
    const n = reducedMotion ? Math.min(6, count) : count;
    for (let i = 0; i < n && particles.length < MAX_PARTICLES; i += 1) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(40, 180);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 30,
        life: rand(0.35, 0.7),
        max: 0.7,
        size: rand(2, 5),
        color,
      });
    }
  }

  function bumpShake(amount) {
    if (reducedMotion) return;
    shake = Math.max(shake, amount);
  }

  function catchBill(bill) {
    if (bill.caught || phase !== "playing") return;
    bill.caught = true;
    const cx = bill.x + bill.w / 2;
    const cy = bill.y + bill.h / 2;
    if (bill.kind === "rug") {
      combo = 0;
      blip(140, 0.08);
      pop(cx, cy, "RUG", "#ff8a3c");
      burst(cx, cy, "#ff8a3c", 14);
      bumpShake(7);
      flash = 0.18;
      statusEl.textContent = "That one was a rug. Combo gone. The printer is not sorry.";
    } else if (bill.kind === "magnet" || bill.kind === "slow" || bill.kind === "double") {
      if (bill.kind === "magnet") magnet = 6;
      if (bill.kind === "slow") slowmo = 5;
      if (bill.kind === "double") doubled = 6;
      const label = bill.kind === "magnet" ? "MAGNET" : bill.kind === "slow" ? "SLOW-MO" : "WIDE";
      powerCaught += 1;
      blip(720, 0.07, "triangle");
      pop(cx, cy, label, "#3cf0ff");
      burst(cx, cy, "#3cf0ff", 16);
      statusEl.textContent = `${label} is on. Still not a payout.`;
      onCatch?.({ kind: bill.kind, caught, gold: goldCaught, power: powerCaught, score, combo: multiplier() });
    } else {
      combo += 1;
      bestCombo = Math.max(bestCombo, combo);
      caught += 1;
      if (bill.kind === "gold") goldCaught += 1;
      const gained = bill.kind === "gold" ? 120 : 40;
      blip(bill.kind === "gold" ? 880 : 520, 0.05);
      pop(cx, cy, `+${gained} Aer`, bill.kind === "gold" ? "#ffe66d" : "#b6ff4a");
      burst(cx, cy, bill.kind === "gold" ? "#ffe66d" : "#ff4fd8", bill.kind === "gold" ? 18 : 12);
      if (combo > 0 && combo % 3 === 0) bumpShake(5 + multiplier());
      statusEl.textContent =
        bill.kind === "gold"
          ? "Golden MUNY. Still not a portfolio."
          : `Caught. Combo x${multiplier()}.`;
      onCatch?.({ kind: bill.kind, caught, gold: goldCaught, power: powerCaught, score, combo: multiplier() });
    }
    paintHud();
  }

  function missBill(bill) {
    if (bill.kind !== "rug" && bill.kind !== "magnet" && bill.kind !== "slow" && bill.kind !== "double" && combo > 0) {
      combo = 0;
      statusEl.textContent = "A real bill hit the floor. Combo reset.";
      paintHud();
    }
  }

  function overlaps(bill, box, pad = 0) {
    return (
      bill.x - pad < box.x + box.w &&
      bill.x + bill.w + pad > box.x &&
      bill.y - pad < box.y + box.h &&
      bill.y + bill.h + pad > box.y
    );
  }

  function hitBill(x, y) {
    const pad = coarse ? 24 : 14;
    for (let i = bills.length - 1; i >= 0; i -= 1) {
      const bill = bills[i];
      if (bill.caught) continue;
      const cx = bill.x + bill.w / 2;
      const cy = bill.y + bill.h / 2;
      const dx = x - cx;
      const dy = y - cy;
      const cos = Math.cos(-bill.rot);
      const sin = Math.sin(-bill.rot);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (Math.abs(lx) <= bill.w / 2 + pad && Math.abs(ly) <= bill.h / 2 + pad) return bill;
    }
    return null;
  }

  function localPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * width,
      y: ((event.clientY - rect.top) / rect.height) * height,
    };
  }

  function drawBill(bill) {
    const flip = Math.cos(bill.flip);
    const squash = Math.max(0.18, Math.abs(flip));
    ctx.save();
    ctx.translate(bill.x + bill.w / 2, bill.y + bill.h / 2);
    ctx.rotate(bill.rot);
    ctx.scale(squash, 1);
    ctx.translate(-bill.w / 2, -bill.h / 2);
    const power = bill.kind === "magnet" || bill.kind === "slow" || bill.kind === "double";
    if (bill.kind === "gold") {
      ctx.fillStyle = "#ffe08a";
    } else if (bill.kind === "rug") {
      ctx.fillStyle = "#5a3148";
    } else if (power) {
      ctx.fillStyle = "#16324a";
    } else {
      ctx.fillStyle = flip < 0 ? "#e7d7ff" : "#f4efe6";
    }
    ctx.beginPath();
    ctx.roundRect(0, 0, bill.w, bill.h, power ? 16 : 8);
    ctx.fill();
    if (bill.kind === "gold" || power) {
      ctx.strokeStyle = bill.kind === "gold" ? "rgba(255, 214, 80, 0.9)" : "rgba(60, 240, 255, 0.85)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (!power) {
      ctx.strokeStyle = bill.kind === "gold" ? "#ffb703" : bill.kind === "rug" ? "#ff8a3c" : "#2a1848";
      ctx.lineWidth = 2;
      ctx.stroke();
      const inset = Math.max(6, bill.h * 0.12);
      const logoSize = bill.h - inset * 2;
      if (logo) ctx.drawImage(logo, (bill.w - logoSize) / 2, inset, logoSize, logoSize);
      ctx.fillStyle = bill.kind === "rug" ? "#ffd0c2" : "#2a1848";
      ctx.font = "800 11px 'IBM Plex Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(bill.kind === "gold" ? "50" : "$FM", 8, 14);
      ctx.textAlign = "right";
      ctx.fillText(bill.kind === "rug" ? "NO" : "MUNY", bill.w - 8, bill.h - 8);
    }
    if (bill.kind === "rug") {
      ctx.fillStyle = "rgba(40, 8, 16, 0.55)";
      ctx.fillRect(0, bill.h * 0.38, bill.w, 16);
      ctx.fillStyle = "#ffd0c2";
      ctx.font = "700 12px 'IBM Plex Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("RUG", bill.w / 2, bill.h * 0.38 + 12);
    } else if (power) {
      ctx.fillStyle = "#f7f3ff";
      ctx.font = "800 13px 'Bricolage Grotesque', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(bill.kind === "magnet" ? "MAG" : bill.kind === "slow" ? "SLOW" : "WIDE", bill.w / 2, bill.h / 2);
    }
    ctx.restore();
  }

  function drawWallet() {
    if (!coarse) return;
    if (phase !== "playing" && phase !== "countdown") return;
    const box = walletBox();
    ctx.save();
    ctx.fillStyle = "rgba(255, 122, 224, 0.12)";
    ctx.fillRect(0, box.y - 10, width, height - box.y + 10);
    ctx.strokeStyle = "rgba(255, 230, 109, 0.35)";
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(12, box.y - 8);
    ctx.lineTo(width - 12, box.y - 8);
    ctx.stroke();
    ctx.setLineDash([]);
    const body = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
    body.addColorStop(0, "#ff7ae0");
    body.addColorStop(1, "#c43aa8");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.roundRect(box.x, box.y + 8, box.w, box.h - 8, 16);
    ctx.fill();
    if (magnet > 0) {
      ctx.strokeStyle = "#3cf0ff";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = "#2a1848";
    ctx.beginPath();
    ctx.roundRect(box.x + 10, box.y, box.w - 20, 22, 10);
    ctx.fill();
    ctx.fillStyle = "#ffe66d";
    ctx.beginPath();
    ctx.arc(box.x + box.w - 22, box.y + 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#140c24";
    ctx.font = "800 15px 'Bricolage Grotesque', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WALLET", box.x + box.w / 2, box.y + 40);
    ctx.restore();
  }

  function draw() {
    ctx.save();
    if (shake > 0) {
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
    }
    ctx.clearRect(-12, -12, width + 24, height + 24);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    const colors = (STAGES[stageIndex] || STAGES[0]).sky;
    sky.addColorStop(0, colors[0]);
    sky.addColorStop(1, colors[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(-12, -12, width + 24, height + 24);
    ctx.strokeStyle = "rgba(255,255,255,0.04)";
    for (let y = 24; y < height; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    bills.forEach(drawBill);
    particles.forEach((item) => {
      ctx.globalAlpha = Math.max(0, item.life / item.max);
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    drawWallet();
    pops.forEach((item) => {
      const t = item.life / item.max;
      ctx.globalAlpha = Math.max(0, t);
      ctx.font = `800 ${20 + (1 - t) * 10}px 'Bricolage Grotesque', sans-serif`;
      ctx.textAlign = "center";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "rgba(8, 6, 22, 0.85)";
      ctx.strokeText(item.text, item.x, item.y);
      ctx.fillStyle = item.color;
      ctx.fillText(item.text, item.x, item.y);
      ctx.globalAlpha = 1;
    });
    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 90, 60, ${flash * 0.45})`;
      ctx.fillRect(0, 0, width, height);
    }
    ctx.restore();
  }

  function paused() {
    return !visible || pageHidden;
  }

  function tickPowers(dt) {
    magnet = Math.max(0, magnet - dt);
    slowmo = Math.max(0, slowmo - dt);
    doubled = Math.max(0, doubled - dt);
    flash = Math.max(0, flash - dt);
    shake = Math.max(0, shake - dt * 18);
  }

  function loop(now) {
    raf = 0;
    if (phase !== "playing" && phase !== "countdown") {
      draw();
      return;
    }
    if (paused()) {
      pauseEl.hidden = false;
      last = now;
      raf = requestAnimationFrame(loop);
      return;
    }
    pauseEl.hidden = true;
    const raw = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const dt = raw;

    if (phase === "countdown") {
      countdown -= dt;
      const shown = Math.max(1, Math.ceil(countdown));
      countNum.textContent = countdown > 0.15 ? String(shown) : "GO";
      draw();
      if (countdown <= 0) {
        phase = "playing";
        countEl.hidden = true;
        spawn();
        spawn();
        spawn();
        spawn();
        spawn();
        spawnWait = 0.16;
        statusEl.textContent = coarse
          ? "Slide the wallet. Catch real bills. Let the rugs drop."
          : "Click the falling bills. Skip the rugs. Grab the power-ups.";
      }
      raf = requestAnimationFrame(loop);
      return;
    }

    const motion = slowmo > 0 ? 0.42 : 1;
    playedMs += dt * 1000;
    timeLeft -= dt;
    spawnWait -= dt * motion;
    tickPowers(dt);
    if (spawnWait <= 0) {
      spawn();
      const ramp = progress();
      const stage = STAGES[stageIndex] || STAGES[0];
      spawnWait = reducedMotion ? 0.7 : Math.max(0.12, stage.spawn - ramp * 0.12);
    }

    const box = walletBox();
    const catchPad = (magnet > 0 ? 32 : coarse ? 16 : 0) + (doubled > 0 ? 18 : 0);
    bills.forEach((bill) => {
      if (bill.caught) return;
      bill.sway += bill.swaySpeed * dt * motion;
      bill.flip += bill.flipSpeed * dt * motion;
      bill.y += bill.vy * dt * motion;
      bill.x += (bill.vx + Math.sin(bill.sway) * (reducedMotion ? 8 : 28)) * dt * motion;
      bill.rot += bill.spin * dt * motion;
      bill.x = clamp(bill.x, 4, width - bill.w - 4);
      if (magnet > 0 && bill.kind !== "rug") {
        const target = coarse ? walletX : pointerX;
        bill.x += (target - (bill.x + bill.w / 2)) * 1.8 * dt;
      }
      if (coarse && overlaps(bill, box, catchPad)) catchBill(bill);
    });
    bills = bills.filter((bill) => {
      if (bill.caught) return false;
      if (bill.y > height + 16) {
        missBill(bill);
        return false;
      }
      return true;
    });
    pops.forEach((item) => {
      item.life -= dt;
      item.y -= 34 * dt;
    });
    pops = pops.filter((item) => item.life > 0);
    particles.forEach((item) => {
      item.life -= dt;
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.vy += 220 * dt;
    });
    particles = particles.filter((item) => item.life > 0);
    paintHud();
    draw();
    if (timeLeft <= 0) {
      if (stageIndex < STAGES.length - 1) beginUpgrade();
      else endRound();
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function startRound() {
    score = 0;
    combo = 0;
    bestCombo = 0;
    caught = 0;
    goldCaught = 0;
    powerCaught = 0;
    playedMs = 0;
    timeLeft = STAGE_SECONDS;
    stageIndex = 0;
    upgrade = "";
    wide = 0;
    slowRugs = false;
    bills = [];
    pops = [];
    particles = [];
    magnet = 0;
    slowmo = 0;
    doubled = 0;
    shake = 0;
    flash = 0;
    phase = "countdown";
    countdown = reducedMotion ? 1.2 : 3;
    spawnWait = 0.2;
    onRoundStart?.();
    startEl.hidden = true;
    overEl.hidden = true;
    countEl.hidden = false;
    countNum.textContent = reducedMotion ? "1" : "3";
    statusEl.textContent = "Get ready. The press is warming up.";
    paintHud();
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function endRound() {
    phase = "over";
    timeLeft = 0;
    bills = [];
    pops = [];
    particles = [];
    countEl.hidden = true;
    if (score > best) {
      best = score;
      writeBest(best);
    }
    paintHud();
    score = aerScore(caught, goldCaught, powerCaught);
    finalEl.textContent = `Score = ${score} Aer. You caught ${caught} bills. Best combo x${Math.min(5, 1 + Math.floor(bestCombo / 3))}. Best in this browser: ${best}. The server credits the same Aer after the signed-round checks. Aer have no cash value.`;
    const text = `I scored ${score} Aer in the FunyMuny press game. Funny money, serious mission.`;
    shareEl.href = shareHref(text);
    overEl.hidden = false;
    statusEl.textContent = "Round over. The printer wants another shift.";
    draw();
    onRound?.({
      score,
      caught,
      gold: goldCaught,
      power: powerCaught,
      combo: Math.min(5, 1 + Math.floor(bestCombo / 3)),
      durationMs: Math.round(playedMs),
    });
  }

  function onPointer(event) {
    const point = localPoint(event);
    pointerX = point.x;
    if (coarse) walletX = clamp(point.x, 72, width - 72);
    if (phase !== "playing") return;
    if (!coarse && (event.type === "pointerdown" || pointerDown)) {
      const bill = hitBill(point.x, point.y);
      if (bill) catchBill(bill);
    } else if (coarse && event.type === "pointerdown") {
      const bill = hitBill(point.x, point.y);
      if (bill) catchBill(bill);
    }
  }

  canvas.addEventListener("pointerdown", (event) => {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Some synthetic or already-released pointers cannot be captured.
    }
    pointerDown = true;
    onPointer(event);
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (phase !== "playing" && phase !== "countdown" && !coarse) return;
    if (coarse) event.preventDefault();
    onPointer(event);
  }, { passive: false });
  canvas.addEventListener("pointerup", () => {
    pointerDown = false;
  });
  canvas.addEventListener("pointercancel", () => {
    pointerDown = false;
  });

  function beginUpgrade() {
    phase = "upgrade";
    bills = [];
    if (!upgradeEl) {
      stageIndex += 1;
      timeLeft = STAGE_SECONDS;
      phase = "playing";
      return;
    }
    upgradeEl.hidden = false;
    upgradeEl.innerHTML = `<p class="eyebrow">Upgrade</p><h3>${STAGES[stageIndex + 1].name} is next</h3><div class="form-actions">${UPGRADES.map((item) => `<button class="btn btn-buy" type="button" data-upgrade="${item.id}">${item.label}</button>`).join("")}</div>`;
    upgradeEl.querySelectorAll("[data-upgrade]").forEach((button) => {
      button.addEventListener("click", () => {
        upgrade = button.dataset.upgrade;
        if (upgrade === "wide") wide = 28;
        if (upgrade === "magnet") magnet = 6;
        if (upgrade === "slow") slowRugs = true;
        stageIndex += 1;
        timeLeft = STAGE_SECONDS;
        upgradeEl.hidden = true;
        phase = "playing";
        statusEl.textContent = `${STAGES[stageIndex].name}. Score = Aer.`;
        last = performance.now();
        if (!raf) raf = requestAnimationFrame(loop);
      });
    });
  }

  document.getElementById("pressStartBtn").addEventListener("click", startRound);
  document.getElementById("pressAgain").addEventListener("click", startRound);
  muteBtn?.addEventListener("click", () => {
    setMuted(!isMuted());
    muteBtn.textContent = isMuted() ? "Unmute" : "Mute";
  });
  const hold = (dir) => {
    const step = () => {
      if (!dir.held) return;
      walletX = clamp(walletX + dir.sign * 8, 72, width - 72);
      requestAnimationFrame(step);
    };
    return step;
  };
  [["pressLeft", -1], ["pressRight", 1]].forEach(([id, sign]) => {
    const button = document.getElementById(id);
    if (!button) return;
    const dir = { held: false, sign };
    const start = (event) => {
      event.preventDefault();
      dir.held = true;
      hold(dir)();
    };
    const stop = () => { dir.held = false; };
    button.addEventListener("pointerdown", start);
    button.addEventListener("pointerup", stop);
    button.addEventListener("pointerleave", stop);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0.2);
      if (!visible) pauseEl.hidden = phase !== "playing" && phase !== "countdown";
    },
    { threshold: [0, 0.2, 0.6] },
  );
  observer.observe(stage);

  document.addEventListener("visibilitychange", () => {
    pageHidden = document.hidden;
  });

  const ro = new ResizeObserver(() => resize());
  ro.observe(stage);
  window.addEventListener("resize", resize);
  resize();
  paintHud();
  if (reducedMotion) {
    statusEl.textContent = "Reduced motion is on. Bills drift slowly across three stages. Score = Aer.";
  }
}
