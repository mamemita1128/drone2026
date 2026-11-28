"use strict";

const worldLimit = 214;
const launchZone = { sky: 0x8dacd6, horizon: 0xf6d8b7, ground: "#565971", sun: 0xffe9ca };
const worldZones = [
  { angle: 0, sky: 0x79b7e3, horizon: 0xffddb0, ground: "#a9a262", sun: 0xffe5b6, marker: "#f8c96e" },
  { angle: 90, sky: 0x6583bc, horizon: 0xffb289, ground: "#808d68", sun: 0xffb989, marker: "#ff9ec0" },
  { angle: 135, sky: 0x5faee0, horizon: 0xbdebdf, ground: "#4eaaa6", sun: 0xfff1d7, marker: "#6de7d0" },
  { angle: 180, sky: 0x8b92da, horizon: 0xe1eafa, ground: "#d4e5e9", sun: 0xe3ecff, marker: "#b9b7ff" },
  { angle: 270, sky: 0x0b1234, horizon: 0x414974, ground: "#303b50", sun: 0x879dde, marker: "#88baff", night: true }
];

function zoneAt(x, z) {
  const radius = Math.hypot(x, z);
  if (radius < 1) return 0;
  let nearest = 0;
  let highest = -Infinity;
  worldZones.forEach((zone, index) => {
    const angle = zone.angle * Math.PI / 180;
    const alignment = (x * Math.sin(angle) - z * Math.cos(angle)) / radius;
    if (alignment > highest) {
      nearest = index;
      highest = alignment;
    }
  });
  return nearest;
}

