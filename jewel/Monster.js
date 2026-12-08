import * as PIXI from "pixi.js";

import { toColor } from "./Effects";
import ResourceManager from "./ResourceManager";

/**
 * @typedef {{
 *   name?: string, spritesheet: string, anchor?: [number, number],
 *   hp?: number, attack?: number, speed?: number,
 *   aggressive?: boolean, flying?: boolean,
 *   aggroRange?: number, attackRange?: number, attackCooldown?: number,
 *   resist?: Record<string, number>, statusResist?: Record<string, number>,
 *   exp?: number, respawn?: number,
 * }} MonsterDef manifest.json 의 monsters 항목.
 *   resist: 원소 → 저항 % (음수는 약점), statusResist: 상태 이상 계열 → 저항 % (걸릴 확률과 지속 시간을 둘 다 줄임)
 */

/** manifest.json 의 combat (원소, 저항 한계, 상태 이상) */
const combatConfig = () => ResourceManager.manifest?.combat || {};
/** 상태 이상 종류. manifest 의 키 순서가 표시 우선순위 (덧칠, 아이콘, HUD) */
const statusOrder = () => Object.keys(combatConfig().status || {});

/** 맞은 몬스터를 흰 실루엣으로 만드는 필터 (모든 몬스터가 함께 씀). RGB 를 1 로, 알파는 그대로 */
let whiteFlash = null;
const flashFilter = () => {
    if (!whiteFlash) {
        whiteFlash = new PIXI.ColorMatrixFilter();
        whiteFlash.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
    }
    return whiteFlash;
};

/** 처음 자리(집)에서 이만큼 안에서 돌아다님 */
const WANDER_RADIUS = 120;
/** 집에서 이만큼 멀어지면 쫓기를 그만두고 돌아감 */
const LEASH_RANGE = 500;
/** 상태 이상 아이콘 간격, HP 막대 위 높이 */
const STATUS_ICON_GAP = 11;
const STATUS_ICON_RISE = 8;
const KNOCKBACK_TIME = 0.15;
/** 쓰러진 뒤 그 자리에 남아 있는 시간, 사라지는 시간 */
const CORPSE_TIME = 1.2;
const DEATH_FADE = 0.4;
const SPAWN_FADE = 0.4;
const ATTACK_LUNGE = 0.2;
const HP_BAR_WIDTH = 36;

const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

/**
 * 몬스터 하나. 스프라이트시트는 오른쪽을 보는 그림이고, 왼쪽으로 갈 때 좌우를 뒤집습니다.
 * 애니메이션: idle(가만히), move(이동), die(쓰러짐, 없으면 흐려지며 사라짐)
 *
 * 상태: idle(쉬기) → wander(돌아다니기) → chase(쫓기/공격) → return(집으로 돌아가기) → dead(쓰러짐)
 */
export default class Monster {
    /** 상태 이상 아이콘 텍스처 (종류 → 텍스처). Game 이 이펙트 시트를 불러온 뒤 채움 */
    static statusTextures = {};

