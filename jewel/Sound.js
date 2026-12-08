import Music from "./Music";
import ResourceManager from "./ResourceManager";

const SETTINGS_KEY = "jewel_sound";
/** 같은 소리를 이보다 짧은 간격으로 겹쳐 내지 않음 (초) */
const MIN_GAP = 0.04;
/** 한꺼번에 나는 효과음 수 */
const MAX_VOICES = 12;

/**
 * 효과음과 배경음.
 * 브라우저는 사람이 화면을 누르거나 키를 치기 전에는 소리를 못 내게 하므로,
 * 첫 입력 때 AudioContext 를 만들고 그때 소리 파일을 읽습니다.
 *
 * manifest.json:
 *   "sounds": { "hit": { "src": "sounds/hit.wav", "volume": 0.6 } } (문자열만 써도 됨)
 *   "music":  { "town": "music/town.json" }
 */
export default class Sound {
    constructor() {
        this.settings = { sfx: 0.7, bgm: 0.45, muted: false, ...this.loadSettings() };
        /** @type {AudioContext | null} */
        this.ctx = null;
        /** @type {Map<string, AudioBuffer>} */
        this.buffers = new Map();
        this.lastPlayed = new Map();
        this.voices = 0;
        this.defs = {};
        this.musicDefs = {};
        this.scores = new Map();
        this.wantedMusic = null;
        this.version = 0;
    }

    loadSettings() {
        try {
            return JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
        } catch {
            return {};
        }
    }

    saveSettings() {
        try {
            localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
        } catch {
            // 저장 못 해도 소리는 남
        }
        this.version++;
    }

    /** @param {object} manifest */
    init(manifest) {
        this.defs = Object.fromEntries(Object.entries(manifest.sounds || {}).map(([k, v]) => [k, typeof v === "string" ? { src: v } : v]));
        this.musicDefs = manifest.music || {};
        const unlock = () => {
            window.removeEventListener("pointerdown", unlock, true);
            window.removeEventListener("keydown", unlock, true);
            this.start();
        };
        window.addEventListener("pointerdown", unlock, true);
        window.addEventListener("keydown", unlock, true);
    }

    get supported() {
        return typeof window !== "undefined" && !!(window.AudioContext || window.webkitAudioContext);
    }

    get started() {
        return !!this.ctx;
    }

    /** 첫 입력 때 한 번 */
    start() {
        if (this.ctx || !this.supported) return;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctx();
        this.master = this.ctx.createGain();
        this.master.connect(this.ctx.destination);
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.connect(this.master);
        this.bgmGain = this.ctx.createGain();
        this.bgmGain.connect(this.master);
        this.applyVolume();
        this.music = new Music(this.ctx, this.bgmGain);
        this.loadAll();
        if (this.wantedMusic) this.playMusic(this.wantedMusic);
    }

    async loadAll() {
        await Promise.all(Object.entries(this.defs).map(async ([name, def]) => {
            try {
                const response = await fetch(ResourceManager.imageSrc(ResourceManager.url(def.src)));
                const data = await response.arrayBuffer();
                this.buffers.set(name, await this.ctx.decodeAudioData(data));
            } catch (e) {
                console.warn(`[Sound] ${def.src} 를 읽지 못했습니다:`, e);
            }
        }));
    }

    applyVolume() {
        if (!this.ctx) return;
        const s = this.settings;
        const now = this.ctx.currentTime;
        this.master.gain.setTargetAtTime(s.muted ? 0 : 1, now, 0.05);
        this.sfxGain.gain.setTargetAtTime(s.sfx, now, 0.05);
        this.bgmGain.gain.setTargetAtTime(s.bgm * 0.6, now, 0.05);
    }

    /** @param {"sfx" | "bgm"} kind @param {number} value 0~1 */
    setVolume(kind, value) {
        this.settings[kind] = Math.max(0, Math.min(1, Number(value) || 0));
        this.applyVolume();
        this.saveSettings();
    }

    setMuted(muted) {
        this.settings.muted = !!muted;
        this.applyVolume();
        this.saveSettings();
    }

    toggleMute() {
        this.setMuted(!this.settings.muted);
        return this.settings.muted;
    }

    /**
     * 효과음
     * @param {string} name manifest.json 의 sounds 이름
     * @param {{ volume?: number, rate?: number }} [options]
     */
    play(name, options = {}) {
        const ctx = this.ctx;
        if (!ctx || this.settings.muted || ctx.state !== "running") return;
        const buffer = this.buffers.get(name);
        if (!buffer) return;
        const now = ctx.currentTime;
        if (now - (this.lastPlayed.get(name) ?? -1) < MIN_GAP || this.voices >= MAX_VOICES) return;
        this.lastPlayed.set(name, now);

        const def = this.defs[name] || {};
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        // 자주 나는 소리는 높이를 조금씩 바꿔서 덜 지루하게
        const jitter = def.jitter ?? 0;
        src.playbackRate.value = (options.rate ?? 1) * (1 + (Math.random() * 2 - 1) * jitter);
        const gain = ctx.createGain();
        gain.gain.value = (def.volume ?? 1) * (options.volume ?? 1);
        src.connect(gain).connect(this.sfxGain);
        this.voices++;
        src.onended = () => {
            this.voices--;
            gain.disconnect();
        };
        src.start();
    }

    /** 배경음 바꾸기 (맵의 bgm 속성). 아직 소리를 켜기 전이면 켜질 때 시작 */
    async playMusic(key) {
        this.wantedMusic = key || null;
        if (!this.music) return;
        if (!key || !this.musicDefs[key]) {
            this.music.play(null, null);
            return;
        }
        let score = this.scores.get(key);
        if (!score) {
            try {
                score = await ResourceManager.loadJSON(ResourceManager.url(this.musicDefs[key]));
                this.scores.set(key, score);
            } catch (e) {
                console.warn(`[Sound] 배경음 ${key} 를 읽지 못했습니다:`, e);
                return;
            }
        }
        if (this.wantedMusic === key) this.music.play(key, score);
    }

    get musicName() {
        const key = this.music?.current;
        return key ? this.scores.get(key)?.name || key : null;
    }
}
