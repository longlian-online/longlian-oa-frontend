/**
 * 轻量纯客户端 ISO/IEC 18004 QR Code 生成器（Byte Mode，纠错等级 M，支持 Version 1-10）。
 * 仅用于本地渲染 TOTP otpauth:// 二维码，避免将密钥发送到外部服务。
 */

// Version 1..10, EC Level M: [totalCodewords, ecCodewordsPerBlock, group1Blocks, group1DataCodewords, group2Blocks, group2DataCodewords]
const VERSION_TABLE: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [26, 10, 1, 16, 0, 0], // v1 (21x21, max 14 bytes)
  [44, 16, 1, 28, 0, 0], // v2 (25x25, max 26 bytes)
  [70, 26, 1, 44, 0, 0], // v3 (29x29, max 42 bytes)
  [100, 18, 2, 32, 0, 0], // v4 (33x33, max 62 bytes)
  [134, 24, 2, 43, 0, 0], // v5 (37x37, max 84 bytes)
  [172, 16, 4, 27, 0, 0], // v6 (41x41, max 106 bytes)
  [196, 18, 4, 31, 0, 0], // v7 (45x45, max 122 bytes)
  [242, 22, 2, 38, 2, 39], // v8 (49x49, max 152 bytes)
  [292, 22, 3, 36, 2, 37], // v9 (53x53, max 180 bytes)
  [346, 26, 4, 43, 1, 44], // v10 (57x57, max 213 bytes)
];

const ALIGNMENT_CENTERS: ReadonlyArray<readonly number[]> = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// Version 7..10 version info bits (18 bits)
const VERSION_INFO_BITS: Record<number, number> = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

// Format info bits for EC Level M (00) + mask 0..7, pre-XORed with 0x5412
const FORMAT_INFO_M: readonly number[] = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (const byte of data) {
    const factor = byte ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      rem[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return rem;
}

function encodeDataCodewords(bytes: Uint8Array, version: number, capacity: number): Uint8Array {
  const bits: number[] = [];
  const pushBits = (val: number, len: number): void => {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  };
  // Mode indicator: Byte (0100)
  pushBits(0b0100, 4);
  // Character count indicator: 8 bits for v1..9, 16 bits for v10
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) {
    pushBits(b, 8);
  }
  const maxBits = capacity * 8;
  const terminator = Math.min(4, maxBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }
  const out = new Uint8Array(capacity);
  const byteCount = bits.length / 8;
  for (let i = 0; i < byteCount; i++) {
    let v = 0;
    for (let j = 0; j < 8; j++) {
      v = (v << 1) | bits[i * 8 + j];
    }
    out[i] = v;
  }
  let padIndex = 0;
  for (let i = byteCount; i < capacity; i++) {
    out[i] = padIndex % 2 === 0 ? 0xec : 0x11;
    padIndex++;
  }
  return out;
}

function interleaveBlocks(
  raw: Uint8Array,
  spec: readonly [number, number, number, number, number, number],
): Uint8Array {
  const [total, ecPerBlock, g1Count, g1Data, g2Count, g2Data] = spec;
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1Count; i++) {
    const block = raw.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, ecPerBlock));
  }
  for (let i = 0; i < g2Count; i++) {
    const block = raw.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(block);
    ecBlocks.push(rsRemainder(block, ecPerBlock));
  }
  const result = new Uint8Array(total);
  let pos = 0;
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let i = 0; i < maxDataLen; i++) {
    for (const block of dataBlocks) {
      if (i < block.length) result[pos++] = block[i];
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const block of ecBlocks) {
      result[pos++] = block[i];
    }
  }
  return result;
}

function maskCondition(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let version = -1;
  for (let v = 1; v <= VERSION_TABLE.length; v++) {
    const [, , g1c, g1d, g2c, g2d] = VERSION_TABLE[v - 1];
    const dataCap = g1c * g1d + g2c * g2d;
    const headerBytes = v <= 9 ? 2 : 3;
    if (bytes.length + headerBytes <= dataCap) {
      version = v;
      break;
    }
  }
  if (version === -1) {
    throw new Error("二维码内容超出支持长度");
  }

  const spec = VERSION_TABLE[version - 1];
  const dataCapacity = spec[2] * spec[3] + spec[4] * spec[5];
  const codewords = interleaveBlocks(encodeDataCodewords(bytes, version, dataCapacity), spec);
  const size = version * 4 + 17;

  const isFunction = Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  const base = Array.from({ length: size }, () => Array.from({ length: size }, () => false));

  const setFunction = (r: number, c: number, dark: boolean): void => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      base[r][c] = dark;
      isFunction[r][c] = true;
    }
  };

  // Finder patterns + separators
  const drawFinder = (top: number, left: number): void => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        setFunction(top + dr, left + dc, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version - 1];
  for (const r of centers) {
    for (const c of centers) {
      if (isFunction[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunction(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunction[6][i]) setFunction(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunction(i, 6, i % 2 === 0);
  }

  // Reserve format info + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunction[8][i]) setFunction(8, i, false);
    if (!isFunction[i][8]) setFunction(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    setFunction(8, i, false);
    setFunction(i, 8, false);
  }
  setFunction(size - 8, 8, true);

  // Version info (v7..10)
  const versionBits = VERSION_INFO_BITS[version];
  if (versionBits !== undefined) {
    for (let i = 0; i < 18; i++) {
      const bit = ((versionBits >> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(a, b, bit);
      setFunction(b, a, bit);
    }
  }

  // Place data bits
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunction[r][c]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          dark = ((codewords[bitIndex >> 3] >> (7 - (bitIndex & 7))) & 1) === 1;
          bitIndex++;
        }
        base[r][c] = dark;
      }
    }
  }

  // Apply mask 0 (clean & deterministic for TOTP URI) and write format info
  const mask = 0;
  const matrix = base.map((row, r) =>
    row.map((val, c) => (isFunction[r][c] ? val : maskCondition(mask, r, c) ? !val : val)),
  );
  const fmt = FORMAT_INFO_M[mask];
  for (let i = 0; i < 6; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    matrix[8][i] = bit;
    matrix[size - 1 - i][8] = bit;
  }
  matrix[8][7] = ((fmt >> 6) & 1) === 1;
  matrix[size - 7][8] = ((fmt >> 6) & 1) === 1;
  matrix[8][8] = ((fmt >> 7) & 1) === 1;
  matrix[8][size - 8] = ((fmt >> 7) & 1) === 1;
  matrix[7][8] = ((fmt >> 8) & 1) === 1;
  matrix[8][size - 7] = ((fmt >> 8) & 1) === 1;
  for (let i = 9; i < 15; i++) {
    const bit = ((fmt >> i) & 1) === 1;
    matrix[14 - i][8] = bit;
    matrix[8][size - 15 + i] = bit;
  }

  return matrix;
}
