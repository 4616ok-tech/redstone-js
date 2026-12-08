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

const SkillSlot = ({ slot }) => {
    const empty = !slot.key;
    const cooling = slot.remaining > 0;
    const usable = !empty && !cooling && slot.enoughMp;
    return (
        <button
            data-slot={slot.label}
            title={empty ? `${slot.label}: 비어 있음` : `${slot.name} Lv.${slot.level} (${slot.label}) — MP ${slot.mp}, 재사용 ${slot.cooldown}초`}
            disabled={empty}
            onClick={(e) => {
                e.currentTarget.blur();
                Game.combat.useSkillSlot(slot.index);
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
                border: `2px solid ${empty ? "rgba(255, 255, 255, 0.15)" : slot.color || "#fff"}`,
                borderRadius: 4,
                cursor: empty ? "default" : "pointer",
                overflow: "hidden",
                opacity: empty ? 0.6 : usable ? 1 : 0.7,
                pointerEvents: "auto",
            }}
        >
            <span style={{ position: "absolute", left: 3, top: 1, fontSize: 10, fontWeight: "bold", opacity: 0.8 }}>{slot.label}</span>
            {!empty && <span style={{ display: "block", padding: "10px 2px 0", wordBreak: "keep-all" }}>{slot.name}</span>}
            {!empty && !slot.enoughMp && !cooling && (
                <span style={{ position: "absolute", inset: 0, background: "rgba(40, 80, 160, 0.45)" }} />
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

/** 물약 단축 칸 (1: HP, 2: MP) */
const PotionSlot = ({ label, stat, icon, count }) => (
    <button
        data-potion={stat}
        title={`${stat === "hp" ? "HP" : "MP"} 물약 (${label})`}
        onClick={(e) => { e.currentTarget.blur(); Game.itemActions.quickPotion(stat); }}
        style={{
            position: "relative", width: 40, height: 46, padding: 0, display: "flex", alignItems: "center", justifyContent: "center",
            background: "rgba(255, 255, 255, 0.08)", border: "2px solid rgba(255, 255, 255, 0.3)", borderRadius: 4,
            cursor: "pointer", pointerEvents: "auto", opacity: count ? 1 : 0.5,
        }}
    >
        <span style={{ position: "absolute", left: 3, top: 1, fontSize: 10, fontWeight: "bold", color: "#fff", opacity: 0.8 }}>{label}</span>
        <span style={{ display: "block", ...Items.iconStyle(icon) }} />
        <span style={{ position: "absolute", right: 3, bottom: 1, fontSize: 10, fontWeight: "bold", color: "#fff", textShadow: "0 0 2px #000" }}>{count}</span>
    </button>
);

/** 보석 공명 단추 (Tab) */
const FormSlot = ({ form }) => (
    <button
        id="hud-form"
        data-active={form.active ? "1" : "0"}
        title={`보석 공명: ${form.name}의 모습 (Tab) — 공명 중에는 MP 가 줄어듭니다`}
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

/** 화면 아래 HP·MP·경험치와 스킬 칸, 위쪽 공격 대상, 가운데 안내 문구 */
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
                    <Bar label="HP" value={hud.boss.hp} max={hud.boss.maxHp} color="#9775fa" />
                </div>
            )}
            {hud.target && (
                <div id="hud-target" style={styles.target}>
                    <div style={{ marginBottom: 3 }}>{hud.target.name}</div>
                    <Bar label="HP" value={hud.target.hp} max={hud.target.maxHp} color="#ef476f" />
                </div>
            )}
            {message && <div id="hud-message" style={styles.message}>{message}</div>}
            <div id="hud" style={styles.bottom}>
                <div style={styles.bars}>
                    <div id="hud-level" style={styles.level}>Lv.{hud.level}</div>
                    <Bar id="hud-hp" label="HP" value={hud.hp} max={hud.maxHp} color="#e63946" />
                    <Bar id="hud-mp" label="MP" value={hud.mp} max={hud.maxMp} color="#3a86ff" />
                    <Bar id="hud-exp" label="EXP" value={hud.exp} max={hud.expToNext} color="#9d4edd" />
                </div>
                <div style={styles.slots}>
                    {hud.form && <FormSlot form={hud.form} />}
                    {hud.form && <div style={styles.gap} />}
                    {hud.slots.slice(0, 4).map(slot => <SkillSlot key={slot.label} slot={slot} />)}
                    <div style={styles.gap} />
                    {hud.slots.slice(4).map(slot => <SkillSlot key={slot.label} slot={slot} />)}
                    <div style={styles.gap} />
                    <PotionSlot label="1" stat="hp" icon="potion_hp_s" count={hud.potions.hp} />
                    <PotionSlot label="2" stat="mp" icon="potion_mp_s" count={hud.potions.mp} />
                </div>
            </div>
        </>
    );
}
