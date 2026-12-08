/**
 * 아이템 아이콘 (32x32). items/items.png + items/items.json
 * 프레임 이름은 icon_<아이콘 이름> 이고, manifest.json 의 items.list.<아이템>.icon 이 아이콘 이름을 가리킵니다.
 */
import { Canvas, frameEntry, hex, line, shade } from "./core.mjs";

export const ICON = 32;
const COLUMNS = 8;
const OUT = hex("#1e1a26");
const WHITE = hex("#ffffff");

/** 위쪽 반타원 꼭짓점 (cy 가 밑변) */
const dome = (cx, cy, rx, ry, n = 16) => Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI + i / n * Math.PI;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
});

const thick = (c, pts, w, color) => {
    for (let i = 0; i < pts.length - 1; i++) line(c, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, color);
};

/** 검·단검: 왼쪽 아래 손잡이 → 오른쪽 위 칼끝 */
const blade = ({ length, width, metal, guard, grip, pommel = guard, crystal = false }) => () => {
    const c = new Canvas(ICON, ICON);
    const bx = 11, by = 21;                       // 날 시작
    const tx = bx + length * 0.7, ty = by - length * 0.7;
    // 손잡이
    line(c, 5, 27, bx, by, 5, OUT);
    line(c, 5, 27, bx, by, 3, hex(grip));
    c.oEllipse(5, 27, 2, 2, hex(pommel), OUT);
    // 날
    line(c, bx, by, tx, ty, width + 2, OUT);
    line(c, bx, by, tx, ty, width, hex(metal));
    line(c, bx + 1, by - 2, tx - 1, ty, 1, crystal ? WHITE : shade(hex(metal), 1.3));
    if (crystal) {
        for (let i = 0.25; i < 1; i += 0.3) c.blend(bx + (tx - bx) * i, by + (ty - by) * i, hex("#ffffff", 0.9));
    }
    // 코등이
    line(c, bx - 4, by - 4, bx + 4, by + 4, 4, OUT);
    line(c, bx - 4, by - 4, bx + 4, by + 4, 2, hex(guard));
    return c;
};

/** 창: 왼쪽 아래 → 오른쪽 위로 긴 자루와 창날 */
const spear = ({ shaft, metal, band, crystal = false, wings = false }) => () => {
    const c = new Canvas(ICON, ICON);
    const bx = 4, by = 28, tx = 22, ty = 10;
    line(c, bx, by, tx, ty, 4, OUT);
    line(c, bx, by, tx, ty, 2, hex(shaft));
    // 창날
    c.oPoly([[19, 9], [29, 3], [23, 13]], hex(metal), OUT);
    line(c, 21, 10, 27, 5, 1, crystal ? WHITE : shade(hex(metal), 1.3));
    if (wings) {
        c.oPoly([[18, 10], [17, 6], [21, 9]], hex(metal), OUT);
        c.oPoly([[22, 14], [26, 15], [23, 11]], hex(metal), OUT);
    }
    // 띠
    line(c, 18, 12, 21, 15, 3, OUT);
    line(c, 18, 12, 21, 15, 1.5, hex(band));
    c.oEllipse(bx, by, 1.6, 1.6, hex(band), OUT);
    if (crystal) for (const [x, y] of [[25, 6], [22, 9]]) c.blend(x, y, hex("#ffffff", 0.9));
    return c;
};

const bow = ({ wood, wrap, recurve = false, crystal = null }) => () => {
    const c = new Canvas(ICON, ICON);
    // 왼쪽 위 → 오른쪽 아래 대각선으로 놓인 활
    const arc = [];
    for (let i = 0; i <= 12; i++) {
        const t = i / 12 * 2 - 1;                          // -1 ~ 1
        const along = t * 13;
        const bulge = (1 - t * t) * 7 - (recurve ? (Math.abs(t) > 0.8 ? (Math.abs(t) - 0.8) * 10 : 0) : 0);
        arc.push([16 + along * 0.7 - bulge * 0.7, 16 + along * 0.7 + bulge * 0.7]);
    }
    const end1 = arc[0], end2 = arc[arc.length - 1];
    line(c, end1[0], end1[1], end2[0], end2[1], 1, hex("#e9ecef"));
    thick(c, arc, 4, OUT);
    thick(c, arc, 2, hex(wood));
    const mid = arc[6];
    c.oRect(mid[0] - 2, mid[1] - 2, 4, 4, hex(wrap), OUT);
    if (crystal) {
        for (const p of [arc[0], arc[12]]) c.oPoly([[p[0], p[1] - 3], [p[0] + 2, p[1]], [p[0], p[1] + 3], [p[0] - 2, p[1]]], hex(crystal), OUT);
    }
    return c;
};

