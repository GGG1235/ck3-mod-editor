import { deflateSync } from 'zlib';
import { decodeImage } from 'dds-ktx-parser';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DecodedDdsImage {
  width: number;
  height: number;
  /** Tightly packed RGBA8 pixel buffer (width * height * 4 bytes). */
  rgba: Uint8Array;
  /** Detected pixel format (e.g. 'DXT1', 'DXT3', 'DXT5', 'BGRA32', 'RGBA32'). */
  format: string;
}

// ---------------------------------------------------------------------------
// DDS Header Constants
// ---------------------------------------------------------------------------

const DDS_MAGIC = 0x20534444; // 'DDS '
const DDPF_ALPHAPIXELS = 0x00000001;
const DDPF_FOURCC = 0x00000004;
const DDPF_RGB = 0x00000040;

// DXGI_FORMAT values for DX10 extended header
const DXGI_FORMAT_R8G8B8A8_UNORM = 28;
const DXGI_FORMAT_R8G8B8A8_UNORM_SRGB = 29;
const DXGI_FORMAT_BC1_UNORM = 71;
const DXGI_FORMAT_BC1_UNORM_SRGB = 72;
const DXGI_FORMAT_BC2_UNORM = 74;
const DXGI_FORMAT_BC2_UNORM_SRGB = 75;
const DXGI_FORMAT_BC3_UNORM = 77;
const DXGI_FORMAT_BC3_UNORM_SRGB = 78;
const DXGI_FORMAT_B8G8R8A8_UNORM = 87;
const DXGI_FORMAT_B8G8R8X8_UNORM = 88;
const DXGI_FORMAT_B8G8R8A8_UNORM_SRGB = 91;
const DXGI_FORMAT_B8G8R8X8_UNORM_SRGB = 93;
const DXGI_FORMAT_BC7_UNORM = 98;
const DXGI_FORMAT_BC7_UNORM_SRGB = 99;

// ---------------------------------------------------------------------------
// Color & Bitmask Helpers
// ---------------------------------------------------------------------------

function rgb565ToRgb888(color: number): [number, number, number] {
  const r5 = (color >> 11) & 0x1f;
  const g6 = (color >> 5) & 0x3f;
  const b5 = color & 0x1f;
  const r = (r5 << 3) | (r5 >> 2);
  const g = (g6 << 2) | (g6 >> 4);
  const b = (b5 << 3) | (b5 >> 2);
  return [r, g, b];
}

function maskShiftAndMax(mask: number): { shift: number; max: number } {
  const uMask = mask >>> 0;
  if (uMask === 0) return { shift: 0, max: 0 };
  let shift = 0;
  let temp = uMask;
  while ((temp & 1) === 0 && shift < 32) {
    temp >>>= 1;
    shift++;
  }
  return { shift, max: temp };
}

function extractChannel(pixel: number, mask: number, info: { shift: number; max: number }): number {
  if (info.max === 0) return 0;
  const raw = (pixel & mask) >>> info.shift;
  if (info.max === 255) return raw;
  return Math.round((raw * 255) / info.max);
}

// ---------------------------------------------------------------------------
// BC1 (DXT1) Block Decoder
// ---------------------------------------------------------------------------

function decodeDxt1(
  data: Buffer,
  dataOffset: number,
  width: number,
  height: number
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const blocksX = Math.max(1, Math.ceil(width / 4));
  const blocksY = Math.max(1, Math.ceil(height / 4));
  const colors = new Uint8Array(16); // 4 entries * RGBA

  let off = dataOffset;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 8 > data.length) {
        throw new Error('Unexpected end of DXT1 data');
      }
      const c0 = data.readUInt16LE(off);
      const c1 = data.readUInt16LE(off + 2);
      const lookup = data.readUInt32LE(off + 4);
      off += 8;

      const [r0, g0, b0] = rgb565ToRgb888(c0);
      const [r1, g1, b1] = rgb565ToRgb888(c1);

      colors[0] = r0;
      colors[1] = g0;
      colors[2] = b0;
      colors[3] = 255;

      colors[4] = r1;
      colors[5] = g1;
      colors[6] = b1;
      colors[7] = 255;

      if (c0 > c1) {
        colors[8] = Math.round((2 * r0 + r1) / 3);
        colors[9] = Math.round((2 * g0 + g1) / 3);
        colors[10] = Math.round((2 * b0 + b1) / 3);
        colors[11] = 255;

        colors[12] = Math.round((r0 + 2 * r1) / 3);
        colors[13] = Math.round((g0 + 2 * g1) / 3);
        colors[14] = Math.round((b0 + 2 * b1) / 3);
        colors[15] = 255;
      } else {
        colors[8] = (r0 + r1) >> 1;
        colors[9] = (g0 + g1) >> 1;
        colors[10] = (b0 + b1) >> 1;
        colors[11] = 255;

        colors[12] = 0;
        colors[13] = 0;
        colors[14] = 0;
        colors[15] = 0;
      }

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const idx = ((lookup >> ((py * 4 + px) * 2)) & 0x03) * 4;
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[idx];
          rgba[dst + 1] = colors[idx + 1];
          rgba[dst + 2] = colors[idx + 2];
          rgba[dst + 3] = colors[idx + 3];
        }
      }
    }
  }

  return rgba;
}

