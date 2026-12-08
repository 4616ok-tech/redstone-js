#!/usr/bin/env node
/**
 * 보석 이야기 — 임시(placeholder) 리소스 생성기
 *
 * 실행:  node scripts/gen-placeholders.mjs
 *
 * public/resources/ 아래의 타일셋·맵·오브젝트·직업별 주인공·몬스터·이펙트·아이템 이미지와 public/favicon.png 를
 * 코드로 그려서 덮어씁니다. 외부 라이브러리 없이 Node.js 기본 모듈만 사용합니다.
 * 직접 만든 리소스로 교체한 파일이 있다면, 이 스크립트를 다시 실행하면 덮어써지니 주의하세요.
 * 자세한 교체 방법은 docs/RESOURCES.md 를 참고하세요.
 */
import { Canvas, OUT, PUBLIC_DIR, frameEntry, hex, line, makeRng, packSheet, shade, sheetJson, toJson, write } from "./gen/core.mjs";
import { drawGolem, drawMushroom, drawWolf } from "./gen/creatures.mjs";
import { MUSIC, checkMusic, makeSounds } from "./gen/sound.mjs";
import { makeItemSheet } from "./gen/items.mjs";
import { makeForestMap, makeTownMap } from "./gen/maps.mjs";
import { WORLD_OBJECTS, makePortalSheet } from "./gen/world.mjs";


// ---------------------------------------------------------------- 타일셋 (64x32 타일 8종)
const TILE_W = 64;
const TILE_H = 32;
const TILESET_COLUMNS = 4;

export const TILES = [
    { id: 0, name: "grass", base: "#5d9c3f", extra: "blades" },
    { id: 1, name: "grass-light", base: "#6cab47", extra: "blades" },
    { id: 2, name: "grass-flowers", base: "#5d9c3f", extra: "flowers" },
    { id: 3, name: "dirt", base: "#a27b4f", extra: "pebbles" },
    { id: 4, name: "water", base: "#3a78b5", extra: "waves", blocked: true },
    { id: 5, name: "sand", base: "#d8c48d", extra: "dots" },
    { id: 6, name: "stone", base: "#9a9a92", extra: "bricks" },
    { id: 7, name: "grass-dark", base: "#4a8535", extra: "blades" },
    { id: 8, name: "moss", base: "#3f6e3a", extra: "blades" },
    { id: 9, name: "moss-dark", base: "#335c31", extra: "moss" },
    { id: 10, name: "mud", base: "#6e5a44", extra: "pebbles" },
    { id: 11, name: "cobble", base: "#9a9184", extra: "cobble" },
    { id: 12, name: "crystal-floor", base: "#4b4566", extra: "crystals" },
];
const T = Object.fromEntries(TILES.map(t => [t.name, t.id]));

const drawTile = (c, ox, oy, def, rnd) => {
    const base = hex(def.base);
    for (let y = 0; y < TILE_H; y++)
        for (let x = 0; x < TILE_W; x++) c.blend(ox + x, oy + y, shade(base, 0.93 + rnd() * 0.14));

    const dot = (x, y, w, h, color) => c.rect(ox + x, oy + y, w, h, color);
    const rx = () => Math.floor(rnd() * TILE_W);
    const ry = () => Math.floor(rnd() * TILE_H);

    if (def.extra === "blades" || def.extra === "flowers") {
        for (let i = 0; i < 22; i++) dot(rx(), ry(), 1, 3, shade(base, rnd() < 0.5 ? 0.78 : 1.18));
    }
    if (def.extra === "flowers") {
        const colors = ["#ffffff", "#ffe066", "#ff8fab", "#b8c0ff"];
        for (let i = 0; i < 7; i++) dot(rx(), ry(), 2, 2, hex(colors[i % colors.length]));
    }
    if (def.extra === "pebbles") {
        for (let i = 0; i < 9; i++) dot(rx(), ry(), 2, 2, shade(base, rnd() < 0.5 ? 0.75 : 1.2));
    }
    if (def.extra === "waves") {
        for (let i = 0; i < 6; i++) dot(rx(), ry(), 7, 1, hex("#9fd3ff", 0.55));
    }
    if (def.extra === "dots") {
        for (let i = 0; i < 24; i++) dot(rx(), ry(), 1, 1, shade(base, 0.82));
    }
    if (def.extra === "bricks") {
        const line = shade(base, 0.72);
        dot(0, 15, TILE_W, 1, line);
        dot(0, 31, TILE_W, 1, line);
        for (const x of [0, 32]) dot(x, 0, 1, 15, line);
        for (const x of [16, 48]) dot(x, 16, 1, 15, line);
    }
    if (def.extra === "moss") {
        for (let i = 0; i < 16; i++) dot(rx(), ry(), 1, 3, shade(base, rnd() < 0.5 ? 0.8 : 1.2));
        for (let i = 0; i < 4; i++) c.ellipse(ox + rx(), oy + ry(), 3, 1.5, shade(base, 1.18));
    }
    if (def.extra === "cobble") {
        // 칸 경계에서 이어지도록 줄마다 돌 너비를 합이 64 가 되게 나눔
        for (const [y, widths] of [[0, [14, 18, 12, 20]], [16, [10, 16, 20, 18]]]) {
            let x = 0;
            for (const w of widths) {
                dot(x, y, w, 16, shade(base, 0.62));
                c.rect(ox + x + 1, oy + y + 1, w - 2, 14, shade(base, 0.9 + rnd() * 0.2));
                dot(x + 2, y + 2, w - 5, 2, shade(base, 1.18));
                x += w;
            }
        }
    }
    if (def.extra === "crystals") {
        for (let i = 0; i < 5; i++) dot(rx(), ry(), 2, 2, hex(rnd() < 0.5 ? "#b197fc" : "#e5dbff", 0.9));
        for (let i = 0; i < 3; i++) dot(rx(), ry(), 6, 1, shade(base, 0.75));
    }
};

/** 맵(.tmj)에 넣는 타일셋 정보 (모든 맵이 같은 타일셋을 씀) */
const tilesetJson = () => ({
    firstgid: 1,
    name: "meadow-tiles",
    image: "../tiles/meadow-tiles.png",
    imagewidth: TILESET_COLUMNS * TILE_W,
    imageheight: Math.ceil(TILES.length / TILESET_COLUMNS) * TILE_H,
    tilewidth: TILE_W,
    tileheight: TILE_H,
    tilecount: TILES.length,
    columns: TILESET_COLUMNS,
    margin: 0,
    spacing: 0,
    tiles: TILES.filter(t => t.blocked).map(t => ({ id: t.id, properties: [{ name: "blocked", type: "bool", value: true }] })),
});

const makeTileset = () => {
    const rows = Math.ceil(TILES.length / TILESET_COLUMNS);
    const c = new Canvas(TILESET_COLUMNS * TILE_W, rows * TILE_H);
    const rnd = makeRng(7);
    TILES.forEach(def => drawTile(c, (def.id % TILESET_COLUMNS) * TILE_W, Math.floor(def.id / TILESET_COLUMNS) * TILE_H, def, rnd));
    return c;
};

// ---------------------------------------------------------------- 오브젝트
const OUTLINE = hex("#1f2a1c");

const drawTree = () => {
    const c = new Canvas(96, 128);
    c.ellipse(48, 119, 30, 8, [0, 0, 0, 0.28]);
    c.oRect(42, 84, 12, 36, hex("#6b4226"), hex("#3b2414"));
    c.rect(44, 86, 3, 32, hex("#8a5a35"));
    const blobs = [[48, 58, 34], [26, 72, 22], [70, 72, 22], [48, 30, 24], [30, 44, 20], [66, 44, 20]];
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r + 1.5, r + 1.5, OUTLINE));
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r, r, hex("#3f8f3a")));
    blobs.forEach(([x, y, r]) => c.ellipse(x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.45, hex("#5fb04f", 0.85)));
    return c;
};

const drawPine = () => {
    const c = new Canvas(80, 128);
    c.ellipse(40, 120, 24, 7, [0, 0, 0, 0.28]);
    c.oRect(36, 98, 8, 22, hex("#6b4226"), hex("#3b2414"));
    const tiers = [
        [[40, 56], [76, 104], [4, 104]],
        [[40, 30], [70, 78], [10, 78]],
        [[40, 6], [64, 50], [16, 50]],
    ];
    tiers.forEach(pts => {
        c.oPoly(pts, hex("#2d6a4f"), OUTLINE);
        c.poly([pts[0], [pts[0][0] - 4, pts[1][1] - 6], [pts[2][0] + 8, pts[2][1] - 2]], hex("#40916c", 0.9));
    });
    return c;
};

const drawRock = () => {
    const c = new Canvas(56, 40);
    c.ellipse(28, 34, 22, 5, [0, 0, 0, 0.28]);
    c.oEllipse(28, 24, 20, 12, hex("#8d8f94"), hex("#3f4145"));
    c.ellipse(21, 19, 10, 6, hex("#b5b7bc", 0.9));
    c.rect(33, 22, 1, 5, hex("#55575c"));
    c.rect(34, 26, 3, 1, hex("#55575c"));
    return c;
};

const drawBush = () => {
    const c = new Canvas(56, 40);
    c.ellipse(28, 35, 22, 5, [0, 0, 0, 0.28]);
    const blobs = [[16, 26, 12], [40, 26, 12], [28, 18, 13]];
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r + 1, r + 1, OUTLINE));
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r, r, hex("#4c9a2a")));
    blobs.forEach(([x, y, r]) => c.ellipse(x - 3, y - 3, r * 0.5, r * 0.45, hex("#6cbf43", 0.85)));
    [[14, 24], [24, 14], [38, 22], [30, 28]].forEach(([x, y]) => c.rect(x, y, 2, 2, hex("#d6455d")));
    return c;
};

const GEM_PALETTES = {
    blue: ["#a8e6ff", "#4cc9f0", "#1d7fb3"],
    rose: ["#ffc2dd", "#f06ba8", "#a8326b"],
    green: ["#b9f5c8", "#47d18c", "#1f8a54"],
};

const drawShard = (c, top, right, bottom, left, [light, mid, dark]) => {
    const line = hex("#1c2833");
    c.oPoly([top, right, bottom, left], hex(mid), line);
    c.poly([top, right, bottom], hex(dark));
    c.poly([top, [(top[0] + left[0]) / 2 + 1, (top[1] + left[1]) / 2], [top[0], (top[1] + bottom[1]) / 2]], hex(light, 0.8));
};

