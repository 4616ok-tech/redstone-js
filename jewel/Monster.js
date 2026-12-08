import * as PIXI from "pixi.js";

import ResourceManager from "./ResourceManager";

/**
 * @typedef {{
 *   name?: string, spritesheet: string, anchor?: [number, number],
 *   hp?: number, attack?: number, speed?: number,
 *   aggressive?: boolean, flying?: boolean,
 *   aggroRange?: number, attackRange?: number, attackCooldown?: number,
 *   resist?: Record<string, number>,
 *   exp?: number, respawn?: number,
 * }} MonsterDef manifest.json 의 monsters 항목. resist: 원소 → 저항 % (음수는 약점)
 */

/** manifest.json 의 combat (원소, 저항 한계) */
const combatConfig = () => ResourceManager.manifest?.combat || {};

/** 처음 자리(집)에서 이만큼 안에서 돌아다님 */
const WANDER_RADIUS = 120;
/** 집에서 이만큼 멀어지면 쫓기를 그만두고 돌아감 */
const LEASH_RANGE = 500;
const HIT_FLASH = 0.12;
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
        this.knockTimer = 0;
        this.knockVX = 0;
        this.knockVY = 0;
        this.lungeTimer = 0;
        this.lungeDir = 1;
        this.deadTime = 0;
        this.respawnTimer = 0;
        this.spawnFade = 0;
        this.targeted = false;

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

        this.container.addChild(this.sprite, this.hpBar);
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
    hit(damage, fromX, fromY, knockback = 0) {
        if (!this.alive) return false;
        this.hp -= damage;
        this.flashTimer = HIT_FLASH;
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
        if (this.state === "chase") this.state = "return";
    }

    die() {
        this.hp = 0;
        this.state = "dead";
        this.deadTime = 0;
        this.respawnTimer = this.def.respawn ?? 10;
        this.knockTimer = 0;
        this.flashTimer = 0;
        this.sprite.tint = 0xffffff;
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
    }

    /**
     * @param {number} dt 초
     * @param {{ map: import("./FieldMap").default, hero: import("./Hero").default, onAttack: (m: Monster) => void }} ctx
     */
    update(dt, ctx) {
        this.attackTimer = Math.max(0, this.attackTimer - dt);

        if (this.state === "dead") {
            this.deadTime += dt;
            this.container.alpha = Math.max(0, Math.min(1, 1 - (this.deadTime - this.corpseTime) / DEATH_FADE));
            this.respawnTimer -= dt;
            if (this.respawnTimer <= 0) this.respawn();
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
                const arrived = this.moveToward(this.wanderX, this.wanderY, this.speed * 0.5 * dt, ctx.map);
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
                    this.moveToward(hero.x, hero.y, this.speed * dt, ctx.map);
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

        if (this.flashTimer > 0) this.flashTimer -= dt;
        this.sprite.tint = this.flashTimer > 0 ? 0xff7070 : 0xffffff;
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
