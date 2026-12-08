import * as PIXI from "pixi.js";

import { toColor } from "../Effects";

/**
 * 실행 중인 스킬 하나.
 * 엔진 원작 코드 game/skill/ActiveSkill.js 의 동작을 옮겼습니다. 원작 코드의 종류 이름과의 대응:
 * - continuous: SKILL_TYPE_BIT_GLIDER (연속 공격). 시전자의 발사 프레임에 투사체 여러 발을 부채꼴(20px 간격)로 동시에 날림
 * - missile:    SKILL_TYPE_SPECIAL_MISSILE. 대상을 따라 날아가다가, 거리가 더 줄지 않으면 맞음
 * - explosion:  SKILL_TYPE_EXPLOSION_DEPEND_ON_IMAGE. 발사 프레임 → 시전 시간 → 폭발 그림, 데미지 프레임에 범위 타격
 * - rain:       SKILL_TYPE_WATER_FALL. 대상 주변 원을 따라 여러 번 + 지속 시간 동안 무작위 위치에 작은 폭발
 * 아래 종류는 원작 코드에 없어서 같은 방식(발사 프레임에 실행)으로 추가했습니다.
 * - melee: 근접 타격 / self_area: 자기 주변 범위 / heal: 회복 / buff: 잠깐 능력치 올리기
 */

/** 원작 코드의 화살 간격 (castBitGlider 의 arrowGab) */
const ARROW_GAB = 20;
/** 원작 코드는 60fps 프레임 단위 */
const SYNC_FPS = 60;
/** 바닥 원은 세로로 눌린 타원 */
const OVAL = 0.55;

const random = (n) => Math.floor(Math.random() * (n + 1));

export default class ActiveSkill {
    /**
     * @param {import("./SkillManager").default} manager
     * @param {{
     *   type: string, skill: object, caster?: import("../Hero").default | null,
     *   target?: import("../Monster").default | null, x?: number, y?: number, tx?: number, ty?: number,
     *   damage?: number, token?: { cpGained: boolean } | null,
     * }} options token: 한 번 시전에 하나 (CP 버는 스킬이 처음 맞힐 때 한 번만 CP 를 얻도록). 투사체는 시전의 것을 받음
     */
    constructor(manager, { type, skill, caster = null, target = null, x = 0, y = 0, tx = 0, ty = 0, damage = 0, token = null }) {
        this.manager = manager;
        this.type = type;
        this.skill = skill;
        this.caster = caster;
        this.target = target;
        this.pos = { x, y };
        this.posTarget = { x: tx, y: ty };
        this.damage = damage;
        this.token = token || { cpGained: false };
        this.waitTrigger = true;
        this.done = false;
    }

    get combat() {
        return this.manager.combat;
    }

    get effects() {
        return this.manager.effects;
    }

    /** 시전자의 발사 프레임을 기다리는 종류 */
    fire() {
        switch (this.type) {
            case "missile":
                return this.fireSpecialMissile();
            default:
                // 원작 코드: caster.action(...) 으로 공격 동작을 시작하고, 발사 프레임(isTriggerFrame)에 실행
                this.waitTrigger = true;
                return true;
        }
    }

    /** @returns {boolean} 끝났으면 true */
    update(dt) {
        if (this.done) return true;

        if (this.waitTrigger && this.type !== "missile") {
            const caster = this.caster;
            if (!caster?.alive) return true;
            if (caster.isTriggerFrame) {
                this.waitTrigger = false;
                this.onTrigger();
            } else if (!caster.attacking) {
                // 공격 동작이 끊김 (이동 등)
                return true;
            }
            return this.done;
        }

        switch (this.type) {
            case "missile": return this.updateSpecialMissile(dt);
            case "explosion": return this.updateExplosion(dt);
            case "rain": return this.updateWaterFall(dt);
            default: return true;
        }
    }

    onTrigger() {
        const { caster, target } = this;
        if (target) {
            this.posTarget.x = target.x;
            this.posTarget.y = target.y;
        }
        switch (this.type) {
            case "continuous":
                this.castBitGlider();
                this.done = true;
                break;
            case "explosion":
                this.castExplosionTypeSkill();
                break;
            case "rain":
                this.castingTime = this.skill.castingTime ?? 0;
                this.casting = false;
                break;
            case "melee":
                this.castMelee();
                this.done = true;
                break;
            case "self_area":
                this.posTarget.x = caster.x;
                this.posTarget.y = caster.y;
                this.castSelfArea();
                this.done = true;
                break;
            case "heal":
                this.combat.healHero(this.skill);
                this.done = true;
                break;
            case "buff":
                this.combat.buffHero(this.skill);
                this.done = true;
                break;
            default:
                console.warn(`[ActiveSkill] 알 수 없는 스킬 종류: ${this.type}`);
                this.done = true;
        }
    }