const drawGem = (palette) => {
    const c = new Canvas(48, 72);
    c.ellipse(24, 64, 16, 4.5, [0, 0, 0, 0.3]);
    c.oEllipse(24, 61, 13, 5, hex("#8d8f94"), hex("#3f4145"));
    drawShard(c, [12, 28], [18, 42], [15, 60], [6, 44], palette);
    drawShard(c, [37, 32], [42, 47], [33, 60], [30, 45], palette);
    drawShard(c, [24, 6], [33, 30], [24, 60], [15, 30], palette);
    c.rect(19, 14, 3, 1, hex("#ffffff"));
    c.rect(20, 13, 1, 3, hex("#ffffff"));
    return c;
};

// ---------------------------------------------------------------- 주인공 (직업별)
// 직업마다 옷 색, 머리 장식, 등에 멘 물건이 다릅니다.
// 8방향 x (서기 1프레임 + 달리기 4프레임 + 공격 4프레임)
const HERO_W = 48;
const HERO_H = 64;
export const HERO_DIRECTIONS = ["down", "down-left", "left", "up-left", "up", "up-right", "right", "down-right"];
const S = Math.SQRT1_2;
const FACING = {
    "down": [0, 1], "down-left": [-S, S], "left": [-1, 0], "up-left": [-S, -S],
    "up": [0, -1], "up-right": [S, -S], "right": [1, 0], "down-right": [S, S],
};
const RUN_SWING = [1, 0, -1, 0];
const RUN_BOB = [0, 1, 0, 1];

export const OUTFITS = {
    squire: {
        tunic: "#3d5a9e", sleeve: "#9aa3ab", pants: "#2f3640", boot: "#5c6670", belt: "#6b4423",
        hair: "#7a4b2a", head: "knightHelm", plume: "#4dabf7", back: "cape", cape: "#24427a", weapon: "spear",
    },
    adventurer: {
        tunic: "#2f6db5", sleeve: "#24548c", pants: "#3d2b1f", boot: "#5a3a22", belt: "#6b4423",
        hair: "#5b3a29", head: "wizardHat", back: "pack", weapon: "dagger",
    },
    warrior: {
        tunic: "#a83232", sleeve: "#7e2424", pants: "#3a3a44", boot: "#4a4a52", belt: "#4a3a2a",
        hair: "#3b2a20", head: "helmet", back: "shield", weapon: "sword",
    },
    archer: {
        tunic: "#5d7f3a", sleeve: "#4a6a2c", pants: "#4a3a28", boot: "#6b4a2a", belt: "#6b4423",
        hair: "#3f6e3a", head: "hood", back: "quiver", weapon: "bow",
    },
    crafter: {
        tunic: "#d9d4c7", sleeve: "#bdb6a6", pants: "#4a3f35", boot: "#3e342b", belt: null,
        hair: "#2e2a24", head: "bandana", back: "pickaxe", apron: "#7a5230", weapon: "gem",
    },
    chimer: {
        tunic: "#1c7c8c", sleeve: "#15616d", pants: "#33364d", boot: "#4a3f35", belt: "#c99a2e",
        hair: "#3b4c7a", head: "circlet", gem: "#66d9e8", back: "bells", apron: "#c5f6fa", weapon: "bell",
    },
};

/** 보석 공명 모습: 옷 색이 바뀌고 몸 둘레가 빛남 */
export const RESONANCE_OUTFITS = {
    squire: { ...OUTFITS.squire, tunic: "#f1f3f5", sleeve: "#ced4da", cape: "#c99a2e", plume: "#ffe066", glow: "#ffe066" },
    adventurer: { ...OUTFITS.adventurer, tunic: "#2b9a66", sleeve: "#1f7a50", glow: "#8ce99a" },
    warrior: { ...OUTFITS.warrior, tunic: "#4a5560", sleeve: "#36404a", pants: "#2a2a30", glow: "#ff922b" },
    archer: { ...OUTFITS.archer, tunic: "#3b5bdb", sleeve: "#2f4ab0", hair: "#e9c46a", glow: "#ffd43b" },
    crafter: { ...OUTFITS.crafter, tunic: "#b197fc", sleeve: "#9775fa", apron: "#5f3dc4", glow: "#d0bfff" },
    chimer: { ...OUTFITS.chimer, tunic: "#e3fafc", sleeve: "#99e9f2", apron: "#1098ad", glow: "#66d9e8" },
};

/** 몸 둘레 2px 에 빛 테두리 */
const addGlow = (c, color) => {
    const [r, g, b] = hex(color);
    const src = Uint8ClampedArray.from(c.px);
    const solid = (x, y) => x >= 0 && y >= 0 && x < c.w && y < c.h && src[(y * c.w + x) * 4 + 3] > 160;
    for (let y = 0; y < c.h; y++)
        for (let x = 0; x < c.w; x++) {
            if (solid(x, y)) continue;
            let near = 0;
            for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++) {
                    if (!solid(x + dx, y + dy)) continue;
                    near = Math.max(near, Math.max(Math.abs(dx), Math.abs(dy)) === 1 ? 2 : 1);
                }
            if (near) c.blend(x, y, [r, g, b, near === 2 ? 0.75 : 0.3]);
        }
    return c;
};

const WOOD = hex("#8b5a2b");
const STEEL = hex("#a8b0b8");
const STEEL_DARK = hex("#6c757d");
const GOLD = hex("#e9c46a");

/** 등에 멘 물건. narrow: 옆에서 볼 때(폭이 좁게 보임) */
const drawBackItem = (c, kind, x, y, OUT, narrow, cape = "#24427a") => {
    if (kind === "pack") {
        const w = narrow ? 10 : 14;
        c.oRect(x - w / 2, y - 6, w, 12, WOOD, OUT);
        c.rect(x - w / 2, y - 6, w, 3, shade(WOOD, 1.2));
    }
    else if (kind === "shield") {
        c.oEllipse(x, y, narrow ? 5 : 7, 8, WOOD, OUT);
        c.ellipse(x, y, narrow ? 3.5 : 5, 6, STEEL);
        c.ellipse(x, y, 1.6, 1.6, GOLD);
    }
    else if (kind === "quiver") {
        c.oRect(x - 3, y - 12, 6, 18, hex("#7a4a26"), OUT);
        c.rect(x - 3, y - 16, 2, 4, hex("#ffffff"));
        c.rect(x - 1, y - 17, 2, 5, hex("#d94848"));
        c.rect(x + 1, y - 16, 2, 4, hex("#ffffff"));
    }
    else if (kind === "cape") {
        const CAPE = hex(cape);
        const w = narrow ? 7 : 12;
        c.oPoly([[x - w + 2, y - 8], [x + w - 2, y - 8], [x + w + 1, y + 13], [x - w - 1, y + 13]], CAPE, OUT);
        c.rect(x - w + 2, y - 8, (w - 2) * 2, 2, shade(CAPE, 1.25));
        for (const k of [-0.4, 0.3]) line(c, x + k * w, y - 5, x + k * w * 1.2, y + 12, 1, shade(CAPE, 0.75));
    }
    else if (kind === "pickaxe") {
        c.oRect(x - 1, y - 12, 3, 22, WOOD, OUT);
        c.oPoly([[x - 9, y - 13], [x, y - 16], [x + 9, y - 13], [x + 6, y - 10], [x, y - 12], [x - 6, y - 10]], STEEL_DARK, OUT);
    }
    else if (kind === "bells") {
        // 나무 가로대에 매단 작은 금빛 종 (아래가 넓은 사다리꼴 + 어두운 추)
        // 뒷모습에서는 머리에 가리지 않도록 조금 아래에
        const w = narrow ? 9 : 14, n = narrow ? 2 : 3, top = narrow ? y - 10 : y - 5;
        c.oRect(x - w / 2, top, w, 2, WOOD, OUT);
        for (let i = 0; i < n; i++) {
            const bx = x - w / 2 + (i + 0.5) * w / n, by = top + 3;
            c.oPoly([[bx - 1, by], [bx + 1, by], [bx + 2.5, by + 5], [bx - 2.5, by + 5]], GOLD, OUT);
            c.rect(bx - 0.5, by + 5, 1, 1, hex("#5c4a1e"));
        }
    }
};


// 공격 동작 4장: 뒤로 젖힘 → 내지름(발사 프레임) → 뻗은 채 → 돌아옴
const ATTACK_POSES = [
    { reach: -4, lift: 4, bob: 1, holds: true, draw: 1 },
    { reach: 13, lift: 0, bob: 0, holds: true, draw: 0 },
    { reach: 11, lift: -1, bob: 0, holds: false, draw: 0 },
    { reach: 5, lift: 1, bob: 1, holds: false, draw: 0 },
];
export const ATTACK_TRIGGER_FRAME = 1;

