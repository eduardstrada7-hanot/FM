const BIG_AWARD = 1000;

function formatAer(value) {
  return new Intl.NumberFormat("en-US").format(Math.max(0, Math.floor(Number(value) || 0)));
}

export function mountAerFeedback({ reducedMotion } = {}) {
  const chip = document.getElementById("aerBalance");
  const chipWrap = chip?.closest(".aer-chip");
  const layer = document.getElementById("aerFloatLayer");
  const dailyFill = document.getElementById("aerDailyFill");
  const dailyLabel = document.getElementById("aerDailyLabel");
  const clickFill = document.getElementById("aerClickFill");
  const clickLabel = document.getElementById("aerClickLabel");
  const hint = document.getElementById("aerCapHint");
  let shown = 0;
  let confirmed = 0;
  let pending = 0;
  let frame = 0;
  let hintTimer = 0;
  let lastPoint = { x: window.innerWidth / 2, y: 88 };

  window.addEventListener("pointerdown", (event) => {
    lastPoint = { x: event.clientX, y: event.clientY };
  }, true);

  function paintChip(value) {
    if (chip) chip.textContent = formatAer(value);
  }

  function countTo(next) {
    const target = Math.max(0, Math.floor(Number(next) || 0));
    if (reducedMotion || !chip) {
      shown = target;
      paintChip(shown);
      return;
    }
    const from = shown;
    const start = performance.now();
    const ms = Math.min(900, 280 + Math.abs(target - from) / 40);
    cancelAnimationFrame(frame);
    const step = (now) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      shown = Math.round(from + (target - from) * eased);
      paintChip(shown);
      if (t < 1) frame = requestAnimationFrame(step);
      else {
        shown = target;
        paintChip(shown);
      }
    };
    frame = requestAnimationFrame(step);
    chipWrap?.classList.remove("aer-tick");
    void chipWrap?.offsetWidth;
    chipWrap?.classList.add("aer-tick");
  }

  function floatAt(text, point = lastPoint, tone = "gain") {
    if (!layer) return;
    const mark = document.createElement("span");
    mark.className = `aer-float ${tone}`;
    mark.textContent = text;
    mark.style.left = `${Math.max(16, Math.min(window.innerWidth - 16, point.x))}px`;
    mark.style.top = `${Math.max(16, point.y)}px`;
    layer.appendChild(mark);
    window.setTimeout(() => mark.remove(), 1100);
  }

  function showHint(text) {
    if (!hint || !text) return;
    hint.hidden = false;
    hint.textContent = text;
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => {
      hint.hidden = true;
    }, 2600);
  }

  function paintCaps(state = {}) {
    const earned = Math.max(0, Number(state.earnedToday) || 0);
    const cap = Math.max(1, Number(state.dailyCap) || 100000);
    const clicks = Math.max(0, Number(state.heroClicksToday) || 0);
    const clickCap = Math.max(1, Number(state.heroClicksCap) || 100);
    if (dailyFill) dailyFill.style.width = `${Math.min(100, (earned / cap) * 100)}%`;
    if (dailyLabel) dailyLabel.textContent = `Today ${formatAer(earned)} / ${formatAer(cap)}`;
    if (clickFill) clickFill.style.width = `${Math.min(100, (clicks / clickCap) * 100)}%`;
    if (clickLabel) clickLabel.textContent = `Clicks ${clicks}/${clickCap}`;
  }

  return {
    point: () => lastPoint,
    sync(state) {
      if (!state?.configured) return;
      const balance = Math.floor(Number(state.balance) || 0);
      confirmed = balance;
      pending = 0;
      if (!shown && balance) {
        shown = balance;
        paintChip(shown);
      } else {
        countTo(balance);
      }
      paintCaps(state);
    },
    optimistic(amount, point, caps) {
      const gain = Math.floor(Number(amount) || 0);
      if (gain <= 0) return;
      pending += gain;
      shown = confirmed + pending;
      paintChip(shown);
      if (caps) paintCaps(caps);
      floatAt(`+${formatAer(gain)} Aer`, point || lastPoint);
    },
    credited({ gained, balance, state, point, capped, note, floated = true }) {
      const gain = Math.floor(Number(gained) || 0);
      if (Number.isFinite(Number(balance))) {
        confirmed = Math.floor(Number(balance));
        pending = 0;
        countTo(confirmed);
      }
      if (state) paintCaps(state);
      if (gain > 0 && floated) floatAt(`+${formatAer(gain)} Aer`, point || lastPoint);
      if (capped || note) showHint(note || "No Aer for this. A daily cap is already full.");
      return gain;
    },
    rejected(message, balance) {
      pending = 0;
      if (Number.isFinite(Number(balance))) {
        confirmed = Math.floor(Number(balance));
        countTo(confirmed);
      } else {
        countTo(confirmed);
      }
      floatAt(message || "No Aer for this.", lastPoint, "miss");
      showHint(message || "No Aer for this.");
    },
    capped(message) {
      showHint(message || "No Aer for this. A daily cap is already full.");
      floatAt("No Aer for this", lastPoint, "miss");
    },
    bigAward: BIG_AWARD,
  };
}
