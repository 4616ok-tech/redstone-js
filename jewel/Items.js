import * as PIXI from "pixi.js";

import ResourceManager from "./ResourceManager";

/** 장비 종류 이름 (아이템 정의의 kind) */
export const SLOT_NAMES = {
    weapon: "무기", helmet: "투구", armor: "갑옷", gloves: "장갑",
    boots: "신발", belt: "허리띠", ring: "반지", amulet: "목걸이",
};
/** 반지 칸 수 */
export const RING_SLOTS = 8;
/**
 * 장비 칸: 무기 2개 (weapon 은 기본, weapon2 는 보석 공명·무기 바꾸기용), 반지 8개 (ring1 ~ ring8)
 * 칸 이름 → 들어가는 장비 종류(kind)
 */
export const SLOT_KINDS = {
    helmet: "helmet", amulet: "amulet", weapon: "weapon", weapon2: "weapon", armor: "armor",
    gloves: "gloves", belt: "belt", boots: "boots",
    ...Object.fromEntries(Array.from({ length: RING_SLOTS }, (_, i) => [`ring${i + 1}`, "ring"])),
};
export const EQUIP_SLOTS = Object.keys(SLOT_KINDS);
/** 칸 이름 → 화면에 쓰는 짧은 이름 */
export const slotLabel = (slot) => {
    if (slot === "weapon") return "무기1";
    if (slot === "weapon2") return "무기2";
    if (slot.startsWith("ring")) return `반지${slot.slice(4)}`;
    return SLOT_NAMES[slot] || slot;
};
/** 장비 종류 → 들어갈 수 있는 칸들 */
export const slotsForKind = (kind) => EQUIP_SLOTS.filter(slot => SLOT_KINDS[slot] === kind);
export const WEAPON_NAMES = { spear: "창", dagger: "단검", sword: "검", bow: "활", pouch: "보석 주머니", bell: "손종" };
export const KIND_NAMES = { ...SLOT_NAMES, potion: "물약", material: "재료", scroll: "주문서" };

/** 능력치 이름. PERCENT 는 % 로 표시 */
export const STAT_NAMES = {
    attack: "공격력", defense: "방어력", hp: "최대 HP", cp: "최대 CP",
    crit: "치명타", evade: "회피", speed: "이동 속도", attackSpeed: "공격 속도",
    hpRegen: "HP 회복", cpGain: "CP 충전", crack: "균열타",
};
export const PERCENT_STATS = new Set(["crit", "evade", "speed", "attackSpeed", "cpGain", "crack"]);

export const formatStat = (stat, value) => {
    const v = Math.round(value * 10) / 10;
    return `${STAT_NAMES[stat] || stat} ${v >= 0 ? "+" : ""}${v}${PERCENT_STATS.has(stat) ? "%" : ""}`;
};

const randInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

/**
 * @typedef {{
 *   name: string, kind: string, icon: string, level?: number, weapon?: string,
 *   stats?: Record<string, number>, restore?: { hp?: number, cp?: number }, use?: string,
 *   price?: number, stack?: number, desc?: string,
 * }} ItemDef manifest.json 의 items.list 항목
 * @typedef {{ id: string, count?: number, grade?: string, options?: { stat: string, value: number }[] }} Item
 *   가방·장비에 들어가는 아이템 하나 (저장할 때도 이 모양 그대로)
 * @typedef {{ item?: string, group?: string, chance: number, count?: [number, number] }} DropDef
 */

/**
 * 아이템 정의, 아이콘, 등급·추가 옵션, 몬스터 드롭.
 * manifest.json 의 items 를 읽습니다.
 */