/** 공격하는 팔과 무기 (fx, fy: 바라보는 방향) */
const drawAttackArm = (c, outfit, fx, fy, pose, bob, OUT, SLEEVE, SKIN) => {
    const dl = Math.hypot(fx, fy * 0.6) || 1;
    const dx = fx / dl, dy = (fy * 0.6) / dl;      // 화면에서의 공격 방향
    const px = -dy, py = dx;                        // 수직 방향
    const sx = 24 + fx * 5, sy = 36 - bob;
    const weapon = outfit.weapon;
    // 손종: 종과 작은 소리 호(손에서 약 17px)가 그림 밖으로 나가지 않도록 팔을 덜 뻗음
    let reach = pose.reach;
    if (weapon === "bell") {
        const room = (s, d, max) => (d > 0.01 ? (max - s) / d : d < -0.01 ? (1 - s) / d : Infinity) - 17;
        reach = Math.min(reach, room(sx, dx, HERO_W - 2), room(sy + 2, dy, HERO_H - 2));
    }
    const hx = sx + dx * reach, hy = sy + dy * reach - pose.lift + 2;
    line(c, sx, sy, hx, hy, 6, OUT);
    line(c, sx, sy, hx, hy, 4, SLEEVE);
    if (weapon === "sword") {
        const tx = hx + dx * 16, ty = hy + dy * 16 - 2;
        line(c, hx, hy - 1, tx, ty, 4, OUT);
        line(c, hx, hy - 1, tx, ty, 2, STEEL);
        line(c, hx + px * 4, hy + py * 4, hx - px * 4, hy - py * 4, 2, GOLD);
    } else if (weapon === "spear") {
        const bx = hx - dx * 9, by = hy - dy * 9 + 1;
        const tx = hx + dx * 20, ty = hy + dy * 20 - 2;
        line(c, bx, by, tx, ty, 4, OUT);
        line(c, bx, by, tx, ty, 2, WOOD);
        const kx = tx + dx * 7, ky = ty + dy * 7;
        c.oPoly([[tx + px * 3, ty + py * 3], [kx, ky], [tx - px * 3, ty - py * 3]], STEEL, OUT);
        line(c, tx + px * 2, ty + py * 2, tx - px * 2, ty - py * 2, 1.5, hex(outfit.plume || "#e9c46a"));
    } else if (weapon === "dagger" && pose.holds) {
        const tx = hx + dx * 9, ty = hy + dy * 9 - 1;
        line(c, hx, hy, tx, ty, 3.5, OUT);
        line(c, hx, hy, tx, ty, 1.6, STEEL);
    } else if (weapon === "bow") {
        const bx = hx + dx * 2, by = hy + dy * 2;
        const pts = [];
        for (let i = -4; i <= 4; i++) {
            const t = i / 4;
            pts.push([bx + px * t * 11 + dx * (1 - t * t) * 4, by + py * t * 11 + dy * (1 - t * t) * 4]);
        }
        for (let i = 0; i < pts.length - 1; i++) line(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 3.5, OUT);
        for (let i = 0; i < pts.length - 1; i++) line(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1.8, WOOD);
        const [ax, ay] = pts[0], [bx2, by2] = pts[pts.length - 1];
        const pull = pose.draw ? 7 : 0;
        const mx = bx - dx * pull, my = by - dy * pull;
        line(c, ax, ay, mx, my, 1, hex("#f1f1f1"));
        line(c, bx2, by2, mx, my, 1, hex("#f1f1f1"));
    } else if (weapon === "gem" && pose.holds) {
        const gx = hx + dx * 3, gy = hy + dy * 3 - 1;
        c.oPoly([[gx, gy - 4], [gx + 3, gy], [gx, gy + 4], [gx - 3, gy]], hex("#4cc9f0"), OUT);
        c.blend(gx - 1, gy - 2, hex("#ffffff"));
    } else if (weapon === "bell") {
        // 짧은 나무 손잡이 끝에 금빛 손종 (입구가 진행 방향, 폭 3px → 7px)
        const kx = hx + dx * 5, ky = hy + dy * 5 - 1;
        line(c, hx, hy, kx, ky, 3.5, OUT);
        line(c, hx, hy, kx, ky, 2, WOOD);
        const ex = kx + dx * 7, ey = ky + dy * 7;
        c.oPoly([[kx + px * 1.5, ky + py * 1.5], [ex + px * 3.5, ey + py * 3.5], [ex - px * 3.5, ey - py * 3.5], [kx - px * 1.5, ky - py * 1.5]], GOLD, OUT);
        c.rect(ex - dx - 0.5, ey - dy - 0.5, 1, 1, hex("#5c4a1e"));
        // 내지르는 장: 종 입구 앞으로 퍼지는 소리 호 2개 (바로 위를 볼 때는 종이 머리에 가려 호만 뜨므로 그리지 않음)
        if (pose.reach >= 11 && fy > -0.9) {
            const a0 = Math.atan2(dy, dx);
            for (const rad of [4, 7]) {
                for (let a = -50; a <= 50; a += 5) {
                    const r1 = a0 + a * Math.PI / 180;
                    c.blend(ex + Math.cos(r1) * rad, ey + Math.sin(r1) * rad, hex("#c5f6fa"));
                }
            }
        }
    }
    c.oEllipse(hx, hy, 2.5, 2.5, SKIN, OUT);
};

const drawHero = (outfit, dir, swing, bob, attack = null) => {
    const c = new Canvas(HERO_W, HERO_H);
    const [fx, fy] = FACING[dir];
    const OUT = hex("#2a1f1a");
    const SKIN = hex("#f2c79b");
    const HAIR = hex(outfit.hair);
    const TUNIC = hex(outfit.tunic), SLEEVE = hex(outfit.sleeve);
    const PANTS = hex(outfit.pants), BOOT = hex(outfit.boot);
    const side = Math.abs(fx) > 0.9;
    const away = fy < -0.3;               // 등을 보임
    const sideways = !away && fy < 0.3;   // 옆모습
    const toward = fy >= 0.3;             // 얼굴을 보임

    c.ellipse(24, 57, 13, 4.5, [0, 0, 0, 0.33]);

    // 등에 멘 물건 (몸 뒤쪽)
    if (sideways) drawBackItem(c, outfit.back, 24 - fx * 10, 39 - bob, OUT, true, outfit.cape);
    else if (toward && outfit.back === "cape") {
        const CAPE = hex(outfit.cape);
        c.oPoly([[12, 31 - bob], [36, 31 - bob], [38, 52 - bob], [10, 52 - bob]], CAPE, OUT);
    }
    else if (toward && (outfit.back === "quiver" || outfit.back === "pickaxe")) {
        drawBackItem(c, outfit.back, 24 + (fx > 0.1 ? -12 : 12), 37 - bob, OUT, false);
    }

    // 다리
    if (side) {
        for (const k of [1, -1]) {
            const x = 21 + k * swing * 3 * fx;
            c.oRect(x, 46, 6, 9, PANTS, OUT);
            c.rect(x, 52, 6, 3, BOOT);
        }
    } else {
        const legs = [[17, swing > 0 ? 2 : 0], [25, swing < 0 ? 2 : 0]];
        for (const [x, lift] of legs) {
            c.oRect(x, 46, 6, 9 - lift, PANTS, OUT);
            c.rect(x, 52 - lift, 6, 3, BOOT);
        }
    }

    // 몸통
    c.oEllipse(24, 39 - bob, 11, 10, TUNIC, OUT);
    if (outfit.apron && !away) {
        const ax = 24 + fx * 5, w = side ? 8 : 14;
        c.poly([[ax - w / 2, 36 - bob], [ax + w / 2, 36 - bob], [ax + w / 2 + 1, 48 - bob], [ax - w / 2 - 1, 48 - bob]], hex(outfit.apron));
        c.rect(ax - w / 2, 36 - bob, w, 1, shade(hex(outfit.apron), 0.75));
    }
    if (outfit.belt) {
        c.rect(14, 42 - bob, 20, 3, hex(outfit.belt));
        if (!away) c.rect(23 + fx * 7, 42 - bob, 3, 3, GOLD);
    }

    // 팔 (공격할 때는 무기를 든 팔을 따로 그림)
    const attackArm = () => attack && drawAttackArm(c, outfit, fx, fy, attack, bob, OUT, SLEEVE, SKIN);
    if (away) attackArm();
    if (side) {
        if (!attack) {
            const ax = 24 + fx * 2 + swing * 3 * fx;
            c.oEllipse(ax, 40 - bob, 3.5, 5, SLEEVE, OUT);
            c.ellipse(ax, 44 - bob, 2.5, 2.5, SKIN);
        }
    } else {
        const attackSide = fx >= 0 ? 36 : 12;
        for (const [ax, k] of [[12, 1], [36, -1]]) {
            if (attack && ax === attackSide) continue;
            const ay = 39 - bob + k * swing * 1.5;
            c.oEllipse(ax, ay, 3.5, 5, SLEEVE, OUT);
            c.ellipse(ax, ay + 4, 2.5, 2.5, SKIN);
        }
    }
    if (!away) attackArm();

    // 등을 보일 때는 등에 멘 물건이 화면 쪽에 보임
    if (away) drawBackItem(c, outfit.back, 24 - fx * 3, 38 - bob, OUT, false, outfit.cape);

    // 머리: 구 표면의 법선으로 얼굴/머리카락 영역을 정함
    const hx = 24, hy = 21 - bob, r = 11;
    if (outfit.head === "hood") c.oEllipse(hx, hy + 1, r + 2, r + 2, HAIR, OUT);
    c.ellipse(hx, hy, r + 1, r + 1, OUT);
    for (let y = Math.floor(hy - r); y <= Math.ceil(hy + r); y++)
        for (let x = Math.floor(hx - r); x <= Math.ceil(hx + r); x++) {
            const u = (x + 0.5 - hx) / r, v = (y + 0.5 - hy) / r;
            if (u * u + v * v > 1) continue;
            const w = Math.sqrt(1 - u * u - v * v);
            const face = u * fx + w * fy > 0.25 && v > -0.3;
            c.blend(x, y, face ? SKIN : HAIR);
        }

    // 눈 위치 (보이는 눈만)
    const eyes = [];
    for (const s of [-0.38, 0.38]) {
        let ex = fx * 0.92 + fy * s, ey = -0.1, ez = fy * 0.92 - fx * s;
        const len = Math.hypot(ex, ey, ez);
        ex /= len; ey /= len; ez /= len;
        if (ez > 0.15) eyes.push([Math.round(hx + ex * r * 0.9), Math.round(hy - ey * r * 0.9)]);
    }

    // 머리 장식
    if (outfit.head === "helmet") {
        for (const [rad, color] of [[r + 2.5, OUT], [r + 1.5, STEEL]])
            for (let y = Math.floor(hy - rad); y < hy + 1; y++)
                for (let x = Math.floor(hx - rad); x <= Math.ceil(hx + rad); x++) {
                    const dx = x + 0.5 - hx, dy = y + 0.5 - hy;
                    if (dx * dx + dy * dy > rad * rad) continue;
                    c.blend(x, y, color === STEEL && dx < -2 && dy < -5 ? shade(STEEL, 1.15) : color);
                }
        c.rect(hx - r - 1, hy - 1, 2 * r + 3, 2, STEEL_DARK);
        c.oPoly([[hx - 2, hy - r - 1], [hx + 2, hy - r - 1], [hx - fx * 9, hy - r - 9 - fy * 2]], hex("#d94848"), OUT);
    }
    else if (outfit.head === "hood") {
        c.oPoly([[hx - 4, hy - r + 1], [hx + 4, hy - r + 1], [hx - fx * 6, hy - r - 6]], HAIR, OUT);
    }
    else if (outfit.head === "bandana") {
        const BAND = hex("#e07a2f");
        for (let y = Math.floor(hy - r); y <= hy; y++)
            for (let x = Math.floor(hx - r); x <= Math.ceil(hx + r); x++) {
                const u = (x + 0.5 - hx) / r, v = (y + 0.5 - hy) / r;
                if (u * u + v * v <= 1 && v > -0.66 && v < -0.4) c.blend(x, y, BAND);
            }
        if (!toward) c.oRect(hx - fx * 10 - 1, hy - 6, 3, 5, BAND, OUT);
    }
    else if (outfit.head === "circlet") {
        // 금빛 머리띠: 반두건과 같은 방식으로 폭만 2px
        for (let y = Math.floor(hy - r); y <= hy; y++)
            for (let x = Math.floor(hx - r); x <= Math.ceil(hx + r); x++) {
                const u = (x + 0.5 - hx) / r, v = (y + 0.5 - hy) / r;
                if (u * u + v * v <= 1 && v > -0.62 && v < -0.44) c.blend(x, y, GOLD);
            }
    }

    if (outfit.head === "knightHelm") {
        const HELM = hex("#b8c0c8");
        for (const [rad, color] of [[r + 2, OUT], [r + 1, HELM]])
            for (let y = Math.floor(hy - rad); y <= Math.ceil(hy + rad); y++)
                for (let x = Math.floor(hx - rad); x <= Math.ceil(hx + rad); x++) {
                    const dx = x + 0.5 - hx, dy = y + 0.5 - hy;
                    if (dx * dx + dy * dy > rad * rad) continue;
                    c.blend(x, y, color === HELM && dx < -3 && dy < -4 ? shade(HELM, 1.15) : color === HELM && dy > 5 ? shade(HELM, 0.85) : color);
                }
        // 눈 구멍 (얼굴 쪽만)
        if (!away) {
            const vx = hx + fx * 4, w = side ? 6 : 14;
            c.rect(vx - w / 2, hy - 2, w, 3, hex("#1c1f24"));
            line(c, vx, hy + 2, vx, hy + 8, 1.5, shade(HELM, 0.7));
        }
        c.oPoly([[hx - 2, hy - r - 1], [hx + 2, hy - r - 1], [hx - fx * 10, hy - r - 10 - fy * 2], [hx - fx * 12, hy - r - 5]], hex(outfit.plume || "#4dabf7"), OUT);
    }
    else for (const [ex, ey] of eyes) c.rect(ex - 1, ey, 2, 3, hex("#2b1d16"));
    if (outfit.beard && !away) c.oEllipse(hx + fx * 5, hy + 7, side ? 4 : 6, 4, hex(outfit.beard), OUT);

    if (outfit.head === "bandana") {
        for (const [ex, ey] of eyes) c.oEllipse(ex, ey - 6, 2.2, 2.2, hex("#7fdbff"), OUT);
    }
    else if (outfit.head === "circlet" && !away) {
        // 이마의 보석
        const gx = hx + fx * 6, gy = hy - 7;
        c.oPoly([[gx, gy - 2.5], [gx + 2, gy], [gx, gy + 2.5], [gx - 2, gy]], hex(outfit.gem), OUT);
        c.blend(gx - 1, gy - 1, hex("#ffffff"));
    }
    else if (outfit.head === "wizardHat") {
        const HAT = hex("#6a3d9a"), HAT_DARK = hex("#4e2c73"), GEM = hex("#4cc9f0");
        c.oPoly([[hx - 9, hy - 7], [hx + 9, hy - 7], [hx - fx * 7, hy - 25 - fy * 2]], HAT, OUT);
        c.oEllipse(hx, hy - 7, 13, 3.5, HAT_DARK, OUT);
        if (fy > -0.4) {
            const gx = hx + fx * 4, gy = hy - 13 + fy;
            c.oPoly([[gx, gy - 3], [gx + 3, gy], [gx, gy + 3], [gx - 3, gy]], GEM, OUT);
            c.blend(gx - 1, gy - 1, hex("#ffffff"));
        }
    }
    return c;
};

