import React, { useState } from "react";

import Game from "../../jewel/Game";
import Items, { EQUIP_SLOTS, SLOT_NAMES } from "../../jewel/Items";
import TexturePreview from "./ui/HeroPreview";
import ItemSlot, { SLOT_SIZE } from "./ui/ItemSlot";
import { usePoll, useStore, useWindow, windowStore } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const COLUMNS = 8;
const LEFT = ["helmet", "weapon", "gloves", "ring"];
const RIGHT = ["amulet", "armor", "belt", "boots"];

/** 화면에 보여줄 능력치 */
export const STAT_ROWS = [
    ["공격력", s => Math.round(s.attack)],
    ["방어력", s => Math.round(s.defense)],
    ["치명타", s => `${Math.round(s.crit * 10) / 10}%`],
    ["회피", s => `${Math.round(s.evade * 10) / 10}%`],
    ["이동 속도", s => `${s.speed >= 0 ? "+" : ""}${Math.round(s.speed)}%`],
    ["공격 속도", s => `${s.attackSpeed >= 0 ? "+" : ""}${Math.round(s.attackSpeed)}%`],
    ["HP 회복", s => `${Math.round(s.hpRegen * 10) / 10}/초`],
    ["MP 회복", s => `${Math.round(s.mpRegen * 10) / 10}/초`],
];

const read = () => {
    const hero = Game.hero;
    if (!hero) return null;
    return {
        version: hero.inventory.version,
        slots: hero.inventory.slots,
        gold: hero.inventory.gold,
        equipment: { ...hero.equipment },
        stats: { ...hero.stats },
        maxHp: hero.maxHp,
        maxMp: hero.maxMp,
        preview: hero.sheet.animations.stand_down?.[0],
    };
};

/** 가방(I): 장비 8칸 + 능력치 + 가방 칸 + 골드 */
export default function BagWindow() {
    const open = useWindow("bag");
    if (!open) return null;
    return <BagContent />;
}

const BagContent = () => {
    const data = usePoll(read);
    const windows = useStore(windowStore);
    const [selected, setSelected] = useState(null);
    if (!data) return null;
    const actions = Game.itemActions;
    const hero = Game.hero;

    const selectedItem = selected?.type === "bag" ? data.slots[selected.index] : selected?.type === "equip" ? data.equipment[selected.slot] : null;

    const dropOnBag = (index) => (from) => {
        const [type, key] = from.split(":");
        if (type === "bag") actions.move(Number(key), index);
        else if (type === "equip") actions.unequip(key);
        else if (type === "storage") actions.withdraw(Number(key));
        setSelected(null);
    };
    const dropOnEquip = (slot) => (from) => {
        const [type, key] = from.split(":");
        if (type !== "bag") return;
        const item = data.slots[Number(key)];
        if (Items.def(item?.id)?.kind === slot) actions.equip(Number(key));
        setSelected(null);
    };
    const useSelected = () => {
        if (selected?.type === "bag") actions.use(selected.index);
        else if (selected?.type === "equip") actions.unequip(selected.slot);
        setSelected(null);
    };

    const equipSlot = (slot) => {
        const item = data.equipment[slot];
        return (
            <ItemSlot
                key={slot}
                slotId={`equip-${slot}`}
                item={item}
                label={SLOT_NAMES[slot]}
                dim={!!item && !!hero.equipProblem(item)}
                selected={selected?.type === "equip" && selected.slot === slot}
                onClick={() => item && setSelected({ type: "equip", slot })}
                onUse={() => { actions.unequip(slot); setSelected(null); }}
                dragData={`equip:${slot}`}
                onDropData={dropOnEquip(slot)}
            />
        );
    };

    // 상점이 열려 있으면 오른쪽 클릭으로 팔기, 창고가 열려 있으면 맡기기
    const mode = windows.shop ? "sell" : windows.storage ? "deposit" : "use";
    const useBag = (index) => {
        if (mode === "sell") actions.sell(index);
        else if (mode === "deposit") actions.deposit(index);
        else actions.use(index);
    };

    const selectedDef = Items.def(selectedItem?.id);
    const useLabel = selected?.type === "equip" ? "벗기" : Items.isEquipment(selectedDef) ? "장착" : "사용";
    const canUse = !!selectedItem && (selected?.type === "equip" || ["potion", "scroll"].includes(selectedDef?.kind) || Items.isEquipment(selectedDef));

    return (
        <Window name="bag" title="가방 (I)" style={{ right: 12, top: 56 }}>
            <div style={{ display: "flex", gap: 14 }}>
                <div style={{ width: 168 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{LEFT.map(equipSlot)}</div>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 80, height: 4 * SLOT_SIZE + 12, background: "rgba(255, 255, 255, 0.04)", borderRadius: 4 }}>
                            {data.preview && <TexturePreview texture={data.preview} scale={1.5} />}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>{RIGHT.map(equipSlot)}</div>
                    </div>
                    <div id="bag-stats" style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr auto", rowGap: 2, fontSize: 11 }}>
                        <span style={{ color: "#adb5bd" }}>HP / MP</span><span>{data.maxHp} / {data.maxMp}</span>
                        {STAT_ROWS.map(([name, fmt]) => (
                            <React.Fragment key={name}>
                                <span style={{ color: "#adb5bd" }}>{name}</span><span>{fmt(data.stats)}</span>
                            </React.Fragment>
                        ))}
                    </div>
                </div>
                <div>
                    <div id="bag-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNS}, ${SLOT_SIZE}px)`, gap: 3 }}>
                        {data.slots.map((item, index) => (
                            <ItemSlot
                                key={index}
                                slotId={`bag-${index}`}
                                item={item}
                                dim={!!item && Items.isEquipment(Items.def(item.id)) && !!hero.equipProblem(item)}
                                selected={selected?.type === "bag" && selected.index === index}
                                onClick={() => setSelected(item ? { type: "bag", index } : null)}
                                onUse={() => { useBag(index); setSelected(null); }}
                                dragData={`bag:${index}`}
                                onDropData={dropOnBag(index)}
                            />
                        ))}
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
                        <span id="bag-gold" style={{ flex: 1, color: "#ffd166", fontWeight: "bold" }}>{data.gold.toLocaleString()} 골드</span>
                        <button id="bag-use" disabled={!canUse} style={buttonStyle(canUse)} onClick={(e) => { blurTarget(e); useSelected(); }}>{useLabel}</button>
                        {mode === "sell" && (
                            <button
                                id="bag-sell"
                                disabled={selected?.type !== "bag" || !selectedItem}
                                style={buttonStyle(selected?.type === "bag" && !!selectedItem, "#ffd166")}
                                onClick={(e) => { blurTarget(e); actions.sell(selected.index); setSelected(null); }}
                            >
                                팔기
                            </button>
                        )}
                        <button
                            id="bag-discard"
                            disabled={selected?.type !== "bag" || !selectedItem}
                            style={buttonStyle(selected?.type === "bag" && !!selectedItem, "#ef476f")}
                            onClick={(e) => { blurTarget(e); actions.discard(selected.index); setSelected(null); }}
                        >
                            버리기
                        </button>
                    </div>
                    <div style={{ marginTop: 4, fontSize: 10, color: mode === "use" ? "#868e96" : "#ffd166" }}>
                        {mode === "sell" ? "오른쪽 클릭: 팔기 (상점)" : mode === "deposit" ? "오른쪽 클릭: 창고에 맡기기" : "더블클릭·오른쪽 클릭: 사용/장착 · 끌어서 옮기기"}
                    </div>
                </div>
            </div>
        </Window>
    );
};
