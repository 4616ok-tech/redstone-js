import React, { useEffect, useState } from "react";

import Game from "../../jewel/Game";
import Items from "../../jewel/Items";

const MESSAGE_TIME = 2500;
const FONT = "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

const styles = {
    bottom: {
        position: "fixed",
        left: "50%",
        bottom: 10,
        transform: "translateX(-50%)",
        zIndex: 10,
        display: "flex",
        alignItems: "flex-end",
        gap: 10,
        padding: 8,
        color: "#fff",
        fontFamily: FONT,
        fontSize: 12,
        background: "rgba(0, 0, 0, 0.55)",
        borderRadius: 6,
        pointerEvents: "none",
        userSelect: "none",
    },
    bars: {
        display: "flex",
        flexDirection: "column",
        gap: 3,
        width: 170,
    },
    level: {
        fontWeight: "bold",
        fontSize: 13,
        marginBottom: 1,
        whiteSpace: "nowrap",
    },
    buff: {
        marginLeft: 6,
        padding: "0 4px",
        border: "1px solid",
        borderRadius: 3,
        fontSize: 10,
        fontWeight: "normal",
    },
    statuses: {
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: 3,
        marginBottom: 3,
    },
    slots: {
        display: "flex",
        gap: 4,
    },
    gap: {
        width: 6,
    },
    target: {
        position: "fixed",
        left: "50%",
        top: 10,
        transform: "translateX(-50%)",
        zIndex: 10,
        width: 180,
        padding: "5px 8px",
        color: "#fff",
        fontFamily: FONT,
        fontSize: 12,
        textAlign: "center",
        background: "rgba(0, 0, 0, 0.55)",
        borderRadius: 4,
        pointerEvents: "none",
    },
    boss: {
        position: "fixed",
        left: "50%",
        top: 10,
        transform: "translateX(-50%)",
        zIndex: 11,
        width: 360,
        padding: "6px 10px",
        color: "#fff",
        fontFamily: FONT,
        fontSize: 13,
        textAlign: "center",
        background: "rgba(20, 10, 40, 0.7)",
        border: "1px solid #9775fa",
        borderRadius: 4,
        pointerEvents: "none",
    },
    message: {
        position: "fixed",
        left: "50%",
        bottom: 110,
        transform: "translateX(-50%)",
        zIndex: 10,
        padding: "6px 14px",
        color: "#fff",
        fontFamily: FONT,
        fontSize: 15,
        fontWeight: "bold",
        textShadow: "0 1px 2px #000",
        background: "rgba(0, 0, 0, 0.45)",
        borderRadius: 4,
        pointerEvents: "none",
        whiteSpace: "nowrap",
    },
};

