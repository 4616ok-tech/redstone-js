import * as PIXI from "pixi.js";

import Camera from "../game/Camera";
import { updateDisplayLog } from "../utils/DisplayLogUpdater";
import Combat, { SKILL_KEYS, SKILL_KEY_LABELS } from "./Combat";
import Effects from "./Effects";
import FieldMap from "./FieldMap";
import GroundItems from "./GroundItems";
import Hero from "./Hero";
import ItemActions from "./ItemActions";
import Items, { slotsForKind } from "./Items";
import Monster from "./Monster";
import Monsters from "./Monsters";
import Npcs, { TALK_RANGE } from "./Npcs";
import Quests from "./Quests";
import SaveData from "./SaveData";
import Sound from "./Sound";
import ResourceManager from "./ResourceManager";
import SkillManager from "./skill/SkillManager";

/** 엔진 원작자 표기 (화면 오른쪽 아래 LostMyCode) */
const ENGINE_REPOSITORY_URL = "https://github.com/LostMyCode/redstone-js";

/** 스킬 말고 다른 단축키 (e.code 기준) */
const HOTKEYS = {
    Tab: (game) => game.toggleForm(),
    KeyX: (game) => game.hero?.alive && game.itemActions.swapWeapon(),
    KeyI: (game) => game.toggleWindow("bag"),
    KeyC: (game) => game.toggleWindow("character"),
    KeyK: (game) => game.toggleWindow("skills"),
    KeyO: (game) => game.toggleWindow("settings"),
    KeyM: (game) => game.message(game.sound.toggleMute() ? "소리 끔 (M)" : "소리 켬 (M)"),
    Escape: (game) => game.toggleWindow("all", "close"),
};

/** 포탈 가운데에서 이만큼 안으로 들어가면 이동, 이만큼 밖으로 나가야 다시 작동 (세로는 2배로 계산) */
const PORTAL_RANGE = 26;
const PORTAL_ARM_RANGE = 80;
/** 우두머리가 이만큼 가까이 있으면 화면 위에 큰 체력 막대 */
const BOSS_BAR_RANGE = 480;
/** 대화 중인 NPC 에게서 이만큼 멀어지면 대화·상점·창고 창을 닫음 */
const TALK_CLOSE_RANGE = 160;

/** 모습을 바꾼 뒤 다시 바꿀 수 있을 때까지 (초) */
const FORM_COOLDOWN = 1.5;
/** 공명하려면 이만큼 CP 가 있어야 함 (manifest.json 의 cp.resonanceMin 이 없을 때) */
const RESONANCE_MIN_CP = 30;

/** 이름 + 목적격 조사 (받침이 있으면 "을", 없으면 "를") */
const objectName = (name) => {
    const code = name.charCodeAt(name.length - 1) - 0xac00;
    if (code < 0 || code > 11171) return `${name}을(를)`;
    return `${name}${code % 28 ? "을" : "를"}`;
};

