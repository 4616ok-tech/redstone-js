import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import Listener from "../game/Listener";
import Inventory from "./Inventory";
import Items from "./Items";
import ResourceManager from "./ResourceManager";

/** 기존 엔진(game/Player.js)과 같은 8방향 이름 */
export const DIRECTIONS = ["right", "down-right", "down", "down-left", "left", "up-left", "up", "up-right"];

/** 이동 벡터 → 8방향 이름 (화면 좌표: 아래가 +y) */
export const directionFromVector = (dx, dy) => {
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return DIRECTIONS[(sector + 8) % 8];
};

/** 이동 키. Q W E R A S D F 는 스킬 단축키로 쓰므로 이동에는 방향키만 사용 */
const KEYS = {
    up: ["ArrowUp"],
    down: ["ArrowDown"],
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
};

/**
 * @typedef {{ type?: "melee" | "projectile", range?: number, cooldown?: number, shape?: string, color?: string }} BasicAttackDef
 * @typedef {{
 *   name?: string, spritesheet: string, anchor?: [number, number], speed?: number, animationSpeed?: number,
 *   stats?: { hp?: number, cp?: number, attack?: number, defense?: number, crit?: number, evade?: number },
 *   weapon?: string, startItems?: string[], basicAttack?: BasicAttackDef, skills?: string[],
 * }} JobDef manifest.json 의 jobs 항목
 * @typedef {{
 *   name: string, spritesheet: string, color?: string, cpDrain?: number,
 *   bonus?: Record<string, number>, basicAttack?: BasicAttackDef, skills?: string[],
 * }} ResonanceDef 보석 공명(두 번째 모습). bonus.attackRate 는 공격력 % 증가, 나머지는 능력치에 더함
 * @typedef {{ key: string, def: JobDef, sheet: PIXI.Spritesheet, resonanceSheet: PIXI.Spritesheet | null }} Job
 * @typedef {{ pointsPerLevel?: number, list?: Record<string, { name: string, desc?: string, stats: Record<string, number> }> }} AttributeConfig
 *   manifest.json 의 attributes: 레벨마다 받는 능력치 포인트와, 포인트 1 마다 오르는 능력치
 * @typedef {{ perLevel?: number, maxLevel?: number, powerPerLevel?: number, cpPerLevel?: number }} SkillPointConfig
 *   manifest.json 의 skillPoints: 레벨마다 받는 스킬 포인트, 스킬 레벨 1 마다 오르는 위력·CP 소모(%)
 */

const ACTIONS = ["stand", "run"];
/** 단축 칸 수 */
export const QUICK_SLOTS = 8;

const HIT_FLASH = 0.15;


/**
 * 주인공. 스프라이트시트의 애니메이션 이름은 `<동작>_<방향>` 규칙을 따릅니다.
 * 동작: stand(서 있기), run(달리기), attack(공격, 없으면 서 있기 그림으로 대신) / 방향: DIRECTIONS
 * 직업(Job)마다 스프라이트시트·이동 속도·능력치·스킬이 다르고, setJob() 으로 바꿀 수 있습니다.
 * 레벨과 경험치는 직업과 상관없이 이어집니다.
 */
