import * as THREE from "three";

export const INITIATIVES = [
  {
    id: "cleanup",
    title: "Block cleanup bounties",
    pun: "Litter? We hardly know her.",
    status: "Planned",
    short: "Cleanup",
    lat: 18,
    lon: -30,
    body: "Neighbors anywhere post before-and-after photos of a cleaned block and earn FM. The plan is to fight litter and illegal dumping with proof you can see, not a speech.",
  },
  {
    id: "gardens",
    title: "Lots to gardens",
    pun: "Vacant lot? Plot twist.",
    status: "Planned",
    short: "Gardens",
    lat: -12,
    lon: 25,
    body: "Part of a community wallet is planned to help turn vacant lots into gardens. Holders would vote on the next lot. The garden tie-in is with Eddie’s Growing the Earth foundation.",
  },
  {
    id: "shops",
    title: "Local shop perks",
    pun: "Spend the funny money where the coffee is real.",
    status: "Coming",
    short: "Shops",
    lat: 36,
    lon: 78,
    body: "FM holders are planned to get discounts or freebies at participating local shops, food trucks, and barbers in any community that signs on. No shop is listed as live yet.",
  },
  {
    id: "meals",
    title: "MUNY for meals",
    pun: "Tips that restock the fridge, not the yacht.",
    status: "Planned",
    short: "Meals",
    lat: -28,
    lon: 140,
    body: "FM tips are planned to help restock community fridges, with photo proof of every restock. Hungry blocks first. Victory laps later.",
  },
  {
    id: "art",
    title: "Print the next MUNY",
    pun: "Every block can draw the next bill.",
    status: "Coming",
    short: "Art",
    lat: 8,
    lon: -130,
    body: "Design contests for new bills with community artists and youth, winners paid in FM. Practice on the banknote printer, then get involved when a contest opens.",
  },
];

function latLonToVec(lat, lon, radius) {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function makeGlobeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  const ocean = ctx.createLinearGradient(0, 0, 1024, 512);
  ocean.addColorStop(0, "#12082c");
  ocean.addColorStop(1, "#071428");
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = "rgba(60, 240, 255, 0.18)";
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  for (let y = 0; y < 512; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }
  const land = [
    [[150, 120], [230, 90], [280, 150], [250, 230], [190, 250], [140, 190]],
    [[230, 270], [280, 250], [300, 340], [270, 430], [230, 400], [210, 320]],
    [[470, 110], [560, 90], [610, 140], [560, 190], [490, 180]],
    [[500, 200], [580, 190], [610, 280], [560, 360], [500, 330], [470, 250]],
    [[640, 120], [820, 100], [900, 160], [860, 230], [740, 250], [650, 200]],
    [[780, 300], [860, 290], [890, 340], [820, 370], [760, 340]],
  ];
  const colors = ["#ff4fd8", "#8b5cff", "#3cf0ff", "#b6ff4a", "#ff8a3c", "#ff4fd8"];
  land.forEach((points, index) => {
    ctx.fillStyle = colors[index];
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fill();
  });
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function mountWorld({ cardsEl, noteEl, canvas, reducedMotion, lowPower }) {
  cardsEl.innerHTML = "";
  INITIATIVES.forEach((item) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "flip-card tilt";
    card.dataset.id = item.id;
    card.setAttribute("aria-pressed", "false");
    card.innerHTML = `
      <span class="flip-inner">
        <span class="flip-face flip-front">
          <span class="status-pill">${item.status}</span>
          <strong>${item.title}</strong>
          <em>${item.pun}</em>
          <span class="flip-hint">Flip for the plan</span>
        </span>
        <span class="flip-face flip-back">
          <span class="status-pill">${item.status} · not completed</span>
          <strong>${item.title}</strong>
          <span>${item.body}</span>
        </span>
      </span>
    `;
    card.addEventListener("click", () => {
      const open = card.classList.contains("flipped");
      cardsEl.querySelectorAll(".flip-card").forEach((other) => {
        other.classList.remove("flipped");
        other.setAttribute("aria-pressed", "false");
      });
      select(item.id, false);
      if (!open) {
        card.classList.add("flipped");
        card.setAttribute("aria-pressed", "true");
      }
    });
    cardsEl.append(card);
  });

  function select(id, flip) {
    const item = INITIATIVES.find((entry) => entry.id === id);
    cardsEl.querySelectorAll(".flip-card").forEach((card) => {
      const on = card.dataset.id === id;
      card.classList.toggle("hot", on);
      card.classList.toggle("dim", !on);
      if (flip && on) {
        card.classList.add("flipped");
        card.setAttribute("aria-pressed", "true");
      }
    });
    noteEl.textContent = `${item.title}: ${item.body}`;
    pins.forEach((pin) => {
      pin.material.color.set(pin.userData.id === id ? 0xb6ff4a : 0xff4fd8);
    });
  }

  const pins = [];
  if (!canvas) return { select };

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowPower, alpha: true });
  } catch {
    canvas.hidden = true;
    return { select };
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 20);
  camera.position.z = 4.2;
  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const light = new THREE.PointLight(0x3cf0ff, 12, 12);
  light.position.set(2, 2, 3);
  scene.add(light);

  const globe = new THREE.Group();
  scene.add(globe);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(1.25, lowPower ? 32 : 48, lowPower ? 24 : 32),
    new THREE.MeshStandardMaterial({ map: makeGlobeTexture(), roughness: 0.55, metalness: 0.15 }),
  );
  globe.add(sphere);
  globe.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(1.32, 32, 24),
      new THREE.MeshBasicMaterial({ color: 0x3cf0ff, transparent: true, opacity: 0.08, side: THREE.BackSide }),
    ),
  );

  INITIATIVES.forEach((item) => {
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff4fd8 }),
    );
    pin.position.copy(latLonToVec(item.lat, item.lon, 1.3));
    pin.userData.id = item.id;
    globe.add(pin);
    pins.push(pin);
  });

  const pointer = { down: false, x: 0, moved: 0 };
  let yaw = 0.4;
  let pitch = 0.15;
  let running = true;

  function resize() {
    const size = canvas.clientWidth || 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.2 : 1.5));
    renderer.setSize(size, size, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
  }

  canvas.addEventListener("pointerdown", (event) => {
    pointer.down = true;
    pointer.x = event.clientX;
    pointer.moved = 0;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!pointer.down) return;
    const dx = event.clientX - pointer.x;
    pointer.x = event.clientX;
    pointer.moved += Math.abs(dx);
    yaw += dx * 0.008;
  });
  canvas.addEventListener("pointerup", (event) => {
    pointer.down = false;
    if (pointer.moved > 6) return;
    const rect = canvas.getBoundingClientRect();
    const mouse = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, camera);
    const hit = raycaster.intersectObjects(pins)[0];
    if (hit) select(hit.object.userData.id, true);
  });

  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    const rect = canvas.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) return;
    if (!reducedMotion && !pointer.down) yaw += 0.003;
    globe.rotation.y = yaw;
    globe.rotation.x = pitch;
    renderer.render(scene, camera);
    void clock;
  }

  resize();
  window.addEventListener("resize", resize);
  frame();
  noteEl.textContent = "Drag the globe. Tap a pin to open that planned program.";
  return { select };
}
