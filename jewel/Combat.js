import { addHitEffect } from "./HitEffect";
import Items from "./Items";
import ResourceManager from "./ResourceManager";

/** 스킬 단축키 (e.code 기준이라 한글 입력 상태에서도 동작) */
export const SKILL_KEYS = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyA", "KeyS", "KeyD", "KeyF"];
export const SKILL_KEY_LABELS = ["Q", "W", "E", "R", "A", "S", "D", "F"];

/** 대상 없이 스킬을 쓰면, 스킬 사거리 + 이 거리 안의 가장 가까운 몬스터를 자동으로 고름 */
const AUTO_TARGET_EXTRA = 160;
const DEFAULT_BASIC = { type: "melee", hits: 1, power: 1, range: 60, cooldown: 0.8, hitEffect: "hit" };

const variance = () => 0.85 + Math.random() * 0.3;
const CRIT_MULTIPLIER = 1.5;
/** 받는 데미지 = 공격 × DEFENSE_K / (DEFENSE_K + 방어력) */
const DEFENSE_K = 40;

/**
 * @typedef {{
 *   name?: string, type: "continuous" | "explosion" | "rain" | "melee" | "self_area" | "heal",
 *   power?: number, range?: number, radius?: number, knockback?: number, shots?: number, hits?: number,
 *   missile?: string, speed?: number, effect?: string, hitEffect?: string, castingTime?: number, shake?: number,
 *   strikes?: number, strikeRadius?: number, duration?: number, period?: number, heal?: number,
 *   cp?: number, cooldown?: number, color?: string, sound?: string,
 *   element?: string, status?: { type: string, chance?: number, time?: number, power?: number }, cpGainOnHit?: number,
 * }} SkillDef manifest.json 의 skills 항목 (직업의 basicAttack 도 같은 형식).
 *   element: 피해 원소 (없으면 물리), status: 맞을 때마다 chance(%) 로 거는 상태 이상 (time 초, power 는 종류마다 뜻이 다름),
 *   cpGainOnHit: 한 번 시전에 처음 맞힐 때 한 번만 얻는 CP (CP 충전 % 가 더해짐)
 */

/**
 * 주인공과 몬스터의 싸움.
 * 몬스터를 누르면 다가가서 공격 동작을 하고, 발사 프레임에 스킬이 실행됩니다(jewel/skill/).
 * 엔진 원작 코드 game/Player.js 의 useSkillToTarget → actor.attackToActorByContinuousAttack 흐름을 따릅니다.
 */
export default class Combat {
    /** @param {import("./Game").default} game */
    constructor(game) {
        this.game = game;
    }

    get hero() {
        return this.game.hero;
    }

    get monsters() {
        return this.game.monsters;
    }

    get effects() {
        return this.game.effects;
    }

    get skillManager() {
        return this.game.skillManager;
    }

    /** @returns {Record<string, SkillDef>} */
    get skills() {
        return ResourceManager.manifest?.skills || {};
    }

    /** @returns {SkillDef} */
    get basicDef() {
        return this.hero.formDef.basicAttack || DEFAULT_BASIC;
    }

    /** 단축 칸 (Q W E R A S D F) 의 내용: 스킬 { type, key, skill } 또는 아이템 { type, id } */
    slotAt(index) {
        const entry = this.hero?.quickbar[index];
        if (!entry) return null;
        if (entry.type === "item") return Items.def(entry.id) ? { type: "item", id: entry.id } : null;
        const key = this.hero.resolveSkill(entry.key);
        const skill = this.skills[key];
        return skill ? { type: "skill", key, skill } : null;
    }

    /** 지금 모습으로 쓸 수 있는 스킬인지 (공명 스킬은 공명 중에만) */
    canUseSkill(key) {
        return (this.hero?.formDef.skills || []).includes(key);
    }

    /** CP 설정 (manifest.json 의 cp) */
    get cpConfig() {
        return ResourceManager.manifest?.cp || {};
    }

