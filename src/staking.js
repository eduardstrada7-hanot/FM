const WEIGHT_COPY = {
  30: "30-day lock: smaller share. Exact weights TBA.",
  60: "60-day lock: bigger share than 30 days. Exact weights TBA.",
  90: "90-day lock: biggest share of the three. Exact weights TBA.",
};

const RING = 2 * Math.PI * 46;

export function bindStaking({ reducedMotion }) {
  const box = document.getElementById("stakeBox");
  if (!box) return;

  const daysEl = document.getElementById("stakeDays");
  const ring = document.getElementById("stakeRing");
  const weightEl = document.getElementById("stakeWeight");
  const clockEl = document.getElementById("stakeClock");
  const statusEl = document.getElementById("stakeStatus");
  const playBtn = document.getElementById("stakePlay");

  let lockDays = 30;
  let remaining = 30;
  let timer = 0;
  let running = false;

  ring.style.strokeDasharray = String(RING);

  function paint() {
    const progress = lockDays === 0 ? 0 : remaining / lockDays;
    daysEl.textContent = String(Math.max(0, Math.ceil(remaining)));
    ring.style.strokeDashoffset = String(RING * (1 - progress));
    weightEl.textContent = WEIGHT_COPY[lockDays];
  }

  function stop() {
    running = false;
    window.clearInterval(timer);
    timer = 0;
    playBtn.textContent = "Run the lock";
  }

  function reset(days = lockDays) {
    stop();
    lockDays = days;
    remaining = days;
    clockEl.textContent = "Lock is idle. Hit run to watch the countdown.";
    statusEl.textContent = "$FM stays locked until the countdown hits zero, unless you unlock early.";
    paint();
  }

  document.getElementById("stakeLocks").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    document.querySelectorAll("#stakeLocks button").forEach((el) => el.classList.toggle("on", el === button));
    reset(Number(button.dataset.days));
  });

  playBtn.addEventListener("click", () => {
    if (running) {
      stop();
      clockEl.textContent = "Countdown paused.";
      return;
    }
    if (remaining <= 0) reset();
    if (reducedMotion) {
      remaining = 0;
      paint();
      clockEl.textContent = "Countdown finished.";
      statusEl.textContent = "Lock finished. Rewards for this lock stay with the unlock. Weights are still TBA.";
      return;
    }
    running = true;
    playBtn.textContent = "Pause the lock";
    clockEl.textContent = "Countdown running. This is a sped-up toy clock.";
    const started = performance.now();
    const from = remaining;
    const duration = 4200;
    timer = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - started) / duration);
      remaining = from * (1 - t);
      paint();
      if (t >= 1) {
        remaining = 0;
        paint();
        stop();
        clockEl.textContent = "Countdown finished.";
        statusEl.textContent = "Lock finished. Rewards for this lock stay with the unlock. Weights are still TBA.";
      }
    }, 50);
  });

  document.getElementById("stakeUnlock").addEventListener("click", () => {
    stop();
    if (remaining > 0.05) {
      statusEl.textContent =
        "Early unlock. The $FM comes back, and the rewards for this lock period are forfeited.";
      clockEl.textContent = `${Math.ceil(remaining)} days were still on the lock.`;
    } else {
      remaining = 0;
      paint();
      statusEl.textContent = "Lock finished. Rewards for this lock stay with the unlock. Weights are still TBA.";
      clockEl.textContent = "Countdown finished.";
    }
  });

  document.getElementById("stakeReset").addEventListener("click", () => reset());
  reset(30);
}
