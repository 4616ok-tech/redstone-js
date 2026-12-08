import React from "react";

import Game from "../../jewel/Game";
import ItemSlot, { SLOT_SIZE } from "./ui/ItemSlot";
import { usePoll, useWindow } from "./ui/store";
import Window from "./ui/Window";

const COLUMNS = 8;

/** 창고: 오른쪽 클릭으로 꺼내기. 넣기는 가방에서 오른쪽 클릭 또는 끌어다 놓기 */
export default function StorageWindow() {
    const open = useWindow("storage");
    if (!open) return null;
    return <StorageContent />;
}

const StorageContent = () => {
    const data = usePoll(() => Game.hero && { version: Game.hero.storage.version, slots: Game.hero.storage.slots });
    if (!data) return null;
    const actions = Game.itemActions;
    return (
        <Window name="storage" title="창고" style={{ left: 324, top: 160 }}>
            <div id="storage-grid" style={{ display: "grid", gridTemplateColumns: `repeat(${COLUMNS}, ${SLOT_SIZE}px)`, gap: 3 }}>
                {data.slots.map((item, index) => (
                    <ItemSlot
                        key={index}
                        slotId={`storage-${index}`}
                        item={item}
                        onUse={() => actions.withdraw(index)}
                        dragData={`storage:${index}`}
                        onDropData={(from) => {
                            const [type, key] = from.split(":");
                            if (type === "bag") actions.deposit(Number(key));
                        }}
                    />
                ))}
            </div>
            <div style={{ marginTop: 6, fontSize: 10, color: "#868e96" }}>오른쪽 클릭: 꺼내기 · 가방에서 오른쪽 클릭: 맡기기</div>
        </Window>
    );
};
