/**
 * 효과음(WAV)과 배경음 악보(JSON) 만들기. 모두 이 코드로 새로 합성합니다.
 * - 효과음: 22050Hz 16비트 모노 WAV (sounds/*.wav)
 * - 배경음: 악보 JSON (music/*.json) → 게임 안의 신시사이저(jewel/Music.js)가 연주
 */
import { makeRng } from "./core.mjs";

const SR = 22050;

// ------------------------------------------------------------ 합성 도구

const WAVES = {
    sine: (p) => Math.sin(p * Math.PI * 2),
    triangle: (p) => 1 - 4 * Math.abs(((p + 0.25) % 1) - 0.5),
    square: (p) => ((p % 1) < 0.5 ? 1 : -1) * 0.6,
    saw: (p) => ((p % 1) * 2 - 1) * 0.6,
};

/** 소리 하나를 담을 빈 버퍼 */
const buffer = (sec) => new Float32Array(Math.ceil(sec * SR));

/** 소리 크기 변화: attack 동안 커지고 끝까지 줄어듦 (shape 가 클수록 빨리 줄어듦) */
const envelope = (t, dur, attack, shape) => {
    if (t < attack) return t / attack;
    return Math.pow(Math.max(0, 1 - (t - attack) / Math.max(0.0001, dur - attack)), shape);
};

/** 음 하나 (f0 → f1 로 높이가 바뀜) */
const tone = (out, { start = 0, dur, f0, f1 = f0, wave = "sine", vol = 0.5, attack = 0.004, shape = 2, vibrato = 0 }) => {
    const w = WAVES[wave];
    const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
    let phase = 0;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
        const t = i / SR;
        const f = f0 * Math.pow(f1 / f0, t / dur) * (1 + vibrato * Math.sin(t * Math.PI * 2 * 6));
        phase += f / SR;
        out[s0 + i] += w(phase) * vol * envelope(t, dur, attack, shape);
    }
};

/** 잡음 (lp0 → lp1 로 거르는 높이가 바뀜) */
const noise = (out, rnd, { start = 0, dur, vol = 0.5, lp0 = 3000, lp1 = lp0, attack = 0.002, shape = 2 }) => {
    const s0 = Math.floor(start * SR), n = Math.floor(dur * SR);
    let y = 0;
    for (let i = 0; i < n && s0 + i < out.length; i++) {
        const t = i / SR;
        const cutoff = lp0 * Math.pow(lp1 / lp0, t / dur);
        const a = 1 - Math.exp(-2 * Math.PI * cutoff / SR);
        y += (rnd() * 2 - 1 - y) * a;
        out[s0 + i] += y * vol * envelope(t, dur, attack, shape);
    }
};

const NOTE_INDEX = { C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11 };
/** "C5" → 주파수 */
export const noteFreq = (name) => {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    if (!m) throw new Error(`음 이름이 잘못됨: ${name}`);
    return 440 * Math.pow(2, (NOTE_INDEX[m[1]] + (Number(m[2]) + 1) * 12 - 69) / 12);
};

/** 16비트 WAV 파일 */
const toWav = (samples) => {
    let peak = 0;
    for (const v of samples) peak = Math.max(peak, Math.abs(v));
    const gain = peak > 0 ? 0.89 / peak : 1;
    const data = Buffer.alloc(samples.length * 2);
    samples.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * gain)) * 32767), i * 2));
    const head = Buffer.alloc(44);
    head.write("RIFF", 0);
    head.writeUInt32LE(36 + data.length, 4);
    head.write("WAVE", 8);
    head.write("fmt ", 12);
    head.writeUInt32LE(16, 16);
    head.writeUInt16LE(1, 20);
    head.writeUInt16LE(1, 22);
    head.writeUInt32LE(SR, 24);
    head.writeUInt32LE(SR * 2, 28);
    head.writeUInt16LE(2, 32);
    head.writeUInt16LE(16, 34);
    head.write("data", 36);
    head.writeUInt32LE(data.length, 40);
    return Buffer.concat([head, data]);
};

// ------------------------------------------------------------ 효과음

