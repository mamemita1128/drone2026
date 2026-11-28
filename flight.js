"use strict";

const checks = [...document.querySelectorAll(".check-items input")];
const progress = document.querySelector("#progress");
const progressLabel = document.querySelector("#progress-label");

function updateChecklist() {
  progress.value = checks.filter(input => input.checked).length;
  progressLabel.value = progress.value + " / " + checks.length + " 項目";
}

checks.forEach(input => input.addEventListener("change", updateChecklist));
document.querySelector("#clear-checks").addEventListener("click", () => {
  checks.forEach(input => { input.checked = false; });
  updateChecklist();
});
window.addEventListener("pageshow", updateChecklist);

const viewport = document.querySelector("#viewport");
const panel = viewport.closest(".sim-panel");
const cover = document.querySelector("#sim-cover");
const start = document.querySelector("#start");
const reset = document.querySelector("#reset");
const altitude = document.querySelector("#altitude");
const hint = document.querySelector("#sim-hint");
const renderMode = document.querySelector("#render-mode");
const destination = document.querySelector("#destination");
const cameraToggle = document.querySelector("#camera-toggle");
const cameraInset = document.querySelector("#camera-inset");
const cameraLabel = document.querySelector("#camera-label");
const flightLimit = 13.5;
const altitudeLimit = 18;
const buttons = [...panel.querySelectorAll("[data-key]")];
const codes = new Set(buttons.map(button => button.dataset.key));
const keyboard = new Set();
const pointers = new Map();
const drone = { x: 0, y: 0, z: 0, yaw: 0 };
let render;
let frame = 0;
let lastTime;
let wasAirborne = false;
let viewportVisible = true;
let animateScenery = false;
let previousRender = 0;

