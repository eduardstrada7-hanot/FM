const MUTE_KEY = "funymuny-mute";

export function isMuted() {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(next) {
  try {
    localStorage.setItem(MUTE_KEY, next ? "1" : "0");
  } catch {
    // Private mode can block storage.
  }
}

let audioCtx = null;
export function blip(freq, dur = 0.06, type = "square") {
  if (isMuted()) return;
  try {
    audioCtx = audioCtx || new AudioContext();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0.04;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // Audio can be blocked until a gesture. The game still plays.
  }
}

const SLICE_COLORS = ["#ff4fd8", "#3cf0ff", "#ffe66d", "#b6ff4a", "#8b5cff", "#ff8a3c", "#f7f3ff", "#ff4fd8", "#3cf0ff", "#ffe66d"];
const SLICE_LABELS = ["100", "250", "500", "1K", "2.5K", "5K", "10K", "25K", "100K", "1M"];
const SLICE_ICONS = ["●", "◆", "▲", "★", "✦", "✚", "☀", "✪", "♛", "✸"];

export function mountSpinWheel({ reducedMotion, onFlick }) {
  const stage = document.getElementById("spinStage");
  const wheel = document.getElementById("spinWheel");
  const reveal = document.getElementById("spinReveal");
  if (!stage || !wheel) return { paint() {}, land() {}, reveal() {}, burst() {} };

  const canvas = document.createElement("canvas");
  canvas.id = "spinCanvas";
  canvas.width = 520;
  canvas.height = 520;
  canvas.setAttribute("aria-hidden", "true");
  wheel.replaceChildren(canvas);
  const ctx = canvas.getContext("2d");

  let rotation = 0;
  let velocity = 0;
  let dragging = false;
  let lastAngle = 0;
  let lastTime = 0;
  let raf = 0;
  let landing = null;
  let segments = 10;
  let lastTick = 0;
  let shimmer = 0;

  function angleOf(event) {
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    return Math.atan2(y, x);
  }

  function drawWheel() {
    const size = canvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size * 0.46;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    const slice = (Math.PI * 2) / segments;
    for (let i = 0; i < segments; i += 1) {
      const start = -Math.PI / 2 + i * slice;
      const grad = ctx.createRadialGradient(0, 0, radius * 0.15, 0, 0, radius);
      grad.addColorStop(0, "#fff6d2");
      grad.addColorStop(0.45, SLICE_COLORS[i % SLICE_COLORS.length]);
      grad.addColorStop(1, "#1a1030");
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, radius, start, start + slice);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      ctx.rotate(start + slice / 2);
      ctx.fillStyle = "#140c24";
      ctx.textAlign = "center";
      ctx.font = "700 22px Bricolage Grotesque, sans-serif";
      ctx.fillText(SLICE_ICONS[i] || "●", radius * 0.42, 6);
      ctx.font = "800 26px Bricolage Grotesque, sans-serif";
      ctx.fillText(SLICE_LABELS[i] || String(i + 1), radius * 0.68, 8);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.22, 0, Math.PI * 2);
    const hub = ctx.createRadialGradient(-8, -10, 4, 0, 0, radius * 0.22);
    hub.addColorStop(0, "#ffffff");
    hub.addColorStop(0.4, "#ffe66d");
    hub.addColorStop(1, "#8a6a12");
    ctx.fillStyle = hub;
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(shimmer);
    const shine = ctx.createLinearGradient(-radius, -radius, radius, radius);
    shine.addColorStop(0, "rgba(255,255,255,0)");
    shine.addColorStop(0.48, "rgba(255,255,255,0.18)");
    shine.addColorStop(0.52, "rgba(255,255,255,0)");
    ctx.fillStyle = shine;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffe66d";
    ctx.lineWidth = 10;
    ctx.stroke();
  }

  function paint() {
    wheel.style.transform = "rotateX(52deg)";
    drawWheel();
  }

  function tickSound() {
    const slice = 360 / segments;
    const mark = Math.floor((((rotation % 360) + 360) % 360) / slice);
    if (mark !== lastTick) {
      lastTick = mark;
      blip(260, 0.03);
      stage.classList.remove("tick");
      void stage.offsetWidth;
      stage.classList.add("tick");
    }
  }

  function tick() {
    raf = 0;
    shimmer += reducedMotion ? 0 : 0.01;
    if (landing) {
      const now = performance.now();
      const t = Math.min(1, (now - landing.start) / landing.ms);
      let eased;
      if (t < 0.68) {
        const u = t / 0.68;
        eased = 0.86 * (1 - (1 - u) ** 3);
      } else {
        const u = (t - 0.68) / 0.32;
        eased = 0.86 + 0.14 * (1 - (1 - u) ** 2);
      }
      rotation = landing.from + (landing.to - landing.from) * eased;
      tickSound();
      paint();
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        rotation = landing.to;
        paint();
        landing.resolve();
        landing = null;
        blip(520, 0.12, "triangle");
      }
      return;
    }
    if (!dragging && Math.abs(velocity) > 0.02) {
      rotation += velocity;
      velocity *= 0.978;
      tickSound();
      paint();
      raf = requestAnimationFrame(tick);
      return;
    }
    if (!reducedMotion && !dragging) {
      paint();
      raf = requestAnimationFrame(tick);
      return;
    }
    paint();
  }

  stage.addEventListener("pointerdown", (event) => {
    if (landing) return;
    dragging = true;
    stage.setPointerCapture(event.pointerId);
    lastAngle = angleOf(event);
    lastTime = performance.now();
    velocity = 0;
  });
  stage.addEventListener("pointermove", (event) => {
    if (!dragging || landing) return;
    const angle = angleOf(event);
    let delta = (angle - lastAngle) * (180 / Math.PI);
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    rotation += delta;
    const now = performance.now();
    velocity = (delta / Math.max(8, now - lastTime)) * 16;
    lastAngle = angle;
    lastTime = now;
    tickSound();
    paint();
  });
  function endDrag() {
    if (!dragging) return;
    dragging = false;
    if (Math.abs(velocity) > 8) onFlick?.(velocity);
    else if (!raf) raf = requestAnimationFrame(tick);
  }
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  paint();
  if (!reducedMotion) raf = requestAnimationFrame(tick);

  return {
    setSegments(count) {
      segments = count;
    },
    async land(index, count) {
      segments = count;
      const slice = 360 / count;
      const target = 360 * 6 - (index * slice + slice / 2);
      if (reducedMotion) {
        rotation = target;
        paint();
        return;
      }
      await new Promise((resolve) => {
        landing = {
          from: rotation,
          to: rotation + ((target - rotation) % 360 + 360) % 360 + 360 * 6,
          start: performance.now(),
          ms: 4200,
          resolve,
        };
        if (!raf) raf = requestAnimationFrame(tick);
      });
    },
    reveal(text, aer = 0) {
      if (!reveal) return;
      reveal.hidden = false;
      reveal.textContent = text;
      reveal.classList.remove("pop", "big", "jackpot");
      void reveal.offsetWidth;
      reveal.classList.add("pop");
      if (aer >= 100000) reveal.classList.add("jackpot");
      else if (aer >= 5000) reveal.classList.add("big");
      const jackpot = document.getElementById("spinJackpot");
      if (jackpot) {
        jackpot.hidden = aer < 100000;
        if (aer >= 100000) {
          jackpot.classList.remove("pop");
          void jackpot.offsetWidth;
          jackpot.classList.add("pop");
          window.setTimeout(() => {
            jackpot.hidden = true;
          }, 2400);
        }
      }
    },
    burst(jackpot) {
      const layer = document.getElementById("spinBurst");
      if (!layer) return;
      layer.hidden = false;
      layer.classList.toggle("jackpot", Boolean(jackpot));
      layer.innerHTML = Array.from({ length: jackpot ? 28 : 16 }, (_, i) => `<span style="--i:${i}"></span>`).join("");
      window.setTimeout(() => {
        layer.hidden = true;
        layer.innerHTML = "";
      }, jackpot ? 2200 : 1400);
      blip(jackpot ? 880 : 640, jackpot ? 0.28 : 0.14, "triangle");
    },
  };
}
