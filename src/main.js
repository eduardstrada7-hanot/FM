import { CONFIG, copyLabel, copyValue, contactHref } from "./config.js";
import { billSerial, downloadCanvas, renderBill } from "./bill.js";
import { mountStickers } from "./stickers.js";
import { mountWorld } from "./world.js";
import { createScene } from "./scene.js";
import { createPuzzles } from "./puzzle.js";
import { loadGraffitiFonts } from "./graffiti.js";
import { bindStaking } from "./staking.js";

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

function bindBill(logo) {
  const canvas = document.getElementById("billCanvas");
  const nameInput = document.getElementById("billName");
  const faceInput = document.getElementById("billFace");
  const graffitiInput = document.getElementById("billGraffiti");
  const graffitiOn = document.getElementById("graffitiOn");
  const graffitiBox = document.getElementById("graffitiBox");
  const graffitiControls = document.getElementById("graffitiControls");
  let denom = "100";
  let ink = "holo";
  let serial = billSerial();
  let graffitiStyle = "spray";
  let graffitiSeed = Math.floor(Math.random() * 1_000_000_000);

  function graffitiText() {
    return graffitiInput.value.trim() || nameInput.value.trim();
  }

  function syncGraffitiUi() {
    const ready = graffitiText().length > 0;
    graffitiBox.hidden = !ready;
    if (!ready) graffitiOn.checked = false;
    graffitiControls.hidden = !graffitiOn.checked;
  }

  function draw() {
    syncGraffitiUi();
    renderBill(canvas, logo, {
      name: nameInput.value,
      face: faceInput.value,
      graffitiName: graffitiInput.value,
      denom,
      ink,
      serial,
      graffiti: graffitiOn.checked && graffitiText().length > 0,
      graffitiStyle,
      graffitiSeed,
    });
  }

  nameInput.addEventListener("input", draw);
  faceInput.addEventListener("input", draw);
  graffitiInput.addEventListener("input", draw);
  graffitiOn.addEventListener("change", draw);
  document.getElementById("graffitiStyles").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    graffitiStyle = button.dataset.style;
    document.querySelectorAll("#graffitiStyles button").forEach((el) => el.classList.toggle("on", el === button));
    draw();
  });
  document.getElementById("graffitiRemix").addEventListener("click", () => {
    graffitiSeed = Math.floor(Math.random() * 1_000_000_000);
    draw();
  });
  document.getElementById("denomChips").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    denom = button.dataset.denom;
    document.querySelectorAll("#denomChips button").forEach((el) => el.classList.toggle("on", el === button));
    serial = billSerial();
    draw();
  });
  document.getElementById("inkChips").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    ink = button.dataset.ink;
    document.querySelectorAll("#inkChips button").forEach((el) => el.classList.toggle("on", el === button));
    draw();
  });
  document.getElementById("downloadBill").addEventListener("click", async () => {
    draw();
    try {
      await downloadCanvas(canvas, `funymuny-${serial}.png`);
      toast("Bill downloaded");
    } catch {
      toast("Could not download the bill");
    }
  });
  const share = document.getElementById("shareBill");
  share.href = shareHref("I printed my own FunyMuny. Funny money, serious mission.");
  share.addEventListener("click", async (event) => {
    event.preventDefault();
    draw();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = blob ? new File([blob], `funymuny-${serial}.png`, { type: "image/png" }) : null;
    const text = graffitiOn.checked
      ? "I sprayed my name on a FunyMuny bill. Funny money, serious mission."
      : "I printed my own FunyMuny. Funny money, serious mission.";
    share.href = shareHref(text);
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text: `${text} ${siteUrl()} #FunyMuny $FM`, title: "FunyMuny bill" });
        toast("Bill shared");
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    window.open(share.href, "_blank", "noopener,noreferrer");
  });
  draw();
  return {
    draw,
    snapshot() {
      return {
        name: nameInput.value,
        face: faceInput.value,
        graffitiName: graffitiInput.value,
        serial,
      };
    },
  };
}

function bindPress(scene) {
  let count = 0;
  const slot = document.getElementById("pressSlot");
  const countEl = document.getElementById("printCount");
  document.getElementById("printBtn").addEventListener("click", () => {
    count += 1;
    countEl.textContent = String(count);
    const bill = document.createElement("div");
    bill.className = "mini-bill";
    bill.textContent = "$FM";
    slot.append(bill);
    window.setTimeout(() => bill.remove(), 900);
    scene?.spawnRain(8);
  });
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

  await document.fonts.ready;
  await loadGraffitiFonts();
  bindStaking({ reducedMotion });
  const logo = await loadImage("/fm-logo.webp");
  const bill = bindBill(logo);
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

  let scene = null;
  try {
    scene = createScene({
      canvas: document.getElementById("webgl"),
      lowPower,
      reducedMotion,
      onReady: () => document.getElementById("heroStage").classList.add("webgl-on"),
    });
  } catch {
    document.getElementById("heroHint").textContent = "The full $FM token image";
  }
  bindPress(scene);
  bindTilt();

  const puzzles = createPuzzles({ reducedMotion, lowPower });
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
