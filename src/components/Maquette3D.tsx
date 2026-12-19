import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CONTENT } from "../content";
import type { MaquetteMode } from "../content/types";
import s from "./Maquette3D.module.css";

type SceneController = {
  applyMode: (mode: MaquetteMode) => void;
};

// Deterministic PRNG so the facade windows, stone grain, and trees look identical on every visit.
function createRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createStoneTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rand = createRng(104729);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d")!;

  actx.fillStyle = "#cfc5b6";
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "#c8c8c8";
  rctx.fillRect(0, 0, size, size);

  // Subtle mineral grain
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 1 + Math.floor(rand() * 3);
    const h = 1 + Math.floor(rand() * 2);
    const delta = rand() - 0.5;
    const tone = Math.round(198 + delta * 34);
    actx.fillStyle = `rgb(${tone}, ${tone - 8}, ${tone - 20})`;
    actx.fillRect(x, y, w, h);

    const b = Math.round(136 + delta * 40);
    bctx.fillStyle = `rgb(${b}, ${b}, ${b})`;
    bctx.fillRect(x, y, w, h);

    const r = Math.round(195 + delta * 45);
    rctx.fillStyle = `rgb(${r}, ${r}, ${r})`;
    rctx.fillRect(x, y, w, h);
  }

  // Architectural limestone panel joints
  actx.strokeStyle = "rgba(85, 76, 65, 0.22)";
  actx.lineWidth = 1;
  bctx.strokeStyle = "#484848";
  bctx.lineWidth = 1.5;
  rctx.strokeStyle = "#e6e6e6";
  rctx.lineWidth = 1;

  for (let y = 0; y < size; y += 32) {
    actx.beginPath();
    actx.moveTo(0, y + 0.5);
    actx.lineTo(size, y + 0.5);
    actx.stroke();

    bctx.beginPath();
    bctx.moveTo(0, y + 0.5);
    bctx.lineTo(size, y + 0.5);
    bctx.stroke();

    rctx.beginPath();
    rctx.moveTo(0, y + 0.5);
    rctx.lineTo(size, y + 0.5);
    rctx.stroke();

    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = offset; x < size; x += 64) {
      actx.beginPath();
      actx.moveTo(x + 0.5, y);
      actx.lineTo(x + 0.5, y + 32);
      actx.stroke();

      bctx.beginPath();
      bctx.moveTo(x + 0.5, y);
      bctx.lineTo(x + 0.5, y + 32);
      bctx.stroke();
    }
  }

  const configure = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 2);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    map: configure(albedoCanvas, true),
    bumpMap: configure(bumpCanvas, false),
    roughnessMap: configure(roughCanvas, false),
  };
}