/** 이름 → [길이(초), 그리기 함수] */
const SFX = {
    click: [0.05, (o) => tone(o, { dur: 0.04, f0: 1800, f1: 1200, vol: 0.4 })],
    swing: [0.16, (o, r) => noise(o, r, { dur: 0.15, lp0: 700, lp1: 3200, vol: 0.6, attack: 0.03, shape: 1.6 })],
    cast: [0.3, (o, r) => {
        tone(o, { dur: 0.24, f0: 500, f1: 1400, vol: 0.35, attack: 0.02 });
        tone(o, { start: 0.03, dur: 0.2, f0: 1000, f1: 2800, wave: "triangle", vol: 0.15 });
        noise(o, r, { dur: 0.22, lp0: 6000, vol: 0.08, attack: 0.05 });
    }],
    hit: [0.14, (o, r) => {
        noise(o, r, { dur: 0.09, lp0: 2600, lp1: 600, vol: 0.9, attack: 0.001 });
        tone(o, { dur: 0.12, f0: 170, f1: 60, vol: 0.7, attack: 0.001 });
    }],
    crit: [0.3, (o, r) => {
        noise(o, r, { dur: 0.1, lp0: 3500, lp1: 700, vol: 0.9, attack: 0.001 });
        tone(o, { dur: 0.14, f0: 190, f1: 55, vol: 0.8, attack: 0.001 });
        tone(o, { dur: 0.12, f0: 1400, f1: 900, wave: "square", vol: 0.18 });
        tone(o, { start: 0.02, dur: 0.26, f0: 2100, vol: 0.16, shape: 1.5 });
    }],
    hurt: [0.2, (o, r) => {
        tone(o, { dur: 0.18, f0: 230, f1: 110, wave: "square", vol: 0.35 });
        noise(o, r, { dur: 0.08, lp0: 1300, vol: 0.45, attack: 0.001 });
    }],
    monsterDie: [0.36, (o, r) => {
        tone(o, { dur: 0.34, f0: 620, f1: 90, wave: "square", vol: 0.3, shape: 1.4 });
        noise(o, r, { dur: 0.26, lp0: 1600, lp1: 300, vol: 0.3 });
    }],
    heroDie: [0.9, (o) => {
        tone(o, { dur: 0.85, f0: 440, f1: 110, wave: "triangle", vol: 0.45, shape: 1.2, vibrato: 0.02 });
        tone(o, { start: 0.05, dur: 0.8, f0: 330, f1: 82, vol: 0.3, shape: 1.2 });
    }],
    coin: [0.32, (o) => {
        tone(o, { dur: 0.08, f0: noteFreq("B5"), vol: 0.45, shape: 1 });
        tone(o, { start: 0.07, dur: 0.25, f0: noteFreq("E6"), vol: 0.45, shape: 1.6 });
        tone(o, { start: 0.07, dur: 0.2, f0: noteFreq("E7"), wave: "triangle", vol: 0.08 });
    }],
    pickup: [0.12, (o) => tone(o, { dur: 0.1, f0: 600, f1: 1250, wave: "triangle", vol: 0.45, shape: 1.3 })],
    potion: [0.32, (o) => {
        for (const [s, f] of [[0, 320], [0.09, 380], [0.19, 300]]) tone(o, { start: s, dur: 0.08, f0: f, f1: f * 2.2, vol: 0.4, shape: 1.2 });
    }],
    equip: [0.22, (o, r) => {
        noise(o, r, { dur: 0.05, lp0: 5000, lp1: 2000, vol: 0.5, attack: 0.001 });
        tone(o, { dur: 0.1, f0: 320, wave: "square", vol: 0.15 });
        tone(o, { dur: 0.2, f0: 1250, vol: 0.18, shape: 2.5 });
        tone(o, { dur: 0.15, f0: 1870, vol: 0.1, shape: 2.5 });
    }],
    levelup: [0.9, (o) => {
        ["C5", "E5", "G5", "C6"].forEach((n, i) => tone(o, { start: i * 0.09, dur: i === 3 ? 0.75 : 0.3, f0: noteFreq(n), wave: "triangle", vol: 0.35, shape: 1.4 }));
        tone(o, { start: 0.27, dur: 0.6, f0: noteFreq("G6"), vol: 0.12, shape: 1.6, vibrato: 0.006 });
    }],
    quest: [0.6, (o) => {
        tone(o, { dur: 0.2, f0: noteFreq("G5"), wave: "triangle", vol: 0.4 });
        tone(o, { start: 0.14, dur: 0.45, f0: noteFreq("C6"), wave: "triangle", vol: 0.4, shape: 1.6 });
        tone(o, { start: 0.14, dur: 0.4, f0: noteFreq("C7"), vol: 0.08 });
    }],
    questDone: [1.1, (o) => {
        ["C5", "E5", "G5"].forEach((n, i) => tone(o, { start: i * 0.08, dur: 0.18, f0: noteFreq(n), wave: "triangle", vol: 0.35 }));
        ["C6", "E6", "G6"].forEach(n => tone(o, { start: 0.26, dur: 0.8, f0: noteFreq(n), wave: "triangle", vol: 0.22, shape: 1.3, vibrato: 0.004 }));
    }],
    portal: [0.6, (o, r) => {
        noise(o, r, { dur: 0.58, lp0: 400, lp1: 4500, vol: 0.35, attack: 0.25, shape: 1.5 });
        tone(o, { dur: 0.58, f0: 200, f1: 950, vol: 0.25, attack: 0.12, shape: 1.4, vibrato: 0.03 });
    }],
    transform: [0.7, (o, r) => {
        tone(o, { dur: 0.65, f0: 300, f1: 1200, vol: 0.3, attack: 0.05, shape: 1.3 });
        tone(o, { start: 0.05, dur: 0.6, f0: 600, f1: 2400, wave: "triangle", vol: 0.12, attack: 0.05 });
        for (let i = 0; i < 9; i++) tone(o, { start: 0.08 + r() * 0.5, dur: 0.06, f0: 2000 + r() * 2200, vol: 0.12 });
        noise(o, r, { dur: 0.6, lp0: 8000, vol: 0.06, attack: 0.2 });
    }],
};