/** 자동 저장 간격 (초) */
const AUTOSAVE_INTERVAL = 5;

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
    sound = new Sound();
    combat = new Combat(this);
    skillManager = new SkillManager(this);
    groundItems = new GroundItems(this);
    quests = new Quests(this);
    /** @type {Npcs} */
    npcs = null;
    /** 맵을 옮기는 중 (화면이 어두워졌다 밝아짐) */
    traveling = false;
    itemActions = new ItemActions(this);
    /** 화면 흔들림 (남은 시간, 세기) */
    shakeTime = 0;
    shakePower = 0;
    /** 히트스톱: 남은 멈춤 시간, 다음 멈춤까지 쉬는 시간, 멈춘 횟수·프레임 수 (테스트용), 멈추지 않고 흐른 게임 시간 */
    hitStopTime = 0;
    hitStopGap = 0;
    hitStopCount = 0;
    frozenFrames = 0;
    gameTime = 0;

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
        /** 맵을 옮길 때 화면을 가리는 검은 막 */
        this.fade = new PIXI.Graphics();
        this.fadeAlpha = 0;
        this.fadeAnim = null;
        this.root.addChild(this.fade);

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
            this.sound.init(manifest);

            updateDisplayLog("loading-status", "이펙트를 불러오는 중…");
            await this.effects.load(manifest.effects);
            // 몬스터 머리 위 상태 이상 아이콘 (effects 시트의 status_<종류>)
            Monster.statusTextures = Object.fromEntries(Object.keys(manifest.combat?.status || {})
                .map(type => [type, this.effects.sheet?.textures[`status_${type}`]]));

            updateDisplayLog("loading-status", "아이템을 불러오는 중…");
            await Items.load(manifest.items);

            updateDisplayLog("loading-status", "몬스터를 불러오는 중…");
            this.monsters = new Monsters(await Monsters.loadTypes(manifest.monsters));

            updateDisplayLog("loading-status", "마을 사람들을 불러오는 중…");
            this.npcs = new Npcs(await Npcs.loadTypes(manifest.npcs));

            const save = SaveData.read();
            const legacy = save ? null : SaveData.readLegacy();
            const startMap = save?.map && manifest.maps?.[save.map] ? save.map : manifest.startMap;

            updateDisplayLog("loading-status", "맵을 불러오는 중…");
            await this.enterMap(startMap);

            updateDisplayLog("loading-status", "직업을 불러오는 중…");
            await this.loadJobs(manifest);
            // 스킬 정의에 이름(key)을 붙여 둠 (스킬 레벨을 찾을 때 씀)
            for (const [key, skill] of Object.entries(manifest.skills || {})) skill.key = key;
            this.hero = new Hero(this.jobs[this.pickStartJob(manifest, save?.job || legacy?.job)], {
                growth: manifest.growth,
                regen: manifest.regen,
                attributes: manifest.attributes,
                skillPoints: manifest.skillPoints,
            });
            if (save) {
                SaveData.apply(this, save);
                // 예전 버전에서 직업을 바꿔 남은 맞지 않는 무기도 여기서 정리
                this.itemActions.fitWeaponsToJob();
            } else {
                // 새로 시작 (예전 버전의 레벨은 옮겨 옴)
                if (legacy) {
                    this.hero.level = legacy.level;
                    this.hero.exp = Math.min(legacy.exp, this.hero.expToNext - 1);
                }
                this.giveStartItems();
                this.hero.jobsTried.add(this.hero.jobKey);
            }
            const spawn = save && save.map === this.map.key && Number.isFinite(save.x) && Number.isFinite(save.y) && !this.map.isBlockedAt(save.x, save.y)
                ? { x: save.x, y: save.y }
                : this.map.spawnPoint;
            this.hero.setPosition(spawn.x, spawn.y);
            this.map.entityLayer.addChild(this.hero.sprite);
            this.armPortals();
            this.showJob();
            this.loadedFromSave = !!save;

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
        this.saveTimer = 0;
        if (SaveData.write(this)) SaveData.clearLegacy();
        const saveNow = () => SaveData.write(this);
        window.addEventListener("pagehide", saveNow);
        document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && saveNow());
        window.dispatchEvent(new CustomEvent("jewel:ready"));
        if (this.loadedFromSave) this.message(`이어서 시작합니다 — Lv.${this.hero.level} ${this.hero.job.def.name || this.hero.jobKey}`);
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
    pickStartJob(manifest, saved = null) {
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
        const hero = this.hero;
        if (!job || !hero || key === hero.jobKey) return;
        // 처음 고른 직업은 시작 무기를 받음 (가방이 가득 차서 못 받으면 다음에 다시)
        const first = !hero.jobsTried.has(key);
        hero.setJob(job);
        const result = this.itemActions.fitWeaponsToJob({ grant: first });
        if (!result.grantFailed) hero.jobsTried.add(key);
        this.showJob();
        this.save();
        this.noticeWeapons(job, result);
        window.dispatchEvent(new CustomEvent("jewel:jobChange", { detail: key }));
    }

    /**
     * 직업을 바꾸며 무기가 바뀌었으면 한 줄 안내 (예: "종술사 — 낡은 단검 → 가방, 놋쇠 손종 받음·장착")
     * 가방이 가득 차서 못 한 일도 같은 줄에 (예: "궁수 — 가방이 가득 차서 낡은 단검을 빼지 못했고 시작 무기도 받지 못했습니다 (맨손)")
     */
    noticeWeapons(job, { stored, kept = [], granted, equipped, grantFailed }) {
        if (stored.length || granted.length || equipped.length) this.sound?.play("equip");
        const parts = [];
        if (stored.length) parts.push(`${stored.join(", ")} → 가방`);
        const left = [...equipped];
        for (const name of granted) {
            const i = left.indexOf(name);
            if (i >= 0) left.splice(i, 1);
            parts.push(`${name} 받음${i >= 0 ? "·장착" : ""}`);
        }
        if (left.length) parts.push(`${left.join(", ")} 장착`);
        const failed = [];
        if (kept.length) failed.push(`${objectName(kept.join(", "))} 빼지 못했`);
        if (grantFailed) failed.push(`시작 무기${kept.length ? "도" : "를"} 받지 못했`);
        if (failed.length) {
            const weapon = this.hero.equipment[this.hero.activeWeaponSlot];
            const bare = !weapon || this.hero.equipProblem(weapon);
            parts.push(`가방이 가득 차서 ${failed.join("고 ")}습니다${bare ? " (맨손)" : ""}`);
        }
        if (parts.length) this.message(`${job.def.name || job.key} — ${parts.join(", ")}`);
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
            const slot = Items.isEquipment(def) && !hero.equipProblem(item) ? slotsForKind(def.kind).find(s => !hero.equipment[s]) : null;
            if (slot) hero.equipment[slot] = item;
            else hero.inventory.add(item);
        }
        hero.resetQuickbars((manifest.startQuickbar || []).filter(id => Items.def(id)));
        hero.inventory.addGold(manifest.startGold ?? 0);
        hero.recalcStats();
        hero.hp = hero.maxHp;
        hero.cp = 0;
    }

    /** 화면의 창 열기·닫기 (src/components/ui/windows.js 가 받음) */
    toggleWindow(name, action = "toggle", data = undefined) {
        window.dispatchEvent(new CustomEvent("jewel:window", { detail: { name, action, data } }));
    }

    /** 지금 저장 */
    save() {
        return SaveData.write(this);
    }

    /** 경험치 받기 (글자, 레벨 업 연출) */
    giveExp(amount, x, y) {
        const hero = this.hero;
        this.effects.text(x, y, `+${amount} EXP`, 0xb197fc, { size: 12, life: 1.1 });
        const levels = hero.gainExp(amount);
        if (levels) {
            this.effects.anim("levelup", 0, 0, { follow: hero });
            this.effects.text(hero.x, hero.y - 72, "LEVEL UP!", 0xffd166, { size: 20, life: 1.4, rise: 40 });
            this.message(`레벨 업! Lv.${hero.level} — 능력치 포인트(C)와 스킬 포인트(K)를 받았습니다.`);
            this.sound?.play("levelup");
        }
        return levels;
    }

    npcName(key) {
        return ResourceManager.manifest?.npcs?.[key]?.name || key;
    }

    /** NPC 에게 말 걸기 (가까이 가면 대화 창) */
    talkTo(npc) {
        this.hero.intent = null;
        this.talkingNpc = npc;
        this.toggleWindow("npc", "open", { key: npc.key });
        this.sound?.play("click");
    }

    /** 도착 지점 가까이에 있는 포탈은 한 번 멀어진 뒤에 작동 */
    armPortals() {
        const hero = this.hero;
        for (const p of this.map.portals || []) p.armed = !hero || Math.hypot(hero.x - p.x, (hero.y - p.y) * 2) > PORTAL_ARM_RANGE;
    }

    /** 포탈을 밟았는지 */
    checkPortals() {
        const hero = this.hero;
        if (!hero.alive) return;
        for (const p of this.map.portals || []) {
            const d = Math.hypot(hero.x - p.x, (hero.y - p.y) * 2);
            if (!p.armed) {
                if (d > PORTAL_ARM_RANGE) p.armed = true;
                continue;
            }
            if (d < PORTAL_RANGE) {
                this.travel(p.to, p.spawn);
                return;
            }
        }
    }

    /** 다른 맵으로 (화면이 어두워졌다 밝아짐) */
    async travel(mapKey, spawnName = "default") {
        if (this.traveling) return false;
        this.traveling = true;
        const hero = this.hero;
        hero.intent = null;
        hero.goal = null;
        this.combat.cancel();
        if (hero.attacking) hero.cancelAttack();
        this.talkingNpc = null;
        ["npc", "shop", "storage"].forEach(name => this.toggleWindow(name, "close"));
        this.sound?.play("portal");
        await this.fadeTo(1, 0.25);
        try {
            await this.enterMap(mapKey, spawnName);
            this.message(this.map.title);
        } catch (e) {
            console.error(e);
            this.message(`맵을 불러오지 못했습니다: ${e.message}`);
        }
        await this.fadeTo(0, 0.35);
        this.traveling = false;
        this.save();
        window.dispatchEvent(new CustomEvent("jewel:mapChange", { detail: mapKey }));
        return true;
    }

    /** 귀환 주문서: 마을로 */
    returnToTown() {
        const town = ResourceManager.manifest.townMap || "town";
        if (this.map.key === town) {
            this.message("이미 마을에 있습니다.");
            return false;
        }
        this.travel(town, "default");
        return true;
    }

    fadeTo(target, time) {
        return new Promise(resolve => {
            this.fadeAnim = { from: this.fadeAlpha, to: target, t: 0, time, resolve };
        });
    }

    updateFade(dt) {
        const anim = this.fadeAnim;
        if (anim) {
            anim.t += dt;
            const k = Math.min(1, anim.t / anim.time);
            this.fadeAlpha = anim.from + (anim.to - anim.from) * k;
            if (k >= 1) {
                this.fadeAnim = null;
                anim.resolve();
            }
        }
        this.fade.clear();
        if (this.fadeAlpha > 0) {
            this.fade.beginFill(0x000000, this.fadeAlpha);
            this.fade.drawRect(0, 0, window.innerWidth, window.innerHeight);
            this.fade.endFill();
        }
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
        const minCp = ResourceManager.manifest.cp?.resonanceMin ?? RESONANCE_MIN_CP;
        if (toResonance && hero.cp < minCp) {
            this.combat.note(`CP ${minCp} 이상 필요`, 0xffa94d);
            return false;
        }
        this.setHeroForm(toResonance ? "resonance" : "base");
        return true;
    }

    setHeroForm(form, message = null) {
        const hero = this.hero;
        if (!hero.setForm(form)) return;
        // 공명하면 무기 2 (끼워 두었고 지금 직업이 쓸 수 있으면), 돌아오면 무기 1
        const w2 = hero.equipment.weapon2;
        hero.setWeaponSet(form === "resonance" && w2 && !hero.equipProblem(w2) ? 2 : 1);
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

    /**
     * 히트스톱: 게임 시간을 잠깐 멈춤 (치명타·균열타). 멈춘 동안과 끝난 뒤 hitStop.gap 초 동안은 새로 멈추지 않음
     * @returns {boolean} 멈췄으면 true
     */
    hitStop(seconds) {
        if (!(seconds > 0) || this.hitStopTime > 0 || this.hitStopGap > 0) return false;
        this.hitStopTime = seconds;
        this.hitStopCount++;
        return true;
    }

    /** @returns {boolean} 이번 프레임을 멈추면 true */
    updateHitStop(dt) {
        if (this.hitStopTime > 0) {
            this.frozenFrames++;
            this.hitStopTime -= dt;
            if (this.hitStopTime <= 0) {
                this.hitStopTime = 0;
                this.hitStopGap = ResourceManager.manifest.combat?.hitStop?.gap ?? 0.12;
            }
            return true;
        }
        this.hitStopGap = Math.max(0, this.hitStopGap - dt);
        return false;
    }

    /** 몬스터를 쓰러뜨렸을 때 (퀘스트) */
    onMonsterKilled(monster) {
        this.quests.onKill(monster.type);
    }

    onHeroDied() {
        this.combat.cancel();
        this.sound.play("heroDie");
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
        const boss = this.monsters.list.find(m => m.def.boss && m.alive && Math.hypot(m.x - hero.x, m.y - hero.y) < BOSS_BAR_RANGE) || null;
        return {
            level: hero.level,
            exp: hero.exp,
            expToNext: hero.expToNext,
            hp: Math.ceil(hero.hp),
            maxHp: hero.maxHp,
            cp: Math.floor(hero.cp),
            maxCp: hero.maxCp,
            weapon: { set: hero.weaponSet, item: hero.equipment[hero.activeWeaponSlot] || null },
            buffs: Object.entries(hero.buffs).map(([key, b]) => ({ key, name: b.name, color: b.color, remaining: Math.ceil(b.time) })),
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
            slots: SKILL_KEY_LABELS.map((label, index) => {
                const entry = this.combat.slotAt(index);
                if (!entry) return { label, index };
                if (entry.type === "item") {
                    const def = Items.def(entry.id);
                    return { label, index, type: "item", id: entry.id, name: def.name, icon: def.icon, count: hero.inventory.countOf(entry.id) };
                }
                const { key, skill } = entry;
                return {
                    label,
                    index,
                    type: "skill",
                    key,
                    name: skill.name || key,
                    color: skill.color,
                    usableForm: this.combat.canUseSkill(key),
                    cp: hero.skillCp(key, skill),
                    level: hero.skillLevel(key),
                    cooldown: skill.cooldown || 0,
                    remaining: hero.cooldowns[key] || 0,
                    enoughCp: hero.cp >= hero.skillCp(key, skill),
                };
            }),
            quests: this.quests.tracked(),
            target: target && target !== boss && { name: target.name, hp: Math.max(0, Math.ceil(target.hp)), maxHp: target.maxHp, statuses: target.statusList() },
            boss: boss && { name: boss.name, hp: Math.max(0, Math.ceil(boss.hp)), maxHp: boss.maxHp, statuses: boss.statusList() },
        };
    }

    /** 화면 좌표 → 맵(월드) 좌표 */
    screenToWorld(clientX, clientY) {
        return { x: clientX - this.world.x, y: clientY - this.world.y };
    }

    handleCanvasMouseDown = (e) => {
        if (!this.ready || e.button !== 0 || this.traveling) return;
        const { x, y } = this.screenToWorld(e.clientX, e.clientY);
        const hero = this.hero;
        const ground = this.groundItems.at(x, y);
        if (ground) {
            this.goTo(ground.x, ground.y, 10, () => this.groundItems.take(ground));
            hero.suppressMouseMove = true;
            return;
        }
        const npc = this.npcs.at(x, y);
        if (npc) {
            this.combat.cancel();
            this.goTo(npc.x, npc.y, TALK_RANGE, () => this.talkTo(npc));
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
        this.canvas.style.cursor = this.groundItems.at(x, y) || this.npcs.at(x, y) || this.monsters.at(x, y) ? "pointer" : "";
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

    /**
     * @param {string} key manifest.json 의 maps 이름
     * @param {string} [spawnName] 도착 지점 이름 (주인공이 있으면 그 자리로 옮김)
     */
    async enterMap(key, spawnName = null) {
        const map = await FieldMap.load(key);
        if (this.map) {
            this.hero?.sprite.parent?.removeChild(this.hero.sprite);
            this.monsters?.clear();
            this.npcs?.clear();
            this.groundItems.clear();
            this.world.removeChildren();
            this.map.destroy();
        }
        this.map = map;
        this.hitStopTime = 0;
        this.hitStopGap = 0;
        this.skillManager.clear();
        this.effects.clear();
        this.world.addChild(map.groundLayer, this.targetMarker, map.entityLayer, this.effects.layer);
        this.groundItems.setLayer(map.entityLayer);
        this.monsters?.spawnFromMap(map);
        this.npcs?.spawnFromMap(map);
        if (this.hero) {
            const spawn = map.spawnAt(spawnName);
            this.hero.setPosition(spawn.x, spawn.y);
            map.entityLayer.addChild(this.hero.sprite);
            this.armPortals();
        }
        Camera.setMapSize(map.pixelWidth, map.pixelHeight);
        updateDisplayLog("map-name", map.title);
        this.sound?.playMusic(map.bgm);
    }

    tick = () => {
        const now = performance.now();
        const delta = Math.min(now - this.lastTime, 100);
        const dt = delta / 1000;
        this.lastTime = now;

        this.updateFade(dt);
        if (this.traveling) {
            this.renderer.render(this.root);
            return;
        }

        // 히트스톱 중에는 게임 시간을 멈춤 (화면 어두워짐·흔들림·카메라·그리기는 계속)
        const frozen = this.updateHitStop(dt);
        if (!frozen) {
            this.gameTime += dt;
            const hero = this.hero;
            const moved = hero.update(delta, this.map);
            if (moved) {
                hero.intent = null; // 직접 움직이면 자동 공격을 멈춤 (대상 선택은 유지)
                hero.goal = null;
            }
            const approaching = !moved && (hero.goal ? this.updateGoal(dt) : this.combat.update(dt));
            if (!moved && !approaching) hero.idle();
            hero.tickStatus(dt);
            if (hero.resonating && hero.cp <= 0) this.setHeroForm("base", "CP 가 바닥나서 원래 모습으로 돌아왔습니다.");
            this.skillManager.update(dt);

            this.monsters.update(dt, {
                map: this.map,
                hero,
                onAttack: (monster) => this.combat.monsterAttacksHero(monster),
                onDot: (monster, type, amount) => this.combat.dotTick(monster, type, amount),
            });
            this.saveTimer += dt;
            if (this.saveTimer >= AUTOSAVE_INTERVAL) {
                this.saveTimer = 0;
                this.save();
            }
            this.npcs.update(dt, hero, (npc) => this.quests.markerFor(npc.key));
            if (this.talkingNpc && Math.hypot(hero.x - this.talkingNpc.x, hero.y - this.talkingNpc.y) > TALK_CLOSE_RANGE) {
                this.talkingNpc = null;
                ["npc", "shop", "storage"].forEach(name => this.toggleWindow(name, "close"));
            }
            this.groundItems.update(dt, hero);
            this.checkPortals();
            this.effects.update(dt);
            this.updateTargetMarker(now);
        }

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
