import { ROADMAP } from "./roadmap-config.js";

const STATUS_LABEL = {
  done: "Done",
  progress: "In progress",
  upcoming: "Upcoming",
};

function escapeHtml(value) {
  return String(value || "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function formatCount(value) {
  return new Intl.NumberFormat("en-US").format(Math.round(Number(value) || 0));
}

function formatNight(value) {
  const amount = Number(value) || 0;
  if (amount >= 1000) return `${(amount / 1000).toFixed(1)}K`;
  return formatCount(amount);
}

export function mountRoadmap({ onLayout } = {}) {
  const root = document.getElementById("roadmapTrack");
  const filters = document.getElementById("roadmapFilters");
  const bar = document.getElementById("roadmapProgress");
  const barLabel = document.getElementById("roadmapProgressLabel");
  const liveLine = document.getElementById("roadmapLive");
  if (!root) return { setStats() {} };

  let filter = "all";
  let openId = "";
  let stats = null;

  function visible() {
    return ROADMAP.filter((item) => filter === "all" || item.status === filter);
  }

  function liveDetail(item) {
    if (item.live !== "graduation") return "";
    if (!stats?.available) return `<p class="fine">Live raise progress: live stats unavailable. <a href="https://www.solada.fun/coin/fm-2" target="_blank" rel="noopener noreferrer">Source: Solada</a></p>`;
    return `<p class="fine">Live raise: ${formatNight(stats.raisedNight)} of ${formatNight(stats.goalNight)} NIGHT (${stats.progressPct}%). Holders on Solada: ${formatCount(stats.holders)}. <a href="${stats.source}" target="_blank" rel="noopener noreferrer">Source: Solada</a></p>
      <div class="mile-meter" aria-hidden="true"><span style="width:${stats.progressPct}%"></span></div>`;
  }

  function paint() {
    const done = ROADMAP.filter((item) => item.status === "done").length;
    const pct = Math.round((done / ROADMAP.length) * 100);
    if (bar) bar.style.width = `${pct}%`;
    if (barLabel) barLabel.textContent = `${done} of ${ROADMAP.length} milestones shipped`;
    if (liveLine) {
      liveLine.innerHTML = stats?.available
        ? `Holders on Solada: <strong>${formatCount(stats.holders)}</strong>. Raise ${formatNight(stats.raisedNight)} / ${formatNight(stats.goalNight)} NIGHT. <a href="${stats.source}" target="_blank" rel="noopener noreferrer">Source: Solada</a>`
        : `Holder count: live stats unavailable. <a href="https://www.solada.fun/coin/fm-2" target="_blank" rel="noopener noreferrer">Source: Solada</a>`;
    }
    root.innerHTML = visible().map((item) => {
      const open = openId === item.id;
      return `<li class="mile panel tilt ${item.status}${open ? " open" : ""}">
        <button class="mile-toggle" type="button" data-mile="${escapeHtml(item.id)}" aria-expanded="${open ? "true" : "false"}">
          <span class="mile-badge ${item.status}">${STATUS_LABEL[item.status]}</span>
          <span class="mile-when">${escapeHtml(item.when)}</span>
          <strong>${escapeHtml(item.title)}</strong>
          <span class="mile-summary">${escapeHtml(item.summary)}</span>
        </button>
        <div class="mile-detail"${open ? "" : " hidden"}>
          <p>${escapeHtml(item.detail)}</p>
          ${liveDetail(item)}
        </div>
      </li>`;
    }).join("");
    root.querySelectorAll("[data-mile]").forEach((button) => {
      button.addEventListener("click", () => {
        openId = openId === button.dataset.mile ? "" : button.dataset.mile;
        paint();
        onLayout?.();
        if (openId) {
          root.querySelector(".mile.open")?.scrollIntoView({ block: "center", behavior: "smooth" });
        }
      });
    });
  }

  filters?.querySelectorAll("[data-road-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      filter = button.dataset.roadFilter;
      filters.querySelectorAll("[data-road-filter]").forEach((el) => el.classList.toggle("on", el === button));
      paint();
      onLayout?.();
    });
  });

  paint();
  return {
    setStats(next) {
      stats = next;
      paint();
      onLayout?.();
    },
  };
}

export function paintLiveStats(stats) {
  const hero = document.getElementById("heroStats");
  const grad = document.getElementById("gradLive");
  const fill = document.getElementById("vaultFill");
  const source = `<a href="https://www.solada.fun/coin/fm-2" target="_blank" rel="noopener noreferrer">Source: Solada</a>`;
  if (!stats?.available) {
    if (hero) hero.innerHTML = `<p class="fine">Live stats unavailable. ${source}</p>`;
    if (grad) grad.textContent = "Live stats unavailable.";
    return;
  }
  if (hero) {
    hero.innerHTML = `
      <div><span>Holders</span><strong>${formatCount(stats.holders)}</strong></div>
      <div><span>Market cap</span><strong>${formatCount(stats.marketCapNight)} NIGHT</strong></div>
      <div><span>Raise</span><strong>${formatNight(stats.raisedNight)} / ${formatNight(stats.goalNight)} NIGHT</strong></div>
      <div><span>24h trades</span><strong>${formatCount(stats.trades24h)}</strong></div>
      <p class="fine">Launchpad snapshot, not a price quote and not investment advice. ${source}</p>
    `;
  }
  if (grad) {
    grad.innerHTML = `Live raise: ${formatNight(stats.raisedNight)} of ${formatNight(stats.goalNight)} NIGHT (${stats.progressPct}%). Holders: ${formatCount(stats.holders)}. 24h trades: ${formatCount(stats.trades24h)}. ${source}`;
  }
  if (fill) fill.style.height = `${Math.max(8, stats.progressPct)}%`;
}

export async function loadLiveStats() {
  try {
    const response = await fetch("/api/solada");
    const stats = await response.json();
    paintLiveStats(stats);
    return stats;
  } catch {
    const stats = { available: false };
    paintLiveStats(stats);
    return stats;
  }
}