    /** 전투 설정 (manifest.json 의 combat: 원소, 저항 한계). 같은 객체를 돌려줌 */
    get combatConfig() {
        return ResourceManager.manifest?.combat || {};
    }

    /** 스킬의 피해 원소. 없거나 모르는 이름이면 물리 */
    elementOf(skill) {
        const element = skill?.element;
        return element && this.combatConfig.elements?.[element] ? element : "physical";
    }

    /** 데미지 숫자 색 (effects.digits 이름): 물리는 하양(치명타 노랑), 원소는 원소 색 */
    digitColor(element, crit) {
        if (element === "physical") return crit ? "yellow" : "white";
        return this.combatConfig.elements?.[element]?.digits || (crit ? "yellow" : "white");
    }

    setTarget(monster) {
        const hero = this.hero;
        if (hero.target) hero.target.targeted = false;
        hero.target = monster;
        if (monster) monster.targeted = true;
    }

    /** 몬스터를 눌렀을 때: 다가가서 계속 기본 공격 */
    attackTarget(monster) {
        if (!this.hero?.alive || !monster?.alive) return;
        this.hero.goal = null;
        this.setTarget(monster);
        this.hero.intent = { kind: "basic" };
    }

    /** 공격을 그만두고 대상도 해제 */
    cancel() {
        if (!this.hero) return;
        this.hero.intent = null;
        this.setTarget(null);
    }

    note(text, color = 0xdddddd) {
        const hero = this.hero;
        this.effects.text(hero.x, hero.y - 66, text, color, { size: 13, life: 0.8, rise: 16 });
    }

    /**
     * 단축 칸 사용: 스킬이면 스킬, 물약·주문서면 그 아이템
     * @returns {boolean} 사용(또는 사용하러 이동)을 시작했으면 true
     */
    useSkillSlot(index) {
        const hero = this.hero;
        if (!hero?.alive) return false;
        const entry = this.slotAt(index);
        if (!entry) return false;
        if (entry.type === "item") return this.game.itemActions.useById(entry.id);
        const { key, skill } = entry;
        if (!this.canUseSkill(key)) {
            this.note("지금 모습으로는 쓸 수 없음");
            return false;
        }

        if ((hero.cooldowns[key] || 0) > 0) {
            this.note("재사용 대기 중");
            return false;
        }
        if (hero.cp < hero.skillCp(key, skill)) {
            this.note("CP 부족", 0xffa94d);
            return false;
        }
        if (skill.type === "heal" || skill.type === "self_area" || skill.type === "buff") {
            if (hero.attacking) hero.cancelAttack();
            this.castSkill(key, skill, null);
            return true;
        }

        const target = hero.target?.alive
            ? hero.target
            : this.monsters.nearest(hero.x, hero.y, (skill.range ?? 60) + AUTO_TARGET_EXTRA);
        if (!target) {
            this.note("대상 없음");
            return false;
        }
        this.setTarget(target);
        hero.goal = null;
        hero.intent = { kind: "skill", key };
        this.update(0);
        return true;
    }

    /**
     * 매 프레임: 할 일(intent) 처리
     * @param {number} dt 초
     * @returns {boolean} 대상에게 다가가느라 움직였으면 true
     */
    update(dt) {
        const hero = this.hero;
        const intent = hero.intent;
        if (!hero.alive || !intent) return false;

        const target = hero.target;
        if (!target?.alive) {
            this.cancel();
            return false;
        }

        let skill = null;
        if (intent.kind === "skill") {
            skill = this.skills[intent.key];
            if (!skill) {
                hero.intent = { kind: "basic" };
                return false;
            }
        }
        const range = (skill || this.basicDef).range ?? 60;
        const d = Math.hypot(target.x - hero.x, target.y - hero.y);
        if (d > range) {
            if (dt > 0 && !hero.attacking) hero.moveToward(target.x, target.y, dt, this.game.map);
            return !hero.attacking;
        }

        // 공격 동작이 끝나야 다음 공격
        if (hero.attacking) return false;
        hero.face(target.x, target.y);

        if (skill) {
            if ((hero.cooldowns[intent.key] || 0) <= 0 && hero.cp >= hero.skillCp(intent.key, skill)) {
                this.castSkill(intent.key, skill, target);
            }
            hero.intent = { kind: "basic" };
            return false;
        }
        if (hero.basicTimer <= 0) {
            const basic = this.basicDef;
            hero.basicTimer = (basic.cooldown ?? 0.8) / hero.attackSpeedRate;
            hero.startAttack(target.x, target.y);
            this.skillManager.cast(basic, hero, target);
            this.game.sound?.play(basic.sound || "swing");
        }
        return false;
    }

