# 보석 이야기

브라우저에서 바로 즐기는 2D 쿼터뷰 RPG입니다.
지금은 임시 그래픽으로 만든 맵 "초록 들판"을 주인공이 돌아다닐 수 있는 첫 단계입니다.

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

- 이동: 방향키
- 마우스: 화면을 누른 채로 있으면 그 방향으로 이동
- 공격: 몬스터를 클릭하면 다가가서 계속 공격 (궁수는 화살). 땅을 누르면 공격을 멈춤
- 스킬: Q W E (R A S D F는 빈 칸). 화면 아래 스킬 칸을 클릭해도 됨. 대상이 없으면 가장 가까운 몬스터에게 사용
- 직업 변경: 화면 오른쪽 위 **직업 변경** 버튼 (모험가·전사·궁수·세공사). 고른 직업과 레벨은 다음에 열어도 유지됩니다
- 쓰러지면 잠시 뒤 출발 지점에서 다시 일어납니다

## 폴더 구조

```
jewel/               게임 코드 (진입점 Game.js)
public/resources/    그림·맵 등 리소스 (manifest.json으로 관리)
scripts/             임시 리소스 생성기
docs/                문서
src/                 React 화면 UI
game/ engine/ ...    원래 RedStoneJS 코드 (일부 재사용, 나머지는 지금 불러오지 않음)
```

## 문서

- [리소스 교체 가이드](docs/RESOURCES.md): 그림·맵·주인공을 바꾸는 방법
- [원래 구조와 바뀐 점](docs/MIGRATION.md): 원래 무엇이었고 무엇으로 바뀌었는지
- [개발 계획](docs/ROADMAP.md)
- [출처](docs/CREDITS.md)

## 출처

엔진은 LostMyCode의 [RedStoneJS](https://github.com/LostMyCode/redstone-js)(MIT) 코드를 바탕으로 합니다.
카메라·입력 처리 코드를 그대로 쓰고, 맵 렌더링과 이동은 같은 구조로 새로 작성했습니다.
리소스는 모두 새로 만든 것을 사용합니다.
