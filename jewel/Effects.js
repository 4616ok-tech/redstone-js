import * as PIXI from "pixi.js";

/** "#ffd166" → 0xffd166 */
export const toColor = (value, fallback = 0xffffff) => {
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^#?[0-9a-f]{6}$/i.test(value)) return parseInt(value.replace("#", ""), 16);
    return fallback;
};

/**
 * @typedef {{ display?: PIXI.DisplayObject, update: (dt: number) => boolean }} EffectItem
 * update(dt) 는 초 단위 경과 시간을 받고, 계속 살아 있으면 true 를 돌려줍니다.
 */

/**
 * 전투 이펙트(베기, 폭발, 회복, 투사체, 떠오르는 숫자).
 * 그림 리소스 없이 PIXI.Graphics / PIXI.Text 로 그립니다.
 */
export default class Effects {
    constructor() {
        this.layer = new PIXI.Container();
        /** @type {EffectItem[]} */
        this.items = [];
    }

    /** @param {EffectItem} item */
    add(item) {
        if (item.display) this.layer.addChild(item.display);
        this.items.push(item);
        return item;
    }

    /** @param {number} dt 초 */
    update(dt) {
        // 갱신 중에 새로 추가된 이펙트(after 로 실행된 것 등)는 this.items 에 따로 모였다가 합쳐짐
        const current = this.items;
        this.items = [];
        const alive = current.filter(item => {
            const keep = item.update(dt);
            if (!keep && item.display) item.display.destroy({ children: true });
            return keep;
        });
        this.items = alive.concat(this.items);
    }

    clear() {
        this.items.forEach(item => item.display?.destroy({ children: true }));
        this.items = [];
    }

    /** 일정 시간 뒤에 실행 */
    after(seconds, fn) {
        let t = seconds;
        this.add({
            update: (dt) => {
                t -= dt;
                if (t > 0) return true;
                fn();
                return false;
            },
        });
    }

    /** 근접 공격 베기 (angle: 공격 방향, 라디안) */
    slash(x, y, angle, color = 0xffffff, size = 26) {
        const g = new PIXI.Graphics();
        g.lineStyle(6, toColor(color), 0.9);
        g.arc(0, 0, size, -0.9, 0.9);
        g.lineStyle(2, 0xffffff, 0.9);
        g.arc(0, 0, size - 2, -0.7, 0.7);
        g.position.set(x, y);
        g.rotation = angle;
        const life = 0.2;
        let t = 0;
        this.add({
            display: g,
            update: (dt) => {
                t += dt;
                const k = t / life;
                g.scale.set(0.7 + k * 0.5);
                g.alpha = 1 - k;
                return t < life;
            },
        });
    }

    /** 범위 폭발 (원 + 테두리가 퍼짐). 바닥에 깔리도록 세로를 눌러서 그림 */
    burst(x, y, radius, color = 0xffffff, life = 0.4) {
        const c = toColor(color);
        const g = new PIXI.Graphics();
        g.beginFill(c, 0.3);
        g.drawCircle(0, 0, radius);
        g.endFill();
        g.lineStyle(4, c, 0.95);
        g.drawCircle(0, 0, radius);
        g.position.set(x, y);
        let t = 0;
        this.add({
            display: g,
            update: (dt) => {
                t += dt;
                const k = Math.min(t / life, 1);
                const s = 0.3 + 0.7 * Math.sqrt(k);
                g.scale.set(s, s * 0.55);
                g.alpha = 1 - k * k;
                return t < life;
            },
        });
    }