const pouch = ({ cloth, tie, gems }) => () => {
    const c = new Canvas(ICON, ICON);
    c.ellipse(16, 29, 10, 2, [0, 0, 0, 0.25]);
    c.oEllipse(16, 20, 10, 9, hex(cloth), OUT);
    c.ellipse(13, 17, 4, 3, shade(hex(cloth), 1.2));
    c.oPoly([[10, 11], [22, 11], [19, 14], [13, 14]], shade(hex(cloth), 0.85), OUT);
    c.rect(11, 13, 10, 2, hex(tie));
    gems.forEach((g, i) => {
        const x = 12 + i * 4, y = 8 - (i % 2) * 2;
        c.oPoly([[x, y - 3], [x + 2, y], [x, y + 3], [x - 2, y]], hex(g), OUT);
        c.blend(x - 1, y - 1, WHITE);
    });
    return c;
};

/** 손종: 위의 나무 손잡이, 아래로 퍼지는 종, 테두리 띠, 추, 손잡이에 묶은 리본 */
const handbell = ({ metal, handle, ribbon, crystal = false }) => () => {
    const c = new Canvas(ICON, ICON);
    const M = hex(metal), R = hex(ribbon);
    c.ellipse(16, 30, 10, 1.6, [0, 0, 0, 0.25]);
    // 손잡이
    c.oRect(14, 2, 4, 9, hex(handle), OUT);
    c.rect(15, 3, 1, 7, shade(hex(handle), 1.3));
    // 추 (종 입구 아래로 보임)
    c.oEllipse(16, 27, 2.2, 2.2, shade(M, 0.55), OUT);
    // 종
    c.oPoly([[16, 9], [20, 11], [21, 17], [25, 23], [7, 23], [11, 17], [12, 11]], M, OUT);
    c.poly([[17, 11], [20, 12], [21, 17], [24, 22], [19, 22]], shade(M, 0.8));
    line(c, 12.5, 12.5, 10, 20, 1.5, crystal ? WHITE : shade(M, 1.35));
    // 테두리 띠
    c.oRect(6, 23, 20, 2, shade(M, 0.7), OUT);
    c.rect(7, 23, 18, 1, shade(M, 1.15));
    // 리본
    c.oPoly([[16, 11], [9, 8], [10, 13]], R, OUT);
    c.oPoly([[16, 11], [23, 8], [22, 13]], R, OUT);
    c.oRect(15, 10, 2, 2, shade(R, 0.75), OUT);
    if (crystal) {
        for (const [x, y] of [[23, 14], [26, 18]]) {
            c.rect(x - 1, y, 3, 1, WHITE);
            c.rect(x, y - 1, 1, 3, WHITE);
        }
        c.blend(14, 19, hex("#ffffff", 0.9));
    }
    return c;
};

const helm = ({ style, color, trim }) => () => {
    const c = new Canvas(ICON, ICON);
    const C = hex(color), T = hex(trim);
    if (style === "hood") {
        c.oPoly([[16, 3], [27, 16], [26, 27], [6, 27], [5, 16]], C, OUT);
        c.oEllipse(16, 19, 7, 7, hex("#2b2420"), OUT);
        c.poly([[16, 4], [7, 16], [9, 16]], shade(C, 1.2));
        c.rect(6, 25, 20, 2, T);
    } else if (style === "hat") {
        c.oEllipse(16, 22, 14, 5, shade(C, 0.85), OUT);
        c.oEllipse(16, 15, 9, 9, C, OUT);
        c.rect(7, 18, 18, 3, T);
        c.ellipse(13, 11, 3, 2.5, shade(C, 1.25));
        c.rect(5, 22, 22, 1, shade(C, 0.7));
    } else {
        c.oPoly(dome(16, 18, 11, 13), C, OUT);
        c.oRect(5, 17, 22, 4, shade(C, 0.8), OUT);
        c.oRect(14, 21, 4, 7, shade(C, 0.8), OUT);
        c.ellipse(12, 11, 4, 3, shade(C, 1.3));
        c.oPoly([[15, 6], [17, 6], [16, 1]], T, OUT);
        for (const x of [8, 24]) c.rect(x, 18, 1, 1, T);
    }
    return c;
};

