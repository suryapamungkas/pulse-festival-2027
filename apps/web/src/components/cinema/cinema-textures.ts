"use client";

import * as THREE from "three";

export interface CinemaTextureBundle {
  carpetNormal: THREE.CanvasTexture;
  fabricNormal: THREE.CanvasTexture;
  leatherNormal: THREE.CanvasTexture;
  acousticNormal: THREE.CanvasTexture;
  exitSignMap: THREE.CanvasTexture;
  wheelchairDecalMap: THREE.CanvasTexture;
  dispose: () => void;
}

// Deterministic pseudo-random generator so procedural normal maps never flicker across renders
function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function buildNormalTexture(
  size: number,
  repeatX: number,
  repeatY: number,
  heightFn: (x: number, y: number) => number,
  strength: number,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const heights = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      heights[y * size + x] = heightFn(x, y);
    }
  }

  for (let y = 0; y < size; y++) {
    const yUp = (y - 1 + size) % size;
    const yDn = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xLt = (x - 1 + size) % size;
      const xRt = (x + 1) % size;

      const dx = (heights[y * size + xRt]! - heights[y * size + xLt]!) * strength;
      const dy = (heights[yDn * size + x]! - heights[yUp * size + x]!) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * size + x) * 4;
      img.data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.needsUpdate = true;
  return tex;
}

function buildExitSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#062B19";
  ctx.fillRect(0, 0, 256, 96);

  ctx.strokeStyle = "#4ADE80";
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 244, 84);

  ctx.fillStyle = "#86EFAC";
  ctx.font = "bold 52px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("EXIT", 128, 52);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWheelchairDecalTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#1D4ED8";
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = "#93C5FD";
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, 228, 228);

  // Clean geometric accessibility emblem (no emoji font dependency across OSes)
  ctx.strokeStyle = "#F8FAFC";
  ctx.fillStyle = "#F8FAFC";
  ctx.lineWidth = 14;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Head
  ctx.beginPath();
  ctx.arc(122, 68, 16, 0, Math.PI * 2);
  ctx.fill();

  // Torso + seated lap + leg
  ctx.beginPath();
  ctx.moveTo(118, 92);
  ctx.lineTo(118, 146);
  ctx.lineTo(166, 146);
  ctx.lineTo(182, 192);
  ctx.stroke();

  // Wheel arc
  ctx.beginPath();
  ctx.arc(114, 162, 40, Math.PI * 0.25, Math.PI * 1.48);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates zero-download procedural PBR normal & signage maps for the cinema auditorium.
 * Documented in ASSETS.md as original procedural artwork (MIT / CC0-equivalent).
 */
export function createCinemaTextureBundle(): CinemaTextureBundle {
  // Subtle dark cinema carpet pile weave normal map (PRD Section 7)
  const carpetNormal = buildNormalTexture(
    128,
    18,
    18,
    (x, y) => hash2d(x, y) * 0.6 + Math.sin(x * 0.6) * 0.2 + Math.cos(y * 0.6) * 0.2,
    1.1,
  );

  // Woven cinema upholstery fabric normal map (Reguler & Sweetbox)
  const fabricNormal = buildNormalTexture(
    128,
    6,
    6,
    (x, y) => ((x % 4 < 2 ? 0.55 : 0.35) + (y % 4 < 2 ? 0.45 : 0.25)) * 0.5 + hash2d(x, y) * 0.25,
    1.35,
  );

  // Organic pebble-grain faux leather normal map (Premiere recliners)
  const leatherNormal = buildNormalTexture(
    128,
    5,
    5,
    (x, y) =>
      Math.sin(x * 0.35 + hash2d(Math.floor(x / 4), Math.floor(y / 4)) * 3) * 0.35 +
      Math.cos(y * 0.35) * 0.35 +
      hash2d(x, y) * 0.25,
    0.85,
  );

  // Ribbed acoustic wall textile normal map
  const acousticNormal = buildNormalTexture(
    128,
    8,
    4,
    (x, y) => Math.sin((x / 128) * Math.PI * 16) * 0.65 + hash2d(x, y) * 0.15,
    1.5,
  );

  const exitSignMap = buildExitSignTexture();
  const wheelchairDecalMap = buildWheelchairDecalTexture();

  return {
    carpetNormal,
    fabricNormal,
    leatherNormal,
    acousticNormal,
    exitSignMap,
    wheelchairDecalMap,
    dispose: () => {
      carpetNormal.dispose();
      fabricNormal.dispose();
      leatherNormal.dispose();
      acousticNormal.dispose();
      exitSignMap.dispose();
      wheelchairDecalMap.dispose();
    },
  };
}
