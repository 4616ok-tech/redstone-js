import Items from "./Items";
import ResourceManager from "./ResourceManager";

/**
 * @typedef {{
 *   name: string, giver: string, level?: number, requires?: string,
 *   desc: string, done?: string,
 *   goal: { type: "kill" | "collect", target: string, count: number },
 *   reward: { exp?: number, gold?: number, items?: ([string, number] | { group: string, grade?: string })[] },
 * }} QuestDef manifest.json 의 quests 항목
 *   kill: target 몬스터를 count 마리 / collect: target 아이템을 count 개 가지고 가기 (완료하면 가져감)
 * @typedef {"locked" | "available" | "active" | "ready" | "done"} QuestStatus
 */

/** 퀘스트 진행 상태 */
export default class Quests {
    /** @param {import("./Game").default} game */
    constructor(game) {
        this.game = game;
        /** @type {Record<string, { status: "active" | "done", count: number }>} */
        this.state = {};
        this.version = 0;
    }

    /** @returns {Record<string, QuestDef>} */
    get defs() {
        return ResourceManager.manifest?.quests || {};
    }

    def(id) {
        return this.defs[id];
    }

    /** @returns {QuestStatus} */
    status(id) {
        const def = this.def(id);
        const st = this.state[id];
        if (!def) return "locked";
        if (st?.status === "done") return "done";
        if (st?.status === "active") return this.progress(id) >= def.goal.count ? "ready" : "active";
        if (def.requires && this.state[def.requires]?.status !== "done") return "locked";
        if ((def.level ?? 1) > (this.game.hero?.level ?? 1)) return "locked";
        return "available";
    }

    progress(id) {
        const def = this.def(id);
        const st = this.state[id];
        if (!def || !st) return 0;
        if (def.goal.type === "collect") return Math.min(def.goal.count, this.game.hero.inventory.countOf(def.goal.target));
        return Math.min(def.goal.count, st.count);
    }

    /** 목표 설명 (예: "초록 젤리 3 / 10") */
    goalText(id) {
        const def = this.def(id);
        if (!def) return "";
        const goal = def.goal;
        const name = goal.type === "collect"
            ? Items.def(goal.target)?.name || goal.target
            : ResourceManager.manifest?.monsters?.[goal.target]?.name || goal.target;
        const verb = goal.type === "collect" ? "모으기" : "쓰러뜨리기";
        return `${name} ${verb} ${this.progress(id)} / ${goal.count}`;
    }

    rewardText(id) {
        const r = this.def(id)?.reward || {};
        const parts = [];
        if (r.exp) parts.push(`경험치 ${r.exp}`);
        if (r.gold) parts.push(`${r.gold} 골드`);
        for (const entry of r.items || []) {
            if (Array.isArray(entry)) parts.push(`${Items.def(entry[0])?.name || entry[0]}${entry[1] > 1 ? ` ×${entry[1]}` : ""}`);
            else if (entry.group) parts.push(`${entry.grade === "rare" ? "희귀 " : ""}장비 1개`);
        }
        return parts.join(", ");
    }

    changed() {
        this.version++;
    }

    accept(id) {
        if (this.status(id) !== "available") return false;
        this.state[id] = { status: "active", count: 0 };
        this.changed();
        this.game.message(`퀘스트 시작: ${this.def(id).name}`);
        this.game.sound?.play("quest");
        return true;
    }

    /** 보상 받기 */
    complete(id) {
        if (this.status(id) !== "ready") return false;
        const def = this.def(id);
        const hero = this.game.hero;
        const items = (def.reward.items || []).map(entry => (Array.isArray(entry)
            ? Items.create(entry[0], { count: entry[1] ?? 1, grade: "normal" })
            : Items.create(this.pickFromGroup(entry.group), { grade: entry.grade || null })));
        const slotsNeeded = items.filter(item => !hero.inventory.canAdd(item)).length;
        if (slotsNeeded > 0) {
            this.game.message("가방에 빈 칸이 부족합니다.");
            return false;
        }
        if (def.goal.type === "collect") hero.inventory.removeById(def.goal.target, def.goal.count);
        this.state[id] = { status: "done", count: def.goal.count };
        items.forEach(item => hero.inventory.add(item));
        if (def.reward.gold) hero.inventory.addGold(def.reward.gold);
        if (def.reward.exp) this.game.giveExp(def.reward.exp, hero.x, hero.y - 80);
        this.changed();
        this.game.message(`퀘스트 완료: ${def.name}`);
        this.game.sound?.play("questDone");
        return true;
    }

    pickFromGroup(group) {
        const list = Items.groups[group] || [];
        return list[Math.floor(Math.random() * list.length)];
    }

    /** 몬스터를 쓰러뜨렸을 때 */
    onKill(type) {
        for (const [id, st] of Object.entries(this.state)) {
            if (st.status !== "active") continue;
            const def = this.def(id);
            if (def?.goal.type !== "kill" || def.goal.target !== type || st.count >= def.goal.count) continue;
            st.count++;
            this.changed();
            if (st.count >= def.goal.count) this.game.message(`퀘스트 목표 달성: ${def.name} — ${this.game.npcName(def.giver)}에게 돌아가세요.`);
        }
    }

    /** NPC 가 주는 퀘스트와 상태 */
    forNpc(key) {
        const npc = ResourceManager.manifest?.npcs?.[key];
        return (npc?.quests || []).filter(id => this.def(id)).map(id => ({ id, def: this.def(id), status: this.status(id) }));
    }

    /** NPC 머리 위 표시: 완료할 퀘스트가 있으면 ?, 받을 퀘스트가 있으면 ! */
    markerFor(key) {
        const list = this.forNpc(key);
        if (list.some(q => q.status === "ready")) return "?";
        if (list.some(q => q.status === "available")) return "!";
        return null;
    }

    /** 진행 중인 퀘스트 (화면 오른쪽 위 목록) */
    tracked() {
        return Object.keys(this.state)
            .filter(id => this.state[id].status === "active" && this.def(id))
            .map(id => ({ id, name: this.def(id).name, goal: this.goalText(id), ready: this.status(id) === "ready", giver: this.game.npcName(this.def(id).giver) }));
    }

    toJSON() {
        return this.state;
    }

    load(data) {
        this.state = {};
        for (const [id, st] of Object.entries(data || {})) {
            if (this.def(id) && (st?.status === "active" || st?.status === "done")) {
                this.state[id] = { status: st.status, count: Math.max(0, Number(st.count) || 0) };
            }
        }
        this.changed();
    }
}