    /**
     * @param {string} type
     * @param {MonsterDef} def
     * @param {PIXI.Spritesheet} sheet
     */
    constructor(type, def, sheet, x, y) {
        this.type = type;
        this.def = def;
        this.sheet = sheet;
        this.name = def.name || type;
        this.homeX = this.x = x;
        this.homeY = this.y = y;
        this.maxHp = def.hp ?? 30;
        this.hp = this.maxHp;
        this.speed = def.speed ?? 60;
        this.state = "idle";
        this.waitTime = Math.random() * 3;
        this.attackTimer = 0;
        this.flashTimer = 0;
        /** 흰 번쩍임 필터를 걸어 두었는지 */
        this.flashOn = false;
        this.knockTimer = 0;
        this.knockVX = 0;
        this.knockVY = 0;
        this.lungeTimer = 0;
        this.lungeDir = 1;
        this.deadTime = 0;
        this.respawnTimer = 0;
        this.spawnFade = 0;
        this.targeted = false;
        /**
         * 상태 이상. stun·freeze: { time }, slow·armor_down·attack_down: { power, time },
         * poison: { stacks: [{ dps, ticks }], acc }
         */
        this.status = {};
        this.statusKey = "";

        this.container = new PIXI.Container();
        this.sprite = new PIXI.AnimatedSprite(sheet.animations.idle);
        const [ax, ay] = def.anchor || [0.5, 1];
        this.sprite.anchor.set(ax, ay);
        this.sprite.animationSpeed = 0.12;
        this.sprite.play();
        this.anim = "idle";

        this.width = this.sprite.texture.width;
        this.height = this.sprite.texture.height;
        this.anchorY = ay;

        this.hpBar = new PIXI.Graphics();
        this.hpBar.y = -this.height * ay - 6;
        this.hpBar.visible = false;
        this.statusIcons = new PIXI.Container();
        this.statusIcons.y = this.hpBar.y - STATUS_ICON_RISE;

        this.container.addChild(this.sprite, this.hpBar, this.statusIcons);
        this.sync();
    }

    get alive() {
        return this.state !== "dead";
    }

    /** 몸통 가운데 높이 (투사체·글자 위치) */
    get bodyY() {
        return this.y - this.height * this.anchorY * 0.55;
    }

    /** 머리 위 높이 */
    get topY() {
        return this.y - this.height * this.anchorY;
    }

    /** 화면에 그려지는 사각형 (클릭 판정, 화면 밖 생략) */
    get viewRect() {
        return {
            left: this.x - this.width / 2,
            top: this.y - this.height * this.anchorY - 10,
            width: this.width,
            height: this.height + 10,
        };
    }

    /** 쓰러지는 연출이 끝나기 전까지는 보임 */
    get shown() {
        return this.alive || this.deadTime < this.corpseTime + DEATH_FADE;
    }

    get corpseTime() {
        return this.sheet.animations.die?.length ? CORPSE_TIME : 0;
    }

    /** 원소 저항 % (manifest combat.resistFloor ~ resistCap 으로 자름, 없으면 0) */
    resist(element) {
        const c = combatConfig();
        const value = this.def.resist?.[element] ?? 0;
        return Math.max(c.resistFloor ?? -100, Math.min(c.resistCap ?? 75, value));
    }

    // ------------------------------------------------------------ 상태 이상

    /** 상태 이상 계열 저항 % (0 ~ combat.statusResistCap) */
    statusResist(family) {
        const value = this.def.statusResist?.[family] ?? 0;
        return Math.max(0, Math.min(combatConfig().statusResistCap ?? 90, value));
    }

    /**
     * 상태 이상 걸기. 지속 시간은 계열 저항만큼 줄어듦 (세기는 그대로)
     * - 행동 제한(stun, freeze): 남은 시간과 새 시간 중 긴 쪽
     * - 약화(slow, armor_down, attack_down): 센 것 하나만 (세기가 크면 바꿈, 같으면 시간만 긴 쪽, 작으면 무시)
     * - 중독(poison): 겹마다 따로, 최대 maxStacks 겹. 가득 차면 남은 횟수가 가장 적은 겹을 새 겹으로
     * @param {string} type
     * @param {{ time?: number, power?: number, base?: number }} options base: 중독의 바탕 피해 (맞힌 피해)
     * @returns {boolean} 걸렸거나 늘어났으면 true
     */
    addStatus(type, { time = 0, power = 0, base = 0 } = {}) {
        const def = combatConfig().status?.[type];
        if (!def || !this.alive || this.state === "return") return false;
        time *= 1 - this.statusResist(def.family) / 100;
        if (!(time > 0)) return false;
        const cur = this.status[type];
        let changed = false;
        if (def.family === "control") {
            if (!cur || time > cur.time) {
                this.status[type] = { time };
                changed = true;
            }
        } else if (def.family === "weaken") {
            power = Math.min(power, def.maxPower ?? power);
            if (!(power > 0)) return false;
            if (!cur || power > cur.power) {
                this.status[type] = { power, time };
                changed = true;
            } else if (power === cur.power && time > cur.time) {
                cur.time = time;
                changed = true;
            }
        } else if (type === "poison") {
            const tick = def.tick ?? 0.5;
            const stack = { dps: base * power / 100, ticks: Math.max(1, Math.round(time / tick)) };
            const poison = cur || (this.status.poison = { stacks: [], acc: 0 });
            if (poison.stacks.length < (def.maxStacks ?? 5)) poison.stacks.push(stack);
            else {
                let least = 0;
                poison.stacks.forEach((s, i) => { if (s.ticks < poison.stacks[least].ticks) least = i; });
                poison.stacks[least] = stack;
            }
            changed = true;
        }
        this.refreshLook();
        return changed;
    }