export default new class Items {
    /** @type {Record<string, ItemDef>} */
    defs = {};
    grades = [];
    options = {};
    groups = {};
    bagSize = 40;
    sheet = null;
    /** 아이콘 시트 그림 주소 (화면 UI 에서 CSS 배경으로 씀) */
    imageUrl = null;

    async load(config) {
        if (!config?.spritesheet) throw new Error("manifest.json 에 items.spritesheet 가 없습니다.");
        const url = ResourceManager.url(config.spritesheet);
        this.sheet = await ResourceManager.loadSpritesheet(url);
        this.sheet.baseTexture.scaleMode = PIXI.SCALE_MODES.NEAREST;
        this.imageUrl = ResourceManager.imageSrc(new URL(this.sheet.data.meta.image, url).href);
        this.defs = config.list || {};
        this.grades = config.grades || [{ key: "normal", name: "일반", color: "#ffffff", options: [0, 0], weight: 1 }];
        this.options = config.options || {};
        this.groups = config.groups || {};
        this.bagSize = config.bagSize ?? 40;
        for (const [id, def] of Object.entries(this.defs)) {
            if (!this.sheet.textures[`icon_${def.icon}`]) {
                throw new Error(`아이템 "${def.name || id}" 의 아이콘 icon_${def.icon} 이 아이템 시트에 없습니다.`);
            }
        }
        for (const [key, list] of Object.entries(this.groups)) {
            const missing = list.filter(id => !this.defs[id]);
            if (missing.length) throw new Error(`아이템 묶음 "${key}" 에 없는 아이템: ${missing.join(", ")}`);
        }
    }

    /** @returns {ItemDef} */
    def(id) {
        return this.defs[id];
    }

    /** 맵에 떨어진 아이템 그림 */
    texture(iconName) {
        return this.sheet?.textures[`icon_${iconName}`] || PIXI.Texture.EMPTY;
    }

    /** 화면 UI 용 아이콘 CSS (원래 크기 32px) */
    iconStyle(iconName) {
        const frame = this.sheet?.data.frames[`icon_${iconName}`]?.frame;
        if (!frame) return {};
        return {
            width: frame.w,
            height: frame.h,
            backgroundImage: `url("${this.imageUrl}")`,
            backgroundPosition: `-${frame.x}px -${frame.y}px`,
            imageRendering: "pixelated",
        };
    }

    isEquipment(def) {
        return !!def && !!SLOT_NAMES[def.kind];
    }

    stackSize(def) {
        return this.isEquipment(def) ? 1 : def?.stack ?? 99;
    }

    /** @returns {Item} */
    create(id, { count = 1, grade = null } = {}) {
        const def = this.defs[id];
        if (!def) throw new Error(`아이템 "${id}" 가 manifest.json 의 items.list 에 없습니다.`);
        if (!this.isEquipment(def)) return { id, count };
        return this.rollEquipment(id, grade || this.rollGrade());
    }

    rollGrade() {
        const total = this.grades.reduce((sum, g) => sum + (g.weight ?? 1), 0);
        let r = Math.random() * total;
        for (const g of this.grades) {
            r -= g.weight ?? 1;
            if (r < 0) return g.key;
        }
        return this.grades[0].key;
    }

    /** 등급에 맞게 추가 옵션을 무작위로 붙임 (같은 능력치는 한 번만) */
    rollEquipment(id, gradeKey) {
        const def = this.defs[id];
        const grade = this.grades.find(g => g.key === gradeKey) || this.grades[0];
        const [lo, hi] = grade.options || [0, 0];
        const count = randInt(lo, hi);
        const pool = Object.keys(this.options);
        const options = [];
        for (let i = 0; i < count && pool.length; i++) {
            const stat = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
            const o = this.options[stat];
            const bonus = Math.floor((def.level ?? 1) * (o.perLevel ?? 0));
            options.push({ stat, value: randInt(o.min ?? 1, o.max ?? 1) + bonus });
        }
        return options.length ? { id, grade: grade.key, options } : { id, grade: grade.key };
    }

    grade(item) {
        return this.grades.find(g => g.key === item?.grade) || null;
    }

    nameColor(item) {
        const def = this.defs[item?.id];
        if (!this.isEquipment(def)) return def?.kind === "material" ? "#ced4da" : "#ffffff";
        return this.grade(item)?.color || "#ffffff";
    }

    displayName(item) {
        const def = this.defs[item?.id];
        if (!def) return item?.id ?? "";
        return def.name;
    }

    /** 장비의 기본 능력치 + 추가 옵션 */
    stats(item) {
        const def = this.defs[item?.id];
        const out = { ...(def?.stats || {}) };
        for (const o of item?.options || []) out[o.stat] = (out[o.stat] || 0) + o.value;
        return out;
    }

    sellPrice(item) {
        const def = this.defs[item?.id];
        const base = Math.floor((def?.price ?? 0) / 4);
        return Math.max(def?.price ? 1 : 0, base + (item?.options?.length || 0) * 5);
    }

    /** 같은 칸에 쌓을 수 있는지 */
    canStack(a, b) {
        return !!a && !!b && a.id === b.id && !this.isEquipment(this.defs[a.id]);
    }

    /**
     * 몬스터가 떨어뜨리는 것 (골드와 아이템)
     * @param {{ gold?: [number, number], drops?: DropDef[] }} monsterDef
     * @returns {{ gold?: number, item?: Item }[]}
     */
    rollDrops(monsterDef) {
        const out = [];
        const gold = monsterDef.gold;
        if (gold) out.push({ gold: randInt(gold[0], gold[1] ?? gold[0]) });
        for (const drop of monsterDef.drops || []) {
            if (Math.random() >= drop.chance) continue;
            let id = drop.item;
            if (drop.group) {
                const list = this.groups[drop.group] || [];
                id = list[Math.floor(Math.random() * list.length)];
            }
            if (!id || !this.defs[id]) continue;
            const [lo, hi] = drop.count || [1, 1];
            out.push({ item: this.create(id, { count: randInt(lo, hi) }) });
        }
        return out;
    }
}();
