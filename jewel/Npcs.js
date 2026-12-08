import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import { directionFromVector } from "./Hero";
import ResourceManager from "./ResourceManager";

const FONT = "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
/** 주인공이 이만큼 가까이 오면 주인공 쪽을 봄 */
const LOOK_RANGE = 140;
/** 이만큼 가까이 가면 말을 걸 수 있음 */
export const TALK_RANGE = 54;

/**
 * @typedef {{
 *   name: string, spritesheet: string, anchor?: [number, number], facing?: string,
 *   greeting?: string[], shop?: string[], storage?: boolean, quests?: string[],
 * }} NpcDef manifest.json 의 npcs 항목
 */

/** 마을 사람 하나: 서 있는 그림, 이름표, 퀘스트 표시(! 받을 수 있음, ? 완료) */
export class Npc {
    /**
     * @param {string} key
     * @param {NpcDef} def
     * @param {PIXI.Spritesheet} sheet
     */
    constructor(key, def, sheet, x, y) {
        this.key = key;
        this.def = def;
        this.sheet = sheet;
        this.name = def.name || key;
        this.x = x;
        this.y = y;
        this.homeDirection = def.facing || "down";
        this.direction = this.homeDirection;

        this.container = new PIXI.Container();
        this.sprite = new PIXI.Sprite(this.frame(this.direction));
        const [ax, ay] = def.anchor || [0.5, 0.9];
        this.sprite.anchor.set(ax, ay);
        this.height = this.sprite.texture.height * ay;

        this.label = new PIXI.Text(this.name, {
            fontFamily: FONT, fontSize: 12, fontWeight: "bold", fill: 0xffe066, stroke: 0x000000, strokeThickness: 3,
        });
        this.label.anchor.set(0.5, 1);
        this.label.y = -this.height - 4;

        this.marker = new PIXI.Text("", {
            fontFamily: FONT, fontSize: 22, fontWeight: "bold", fill: 0xffd43b, stroke: 0x000000, strokeThickness: 4,
        });
        this.marker.anchor.set(0.5, 1);
        this.marker.y = this.label.y - 14;

        this.container.addChild(this.sprite, this.label, this.marker);
        this.container.position.set(Math.round(x), Math.round(y));
        this.container.zIndex = y;
        this.t = Math.random() * 10;
    }

    frame(direction) {
        return this.sheet.animations[`stand_${direction}`]?.[0] || Object.values(this.sheet.textures)[0];
    }

    setDirection(direction) {
        if (direction === this.direction) return;
        this.direction = direction;
        this.sprite.texture = this.frame(direction);
    }

    /** 클릭 판정 */
    contains(px, py, padding = 6) {
        const w = this.sprite.width;
        return px >= this.x - w / 2 - padding && px <= this.x + w / 2 + padding && py >= this.y - this.height - padding && py <= this.y + padding;
    }

    get viewRect() {
        return { left: this.x - 60, top: this.y - this.height - 50, width: 120, height: this.height + 60 };
    }

    /** @param {"!" | "?" | null} marker */
    update(dt, hero, marker) {
        this.t += dt;
        const d = hero ? Math.hypot(hero.x - this.x, hero.y - this.y) : Infinity;
        if (d < LOOK_RANGE) this.setDirection(directionFromVector(hero.x - this.x, hero.y - this.y));
        else this.setDirection(this.homeDirection);
        this.marker.text = marker || "";
        this.marker.style.fill = marker === "?" ? 0x8ce99a : 0xffd43b;
        this.marker.y = this.label.y - 14 - Math.abs(Math.sin(this.t * 3)) * 4;
    }
}

/** 지금 맵의 NPC 들 */
export default class Npcs {
    /**
     * @param {Record<string, NpcDef>} defs
     * @returns {Promise<Record<string, { def: NpcDef, sheet: PIXI.Spritesheet }>>}
     */
    static async loadTypes(defs = {}) {
        const entries = await Promise.all(Object.entries(defs).map(async ([key, def]) => {
            if (!def?.spritesheet) throw new Error(`manifest.json 의 npcs.${key} 에 spritesheet 가 없습니다.`);
            const sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(def.spritesheet));
            return [key, { def, sheet }];
        }));
        return Object.fromEntries(entries);
    }

    constructor(types) {
        this.types = types;
        /** @type {Npc[]} */
        this.list = [];
    }

    /** 맵의 npc 점 오브젝트 (이름 = manifest.json 의 npcs 이름) */
    spawnFromMap(map) {
        this.clear();
        for (const obj of map.data.objects) {
            if (obj.kind !== "npc") continue;
            const type = this.types[obj.name];
            if (!type) {
                console.warn(`[Npcs] manifest.json 의 npcs 에 "${obj.name}" 가 없습니다.`);
                continue;
            }
            const npc = new Npc(obj.name, type.def, type.sheet, obj.x, obj.y);
            map.entityLayer.addChild(npc.container);
            this.list.push(npc);
            // NPC 자리는 지나갈 수 없음
            map.setBlocked(Math.floor(obj.x / map.data.tileWidth), Math.floor(obj.y / map.data.tileHeight));
        }
    }

    /** @param {(npc: Npc) => ("!" | "?" | null)} markerOf */
    update(dt, hero, markerOf) {
        for (const npc of this.list) {
            npc.update(dt, hero, markerOf(npc));
            npc.container.visible = Camera.isRectInView(npc.viewRect);
        }
    }

    at(x, y) {
        return this.list.find(npc => npc.contains(x, y)) || null;
    }

    find(key) {
        return this.list.find(npc => npc.key === key) || null;
    }

    clear() {
        this.list.forEach(npc => npc.container.destroy({ children: true }));
        this.list = [];
    }
}
