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
const zoneLabel = document.querySelector("#zone-label");
const heading = document.querySelector("#heading");
const flightMap = document.querySelector("#flight-map");
const mapDrone = document.querySelector("#map-drone");
const capture = document.querySelector("#capture");
const gimbal = document.querySelector("#gimbal");
const gimbalAngle = document.querySelector("#gimbal-angle");
const compassPoints = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];
const zoneNames = ["象の草原", "タージ・マハル", "珊瑚礁の海岸", "氷河と雪山", "東京の夜景"];
worldZones.forEach((zone, index) => {
  const pin = flightMap.querySelectorAll(".map-pin")[index];
  const angle = zone.angle * Math.PI / 180;
  pin.style.left = 50 + Math.sin(angle) * 36 + "%";
  pin.style.top = 50 - Math.cos(angle) * 36 + "%";
  pin.style.color = zone.marker;
});
let currentZone = -1;
let savePhoto;
const cameraToggle = document.querySelector("#camera-toggle");
const cameraInset = document.querySelector("#camera-inset");
const cameraLabel = document.querySelector("#camera-label");
const altitudeLimit = 31;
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
  const camera = new T.PerspectiveCamera(58, 1, 0.1, 250);
  const onboard = new T.PerspectiveCamera(71, 1, 0.08, 250);
  const hemisphere = new T.HemisphereLight(0xfffaf0, 0xa49381, 1.65);
  scene.add(hemisphere);
  const sun = new T.DirectionalLight(0xfff9ea, 2.3);
  sun.position.set(-28, 40, 15);
  scene.add(sun);
  const world = createFlightWorld(T);
  scene.add(world.group);
  scene.fog = new T.Fog(0xffddb0, 58, 138);

  function mesh(geometry, color, parent, x, y, z) {
    const object = new T.Mesh(geometry, new T.MeshStandardMaterial({ color }));
    object.position.set(x, y, z);
    parent.add(object);
    return object;
  }

  mesh(new T.CylinderGeometry(1, 1, 0.035, 48), 0x253e40, scene, 0, 0, 0);
  const ring = mesh(new T.RingGeometry(0.78, 0.85, 48), 0xdff989, scene, 0, 0.026, 0);
  ring.rotation.x = -Math.PI / 2;
  mesh(new T.BoxGeometry(0.12, 0.012, 0.68), 0xdff989, scene, 0, 0.027, 0);
  mesh(new T.BoxGeometry(0.58, 0.012, 0.12), 0xdff989, scene, 0, 0.027, 0);

  const model = new T.Group();
  const rotors = [];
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
      rotors.push(rotor);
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
  gimbal.disabled = false;
  capture.disabled = false;
  savePhoto = () => {
    if (!width || !height) return;
    renderer.setScissorTest(true);
    draw(onboard, 0, 0, width, height);
    renderer.domElement.toBlob(blob => {
      if (!blob) {
        hint.textContent = "写真を保存できませんでした。";
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "sky-atlas-" + new Date().toISOString().replace(/[:.]/g, "-") + ".png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      hint.textContent = "機首カメラの写真を保存しました。";
    }, "image/png");
    render();
  };
  return () => {
    if (width !== viewport.clientWidth || height !== viewport.clientHeight) {
      width = viewport.clientWidth;
      height = viewport.clientHeight;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    }
    if (!width || !height) return;

    const time = performance.now() / 1000;
    world.update(scene, sun, drone, time);
    rotors.forEach((rotor, i) => {
      rotor.rotation.y = drone.y > 0 ? time * 38 * (i % 2 ? -1 : 1) : i * 0.8;
    });
    model.position.set(drone.x, drone.y, drone.z);
    model.rotation.y = drone.yaw;
    shadow.position.set(drone.x, 0.037, drone.z);
    shadow.material.opacity = Math.max(0.08, 0.38 - drone.y * 0.026);

    const sin = Math.sin(drone.yaw);
    const cos = Math.cos(drone.yaw);
    camera.position.set(drone.x + 1.8 * cos + 7.8 * sin, drone.y + 3.9, drone.z - 1.8 * sin + 7.8 * cos);
    camera.lookAt(drone.x - 4.3 * sin, drone.y + 0.6, drone.z - 4.3 * cos);
    onboard.position.set(drone.x - 0.58 * sin, drone.y + 0.29, drone.z - 0.58 * cos);
    const pitch = Number(gimbal.value) * Math.PI / 180;
    onboard.lookAt(drone.x - 12 * sin, drone.y + 0.29 + 11.42 * Math.tan(pitch), drone.z - 12 * cos);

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
    const scale = Math.min(width, height) / (worldLimit * 2 + 16);
    ctx.setTransform(density, 0, 0, density, width * density / 2, height * density / 2);
    ctx.fillStyle = "#171827";
    ctx.fillRect(-width / 2, -height / 2, width, height);
    ctx.scale(scale, scale);
    ctx.fillStyle = launchZone.ground;
    ctx.beginPath();
    ctx.arc(0, 0, worldLimit, 0, Math.PI * 2);
    ctx.fill();
    for (const zone of worldZones) {
      const angle = zone.angle * Math.PI / 180;
      const x = Math.sin(angle);
      const z = -Math.cos(angle);
      ctx.fillStyle = zone.ground;
      ctx.beginPath();
      ctx.arc(x * 135, z * 135, 71, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = zone.marker;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x * 18, z * 18);
      ctx.lineTo(x * 195, z * 195);
      ctx.stroke();
    }
    ctx.translate(drone.x, drone.z);
    ctx.rotate(-drone.yaw);
    const size = 13 + drone.y * 0.14;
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
  drone.y = Math.max(0, Math.min(altitudeLimit, drone.y + rise * 5.4 * seconds));
  if (drone.y > 0) {
    drone.yaw += turn * 1.65 * seconds;
    const speed = 12 * seconds / Math.max(1, Math.hypot(right, forward));
    const sin = Math.sin(drone.yaw);
    const cos = Math.cos(drone.yaw);
    drone.x += (right * cos - forward * sin) * speed;
    drone.z -= (right * sin + forward * cos) * speed;
    const scale = Math.max(1, Math.hypot(drone.x, drone.z) / worldLimit);
    drone.x /= scale;
    drone.z /= scale;
  }
  const airborne = drone.y > 0;
  if (airborne !== wasAirborne) {
    hint.textContent = airborne ? "飛行中。キーやボタンを離すと、その場で静止します。" : "着陸しました。W または「上昇」で再び離陸できます。";
    wasAirborne = airborne;
  }
  const direction = ((-drone.yaw * 180 / Math.PI % 360) + 360) % 360;
  const bearing = String(Math.round(direction) % 360).padStart(3, "0");
  const headingText = compassPoints[Math.round(direction / 45) % 8] + " " + bearing + "°";
  if (heading.textContent !== headingText) heading.textContent = headingText;
  mapDrone.style.left = 50 + drone.x / worldLimit * 40 + "%";
  mapDrone.style.top = 50 + drone.z / worldLimit * 40 + "%";
  mapDrone.style.rotate = direction + "deg";
  const zone = Math.hypot(drone.x, drone.z) < 42 ? -1 : zoneAt(drone.x, drone.z);
  if (zone !== currentZone) {
    zoneLabel.textContent = zoneNames[zone] ?? "中央の離陸地点";
    currentZone = zone;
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
  flightMap.hidden = false;
  reset.disabled = false;
  hint.textContent = animateScenery
    ? "W または「上昇」で離陸しましょう。地図の方角に合わせて、色つきの灯りをたどれます。"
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

cameraToggle.addEventListener("click", () => {
  const expand = cameraToggle.getAttribute("aria-pressed") === "false";
  cameraToggle.setAttribute("aria-pressed", String(expand));
  cameraToggle.textContent = expand ? "機体ビューを拡大" : "機首カメラを拡大";
  cameraLabel.textContent = expand ? "機体ビュー" : "機首カメラ";
  cameraInset.classList.toggle("view-external", expand);
  renderMode.textContent = expand ? "機首カメラ" : "機体ビュー";
  render();
});

capture.addEventListener("click", () => savePhoto?.());
gimbal.addEventListener("input", () => {
  gimbalAngle.value = (gimbal.value === "0" ? "0" : "−" + Math.abs(Number(gimbal.value))) + "°";
  render();
});

reset.addEventListener("click", () => {
  gimbal.value = "-5";
  gimbalAngle.value = "−5°";
  resetFlight();
  hint.textContent = "初期位置に戻りました。W または「上昇」で離陸できます。";
  viewport.focus({ preventScroll: true });
});

panel.addEventListener("keydown", event => {
  if (!render || event.target === gimbal || !codes.has(event.code) || event.altKey || event.metaKey || event.ctrlKey) return;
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
