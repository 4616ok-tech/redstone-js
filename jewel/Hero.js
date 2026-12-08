import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import Listener from "../game/Listener";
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
 *   stats?: { hp?: number, mp?: number, attack?: number }, basicAttack?: BasicAttackDef, skills?: string[],
 * }} JobDef manifest.json 의 jobs 항목
 * @typedef {{ key: string, def: JobDef, sheet: PIXI.Spritesheet }} Job
 */

const ACTIONS = ["stand", "run"];

/** 공격할 때 앞으로 튀어나가는 시간(초)과 거리(px) */
const LUNGE_TIME = 0.18;
const LUNGE_DISTANCE = 8;
const HIT_FLASH = 0.15;

/** 레벨·경험치를 저장하는 브라우저 저장소 키 */
const PROGRESS_STORAGE_KEY = "jewel_progress";

/**
 * 주인공. 스프라이트시트의 애니메이션 이름은 `<동작>_<방향>` 규칙을 따릅니다.
 * 동작: stand(서 있기), run(달리기) / 방향: DIRECTIONS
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
        if (!def?.spritesheet) {
            throw new Error(`manifest.json 의 jobs.${key} 에 spritesheet 가 없습니다.`);
        }
        const sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(def.spritesheet));
        const missing = ACTIONS.flatMap(action => DIRECTIONS.map(dir => `${action}_${dir}`))
            .filter(name => !sheet.animations[name]?.length);
        if (missing.length) {
            throw new Error(`직업 "${def.name || key}" 스프라이트시트에 애니메이션이 없습니다: ${missing.join(", ")}`);
        }
        return { key, def, sheet };
    }

    /** @param {Job} job */
    constructor(job, { growth = {}, regen = {} } = {}) {
        this.action = "stand";
        this.direction = "down";
        this.x = 0;
        this.y = 0;
        this.sprite = new PIXI.AnimatedSprite([PIXI.Texture.EMPTY]);

        this.growth = growth;
        this.regenRate = regen;
        this.level = 1;
        this.exp = 0;
        this.loadProgress();
        this.alive = true;
        this.hp = Infinity;
        this.mp = Infinity;

        /** 공격 대상 (Monster) */
        this.target = null;
        /** 대상에게 다가가서 할 일: { kind: "basic" } 또는 { kind: "skill", key } */
        this.intent = null;
        /** 스킬 이름 → 남은 재사용 대기 시간(초) */
        this.cooldowns = {};
        this.basicTimer = 0;
        /** 몬스터를 눌러 공격을 시작했으면, 마우스를 떼기 전까지 마우스로 움직이지 않음 */
        this.suppressMouseMove = false;
        this.lungeTimer = 0;
        this.lungeX = 0;
        this.lungeY = 0;
        this.flashTimer = 0;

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
        this.job = job;
        this.sheet = job.sheet;
        this.speed = job.def.speed ?? 240; // 초당 픽셀
        const [ax, ay] = job.def.anchor || [0.5, 1];
        this.sprite.anchor.set(ax, ay);
        this.sprite.animationSpeed = job.def.animationSpeed ?? 0.15;
        this.sprite.textures = this.getFrames(this.action, this.direction);
        this.sprite.play();
        this.recalcStats();
    }

    /** 직업 기본 능력치 + 레벨 보너스. HP·MP 는 바뀌기 전과 같은 비율을 유지 */
    recalcStats() {
        const base = this.job.def.stats || {};
        const g = this.growth;
        const bonus = this.level - 1;
        const hpRatio = Number.isFinite(this.hp) ? this.hp / this.maxHp : 1;
        const mpRatio = Number.isFinite(this.mp) ? this.mp / this.maxMp : 1;
        this.maxHp = (base.hp ?? 100) + bonus * (g.hp ?? 12);
        this.maxMp = (base.mp ?? 40) + bonus * (g.mp ?? 5);
        this.attack = (base.attack ?? 10) + bonus * (g.attack ?? 2);
        this.hp = this.alive ? Math.max(1, Math.round(this.maxHp * hpRatio)) : 0;
        this.mp = Math.round(this.maxMp * mpRatio);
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
            this.mp = this.maxMp;
        }
        this.saveProgress();
        return levels;
    }

    loadProgress() {
        try {
            const saved = JSON.parse(localStorage.getItem(PROGRESS_STORAGE_KEY) || "null");
            if (saved && Number.isInteger(saved.level) && saved.level >= 1) {
                this.level = saved.level;
                this.exp = Math.max(0, Number(saved.exp) || 0);
            }
        } catch (e) { }
    }

    saveProgress() {
        try {
            localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify({ level: this.level, exp: this.exp }));
        } catch (e) { }
    }

    /** @returns {boolean} 이 공격으로 쓰러졌으면 true */
    takeDamage(amount) {
        if (!this.alive) return false;
        this.hp = Math.max(0, this.hp - amount);
        this.flashTimer = HIT_FLASH;
        if (this.hp > 0) return false;
        this.alive = false;
        this.intent = null;
        this.setState("stand", this.direction);
        this.sprite.stop();
        return true;
    }

    /** 다시 일어남 (HP·MP 가득) */
    revive(x, y) {
        this.alive = true;
        this.hp = this.maxHp;
        this.mp = this.maxMp;
        this.cooldowns = {};
        this.basicTimer = 0;
        this.setPosition(x, y);
        this.sprite.play();
    }

    heal(amount) {
        const before = this.hp;
        this.hp = Math.min(this.maxHp, this.hp + amount);
        return Math.round(this.hp - before);
    }

    /** 공격 연출: 대상 쪽으로 살짝 튀어나감 */
    lunge(tx, ty) {
        const dx = tx - this.x, dy = ty - this.y;
        const d = Math.hypot(dx, dy) || 1;
        this.lungeX = dx / d;
        this.lungeY = dy / d;
        this.lungeTimer = LUNGE_TIME;
    }

    /** 대상 쪽을 바라봄 */
    face(tx, ty) {
        const dx = tx - this.x, dy = ty - this.y;
        if (Math.abs(dx) + Math.abs(dy) < 1) return;
        this.setState("stand", directionFromVector(dx, dy));
    }

    /** 재생, 재사용 대기, 연출 시간 (매 프레임) */
    tickStatus(dt) {
        if (this.alive) {
            this.hp = Math.min(this.maxHp, this.hp + (this.regenRate.hp ?? 0) * dt);
            this.mp = Math.min(this.maxMp, this.mp + (this.regenRate.mp ?? 0) * dt);
        }
        for (const key in this.cooldowns) {
            this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
        }
        this.basicTimer = Math.max(0, this.basicTimer - dt);
        this.lungeTimer = Math.max(0, this.lungeTimer - dt);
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
        if (this.alive) this.setState("stand", this.direction);
    }

    syncSprite() {
        const k = this.lungeTimer > 0 ? Math.sin(Math.PI * (1 - this.lungeTimer / LUNGE_TIME)) * LUNGE_DISTANCE : 0;
        this.sprite.position.set(Math.round(this.x + this.lungeX * k), Math.round(this.y + this.lungeY * k));
        this.sprite.zIndex = this.y;
    }

    /** 몸통 가운데 높이 (투사체 출발점, 글자 위치) */
    get bodyY() {
        return this.y - 30;
    }
}