const makeHeroSheet = (key, outfit = OUTFITS[key]) => {
    const draw = (...args) => {
        const c = drawHero(outfit, ...args);
        return outfit.glow ? addGlow(c, outfit.glow) : c;
    };
    const cols = 1 + RUN_SWING.length + ATTACK_POSES.length;
    const sheet = new Canvas(cols * HERO_W, HERO_DIRECTIONS.length * HERO_H);
    const frames = {};
    const animations = {};
    const addFrame = (name, col, row) => {
        frames[name] = {
            frame: { x: col * HERO_W, y: row * HERO_H, w: HERO_W, h: HERO_H },
            rotated: false,
            trimmed: false,
            spriteSourceSize: { x: 0, y: 0, w: HERO_W, h: HERO_H },
            sourceSize: { w: HERO_W, h: HERO_H },
        };
        return name;
    };

    HERO_DIRECTIONS.forEach((dir, row) => {
        sheet.blit(draw(dir, 0, 0), 0, row * HERO_H);
        animations[`stand_${dir}`] = [addFrame(`${key}_${dir}_stand`, 0, row)];
        animations[`run_${dir}`] = RUN_SWING.map((swing, i) => {
            sheet.blit(draw(dir, swing, RUN_BOB[i]), (i + 1) * HERO_W, row * HERO_H);
            return addFrame(`${key}_${dir}_run${i}`, i + 1, row);
        });
        animations[`attack_${dir}`] = ATTACK_POSES.map((pose, i) => {
            const col = 1 + RUN_SWING.length + i;
            sheet.blit(draw(dir, 0, pose.bob, pose), col * HERO_W, row * HERO_H);
            return addFrame(`${key}_${dir}_attack${i}`, col, row);
        });
    });

    const json = {
        frames,
        animations,
        meta: { image: `${key}.png`, format: "RGBA8888", size: { w: sheet.w, h: sheet.h }, scale: "1" },
    };
    return { sheet, json };
};

// ---------------------------------------------------------------- NPC (마을 사람)
// 주인공과 같은 그림 방식, 8방향 서 있는 모습만 (말을 걸면 주인공 쪽을 봄)
export const NPC_OUTFITS = {
    elder: {
        tunic: "#7b5ea7", sleeve: "#634a8a", pants: "#4a3f5a", boot: "#3e342b", belt: "#e9c46a",
        hair: "#e9ecef", head: "none", back: "none", beard: "#f1f3f5",
    },
    merchant: {
        tunic: "#e9c46a", sleeve: "#d4a937", pants: "#5a4632", boot: "#4a3626", belt: null,
        hair: "#5b3a29", head: "none", back: "pack", apron: "#8b5a2b",
    },
    smith: {
        tunic: "#7a4a33", sleeve: "#5e3826", pants: "#3a3a44", boot: "#2e2a28", belt: "#3e342b",
        hair: "#2e2a24", head: "none", back: "none", apron: "#3e342b", beard: "#2e2a24",
    },
    keeper: {
        tunic: "#457b9d", sleeve: "#386682", pants: "#3d2b1f", boot: "#5a3a22", belt: "#6b4423",
        hair: "#8a5a3a", head: "hood", back: "pack",
    },
};

const makeNpcSheet = (key) => {
    const outfit = NPC_OUTFITS[key];
    const sheet = new Canvas(HERO_DIRECTIONS.length * HERO_W, HERO_H);
    const frames = {};
    const animations = {};
    HERO_DIRECTIONS.forEach((dir, i) => {
        sheet.blit(drawHero(outfit, dir, 0, 0), i * HERO_W, 0);
        const name = `npc_${key}_${dir}`;
        frames[name] = frameEntry(i * HERO_W, 0, HERO_W, HERO_H);
        animations[`stand_${dir}`] = [name];
    });
    return { sheet, json: sheetJson(`npc_${key}.png`, sheet, frames, animations) };
};

// ---------------------------------------------------------------- 몬스터
// 오른쪽을 보는 모습으로 그리고, 게임에서 왼쪽으로 갈 때는 좌우를 뒤집습니다.
// 애니메이션: idle(가만히) 4장, move(이동) 4장
const MONSTER_OUT = hex("#1e1a26");

const drawJelly = (squash, hop) => {
    const c = new Canvas(48, 40);
    c.ellipse(24, 36, 14 - hop, 4, [0, 0, 0, 0.3]);
    const cy = 26 - hop, rx = 15 * (1 + squash), ry = 11 * (1 - squash);
    c.ellipse(24, cy, rx + 1, ry + 1, MONSTER_OUT);
    c.ellipse(24, cy, rx, ry, hex("#7bd389", 0.95));
    c.ellipse(24, cy + 3, rx * 0.55, ry * 0.45, hex("#4fb06a", 0.8));
    c.ellipse(18, cy - 5, rx * 0.3, ry * 0.25, hex("#ffffff", 0.6));
    c.rect(26, cy - 3, 2, 3, hex("#1b1b1b"));
    c.rect(32, cy - 3, 2, 3, hex("#1b1b1b"));
    c.rect(28, cy + 2, 4, 1, hex("#2d6a4f"));
    return c;
};

const drawCrab = (legPhase, bob) => {
    const c = new Canvas(56, 40);
    const LEG = hex("#c8553d"), SHELL = hex("#8d7b68");
    c.ellipse(28, 36, 20, 4.5, [0, 0, 0, 0.3]);
    for (let i = 0; i < 3; i++) {
        const lx = 16 + i * 9, lift = (i + legPhase) % 2 ? 2 : 0;
        c.oRect(lx, 28 - bob, 2, 7 - lift, LEG, MONSTER_OUT);
    }
    c.oEllipse(28, 24 - bob, 17, 11, SHELL, MONSTER_OUT);
    [[20, 20, 5, 4, 1.15], [31, 18, 6, 4, 0.85], [36, 26, 4, 3, 1.1], [22, 28, 4, 2.5, 0.8]]
        .forEach(([x, y, rx, ry, k]) => c.ellipse(x, y - bob, rx, ry, shade(SHELL, k)));
    c.oEllipse(46, 22 - bob, 6, 5, hex("#e07a5f"), MONSTER_OUT);
    c.rect(48, 20 - bob, 4, 1, MONSTER_OUT);
    c.oEllipse(42, 29 - bob, 4, 3, hex("#e07a5f"), MONSTER_OUT);
    for (const ex of [36, 41]) {
        c.rect(ex, 12 - bob, 1, 4, LEG);
        c.oEllipse(ex + 0.5, 11 - bob, 2, 2, hex("#ffffff"), MONSTER_OUT);
        c.rect(ex + 1, 11 - bob, 1, 1, hex("#1b1b1b"));
    }
    return c;
};

const drawBat = (flap) => {
    const c = new Canvas(48, 48);
    const BODY = hex("#6a4c93"), WING = hex("#4a3470");
    const fy = [-1, 1, 3, 1][flap];
    c.ellipse(24, 44, 10, 3, [0, 0, 0, 0.25]);
    const tip = [-12, -3, 6, -3][flap];
    c.oPoly([[20, 20 + fy], [4, 12 + fy + tip], [8, 24 + fy + tip / 2], [14, 22 + fy], [20, 27 + fy]], WING, MONSTER_OUT);
    c.oPoly([[28, 20 + fy], [44, 12 + fy + tip], [40, 24 + fy + tip / 2], [34, 22 + fy], [28, 27 + fy]], WING, MONSTER_OUT);
    c.oPoly([[19, 15 + fy], [21, 8 + fy], [23, 14 + fy]], BODY, MONSTER_OUT);
    c.oPoly([[25, 14 + fy], [27, 8 + fy], [29, 15 + fy]], BODY, MONSTER_OUT);
    c.oEllipse(24, 21 + fy, 8, 9, BODY, MONSTER_OUT);
    c.oPoly([[24, 13 + fy], [26, 15 + fy], [24, 17 + fy], [22, 15 + fy]], hex("#4cc9f0"), MONSTER_OUT);
    c.rect(26, 20 + fy, 2, 2, hex("#ffd166"));
    c.rect(21, 20 + fy, 2, 2, hex("#ffd166"));
    return c;
};