    /**
     * @param {string} key
     * @param {SkillDef} skill
     * @param {import("./Monster").default | null} target
     */
    castSkill(key, skill, target) {
        const hero = this.hero;
        hero.cp -= hero.skillCp(key, skill);
        hero.cooldowns[key] = skill.cooldown || 0;
        hero.basicTimer = Math.max(hero.basicTimer, 0.3);
        this.effects.text(hero.x, hero.y - 66, skill.name || key, skill.color, { size: 13, life: 0.8, rise: 16 });
        const face = target || { x: hero.x, y: hero.y + 1 };
        hero.startAttack(face.x, face.y);
        this.skillManager.cast(skill, hero, target);
        this.game.sound?.play(skill.sound || "cast");
    }

    /**
     * 데미지 = 공격력 × 배율 × 스킬 레벨 보너스 × (0.85 ~ 1.15), 치명타면 × 1.5
     * @param {SkillDef} [skill] 스킬이면 스킬 레벨·스킬 위력이 더해짐 (기본 공격은 key 가 없음)
     * @returns {{ amount: number, crit: boolean }}
     */
    rollDamage(power, skill = null) {
        const hero = this.hero;
        const crit = Math.random() * 100 < (hero.stats?.crit ?? 0);
        const rate = skill?.key ? hero.skillPowerRate(skill.key) : 1;
        const amount = Math.max(1, Math.round(hero.attack * power * rate * variance() * (crit ? CRIT_MULTIPLIER : 1)));
        // 기본 공격이 맞으면 CP 가 참 (여러 발 쏘거나 여러 번 때리는 기본 공격은 한 발·한 번에 나눠서, 한 번 휘두르면 perHit)
        const charge = skill?.key ? 0 : 1 / Math.max(1, skill?.shots ?? skill?.hits ?? 1);
        return { amount, crit, charge };
    }

    /** 맞은 자리: 몸통 안의 무작위 위치 (원작 코드의 HEOP_HIT_ZONE) */
    hitPoint(actor, width, height) {
        return {
            dx: (Math.random() - 0.5) * width * 0.5,
            dy: -height * (0.3 + Math.random() * 0.4),
        };
    }

    /**
     * 상태 이상 걸기 (스킬의 status). 걸릴 확률은 계열 저항만큼 줄어듦
     * @param {import("./Monster").default} monster
     * @param {SkillDef["status"]} status
     * @param {number} base 맞힌 피해 (저항 전, 치명타 포함). 중독 피해의 바탕
     * @returns {boolean} 걸렸으면 true
     */
    applyStatus(monster, status, base = 0) {
        const type = status?.type;
        if (!type) return false;
        const def = this.combatConfig.status?.[type];
        if (!def) return false;
        if (Math.random() * 100 >= (status.chance ?? 100) * (1 - monster.statusResist(def.family) / 100)) return false;
        const had = !!monster.status[type];
        const ok = monster.addStatus(type, { time: status.time ?? 2, power: status.power ?? 0, base });
        if (ok && !had) this.effects.text(monster.x, monster.topY - 10, def.name || type, def.color, { size: 12, life: 0.7, rise: 18 });
        return ok;
    }

