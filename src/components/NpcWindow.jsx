import React, { useState } from "react";

import Game from "../../jewel/Game";
import ResourceManager from "../../jewel/ResourceManager";
import { closeWindow, openWindow, usePoll, useWindow } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const STATUS = {
    available: { text: "받을 수 있음", color: "#ffd43b", mark: "!" },
    active: { text: "진행 중", color: "#74c0fc", mark: "…" },
    ready: { text: "완료 가능", color: "#8ce99a", mark: "?" },
    done: { text: "완료", color: "#868e96", mark: "✓" },
    locked: { text: "", color: "#495057", mark: "" },
};

/** NPC 대화 창: 인사, 퀘스트, 상점·창고 단추 */
export default function NpcWindow() {
    const data = useWindow("npc");
    if (!data?.key) return null;
    return <NpcContent key={data.key} npcKey={data.key} />;
}

const NpcContent = ({ npcKey }) => {
    const def = ResourceManager.manifest?.npcs?.[npcKey];
    const quests = usePoll(() => ({
        version: Game.quests.version,
        level: Game.hero?.level,
        gold: Game.hero?.inventory.version,
        list: Game.quests.forNpc(npcKey).filter(q => q.status !== "locked"),
    }));
    const [selected, setSelected] = useState(null);
    if (!def || !quests) return null;

    const current = quests.list.find(q => q.id === selected) || null;
    const q = Game.quests;
    const act = (fn) => (e) => { blurTarget(e); fn(); };

    let body;
    if (current) {
        const st = STATUS[current.status];
        body = (
            <div id="npc-quest" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontWeight: "bold", fontSize: 13, color: st.color }}>{current.def.name} <span style={{ fontSize: 11 }}>({st.text})</span></div>
                <div style={{ lineHeight: 1.5 }}>“{current.status === "done" || current.status === "ready" ? current.def.done || current.def.desc : current.def.desc}”</div>
                <div style={{ color: "#adb5bd" }}>목표: {q.goalText(current.id)}</div>
                <div style={{ color: "#ffd166" }}>보상: {q.rewardText(current.id)}</div>
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                    {current.status === "available" && <button id="quest-accept" style={buttonStyle(true, "#ffd43b")} onClick={act(() => q.accept(current.id))}>수락</button>}
                    {current.status === "ready" && <button id="quest-complete" style={buttonStyle(true, "#8ce99a")} onClick={act(() => q.complete(current.id))}>완료</button>}
                    <button style={buttonStyle(true, "#adb5bd")} onClick={act(() => setSelected(null))}>뒤로</button>
                </div>
            </div>
        );
    } else {
        body = (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ lineHeight: 1.6 }}>{(def.greeting || []).map((line, i) => <div key={i}>“{line}”</div>)}</div>
                {quests.list.length > 0 && (
                    <div id="npc-quests" style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        {quests.list.map(({ id, def: qd, status }) => (
                            <button
                                key={id}
                                data-quest={id}
                                onClick={act(() => setSelected(id))}
                                style={{ ...buttonStyle(true, STATUS[status].color), textAlign: "left", display: "flex", gap: 6 }}
                            >
                                <span style={{ width: 10, color: STATUS[status].color, fontWeight: "bold" }}>{STATUS[status].mark}</span>
                                <span style={{ flex: 1 }}>{qd.name}</span>
                                <span style={{ color: STATUS[status].color, fontSize: 11 }}>{STATUS[status].text}</span>
                            </button>
                        ))}
                    </div>
                )}
                <div style={{ display: "flex", gap: 6 }}>
                    {def.shop && <button id="npc-shop" style={buttonStyle(true, "#ffd166")} onClick={act(() => { openWindow("shop", { key: npcKey }); openWindow("bag"); })}>상점</button>}
                    {def.storage && <button id="npc-storage" style={buttonStyle(true, "#b197fc")} onClick={act(() => { openWindow("storage"); openWindow("bag"); })}>창고</button>}
                    <button style={buttonStyle(true, "#adb5bd")} onClick={act(() => closeWindow("npc"))}>닫기</button>
                </div>
            </div>
        );
    }

    return (
        <Window name="npc" title={def.name} style={{ left: 12, top: 160, width: 300 }}>
            {body}
        </Window>
    );
};
