import React, { useRef, useState } from "react";

import Game from "../../jewel/Game";
import SaveData from "../../jewel/SaveData";
import { usePoll, useWindow } from "./ui/store";
import Window, { blurTarget, buttonStyle } from "./ui/Window";

const timeText = (date) => (date ? date.toLocaleTimeString("ko-KR", { hour12: false }) : "아직 없음");

/** 설정(O): 효과음·배경음 크기, 소리 끄기, 저장 */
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
    const s = usePoll(() => ({ ...sound.settings, v: sound.version, music: sound.musicName, started: sound.started, saved: SaveData.lastSaved }), 200);
    const fileRef = useRef(null);
    const [note, setNote] = useState("");

    const exportSave = () => {
        Game.save();
        const blob = new Blob([SaveData.exportText(Game)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `jewel-story-save-Lv${Game.hero.level}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        setNote("저장 파일을 내려받았습니다.");
    };
    const importSave = async (file) => {
        if (!file) return;
        try {
            SaveData.importText(await file.text());
            setNote("불러왔습니다. 다시 시작합니다…");
            setTimeout(() => location.reload(), 300);
        } catch (e) {
            setNote(`불러오지 못했습니다: ${e.message}`);
        }
    };
    const resetSave = () => {
        if (!window.confirm("저장을 지우고 처음부터 시작할까요? (되돌릴 수 없습니다)")) return;
        SaveData.clear();
        location.reload();
    };
    return (
        <Window name="settings" title="설정 (O)" style={{ right: 140, bottom: 100, width: 280 }}>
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

                <div style={{ fontWeight: "bold", marginTop: 4, paddingTop: 8, borderTop: "1px solid rgba(255, 255, 255, 0.12)" }}>저장</div>
                <div id="save-time" style={{ fontSize: 11, color: "#adb5bd" }}>자동 저장 (5초마다) · 마지막 저장 {timeText(s.saved)}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    <button id="save-now" style={buttonStyle(true)} onClick={(e) => { blurTarget(e); setNote(Game.save() ? "저장했습니다." : "저장하지 못했습니다."); }}>지금 저장</button>
                    <button id="save-export" style={buttonStyle(true, "#8ce99a")} onClick={(e) => { blurTarget(e); exportSave(); }}>내보내기</button>
                    <button id="save-import" style={buttonStyle(true, "#ffd166")} onClick={(e) => { blurTarget(e); fileRef.current?.click(); }}>가져오기</button>
                    <button id="save-reset" style={buttonStyle(true, "#ef476f")} onClick={(e) => { blurTarget(e); resetSave(); }}>처음부터</button>
                    <input ref={fileRef} id="save-file" type="file" accept=".json,application/json" style={{ display: "none" }} onChange={(e) => { importSave(e.target.files?.[0]); e.target.value = ""; }} />
                </div>
                {note && <div id="save-note" style={{ fontSize: 11, color: "#ffd166" }}>{note}</div>}
            </div>
        </Window>
    );
};
