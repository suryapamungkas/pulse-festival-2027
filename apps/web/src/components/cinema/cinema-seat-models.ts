import * as THREE from "three";
import type { Category } from "@pulse/shared";
import { mergeBufferGeometries } from "./geometry-merge";

export type SeatDetailLevel = "high" | "low";

function createRoundedExtrudedPart(opts: {
  width: number;
  height: number;
  depth: number;
  radius: number;
  bevel: number;
  curveSegments: number;
  bevelSegments: number;
  pos: [number, number, number];
  rotX?: number;
  rotY?: number;
  rotZ?: number;
}): THREE.BufferGeometry {
  const innerW = Math.max(0.02, opts.width - opts.bevel * 2);
  const innerH = Math.max(0.02, opts.height - opts.bevel * 2);
  const r = Math.min(opts.radius, innerW * 0.45, innerH * 0.45);
  const hw = innerW / 2;
  const hh = innerH / 2;

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const extrudeDepth = Math.max(0.02, opts.depth - opts.bevel * 2);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: opts.bevel > 0,
    bevelThickness: opts.bevel,
    bevelSize: opts.bevel,
    bevelSegments: opts.bevelSegments,
    curveSegments: opts.curveSegments,
  });

  geom.center();
  if (opts.rotX) geom.rotateX(opts.rotX);
  if (opts.rotY) geom.rotateY(opts.rotY);
  if (opts.rotZ) geom.rotateZ(opts.rotZ);
  geom.translate(opts.pos[0], opts.pos[1], opts.pos[2]);
  return geom;
}

function createCylinderPart(opts: {
  radiusTop: number;
  radiusBottom: number;
  height: number;
  radialSegments: number;
  pos: [number, number, number];
  rotX?: number;
  rotZ?: number;
}): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(
    opts.radiusTop,
    opts.radiusBottom,
    opts.height,
    opts.radialSegments,
    1,
  );
  if (opts.rotX) geom.rotateX(opts.rotX);
  if (opts.rotZ) geom.rotateZ(opts.rotZ);
  geom.translate(opts.pos[0], opts.pos[1], opts.pos[2]);
  return geom;
}

/**
 * Builds sculpted ergonomic cinema seat BufferGeometries per category & LOD:
 * - "high" (laptop / desktop): 1,000–1,500 triangles/seat (PRD Section 10 budget)
 * - "low" (mid-range mobile / low quality tier): 300–500 triangles/seat (PRD Section 10 budget)
 * Includes contoured cushions, headrests, armrests, cylindrical cup holders, and pedestals.
 */
