import ResourceManager from "./ResourceManager";

/** 스킬 단축키 (e.code 기준이라 한글 입력 상태에서도 동작) */
export const SKILL_KEYS = ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyA", "KeyS", "KeyD", "KeyF"];
export const SKILL_KEY_LABELS = ["Q", "W", "E", "R", "A", "S", "D", "F"];

/** 대상 없이 스킬을 쓰면, 스킬 사거리 + 이 거리 안의 가장 가까운 몬스터를 자동으로 고름 */
const AUTO_TARGET_EXTRA = 160;
/** 스킬을 쓴 뒤 기본 공격까지 최소 간격(초) */
const SKILL_AFTER_DELAY = 0.35;
const DEFAULT_BASIC = { type: "melee", range: 60, cooldown: 0.8 };

const variance = () => 0.85 + Math.random() * 0.3;
const jitter = (n) => (Math.random() - 0.5) * n;

/**
 * @typedef {{
 *   name?: string, type: "melee" | "projectile" | "target_area" | "self_area" | "heal",
 *   power?: number, range?: number, radius?: number, knockback?: number, count?: number,
 *   shape?: string, rain?: boolean, heal?: number, mp?: number, cooldown?: number, color?: string,
 * }} SkillDef manifest.json 의 skills 항목
 */

