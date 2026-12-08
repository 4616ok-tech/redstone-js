# 리소스 교체 가이드

보석 이야기의 그림·맵은 모두 `public/resources/` 폴더에 있고, 게임 코드는 **`manifest.json`에 적힌 이름**으로만 리소스를 찾습니다.
그래서 **코드를 고치지 않고** 파일을 덮어쓰거나 `manifest.json`만 고쳐서 리소스를 바꿀 수 있습니다.

지금 들어 있는 리소스는 전부 `scripts/gen-placeholders.mjs`가 코드로 그린 **임시 리소스**입니다.

```
public/
├── favicon.png                  브라우저 탭 아이콘
└── resources/
    ├── manifest.json            리소스 목록 (게임이 가장 먼저 읽는 파일)
    ├── maps/meadow.tmj          맵 (Tiled 맵 에디터 형식)
    ├── tiles/meadow-tiles.png   바닥 타일 묶음
    ├── objects/*.png            나무·바위·보석 같은 오브젝트
    └── characters/
        ├── <직업>.png           직업별 주인공 스프라이트시트 이미지
        └── <직업>.json          직업별 프레임/애니메이션 정의
                                 (adventurer, warrior, archer, crafter)
```

## 기본 규칙

- **이미지 형식**: 배경이 투명한 PNG
- **좌표 단위**: 픽셀. 맵 한 칸은 가로 64 × 세로 32 (맵 파일의 칸 크기를 바꾸면 그 값을 따릅니다)
- **경로**: `manifest.json`에 적는 경로는 `manifest.json` 위치 기준 상대 경로입니다.
  맵 파일 안의 타일셋 이미지 경로는 맵 파일 위치 기준입니다.
- **바꾼 뒤 확인**: `yarn dev`로 띄워 보세요. 불러오기에 실패하면 화면 왼쪽 위에 원인이 표시되고,
  manifest에 없는 오브젝트처럼 건너뛴 항목은 브라우저 콘솔에 경고로 남습니다.

## manifest.json

```json
{
  "title": "보석 이야기",
  "startMap": "meadow",
  "maps": { "meadow": "maps/meadow.tmj" },
  "defaultJob": "adventurer",
  "jobs": {
    "adventurer": {
      "name": "모험가",
      "spritesheet": "characters/adventurer.json",
      "anchor": [0.5, 0.9],
      "speed": 240,
      "animationSpeed": 0.15
    }
  },
  "objects": {
    "tree": { "image": "objects/tree.png", "anchor": [0.5, 0.94], "blocking": true }
  }
}
```

