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

export function mountSpinWheel({ reducedMotion, onFlick }) {
  const stage = document.getElementById("spinStage");
  const wheel = document.getElementById("spinWheel");
  const reveal = document.getElementById("spinReveal");
  if (!stage || !wheel) return { paint() {}, land() {} };

  let rotation = 0;
  let velocity = 0;
  let dragging = false;
  let lastAngle = 0;
  let lastTime = 0;
  let raf = 0;
  let landing = null;
  let segments = 10;

  function angleOf(event) {
    const rect = stage.getBoundingClientRect();
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    return Math.atan2(y, x);
  }

  function paint() {
    wheel.style.transform = `rotateX(58deg) rotateZ(${rotation}deg)`;
  }

  wheel.innerHTML = Array.from({ length: 10 }, (_, index) => {
    const angle = index * 36 + 18;
    return `<span class="spin-num" style="transform: rotate(${angle}deg) translateY(calc(var(--spin-radius) * -1))">${index + 1}</span>`;
  }).join("");

  function tick() {
    raf = 0;
    if (landing) {
      const now = performance.now();
      const t = Math.min(1, (now - landing.start) / landing.ms);
      const eased = 1 - (1 - t) ** 3;
      rotation = landing.from + (landing.to - landing.from) * eased;
      paint();
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        landing.resolve();
        landing = null;
        blip(520, 0.12, "triangle");
      }
      return;
    }
    if (!dragging && Math.abs(velocity) > 0.02) {
      rotation += velocity;
      velocity *= 0.985;
      if (Math.floor(rotation / (360 / segments)) !== Math.floor((rotation - velocity) / (360 / segments))) blip(240, 0.03);
      paint();
      raf = requestAnimationFrame(tick);
    }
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
    velocity = delta / Math.max(8, now - lastTime) * 16;
    lastAngle = angle;
    lastTime = now;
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
        landing = { from: rotation, to: rotation + ((target - rotation) % 360 + 360) % 360 + 360 * 5, start: performance.now(), ms: 2800, resolve };
        if (!raf) raf = requestAnimationFrame(tick);
      });
    },
    reveal(text) {
      if (!reveal) return;
      reveal.hidden = false;
      reveal.textContent = text;
      reveal.classList.remove("pop");
      void reveal.offsetWidth;
      reveal.classList.add("pop");
    },
  };
}
