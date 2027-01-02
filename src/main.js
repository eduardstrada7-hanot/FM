import { CONFIG, copyLabel, copyValue, contactHref } from "./config.js";
import { downloadCanvas } from "./bill.js";
import { bindBillMaker } from "./bill-ui.js";
import { mountStickers } from "./stickers.js";
import { mountWorld } from "./world.js";
import { createScene } from "./scene.js";
import { createPuzzles } from "./puzzle.js";
import { loadGraffitiFonts } from "./graffiti.js";
import { bindStaking } from "./staking.js";
import { mountPressGame } from "./press-game.js";
import { mountBillShare, mountPlay } from "./play.js";
import { mountAer } from "./aer.js";
import { mountAerFeedback } from "./aer-feedback.js";
import { loadLiveStats, mountRoadmap } from "./roadmap.js";
import { mountArcade } from "./arcade.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const lowPower =
  reducedMotion ||
  window.innerWidth < 860 ||
  (navigator.hardwareConcurrency || 8) <= 4 ||
  (navigator.deviceMemory || 8) <= 4;

document.body.classList.toggle("reduced-motion", reducedMotion);
document.body.classList.toggle("low-power", lowPower);

const toastEl = document.getElementById("toast");
let toastTimer = 0;
function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove("show"), 1800);
}

function siteUrl() {
  return window.location.href.split("#")[0];
}

function shareHref(text) {
  const params = new URLSearchParams({
    text: `${text} ${siteUrl()} #FunyMuny $FM`,
  });
  return `https://twitter.com/intent/tweet?${params.toString()}`;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function bindBuyLinks() {
  document.querySelectorAll("[data-buy]").forEach((link) => {
    link.href = CONFIG.buyUrl;
  });
}

function bindNav() {
  const toggle = document.getElementById("navToggle");
  const menu = document.getElementById("mobileNav");
  toggle.addEventListener("click", () => {
    const open = menu.hasAttribute("hidden");
    menu.toggleAttribute("hidden", !open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
  menu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      menu.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    });
  });
}

function bindCopy() {
  const display = document.getElementById("assetDisplay");
  const button = document.getElementById("copyAsset");
  display.textContent = CONFIG.ASSET_ID ? CONFIG.ASSET_ID_SHORT : "Solada coin link";
  button.textContent = copyLabel();
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(copyValue());
      toast(CONFIG.ASSET_ID ? "Asset id copied" : "Solada link copied");
    } catch {
      toast("Copy failed");
    }
  });
}

function bindCommunity() {
  const grid = document.getElementById("communityGrid");
  const items = [
    ["X", CONFIG.community.x],
    ["Discord", CONFIG.community.discord],
    ["Telegram", CONFIG.community.telegram],
    ["Get involved", contactHref()],
  ];
  grid.innerHTML = "";
  items.forEach(([label, href]) => {
    const card = document.createElement("article");
    card.className = "panel community-card tilt";
    const title = document.createElement("strong");
    title.textContent = label;
    const link = document.createElement("a");
    if (href) {
      link.href = href;
      link.target = href.startsWith("http") ? "_blank" : "";
      link.rel = "noopener noreferrer";
      link.textContent = href;
    } else {
      link.href = "#community";
      link.textContent = "Link coming soon";
      link.addEventListener("click", (event) => {
        event.preventDefault();
        toast(`${label} link is not set yet`);
      });
    }
    card.append(title, link);
    grid.append(card);
  });

  const cta = document.getElementById("contactCta");
  const href = contactHref();
  if (href) {
    cta.href = href;
    if (href.startsWith("http")) {
      cta.target = "_blank";
      cta.rel = "noopener noreferrer";
    }
  } else {
    cta.href = "#community";
    cta.textContent = "Contact link coming soon";
    cta.addEventListener("click", (event) => {
      event.preventDefault();
      toast("Get-involved contact link is not set yet");
      document.getElementById("community").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    });
  }
}

function bindTilt() {
  if (reducedMotion || lowPower) return;
  document.querySelectorAll(".tilt").forEach((card) => {
    card.addEventListener("pointermove", (event) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      card.style.transform = `rotateX(${(-y * 8).toFixed(2)}deg) rotateY(${(x * 10).toFixed(2)}deg)`;
    });
    card.addEventListener("pointerleave", () => {
      card.style.transform = "";
    });
  });
}

function bindCursor() {
  const glow = document.getElementById("cursorGlow");
  window.addEventListener(
    "pointermove",
    (event) => {
      const gx = ((event.clientX / window.innerWidth) * 2 - 1) * 8;
      const gy = ((event.clientY / window.innerHeight) * 2 - 1) * 8;
      document.documentElement.style.setProperty("--gx", gx.toFixed(2));
      document.documentElement.style.setProperty("--gy", gy.toFixed(2));
      if (!lowPower && glow) {
        glow.style.opacity = "1";
        glow.style.left = `${event.clientX}px`;
        glow.style.top = `${event.clientY}px`;
      }
    },
    { passive: true },
  );
}

