import React from "react";

import Game from "../../jewel/Game";
import { usePoll, useWindow } from "./ui/store";
import Window, { blurTarget } from "./ui/Window";

/** 설정(O): 효과음·배경음 크기, 소리 끄기 */
export default function SettingsWindow() {
    const open = useWindow("settings");
    if (!open) return null;
    return <SettingsContent />;
}

const Slider = ({ id, label, value, onChange }) => (
    <label style={{ display: "grid", gridTemplateColumns: "60px 1fr 34px", alignItems: "center", gap: 8 }}>
        <span style={{ color: "#adb5bd" }}>{label}</span>
        <input id={id} type="range" min={0} max={100} value={Math.round(value * 100)} onChange={(e) => onChange(Number(e.target.value) / 100)} onMouseUp={blurTarget} />
        <span style={{ textAlign: "right" }}>{Math.round(value * 100)}</span>
    </label>
);

const SettingsContent = () => {
    const sound = Game.sound;
    const s = usePoll(() => ({ ...sound.settings, v: sound.version, music: sound.musicName, started: sound.started }), 200);
    return (
        <Window name="settings" title="설정 (O)" style={{ right: 140, bottom: 44, width: 280 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontWeight: "bold" }}>소리</div>
                <Slider id="volume-sfx" label="효과음" value={s.sfx} onChange={(v) => { sound.setVolume("sfx", v); sound.play("click"); }} />
                <Slider id="volume-bgm" label="배경음" value={s.bgm} onChange={(v) => sound.setVolume("bgm", v)} />
                <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                    <input id="sound-mute" type="checkbox" checked={s.muted} onChange={(e) => { blurTarget(e); sound.setMuted(e.target.checked); }} />
                    소리 끄기 (M)
                </label>
                <div style={{ fontSize: 11, color: "#868e96" }}>
                    {!sound.supported ? "이 브라우저는 소리를 낼 수 없습니다." : !s.started ? "화면을 누르면 소리가 켜집니다." : s.music ? `배경음: ${s.music}` : "배경음 없음"}
                </div>
            </div>
        </Window>
    );
};
