/**
 * 숲의 몬스터: 가시 버섯, 이끼 늑대, 수정 골렘(우두머리). 오른쪽을 보는 모습.
 */
import { Canvas, hex, line, shade } from "./core.mjs";

const OUT = hex("#1e1a26");

/** 가시 버섯: squash 눌림, hop 뜀 */
export const drawMushroom = (squash, hop) => {
    const c = new Canvas(56, 56);
    c.ellipse(28, 51, 15 - hop / 2, 4, [0, 0, 0, 0.3]);
    const by = 48 - hop;
    const STEM = hex("#efe6d2"), CAP = hex("#c44536");
    c.oEllipse(28, by - 8, 9 * (1 + squash), 10 * (1 - squash), STEM, OUT);
    c.rect(30, by - 12, 2, 3, hex("#1b1b1b"));
    c.rect(35, by - 12, 2, 3, hex("#1b1b1b"));
    c.rect(31, by - 6, 5, 1, hex("#8a4a3a"));
    const capY = by - 20 + squash * 6;
    for (const [x, y] of [[12, capY - 6], [22, capY - 14], [34, capY - 14], [44, capY - 6]]) {
        c.oPoly([[x - 3, y + 6], [x, y - 2], [x + 3, y + 6]], STEM, OUT);
    }
    const rx = 20 * (1 + squash * 0.5);
    const dome = Array.from({ length: 17 }, (_, i) => {
        const a = Math.PI + i / 16 * Math.PI;
        return [28 + Math.cos(a) * rx, capY + 5 + Math.sin(a) * 16];
    });
    c.oPoly(dome, CAP, OUT);
    c.oEllipse(28, capY + 5, rx - 1, 3, shade(CAP, 0.7), OUT);
    for (const [x, y, r] of [[20, capY - 4, 2.5], [32, capY - 6, 3], [40, capY - 1, 2], [26, capY + 1, 1.6]]) c.ellipse(x, y, r, r * 0.8, hex("#ffffff"));
    return c;
};

/** 이끼 늑대: step 다리 위치(0~3), bob 몸 높이 */
export const drawWolf = (step, bob) => {
    const c = new Canvas(80, 56);
    const FUR = hex("#5f6b63"), MOSS = hex("#6a9a4a"), BELLY = hex("#9aa59c");
    c.ellipse(40, 51, 26, 4.5, [0, 0, 0, 0.3]);
    const legs = [[24, [0, 2, 0, -2][step]], [32, [2, 0, -2, 0][step]], [50, [-2, 0, 2, 0][step]], [58, [0, -2, 0, 2][step]]];
    for (const [x, s] of legs) {
        line(c, x, 36 - bob, x + s, 49, 6, OUT);
        line(c, x, 36 - bob, x + s, 49, 4, shade(FUR, 0.85));
    }
    // 꼬리
    line(c, 16, 30 - bob, 6, 22 - bob + (step % 2) * 2, 7, OUT);
    line(c, 16, 30 - bob, 6, 22 - bob + (step % 2) * 2, 5, FUR);
    // 몸통
    c.oEllipse(40, 32 - bob, 24, 11, FUR, OUT);
    c.ellipse(42, 38 - bob, 16, 4, BELLY);
    for (const [x, y, r] of [[30, 23, 6], [40, 22, 7], [50, 24, 5]]) c.ellipse(x, y - bob, r, 3.5, MOSS);
    // 머리
    c.oEllipse(64, 26 - bob, 10, 9, FUR, OUT);
    c.oPoly([[68, 26 - bob], [79, 29 - bob], [78, 33 - bob], [68, 33 - bob]], FUR, OUT);
    c.rect(77, 29 - bob, 2, 2, OUT);
    c.oPoly([[58, 20 - bob], [60, 10 - bob], [65, 18 - bob]], FUR, OUT);
    c.oPoly([[64, 19 - bob], [68, 10 - bob], [70, 19 - bob]], FUR, OUT);
    c.rect(67, 23 - bob, 3, 2, hex("#ffd166"));
    c.rect(72, 33 - bob, 2, 2, hex("#ffffff"));
    return c;
};

/** 수정 골렘: step 걸음(0~3), glow 가슴 빛(0~1) */
export const drawGolem = (step, glow) => {
    const c = new Canvas(112, 112);
    const ROCK = hex("#6d6875"), ROCK_DARK = hex("#4a4552"), CRYSTAL = hex("#9775fa");
    c.ellipse(56, 106, 38, 7, [0, 0, 0, 0.35]);
    const lift = [0, 3, 0, -3][step];
    // 다리
    c.oRect(36, 76 + Math.max(0, lift), 16, 28 - Math.max(0, lift), ROCK_DARK, OUT);
    c.oRect(62, 76 + Math.max(0, -lift), 16, 28 - Math.max(0, -lift), ROCK_DARK, OUT);
    // 몸
    c.oPoly([[28, 40], [84, 36], [92, 64], [80, 84], [34, 86], [22, 62]], ROCK, OUT);
    c.poly([[30, 42], [56, 40], [50, 60], [28, 58]], shade(ROCK, 1.15));
    // 가슴 수정
    c.ellipse(58, 60, 14, 14, hex("#b197fc", 0.25 + glow * 0.35));
    c.oPoly([[58, 48], [66, 60], [58, 72], [50, 60]], CRYSTAL, OUT);
    c.poly([[58, 49], [52, 60], [58, 60]], hex("#d0bfff"));
    // 어깨 수정
    for (const [x, y, h] of [[32, 40, 18], [40, 36, 12], [80, 36, 20], [72, 34, 12]]) {
        c.oPoly([[x - 4, y + 2], [x, y - h], [x + 4, y + 2]], CRYSTAL, OUT);
        c.poly([[x - 3, y + 1], [x, y - h + 2], [x, y + 1]], hex("#d0bfff"));
    }
    // 팔
    const swing = [0, 2, 0, -2][step];
    c.oPoly([[20, 52], [30, 48], [32, 82 + swing], [16, 86 + swing]], ROCK_DARK, OUT);
    c.oPoly([[84, 48], [94, 52], [98, 86 - swing], [82, 82 - swing]], ROCK_DARK, OUT);
    c.oEllipse(24, 88 + swing, 9, 7, ROCK, OUT);
    c.oEllipse(90, 88 - swing, 9, 7, ROCK, OUT);
    // 머리
    c.oPoly([[46, 22], [68, 20], [72, 38], [44, 40]], ROCK, OUT);
    c.rect(62, 28, 6, 3, hex("#d0bfff"));
    c.rect(52, 28, 6, 3, hex("#d0bfff"));
    return c;
};
