import React from "react";

const style = {
    position: "fixed",
    left: 10,
    bottom: 10,
    padding: "6px 10px",
    color: "#fff",
    fontSize: 12,
    background: "rgba(0, 0, 0, 0.45)",
    borderRadius: 4,
    pointerEvents: "none",
};

export default function HelpOverlay() {
    return (
        <div style={style}>
            이동: 방향키 / WASD, 또는 마우스를 누른 채로 이동
        </div>
    );
}