export default class Hero {
    /**
     * 직업 하나의 스프라이트시트를 불러오고, 필요한 애니메이션 16개가 모두 있는지 확인합니다.
     * @param {string} key
     * @param {JobDef} def
     * @returns {Promise<Job>}
     */
    static async loadJob(key, def) {
        const load = async (src, label) => {
            if (!src) throw new Error(`manifest.json 의 jobs.${key} 에 ${label}spritesheet 가 없습니다.`);
            const sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(src));
            const missing = ACTIONS.flatMap(action => DIRECTIONS.map(dir => `${action}_${dir}`))
                .filter(name => !sheet.animations[name]?.length);
            if (missing.length) {
                throw new Error(`직업 "${def.name || key}" ${label}스프라이트시트에 애니메이션이 없습니다: ${missing.join(", ")}`);
            }
            return sheet;
        };
        const sheet = await load(def?.spritesheet, "");
        const resonanceSheet = def.resonance ? await load(def.resonance.spritesheet, "resonance.") : null;
        return { key, def, sheet, resonanceSheet };
    }

    /**
     * @param {Job} job
     * @param {{ growth?: object, regen?: object, attributes?: AttributeConfig, skillPoints?: SkillPointConfig }} [config]
     */
    constructor(job, { growth = {}, regen = {}, attributes = {}, skillPoints = {} } = {}) {
        this.action = "stand";
        this.direction = "down";
        this.x = 0;
        this.y = 0;
        this.sprite = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);

        this.growth = growth;
        this.regenRate = regen;
        this.attributeConfig = attributes;
        this.skillPointConfig = skillPoints;
        /** 능력치에 나눠 준 포인트 (힘 str, 체력 vit, 민첩 dex, 지혜 int) */
        this.attributes = Object.fromEntries(Object.keys(attributes.list || {}).map(k => [k, 0]));
        /** 스킬 이름 → 스킬 레벨 (없으면 1) */
        this.skillLevels = {};
        this.level = 1;
        this.exp = 0;
        this.alive = true;
        this.hp = Infinity;
        /** CP: 싸우면서 차오르고(기본 공격 명중·피격) 스킬·보석 공명에 씀. 저절로 차지 않음 */
        this.cp = 0;

        /** 공격 대상 (Monster) */
        this.target = null;
        /** 대상에게 다가가서 할 일: { kind: "basic" } 또는 { kind: "skill", key } */
        this.intent = null;
        /** 스킬 이름 → 남은 재사용 대기 시간(초) */
        this.cooldowns = {};
        /** 잠깐 붙는 능력치 (스킬 종류 buff). 이름 → { name, color, stats, time, duration } */
        this.buffs = {};
        /**
         * 약화 상태 이상 (slow, armor_down, attack_down) → { power, time }. 버프 다음에 능력치에 적용.
         * 직업을 바꿔도 남고 쓰러지면 지움. 같은 능력치를 올리는 버프를 걸면 풀림 (combat.status.*.clearedBy)
         */
        this.weakens = {};
        this.basicTimer = 0;
        /** 몬스터를 눌러 공격을 시작했으면, 마우스를 떼기 전까지 마우스로 움직이지 않음 */
        this.suppressMouseMove = false;
        this.flashTimer = 0;
        /** 걸어가서 할 일 (아이템 줍기, NPC 대화 등): { x, y, range, onArrive } */
        this.goal = null;
        this.potionTimer = 0;
        /** 가방과 장비 (장비 칸 이름 → 아이템) */
        this.inventory = new Inventory(Items.bagSize);
        /** 창고 (창고지기 NPC) */
        this.storage = new Inventory(Items.bagSize);
        /** 장비 칸 이름(Items.EQUIP_SLOTS) → 아이템 */
        /** @type {Record<string, import("./Items").Item>} */
        this.equipment = {};
        /** 지금 쓰는 무기 칸: 1 (weapon) 또는 2 (weapon2). 보석 공명 중에는 2 */
        this.weaponSet = 1;
        /**
         * 단축 칸 8개 (Q W E R A S D F): { type: "skill", key } 또는 { type: "item", id }.
         * 스킬은 기본 모습 이름으로 두고, 공명하면 같은 자리의 공명 스킬로 바뀜 (resolveSkill)
         */
        this.quickbar = Array(QUICK_SLOTS).fill(null);
        /** 한 번이라도 골라 본 직업 (처음 고른 직업만 시작 무기를 받음) */
        this.jobsTried = new Set();
        /** 공격 동작 중이면 { t, frames, fps, trigger, fired } */
        this.attackAnim = null;
        /** 이번 프레임에 공격 동작의 발사 프레임에 닿았으면 true (원작 코드의 isTriggerFrame) */
        this.isTriggerFrame = false;

        this.setJob(job);
    }

    get jobKey() {
        return this.job?.key;
    }

    /**
     * 직업 바꾸기. 위치·방향·동작은 그대로 유지합니다.
     * @param {Job} job
     */
    setJob(job) {
        this.attackAnim = null;
        if (this.action === "attack") this.action = "stand";
        this.job = job;
        this.form = "base";
        this.sheet = job.sheet;
        const [ax, ay] = job.def.anchor || [0.5, 1];
        this.sprite.anchor.set(ax, ay);
        this.sprite.animationSpeed = job.def.animationSpeed ?? 0.15;
        this.sprite.textures = this.getFrames(this.action, this.direction);
        this.sprite.play();
        this.weaponSet = 1;
        this.buffs = {};
        this.refreshQuickbarSkills();
        this.recalcStats();
    }

    /** 직업이 바뀌면 단축 칸의 스킬을 새 직업 것으로 (물약 칸은 그대로) */
    refreshQuickbarSkills() {
        const bar = this.quickbar.map(e => (e?.type === "item" ? e : null));
        let i = 0;
        for (const key of this.job.def.skills || []) {
            while (i < QUICK_SLOTS && bar[i]) i++;
            if (i >= QUICK_SLOTS) break;
            bar[i++] = { type: "skill", key };
        }
        this.quickbar = bar;
    }

    /** 단축 칸의 스킬 이름 → 지금 모습에서 쓰는 스킬 (기본 ↔ 공명은 같은 순서끼리 짝) */
    resolveSkill(key) {
        const base = this.job.def.skills || [];
        const res = this.job.def.resonance?.skills || [];
        if (this.resonating) {
            const i = base.indexOf(key);
            return i >= 0 && res[i] ? res[i] : key;
        }
        const i = res.indexOf(key);
        return i >= 0 && base[i] ? base[i] : key;
    }

    /** 보석 공명 중인지 */
    get resonating() {
        return this.form === "resonance";
    }

    /** 지금 모습의 정의 (공명 중이면 basicAttack·skills 가 공명 것으로 바뀜) */
    get formDef() {
        const def = this.job.def;
        if (!this.resonating || !def.resonance) return def;
        return {
            ...def,
            basicAttack: def.resonance.basicAttack || def.basicAttack,
            skills: def.resonance.skills || def.skills,
        };
    }

    /**
     * 모습 바꾸기 (base ↔ resonance)
     * @returns {boolean} 바꿨으면 true
     */
    setForm(form) {
        const sheet = form === "resonance" ? this.job.resonanceSheet : this.job.sheet;
        if (!sheet || form === this.form) return false;
        this.form = form;
        this.sheet = sheet;
        this.attackAnim = null;
        if (this.action === "attack") this.action = "stand";
        this.sprite.textures = this.getFrames(this.action, this.direction);
        this.sprite.play();
        this.recalcStats();
        return true;
    }

    /**
     * 장착할 수 있는지 (필요 레벨, 직업의 무기 종류)
     * @param {import("./Items").Item} item
     * @returns {string | null} 안 되면 그 까닭
     */
    equipProblem(item) {
        const def = Items.def(item?.id);
        if (!Items.isEquipment(def)) return "장비가 아닙니다.";
        if ((def.level ?? 1) > this.level) return `레벨 ${def.level} 이상 필요합니다.`;
        if (def.kind === "weapon" && def.weapon && this.job.def.weapon && def.weapon !== this.job.def.weapon) {
            return `${this.job.def.name || this.job.key}은(는) 이 무기를 쓸 수 없습니다.`;
        }
        return null;
    }

    /** 지금 쓰는 무기 칸 이름 */
    get activeWeaponSlot() {
        return this.weaponSet === 2 ? "weapon2" : "weapon";
    }

    /** 지금 효과가 있는 장비 (쓰지 않는 무기 칸, 직업을 바꿔서 못 쓰게 된 무기 등은 빠짐) */
    activeEquipment() {
        const inactive = this.weaponSet === 2 ? "weapon" : "weapon2";
        return Object.entries(this.equipment)
            .filter(([slot, item]) => item && slot !== inactive && !this.equipProblem(item))
            .map(([, item]) => item);
    }

    /** 무기 칸 바꾸기 (1 ↔ 2) */
    setWeaponSet(set) {
        const next = set === 2 ? 2 : 1;
        if (next === this.weaponSet) return false;
        this.weaponSet = next;
        this.recalcStats();
        return true;
    }

    // ------------------------------------------------------------ 단축 칸

    /** 처음 단축 칸: 물약은 맨 뒤 칸들(D·F), 스킬은 Q 부터 */
    resetQuickbars(potions = []) {
        const bar = Array(QUICK_SLOTS).fill(null);
        potions.slice(0, QUICK_SLOTS).forEach((id, i) => { bar[QUICK_SLOTS - potions.length + i] = { type: "item", id }; });
        this.quickbar = bar;
        this.refreshQuickbarSkills();
        this.inventory.changed();
    }

    /** 단축 칸에 놓기 (entry 가 null 이면 비움). 공명 스킬은 짝인 기본 스킬 이름으로 저장 */
    setQuickSlot(index, entry) {
        if (index < 0 || index >= QUICK_SLOTS) return;
        if (entry?.type === "skill") {
            const res = this.job.def.resonance?.skills || [];
            const i = res.indexOf(entry.key);
            const base = this.job.def.skills || [];
            entry = { type: "skill", key: i >= 0 && base[i] ? base[i] : entry.key };
        }
        this.quickbar[index] = entry ? { ...entry } : null;
        this.inventory.changed();
    }

    swapQuickSlots(a, b) {
        const bar = this.quickbar;
        [bar[a], bar[b]] = [bar[b], bar[a]];
        this.inventory.changed();
    }

    // ------------------------------------------------------------ CP

    /** 싸워서 CP 얻기 (CP 충전 % 가 더해짐) */
    gainCp(amount) {
        if (!this.alive || amount <= 0) return;
        this.cp = Math.min(this.maxCp, this.cp + amount * (1 + (this.stats?.cpGain ?? 0) / 100));
    }

    /** 직업 기본 능력치 + 레벨 보너스 + 능력치 포인트 + 장비 + 공명. HP 는 바뀌기 전과 같은 비율을 유지 */
    recalcStats() {
        const def = this.job.def;
        const base = def.stats || {};
        const g = this.growth;
        const bonus = this.level - 1;
        const hpRatio = Number.isFinite(this.hp) ? this.hp / this.maxHp : 1;
        const s = {
            attack: (base.attack ?? 10) + bonus * (g.attack ?? 2),
            defense: (base.defense ?? 0) + bonus * (g.defense ?? 0),
            hp: (base.hp ?? 100) + bonus * (g.hp ?? 12),
            cp: (base.cp ?? 100) + bonus * (g.cp ?? 2),
            crit: base.crit ?? 3,
            evade: base.evade ?? 2,
            speed: 0,
            attackSpeed: 0,
            hpRegen: this.regenRate.hp ?? 0,
            cpGain: 0,
            skillPower: 0,
            // 균열타 확률 % (모든 주인공 같은 기본값, 장비·버프의 crack 이 더해짐)
            crack: ResourceManager.manifest?.combat?.crack?.chance ?? 0,
        };
        for (const [key, points] of Object.entries(this.attributes)) {
            const per = this.attributeConfig.list?.[key]?.stats || {};
            for (const [stat, value] of Object.entries(per)) {
                if (stat in s) s[stat] += value * points;
            }
        }
        for (const item of this.activeEquipment()) {
            for (const [stat, value] of Object.entries(Items.stats(item))) {
                if (stat in s) s[stat] += value;
            }
        }
        let attackRate = 0;
        const resonance = this.resonating ? def.resonance : null;
        for (const [stat, value] of Object.entries(resonance?.bonus || {})) {
            if (stat === "attackRate") attackRate += value;
            else if (stat in s) s[stat] += value;
        }
        for (const buff of Object.values(this.buffs || {})) {
            for (const [stat, value] of Object.entries(buff.stats)) {
                if (stat === "attackRate") attackRate += value;
                else if (stat in s) s[stat] += value;
            }
        }
        // 약화 (버프 다음에): 둔화 이동·공격 속도 −p%, 공격 약화 공격력 −p%, 방어 약화 방어력 × (1 − p/100)
        const weak = this.weakens || {};
        if (weak.slow) {
            s.speed -= weak.slow.power;
            s.attackSpeed -= weak.slow.power;
        }
        if (weak.attack_down) attackRate -= weak.attack_down.power;
        if (weak.armor_down) s.defense *= 1 - weak.armor_down.power / 100;
        s.attack *= 1 + attackRate / 100;
        s.crit = Math.min(60, s.crit);
        s.evade = Math.min(50, s.evade);
        s.crack = Math.min(ResourceManager.manifest?.combat?.crack?.maxChance ?? 20, s.crack);
        this.stats = s;
        this.maxHp = Math.round(s.hp);
        this.maxCp = Math.round(s.cp);
        this.attack = Math.round(s.attack);
        this.defense = Math.round(s.defense);
        this.speed = (def.speed ?? 240) * Math.max(0.5, 1 + s.speed / 100); // 초당 픽셀
        this.hp = this.alive ? Math.max(1, Math.round(this.maxHp * hpRatio)) : 0;
        this.cp = Math.min(this.maxCp, Number.isFinite(this.cp) ? this.cp : 0);
        this.inventory.changed();
    }

    // ------------------------------------------------------------ 능력치·스킬 포인트

    get attributePointsTotal() {
        return (this.level - 1) * (this.attributeConfig.pointsPerLevel ?? 4);
    }

    get attributePointsFree() {
        const used = Object.values(this.attributes).reduce((a, b) => a + b, 0);
        return Math.max(0, this.attributePointsTotal - used);
    }

    /** @returns {boolean} 올렸으면 true */
    raiseAttribute(key, count = 1) {
        if (!(key in this.attributes)) return false;
        const n = Math.min(count, this.attributePointsFree);
        if (n <= 0) return false;
        this.attributes[key] += n;
        this.recalcStats();
        return true;
    }

    resetAttributes() {
        for (const key in this.attributes) this.attributes[key] = 0;
        this.recalcStats();
    }

    skillLevel(key) {
        return this.skillLevels[key] ?? 1;
    }

    get skillPointsTotal() {
        return (this.level - 1) * (this.skillPointConfig.perLevel ?? 1);
    }

    get skillPointsFree() {
        const used = Object.values(this.skillLevels).reduce((a, b) => a + (b - 1), 0);
        return Math.max(0, this.skillPointsTotal - used);
    }

    get skillMaxLevel() {
        return this.skillPointConfig.maxLevel ?? 10;
    }

    /** @returns {boolean} 올렸으면 true */
    raiseSkill(key) {
        if (this.skillPointsFree <= 0 || this.skillLevel(key) >= this.skillMaxLevel) return false;
        this.skillLevels[key] = this.skillLevel(key) + 1;
        this.inventory.changed();
        return true;
    }

    resetSkills() {
        this.skillLevels = {};
        this.inventory.changed();
    }

    /** 스킬 레벨에 따른 위력 배율 (지혜의 스킬 위력 포함) */
    skillPowerRate(key) {
        const perLevel = this.skillPointConfig.powerPerLevel ?? 10;
        return 1 + ((this.skillLevel(key) - 1) * perLevel + (this.stats?.skillPower ?? 0)) / 100;
    }

    /** 스킬 레벨에 따른 CP 소모량 */
    skillCp(key, skill) {
        const perLevel = this.skillPointConfig.cpPerLevel ?? 5;
        return Math.round((skill.cp || 0) * (1 + (this.skillLevel(key) - 1) * perLevel / 100));
    }

    /** 다음 레벨까지 필요한 경험치 */
    get expToNext() {
        return (this.growth.expPerLevel ?? 20) * this.level;
    }

    /** @returns {number} 오른 레벨 수 */
    gainExp(amount) {
        this.exp += amount;
        let levels = 0;
        while (this.exp >= this.expToNext) {
            this.exp -= this.expToNext;
            this.level++;
            levels++;
        }
        if (levels) {
            this.recalcStats();
            this.hp = this.maxHp;
        }
        return levels;
    }

    /** @returns {boolean} 이 공격으로 쓰러졌으면 true */
    takeDamage(amount) {
        if (!this.alive) return false;
        this.hp = Math.max(0, this.hp - amount);
        this.flashTimer = HIT_FLASH;
        if (this.hp > 0) return false;
        this.alive = false;
        this.weakens = {};
        this.intent = null;
        this.attackAnim = null;
        this.setState("stand", this.direction);
        this.sprite.stop();
        return true;
    }

    /**
     * 잠깐 능력치 올리기 (같은 스킬을 다시 쓰면 시간이 처음부터, 같은 칸의 짝 버프는 꺼짐)
     * @param {string} key
     * @param {{ name: string, color?: string, stats: Record<string, number>, duration: number }} buff
     */
    addBuff(key, { name, color, stats, duration }) {
        // 같은 단축 칸의 기본·공명 짝 버프는 하나만 (짝을 지움)
        const pair = this.pairedSkill(key);
        if (pair && pair !== key) delete this.buffs[pair];
        this.buffs[key] = { name, color, stats, duration, time: duration };
        // 같은 능력치를 올리는 버프는 그 약화를 지움 (공격 버프 → 공격 약화 등)
        const defs = ResourceManager.manifest?.combat?.status || {};
        for (const type of Object.keys(this.weakens)) {
            if ((defs[type]?.clearedBy || []).some(stat => (stats?.[stat] ?? 0) > 0)) delete this.weakens[type];
        }
        this.recalcStats();
    }

    /**
     * 약화 걸기 (몬스터와 같은 겹침 규칙: 센 것 하나만, 같으면 시간만 긴 쪽, 작으면 무시)
     * @param {"slow" | "armor_down" | "attack_down"} type
     * @returns {boolean} 걸렸거나 늘어났으면 true
     */
    addWeaken(type, { time = 0, power = 0 } = {}) {
        const def = ResourceManager.manifest?.combat?.status?.[type];
        if (!this.alive || def?.family !== "weaken" || !(time > 0)) return false;
        power = Math.min(power, def.maxPower ?? power);
        if (!(power > 0)) return false;
        const cur = this.weakens[type];
        if (!cur || power > cur.power) this.weakens[type] = { power, time };
        else if (power === cur.power && time > cur.time) cur.time = time;
        else return false;
        this.recalcStats();
        return true;
    }

    /** 같은 자리의 기본 ↔ 공명 스킬 (skills 의 i 번째 ↔ resonance.skills 의 i 번째). 없으면 null */
    pairedSkill(key) {
        const base = this.job.def.skills || [];
        const res = this.job.def.resonance?.skills || [];
        const i = base.indexOf(key);
        if (i >= 0) return res[i] ?? null;
        const j = res.indexOf(key);
        return j >= 0 ? base[j] ?? null : null;
    }

    /** 다시 일어남 (HP 가득, CP 는 0) */
    revive(x, y) {
        this.alive = true;
        this.hp = this.maxHp;
        this.cp = 0;
        this.cooldowns = {};
        this.buffs = {};
        this.recalcStats();
        this.hp = this.maxHp;
        this.basicTimer = 0;
        this.attackAnim = null;
        this.setPosition(x, y);
        this.sprite.play();
    }

    heal(amount) {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + amount);
        return Math.round(this.hp - before);
    }

    /** 공격 속도 배율 (1 = 기본) */
    get attackSpeedRate() {
        return Math.max(0.5, 1 + (this.stats?.attackSpeed ?? 0) / 100);
    }

    get attacking() {
        return !!this.attackAnim;
    }

    /**
     * 공격 동작 시작 (원작 코드의 actor.action). 발사 프레임에 isTriggerFrame 이 한 번 true 가 됨
     * @param {number} tx 바라볼 x
     * @param {number} ty 바라볼 y
     */
    startAttack(tx, ty) {
        const dx = tx - this.x, dy = ty - this.y;
        const direction = Math.abs(dx) + Math.abs(dy) < 1 ? this.direction : directionFromVector(dx, dy);
        const frames = this.sheet.animations[`attack_${direction}`] || this.sheet.animations[`stand_${direction}`];
        const def = this.job.def;
        this.attackAnim = {
            t: 0,
            frames,
            fps: (def.attackFps ?? 12) * this.attackSpeedRate,
            trigger: Math.min(def.triggerFrame ?? 1, frames.length - 1),
            fired: false,
        };
        this.action = "attack";
        this.direction = direction;
        this.sprite.textures = frames;
        this.sprite.gotoAndStop(0);
    }

    cancelAttack() {
        if (!this.attackAnim) return;
        this.attackAnim = null;
        this.setState("stand", this.direction);
    }

    updateAttack(dt) {
        const anim = this.attackAnim;
        if (!anim) return;
        anim.t += dt;
        const frame = Math.floor(anim.t * anim.fps);
        if (!anim.fired && frame >= anim.trigger) {
            anim.fired = true;
            this.isTriggerFrame = true;
        }
        if (frame >= anim.frames.length) {
            this.attackAnim = null;
            this.setState("stand", this.direction);
            return;
        }
        this.sprite.gotoAndStop(frame);
    }

    /** 대상 쪽을 바라봄 */
    face(tx, ty) {
        if (this.attackAnim) return;
        const dx = tx - this.x, dy = ty - this.y;
        if (Math.abs(dx) + Math.abs(dy) < 1) return;
        this.setState("stand", directionFromVector(dx, dy));
    }

    /** 재생, 재사용 대기, 연출 시간 (매 프레임) */
    tickStatus(dt) {
        if (this.alive) {
            this.hp = Math.min(this.maxHp, this.hp + this.stats.hpRegen * dt);
            // 보석 공명 중에는 CP 가 줄어듦
            if (this.resonating) this.cp = Math.max(0, this.cp - (this.job.def.resonance?.cpDrain ?? 5) * dt);
        }
        this.formCooldown = Math.max(0, (this.formCooldown ?? 0) - dt);
        this.potionTimer = Math.max(0, this.potionTimer - dt);
        for (const key in this.cooldowns) {
            this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
        }
        let buffEnded = false;
        for (const list of [this.buffs, this.weakens]) {
            for (const key in list) {
                list[key].time -= dt;
                if (list[key].time <= 0) {
                    delete list[key];
                    buffEnded = true;
                }
            }
        }
        if (buffEnded) this.recalcStats();
        this.basicTimer = Math.max(0, this.basicTimer - dt);
        this.isTriggerFrame = false;
        this.updateAttack(dt);
        this.flashTimer = Math.max(0, this.flashTimer - dt);
        this.sprite.tint = !this.alive ? 0x777777 : this.flashTimer > 0 ? 0xff8080 : 0xffffff;
        this.sprite.alpha = this.alive ? 1 : 0.6;
        this.syncSprite();
    }

    getFrames(action, direction) {
        const name = `${action}_${direction}`;
        const frames = this.sheet.animations[name];
        if (!frames?.length) {
            throw new Error(`주인공 스프라이트시트에 "${name}" 애니메이션이 없습니다.`);
        }
        return frames;
    }

    setPosition(x, y) {
        this.x = x;
        this.y = y;
        this.syncSprite();
    }

    setState(action, direction) {
        if (action === this.action && direction === this.direction) return;
        this.action = action;
        this.direction = direction;
        this.sprite.textures = this.getFrames(action, direction);
        this.sprite.play();
    }

    /** 키보드(방향키)가 우선, 없으면 마우스를 누르고 있는 방향 */
    readInput() {
        const has = (dir) => KEYS[dir].some(key => Listener.pressingKeys.has(key));
        const kx = (has("right") ? 1 : 0) - (has("left") ? 1 : 0);
        const ky = (has("down") ? 1 : 0) - (has("up") ? 1 : 0);
        if (kx || ky) {
            const len = Math.hypot(kx, ky);
            return { dx: kx / len, dy: ky / len };
        }

        if (Listener.isMouseDown && !this.suppressMouseMove && Listener.target?.id === "canvas") {
            const targetX = Listener.mouseX - innerWidth / 2 + Camera.x;
            const targetY = Listener.mouseY - innerHeight / 2 + Camera.y;
            const dx = targetX - this.x;
            const dy = targetY - this.y;
            const len = Math.hypot(dx, dy);
            if (len > 6) return { dx: dx / len, dy: dy / len };
        }
        return null;
    }

    /**
     * 키보드·마우스 입력으로 이동
     * @param {number} deltaMs
     * @param {import("./FieldMap").default} map
     * @returns {boolean} 입력으로 움직였으면 true
     */
    update(deltaMs, map) {
        if (!this.alive) return false;
        const move = this.readInput();
        if (!move) return false;
        this.move(move.dx, move.dy, deltaMs / 1000, map);
        return true;
    }

    /** 대상 위치로 다가감 (공격하러 갈 때) */
    moveToward(tx, ty, dt, map) {
        const dx = tx - this.x, dy = ty - this.y;
        const d = Math.hypot(dx, dy);
        if (d < 1) return;
        this.move(dx / d, dy / d, dt, map);
    }

    /** (dx, dy) 는 길이 1 인 방향 */
    move(dx, dy, dt, map) {
        this.attackAnim = null;
        const step = this.speed * dt;
        const nextX = this.x + dx * step;
        const nextY = this.y + dy * step;

        // 기존 엔진처럼 x, y 축을 따로 검사해서 벽을 따라 미끄러지듯 이동
        if (!map.isBlockedAt(nextX, this.y)) this.x = nextX;
        if (!map.isBlockedAt(this.x, nextY)) this.y = nextY;

        this.setState("run", directionFromVector(dx, dy));
        this.syncSprite();
    }

    /** 움직이지 않을 때 서 있는 모습으로 */
    idle() {
        if (this.alive && !this.attackAnim) this.setState("stand", this.direction);
    }

    syncSprite() {
        this.sprite.position.set(Math.round(this.x), Math.round(this.y));
        this.sprite.zIndex = this.y;
    }

    /** 그림에서 발 위로 보이는 몸 높이 */
    get bodyHeight() {
        return this.sprite.texture.height * this.sprite.anchor.y;
    }

    /** 몸통 가운데 높이 (투사체 도착점, 글자 위치) */
    get bodyY() {
        return this.y - this.bodyHeight * 0.55;
    }
}