| 항목 | 뜻 |
|---|---|
| `title` | 브라우저 탭 제목 |
| `startMap` | 처음 들어갈 맵 이름 (`maps`의 이름 중 하나) |
| `maps` | 맵 이름 → 맵 파일(.tmj) 경로 |
| `defaultJob` | 처음 시작할 때의 직업 (`jobs`의 이름 중 하나). 한 번 직업을 바꾸면 그 직업이 브라우저에 저장되어 다음에도 유지됨 |
| `jobs` | 직업 이름 → 직업 정의 (아래 [4. 직업(주인공)](#4-직업주인공) 참고). 2개 이상이면 화면 오른쪽 위에 "직업 변경" 버튼이 생김 |
| `jobs.<직업>.name` | 화면에 보이는 직업 이름 |
| `jobs.<직업>.spritesheet` | 스프라이트시트 JSON 경로 |
| `jobs.<직업>.anchor` | 이미지에서 "발이 닿는 점"의 위치. `[가로, 세로]`, 0~1 비율 (`[0.5, 1]`이면 아래쪽 가운데) |
| `jobs.<직업>.speed` | 이동 속도 (초당 픽셀) |
| `jobs.<직업>.animationSpeed` | 애니메이션 속도. 화면 1프레임마다 넘어가는 장 수 (0.15 ≈ 60fps에서 초당 9장) |
| `objects` | 오브젝트 종류 이름 → 정의 (아래 [3. 오브젝트](#3-오브젝트) 참고) |

---

## 1. 바닥 타일

**파일**: `tiles/meadow-tiles.png`. 64×32 타일 8개가 4열 2행으로 붙어 있는 이미지입니다.
타일 번호는 왼쪽 위부터 오른쪽으로 0, 1, 2, … 순서입니다.

| 번호 | 이름 | 비고 |
|---|---|---|
| 0 | 풀 | |
| 1 | 밝은 풀 | |
| 2 | 꽃 핀 풀 | |
| 3 | 흙길 | |
| 4 | 물 | **지나갈 수 없음** (`blocked`) |
| 5 | 모래 | |
| 6 | 돌바닥 | |
| 7 | 짙은 풀 | |

**가장 쉬운 교체**: 같은 크기(256×64)와 같은 배치로 그린 PNG로 덮어쓰면 끝입니다.

**타일 종류를 늘리거나 크기를 바꿀 때**:
1. 이미지를 새로 만듭니다(가로로 몇 열인지 정해 두세요).
2. Tiled에서 맵을 열고, 타일셋 속성에서 이미지를 새 파일로 지정합니다.
3. 지나갈 수 없는 타일은 Tiled 타일셋 편집 화면에서 그 타일을 골라 **사용자 속성 `blocked`(bool) = true**를 추가합니다.

타일 이미지가 칸보다 크면(예: 64×64 담장), 칸의 왼쪽 아래에 맞춰 위로 솟게 그려집니다. Tiled에서 보이는 모습과 같습니다.

## 2. 맵

**파일**: `maps/meadow.tmj`. 무료 맵 에디터 [Tiled](https://www.mapeditor.org)(1.10 이상 권장)로 열어서 편집합니다.

**지원하는 범위**
- 직교(Orthogonal) 맵, 고정 크기 (맵 속성 **Infinite 끔**)
- 타일셋은 **맵에 포함(Embed)**, 이미지 한 장짜리 타일셋만 지원
- 타일 레이어 형식은 **CSV** (맵 속성 → Tile Layer Format)
- 그룹 레이어 안의 레이어도 읽습니다
- 타일 뒤집기·회전은 무시합니다

**레이어**
- **타일 레이어**: 위에 있는 레이어가 나중에 그려집니다. 바닥 위에 길·장식 타일을 겹쳐 그릴 수 있습니다.
- **충돌 전용 레이어**: 타일 레이어에 사용자 속성 `collision`(bool) = true를 주면, 화면에 그리지 않고 타일이 놓인 칸을 모두 막힌 칸으로 씁니다.
- **오브젝트 레이어**: 점(Point) 오브젝트를 찍고 **클래스(Class)**(Tiled 1.8 이하는 Type)에 오브젝트 종류 이름(`tree`, `gem_blue` 등)을 적습니다.
  점의 위치가 오브젝트의 "바닥에 닿는 점"이 됩니다.
  - 클래스가 `spawn`인 점은 **출발 지점**입니다. 없으면 맵 한가운데에서 시작합니다.
  - manifest에 없는 이름은 건너뛰고 콘솔에 경고를 남깁니다.

**맵 속성**
- `title`(string): 화면 왼쪽 위에 표시되는 맵 이름

**새 맵 추가**
1. Tiled로 새 맵을 만들어 `maps/` 폴더에 `.tmj`로 저장합니다(위 지원 범위 확인).
2. `manifest.json`의 `maps`에 이름과 경로를 추가합니다.
3. 그 맵에서 시작하려면 `startMap`을 그 이름으로 바꿉니다.

> 맵끼리 이동하는 포털은 아직 없습니다. [개발 계획](ROADMAP.md)의 6단계에서 다룹니다.

## 3. 오브젝트

**파일**: `objects/*.png`, 정의는 `manifest.json`의 `objects`

```json
"tree": { "image": "objects/tree.png", "anchor": [0.5, 0.94], "blocking": true }
```

| 항목 | 뜻 |
|---|---|
| `image` | 이미지 경로 |
| `anchor` | 이미지에서 "바닥에 닿는 점" (`[가로, 세로]`, 0~1 비율). 나무라면 밑동 가운데 |
| `blocking` | true면 오브젝트가 놓인 칸을 지나갈 수 없음 |
| `blockCells` | (선택) 여러 칸을 막을 때. 기준 칸에서의 `[열, 행]` 차이 목록. 예: `[[0,0],[1,0]]`은 기준 칸과 오른쪽 칸 |

- 앞뒤 순서는 기준점의 세로 위치로 자동 정렬됩니다(아래에 있을수록 앞).
- 주인공을 가리는 오브젝트는 자동으로 반투명해집니다.

**새 종류 추가**: PNG를 `objects/`에 넣고 → `manifest.json`의 `objects`에 이름으로 등록하고 → Tiled에서 그 이름으로 점을 찍으면 됩니다.

현재 종류: `tree`(활엽수), `pine`(침엽수), `rock`(바위), `bush`(덤불, 통과 가능), `gem_blue`·`gem_rose`·`gem_green`(보석 덩어리)

## 4. 직업(주인공)

직업마다 스프라이트시트가 하나씩 있습니다. 화면 오른쪽 위 **직업 변경** 버튼으로 바꿀 수 있습니다.

| 이름(key) | 직업 | 모습 | 속도 |
|---|---|---|---|
| `adventurer` | 모험가 | 보라 고깔모자, 파란 옷, 배낭 | 240 |
| `warrior` | 전사 | 강철 투구와 붉은 깃털, 붉은 옷, 방패 | 220 |
| `archer` | 궁수 | 초록 두건, 올리브색 옷, 화살통 | 260 |
| `crafter` | 세공사 | 주황 두건과 고글, 앞치마, 곡괭이 | 240 |

**파일**: `characters/<직업>.png` + `characters/<직업>.json` (PixiJS가 읽는 TexturePacker "JSON Hash" 형식)

현재 이미지 배치 (240×512):
- 한 프레임: 48×64
- **행** = 방향 (위에서부터) `down`, `down-left`, `left`, `up-left`, `up`, `up-right`, `right`, `down-right`
- **열** = 서 있기 1장, 달리기 4장

**가장 쉬운 교체**: 같은 배치로 그린 PNG로 그 직업의 `<직업>.png`를 덮어쓰면 끝입니다.

**다른 크기·장수로 바꿀 때**는 `<직업>.json`도 맞춰야 합니다. 게임이 쓰는 것은 `animations` 항목이고, 이름 규칙은 다음과 같습니다.

```
stand_<방향>   서 있기 (1장 이상)
run_<방향>     달리기 (1장 이상)
<방향> = down, down-left, left, up-left, up, up-right, right, down-right
```

직업마다 16개 애니메이션이 모두 있어야 합니다. 하나라도 없으면 화면에 어느 직업의 어떤 이름이 없는지 표시됩니다.

```json
{
  "frames": {
    "warrior_down_stand": { "frame": { "x": 0, "y": 0, "w": 48, "h": 64 } },
    "warrior_down_run0":  { "frame": { "x": 48, "y": 0, "w": 48, "h": 64 } }
  },
  "animations": {
    "stand_down": ["warrior_down_stand"],
    "run_down": ["warrior_down_run0", "warrior_down_run1", "warrior_down_run2", "warrior_down_run3"]
  },
  "meta": { "image": "warrior.png", "size": { "w": 240, "h": 512 }, "scale": "1" }
}
```

TexturePacker나 Aseprite로 내보내면 `frames`와 `meta`는 자동으로 만들어집니다. 다만 Aseprite는 `animations`를 만들어 주지 않으므로 위 규칙대로 직접 적어 주세요.
크기를 바꿨다면 `manifest.json`의 그 직업 `anchor`도 발 위치에 맞게 조정하세요.

**직업 추가**: 스프라이트시트(PNG + JSON)를 `characters/`에 넣고 → `manifest.json`의 `jobs`에 이름·경로·속도를 추가하면 직업 변경 패널에 바로 나타납니다.
**직업 빼기**: `jobs`에서 지우면 됩니다. 저장된 직업이 없어졌으면 `defaultJob`으로 시작합니다.

## 5. 탭 아이콘

`public/favicon.png`를 덮어쓰면 됩니다(정사각형 PNG, 64×64 권장).

## 6. 임시 리소스 다시 만들기

```bash
yarn gen:placeholders
```

`public/resources/`의 타일·오브젝트·직업별 주인공·맵과 `public/favicon.png`를 **모두 덮어씁니다**.
직접 그린 리소스로 바꾼 뒤에는 실행하지 마세요(`manifest.json`은 건드리지 않습니다).
임시 맵(`meadow.tmj`)의 지형·오브젝트 배치도 이 스크립트가 만든 것이므로, Tiled로 고친 맵이 있다면 마찬가지로 주의하세요.

## 7. 리소스를 다른 서버에 둘 때

리소스 용량이 커져서 저장소 밖(CDN 등)에 두고 싶다면, 빌드할 때 주소를 지정합니다.

```bash
VITE_RESOURCE_BASE=https://cdn.example.com/jewel yarn build
```

그 서버에는 `public/resources/`와 같은 구조로 파일을 올리고, 게임 사이트 주소에서 읽을 수 있도록 CORS를 허용해야 합니다.

## 8. 단일 HTML 파일로 빌드할 때

```bash
yarn build:single
```

`public/resources/`의 모든 파일을 빌드할 때 HTML 안에 넣어서 `dist-single/index.html` 하나로 만듭니다
(JSON·TMJ는 그대로, 이미지·소리는 data URL로. `scripts/embed-resources.js`).
그래서 서버 없이 파일을 바로 열어도 동작합니다.

- 리소스를 바꾼 뒤에는 **다시 빌드해야** 단일 파일에 반영됩니다.
- 넣을 수 있는 형식: `.json` `.tmj` `.png` `.jpg` `.webp` `.gif` `.mp3` `.ogg` `.wav` (그 밖의 형식은 경고를 내고 건너뜀)
- 리소스가 커질수록 HTML 파일도 커집니다(이미지는 원래 크기의 약 1.33배).
- `VITE_RESOURCE_BASE`는 단일 파일 빌드에서는 쓰이지 않습니다.

## 9. 출처 기록

리소스를 바꿀 때마다 [CREDITS.md](CREDITS.md)에 만든 사람·출처·라이선스를 적어 두세요.
외부 자산을 쓴다면 CC0처럼 이용 조건이 분명한 것을 쓰는 것이 안전합니다.
