import React from "react";

import { toggleWindow, useStore, windowStore } from "./ui/store";
import { blurTarget, buttonStyle } from "./ui/Window";

/** 화면 오른쪽 아래 창 단추 */
export const MENU = [
    { name: "bag", label: "가방", key: "I" },
];

export default function MenuButtons() {
    const open = useStore(windowStore);
    return (
        <div id="menu-buttons" style={{ position: "fixed", right: 12, bottom: 44, zIndex: 10, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            {MENU.map(m => (
                <button
                    key={m.name}
                    data-menu={m.name}
                    style={{ ...buttonStyle(true, open[m.name] ? "#4cc9f0" : "#adb5bd"), background: open[m.name] ? "rgba(76, 201, 240, 0.3)" : "rgba(0, 0, 0, 0.55)" }}
                    onClick={(e) => { blurTarget(e); toggleWindow(m.name); }}
                >
                    {m.label} ({m.key})
                </button>
            ))}
        </div>
    );
}