// ---------------------------------------------------------------------------
// BC2 (DXT3) Block Decoder
// ---------------------------------------------------------------------------

function decodeDxt3(
  data: Buffer,
  dataOffset: number,
  width: number,
  height: number
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const blocksX = Math.max(1, Math.ceil(width / 4));
  const blocksY = Math.max(1, Math.ceil(height / 4));
  const colors = new Uint8Array(12); // 4 entries * RGB

  let off = dataOffset;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 16 > data.length) {
        throw new Error('Unexpected end of DXT3 data');
      }
      // 8 bytes explicit 4-bit alpha (4 rows of uint16)
      const a0 = data.readUInt16LE(off);
      const a1 = data.readUInt16LE(off + 2);
      const a2 = data.readUInt16LE(off + 4);
      const a3 = data.readUInt16LE(off + 6);
      const alphaRows = [a0, a1, a2, a3];

      const c0 = data.readUInt16LE(off + 8);
      const c1 = data.readUInt16LE(off + 10);
      const lookup = data.readUInt32LE(off + 12);
      off += 16;

      const [r0, g0, b0] = rgb565ToRgb888(c0);
      const [r1, g1, b1] = rgb565ToRgb888(c1);

      colors[0] = r0;
      colors[1] = g0;
      colors[2] = b0;
      colors[3] = r1;
      colors[4] = g1;
      colors[5] = b1;
      colors[6] = Math.round((2 * r0 + r1) / 3);
      colors[7] = Math.round((2 * g0 + g1) / 3);
      colors[8] = Math.round((2 * b0 + b1) / 3);
      colors[9] = Math.round((r0 + 2 * r1) / 3);
      colors[10] = Math.round((g0 + 2 * g1) / 3);
      colors[11] = Math.round((b0 + 2 * b1) / 3);

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        const alphaRow = alphaRows[py];
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const idx = ((lookup >> ((py * 4 + px) * 2)) & 0x03) * 3;
          const a4 = (alphaRow >> (px * 4)) & 0x0f;
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[idx];
          rgba[dst + 1] = colors[idx + 1];
          rgba[dst + 2] = colors[idx + 2];
          rgba[dst + 3] = a4 * 17;
        }
      }
    }
  }

  return rgba;
}

// ---------------------------------------------------------------------------
// BC3 (DXT5) Block Decoder
// ---------------------------------------------------------------------------

