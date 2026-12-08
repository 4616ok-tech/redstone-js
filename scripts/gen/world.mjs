/**
 * 마을·숲 오브젝트와 포탈 그림
 * - 마을: 집 2종, 우물, 노점, 모루, 표지판, 가로등, 통, 상자, 울타리
 * - 숲: 이끼 나무, 마른 나무, 버섯 덤불, 보라 수정
 * - 포탈: 8장 애니메이션 (objects/portal.png + .json)
 */
import { Canvas, frameEntry, hex, line, makeRng, shade } from "./core.mjs";

const OUT = hex("#1f1a16");
const WOOD = hex("#8b5a2b");
const WOOD_DARK = hex("#5a3a1e");
const STONE = hex("#a39e93");

const shadow = (c, cx, cy, rx, ry) => c.ellipse(cx, cy, rx, ry, [0, 0, 0, 0.28]);

/** 집: roof 지붕 색, wall 벽 색. 아래 가운데가 기준점 */
const drawHouse = (roof, wall) => () => {
    const W = 176, H = 168;
    const c = new Canvas(W, H);
    const R = hex(roof), Wl = hex(wall);
    shadow(c, 88, 158, 80, 10);
    // 벽 (앞면)
    c.oRect(24, 84, 128, 72, Wl, OUT);
    for (let y = 92; y < 156; y += 10) c.rect(24, y, 128, 1, shade(Wl, 0.88));
    // 나무 기둥
    for (const x of [24, 86, 150]) c.rect(x, 84, 3, 72, WOOD_DARK);
    // 지붕
    c.oPoly([[8, 92], [88, 22], [168, 92]], R, OUT);
    c.poly([[8, 92], [88, 22], [88, 92]], shade(R, 1.12));
    for (let i = 1; i < 7; i++) {
        const y = 22 + i * 10;
        const half = (y - 22) * 80 / 70;
        c.rect(88 - half, y, half * 2, 1, shade(R, 0.8));
    }
    c.oRect(4, 90, 168, 6, shade(R, 0.7), OUT);
    // 굴뚝
    c.oRect(120, 30, 14, 30, STONE, OUT);
    c.rect(118, 28, 18, 4, shade(STONE, 0.8));
    // 문
    c.oRect(76, 112, 26, 44, WOOD, OUT);
    c.rect(78, 114, 22, 2, shade(WOOD, 1.2));
    c.rect(96, 134, 3, 3, hex("#e9c46a"));
    // 창문
    for (const x of [38, 118]) {
        c.oRect(x, 104, 22, 20, hex("#ffe8a3"), OUT);
        c.rect(x + 10, 104, 2, 20, WOOD_DARK);
        c.rect(x, 113, 22, 2, WOOD_DARK);
        c.oRect(x - 2, 124, 26, 4, WOOD, OUT);
    }
    // 둥근 창 (지붕)
    c.oEllipse(88, 62, 9, 9, hex("#ffe8a3"), OUT);
    c.rect(87, 53, 2, 18, WOOD_DARK);
    return c;
};

const drawWell = () => {
    const c = new Canvas(80, 96);
    shadow(c, 40, 88, 34, 7);
    c.oEllipse(40, 74, 30, 12, STONE, OUT);
    c.rect(10, 62, 60, 12, STONE);
    for (let x = 12; x < 70; x += 12) c.rect(x, 62, 1, 12, shade(STONE, 0.7));
    c.oEllipse(40, 62, 30, 11, shade(STONE, 1.1), OUT);
    c.ellipse(40, 62, 24, 8, hex("#2b4a6b"));
    c.ellipse(36, 61, 8, 2, hex("#5b8fc7", 0.8));
    for (const x of [14, 64]) c.oRect(x, 20, 4, 44, WOOD, OUT);
    c.oPoly([[6, 24], [40, 4], [74, 24], [70, 28], [40, 12], [10, 28]], hex("#a83232"), OUT);
    c.oRect(16, 30, 48, 3, WOOD_DARK, OUT);
    line(c, 40, 33, 40, 50, 1, hex("#c9b48a"));
    c.oRect(35, 48, 10, 8, WOOD, OUT);
    return c;
};

const drawStall = () => {
    const c = new Canvas(112, 104);
    shadow(c, 56, 96, 50, 7);
    c.oRect(12, 60, 88, 32, WOOD, OUT);
    c.rect(12, 60, 88, 4, shade(WOOD, 1.25));
    for (const x of [14, 94]) c.oRect(x, 20, 4, 44, WOOD_DARK, OUT);
    // 줄무늬 차양
    for (let i = 0; i < 8; i++) {
        const x = 6 + i * 12.5;
        c.oPoly([[x, 16], [x + 12.5, 16], [x + 12.5, 32], [x, 32]], hex(i % 2 ? "#f1f3f5" : "#e63946"), OUT);
        c.ellipse(x + 6.25, 32, 6.25, 4, hex(i % 2 ? "#f1f3f5" : "#e63946"));
    }
    // 진열된 물약과 과일
    [["#e63946", 26], ["#3a86ff", 40], ["#e63946", 54], ["#3a86ff", 68]].forEach(([col, x]) => {
        c.oEllipse(x, 54, 4, 4, hex(col), OUT);
        c.oRect(x - 1, 47, 3, 4, hex("#dfe7ee"), OUT);
    });
    c.oEllipse(84, 55, 6, 4, hex("#ffd166"), OUT);
    return c;
};

