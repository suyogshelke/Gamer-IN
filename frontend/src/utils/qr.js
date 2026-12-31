/**
 * Minimal zero-dependency QR Code SVG generator (ISO/IEC 18004 Byte mode, EC Level L, Versions 1-10).
 * Keeps sensitive TOTP otpauth:// secrets strictly local in the browser without external QR APIs.
 */

const VERSIONS_L = [
  null,
  { ec: 7, g1: [1, 19], g2: [0, 0], align: [] },
  { ec: 10, g1: [1, 34], g2: [0, 0], align: [6, 18] },
  { ec: 15, g1: [1, 55], g2: [0, 0], align: [6, 22] },
  { ec: 20, g1: [1, 80], g2: [0, 0], align: [6, 26] },
  { ec: 26, g1: [1, 108], g2: [0, 0], align: [6, 30] },
  { ec: 18, g1: [2, 68], g2: [0, 0], align: [6, 34] },
  { ec: 20, g1: [2, 78], g2: [0, 0], align: [6, 22, 38] },
  { ec: 24, g1: [2, 97], g2: [0, 0], align: [6, 24, 42] },
  { ec: 30, g1: [2, 116], g2: [0, 0], align: [6, 26, 46] },
  { ec: 18, g1: [2, 68], g2: [2, 69], align: [6, 28, 50] },
];

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function polyMul(p, q) {
  const out = new Uint8Array(p.length + q.length - 1);
  for (let i = 0; i < p.length; i += 1) {
    for (let j = 0; j < q.length; j += 1) {
      out[i + j] ^= gfMul(p[i], q[j]);
    }
  }
  return out;
}

function rsGeneratorPoly(degree) {
  let g = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    g = polyMul(g, new Uint8Array([1, GF_EXP[i]]));
  }
  return g;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

function bchDigit(n) {
  let d = 0;
  while (n !== 0) {
    d += 1;
    n >>>= 1;
  }
  return d;
}

function formatBitsL(mask) {
  // Error correction L = 01 (bits: 01xxx)
  const data = (1 << 3) | mask;
  let d = data << 10;
  const g = 0x537;
  while (bchDigit(d) - bchDigit(g) >= 0) {
    d ^= g << (bchDigit(d) - bchDigit(g));
  }
  return ((data << 10) | d) ^ 0x5412;
}

function versionBits(v) {
  let d = v << 12;
  const g = 0x1f25;
  while (bchDigit(d) - bchDigit(g) >= 0) {
    d ^= g << (bchDigit(d) - bchDigit(g));
  }
  return (v << 12) | d;
}

const MASK_FNS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penaltyScore(grid) {
  const n = grid.length;
  let score = 0;

  // Rule 1: runs of 5+ same color in rows and cols
  for (let r = 0; r < n; r += 1) {
    let runRow = 1;
    let runCol = 1;
    for (let c = 1; c < n; c += 1) {
      if (grid[r][c] === grid[r][c - 1]) {
        runRow += 1;
        if (runRow === 5) score += 3;
        else if (runRow > 5) score += 1;
      } else runRow = 1;

      if (grid[c][r] === grid[c - 1][r]) {
        runCol += 1;
        if (runCol === 5) score += 3;
        else if (runCol > 5) score += 1;
      } else runCol = 1;
    }
  }

  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r += 1) {
    for (let c = 0; c < n - 1; c += 1) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like 1:1:3:1:1 patterns (1011101 + 4 lights either side)
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c <= n - 11; c += 1) {
      const sliceH = grid[r].slice(c, c + 11);
      const isA =
        sliceH[0] && !sliceH[1] && sliceH[2] && sliceH[3] && sliceH[4] && !sliceH[5] && sliceH[6] &&
        !sliceH[7] && !sliceH[8] && !sliceH[9] && !sliceH[10];
      const isB =
        !sliceH[0] && !sliceH[1] && !sliceH[2] && !sliceH[3] &&
        sliceH[4] && !sliceH[5] && sliceH[6] && sliceH[7] && sliceH[8] && !sliceH[9] && sliceH[10];
      if (isA || isB) score += 40;

      const isVA =
        grid[c][r] && !grid[c + 1][r] && grid[c + 2][r] && grid[c + 3][r] && grid[c + 4][r] &&
        !grid[c + 5][r] && grid[c + 6][r] && !grid[c + 7][r] && !grid[c + 8][r] && !grid[c + 9][r] && !grid[c + 10][r];
      const isVB =
        !grid[c][r] && !grid[c + 1][r] && !grid[c + 2][r] && !grid[c + 3][r] &&
        grid[c + 4][r] && !grid[c + 5][r] && grid[c + 6][r] && grid[c + 7][r] && grid[c + 8][r] &&
        !grid[c + 9][r] && grid[c + 10][r];
      if (isVA || isVB) score += 40;
    }
  }

  // Rule 4: dark ratio deviation from 50%
  let dark = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) if (grid[r][c]) dark += 1;
  }
  const pct = (dark * 100) / (n * n);
  const k = Math.min(Math.abs(Math.floor(pct / 5) * 5 - 50), Math.abs(Math.ceil(pct / 5) * 5 - 50)) / 5;
  score += Math.floor(k) * 10;
  return score;
}

