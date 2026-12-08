import React from "react";

import Game from "../../jewel/Game";
import { toggleWindow, usePoll, useStore, windowStore } from "./ui/store";
import { blurTarget, buttonStyle } from "./ui/Window";

/** 화면 오른쪽 아래 창 단추 */
export const MENU = [
    { name: "character", label: "캐릭터", key: "C", badge: () => Game.hero?.attributePointsFree },
    { name: "skills", label: "스킬", key: "K", badge: () => Game.hero?.skillPointsFree },
    { name: "bag", label: "가방", key: "I" },
    { name: "settings", label: "설정", key: "O" },
];

export default function MenuButtons() {
    const open = useStore(windowStore);
    const badges = usePoll(() => MENU.map(m => m.badge?.() || 0).join(","), 300).split(",").map(Number);
    return (
        <div id="menu-buttons" style={{ position: "fixed", right: 12, bottom: 44, zIndex: 10, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            {MENU.map((m, i) => (
                <button
                    key={m.name}
                    data-menu={m.name}
                    style={{ ...buttonStyle(true, open[m.name] ? "#4cc9f0" : "#adb5bd"), background: open[m.name] ? "rgba(76, 201, 240, 0.3)" : "rgba(0, 0, 0, 0.55)" }}
                    onClick={(e) => { blurTarget(e); toggleWindow(m.name); }}
                >
                    {m.label} ({m.key})
                    {badges[i] > 0 && <span style={{ marginLeft: 5, padding: "0 5px", color: "#1e1a26", background: "#ffd166", borderRadius: 8, fontWeight: "bold" }}>{badges[i]}</span>}
                </button>
            ))}
        </div>
    );
}