const Bar = ({ label, value, max, color, id }) => (
    <div id={id} style={{ position: "relative", height: 14, background: "rgba(255, 255, 255, 0.12)", borderRadius: 2, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%`, height: "100%", background: color }} />
        <span style={{ position: "absolute", inset: 0, lineHeight: "14px", fontSize: 10, textAlign: "center", textShadow: "0 1px 1px #000" }}>
            {label} {value} / {max}
        </span>
    </div>
);

/** 대상·우두머리 창의 상태 이상 칸 (예: "기절 1", "중독×3 2") */
const StatusRow = ({ statuses }) => (statuses?.length ? (
    <div style={styles.statuses}>
        {statuses.map(st => (
            <span key={st.type} data-status={st.type} style={{ ...styles.buff, marginLeft: 0, borderColor: st.color || "#fff", color: st.color || "#fff" }}>
                {st.name}{st.stacks > 1 ? `×${st.stacks}` : ""} {Math.ceil(st.remaining)}
            </span>
        ))}
    </div>
) : null);

/** 단축 칸으로 끌어다 놓은 것 → 칸에 넣을 내용 */
const dropEntry = (data) => {
    const [type, key] = data.split(":");
    if (type === "skill") return { type: "skill", key };
    if (type === "bag") {
        const item = Game.hero.inventory.slots[Number(key)];
        const def = Items.def(item?.id);
        if (def && ["potion", "scroll"].includes(def.kind)) return { type: "item", id: item.id };
        Game.message("물약과 주문서만 단축 칸에 놓을 수 있습니다.");
    }
    return null;
};

/**
 * 단축 칸 하나 (Q W E R A S D F): 스킬 또는 물약·주문서.
 * 스킬 창의 스킬, 가방의 물약을 끌어다 놓기 · 칸끼리 끌어서 바꾸기 · 오른쪽 클릭으로 비우기
 */
const QuickSlot = ({ slot }) => {
    const empty = !slot.type;
    const isItem = slot.type === "item";
    const cooling = !isItem && slot.remaining > 0;
    const blocked = !empty && !isItem && (!slot.enoughCp || !slot.usableForm);
    const usable = !empty && !cooling && !blocked && (!isItem || slot.count > 0);
    const title = empty ? `${slot.label}: 비어 있음 (스킬 창의 스킬이나 가방의 물약을 끌어다 놓기)`
        : isItem ? `${slot.name} ${slot.count}개 (${slot.label}) — 오른쪽 클릭: 비우기`
            : `${slot.name} Lv.${slot.level} (${slot.label}) — CP ${slot.cp}, 재사용 ${slot.cooldown}초${slot.usableForm ? "" : " · 지금 모습으로는 못 씀"}`;
    return (
        <button
            data-slot={slot.label}
            data-entry={empty ? "" : isItem ? `item:${slot.id}` : `skill:${slot.key}`}
            title={title}
            draggable={!empty}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", `quick:${slot.index}`)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                const data = e.dataTransfer.getData("text/plain");
                if (data.startsWith("quick:")) Game.hero.swapQuickSlots(Number(data.slice(6)), slot.index);
                else {
                    const entry = dropEntry(data);
                    if (entry) Game.hero.setQuickSlot(slot.index, entry);
                }
            }}
            onContextMenu={(e) => { e.preventDefault(); if (!empty) Game.hero.setQuickSlot(slot.index, null); }}
            onClick={(e) => {
                e.currentTarget.blur();
                if (!empty) Game.combat.useSkillSlot(slot.index);
            }}
            style={{
                position: "relative",
                width: 46,
                height: 46,
                padding: 0,
                color: "#fff",
                fontFamily: FONT,
                fontSize: 11,
                lineHeight: 1.1,
                background: empty ? "rgba(255, 255, 255, 0.05)" : "rgba(255, 255, 255, 0.12)",
                border: `2px solid ${empty ? "rgba(255, 255, 255, 0.15)" : isItem ? "rgba(255, 255, 255, 0.4)" : slot.color || "#fff"}`,
                borderRadius: 4,
                cursor: empty ? "default" : "pointer",
                overflow: "hidden",
                opacity: empty ? 0.6 : usable ? 1 : 0.7,
                pointerEvents: "auto",
            }}
        >
            <span style={{ position: "absolute", left: 3, top: 1, fontSize: 10, fontWeight: "bold", opacity: 0.8, zIndex: 1 }}>{slot.label}</span>
            {isItem && (
                <>
                    <span style={{ position: "absolute", left: 7, top: 7, ...Items.iconStyle(slot.icon) }} />
                    <span style={{ position: "absolute", right: 3, bottom: 1, fontSize: 10, fontWeight: "bold", textShadow: "0 0 2px #000, 0 0 2px #000" }}>{slot.count}</span>
                </>
            )}
            {!empty && !isItem && <span style={{ display: "block", padding: "10px 2px 0", wordBreak: "keep-all" }}>{slot.name}</span>}
            {blocked && !cooling && (
                <span style={{ position: "absolute", inset: 0, background: slot.usableForm ? "rgba(160, 90, 20, 0.45)" : "rgba(0, 0, 0, 0.55)" }} />
            )}
            {cooling && (
                <>
                    <span style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: `${(slot.remaining / slot.cooldown) * 100}%`, background: "rgba(0, 0, 0, 0.6)" }} />
                    <span style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14, fontWeight: "bold", textShadow: "0 1px 2px #000" }}>
                        {Math.ceil(slot.remaining)}
                    </span>
                </>
            )}
        </button>
    );
};

/** 지금 쓰는 무기 (X: 무기 1 ↔ 2) */
const WeaponSlot = ({ weapon }) => {
    const def = Items.def(weapon.item?.id);
    return (
        <button
            id="hud-weapon"
            data-set={weapon.set}
            title={`무기 ${weapon.set}: ${weapon.item ? Items.displayName(weapon.item) : "맨손"} (X: 무기 바꾸기)`}
            onClick={(e) => { e.currentTarget.blur(); Game.itemActions.swapWeapon(); }}
            style={{
                position: "relative", width: 46, height: 46, padding: 0, color: "#fff", fontFamily: FONT,
                background: "rgba(255, 255, 255, 0.08)", border: "2px solid rgba(255, 255, 255, 0.35)", borderRadius: 4,
                cursor: "pointer", pointerEvents: "auto",
            }}
        >
            <span style={{ position: "absolute", left: 3, top: 1, fontSize: 10, fontWeight: "bold", opacity: 0.8, zIndex: 1 }}>X</span>
            {def && <span style={{ position: "absolute", left: 7, top: 7, ...Items.iconStyle(def.icon) }} />}
            <span style={{ position: "absolute", right: 3, bottom: 1, fontSize: 10, fontWeight: "bold", textShadow: "0 0 2px #000, 0 0 2px #000" }}>{weapon.set}</span>
        </button>
    );
};

/** 보석 공명 단추 (Tab) */
const FormSlot = ({ form }) => (
    <button
        id="hud-form"
        data-active={form.active ? "1" : "0"}
        title={`보석 공명: ${form.name}의 모습 (Tab) — 공명 중에는 CP 가 줄어듭니다, 무기 2 를 씀`}
        onClick={(e) => { e.currentTarget.blur(); Game.toggleForm(); }}
        style={{
            position: "relative", width: 46, height: 46, padding: 0, color: "#fff", fontFamily: FONT, fontSize: 11, lineHeight: 1.1,
            background: form.active ? `${form.color}55` : "rgba(255, 255, 255, 0.08)",
            border: `2px solid ${form.color}`, borderRadius: 4, cursor: "pointer", pointerEvents: "auto",
            boxShadow: form.active ? `0 0 10px ${form.color}` : "none",
        }}
    >
        <span style={{ position: "absolute", left: 3, top: 1, fontSize: 9, fontWeight: "bold", opacity: 0.8 }}>Tab</span>
        <span style={{ display: "block", paddingTop: 10 }}>{form.active ? "공명 중" : form.name}</span>
        {form.cooldown > 0 && <span style={{ position: "absolute", inset: 0, background: "rgba(0, 0, 0, 0.45)" }} />}
    </button>
);

/** 화면 아래 HP·CP·경험치와 단축 칸, 위쪽 공격 대상, 가운데 안내 문구 */
export default function Hud() {
    const [hud, setHud] = useState(() => Game.getHud());
    const [message, setMessage] = useState(null);

    useEffect(() => {
        const timer = setInterval(() => setHud(Game.getHud()), 100);
        let hideTimer = null;
        const onMessage = (e) => {
            setMessage(e.detail);
            clearTimeout(hideTimer);
            hideTimer = setTimeout(() => setMessage(null), MESSAGE_TIME);
        };
        window.addEventListener("jewel:message", onMessage);
        return () => {
            clearInterval(timer);
            clearTimeout(hideTimer);
            window.removeEventListener("jewel:message", onMessage);
        };
    }, []);

    if (!hud) return null;

    return (
        <>
            {hud.boss && (
                <div id="hud-boss" style={styles.boss}>
                    <div style={{ marginBottom: 3, fontWeight: "bold", color: "#d0bfff" }}>{hud.boss.name}</div>
                    <StatusRow statuses={hud.boss.statuses} />
                    <Bar label="HP" value={hud.boss.hp} max={hud.boss.maxHp} color="#9775fa" />
                </div>
            )}
            {hud.target && (
                <div id="hud-target" style={styles.target}>
                    <div style={{ marginBottom: 3 }}>{hud.target.name}</div>
                    <StatusRow statuses={hud.target.statuses} />
                    <Bar label="HP" value={hud.target.hp} max={hud.target.maxHp} color="#ef476f" />
                </div>
            )}
            {message && <div id="hud-message" style={styles.message}>{message}</div>}
            <div id="hud" style={styles.bottom}>
                <div style={styles.bars}>
                    <div id="hud-level" style={styles.level}>
                        Lv.{hud.level}
                        {hud.buffs.map(b => (
                            <span key={b.key} data-buff={b.key} style={{ ...styles.buff, borderColor: b.color || "#fff", color: b.color || "#fff" }}>
                                {b.name} {b.remaining}
                            </span>
                        ))}
                    </div>
                    <Bar id="hud-hp" label="HP" value={hud.hp} max={hud.maxHp} color="#e63946" />
                    <Bar id="hud-cp" label="CP" value={hud.cp} max={hud.maxCp} color="#f08c00" />
                    <Bar id="hud-exp" label="EXP" value={hud.exp} max={hud.expToNext} color="#9d4edd" />
                </div>
                <div style={styles.slots}>
                    <WeaponSlot weapon={hud.weapon} />
                    {hud.form && <FormSlot form={hud.form} />}
                    <div style={styles.gap} />
                    {hud.slots.slice(0, 4).map(slot => <QuickSlot key={slot.label} slot={slot} />)}
                    <div style={styles.gap} />
                    {hud.slots.slice(4).map(slot => <QuickSlot key={slot.label} slot={slot} />)}
                </div>
            </div>
        </>
    );
}
