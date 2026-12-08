import { QUICK_SLOTS } from "./Hero";
import Items, { SLOT_KINDS } from "./Items";

const SAVE_KEY = "jewel_save";
/** 예전 버전이 따로 저장하던 것 (처음 한 번 옮겨 옴) */
const LEGACY_JOB_KEY = "jewel_job";
const LEGACY_PROGRESS_KEY = "jewel_progress";
export const SAVE_VERSION = 1;

/**
 * @typedef {{
 *   version: number, savedAt: string,
 *   job: string, jobsTried: string[], form: string, level: number, exp: number, hp: number, cp: number, weaponSet: number,
 *   attributes: Record<string, number>, skillLevels: Record<string, number>,
 *   inventory: { gold: number, slots: any[] }, storage: { gold: number, slots: any[] },
 *   equipment: Record<string, any>, quickbar: any[], quests: Record<string, any>,
 *   map: string, x: number, y: number,
 * }} SaveFile
 */

const storage = {
    get(key) {
        try {
            return localStorage.getItem(key);
        } catch {
            return null;
        }
    },
    set(key, value) {
        try {
            localStorage.setItem(key, value);
            return true;
        } catch {
            return false;
        }
    },
    remove(key) {
        try {
            localStorage.removeItem(key);
        } catch {
            // 무시
        }
    },
};

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const toInt = (v, min = 0) => Math.max(min, Math.floor(Number(v) || 0));

/**
 * 전체 저장: 직업, 레벨, 능력치·스킬 포인트, 가방, 장비, 창고, 퀘스트, 있던 맵과 위치.
 * 브라우저(localStorage)에 자동으로 저장하고, 파일로 내보내고 가져올 수 있습니다.
 */
