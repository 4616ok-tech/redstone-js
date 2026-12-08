/**
 * 리소스 생성기 공통 도구: PNG 인코더, 간단한 래스터라이저, 시드 고정 난수, 스프라이트시트 묶기.
 * Node.js 기본 모듈만 사용합니다.
 */
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const PUBLIC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "public");
export const OUT = join(PUBLIC_DIR, "resources");

export const write = (relPath, data, base = OUT) => {
    const full = join(base, relPath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, data);
    console.log("  wrote", full.replace(PUBLIC_DIR, "public"));
};

// ---------------------------------------------------------------- PNG 인코더
const CRC_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
    }
    return t;
})();

const crc32 = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};

const pngChunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
};

const encodePNG = (w, h, rgba) => {
    const stride = w * 4;
    const raw = Buffer.alloc((stride + 1) * h);
    for (let y = 0; y < h; y++) {
        raw[y * (stride + 1)] = 0; // filter: none
        Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0);
    ihdr.writeUInt32BE(h, 4);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        pngChunk("IHDR", ihdr),
        pngChunk("IDAT", deflateSync(raw, { level: 9 })),
        pngChunk("IEND", Buffer.alloc(0)),
    ]);
};

// ---------------------------------------------------------------- 간단한 래스터라이저
export const hex = (s, a = 1) => {
    const n = parseInt(s.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};
export const shade = ([r, g, b, a], k) => [Math.min(255, r * k), Math.min(255, g * k), Math.min(255, b * k), a];

export class Canvas {
    constructor(w, h) {
        this.w = w;
        this.h = h;
        this.px = new Uint8ClampedArray(w * h * 4);
    }

    blend(x, y, [r, g, b, a]) {
        x = Math.floor(x);
        y = Math.floor(y);
        if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
        const p = this.px;
        const i = (y * this.w + x) * 4;
        const da = p[i + 3] / 255;
        const oa = a + da * (1 - a);
        p[i] = (r * a + p[i] * da * (1 - a)) / oa;
        p[i + 1] = (g * a + p[i + 1] * da * (1 - a)) / oa;
        p[i + 2] = (b * a + p[i + 2] * da * (1 - a)) / oa;
        p[i + 3] = oa * 255;
    }

    rect(x, y, w, h, c) {
        for (let j = Math.round(y); j < Math.round(y + h); j++)
            for (let i = Math.round(x); i < Math.round(x + w); i++) this.blend(i, j, c);
    }

    ellipse(cx, cy, rx, ry, c) {
        for (let j = Math.floor(cy - ry); j <= Math.ceil(cy + ry); j++)
            for (let i = Math.floor(cx - rx); i <= Math.ceil(cx + rx); i++) {
                const dx = (i + 0.5 - cx) / rx;
                const dy = (j + 0.5 - cy) / ry;
                if (dx * dx + dy * dy <= 1) this.blend(i, j, c);
            }
    }

    poly(pts, c) {
        const xs = pts.map(p => p[0]);
        const ys = pts.map(p => p[1]);
        for (let j = Math.floor(Math.min(...ys)); j <= Math.ceil(Math.max(...ys)); j++)
            for (let i = Math.floor(Math.min(...xs)); i <= Math.ceil(Math.max(...xs)); i++) {
                const x = i + 0.5, y = j + 0.5;
                let inside = false;
                for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
                    const [xa, ya] = pts[a], [xb, yb] = pts[b];
                    if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
                }
                if (inside) this.blend(i, j, c);
            }
    }

    // 1px 외곽선이 있는 도형
    oRect(x, y, w, h, fill, line) {
        this.rect(x - 1, y - 1, w + 2, h + 2, line);
        this.rect(x, y, w, h, fill);
    }

    oEllipse(cx, cy, rx, ry, fill, line) {
        this.ellipse(cx, cy, rx + 1, ry + 1, line);
        this.ellipse(cx, cy, rx, ry, fill);
    }

    oPoly(pts, fill, line) {
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) this.poly(pts.map(([x, y]) => [x + dx, y + dy]), line);
        this.poly(pts, fill);
    }

    blit(src, ox, oy) {
        for (let y = 0; y < src.h; y++)
            for (let x = 0; x < src.w; x++) {
                const si = (y * src.w + x) * 4;
                const di = ((oy + y) * this.w + ox + x) * 4;
                for (let k = 0; k < 4; k++) this.px[di + k] = src.px[si + k];
            }
    }

    png() {
        return encodePNG(this.w, this.h, this.px);
    }
}

// 시드 고정 난수 (매번 같은 결과)
export const makeRng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** 두께 w 인 선 */
export const line = (c, x0, y0, x1, y1, w, color) => {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2) + 1;
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        c.rect(x0 + (x1 - x0) * t - w / 2, y0 + (y1 - y0) * t - w / 2, w, w, color);
    }
};

// ---------------------------------------------------------------- 이펙트
// 여러 크기의 애니메이션을 한 장에 줄 단위로 모읍니다. (effects/effects.png + .json)
export const packSheet = (groups) => {
    const width = Math.max(...groups.map(g => g.w * g.frames.length));
    const height = groups.reduce((sum, g) => sum + g.h, 0);
    const sheet = new Canvas(width, height);
    const frames = {};
    const animations = {};
    let y = 0;
    for (const g of groups) {
        animations[g.name] = g.frames.map((draw, i) => {
            sheet.blit(draw(), i * g.w, y);
            const name = g.frames.length === 1 ? g.name : `${g.name}${i}`;
            frames[name] = {
                frame: { x: i * g.w, y, w: g.w, h: g.h },
                rotated: false,
                trimmed: false,
                spriteSourceSize: { x: 0, y: 0, w: g.w, h: g.h },
                sourceSize: { w: g.w, h: g.h },
            };
            return name;
        });
        y += g.h;
    }
    return { sheet, frames, animations };
};

/** TexturePacker JSON Hash 형식의 프레임 하나 */
export const frameEntry = (x, y, w, h) => ({
    frame: { x, y, w, h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h },
    sourceSize: { w, h },
});

/** 스프라이트시트 JSON */
export const sheetJson = (image, sheet, frames, animations) => ({
    frames,
    animations,
    meta: { image, format: "RGBA8888", size: { w: sheet.w, h: sheet.h }, scale: "1" },
});

/** JSON 파일 내용 (끝에 줄바꿈) */
export const toJson = (data, pretty = true) => (pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)) + "\n";