    clearStatus() {
        this.status = {};
        this.refreshLook();
    }

    /** 빙결은 직접 맞으면 풀림 */
    breakFreeze() {
        if (!this.status.freeze) return;
        delete this.status.freeze;
        this.refreshLook();
    }

    /** 둔화: 이동 속도·공격 간격 충전·애니메이션 속도 배율 */
    get moveRate() {
        return 1 - (this.status.slow?.power ?? 0) / 100;
    }

    /** 기절·빙결: 움직이지도 공격하지도 못함 */
    get disabled() {
        return !!(this.status.stun || this.status.freeze);
    }

    /** 방어 약화: 받는 피해 배율 */
    get damageTakenRate() {
        return 1 + (this.status.armor_down?.power ?? 0) / 100;
    }

    /** 공격 약화: 주는 피해 배율 */
    get damageDealtRate() {
        return 1 - (this.status.attack_down?.power ?? 0) / 100;
    }

    /** 화면 표시용 상태 목록 (우선순위 순) */
    statusList() {
        const defs = combatConfig().status || {};
        return statusOrder().filter(type => this.status[type]).map(type => {
            const st = this.status[type], def = defs[type];
            const stacks = st.stacks ? st.stacks.length : 1;
            const remaining = st.stacks ? Math.max(...st.stacks.map(s => s.ticks)) * (def.tick ?? 0.5) - st.acc : st.time;
            return { type, name: def.name || type, color: def.color, stacks, remaining: Math.max(0, remaining) };
        });
    }

    /**
     * 상태 이상 시간 흐름과 중독 피해 (살아 있을 때 update 맨 앞에서)
     * @param {number} dt
     * @param {{ onDot?: (m: Monster, type: string, amount: number) => void }} ctx
     */
    updateStatus(dt, ctx) {
        let ended = false;
        for (const type of Object.keys(this.status)) {
            const st = this.status[type];
            if (st.stacks) continue;
            st.time -= dt;
            if (st.time <= 0) {
                delete this.status[type];
                ended = true;
            }
        }
        const poison = this.status.poison;
        if (poison) {
            const def = combatConfig().status?.poison || {};
            const tick = def.tick ?? 0.5;
            poison.acc += dt;
            while (poison.acc >= tick && poison.stacks.length) {
                poison.acc -= tick;
                const dps = poison.stacks.reduce((sum, s) => sum + s.dps, 0);
                const amount = Math.max(1, Math.round(dps * tick * (1 - this.resist(def.element ?? "poison") / 100) * this.damageTakenRate));
                ctx.onDot?.(this, "poison", amount);
                if (!this.alive) return;
                poison.stacks.forEach(s => s.ticks--);
                poison.stacks = poison.stacks.filter(s => s.ticks > 0);
            }
            if (!poison.stacks.length) {
                delete this.status.poison;
                ended = true;
            }
        }
        if (ended) this.refreshLook();
    }