function decodeDxt5(
  data: Buffer,
  dataOffset: number,
  width: number,
  height: number
): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  const blocksX = Math.max(1, Math.ceil(width / 4));
  const blocksY = Math.max(1, Math.ceil(height / 4));
  const colors = new Uint8Array(12); // 4 entries * RGB
  const alphas = new Uint8Array(8);

  let off = dataOffset;
  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      if (off + 16 > data.length) {
        throw new Error('Unexpected end of DXT5 data');
      }
      const alpha0 = data[off];
      const alpha1 = data[off + 1];
      alphas[0] = alpha0;
      alphas[1] = alpha1;
      if (alpha0 > alpha1) {
        alphas[2] = Math.round((6 * alpha0 + 1 * alpha1) / 7);
        alphas[3] = Math.round((5 * alpha0 + 2 * alpha1) / 7);
        alphas[4] = Math.round((4 * alpha0 + 3 * alpha1) / 7);
        alphas[5] = Math.round((3 * alpha0 + 4 * alpha1) / 7);
        alphas[6] = Math.round((2 * alpha0 + 5 * alpha1) / 7);
        alphas[7] = Math.round((1 * alpha0 + 6 * alpha1) / 7);
      } else {
        alphas[2] = Math.round((4 * alpha0 + 1 * alpha1) / 5);
        alphas[3] = Math.round((3 * alpha0 + 2 * alpha1) / 5);
        alphas[4] = Math.round((2 * alpha0 + 3 * alpha1) / 5);
        alphas[5] = Math.round((1 * alpha0 + 4 * alpha1) / 5);
        alphas[6] = 0;
        alphas[7] = 255;
      }

      // 48-bit alpha lookup (6 bytes little-endian)
      const alphaLo = data.readUInt32LE(off + 2);
      const alphaHi = data.readUInt16LE(off + 6);
      const alphaBits = BigInt(alphaLo) | (BigInt(alphaHi) << 32n);

      const c0 = data.readUInt16LE(off + 8);
      const c1 = data.readUInt16LE(off + 10);
      const lookup = data.readUInt32LE(off + 12);
      off += 16;

      const [r0, g0, b0] = rgb565ToRgb888(c0);
      const [r1, g1, b1] = rgb565ToRgb888(c1);

      colors[0] = r0;
      colors[1] = g0;
      colors[2] = b0;
      colors[3] = r1;
      colors[4] = g1;
      colors[5] = b1;
      colors[6] = Math.round((2 * r0 + r1) / 3);
      colors[7] = Math.round((2 * g0 + g1) / 3);
      colors[8] = Math.round((2 * b0 + b1) / 3);
      colors[9] = Math.round((r0 + 2 * r1) / 3);
      colors[10] = Math.round((g0 + 2 * g1) / 3);
      colors[11] = Math.round((b0 + 2 * b1) / 3);

      for (let py = 0; py < 4; py++) {
        const y = by * 4 + py;
        if (y >= height) continue;
        for (let px = 0; px < 4; px++) {
          const x = bx * 4 + px;
          if (x >= width) continue;
          const pixelIndex = py * 4 + px;
          const cIdx = ((lookup >> (pixelIndex * 2)) & 0x03) * 3;
          const aIdx = Number((alphaBits >> BigInt(pixelIndex * 3)) & 0x07n);
          const dst = (y * width + x) * 4;
          rgba[dst] = colors[cIdx];
          rgba[dst + 1] = colors[cIdx + 1];
          rgba[dst + 2] = colors[cIdx + 2];
          rgba[dst + 3] = alphas[aIdx];
        }
      }
    }
  }

  return rgba;
}

// ---------------------------------------------------------------------------
// Uncompressed 32-bit BGRA / RGBA Decoder
// ---------------------------------------------------------------------------

function decodeUncompressed32(
  data: Buffer,
  dataOffset: number,
  width: number,
  height: number,
  rMask: number,
  gMask: number,
  bMask: number,
  aMask: number
): Uint8Array {
  const pixelCount = width * height;
  if (dataOffset + pixelCount * 4 > data.length) {
    throw new Error('Unexpected end of uncompressed 32-bit DDS data');
  }

  const rgba = new Uint8Array(pixelCount * 4);
  const rInfo = maskShiftAndMax(rMask);
  const gInfo = maskShiftAndMax(gMask);
  const bInfo = maskShiftAndMax(bMask);
  const aInfo = maskShiftAndMax(aMask);

  // Fast paths for standard BGRA8 and RGBA8
  if (
    rMask === 0x00ff0000 &&
    gMask === 0x0000ff00 &&
    bMask === 0x000000ff &&
    aMask === 0xff000000
  ) {
    for (let i = 0; i < pixelCount; i++) {
      const s = dataOffset + i * 4;
      const d = i * 4;
      rgba[d] = data[s + 2];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s];
      rgba[d + 3] = data[s + 3];
    }
    return rgba;
  }

  if (
    rMask === 0x000000ff &&
    gMask === 0x0000ff00 &&
    bMask === 0x00ff0000 &&
    aMask === 0xff000000
  ) {
    rgba.set(data.subarray(dataOffset, dataOffset + pixelCount * 4));
    return rgba;
  }

  for (let i = 0; i < pixelCount; i++) {
    const pixel = data.readUInt32LE(dataOffset + i * 4);
    const d = i * 4;
    rgba[d] = extractChannel(pixel, rMask, rInfo);
    rgba[d + 1] = extractChannel(pixel, gMask, gInfo);
    rgba[d + 2] = extractChannel(pixel, bMask, bInfo);
    rgba[d + 3] = aMask !== 0 ? extractChannel(pixel, aMask, aInfo) : 255;
  }

  return rgba;
}