function bindBill(logo, onPrint) {
  return bindBillMaker({ logo, toast, shareHref, siteUrl, onPrint });
}

function bindPress(scene) {
  const toggle = document.getElementById("rainToggle");
  toggle.addEventListener("click", () => {
    const paused = toggle.getAttribute("aria-pressed") === "true";
    toggle.setAttribute("aria-pressed", paused ? "false" : "true");
    toggle.textContent = paused ? "Resume floating MUNY" : "Pause floating MUNY";
    scene?.setPaused(paused);
  });
}

async function boot() {
  bindBuyLinks();
  bindNav();
  bindCopy();
  bindCommunity();
  bindCursor();

  mountWorld({
    cardsEl: document.getElementById("worldCards"),
    noteEl: document.getElementById("mapNote"),
    canvas: document.getElementById("worldGlobe"),
    reducedMotion,
    lowPower,
  });

  const aerFeedback = mountAerFeedback({ reducedMotion });
  const aerApi = mountAer({ toast, feedback: aerFeedback });
  await document.fonts.ready;
  await loadGraffitiFonts();
  bindStaking({ reducedMotion });
  const logo = await loadImage("/fm-logo.webp");
  const bill = bindBill(logo, () => playApi?.onPrint());
  const playApi = mountPlay({ bill, toast, shareHref, reducedMotion, aer: aerApi });
  await mountBillShare();
  mountArcade({ aer: aerApi, toast });
  document.getElementById("postBillMaker")?.addEventListener("click", () => {
    document.getElementById("play").scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth" });
    document.querySelector('#play .section-body [data-play-tab="gallery"]')?.click();
    document.getElementById("postBill")?.click();
  });
  mountPressGame({
    logo,
    reducedMotion,
    shareHref,
    onCatch: (event) => playApi?.onCatch(event),
    onRound: (round) => playApi?.onRound(round),
    onRoundStart: () => playApi?.onRoundStart(),
  });
  if (CONFIG.MINT_ENABLED) {
    const { bindMint } = await import("./mint.js");
    bindMint({
      canvas: document.getElementById("billCanvas"),
      getBill: () => bill.snapshot(),
      toast,
    });
  }
  mountStickers(document.getElementById("stickerGrid"), logo, {
    onDownload: async (canvas, filename) => {
      await downloadCanvas(canvas, filename);
      toast("Sticker downloaded");
    },
    shareHref,
  });

  const heroClicks = document.getElementById("heroClicks");
  const heroClickNote = document.getElementById("heroClickNote");
  const heroAerLayer = document.getElementById("heroAerLayer");
  let pendingClicks = 0;
  let clickBatchAt = 0;
  let clickFlush = 0;
  let lastRainAt = { x: 0, y: 0 };

  function paintHeroClicks(today = aerApi.state?.().heroClicksToday || 0, cap = aerApi.state?.().heroClicksCap || 100, note = "") {
    if (heroClicks) heroClicks.textContent = `Clicks today: ${today}/${cap}`;
    if (heroClickNote) {
      const capped = today >= cap || Boolean(note);
      heroClickNote.hidden = !capped;
      if (capped) heroClickNote.textContent = note || "Daily click cap reached, go play for more Aer";
    }
  }

  function floatHeroAer(text) {
    if (!heroAerLayer) return;
    const stage = document.getElementById("heroStage")?.getBoundingClientRect();
    const mark = document.createElement("span");
    mark.className = "hero-aer-float";
    mark.textContent = text;
    mark.style.left = `${Math.max(24, (lastRainAt.x || 0) - (stage?.left || 0))}px`;
    mark.style.top = `${Math.max(24, (lastRainAt.y || 0) - (stage?.top || 0))}px`;
    heroAerLayer.appendChild(mark);
    window.setTimeout(() => mark.remove(), 900);
  }

  async function flushHeroClicks() {
    const clicks = pendingClicks;
    const spanMs = Date.now() - clickBatchAt;
    pendingClicks = 0;
    clickBatchAt = 0;
    if (!clicks) return;
    try {
      const data = await aerApi.heroClick({ clicks, spanMs });
      if (!data) return;
      paintHeroClicks(data.heroClicksToday, data.heroClicksCap, data.note);
      aerFeedback.sync({ ...aerApi.state?.(), ...data, configured: true });
      if (!data.credited) aerFeedback.rejected(data.note || "No Aer for this.", data.balance);
      else if (data.note) aerFeedback.capped(data.note);
      else if (data.credited < clicks) aerFeedback.capped("Some clicks earned no Aer.");
    } catch (error) {
      aerFeedback.rejected(error?.message || "No Aer for this.", aerApi.state?.().balance);
      if (error?.message) floatHeroAer(error.message);
    }
  }

  function onHeroRain(event) {
    lastRainAt = { x: event?.clientX || 0, y: event?.clientY || 0 };
    const state = aerApi.state?.() || {};
    const clicksToday = state.heroClicksToday || 0;
    const clickCap = state.heroClicksCap || 100;
    const dailyFull = (state.earnedToday || 0) >= (state.dailyCap || 100000);
    if (state.configured && clicksToday + pendingClicks < clickCap && !dailyFull) {
      const nextClicks = clicksToday + pendingClicks + 1;
      aerFeedback.optimistic(100, lastRainAt, {
        ...state,
        earnedToday: (state.earnedToday || 0) + (pendingClicks + 1) * 100,
        heroClicksToday: nextClicks,
        heroClicksCap: clickCap,
      });
      paintHeroClicks(nextClicks, clickCap);
    } else if (state.configured) {
      aerFeedback.capped(dailyFull ? "No Aer for this. The daily Aer cap is full." : "Daily click cap reached, go play for more Aer");
    }
    pendingClicks += 1;
    if (!clickBatchAt) clickBatchAt = Date.now();
    window.clearTimeout(clickFlush);
    if (pendingClicks >= 8) flushHeroClicks();
    else clickFlush = window.setTimeout(flushHeroClicks, 450);
  }

  let scene = null;
  try {
    scene = createScene({
      canvas: document.getElementById("webgl"),
      lowPower,
      reducedMotion,
      onReady: () => document.getElementById("heroStage").classList.add("webgl-on"),
      onRain: onHeroRain,
    });
  } catch {
    document.getElementById("heroHint").textContent = "The full $FM token image";
  }
  aerApi.refresh?.().then((state) => paintHeroClicks(state?.heroClicksToday, state?.heroClicksCap));

  let pendingSite = [];
  let siteBatchAt = 0;
  let siteFlush = 0;
  function siteKey(target) {
    const label = (target.id || target.getAttribute("href") || target.textContent || target.tagName || "click").trim().slice(0, 48);
    return `${target.tagName}:${label}`;
  }
  async function flushSiteClicks() {
    const keys = pendingSite;
    const spanMs = Date.now() - siteBatchAt;
    pendingSite = [];
    siteBatchAt = 0;
    if (!keys.length) return;
    try {
      const data = await aerApi.siteClick({ keys, spanMs });
      if (!data) return;
      aerFeedback.sync({ ...aerApi.state?.(), ...data, configured: true });
      if (data.capped) aerFeedback.capped(data.note || "No Aer for this. The daily Aer cap is full.");
      else if (!data.credited && data.note) aerFeedback.capped(data.note);
    } catch (error) {
      aerFeedback.rejected(error?.message || "No Aer for this.", aerApi.state?.().balance);
    }
  }
  document.addEventListener("click", (event) => {
    const target = event.target.closest("a, button, summary, label, [role='button'], .quiz-card, .gallery-card, .flip-card, .sticker-card, .story-card, .mile, input, select");
    if (!target || target.closest("#heroStage") || target.id === "coinHit") return;
    const state = aerApi.state?.() || {};
    if (state.configured && (state.earnedToday || 0) < (state.dailyCap || 100000)) {
      aerFeedback.optimistic(10, { x: event.clientX, y: event.clientY }, {
        ...state,
        earnedToday: (state.earnedToday || 0) + (pendingSite.length + 1) * 10,
      });
    } else if (state.configured) {
      aerFeedback.capped("No Aer for this. The daily Aer cap is full.");
    }
    pendingSite.push(siteKey(target));
    if (!siteBatchAt) siteBatchAt = Date.now();
    window.clearTimeout(siteFlush);
    if (pendingSite.length >= 6) flushSiteClicks();
    else siteFlush = window.setTimeout(flushSiteClicks, 480);
  }, true);
  bindPress(scene);
  bindTilt();

  const puzzles = createPuzzles({ reducedMotion, lowPower });
  const roadmap = mountRoadmap({ onLayout: () => puzzles.rebuild() });
  loadLiveStats().then((stats) => roadmap.setStats(stats));
  const meter = document.getElementById("scrollMeter");
  let ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      meter.style.width = `${max > 0 ? (window.scrollY / max) * 100 : 0}%`;
      const hero = document.getElementById("hero");
      const mobileBuy = document.querySelector(".mobile-buy");
      if (hero && mobileBuy) {
        mobileBuy.classList.toggle("is-visible", hero.getBoundingClientRect().bottom < 80);
      }
      puzzles.update();
      ticking = false;
    });
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => {
    puzzles.rebuild();
    puzzles.update();
    bindTilt();
  });

  requestAnimationFrame(() => {
    bill.draw();
    puzzles.rebuild();
    puzzles.update();
  });
  onScroll();
}

boot();
