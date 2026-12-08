import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import ResourceManager from "./ResourceManager";
import { findTileset, parseTiledMap } from "./TiledMap";

/**
 * 타일을 10x10 칸 단위 컨테이너로 묶고 cacheAsBitmap 으로 한 장처럼 그린 뒤,
 * 화면 밖 묶음은 그리지 않는 방식은 기존 엔진(game/GameMap.js)의 방식을 그대로 따릅니다.
 */
const CHUNK_SIZE = 10;

/** 그림으로 그리지 않는 점 오브젝트 (NPC 는 Npcs 가 그림) */
const SPECIAL_KINDS = { npc: true };

/** 주인공을 가린 오브젝트의 투명도와, 가림 판정에 쓰는 몸통 높이(발 위치에서 위로 몇 px) */
const OCCLUDER_ALPHA = 0.45;
const OCCLUSION_BODY_OFFSET = 28;

export default class FieldMap {
    constructor(key, data) {
        this.key = key;
        this.data = data;

        /** 바닥 타일 (가장 아래) */
        this.groundLayer = new PIXI.Container();
        /** 오브젝트와 캐릭터 (y 좌표 순으로 정렬해 앞뒤가 맞게 그려짐) */
        this.entityLayer = new PIXI.Container();
        this.entityLayer.sortableChildren = true;

        /** @type {PIXI.Sprite[]} */
        this.objectSprites = [];
        this.blocked = new Uint8Array(data.width * data.height);
    }

    /**
     * manifest.json 의 maps 에 등록된 이름으로 맵을 불러옵니다.
     * @param {string} key
     */
    static async load(key) {
        const manifest = ResourceManager.manifest;
        const src = manifest.maps?.[key];
        if (!src) {
            throw new Error(`manifest.json 의 maps 에 "${key}" 가 없습니다.`);
        }
        const url = ResourceManager.url(src);
        const data = parseTiledMap(await ResourceManager.loadJSON(url), url);
        const map = new FieldMap(key, data);
        await map.buildTiles();
        await map.buildObjects(manifest.objects || {}, { ...manifest.monsters, ...SPECIAL_KINDS });
        map.portals = map.data.objects
            .filter(obj => obj.kind === "portal" && obj.properties.to)
            .map(obj => ({ x: obj.x, y: obj.y, to: obj.properties.to, spawn: obj.properties.spawn || "default", armed: true }));
        return map;
    }

    get title() {
        return this.data.properties.title || this.key;
    }

    /** 몬스터가 없는 안전한 곳 (마을) */
    get safe() {
        return String(this.data.properties.safe) === "true";
    }

    get bgm() {
        return this.data.properties.bgm || null;
    }

    /** 이름 있는 도착 지점. 없으면 기본 시작 위치 */
    spawnAt(name) {
        const spawn = (name && this.data.spawns?.[name]) || null;
        return spawn ? { x: spawn.x, y: spawn.y } : this.spawnPoint;
    }

    get pixelWidth() {
        return this.data.width * this.data.tileWidth;
    }

    get pixelHeight() {
        return this.data.height * this.data.tileHeight;
    }

    /** 맵에 spawn 오브젝트가 없으면 맵 한가운데에서 시작 */
    get spawnPoint() {
        const spawn = this.data.spawn;
        return spawn ? { x: spawn.x, y: spawn.y } : { x: this.pixelWidth / 2, y: this.pixelHeight / 2 };
    }

    async buildTiles() {
        const d = this.data;
        const baseTextures = new Map();
        for (const ts of d.tilesets) {
            const texture = await ResourceManager.loadTexture(ts.image);
            baseTextures.set(ts, texture.baseTexture);
        }

        const textureCache = new Map();
        const getTexture = (ts, gid) => {
            if (textureCache.has(gid)) return textureCache.get(gid);
            const id = gid - ts.firstgid;
            const col = id % ts.columns;
            const row = Math.floor(id / ts.columns);
            const frame = new PIXI.Rectangle(
                ts.margin + col * (ts.tileWidth + ts.spacing),
                ts.margin + row * (ts.tileHeight + ts.spacing),
                ts.tileWidth,
                ts.tileHeight
            );
            const texture = new PIXI.Texture(baseTextures.get(ts), frame);
            textureCache.set(gid, texture);
            return texture;
        };

        const chunks = new Map();
        const warned = new Set();

        for (const layer of d.tileLayers) {
            for (let row = 0; row < d.height; row++) {
                for (let col = 0; col < d.width; col++) {
                    const index = row * d.width + col;
                    const gid = layer.data[index];
                    if (!gid) continue;

                    const ts = findTileset(d, gid);
                    if (!ts) {
                        if (!warned.has(gid)) console.warn(`[FieldMap] 타일 번호 ${gid} 에 해당하는 타일셋이 없습니다.`);
                        warned.add(gid);
                        continue;
                    }
                    if (layer.collision || ts.tileProps[gid - ts.firstgid]?.blocked) {
                        this.blocked[index] = 1;
                    }
                    if (layer.collision || !layer.visible) continue;

                    const chunkX = Math.floor(col / CHUNK_SIZE);
                    const chunkY = Math.floor(row / CHUNK_SIZE);
                    const chunkKey = `${chunkX}-${chunkY}`;
                    let chunk = chunks.get(chunkKey);
                    if (!chunk) {
                        chunk = new PIXI.Container();
                        chunk.position.set(chunkX * CHUNK_SIZE * d.tileWidth, chunkY * CHUNK_SIZE * d.tileHeight);
                        chunks.set(chunkKey, chunk);
                    }

                    // Tiled 와 같이 타일 이미지는 칸의 왼쪽 아래에 맞춤 (키 큰 타일 지원)
                    const sprite = new PIXI.Sprite(getTexture(ts, gid));
                    sprite.position.set(
                        (col - chunkX * CHUNK_SIZE) * d.tileWidth,
                        (row - chunkY * CHUNK_SIZE + 1) * d.tileHeight - ts.tileHeight
                    );
                    sprite.alpha = layer.opacity;
                    chunk.addChild(sprite);
                }
            }
        }

        for (const chunk of chunks.values()) {
            const bounds = chunk.getLocalBounds();
            chunk.viewRect = {
                left: chunk.x + bounds.x,
                top: chunk.y + bounds.y,
                width: bounds.width,
                height: bounds.height,
            };
            chunk.cacheAsBitmap = true;
            this.groundLayer.addChild(chunk);
        }
    }