    /** 맞은 뒤 흰 번쩍임 중인지 */
    get flashing() {
        return this.flashTimer > 0;
    }

    /** 덧칠(맞은 흰 번쩍임 → 상태 이상 우선순위), 애니메이션 속도, 상태 아이콘 */
    refreshLook() {
        const defs = combatConfig().status || {};
        const types = statusOrder().filter(type => this.status[type]);
        const flashing = this.flashing;
        if (flashing !== this.flashOn) {
            this.flashOn = flashing;
            this.sprite.filters = flashing ? [flashFilter()] : null;
        }
        if (flashing) this.sprite.tint = 0xffffff;
        else this.sprite.tint = types.length ? toColor(defs[types[0]].tint) : 0xffffff;
        if (this.alive) this.sprite.animationSpeed = this.status.freeze ? 0 : 0.12 * this.moveRate;
        const key = this.alive ? types.join(",") : "";
        if (key !== this.statusKey) {
            this.statusKey = key;
            this.statusIcons.removeChildren().forEach(c => c.destroy());
            const shown = this.alive ? types.filter(type => Monster.statusTextures[type]) : [];
            shown.forEach((type, i) => {
                const icon = new PIXI.Sprite(Monster.statusTextures[type]);
                icon.anchor.set(0.5);
                icon.name = type;
                icon.x = (i - (shown.length - 1) / 2) * STATUS_ICON_GAP;
                this.statusIcons.addChild(icon);
            });
        }
        this.statusIcons.visible = this.alive;
    }

    contains(px, py, padding = 6) {
        if (!this.alive) return false;
        const left = this.x - this.width / 2 - padding;
        const top = this.y - this.height * this.anchorY - padding;
        return px >= left && px <= left + this.width + padding * 2 && py >= top && py <= top + this.height + padding * 2;
    }

    /**
     * 공격받음
     * @returns {boolean} 이 공격으로 쓰러졌으면 true
     */
    hit(damage, fromX, fromY, knockback = 0, { flash = true } = {}) {
        if (!this.alive) return false;
        this.hp -= damage;
        if (flash) {
            this.flashTimer = combatConfig().hitFlash ?? 0.08;
            this.refreshLook();
        }
        if (knockback > 0) {
            const d = dist(fromX, fromY, this.x, this.y) || 1;
            this.knockVX = (this.x - fromX) / d * knockback / KNOCKBACK_TIME;
            this.knockVY = (this.y - fromY) / d * knockback / KNOCKBACK_TIME;
            this.knockTimer = KNOCKBACK_TIME;
        }
        if (this.hp <= 0) {
            this.die();
            return true;
        }
        this.provoke();
        return false;
    }

    /** 공격받으면 먼저 공격하지 않는 몬스터도 쫓아옴 (집으로 돌아가는 중에는 무시) */
    provoke() {
        if (this.state === "dead" || this.state === "return") return;
        if (this.state !== "chase") this.attackTimer = Math.max(this.attackTimer, 0.4);
        this.state = "chase";
    }

    /** 주인공이 쓰러졌을 때 등: 싸움을 그만두고 집으로 */
    calm() {
        if (this.state !== "chase") return;
        this.state = "return";
        this.clearStatus();
    }

    die() {
        this.hp = 0;
        this.state = "dead";
        this.deadTime = 0;
        this.respawnTimer = this.def.respawn ?? 10;
        this.knockTimer = 0;
        this.flashTimer = 0;
        this.flashOn = false;
        this.sprite.filters = null;
        this.status = {};
        this.refreshLook();
        this.hpBar.visible = false;
        const die = this.sheet.animations.die;
        if (die?.length) {
            this.anim = "die";
            this.sprite.textures = die;
            this.sprite.loop = false;
            this.sprite.animationSpeed = 0.2;
            this.sprite.gotoAndPlay(0);
        } else {
            this.sprite.stop();
        }
    }

