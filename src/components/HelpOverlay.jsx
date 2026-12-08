import React from "react";

const style = {
    position: "fixed",
    left: 10,
    top: 66,
    padding: "6px 10px",
    color: "#fff",
    fontFamily: "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif",
    fontSize: 12,
    background: "rgba(0, 0, 0, 0.45)",
    borderRadius: 4,
    lineHeight: 1.6,
    pointerEvents: "none",
};

export default function HelpOverlay() {
    return (
        <div style={style}>
            <div>이동: 방향키, 또는 마우스를 누른 채로 이동</div>
            <div>공격: 몬스터 클릭 (CP 가 참) / 보석 공명(모습 바꾸기): Tab / 무기 바꾸기: X</div>
            <div>단축 칸 Q W E R A S D F: 스킬·물약 (스킬 창·가방에서 끌어다 놓기)</div>
            <div>아이템: 밟거나 클릭해서 줍기</div>
            <div>마을 사람: 클릭해서 대화 (! 퀘스트 · ? 완료) · 빛나는 문: 다른 지역</div>
            <div>창: 가방 I · 캐릭터 C · 스킬 K · 설정 O · 소리 끄기 M · 닫기 Esc</div>
        </div>
    );
}
