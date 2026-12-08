/**
 * 마을(바람언덕 마을)과 숲(그늘 숲) 맵. Tiled .tmj 형식으로 만듭니다.
 * 타일 번호(T)와 타일셋 정보는 gen-placeholders.mjs 가 넘겨줍니다.
 */
import { makeRng } from "./core.mjs";

export const makeValueNoise = (rnd, cell, w, h) => {
    const gw = Math.ceil(w / cell) + 2, gh = Math.ceil(h / cell) + 2;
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

const props = (obj) => Object.entries(obj).map(([name, value]) => ({ name, type: typeof value === "number" ? "float" : "string", value }));

/** 맵 한 장을 칸 단위로 채워 가는 도구 */
export class MapBuilder {
    constructor({ width, height, tileW, tileH, seed, tileset }) {
        this.w = width;
        this.h = height;
        this.tileW = tileW;
        this.tileH = tileH;
        this.tileset = tileset;
        this.rnd = makeRng(seed);
        this.ground = new Array(width * height).fill(0);
        this.tags = new Array(width * height).fill(null);
        this.used = new Set();
        this.objects = [];
        this.nextId = 1;
    }

    idx(c, r) {
        return r * this.w + c;
    }

    inside(c, r) {
        return c >= 0 && r >= 0 && c < this.w && r < this.h;
    }

    set(c, r, tile, tag = null) {
        if (!this.inside(c, r)) return;
        this.ground[this.idx(c, r)] = tile;
        if (tag) this.tags[this.idx(c, r)] = tag;
    }

    tag(c, r) {
        return this.inside(c, r) ? this.tags[this.idx(c, r)] : "out";
    }

    isFree(c, r) {
        return this.inside(c, r) && !this.tags[this.idx(c, r)] && !this.used.has(this.idx(c, r));
    }

    /** 점 오브젝트 (픽셀 좌표) */
    point(type, x, y, { name = "", properties = null } = {}) {
        const obj = { id: this.nextId++, name, type, x: Math.round(x), y: Math.round(y), point: true, width: 0, height: 0, rotation: 0, visible: true };
        if (properties) obj.properties = props(properties);
        this.objects.push(obj);
        return obj;
    }

    /** 칸 가운데에 오브젝트 놓기. 이미 쓴 칸이면 false */
    place(type, c, r, { jitter = false, name = "", properties = null, reserve = [[0, 0]] } = {}) {
        if (!this.inside(c, r) || this.used.has(this.idx(c, r))) return false;
        reserve.forEach(([dc, dr]) => this.inside(c + dc, r + dr) && this.used.add(this.idx(c + dc, r + dr)));
        const jx = jitter ? Math.round((this.rnd() - 0.5) * 20) : 0;
        const jy = jitter ? Math.round((this.rnd() - 0.5) * 8) : 0;
        this.point(type, c * this.tileW + this.tileW / 2 + jx, r * this.tileH + this.tileH / 2 + jy, { name, properties });
        return true;
    }

    /** 칸들을 비워 둠 (나중에 아무것도 놓이지 않음) */
    reserve(c0, r0, c1, r1) {
        for (let r = r0; r <= r1; r++)
            for (let c = c0; c <= c1; c++) if (this.inside(c, r)) this.used.add(this.idx(c, r));
    }

    toTmj(properties) {
        const ts = this.tileset;
        return {
            compressionlevel: -1,
            type: "map",
            version: "1.10",
            tiledversion: "1.10.2",
            orientation: "orthogonal",
            renderorder: "right-down",
            infinite: false,
            width: this.w,
            height: this.h,
            tilewidth: this.tileW,
            tileheight: this.tileH,
            nextlayerid: 3,
            nextobjectid: this.nextId,
            properties: props(properties),
            layers: [
                { id: 1, name: "ground", type: "tilelayer", x: 0, y: 0, width: this.w, height: this.h, opacity: 1, visible: true, data: this.ground.map(t => t + 1) },
                { id: 2, name: "objects", type: "objectgroup", draworder: "topdown", x: 0, y: 0, opacity: 1, visible: true, objects: this.objects },
            ],
            tilesets: [ts],
        };
    }
}

// ---------------------------------------------------------------- 바람언덕 마을

export const TOWN_W = 36;
export const TOWN_H = 56;

/** 집이 차지하는 칸 (기준점 기준) */
const HOUSE_CELLS = [];
for (let dr = -3; dr <= 0; dr++) for (let dc = -1; dc <= 1; dc++) HOUSE_CELLS.push([dc, dr]);

export const makeTownMap = ({ T, tileW, tileH, tileset }) => {
    const b = new MapBuilder({ width: TOWN_W, height: TOWN_H, tileW, tileH, seed: 3141, tileset });
    const noise = makeValueNoise(b.rnd, 6, TOWN_W, TOWN_H);
    for (let r = 0; r < TOWN_H; r++)
        for (let c = 0; c < TOWN_W; c++) {
            const n = noise(c, r);
            let t = n < 0.4 ? T.grass : T["grass-light"];
            if (b.rnd() < 0.05) t = T["grass-flowers"];
            b.set(c, r, t);
        }

    // 길: 세로 길(가운데) + 가로 길, 광장
    for (let r = 3; r < TOWN_H - 3; r++) for (const c of [17, 18]) b.set(c, r, T.cobble, "road");
    for (let c = 2; c < TOWN_W - 1; c++) for (const r of [27, 28]) b.set(c, r, T.cobble, "road");
    for (let r = 20; r <= 36; r++) for (let c = 12; c <= 23; c++) b.set(c, r, T.cobble, "plaza");
    // 광장 테두리 화단
    for (const [c, r] of [[12, 20], [23, 20], [12, 36], [23, 36]]) b.set(c, r, T["grass-flowers"], "plaza");

    // 우물, 등불
    b.place("well", 18, 24, { reserve: [[0, 0], [-1, 0], [0, -1], [-1, -1]] });
    for (const [c, r] of [[13, 21], [22, 21], [13, 35], [22, 35]]) b.place("lamp", c, r);

    // 집
    for (const [type, c, r] of [["house_red", 7, 16], ["house_blue", 28, 16], ["house_blue", 7, 44], ["house_red", 28, 44], ["house_red", 7, 30]]) {
        b.place(type, c, r, { reserve: HOUSE_CELLS });
    }

    // 노점 (잡화상), 모루 (대장장이), 상자·통 (창고지기)
    b.place("stall", 25, 22, { reserve: [[0, 0], [-1, 0], [1, 0]] });
    b.place("anvil", 11, 32);
    for (const [type, c, r] of [["crate", 27, 34], ["barrel", 28, 34], ["crate", 28, 35], ["barrel", 26, 35]]) b.place(type, c, r, { jitter: true });
    for (const [type, c, r] of [["barrel", 10, 18], ["crate", 31, 18], ["barrel", 5, 46], ["crate", 30, 46]]) b.place(type, c, r, { jitter: true });

    // NPC
    b.place("npc", 15, 23, { name: "elder" });
    b.place("npc", 25, 24, { name: "merchant" });
    b.place("npc", 12, 33, { name: "smith" });
    b.place("npc", 25, 33, { name: "keeper" });

    // 동쪽 끝 포탈 → 초록 들판
    b.place("portal", 33, 27, { properties: { to: "meadow", spawn: "from_town" } });
    b.place("sign", 31, 25);
    b.point("spawn", 30 * tileW + tileW / 2, 28 * tileH, { name: "from_meadow" });
    b.point("spawn", 18 * tileW, 32 * tileH, { name: "default" });
    b.reserve(16, 30, 19, 34);

    // 울타리 (집 앞)
    for (const c of [4, 6, 8, 10]) b.place("fence", c, 50);
    for (const c of [25, 27, 29, 31]) b.place("fence", c, 50);

    // 가장자리 나무와 덤불
    for (let r = 0; r < TOWN_H; r++)
        for (let c = 0; c < TOWN_W; c++) {
            const edge = c < 2 || c >= TOWN_W - 2 || r < 3 || r >= TOWN_H - 3;
            if (edge && b.isFree(c, r) && b.rnd() < 0.55) b.place(b.rnd() < 0.5 ? "tree" : "pine", c, r, { jitter: true });
        }
    for (let i = 0, n = 0; i < 600 && n < 26; i++) {
        const c = Math.floor(b.rnd() * TOWN_W), r = Math.floor(b.rnd() * TOWN_H);
        if (b.isFree(c, r) && b.place(b.rnd() < 0.8 ? "bush" : "rock", c, r, { jitter: true })) n++;
    }

    return b.toTmj({ title: "바람언덕 마을", bgm: "town", safe: "true" });
};

// ---------------------------------------------------------------- 그늘 숲

export const FOREST_W = 56;
export const FOREST_H = 80;

export const makeForestMap = ({ T, tileW, tileH, tileset }) => {
    const b = new MapBuilder({ width: FOREST_W, height: FOREST_H, tileW, tileH, seed: 2718, tileset });
    const groundNoise = makeValueNoise(b.rnd, 6, FOREST_W, FOREST_H);
    const treeNoise = makeValueNoise(b.rnd, 8, FOREST_W, FOREST_H);
    for (let r = 0; r < FOREST_H; r++)
        for (let c = 0; c < FOREST_W; c++) {
            const n = groundNoise(c, r);
            b.set(c, r, n < 0.35 ? T["moss-dark"] : n < 0.7 ? T.moss : T["grass-dark"]);
        }

    // 진흙 길 (남쪽 포탈 → 북쪽 수정 빈터)
    const pathCenter = r => Math.round(28 + 7 * Math.sin(r / 9) + 3 * Math.sin(r / 4.1));
    for (let r = 14; r < FOREST_H; r++) {
        const cx = pathCenter(r);
        for (const c of [cx - 1, cx]) b.set(c, r, T.mud, "path");
    }

    // 수정 빈터 (우두머리 자리)
    const clearing = { c: 28, r: 12, rc: 10, rr: 9 };
    for (let r = 0; r < FOREST_H; r++)
        for (let c = 0; c < FOREST_W; c++) {
            const d = ((c - clearing.c) / clearing.rc) ** 2 + ((r - clearing.r) / clearing.rr) ** 2;
            if (d <= 1) b.set(c, r, T["crystal-floor"], "clearing");
            else if (d <= 1.35 && b.rnd() < 0.35) b.place("crystal_purple", c, r, { jitter: true });
        }

    // 포탈 → 초록 들판, 도착 지점
    const pr = FOREST_H - 4;
    b.place("portal", pathCenter(pr), pr, { properties: { to: "meadow", spawn: "from_forest" } });
    b.point("spawn", pathCenter(pr - 4) * tileW, (pr - 4) * tileH + tileH / 2, { name: "from_meadow" });
    b.point("spawn", pathCenter(pr - 4) * tileW, (pr - 4) * tileH + tileH / 2, { name: "default" });
    b.reserve(pathCenter(pr) - 3, pr - 7, pathCenter(pr) + 3, FOREST_H - 1);
    b.place("sign", pathCenter(pr - 6) + 2, pr - 6);

    // 몬스터 (나무보다 먼저 자리 잡기)
    const placeMonster = (type, count, where) => {
        for (let i = 0, n = 0; i < count * 200 && n < count; i++) {
            const c = 3 + Math.floor(b.rnd() * (FOREST_W - 6)), r = 3 + Math.floor(b.rnd() * (FOREST_H - 6));
            if (!where(c, r) || b.used.has(b.idx(c, r))) continue;
            b.place(type, c, r);
            n++;
        }
    };
    const open = (c, r) => !b.tags[b.idx(c, r)] || b.tags[b.idx(c, r)] === "path";
    b.place("golem", clearing.c, clearing.r);
    placeMonster("mushroom", 16, (c, r) => open(c, r) && r > 44 && r < pr - 6);
    placeMonster("wolf", 12, (c, r) => open(c, r) && r > 22 && r < 52);
    placeMonster("bat", 6, (c, r) => open(c, r) && r > 30 && r < pr - 8);

    // 숲 (가장자리는 빽빽하게)
    for (let r = 0; r < FOREST_H; r++)
        for (let c = 0; c < FOREST_W; c++) {
            if (!b.isFree(c, r)) continue;
            const edge = c < 2 || c >= FOREST_W - 2 || r < 2 || r >= FOREST_H - 2;
            const dense = treeNoise(c, r) > 0.55;
            if (edge ? b.rnd() < 0.7 : dense ? b.rnd() < 0.42 : b.rnd() < 0.04) {
                const k = b.rnd();
                b.place(k < 0.5 ? "moss_tree" : k < 0.85 ? "pine" : "dead_tree", c, r, { jitter: true });
            }
        }
    for (let i = 0, n = 0; i < 800 && n < 40; i++) {
        const c = Math.floor(b.rnd() * FOREST_W), r = Math.floor(b.rnd() * FOREST_H);
        if (b.isFree(c, r) && b.place(b.rnd() < 0.6 ? "mushrooms" : b.rnd() < 0.5 ? "bush" : "rock", c, r, { jitter: true })) n++;
    }

    return b.toTmj({ title: "그늘 숲", bgm: "forest" });
};
