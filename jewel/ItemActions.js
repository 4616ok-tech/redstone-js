import { addHitEffect } from "./HitEffect";
import Items, { slotsForKind } from "./Items";

const POTION_COOLDOWN = 0.5;

/**
 * 가방·장비 조작: 사용, 장착, 벗기, 버리기, 물약 단축키.
 * 화면(src/components/BagWindow.jsx)과 단축키(Game.handleKeyDown)가 이 함수들을 부릅니다.
 */
export default class ItemActions {
    /** @param {import("./Game").default} game */
    constructor(game) {
        this.game = game;
    }

    get hero() {
        return this.game.hero;
    }

    get inventory() {
        return this.game.hero.inventory;
    }

    /** 가방 칸을 더블클릭: 장비는 장착, 물약·주문서는 사용 */
    use(index) {
        const item = this.inventory.slots[index];
        if (!item || !this.hero.alive) return false;
        const def = Items.def(item.id);
        if (Items.isEquipment(def)) return this.equip(index);
        if (def.kind === "potion") return this.drink(index);
        if (def.kind === "scroll") return this.readScroll(index);
        this.game.message("사용할 수 없는 아이템입니다.");
        return false;
    }

    drink(index) {
        const hero = this.hero;
        const item = this.inventory.slots[index];
        const def = Items.def(item?.id);
        if (!def?.restore) return false;
        if (hero.potionTimer > 0) return false;
        const hp = def.restore.hp ?? 0, cp = def.restore.cp ?? 0;
        if ((!hp || hero.hp >= hero.maxHp) && (!cp || hero.cp >= hero.maxCp)) {
            this.game.message(hp ? "HP 가 가득 차 있습니다." : "CP 가 가득 차 있습니다.");
            return false;
        }
        this.inventory.take(index, 1);
        hero.potionTimer = POTION_COOLDOWN;
        if (hp) {
            const healed = hero.heal(hp);
            addHitEffect(this.game.effects, { actor: hero, dx: 0, dy: -hero.bodyHeight * 0.6, effect: null, damage: healed, color: "green" });
        }
        if (cp) hero.cp = Math.min(hero.maxCp, hero.cp + cp);
        this.game.sound?.play("potion");
        return true;
    }

    readScroll(index) {
        const def = Items.def(this.inventory.slots[index]?.id);
        if (def?.use === "return") {
            if (!this.game.returnToTown?.()) return false;
            this.inventory.take(index, 1);
            return true;
        }
        return false;
    }

    /** 단축 칸의 아이템: 가방에서 같은 아이템을 찾아 사용 */
    useById(id) {
        const index = this.inventory.slots.findIndex(item => item?.id === id);
        if (index < 0) {
            this.game.message(`${Items.def(id)?.name || id}이(가) 없습니다.`);
            return false;
        }
        return this.use(index);
    }

    /**
     * 장착. slot 을 주지 않으면 알맞은 칸을 고름
     * (무기: 지금 쓰는 무기 칸 → 빈 무기 칸, 반지: 빈 반지 칸 → 반지1)
     */
    equip(index, slot = null) {
        const hero = this.hero;
        const inventory = this.inventory;
        const item = inventory.slots[index];
        const def = Items.def(item?.id);
        if (!Items.isEquipment(def)) return false;
        const problem = hero.equipProblem(item);
        if (problem) {
            this.game.message(problem);
            return false;
        }
        const slots = slotsForKind(def.kind);
        if (!slot || !slots.includes(slot)) slot = this.pickSlot(def.kind, slots);
        const old = hero.equipment[slot] || null;
        inventory.slots[index] = old;
        hero.equipment[slot] = item;
        inventory.changed();
        hero.recalcStats();
        this.game.sound?.play("equip");
        return true;
    }

    pickSlot(kind, slots) {
        const eq = this.hero.equipment;
        if (kind === "weapon") {
            const active = this.hero.activeWeaponSlot;
            if (!eq[active]) return active;
            return slots.find(s => !eq[s]) || active;
        }
        return slots.find(s => !eq[s]) || slots[0];
    }

