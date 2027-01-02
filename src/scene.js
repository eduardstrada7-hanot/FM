import * as THREE from "three";

function loadBillTexture(loader, onReady) {
  const texture = loader.load("/fm-bill.webp", () => {
    texture.colorSpace = THREE.SRGBColorSpace;
    onReady?.();
  });
  return texture;
}

export function createScene({ canvas, lowPower, reducedMotion, onReady, onRain }) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !lowPower,
    alpha: true,
    powerPreference: lowPower ? "low-power" : "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 80);
  camera.position.set(0, 0.1, 7.2);

  const hemi = new THREE.HemisphereLight(0xf4e9ff, 0x1a1030, 1.1);
  const key = new THREE.PointLight(0xff4fd8, 8, 18);
  key.position.set(-3, 2, 4);
  const fill = new THREE.PointLight(0x3cf0ff, 7, 18);
  fill.position.set(3, -1, 3);
  const rim = new THREE.DirectionalLight(0xffffff, 1.35);
  rim.position.set(0, 4, 2);
  scene.add(hemi, key, fill, rim);

  const world = new THREE.Group();
  scene.add(world);

  const coinGroup = new THREE.Group();
  const billGroup = new THREE.Group();
  world.add(coinGroup, billGroup);

  const loader = new THREE.TextureLoader();
  const logo = loader.load("/fm-logo.webp", () => {
    logo.colorSpace = THREE.SRGBColorSpace;
    logo.anisotropy = lowPower ? 1 : 4;
    onReady?.();
  });
  const billTex = loadBillTexture(loader);
  billTex.colorSpace = THREE.SRGBColorSpace;

  const faceMat = new THREE.MeshBasicMaterial({
    map: logo,
    toneMapped: false,
  });
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xf6f1ff,
    metalness: 0.92,
    roughness: 0.22,
  });
  const coin = new THREE.Mesh(new THREE.BoxGeometry(2.35, 2.35, 0.12), [
    edgeMat,
    edgeMat,
    edgeMat,
    edgeMat,
    faceMat,
    faceMat,
  ]);
  coinGroup.add(coin);

  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(1.72, 0.035, 12, 80),
    new THREE.MeshBasicMaterial({ color: 0x3cf0ff, transparent: true, opacity: 0.55 }),
  );
  coinGroup.add(halo);
  billGroup.visible = false;

  const billMat = new THREE.MeshBasicMaterial({
    map: billTex,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
  });
  const billMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.24), billMat);
  const billBack = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.24), billMat);
  billBack.rotation.y = Math.PI;
  billBack.position.z = -0.012;
  billGroup.add(billMesh, billBack);
  const floaters = [];
  const floaterCount = reducedMotion ? 0 : lowPower ? 7 : 14;
  for (let i = 0; i < floaterCount; i += 1) {
    const isCoin = i % 3 === 0;
    const mesh = isCoin
      ? new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.42, 0.04),
          [
            new THREE.MeshStandardMaterial({ color: 0xf6f1ff, metalness: 0.7, roughness: 0.25 }),
            new THREE.MeshStandardMaterial({ color: 0xf6f1ff, metalness: 0.7, roughness: 0.25 }),
            new THREE.MeshStandardMaterial({ color: 0xf6f1ff, metalness: 0.7, roughness: 0.25 }),
            new THREE.MeshStandardMaterial({ color: 0xf6f1ff, metalness: 0.7, roughness: 0.25 }),
            new THREE.MeshBasicMaterial({ map: logo, toneMapped: false }),
            new THREE.MeshBasicMaterial({ map: logo, toneMapped: false }),
          ],
        )
      : new THREE.Mesh(
          new THREE.PlaneGeometry(0.72, 0.32),
          new THREE.MeshBasicMaterial({ map: billTex, side: THREE.DoubleSide, transparent: true }),
        );
    mesh.userData = {
      base: new THREE.Vector3(1.1 + Math.random() * 3.4, (Math.random() - 0.5) * 4.2, -1 - Math.random() * 2.4),
      spin: 0.2 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      rain: false,
    };
    mesh.position.copy(mesh.userData.base);
    world.add(mesh);
    floaters.push(mesh);
  }

  const rain = [];
  const pointer = { x: 0, y: 0, down: false, drag: false, lastX: 0, moved: 0 };
  const spin = { x: 0.12, y: 0.18, vx: 0, vy: 0, drag: 0 };
  let paused = false;
  let running = true;
  let width = 1;
  let height = 1;
  let heroY = 0.18;

  function resize() {
    width = document.documentElement.clientWidth || window.innerWidth;
    height = document.documentElement.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.6);
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    placeHero();
  }

  function placeHero() {
    const mobile = width < 860;
    camera.position.z = mobile ? 8.4 : 7.1;
    const dist = camera.position.z;
    const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist;
    const visW = visH * camera.aspect;
    const stage = document.getElementById("heroStage")?.getBoundingClientRect();
    const cx = stage ? stage.left + stage.width / 2 : width * (mobile ? 0.5 : 0.72);
    const foot = document.querySelector(".hero-foot")?.getBoundingClientRect();
    const captionRoom = Math.max(108, (foot?.height || 78) + 22);
    const usable = Math.max(180, (stage?.height || 420) - captionRoom);
    const cy = stage ? stage.top + usable * (mobile ? 0.46 : 0.48) : height * 0.38;
    const tokenX = ((cx / width) * 2 - 1) * (visW / 2);
    heroY = -(((cy / height) * 2 - 1) * (visH / 2));
    const stageWorldW = ((stage?.width || width * 0.9) / width) * visW;
    const stageWorldH = (usable / height) * visH;
    const ring = 3.55;
    const tokenScale = Math.min(mobile ? 0.56 : 0.68, (stageWorldW * 0.7) / ring, (stageWorldH * 0.78) / ring);
    coinGroup.position.set(tokenX, heroY, 0.2);
    coinGroup.scale.setScalar(tokenScale);
    billGroup.visible = false;
    floaters.forEach((mesh, i) => {
      const side = mobile ? (i % 2 === 0 ? -1.45 : 1.45) : tokenX + ((i % 5) - 2) * 0.55;
      mesh.userData.base.x = side + (i % 3) * 0.12;
      mesh.userData.base.y = mobile ? heroY + ((i % 4) - 1.5) * 0.42 : ((i % 5) - 2) * 0.7;
    });
  }

  function spawnRain(count) {
    if (reducedMotion) return;
    const n = Math.min(count, lowPower ? 10 : 22);
    for (let i = 0; i < n; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.55, 0.24),
        new THREE.MeshBasicMaterial({ map: billTex, side: THREE.DoubleSide, transparent: true }),
      );
      mesh.position.set(coinGroup.position.x + (Math.random() - 0.5) * 0.6, coinGroup.position.y, 0.4);
      mesh.userData = {
        vx: (Math.random() - 0.5) * 0.08,
        vy: 0.04 + Math.random() * 0.05,
        vz: (Math.random() - 0.5) * 0.04,
        life: 1,
      };
      world.add(mesh);
      rain.push(mesh);
    }
  }

  function onPointerMove(event) {
    const x = event.clientX / width - 0.5;
    const y = event.clientY / height - 0.5;
    pointer.x = x;
    pointer.y = y;
    if (pointer.down) {
      const dx = event.clientX - pointer.lastX;
      pointer.moved += Math.abs(dx) + Math.abs(event.clientY - (pointer.lastY || event.clientY));
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      spin.drag += dx * 0.008;
      spin.vy += dx * 0.0009;
      spin.vx += (event.movementY || 0) * 0.0006;
      pointer.drag = pointer.moved > 6;
    }
  }

  function onPointerDown(event) {
    pointer.down = true;
    pointer.drag = false;
    pointer.moved = 0;
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
  }

  function onPointerUp(event) {
    if (pointer.down && !pointer.drag) {
      spawnRain(lowPower ? 12 : 26);
      onRain?.(event);
    }
    pointer.down = false;
  }

  const hit = document.getElementById("coinHit");
  hit?.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("resize", resize);
  window.visualViewport?.addEventListener("resize", resize);
  const heroFoot = document.querySelector(".hero-foot");
  if (heroFoot && window.ResizeObserver) new ResizeObserver(() => placeHero()).observe(heroFoot);

  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    requestAnimationFrame(frame);
    if (document.hidden) return;
    const t = clock.getElapsedTime();

    if (!reducedMotion && !paused) {
      spin.drag += spin.vy;
      spin.vy *= 0.94;
      spin.x += (pointer.y * 0.28 - spin.x) * 0.08 + spin.vx;
      spin.vx *= 0.9;
      coinGroup.rotation.y = spin.drag + t * 0.55 + pointer.x * 0.35;
      coinGroup.rotation.x = spin.x + Math.sin(t * 0.6) * 0.08;
      coinGroup.position.y = heroY + Math.sin(t * 1.1) * 0.08;
      halo.rotation.z = t * 0.4;
      camera.position.x += (pointer.x * 0.35 - camera.position.x) * 0.04;
      camera.position.y += (-pointer.y * 0.2 - camera.position.y) * 0.04;
      camera.lookAt(0, 0, 0);

      floaters.forEach((mesh) => {
        const u = mesh.userData;
        mesh.position.y = u.base.y + Math.sin(t * u.spin + u.phase) * 0.25;
        mesh.position.x = u.base.x + Math.cos(t * 0.3 + u.phase) * 0.15;
        mesh.rotation.z += 0.004;
        mesh.rotation.y += 0.006;
      });
    } else {
      coinGroup.rotation.y = 0.35;
      coinGroup.rotation.x = 0.08;
    }

    for (let i = rain.length - 1; i >= 0; i -= 1) {
      const mesh = rain[i];
      mesh.userData.vy -= 0.0022;
      mesh.position.x += mesh.userData.vx;
      mesh.position.y += mesh.userData.vy;
      mesh.position.z += mesh.userData.vz;
      mesh.rotation.z += 0.08;
      mesh.userData.life -= 0.012;
      mesh.material.opacity = Math.max(mesh.userData.life, 0);
      if (mesh.userData.life <= 0) {
        world.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        rain.splice(i, 1);
      }
    }

    const hero = document.getElementById("hero");
    const heroBottom = hero ? hero.getBoundingClientRect().bottom : window.innerHeight;
    const fade = Math.max(0, Math.min(1, heroBottom / (window.innerHeight * 0.72)));
    canvas.style.opacity = fade.toFixed(3);
    renderer.render(scene, camera);
  }

  resize();
  frame();

  return {
    spawnRain,
    setPaused(value) {
      paused = value;
      floaters.forEach((mesh) => {
        mesh.visible = !value;
      });
    },
    destroy() {
      running = false;
      renderer.dispose();
    },
  };
}
