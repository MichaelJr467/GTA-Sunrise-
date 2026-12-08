import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  sidewalk: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  sand: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  buildingGlass: THREE.CanvasTexture;
  buildingConcrete: THREE.CanvasTexture;
  buildingBrick: THREE.CanvasTexture;
  buildingModern: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  disposeAll: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Asphalt Road Tile (with subtle grain & dashed yellow/white lane markings)
  const [asphaltCanvas, aCtx] = makeCanvas(512, 512);
  aCtx.fillStyle = '#252830';
  aCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 28 + Math.floor(Math.random() * 24);
    aCtx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    aCtx.fillRect(x, y, 2, 2);
  }
  // Subtle wheel wear tracks
  aCtx.fillStyle = 'rgba(15, 17, 22, 0.28)';
  aCtx.fillRect(88, 0, 64, 512);
  aCtx.fillRect(360, 0, 64, 512);
  const asphalt = finalizeTexture(asphaltCanvas, aniso, 1, 1, true);

  // 2. Sidewalk concrete paver grid
  const [swCanvas, swCtx] = makeCanvas(256, 256);
  swCtx.fillStyle = '#8b9098';
  swCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 128 + Math.floor(Math.random() * 22);
    swCtx.fillStyle = `rgb(${v},${v},${v + 4})`;
    swCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  swCtx.strokeStyle = 'rgba(40, 44, 52, 0.45)';
  swCtx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    swCtx.beginPath();
    swCtx.moveTo(i, 0);
    swCtx.lineTo(i, 256);
    swCtx.stroke();
    swCtx.beginPath();
    swCtx.moveTo(0, i);
    swCtx.lineTo(256, i);
    swCtx.stroke();
  }
  const sidewalk = finalizeTexture(swCanvas, aniso, 4, 4, true);

  // 3. Park Grass
  const [grCanvas, grCtx] = makeCanvas(256, 256);
  grCtx.fillStyle = '#3b7341';
  grCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    grCtx.fillStyle = Math.random() > 0.5 ? '#48844c' : '#2f5f35';
    grCtx.fillRect(x, y, 2, 4);
  }
  const grass = finalizeTexture(grCanvas, aniso, 8, 8, true);

  // 4. Beach Sand
  const [sdCanvas, sdCtx] = makeCanvas(256, 256);
  sdCtx.fillStyle = '#dec28d';
  sdCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    sdCtx.fillStyle = Math.random() > 0.5 ? '#e7cfa0' : '#cfb077';
    sdCtx.fillRect(x, y, 2, 2);
  }
  const sand = finalizeTexture(sdCanvas, aniso, 10, 10, true);

  // 5. Ocean Water
  const [wtCanvas, wtCtx] = makeCanvas(256, 256);
  wtCtx.fillStyle = '#0e6985';
  wtCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const w = 18 + Math.random() * 44;
    wtCtx.fillStyle = 'rgba(130, 224, 248, 0.16)';
    wtCtx.fillRect(x, y, w, 3);
  }
  const water = finalizeTexture(wtCanvas, aniso, 18, 18, true);

  // 6. Skyscraper Glass Facade
  const [glCanvas, glCtx] = makeCanvas(256, 512);
  glCtx.fillStyle = '#182638';
  glCtx.fillRect(0, 0, 256, 512);
  const cols = 8;
  const rows = 16;
  const cw = 256 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = Math.random();
      if (lit > 0.72) {
        glCtx.fillStyle = '#fde68a';
      } else if (lit > 0.52) {
        glCtx.fillStyle = '#7dd3fc';
      } else {
        glCtx.fillStyle = '#253b54';
      }
      glCtx.fillRect(c * cw + 4, r * rh + 4, cw - 8, rh - 9);
    }
  }
  const buildingGlass = finalizeTexture(glCanvas, aniso, 2, 3, true);

  // 7. Concrete Commercial Facade
  const [cnCanvas, cnCtx] = makeCanvas(256, 256);
  cnCtx.fillStyle = '#626873';
  cnCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 6; c++) {
      const lit = Math.random();
      cnCtx.fillStyle = lit > 0.68 ? '#fef08a' : lit > 0.35 ? '#334155' : '#1e293b';
      cnCtx.fillRect(c * 42 + 7, r * 32 + 6, 28, 18);
    }
    cnCtx.fillStyle = 'rgba(30, 34, 42, 0.35)';
    cnCtx.fillRect(0, r * 32 + 28, 256, 3);
  }
  const buildingConcrete = finalizeTexture(cnCanvas, aniso, 2, 2, true);

  // 8. Brick Midtown Facade
  const [brCanvas, brCtx] = makeCanvas(256, 256);
  brCtx.fillStyle = '#7f4438';
  brCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 600; i++) {
    brCtx.fillStyle = Math.random() > 0.5 ? '#6d392e' : '#8f5042';
    brCtx.fillRect(Math.random() * 256, Math.random() * 256, 12, 5);
  }
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 5; c++) {
      brCtx.fillStyle = Math.random() > 0.6 ? '#fde047' : '#1f2937';
      brCtx.fillRect(c * 50 + 11, r * 42 + 8, 26, 24);
      brCtx.strokeStyle = '#d6d3d1';
      brCtx.lineWidth = 2;
      brCtx.strokeRect(c * 50 + 11, r * 42 + 8, 26, 24);
    }
  }
  const buildingBrick = finalizeTexture(brCanvas, aniso, 2, 2, true);

  // 9. Modern Coastal Pastel/White Deco Facade
  const [mdCanvas, mdCtx] = makeCanvas(256, 256);
  mdCtx.fillStyle = '#d4d4d8';
  mdCtx.fillRect(0, 0, 256, 256);
  for (let r = 0; r < 8; r++) {
    mdCtx.fillStyle = r % 2 === 0 ? '#e4e4e7' : '#cbd5e1';
    mdCtx.fillRect(0, r * 32, 256, 32);
    for (let c = 0; c < 4; c++) {
      mdCtx.fillStyle = Math.random() > 0.62 ? '#fef08a' : '#0f172a';
      mdCtx.fillRect(c * 64 + 8, r * 32 + 6, 48, 18);
    }
  }
  const buildingModern = finalizeTexture(mdCanvas, aniso, 2, 2, true);

  // 10. Soft Radial Contact Shadow
  const [csCanvas, csCtx] = makeCanvas(128, 128);
  const grad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  csCtx.fillStyle = grad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);
  contactShadow.needsUpdate = true;

  return {
    asphalt,
    sidewalk,
    grass,
    sand,
    water,
    buildingGlass,
    buildingConcrete,
    buildingBrick,
    buildingModern,
    contactShadow,
    disposeAll: () => {
      asphalt.dispose();
      sidewalk.dispose();
      grass.dispose();
      sand.dispose();
      water.dispose();
      buildingGlass.dispose();
      buildingConcrete.dispose();
      buildingBrick.dispose();
      buildingModern.dispose();
      contactShadow.dispose();
    },
  };
}