const MONSTER_SPRITES = {
    jelly: {
        w: 48, h: 40,
        idle: [0, 0.05, 0.1, 0.05].map(s => () => drawJelly(s, 0)),
        move: [[0.12, 0], [-0.05, 4], [-0.08, 6], [0.02, 3]].map(([s, hp]) => () => drawJelly(s, hp)),
    },
    crab: {
        w: 56, h: 40,
        idle: [0, 1, 0, 1].map(b => () => drawCrab(0, b)),
        move: [0, 1, 0, 1].map((b, i) => () => drawCrab(i, b)),
    },
    bat: {
        w: 48, h: 48,
        idle: [0, 1, 2, 1].map(f => () => drawBat(f)),
        move: [0, 1, 2, 1].map(f => () => drawBat(f)),
    },
};

/** 쓰러지는 동작: 발(그림자) 높이를 기준으로 세로로 눌리면서 어두워짐 */
const squashFrame = (src, t, baseY, drop = 0) => {
    const c = new Canvas(src.w, src.h);
    const ky = 1 - 0.65 * t;
    const k = 1 - 0.35 * t;
    for (let y = 0; y < src.h; y++)
        for (let x = 0; x < src.w; x++) {
            const sy = Math.floor(baseY - (baseY - (y - drop * t)) / ky);
            if (sy < 0 || sy >= src.h) continue;
            const i = (sy * src.w + x) * 4;
            const a = src.px[i + 3] / 255;
            if (a <= 0) continue;
            c.blend(x, y, [src.px[i] * k, src.px[i + 1] * k, src.px[i + 2] * k, a]);
        }
    return c;
};
const DIE_STEPS = [0.15, 0.4, 0.7, 1];
MONSTER_SPRITES.jelly.die = DIE_STEPS.map(t => () => squashFrame(drawJelly(0.1, 0), t, 36));
MONSTER_SPRITES.crab.die = DIE_STEPS.map(t => () => squashFrame(drawCrab(0, 0), t, 36));
MONSTER_SPRITES.bat.die = DIE_STEPS.map(t => () => squashFrame(drawBat(2), t, 44, 14));
MONSTER_SPRITES.mushroom = {
    w: 56, h: 56,
    idle: [0, 0.05, 0.1, 0.05].map(s => () => drawMushroom(s, 0)),
    move: [[0.12, 0], [-0.05, 4], [-0.08, 6], [0.02, 3]].map(([s, hp]) => () => drawMushroom(s, hp)),
    die: DIE_STEPS.map(t => () => squashFrame(drawMushroom(0.1, 0), t, 51)),
};
MONSTER_SPRITES.wolf = {
    w: 80, h: 56,
    idle: [0, 1, 0, 1].map(b => () => drawWolf(0, b)),
    move: [0, 1, 2, 3].map(i => () => drawWolf(i, i % 2)),
    die: DIE_STEPS.map(t => () => squashFrame(drawWolf(0, 0), t, 51)),
};
MONSTER_SPRITES.golem = {
    w: 112, h: 112,
    idle: [0, 0.4, 0.8, 0.4].map(g => () => drawGolem(0, g)),
    move: [0, 1, 2, 3].map(i => () => drawGolem(i, 0.5)),
    die: DIE_STEPS.map(t => () => squashFrame(drawGolem(0, 0), t, 106)),
};

const makeMonsterSheet = (key) => {
    const def = MONSTER_SPRITES[key];
    const actions = ["idle", "move", "die"];
    const cols = Math.max(...actions.map(a => def[a].length));
    const sheet = new Canvas(cols * def.w, actions.length * def.h);
    const frames = {};
    const animations = {};
    actions.forEach((action, row) => {
        animations[action] = def[action].map((draw, col) => {
            sheet.blit(draw(), col * def.w, row * def.h);
            const name = `${key}_${action}${col}`;
            frames[name] = {
                frame: { x: col * def.w, y: row * def.h, w: def.w, h: def.h },
                rotated: false,
                trimmed: false,
                spriteSourceSize: { x: 0, y: 0, w: def.w, h: def.h },
                sourceSize: { w: def.w, h: def.h },
            };
            return name;
        });
    });
    const json = {
        frames,
        animations,
        meta: { image: `${key}.png`, format: "RGBA8888", size: { w: sheet.w, h: sheet.h }, scale: "1" },
    };
    return { sheet, json };
};

// ---------------------------------------------------------------- 맵 (Tiled .tmj)
const MAP_W = 64;
const MAP_H = 96;

const makeValueNoise = (rnd, cell) => {
    const gw = Math.ceil(MAP_W / cell) + 2, gh = Math.ceil(MAP_H / cell) + 2;
    const grid = Array.from({ length: gw * gh }, rnd);
    const smooth = t => t * t * (3 - 2 * t);
    return (x, y) => {
        const gx = x / cell, gy = y / cell;
        const x0 = Math.floor(gx), y0 = Math.floor(gy);
        const tx = smooth(gx - x0), ty = smooth(gy - y0);
        const g = (i, j) => grid[(y0 + j) * gw + (x0 + i)];
        const a = g(0, 0) + (g(1, 0) - g(0, 0)) * tx;
        const b = g(0, 1) + (g(1, 1) - g(0, 1)) * tx;
        return a + (b - a) * ty;
    };
};

const makeMap = () => {
    const rnd = makeRng(20261208);
    const groundNoise = makeValueNoise(rnd, 7);
    const forestNoise = makeValueNoise(rnd, 9);
    const ground = new Array(MAP_W * MAP_H);
    const idx = (c, r) => r * MAP_W + c;
    const tags = new Array(MAP_W * MAP_H).fill(null); // path / water / sand / plaza

    for (let r = 0; r < MAP_H; r++)
        for (let c = 0; c < MAP_W; c++) {
            const n = groundNoise(c, r);
            let t = n < 0.34 ? T["grass-dark"] : n < 0.6 ? T.grass : T["grass-light"];
            if (t !== T["grass-dark"] && rnd() < 0.035) t = T["grass-flowers"];
            ground[idx(c, r)] = t;
        }

    // 구불구불한 흙길 (위에서 아래로)
    const pathCenter = r => Math.round(31 + 6 * Math.sin(r / 11) + 3 * Math.sin(r / 5.3));
    for (let r = 0; r < MAP_H; r++) {
        const cx = pathCenter(r);
        for (const c of [cx - 1, cx]) { ground[idx(c, r)] = T.dirt; tags[idx(c, r)] = "path"; }
    }

    // 연못 + 모래 테두리
    const pond = { c: 49, r: 30, rc: 7.5, rr: 12 };
    for (let r = 0; r < MAP_H; r++)
        for (let c = 0; c < MAP_W; c++) {
            const d = ((c - pond.c) / pond.rc) ** 2 + ((r - pond.r) / pond.rr) ** 2;
            if (d <= 1) { ground[idx(c, r)] = T.water; tags[idx(c, r)] = "water"; }
            else if (d <= 1.4) { ground[idx(c, r)] = T.sand; tags[idx(c, r)] = "sand"; }
        }

    // 연못으로 가는 갈림길
    const branchRow = 33;
    for (let c = pathCenter(branchRow); c < pond.c; c++)
        for (const r of [branchRow, branchRow + 1])
            if (!tags[idx(c, r)]) { ground[idx(c, r)] = T.dirt; tags[idx(c, r)] = "path"; }

    // 출발 지점 광장 (돌바닥)
    const plazaRow = 62;
    const plazaCol = pathCenter(plazaRow);
    const plaza = { c0: plazaCol - 6, c1: plazaCol + 5, r0: plazaRow - 7, r1: plazaRow + 6 };
    for (let r = plaza.r0; r <= plaza.r1; r++)
        for (let c = plaza.c0; c <= plaza.c1; c++) { ground[idx(c, r)] = T.stone; tags[idx(c, r)] = "plaza"; }

    const spawn = { x: plazaCol * TILE_W, y: (plazaRow + 0.5) * TILE_H };

    // 오브젝트 배치
    const objects = [];
    const used = new Set();
    let nextId = 1;
    const nearSpawn = (c, r) => Math.abs(c - plazaCol) <= 3 && Math.abs(r - plazaRow) <= 5;
    const place = (type, c, r, jitter = true) => {
        if (c < 0 || r < 0 || c >= MAP_W || r >= MAP_H || used.has(idx(c, r)) || nearSpawn(c, r)) return false;
        used.add(idx(c, r));
        const x = c * TILE_W + TILE_W / 2 + (jitter ? Math.round((rnd() - 0.5) * 20) : 0);
        const y = r * TILE_H + TILE_H / 2 + (jitter ? Math.round((rnd() - 0.5) * 8) : 0);
        objects.push({ id: nextId++, name: "", type, x, y, point: true, width: 0, height: 0, rotation: 0, visible: true });
        return true;
    };
    const isFree = (c, r) => !tags[idx(c, r)];
    const randomTree = () => (rnd() < 0.55 ? "tree" : "pine");

    // 보석: 광장 네 귀퉁이와 양옆, 연못가, 숲속
    const gemKinds = ["gem_blue", "gem_rose", "gem_green"];
    [[plaza.c0, plaza.r0], [plaza.c1, plaza.r0], [plaza.c0, plaza.r1], [plaza.c1, plaza.r1],
        [plaza.c0, plazaRow], [plaza.c1, plazaRow]]
        .forEach(([c, r], i) => place(gemKinds[i % 3], c, r, false));
    for (let i = 0, placed = 0; i < 400 && placed < 5; i++) {
        const c = Math.floor(rnd() * MAP_W), r = Math.floor(rnd() * MAP_H);
        if (tags[idx(c, r)] === "sand" && place(gemKinds[placed % 3], c, r)) placed++;
    }

    // 가장자리 숲
    for (let r = 0; r < MAP_H; r++)
        for (let c = 0; c < MAP_W; c++) {
            const edge = c < 2 || c >= MAP_W - 2 || r < 3 || r >= MAP_H - 3;
            if (edge && isFree(c, r) && rnd() < 0.6) place(randomTree(), c, r);
        }

    // 안쪽 숲 덩어리
    let forestGems = 0;
    for (let r = 0; r < MAP_H; r++)
        for (let c = 0; c < MAP_W; c++) {
            if (!isFree(c, r) || forestNoise(c, r) < 0.64) continue;
            if (forestGems < 4 && rnd() < 0.02) { if (place(gemKinds[forestGems % 3], c, r)) forestGems++; continue; }
            if (rnd() < 0.38) place(randomTree(), c, r);
        }

    // 바위와 덤불
    const scatter = (type, count) => {
        for (let i = 0, n = 0; i < count * 20 && n < count; i++) {
            const c = Math.floor(rnd() * MAP_W), r = Math.floor(rnd() * MAP_H);
            if (isFree(c, r) && place(type, c, r)) n++;
        }
    };
    scatter("rock", 45);
    scatter("bush", 80);

    // 몬스터 출현 위치 (출발 지점에서 8칸 이상 떨어진 곳)
    const farFromSpawn = (c, r) => Math.abs(c - plazaCol) > 8 || Math.abs(r - plazaRow) > 12;
    const placeMonster = (type, count, where) => {
        for (let i = 0, n = 0; i < count * 200 && n < count; i++) {
            const c = Math.floor(rnd() * MAP_W), r = Math.floor(rnd() * MAP_H);
            if (c < 3 || r < 4 || c >= MAP_W - 3 || r >= MAP_H - 4) continue;
            if (used.has(idx(c, r)) || !farFromSpawn(c, r) || !where(c, r)) continue;
            used.add(idx(c, r));
            objects.push({ id: nextId++, name: "", type, x: c * TILE_W + TILE_W / 2, y: r * TILE_H + TILE_H / 2, point: true, width: 0, height: 0, rotation: 0, visible: true });
            n++;
        }
    };
    const nearPlaza = (c, r) => Math.abs(c - plazaCol) < 20 && Math.abs(r - plazaRow) < 24;
    placeMonster("jelly", 14, (c, r) => isFree(c, r) && nearPlaza(c, r));
    placeMonster("crab", 8, (c, r) => tags[idx(c, r)] === "sand");
    placeMonster("bat", 10, (c, r) => isFree(c, r) && forestNoise(c, r) > 0.6);

    objects.push({ id: nextId++, name: "default", type: "spawn", x: spawn.x, y: spawn.y, point: true, width: 0, height: 0, rotation: 0, visible: true });

    // 포탈: 남쪽 끝 → 바람언덕 마을, 북쪽 끝 → 그늘 숲. 둘레의 나무·몬스터는 치움
    const str = (name, value) => ({ name, type: "string", value });
    const addPortal = (r, to, arriveName, arriveRow) => {
        const x = pathCenter(r) * TILE_W, y = r * TILE_H + TILE_H / 2;
        for (let i = objects.length - 1; i >= 0; i--) {
            const o = objects[i];
            if (Math.abs(o.x - x) < TILE_W * 3 && Math.abs(o.y - y) < TILE_H * 7) objects.splice(i, 1);
        }
        objects.push({ id: nextId++, name: "", type: "portal", x, y, point: true, width: 0, height: 0, rotation: 0, visible: true, properties: [str("to", to), str("spawn", "from_meadow")] });
        objects.push({ id: nextId++, name: arriveName, type: "spawn", x: pathCenter(arriveRow) * TILE_W, y: arriveRow * TILE_H + TILE_H / 2, point: true, width: 0, height: 0, rotation: 0, visible: true });
    };
    addPortal(MAP_H - 4, "town", "from_town", MAP_H - 9);
    addPortal(3, "forest", "from_forest", 8);

    return {
        compressionlevel: -1,
        type: "map",
        version: "1.10",
        tiledversion: "1.10.2",
        orientation: "orthogonal",
        renderorder: "right-down",
        infinite: false,
        width: MAP_W,
        height: MAP_H,
        tilewidth: TILE_W,
        tileheight: TILE_H,
        nextlayerid: 3,
        nextobjectid: nextId,
        properties: [{ name: "title", type: "string", value: "초록 들판" }, { name: "bgm", type: "string", value: "meadow" }],
        layers: [
            { id: 1, name: "ground", type: "tilelayer", x: 0, y: 0, width: MAP_W, height: MAP_H, opacity: 1, visible: true, data: ground.map(t => t + 1) },
            { id: 2, name: "objects", type: "objectgroup", draworder: "topdown", x: 0, y: 0, opacity: 1, visible: true, objects },
        ],
        tilesets: [tilesetJson()],
    };
};