    /**
     * 직업을 바꾼 뒤(또는 저장을 불러온 뒤) 무기 정리
     * 1. 무기1·2 칸에서 지금 직업이 쓸 수 없는 무기는 가방으로.
     *    가방이 가득 차면 가방의 맞는 무기와 자리를 맞바꾸고(무기1 이 비어 있으면 무기1 에), 그것도 없으면 칸에 그대로(kept)
     * 2. grant 면 그 직업의 시작 무기(startItems)를 보통 등급으로 가방에.
     *    가방에 자리가 없어도 무기1 칸이 비어 있으면 거기에 바로 장착
     * 3. 무기1 칸이 비어 있으면 가방에서 가장 좋은 맞는 무기를 장착 (무기2 칸은 1에서 비운 경우에만)
     * 4. 1에서 무기2 칸을 비웠고 그대로 비어 있으면 무기 칸을 1로
     * @param {{ grant?: boolean }} [options]
     * @returns {{ stored: string[], kept: string[], granted: string[], equipped: string[], grantFailed: boolean }} 아이템 이름 목록
     */
    fitWeaponsToJob({ grant = false } = {}) {
        const hero = this.hero;
        const inventory = this.inventory;
        const result = { stored: [], kept: [], granted: [], equipped: [], grantFailed: false };
        const weaponSlots = slotsForKind("weapon");
        const cleared = new Set();
        for (const slot of weaponSlots) {
            const item = hero.equipment[slot];
            if (!item || !hero.equipProblem(item)) continue;
            if (inventory.canAdd(item)) {
                inventory.add(item);
                delete hero.equipment[slot];
                cleared.add(slot);
                result.stored.push(Items.displayName(item));
                continue;
            }
            // 가방이 가득 참: 가방에 맞는 무기가 있으면 그 칸과 맞바꿈
            const index = this.bestWeaponIndex();
            if (index < 0) {
                result.kept.push(Items.displayName(item));
                continue;
            }
            // 무기1 이 비어 있으면 맞바꾼 무기는 무기1 에 (무기2 는 비움)
            const into = slot === "weapon2" && !hero.equipment.weapon ? "weapon" : slot;
            hero.equipment[into] = inventory.slots[index];
            inventory.slots[index] = item;
            if (into !== slot) { delete hero.equipment[slot]; cleared.add(slot); }
            result.stored.push(Items.displayName(item));
            result.equipped.push(Items.displayName(hero.equipment[into]));
        }
        if (grant) {
            for (const entry of hero.job.def.startItems || []) {
                const [id, count = 1] = Array.isArray(entry) ? entry : [entry, 1];
                if (!Items.def(id)) continue;
                const item = Items.create(id, { count, grade: "normal" });
                if (inventory.canAdd(item)) {
                    inventory.add(item);
                    result.granted.push(Items.displayName(item));
                    continue;
                }
                // 가방에 자리가 없어도 무기1 칸이 비어 있고 맞는 무기이면 바로 장착
                if (Items.def(id).kind === "weapon" && !hero.equipment.weapon && !hero.equipProblem(item)) {
                    hero.equipment.weapon = item;
                    result.granted.push(Items.displayName(item));
                    result.equipped.push(Items.displayName(item));
                    continue;
                }
                result.grantFailed = true;
            }
        }
        for (const slot of weaponSlots) {
            if (hero.equipment[slot] || (slot !== "weapon" && !cleared.has(slot))) continue;
            const index = this.bestWeaponIndex();
            if (index < 0) break;
            hero.equipment[slot] = inventory.slots[index];
            inventory.slots[index] = null;
            result.equipped.push(Items.displayName(hero.equipment[slot]));
        }
        if (cleared.has("weapon2") && !hero.equipment.weapon2 && hero.weaponSet === 2) hero.weaponSet = 1;
        hero.recalcStats();
        inventory.changed();
        return result;
    }

