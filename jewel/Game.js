import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import { updateDisplayLog } from "../utils/DisplayLogUpdater";
import Combat, { SKILL_KEYS, SKILL_KEY_LABELS } from "./Combat";
import Effects from "./Effects";
import FieldMap from "./FieldMap";
import GroundItems from "./GroundItems";
import Hero from "./Hero";
import ItemActions from "./ItemActions";
import Items from "./Items";
import Monsters from "./Monsters";
import ResourceManager from "./ResourceManager";
import SkillManager from "./skill/SkillManager";

/** 엔진 원작자 표기 (화면 오른쪽 아래 LostMyCode) */
const ENGINE_REPOSITORY_URL = "https://github.com/LostMyCode/redstone-js";

/** 스킬 말고 다른 단축키 (e.code 기준) */
const HOTKEYS = {
    Digit1: (game) => game.itemActions.quickPotion("hp"),
    Digit2: (game) => game.itemActions.quickPotion("mp"),
    Tab: (game) => game.toggleForm(),
    KeyI: (game) => game.toggleWindow("bag"),
    KeyC: (game) => game.toggleWindow("character"),
    KeyK: (game) => game.toggleWindow("skills"),
    Escape: (game) => game.toggleWindow("all", "close"),
};

/** 모습을 바꾼 뒤 다시 바꿀 수 있을 때까지 (초) */
const FORM_COOLDOWN = 1.5;
/** 공명하려면 이만큼 MP 가 있어야 함 */
const RESONANCE_MIN_MP = 10;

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
    /** @type {Monsters} */
    monsters = null;
    effects = new Effects();
    combat = new Combat(this);
    skillManager = new SkillManager(this);
    groundItems = new GroundItems(this);
    itemActions = new ItemActions(this);
    /** 화면 흔들림 (남은 시간, 세기) */
    shakeTime = 0;
    shakePower = 0;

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
        /** 공격 대상 표시 (바닥에 깔리는 고리) */
        this.targetMarker = new PIXI.Graphics();
        this.targetMarker.lineStyle(2, 0xef476f, 0.9);
        this.targetMarker.drawEllipse(0, 0, 22, 9);
        this.targetMarker.visible = false;

        window.addEventListener("resize", this.handleResize);
        this.canvas.addEventListener("mousedown", this.handleCanvasMouseDown);
        this.canvas.addEventListener("mousemove", this.handleCanvasMouseMove);
        window.addEventListener("mouseup", this.handleMouseUp);
        window.addEventListener("keydown", this.handleKeyDown);
        document.querySelector(".water-mark")?.addEventListener("click", () => {
            location.href = ENGINE_REPOSITORY_URL;
        });

        try {
            updateDisplayLog("loading-status", "리소스 목록을 불러오는 중…");
            const manifest = await ResourceManager.loadManifest();
            if (manifest.title) document.title = manifest.title;

            updateDisplayLog("loading-status", "이펙트를 불러오는 중…");
            await this.effects.load(manifest.effects);

            updateDisplayLog("loading-status", "아이템을 불러오는 중…");
            await Items.load(manifest.items);

            updateDisplayLog("loading-status", "몬스터를 불러오는 중…");
            this.monsters = new Monsters(await Monsters.loadTypes(manifest.monsters));

            updateDisplayLog("loading-status", "맵을 불러오는 중…");
            await this.enterMap(manifest.startMap);

            updateDisplayLog("loading-status", "직업을 불러오는 중…");
            await this.loadJobs(manifest);
            // 스킬 정의에 이름(key)을 붙여 둠 (스킬 레벨을 찾을 때 씀)
            for (const [key, skill] of Object.entries(manifest.skills || {})) skill.key = key;
            this.hero = new Hero(this.jobs[this.pickStartJob(manifest)], {
                growth: manifest.growth,
                regen: manifest.regen,
                attributes: manifest.attributes,
                skillPoints: manifest.skillPoints,
            });
            const spawn = this.map.spawnPoint;
            this.hero.setPosition(spawn.x, spawn.y);
            this.map.entityLayer.addChild(this.hero.sprite);
            this.giveStartItems();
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

    /** 처음 시작할 때 받는 물건: 공통(manifest.startItems) + 직업 무기(jobs.*.startItems) */
    giveStartItems() {
        const manifest = ResourceManager.manifest;
        const hero = this.hero;
        const list = [...(manifest.startItems || []), ...(hero.job.def.startItems || [])];
        for (const entry of list) {
            const [id, count = 1] = Array.isArray(entry) ? entry : [entry, 1];
            if (!Items.def(id)) continue;
            const item = Items.create(id, { count, grade: "normal" });
            const def = Items.def(id);
            if (Items.isEquipment(def) && !hero.equipment[def.kind] && !hero.equipProblem(item)) hero.equipment[def.kind] = item;
            else hero.inventory.add(item);
        }
        hero.inventory.addGold(manifest.startGold ?? 0);
        hero.recalcStats();
        hero.hp = hero.maxHp;
        hero.mp = hero.maxMp;
    }

    /** 화면의 창 열기·닫기 (src/components/ui/windows.js 가 받음) */
    toggleWindow(name, action = "toggle") {
        window.dispatchEvent(new CustomEvent("jewel:window", { detail: { name, action } }));
    }

    /**
     * (x, y) 까지 걸어가서 onArrive 실행 (아이템 줍기, NPC 대화 등)
     * @param {number} range 이만큼 가까워지면 도착
     */
    goTo(x, y, range, onArrive) {
        const hero = this.hero;
        if (!hero?.alive) return;
        hero.intent = null;
        if (hero.attacking) hero.cancelAttack();
        hero.goal = { x, y, range, onArrive, stuck: 0 };
    }

    /** @returns {boolean} 걸어가는 중이면 true */
    updateGoal(dt) {
        const hero = this.hero;
        const goal = hero.goal;
        if (!goal) return false;
        if (!hero.alive) {
            hero.goal = null;
            return false;
        }
        const d = Math.hypot(goal.x - hero.x, goal.y - hero.y);
        if (d <= goal.range) {
            hero.goal = null;
            goal.onArrive?.();
            return false;
        }
        const ox = hero.x, oy = hero.y;
        hero.moveToward(goal.x, goal.y, dt, this.map);
        // 막혀서 못 가면 그만둠
        goal.stuck = Math.hypot(hero.x - ox, hero.y - oy) < hero.speed * dt * 0.2 ? goal.stuck + dt : 0;
        if (goal.stuck > 0.4) hero.goal = null;
        return true;
    }

    /** 보석 공명: 기본 모습 ↔ 공명 모습 (Tab) */
    toggleForm() {
        const hero = this.hero;
        if (!hero?.alive) return false;
        const resonance = hero.job.def.resonance;
        if (!resonance || !hero.job.resonanceSheet) {
            this.combat.note("공명할 수 없습니다");
            return false;
        }
        if (hero.formCooldown > 0) return false;
        const toResonance = !hero.resonating;
        if (toResonance && hero.mp < RESONANCE_MIN_MP) {
            this.combat.note("MP 부족", 0x74c0fc);
            return false;
        }
        this.setHeroForm(toResonance ? "resonance" : "base");
        return true;
    }

    setHeroForm(form, message = null) {
        const hero = this.hero;
        if (!hero.setForm(form)) return;
        const resonance = hero.job.def.resonance;
        hero.formCooldown = FORM_COOLDOWN;
        // 모습마다 스킬이 달라서 스킬 사용 대기는 기본 공격으로 바꿈
        if (hero.intent?.kind === "skill") hero.intent = { kind: "basic" };
        const color = form === "resonance" ? resonance.color : "#ffffff";
        this.effects.anim("resonance", 0, 0, { follow: hero, tint: color });
        const name = form === "resonance" ? `${resonance.name}의 모습` : hero.job.def.name || hero.job.key;
        this.effects.text(hero.x, hero.y - 70, name, color, { size: 15, life: 1.1, rise: 26 });
        if (message) this.message(message);
        this.sound?.play("transform");
        this.showJob();
    }

    showJob() {
        const hero = this.hero;
        const job = hero.job;
        const form = hero.resonating ? ` (${job.def.resonance.name})` : "";
        updateDisplayLog("job", `직업: ${job.def.name || job.key}${form}`);
    }

    /** 화면 가운데 안내 문구 (src/components/Hud.jsx 가 표시) */
    message(text) {
        window.dispatchEvent(new CustomEvent("jewel:message", { detail: text }));
    }

    /** 화면 흔들기 (원작 코드의 shakeIntensity) */
    shake(power) {
        this.shakePower = Math.max(this.shakePower, power);
        this.shakeTime = 0.25;
    }

    onHeroDied() {
        this.combat.cancel();
        if (this.hero.resonating) this.setHeroForm("base");
        this.monsters.calmAll();
        const delay = ResourceManager.manifest.respawnDelay ?? 2.5;
        this.message("쓰러졌습니다. 잠시 후 출발 지점에서 다시 일어납니다.");
        this.effects.after(delay, () => {
            const spawn = this.map.spawnPoint;
            this.hero.revive(spawn.x, spawn.y);
            this.message("다시 일어났습니다.");
        });
    }

    /** 화면 HUD 에 표시할 상태 */
    getHud() {
        const hero = this.hero;
        if (!this.ready || !hero) return null;
        const target = hero.target?.alive ? hero.target : null;
        return {
            level: hero.level,
            exp: hero.exp,
            expToNext: hero.expToNext,
            hp: Math.ceil(hero.hp),
            maxHp: hero.maxHp,
            mp: Math.floor(hero.mp),
            maxMp: hero.maxMp,
            alive: hero.alive,
            gold: hero.inventory.gold,
            attributePoints: hero.attributePointsFree,
            skillPoints: hero.skillPointsFree,
            form: hero.job.def.resonance && {
                active: hero.resonating,
                name: hero.job.def.resonance.name,
                color: hero.job.def.resonance.color,
                cooldown: hero.formCooldown ?? 0,
            },
            potions: {
                hp: this.itemActions.potionCount("hp"),
                mp: this.itemActions.potionCount("mp"),
            },
            slots: SKILL_KEY_LABELS.map((label, index) => {
                const entry = this.combat.skillAt(index);
                if (!entry) return { label, index };
                const { key, skill } = entry;
                return {
                    label,
                    index,
                    key,
                    name: skill.name || key,
                    color: skill.color,
                    mp: hero.skillMp(key, skill),
                    level: hero.skillLevel(key),
                    cooldown: skill.cooldown || 0,
                    remaining: hero.cooldowns[key] || 0,
                    enoughMp: hero.mp >= hero.skillMp(key, skill),
                };
            }),
            target: target && { name: target.name, hp: Math.max(0, Math.ceil(target.hp)), maxHp: target.maxHp },
        };
    }

    /** 화면 좌표 → 맵(월드) 좌표 */
    screenToWorld(clientX, clientY) {
        return { x: clientX - this.world.x, y: clientY - this.world.y };
    }

    handleCanvasMouseDown = (e) => {
        if (!this.ready || e.button !== 0) return;
        const { x, y } = this.screenToWorld(e.clientX, e.clientY);
        const hero = this.hero;
        const ground = this.groundItems.at(x, y);
        if (ground) {
            this.goTo(ground.x, ground.y, 10, () => this.groundItems.take(ground));
            hero.suppressMouseMove = true;
            return;
        }
        const monster = this.monsters.at(x, y);
        if (monster) {
            hero.goal = null;
            this.combat.attackTarget(monster);
            hero.suppressMouseMove = true;
        } else {
            hero.goal = null;
            this.combat.cancel();
            hero.suppressMouseMove = false;
        }
    }

    handleCanvasMouseMove = (e) => {
        if (!this.ready) return;
        const { x, y } = this.screenToWorld(e.clientX, e.clientY);
        this.canvas.style.cursor = this.groundItems.at(x, y) || this.monsters.at(x, y) ? "pointer" : "";
    }

    handleMouseUp = () => {
        if (this.hero) this.hero.suppressMouseMove = false;
    }

    /** 단축키: Q W E R A S D F 스킬, 1·2 물약, I 가방, Esc 창 닫기 */
    handleKeyDown = (e) => {
        if (!this.ready || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
        const el = e.target;
        if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
        const index = SKILL_KEYS.indexOf(e.code);
        if (index >= 0) {
            e.preventDefault();
            this.combat.useSkillSlot(index);
            return;
        }
        const action = HOTKEYS[e.code];
        if (!action) return;
        e.preventDefault();
        action(this);
    }

    /** @param {string} key manifest.json 의 maps 이름 */
    async enterMap(key) {
        const map = await FieldMap.load(key);
        if (this.map) {
            this.world.removeChildren();
            this.map.destroy();
        }
        this.map = map;
        this.skillManager.clear();
        this.effects.clear();
        this.world.addChild(map.groundLayer, this.targetMarker, map.entityLayer, this.effects.layer);
        this.groundItems.setLayer(map.entityLayer);
        this.monsters?.spawnFromMap(map);
        Camera.setMapSize(map.pixelWidth, map.pixelHeight);
        updateDisplayLog("map-name", map.title);
    }

    tick = () => {
        const now = performance.now();
        const delta = Math.min(now - this.lastTime, 100);
        const dt = delta / 1000;
        this.lastTime = now;

        const hero = this.hero;
        const moved = hero.update(delta, this.map);
        if (moved) {
            hero.intent = null; // 직접 움직이면 자동 공격을 멈춤 (대상 선택은 유지)
            hero.goal = null;
        }
        const approaching = !moved && (hero.goal ? this.updateGoal(dt) : this.combat.update(dt));
        if (!moved && !approaching) hero.idle();
        hero.tickStatus(dt);
        if (hero.resonating && hero.mp <= 0) this.setHeroForm("base", "MP 가 바닥나서 원래 모습으로 돌아왔습니다.");
        this.skillManager.update(dt);

        this.monsters.update(dt, {
            map: this.map,
            hero,
            onAttack: (monster) => this.combat.monsterAttacksHero(monster),
        });
        this.groundItems.update(dt, hero);
        this.effects.update(dt);
        this.updateTargetMarker(now);

        Camera.x = this.hero.x;
        Camera.y = this.hero.y;
        let sx = 0, sy = 0;
        if (this.shakeTime > 0) {
            this.shakeTime -= dt;
            sx = (Math.random() - 0.5) * 2 * this.shakePower;
            sy = (Math.random() - 0.5) * 2 * this.shakePower;
            if (this.shakeTime <= 0) this.shakePower = 0;
        }
        this.world.position.set(
            Math.round(window.innerWidth / 2 - Camera.x + sx),
            Math.round(window.innerHeight / 2 - Camera.y + sy)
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

    updateTargetMarker(now) {
        const target = this.hero.target;
        const marker = this.targetMarker;
        marker.visible = !!target?.alive;
        if (!marker.visible) return;
        marker.position.set(Math.round(target.x), Math.round(target.y));
        const pulse = 1 + Math.sin(now / 150) * 0.08;
        marker.scale.set(pulse * target.width / 44, pulse);
    }

    handleResize = () => {
        this.renderer.resize(window.innerWidth, window.innerHeight);
    }
}

const game = new Game();
window.JewelStory = game;

export default game;
