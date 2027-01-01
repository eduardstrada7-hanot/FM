import {
  INK_PRESETS,
  STAMP_CHOICES,
  billId,
  billSerial,
  downloadCanvas,
  processFace,
  renderBill,
  resolveInk,
} from "./bill.js";

const PAPERS = [
  ["crisp", "Crisp"],
  ["aged", "Aged"],
  ["crumpled", "Crumpled"],
  ["burnt", "Burnt edges"],
  ["foil", "Glossy foil"],
  ["glitch", "Glitch stripe"],
];
const BORDERS = [
  ["classic", "Classic"],
  ["ornate", "Ornate"],
  ["ticket", "Ticket"],
  ["deco", "Deco"],
];
const GUILLOCHE = [
  ["wave", "Wave"],
  ["spiro", "Spirograph"],
  ["lattice", "Lattice"],
  ["rings", "Rings"],
];
const SEALS = [
  ["both", "Both sides"],
  ["left", "Left"],
  ["right", "Right"],
  ["corners", "Corners"],
  ["none", "No seal"],
];
const FACE_MODES = [
  ["text", "Name only"],
  ["logo", "Logo portrait"],
  ["mascot", "Mascot"],
  ["photo", "Your photo"],
];
const FILTERS = [
  ["none", "Plain"],
  ["engrave", "Engraving"],
  ["halftone", "Halftone"],
  ["duotone", "Duotone"],
  ["pixel", "Pixel"],
];
const MASCOTS = [
  ["grin", "Grin"],
  ["wink", "Wink"],
  ["diamond", "Diamond"],
  ["coin", "Coin face"],
];
const GRAFFITI = [
  ["spray", "Fat cap"],
  ["drip", "Wet paint"],
  ["marker", "Marker tag"],
  ["throwie", "Throw-up"],
  ["wild", "Wildstyle"],
  ["bubble", "Bubble"],
  ["stencil", "Stencil"],
  ["ghost", "Ghost tag"],
  ["chrome", "Chrome tag", true],
  ["goldtag", "Gold marker", true],
];

const UNLOCK_KEY = "funymuny-unlocks";

function readUnlocks() {
  try {
    const value = JSON.parse(localStorage.getItem(UNLOCK_KEY) || "[]");
    return new Set(Array.isArray(value) ? value : []);
  } catch {
    return new Set();
  }
}
const DENOMS = ["1", "5", "20", "100", "1000000"];