export function buildCinemaSeatGeometry(
  category: Category,
  detail: SeatDetailLevel,
): THREE.BufferGeometry {
  const isHigh = detail === "high";
  const parts: THREE.BufferGeometry[] = [];

  if (category === "regular") {
    const cs = isHigh ? 4 : 2;
    const bs = isHigh ? 2 : 1;
    const cylSeg = isHigh ? 14 : 6;

    // Rounded thick seat cushion
    parts.push(
      createRoundedExtrudedPart({
        width: 0.45,
        height: 0.14,
        depth: 0.44,
        radius: 0.04,
        bevel: 0.02,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.34, -0.01],
      }),
    );

    // Sculpted ergonomic backrest
    parts.push(
      createRoundedExtrudedPart({
        width: 0.44,
        height: 0.54,
        depth: 0.11,
        radius: 0.055,
        bevel: 0.022,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.62, 0.19],
        rotX: -0.14,
      }),
    );

    // Padded top headrest bolster
    parts.push(
      createRoundedExtrudedPart({
        width: 0.38,
        height: 0.15,
        depth: 0.09,
        radius: 0.04,
        bevel: 0.018,
        curveSegments: isHigh ? 3 : 1,
        bevelSegments: isHigh ? 2 : 1,
        pos: [0, 0.85, 0.215],
        rotX: -0.08,
      }),
    );

    // Left & right contoured armrests + stanchion sides
    for (const side of [-1, 1] as const) {
      parts.push(
        createRoundedExtrudedPart({
          width: 0.072,
          height: 0.068,
          depth: 0.44,
          radius: 0.022,
          bevel: 0.01,
          curveSegments: isHigh ? 2 : 1,
          bevelSegments: 1,
          pos: [side * 0.258, 0.52, 0.01],
        }),
      );
      parts.push(
        createCylinderPart({
          radiusTop: 0.024,
          radiusBottom: 0.032,
          height: 0.5,
          radialSegments: cylSeg,
          pos: [side * 0.258, 0.25, 0.08],
        }),
      );
    }

    // Cylindrical cup holder rim at front of right armrest
    parts.push(
      createCylinderPart({
        radiusTop: 0.042,
        radiusBottom: 0.036,
        height: 0.085,
        radialSegments: cylSeg,
        pos: [0.258, 0.535, -0.175],
      }),
    );

    // Central floor stanchion base plate
    const basePlate = new THREE.BoxGeometry(0.42, 0.04, 0.28);
    basePlate.translate(0, 0.02, 0.08);
    parts.push(basePlate);
  } else if (category === "sweetbox") {
    const cs = isHigh ? 4 : 2;
    const bs = isHigh ? 2 : 1;
    const cylSeg = isHigh ? 14 : 6;

    // Deep plush loveseat cushion (two paired modules meet seamlessly along inner edge)
    parts.push(
      createRoundedExtrudedPart({
        width: 0.56,
        height: 0.19,
        depth: 0.54,
        radius: 0.05,
        bevel: 0.024,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.29, 0.01],
      }),
    );

    // High tufted sofa backrest
    parts.push(
      createRoundedExtrudedPart({
        width: 0.56,
        height: 0.62,
        depth: 0.14,
        radius: 0.06,
        bevel: 0.026,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.64, 0.23],
        rotX: -0.14,
      }),
    );

    // Soft curved neck pillow bolster
    parts.push(
      createRoundedExtrudedPart({
        width: 0.48,
        height: 0.16,
        depth: 0.1,
        radius: 0.045,
        bevel: 0.02,
        curveSegments: isHigh ? 4 : 1,
        bevelSegments: isHigh ? 2 : 1,
        pos: [0, 0.89, 0.26],
        rotX: -0.06,
      }),
    );

    // Tufted lumbar bolster cushion for authentic twin-loveseat profile
    parts.push(
      createRoundedExtrudedPart({
        width: 0.5,
        height: 0.18,
        depth: 0.1,
        radius: 0.045,
        bevel: 0.02,
        curveSegments: isHigh ? 4 : 1,
        bevelSegments: isHigh ? 2 : 1,
        pos: [0, 0.46, 0.19],
        rotX: -0.1,
      }),
    );

    // Lower upholstered skirt plinth + front cup-holder caddy
    parts.push(
      createRoundedExtrudedPart({
        width: 0.54,
        height: 0.18,
        depth: 0.5,
        radius: 0.03,
        bevel: 0.014,
        curveSegments: isHigh ? 3 : 1,
        bevelSegments: isHigh ? 2 : 1,
        pos: [0, 0.1, 0.03],
      }),
    );

    parts.push(
      createCylinderPart({
        radiusTop: 0.044,
        radiusBottom: 0.038,
        height: 0.08,
        radialSegments: cylSeg,
        pos: [0.22, 0.42, -0.22],
      }),
    );
  } else if (category === "premiere") {
    const cs = isHigh ? 4 : 2;
    const bs = isHigh ? 2 : 1;
    const cylSeg = isHigh ? 14 : 6;

    // Wide plush recliner cushion
    parts.push(
      createRoundedExtrudedPart({
        width: 0.62,
        height: 0.21,
        depth: 0.62,
        radius: 0.055,
        bevel: 0.026,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.31, 0.01],
      }),
    );

    // Tall winged recliner backrest
    parts.push(
      createRoundedExtrudedPart({
        width: 0.62,
        height: 0.68,
        depth: 0.16,
        radius: 0.065,
        bevel: 0.028,
        curveSegments: cs,
        bevelSegments: bs,
        pos: [0, 0.72, 0.29],
        rotX: -0.22,
      }),
    );

    // Plush upper headrest pillow
    parts.push(
      createRoundedExtrudedPart({
        width: 0.5,
        height: 0.19,
        depth: 0.12,
        radius: 0.05,
        bevel: 0.022,
        curveSegments: isHigh ? 3 : 1,
        bevelSegments: isHigh ? 2 : 1,
        pos: [0, 0.99, 0.34],
        rotX: -0.1,
      }),
    );

    // Angled padded calf/footrest
    parts.push(
      createRoundedExtrudedPart({
        width: 0.56,
        height: 0.13,
        depth: 0.34,
        radius: 0.04,
        bevel: 0.02,
        curveSegments: isHigh ? 2 : 1,
        bevelSegments: 1,
        pos: [0, 0.21, -0.39],
        rotX: 0.34,
      }),
    );

    // Wide leather armrests left & right
    for (const side of [-1, 1] as const) {
      parts.push(
        createRoundedExtrudedPart({
          width: 0.11,
          height: 0.34,
          depth: 0.64,
          radius: 0.032,
          bevel: 0.014,
          curveSegments: isHigh ? 2 : 1,
          bevelSegments: 1,
          pos: [side * 0.355, 0.38, 0.03],
        }),
      );
    }

    // Built-in metallic cup holder collar on right armrest
    parts.push(
      createCylinderPart({
        radiusTop: 0.045,
        radiusBottom: 0.04,
        height: 0.07,
        radialSegments: cylSeg,
        pos: [0.355, 0.565, -0.2],
      }),
    );

    // Pedestal base
    const base = new THREE.BoxGeometry(0.6, 0.16, 0.56);
    base.translate(0, 0.08, 0.05);
    parts.push(base);
  } else {
    // Wheelchair step-free accessible floor bay + rear tubular safety rail
    const cs = isHigh ? 3 : 1;
    const cylSeg = isHigh ? 12 : 6;
    parts.push(
      createRoundedExtrudedPart({
        width: 0.94,
        height: 0.045,
        depth: 1.04,
        radius: 0.06,
        bevel: 0.01,
        curveSegments: cs,
        bevelSegments: 1,
        pos: [0, 0.024, 0],
      }),
    );
    parts.push(
      createCylinderPart({
        radiusTop: 0.022,
        radiusBottom: 0.022,
        height: 0.88,
        radialSegments: cylSeg,
        pos: [0, 0.2, 0.48],
        rotZ: Math.PI / 2,
      }),
    );
    for (const sx of [-0.42, 0.42] as const) {
      parts.push(
        createCylinderPart({
          radiusTop: 0.022,
          radiusBottom: 0.026,
          height: 0.22,
          radialSegments: cylSeg,
          pos: [sx, 0.11, 0.48],
        }),
      );
    }
  }

  const merged = mergeBufferGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

/**
 * Builds an organic viewer head & shoulders silhouette for sold seats (PRD Section 8).
 */
export function buildViewerSilhouetteGeometry(detail: SeatDetailLevel): THREE.BufferGeometry {
  const segs = detail === "high" ? 10 : 6;
  const head = new THREE.SphereGeometry(0.115, segs, segs);
  head.translate(0, 0.94, 0.05);

  const torso = new THREE.CapsuleGeometry(0.16, 0.24, 4, segs);
  torso.scale(1.15, 1, 0.65);
  torso.translate(0, 0.6, 0.06);

  const merged = mergeBufferGeometries([head, torso]);
  head.dispose();
  torso.dispose();
  return merged;
}