    /** 가방에서 지금 직업이 쓸 수 있는 가장 좋은 무기 칸 (필요 레벨 → 공격력 → 앞 칸). 없으면 -1 */
    bestWeaponIndex() {
        const hero = this.hero;
        let best = -1, bestLevel = -Infinity, bestAttack = -Infinity;
        this.inventory.slots.forEach((item, index) => {
            const def = Items.def(item?.id);
            if (def?.kind !== "weapon" || hero.equipProblem(item)) return;
            const level = def.level ?? 1, attack = Items.stats(item).attack ?? 0;
            if (level > bestLevel || (level === bestLevel && attack > bestAttack)) {
                best = index;
                bestLevel = level;
                bestAttack = attack;
            }
        });
        return best;
    }

    /** 무기 1 ↔ 2 */
    swapWeapon() {
        const hero = this.hero;
        hero.setWeaponSet(hero.weaponSet === 2 ? 1 : 2);
        const weapon = hero.equipment[hero.activeWeaponSlot];
        this.game.message(`무기 ${hero.weaponSet}: ${weapon ? Items.displayName(weapon) : "맨손"}`);
        this.game.sound?.play("equip");
        return true;
    }

    unequip(slot) {
        const hero = this.hero;
        const item = hero.equipment[slot];
        if (!item) return false;
        if (this.inventory.add(item) > 0) {
            this.game.message("가방이 가득 찼습니다.");
            return false;
        }
        delete hero.equipment[slot];
        hero.recalcStats();
        this.game.sound?.play("equip");
        return true;
    }

    /** 가방에서 꺼내 발밑에 버림 */
    discard(index) {
        const hero = this.hero;
        const item = this.inventory.slots[index];
        if (!item) return false;
        this.inventory.take(index, item.count ?? 1);
        this.game.groundItems.drop({ item }, hero.x + 14, hero.y + 6, hero.x, hero.y, { manual: true });
        return true;
    }

    /** 가방 안에서 칸 옮기기 (끌어서 놓기) */
    move(from, to) {
        this.inventory.swap(from, to);
    }

    // ------------------------------------------------------------ 상점

    /** 상점에서 사는 값 */
    buyPrice(id) {
        return Items.def(id)?.price ?? 0;
    }

    /** 상점에서 사기 (장비는 늘 보통 등급) */
    buy(id, count = 1) {
        const def = Items.def(id);
        if (!def) return false;
        const inv = this.inventory;
        count = Items.stackSize(def) > 1 ? Math.max(1, Math.floor(count)) : 1;
        const cost = this.buyPrice(id) * count;
        if (inv.gold < cost) {
            this.game.message("골드가 부족합니다.");
            return false;
        }
        const item = Items.create(id, { count, grade: "normal" });
        if (!inv.canAdd(item)) {
            this.game.message("가방에 빈 칸이 없습니다.");
            return false;
        }
        inv.add(item);
        inv.addGold(-cost);
        this.game.sound?.play("coin");
        return true;
    }

    /** 가방 칸의 물건 팔기 (count 만큼) */
    sell(index, count = Infinity) {
        const item = this.inventory.slots[index];
        if (!item) return false;
        const out = this.inventory.take(index, count);
        const n = out.count ?? 1;
        const gold = Items.sellPrice(out) * n;
        this.inventory.addGold(gold);
        this.game.message(`${Items.displayName(out)}${n > 1 ? ` ×${n}` : ""} — ${gold} 골드에 팔았습니다.`);
        this.game.sound?.play("coin");
        return true;
    }

    // ------------------------------------------------------------ 창고

    get storage() {
        return this.game.hero.storage;
    }

    /** 가방 → 창고 */
    deposit(index) {
        return this.transfer(this.inventory, index, this.storage, "창고에 빈 칸이 없습니다.");
    }

    /** 창고 → 가방 */
    withdraw(index) {
        return this.transfer(this.storage, index, this.inventory, "가방에 빈 칸이 없습니다.");
    }

    transfer(from, index, to, fullMessage) {
        const item = from.slots[index];
        if (!item) return false;
        if (!to.canAdd(item)) {
            this.game.message(fullMessage);
            return false;
        }
        to.add(from.take(index, item.count ?? 1));
        this.game.sound?.play("pickup");
        return true;
    }
}