export const SOUND_NAMES = Object.keys(SFX);

/** @returns {Record<string, Buffer>} 이름 → WAV */
export const makeSounds = () => {
    const out = {};
    for (const [name, [sec, draw]] of Object.entries(SFX)) {
        const samples = buffer(sec);
        draw(samples, makeRng(name.length * 977 + 13));
        out[name] = toWav(samples);
    }
    return out;
};

// ------------------------------------------------------------ 배경음 악보

const CHORDS = {
    C: ["C", "E", "G"], Am: ["A", "C", "E"], F: ["F", "A", "C"], G: ["G", "B", "D"], Dm: ["D", "F", "A"],
    D: ["D", "F#", "A"], Em: ["E", "G", "B"], E: ["E", "G#", "B"],
};

/** 코드 진행 → 펼친화음 (박자마다 반 박씩 4음 → 한 마디 8음) */
const arpeggio = (chords, octave, pattern = [0, 1, 2, 1]) => chords.flatMap(chord => {
    const tones = CHORDS[chord].map(n => `${n}${octave}`);
    return [...pattern, ...pattern].map(i => `${tones[i]}:0.5`);
});

/** 코드 진행 → 한 마디 통째로 누르는 화음 (세 음을 따로 된 줄로) */
const padLines = (chords, octave) => [0, 1, 2].map(i => chords.map(chord => `${CHORDS[chord][i]}${octave}:4`).join(" "));

/** 저음: 마디마다 근음 2박 + 5음 2박 */
const bassLine = (chords, octave) => chords.map(chord => {
    const [root, , fifth] = CHORDS[chord];
    return `${root}${octave}:2 ${fifth}${octave}:2`;
}).join(" ");

/**
 * 악보 형식: { bpm, tracks: [{ wave, volume, attack, release, notes: "E5:1 -:1 ..." }] }
 *   notes 는 "음이름:박자" (쉼표는 "-"), wave 가 noise 면 음이름 대신 x
 */
const TOWN_CHORDS = ["C", "Am", "F", "G", "C", "Am", "Dm", "C"];
const MEADOW_CHORDS = ["G", "D", "Em", "C", "G", "D", "C", "G"];
const FOREST_CHORDS = ["Am", "F", "G", "Em", "Am", "F", "Dm", "E"];

