import type {
  PdxMeshData,
  PdxMeshLocator,
  PdxSubMesh,
} from '../../shared/types';

const PDX_MESH_MAGIC = '@@b@';

interface PdxNode {
  name: string;
  depth: number;
  props: Map<string, Array<{ type: string; value: number[] | string[] }>>;
  children: PdxNode[];
}

function readCString(buffer: Buffer, offset: number): { value: string; next: number } {
  let end = offset;
  while (end < buffer.length && buffer[end] !== 0) {
    end++;
  }
  return {
    value: buffer.toString('utf8', offset, end),
    next: Math.min(buffer.length, end + 1),
  };
}

function parsePdxBinaryTree(
  buffer: Buffer
): { root: PdxNode; version: string; warnings: string[] } {
  if (buffer.length < 4) {
    throw new Error('Invalid .mesh file: file is too small');
  }
  const magic = buffer.toString('ascii', 0, 4);
  if (magic !== PDX_MESH_MAGIC) {
    throw new Error(`Invalid .mesh file: expected "${PDX_MESH_MAGIC}" magic header, got "${magic}"`);
  }

  const root: PdxNode = { name: '__root__', depth: 0, props: new Map(), children: [] };
  const stack: PdxNode[] = [root];
  const warnings: string[] = [];

  let off = 4;
  while (off < buffer.length) {
    const marker = buffer[off];

    if (marker === 0x5b) {
      // '[' object header: count consecutive '[' for nesting depth
      let depth = 0;
      while (off < buffer.length && buffer[off] === 0x5b) {
        depth++;
        off++;
      }
      const { value: name, next } = readCString(buffer, off);
      off = next;

      const node: PdxNode = { name, depth, props: new Map(), children: [] };
      while (stack.length > 1 && stack[stack.length - 1].depth >= depth) {
        stack.pop();
      }
      stack[stack.length - 1].children.push(node);
      stack.push(node);
      continue;
    }

    if (marker === 0x21) {
      // '!' property: uint8 nameLen + ascii name + 1-byte type + uint32 count + payload
      off++;
      if (off >= buffer.length) break;
      const nameLen = buffer[off++];
      if (off + nameLen + 5 > buffer.length) {
        warnings.push(`Truncated property header at offset ${off}`);
        break;
      }
      const propName = buffer.toString('ascii', off, off + nameLen);
      off += nameLen;
      const typeChar = String.fromCharCode(buffer[off++]);
      const count = buffer.readUInt32LE(off);
      off += 4;

      const current = stack[stack.length - 1];
      const existing = current.props.get(propName) ?? [];

      if (typeChar === 'i') {
        const byteLen = count * 4;
        if (off + byteLen > buffer.length) {
          warnings.push(`Truncated int32 array "${propName}" at offset ${off}`);
          break;
        }
        const vals: number[] = new Array(count);
        for (let i = 0; i < count; i++) {
          vals[i] = buffer.readInt32LE(off + i * 4);
        }
        off += byteLen;
        existing.push({ type: 'i', value: vals });
        current.props.set(propName, existing);
      } else if (typeChar === 'u') {
        const byteLen = count * 4;
        if (off + byteLen > buffer.length) {
          warnings.push(`Truncated uint32 array "${propName}" at offset ${off}`);
          break;
        }
        const vals: number[] = new Array(count);
        for (let i = 0; i < count; i++) {
          vals[i] = buffer.readUInt32LE(off + i * 4);
        }
        off += byteLen;
        existing.push({ type: 'u', value: vals });
        current.props.set(propName, existing);
      } else if (typeChar === 'f') {
        const byteLen = count * 4;
        if (off + byteLen > buffer.length) {
          warnings.push(`Truncated float32 array "${propName}" at offset ${off}`);
          break;
        }
        const vals: number[] = new Array(count);
        for (let i = 0; i < count; i++) {
          vals[i] = buffer.readFloatLE(off + i * 4);
        }
        off += byteLen;
        existing.push({ type: 'f', value: vals });
        current.props.set(propName, existing);
      } else if (typeChar === 'b') {
        if (off + count > buffer.length) {
          warnings.push(`Truncated byte array "${propName}" at offset ${off}`);
          break;
        }
        const vals: number[] = new Array(count);
        for (let i = 0; i < count; i++) {
          vals[i] = buffer[off + i];
        }
        off += count;
        existing.push({ type: 'b', value: vals });
        current.props.set(propName, existing);
      } else if (typeChar === 's') {
        const strs: string[] = [];
        for (let i = 0; i < count; i++) {
          if (off + 4 > buffer.length) {
            warnings.push(`Truncated string length for "${propName}" at offset ${off}`);
            break;
          }
          const strLen = buffer.readUInt32LE(off);
          off += 4;
          if (off + strLen > buffer.length) {
            warnings.push(`Truncated string payload for "${propName}" at offset ${off}`);
            off = buffer.length;
            break;
          }
          const s = buffer.toString('utf8', off, off + strLen).replace(/\0+$/, '');
          off += strLen;
          strs.push(s);
        }
        existing.push({ type: 's', value: strs });
        current.props.set(propName, existing);
      } else {
        warnings.push(`Unknown property type '${typeChar}' for "${propName}" at offset ${off}`);
        break;
      }
      continue;
    }

    // Unexpected trailing byte — stop cleanly
    warnings.push(`Unexpected marker 0x${marker.toString(16)} at offset ${off}`);
    break;
  }

  const pdxassetProp = root.props.get('pdxasset')?.[0]?.value;
  const version =
    Array.isArray(pdxassetProp) && pdxassetProp.length >= 2
      ? `${pdxassetProp[0]}.${pdxassetProp[1]}`
      : '1.0';

  return { root, version, warnings };
}

