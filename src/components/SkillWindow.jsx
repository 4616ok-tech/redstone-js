import React from "react";

import Game from "../../jewel/Game";
import { PERCENT_STATS, STAT_NAMES } from "../../jewel/Items";
import ResourceManager from "../../jewel/ResourceManager";
import { usePoll, useWindow } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const BUFF_NAMES = { attackRate: "공격력" };

/** 스킬 설명 한 줄 (스킬 레벨이 반영된 위력) */
export const describeSkill = (skill, rate = 1) => {
    const pct = (p) => `${Math.round((p ?? 1) * 100 * rate)}%`;
    switch (skill.type) {
        case "continuous": return `투사체 ${skill.shots ?? 1}발, 한 발에 공격력의 ${pct(skill.power)}`;
        case "explosion": return `범위 폭발, 공격력의 ${pct(skill.power)}`;
        case "rain": return `${skill.strikes ?? 6}번 + ${skill.duration ?? 1.5}초 동안 쏟아짐, 한 번에 공격력의 ${pct(skill.power)}`;
        case "melee": return `근접 ${skill.hits ?? 1}번, 한 번에 공격력의 ${pct(skill.power)}`;
        case "self_area": return `내 둘레 범위 공격, 공격력의 ${pct(skill.power)}`;
        case "heal": return `최대 HP 의 ${Math.round((skill.heal ?? 0.3) * 100 * rate)}% 회복`;
        case "buff": return `${skill.duration ?? 10}초 동안 ` + Object.entries(skill.stats || {})
            .map(([k, v]) => `${BUFF_NAMES[k] || STAT_NAMES[k] || k} +${Math.round(v * rate * 10) / 10}${k === "attackRate" || PERCENT_STATS.has(k) ? "%" : ""}`).join(", ");
        default: return "";
    }
};

/**
 * 상태 이상 설명 한 줄 (예: "기절 30% · 1초 동안 못 움직임")
 * @param {{ type: string, chance?: number, time?: number, power?: number }} status 스킬의 status
 * @param {object} combat manifest.json 의 combat
 */
export const describeStatus = (status, combat = {}) => {
    if (!status?.type) return "";
    const def = combat.status?.[status.type] || {};
    const name = def.name || status.type;
    const chance = status.chance ?? 100, time = status.time ?? 2, power = status.power ?? 0;
    const head = `${name} ${chance}% · ${time}초 동안`;
    switch (status.type) {
        case "stun": return `${head} 못 움직임`;
        case "freeze": return `${head} 얼림 (스킬로 깨면 +${def.breakBonus ?? 30}%)`;
        case "slow": return `${head} 이동·공격 속도 -${power}%`;
        case "armor_down": return `${head} 받는 피해 +${power}%`;
        case "attack_down": return `${head} 공격력 -${power}%`;
        case "poison": return `${head} 초당 맞힌 피해의 ${power}% (${def.maxStacks ?? 5}겹까지)`;
        default: return head;
    }
};

/** 스킬의 원소·상태 이상·CP 획득 (스킬 창의 한 줄). 아무것도 없으면 null */
const skillEffect = (skill, combat = {}) => {
    if (!skill.element && !skill.status && !skill.cpGainOnHit) return null;
    const element = skill.element && combat.elements?.[skill.element] ? skill.element : "physical";
    const el = combat.elements?.[element] || {};
    const text = [describeStatus(skill.status, combat), skill.cpGainOnHit ? `맞히면 CP +${skill.cpGainOnHit}` : ""].filter(Boolean).join(" · ");
    return { element, name: el.name || element, color: el.color || "#ced4da", text };
};

const read = () => {
    const hero = Game.hero;
    if (!hero) return null;
    const def = hero.job.def;
    const all = ResourceManager.manifest?.skills || {};
    const combat = ResourceManager.manifest?.combat || {};
    const rows = [];
    const add = (key, form) => {
        const skill = all[key];
        if (!skill) return;
        const found = rows.find(r => r.key === key);
        if (found) {
            if (!found.forms.includes(form)) found.forms.push(form);
            return;
        }
        rows.push({
            key,
            forms: [form],
            name: skill.name || key,
            color: skill.color,
            level: hero.skillLevel(key),
            cp: hero.skillCp(key, skill),
            cooldown: skill.cooldown || 0,
            desc: describeSkill(skill, hero.skillPowerRate(key)),
            effect: skillEffect(skill, combat),
        });
    };
    (def.skills || []).forEach(k => add(k, "기본"));
    (def.resonance?.skills || []).forEach(k => add(k, def.resonance.name));
    return {
        version: hero.inventory.version,
        job: def.name || hero.job.key,
        rows,
        free: hero.skillPointsFree,
        max: hero.skillMaxLevel,
    };
};

/** 스킬(K): 지금 직업의 스킬(기본·공명 모습)과 스킬 레벨 올리기 */
export default function SkillWindow() {
    const open = useWindow("skills");
    if (!open) return null;
    return <SkillContent />;
}

const SkillContent = () => {
    const data = usePoll(read);
    if (!data) return null;
    return (
        <Window name="skills" title={`스킬 (K) — ${data.job}`} style={{ left: 296, top: 84, width: 340, maxHeight: "calc(100vh - 110px)", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ color: "#868e96", fontSize: 11 }}>레벨마다 위력 +10%, CP +5% · 끌어서 단축 칸에</span>
                <span id="skill-free" style={{ color: data.free ? "#ffd166" : "#868e96" }}>남은 포인트 {data.free}</span>
            </div>
            {data.rows.map(row => (
                <div key={row.key} data-skill={row.key} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
                    <span
                        data-drag-skill={row.key}
                        draggable
                        title="끌어서 화면 아래 단축 칸에 놓기"
                        onDragStart={(e) => e.dataTransfer.setData("text/plain", `skill:${row.key}`)}
                        style={{ width: 14, height: 34, borderRadius: 2, background: row.color || "#fff", flex: "none", cursor: "grab" }}
                    />
                    <div style={{ flex: 1 }}>
                        <div>
                            <b>{row.name}</b> <span style={{ color: "#4cc9f0" }}>Lv.{row.level}</span>
                            <span style={{ marginLeft: 6, fontSize: 10, color: "#868e96" }}>{row.forms.join(" · ")}</span>
                            <span style={{ float: "right", fontSize: 10, color: "#868e96", fontWeight: "normal" }}>CP {row.cp} · 재사용 {row.cooldown}초</span>
                        </div>
                        <div style={{ fontSize: 11, color: "#ced4da" }}>{row.desc}</div>
                        {row.effect && (
                            <div data-skill-effect={row.key} style={{ fontSize: 11, color: "#ced4da" }}>
                                <span data-element={row.effect.element} style={{ color: row.effect.color, fontWeight: "bold" }}>{row.effect.name}</span>
                                {row.effect.text && ` · ${row.effect.text}`}
                            </div>
                        )}
                    </div>
                    <button
                        data-raise={row.key}
                        disabled={!data.free || row.level >= data.max}
                        style={{ ...buttonStyle(!!data.free && row.level < data.max), padding: "2px 8px" }}
                        onClick={(e) => { blurTarget(e); Game.hero.raiseSkill(row.key); }}
                    >
                        +
                    </button>
                </div>
            ))}
            <div style={{ marginTop: 10, textAlign: "right" }}>
                <button id="skill-reset" style={buttonStyle(true, "#adb5bd")} onClick={(e) => { blurTarget(e); Game.hero.resetSkills(); }}>
                    포인트 되돌리기
                </button>
            </div>
        </Window>
    );
};