/**
 * 주인공과 몬스터의 싸움: 기본 공격, 스킬, 데미지, 경험치.
 * 주인공의 intent(할 일)가 있으면 대상에게 다가가서 실행합니다.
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

    /** @returns {Record<string, SkillDef>} */
    get skills() {
        return ResourceManager.manifest?.skills || {};
    }

    get basicDef() {
        return this.hero.job.def.basicAttack || DEFAULT_BASIC;
    }

    /** 단축키 칸 번호 → 그 칸의 스킬 (직업의 skills 순서대로 Q W E R A S D F) */
    skillAt(index) {
        const key = this.hero?.job.def.skills?.[index];
        const skill = key && this.skills[key];
        return skill ? { key, skill } : null;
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
     * 단축키 칸의 스킬 사용
     * @returns {boolean} 사용(또는 사용하러 이동)을 시작했으면 true
     */
    useSkillSlot(index) {
        const hero = this.hero;
        if (!hero?.alive) return false;
        const entry = this.skillAt(index);
        if (!entry) return false;
        const { key, skill } = entry;

        if ((hero.cooldowns[key] || 0) > 0) {
            this.note("재사용 대기 중");
            return false;
        }
        if (hero.mp < (skill.mp || 0)) {
            this.note("MP 부족", 0x74c0fc);
            return false;
        }
        if (skill.type === "heal" || skill.type === "self_area") {
            this.executeSkill(key, skill, null);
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
        const range = skill ? skill.range ?? 60 : this.basicDef.range ?? 60;
        const d = Math.hypot(target.x - hero.x, target.y - hero.y);
        if (d > range) {
            if (dt > 0) hero.moveToward(target.x, target.y, dt, this.game.map);
            return true;
        }

        hero.face(target.x, target.y);
        if (skill) {
            if ((hero.cooldowns[intent.key] || 0) <= 0 && hero.mp >= (skill.mp || 0)) {
                this.executeSkill(intent.key, skill, target);
            }
            hero.intent = target.alive ? { kind: "basic" } : null;
            return false;
        }
        if (hero.basicTimer <= 0) {
            hero.basicTimer = this.basicDef.cooldown ?? 0.8;
            this.basicAttack(target);
        }
        return false;
    }

    basicAttack(target) {
        const hero = this.hero;
        const def = this.basicDef;
        if (def.type === "projectile") {
            this.effects.projectile({ x: hero.x, y: hero.bodyY }, target, {
                shape: def.shape || "arrow",
                color: def.color,
                speed: 650,
                onHit: () => this.damageMonster(target, 1),
            });
            return;
        }
        hero.lunge(target.x, target.y);
        this.effects.slash(target.x, target.bodyY, Math.atan2(target.y - hero.y, target.x - hero.x), def.color || 0xffffff);
        this.damageMonster(target, 1);
    }

    /**
     * @param {string} key
     * @param {SkillDef} skill
     * @param {import("./Monster").default | null} target
     */
    executeSkill(key, skill, target) {
        const hero = this.hero;
        const { effects, monsters } = this;
        const color = skill.color;
        const power = skill.power ?? 1;

        hero.mp -= skill.mp || 0;
        hero.cooldowns[key] = skill.cooldown || 0;
        hero.basicTimer = Math.max(hero.basicTimer, SKILL_AFTER_DELAY);
        effects.text(hero.x, hero.y - 66, skill.name || key, color, { size: 13, life: 0.8, rise: 16 });

        switch (skill.type) {
            case "melee": {
                hero.lunge(target.x, target.y);
                effects.slash(target.x, target.bodyY, Math.atan2(target.y - hero.y, target.x - hero.x), color, 34);
                effects.burst(target.x, target.y, 28, color, 0.25);
                this.damageMonster(target, power, { knockback: skill.knockback });
                break;
            }
            case "projectile": {
                const targets = [target];
                while (targets.length < (skill.count ?? 1)) {
                    targets.push(monsters.nearest(target.x, target.y, skill.range ?? 300, targets) || target);
                }
                targets.forEach((t, i) => effects.after(i * 0.12, () => {
                    if (!hero.alive) return;
                    effects.projectile({ x: hero.x, y: hero.bodyY }, t, {
                        shape: skill.shape,
                        color,
                        speed: 700,
                        onHit: () => this.damageMonster(t, power, { knockback: skill.knockback }),
                    });
                }));
                break;
            }
            case "target_area": {
                const { x, y } = target;
                const radius = skill.radius ?? 80;
                const delay = skill.rain ? 0.25 : 0.05;
                hero.lunge(x, y);
                if (skill.rain) effects.rain(x, y, radius, color, 16);
                effects.after(delay, () => {
                    effects.burst(x, y, radius, color, 0.45);
                    monsters.inRadius(x, y, radius).forEach(m => this.damageMonster(m, power, { knockback: skill.knockback, from: { x, y } }));
                });
                break;
            }
            case "self_area": {
                const radius = skill.radius ?? 100;
                effects.burst(hero.x, hero.y, radius, color, 0.4);
                for (let i = 0; i < 4; i++) {
                    const a = i * Math.PI / 2 + Math.PI / 4;
                    effects.slash(hero.x + Math.cos(a) * radius * 0.45, hero.bodyY + Math.sin(a) * radius * 0.3, a + Math.PI / 2, color, 30);
                }
                monsters.inRadius(hero.x, hero.y, radius).forEach(m => this.damageMonster(m, power, { knockback: skill.knockback }));
                break;
            }
            case "heal": {
                const amount = hero.heal(hero.maxHp * (skill.heal ?? 0.3));
                effects.heal(hero.x, hero.y, color);
                effects.text(hero.x, hero.y - 50, `+${amount}`, 0x80ed99);
                break;
            }
            default:
                console.warn(`[Combat] 알 수 없는 스킬 종류: ${skill.type}`);
        }
    }

    /**
     * 데미지 = 공격력 × 배율 × (0.85 ~ 1.15)
     * @param {import("./Monster").default} monster
     */
    damageMonster(monster, power, { knockback = 0, from = null } = {}) {
        if (!monster.alive) return;
        const hero = this.hero;
        const damage = Math.max(1, Math.round(hero.attack * power * variance()));
        const origin = from || hero;
        const killed = monster.hit(damage, origin.x, origin.y, knockback);
        this.effects.text(monster.x + jitter(12), monster.topY, damage, power > 1 ? 0xffd166 : 0xffffff);
        if (killed) this.onMonsterKilled(monster);
    }

    onMonsterKilled(monster) {
        const hero = this.hero;
        if (hero.target === monster) {
            hero.intent = null;
            this.setTarget(null);
        }
        monster.targeted = false;

        const exp = monster.def.exp ?? 0;
        if (!exp) return;
        this.effects.text(monster.x, monster.topY - 18, `+${exp} EXP`, 0xb197fc, { size: 12, life: 1.1 });
        const levels = hero.gainExp(exp);
        if (levels) {
            this.effects.burst(hero.x, hero.y, 60, 0xffd166, 0.6);
            this.effects.text(hero.x, hero.y - 72, "LEVEL UP!", 0xffd166, { size: 20, life: 1.4, rise: 40 });
            this.game.message(`레벨 업! Lv.${hero.level}`);
        }
    }

    /** @param {import("./Monster").default} monster */
    monsterAttacksHero(monster) {
        const hero = this.hero;
        if (!hero.alive) return;
        const damage = Math.max(1, Math.round((monster.def.attack ?? 5) * variance()));
        this.effects.slash(hero.x, hero.bodyY, Math.atan2(hero.y - monster.y, hero.x - monster.x), 0xef476f, 18);
        this.effects.text(hero.x + jitter(12), hero.y - 64, damage, 0xff6b6b);
        if (hero.takeDamage(damage)) this.game.onHeroDied();
    }
}
