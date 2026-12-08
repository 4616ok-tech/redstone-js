import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import { updateDisplayLog } from "../utils/DisplayLogUpdater";
import FieldMap from "./FieldMap";
import Hero from "./Hero";
import ResourceManager from "./ResourceManager";

/** 엔진 원작자 표기 (화면 오른쪽 아래 LostMyCode) */
const ENGINE_REPOSITORY_URL = "https://github.com/LostMyCode/redstone-js";

/** 마지막으로 고른 직업을 저장하는 브라우저 저장소 키 */
const JOB_STORAGE_KEY = "jewel_job";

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
    /** @type {Record<string, import("./Hero").Job>} */
    jobs = {};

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

            updateDisplayLog("loading-status", "직업을 불러오는 중…");
            await this.loadJobs(manifest);
            this.hero = new Hero(this.jobs[this.pickStartJob(manifest)]);
            const spawn = this.map.spawnPoint;
            this.hero.setPosition(spawn.x, spawn.y);
            this.map.entityLayer.addChild(this.hero.sprite);
            this.showJob();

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
        window.dispatchEvent(new CustomEvent("jewel:ready"));
    }

    /** manifest.json 의 jobs 를 모두 미리 불러옴 (직업을 바꿀 때 바로 바뀌도록) */
    async loadJobs(manifest) {
        const defs = manifest.jobs;
        if (!defs || !Object.keys(defs).length) {
            throw new Error("manifest.json 에 jobs 가 없습니다.");
        }
        const jobs = await Promise.all(Object.entries(defs).map(([key, def]) => Hero.loadJob(key, def)));
        jobs.forEach(job => { this.jobs[job.key] = job; });
    }

    /** 저장된 직업 → manifest 의 defaultJob → 목록의 첫 번째 */
    pickStartJob(manifest) {
        let saved = null;
        try {
            saved = localStorage.getItem(JOB_STORAGE_KEY);
        } catch (e) { }
        if (saved && this.jobs[saved]) return saved;
        if (manifest.defaultJob && this.jobs[manifest.defaultJob]) return manifest.defaultJob;
        return Object.keys(this.jobs)[0];
    }

    /**
     * 직업 바꾸기
     * @param {string} key manifest.json 의 jobs 이름
     */
    changeJob(key) {
        const job = this.jobs[key];
        if (!job || !this.hero || key === this.hero.jobKey) return;
        this.hero.setJob(job);
        try {
            localStorage.setItem(JOB_STORAGE_KEY, key);
        } catch (e) { }
        this.showJob();
        window.dispatchEvent(new CustomEvent("jewel:jobChange", { detail: key }));
    }

    /** 직업 목록 (화면의 직업 변경 패널용) */
    getJobs() {
        return Object.values(this.jobs).map(job => ({
            key: job.key,
            name: job.def.name || job.key,
            preview: job.sheet.animations.stand_down[0],
        }));
    }

    showJob() {
        const job = this.hero.job;
        updateDisplayLog("job", `직업: ${job.def.name || job.key}`);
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
