import React from "react";

import { FONT, closeWindow } from "./store";

export const panelStyle = {
    color: "#f1f3f5",
    fontFamily: FONT,
    fontSize: 12,
    background: "rgba(22, 24, 32, 0.92)",
    border: "1px solid rgba(255, 255, 255, 0.25)",
    borderRadius: 6,
    boxShadow: "0 6px 18px rgba(0, 0, 0, 0.45)",
};

export const buttonStyle = (enabled = true, color = "#4cc9f0") => ({
    padding: "4px 10px",
    color: enabled ? "#fff" : "rgba(255, 255, 255, 0.4)",
    fontFamily: FONT,
    fontSize: 12,
    background: enabled ? `${color}33` : "rgba(255, 255, 255, 0.05)",
    border: `1px solid ${enabled ? color : "rgba(255, 255, 255, 0.15)"}`,
    borderRadius: 4,
    cursor: enabled ? "pointer" : "default",
});

/** 포커스가 버튼에 남으면 Space/Enter 로 다시 눌려서 뺌 */
export const blurTarget = (e) => e.currentTarget.blur();

/** 제목 줄과 닫기 단추가 있는 창 */
export default function Window({ name, title, style, children, id }) {
    return (
        <div
            id={id || `window-${name}`}
            style={{ position: "fixed", zIndex: 20, ...panelStyle, ...style }}
            onMouseDown={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
        >
            <div style={{ display: "flex", alignItems: "center", padding: "6px 8px 6px 10px", borderBottom: "1px solid rgba(255, 255, 255, 0.12)", fontWeight: "bold", fontSize: 13 }}>
                <span style={{ flex: 1 }}>{title}</span>
                <button
                    data-close={name}
                    onClick={(e) => { blurTarget(e); closeWindow(name); }}
                    style={{ width: 22, height: 20, padding: 0, color: "#fff", background: "rgba(255, 255, 255, 0.08)", border: "1px solid rgba(255, 255, 255, 0.25)", borderRadius: 3, cursor: "pointer", lineHeight: "16px" }}
                >
                    ×
                </button>
            </div>
            <div style={{ padding: 10 }}>{children}</div>
        </div>
    );
}