    /**
     * @param {Record<string, { image?: string, spritesheet?: string, animation?: string, fps?: number, anchor?: [number, number], blocking?: boolean, blockCells?: [number, number][], seeThrough?: boolean }>} defs
     * @param {Record<string, unknown>} [skip] 몬스터 출현 위치, NPC 는 따로 처리하므로 건너뜀
     */
    async buildObjects(defs, skip = {}) {
        const d = this.data;
        const textures = new Map();
        const warned = new Set();

        for (const obj of d.objects) {
            if (skip[obj.kind]) continue;
            const def = defs[obj.kind];
            if (!def) {
                if (!warned.has(obj.kind)) console.warn(`[FieldMap] manifest.json 의 objects 에 "${obj.kind}" 가 없어 건너뜁니다.`);
                warned.add(obj.kind);
                continue;
            }

            let sprite;
            if (def.spritesheet) {
                // 움직이는 오브젝트 (포탈 등)
                let sheet = textures.get(obj.kind);
                if (!sheet) {
                    sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(def.spritesheet));
                    textures.set(obj.kind, sheet);
                }
                const frames = sheet.animations[def.animation || Object.keys(sheet.animations)[0]];
                sprite = new PIXI.AnimatedSprite(frames);
                sprite.animationSpeed = (def.fps ?? 10) / 60;
                sprite.play();
            } else {
                let texture = textures.get(obj.kind);
                if (!texture) {
                    texture = await ResourceManager.loadTexture(ResourceManager.url(def.image));
                    textures.set(obj.kind, texture);
                }
                sprite = new PIXI.Sprite(texture);
            }
            const [ax, ay] = def.anchor || [0.5, 1];
            sprite.anchor.set(ax, ay);
            sprite.position.set(obj.x, obj.y);
            sprite.zIndex = obj.y;
            sprite.viewRect = {
                left: obj.x - ax * sprite.width,
                top: obj.y - ay * sprite.height,
                width: sprite.width,
                height: sprite.height,
            };
            sprite.seeThrough = def.seeThrough !== false;
            this.entityLayer.addChild(sprite);
            this.objectSprites.push(sprite);

            if (def.blocking) {
                const col = Math.floor(obj.x / d.tileWidth);
                const row = Math.floor(obj.y / d.tileHeight);
                (def.blockCells || [[0, 0]]).forEach(([dx, dy]) => this.setBlocked(col + dx, row + dy));
            }
        }
    }

    setBlocked(col, row) {
        const d = this.data;
        if (col < 0 || row < 0 || col >= d.width || row >= d.height) return;
        this.blocked[row * d.width + col] = 1;
    }

    /** 맵 밖은 막힌 칸으로 취급 */
    isBlockedCell(col, row) {
        const d = this.data;
        if (col < 0 || row < 0 || col >= d.width || row >= d.height) return true;
        return this.blocked[row * d.width + col] === 1;
    }

    /** 픽셀 좌표 기준 */
    isBlockedAt(x, y) {
        return this.isBlockedCell(Math.floor(x / this.data.tileWidth), Math.floor(y / this.data.tileHeight));
    }

    /**
     * 화면에 보이는 것만 그리고, 주인공을 가리는 오브젝트(주인공보다 앞에 있는 것)는 반투명하게
     * @param {{ x: number, y: number }} [focus] 주인공 발 위치
     */
    cull(focus) {
        for (const chunk of this.groundLayer.children) {
            chunk.visible = Camera.isRectInView(chunk.viewRect);
        }
        for (const sprite of this.objectSprites) {
            sprite.visible = Camera.isRectInView(sprite.viewRect);
            if (!sprite.visible) continue;

            let alpha = 1;
            if (focus && sprite.seeThrough && sprite.zIndex > focus.y) {
                const r = sprite.viewRect;
                const bodyY = focus.y - OCCLUSION_BODY_OFFSET;
                if (focus.x > r.left && focus.x < r.left + r.width && bodyY > r.top && bodyY < r.top + r.height) {
                    alpha = OCCLUDER_ALPHA;
                }
            }
            sprite.alpha = alpha;
        }
    }

    destroy() {
        this.groundLayer.destroy({ children: true });
        this.entityLayer.destroy({ children: true });
    }
}
