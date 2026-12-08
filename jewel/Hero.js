import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import Listener from "../game/Listener";
import ResourceManager from "./ResourceManager";

/** 기존 엔진(game/Player.js)과 같은 8방향 이름 */
export const DIRECTIONS = ["right", "down-right", "down", "down-left", "left", "up-left", "up", "up-right"];

/** 이동 벡터 → 8방향 이름 (화면 좌표: 아래가 +y) */
export const directionFromVector = (dx, dy) => {
    const sector = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return DIRECTIONS[(sector + 8) % 8];
};

/** 이동 키. Q W E R A S D F 는 스킬 단축키로 쓰므로 이동에는 방향키만 사용 */
const KEYS = {
    up: ["ArrowUp"],
    down: ["ArrowDown"],
    left: ["ArrowLeft"],
    right: ["ArrowRight"],
};

/**
 * 주인공. 스프라이트시트의 애니메이션 이름은 `<동작>_<방향>` 규칙을 따릅니다.
 * 동작: stand(서 있기), run(달리기) / 방향: DIRECTIONS
 */
export default class Hero {
    /**
     * @param {{ spritesheet: string, anchor?: [number, number], speed?: number, animationSpeed?: number }} def manifest.json 의 hero
     */
    static async load(def) {
        if (!def?.spritesheet) {
            throw new Error("manifest.json 에 hero.spritesheet 가 없습니다.");
        }
        const sheet = await ResourceManager.loadSpritesheet(ResourceManager.url(def.spritesheet));
        return new Hero(def, sheet);
    }

    /**
     * @param {any} def
     * @param {PIXI.Spritesheet} sheet
     */
    constructor(def, sheet) {
        this.sheet = sheet;
        this.speed = def.speed ?? 240; // 초당 픽셀
        this.action = "stand";
        this.direction = "down";
        this.x = 0;
        this.y = 0;

        this.sprite = new PIXI.AnimatedSprite(this.getFrames(this.action, this.direction));
        const [ax, ay] = def.anchor || [0.5, 1];
        this.sprite.anchor.set(ax, ay);
        this.sprite.animationSpeed = def.animationSpeed ?? 0.15;
        this.sprite.play();
    }

    getFrames(action, direction) {
        const name = `${action}_${direction}`;
        const frames = this.sheet.animations[name];
        if (!frames?.length) {
            throw new Error(`주인공 스프라이트시트에 "${name}" 애니메이션이 없습니다.`);
        }
        return frames;
    }

    setPosition(x, y) {
        this.x = x;
        this.y = y;
        this.syncSprite();
    }

    setState(action, direction) {
        if (action === this.action && direction === this.direction) return;
        this.action = action;
        this.direction = direction;
        this.sprite.textures = this.getFrames(action, direction);
        this.sprite.play();
    }

    /** 키보드(방향키)가 우선, 없으면 마우스를 누르고 있는 방향 */
    readInput() {
        const has = (dir) => KEYS[dir].some(key => Listener.pressingKeys.has(key));
        const kx = (has("right") ? 1 : 0) - (has("left") ? 1 : 0);
        const ky = (has("down") ? 1 : 0) - (has("up") ? 1 : 0);
        if (kx || ky) {
            const len = Math.hypot(kx, ky);
            return { dx: kx / len, dy: ky / len };
        }

        if (Listener.isMouseDown && Listener.target?.id === "canvas") {
            const targetX = Listener.mouseX - innerWidth / 2 + Camera.x;
            const targetY = Listener.mouseY - innerHeight / 2 + Camera.y;
            const dx = targetX - this.x;
            const dy = targetY - this.y;
            const len = Math.hypot(dx, dy);
            if (len > 6) return { dx: dx / len, dy: dy / len };
        }
        return null;
    }

    /**
     * @param {number} deltaMs
     * @param {import("./FieldMap").default} map
     */
    update(deltaMs, map) {
        const move = this.readInput();
        if (!move) {
            this.setState("stand", this.direction);
            return;
        }

        const step = this.speed * deltaMs / 1000;
        const nextX = this.x + move.dx * step;
        const nextY = this.y + move.dy * step;

        // 기존 엔진처럼 x, y 축을 따로 검사해서 벽을 따라 미끄러지듯 이동
        if (!map.isBlockedAt(nextX, this.y)) this.x = nextX;
        if (!map.isBlockedAt(this.x, nextY)) this.y = nextY;

        this.setState("run", directionFromVector(move.dx, move.dy));
        this.syncSprite();
    }

    syncSprite() {
        this.sprite.position.set(Math.round(this.x), Math.round(this.y));
        this.sprite.zIndex = this.y;
    }
}