function decodeUncompressed24(
  data: Buffer,
  dataOffset: number,
  width: number,
  height: number,
  rMask: number,
  gMask: number,
  bMask: number
): Uint8Array {
  const pixelCount = width * height;
  if (dataOffset + pixelCount * 3 > data.length) {
    throw new Error('Unexpected end of uncompressed 24-bit DDS data');
  }
  const rgba = new Uint8Array(pixelCount * 4);
  const rIsFirst = rMask === 0x0000ff;
  for (let i = 0; i < pixelCount; i++) {
    const s = dataOffset + i * 3;
    const d = i * 4;
    if (rIsFirst) {
      rgba[d] = data[s];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s + 2];
    } else if (gMask === 0x00ff00 && bMask === 0x0000ff) {
      rgba[d] = data[s + 2];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s];
    } else {
      rgba[d] = data[s + 2];
      rgba[d + 1] = data[s + 1];
      rgba[d + 2] = data[s];
    }
    rgba[d + 3] = 255;
  }
  return rgba;
}

// ---------------------------------------------------------------------------
// Public DDS Decoder
// ---------------------------------------------------------------------------

export function decodeDds(buffer: Buffer): DecodedDdsImage {
  if (buffer.length < 128) {
    throw new Error(`Invalid DDS file: too small (${buffer.length} bytes)`);
  }

  const magic = buffer.readUInt32LE(0);
  if (magic !== DDS_MAGIC) {
    throw new Error('Invalid DDS file: missing "DDS " magic header');
  }

  const headerSize = buffer.readUInt32LE(4);
  if (headerSize !== 124) {
    throw new Error(`Invalid DDS header size: ${headerSize} (expected 124)`);
  }

  const height = buffer.readUInt32LE(12);
  const width = buffer.readUInt32LE(16);
  if (width === 0 || height === 0 || width > 16384 || height > 16384) {
    throw new Error(`Invalid DDS dimensions: ${width}x${height}`);
  }

  const pfFlags = buffer.readUInt32LE(80);
  const fourCC = buffer.toString('ascii', 84, 88);
  const rgbBitCount = buffer.readUInt32LE(88);
  const rMask = buffer.readUInt32LE(92) >>> 0;
  const gMask = buffer.readUInt32LE(96) >>> 0;
  const bMask = buffer.readUInt32LE(100) >>> 0;
  const aMask = buffer.readUInt32LE(104) >>> 0;

  let dataOffset = 128;

  // Handle DX10 extended header gracefully
  if ((pfFlags & DDPF_FOURCC) !== 0 && fourCC === 'DX10') {
    if (buffer.length < 148) {
      throw new Error('Invalid DDS DX10 header: file too small');
    }
    const dxgiFormat = buffer.readUInt32LE(128);
    dataOffset = 148;

    switch (dxgiFormat) {
      case DXGI_FORMAT_BC1_UNORM:
      case DXGI_FORMAT_BC1_UNORM_SRGB:
        return { width, height, rgba: decodeDxt1(buffer, dataOffset, width, height), format: 'DXT1' };
      case DXGI_FORMAT_BC2_UNORM:
      case DXGI_FORMAT_BC2_UNORM_SRGB:
        return { width, height, rgba: decodeDxt3(buffer, dataOffset, width, height), format: 'DXT3' };
      case DXGI_FORMAT_BC3_UNORM:
      case DXGI_FORMAT_BC3_UNORM_SRGB:
        return { width, height, rgba: decodeDxt5(buffer, dataOffset, width, height), format: 'DXT5' };
      case DXGI_FORMAT_BC7_UNORM:
      case DXGI_FORMAT_BC7_UNORM_SRGB: {
        // Decode only mip 0, like the other compressed formats. Each 4x4 block takes 16 bytes.
        const rowPitch = Math.ceil(width / 4) * 16;
        const length = rowPitch * Math.ceil(height / 4);
        if (buffer.length < dataOffset + length) throw new Error('Unexpected end of BC7 data');
        const rgba = decodeImage(buffer, 'BC7', {
          offset: dataOffset, length, rowPitch, shape: { width, height },
          level: 0, face: 0, arrayIndex: 0, depth: 1,
        });
        return { width, height, rgba, format: 'BC7' };
      }
      case DXGI_FORMAT_B8G8R8A8_UNORM:
      case DXGI_FORMAT_B8G8R8A8_UNORM_SRGB:
        return {
          width,
          height,
          rgba: decodeUncompressed32(
            buffer,
            dataOffset,
            width,
            height,
            0x00ff0000,
            0x0000ff00,
            0x000000ff,
            0xff000000
          ),
          format: 'BGRA32',
        };
      case DXGI_FORMAT_B8G8R8X8_UNORM:
      case DXGI_FORMAT_B8G8R8X8_UNORM_SRGB:
        return {
          width,
          height,
          rgba: decodeUncompressed32(
            buffer,
            dataOffset,
            width,
            height,
            0x00ff0000,
            0x0000ff00,
            0x000000ff,
            0
          ),
          format: 'BGRX32',
        };
      case DXGI_FORMAT_R8G8B8A8_UNORM:
      case DXGI_FORMAT_R8G8B8A8_UNORM_SRGB:
        return {
          width,
          height,
          rgba: decodeUncompressed32(
            buffer,
            dataOffset,
            width,
            height,
            0x000000ff,
            0x0000ff00,
            0x00ff0000,
            0xff000000
          ),
          format: 'RGBA32',
        };
      default:
        throw new Error(`Unsupported DDS DX10 DXGI_FORMAT: ${dxgiFormat}`);
    }
  }

  // Standard FourCC compressed formats
  if ((pfFlags & DDPF_FOURCC) !== 0) {
    if (fourCC === 'DXT1') {
      return { width, height, rgba: decodeDxt1(buffer, dataOffset, width, height), format: 'DXT1' };
    }
    if (fourCC === 'DXT3') {
      return { width, height, rgba: decodeDxt3(buffer, dataOffset, width, height), format: 'DXT3' };
    }
    if (fourCC === 'DXT5') {
      return { width, height, rgba: decodeDxt5(buffer, dataOffset, width, height), format: 'DXT5' };
    }
    throw new Error(`Unsupported DDS FourCC format: "${fourCC}"`);
  }

  // Uncompressed RGB / RGBA / BGRA
  if ((pfFlags & DDPF_RGB) !== 0 || rgbBitCount === 32) {
    if (rgbBitCount === 32) {
      const effectiveAlphaMask = (pfFlags & DDPF_ALPHAPIXELS) !== 0 ? aMask : 0;
      const isRgba = rMask === 0x000000ff && bMask === 0x00ff0000;
      const format = isRgba ? 'RGBA32' : 'BGRA32';
      return {
        width,
        height,
        rgba: decodeUncompressed32(
          buffer,
          dataOffset,
          width,
          height,
          rMask || 0x00ff0000,
          gMask || 0x0000ff00,
          bMask || 0x000000ff,
          effectiveAlphaMask
        ),
        format,
      };
    }
    if (rgbBitCount === 24) {
      return {
        width,
        height,
        rgba: decodeUncompressed24(buffer, dataOffset, width, height, rMask, gMask, bMask),
        format: 'BGR24',
      };
    }
  }

  throw new Error(
    `Unsupported DDS pixel format (flags=0x${pfFlags.toString(16)}, fourCC="${fourCC}", bpp=${rgbBitCount})`
  );
}