function create3DView(T) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(54, 1, 0.1, 180);
  const onboard = new T.PerspectiveCamera(76, 1, 0.08, 180);
  const hemisphere = new T.HemisphereLight(0xfffaf0, 0xa49381, 1.65);
  scene.add(hemisphere);
  const sun = new T.DirectionalLight(0xfff9ea, 2.3);
  sun.position.set(-28, 40, 15);
  scene.add(sun);
  let world;
  let activeDestination;

  function mesh(geometry, color, parent, x, y, z) {
    const object = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }

  const boundary = new T.LineLoop(
    new T.BufferGeometry().setFromPoints([
      [-1, -1], [1, -1], [1, 1], [-1, 1]
    ].map(([x, z]) => new T.Vector3(x * flightLimit, 0.032, z * flightLimit))),
    new T.LineDashedMaterial({ color: 0xfff4c2, dashSize: 0.5, gapSize: 0.4 })
  );
  boundary.computeLineDistances();
  scene.add(boundary);
  mesh(new T.CylinderGeometry(1, 1, 0.035, 48), 0x253e40, scene, 0, 0, 0);
  const ring = mesh(new T.RingGeometry(0.78, 0.85, 48), 0xdff989, scene, 0, 0.026, 0);
  ring.rotation.x = -Math.PI / 2;
  mesh(new T.BoxGeometry(0.12, 0.012, 0.68), 0xdff989, scene, 0, 0.027, 0);
  mesh(new T.BoxGeometry(0.58, 0.012, 0.12), 0xdff989, scene, 0, 0.027, 0);

  const model = new T.Group();
  scene.add(model);
  mesh(new T.BoxGeometry(0.65, 0.25, 0.92), 0xdae6db, model, 0, 0.3, 0);
  mesh(new T.BoxGeometry(0.42, 0.16, 0.16), 0xc4fd59, model, 0, 0.32, -0.5);
  mesh(new T.BoxGeometry(0.28, 0.2, 0.2), 0x213136, model, 0, 0.14, -0.41);

  for (const x of [-0.78, 0.78]) {
    for (const z of [-0.58, 0.58]) {
      const arm = mesh(new T.BoxGeometry(Math.hypot(x, z), 0.11, 0.13), 0x324849, model, x / 2, 0.3, z / 2);
      arm.rotation.y = -Math.atan2(z, x);
      mesh(new T.CylinderGeometry(0.13, 0.13, 0.24, 16), 0x273b40, model, x, 0.3, z);
      const rotor = mesh(new T.BoxGeometry(0.69, 0.035, 0.12), 0x162827, model, x, 0.44, z);
      rotor.rotation.y = Math.sign(x * z) * 0.45;
    }
  }

  const shadow = new T.Mesh(new T.CircleGeometry(0.65, 32), new T.MeshBasicMaterial({
    color: 0x132a26, transparent: true, opacity: 0.38, depthWrite: false
  }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  renderer.domElement.setAttribute("aria-hidden", "true");
  viewport.prepend(renderer.domElement);
  let width = 0;
  let height = 0;

  function draw(view, x, y, w, h) {
    view.aspect = w / h;
    view.updateProjectionMatrix();
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    model.visible = view !== onboard;
    renderer.render(scene, view);
  }

  cameraInset.hidden = false;
  cameraToggle.disabled = false;
  return () => {
    if (activeDestination !== destination.value) {
      if (world) {
        scene.remove(world.group);
        world.dispose();
      }
      activeDestination = destination.value;
      const theme = destinations[Number(activeDestination)];
      world = createDestination(T, theme);
      scene.add(world.group);
      scene.background = new T.Color(theme.sky);
      scene.fog = new T.Fog(theme.haze, 45, 139);
      sun.color.setHex(theme.light);
    }

    if (width !== viewport.clientWidth || height !== viewport.clientHeight) {
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    }
    if (!width || !height) return;

    world.animate(performance.now() / 1000);
    model.position.set(drone.x, drone.y, drone.z);
    model.rotation.y = drone.yaw;
    shadow.position.set(drone.x, 0.037, drone.z);
    shadow.material.opacity = Math.max(0.08, 0.38 - drone.y * 0.026);

    camera.position.set(drone.x + 2.2, drone.y + 5.1, drone.z + 7.2);
    camera.lookAt(drone.x, drone.y + 0.5, drone.z - 3.0);
    const sin = Math.sin(drone.yaw);
    const cos = Math.cos(drone.yaw);
    onboard.position.set(drone.x - 0.58 * sin, drone.y + 0.29, drone.z - 0.58 * cos);
    onboard.lookAt(drone.x - 12 * sin, drone.y - 1.15, drone.z - 12 * cos);

    const onboardMain = cameraToggle.getAttribute("aria-pressed") === "true";
    renderer.setScissorTest(true);
    draw(onboardMain ? onboard : camera, 0, 0, width, height);
    draw(onboardMain ? camera : onboard,
      cameraInset.offsetLeft + cameraInset.clientLeft,
      height - cameraInset.offsetTop - cameraInset.clientTop - cameraInset.clientHeight,
      cameraInset.clientWidth, cameraInset.clientHeight);
    renderer.setScissorTest(false);
  };
}

function create2DView() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  viewport.prepend(canvas);

  return () => {
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const density = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
    }
    const scale = Math.min(width, height) / 36;
    const theme = destinations[Number(destination.value)];
    ctx.setTransform(density, 0, 0, density, width * density / 2, height * density / 2);
    ctx.fillStyle = "#" + theme.ground.toString(16);
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#" + theme.park.toString(16);
    ctx.fillRect(-16, -16, 32, 32);
    ctx.fillStyle = "#d5c6aa";
    ctx.fillRect(-2.5, -16, 5, 32);
    ctx.fillRect(-16, -2.1, 32, 4.2);
    ctx.lineWidth = 0.13;
    ctx.strokeStyle = "#fff4c2";
    ctx.strokeRect(-flightLimit, -flightLimit, 2 * flightLimit, 2 * flightLimit);
    for (const side of [-1, 1]) {
      for (let z = -12; z <= 12; z += 6) {
        ctx.fillStyle = "#" + theme.foliage.toString(16);
        ctx.beginPath();
        ctx.arc(side * 15.1, z, 0.88, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#253e40";
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#dff989";
    ctx.strokeRect(-0.25, -0.34, 0.5, 0.68);
    ctx.translate(drone.x, drone.z);
    ctx.rotate(-drone.yaw);
    const size = 1.5 + drone.y * 0.04;
    ctx.scale(size, size);
    ctx.strokeStyle = "#253e40";
    ctx.lineWidth = 0.13;
    for (const x of [-0.53, 0.53]) {
      for (const z of [-0.38, 0.38]) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(x, z);
        ctx.stroke();
        ctx.fillStyle = "#253e40";
        ctx.beginPath();
        ctx.arc(x, z, 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.fillStyle = "#e2eee2";
    ctx.fillRect(-0.23, -0.34, 0.46, 0.68);
    ctx.fillStyle = "#c4fd59";
    ctx.fillRect(-0.17, -0.44, 0.34, 0.18);
  };
}

function isHeld(code) {
  return keyboard.has(code) || [...pointers.values()].includes(code);
}

function axis(positive, negative) {
  return Number(isHeld(positive)) - Number(isHeld(negative));
}

function advance(seconds) {
  const rise = axis("KeyW", "KeyS");
  const turn = axis("KeyA", "KeyD");
  const forward = axis("ArrowUp", "ArrowDown");
  const right = axis("ArrowRight", "ArrowLeft");
  drone.y = Math.max(0, Math.min(altitudeLimit, drone.y + rise * 3.4 * seconds));
  if (drone.y > 0) {
    drone.yaw += turn * 1.65 * seconds;
    const speed = 5 * seconds / Math.max(1, Math.hypot(right, forward));
    const sin = Math.sin(drone.yaw);
    const cos = Math.cos(drone.yaw);
    drone.x = Math.max(-flightLimit, Math.min(flightLimit, drone.x + (right * cos - forward * sin) * speed));
    drone.z = Math.max(-flightLimit, Math.min(flightLimit, drone.z - (right * sin + forward * cos) * speed));
  }
  const airborne = drone.y > 0;
  if (airborne !== wasAirborne) {
    hint.textContent = airborne ? "飛行中。キーやボタンを離すと、その場で静止します。" : "着陸しました。W または「上昇」で再び離陸できます。";
    wasAirborne = airborne;
  }
  const display = drone.y.toFixed(1);
  if (altitude.textContent !== display) altitude.textContent = display;
  render();
}

function tick(time) {
  frame = 0;
  if (keyboard.size || pointers.size) {
    advance(lastTime === undefined ? 0.016 : Math.min((time - lastTime) / 1000, 0.05));
    lastTime = time;
    previousRender = time;
  } else {
    lastTime = undefined;
    if (animateScenery && viewportVisible && time - previousRender >= 32) {
      render();
      previousRender = time;
    }
  }
  queueFrame();
}

function updateInput() {
  buttons.forEach(button => button.classList.toggle("active", isHeld(button.dataset.key)));
  queueFrame();
}

function queueFrame() {
  const shouldAnimate = animateScenery && viewportVisible && !document.hidden;
  if (!frame && (keyboard.size || pointers.size || shouldAnimate)) frame = requestAnimationFrame(tick);
}

function clearInput() {
  keyboard.clear();
  pointers.clear();
  cancelAnimationFrame(frame);
  frame = 0;
  lastTime = undefined;
  updateInput();
}

start.addEventListener("click", () => {
  try {
    render = create3DView(window.THREE);
    animateScenery = true;
    renderMode.textContent = "機体ビュー";
  } catch {
    try {
      render = create2DView();
      renderMode.textContent = "2D練習";
    } catch {
      hint.textContent = "このブラウザーでは練習画面を表示できません。";
      return;
    }
  }
  render();
  cover.hidden = true;
  reset.disabled = false;
  hint.textContent = animateScenery
    ? "W または「上昇」で離陸しましょう。点線の内側を飛べます。"
    : "W または「上昇」で離陸しましょう。機首カメラの表示には WebGL が必要です。";
  if (window.IntersectionObserver) {
    new IntersectionObserver(([entry]) => {
      viewportVisible = entry.isIntersecting;
      queueFrame();
    }).observe(viewport);
  }
  queueFrame();
  viewport.focus({ preventScroll: true });
  if (window.ResizeObserver) new ResizeObserver(() => render()).observe(viewport);
  else window.addEventListener("resize", () => render());
});

function resetFlight() {
  clearInput();
  Object.assign(drone, { x: 0, y: 0, z: 0, yaw: 0 });
  wasAirborne = false;
  advance(0);
}

destination.addEventListener("change", () => {
  if (!render) return;
  resetFlight();
  hint.textContent = "旅先を変えました。W または「上昇」で離陸できます。";
});

cameraToggle.addEventListener("click", () => {
  const expand = cameraToggle.getAttribute("aria-pressed") === "false";
  cameraToggle.setAttribute("aria-pressed", String(expand));
  cameraToggle.textContent = expand ? "機体ビューを拡大" : "機首カメラを拡大";
  cameraLabel.textContent = expand ? "機体ビュー" : "機首カメラ";
  cameraInset.classList.toggle("view-external", expand);
  renderMode.textContent = expand ? "機首カメラ" : "機体ビュー";
  render();
});

reset.addEventListener("click", () => {
  resetFlight();
  hint.textContent = "初期位置に戻りました。W または「上昇」で離陸できます。";
  viewport.focus({ preventScroll: true });
});

panel.addEventListener("keydown", event => {
  if (!render || event.target === destination || !codes.has(event.code) || event.altKey || event.metaKey || event.ctrlKey) return;
  event.preventDefault();
  if (event.repeat) return;
  keyboard.add(event.code);
  advance(0.06);
  updateInput();
});

window.addEventListener("keyup", event => {
  if (keyboard.delete(event.code)) updateInput();
});
window.addEventListener("blur", clearInput);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearInput();
  else queueFrame();
});
panel.addEventListener("focusout", event => {
  if (!panel.contains(event.relatedTarget)) clearInput();
});

buttons.forEach(button => {
  button.addEventListener("pointerdown", event => {
    if (!render || event.button !== 0) return;
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, button.dataset.key);
    advance(0.06);
    updateInput();
  });

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    button.addEventListener(type, event => {
      if (pointers.delete(event.pointerId)) updateInput();
    });
  }

  button.addEventListener("click", event => {
    if (!render || event.detail !== 0 || isHeld(button.dataset.key)) return;
    const activation = "button";
    pointers.set(activation, button.dataset.key);
    advance(0.15);
    pointers.delete(activation);
  });
});
