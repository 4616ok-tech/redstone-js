import React from "react";

import Game from "../../jewel/Game";
import ResourceManager from "../../jewel/ResourceManager";
import { STAT_ROWS } from "./BagWindow";
import { usePoll, useWindow } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const read = () => {
    const hero = Game.hero;
    if (!hero) return null;
    const job = hero.job.def;
    return {
        version: hero.inventory.version,
        level: hero.level,
        exp: hero.exp,
        expToNext: hero.expToNext,
        job: job.name || hero.job.key,
        form: hero.resonating ? job.resonance?.name : null,
        attributes: { ...hero.attributes },
        free: hero.attributePointsFree,
        stats: { ...hero.stats },
        hp: Math.ceil(hero.hp),
        maxHp: hero.maxHp,
        cp: Math.floor(hero.cp),
        maxCp: hero.maxCp,
    };
};

/** 캐릭터(C): 레벨, 능력치 포인트 나누기, 능력치 */
export default function CharacterWindow() {
    const open = useWindow("character");
    if (!open) return null;
    return <CharacterContent />;
}

const CharacterContent = () => {
    const data = usePoll(read);
    if (!data) return null;
    const list = ResourceManager.manifest?.attributes?.list || {};
    return (
        <Window name="character" title="캐릭터 (C)" style={{ left: 12, top: 96, width: 270 }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                <span style={{ fontWeight: "bold", fontSize: 14 }}>Lv.{data.level} {data.job}{data.form ? ` · ${data.form}의 모습` : ""}</span>
            </div>
            <div style={{ color: "#adb5bd", marginBottom: 8 }}>경험치 {data.exp} / {data.expToNext}</div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                <span style={{ fontWeight: "bold" }}>능력치</span>
                <span id="attr-free" style={{ color: data.free ? "#ffd166" : "#868e96" }}>남은 포인트 {data.free}</span>
            </div>
            {Object.entries(list).map(([key, def]) => (
                <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, padding: "3px 0", borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
                    <div style={{ flex: 1 }}>
                        <div><b>{def.name}</b> <span style={{ color: "#4cc9f0" }}>{data.attributes[key] ?? 0}</span></div>
                        <div style={{ fontSize: 10, color: "#868e96" }}>{def.desc}</div>
                    </div>
                    <button
                        data-attr={key}
                        title="클릭: 1, Shift+클릭: 5"
                        disabled={!data.free}
                        style={{ ...buttonStyle(!!data.free), padding: "2px 8px" }}
                        onClick={(e) => { blurTarget(e); Game.hero.raiseAttribute(key, e.shiftKey ? 5 : 1); }}
                    >
                        +
                    </button>
                </div>
            ))}
            <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 2, fontSize: 11 }}>
                <span style={{ color: "#adb5bd" }}>HP</span><span>{data.hp} / {data.maxHp}</span>
                <span style={{ color: "#adb5bd" }}>CP</span><span>{data.cp} / {data.maxCp}</span>
                {STAT_ROWS.map(([name, fmt]) => (
                    <React.Fragment key={name}>
                        <span style={{ color: "#adb5bd" }}>{name}</span><span>{fmt(data.stats)}</span>
                    </React.Fragment>
                ))}
                <span style={{ color: "#adb5bd" }}>스킬 위력</span><span>+{Math.round(data.stats.skillPower)}%</span>
            </div>
            <div style={{ marginTop: 10, textAlign: "right" }}>
                <button id="attr-reset" style={buttonStyle(true, "#adb5bd")} onClick={(e) => { blurTarget(e); Game.hero.resetAttributes(); }}>
                    포인트 되돌리기
                </button>
            </div>
        </Window>
    );
};
