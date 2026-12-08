import ActiveSkill from "./ActiveSkill";

/**
 * 실행 중인 스킬 목록. 엔진 원작 코드 game/skill/SkillManager.js 의 cast* 함수 구성을 그대로 따릅니다.
 */
export default class SkillManager {
    /** @param {import("../Game").default} game */
    constructor(game) {
        this.game = game;
        /** @type {ActiveSkill[]} */
        this.activeSkills = [];
    }

    get combat() {
        return this.game.combat;
    }

    get effects() {
        return this.game.effects;
    }

    /** @param {ActiveSkill} activeSkill */
    add(activeSkill) {
        if (!activeSkill.fire()) return null;
        this.activeSkills.push(activeSkill);
        return activeSkill;
    }

    /**
     * 스킬 시전. 시전자의 공격 동작 발사 프레임에 실제로 실행됩니다.
     * @param {object} skill manifest.json 의 skills 항목 또는 직업의 basicAttack
     */
    cast(skill, caster, target) {
        return this.add(new ActiveSkill(this, {
            type: skill.type,
            skill,
            caster,
            target,
            x: caster.x,
            y: caster.y,
            tx: target?.x ?? caster.x,
            ty: target?.y ?? caster.y,
        }));
    }

    /** 원작 코드의 castSpecialMissile: (x, y) 에서 대상에게 날아가는 투사체 (token: 시전 하나의 CP 획득 기록) */
    castSpecialMissile(caster, target, x, y, skill, damage, token = null) {
        return this.add(new ActiveSkill(this, {
            type: "missile",
            skill,
            caster,
            target,
            x,
            y,
            tx: target.x,
            ty: target.bodyY,
            damage,
            token,
        }));
    }

    /** @param {number} dt 초 */
    update(dt) {
        // 갱신 중에 새로 생긴 스킬(연속 공격이 쏜 투사체 등)은 this.activeSkills 에 따로 모였다가 합쳐짐
        const current = this.activeSkills;
        this.activeSkills = [];
        const running = current.filter(activeSkill => {
            const finished = activeSkill.update(dt);
            if (finished) activeSkill.reset();
            return !finished;
        });
        this.activeSkills = running.concat(this.activeSkills);
    }

    clear() {
        this.activeSkills.forEach(activeSkill => activeSkill.reset());
        this.activeSkills = [];
    }
}