    /**
     * 지속 피해 한 박자 (Monster.updateStatus 가 부름). 치명타·밀어내기·CP·소리·번쩍임 없음, 작은 숫자
     * @param {import("./Monster").default} monster
     */
    dotTick(monster, type, amount) {
        if (!monster.alive) return;
        const element = this.combatConfig.status?.[type]?.element ?? "physical";
        const killed = monster.hit(amount, monster.x, monster.y, 0, { flash: false });
        addHitEffect(this.effects, {
            actor: monster, dx: 0, dy: -monster.height * monster.anchorY * 0.5,
            effect: null, damage: amount, color: this.digitColor(element, false), small: true,
        });
        if (killed) this.onMonsterKilled(monster);
    }

    /**
     * 몬스터 한 마리를 때림 (원작 코드의 actor.strike → target.hit)
     * 받는 피해 = max(1, round(피해 × (1 − 원소 저항/100) × 방어 약화 배율 × 깨짐 배율)) + 균열타
     * 빙결은 스킬(key 가 있는 것)에 맞을 때만 피해 전에 깨지고, 그 타격은 status.freeze.breakBonus(30)% 더 아픔. 이 공격이 다시 걸 수 있음.
     *   기본 공격·지속 피해로는 깨지지 않음
     * 균열타: 주인공 crack(%) 확률로 맞기 전 현재 HP 의 rate(15)% 를 더함 (우두머리는 최대 HP 의 bossCap(3)% 가 상한, 저항·약화 없음)
     * 히트스톱: 치명타 hitStop.crit, 균열타 hitStop.crack 초 동안 게임 시간을 멈춤 (보통 타격은 hitStop.hit)
     * @param {import("./Monster").default} monster
     * @param {{ amount: number, crit?: boolean } | number} hit rollDamage() 결과
     * @param {{
     *   hitEffect?: string, knockback?: number, from?: { x: number, y: number } | null, skill?: SkillDef | null,
     *   hitStop?: boolean, crack?: boolean | null, token?: { cpGained: boolean } | null,
     * }} [options] hitStop: false 면 멈추지 않음 (낙하 타격), crack: true/false 로 균열타를 정함 (null 이면 확률),
     *   token: 시전 하나의 기록 (스킬의 cpGainOnHit 은 token 마다 한 번만)
     */
    strike(monster, hit, { hitEffect = "hit", knockback = 0, from = null, skill = null, hitStop = true, crack: forceCrack = null, token = null } = {}) {
        if (!monster.alive) return;
        const cfg = this.combatConfig;
        const freezeDef = cfg.status?.freeze || {};
        const shatter = !!skill?.key && !!monster.status.freeze;
        if (shatter) monster.breakFreeze();
        const { amount: raw, crit, charge = 0 } = typeof hit === "number" ? { amount: hit, crit: false } : hit;
        if (charge) this.hero.gainCp((this.cpConfig.perHit ?? 3) * charge);
        const gain = skill?.cpGainOnHit;
        if (gain > 0 && token && !token.cpGained) {
            token.cpGained = true;
            this.hero.gainCp(gain);
        }
        const element = this.elementOf(skill);
        const shatterRate = shatter ? 1 + (freezeDef.breakBonus ?? 30) / 100 : 1;
        let amount = Math.max(1, Math.round(raw * (1 - monster.resist(element) / 100) * monster.damageTakenRate * shatterRate));
        const crack = forceCrack ?? (Math.random() * 100 < (this.hero.stats?.crack ?? 0));
        if (crack) {
            const c = cfg.crack || {};
            let bonus = Math.round(monster.hp * (c.rate ?? 15) / 100);
            if (monster.def.boss) bonus = Math.min(bonus, Math.round(monster.maxHp * (c.bossCap ?? 3) / 100));
            amount += bonus;
        }
        const origin = from || this.hero;
        const killed = monster.hit(amount, origin.x, origin.y, knockback);
        const { dx, dy } = this.hitPoint(monster, monster.width, monster.height * monster.anchorY);
        const color = crack ? "crack" : this.digitColor(element, crit);
        addHitEffect(this.effects, { actor: monster, dx, dy, effect: hitEffect, damage: amount, color, big: crit || crack });
        if (crack) this.effects.text(monster.x + dx, monster.y + dy - 60, "균열!", cfg.crack?.color ?? "#ff4d4d", { size: 15, life: 1.0, rise: 30 });
        if (shatter) this.effects.text(monster.x, monster.topY - 26, "깨짐!", freezeDef.breakColor ?? "#91a7ff", { size: 14, life: 0.8, rise: 22 });
        this.game.sound?.play(crit || crack ? "crit" : "hit");
        if (hitStop) {
            const h = cfg.hitStop || {};
            this.game.hitStop?.(crack ? h.crack ?? 0.08 : crit ? h.crit ?? 0.05 : h.hit ?? 0);
        }
        if (killed) this.onMonsterKilled(monster);
        else this.applyStatus(monster, skill?.status, raw);
    }

