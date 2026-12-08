import React from "react";

import Game from "../../../jewel/Game";
import Items, { KIND_NAMES, PERCENT_STATS, STAT_NAMES, WEAPON_NAMES, formatStat } from "../../../jewel/Items";
import { FONT, hideTooltip, showTooltip, tooltipStore, useStore } from "./store";

export const SLOT_SIZE = 38;

/**
 * 아이템 설명 줄 목록
 * @returns {{ text: string, color?: string, bold?: boolean }[]}
 */
export const describeItem = (item, { price = null } = {}) => {
    const def = Items.def(item?.id);
    if (!def) return [];
    const hero = Game.hero;
    const lines = [];
    const grade = Items.grade(item);
    lines.push({ text: Items.displayName(item) + (item.count > 1 ? ` ×${item.count}` : ""), color: Items.nameColor(item), bold: true });
    const kind = def.kind === "weapon" && def.weapon ? `무기 · ${WEAPON_NAMES[def.weapon] || def.weapon}` : KIND_NAMES[def.kind] || def.kind;
    lines.push({ text: grade && Items.isEquipment(def) ? `${grade.name} ${kind}` : kind, color: "#adb5bd" });
    if (Items.isEquipment(def)) {
        const problem = hero?.equipProblem(item);
        if (def.level > 1) lines.push({ text: `필요 레벨 ${def.level}`, color: hero && hero.level < def.level ? "#ff8787" : "#dee2e6" });
        if (problem && !problem.startsWith("레벨")) lines.push({ text: problem, color: "#ff8787" });
        for (const [stat, value] of Object.entries(def.stats || {})) lines.push({ text: formatStat(stat, value) });
        for (const o of item.options || []) lines.push({ text: formatStat(o.stat, o.value), color: grade?.color });
    }
    if (def.restore?.hp) lines.push({ text: `HP ${def.restore.hp} 회복` });
    if (def.restore?.mp) lines.push({ text: `MP ${def.restore.mp} 회복` });
    if (def.desc) lines.push({ text: def.desc, color: "#ced4da" });
    if (price != null) lines.push({ text: price, color: "#ffd166" });
    else if (def.price) lines.push({ text: `판매 가격 ${Items.sellPrice(item)} 골드`, color: "#adb5bd" });
    return lines;
};

export const ItemIcon = ({ item, dim = false }) => {
    const def = Items.def(item?.id);
    if (!def) return null;
    return (
        <span style={{ position: "relative", display: "block", ...Items.iconStyle(def.icon), opacity: dim ? 0.45 : 1 }}>
            {item.count > 1 && (
                <span style={{ position: "absolute", right: -3, bottom: -4, fontSize: 10, fontWeight: "bold", color: "#fff", textShadow: "0 0 2px #000, 0 0 2px #000" }}>
                    {item.count}
                </span>
            )}
        </span>
    );
};

/**
 * 아이템 칸 하나 (가방·장비·상점·창고)
 * @param {{ item: any, selected?: boolean, label?: string, dim?: boolean, onClick?: Function, onUse?: Function,
 *   price?: string, dragData?: string, onDropData?: (data: string) => void, slotId?: string }} props
 */
export default function ItemSlot({ item, selected = false, label = null, dim = false, onClick, onUse, price = null, dragData = null, onDropData = null, slotId }) {
    const def = Items.def(item?.id);
    const border = def ? (Items.isEquipment(def) ? Items.nameColor(item) : "rgba(255, 255, 255, 0.35)") : "rgba(255, 255, 255, 0.15)";
    const tip = (e) => item && showTooltip(describeItem(item, { price }), e.clientX, e.clientY);
    return (
        <div
            data-slot-id={slotId}
            data-item={item?.id || ""}
            draggable={!!item && !!dragData}
            onDragStart={(e) => {
                hideTooltip();
                e.dataTransfer.setData("text/plain", dragData);
                e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => onDropData && e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                const data = e.dataTransfer.getData("text/plain");
                if (data && onDropData) onDropData(data);
            }}
            onClick={onClick}
            onDoubleClick={() => { hideTooltip(); onUse?.(); }}
            onContextMenu={(e) => { e.preventDefault(); hideTooltip(); onUse?.(); }}
            onMouseEnter={tip}
            onMouseMove={tip}
            onMouseLeave={hideTooltip}
            style={{
                position: "relative",
                width: SLOT_SIZE,
                height: SLOT_SIZE,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxSizing: "border-box",
                background: selected ? "rgba(76, 201, 240, 0.28)" : "rgba(255, 255, 255, 0.06)",
                border: `1px solid ${selected ? "#4cc9f0" : border}`,
                borderRadius: 4,
                cursor: item ? "pointer" : "default",
            }}
        >
            {!item && label && <span style={{ fontSize: 10, color: "rgba(255, 255, 255, 0.35)", fontFamily: FONT }}>{label}</span>}
            {item && <ItemIcon item={item} dim={dim} />}
            {item && dim && <span style={{ position: "absolute", inset: 0, background: "rgba(200, 40, 40, 0.25)", borderRadius: 4 }} />}
        </div>
    );
}

/** 마우스를 따라다니는 설명 상자 (App 에 하나만 둠) */
export const Tooltip = () => {
    const tip = useStore(tooltipStore);
    if (!tip?.content?.length) return null;
    const left = Math.min(tip.x + 16, window.innerWidth - 230);
    const top = Math.min(tip.y + 16, window.innerHeight - 24 - tip.content.length * 18);
    return (
        <div id="tooltip" style={{
            position: "fixed", left, top, zIndex: 50, minWidth: 140, maxWidth: 220, padding: "7px 9px",
            color: "#f1f3f5", fontFamily: FONT, fontSize: 12, lineHeight: 1.5,
            background: "rgba(12, 14, 20, 0.95)", border: "1px solid rgba(255, 255, 255, 0.3)", borderRadius: 4,
            pointerEvents: "none",
        }}>
            {tip.content.map((line, i) => (
                <div key={i} style={{ color: line.color || "#f1f3f5", fontWeight: line.bold ? "bold" : "normal", fontSize: line.bold ? 13 : 12 }}>
                    {line.text}
                </div>
            ))}
        </div>
    );
};

export { PERCENT_STATS, STAT_NAMES };