    respawn() {
        this.x = this.homeX;
        this.y = this.homeY;
        this.hp = this.maxHp;
        this.state = "idle";
        this.waitTime = 1 + Math.random() * 2;
        this.spawnFade = SPAWN_FADE;
        this.container.alpha = 0;
        this.sprite.loop = true;
        this.sprite.animationSpeed = 0.12;
        this.anim = null;
        this.setAnim("idle");
        this.clearStatus();
    }

    /**
     * @param {number} dt 초
     * @param {{
     *   map: import("./FieldMap").default, hero: import("./Hero").default, onAttack: (m: Monster) => void,
     *   onDot?: (m: Monster, type: string, amount: number) => void,
     * }} ctx
     */
    update(dt, ctx) {
        if (this.state === "dead") {
            this.attackTimer = Math.max(0, this.attackTimer - dt);
            this.deadTime += dt;
            this.container.alpha = Math.max(0, Math.min(1, 1 - (this.deadTime - this.corpseTime) / DEATH_FADE));
            this.respawnTimer -= dt;
            if (this.respawnTimer <= 0) this.respawn();
            this.sync();
            return;
        }

        this.updateStatus(dt, ctx);
        if (!this.alive) {
            this.sync();
            return;
        }

        if (this.spawnFade > 0) {
            this.spawnFade = Math.max(0, this.spawnFade - dt);
            this.container.alpha = 1 - this.spawnFade / SPAWN_FADE;
        }

        if (this.knockTimer > 0) {
            const t = Math.min(dt, this.knockTimer);
            this.knockTimer -= t;
            this.moveBy(this.knockVX * t, this.knockVY * t, ctx.map);
        }

        // 기절·빙결: 밀려나기만 하고 아무것도 못 함 (기절은 서 있는 그림, 빙결은 그림이 멈춤)
        if (this.disabled) {
            if (this.status.stun && !this.status.freeze) this.setAnim("idle");
            this.endUpdate(dt);
            return;
        }
        const rate = this.moveRate;
        this.attackTimer = Math.max(0, this.attackTimer - dt * rate);

        const hero = ctx.hero;
        const heroAlive = !!hero?.alive;
        const dHero = heroAlive ? dist(this.x, this.y, hero.x, hero.y) : Infinity;
        const dHome = dist(this.x, this.y, this.homeX, this.homeY);
        const def = this.def;
        let moving = false;

        const canAggro = def.aggressive !== false && heroAlive && dHero < (def.aggroRange ?? 150);

        switch (this.state) {
            case "idle":
                if (canAggro) {
                    this.provoke();
                    break;
                }
                this.waitTime -= dt;
                if (this.waitTime <= 0) {
                    const a = Math.random() * Math.PI * 2;
                    const r = Math.random() * WANDER_RADIUS;
                    this.wanderX = this.homeX + Math.cos(a) * r;
                    this.wanderY = this.homeY + Math.sin(a) * r * 0.6;
                    this.state = "wander";
                }
                break;

            case "wander": {
                if (canAggro) {
                    this.provoke();
                    break;
                }
                const arrived = this.moveToward(this.wanderX, this.wanderY, this.speed * 0.5 * rate * dt, ctx.map);
                moving = !arrived;
                if (arrived) {
                    this.state = "idle";
                    this.waitTime = 1.5 + Math.random() * 2.5;
                }
                break;
            }

            case "chase":
                if (!heroAlive || dHome > LEASH_RANGE) {
                    this.state = "return";
                    this.clearStatus();
                    break;
                }
                if (dHero <= (def.attackRange ?? 40)) {
                    this.face(hero.x - this.x);
                    if (this.attackTimer <= 0) {
                        this.attackTimer = def.attackCooldown ?? 1.2;
                        this.lungeTimer = ATTACK_LUNGE;
                        ctx.onAttack(this);
                    }
                } else {
                    this.moveToward(hero.x, hero.y, this.speed * rate * dt, ctx.map);
                    moving = true;
                }
                break;

            case "return": {
                this.hp = Math.min(this.maxHp, this.hp + this.maxHp * dt);
                const arrived = this.moveToward(this.homeX, this.homeY, this.speed * 1.6 * dt, ctx.map);
                moving = !arrived;
                if (arrived) {
                    this.hp = this.maxHp;
                    this.state = "idle";
                    this.waitTime = 1 + Math.random() * 2;
                }
                break;
            }
        }

        this.setAnim(moving ? "move" : "idle");
        this.endUpdate(dt);
    }