function chipRow(id, items, active) {
  return `<div class="chips" id="${id}">${items
    .map(([value, label]) => `<button type="button" data-value="${value}" class="${value === active ? "on" : ""}">${label}</button>`)
    .join("")}</div>`;
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

export function bindBillMaker({ logo, toast, shareHref, siteUrl, onPrint }) {
  const canvas = document.getElementById("billCanvas");
  const form = document.getElementById("billForm");
  const nameInput = document.getElementById("billName");
  const faceInput = document.getElementById("billFace");
  const graffitiInput = document.getElementById("billGraffiti");
  const graffitiOn = document.getElementById("graffitiOn");
  const serialInput = document.getElementById("billSerial");
  const customDenom = document.getElementById("customDenom");
  const idEl = document.getElementById("billId");

  const state = {
    denom: "100",
    ink: "holo",
    primary: "#2a1848",
    secondary: "#f7efe4",
    accent: "#ff4fd8",
    paper: "crisp",
    border: "classic",
    guilloche: "wave",
    guillocheSeed: Math.floor(Math.random() * 1_000_000),
    serial: billSerial(),
    seal: "both",
    faceMode: "text",
    faceFilter: "none",
    mascot: "grin",
    photo: null,
    photoSource: null,
    stamps: [],
    graffitiStyle: "spray",
    graffitiSeed: Math.floor(Math.random() * 1_000_000_000),
    effects: { holo: false, glitch: false, halftone: false, watermark: true },
    watermark: "FUNYMUNY",
    signature: [],
  };
  serialInput.value = state.serial;

  let drag = null;
  let drawing = false;
  let photoCacheKey = "";

  function graffitiText() {
    return graffitiInput.value.trim() || nameInput.value.trim();
  }

  function options() {
    const ink = resolveInk(state);
    const photoKey = `${state.faceFilter}|${ink.ink}|${state.photoSource ? "1" : "0"}`;
    if (state.photoSource && photoKey !== photoCacheKey) {
      state.photo = processFace(state.photoSource, state.faceFilter, ink);
      photoCacheKey = photoKey;
    }
    const next = {
      name: nameInput.value,
      face: faceInput.value,
      graffitiName: graffitiInput.value,
      denom: state.denom,
      ink: state.ink,
      primary: state.primary,
      secondary: state.secondary,
      accent: state.accent,
      paper: state.paper,
      border: state.border,
      guilloche: state.guilloche,
      guillocheSeed: state.guillocheSeed,
      serial: state.serial,
      seal: state.seal,
      faceMode: state.faceMode,
      faceFilter: state.faceFilter,
      mascot: state.mascot,
      photo: state.photo,
      stamps: state.stamps,
      graffiti: graffitiOn.checked && graffitiText().length > 0,
      graffitiStyle: state.graffitiStyle,
      graffitiSeed: state.graffitiSeed,
      effects: state.effects,
      watermark: state.watermark,
      signature: state.signature,
    };
    next.billId = billId(next);
    return next;
  }

  function draw() {
    const ready = graffitiText().length > 0;
    document.getElementById("graffitiBox").hidden = !ready;
    if (!ready) graffitiOn.checked = false;
    document.getElementById("graffitiControls").hidden = !graffitiOn.checked;
    const next = options();
    renderBill(canvas, logo, next);
    idEl.textContent = next.billId;
  }

  function setChip(row, value) {
    row.querySelectorAll("button").forEach((button) => button.classList.toggle("on", button.dataset.value === value));
  }

  function syncPickers() {
    const ink = resolveInk(state.ink === "custom" ? state : { ink: state.ink });
    document.getElementById("primaryInk").value = state.ink === "custom" ? state.primary : ink.ink;
    document.getElementById("secondaryInk").value = state.ink === "custom" ? state.secondary : ink.paper[0];
    document.getElementById("accentInk").value = state.ink === "custom" ? state.accent : ink.accent;
  }

  function bindChips(id, key, after) {
    document.getElementById(id).addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button || button.getAttribute("aria-disabled") === "true") return;
      state[key] = button.dataset.value;
      setChip(document.getElementById(id), state[key]);
      after?.();
      draw();
    });
  }

  function paintCosmetics() {
    const unlocks = readUnlocks();
    document.getElementById("inkChips").innerHTML = Object.entries(INK_PRESETS)
      .map(([value, preset]) => {
        const locked = preset.rare && !unlocks.has(`ink:${value}`);
        return `<button type="button" data-value="${value}" class="${value === state.ink ? "on" : ""}" ${locked ? "aria-disabled=\"true\"" : ""}>${locked ? "Locked · " : ""}${preset.label}</button>`;
      })
      .join("") + `<button type="button" data-value="custom" class="${state.ink === "custom" ? "on" : ""}">Custom</button>`;
    document.getElementById("graffitiStyles").innerHTML = GRAFFITI.map(([value, label, rare]) => {
      const locked = rare && !unlocks.has(`graffiti:${value}`);
      return `<button type="button" data-style="${value}" class="${value === state.graffitiStyle ? "on" : ""}" ${locked ? "aria-disabled=\"true\"" : ""}>${locked ? "Locked · " : ""}${label}</button>`;
    }).join("");
    document.getElementById("stampChoices").innerHTML = STAMP_CHOICES.map((stamp) => {
      const locked = stamp.rare && !unlocks.has(`stamp:${stamp.id}`);
      return `<button type="button" data-stamp="${stamp.label}" ${locked ? "aria-disabled=\"true\"" : ""}>${locked ? "Locked · " : ""}${stamp.label}</button>`;
    }).join("");
  }

  paintCosmetics();
  document.getElementById("paperChips").outerHTML = chipRow("paperChips", PAPERS, state.paper);
  document.getElementById("borderChips").outerHTML = chipRow("borderChips", BORDERS, state.border);
  document.getElementById("guillocheChips").outerHTML = chipRow("guillocheChips", GUILLOCHE, state.guilloche);
  document.getElementById("sealChips").outerHTML = chipRow("sealChips", SEALS, state.seal);
  document.getElementById("faceModeChips").outerHTML = chipRow("faceModeChips", FACE_MODES, state.faceMode);
  document.getElementById("filterChips").outerHTML = chipRow("filterChips", FILTERS, state.faceFilter);
  document.getElementById("mascotChips").outerHTML = chipRow("mascotChips", MASCOTS, state.mascot);
  document.getElementById("denomChips").innerHTML = DENOMS.map(
    (value) => `<button type="button" data-denom="${value}" class="${value === "100" ? "on" : ""}">${value === "1000000" ? "1,000,000" : value}</button>`,
  ).join("");

  form.querySelectorAll("[data-tab]").forEach((tab) => {
    tab.addEventListener("click", () => {
      form.querySelectorAll("[data-tab]").forEach((el) => el.classList.toggle("on", el === tab));
      form.querySelectorAll("[data-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.panel !== tab.dataset.tab;
      });
    });
  });

  bindChips("inkChips", "ink", () => {
    if (state.ink !== "custom") {
      const preset = resolveInk({ ink: state.ink });
      state.primary = preset.ink;
      state.secondary = preset.paper[0];
      state.accent = preset.accent;
    }
    syncPickers();
    photoCacheKey = "";
  });
  document.getElementById("inkChips").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (button?.getAttribute("aria-disabled") === "true") toast("Spin the printer to unlock that ink");
  });
  bindChips("paperChips", "paper");
  bindChips("borderChips", "border");
  bindChips("guillocheChips", "guilloche");
  bindChips("sealChips", "seal");
  bindChips("faceModeChips", "faceMode");
  bindChips("filterChips", "faceFilter", () => {
    photoCacheKey = "";
  });
  bindChips("mascotChips", "mascot");

  ["primaryInk", "secondaryInk", "accentInk"].forEach((id) => {
    document.getElementById(id).addEventListener("input", (event) => {
      state.ink = "custom";
      setChip(document.getElementById("inkChips"), "custom");
      if (id === "primaryInk") state.primary = event.target.value;
      if (id === "secondaryInk") state.secondary = event.target.value;
      if (id === "accentInk") state.accent = event.target.value;
      photoCacheKey = "";
      draw();
    });
  });

  document.getElementById("denomChips").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    state.denom = button.dataset.denom;
    customDenom.value = "";
    document.querySelectorAll("#denomChips button").forEach((el) => el.classList.toggle("on", el === button));
    draw();
  });
  customDenom.addEventListener("input", () => {
    const value = customDenom.value.replace(/[^\d]/g, "").slice(0, 12);
    customDenom.value = value;
    if (!value) return;
    state.denom = value;
    document.querySelectorAll("#denomChips button").forEach((el) => el.classList.remove("on"));
    draw();
  });

  serialInput.addEventListener("input", () => {
    state.serial = serialInput.value.slice(0, 16);
    draw();
  });
  document.getElementById("serialRandom").addEventListener("click", () => {
    state.serial = billSerial();
    serialInput.value = state.serial;
    draw();
  });
  document.getElementById("guillocheRemix").addEventListener("click", () => {
    state.guillocheSeed = Math.floor(Math.random() * 1_000_000);
    draw();
  });

  document.getElementById("faceUpload").addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("That file is not a picture");
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      state.photoSource = image;
      state.faceMode = "photo";
      photoCacheKey = "";
      setChip(document.getElementById("faceModeChips"), "photo");
      draw();
      toast("Photo stays in this browser");
    } catch {
      toast("Could not read that picture");
    } finally {
      URL.revokeObjectURL(url);
    }
  });

  document.getElementById("stampChoices").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.getAttribute("aria-disabled") === "true") {
      toast("Spin the printer to unlock that stamp");
      return;
    }
    state.stamps.push({
      label: button.dataset.stamp,
      x: 420 + Math.random() * 520,
      y: 180 + Math.random() * 260,
      rot: (Math.random() - 0.5) * 0.5,
    });
    draw();
  });
  document.getElementById("stampClear").addEventListener("click", () => {
    state.stamps = [];
    draw();
  });

  ["holoFx", "glitchFx", "halftoneFx", "watermarkFx"].forEach((id) => {
    document.getElementById(id).addEventListener("change", (event) => {
      const key = id.replace("Fx", "");
      state.effects[key === "watermark" ? "watermark" : key] = event.target.checked;
      if (id === "holoFx") state.effects.holo = event.target.checked;
      if (id === "glitchFx") state.effects.glitch = event.target.checked;
      if (id === "halftoneFx") state.effects.halftone = event.target.checked;
      if (id === "watermarkFx") state.effects.watermark = event.target.checked;
      draw();
    });
  });
  document.getElementById("watermarkText").addEventListener("input", (event) => {
    state.watermark = event.target.value.slice(0, 18) || "FUNYMUNY";
    draw();
  });

  const pad = document.getElementById("signaturePad");
  const padCtx = pad.getContext("2d");
  function paintPad() {
    padCtx.clearRect(0, 0, pad.width, pad.height);
    padCtx.strokeStyle = "#f7f3ff";
    padCtx.lineWidth = 2;
    padCtx.lineCap = "round";
    state.signature.forEach((stroke) => {
      if (stroke.length < 2) return;
      padCtx.beginPath();
      stroke.forEach((point, index) => {
        const x = point.x * pad.width;
        const y = point.y * pad.height;
        if (index === 0) padCtx.moveTo(x, y);
        else padCtx.lineTo(x, y);
      });
      padCtx.stroke();
    });
  }
  function padPoint(event) {
    const rect = pad.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) / rect.width,
      y: (event.clientY - rect.top) / rect.height,
    };
  }
  pad.addEventListener("pointerdown", (event) => {
    drawing = true;
    pad.setPointerCapture(event.pointerId);
    state.signature.push([padPoint(event)]);
    paintPad();
  });
  pad.addEventListener("pointermove", (event) => {
    if (!drawing) return;
    state.signature[state.signature.length - 1].push(padPoint(event));
    paintPad();
    draw();
  });
  pad.addEventListener("pointerup", () => {
    drawing = false;
    draw();
  });
  document.getElementById("signatureClear").addEventListener("click", () => {
    state.signature = [];
    paintPad();
    draw();
  });

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  }
  canvas.addEventListener("pointerdown", (event) => {
    const point = canvasPoint(event);
    for (let i = state.stamps.length - 1; i >= 0; i -= 1) {
      const stamp = state.stamps[i];
      if (Math.abs(point.x - stamp.x) < 90 && Math.abs(point.y - stamp.y) < 36) {
        drag = { index: i, dx: point.x - stamp.x, dy: point.y - stamp.y };
        canvas.setPointerCapture(event.pointerId);
        event.preventDefault();
        return;
      }
    }
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const point = canvasPoint(event);
    const stamp = state.stamps[drag.index];
    stamp.x = point.x - drag.dx;
    stamp.y = point.y - drag.dy;
    draw();
  });
  canvas.addEventListener("pointerup", () => {
    drag = null;
  });

  nameInput.addEventListener("input", draw);
  faceInput.addEventListener("input", draw);
  graffitiInput.addEventListener("input", draw);
  graffitiOn.addEventListener("change", draw);
  document.getElementById("graffitiStyles").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.getAttribute("aria-disabled") === "true") {
      toast("Spin the printer to unlock that tag");
      return;
    }
    state.graffitiStyle = button.dataset.style;
    document.querySelectorAll("#graffitiStyles button").forEach((el) => el.classList.toggle("on", el === button));
    draw();
  });
  document.getElementById("graffitiRemix").addEventListener("click", () => {
    state.graffitiSeed = Math.floor(Math.random() * 1_000_000_000);
    draw();
  });

  document.getElementById("randomBill").addEventListener("click", () => {
    const unlocks = readUnlocks();
    state.ink = pick(Object.keys(INK_PRESETS).filter((key) => !INK_PRESETS[key].rare || unlocks.has(`ink:${key}`)));
    state.paper = pick(PAPERS)[0];
    state.border = pick(BORDERS)[0];
    state.guilloche = pick(GUILLOCHE)[0];
    state.guillocheSeed = Math.floor(Math.random() * 1_000_000);
    state.denom = pick([...DENOMS, String(Math.floor(Math.random() * 9000 + 2))]);
    state.seal = pick(SEALS)[0];
    state.faceMode = state.photoSource ? pick(FACE_MODES)[0] : pick(FACE_MODES.filter((item) => item[0] !== "photo"))[0];
    state.faceFilter = pick(FILTERS)[0];
    state.mascot = pick(MASCOTS)[0];
    state.serial = billSerial();
    state.graffitiStyle = pick(GRAFFITI.filter((item) => !item[2] || readUnlocks().has(`graffiti:${item[0]}`)))[0];
    state.graffitiSeed = Math.floor(Math.random() * 1_000_000_000);
    state.effects = {
      holo: Math.random() > 0.5,
      glitch: Math.random() > 0.65,
      halftone: Math.random() > 0.7,
      watermark: true,
    };
    const stampPool = STAMP_CHOICES.filter((stamp) => !stamp.rare || unlocks.has(`stamp:${stamp.id}`));
    state.stamps = Array.from({ length: 1 + Math.floor(Math.random() * 3) }, () => ({
      label: pick(stampPool).label,
      x: 360 + Math.random() * 640,
      y: 160 + Math.random() * 300,
      rot: (Math.random() - 0.5) * 0.6,
    }));
    serialInput.value = state.serial;
    customDenom.value = DENOMS.includes(state.denom) ? "" : state.denom;
    const preset = resolveInk({ ink: state.ink });
    state.primary = preset.ink;
    state.secondary = preset.paper[0];
    state.accent = preset.accent;
    syncPickers();
    setChip(document.getElementById("inkChips"), state.ink);
    setChip(document.getElementById("paperChips"), state.paper);
    setChip(document.getElementById("borderChips"), state.border);
    setChip(document.getElementById("guillocheChips"), state.guilloche);
    setChip(document.getElementById("sealChips"), state.seal);
    setChip(document.getElementById("faceModeChips"), state.faceMode);
    setChip(document.getElementById("filterChips"), state.faceFilter);
    setChip(document.getElementById("mascotChips"), state.mascot);
    document.querySelectorAll("#denomChips button").forEach((el) => el.classList.toggle("on", el.dataset.denom === state.denom));
    document.querySelectorAll("#graffitiStyles button").forEach((el) => el.classList.toggle("on", el.dataset.style === state.graffitiStyle));
    document.getElementById("holoFx").checked = state.effects.holo;
    document.getElementById("glitchFx").checked = state.effects.glitch;
    document.getElementById("halftoneFx").checked = state.effects.halftone;
    document.getElementById("watermarkFx").checked = state.effects.watermark;
    photoCacheKey = "";
    draw();
    toast("Fresh one-of-a-kind bill");
  });

  document.getElementById("downloadBill").addEventListener("click", async () => {
    draw();
    try {
      await downloadCanvas(canvas, `funymuny-${state.serial}.png`);
      onPrint?.();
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
    const file = blob ? new File([blob], `funymuny-${state.serial}.png`, { type: "image/png" }) : null;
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

  function syncForm() {
    nameInput.value = nameInput.value;
    serialInput.value = state.serial;
    customDenom.value = DENOMS.includes(state.denom) ? "" : state.denom;
    document.getElementById("watermarkText").value = state.watermark;
    graffitiOn.checked = Boolean(state.graffitiOn);
    setChip(document.getElementById("inkChips"), state.ink);
    setChip(document.getElementById("paperChips"), state.paper);
    setChip(document.getElementById("borderChips"), state.border);
    setChip(document.getElementById("guillocheChips"), state.guilloche);
    setChip(document.getElementById("sealChips"), state.seal);
    setChip(document.getElementById("faceModeChips"), state.faceMode);
    setChip(document.getElementById("filterChips"), state.faceFilter);
    setChip(document.getElementById("mascotChips"), state.mascot);
    document.querySelectorAll("#denomChips button").forEach((el) => el.classList.toggle("on", el.dataset.denom === state.denom));
    document.querySelectorAll("#graffitiStyles button").forEach((el) => el.classList.toggle("on", el.dataset.style === state.graffitiStyle));
    document.getElementById("holoFx").checked = state.effects.holo;
    document.getElementById("glitchFx").checked = state.effects.glitch;
    document.getElementById("halftoneFx").checked = state.effects.halftone;
    document.getElementById("watermarkFx").checked = state.effects.watermark;
    syncPickers();
    photoCacheKey = "";
    draw();
  }

  function exportDesign() {
    draw();
    return {
      name: nameInput.value.slice(0, 28),
      face: faceInput.value.slice(0, 42),
      graffitiName: graffitiInput.value.slice(0, 22),
      graffitiOn: graffitiOn.checked,
      denom: state.denom,
      ink: state.ink,
      primary: state.primary,
      secondary: state.secondary,
      accent: state.accent,
      paper: state.paper,
      border: state.border,
      guilloche: state.guilloche,
      guillocheSeed: state.guillocheSeed,
      serial: state.serial,
      seal: state.seal,
      faceMode: state.faceMode === "photo" ? "logo" : state.faceMode,
      faceFilter: state.faceFilter,
      mascot: state.mascot,
      stamps: state.stamps.slice(0, 12),
      graffitiStyle: state.graffitiStyle,
      graffitiSeed: state.graffitiSeed,
      effects: { ...state.effects },
      watermark: state.watermark,
      signature: state.signature.slice(0, 24),
    };
  }

  function applyDesign(design) {
    if (!design || typeof design !== "object") return;
    nameInput.value = String(design.name || "WE THE PEOPLE").slice(0, 28);
    faceInput.value = String(design.face || "IN FUN WE TRUST").slice(0, 42);
    graffitiInput.value = String(design.graffitiName || "").slice(0, 22);
    state.denom = String(design.denom || "100").slice(0, 12);
    state.ink = INK_PRESETS[design.ink] || design.ink === "custom" ? design.ink : "holo";
    state.primary = design.primary || state.primary;
    state.secondary = design.secondary || state.secondary;
    state.accent = design.accent || state.accent;
    state.paper = design.paper || state.paper;
    state.border = design.border || state.border;
    state.guilloche = design.guilloche || state.guilloche;
    state.guillocheSeed = Number(design.guillocheSeed) || state.guillocheSeed;
    state.serial = String(design.serial || state.serial).slice(0, 16);
    state.seal = design.seal || state.seal;
    state.faceMode = design.faceMode === "photo" ? "logo" : design.faceMode || "text";
    state.faceFilter = design.faceFilter || "none";
    state.mascot = design.mascot || "grin";
    state.stamps = Array.isArray(design.stamps) ? design.stamps.slice(0, 12) : [];
    state.graffitiStyle = design.graffitiStyle || "spray";
    state.graffitiSeed = Number(design.graffitiSeed) || state.graffitiSeed;
    state.effects = {
      holo: Boolean(design.effects?.holo),
      glitch: Boolean(design.effects?.glitch),
      halftone: Boolean(design.effects?.halftone),
      watermark: design.effects?.watermark !== false,
    };
    state.watermark = String(design.watermark || "FUNYMUNY").slice(0, 18);
    state.signature = Array.isArray(design.signature) ? design.signature : [];
    state.graffitiOn = Boolean(design.graffitiOn);
    state.photo = null;
    state.photoSource = null;
    paintCosmetics();
    syncForm();
  }

  function renderThumb() {
    const previous = state.faceMode;
    if (state.faceMode === "photo") state.faceMode = "logo";
    draw();
    const thumb = document.createElement("canvas");
    thumb.width = 420;
    thumb.height = 192;
    thumb.getContext("2d").drawImage(canvas, 0, 0, 420, 192);
    state.faceMode = previous;
    draw();
    return thumb.toDataURL("image/jpeg", 0.62);
  }

  syncPickers();
  draw();
  return {
    draw,
    snapshot() {
      return {
        name: nameInput.value,
        face: faceInput.value,
        graffitiName: graffitiInput.value,
        serial: state.serial,
      };
    },
    exportDesign,
    applyDesign,
    renderThumb,
    refreshCosmetics: paintCosmetics,
  };
}