    // ------------------------------------------------------------ continuous (BIT_GLIDER)

    castBitGlider() {
        const { caster, target, skill } = this;
        if (!caster || !target?.alive) return;

        let shotCount = skill.shots ?? 1;
        let distance = ARROW_GAB / 2;
        const casterArrowHeight = caster.bodyHeight * 2 / 3;
        const angle = Math.atan2(target.y - caster.y, target.x - caster.x);
        const gliderAngle1 = angle + Math.PI / 2;
        const gliderAngle2 = angle - Math.PI / 2;
        const x = caster.x, y = caster.y;
        const cast = (px, py) => this.manager.castSpecialMissile(caster, target, px, py - casterArrowHeight, skill, this.combat.rollDamage(skill.power ?? 1, skill), this.token);

        if (shotCount % 2 === 1) {
            shotCount--;
            cast(x, y);
            distance = ARROW_GAB;
        }

        for (let i = 0; i < shotCount / 2; i++) {
            cast(x + Math.cos(gliderAngle1) * distance, y + Math.sin(gliderAngle1) * distance * OVAL);
            cast(x + Math.cos(gliderAngle2) * distance, y + Math.sin(gliderAngle2) * distance * OVAL);
            distance += ARROW_GAB;
        }
    }

    // ------------------------------------------------------------ missile (SPECIAL_MISSILE)

    fireSpecialMissile() {
        const fx = this.effects.get(this.skill.missile);
        if (!fx) return false;
        this.spin = !!fx.def.spin;
        this.sprite = new PIXI.Sprite(fx.textures[0]);
        const [ax, ay] = fx.def.anchor || [0.5, 0.5];
        this.sprite.anchor.set(ax, ay);
        if (this.skill.missileTint) this.sprite.tint = toColor(this.skill.missileTint);
        this.effects.layer.addChild(this.sprite);
        this.lastDistance = Infinity;
        this.waitTrigger = false;
        this.updateMissileTarget();
        this.sprite.position.set(this.pos.x, this.pos.y);
        this.sprite.rotation = Math.atan2(this.posTarget.y - this.pos.y, this.posTarget.x - this.pos.x);
        return true;
    }

    updateMissileTarget() {
        if (this.target?.alive) {
            this.posTarget.x = this.target.x;
            this.posTarget.y = this.target.bodyY;
        }
    }

    updateSpecialMissile(dt) {
        const pos = this.pos;
        this.updateMissileTarget();

        const dx = this.posTarget.x - pos.x, dy = this.posTarget.y - pos.y;
        const dist = Math.hypot(dx, dy);
        const step = (this.skill.speed ?? 700) * dt;
        if (dist > 0) {
            const move = Math.min(step, dist);
            pos.x += dx / dist * move;
            pos.y += dy / dist * move;
        }
        const currentRange = Math.hypot(this.posTarget.x - pos.x, this.posTarget.y - pos.y);

        if (currentRange >= this.lastDistance || currentRange < 1) {
            if (this.target?.alive) {
                this.combat.strike(this.target, this.damage, {
                    hitEffect: this.skill.hitEffect ?? "hit",
                    knockback: this.skill.knockback,
                    from: this.caster,
                    skill: this.skill,
                    token: this.token,
                });
            }
            this.destroySprite();
            return true;
        }

        this.lastDistance = currentRange;
        this.sprite.position.set(Math.round(pos.x), Math.round(pos.y));
        if (this.spin) this.sprite.rotation += dt * 14;
        else this.sprite.rotation = Math.atan2(dy, dx);
        return false;
    }

    destroySprite() {
        this.sprite?.destroy();
        this.sprite = null;
    }

    // ------------------------------------------------------------ explosion (EXPLOSION_DEPEND_ON_IMAGE)

    castExplosionTypeSkill() {
        this.castingTime = this.skill.castingTime ?? 0;
        this.exploded = false;
    }

    updateExplosion(dt) {
        if (this.exploded) return this.explosionDone;
        if (this.castingTime > 0) {
            this.castingTime -= dt;
            return false;
        }
        this.exploded = true;
        this.explosionDone = false;
        this.explode(this.posTarget.x, this.posTarget.y, this.skill, () => {
            this.explosionDone = true;
        });
        return this.explosionDone;
    }

