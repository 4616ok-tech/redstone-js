/**
 * 배경음 연주기: 악보(JSON)를 WebAudio 신시사이저로 연주합니다.
 * 악보 형식은 scripts/gen/sound.mjs 의 MUSIC 참고.
 *   { bpm, tracks: [{ wave, volume, attack, release, notes: "E5:1 -:1 ..." }] }
 * 곡을 바꾸면 앞 곡은 서서히 작아지고 새 곡이 서서히 커집니다.
 */

const NOTE_INDEX = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
/** 미리 예약해 두는 시간 (초) */
const LOOKAHEAD = 0.3;
const TICK_MS = 60;
const CROSSFADE = 1.2;

const noteFreq = (name) => {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    return m ? 440 * Math.pow(2, (NOTE_INDEX[m[1]] + (Number(m[2]) + 1) * 12 - 69) / 12) : null;
};

/** "E5:1 -:0.5" → [{ freq, beats, rest, hit }] */
const parseNotes = (text) => text.trim().split(/\s+/).map(tok => {
    const [note, len] = tok.split(":");
    return { freq: noteFreq(note), beats: Number(len) || 1, rest: note === "-", hit: note === "x" };
});

/** 곡 하나 (연주 중인 동안만 있음) */
class Song {
    constructor(ctx, output, key, score) {
        this.ctx = ctx;
        this.key = key;
        this.beat = 60 / (score.bpm || 100);
        this.gain = ctx.createGain();
        this.gain.gain.value = 0;
        this.gain.connect(output);
        const start = ctx.currentTime + 0.05;
        this.tracks = (score.tracks || []).map(t => ({ ...t, notes: parseNotes(t.notes || ""), index: 0, time: start }))
            .filter(t => t.notes.length);
        this.stopped = false;
    }

    fadeTo(value, time) {
        const g = this.gain.gain, now = this.ctx.currentTime;
        g.cancelScheduledValues(now);
        g.setValueAtTime(g.value, now);
        g.linearRampToValueAtTime(value, now + time);
    }

    /** 앞으로 LOOKAHEAD 초 안의 음을 예약 */
    schedule(noiseBuffer) {
        if (this.stopped) return;
        const now = this.ctx.currentTime;
        for (const track of this.tracks) {
            // 탭이 오래 숨겨져 있었으면 밀린 음은 건너뜀
            if (track.time < now - 0.1) track.time = now + 0.02;
            while (track.time < now + LOOKAHEAD) {
                const note = track.notes[track.index];
                const dur = note.beats * this.beat;
                if (note.hit) this.playNoise(track, track.time, noiseBuffer);
                else if (!note.rest && note.freq) this.playTone(track, note.freq, track.time, dur);
                track.time += dur;
                track.index = (track.index + 1) % track.notes.length;
            }
        }
    }

    playTone(track, freq, time, dur) {
        const ctx = this.ctx;
        const osc = ctx.createOscillator();
        osc.type = track.wave === "noise" ? "sine" : track.wave || "sine";
        osc.frequency.value = freq;
        const env = ctx.createGain();
        const vol = track.volume ?? 0.2;
        const attack = Math.min(track.attack ?? 0.01, dur * 0.5);
        const release = track.release ?? 0.2;
        env.gain.setValueAtTime(0, time);
        env.gain.linearRampToValueAtTime(vol, time + attack);
        env.gain.setValueAtTime(vol, time + Math.max(attack, dur * 0.7));
        env.gain.exponentialRampToValueAtTime(0.0001, time + dur + release);
        osc.connect(env).connect(this.gain);
        osc.start(time);
        osc.stop(time + dur + release + 0.02);
    }

    playNoise(track, time, noiseBuffer) {
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        src.buffer = noiseBuffer;
        const filter = ctx.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 6000;
        const env = ctx.createGain();
        const vol = track.volume ?? 0.05;
        env.gain.setValueAtTime(vol, time);
        env.gain.exponentialRampToValueAtTime(0.0001, time + (track.release ?? 0.05));
        src.connect(filter).connect(env).connect(this.gain);
        src.start(time);
        src.stop(time + (track.release ?? 0.05) + 0.02);
    }

    stop(fade = CROSSFADE) {
        this.stopped = true;
        this.fadeTo(0, fade);
        setTimeout(() => this.gain.disconnect(), (fade + 0.5) * 1000);
    }
}

export default class Music {
    /**
     * @param {AudioContext} ctx
     * @param {AudioNode} output
     */
    constructor(ctx, output) {
        this.ctx = ctx;
        this.output = output;
        /** @type {Song | null} */
        this.song = null;
        this.noiseBuffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.1), ctx.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        this.timer = setInterval(() => this.song?.schedule(this.noiseBuffer), TICK_MS);
    }

    get current() {
        return this.song?.key ?? null;
    }

    /** 곡 바꾸기 (score 가 없으면 멈춤) */
    play(key, score) {
        if (this.song?.key === key) return;
        this.song?.stop();
        this.song = null;
        if (!score) return;
        this.song = new Song(this.ctx, this.output, key, score);
        this.song.fadeTo(1, CROSSFADE);
        this.song.schedule(this.noiseBuffer);
    }

    stop() {
        this.song?.stop(0.4);
        this.song = null;
    }
}