const torso = ({ style, color, trim }) => () => {
    const c = new Canvas(ICON, ICON);
    const C = hex(color), T = hex(trim);
    const body = [[9, 4], [13, 6], [19, 6], [23, 4], [29, 10], [26, 15], [23, 13], [23, 29], [9, 29], [9, 13], [6, 15], [3, 10]];
    c.oPoly(body, C, OUT);
    c.poly([[13, 6], [16, 11], [19, 6]], shade(C, 0.6));
    if (style === "tunic") {
        c.rect(9, 20, 14, 2, T);
        c.rect(15, 20, 2, 2, hex("#e9c46a"));
    } else if (style === "leather") {
        for (const y of [12, 17, 22]) c.rect(10, y, 12, 1, shade(C, 0.7));
        c.rect(15, 8, 2, 21, T);
        for (const y of [10, 15, 20, 25]) c.rect(15, y, 2, 1, hex("#e9c46a"));
    } else {
        for (let y = 8; y < 29; y += 2)
            for (let x = 9 + (y % 4 ? 1 : 0); x < 23; x += 2) c.blend(x, y, shade(C, 1.35));
        c.rect(9, 27, 14, 2, T);
    }
    c.rect(10, 7, 2, 8, shade(C, 1.2));
    return c;
};

const glove = ({ color, cuff }) => () => {
    const c = new Canvas(ICON, ICON);
    const C = hex(color);
    c.oPoly([[9, 16], [9, 8], [12, 6], [14, 8], [15, 5], [18, 5], [19, 8], [21, 6], [24, 8], [24, 18], [28, 14], [30, 17], [24, 24], [11, 24]], C, OUT);
    for (const x of [14, 19]) c.rect(x, 9, 1, 6, shade(C, 0.7));
    c.oRect(10, 23, 14, 5, hex(cuff), OUT);
    c.rect(11, 9, 2, 6, shade(C, 1.25));
    return c;
};

const boot = ({ color, sole }) => () => {
    const c = new Canvas(ICON, ICON);
    const C = hex(color);
    c.oPoly([[9, 4], [19, 4], [19, 18], [28, 21], [28, 26], [9, 26]], C, OUT);
    c.oRect(9, 26, 19, 3, hex(sole), OUT);
    c.oRect(8, 4, 12, 3, shade(C, 0.8), OUT);
    c.rect(11, 8, 2, 12, shade(C, 1.25));
    for (const y of [10, 14]) c.rect(14, y, 4, 1, shade(C, 0.65));
    return c;
};

const belt = ({ color, buckle }) => () => {
    const c = new Canvas(ICON, ICON);
    const C = hex(color);
    const pts = [];
    for (let i = 0; i <= 32; i++) {
        const a = i / 32 * Math.PI * 2;
        pts.push([16 + Math.cos(a) * 12, 16 + Math.sin(a) * 7]);
    }
    thick(c, pts.slice(16), 7, OUT);      // 뒤쪽
    thick(c, pts.slice(16), 5, shade(C, 0.75));
    thick(c, pts.slice(0, 17), 7, OUT);   // 앞쪽
    thick(c, pts.slice(0, 17), 5, C);
    thick(c, pts.slice(2, 15).map(([x, y]) => [x, y - 1]), 1, shade(C, 1.3));
    c.oRect(12, 19, 8, 7, hex(buckle), OUT);
    c.rect(14, 21, 4, 3, C);
    return c;
};