function createFacadeTextures(): {
  albedoMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  lobbyEmissiveMap: THREE.CanvasTexture;
} {
  const width = 512;
  const height = 512;
  const cols = 16;
  const rows = 12;
  const cellW = width / cols;
  const cellH = height / rows;
  const rand = createRng(88217);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const actx = albedoCanvas.getContext("2d")!;

  const emissiveCanvas = document.createElement("canvas");
  emissiveCanvas.width = width;
  emissiveCanvas.height = height;
  const ectx = emissiveCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = width;
  roughCanvas.height = height;
  const rctx = roughCanvas.getContext("2d")!;

  // Base dark architectural glazing + mullion frame
  actx.fillStyle = "#1b2738";
  actx.fillRect(0, 0, width, height);
  ectx.fillStyle = "#000000";
  ectx.fillRect(0, 0, width, height);
  rctx.fillStyle = "#161616"; // glossy glass
  rctx.fillRect(0, 0, width, height);

  const warmPalette = ["#FFD8A8", "#EEA062", "#FFE6C7", "#F5B97C"];

  for (let r = 0; r < rows; r++) {
    const floorLitBias = rand() < 0.2 ? 0.62 : 0.36; // occasional busier floor
    const floorDark = rand() < 0.14;
    for (let c = 0; c < cols; c++) {
      const px = c * cellW;
      const py = r * cellH;
      const padX = 3;
      const padTop = 5;
      const padBottom = 6; // spandrel slab band

      // Subtle glass pane tint variation in day
      const tintShift = Math.floor((rand() - 0.5) * 18);
      actx.fillStyle = `rgb(${29 + tintShift}, ${46 + tintShift}, ${68 + tintShift})`;
      actx.fillRect(px + padX, py + padTop, cellW - padX * 2, cellH - padTop - padBottom);

      // Spandrel horizontal band
      actx.fillStyle = "#121926";
      actx.fillRect(px, py + cellH - padBottom, cellW, padBottom);
      rctx.fillStyle = "#9e9e9e";
      rctx.fillRect(px, py + cellH - padBottom, cellW, padBottom);

      // Mullion vertical bar
      actx.fillStyle = "#121926";
      actx.fillRect(px, py, padX, cellH);
      rctx.fillStyle = "#8a8a8a";
      rctx.fillRect(px, py, padX, cellH);

      // Realistic office illumination (~38% lit, varied warm/amber/cool)
      const isLit = !floorDark && rand() < floorLitBias;
      if (isLit) {
        const pick = rand();
        let color = warmPalette[Math.floor(rand() * warmPalette.length)];
        if (pick > 0.87) color = "#B8D4FF"; // occasional cool office light
        const brightness = 0.42 + rand() * 0.58;

        const winX = px + padX + 1;
        const winY = py + padTop + 1;
        const winW = cellW - padX * 2 - 2;
        const winH = cellH - padTop - padBottom - 2;

        // Subtle vertical gradient inside room (ceiling brighter than floor)
        const grad = ectx.createLinearGradient(winX, winY, winX, winY + winH);
        grad.addColorStop(0, color);
        grad.addColorStop(1, "rgba(0,0,0,0.45)");
        ectx.save();
        ectx.globalAlpha = brightness;
        ectx.fillStyle = grad;
        ectx.fillRect(winX, winY, winW, winH);

        // Occasional partially lowered blind
        if (rand() < 0.28) {
          ectx.fillStyle = "rgba(0,0,0,0.52)";
          ectx.fillRect(winX, winY, winW, winH * (0.25 + rand() * 0.35));
        }
        ectx.restore();
      }
    }
  }

  // Dedicated continuous warm lobby emissive texture
  const lobbyCanvas = document.createElement("canvas");
  lobbyCanvas.width = 256;
  lobbyCanvas.height = 128;
  const lctx = lobbyCanvas.getContext("2d")!;
  const lgrad = lctx.createLinearGradient(0, 0, 0, 128);
  lgrad.addColorStop(0, "#FFE0B8");
  lgrad.addColorStop(0.55, "#EEA062");
  lgrad.addColorStop(1, "#704224");
  lctx.fillStyle = lgrad;
  lctx.fillRect(0, 0, 256, 128);
  lctx.fillStyle = "rgba(18, 22, 34, 0.85)";
  for (let x = 0; x < 256; x += 32) {
    lctx.fillRect(x, 0, 3, 128);
  }

  const wrap = (canvas: HTMLCanvasElement, isColor: boolean, rx = 1, ry = 1) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  return {
    albedoMap: wrap(albedoCanvas, true),
    emissiveMap: wrap(emissiveCanvas, true),
    roughnessMap: wrap(roughCanvas, false),
    lobbyEmissiveMap: wrap(lobbyCanvas, true),
  };
}

function createOrganicFoliageGeometry(
  radius: number,
  seed: number
): THREE.IcosahedronGeometry {
  const geo = new THREE.IcosahedronGeometry(radius, 1);
  const pos = geo.attributes.position;
  const rand = createRng(seed);
  const offsets = new Map<string, number>();

  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const key = `${vx.toFixed(3)},${vy.toFixed(3)},${vz.toFixed(3)}`;
    let scale = offsets.get(key);
    if (scale === undefined) {
      scale = 0.78 + rand() * 0.42;
      offsets.set(key, scale);
    }
    pos.setXYZ(i, vx * scale, vy * (0.72 + scale * 0.25), vz * scale);
  }
  geo.computeVertexNormals();
  return geo;
}