    /** 맞은 번쩍임·덧칠, 공격 튀어나감, 위치 */
    endUpdate(dt) {
        if (this.flashTimer > 0) this.flashTimer -= dt;
        this.refreshLook();
        if (this.lungeTimer > 0) this.lungeTimer = Math.max(0, this.lungeTimer - dt);
        this.sync();
    }

    /** @returns {boolean} 도착했거나 더 갈 수 없으면 true */
    moveToward(tx, ty, step, map) {
        const dx = tx - this.x, dy = ty - this.y;
        const d = Math.hypot(dx, dy);
        if (d <= Math.max(step, 2)) {
            this.moveBy(dx, dy, map);
            return true;
        }
        this.face(dx);
        const moved = this.moveBy(dx / d * step, dy / d * step, map);
        return moved < step * 0.2;
    }

    /** 가로·세로를 따로 검사해서 이동. 날아다니는 몬스터는 맵 안에서만 자유롭게 이동 */
    moveBy(dx, dy, map) {
        const ox = this.x, oy = this.y;
        if (this.def.flying) {
            this.x = Math.max(8, Math.min(map.pixelWidth - 8, this.x + dx));
            this.y = Math.max(8, Math.min(map.pixelHeight - 8, this.y + dy));
        } else {
            if (!map.isBlockedAt(this.x + dx, this.y)) this.x += dx;
            if (!map.isBlockedAt(this.x, this.y + dy)) this.y += dy;
        }
        return Math.hypot(this.x - ox, this.y - oy);
    }

    face(dx) {
        if (Math.abs(dx) < 0.5) return;
        this.lungeDir = dx < 0 ? -1 : 1;
        this.sprite.scale.x = this.lungeDir;
    }

    setAnim(name) {
        if (this.anim === name) return;
        const frames = this.sheet.animations[name];
        if (!frames?.length) return;
        this.anim = name;
        this.sprite.textures = frames;
        this.sprite.play();
    }

    drawHpBar() {
        const show = this.alive && (this.targeted || this.hp < this.maxHp);
        this.hpBar.visible = show;
        if (!show) return;
        const ratio = Math.max(0, this.hp / this.maxHp);
        const key = Math.round(ratio * HP_BAR_WIDTH);
        if (key === this.barKey) return;
        this.barKey = key;
        const g = this.hpBar;
        g.clear();
        g.beginFill(0x000000, 0.7);
        g.drawRect(-HP_BAR_WIDTH / 2 - 1, -1, HP_BAR_WIDTH + 2, 6);
        g.endFill();
        g.beginFill(ratio > 0.5 ? 0x7bd389 : ratio > 0.25 ? 0xffd166 : 0xef476f);
        g.drawRect(-HP_BAR_WIDTH / 2, 0, HP_BAR_WIDTH * ratio, 4);
        g.endFill();
    }

    sync() {
        // 공격할 때 앞으로 살짝 튀어나감
        const lunge = this.lungeTimer > 0 ? Math.sin(Math.PI * (1 - this.lungeTimer / ATTACK_LUNGE)) * 8 * this.lungeDir : 0;
        this.container.position.set(Math.round(this.x + lunge), Math.round(this.y));
        this.container.zIndex = this.y;
        this.drawHpBar();
    }
}