const ring = ({ metal, gem }) => () => {
    const c = new Canvas(ICON, ICON);
    const M = hex(metal);
    const pts = [];
    for (let i = 0; i <= 32; i++) {
        const a = i / 32 * Math.PI * 2;
        pts.push([16 + Math.cos(a) * 8, 19 + Math.sin(a) * 7]);
    }
    thick(c, pts, 5, OUT);
    thick(c, pts, 3, M);
    thick(c, pts.slice(18, 28), 1, shade(M, 1.4));
    c.oPoly([[16, 6], [21, 11], [16, 15], [11, 11]], hex(gem), OUT);
    c.poly([[16, 7], [13, 11], [16, 11]], shade(hex(gem), 1.4));
    return c;
};

const amulet = ({ chain, pendant, kind }) => () => {
    const c = new Canvas(ICON, ICON);
    const pts = [];
    for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        pts.push([5 + t * 22, 4 + Math.sin(t * Math.PI) * 13]);
    }
    thick(c, pts, 1.5, hex(chain));
    if (kind === "wood") {
        c.oEllipse(16, 22, 6, 7, hex(pendant), OUT);
        c.ellipse(16, 22, 3, 4, shade(hex(pendant), 0.75));
        line(c, 14, 19, 18, 25, 1, hex("#e9c46a"));
    } else {
        c.oPoly([[16, 15], [21, 21], [16, 30], [11, 21]], hex(pendant), OUT);
        c.poly([[16, 16], [12, 21], [16, 21]], shade(hex(pendant), 1.4));
        c.blend(14, 19, WHITE);
    }
    return c;
};

const potion = ({ liquid, big }) => () => {
    const c = new Canvas(ICON, ICON);
    const r = big ? 10 : 8;
    const cy = big ? 20 : 22;
    c.ellipse(16, 30, r, 1.5, [0, 0, 0, 0.25]);
    c.oRect(13, cy - r - 7, 6, 8, hex("#dfe7ee", 0.9), OUT);
    c.oEllipse(16, cy, r, r, hex("#dfe7ee", 0.55), OUT);
    c.ellipse(16, cy + 2, r - 1, r - 3, hex(liquid));
    c.ellipse(16, cy - 1, r - 2, 2, shade(hex(liquid), 1.35));
    c.oRect(12, cy - r - 10, 8, 4, hex("#a0743f"), OUT);
    c.ellipse(12, cy - 3, 2, 3, hex("#ffffff", 0.7));
    return c;
};

const gel = () => {
    const c = new Canvas(ICON, ICON);
    c.oEllipse(16, 20, 11, 8, hex("#7bd389", 0.95), OUT);
    c.oEllipse(22, 12, 5, 4, hex("#7bd389", 0.95), OUT);
    c.ellipse(13, 17, 4, 2.5, hex("#ffffff", 0.6));
    c.ellipse(17, 22, 5, 3, hex("#4fb06a", 0.8));
    return c;
};

const shell = () => {
    const c = new Canvas(ICON, ICON);
    const S = hex("#8d7b68");
    c.oPoly([[4, 24], [8, 10], [16, 5], [24, 10], [28, 24], [16, 28]], S, OUT);
    for (const x of [10, 16, 22]) line(c, 16, 27, x, 8, 1, shade(S, 0.7));
    c.ellipse(12, 13, 3, 2, shade(S, 1.3));
    c.oEllipse(25, 25, 3, 2, hex("#e07a5f"), OUT);
    return c;
};

const wing = () => {
    const c = new Canvas(ICON, ICON);
    const W = hex("#4a3470");
    c.oPoly([[4, 8], [28, 6], [26, 14], [22, 12], [20, 20], [15, 16], [11, 26], [8, 18]], W, OUT);
    for (const [x, y] of [[22, 12], [15, 16], [8, 18]]) line(c, 4, 8, x, y, 1, shade(W, 1.4));
    return c;
};

const mushroomCap = () => {
    const c = new Canvas(ICON, ICON);
    const R = hex("#c44536");
    c.oRect(13, 18, 6, 10, hex("#efe6d2"), OUT);
    c.oPoly(dome(16, 17, 13, 11), R, OUT);
    c.oRect(4, 15, 24, 3, shade(R, 0.75), OUT);
    for (const [x, y] of [[10, 11], [18, 9], [23, 13], [14, 14]]) c.ellipse(x, y, 1.6, 1.4, hex("#ffffff"));
    for (const [x, y] of [[8, 10], [16, 6], [24, 10]]) c.oPoly([[x - 2, y + 1], [x, y - 5], [x + 2, y + 1]], hex("#efe6d2"), OUT);
    return c;
};