// ---------------------------------------------------------------- 파비콘
const makeFavicon = () => {
    const c = new Canvas(64, 64);
    const [light, mid, dark] = GEM_PALETTES.blue;
    const line = hex("#1c2833");
    const top = [[14, 22], [24, 10], [40, 10], [50, 22]];
    c.oPoly([...top, [32, 56]], hex(mid), line);
    c.poly([[14, 22], [50, 22], [32, 56]], hex(dark));
    c.poly([[14, 22], [32, 22], [32, 56]], hex(mid));
    c.poly([[24, 10], [40, 10], [34, 22], [30, 22]], hex(light));
    c.rect(22, 16, 4, 1, hex("#ffffff"));
    c.rect(23, 15, 1, 3, hex("#ffffff"));
    return c;
};


const FX_WHITE = hex("#ffffff");
const FX_OUT = hex("#1e1a26");

/** 타격: 별 모양 불꽃 (a) / 엇갈린 베기 불꽃 (b) */
const drawHitStar = (t) => {
    const c = new Canvas(48, 48);
    const k = t / 5;
    const rays = 8;
    for (let i = 0; i < rays; i++) {
        const a = i / rays * Math.PI * 2 + 0.2;
        const r0 = 3 + k * 8, r1 = 8 + k * 14 + (i % 2) * 4;
        line(c, 24 + Math.cos(a) * r0, 24 + Math.sin(a) * r0, 24 + Math.cos(a) * r1, 24 + Math.sin(a) * r1, Math.max(1, 3 - k * 2), hex("#ffd166", 1 - k * 0.7));
    }
    if (t < 3) c.ellipse(24, 24, 7 - t * 2, 7 - t * 2, hex("#ffffff", 0.95));
    if (t < 4) c.ellipse(24, 24, 10 - t, 10 - t, hex("#ffe8a3", 0.35));
    return c;
};
const drawHitCross = (t) => {
    const c = new Canvas(48, 48);
    const k = t / 5;
    const len = 6 + k * 16;
    const alpha = 1 - k * 0.8;
    for (const a of [0.7, -0.7 + Math.PI]) {
        const dx = Math.cos(a), dy = Math.sin(a);
        line(c, 24 - dx * len, 24 - dy * len, 24 + dx * len, 24 + dy * len, Math.max(1, 3.5 - k * 2.5), hex("#fff3c4", alpha));
    }
    const rnd = makeRng(31 + t);
    for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2, r = 6 + k * 18 * (0.6 + rnd() * 0.4);
        c.rect(24 + Math.cos(a) * r - 1, 24 + Math.sin(a) * r - 1, 2, 2, hex("#ffb703", alpha));
    }
    return c;
};

/** 투사체 (오른쪽을 향한 그림, 게임에서 방향에 맞게 돌림) */
const drawMissileDagger = () => {
    const c = new Canvas(24, 10);
    line(c, 2, 5, 9, 5, 3.5, FX_OUT);
    line(c, 2, 5, 9, 5, 2, WOOD);
    c.oPoly([[9, 3], [21, 5], [9, 7]], STEEL, FX_OUT);
    c.rect(10, 4, 8, 1, hex("#e9ecef"));
    return c;
};
const drawMissileArrow = () => {
    const c = new Canvas(32, 10);
    line(c, 3, 5, 25, 5, 2.5, FX_OUT);
    line(c, 3, 5, 25, 5, 1.2, hex("#c9a46a"));
    c.oPoly([[24, 2], [30, 5], [24, 8]], STEEL, FX_OUT);
    c.poly([[1, 2], [7, 4], [7, 6], [1, 8], [4, 5]], hex("#e63946"));
    return c;
};
const drawMissileLance = () => {
    const c = new Canvas(44, 14);
    c.ellipse(22, 7, 21, 6, hex("#ffe066", 0.25));
    line(c, 3, 7, 32, 7, 3.5, FX_OUT);
    line(c, 3, 7, 32, 7, 2, hex("#fff3bf"));
    c.oPoly([[31, 3], [42, 7], [31, 11]], hex("#ffe066"), FX_OUT);
    c.rect(32, 6, 7, 1, FX_WHITE);
    line(c, 28, 3, 28, 11, 2, hex("#fab005"));
    return c;
};
const drawMissileGem = () => {
    const c = new Canvas(18, 18);
    c.oPoly([[9, 2], [15, 9], [9, 16], [3, 9]], hex("#4cc9f0"), FX_OUT);
    c.poly([[9, 3], [12, 8], [6, 8]], hex("#bdeeff"));
    c.blend(8, 5, FX_WHITE);
    return c;
};

/** 음파: 오른쪽으로 열린 동심 호 3개 */
const drawMissileWave = () => {
    const c = new Canvas(24, 28);
    const cx = 5, cy = 14;
    const arcs = (w, color) => {
        for (const r of [6, 11, 16]) {
            for (let a = -50; a <= 50; a += 2) {
                const rad = a * Math.PI / 180;
                const x = cx + Math.cos(rad) * r, y = cy + Math.sin(rad) * r;
                c.rect(x - w / 2, y - w / 2, w, w, color);
            }
        }
    };
    arcs(3, FX_OUT);
    arcs(1.5, hex("#e3fafc"));
    return c;
};

/** 수정 낙하 폭발: 0~2 떨어짐, 3 충돌(데미지), 4~9 퍼짐 */
const drawCrystalExplosion = (t) => {
    const W = 192, H = 192, cx = 96, cy = 154;
    const c = new Canvas(W, H);
    const VIOLET = hex("#c77dff"), LIGHT = hex("#e9d5ff");
    if (t <= 2) {
        const y = 20 + t * 45;
        for (let i = 0; i < 5; i++) c.ellipse(cx, y - 18 - i * 10, 6 - i, 6 - i, hex("#e9d5ff", 0.5 - i * 0.08));
        c.oPoly([[cx, y - 22], [cx + 11, y - 4], [cx, y + 14], [cx - 11, y - 4]], VIOLET, FX_OUT);
        c.poly([[cx, y - 18], [cx + 5, y - 5], [cx - 5, y - 5]], LIGHT);
        c.ellipse(cx, cy, 10 + t * 6, 4 + t * 2, [0, 0, 0, 0.25]);
        return c;
    }
    const k = (t - 3) / 6;
    const alpha = 1 - k;
    c.ellipse(cx, cy, 20 + k * 70, (20 + k * 70) * 0.45, hex("#c77dff", 0.35 * alpha));
    for (let w = 0; w < 4; w++) {
        const r = 18 + k * 72;
        for (let a = 0; a < 360; a += 3) {
            const rad = a * Math.PI / 180;
            c.blend(cx + Math.cos(rad) * (r - w), cy + Math.sin(rad) * (r - w) * 0.45, hex("#e9d5ff", alpha * (1 - w * 0.2)));
        }
    }
    if (t <= 4) c.ellipse(cx, cy - 20, 34 - (t - 3) * 10, 30 - (t - 3) * 10, hex("#ffffff", 0.85));
    const rnd = makeRng(77);
    for (let i = 0; i < 12; i++) {
        const a = rnd() * Math.PI * 2, sp = 0.6 + rnd() * 0.6;
        const x = cx + Math.cos(a) * k * 80 * sp;
        const y = cy - 10 + Math.sin(a) * k * 36 * sp - Math.sin(k * Math.PI) * 50 * sp;
        c.oPoly([[x, y - 5], [x + 3, y], [x, y + 5], [x - 3, y]], hex(i % 2 ? "#c77dff" : "#4cc9f0", alpha), hex("#1e1a26", alpha));
    }
    return c;
};

