import Items from "./Items";

/**
 * 가방: 칸 배열 + 골드. 칸에는 아이템(Item) 또는 null.
 * 바뀔 때마다 version 이 올라가서 화면(React)이 다시 그려집니다.
 */
export default class Inventory {
    constructor(size = 40) {
        /** @type {(import("./Items").Item | null)[]} */
        this.slots = new Array(size).fill(null);
        this.gold = 0;
        this.version = 0;
    }

    changed() {
        this.version++;
    }

    get size() {
        return this.slots.length;
    }

    get freeSlots() {
        return this.slots.filter(s => !s).length;
    }

    /**
     * 가방에 넣기. 같은 물건이 있으면 먼저 쌓고 남으면 빈 칸에.
     * @param {import("./Items").Item} item
     * @returns {number} 넣지 못하고 남은 개수 (0 이면 다 들어감)
     */
    add(item) {
        const def = Items.def(item.id);
        const max = Items.stackSize(def);
        let left = item.count ?? 1;
        if (max > 1) {
            for (const slot of this.slots) {
                if (!left) break;
                if (!Items.canStack(slot, item) || slot.count >= max) continue;
                const n = Math.min(left, max - slot.count);
                slot.count += n;
                left -= n;
            }
        }
        while (left > 0) {
            const index = this.slots.indexOf(null);
            if (index < 0) break;
            const n = Math.min(left, max);
            this.slots[index] = max > 1 ? { ...item, count: n } : { ...item };
            left -= n;
        }
        if (left !== (item.count ?? 1)) this.changed();
        return left;
    }

    /** 다 들어갈 자리가 있는지 */
    canAdd(item) {
        const def = Items.def(item.id);
        const max = Items.stackSize(def);
        let left = item.count ?? 1;
        for (const slot of this.slots) {
            if (left <= 0) break;
            if (!slot) left -= max;
            else if (max > 1 && Items.canStack(slot, item)) left -= max - slot.count;
        }
        return left <= 0;
    }

    /** index 칸에서 count 개를 꺼냄 */
    take(index, count = 1) {
        const slot = this.slots[index];
        if (!slot) return null;
        const have = slot.count ?? 1;
        const n = Math.min(count, have);
        const out = slot.count != null ? { ...slot, count: n } : { ...slot };
        if (n >= have) this.slots[index] = null;
        else slot.count = have - n;
        this.changed();
        return out;
    }

    countOf(id) {
        return this.slots.reduce((sum, s) => sum + (s?.id === id ? s.count ?? 1 : 0), 0);
    }

    /** id 아이템을 count 개 없앰 (퀘스트 제출 등) */
    removeById(id, count) {
        let left = count;
        for (let i = 0; i < this.slots.length && left > 0; i++) {
            if (this.slots[i]?.id !== id) continue;
            left -= this.take(i, left).count ?? 1;
        }
        return count - left;
    }

    /** 조건에 맞는 첫 칸 번호 */
    find(pred) {
        return this.slots.findIndex(s => s && pred(s, Items.def(s.id)));
    }

    swap(a, b) {
        if (a === b) return;
        const sa = this.slots[a], sb = this.slots[b];
        if (Items.canStack(sa, sb)) {
            const max = Items.stackSize(Items.def(sa.id));
            const n = Math.min(sa.count, max - sb.count);
            if (n > 0) {
                sb.count += n;
                sa.count -= n;
                if (!sa.count) this.slots[a] = null;
                this.changed();
                return;
            }
        }
        this.slots[a] = sb;
        this.slots[b] = sa;
        this.changed();
    }

    addGold(n) {
        this.gold = Math.max(0, this.gold + n);
        this.changed();
    }

    toJSON() {
        return { gold: this.gold, slots: this.slots };
    }

    load(data) {
        if (!data) return;
        this.gold = Math.max(0, Number(data.gold) || 0);
        const slots = Array.isArray(data.slots) ? data.slots : [];
        this.slots = this.slots.map((_, i) => {
            const s = slots[i];
            return s && Items.def(s.id) ? s : null;
        });
        this.changed();
    }
}
