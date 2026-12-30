import * as THREE from "three";

export interface BoxPartSpec {
  size: [number, number, number];
  pos: [number, number, number];
  rotX?: number;
}

/**
 * Merges positioned BoxGeometry primitives into a single non-indexed BufferGeometry
 * so static architectural assemblies or instanced seat models render in 1 GPU draw call.
 */
export function mergeBoxParts(parts: ReadonlyArray<BoxPartSpec>): THREE.BufferGeometry {
  if (parts.length === 0) {
    return new THREE.BufferGeometry();
  }

  const expanded: THREE.BufferGeometry[] = [];
  let totalVertices = 0;

  for (const part of parts) {
    const g = new THREE.BoxGeometry(part.size[0], part.size[1], part.size[2]);
    if (part.rotX) g.rotateX(part.rotX);
    g.translate(part.pos[0], part.pos[1], part.pos[2]);
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    g.dispose();
    const posAttr = nonIndexed.getAttribute("position");
    totalVertices += posAttr.count;
    expanded.push(nonIndexed);
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  let offset = 0;

  for (const g of expanded) {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    positions.set(p.array as Float32Array, offset * 3);
    normals.set(n.array as Float32Array, offset * 3);
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  return merged;
}
