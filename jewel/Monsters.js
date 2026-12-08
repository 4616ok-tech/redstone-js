import Camera from "../game/Camera";
import Monster from "./Monster";
import ResourceManager from "./ResourceManager";

/** 꼭 있어야 하는 애니메이션 (die 는 없어도 됨) */
const ANIMATIONS = ["idle", "move"];

/**
 * 맵 위의 몬스터 전체를 관리합니다.
 * 맵(.tmj)의 점 오브젝트 중 type 이 manifest.json 의 monsters 에 있는 것이 몬스터 출현 위치입니다.
 */
export default class Monsters {
    /**
     * manifest.json 의 monsters 스프라이트시트를 모두 불러옵니다.
     * @param {Record<string, import("./Monster").MonsterDef>} defs
     * @returns {Promise<Record<string, { def: import("./Monster").MonsterDef, sheet: import("pixi.js").Spritesheet }>>}
     */
    static async loadTypes(defs = {}) {
        const entries = await Promise.all(Object.entries(defs).map(async ([key, def]) => {
            if (!def?.spritesheet) {
                throw new Error(`manifest.json 의 monsters.${key} 에 spritesheet 가 없습니다.`);
            }
            const sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(def.spritesheet));
            const missing = ANIMATIONS.filter(name => !sheet.animations[name]?.length);
            if (missing.length) {
                throw new Error(`몬스터 "${def.name || key}" 스프라이트시트에 애니메이션이 없습니다: ${missing.join(", ")}`);
            }
            return [key, { def, sheet }];
        }));
        return Object.fromEntries(entries);
    }

    constructor(types) {
        this.types = types;
        /** @type {Monster[]} */
        this.list = [];
    }

    /** @param {import("./FieldMap").default} map */
    spawnFromMap(map) {
        this.clear();
        for (const obj of map.data.objects) {
            const type = this.types[obj.kind];
            if (!type) continue;
            const monster = new Monster(obj.kind, type.def, type.sheet, obj.x, obj.y);
            map.entityLayer.addChild(monster.container);
            this.list.push(monster);
        }
    }

    clear() {
        this.list.forEach(m => m.container.destroy({ children: true }));
        this.list = [];
    }

    /**
     * @param {number} dt 초
     * @param {Parameters<Monster["update"]>[1]} ctx
     */
    update(dt, ctx) {
        for (const m of this.list) {
            m.update(dt, ctx);
            m.container.visible = m.shown && Camera.isRectInView(m.viewRect);
        }
    }

    /** 이 지점(월드 좌표)에 있는 몬스터. 겹치면 앞(아래)에 있는 것 */
    at(x, y) {
        let found = null;
        for (const m of this.list) {
            if (m.contains(x, y) && (!found || m.y > found.y)) found = m;
        }
        return found;
    }

    /** 가장 가까운 살아 있는 몬스터 */
    nearest(x, y, maxDist = Infinity, exclude = []) {
        let found = null;
        let best = maxDist;
        for (const m of this.list) {
            if (!m.alive || exclude.includes(m)) continue;
            const d = Math.hypot(m.x - x, m.y - y);
            if (d <= best) {
                best = d;
                found = m;
            }
        }
        return found;
    }

    /** 범위 안의 살아 있는 몬스터 (바닥 원은 세로로 눌린 타원으로 판정) */
    inRadius(x, y, radius) {
        return this.list.filter(m => m.alive && Math.hypot(m.x - x, (m.y - y) / 0.55) <= radius);
    }

    /** 싸우던 몬스터를 모두 집으로 돌려보냄 */
    calmAll() {
        this.list.forEach(m => m.calm());
    }
}