/** 충격파: 땅을 따라 퍼지는 고리와 흙먼지 (1 프레임에 데미지) */
const drawShock = (t) => {
    const W = 192, H = 112, cx = 96, cy = 72;
    const c = new Canvas(W, H);
    const k = t / 7;
    const alpha = 1 - k * 0.9;
    for (let w = 0; w < 6; w++) {
        const r = 14 + k * 76 - w;
        for (let a = 0; a < 360; a += 2) {
            const rad = a * Math.PI / 180;
            c.blend(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r * 0.45, hex("#90e0ef", alpha * (1 - w * 0.15)));
        }
    }
    const rnd = makeRng(55);
    for (let i = 0; i < 18; i++) {
        const a = rnd() * Math.PI * 2, r = (14 + k * 76) * (0.8 + rnd() * 0.3);
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.45 - k * 18 * rnd();
        c.ellipse(x, y, 3 + k * 3, 2 + k * 2, hex("#c2b280", alpha * 0.8));
    }
    if (t < 2) c.ellipse(cx, cy, 22, 10, hex("#ffffff", 0.7));
    return c;
};

/** 종소리: 바닥 고리 2겹이 퍼지고 흰 점이 떠오름 (2 프레임에 데미지). 흰색이라 tint 로 색을 입힘 */
const drawChime = (t) => {
    const W = 192, H = 112, cx = 96, cy = 72;
    const c = new Canvas(W, H);
    const k = t / 7;
    const alpha = t <= 4 ? 1 : 1 - (t - 4) / 4;
    for (const delay of [0, 0.2]) {
        const kk = k - delay;
        if (kk < 0) continue;
        const r = 10 + kk * 78;
        for (let w = 0; w < 3; w++) {
            for (let a = 0; a < 360; a += 1) {
                const rad = a * Math.PI / 180;
                c.blend(cx + Math.cos(rad) * (r - w), cy + Math.sin(rad) * (r - w) * 0.45, hex("#ffffff", alpha * (delay ? 0.7 : 1)));
            }
        }
    }
    if (t <= 1) c.ellipse(cx, cy - 8, 20 - t * 7, 12 - t * 4, hex("#ffffff", 0.8));
    const rnd = makeRng(63);
    for (let i = 0; i < 6; i++) {
        const a = rnd() * Math.PI * 2, d = 14 + rnd() * 40;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 0.45 - k * (24 + rnd() * 30);
        c.rect(x - 1, y - 1, 2, 2, hex("#ffffff", alpha));
    }
    return c;
};

/** 회전 베기: 주인공 둘레를 도는 칼바람 */
const drawWhirl = (t) => {
    const W = 224, H = 128, cx = 112, cy = 80;
    const c = new Canvas(W, H);
    const k = t / 7;
    const alpha = t < 6 ? 1 : 1 - (t - 5) / 3;
    const start = t * 70;
    for (let w = 0; w < 7; w++) {
        const r = 70 + w * 3 + k * 20;
        for (let a = 0; a < 230; a += 2) {
            const rad = (start + a) * Math.PI / 180;
            const fade = a / 230;
            c.blend(cx + Math.cos(rad) * r, cy + Math.sin(rad) * r * 0.45 - 16, hex(w < 2 ? "#ffffff" : "#f4a261", alpha * fade * (1 - w * 0.1)));
        }
    }
    return c;
};

/** 화살 소나기 한 발: 0~2 떨어짐, 3 꽂힘(데미지), 4~5 흙먼지 */
const drawRainHit = (t) => {
    const W = 40, H = 112, cx = 20, cy = 100;
    const c = new Canvas(W, H);
    if (t <= 2) {
        const y = 12 + t * 34;
        line(c, cx, y - 24, cx, y, 2.5, FX_OUT);
        line(c, cx, y - 24, cx, y, 1.2, hex("#c9a46a"));
        c.oPoly([[cx - 3, y - 1], [cx, y + 6], [cx + 3, y - 1]], STEEL, FX_OUT);
        for (let i = 1; i <= 3; i++) c.rect(cx - 0.5, y - 24 - i * 7, 1, 4, hex("#ffffff", 0.5 - i * 0.12));
        return c;
    }
    const k = (t - 3) / 3;
    line(c, cx, cy - 22, cx, cy - 2, 2.5, FX_OUT);
    line(c, cx, cy - 22, cx, cy - 2, 1.2, hex("#c9a46a"));
    c.ellipse(cx, cy, 6 + k * 12, 3 + k * 4, hex("#c2b280", 0.7 * (1 - k)));
    if (t === 3) c.ellipse(cx, cy - 2, 7, 4, hex("#ffffff", 0.8));
    return c;
};

/** 회복: 초록 빛 고리와 + 모양이 떠오름 */
const drawHealFx = (t) => {
    const W = 72, H = 104, cx = 36, cy = 92;
    const c = new Canvas(W, H);
    const k = t / 7;
    const alpha = t < 5 ? 1 : 1 - (t - 4) / 4;
    c.ellipse(cx, cy, 26, 10, hex("#80ed99", 0.25 * alpha));
    for (let a = 0; a < 360; a += 3) {
        const rad = a * Math.PI / 180;
        c.blend(cx + Math.cos(rad) * 26, cy + Math.sin(rad) * 10, hex("#b7f7c4", alpha));
    }
    const rnd = makeRng(91);
    for (let i = 0; i < 7; i++) {
        const x = cx - 22 + rnd() * 44, y0 = cy - 6 - rnd() * 20, y = y0 - k * (40 + rnd() * 30);
        c.rect(x - 1, y - 4, 2.5, 8, hex("#80ed99", alpha));
        c.rect(x - 4, y - 1, 8, 2.5, hex("#80ed99", alpha));
    }
    return c;
};

/** 수호 태세: 푸른 방패막이 몸을 감쌌다가 흩어짐 (스킬 tint 로 색을 바꿈) */
const drawGuardFx = (t) => {
    const W = 96, H = 112, cx = 48, cy = 90;
    const c = new Canvas(W, H);
    const grow = Math.min(1, (t + 1) / 3);
    const alpha = t < 5 ? 1 : 1 - (t - 4) / 4;
    const rx = 34 * grow, ry = 46 * grow;
    for (let y = Math.floor(cy - ry * 1.5); y <= cy + 8; y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
            const u = (x + 0.5 - cx) / rx, v = (y + 0.5 - (cy - ry * 0.55)) / (ry * 0.95);
            const d = u * u + v * v;
            if (d > 1) continue;
            c.blend(x, y, hex("#d0ebff", (d > 0.82 ? 0.7 : 0.14) * alpha));
        }
    c.ellipse(cx, cy, rx, 8 * grow, hex("#a5d8ff", 0.3 * alpha));
    // 방패 무늬
    if (t >= 1 && t <= 6) {
        const sy = cy - 64, a = alpha * (t < 3 ? (t - 0.5) / 2.5 : 1);
        c.oPoly([[cx - 9, sy], [cx + 9, sy], [cx + 9, sy + 10], [cx, sy + 18], [cx - 9, sy + 10]], hex("#e7f5ff", a), hex("#1864ab", a));
        c.rect(cx - 1, sy + 3, 2, 11, hex("#4dabf7", a));
        c.rect(cx - 5, sy + 6, 10, 2, hex("#4dabf7", a));
    }
    const rnd = makeRng(57);
    for (let i = 0; i < 8; i++) {
        const ang = rnd() * Math.PI * 2, x = cx + Math.cos(ang) * rx * 0.9, y = cy - ry * 0.5 + Math.sin(ang) * ry * 0.8 - t * 3;
        c.rect(x - 1, y - 1, 2, 2, hex("#ffffff", alpha));
    }
    return c;
};

/** 레벨 업: 금빛 고리가 겹겹이 떠오름 */
const drawLevelUp = (t) => {
    const W = 112, H = 160, cx = 56, cy = 146;
    const c = new Canvas(W, H);
    const k = t / 11;
    const alpha = t < 8 ? 1 : 1 - (t - 7) / 5;
    for (let n = 0; n < 3; n++) {
        const y = cy - (k * 110 + n * 22) % 120;
        const r = 30 - n * 4;
        for (let a = 0; a < 360; a += 3) {
            const rad = a * Math.PI / 180;
            c.blend(cx + Math.cos(rad) * r, y + Math.sin(rad) * r * 0.35, hex("#ffd166", alpha * (1 - n * 0.2)));
        }
    }
    const rnd = makeRng(13);
    for (let i = 0; i < 14; i++) {
        const x = cx - 34 + rnd() * 68, y = cy - 10 - ((rnd() * 120 + k * 120) % 140);
        c.rect(x, y, 2, 2, hex("#fff3c4", alpha));
    }
    return c;
};

/** 보석 공명(모습 바꾸기): 바닥 고리가 퍼지고 빛 기둥과 보석 조각이 솟음. 흰색이라 tint 로 색을 입힘 */
const drawResonance = (t) => {
    const W = 128, H = 144, cx = 64, cy = 128;
    const c = new Canvas(W, H);
    const k = t / 9;
    const alpha = t < 6 ? 1 : 1 - (t - 5) / 5;
    const r = 12 + k * 46;
    for (let a = 0; a < 360; a += 2) {
        const rad = a * Math.PI / 180;
        const x = cx + Math.cos(rad) * r, y = cy + Math.sin(rad) * r * 0.38;
        c.rect(x - 1, y - 1, 2, 2, hex("#ffffff", alpha));
    }
    const col = Math.max(0, 1 - Math.abs(t - 3) / 4);
    for (let y = 0; y < cy; y++) {
        const w = 10 * col * (0.4 + 0.6 * (y / cy));
        c.rect(cx - w, y, w * 2, 1, hex("#ffffff", 0.35 * col * (y / cy)));
    }
    const rnd = makeRng(29);
    for (let i = 0; i < 10; i++) {
        const a = rnd() * Math.PI * 2, d = 10 + rnd() * 30;
        const x = cx + Math.cos(a) * d * (0.5 + k), y = cy - 8 - k * (40 + rnd() * 60) + Math.sin(a) * d * 0.3;
        const s2 = 2 + Math.round(rnd() * 2);
        c.poly([[x, y - s2 - 1], [x + s2, y], [x, y + s2 + 1], [x - s2, y]], hex("#ffffff", alpha));
    }
    return c;
};

