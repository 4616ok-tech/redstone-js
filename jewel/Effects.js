import * as PIXI from "pixi.js";

import ResourceManager from "./ResourceManager";

/** "#ffd166" → 0xffd166 */
export const toColor = (value, fallback = 0xffffff) => {
    if (typeof value === "number") return value;
    if (typeof value === "string" && /^#?[0-9a-f]{6}$/i.test(value)) return parseInt(value.replace("#", ""), 16);
    return fallback;
};

/**
 * @typedef {{ display?: PIXI.DisplayObject, update: (dt: number) => boolean }} EffectItem
 * update(dt) 는 초 단위 경과 시간을 받고, 계속 살아 있으면 true 를 돌려줍니다.
 *
 * @typedef {{ frames: string[], fps?: number, anchor?: [number, number], damageFrame?: number, spin?: boolean }} EffectDef
 * manifest.json 의 effects.anims 항목. frames 는 이펙트 스프라이트시트의 애니메이션 이름(여러 개면 무작위로 하나)
 */

/**
 * 이펙트 레이어. 스프라이트시트 애니메이션(타격, 폭발, 투사체, 레벨 업)과 떠오르는 글자를 그립니다.
 */
export default class Effects {
    constructor() {
        this.layer = new PIXI.Container();
        /** @type {EffectItem[]} */
        this.items = [];
        /** @type {Record<string, EffectDef>} */
        this.defs = {};
        this.sheet = null;
        this.digits = null;
    }

    /** manifest.json 의 effects 를 불러옴 */
    async load(config) {
        if (!config?.spritesheet) return;
        this.sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(config.spritesheet));
        // 숫자가 크게 튀어나올 때 흐려지지 않도록 픽셀 그대로 확대
        this.sheet.baseTexture.scaleMode = PIXI.SCALE_MODES.NEAREST;
        this.defs = config.anims || {};
        for (const [key, def] of Object.entries(this.defs)) {
            const missing = (def.frames || []).filter(name => !this.sheet.animations[name]?.length);
            if (!def.frames?.length || missing.length) {
                throw new Error(`이펙트 "${key}" 의 애니메이션이 스프라이트시트에 없습니다: ${missing.join(", ") || "(frames 비어 있음)"}`);
            }
        }
        this.digits = config.digits || null;
    }

    /** @returns {{ def: EffectDef, textures: PIXI.Texture[] } | null} */
    get(name) {
        const def = this.defs[name];
        if (!def || !this.sheet) return null;
        const pick = def.frames[Math.floor(Math.random() * def.frames.length)];
        return { def, textures: this.sheet.animations[pick] };
    }

    /** 숫자 한 글자 텍스처 (color: effects.digits 의 이름. white, yellow, red, green, fire, ice, lightning, poison, crack) */
    digitTexture(color, n) {
        const prefix = this.digits?.[color];
        return prefix ? this.sheet?.textures[`${prefix}${n}`] : null;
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

    /**
     * 스프라이트시트 애니메이션을 한 번 재생
     * @param {string} name manifest.json 의 effects.anims 이름
     * @param {{ follow?: { x: number, y: number }, scale?: number, tint?: number | string | null, onFrame?: (frame: number) => void }} [options]
     *   follow: 이 대상의 위치를 기준으로 (x, y) 만큼 떨어진 곳에 따라다님 / tint: 그림 색을 곱해서 바꿈
     * @returns {boolean} 재생했으면 true
     */
    anim(name, x, y, { follow = null, scale = 1, tint = null, onFrame = null } = {}) {
        const fx = this.get(name);
        if (!fx) return false;
        const { def, textures } = fx;
        const sprite = new PIXI.Sprite(textures[0]);
        const [ax, ay] = def.anchor || [0.5, 0.5];
        sprite.anchor.set(ax, ay);
        sprite.scale.set(scale);
        if (tint != null) sprite.tint = toColor(tint);
        const place = () => sprite.position.set(Math.round((follow?.x ?? 0) + x), Math.round((follow?.y ?? 0) + y));
        place();
        const fps = def.fps || 12;
        let t = 0;
        let frame = -1;
        this.add({
            display: sprite,
            update: (dt) => {
                const next = Math.floor(t * fps);
                t += dt;
                // 프레임을 건너뛰어도 onFrame 은 프레임마다 한 번씩 부름
                while (frame < next && frame < textures.length - 1) {
                    frame++;
                    onFrame?.(frame);
                }
                if (next >= textures.length) return false;
                sprite.texture = textures[next];
                place();
                return true;
            },
        });
        return true;
    }

    /**
     * 떠오르는 글자 (스킬 이름, 안내 문구)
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
}
