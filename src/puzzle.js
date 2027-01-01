function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function rand(seed) {
  const x = Math.sin(seed * 999) * 10000;
  return x - Math.floor(x);
}

function snapshotClone(section) {
  const body = section.querySelector(".section-body");
  const clone = body.cloneNode(true);
  clone.classList.remove("section-body");
  clone.setAttribute("inert", "");
  clone.setAttribute("aria-hidden", "true");
  clone.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  clone.querySelectorAll("canvas").forEach((canvas, index) => {
    const source = body.querySelectorAll("canvas")[index];
    if (!source) return;
    const img = document.createElement("img");
    try {
      img.src = source.toDataURL("image/png");
    } catch {
      img.src = "/fm-logo-256.webp";
    }
    img.alt = "";
    img.style.width = "100%";
    canvas.replaceWith(img);
  });
  clone.querySelectorAll("input, button, a, textarea").forEach((el) => {
    el.setAttribute("tabindex", "-1");
  });
  return clone;
}

export function createPuzzles({ reducedMotion, lowPower }) {
  const sections = [...document.querySelectorAll("[data-puzzle]")];
  if (reducedMotion) {
    sections.forEach((section) => section.classList.remove("is-puzzling"));
    return { update() {}, rebuild() {} };
  }

  const cols = lowPower || window.innerWidth < 860 ? 2 : 4;
  const rows = lowPower || window.innerWidth < 860 ? 3 : 3;
  const state = [];

  function build(section) {
    const layer = section.querySelector(".puzzle-layer");
    const body = section.querySelector(".section-body");
    layer.innerHTML = "";
    const width = body.offsetWidth;
    const height = body.offsetHeight;
    layer.style.top = `${body.offsetTop}px`;
    layer.style.left = `${body.offsetLeft}px`;
    layer.style.width = `${width}px`;
    layer.style.height = `${height}px`;
    layer.style.right = "auto";
    layer.style.bottom = "auto";
    if (!width || !height) return null;
    const pieces = [];
    const cellW = width / cols;
    const cellH = height / rows;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const piece = document.createElement("div");
        piece.className = "puzzle-piece";
        piece.style.width = `${cellW}px`;
        piece.style.height = `${cellH}px`;
        piece.style.left = `${col * cellW}px`;
        piece.style.top = `${row * cellH}px`;
        const clone = snapshotClone(section);
        clone.classList.add("piece-clone");
        clone.style.width = `${width}px`;
        clone.style.transform = `translate(${-col * cellW}px, ${-row * cellH}px)`;
        piece.append(clone);
        layer.append(piece);
        const i = row * cols + col;
        pieces.push({
          el: piece,
          dx: (rand(i + 1) - 0.5) * (lowPower ? 180 : 420),
          dy: (rand(i + 3) - 0.5) * (lowPower ? 160 : 360),
          dz: 80 + rand(i + 5) * (lowPower ? 120 : 280),
          rx: (rand(i + 7) - 0.5) * 70,
          ry: (rand(i + 9) - 0.5) * 90,
          rz: (rand(i + 11) - 0.5) * 40,
        });
      }
    }
    return { section, pieces, locked: 0 };
  }

  function rebuild() {
    state.length = 0;
    sections.forEach((section) => {
      const built = build(section);
      if (built) state.push(built);
    });
  }

  function progressFor(section) {
    const rect = section.getBoundingClientRect();
    const vh = window.innerHeight;
    const enter = clamp((vh * 0.92 - rect.top) / (vh * 0.58), 0, 1);
    const leave = clamp((vh * 0.18 - rect.bottom) / (vh * 0.34), 0, 1);
    return enter * (1 - leave);
  }

  function update() {
    state.forEach((entry) => {
      const locked = progressFor(entry.section);
      entry.locked = locked;
      const assembled = locked > 0.97;
      entry.section.classList.toggle("is-puzzling", !assembled);
      const scatter = 1 - locked;
      const bounce = locked > 0.82 && locked < 0.98 ? Math.sin(((locked - 0.82) / 0.16) * Math.PI) * 10 : 0;
      entry.pieces.forEach((piece) => {
        const x = piece.dx * scatter;
        const y = piece.dy * scatter - bounce;
        const z = piece.dz * scatter;
        piece.el.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${piece.rx * scatter}deg) rotateY(${piece.ry * scatter}deg) rotateZ(${piece.rz * scatter}deg) scale(${0.92 + locked * 0.08})`;
        piece.el.style.opacity = String(0.25 + locked * 0.75);
      });
    });
  }

  rebuild();
  return { update, rebuild };
}