export default {
    lastSaved: null,
    /** 가져오기·처음부터 직후에는 페이지를 닫으며 덮어쓰지 않도록 막음 */
    disabled: false,

    /** 저장된 것 읽기 (없거나 깨졌으면 null) */
    read() {
        const text = storage.get(SAVE_KEY);
        if (!text) return null;
        try {
            return this.validate(JSON.parse(text));
        } catch (e) {
            console.warn("[SaveData] 저장 파일을 읽지 못했습니다:", e.message);
            return null;
        }
    },

    /** 예전 버전의 직업·레벨 */
    readLegacy() {
        const job = storage.get(LEGACY_JOB_KEY);
        let progress = null;
        try {
            progress = JSON.parse(storage.get(LEGACY_PROGRESS_KEY) || "null");
        } catch {
            progress = null;
        }
        if (!job && !progress) return null;
        return { job: job || null, level: toInt(progress?.level, 1), exp: toInt(progress?.exp) };
    },

    clearLegacy() {
        storage.remove(LEGACY_JOB_KEY);
        storage.remove(LEGACY_PROGRESS_KEY);
    },

    /**
     * 모양이 맞는지 확인하고 고쳐서 돌려줌 (맞지 않으면 Error)
     * @returns {SaveFile}
     */
    validate(data) {
        if (!isObject(data)) throw new Error("저장 파일 형식이 아닙니다.");
        if (!Number.isInteger(data.version) || data.version < 1) throw new Error("저장 파일 버전이 없습니다.");
        if (data.version > SAVE_VERSION) throw new Error("더 새 버전의 게임에서 만든 저장 파일입니다.");
        if (typeof data.job !== "string" || !data.job) throw new Error("직업 정보가 없습니다.");
        if (!isObject(data.inventory)) throw new Error("가방 정보가 없습니다.");
        return {
            version: data.version,
            savedAt: String(data.savedAt || ""),
            job: data.job,
            jobsTried: Array.isArray(data.jobsTried) ? data.jobsTried.filter(k => typeof k === "string") : [],
            form: data.form === "resonance" ? "resonance" : "base",
            level: toInt(data.level, 1),
            exp: toInt(data.exp),
            hp: Number(data.hp) || 0,
            cp: Number(data.cp) || 0,
            weaponSet: data.weaponSet === 2 ? 2 : 1,
            attributes: isObject(data.attributes) ? data.attributes : {},
            skillLevels: isObject(data.skillLevels) ? data.skillLevels : {},
            inventory: data.inventory,
            storage: isObject(data.storage) ? data.storage : { gold: 0, slots: [] },
            equipment: isObject(data.equipment) ? data.equipment : {},
            quickbar: Array.isArray(data.quickbar) ? data.quickbar : null,
            quests: isObject(data.quests) ? data.quests : {},
            map: typeof data.map === "string" ? data.map : null,
            x: Number(data.x),
            y: Number(data.y),
        };
    },

    /** @param {import("./Game").default} game @returns {SaveFile} */
    collect(game) {
        const hero = game.hero;
        return {
            version: SAVE_VERSION,
            savedAt: new Date().toISOString(),
            job: hero.jobKey,
            jobsTried: [...hero.jobsTried],
            form: hero.form,
            level: hero.level,
            exp: hero.exp,
            hp: Math.ceil(hero.alive ? hero.hp : hero.maxHp),
            cp: Math.floor(hero.cp),
            weaponSet: hero.weaponSet,
            attributes: { ...hero.attributes },
            skillLevels: { ...hero.skillLevels },
            inventory: hero.inventory.toJSON(),
            storage: hero.storage.toJSON(),
            equipment: { ...hero.equipment },
            quickbar: [...hero.quickbar],
            quests: game.quests.toJSON(),
            map: game.map?.key,
            x: Math.round(hero.x),
            y: Math.round(hero.y),
        };
    },

    /** 브라우저에 저장 */
    write(game) {
        if (this.disabled || !game.ready || !game.hero) return false;
        const ok = storage.set(SAVE_KEY, JSON.stringify(this.collect(game)));
        if (ok) this.lastSaved = new Date();
        return ok;
    },

    /**
     * 저장된 것을 주인공에게 적용 (직업은 Hero 를 만들 때 이미 정함, 맵·위치는 Game 이 처리)
     * @param {import("./Game").default} game
     * @param {SaveFile} data
     */
    apply(game, data) {
        const hero = game.hero;
        hero.level = data.level;
        hero.exp = Math.min(data.exp, Math.max(0, hero.expToNext - 1));
        hero.jobsTried = new Set([hero.jobKey, data.job, ...data.jobsTried]);

        // 능력치: 아는 이름만, 받은 포인트보다 많으면 다시 나눔
        const attrs = Object.fromEntries(Object.keys(hero.attributes).map(k => [k, toInt(data.attributes[k])]));
        const attrSum = Object.values(attrs).reduce((a, b) => a + b, 0);
        hero.attributes = attrSum <= hero.attributePointsTotal ? attrs : Object.fromEntries(Object.keys(attrs).map(k => [k, 0]));

        // 스킬 레벨: 이 직업의 스킬만, 최고 레벨까지
        const known = new Set([
            ...Object.values(hero.job.def.skills || {}),
            ...Object.values(hero.job.def.resonance?.skills || {}),
        ].map(s => (typeof s === "string" ? s : s?.key)).filter(Boolean));
        const skills = {};
        for (const [key, lv] of Object.entries(data.skillLevels)) {
            if (known.size && !known.has(key)) continue;
            const level = Math.min(hero.skillMaxLevel, toInt(lv, 1));
            if (level > 1) skills[key] = level;
        }
        const skillSum = Object.values(skills).reduce((a, lv) => a + lv - 1, 0);
        hero.skillLevels = skillSum <= hero.skillPointsTotal ? skills : {};

        hero.inventory.load(data.inventory);
        hero.storage.load(data.storage);
        hero.equipment = {};
        for (const [slot, item] of Object.entries(data.equipment)) {
            const def = Items.def(item?.id);
            if (def && Items.isEquipment(def) && SLOT_KINDS[slot] === def.kind) hero.equipment[slot] = item;
        }
        hero.weaponSet = data.weaponSet;
        if (data.quickbar) {
            const clean = (e) => (e?.type === "skill" && typeof e.key === "string" ? { type: "skill", key: e.key }
                : e?.type === "item" && Items.def(e.id) ? { type: "item", id: e.id } : null);
            hero.quickbar = Array.from({ length: QUICK_SLOTS }, (_, i) => clean(data.quickbar[i]));
        }
        game.quests.load(data.quests);

        if (data.form === "resonance") hero.setForm("resonance");
        hero.recalcStats();
        hero.hp = Math.max(1, Math.min(hero.maxHp, data.hp || hero.maxHp));
        hero.cp = Math.max(0, Math.min(hero.maxCp, data.cp));
        hero.inventory.changed();
    },

    /** 파일로 내보낼 글 */
    exportText(game) {
        return JSON.stringify(this.collect(game), null, 2);
    },

    /** 파일에서 가져오기: 맞으면 저장하고 true (그다음 페이지를 새로 읽어야 함) */
    importText(text) {
        const data = this.validate(JSON.parse(text));
        if (!storage.set(SAVE_KEY, JSON.stringify(data))) throw new Error("브라우저에 저장하지 못했습니다.");
        this.disabled = true;
        return true;
    },

    /** 처음부터 (저장 지우기) */
    clear() {
        storage.remove(SAVE_KEY);
        this.clearLegacy();
        this.disabled = true;
    },
};