function createFlightWorld(T) {
  const group = new T.Group();
  const shapes = {
    box: new T.BoxGeometry(1, 1, 1),
    sphere: new T.SphereGeometry(0.5, 16, 12),
    cylinder: new T.CylinderGeometry(0.5, 0.5, 1, 16),
    cone: new T.ConeGeometry(0.5, 1, 10),
    hill: new T.IcosahedronGeometry(0.5, 2)
  };
  const batches = new Map();
  const dummy = new T.Object3D();
  const placement = new T.Matrix4();
  let facing = 0;

  function orient(angle, x = 0, z = 0) {
    facing = angle * Math.PI / 180;
    placement.makeRotationY(-facing).setPosition(x, 0, z);
  }
  let seed = 813;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colors = values => values[Math.floor(random() * values.length)];

  function place(shape, color, x, y, z, w, h, d, yaw = 0, tilt = 0, glow = false) {
    const key = [shape, color, glow].join("/");
    if (!batches.has(key)) batches.set(key, { shape, color, glow, instances: [] });
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(0, yaw, tilt);
    dummy.updateMatrix();
    const instances = batches.get(key).instances;
    instances.push(dummy.matrix.clone().premultiply(placement));
  }

  const box = (...args) => place("box", ...args);
  const ball = (...args) => place("sphere", ...args);
  const pillar = (...args) => place("cylinder", ...args);

  const terrain = new T.PlaneGeometry(560, 560, 128, 128);
  terrain.rotateX(-Math.PI / 2);
  const vertices = terrain.getAttribute("position");
  const terrainColors = [];
  const terrainColor = new T.Color();
  const zoneColor = new T.Color();
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i);
    const z = vertices.getZ(i);
    const radius = Math.hypot(x, z);
    const zone = worldZones[zoneAt(x, z)];
    terrainColor.set(launchZone.ground).lerp(zoneColor.set(zone.ground), T.MathUtils.smoothstep(radius, 18, 60));
    terrainColor.multiplyScalar(0.86 + random() * 0.28);
    vertices.setY(i, -0.09);
    terrainColors.push(terrainColor.r, terrainColor.g, terrainColor.b);
  }
  terrain.setAttribute("color", new T.Float32BufferAttribute(terrainColors, 3));
  terrain.computeVertexNormals();
  group.add(new T.Mesh(terrain, new T.MeshLambertMaterial({ vertexColors: true })));

  function acacia(x, z, size) {
    const bark = 0x594633;
    pillar(bark, x, 1.8 * size, z, 0.42 * size, 3.6 * size, 0.42 * size);
    for (const side of [-1, 1]) {
      pillar(bark, x + side * 0.85 * size, 3.1 * size, z, 0.24 * size, 2.1 * size, 0.24 * size, 0, -side * 0.9);
    }
    for (let i = -2; i <= 2; i++) {
      ball(colors([0x556141, 0x606c45, 0x747d4b]), x + i * 0.88 * size, (4 - Math.abs(i) * 0.27) * size, z + (i % 2) * 0.45, 2.6 * size, 0.86 * size, 2.1 * size);
    }
  }

  orient(0, 0, -59);
  for (let i = 0; i < 250; i++) {
    const x = (random() - 0.5) * 144;
    const z = 20 - random() * 117;
    const scale = 0.18 + random() * 0.53;
    const color = colors([0xc7b471, 0x97904b, 0xb5aa5d, 0x847643]);
    for (const side of [-1, 1]) {
      place("cone", color, x + side * 0.16, scale / 2, z, scale * 0.18, scale, scale * 0.29, 0, side * 0.45);
    }
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? -1 : 1;
    acacia(side * (18 + random() * 56), 12 - random() * 105, 0.8 + random() * 0.45);
  }
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    place("hill", colors([0x85795c, 0x736f55, 0x918664]), side * (83 + random() * 54), 2, 20 - i * 8, 45, 14 + random() * 18, 48, random() * 6);
  }

  // A marble platform, reflecting pool, and symmetrical silhouette inspired by the Taj Mahal.
  orient(90, -35, 0);
  const palaceX = -12;
  const palaceZ = -155;
  const marble = 0xf5e7ce;
  const detail = 0xd8c6ae;
  const arch = 0x5b5151;
  const pool = new T.Mesh(new T.PlaneGeometry(8, 46), new T.MeshPhongMaterial({
    color: 0x5599a0, specular: 0xd8efff, shininess: 95
  }));
  pool.rotation.x = -Math.PI / 2;
  pool.rotation.z = -facing;
  pool.position.set(palaceX, 0.04, -116).applyMatrix4(placement);
  group.add(pool);
  for (const side of [-1, 1]) {
    box(0xd2b598, palaceX + side * 4.7, 0.04, -116, 1.3, 0.13, 47);
    for (let i = 0; i < 12; i++) {
      const z = -94 - i * 4.1;
      const x = palaceX + side * 8.5;
      pillar(0x6c5040, x, 0.55, z, 0.24, 1.1, 0.24);
      place("cone", 0x3c654f, x, 1.95, z, 1.35, 3.3, 1.35);
    }
  }
  box(detail, palaceX, 0.64, palaceZ, 27, 1.28, 25);
  box(marble, palaceX, 4.58, palaceZ, 15, 6.6, 14);
  box(detail, palaceX, 7.68, palaceZ, 15.5, 0.25, 14.5);
  for (const side of [-1, 1]) {
    for (const shift of [-4.8, 0, 4.8]) {
      const width = shift === 0 ? 3.8 : 2.25;
      const height = shift === 0 ? 3.65 : 2.5;
      box(arch, palaceX + shift, 1.35 + height / 2, palaceZ + side * 7.02, width, height, 0.08);
      ball(arch, palaceX + shift, 1.35 + height, palaceZ + side * 7.1, width, width * 0.96, 0.22);
      box(arch, palaceX + side * 7.52, 1.35 + height / 2, palaceZ + shift, 0.08, height, width);
      ball(arch, palaceX + side * 7.6, 1.35 + height, palaceZ + shift, 0.22, width * 0.96, width);
    }
  }

  function dome(x, y, z, size) {
    pillar(detail, x, y + 0.2 * size, z, size * 0.76, size * 0.38, size * 0.76);
    ball(marble, x, y + size * 0.57, z, size, size * 1.06, size);
    place("cone", marble, x, y + size * 1.16, z, size * 0.35, size * 0.41, size * 0.35);
    pillar(0xb39a5d, x, y + size * 1.4, z, size * 0.035, size * 0.34, size * 0.035);
  }
  dome(palaceX, 7.8, palaceZ, 6.4);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      dome(palaceX + x * 5.3, 7.8, palaceZ + z * 4.8, 2);
      const px = palaceX + x * 11.7;
      const pz = palaceZ + z * 10.9;
      pillar(marble, px, 6.35, pz, 1.35, 10.1, 1.35);
      for (const y of [1.5, 4.6, 7.8, 11.3]) {
        pillar(detail, px, y, pz, 1.75, 0.26, 1.75);
      }
      dome(px, 11.4, pz, 1.52);
    }
  }

  // Window and road-light batches share geometry while retaining a varied night skyline.
  orient(270, 153, 0);
  const windows = [0xffc682, 0xa0c8ea, 0x6b88ad, 0x313f60];
  for (const side of [-1, 1]) {
    box(0x212635, side * 24, 0.03, -272, 7, 0.12, 140);
    for (let i = 0; i < 34; i++) {
      box(0xffcd73, side * 24, 0.103, -205 - i * 4, 0.1, 0.018, 1.7, 0, 0, true);
    }
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 14; i++) {
        const x = side * (31 + row * 11 + random() * 3);
        const z = -211 - i * 9.4 - row * 4 + random() * 2;
        const width = 5.2 + random() * 3.8;
        const h = 6 + random() * (12 + row * 10);
        box(colors([0x323d56, 0x283146, 0x3f4860, 0x424254]), x, h / 2, z, width, h, 6);
        box(0x4c5670, x, h, z, width * 0.65, 0.7, 4);
        for (let y = 1.7; y < h - 0.4; y += 1.6) {
          for (let w = -2; w <= 2; w++) {
            const color = colors(windows);
            box(color, x + w * width * 0.16, y, z + 3.014, 0.62, 0.64, 0.04, 0, 0, true);
            box(color, x - side * (width / 2 + 0.014), y, z + w * 0.94, 0.04, 0.64, 0.63, 0, 0, true);
          }
        }
      }
    }
  }
  const towerZ = -281;
  const towerX = 25;
  for (let i = 0; i < 9; i++) {
    const y = 1.9 + i * 3.6;
    const spread = 5.3 - i * 0.52;
    const color = i % 2 === 0 ? 0xff673d : 0xffba8d;
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2 + Math.PI / 4;
      const x = towerX + Math.cos(angle) * spread;
      const z = towerZ + Math.sin(angle) * spread;
      box(color, x, y, z, 0.37, 3.8, 0.37, angle, 0.12, true);
      box(color, x, y, z, 0.19, 3.7, 0.2, angle, -0.67, true);
    }
    box(color, towerX, y + 1.65, towerZ, spread * 1.55, 0.22, spread * 1.55, 0, 0, true);
  }
  box(0xffbf94, towerX, 14.6, towerZ, 7, 1.1, 7, 0, 0, true);
  pillar(0xff683e, towerX, 35.5, towerZ, 0.25, 8.2, 0.25, 0, 0, true);
  ball(0xffb7a0, towerX, 39.6, towerZ, 0.42, 0.42, 0.42, 0, 0, true);

  // Ice shelves and blue crevasses rise south of the central landing pad.
  orient(180);
  box(0x91bcd3, 0, 0.015, -140, 113, 0.12, 130);
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? -1 : 1;
    const x = side * (20 + random() * 44);
    const z = -77 - random() * 123;
    const h = 5 + random() * 19;
    place("hill", colors([0xe3edf5, 0xa4c9dc, 0xc8e5f1, 0x86b9d4]), x, h / 3, z, 11 + random() * 20, h, 9 + random() * 16, random() * 5);
    box(0x538eae, side * (12 + i % 7), 0.09, z, 1.4, 0.06, 5 + random() * 7, random());
  }
  for (let i = 0; i < 7; i++) {
    place("hill", 0xe5f1f8, i * 12 - 36, 11, -207 - (i % 2) * 9, 27, 35 + random() * 24, 34, i);
  }

  // Limestone stacks and shallow reefs make a low, bright coastline to the southeast.
  orient(135);
  box(0x399dba, 0, 0.008, -132, 64, 0.11, 151);
  for (let i = 0; i < 20; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -73 - i * 6.6;
    const x = side * (13 + random() * 14);
    place("hill", 0x8eddc5, x, 0.07, z, 17 + random() * 8, 0.24, 13 + random() * 8, i);
    if (i % 3 === 0) {
      const height = 4 + random() * 19;
      place("hill", 0xdac5a4, x, height * 0.35, z, 8.5, height, 7.5, i);
      place("hill", 0x557b58, x, height * 0.75, z - 0.3, 7, height * 0.34, 6.5, i);
    }
    box(0xb6f3e2, x / 2, 0.075, z + 2, 4.8, 0.02, 0.12, i * 0.19, 0, true);
  }
  box(0xf4e8ce, -2, 0.27, -135, 2.2, 0.46, 4.5, 0.32);
  box(0xf69155, -2, 0.68, -135.2, 1.2, 0.38, 1.35, 0.32);

  // Every radial route has its own color, beginning at the common landing pad.
  for (const zone of worldZones) {
    orient(zone.angle);
    const color = Number.parseInt(zone.marker.slice(1), 16);
    for (let d = 12; d <= 205; d += 9) {
      for (const side of [-1, 1]) box(color, side * 5.6, 0.115, -d, 0.2, 0.14, 0.73, 0, 0, true);
    }
  }
  orient(0);
  pillar(0x38425d, 0, -0.023, 0, 15, 0.13, 15);
  for (let i = 0; i < 28; i++) {
    const angle = 2 * Math.PI * i / 28;
    box(0xe8cfff, Math.sin(angle) * 6.5, 0.057, Math.cos(angle) * 6.5, 0.31, 0.05, 0.32, angle, 0, true);
  }

  for (const { shape, color, glow, instances } of batches.values()) {
    const material = glow ? new T.MeshBasicMaterial({ color }) : new T.MeshLambertMaterial({ color });
    const batch = new T.InstancedMesh(shapes[shape], material, instances.length);
    instances.forEach((matrix, index) => batch.setMatrixAt(index, matrix));
    group.add(batch);
  }

  function part(parent, shape, color, x, y, z, w, h, d, tilt = 0) {
    const mesh = new T.Mesh(shapes[shape], new T.MeshLambertMaterial({ color }));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.z = tilt;
    parent.add(mesh);
    return mesh;
  }

  const elephants = [];
  for (const [x, z, size] of [[-12, -22, 1.05], [10, -37, 0.94], [-11, -54, 1.04], [-16, -51, 0.6], [15, -65, 0.72]]) {
    const elephant = new T.Group();
    elephant.scale.setScalar(size);
    group.add(elephant);
    const skin = 0x847c6f;
    part(elephant, "sphere", skin, 0, 1.93, 0.06, 1.75, 1.64, 3.26);
    part(elephant, "sphere", skin, 0, 2.15, -1.3, 1.26, 1.32, 1.27);
    part(elephant, "sphere", skin, 0, 1.43, -1.96, 0.31, 1.22, 0.34);
    part(elephant, "sphere", skin, 0, 0.86, -2.1, 0.24, 0.33, 0.44);
    part(elephant, "sphere", skin, 0, 1.21, 1.62, 0.14, 0.98, 0.15, -0.31);
    const legs = [];
    for (const side of [-1, 1]) {
      part(elephant, "sphere", 0x9b8b80, side * 0.63, 2.11, -1.06, 0.47, 1.31, 0.82, side * 0.37);
      part(elephant, "sphere", 0x282522, side * 0.49, 2.25, -1.71, 0.1, 0.09, 0.08);
      part(elephant, "cone", 0xe9dab2, side * 0.31, 1.47, -1.79, 0.13, 0.65, 0.13).rotation.x = -1.18;
      for (const front of [-1, 1]) {
        const joint = new T.Group();
        joint.position.set(side * 0.48, 1.45, front * 0.97);
        elephant.add(joint);
        part(joint, "cylinder", skin, 0, -0.68, 0, 0.49, 1.4, 0.52);
        legs.push(joint);
      }
    }
    elephants.push({ elephant, legs, x, z });
  }

  const sky = new T.Mesh(new T.SphereGeometry(180, 32, 18), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      zenith: { value: new T.Color() },
      horizon: { value: new T.Color() },
      night: { value: 0 }
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 zenith;
      uniform vec3 horizon;
      uniform float night;
      void main() {
        vec3 dir = normalize(direction);
        float height = smoothstep(-0.07, 0.55, dir.y);
        vec3 color = mix(horizon, zenith, height);
        float sun = max(0., dot(dir, normalize(vec3(-0.36, 0.14, -0.92))));
        color += (pow(sun, 18.) * 0.19 + pow(sun, 480.) * 0.8) * (1. - night) * vec3(1., 0.73, 0.43);
        vec2 grid = floor(vec2(atan(dir.x, dir.z), dir.y) * 125.);
        float star = fract(sin(dot(grid, vec2(12.9898, 78.233))) * 43758.5453);
        color += step(0.994, star) * smoothstep(0.08, 0.45, dir.y) * night * 0.7;
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }
    `
  }));
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  group.add(sky);
  const skyUniforms = sky.material.uniforms;
  const zenith = new T.Color();
  const horizon = new T.Color();
  const sunlight = new T.Color();
  const nextColor = new T.Color();

  let night = 0;
  const targetZenith = new T.Color(launchZone.sky);
  const targetHorizon = new T.Color(launchZone.horizon);
  zenith.copy(targetZenith);
  horizon.copy(targetHorizon);
  sunlight.set(launchZone.sun);
  let lastTime = null;

  return {
    group,
    update(scene, sun, drone, time) {
      const radius = Math.hypot(drone.x, drone.z);
      const zone = worldZones[zoneAt(drone.x, drone.z)];
      const blend = T.MathUtils.smoothstep(radius, 20, 105);
      const delta = lastTime === null ? 0.2 : Math.min(0.16, time - lastTime);
      const factor = 1 - Math.exp(-delta * 3);
      lastTime = time;
      targetZenith.set(launchZone.sky).lerp(nextColor.set(zone.sky), blend);
      targetHorizon.set(launchZone.horizon).lerp(nextColor.set(zone.horizon), blend);
      zenith.lerp(targetZenith, factor);
      horizon.lerp(targetHorizon, factor);
      sunlight.lerp(nextColor.set(zone.sun), factor);
      night += ((zone.night ? blend : 0) - night) * factor;
      sky.position.set(drone.x, drone.y, drone.z);
      skyUniforms.zenith.value.copy(zenith);
      skyUniforms.horizon.value.copy(horizon);
      skyUniforms.night.value = night;
      scene.fog.color.copy(horizon);
      scene.fog.near = 58 - night * 14;
      scene.fog.far = 138 - night * 19;
      sun.color.copy(sunlight);
      sun.intensity = 1.7 - night * 1.28;
      for (const { elephant, legs, x, z } of elephants) {
        elephant.position.set(x + Math.sin(time * 0.17 + x) * 1.28, 0, z - 44 + Math.cos(time * 0.17 + x) * 2.2);
        elephant.rotation.y = Math.sin(time * 0.17 + x) + (x > 0 ? 0.78 : -0.78);
        legs.forEach((leg, i) => { leg.rotation.x = Math.sin(time * 2.7 + i * 1.6 + x) * 0.17; });
      }
    }
  };
}
