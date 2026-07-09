import * as THREE from 'three';

export function createRenderer(container) {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    preserveDrawingBuffer: true,
    alpha: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  return renderer;
}

export function createScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1e2035);
  scene.fog = new THREE.Fog(0x1e2035, 5, 25);
  return scene;
}

export function createCamera() {
  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 0, 8);
  camera.lookAt(0, 0, 0);
  return camera;
}

export function createCalibrationScene() {
  const group = new THREE.Group();

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const tile = 32;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#fff' : '#333';
      ctx.fillRect(x * tile, y * tile, tile, tile);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;

  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ map: tex })
  );
  group.add(cube);

  const grid = new THREE.GridHelper(2, 20, 0xffffff, 0x666666);
  grid.position.y = -0.6;
  group.add(grid);

  return group;
}

export function createMainScene() {
  const group = new THREE.Group();

  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.6,
    metalness: 0.1,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(15, 20), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.0;
  ground.position.z = -3;
  ground.receiveShadow = true;
  group.add(ground);

  for (let z = -12; z <= 5; z += 0.5) {
    const lineMat = new THREE.MeshBasicMaterial({
      color: z >= 0 ? 0x334455 : 0x223344,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(13, 0.01, 0.02), lineMat);
    bar.position.set(0, -1.99, z);
    group.add(bar);
  }

  for (let x = -6; x <= 6; x += 0.5) {
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0x2a3a4a,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.01, 17), lineMat);
    bar.position.set(x, -1.99, -3);
    group.add(bar);
  }

  const wallMat = new THREE.MeshBasicMaterial({
    color: 0x334455,
    transparent: true,
    opacity: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(13, 6), wallMat);
  backWall.position.set(0, 1, -12);
  group.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(17, 6), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-6.5, 1, -3);
  group.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(17, 6), wallMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(6.5, 1, -3);
  group.add(rightWall);

  const wallWireMat = new THREE.MeshBasicMaterial({
    color: 0x556677,
    transparent: true,
    opacity: 0.35,
    wireframe: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const backWire = new THREE.Mesh(new THREE.PlaneGeometry(13, 6, 13, 6), wallWireMat);
  backWire.position.set(0, 1, -11.99);
  group.add(backWire);

  const leftWire = new THREE.Mesh(new THREE.PlaneGeometry(17, 6, 17, 6), wallWireMat);
  leftWire.rotation.y = Math.PI / 2;
  leftWire.position.set(-6.49, 1, -3);
  group.add(leftWire);

  const rightWire = new THREE.Mesh(new THREE.PlaneGeometry(17, 6, 17, 6), wallWireMat);
  rightWire.rotation.y = -Math.PI / 2;
  rightWire.position.set(6.49, 1, -3);
  group.add(rightWire);

  const groundWire = new THREE.Mesh(
    new THREE.PlaneGeometry(13, 17, 26, 34),
    new THREE.MeshBasicMaterial({
      color: 0x334455,
      transparent: true,
      opacity: 0.2,
      wireframe: true,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  groundWire.rotation.x = -Math.PI / 2;
  groundWire.position.y = -1.98;
  groundWire.position.z = -3;
  group.add(groundWire);

  const depthObjects = [
    { geo: new THREE.SphereGeometry(0.22, 32, 16), color: 0xff5555, pos: [0, -0.5, 1.5] },
    { geo: new THREE.BoxGeometry(0.3, 0.3, 0.3), color: 0x55ff55, pos: [-2.5, -0.5, 0.5] },
    { geo: new THREE.OctahedronGeometry(0.2), color: 0x5588ff, pos: [2.5, -0.3, -0.5] },
    { geo: new THREE.TorusGeometry(0.18, 0.06, 16, 32), color: 0xffaa33, pos: [-2, -0.2, -2] },
    { geo: new THREE.IcosahedronGeometry(0.18), color: 0xcc44ff, pos: [2, -0.1, -3.5] },
    { geo: new THREE.ConeGeometry(0.15, 0.35, 16), color: 0x44ddcc, pos: [-1, -0.1, -5] },
    { geo: new THREE.DodecahedronGeometry(0.16), color: 0xff6688, pos: [1.5, 0.1, -6.5] },
    { geo: new THREE.TorusKnotGeometry(0.12, 0.04, 64, 16), color: 0x66dd88, pos: [-1.8, 0.0, -8] },
    { geo: new THREE.CylinderGeometry(0.1, 0.1, 0.35, 20), color: 0x44aaff, pos: [0.5, 0.15, -9.5] },
    { geo: new THREE.SphereGeometry(0.2, 32, 16), color: 0xffdd44, pos: [-0.5, -0.3, -10.5] },
  ];

  for (const obj of depthObjects) {
    const mat = new THREE.MeshStandardMaterial({
      color: obj.color,
      roughness: 0.2,
      metalness: 0.3,
    });
    const mesh = new THREE.Mesh(obj.geo, mat);
    mesh.position.set(obj.pos[0], obj.pos[1], obj.pos[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 16),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.25,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(obj.pos[0], -1.97, obj.pos[2]);
    group.add(shadowDisc);
  }

  return group;
}

export function getMeshObjects(group) {
  const meshes = [];
  group.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  return meshes;
}

export function createImportedGroup() {
  return new THREE.Group();
}

export function clearImportedGroup(group) {
  while (group.children.length > 0) {
    const child = group.children[0];
    disposeObject(child);
    group.remove(child);
  }
}

export function addImportedModel(group, model) {
  group.add(model);
}

function disposeObject(obj) {
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => disposeMaterial(m));
      } else {
        disposeMaterial(child.material);
      }
    }
  });
}

function disposeMaterial(mat) {
  for (const key of Object.keys(mat)) {
    if (mat[key] && mat[key].isTexture) {
      mat[key].dispose();
    }
  }
  mat.dispose();
}