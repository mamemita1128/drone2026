"use strict";

const destinations = [
  {
    sky: 0x97c8e5, haze: 0xc7dde4, light: 0xffe6c2, ground: 0xb7b6a5,
    park: 0x7b9c63, foliage: 0xdb829d, landmark: 0xc8433a, water: 0x78b9c6,
    walls: [0xf2dfcb, 0xaeaaa4, 0xc4d4d5, 0xd39673], roof: 0x334453,
    window: 0x52748a, style: "tower"
  },
  {
    sky: 0xffc090, haze: 0xf6d2ae, light: 0xffcf8e, ground: 0xc9a589,
    park: 0x9fa66b, foliage: 0x618451, landmark: 0xe4b278, water: 0x65a7ba,
    walls: [0xebbf84, 0xe4a173, 0xffe2b0, 0xd58566], roof: 0x933e35,
    window: 0x407175, style: "harbor"
  },
  {
    sky: 0x92aacd, haze: 0xc5c8dd, light: 0xffe0ab, ground: 0x9f9ea8,
    park: 0x748b80, foliage: 0x52866f, landmark: 0x507690, water: 0x738fc7,
    walls: [0xa2b8cd, 0xe6b08e, 0xd3c6ae, 0x8c9bb2], roof: 0x355365,
    window: 0x517a9c, style: "coast"
  }
];