function getNumbers(node: PdxNode, key: string): number[] | undefined {
  const prop = node.props.get(key)?.[0];
  if (!prop || prop.type === 's') return undefined;
  return prop.value as number[];
}

function getFirstString(node: PdxNode, key: string): string | undefined {
  const prop = node.props.get(key)?.[0];
  if (!prop || prop.type !== 's') return undefined;
  const arr = prop.value as string[];
  return arr[0];
}

export function parsePdxMeshBuffer(
  buffer: Buffer,
  filePath: string,
  source: 'mod' | 'vanilla'
): PdxMeshData {
  const { root, version, warnings } = parsePdxBinaryTree(buffer);
  const subMeshes: PdxSubMesh[] = [];
  const bones: string[] = [];
  const locators: PdxMeshLocator[] = [];

  for (const top of root.children) {
    if (top.name === 'object') {
      for (const shape of top.children) {
        const meshNodes = shape.children.filter((c) => c.name === 'mesh');
        for (let mIdx = 0; mIdx < meshNodes.length; mIdx++) {
          const meshNode = meshNodes[mIdx];
          const positions = getNumbers(meshNode, 'p') ?? [];
          const normals = getNumbers(meshNode, 'n') ?? [];
          const uvs = getNumbers(meshNode, 'u0') ?? [];
          const indices = getNumbers(meshNode, 'tri') ?? [];

          const matNode = meshNode.children.find((c) => c.name === 'material');
          const sub: PdxSubMesh = {
            name: meshNodes.length > 1 ? `${shape.name}_${mIdx}` : shape.name,
            shapeName: shape.name,
            materialIndex: mIdx,
            positions,
            normals,
            uvs,
            indices,
          };

          if (matNode) {
            sub.materialName = getFirstString(matNode, 'shader');
            sub.diffuseTexture = getFirstString(matNode, 'diff');
            sub.normalTexture = getFirstString(matNode, 'n');
            sub.specularTexture = getFirstString(matNode, 'spec');
          }

          subMeshes.push(sub);
        }

        const skeletonNode = shape.children.find((c) => c.name === 'skeleton');
        if (skeletonNode) {
          for (const bone of skeletonNode.children) {
            bones.push(bone.name);
          }
        }
      }
    } else if (top.name === 'locator') {
      for (const loc of top.children) {
        locators.push({
          name: loc.name,
          position: getNumbers(loc, 'p'),
          rotation: getNumbers(loc, 'q'),
          parent: getFirstString(loc, 'pa'),
        });
      }
    }
  }

  let vertexCount = 0;
  let triangleCount = 0;
  let diffusePath: string | undefined;

  for (const sm of subMeshes) {
    vertexCount += Math.floor(sm.positions.length / 3);
    triangleCount += Math.floor(sm.indices.length / 3);
    if (!diffusePath && sm.diffuseTexture) {
      diffusePath = sm.diffuseTexture;
    }
  }

  return {
    filePath,
    source,
    version,
    subMeshes,
    bones,
    locators,
    vertexCount,
    triangleCount,
    ...(diffusePath ? { diffusePath } : {}),
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

/**
 * Export parsed `PdxMeshData` to Wavefront `.obj` text (compatible with Blender).
 */
export function exportMeshToObjString(mesh: PdxMeshData): string {
  const lines: string[] = [
    `# Exported by CK3 Visual Mod Editor`,
    `# Source: ${mesh.filePath} (PDX mesh v${mesh.version})`,
    `# Vertices: ${mesh.vertexCount}, Triangles: ${mesh.triangleCount}`,
    '',
  ];

  let vOffset = 1;
  let vtOffset = 1;
  let vnOffset = 1;

  for (const sub of mesh.subMeshes) {
    const safeName = (sub.name || 'submesh').replace(/\s+/g, '_');
    lines.push(`o ${safeName}`);

    const vCount = Math.floor(sub.positions.length / 3);
    for (let i = 0; i < vCount; i++) {
      const x = sub.positions[i * 3];
      const y = sub.positions[i * 3 + 1];
      const z = sub.positions[i * 3 + 2];
      lines.push(`v ${x.toFixed(6)} ${y.toFixed(6)} ${z.toFixed(6)}`);
    }

    const vtCount = Math.floor(sub.uvs.length / 2);
    for (let i = 0; i < vtCount; i++) {
      const u = sub.uvs[i * 2];
      // Flip V for standard OBJ/Blender UV space
      const v = 1 - sub.uvs[i * 2 + 1];
      lines.push(`vt ${u.toFixed(6)} ${v.toFixed(6)}`);
    }

    const vnCount = Math.floor(sub.normals.length / 3);
    for (let i = 0; i < vnCount; i++) {
      const nx = sub.normals[i * 3];
      const ny = sub.normals[i * 3 + 1];
      const nz = sub.normals[i * 3 + 2];
      lines.push(`vn ${nx.toFixed(6)} ${ny.toFixed(6)} ${nz.toFixed(6)}`);
    }

    const hasVt = vtCount === vCount && vtCount > 0;
    const hasVn = vnCount === vCount && vnCount > 0;
    const triCount = Math.floor(sub.indices.length / 3);

    for (let t = 0; t < triCount; t++) {
      const i0 = sub.indices[t * 3];
      const i1 = sub.indices[t * 3 + 1];
      const i2 = sub.indices[t * 3 + 2];

      const fmt = (idx: number): string => {
        const vi = vOffset + idx;
        if (hasVt && hasVn) return `${vi}/${vtOffset + idx}/${vnOffset + idx}`;
        if (hasVt) return `${vi}/${vtOffset + idx}`;
        if (hasVn) return `${vi}//${vnOffset + idx}`;
        return `${vi}`;
      };
      lines.push(`f ${fmt(i0)} ${fmt(i1)} ${fmt(i2)}`);
    }

    lines.push('');
    vOffset += vCount;
    vtOffset += vtCount;
    vnOffset += vnCount;
  }

  return lines.join('\n');
}