const fang = () => {
    const c = new Canvas(ICON, ICON);
    const pts = [];
    for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push([9 + t * 14 + Math.sin(t * Math.PI) * 3, 5 + t * 22]);
    }
    for (let i = 0; i < pts.length; i++) {
        const w = 8 * (1 - i / pts.length) + 1;
        c.oEllipse(pts[i][0], pts[i][1], w / 2, w / 2, hex("#f1ede4"), OUT);
    }
    for (let i = 0; i < pts.length; i++) {
        const w = 8 * (1 - i / pts.length) + 1;
        c.ellipse(pts[i][0], pts[i][1], w / 2, w / 2, hex("#f1ede4"));
    }
    line(c, 8, 7, 15, 17, 1, hex("#ffffff"));
    c.oRect(6, 3, 8, 4, hex("#8b5a2b"), OUT);
    return c;
};

const core = () => {
    const c = new Canvas(ICON, ICON);
    c.ellipse(16, 16, 13, 13, hex("#b197fc", 0.25));
    c.oPoly([[16, 3], [26, 12], [22, 28], [10, 28], [6, 12]], hex("#7048e8"), OUT);
    c.poly([[16, 4], [7, 12], [16, 14]], hex("#b197fc"));
    c.poly([[16, 14], [25, 12], [21, 27]], hex("#5f3dc4"));
    c.rect(11, 9, 2, 2, WHITE);
    return c;
};

const scroll = () => {
    const c = new Canvas(ICON, ICON);
    const P = hex("#f1e3c2");
    c.oRect(7, 8, 18, 16, P, OUT);
    c.oEllipse(7, 16, 3, 9, shade(P, 0.85), OUT);
    c.oEllipse(25, 16, 3, 9, shade(P, 0.85), OUT);
    for (const y of [12, 15, 18]) c.rect(10, y, 11, 1, hex("#9c8a6a"));
    c.oRect(14, 14, 4, 5, hex("#4cc9f0"), OUT);
    c.rect(15, 20, 2, 7, hex("#e63946"));
    return c;
};

const coins = () => {
    const c = new Canvas(ICON, ICON);
    const G = hex("#f2c94c");
    for (const [x, y] of [[11, 24], [21, 24], [16, 20], [11, 18], [21, 17], [16, 13]]) {
        c.oEllipse(x, y, 6, 3, shade(G, 0.8), OUT);
        c.ellipse(x, y - 1, 6, 2.5, G);
        c.rect(x - 2, y - 2, 3, 1, shade(G, 1.25));
    }
    return c;
};

const METAL = { bronze: "#c08a52", iron: "#9aa3ab", steel: "#cbd3da", silver: "#e3e8ee", crystal: "#a5d8ff" };