function createDestination(T, theme) {
  const group = new T.Group();
  const shapes = {
    box: new T.BoxGeometry(1, 1, 1),
    ball: new T.SphereGeometry(0.5, 10, 7),
    cone: new T.ConeGeometry(0.5, 1, 4),
    peak: new T.ConeGeometry(0.5, 1, 7),
    tube: new T.CylinderGeometry(0.5, 0.5, 1, 12)
  };
  const batches = new Map();
  const dummy = new T.Object3D();

  function place(shape, color, x, y, z, w, h, d, angle = 0) {
    const key = shape + "/" + color;
    if (!batches.has(key)) batches.set(key, { shape, color, matrices: [] });
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.y = angle;
    dummy.updateMatrix();
    batches.get(key).matrices.push(dummy.matrix.clone());
  }

  function box(color, x, y, z, w, h, d) {
    place("box", color, x, y, z, w, h, d);
  }

  function building(x, z, width, height, depth, index) {
    box(theme.walls[index % theme.walls.length], x, height / 2, z, width, height, depth);
    for (let y = 1.9; y < height - 0.5; y += 1.7) {
      for (const offset of [-0.3, 0, 0.3]) {
        for (const side of [-1, 1]) {
          box(theme.window, x + offset * width, y, z + side * (depth / 2 + 0.015), width * 0.16, 0.85, 0.06);
          box(theme.window, x + side * (width / 2 + 0.015), y, z + offset * depth, 0.06, 0.85, depth * 0.16);
        }
      }
    }
    if (theme.style === "harbor") {
      place("cone", theme.roof, x, height + 0.95, z, width * 1.56, 1.9, depth * 1.56, Math.PI / 4);
    } else {
      box(theme.roof, x, height + 0.16, z, width + 0.22, 0.32, depth + 0.22);
      if (index % 3 === 0) box(theme.roof, x, height + 0.8, z, width * 0.52, 1.3, depth * 0.55);
    }
  }

  function tree(x, z, index) {
    const height = 1.7 + (index % 4) * 0.28;
    place("tube", 0x785943, x, height / 2, z, 0.2, height, 0.2);
    place("ball", theme.foliage, x, height + 0.44, z, 1.8, 1.75, 1.55);
    place("ball", theme.foliage, x + 0.47, height + 0.18, z - 0.29, 1.2, 1.1, 1.2);
  }

  box(theme.ground, 0, -0.28, 0, 170, 0.44, 170);
  box(theme.park, 0, -0.08, 0, 33, 0.13, 32);
  box(0xd5c6aa, 0, -0.04, 0, 5.2, 0.07, 32);
  box(0xd5c6aa, 0, -0.04, 0, 33, 0.07, 4.2);

  for (const side of [-1, 1]) {
    box(0x555d67, side * 23, -0.03, 0, 7.1, 0.05, 86);
    box(0xd6cbbc, side * 17.2, -0.02, 0, 2.8, 0.08, 68);
    for (let i = 0; i < 8; i++) {
      const z = 24 - i * 8;
      box(0xf7e8c3, side * 23, 0.012, z, 0.13, 0.018, 3.4);
      tree(side * 15.9, z - 3, i);
      if (i < 7) {
        const height = 4.5 + ((i * 7 + side + 1) % 9) * (theme.style === "harbor" ? 0.42 : 0.9);
        building(side * (30 + i % 2), z, 6.3, height, 6, i + (side + 1));
      }
    }
  }
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    building(i * 7.3, -35, 6.2, 5.6 + Math.abs(i * 3 % 7), 7, i + 4);
  }

  if (theme.style !== "tower") {
    box(theme.water, 0, -0.038, -55, 102, 0.06, 30);
    for (let i = 0; i < 16; i++) {
      box(0xc9dce1, (i * 11 % 51) - 25, 0, -45 - (i * 7 % 22), 1.5, 0.009, 0.055);
    }
  }

  if (theme.style === "tower") {
    for (let i = 0; i < 5; i++) {
      box(theme.landmark, 0, i * 3 + 1.5, -39, 5.5 - i * 0.85, 3, 5.5 - i * 0.85);
      box(0xf4e3d2, 0, i * 3 + 2.7, -39, 5.9 - i * 0.85, 0.22, 5.9 - i * 0.85);
    }
    place("cone", theme.landmark, 0, 18.2, -39, 1.8, 6.4, 1.8);
  } else if (theme.style === "harbor") {
    place("tube", 0xf2d4a6, 0, 4.5, -33, 4, 9, 4);
    place("tube", theme.landmark, 0, 8.9, -33, 4.5, 1, 4.5);
    place("ball", theme.roof, 0, 9.8, -33, 4, 2.7, 4);
    box(0xffeebb, 0, 8.9, -30.72, 1.3, 0.54, 0.08);
  } else {
    box(theme.landmark, 0, 0.8, -49, 40, 0.5, 4);
    for (const x of [-11, 11]) {
      for (const z of [-47, -51]) box(theme.landmark, x, 5.2, z, 0.8, 10.4, 0.8);
      box(theme.landmark, x, 10, -49, 1.1, 0.65, 5.1);
    }
    for (const side of [-1, 1]) {
      for (let i = -10; i <= 10; i++) {
        const y = 3 + 7 * (Math.abs(i) / 10) ** 2;
        box(theme.landmark, i * 1.1, y / 2 + 0.35, -49 + side * 2, 0.09, y - 0.5, 0.09);
      }
    }
  }

  for (let i = 0; i < 12; i++) {
    const height = 10 + i * 11 % 18;
    place("peak", i % 2 === 0 ? 0x748c9d : 0x879b9e, i * 14 - 80, height / 2 - 2, -76 - i % 3 * 4, 28, height, 19, i);
  }

  for (let i = 0; i < 9; i++) {
    const x = i * 19 - 70;
    place("ball", 0xfff6e9, x, 24 + i % 3 * 4, -64, 15, 2.4, 5.2);
    place("ball", 0xfff6e9, x + 2, 25 + i % 3 * 4, -64, 8, 3.1, 4.6);
  }

  for (const { shape, color, matrices } of batches.values()) {
    const material = color === 0xfff6e9
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshLambertMaterial({ color });
    const instances = new T.InstancedMesh(shapes[shape], material, matrices.length);
    matrices.forEach((matrix, index) => instances.setMatrixAt(index, matrix));
    group.add(instances);
  }

  const people = [];
  const figurePart = (shape, color, x, y, z, w, h, d, parent) => {
    const part = new T.Mesh(shapes[shape], new T.MeshLambertMaterial({ color }));
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    parent.add(part);
    return part;
  };
  for (let i = 0; i < 12; i++) {
    const person = new T.Group();
    group.add(person);
    const outfit = [0xc94f57, 0xf1b74e, 0x428c9e, 0x655298][i % 4];
    const skin = [0xe8b089, 0xa66f52, 0xc78a61][i % 3];
    figurePart("ball", skin, 0, 1.53, 0, 0.33, 0.38, 0.33, person);
    figurePart("box", outfit, 0, 1.03, 0, 0.42, 0.6, 0.26, person);
    const legs = [];
    for (const side of [-1, 1]) {
      const hip = new T.Group();
      hip.position.set(side * 0.103, 0.74, 0);
      person.add(hip);
      figurePart("box", 0x334656, 0, -0.36, 0, 0.16, 0.71, 0.16, hip);
      figurePart("box", outfit, side * 0.27, 0.99, 0, 0.11, 0.42, 0.15, person);
      legs.push(hip);
    }
    people.push({ person, legs, side: i % 2 ? -1 : 1, offset: i * 5.3 });
  }

  return {
    group,
    animate(time) {
      for (const { person, legs, side, offset } of people) {
        const progress = (time * 0.95 + offset) % 54;
        const walkingBack = progress > 27;
        person.position.set(side * 17.1 + (walkingBack ? 0.56 : -0.56), 0.025, (walkingBack ? 54 - progress : progress) - 13.5);
        person.rotation.y = walkingBack ? Math.PI : 0;
        legs[0].rotation.x = Math.sin(time * 7 + offset) * 0.43;
        legs[1].rotation.x = -legs[0].rotation.x;
      }
    },
    dispose() {
      group.traverse(object => {
        if (object.isInstancedMesh) object.dispose();
        object.material?.dispose();
      });
      Object.values(shapes).forEach(geometry => geometry.dispose());
    }
  };
}