function encodeDataCodewords(bytes, version, totalDataCW) {
  const countBits = version >= 10 ? 16 : 8;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalDataCW * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const out = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) val = (val << 1) | bits[i + b];
    out.push(val);
  }
  let toggle = 0;
  while (out.length < totalDataCW) {
    out.push(toggle % 2 === 0 ? 0xec : 0x11);
    toggle += 1;
  }
  return new Uint8Array(out);
}

/**
 * Generate a 2D boolean QR matrix (`true` = dark module).
 */
export function buildQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let version = 0;
  let totalDataCW = 0;
  for (let v = 1; v < VERSIONS_L.length; v += 1) {
    const spec = VERSIONS_L[v];
    const dataCW = spec.g1[0] * spec.g1[1] + spec.g2[0] * spec.g2[1];
    const headerBits = 4 + (v >= 10 ? 16 : 8);
    if (headerBits + bytes.length * 8 <= dataCW * 8) {
      version = v;
      totalDataCW = dataCW;
      break;
    }
  }
  if (!version) throw new Error('QR payload exceeds supported length');

  const spec = VERSIONS_L[version];
  const rawData = encodeDataCodewords(bytes, version, totalDataCW);

  // Split into RS blocks & interleave
  const blocks = [];
  let offset = 0;
  const addBlocks = (count, cwLen) => {
    for (let i = 0; i < count; i += 1) {
      const slice = rawData.slice(offset, offset + cwLen);
      offset += cwLen;
      blocks.push({ data: slice, ec: rsRemainder(slice, spec.ec) });
    }
  };
  addBlocks(spec.g1[0], spec.g1[1]);
  addBlocks(spec.g2[0], spec.g2[1]);

  const codewords = [];
  const maxDataLen = Math.max(spec.g1[1], spec.g2[1] || 0);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of blocks) {
      if (i < blk.data.length) codewords.push(blk.data[i]);
    }
  }
  for (let i = 0; i < spec.ec; i += 1) {
    for (const blk of blocks) codewords.push(blk.ec[i]);
  }

  const size = 17 + 4 * version;
  const base = Array.from({ length: size }, () => Array(size).fill(null));
  const reserved = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r, c, val) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    base[r][c] = Boolean(val);
    reserved[r][c] = true;
  };

  // Finder patterns + 1px separators
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        if (inBorder) {
          setFn(r, c, false);
        } else {
          const dark =
            dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          setFn(r, c, dark);
        }
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const pos = spec.align;
  for (const r of pos) {
    for (const c of pos) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) setFn(6, i, dark);
    if (!reserved[i][6]) setFn(i, 6, dark);
  }

  // Dark module
  setFn(4 * version + 9, 8, true);

  // Reserve format info strips
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = true;
      reserved[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    if (i < 7) reserved[size - 1 - i][8] = true;
  }

  // Version info (v >= 7)
  if (version >= 7) {
    const vb = versionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((vb >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits in zig-zag
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b -= 1) bitStream.push(Boolean((cw >>> b) & 1));
  }
  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (const c of [rightCol, rightCol - 1]) {
        if (!reserved[r][c]) {
          base[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx] : false;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // Evaluate masks 0..7 and select best
  let bestGrid = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m += 1) {
    const grid = base.map((row) => row.slice());
    const maskFn = MASK_FNS[m];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (!reserved[r][c] && maskFn(r, c)) {
          grid[r][c] = !grid[r][c];
        }
      }
    }
    const fmt = formatBitsL(m);
    for (let i = 0; i < 15; i += 1) {
      const bit = Boolean((fmt >>> i) & 1);
      // Horizontal + vertical around top-left finder
      if (i < 6) grid[i][8] = bit;
      else if (i < 8) grid[i + 1][8] = bit;
      else grid[size - 15 + i][8] = bit;

      if (i < 8) grid[8][size - 1 - i] = bit;
      else if (i < 9) grid[8][15 - i] = bit;
      else grid[8][15 - i - 1] = bit;
    }
    const s = penaltyScore(grid);
    if (s < bestScore) {
      bestScore = s;
      bestGrid = grid;
    }
  }

  return bestGrid;
}

/**
 * Convert matrix into SVG path string (with 4-module quiet zone).
 */
export function buildQrSvgPath(matrix) {
  const parts = [];
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix.length; c += 1) {
      if (matrix[r][c]) {
        parts.push(`M${c + 4},${r + 4}h1v1h-1z`);
      }
    }
  }
  return {
    viewBoxSize: matrix.length + 8,
    d: parts.join(''),
  };
}
