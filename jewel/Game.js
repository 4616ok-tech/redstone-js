import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import { updateDisplayLog } from "../utils/DisplayLogUpdater";
import FieldMap from "./FieldMap";
import Hero from "./Hero";
import ResourceManager from "./ResourceManager";

/** 엔진 원작자 표기 (화면 오른쪽 아래 LostMyCode) */
const ENGINE_REPOSITORY_URL = "https://github.com/LostMyCode/redstone-js";

/**
 * 보석 이야기 진입점.
 * 렌더러/티커/카메라 구성은 기존 엔진(game/MainCanvas.js)과 같은 방식입니다.
 */
class Game {
    ready = false;
    /** @type {FieldMap} */
    map = null;
    /** @type {Hero} */
    hero = null;

    async init() {
        this.canvas = document.getElementById("canvas");
        this.renderer = new PIXI.Renderer({
            view: this.canvas,
            width: window.innerWidth,
            height: window.innerHeight,
            resolution: window.devicePixelRatio || 1,
            autoDensity: true,
            backgroundColor: 0x16191d,
        });
        this.root = new PIXI.Container();
        this.world = new PIXI.Container();
        this.root.addChild(this.world);

        window.addEventListener("resize", this.handleResize);
        document.querySelector(".water-mark")?.addEventListener("click", () => {
            location.href = ENGINE_REPOSITORY_URL;
        });

        try {
            updateDisplayLog("loading-status", "리소스 목록을 불러오는 중…");
            const manifest = await ResourceManager.loadManifest();
            if (manifest.title) document.title = manifest.title;

            updateDisplayLog("loading-status", "맵을 불러오는 중…");
            await this.enterMap(manifest.startMap);

            updateDisplayLog("loading-status", "주인공을 불러오는 중…");
            this.hero = await Hero.load(manifest.hero);
            const spawn = this.map.spawnPoint;
            this.hero.setPosition(spawn.x, spawn.y);
            this.map.entityLayer.addChild(this.hero.sprite);

            updateDisplayLog("loading-status", null);
        } catch (e) {
            console.error(e);
            updateDisplayLog("loading-status", `리소스를 불러오지 못했습니다: ${e.message}`);
            return;
        }

        this.lastTime = performance.now();
        this.lastPositionLog = 0;
        this.ticker = new PIXI.Ticker();
        this.ticker.add(this.tick);
        this.ticker.start();
        this.ready = true;
    }

    /** @param {string} key manifest.json 의 maps 이름 */
    async enterMap(key) {
        const map = await FieldMap.load(key);
        if (this.map) {
            this.world.removeChildren();
            this.map.destroy();
        }
        this.map = map;
        this.world.addChild(map.groundLayer, map.entityLayer);
        Camera.setMapSize(map.pixelWidth, map.pixelHeight);
        updateDisplayLog("map-name", map.title);
    }

    tick = () => {
        const now = performance.now();
        const delta = Math.min(now - this.lastTime, 100);
        this.lastTime = now;

        this.hero.update(delta, this.map);

        Camera.x = this.hero.x;
        Camera.y = this.hero.y;
        this.world.position.set(
            Math.round(window.innerWidth / 2 - Camera.x),
            Math.round(window.innerHeight / 2 - Camera.y)
        );
        this.map.cull(this.hero);
        this.renderer.render(this.root);

        if (now - this.lastPositionLog > 200) {
            this.lastPositionLog = now;
            const col = Math.floor(this.hero.x / this.map.data.tileWidth);
            const row = Math.floor(this.hero.y / this.map.data.tileHeight);
            updateDisplayLog("player-pos", `위치: (${col}, ${row})`);
        }
    }

    handleResize = () => {
        this.renderer.resize(window.innerWidth, window.innerHeight);
    }
}

const game = new Game();
window.JewelStory = game;

export default game;