// ---------------------------------------------------------------------------
// Minimal Pure-TypeScript PNG Encoder (using zlib.deflateSync)
// ---------------------------------------------------------------------------

const CRC32_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const chunk = Buffer.allocUnsafe(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, 'ascii');
  data.copy(chunk, 8);
  const crcVal = crc32(chunk.subarray(4, 8 + data.length));
  chunk.writeUInt32BE(crcVal, 8 + data.length);
  return chunk;
}

export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const expected = width * height * 4;
  if (rgba.length < expected) {
    throw new Error(`RGBA buffer too small: ${rgba.length} < ${expected}`);
  }

  // PNG signature
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  // IHDR chunk
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type: RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  // Raw image scanlines with filter byte 0 (None)
  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const dstRow = y * (stride + 1);
    raw[dstRow] = 0;
    const srcStart = y * stride;
    raw.set(rgba.subarray(srcStart, srcStart + stride), dstRow + 1);
  }

  const compressed = deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function decodeDdsToPngBuffer(buffer: Buffer): {
  png: Buffer;
  width: number;
  height: number;
  format: string;
} {
  const image = decodeDds(buffer);
  const png = encodeRgbaToPng(image.width, image.height, image.rgba);
  return {
    png,
    width: image.width,
    height: image.height,
    format: image.format,
  };
}

export function decodeDdsToPngDataUrl(buffer: Buffer): string {
  const { png } = decodeDdsToPngBuffer(buffer);
  return `data:image/png;base64,${png.toString('base64')}`;
}

export function decodeDdsFileInfo(buffer: Buffer): {
  dataUrl: string;
  width: number;
  height: number;
  format: string;
} {
  const { png, width, height, format } = decodeDdsToPngBuffer(buffer);
  return {
    dataUrl: `data:image/png;base64,${png.toString('base64')}`,
    width,
    height,
    format,
  };
}
