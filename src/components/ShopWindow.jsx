import React, { useState } from "react";

import Game from "../../jewel/Game";
import Items from "../../jewel/Items";
import ResourceManager from "../../jewel/ResourceManager";
import ItemSlot, { SLOT_SIZE } from "./ui/ItemSlot";
import { usePoll, useWindow } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const COLUMNS = 6;

/** 상점: 클릭해서 고르고 사기. Shift 를 누르고 사면 10개. 파는 건 가방에서 오른쪽 클릭 */
export default function ShopWindow() {
    const data = useWindow("shop");
    if (!data?.key) return null;
    return <ShopContent key={data.key} npcKey={data.key} />;
}

const ShopContent = ({ npcKey }) => {
    const def = ResourceManager.manifest?.npcs?.[npcKey];
    const gold = usePoll(() => Game.hero?.inventory.gold ?? 0);
    const [selected, setSelected] = useState(null);
    if (!def?.shop) return null;

    const items = def.shop.filter(id => Items.def(id)).map(id => Items.create(id, { grade: "normal" }));
    const actions = Game.itemActions;
    const buy = (id, many) => actions.buy(id, many && Items.stackSize(Items.def(id)) > 1 ? 10 : 1);
    const price = (id) => actions.buyPrice(id);
    const sel = selected && Items.def(selected);

    return (
        <Window name="shop" title={`${def.name} — 상점`} style={{ left: 324, top: 160 }}>
            <div id="shop-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNS}, ${SLOT_SIZE}px)`, gap: 3 }}>
                {items.map(item => (
                    <ItemSlot
                        key={item.id}
                        slotId={`shop-${item.id}`}
                        item={item}
                        price={`사는 가격 ${price(item.id)} 골드`}
                        selected={selected === item.id}
                        onClick={() => setSelected(item.id)}
                        onUse={() => buy(item.id, false)}
                    />
                ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8 }}>
                <span style={{ flex: 1, color: "#ffd166", fontWeight: "bold" }}>{gold.toLocaleString()} 골드</span>
                <button
                    id="shop-buy"
                    disabled={!sel}
                    style={buttonStyle(!!sel, "#ffd166")}
                    onClick={(e) => { blurTarget(e); if (sel) buy(selected, e.shiftKey); }}
                >
                    {sel ? `사기 (${price(selected)})` : "사기"}
                </button>
            </div>
            <div style={{ marginTop: 4, fontSize: 10, color: "#868e96", lineHeight: 1.5 }}>
                오른쪽 클릭: 바로 사기 · Shift+사기: 10개<br />
                팔기: 상점이 열린 동안 가방에서 오른쪽 클릭
            </div>
        </Window>
    );
};