const drawAnvil = () => {
    const c = new Canvas(64, 56);
    shadow(c, 32, 50, 26, 5);
    c.oRect(22, 34, 20, 14, WOOD_DARK, OUT);
    c.oPoly([[8, 22], [52, 22], [58, 26], [44, 30], [44, 36], [20, 36], [20, 30], [12, 28]], hex("#5c636a"), OUT);
    c.rect(12, 22, 40, 2, hex("#868e96"));
    line(c, 40, 14, 50, 22, 3, WOOD);
    c.oRect(34, 10, 10, 6, hex("#868e96"), OUT);
    return c;
};

const drawSign = () => {
    const c = new Canvas(48, 64);
    shadow(c, 24, 58, 12, 3);
    c.oRect(22, 22, 4, 36, WOOD_DARK, OUT);
    c.oPoly([[6, 12], [38, 12], [44, 20], [38, 28], [6, 28]], WOOD, OUT);
    for (const y of [17, 22]) c.rect(10, y, 22, 1, shade(WOOD, 0.65));
    return c;
};

const drawLamp = () => {
    const c = new Canvas(32, 96);
    shadow(c, 16, 90, 9, 3);
    c.oRect(14, 22, 4, 68, hex("#3d3d45"), OUT);
    c.oRect(10, 86, 12, 4, hex("#3d3d45"), OUT);
    c.ellipse(16, 16, 12, 12, hex("#ffe066", 0.25));
    c.oPoly([[9, 8], [23, 8], [21, 22], [11, 22]], hex("#ffe8a3"), OUT);
    c.oPoly([[7, 8], [16, 2], [25, 8]], hex("#3d3d45"), OUT);
    return c;
};

const drawBarrel = () => {
    const c = new Canvas(40, 48);
    shadow(c, 20, 44, 15, 4);
    c.oEllipse(20, 38, 14, 5, WOOD, OUT);
    c.rect(6, 12, 28, 26, WOOD);
    c.ellipse(20, 12, 14, 5, shade(WOOD, 1.2));
    c.ellipse(20, 12, 11, 3.5, WOOD_DARK);
    for (const y of [18, 31]) c.rect(6, y, 28, 2, hex("#5c636a"));
    for (const x of [6, 33]) c.rect(x, 12, 1, 26, OUT);
    return c;
};

const drawCrate = () => {
    const c = new Canvas(44, 44);
    shadow(c, 22, 40, 18, 4);
    c.oRect(6, 10, 32, 28, hex("#b08050"), OUT);
    c.rect(6, 10, 32, 3, hex("#c8996a"));
    line(c, 8, 12, 36, 36, 2, hex("#8a5f37"));
    line(c, 36, 12, 8, 36, 2, hex("#8a5f37"));
    return c;
};

const drawFence = () => {
    const c = new Canvas(64, 48);
    shadow(c, 32, 42, 30, 3);
    for (const x of [6, 30, 54]) {
        c.oRect(x, 12, 5, 30, WOOD, OUT);
        c.oPoly([[x, 12], [x + 2.5, 8], [x + 5, 12]], WOOD, OUT);
    }
    for (const y of [18, 30]) c.oRect(2, y, 60, 4, shade(WOOD, 1.1), OUT);
    return c;
};

const drawMossTree = () => {
    const c = new Canvas(104, 140);
    shadow(c, 52, 131, 32, 8);
    c.oRect(44, 88, 16, 44, hex("#4a3426"), OUT);
    c.rect(47, 90, 4, 40, hex("#5e4432"));
    c.rect(52, 100, 6, 10, hex("#6a9a4a"));
    const blobs = [[52, 62, 36], [28, 78, 22], [76, 78, 22], [52, 32, 26], [32, 46, 20], [72, 46, 20]];
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r + 1.5, r + 1.5, hex("#14261a")));
    blobs.forEach(([x, y, r]) => c.ellipse(x, y, r, r, hex("#2f5a37")));
    blobs.forEach(([x, y, r]) => c.ellipse(x - r * 0.3, y - r * 0.3, r * 0.5, r * 0.45, hex("#457a45", 0.85)));
    const rnd = makeRng(41);
    for (let i = 0; i < 10; i++) {
        const x = 24 + rnd() * 56;
        line(c, x, 70 + rnd() * 10, x + (rnd() - 0.5) * 4, 92 + rnd() * 10, 1, hex("#7fae5c", 0.9));
    }
    return c;
};

