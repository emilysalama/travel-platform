import { deflateSync } from 'zlib';

/**
 * Synthetic images for the evaluation seed (no image libraries needed).
 * PNG scenes are drawn pixel by pixel; the one JPEG is a small embedded file.
 */

const SAMPLE_JPEG_BASE64 =
  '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';

export function sampleJpeg(): Buffer {
  return Buffer.from(SAMPLE_JPEG_BASE64, 'base64');
}

/** A valid JPEG larger than 5 MB: the sample with COM segments inserted after SOI. */
export function bigJpeg(minBytes = 5.5 * 1024 * 1024): Buffer {
  const jpeg = sampleJpeg();
  const parts: Buffer[] = [jpeg.subarray(0, 2)];
  let size = jpeg.length;
  const chunk = 65533; // max COM payload (length field counts itself)
  while (size < minBytes) {
    const seg = Buffer.alloc(chunk + 4, 0x20);
    seg[0] = 0xff;
    seg[1] = 0xfe;
    seg.writeUInt16BE(chunk + 2, 2);
    parts.push(seg);
    size += seg.length;
  }
  parts.push(jpeg.subarray(2));
  return Buffer.concat(parts);
}

/** A tiny one-page PDF (used as the "doc.pdf" invalid-upload test file). */
export function samplePdf(): Buffer {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  const text = 'BT /F1 18 Tf 30 70 Td (Not an image) Tj ET';
  objects[3] = `<< /Length ${text.length} >>\nstream\n${text}\nendstream`;
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// ---------------------------------------------------------------- PNG encoder

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

export function encodePng(
  width: number,
  height: number,
  rgb: Uint8Array,
): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0;
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(
      raw,
      y * (width * 3 + 1) + 1,
    );
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- scenes

type Rgb = [number, number, number];
export type SceneKind =
  'pyramids' | 'nile' | 'temple' | 'city' | 'logo' | 'room';

export interface SceneOptions {
  kind: SceneKind;
  sky: [Rgb, Rgb];
  accent: Rgb;
  width?: number;
  height?: number;
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

/** Simple flat-illustration scenes in the app's "Nile photography" palette. */
export function scenePng(opts: SceneOptions): Buffer {
  const w = opts.width ?? 640;
  const h = opts.height ?? 400;
  const px = new Uint8Array(w * h * 3);
  const set = (x: number, y: number, c: Rgb) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  };
  const horizon = Math.round(h * 0.68);
  for (let y = 0; y < h; y++) {
    const c = mix(opts.sky[0], opts.sky[1], y / h);
    for (let x = 0; x < w; x++) set(x, y, c);
  }
  // sun / emblem
  const sx = Math.round(w * (opts.kind === 'logo' ? 0.5 : 0.72));
  const sy = Math.round(h * (opts.kind === 'logo' ? 0.5 : 0.3));
  const sr = Math.round(h * (opts.kind === 'logo' ? 0.3 : 0.1));
  for (let y = sy - sr; y <= sy + sr; y++)
    for (let x = sx - sr; x <= sx + sr; x++)
      if ((x - sx) ** 2 + (y - sy) ** 2 <= sr * sr)
        set(x, y, opts.kind === 'logo' ? opts.accent : [255, 226, 160]);
  if (opts.kind === 'logo') {
    // wing shape
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const t = (x - w * 0.12) / (w * 0.5);
        if (
          t > 0 &&
          t < 1 &&
          Math.abs(y - (h * 0.62 - t * h * 0.3)) < h * 0.05 * (1 - t) + 2
        )
          set(x, y, [255, 255, 255]);
      }
    return encodePng(w, h, px);
  }
  // ground or water
  for (let y = horizon; y < h; y++) {
    const t = (y - horizon) / (h - horizon);
    const c: Rgb =
      opts.kind === 'nile' || opts.kind === 'city'
        ? mix([34, 110, 140], [12, 60, 84], t)
        : opts.kind === 'room'
          ? mix([200, 180, 150], [150, 120, 95], t)
          : mix([226, 186, 120], [190, 140, 80], t);
    for (let x = 0; x < w; x++) set(x, y, c);
  }
  const tri = (
    cx: number,
    base: number,
    half: number,
    height: number,
    c: Rgb,
  ) => {
    for (let y = base - height; y <= base; y++) {
      const span = Math.round(((y - (base - height)) / height) * half);
      for (let x = cx - span; x <= cx + span; x++)
        set(x, y, x < cx ? c : mix(c, [0, 0, 0], 0.18));
    }
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, c: Rgb) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, c);
  };
  if (opts.kind === 'pyramids') {
    tri(
      Math.round(w * 0.3),
      horizon,
      Math.round(w * 0.2),
      Math.round(h * 0.33),
      opts.accent,
    );
    tri(
      Math.round(w * 0.55),
      horizon,
      Math.round(w * 0.13),
      Math.round(h * 0.22),
      mix(opts.accent, [255, 255, 255], 0.1),
    );
  } else if (opts.kind === 'nile') {
    // felucca
    const bx = Math.round(w * 0.35);
    rect(bx - 60, horizon + 20, bx + 60, horizon + 32, [70, 45, 30]);
    rect(bx - 2, horizon - 110, bx + 2, horizon + 20, [70, 45, 30]);
    for (let y = horizon - 105; y < horizon + 15; y++) {
      const span = Math.round(((y - (horizon - 105)) / 120) * 70);
      for (let x = bx + 4; x < bx + 4 + span; x++) set(x, y, [245, 240, 228]);
    }
    rect(0, horizon - 8, w, horizon, mix(opts.accent, [20, 80, 40], 0.5));
  } else if (opts.kind === 'temple') {
    for (let i = 0; i < 6; i++) {
      const x = Math.round(w * 0.12 + i * w * 0.1);
      rect(
        x,
        Math.round(h * 0.36),
        x + Math.round(w * 0.05),
        horizon,
        opts.accent,
      );
    }
    rect(
      Math.round(w * 0.09),
      Math.round(h * 0.3),
      Math.round(w * 0.7),
      Math.round(h * 0.36),
      mix(opts.accent, [0, 0, 0], 0.15),
    );
  } else if (opts.kind === 'city') {
    for (let i = 0; i < 9; i++) {
      const x = Math.round(i * w * 0.11);
      const top = Math.round(horizon - h * (0.12 + ((i * 37) % 23) / 100));
      rect(
        x,
        top,
        x + Math.round(w * 0.08),
        horizon,
        mix(opts.accent, [0, 0, 0], (i % 3) * 0.12),
      );
    }
  } else if (opts.kind === 'room') {
    rect(
      Math.round(w * 0.15),
      Math.round(h * 0.5),
      Math.round(w * 0.75),
      Math.round(h * 0.75),
      [245, 245, 240],
    );
    rect(
      Math.round(w * 0.15),
      Math.round(h * 0.42),
      Math.round(w * 0.75),
      Math.round(h * 0.5),
      opts.accent,
    );
    rect(
      Math.round(w * 0.6),
      Math.round(h * 0.12),
      Math.round(w * 0.9),
      Math.round(h * 0.38),
      mix(opts.sky[0], [255, 255, 255], 0.4),
    );
  }
  return encodePng(w, h, px);
}

export const PALETTES: Record<string, { sky: [Rgb, Rgb]; accent: Rgb }> = {
  dawn: {
    sky: [
      [250, 196, 140],
      [255, 236, 210],
    ],
    accent: [196, 140, 72],
  },
  noon: {
    sky: [
      [120, 190, 230],
      [220, 240, 250],
    ],
    accent: [210, 160, 90],
  },
  dusk: {
    sky: [
      [64, 60, 120],
      [240, 140, 100],
    ],
    accent: [120, 80, 60],
  },
  teal: {
    sky: [
      [13, 148, 136],
      [94, 234, 212],
    ],
    accent: [15, 118, 110],
  },
  sand: {
    sky: [
      [244, 222, 186],
      [255, 246, 232],
    ],
    accent: [180, 120, 70],
  },
};
