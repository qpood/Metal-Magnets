import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import heroStudioImg from '../assets/images/octopus_hero_studio_1796375497907.jpg';

export type SpecsFinishId = 'gilded-abyss' | 'obsidian-gold' | 'silver-tide';

export interface Specs3DController {
  setFinish: (finish: SpecsFinishId) => void;
  dispose: () => void;
}

const FINISH_PALETTES: Record<
  SpecsFinishId,
  {
    frontTint: number;
    edgeGold: number;
    charmBack: number;
    keyColor: number;
  }
> = {
  'gilded-abyss': {
    frontTint: 0xffffff,
    edgeGold: 0xdfb159,
    charmBack: 0x9b6636,
    keyColor: 0xffe8c0,
  },
  'obsidian-gold': {
    frontTint: 0xc2b6a2,
    edgeGold: 0x9a7538,
    charmBack: 0x6b4b28,
    keyColor: 0xf2d19b,
  },
  'silver-tide': {
    frontTint: 0xd9e8f5,
    edgeGold: 0xc5d2dc,
    charmBack: 0x7e8f9e,
    keyColor: 0xe6f2ff,
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Subtle fine-grain matte bump texture for the concealed black rubber magnetic backing */
function createRubberGrainTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const imgData = ctx.createImageData(256, 256);
    const data = imgData.data;
    for (let i = 0; i < 256 * 256; i++) {
      const n = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
      const v = 114 + Math.floor((n - Math.floor(n)) * 28);
      data[i * 4] = v;
      data[i * 4 + 1] = v;
      data[i * 4 + 2] = v;
      data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

interface ExtractedMaskData {
  width: number;
  height: number;
  isSolid: Uint8Array;
  heightField: Float32Array;
  splitY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  colorTex: THREE.CanvasTexture;
  metalTex: THREE.CanvasTexture;
  roughTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
}

/**
 * Extracts exact product silhouette via 4-edge studio background flood-fill,
 * separates the dangling Atlantis shield charm from the main sculpted plaque,
 * and synthesizes per-pixel PBR relief height, normal, metalness, and roughness maps.
 */
function extractSculptData(
  img: HTMLImageElement,
  maxAniso: number
): ExtractedMaskData {
  const W = 512;
  const H = Math.round((img.naturalHeight / Math.max(img.naturalWidth, 1)) * W);

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = W;
  srcCanvas.height = H;
  const ctx = srcCanvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, W, H);
  const srcData = ctx.getImageData(0, 0, W, H).data;

  // 1. Border BFS flood-fill to mark exterior dark studio backdrop without piercing dark enamel interior
  const exterior = new Uint8Array(W * H);
  const queue = new Int32Array(W * H);
  let qHead = 0;
  let qTail = 0;

  const isBackdropPixel = (idx: number): boolean => {
    const o = idx * 4;
    const r = srcData[o];
    const g = srcData[o + 1];
    const b = srcData[o + 2];
    const maxC = Math.max(r, g, b);
    return maxC < 44 && r < 28 && g < 38 && b < 46;
  };

  const enqueue = (x: number, y: number) => {
    const idx = y * W + x;
    if (exterior[idx]) return;
    if (!isBackdropPixel(idx)) return;
    exterior[idx] = 1;
    queue[qTail++] = idx;
  };

  for (let x = 0; x < W; x++) {
    enqueue(x, 0);
    enqueue(x, H - 1);
  }
  for (let y = 0; y < H; y++) {
    enqueue(0, y);
    enqueue(W - 1, y);
  }

  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % W;
    const cy = (cur - cx) / W;
    if (cx > 0) enqueue(cx - 1, cy);
    if (cx < W - 1) enqueue(cx + 1, cy);
    if (cy > 0) enqueue(cx, cy - 1);
    if (cy < H - 1) enqueue(cx, cy + 1);
  }

  // Also detect tiny enclosed negative-space tentacle loops (pure dark backdrop spots inside curling arms)
  // while keeping dark enamel inside the central plaque rectangle completely intact
  const isSolid = new Uint8Array(W * H);
  let minX = W;
  let maxX = 0;
  let minY = H;
  let maxY = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      if (!exterior[idx]) {
        isSolid[idx] = 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Find the narrowest neck row between plaque bottom and dangling shield charm (~74% - 86% of subject height)
  const subjH = Math.max(maxY - minY, 1);
  const searchStart = Math.floor(minY + subjH * 0.74);
  const searchEnd = Math.floor(minY + subjH * 0.87);
  let splitY = Math.floor(minY + subjH * 0.81);
  let minRowCount = W;
  for (let y = searchStart; y <= searchEnd; y++) {
    let count = 0;
    for (let x = minX; x <= maxX; x++) {
      count += isSolid[y * W + x];
    }
    if (count > 0 && count < minRowCount) {
      minRowCount = count;
      splitY = y;
    }
  }

  // 2. Synthesize per-pixel relief height, PBR metalness, and roughness maps
  const rawHeight = new Float32Array(W * H);
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = W;
  metalCanvas.height = H;
  const mCtx = metalCanvas.getContext('2d')!;
  const mImg = mCtx.createImageData(W, H);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rCtx = roughCanvas.getContext('2d')!;
  const rImg = rCtx.createImageData(W, H);

  for (let i = 0; i < W * H; i++) {
    const o = i * 4;
    if (!isSolid[i]) {
      rawHeight[i] = 0;
      mImg.data[o + 3] = 255;
      rImg.data[o + 3] = 255;
      continue;
    }

    const r = srcData[o];
    const g = srcData[o + 1];
    const b = srcData[o + 2];
    const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    // Detect golden metallic relief (octopus body, tentacles, gilded rim & lettering)
    const warmth = (r - b) / 255;
    const isGold = warmth > 0.18 && r > 95 && g > 55;
    // Detect crimson coral & purple jellyfish accents
    const isCoral = r > 110 && r > g + 35 && r > b + 20;
    const isJelly = r > 62 && b > 82 && b > g + 10 && r > g + 5;

    let hVal = 0.24; // Recessed glossy enamel level
    let metalVal = 36; // Enamel subtle metallic sheen
    let roughVal = 24; // Glossy clearcoat enamel

    if (isGold) {
      // Sculpted 3D octopus relief rises smoothly with golden highlight brightness
      hVal = 0.54 + Math.min(1, luma * 1.15) * 0.46;
      metalVal = Math.min(255, Math.round(215 + luma * 38));
      roughVal = Math.max(32, Math.round(78 - luma * 36));
    } else if (isCoral) {
      hVal = 0.58 + luma * 0.18;
      metalVal = 42;
      roughVal = 74;
    } else if (isJelly) {
      hVal = 0.52 + luma * 0.16;
      metalVal = 58;
      roughVal = 48;
    } else {
      hVal = 0.22 + luma * 0.12;
    }

    rawHeight[i] = hVal;
    mImg.data[o] = metalVal;
    mImg.data[o + 1] = metalVal;
    mImg.data[o + 2] = metalVal;
    mImg.data[o + 3] = 255;

    rImg.data[o] = roughVal;
    rImg.data[o + 1] = roughVal;
    rImg.data[o + 2] = roughVal;
    rImg.data[o + 3] = 255;
  }

  mCtx.putImageData(mImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);

  // Smooth the heightfield with 2 separable box blur passes for sculpted cast-metal roundness
  const tmpH = new Float32Array(W * H);
  const heightField = new Float32Array(rawHeight);
  const blurRadius = 3;

  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < H; y++) {
      const row = y * W;
      for (let x = 0; x < W; x++) {
        if (!isSolid[row + x]) {
          tmpH[row + x] = 0;
          continue;
        }
        let sum = 0;
        let cnt = 0;
        for (let dx = -blurRadius; dx <= blurRadius; dx++) {
          const nx = Math.max(0, Math.min(W - 1, x + dx));
          if (isSolid[row + nx]) {
            sum += heightField[row + nx];
            cnt++;
          }
        }
        tmpH[row + x] = cnt > 0 ? sum / cnt : 0;
      }
    }
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx = y * W + x;
        if (!isSolid[idx]) {
          heightField[idx] = 0;
          continue;
        }
        let sum = 0;
        let cnt = 0;
        for (let dy = -blurRadius; dy <= blurRadius; dy++) {
          const ny = Math.max(0, Math.min(H - 1, y + dy));
          const nIdx = ny * W + x;
          if (isSolid[nIdx]) {
            sum += tmpH[nIdx];
            cnt++;
          }
        }
        heightField[idx] = cnt > 0 ? sum / cnt : 0;
      }
    }
  }

  // 3. Build Sobel tangent-space Normal Map from fine rawHeight + smooth heightField
  const normCanvas = document.createElement('canvas');
  normCanvas.width = W;
  normCanvas.height = H;
  const nCtx = normCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(W, H);
  const strength = 5.4;

  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const idx = y * W + x;
      const o = idx * 4;
      const sample = (sx: number, sy: number) =>
        rawHeight[sy * W + sx] * 0.45 + heightField[sy * W + sx] * 0.55;

      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dZ = 1.0;
      const invLen = 1 / Math.sqrt(dX * dX + dY * dY + dZ * dZ);

      nImg.data[o] = Math.round((-dX * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 1] = Math.round((dY * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 2] = Math.round((dZ * invLen * 0.5 + 0.5) * 255);
      nImg.data[o + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const colorTex = new THREE.CanvasTexture(srcCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = maxAniso;

  const metalTex = new THREE.CanvasTexture(metalCanvas);
  metalTex.anisotropy = maxAniso;

  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.anisotropy = maxAniso;

  const normalTex = new THREE.CanvasTexture(normCanvas);
  normalTex.anisotropy = maxAniso;

  return {
    width: W,
    height: H,
    isSolid,
    heightField,
    splitY,
    minX,
    maxX,
    minY,
    maxY,
    colorTex,
    metalTex,
    roughTex,
    normalTex,
  };
}

interface ReliefMeshParts {
  frontGeo: THREE.BufferGeometry;
  edgeGoldGeo: THREE.BufferGeometry;
  edgeBackGeo: THREE.BufferGeometry;
  backGeo: THREE.BufferGeometry;
}

/**
 * Generates a watertight 4-part solid mesh from a pixel silhouette region:
 * 1) Displaced 3D sculpted front relief surface
 * 2) Brushed cast-gold front side wall
 * 3) Matte-black soft magnetic rubber rear side wall (matches Image 2!)
 * 4) Smooth flush matte-black magnetic rubber back surface (concealed magnet!)
 */
function buildSculptedSilhouetteSolid(
  data: ExtractedMaskData,
  yStart: number,
  yEnd: number,
  gridCols: number,
  gridRows: number,
  worldScale: number,
  centerX: number,
  centerY: number,
  reliefDepth: number,
  backZ: number,
  splitZ: number
): ReliefMeshParts {
  const { width: W, height: H, isSolid, heightField, minX, maxX } = data;
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(yEnd - yStart, 1);

  const cellSolid = new Uint8Array(gridCols * gridRows);
  const cellZ = new Float32Array(gridCols * gridRows);

  for (let gy = 0; gy < gridRows; gy++) {
    const py = Math.min(
      H - 1,
      Math.max(0, Math.floor(yStart + ((gy + 0.5) / gridRows) * spanY))
    );
    for (let gx = 0; gx < gridCols; gx++) {
      const px = Math.min(
        W - 1,
        Math.max(0, Math.floor(minX + ((gx + 0.5) / gridCols) * spanX))
      );
      const idx = py * W + px;
      if (isSolid[idx]) {
        cellSolid[gy * gridCols + gx] = 1;
        cellZ[gy * gridCols + gx] = heightField[idx] * reliefDepth;
      }
    }
  }

  // Vertex grid corners (gridCols + 1) x (gridRows + 1)
  const vCols = gridCols + 1;
  const vRows = gridRows + 1;
  const vertZ = new Float32Array(vCols * vRows);

  for (let vy = 0; vy < vRows; vy++) {
    for (let vx = 0; vx < vCols; vx++) {
      let sum = 0;
      let cnt = 0;
      let edgeCount = 0;
      for (let dy = -1; dy <= 0; dy++) {
        for (let dx = -1; dx <= 0; dx++) {
          const cx = vx + dx;
          const cy = vy + dy;
          if (cx >= 0 && cx < gridCols && cy >= 0 && cy < gridRows) {
            if (cellSolid[cy * gridCols + cx]) {
              sum += cellZ[cy * gridCols + cx];
              cnt++;
            } else {
              edgeCount++;
            }
          } else {
            edgeCount++;
          }
        }
      }
      // Subtle bevel rounding on exterior perimeter vertices
      const avg = cnt > 0 ? sum / cnt : 0;
      vertZ[vy * vCols + vx] = edgeCount > 0 ? avg * 0.72 : avg;
    }
  }

  const toWorldX = (vx: number) =>
    (minX + (vx / gridCols) * spanX - centerX) * worldScale;
  const toWorldY = (vy: number) =>
    -(yStart + (vy / gridRows) * spanY - centerY) * worldScale;
  const toU = (vx: number) => (minX + (vx / gridCols) * spanX) / W;
  const toV = (vy: number) => 1 - (yStart + (vy / gridRows) * spanY) / H;

  const frontPos: number[] = [];
  const frontUv: number[] = [];
  const backPos: number[] = [];
  const backUv: number[] = [];
  const edgeGoldPos: number[] = [];
  const edgeBackPos: number[] = [];

  const pushTri = (
    arr: number[],
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number
  ) => {
    arr.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  };

  const pushQuad = (
    arr: number[],
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    cx: number,
    cy: number,
    cz: number,
    dx: number,
    dy: number,
    dz: number
  ) => {
    pushTri(arr, ax, ay, az, bx, by, bz, cx, cy, cz);
    pushTri(arr, ax, ay, az, cx, cy, cz, dx, dy, dz);
  };

  const isCell = (gx: number, gy: number) =>
    gx >= 0 &&
    gx < gridCols &&
    gy >= 0 &&
    gy < gridRows &&
    cellSolid[gy * gridCols + gx] === 1;

  for (let gy = 0; gy < gridRows; gy++) {
    for (let gx = 0; gx < gridCols; gx++) {
      if (!cellSolid[gy * gridCols + gx]) continue;

      const x0 = toWorldX(gx);
      const x1 = toWorldX(gx + 1);
      const y0 = toWorldY(gy); // top
      const y1 = toWorldY(gy + 1); // bottom

      const z00 = vertZ[gy * vCols + gx];
      const z10 = vertZ[gy * vCols + (gx + 1)];
      const z01 = vertZ[(gy + 1) * vCols + gx];
      const z11 = vertZ[(gy + 1) * vCols + (gx + 1)];

      const u0 = toU(gx);
      const u1 = toU(gx + 1);
      const v0 = toV(gy);
      const v1 = toV(gy + 1);

      // Front face (+Z normal): (x0,y0) -> (x0,y1) -> (x1,y1) and (x0,y0) -> (x1,y1) -> (x1,y0)
      pushTri(frontPos, x0, y0, z00, x0, y1, z01, x1, y1, z11);
      frontUv.push(u0, v0, u0, v1, u1, v1);
      pushTri(frontPos, x0, y0, z00, x1, y1, z11, x1, y0, z10);
      frontUv.push(u0, v0, u1, v1, u1, v0);

      // Back face (-Z normal): smooth flush matte-black soft rubber magnetic pad
      pushTri(backPos, x0, y0, backZ, x1, y1, backZ, x0, y1, backZ);
      backUv.push(u0, v0, u1, v1, u0, v1);
      pushTri(backPos, x0, y0, backZ, x1, y0, backZ, x1, y1, backZ);
      backUv.push(u0, v0, u1, v0, u1, v1);

      // Perimeter layered side walls (front metal rim + rear matte-black rubber lip)
      // Left edge (nx = -1)
      if (!isCell(gx - 1, gy)) {
        pushQuad(
          edgeGoldPos,
          x0, y0, z00,
          x0, y0, splitZ,
          x0, y1, splitZ,
          x0, y1, z01
        );
        pushQuad(
          edgeBackPos,
          x0, y0, splitZ,
          x0, y0, backZ,
          x0, y1, backZ,
          x0, y1, splitZ
        );
      }
      // Right edge (nx = +1)
      if (!isCell(gx + 1, gy)) {
        pushQuad(
          edgeGoldPos,
          x1, y1, z11,
          x1, y1, splitZ,
          x1, y0, splitZ,
          x1, y0, z10
        );
        pushQuad(
          edgeBackPos,
          x1, y1, splitZ,
          x1, y1, backZ,
          x1, y0, backZ,
          x1, y0, splitZ
        );
      }
      // Top edge (ny = +1)
      if (!isCell(gx, gy - 1)) {
        pushQuad(
          edgeGoldPos,
          x1, y0, z10,
          x1, y0, splitZ,
          x0, y0, splitZ,
          x0, y0, z00
        );
        pushQuad(
          edgeBackPos,
          x1, y0, splitZ,
          x1, y0, backZ,
          x0, y0, backZ,
          x0, y0, splitZ
        );
      }
      // Bottom edge (ny = -1)
      if (!isCell(gx, gy + 1)) {
        pushQuad(
          edgeGoldPos,
          x0, y1, z01,
          x0, y1, splitZ,
          x1, y1, splitZ,
          x1, y1, z11
        );
        pushQuad(
          edgeBackPos,
          x0, y1, splitZ,
          x0, y1, backZ,
          x1, y1, backZ,
          x1, y1, splitZ
        );
      }
    }
  }

  const makeGeo = (pos: number[], uv?: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv) {
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    }
    g.computeVertexNormals();
    return g;
  };

  return {
    frontGeo: makeGeo(frontPos, frontUv),
    edgeGoldGeo: makeGeo(edgeGoldPos),
    edgeBackGeo: makeGeo(edgeBackPos),
    backGeo: makeGeo(backPos, backUv),
  };
}

export function initSpecsCanvas(
  canvas: HTMLCanvasElement | null,
  initialFinish: SpecsFinishId = 'gilded-abyss'
): Specs3DController {
  const noop: Specs3DController = { setFinish: () => {}, dispose: () => {} };
  if (!canvas) return noop;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
  } catch {
    return noop;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setPixelRatio(
    isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
  );
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 30);
  camera.position.set(0, 0, 5.6);

  // Procedural studio reflection environment for crisp 24K gold & clearcoat enamel highlights
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  pmremGenerator.dispose();

  const pal = FINISH_PALETTES[initialFinish];

  // Warm/Cool 3-Point Studio Lighting Rig
  const hemiLight = new THREE.HemisphereLight(0xc2e7ff, 0x162238, 0.9);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(pal.keyColor, 2.35);
  keyLight.position.set(2.8, 3.8, 4.8);
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x52c6e8, 1.5);
  rimLight.position.set(-3.4, 2.0, -3.2);
  scene.add(rimLight);

  const backRim = new THREE.DirectionalLight(0xf2d399, 0.85);
  backRim.position.set(2.0, -1.6, -3.8);
  scene.add(backRim);

  const rubberGrainTex = createRubberGrainTexture();

  // Shared Materials (updated cleanly when texture loads and when finish switches)
  const frontMat = new THREE.MeshPhysicalMaterial({
    color: pal.frontTint,
    metalness: 0.92,
    roughness: 0.72,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
    normalScale: new THREE.Vector2(1.15, 1.15),
    envMapIntensity: 1.25,
  });

  const edgeGoldMat = new THREE.MeshPhysicalMaterial({
    color: pal.edgeGold,
    metalness: 0.94,
    roughness: 0.24,
    clearcoat: 0.3,
    envMapIntensity: 1.2,
  });

  // Authentic matte dark-charcoal soft magnetic rubber backing (matches Image 2!)
  const rubberBackMat = new THREE.MeshStandardMaterial({
    color: 0x1c1d21,
    metalness: 0.04,
    roughness: 0.82,
    bumpMap: rubberGrainTex,
    bumpScale: 0.004,
    envMapIntensity: 0.55,
  });

  const charmFrontMat = new THREE.MeshPhysicalMaterial({
    color: pal.frontTint,
    metalness: 0.22,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    normalScale: new THREE.Vector2(0.85, 0.85),
    envMapIntensity: 1.35,
  });

  // Warm antique metallic back for the dangling charm (matches Image 2, zero mirrored text!)
  const charmBackMat = new THREE.MeshPhysicalMaterial({
    color: pal.charmBack,
    metalness: 0.86,
    roughness: 0.34,
    envMapIntensity: 1.05,
  });

  const artifactRoot = new THREE.Group();
  scene.add(artifactRoot);

  const plaqueGroup = new THREE.Group();
  artifactRoot.add(plaqueGroup);

  const charmPivot = new THREE.Group();
  plaqueGroup.add(charmPivot);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableTex: THREE.Texture[] = [rubberGrainTex];
  let disposed = false;

  // Build authentic sculpted 3D model from the studio product image
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (disposed) return;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const sculpt = extractSculptData(img, maxAniso);
    disposableTex.push(
      sculpt.colorTex,
      sculpt.metalTex,
      sculpt.roughTex,
      sculpt.normalTex
    );

    frontMat.map = sculpt.colorTex;
    frontMat.metalnessMap = sculpt.metalTex;
    frontMat.roughnessMap = sculpt.roughTex;
    frontMat.normalMap = sculpt.normalTex;
    frontMat.needsUpdate = true;

    charmFrontMat.map = sculpt.colorTex;
    charmFrontMat.normalMap = sculpt.normalTex;
    charmFrontMat.needsUpdate = true;

    const subjH = Math.max(sculpt.maxY - sculpt.minY, 1);
    const targetHeight = 2.02;
    const worldScale = targetHeight / subjH;
    const centerX = (sculpt.minX + sculpt.maxX) * 0.5;
    const plaqueCenterY = (sculpt.minY + sculpt.splitY) * 0.5;

    // 1. Main Sculpted Plaque + Protruding Octopus Tentacles + Flush Black Rubber Backing
    const plaqueParts = buildSculptedSilhouetteSolid(
      sculpt,
      sculpt.minY,
      sculpt.splitY,
      104,
      128,
      worldScale,
      centerX,
      plaqueCenterY,
      0.135, // Raised 3D golden relief height
      -0.088, // Back matte-black rubber surface
      -0.026 // Layered cast-gold front rim vs black rubber rear edge
    );

    disposableGeos.push(
      plaqueParts.frontGeo,
      plaqueParts.edgeGoldGeo,
      plaqueParts.edgeBackGeo,
      plaqueParts.backGeo
    );

    plaqueGroup.add(new THREE.Mesh(plaqueParts.frontGeo, frontMat));
    plaqueGroup.add(new THREE.Mesh(plaqueParts.edgeGoldGeo, edgeGoldMat));
    plaqueGroup.add(new THREE.Mesh(plaqueParts.edgeBackGeo, rubberBackMat));
    plaqueGroup.add(new THREE.Mesh(plaqueParts.backGeo, rubberBackMat));

    // 2. Articulated Dangling "ATLANTIS SANYA" Shield Charm with Metallic Jump Ring
    const pivotWorldY = -(sculpt.splitY - plaqueCenterY) * worldScale;
    charmPivot.position.set(0.02, pivotWorldY, -0.015);

    const ringGeo = new THREE.TorusGeometry(0.055, 0.015, 10, 20);
    ringGeo.rotateY(Math.PI * 0.5);
    disposableGeos.push(ringGeo);
    const ringMesh = new THREE.Mesh(ringGeo, edgeGoldMat);
    ringMesh.position.set(0, -0.015, 0);
    charmPivot.add(ringMesh);

    const charmParts = buildSculptedSilhouetteSolid(
      sculpt,
      sculpt.splitY,
      sculpt.maxY,
      40,
      40,
      worldScale,
      centerX,
      sculpt.splitY,
      0.045,
      -0.045,
      -0.012
    );

    disposableGeos.push(
      charmParts.frontGeo,
      charmParts.edgeGoldGeo,
      charmParts.edgeBackGeo,
      charmParts.backGeo
    );

    charmPivot.add(new THREE.Mesh(charmParts.frontGeo, charmFrontMat));
    charmPivot.add(new THREE.Mesh(charmParts.edgeGoldGeo, edgeGoldMat));
    charmPivot.add(new THREE.Mesh(charmParts.edgeBackGeo, charmBackMat));
    charmPivot.add(new THREE.Mesh(charmParts.backGeo, charmBackMat));

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    renderer.render(scene, camera);
  };
  img.src = heroStudioImg;

  // Interactive 360° Drag Kinematics + Gentle Turntable
  const prefersReduced = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;
  let isDragging = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  let targetRotY = -0.28;
  let targetRotX = 0.06;
  let curRotY = -0.28;
  let curRotX = 0.06;
  let angularVelY = 0;
  let hoverBoost = 0;
  let frameId = 0;
  let lastTime = performance.now();

  const updateViewportLayout = () => {
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    // Framed with generous clearance so the model & dangling charm NEVER touch any text
    const isCompact = width < 480;
    if (isCompact) {
      artifactRoot.position.set(0, 0.44, 0);
      artifactRoot.scale.setScalar(0.74);
      camera.position.set(0, 0.04, 5.85);
    } else {
      artifactRoot.position.set(0.88, 0.16, 0);
      artifactRoot.scale.setScalar(0.82);
      camera.position.set(0, 0.02, 5.45);
    }
  };

  const parent = canvas.parentElement;

  const onPointerEnter = () => {
    hoverBoost = 0.24;
  };
  const onPointerLeave = () => {
    hoverBoost = 0;
    isDragging = false;
  };
  const onPointerDown = (e: PointerEvent) => {
    isDragging = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    targetRotY += dx * 0.012;
    targetRotX = THREE.MathUtils.clamp(targetRotX + dy * 0.007, -0.52, 0.52);
  };
  const onPointerUp = (e: PointerEvent) => {
    isDragging = false;
    if (canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
  };

  const onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    clearTimeout(frameId);
  };
  const onContextRestored = () => {
    if (!disposed) {
      lastTime = performance.now();
      tick();
    }
  };

  parent?.addEventListener('pointerenter', onPointerEnter);
  parent?.addEventListener('pointerleave', onPointerLeave);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);
  window.addEventListener('resize', updateViewportLayout, { passive: true });

  updateViewportLayout();

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  const tick = () => {
    if (disposed) return;

    const now = performance.now();
    const dt = Math.min((now - lastTime) * 0.001, 0.05);
    lastTime = now;

    if (!prefersReduced && !isDragging) {
      targetRotY += (0.34 + hoverBoost) * dt;
      targetRotX = THREE.MathUtils.damp(
        targetRotX,
        0.05 + Math.sin(now * 0.0009) * 0.05,
        3.0,
        dt
      );
    }

    const prevRotY = curRotY;
    curRotY = THREE.MathUtils.damp(curRotY, targetRotY, 7.5, dt);
    curRotX = THREE.MathUtils.damp(curRotX, targetRotX, 7.5, dt);
    angularVelY = (curRotY - prevRotY) / Math.max(dt, 0.001);

    plaqueGroup.rotation.y = curRotY;
    plaqueGroup.rotation.x = curRotX;
    plaqueGroup.position.y = prefersReduced ? 0 : Math.sin(now * 0.0015) * 0.032;

    // Gentle damped pendulum swing on the dangling Atlantis Sanya shield charm
    const targetSwingZ = prefersReduced
      ? 0
      : THREE.MathUtils.clamp(
          -angularVelY * 0.075 + Math.sin(now * 0.002) * 0.055,
          -0.36,
          0.36
        );
    charmPivot.rotation.z = THREE.MathUtils.damp(
      charmPivot.rotation.z,
      targetSwingZ,
      6.0,
      dt
    );
    charmPivot.rotation.x = THREE.MathUtils.damp(
      charmPivot.rotation.x,
      -curRotX * 0.55,
      6.0,
      dt
    );

    renderer.render(scene, camera);

    if (prefersReduced) return;
    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  };

  tick();

  return {
    setFinish: (nextFinish: SpecsFinishId) => {
      const nextPal = FINISH_PALETTES[nextFinish];
      frontMat.color.setHex(nextPal.frontTint);
      charmFrontMat.color.setHex(nextPal.frontTint);
      edgeGoldMat.color.setHex(nextPal.edgeGold);
      charmBackMat.color.setHex(nextPal.charmBack);
      keyLight.color.setHex(nextPal.keyColor);
      if (prefersReduced && !disposed) {
        renderer.render(scene, camera);
      }
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      parent?.removeEventListener('pointerenter', onPointerEnter);
      parent?.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      window.removeEventListener('resize', updateViewportLayout);

      disposableGeos.forEach((g) => g.dispose());
      disposableTex.forEach((t) => t.dispose());
      frontMat.dispose();
      edgeGoldMat.dispose();
      rubberBackMat.dispose();
      charmFrontMat.dispose();
      charmBackMat.dispose();
      envTarget.dispose();
      renderer.dispose();
    },
  };
}
