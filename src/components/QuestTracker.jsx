import React from "react";

import Game from "../../jewel/Game";
import { FONT, usePoll } from "./ui/store";

const style = {
    position: "fixed",
    right: 10,
    top: 50,
    zIndex: 9,
    width: 210,
    padding: "6px 10px",
    color: "#fff",
    fontFamily: FONT,
    fontSize: 12,
    background: "rgba(0, 0, 0, 0.45)",
    borderRadius: 4,
    lineHeight: 1.5,
    pointerEvents: "none",
};

/** 진행 중인 퀘스트 (오른쪽 위) */
export default function QuestTracker() {
    const list = usePoll(() => Game.ready ? Game.quests.tracked() : null, 300);
    if (!list?.length) return null;
    return (
        <div id="quest-tracker" style={style}>
            <div style={{ fontWeight: "bold", color: "#ffd43b", marginBottom: 2 }}>퀘스트</div>
            {list.map(q => (
                <div key={q.id} data-track={q.id} style={{ marginBottom: 3 }}>
                    <div style={{ fontWeight: "bold" }}>{q.name}</div>
                    <div style={{ color: q.ready ? "#8ce99a" : "#ced4da", fontSize: 11 }}>
                        {q.ready ? `완료! ${q.giver}에게 돌아가기` : q.goal}
                    </div>
                </div>
            ))}
        </div>
    );
}