    /**
     * 폭발 그림을 재생하고, 데미지 프레임에 범위 안의 몬스터를 때림
     * @param {{ effect?: string, radius?: number, power?: number, shake?: number, hitEffect?: string, knockback?: number }} def
     */
    explode(x, y, def, onEnd, radius = def.radius ?? 80) {
        const fx = this.effects.get(def.effect);
        const damageFrame = fx?.def.damageFrame ?? 0;
        let hit = false;
        const strike = () => {
            if (hit) return;
            hit = true;
            if (def.shake) this.manager.game.shake(def.shake);
            this.combat.strikeArea(x, y, radius, def.power ?? 1, {
                hitEffect: def.hitEffect ?? "hit",
                knockback: def.knockback,
                from: { x, y },
                skill: def,
                token: this.token,
                // 낙하 타격(rain)은 치명타여도 멈추지 않음
                hitStop: this.type !== "rain",
            });
        };
        const played = this.effects.anim(def.effect, x, y, {
            tint: def.tint ?? null,
            scale: def.effectScale ?? 1,
            onFrame: (frame) => {
                if (frame === damageFrame) strike();
                if (fx && frame === fx.textures.length - 1) onEnd?.();
            },
        });
        if (!played) {
            strike();
            onEnd?.();
        }
    }

    // ------------------------------------------------------------ rain (WATER_FALL)

    castWaterFall() {
        this.casting = true;
        this.upkeepTime = this.skill.duration ?? 1.5;
        this.tickTime = 0;
        const hitRange = this.skill.radius ?? 100;
        const hitCount = this.skill.strikes ?? 6;
        for (let i = 0; i < hitCount; i++) {
            this.strikeWaterFall(360 / hitCount * i + random(20), hitRange / 2 + random(hitRange / 2));
        }
    }

    strikeWaterFall(angle, distance) {
        const rad = angle * Math.PI / 180;
        const x = this.posTarget.x + Math.cos(rad) * distance;
        const y = this.posTarget.y + Math.sin(rad) * distance * OVAL;
        this.explode(x, y, this.skill, null, this.skill.strikeRadius ?? 40);
    }

    updateWaterFall(dt) {
        if (!this.casting) {
            if (this.castingTime > 0) {
                this.castingTime -= dt;
                return false;
            }
            this.castWaterFall();
            return false;
        }

        this.upkeepTime -= dt;
        if (this.upkeepTime <= 0) return true;

        // 원작 코드는 1프레임(1/60초)마다 random(0, hitPeriod) == 0 이면 한 번 떨어뜨림
        const hitRange = this.skill.radius ?? 100;
        const hitPeriod = this.skill.period ?? 3;
        this.tickTime += dt;
        while (this.tickTime >= 1 / SYNC_FPS) {
            this.tickTime -= 1 / SYNC_FPS;
            if (random(hitPeriod) === 0) this.strikeWaterFall(random(360), random(hitRange));
        }
        return false;
    }

    // ------------------------------------------------------------ melee, self_area (추가)

    castMelee() {
        const { target, skill, caster } = this;
        if (!target?.alive) return;
        const hits = skill.hits ?? 1;
        if (skill.shake) this.manager.game.shake(skill.shake);
        for (let i = 0; i < hits; i++) {
            this.effects.after(i * 0.08, () => {
                if (!target.alive) return;
                this.combat.strike(target, this.combat.rollDamage(skill.power ?? 1, skill), {
                    hitEffect: skill.hitEffect ?? "hit",
                    knockback: i === hits - 1 ? skill.knockback : 0,
                    from: caster,
                    skill,
                    token: this.token,
                });
            });
        }
    }

    castSelfArea() {
        const { caster, skill } = this;
        if (skill.effect) this.effects.anim(skill.effect, 0, 0, { follow: caster, tint: skill.tint ?? null, scale: skill.effectScale ?? 1 });
        if (skill.shake) this.manager.game.shake(skill.shake);
        this.combat.strikeArea(caster.x, caster.y, skill.radius ?? 100, skill.power ?? 1, {
            hitEffect: skill.hitEffect ?? "hit",
            knockback: skill.knockback,
            from: caster,
            skill,
            token: this.token,
        });
    }

    reset() {
        this.destroySprite();
        this.done = true;
    }
}