    /** 범위 안에 화살(빗줄기)이 쏟아짐 */
    rain(x, y, radius, color = 0xffffff, count = 10) {
        const c = toColor(color);
        for (let i = 0; i < count; i++) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * radius;
            const px = x + Math.cos(a) * r;
            const py = y + Math.sin(a) * r * 0.55;
            const delay = Math.random() * 0.25;
            const g = new PIXI.Graphics();
            g.lineStyle(2, c, 1);
            g.moveTo(0, -18);
            g.lineTo(0, 0);
            g.visible = false;
            let t = -delay;
            this.add({
                display: g,
                update: (dt) => {
                    t += dt;
                    if (t < 0) return true;
                    const k = Math.min(t / 0.18, 1);
                    g.visible = true;
                    g.position.set(px - 10 * (1 - k), py - 70 * (1 - k));
                    g.alpha = k < 1 ? 1 : Math.max(0, 1 - (t - 0.18) / 0.15);
                    return t < 0.33;
                },
            });
        }
    }

    /** 회복 (초록 고리가 위로 떠오름) */
    heal(x, y, color = 0x80ed99) {
        const c = toColor(color);
        for (let i = 0; i < 6; i++) {
            const g = new PIXI.Graphics();
            g.beginFill(c, 0.95);
            g.drawRect(-1.5, -5, 3, 10);
            g.drawRect(-5, -1.5, 10, 3);
            g.endFill();
            const ox = (Math.random() - 0.5) * 36;
            const delay = i * 0.07;
            let t = -delay;
            g.visible = false;
            this.add({
                display: g,
                update: (dt) => {
                    t += dt;
                    if (t < 0) return true;
                    const k = t / 0.7;
                    g.visible = true;
                    g.position.set(x + ox, y - 10 - k * 50);
                    g.alpha = 1 - k;
                    return t < 0.7;
                },
            });
        }
        this.burst(x, y, 34, c, 0.45);
    }

    /**
     * 떠오르는 글자 (데미지 숫자, 안내 문구)
     * @param {{ size?: number, life?: number, rise?: number }} [options]
     */
    text(x, y, value, color = 0xffffff, { size = 16, life = 0.9, rise = 34 } = {}) {
        const label = new PIXI.Text(String(value), {
            fontFamily: "sans-serif",
            fontSize: size,
            fontWeight: "bold",
            fill: toColor(color),
            stroke: 0x000000,
            strokeThickness: 3,
        });
        label.anchor.set(0.5, 1);
        label.position.set(x, y);
        let t = 0;
        this.add({
            display: label,
            update: (dt) => {
                t += dt;
                const k = t / life;
                label.y = y - rise * Math.min(1, k * 1.6);
                label.alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
                return t < life;
            },
        });
    }

    /**
     * 대상을 따라가는 투사체 (화살, 보석)
     * @param {{ x: number, y: number }} from
     * @param {{ x: number, y: number, alive?: boolean, bodyY?: number }} target
     * @param {{ shape?: "arrow" | "gem" | "orb", color?: string | number, speed?: number, onHit?: () => void }} options
     */
    projectile(from, target, { shape = "orb", color = 0xffffff, speed = 700, onHit } = {}) {
        const c = toColor(color);
        const g = new PIXI.Graphics();
        if (shape === "arrow") {
            g.lineStyle(2, 0x6b4f3a, 1);
            g.moveTo(-14, 0);
            g.lineTo(6, 0);
            g.lineStyle(0);
            g.beginFill(c);
            g.drawPolygon([10, 0, 3, -4, 3, 4]);
            g.endFill();
            g.lineStyle(2, c, 1);
            g.moveTo(-14, 0);
            g.lineTo(-18, -4);
            g.moveTo(-14, 0);
            g.lineTo(-18, 4);
        } else if (shape === "gem") {
            g.lineStyle(1.5, 0x1e1a26, 1);
            g.beginFill(c);
            g.drawPolygon([0, -8, 6, 0, 0, 8, -6, 0]);
            g.endFill();
            g.lineStyle(0);
            g.beginFill(0xffffff, 0.8);
            g.drawPolygon([0, -6, 2, -1, -2, -1]);
            g.endFill();
        } else {
            g.beginFill(c);
            g.drawCircle(0, 0, 5);
            g.endFill();
        }
        g.position.set(from.x, from.y);

        let tx = target.x, ty = target.bodyY ?? target.y;
        this.add({
            display: g,
            update: (dt) => {
                if (target.alive !== false) {
                    tx = target.x;
                    ty = target.bodyY ?? target.y;
                }
                const dx = tx - g.x, dy = ty - g.y;
                const dist = Math.hypot(dx, dy);
                const step = speed * dt;
                if (shape === "gem") g.rotation += dt * 14;
                else g.rotation = Math.atan2(dy, dx);
                if (dist <= step + 4) {
                    if (target.alive !== false) onHit?.();
                    return false;
                }
                g.x += dx / dist * step;
                g.y += dy / dist * step;
                return true;
            },
        });
    }
}
