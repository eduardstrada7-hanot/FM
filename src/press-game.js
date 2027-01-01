const BEST_KEY = "funymuny-press-best";
const ROUND_SECONDS = 45;
const MAX_BILLS = 18;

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

export function mountPressGame({ logo, reducedMotion, shareHref }) {
  const root = document.getElementById("pressGame");
  const canvas = document.getElementById("pressCanvas");
  const stage = document.getElementById("pressStage");
  if (!root || !canvas || !stage) return;

  const scoreEl = document.getElementById("pressScore");
  const timeEl = document.getElementById("pressTime");
  const comboEl = document.getElementById("pressCombo");
  const bestEl = document.getElementById("pressBest");
  const startEl = document.getElementById("pressStart");
  const overEl = document.getElementById("pressOver");
  const pauseEl = document.getElementById("pressPause");
  const finalEl = document.getElementById("pressFinal");
  const shareEl = document.getElementById("pressShare");
  const statusEl = document.getElementById("pressStatus");

  const ctx = canvas.getContext("2d");
  const coarse = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 860;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let bills = [];
  let pops = [];
  let score = 0;
  let combo = 0;
  let best = readBest();
  let timeLeft = ROUND_SECONDS;
  let running = false;
  let over = false;
  let visible = true;
  let pageHidden = document.hidden;
  let raf = 0;
  let last = 0;
  let spawnWait = 0;
  let walletX = 0;
  let pointerDown = false;

  bestEl.textContent = String(best);
  timeEl.textContent = String(ROUND_SECONDS);

  function multiplier() {
    return Math.min(5, 1 + Math.floor(combo / 3));
  }

  function paintHud() {
    scoreEl.textContent = String(score);
    timeEl.textContent = String(Math.max(0, Math.ceil(timeLeft)));
    comboEl.textContent = `x${multiplier()}`;
    bestEl.textContent = String(best);
  }

  function resize() {
    const rect = stage.getBoundingClientRect();
    width = Math.max(280, Math.floor(rect.width));
    height = Math.max(320, Math.floor(rect.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    walletX = walletX || width / 2;
    draw();
  }

  function walletBox() {
    const w = coarse ? 118 : 96;
    const h = 54;
    return { x: walletX - w / 2, y: height - h - 16, w, h };
  }

  function spawn() {
    if (bills.length >= MAX_BILLS) return;
    const roll = Math.random();
    const kind = roll < 0.1 ? "gold" : roll < 0.24 ? "rug" : "bill";
    const size = kind === "gold" ? 78 : 68;
    const speed = reducedMotion ? 28 + Math.random() * 16 : 90 + Math.random() * 80 + (ROUND_SECONDS - timeLeft) * 1.4;
    bills.push({
      kind,
      x: 16 + Math.random() * Math.max(20, width - size - 32),
      y: -size,
      w: size,
      h: size,
      vy: speed,
      rot: reducedMotion ? 0 : (Math.random() - 0.5) * 0.5,
      spin: reducedMotion ? 0 : (Math.random() - 0.5) * 0.8,
      caught: false,
    });
  }

  function pop(x, y, text, color) {
    pops.push({ x, y, text, color, life: 0.8 });
  }

  function catchBill(bill) {
    if (bill.caught) return;
    bill.caught = true;
    if (bill.kind === "rug") {
      combo = 0;
      score = Math.max(0, score - 25);
      pop(bill.x + bill.w / 2, bill.y, "RUG −25", "#ff8a3c");
      statusEl.textContent = "That one was a rug. Combo gone. The printer is not sorry.";
    } else {
      combo += 1;
      const base = bill.kind === "gold" ? 50 : 10;
      const gained = base * multiplier();
      score += gained;
      pop(bill.x + bill.w / 2, bill.y, `+${gained}`, bill.kind === "gold" ? "#ffe66d" : "#b6ff4a");
      statusEl.textContent =
        bill.kind === "gold"
          ? "Golden MUNY. Still not a portfolio."
          : `Caught. Combo x${multiplier()}.`;
    }
    paintHud();
  }

  function missBill(bill) {
    if (bill.kind !== "rug" && combo > 0) {
      combo = 0;
      statusEl.textContent = "A real bill hit the floor. Combo reset.";
      paintHud();
    }
  }

  function overlaps(bill, box) {
    return bill.x < box.x + box.w && bill.x + bill.w > box.x && bill.y < box.y + box.h && bill.y + bill.h > box.y;
  }

  function hitBill(x, y) {
    for (let i = bills.length - 1; i >= 0; i -= 1) {
      const bill = bills[i];
      if (bill.caught) continue;
      if (x >= bill.x && x <= bill.x + bill.w && y >= bill.y && y <= bill.y + bill.h) return bill;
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
    ctx.save();
    ctx.translate(bill.x + bill.w / 2, bill.y + bill.h / 2);
    ctx.rotate(bill.rot);
    ctx.translate(-bill.w / 2, -bill.h / 2);
    if (bill.kind === "gold") {
      ctx.shadowColor = "rgba(255, 214, 80, 0.9)";
      ctx.shadowBlur = 18;
      ctx.fillStyle = "#ffe08a";
    } else if (bill.kind === "rug") {
      ctx.fillStyle = "#5a3148";
    } else {
      ctx.fillStyle = "#f4efe6";
    }
    ctx.beginPath();
    ctx.roundRect(0, 0, bill.w, bill.h, 10);
    ctx.fill();
    ctx.shadowBlur = 0;
    if (logo) ctx.drawImage(logo, 8, 8, bill.w - 16, bill.h - 16);
    if (bill.kind === "rug") {
      ctx.fillStyle = "rgba(40, 8, 16, 0.55)";
      ctx.fillRect(0, bill.h * 0.38, bill.w, 18);
      ctx.fillStyle = "#ffd0c2";
      ctx.font = "700 12px 'IBM Plex Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("RUG", bill.w / 2, bill.h * 0.38 + 13);
    } else if (bill.kind === "gold") {
      ctx.strokeStyle = "#ffb703";
      ctx.lineWidth = 3;
      ctx.strokeRect(3, 3, bill.w - 6, bill.h - 6);
    }
    ctx.restore();
  }

  function drawWallet() {
    if (!coarse && !pointerDown && !running) return;
    const box = walletBox();
    ctx.save();
    ctx.fillStyle = "rgba(255, 79, 216, 0.92)";
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.w, box.h, 14);
    ctx.fill();
    ctx.fillStyle = "#140c24";
    ctx.font = "800 16px 'Bricolage Grotesque', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("WALLET", box.x + box.w / 2, box.y + 32);
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#16112f");
    sky.addColorStop(1, "#0b0820");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    bills.forEach(drawBill);
    if (coarse && running) drawWallet();
    pops.forEach((item) => {
      ctx.globalAlpha = Math.max(0, item.life / 0.8);
      ctx.fillStyle = item.color;
      ctx.font = "800 18px 'Bricolage Grotesque', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(item.text, item.x, item.y);
      ctx.globalAlpha = 1;
    });
  }

  function paused() {
    return !visible || pageHidden;
  }

  function loop(now) {
    raf = 0;
    if (!running) {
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
    const dt = Math.min(0.033, (now - last) / 1000 || 0.016);
    last = now;
    timeLeft -= dt;
    spawnWait -= dt;
    if (spawnWait <= 0) {
      spawn();
      spawnWait = reducedMotion ? 0.85 : Math.max(0.28, 0.7 - (ROUND_SECONDS - timeLeft) * 0.008);
    }
    const box = walletBox();
    bills.forEach((bill) => {
      if (bill.caught) return;
      bill.y += bill.vy * dt;
      bill.rot += bill.spin * dt;
      if (coarse && overlaps(bill, box)) catchBill(bill);
    });
    bills = bills.filter((bill) => {
      if (bill.caught) return false;
      if (bill.y > height + 10) {
        missBill(bill);
        return false;
      }
      return true;
    });
    pops.forEach((item) => {
      item.life -= dt;
      item.y -= 28 * dt;
    });
    pops = pops.filter((item) => item.life > 0);
    paintHud();
    draw();
    if (timeLeft <= 0) {
      endRound();
      return;
    }
    raf = requestAnimationFrame(loop);
  }

  function startRound() {
    score = 0;
    combo = 0;
    timeLeft = ROUND_SECONDS;
    bills = [];
    pops = [];
    over = false;
    running = true;
    spawnWait = 0.2;
    startEl.hidden = true;
    overEl.hidden = true;
    statusEl.textContent = coarse
      ? "Drag the wallet. Catch the real bills. Let the rugs fall."
      : "Click the falling bills. Skip the rugs. Golden ones pay extra.";
    paintHud();
    last = performance.now();
    if (!raf) raf = requestAnimationFrame(loop);
  }

  function endRound() {
    running = false;
    over = true;
    timeLeft = 0;
    bills = [];
    pops = [];
    if (score > best) {
      best = score;
      writeBest(best);
    }
    paintHud();
    finalEl.textContent = `You caught ${score} fun points. Best in this browser: ${best}. Still not legal tender, and still no token payout.`;
    const text = `I caught ${score} MUNY in the FunyMuny press game. Funny money, serious mission.`;
    shareEl.href = shareHref(text);
    overEl.hidden = false;
    statusEl.textContent = "Round over. The printer wants another shift.";
    draw();
  }

  function onPointer(event) {
    const point = localPoint(event);
    walletX = clamp(point.x, 40, width - 40);
    if (!running) return;
    if (event.type === "pointerdown" || (pointerDown && coarse)) {
      const bill = hitBill(point.x, point.y);
      if (bill) catchBill(bill);
    }
  }

  canvas.addEventListener("pointerdown", (event) => {
    canvas.setPointerCapture(event.pointerId);
    pointerDown = true;
    onPointer(event);
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!coarse && !pointerDown && !running) return;
    onPointer(event);
  });
  canvas.addEventListener("pointerup", () => {
    pointerDown = false;
  });
  canvas.addEventListener("pointercancel", () => {
    pointerDown = false;
  });

  document.getElementById("pressStartBtn").addEventListener("click", startRound);
  document.getElementById("pressAgain").addEventListener("click", startRound);

  const observer = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting && entry.intersectionRatio > 0.2);
      if (!visible) pauseEl.hidden = !running;
    },
    { threshold: [0, 0.2, 0.6] },
  );
  observer.observe(stage);

  document.addEventListener("visibilitychange", () => {
    pageHidden = document.hidden;
  });

  window.addEventListener("resize", resize);
  resize();
  paintHud();
  if (reducedMotion) {
    statusEl.textContent = "Reduced motion is on. Bills drift slowly, and the round still lasts 45 seconds.";
  }
}