const drawDeadTree = () => {
    const c = new Canvas(80, 120);
    shadow(c, 40, 113, 22, 6);
    const BARK = hex("#5b4a3e");
    c.oPoly([[32, 112], [36, 50], [44, 50], [50, 112]], BARK, OUT);
    for (const [x0, y0, x1, y1, w] of [[38, 64, 16, 36, 4], [42, 58, 64, 30, 4], [40, 52, 38, 14, 4], [22, 44, 12, 40, 2], [58, 38, 70, 34, 2]]) {
        line(c, x0, y0, x1, y1, w + 2, OUT);
        line(c, x0, y0, x1, y1, w, BARK);
    }
    c.oEllipse(42, 84, 3, 4, hex("#2a211b"), OUT);
    return c;
};

const drawMushrooms = () => {
    const c = new Canvas(56, 44);
    shadow(c, 28, 38, 22, 4);
    for (const [x, y, r, col] of [[18, 30, 9, "#c44536"], [36, 26, 11, "#d9a441"], [28, 36, 6, "#c44536"]]) {
        c.oRect(x - 2, y, 4, 8, hex("#efe6d2"), OUT);
        c.oEllipse(x, y, r, r * 0.6, hex(col), OUT);
        c.ellipse(x - r * 0.3, y - r * 0.2, 1.5, 1.2, hex("#ffffff"));
        c.ellipse(x + r * 0.3, y - r * 0.1, 1.2, 1, hex("#ffffff"));
    }
    return c;
};

const drawPurpleCrystal = () => {
    const c = new Canvas(56, 80);
    shadow(c, 28, 72, 20, 5);
    c.ellipse(28, 44, 26, 30, hex("#b197fc", 0.18));
    const shard = (pts, k) => c.oPoly(pts, shade(hex("#7048e8"), k), hex("#21173a"));
    shard([[14, 68], [10, 40], [18, 30], [24, 66]], 1.1);
    shard([[36, 68], [40, 36], [48, 44], [44, 70]], 0.9);
    shard([[20, 70], [22, 22], [30, 6], [38, 24], [36, 70]], 1);
    c.poly([[23, 22], [30, 8], [30, 60]], hex("#b197fc", 0.9));
    c.rect(26, 18, 2, 6, hex("#ffffff"));
    return c;
};

/** 포탈: 빛나는 고리가 돌고, 가운데 빛이 일렁임 (8장) */
const drawPortal = (t) => {
    const W = 72, H = 104;
    const c = new Canvas(W, H);
    const cx = 36, cy = 52;
    c.ellipse(cx, 96, 30, 7, hex("#4cc9f0", 0.35));
    c.ellipse(cx, cy, 28, 44, hex("#4cc9f0", 0.18));
    c.ellipse(cx, cy, 22, 38, hex("#7fdbff", 0.25 + 0.1 * Math.sin(t / 8 * Math.PI * 2)));
    c.ellipse(cx, cy, 14, 28, hex("#d0f4ff", 0.35));
    for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2 + t / 8 * Math.PI * 2 * 0.25;
        const x = cx + Math.cos(a) * 26, y = cy + Math.sin(a) * 42;
        const bright = (i + t * 2) % 8 < 3;
        c.rect(x - 1.5, y - 1.5, 3, 3, hex(bright ? "#ffffff" : "#4cc9f0", bright ? 1 : 0.85));
    }
    const rnd = makeRng(5);
    for (let i = 0; i < 8; i++) {
        const x = cx - 16 + rnd() * 32, y = 90 - ((rnd() * 80 + t * 10) % 80);
        c.rect(x, y, 2, 2, hex("#ffffff", 0.9));
    }
    return c;
};

export const WORLD_OBJECTS = {
    house_red: drawHouse("#b5533c", "#efe1c6"),
    house_blue: drawHouse("#3d6fa8", "#e8dcc8"),
    well: drawWell,
    stall: drawStall,
    anvil: drawAnvil,
    sign: drawSign,
    lamp: drawLamp,
    barrel: drawBarrel,
    crate: drawCrate,
    fence: drawFence,
    moss_tree: drawMossTree,
    dead_tree: drawDeadTree,
    mushrooms: drawMushrooms,
    crystal_purple: drawPurpleCrystal,
};

export const makePortalSheet = () => {
    const n = 8, W = 72, H = 104;
    const sheet = new Canvas(W * n, H);
    const frames = {};
    const names = [];
    for (let i = 0; i < n; i++) {
        sheet.blit(drawPortal(i), i * W, 0);
        const name = `portal${i}`;
        frames[name] = frameEntry(i * W, 0, W, H);
        names.push(name);
    }
    return { sheet, frames, animations: { portal: names } };
};
