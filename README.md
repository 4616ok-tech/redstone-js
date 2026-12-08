# 보석 이야기

브라우저에서 바로 즐기는 2D 쿼터뷰 RPG입니다.
그림·소리는 모두 생성기(`scripts/`)가 새로 만든 임시 리소스입니다.

- 맵 3개: 바람언덕 마을(시작) · 초록 들판 · 그늘 숲, 포탈로 이동
- 직업 4종과 보석 공명(두 번째 모습), 스킬 17종, 능력치·스킬 포인트
- 몬스터 6종(우두머리 수정 골렘 포함), 아이템 드롭·가방·장비(무기 2개, 반지 8개)·등급
- 마을 사람 4명: 퀘스트 6개, 물약·장비 상점, 창고
- 효과음 17개, 배경음 3곡
- 전체 자동 저장, 저장 파일 내보내기·가져오기

![보석 이야기 화면](docs/images/screenshot.png)

## 실행

```bash
yarn install
yarn dev
```

| 명령 | 하는 일 |
|---|---|
| `yarn dev` | 개발 서버 실행 |
| `yarn build` | 배포용 빌드 (`dist/`) |
| `yarn build:single` | 리소스까지 모두 넣은 HTML 파일 하나로 빌드 (`dist-single/index.html`) |
| `yarn preview` | 빌드 결과 미리보기 |
| `yarn gen:placeholders` | 임시 리소스 다시 생성 (`public/resources/`를 덮어씀) |

**단일 HTML 파일**: `yarn build:single`로 만든 `dist-single/index.html`은 서버 없이 더블클릭만으로 열립니다.
그림·맵이 모두 파일 안에 들어 있으므로, 리소스를 바꿨다면 다시 빌드해야 반영됩니다.

`master` 브랜치에 올리면 GitHub Actions가 GitHub Pages로 배포합니다.
처음 한 번은 저장소 **Settings → Pages → Source**를 "GitHub Actions"로 설정해야 합니다.

## 조작

| 조작 | 키 / 마우스 |
|---|---|
| 이동 | 방향키, 또는 화면을 누른 채로 있기 |
| 공격 | 몬스터 클릭 (다가가서 계속 공격). 땅을 누르면 멈춤 |
| 단축 칸 (스킬·물약) | Q W E R A S D F. 스킬 창(K)의 스킬, 가방의 물약을 끌어다 놓기. 오른쪽 클릭으로 비우기 |
| 보석 공명 (모습 바꾸기) | Tab (CP 30 이상). 공명 중에는 CP 가 줄고 무기 2 를 씀 |
| 무기 바꾸기 | X (무기 1 ↔ 2) |
| 창 | 가방 I · 캐릭터 C · 스킬 K · 설정 O · 소리 끄기 M · 모두 닫기 Esc |
| 마을 사람 | 클릭해서 대화 (! 받을 퀘스트, ? 완료할 퀘스트) |

**HP·CP**: MP 는 없고 CP 가 있습니다.
- CP 는 기본 공격이 몬스터에 맞거나 몬스터에게 맞을 때 차오릅니다. 시간이 지나도 저절로 차지 않습니다.
- 스킬과 보석 공명이 CP 를 씁니다. 투지 물약으로도 채울 수 있습니다.

**저장**: 5초마다, 맵을 옮길 때, 창을 닫을 때 브라우저에 자동 저장합니다.
설정(O)에서 저장 파일을 내보내거나 가져오고, 처음부터 다시 할 수 있습니다.

## 폴더 구조

```
jewel/               게임 코드 (진입점 Game.js)
public/resources/    그림·맵 등 리소스 (manifest.json으로 관리)
scripts/             임시 리소스 생성기 (그림·맵·효과음·배경음 악보)
docs/                문서
src/                 React 화면 UI
game/ engine/ ...    원래 RedStoneJS 코드 (일부 재사용, 나머지는 지금 불러오지 않음)
```

## 문서

- [리소스 교체 가이드](docs/RESOURCES.md): 그림·맵·주인공을 바꾸는 방법
- [원래 구조와 바뀐 점](docs/MIGRATION.md): 원래 무엇이었고 무엇으로 바뀌었는지
- [개발 계획](docs/ROADMAP.md)
- [온라인 기능 결정 문서](docs/ONLINE.md): 온라인으로 만들 때의 선택지와 권하는 순서
- [출처](docs/CREDITS.md)

## 출처

엔진은 LostMyCode의 [RedStoneJS](https://github.com/LostMyCode/redstone-js)(MIT) 코드를 바탕으로 합니다.
카메라·입력 처리 코드를 그대로 쓰고, 맵 렌더링과 이동은 같은 구조로 새로 작성했습니다.
리소스는 모두 새로 만든 것을 사용합니다.