/** 아이콘 이름 → 그리기 함수 (순서대로 시트에 놓임) */
export const ITEM_ICONS = {
    spear_squire: spear({ shaft: "#a0743f", metal: METAL.iron, band: "#6b4423" }),
    spear_order: spear({ shaft: "#5a3a22", metal: METAL.silver, band: "#4dabf7", wings: true }),
    spear_crystal: spear({ shaft: "#4a3470", metal: METAL.crystal, band: "#b197fc", crystal: true, wings: true }),
    dagger_old: blade({ length: 13, width: 3, metal: METAL.bronze, guard: "#8b5a2b", grip: "#6b4226" }),
    dagger_steel: blade({ length: 14, width: 3, metal: METAL.steel, guard: "#e9c46a", grip: "#3a3a44" }),
    dagger_crystal: blade({ length: 15, width: 3, metal: METAL.crystal, guard: "#b197fc", grip: "#4a3470", crystal: true }),
    sword_practice: blade({ length: 19, width: 4, metal: METAL.iron, guard: "#8b5a2b", grip: "#6b4226" }),
    sword_knight: blade({ length: 21, width: 4, metal: METAL.silver, guard: "#e9c46a", grip: "#a83232" }),
    sword_crystal: blade({ length: 22, width: 5, metal: METAL.crystal, guard: "#b197fc", grip: "#4a3470", crystal: true }),
    bow_wood: bow({ wood: "#a0743f", wrap: "#e9ecef" }),
    bow_hunter: bow({ wood: "#6b4226", wrap: "#5d7f3a", recurve: true }),
    bow_crystal: bow({ wood: "#5f3dc4", wrap: "#a5d8ff", recurve: true, crystal: "#a5d8ff" }),
    pouch_cloth: pouch({ cloth: "#c9b48a", tie: "#7a5230", gems: ["#4cc9f0"] }),
    pouch_silver: pouch({ cloth: "#6a4c93", tie: "#e3e8ee", gems: ["#f06ba8", "#47d18c"] }),
    pouch_crystal: pouch({ cloth: "#3b2a5c", tie: "#a5d8ff", gems: ["#a5d8ff", "#b197fc", "#a5d8ff"] }),
    bell_brass: handbell({ metal: "#c08a52", handle: "#8b5a2b", ribbon: "#e63946" }),
    bell_silver: handbell({ metal: METAL.silver, handle: "#5a3a22", ribbon: "#4dabf7" }),
    bell_crystal: handbell({ metal: METAL.crystal, handle: "#4a3470", ribbon: "#b197fc", crystal: true }),
    hood_cloth: helm({ style: "hood", color: "#7a8f5a", trim: "#5a6b40" }),
    hat_leather: helm({ style: "hat", color: "#8b5a2b", trim: "#5a3a22" }),
    helm_iron: helm({ style: "helm", color: "#9aa3ab", trim: "#d94848" }),
    tunic_travel: torso({ style: "tunic", color: "#2f6db5", trim: "#6b4423" }),
    armor_leather: torso({ style: "leather", color: "#8b5a2b", trim: "#5a3a22" }),
    armor_chain: torso({ style: "chain", color: "#7d868f", trim: "#a83232" }),
    gloves_cloth: glove({ color: "#d9d4c7", cuff: "#9c8a6a" }),
    gloves_leather: glove({ color: "#8b5a2b", cuff: "#5a3a22" }),
    shoes_cloth: boot({ color: "#b5a27a", sole: "#5a4a3a" }),
    boots_leather: boot({ color: "#7a4a26", sole: "#3e2a1a" }),
    belt_rope: belt({ color: "#c9b48a", buckle: "#8b5a2b" }),
    belt_leather: belt({ color: "#6b4226", buckle: "#e9c46a" }),
    ring_copper: ring({ metal: "#c97b48", gem: "#e63946" }),
    ring_silver: ring({ metal: "#dde3ea", gem: "#4cc9f0" }),
    charm_wood: amulet({ chain: "#a0743f", pendant: "#a0743f", kind: "wood" }),
    necklace_crystal: amulet({ chain: "#e9c46a", pendant: "#b197fc", kind: "crystal" }),
    potion_hp_s: potion({ liquid: "#e63946", big: false }),
    potion_hp: potion({ liquid: "#e63946", big: true }),
    potion_cp_s: potion({ liquid: "#f08c00", big: false }),
    potion_cp: potion({ liquid: "#f08c00", big: true }),
    gel_jelly: gel,
    shell_crab: shell,
    wing_bat: wing,
    cap_mushroom: mushroomCap,
    fang_wolf: fang,
    core_golem: core,
    scroll_return: scroll,
    gold: coins,
};

export const makeItemSheet = () => {
    const names = Object.keys(ITEM_ICONS);
    const rows = Math.ceil(names.length / COLUMNS);
    const sheet = new Canvas(COLUMNS * ICON, rows * ICON);
    const frames = {};
    names.forEach((name, i) => {
        const x = (i % COLUMNS) * ICON, y = Math.floor(i / COLUMNS) * ICON;
        sheet.blit(ITEM_ICONS[name](), x, y);
        frames[`icon_${name}`] = frameEntry(x, y, ICON, ICON);
    });
    return { sheet, frames };
};