    /** 범위 안의 몬스터를 모두 때림 */
    strikeArea(x, y, radius, power, options = {}) {
        this.monsters.inRadius(x, y, radius).forEach(m => this.strike(m, this.rollDamage(power, options.skill), options));
    }

    /** @param {SkillDef} skill */
    healHero(skill) {
        const hero = this.hero;
        const rate = skill.key ? hero.skillPowerRate(skill.key) : 1;
        const amount = hero.heal(hero.maxHp * (skill.heal ?? 0.3) * rate);
        if (skill.effect) this.effects.anim(skill.effect, 0, 0, { follow: hero });
        addHitEffect(this.effects, { actor: hero, dx: 0, dy: -hero.bodyHeight * 0.6, effect: null, damage: amount, color: "green" });
    }

    /** 스킬 종류 buff: 정한 시간 동안 능력치가 오름 (스킬 레벨만큼 더 많이) */
    buffHero(skill) {
        const hero = this.hero;
        const rate = skill.key ? hero.skillPowerRate(skill.key) : 1;
        const stats = Object.fromEntries(Object.entries(skill.stats || {}).map(([k, v]) => [k, Math.round(v * rate * 10) / 10]));
        hero.addBuff(skill.key, { name: skill.name, color: skill.color, stats, duration: skill.duration ?? 10 });
        if (skill.effect) this.effects.anim(skill.effect, 0, 0, { follow: hero, tint: skill.tint ?? null, scale: skill.effectScale ?? 1 });
    }

    onMonsterKilled(monster) {
        const hero = this.hero;
        if (hero.target === monster) {
            hero.intent = null;
            this.setTarget(null);
        }
        monster.targeted = false;
        this.game.sound?.play("monsterDie");
        this.game.groundItems.scatter(Items.rollDrops(monster.def), monster.x, monster.y);
        this.game.onMonsterKilled?.(monster);

        const exp = monster.def.exp ?? 0;
        if (exp) this.game.giveExp(exp, monster.x, monster.topY - 18);
    }

    /** @param {import("./Monster").default} monster */
    monsterAttacksHero(monster) {
        const hero = this.hero;
        if (!hero.alive) return;
        if (Math.random() * 100 < (hero.stats?.evade ?? 0)) {
            this.effects.text(hero.x, hero.y - hero.bodyHeight - 4, "MISS", 0xdee2e6, { size: 13, life: 0.7, rise: 20 });
            return;
        }
        const raw = (monster.def.attack ?? 5) * variance() * monster.damageDealtRate;
        const damage = Math.max(1, Math.round(raw * DEFENSE_K / (DEFENSE_K + Math.max(0, hero.defense ?? 0))));
        const { dx, dy } = this.hitPoint(hero, 24, hero.bodyHeight);
        addHitEffect(this.effects, { actor: hero, dx, dy, effect: "hit", damage, color: "red" });
        this.game.sound?.play("hurt");
        hero.gainCp(this.cpConfig.perHurt ?? 2);
        if (hero.takeDamage(damage)) this.game.onHeroDied();
    }
}
