import * as THREE from "three";

export interface BoxPartSpec {
  size: [number, number, number];
  pos: [number, number, number];
  rotX?: number;
}

/**
 * Merges arbitrary BufferGeometries (preserving position, normal, and UV attributes)
 * into a single non-indexed BufferGeometry so assemblies render in 1 GPU draw call.
 */
export function mergeBufferGeometries(
  geometries: ReadonlyArray<THREE.BufferGeometry>,
): THREE.BufferGeometry {
  if (geometries.length === 0) {
    return new THREE.BufferGeometry();
  }

  const normalized: THREE.BufferGeometry[] = [];
  let totalVertices = 0;

  for (const src of geometries) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute("normal")) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute("position") as THREE.BufferAttribute;
    if (!g.getAttribute("uv")) {
      const generatedUv = new Float32Array(posAttr.count * 2);
      for (let i = 0; i < posAttr.count; i++) {
        generatedUv[i * 2] = posAttr.getX(i) * 1.5;
        generatedUv[i * 2 + 1] = posAttr.getY(i) * 1.5 + posAttr.getZ(i) * 1.5;
      }
      g.setAttribute("uv", new THREE.BufferAttribute(generatedUv, 2));
    }
    totalVertices += posAttr.count;
    normalized.push(g);
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const uvs = new Float32Array(totalVertices * 2);
  let offset = 0;

  for (const g of normalized) {
    const p = g.getAttribute("position") as THREE.BufferAttribute;
    const n = g.getAttribute("normal") as THREE.BufferAttribute;
    const u = g.getAttribute("uv") as THREE.BufferAttribute;
    positions.set(p.array as Float32Array, offset * 3);
    normals.set(n.array as Float32Array, offset * 3);
    uvs.set(u.array as Float32Array, offset * 2);
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Merges positioned BoxGeometry primitives into a single non-indexed BufferGeometry
 * with world-scaled planar UVs for seamless tiled normal maps.
 */
export function mergeBoxParts(parts: ReadonlyArray<BoxPartSpec>): THREE.BufferGeometry {
  const geoms: THREE.BufferGeometry[] = [];
  for (const part of parts) {
    const g = new THREE.BoxGeometry(part.size[0], part.size[1], part.size[2]);
    if (part.rotX) g.rotateX(part.rotX);
    g.translate(part.pos[0], part.pos[1], part.pos[2]);
    geoms.push(g);
  }
  const merged = mergeBufferGeometries(geoms);
  for (const g of geoms) g.dispose();
  return merged;
}

export function countGeometryTriangles(geometry: THREE.BufferGeometry): number {
  if (geometry.index) {
    return Math.floor(geometry.index.count / 3);
  }
  const pos = geometry.getAttribute("position");
  return pos ? Math.floor(pos.count / 3) : 0;
}