export default function Maquette3D() {
  const { hint, modes, fallbackTitle, fallbackText } = CONTENT.services.maquette;
  const [mode, setMode] = useState<MaquetteMode>("day");
  const [webglFailed, setWebglFailed] = useState(false);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const modeRef = useRef<MaquetteMode>("day");
  modeRef.current = mode;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];
    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#ece7df");
    scene.fog = new THREE.Fog("#ece7df", 26, 58);

    const width = Math.max(1, host.clientWidth);
    const height = Math.max(1, host.clientHeight);
    const initialAspect = width / height;

    const camera = new THREE.PerspectiveCamera(
      initialAspect < 1.35 ? 40 : 34,
      initialAspect,
      0.1,
      120
    );
    const setCameraHome = (aspect: number) => {
      if (aspect < 1.35) {
        camera.fov = 44;
        camera.position.set(19.2, 11.8, 23.0);
      } else {
        camera.fov = 34;
        camera.position.set(15.2, 9.6, 18.4);
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    };
    setCameraHome(initialAspect);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    // Physical IBL reflections (glass, water mirror, limestone sheen)
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.47;
    // Centered on the real vertical middle of tower + spire so top never crops
    controls.target.set(0, 4.9, 0);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controls.autoRotate = !reducedMotion;
    controls.autoRotateSpeed = 0.5;
    controls.update();

    // Preserve native vertical page scrolling on touch devices over the canvas.
    renderer.domElement.style.touchAction = "pan-y";

    let idleTimer: number | null = null;
    const onControlStart = () => {
      if (idleTimer !== null) {
        window.clearTimeout(idleTimer);
        idleTimer = null;
      }
      controls.autoRotate = false;
    };
    const onControlEnd = () => {
      if (reducedMotion) return;
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        controls.autoRotate = true;
        idleTimer = null;
      }, 2500);
    };
    controls.addEventListener("start", onControlStart);
    controls.addEventListener("end", onControlEnd);

    // Procedural Canvas 2D PBR textures
    const stoneTex = createStoneTextures();
    trackTex(stoneTex.map);
    trackTex(stoneTex.bumpMap);
    trackTex(stoneTex.roughnessMap);

    const facadeTex = createFacadeTextures();
    trackTex(facadeTex.albedoMap);
    trackTex(facadeTex.emissiveMap);
    trackTex(facadeTex.roughnessMap);
    trackTex(facadeTex.lobbyEmissiveMap);

    // Materials
    const stoneMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#c8beb0",
        map: stoneTex.map,
        bumpMap: stoneTex.bumpMap,
        bumpScale: 0.035,
        roughnessMap: stoneTex.roughnessMap,
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    const finMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#b7aa99",
        map: stoneTex.map,
        bumpMap: stoneTex.bumpMap,
        bumpScale: 0.025,
        roughness: 0.72,
        metalness: 0.1,
      })
    );
    const plazaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#d4ccc0",
        map: stoneTex.map,
        bumpMap: stoneTex.bumpMap,
        bumpScale: 0.02,
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    const contextMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#d8d2c8",
        roughness: 0.9,
        metalness: 0.02,
        transparent: true,
        opacity: 0.36,
      })
    );
    const facadeGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: "#1f2e42",
        map: facadeTex.albedoMap,
        roughnessMap: facadeTex.roughnessMap,
        emissive: new THREE.Color("#ffffff"),
        emissiveMap: facadeTex.emissiveMap,
        emissiveIntensity: 0,
        roughness: 0.08,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 1.4,
      })
    );
    const lobbyGlassMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: "#222b3a",
        emissive: new THREE.Color("#ffd099"),
        emissiveMap: facadeTex.lobbyEmissiveMap,
        emissiveIntensity: 0.08,
        roughness: 0.1,
        metalness: 0.2,
        clearcoat: 1.0,
        envMapIntensity: 1.35,
      })
    );
    const waterMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: "#0e1d2e",
        roughness: 0.05,
        metalness: 0.2,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.65,
      })
    );
    const metalDarkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#434955",
        roughness: 0.38,
        metalness: 0.72,
      })
    );
    const beaconMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#9a3b2a",
        emissive: new THREE.Color("#ff4a2e"),
        emissiveIntensity: 0.25,
        roughness: 0.25,
      })
    );
    const trunkMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: "#403730",
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    const foliageMats = [
      trackMat(new THREE.MeshStandardMaterial({ color: "#4a5d3f", roughness: 0.85, metalness: 0.02 })),
      trackMat(new THREE.MeshStandardMaterial({ color: "#5c6f4e", roughness: 0.85, metalness: 0.02 })),
      trackMat(new THREE.MeshStandardMaterial({ color: "#3a4b32", roughness: 0.88, metalness: 0.02 })),
    ];
    const planterMat = trackMat(
      new THREE.MeshStandardMaterial({ color: "#524a42", roughness: 0.9, metalness: 0.02 })
    );
    const edgeAccentMat = trackMat(
      new THREE.LineBasicMaterial({
        color: "#eea062",
        transparent: true,
        opacity: 0,
      })
    );
    const edgeSubtleMat = trackMat(
      new THREE.LineBasicMaterial({
        color: "#8da0bd",
        transparent: true,
        opacity: 0.14,
      })
    );

    const towerGroup = new THREE.Group();
    const vegetationGroup = new THREE.Group();
    scene.add(towerGroup);
    scene.add(vegetationGroup);

    const addBox = (
      parent: THREE.Group,
      w: number,
      h: number,
      d: number,
      x: number,
      y: number,
      z: number,
      mat: THREE.Material,
      edgeMat: THREE.LineBasicMaterial = edgeAccentMat,
      castShadow = true,
      receiveShadow = true
    ) => {
      const geo = trackGeo(new THREE.BoxGeometry(w, h, d));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      parent.add(mesh);

      const edgesGeo = trackGeo(new THREE.EdgesGeometry(geo));
      const lines = new THREE.LineSegments(edgesGeo, edgeMat);
      lines.position.set(x, y, z);
      parent.add(lines);
      return mesh;
    };

    // Plaza base & bevelled edge curb
    addBox(towerGroup, 15.6, 0.36, 15.6, 0, -0.18, 0, plazaMat, edgeSubtleMat, false, true);
    addBox(towerGroup, 14.4, 0.08, 14.4, 0, 0.04, 0, stoneMat, edgeSubtleMat, false, true);

    const grid = new THREE.GridHelper(20, 20, "#b8b0a3", "#cbc4b8");
    grid.position.y = -0.35;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.32;
      materials.push(m);
    });
    geometries.push(grid.geometry);
    scene.add(grid);

    // Reflecting water mirror in front of the lobby
    addBox(towerGroup, 5.4, 0.12, 2.8, 0.2, 0.1, 4.15, stoneMat, edgeSubtleMat, true, true);
    const waterGeo = trackGeo(new THREE.PlaneGeometry(4.95, 2.38));
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(0.2, 0.175, 4.15);
    water.receiveShadow = true;
    towerGroup.add(water);

    // Subtle urban context blocks (low ghost massing for architectural scale)
    addBox(towerGroup, 2.6, 1.5, 2.1, -5.2, 0.83, -3.8, contextMat, edgeSubtleMat, false, true);
    addBox(towerGroup, 2.1, 1.0, 2.8, 5.1, 0.58, -2.8, contextMat, edgeSubtleMat, false, true);
    addBox(towerGroup, 2.2, 0.72, 1.8, 4.8, 0.44, 4.2, contextMat, edgeSubtleMat, false, true);

    // Podium (recessed warm lobby + limestone cantilever overhang + perimeter columns)
    addBox(towerGroup, 4.7, 1.25, 4.0, 0, 0.7, 0, lobbyGlassMat, edgeAccentMat, false, true);
    addBox(towerGroup, 5.5, 0.26, 4.8, 0, 1.46, 0, stoneMat);

    const colCoords: [number, number][] = [
      [-2.5, -2.12],
      [-0.85, -2.12],
      [0.85, -2.12],
      [2.5, -2.12],
      [-2.5, 2.12],
      [-0.85, 2.12],
      [0.85, 2.12],
      [2.5, 2.12],
    ];
    for (const [cx, cz] of colCoords) {
      addBox(towerGroup, 0.2, 1.26, 0.2, cx, 0.7, cz, finMat, edgeSubtleMat);
    }

    // Tier 1: Main shaft (realistic glazed facade + limestone fins & cornice slabs)
    addBox(towerGroup, 3.65, 3.55, 3.15, 0, 3.36, 0, facadeGlassMat, edgeAccentMat);
    // Corner limestone piers framing the curtain wall
    const tier1Corners: [number, number][] = [
      [-1.82, -1.56],
      [1.82, -1.56],
      [-1.82, 1.56],
      [1.82, 1.56],
    ];
    for (const [px, pz] of tier1Corners) {
      addBox(towerGroup, 0.26, 3.58, 0.26, px, 3.36, pz, stoneMat, edgeAccentMat);
    }
    // Delicate horizontal slab ledges
    for (let i = 0; i < 6; i++) {
      addBox(towerGroup, 3.84, 0.08, 3.34, 0, 1.85 + i * 0.6, 0, finMat, edgeSubtleMat);
    }
    // Fine vertical limestone solar fins
    for (let x = -1.2; x <= 1.21; x += 0.6) {
      addBox(towerGroup, 0.07, 3.54, 0.14, x, 3.36, 1.62, finMat, edgeSubtleMat);
      addBox(towerGroup, 0.07, 3.54, 0.14, x, 3.36, -1.62, finMat, edgeSubtleMat);
    }

    // Tier 2: Setback terrace volume
    addBox(towerGroup, 3.9, 0.24, 3.4, 0, 5.25, 0, stoneMat);
    addBox(towerGroup, 2.75, 2.45, 2.35, -0.3, 6.59, 0.12, facadeGlassMat, edgeAccentMat);
    const tier2Corners: [number, number][] = [
      [-1.66, -1.04],
      [1.06, -1.04],
      [-1.66, 1.28],
      [1.06, 1.28],
    ];
    for (const [px, pz] of tier2Corners) {
      addBox(towerGroup, 0.22, 2.48, 0.22, px, 6.59, pz, stoneMat, edgeAccentMat);
    }
    for (let i = 0; i < 4; i++) {
      addBox(towerGroup, 2.92, 0.07, 2.52, -0.3, 5.65 + i * 0.6, 0.12, finMat, edgeSubtleMat);
    }

    // Tier 3: Crown & observation terrace
    addBox(towerGroup, 3.0, 0.22, 2.6, -0.3, 7.92, 0.12, stoneMat);
    addBox(towerGroup, 1.95, 1.68, 1.72, -0.5, 8.87, 0.18, facadeGlassMat, edgeAccentMat);
    addBox(towerGroup, 2.12, 0.22, 1.88, -0.5, 9.8, 0.18, stoneMat, edgeAccentMat);
    for (let x = -1.2; x <= 0.21; x += 0.46) {
      addBox(towerGroup, 0.06, 1.68, 0.12, x, 8.87, 1.07, finMat, edgeSubtleMat);
    }

    // Mechanical penthouse + slender architectural spire + aviation beacon
    addBox(towerGroup, 1.02, 0.48, 0.88, -0.5, 10.14, 0.18, metalDarkMat, edgeAccentMat);
    const mastGeo = trackGeo(new THREE.CylinderGeometry(0.028, 0.055, 1.2, 12));
    const mast = new THREE.Mesh(mastGeo, metalDarkMat);
    mast.position.set(-0.5, 10.96, 0.18);
    towerGroup.add(mast);

    const beaconGeo = trackGeo(new THREE.SphereGeometry(0.075, 16, 16));
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.set(-0.5, 11.6, 0.18);
    towerGroup.add(beacon);

    // Architectural Trees (trunk + branching + 6–8 irregular vertex-perturbed foliage clusters)
    const treeRng = createRng(44921);
    const addArchitecturalTree = (x: number, y: number, z: number, scale = 1) => {
      const tree = new THREE.Group();
      tree.position.set(x, y, z);

      const trunkH = 0.72 * scale;
      const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.032 * scale, 0.058 * scale, trunkH, 7));
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = trunkH * 0.5;
      trunk.rotation.z = (treeRng() - 0.5) * 0.12;
      trunk.rotation.x = (treeRng() - 0.5) * 0.1;
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      tree.add(trunk);

      // Subtle secondary branch
      const branchGeo = trackGeo(new THREE.CylinderGeometry(0.018 * scale, 0.03 * scale, 0.4 * scale, 6));
      const branch = new THREE.Mesh(branchGeo, trunkMat);
      branch.position.set(0.09 * scale, trunkH * 0.72, 0.04 * scale);
      branch.rotation.z = -0.58;
      branch.castShadow = true;
      tree.add(branch);

      const clusterCount = 6 + Math.floor(treeRng() * 3); // 6 to 8 irregular clusters
      for (let i = 0; i < clusterCount; i++) {
        const radius = (0.19 + treeRng() * 0.14) * scale;
        const fGeo = trackGeo(
          createOrganicFoliageGeometry(radius, Math.floor(treeRng() * 100000))
        );
        const fMat = foliageMats[i % foliageMats.length];
        const cluster = new THREE.Mesh(fGeo, fMat);
        const angle = (i / clusterCount) * Math.PI * 2 + treeRng() * 0.6;
        const spread = (i === 0 ? 0.04 : 0.16 + treeRng() * 0.18) * scale;
        cluster.position.set(
          Math.cos(angle) * spread,
          trunkH + (0.1 + treeRng() * 0.34) * scale,
          Math.sin(angle) * spread
        );
        cluster.scale.set(
          0.9 + treeRng() * 0.35,
          0.7 + treeRng() * 0.3,
          0.9 + treeRng() * 0.35
        );
        cluster.castShadow = true;
        cluster.receiveShadow = true;
        tree.add(cluster);
      }

      vegetationGroup.add(tree);
    };

    const addHedge = (x: number, y: number, z: number, w: number, d: number, h = 0.24) => {
      const soil = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(w, 0.08, d)),
        planterMat
      );
      soil.position.set(x, y + 0.04, z);
      soil.receiveShadow = true;
      vegetationGroup.add(soil);

      const count = Math.max(3, Math.ceil((w + d) * 2.2));
      for (let i = 0; i < count; i++) {
        const t = i / Math.max(1, count - 1);
        const px = x + (w > d ? (t - 0.5) * (w - 0.16) : (treeRng() - 0.5) * (w - 0.1));
        const pz = z + (d >= w ? (t - 0.5) * (d - 0.16) : (treeRng() - 0.5) * (d - 0.1));
        const r = (0.12 + treeRng() * 0.07) * (h / 0.24);
        const shrub = new THREE.Mesh(
          trackGeo(createOrganicFoliageGeometry(r, Math.floor(treeRng() * 100000))),
          foliageMats[i % foliageMats.length]
        );
        shrub.position.set(px, y + 0.1 + r * 0.65, pz);
        shrub.scale.set(1.15, 0.72, 1.05);
        shrub.castShadow = true;
        shrub.receiveShadow = true;
        vegetationGroup.add(shrub);
      }
    };

    // Plaza trees flanking the reflecting pool and podium approach
    addArchitecturalTree(-3.8, 0.08, 3.6, 1.25);
    addArchitecturalTree(-4.6, 0.08, 1.4, 1.08);
    addArchitecturalTree(-3.5, 0.08, -1.8, 1.15);
    addArchitecturalTree(3.9, 0.08, 3.2, 1.2);
    addArchitecturalTree(4.3, 0.08, 0.8, 0.98);
    addArchitecturalTree(3.2, 0.08, -2.6, 1.1);
    addArchitecturalTree(-1.8, 0.08, -4.1, 1.05);

    // Plaza low hedges framing the water mirror
    addHedge(-2.8, 0.08, 4.15, 0.42, 2.55, 0.26);
    addHedge(3.2, 0.08, 4.15, 0.42, 2.55, 0.26);

    // Sky-gardens on podium roof (y = 1.59)
    addHedge(0, 1.59, 2.08, 4.4, 0.44, 0.24);
    addHedge(0, 1.59, -2.08, 4.4, 0.44, 0.24);
    addArchitecturalTree(-2.2, 1.59, 1.9, 0.68);
    addArchitecturalTree(2.2, 1.59, 1.85, 0.62);
    addArchitecturalTree(2.25, 1.59, -1.75, 0.65);

    // Sky-gardens on Tier 2 terrace (y = 5.37)
    addHedge(1.5, 5.37, 0.12, 0.56, 2.6, 0.24);
    addArchitecturalTree(1.48, 5.37, 0.95, 0.6);
    addArchitecturalTree(1.48, 5.37, -0.78, 0.54);

    // Sky-garden on Tier 3 terrace (y = 8.03)
    addHedge(0.84, 8.03, 0.12, 0.46, 1.9, 0.2);
    addArchitecturalTree(0.82, 8.03, -0.45, 0.46);

    // Lighting rig
    const hemi = new THREE.HemisphereLight("#f5f7fa", "#b8aa96", 0.85);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight("#fff1dc", 2.4);
    sun.position.set(14, 19, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    sun.shadow.camera.left = -10.5;
    sun.shadow.camera.right = 10.5;
    sun.shadow.camera.top = 14.5;
    sun.shadow.camera.bottom = -4.5;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    const rim = new THREE.DirectionalLight("#eea062", 0.65);
    rim.position.set(-12, 7, -10);
    scene.add(rim);

    // Night uplighting (disabled in day/structure)
    const lobbyUplight = new THREE.PointLight("#eea062", 0, 12, 1.8);
    lobbyUplight.position.set(0, 1.2, 3.0);
    scene.add(lobbyUplight);

    const plazaTreeUplightL = new THREE.PointLight("#eea062", 0, 9, 2);
    plazaTreeUplightL.position.set(-3.9, 0.6, 3.4);
    scene.add(plazaTreeUplightL);

    const plazaTreeUplightR = new THREE.PointLight("#eea062", 0, 9, 2);
    plazaTreeUplightR.position.set(3.8, 0.6, 3.0);
    scene.add(plazaTreeUplightR);

    const crownUplight = new THREE.PointLight("#ffd2a8", 0, 10, 1.8);
    crownUplight.position.set(-0.5, 9.5, 1.6);
    scene.add(crownUplight);

    const applyMode = (next: MaquetteMode) => {
      const gMats = Array.isArray(grid.material) ? grid.material : [grid.material];
      if (next === "day") {
        scene.background = new THREE.Color("#ece7df");
        scene.fog = new THREE.Fog("#ece7df", 26, 58);
        renderer.toneMappingExposure = 1.05;
        vegetationGroup.visible = true;

        stoneMat.color.set("#c8beb0");
        stoneMat.transparent = false;
        stoneMat.opacity = 1;

        finMat.color.set("#b7aa99");
        finMat.transparent = false;
        finMat.opacity = 1;

        plazaMat.color.set("#d4ccc0");
        plazaMat.transparent = false;
        plazaMat.opacity = 1;

        contextMat.color.set("#d8d2c8");
        contextMat.opacity = 0.36;

        facadeGlassMat.color.set("#1f2e42");
        facadeGlassMat.emissiveIntensity = 0;
        facadeGlassMat.opacity = 1;
        facadeGlassMat.transparent = false;
        facadeGlassMat.envMapIntensity = 1.4;

        lobbyGlassMat.color.set("#222b3a");
        lobbyGlassMat.emissiveIntensity = 0.08;
        lobbyGlassMat.opacity = 1;
        lobbyGlassMat.transparent = false;

        waterMat.color.set("#13283d");
        waterMat.opacity = 1;
        waterMat.transparent = false;
        waterMat.envMapIntensity = 1.65;

        metalDarkMat.transparent = false;
        metalDarkMat.opacity = 1;
        beaconMat.emissiveIntensity = 0.25;

        edgeAccentMat.opacity = 0;
        edgeSubtleMat.color.set("#8f877b");
        edgeSubtleMat.opacity = 0.14;

        hemi.color.set("#f5f7fa");
        hemi.groundColor.set("#b8aa96");
        hemi.intensity = 0.85;

        sun.color.set("#fff1dc");
        sun.intensity = 2.4;
        rim.color.set("#eea062");
        rim.intensity = 0.65;

        lobbyUplight.intensity = 0;
        plazaTreeUplightL.intensity = 0;
        plazaTreeUplightR.intensity = 0;
        crownUplight.intensity = 0;

        gMats.forEach((m) => {
          m.opacity = 0.32;
        });
      } else if (next === "night") {
        scene.background = new THREE.Color("#060814");
        scene.fog = new THREE.FogExp2(0x060814, 0.022);
        renderer.toneMappingExposure = 1.12;
        vegetationGroup.visible = true;

        stoneMat.color.set("#262c3b");
        stoneMat.transparent = false;
        stoneMat.opacity = 1;

        finMat.color.set("#1d2330");
        finMat.transparent = false;
        finMat.opacity = 1;

        plazaMat.color.set("#161b28");
        plazaMat.transparent = false;
        plazaMat.opacity = 1;

        contextMat.color.set("#101522");
        contextMat.opacity = 0.52;

        facadeGlassMat.color.set("#141d2e");
        facadeGlassMat.emissiveIntensity = 1.25;
        facadeGlassMat.opacity = 1;
        facadeGlassMat.transparent = false;
        facadeGlassMat.envMapIntensity = 0.7;

        lobbyGlassMat.color.set("#2d2219");
        lobbyGlassMat.emissiveIntensity = 1.55;
        lobbyGlassMat.opacity = 1;
        lobbyGlassMat.transparent = false;

        waterMat.color.set("#07101c");
        waterMat.opacity = 1;
        waterMat.transparent = false;
        waterMat.envMapIntensity = 1.15;

        metalDarkMat.transparent = false;
        metalDarkMat.opacity = 1;
        beaconMat.emissiveIntensity = 3.0;

        edgeAccentMat.color.set("#eea062");
        edgeAccentMat.opacity = 0.14;
        edgeSubtleMat.color.set("#3a4866");
        edgeSubtleMat.opacity = 0.18;

        hemi.color.set("#2b3e63");
        hemi.groundColor.set("#0d111e");
        hemi.intensity = 0.55;

        sun.color.set("#6a92cc");
        sun.intensity = 1.15;
        rim.color.set("#ff9d4d");
        rim.intensity = 0.75;

        lobbyUplight.intensity = 9.5;
        plazaTreeUplightL.intensity = 6.5;
        plazaTreeUplightR.intensity = 6.5;
        crownUplight.intensity = 6.0;

        gMats.forEach((m) => {
          m.opacity = 0.14;
        });
      } else {
        scene.background = new THREE.Color("#0b0f1c");
        scene.fog = new THREE.Fog("#0b0f1c", 26, 62);
        renderer.toneMappingExposure = 1.05;
        vegetationGroup.visible = false;

        stoneMat.color.set("#162038");
        stoneMat.transparent = true;
        stoneMat.opacity = 0.2;

        finMat.color.set("#243252");
        finMat.transparent = true;
        finMat.opacity = 0.26;

        plazaMat.color.set("#101726");
        plazaMat.transparent = true;
        plazaMat.opacity = 0.4;

        contextMat.color.set("#141b2d");
        contextMat.opacity = 0.14;

        facadeGlassMat.color.set("#eea062");
        facadeGlassMat.emissiveIntensity = 0;
        facadeGlassMat.opacity = 0.08;
        facadeGlassMat.transparent = true;

        lobbyGlassMat.color.set("#eea062");
        lobbyGlassMat.emissiveIntensity = 0;
        lobbyGlassMat.opacity = 0.12;
        lobbyGlassMat.transparent = true;

        waterMat.color.set("#1c2b45");
        waterMat.opacity = 0.22;
        waterMat.transparent = true;

        metalDarkMat.transparent = true;
        metalDarkMat.opacity = 0.4;
        beaconMat.emissiveIntensity = 1.4;

        edgeAccentMat.color.set("#eea062");
        edgeAccentMat.opacity = 0.92;
        edgeSubtleMat.color.set("#8da0bd");
        edgeSubtleMat.opacity = 0.42;

        hemi.color.set("#a6bad6");
        hemi.groundColor.set("#0b0f1c");
        hemi.intensity = 0.7;

        sun.color.set("#d9e4f5");
        sun.intensity = 0.55;
        rim.color.set("#eea062");
        rim.intensity = 0.5;

        lobbyUplight.intensity = 0;
        plazaTreeUplightL.intensity = 0;
        plazaTreeUplightR.intensity = 0;
        crownUplight.intensity = 0;

        gMats.forEach((m) => {
          m.opacity = 0.26;
        });
      }

      stoneMat.needsUpdate = true;
      finMat.needsUpdate = true;
      plazaMat.needsUpdate = true;
      facadeGlassMat.needsUpdate = true;
      lobbyGlassMat.needsUpdate = true;
      waterMat.needsUpdate = true;
      metalDarkMat.needsUpdate = true;
    };

    applyMode(modeRef.current);
    controllerRef.current = { applyMode };

    const handleResize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      const nextAspect = w / h;
      camera.fov = nextAspect < 1.35 ? 44 : 34;
      camera.aspect = nextAspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(host);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      if (idleTimer !== null) window.clearTimeout(idleTimer);
      ro.disconnect();
      controls.removeEventListener("start", onControlStart);
      controls.removeEventListener("end", onControlEnd);
      controls.dispose();
      controllerRef.current = null;
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.applyMode(mode);
  }, [mode]);

  const viewerClass =
    mode === "night"
      ? `${s.viewer} ${s.viewerNight}`
      : mode === "structure"
        ? `${s.viewer} ${s.viewerStructure}`
        : s.viewer;

  return (
    <div className={viewerClass} data-mode={mode}>
      {webglFailed ? (
        <div className={s.fallback} role="status">
          <p className={s.fallbackTitle}>{fallbackTitle}</p>
          <p className={s.fallbackText}>{fallbackText}</p>
        </div>
      ) : (
        <>
          <div ref={hostRef} className={s.canvasHost} />

          <div className={s.topBar}>
            <span className={s.hint}>
              <span className={s.hintDot} aria-hidden="true" />
              {hint}
            </span>
          </div>

          <div className={s.controls} role="group" aria-label="Modos de visualización 3D">
            {modes.map((item) => {
              const active = mode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={active}
                  className={active ? `${s.modeBtn} ${s.modeActive}` : s.modeBtn}
                  onClick={() => setMode(item.id)}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
