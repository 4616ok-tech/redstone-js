import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import Items from "./Items";

const TOSS_TIME = 0.4;
const TOSS_HEIGHT = 34;
/** 이만큼 가까이 가면 저절로 주움 */
const PICKUP_RANGE = 26;
const LIFETIME = 90;
const BLINK_TIME = 6;
const GOLD_ICON = "gold";

/**
 * @typedef {{ gold?: number, item?: import("./Items").Item }} Loot
 * @typedef {{
 *   loot: Loot, x: number, y: number, fromX: number, fromY: number,
 *   t: number, life: number, container: PIXI.Container, icon: PIXI.Sprite, label: PIXI.Text | null, armed: boolean,
 * }} GroundItem
 */

/** 맵에 떨어진 골드와 아이템 */
export default class GroundItems {
    /** @param {import("./Game").default} game */
    constructor(game) {
        this.game = game;
        /** @type {GroundItem[]} */
        this.list = [];
        this.fullWarned = 0;
    }

    /** @param {PIXI.Container} layer 맵의 entityLayer */
    setLayer(layer) {
        this.clear();
        this.layer = layer;
    }

    /**
     * (fromX, fromY) 에서 튀어나와 (x, y) 에 떨어짐
     * @param {Loot} loot
     * @param {{ manual?: boolean }} [options] manual: 주인공이 버린 것. 한 번 멀어졌다가 다시 와야 주움
     */
    drop(loot, x, y, fromX = x, fromY = y, { manual = false } = {}) {
        if (!this.layer) return;
        const container = new PIXI.Container();
        const shadow = new PIXI.Graphics();
        shadow.beginFill(0x000000, 0.3);
        shadow.drawEllipse(0, 0, 11, 4);
        shadow.endFill();
        const iconName = loot.gold != null ? GOLD_ICON : Items.def(loot.item.id).icon;
        const icon = new PIXI.Sprite(Items.texture(iconName));
        icon.anchor.set(0.5, 0.85);
        let label = null;
        if (loot.item) {
            const count = loot.item.count > 1 ? ` ×${loot.item.count}` : "";
            label = new PIXI.Text(`${Items.displayName(loot.item)}${count}`, {
                fontFamily: "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
                fontSize: 11,
                fill: Items.nameColor(loot.item),
                stroke: 0x000000,
                strokeThickness: 3,
            });
            label.anchor.set(0.5, 1);
            label.y = -28;
        }
        container.addChild(shadow, icon);
        if (label) container.addChild(label);
        this.layer.addChild(container);
        const entry = { loot, x, y, fromX, fromY, t: 0, life: LIFETIME, container, icon, label, armed: !manual };
        this.place(entry);
        this.list.push(entry);
        return entry;
    }

    /** 몬스터가 쓰러진 자리 둘레에 흩뿌림 */
    scatter(loots, x, y) {
        loots.forEach((loot, i) => {
            const a = (i / Math.max(1, loots.length)) * Math.PI * 2 + Math.random() * 0.8;
            const r = loots.length > 1 ? 18 + Math.random() * 14 : 8;
            this.drop(loot, x + Math.cos(a) * r, y + Math.sin(a) * r * 0.6, x, y);
        });
    }

    place(e) {
        const k = Math.min(1, e.t / TOSS_TIME);
        const px = e.fromX + (e.x - e.fromX) * k;
        const py = e.fromY + (e.y - e.fromY) * k;
        const lift = Math.sin(Math.PI * k) * TOSS_HEIGHT;
        e.container.position.set(Math.round(px), Math.round(py));
        e.icon.y = -Math.round(lift);
        e.container.zIndex = py - 1;
    }

    /**
     * @param {number} dt 초
     * @param {import("./Hero").default} hero
     */
    update(dt, hero) {
        this.list = this.list.filter(e => {
            e.t += dt;
            e.life -= dt;
            if (e.life <= 0) {
                e.container.destroy({ children: true });
                return false;
            }
            this.place(e);
            e.container.alpha = e.life < BLINK_TIME ? (Math.floor(e.life * 6) % 2 ? 0.35 : 1) : 1;
            e.container.visible = Camera.isRectInView({ left: e.x - 60, top: e.y - 50, width: 120, height: 60 });
            const d = hero ? Math.hypot(hero.x - e.x, hero.y - e.y) : Infinity;
            if (!e.armed && d > PICKUP_RANGE * 1.8) e.armed = true;
            if (e.armed && e.t >= TOSS_TIME && hero?.alive && d < PICKUP_RANGE) {
                if (this.pickUp(e)) {
                    e.container.destroy({ children: true });
                    return false;
                }
            }
            return true;
        });
    }

    /** @returns {boolean} 주웠으면 true */
    pickUp(e) {
        const game = this.game;
        const inventory = game.hero.inventory;
        if (e.loot.gold != null) {
            inventory.addGold(e.loot.gold);
            game.effects.text(e.x, e.y - 20, `+${e.loot.gold} 골드`, 0xffd166, { size: 12, life: 0.9, rise: 24 });
            game.sound?.play("coin");
            return true;
        }
        const item = e.loot.item;
        const before = item.count ?? 1;
        const left = inventory.add(item);
        if (left === before) {
            const now = performance.now();
            if (now - this.fullWarned > 2000) {
                this.fullWarned = now;
                game.message("가방이 가득 찼습니다.");
            }
            return false;
        }
        const got = before - left;
        game.effects.text(e.x, e.y - 20, `${Items.displayName(item)}${got > 1 ? ` ×${got}` : ""}`, Items.nameColor(item), { size: 12, life: 1, rise: 24 });
        game.sound?.play("pickup");
        game.onItemGained?.(item.id, got);
        if (left > 0) {
            item.count = left;
            e.label.text = `${Items.displayName(item)} ×${left}`;
            return false;
        }
        return true;
    }

    /** 클릭해서 주우러 간 아이템: 도착하면 바로 주움 */
    take(e) {
        const index = this.list.indexOf(e);
        if (index < 0 || !this.pickUp(e)) return false;
        e.container.destroy({ children: true });
        this.list.splice(index, 1);
        return true;
    }

    /** 이 지점(월드 좌표)에 있는 바닥 아이템 */
    at(x, y) {
        let found = null;
        for (const e of this.list) {
            if (e.t < TOSS_TIME) continue;
            if (Math.abs(x - e.x) <= 16 && y >= e.y - 30 && y <= e.y + 6) {
                if (!found || e.y > found.y) found = e;
            }
        }
        return found;
    }

    clear() {
        this.list.forEach(e => e.container.destroy({ children: true }));
        this.list = [];
    }
}