export const MUSIC = {
    town: {
        name: "바람언덕 마을",
        bpm: 96,
        tracks: [
            {
                wave: "triangle", volume: 0.22, attack: 0.01, release: 0.25,
                notes: "E5:1 G5:1 E5:1 C5:1  A4:1 C5:1 E5:2  F5:1 E5:1 D5:1 C5:1  D5:3 -:1 "
                    + "E5:1 G5:1 C6:1 G5:1  A5:1 G5:1 E5:2  F5:1 D5:1 B4:1 D5:1  C5:3 -:1",
            },
            { wave: "sine", volume: 0.3, attack: 0.01, release: 0.2, notes: bassLine(TOWN_CHORDS, 3) },
            { wave: "triangle", volume: 0.06, attack: 0.005, release: 0.12, notes: arpeggio(TOWN_CHORDS, 4).join(" ") },
        ],
    },
    meadow: {
        name: "햇살 들판",
        bpm: 120,
        tracks: [
            {
                wave: "triangle", volume: 0.2, attack: 0.01, release: 0.18,
                notes: "B4:0.5 D5:0.5 G5:1 F#5:0.5 E5:0.5 D5:1  A4:0.5 D5:0.5 F#5:1 E5:1 D5:1  "
                    + "E5:0.5 G5:0.5 B5:1 A5:0.5 G5:0.5 E5:1  C5:1 E5:1 G5:1 -:1  "
                    + "B4:0.5 D5:0.5 G5:1 B5:1 A5:1  F#5:1 A5:0.5 F#5:0.5 D5:2  "
                    + "E5:1 C5:1 A5:1 F#5:1  G5:3 -:1",
            },
            { wave: "triangle", volume: 0.28, attack: 0.005, release: 0.12, notes: MEADOW_CHORDS.map(c => {
                const [r, , f] = CHORDS[c];
                return `${r}3:1 ${f}3:1 ${r}3:1 ${f}3:1`;
            }).join(" ") },
            { wave: "sine", volume: 0.05, attack: 0.005, release: 0.1, notes: arpeggio(MEADOW_CHORDS, 5, [0, 2, 1, 2]).join(" ") },
            { wave: "noise", volume: 0.05, attack: 0.001, release: 0.05, notes: Array(MEADOW_CHORDS.length * 4).fill("-:0.5 x:0.5").join(" ") },
        ],
    },
    forest: {
        name: "그늘 숲",
        bpm: 80,
        tracks: [
            {
                wave: "triangle", volume: 0.18, attack: 0.04, release: 0.5,
                notes: "A4:2 C5:1 E5:1  F5:2 E5:1 C5:1  D5:2 B4:1 G4:1  E4:3 -:1  "
                    + "A4:1 B4:1 C5:1 E5:1  A5:2 G5:1 F5:1  D5:1 F5:1 A4:1 D5:1  E5:3 -:1",
            },
            ...padLines(FOREST_CHORDS, 3).map(notes => ({ wave: "sine", volume: 0.06, attack: 0.6, release: 0.8, notes })),
            { wave: "sine", volume: 0.26, attack: 0.02, release: 0.4, notes: FOREST_CHORDS.map(c => `${CHORDS[c][0]}2:4`).join(" ") },
            { wave: "triangle", volume: 0.04, attack: 0.005, release: 0.2, notes: arpeggio(FOREST_CHORDS, 5, [2, 1, 0, 1]).join(" ") },
        ],
    },
};

/** 악보가 맞는지 (트랙마다 박자 수가 같아야 함) */
export const checkMusic = () => {
    for (const [key, song] of Object.entries(MUSIC)) {
        const beats = song.tracks.map(t => t.notes.trim().split(/\s+/).reduce((sum, tok) => {
            const [note, len] = tok.split(":");
            if (note !== "-" && note !== "x") noteFreq(note);
            return sum + Number(len);
        }, 0));
        if (new Set(beats).size !== 1) throw new Error(`music.${key}: 트랙 박자 수가 다릅니다 ${beats.join(", ")}`);
    }
};