/**
 * 데미지 숫자: 5x7 점 글꼴을 2배로 (하양: 몬스터가 받은 데미지, 노랑: 치명타, 빨강: 주인공이 받은 데미지, 초록: 회복,
 * 주황: 불, 남색: 얼음, 청록: 번개, 보라: 독, 흰 테두리 진홍: 균열타)
 */
const DIGIT_FONT = [
    ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
    ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
];
/** 숫자 색: [위 3줄, 아래 4줄, 테두리(없으면 FX_OUT)]. 새 색은 뒤에 더함 (기존 프레임 위치가 바뀌지 않게) */
const DIGIT_COLORS = {
    w: ["#ffffff", "#d0d4dc"], r: ["#ff8a8a", "#e63946"], g: ["#b7f7c4", "#3fbf5f"], y: ["#fff3b0", "#f59f00"],
    f: ["#ffb27a", "#f76707"], i: ["#91a7ff", "#4263eb"], l: ["#c5f6fa", "#3bc9db"], p: ["#eebefa", "#be4bdb"],
    c: ["#ff4d4d", "#9c0a0a", "#ffffff"],
};
const drawDigit = (n, [top, bottom, outline]) => {
    const c = new Canvas(12, 16);
    const edge = outline ? hex(outline) : FX_OUT;
    const on = (x, y) => DIGIT_FONT[n][y]?.[x] === "1";
    for (let y = 0; y < 7; y++)
        for (let x = 0; x < 5; x++) {
            if (!on(x, y)) continue;
            c.rect(x * 2, y * 2, 4, 4, edge);
        }
    for (let y = 0; y < 7; y++)
        for (let x = 0; x < 5; x++) {
            if (!on(x, y)) continue;
            c.rect(x * 2 + 1, y * 2 + 1, 2, 2, hex(y < 3 ? top : bottom));
        }
    return c;
};

/**
 * 상태 이상 아이콘 (10×10, 몬스터 HP 막대 위). 10px 에서 선이 뭉개지지 않도록 점 그림으로 그리고, 둘레에 FX_OUT 테두리를 둠
 * 빙결: 눈송이, 기절: 네 꼭지 별, 중독: 물방울, 방어 약화: 금 간 방패, 공격 약화: 부러진 칼, 둔화: 아래 갈매기표 둘
 * 글자: "." 빈칸, "o" 테두리색(안쪽 금), 나머지는 palette 의 색
 */
const pixelIcon = (rows, palette) => {
    const c = new Canvas(10, 10);
    const at = (x, y) => rows[y]?.[x] ?? ".";
    for (let y = 0; y < 10; y++)
        for (let x = 0; x < 10; x++) {
            if (at(x, y) !== ".") continue;
            let edge = false;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (palette[at(x + dx, y + dy)]) edge = true;
            if (edge) c.rect(x, y, 1, 1, FX_OUT);
        }
    for (let y = 0; y < 10; y++)
        for (let x = 0; x < 10; x++) {
            const ch = at(x, y);
            if (ch === "o") c.rect(x, y, 1, 1, FX_OUT);
            else if (palette[ch]) c.rect(x, y, 1, 1, palette[ch]);
        }
    return c;
};
const STATUS_ICONS = {
    freeze: () => pixelIcon([
        "..........",
        ".a..aa..a.",
        "..a.aa.a..",
        "...aaaa...",
        ".aaawwaaa.",
        ".aaawwaaa.",
        "...aaaa...",
        "..a.aa.a..",
        ".a..aa..a.",
        "..........",
    ], { a: hex("#66d9e8"), w: FX_WHITE }),
    stun: () => pixelIcon([
        "..........",
        "....aa....",
        "....aa....",
        "...aaaa...",
        ".aaawwaaa.",
        ".aaawwaaa.",
        "...aaaa...",
        "....aa....",
        "....aa....",
        "..........",
    ], { a: hex("#ffd43b"), w: FX_WHITE }),
    poison: () => pixelIcon([
        "..........",
        "....aa....",
        "...aaaa...",
        "...aaaa...",
        "..aaaaaa..",
        "..abaaaa..",
        "..abaaaa..",
        "..aaaaaa..",
        "...aaaa...",
        "..........",
    ], { a: hex("#be4bdb"), b: hex("#eebefa") }),
    armor_down: () => pixelIcon([
        "..........",
        ".aaaaaaaa.",
        ".aaaaaoaa.",
        ".aaaaoaaa.",
        ".aaaoaaaa.",
        ".aaoaaaaa.",
        "..aoaaaa..",
        "...aaaa...",
        "....aa....",
        "..........",
    ], { a: hex("#ff922b") }),
    attack_down: () => pixelIcon([
        "..........",
        "........a.",
        ".......a..",
        "......a...",
        "..........",
        "..a.a.....",
        "...a......",
        "..a.a.....",
        ".a........",
        "..........",
    ], { a: hex("#ff6b6b") }),
    slow: () => pixelIcon([
        "..........",
        ".a......a.",
        "..a....a..",
        "...a..a...",
        "....aa....",
        ".a......a.",
        "..a....a..",
        "...a..a...",
        "....aa....",
        "..........",
    ], { a: hex("#748ffc") }),
};

const makeEffectSheet = () => {
    const range = (n, f) => Array.from({ length: n }, (_, i) => () => f(i));
    const groups = [
        { name: "hit_a", w: 48, h: 48, frames: range(6, drawHitStar) },
        { name: "hit_b", w: 48, h: 48, frames: range(6, drawHitCross) },
        { name: "missile_dagger", w: 24, h: 10, frames: [drawMissileDagger] },
        { name: "missile_arrow", w: 32, h: 10, frames: [drawMissileArrow] },
        { name: "missile_gem", w: 18, h: 18, frames: [drawMissileGem] },
        { name: "missile_lance", w: 44, h: 14, frames: [drawMissileLance] },
        { name: "guard", w: 96, h: 112, frames: range(8, drawGuardFx) },
        { name: "crystal_explosion", w: 192, h: 192, frames: range(10, drawCrystalExplosion) },
        { name: "shock", w: 192, h: 112, frames: range(8, drawShock) },
        { name: "whirl", w: 224, h: 128, frames: range(8, drawWhirl) },
        { name: "rain_hit", w: 40, h: 112, frames: range(6, drawRainHit) },
        { name: "heal", w: 72, h: 104, frames: range(8, drawHealFx) },
        { name: "levelup", w: 112, h: 160, frames: range(12, drawLevelUp) },
        { name: "resonance", w: 128, h: 144, frames: range(10, drawResonance) },
        { name: "missile_wave", w: 24, h: 28, frames: [drawMissileWave] },
        { name: "chime", w: 192, h: 112, frames: range(8, drawChime) },
    ];
    for (const [key, colors] of Object.entries(DIGIT_COLORS)) {
        groups.push({ name: `digit_${key}`, w: 12, h: 16, frames: range(10, n => drawDigit(n, colors)) });
    }
    // 숫자 다음에 (기존 프레임 위치가 바뀌지 않게)
    for (const [key, draw] of Object.entries(STATUS_ICONS)) {
        groups.push({ name: `status_${key}`, w: 10, h: 10, frames: [draw] });
    }
    const { sheet, frames, animations } = packSheet(groups);
    const json = {
        frames,
        animations,
        meta: { image: "effects.png", format: "RGBA8888", size: { w: sheet.w, h: sheet.h }, scale: "1" },
    };
    return { sheet, json };
};

// ---------------------------------------------------------------- 실행
const main = () => {
    console.log("보석 이야기 임시 리소스를 생성합니다.");
    write("tiles/meadow-tiles.png", makeTileset().png());

    write("objects/tree.png", drawTree().png());
    write("objects/pine.png", drawPine().png());
    write("objects/rock.png", drawRock().png());
    write("objects/bush.png", drawBush().png());
    write("objects/gem_blue.png", drawGem(GEM_PALETTES.blue).png());
    write("objects/gem_rose.png", drawGem(GEM_PALETTES.rose).png());
    write("objects/gem_green.png", drawGem(GEM_PALETTES.green).png());

    for (const key of Object.keys(OUTFITS)) {
        const hero = makeHeroSheet(key);
        write(`characters/${key}.png`, hero.sheet.png());
        write(`characters/${key}.json`, JSON.stringify(hero.json, null, 2) + "\n");
        const name = `${key}_resonance`;
        const form = makeHeroSheet(name, RESONANCE_OUTFITS[key]);
        write(`characters/${name}.png`, form.sheet.png());
        write(`characters/${name}.json`, JSON.stringify(form.json, null, 2) + "\n");
    }

    for (const key of Object.keys(MONSTER_SPRITES)) {
        const monster = makeMonsterSheet(key);
        write(`monsters/${key}.png`, monster.sheet.png());
        write(`monsters/${key}.json`, JSON.stringify(monster.json, null, 2) + "\n");
    }

    const fx = makeEffectSheet();
    write("effects/effects.png", fx.sheet.png());
    write("effects/effects.json", JSON.stringify(fx.json, null, 2) + "\n");

    for (const [name, draw] of Object.entries(WORLD_OBJECTS)) write(`objects/${name}.png`, draw().png());
    const portal = makePortalSheet();
    write("objects/portal.png", portal.sheet.png());
    write("objects/portal.json", toJson(sheetJson("portal.png", portal.sheet, portal.frames, portal.animations)));

    for (const key of Object.keys(NPC_OUTFITS)) {
        const npc = makeNpcSheet(key);
        write(`characters/npc_${key}.png`, npc.sheet.png());
        write(`characters/npc_${key}.json`, toJson(npc.json));
    }

    const items = makeItemSheet();
    write("items/items.png", items.sheet.png());
    write("items/items.json", toJson(sheetJson("items.png", items.sheet, items.frames, {})));

    write("maps/meadow.tmj", JSON.stringify(makeMap()) + "\n");
    const mapEnv = { T, tileW: TILE_W, tileH: TILE_H, tileset: tilesetJson() };
    write("maps/town.tmj", JSON.stringify(makeTownMap(mapEnv)) + "\n");
    write("maps/forest.tmj", JSON.stringify(makeForestMap(mapEnv)) + "\n");

    for (const [name, wav] of Object.entries(makeSounds())) write(`sounds/${name}.wav`, wav);
    checkMusic();
    for (const [key, song] of Object.entries(MUSIC)) write(`music/${key}.json`, toJson(song));

    write("favicon.png", makeFavicon().png(), PUBLIC_DIR);
    console.log("완료.");
};

main();
