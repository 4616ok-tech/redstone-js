# 리소스 교체 가이드

보석 이야기의 그림·맵·몬스터·스킬 정의는 모두 `public/resources/` 폴더에 있고, 게임 코드는 **`manifest.json`에 적힌 이름**으로만 리소스를 찾습니다.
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
    ├── characters/
    │   ├── <직업>.png           직업별 주인공 스프라이트시트 이미지
    │   └── <직업>.json          직업별 프레임/애니메이션 정의
    │                            (squire, adventurer, warrior, archer, crafter, chimer,
    │                             공명 모습은 <직업>_resonance)
    ├── monsters/
    │   ├── <몬스터>.png         몬스터 스프라이트시트 이미지
    │   └── <몬스터>.json        몬스터 프레임/애니메이션 정의 (jelly, crab, bat, mushroom, wolf, golem)
    └── effects/
        ├── effects.png          타격·폭발·투사체·회복·레벨 업 이펙트, 데미지 숫자, 상태 이상 아이콘
        └── effects.json         이펙트 프레임/애니메이션 정의
```

### 저장소 안 이미지 위치

| 위치 | 내용 | 배포 |
|---|---|---|
| `public/resources/tiles/` | 바닥 타일 | ✅ |
| `public/resources/objects/` | 나무·바위·덤불·보석 덩어리 | ✅ |
| `public/resources/characters/` | 직업 6종 주인공 (기본·공명 모습) (PNG + JSON) | ✅ |
| `public/resources/monsters/` | 몬스터 6종 (PNG + JSON) | ✅ |
| `public/resources/effects/` | 이펙트·투사체·데미지 숫자·상태 이상 아이콘 (PNG + JSON) | ✅ |
| `public/favicon.png` | 브라우저 탭 아이콘 | ✅ |
| `docs/images/screenshot.png` | README 화면 사진 | ❌ |
| `legacy/public/` | 원래 RedStoneJS의 `card.jpg`, `favicon.ico` (지금은 쓰지 않음) | ❌ |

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
      "animationSpeed": 0.15,
      "stats": { "hp": 120, "cp": 100, "attack": 12 },
      "basicAttack": { "type": "continuous", "shots": 3, "missile": "dagger", "speed": 900, "power": 0.45, "range": 300, "cooldown": 0.8 },
      "skills": ["fan_throw", "shockwave", "first_aid", "quick_toss"],
      "attackFps": 12,
      "triggerFrame": 1
    }
  },
  "objects": {
    "tree": { "image": "objects/tree.png", "anchor": [0.5, 0.94], "blocking": true }
  },
  "growth": { "expPerLevel": 20, "hp": 12, "cp": 2, "attack": 2 },
  "regen": { "hp": 2 },
  "cp": { "perHit": 3, "perHurt": 2, "resonanceMin": 30 },
  "respawnDelay": 2.5,
  "effects": {
    "spritesheet": "effects/effects.json",
    "anims": { "hit": { "frames": ["hit_a", "hit_b"], "fps": 24, "anchor": [0.5, 0.5] } },
    "digits": { "white": "digit_w", "red": "digit_r", "green": "digit_g", "width": 10 }
  },
  "skills": {
    "fan_throw": { "name": "부채 던지기", "type": "continuous", "shots": 7, "missile": "dagger", "speed": 900, "power": 0.5, "range": 300, "cp": 6, "cooldown": 2.5, "color": "#ffd166" }
  },
  "monsters": {
    "jelly": { "name": "초록 젤리", "spritesheet": "monsters/jelly.json", "anchor": [0.5, 0.9], "hp": 40, "attack": 4 }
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
| `jobs.<직업>.stats` | 1레벨 능력치: `hp`, `cp`(최대 CP), `attack`(공격력) |
| `jobs.<직업>.basicAttack` | 기본 공격 (몬스터를 클릭했을 때). 형식은 스킬과 같음. [4. 직업](#4-직업주인공) 참고 |
| `jobs.<직업>.attackFps`, `triggerFrame` | 공격 동작 속도, 발사 프레임 |
| `jobs.<직업>.skills` | 스킬 이름 목록. 새로 시작하면 Q 칸부터 순서대로 들어감 (단축 칸은 끌어다 놓아 바꿀 수 있음) |
| `objects` | 오브젝트 종류 이름 → 정의 (아래 [3. 오브젝트](#3-오브젝트) 참고) |
| `growth` | 레벨 업: `expPerLevel`(다음 레벨까지 경험치 = 이 값 × 현재 레벨), 레벨마다 오르는 `hp` `cp` `attack` |
| `regen` | 초당 자연 회복량 `hp` (CP 는 저절로 차지 않음) |
| `cp` | CP: `perHit`(기본 공격이 맞을 때. 여러 발(`shots`)·여러 번(`hits`) 때리는 기본 공격은 한 발·한 번에 나눠서, 한 번 휘두르면 `perHit`), `perHurt`(몬스터에게 맞을 때), `resonanceMin`(보석 공명에 필요한 CP) |
| `combat` | 원소(`elements`), 저항 한계, 상태 이상(`status`)과 계열, 균열타, 히트스톱·흰 번쩍임. [원소와 상태 이상](#원소와-상태-이상) 참고 |
| `respawnDelay` | 주인공이 쓰러진 뒤 출발 지점에서 다시 일어나기까지 걸리는 시간(초) |
| `effects` | 이펙트 그림과 데미지 숫자 (아래 [이펙트](#이펙트) 참고) |
| `skills` | 스킬 이름 → 정의 (아래 [6. 스킬](#6-스킬) 참고) |
| `monsters` | 몬스터 종류 이름 → 정의 (아래 [5. 몬스터](#5-몬스터) 참고) |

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
  - 클래스가 `manifest.json`의 `monsters`에 있는 이름이면 **몬스터 출현 위치**입니다([5. 몬스터](#5-몬스터)).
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
| `squire` | 견습기사 | 눈 구멍 투구와 푸른 깃털, 파란 겉옷, 망토, 창 | 220 |
| `adventurer` | 모험가 | 보라 고깔모자, 파란 옷, 배낭 | 240 |
| `warrior` | 전사 | 강철 투구와 붉은 깃털, 붉은 옷, 방패 | 220 |
| `archer` | 궁수 | 초록 두건, 올리브색 옷, 화살통 | 260 |
| `crafter` | 세공사 | 주황 두건과 고글, 앞치마, 곡괭이 | 240 |
| `chimer` | 종술사 | 금빛 머리띠와 물빛 보석, 청록 옷과 하늘색 덧옷, 등에 작은 종 | 240 |

**파일**: `characters/<직업>.png` + `characters/<직업>.json` (PixiJS가 읽는 TexturePacker "JSON Hash" 형식)

현재 이미지 배치 (432×512):
- 한 프레임: 48×64
- **행** = 방향 (위에서부터) `down`, `down-left`, `left`, `up-left`, `up`, `up-right`, `right`, `down-right`
- **열** = 서 있기 1장, 달리기 4장, 공격 4장 (공격은 뒤로 젖힘 → 내지름 → 뻗은 채 → 돌아옴)

**가장 쉬운 교체**: 같은 배치로 그린 PNG로 그 직업의 `<직업>.png`를 덮어쓰면 끝입니다.

**다른 크기·장수로 바꿀 때**는 `<직업>.json`도 맞춰야 합니다. 게임이 쓰는 것은 `animations` 항목이고, 이름 규칙은 다음과 같습니다.

```
stand_<방향>   서 있기 (1장 이상)
run_<방향>     달리기 (1장 이상)
attack_<방향>  공격 (없어도 됨. 없으면 서 있기 그림으로 대신함)
<방향> = down, down-left, left, up-left, up, up-right, right, down-right
```

직업마다 서 있기·달리기 16개 애니메이션이 모두 있어야 합니다. 하나라도 없으면 화면에 어느 직업의 어떤 이름이 없는지 표시됩니다.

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

### 능력치·공격·스킬

| 직업 | HP | CP | 공격력 | 기본 공격 | 스킬 (Q / W / E / R) |
|---|---|---|---|---|---|
| 견습기사 | 175 | 100 | 13 (방어 4) | 창으로 1번 찌르기 (사거리 85) | 돌격 찌르기 / 창 휘두르기 / 수호 태세 / 응급 처치 |
| 모험가 | 120 | 100 | 12 | 단검 3개 던지기 | 부채 던지기 / 충격파 / 응급 처치 |
| 전사 | 160 | 100 | 14 | 칼로 2번 베기 | 회전 베기 / 방패 밀치기 / 응급 처치 |
| 궁수 | 100 | 100 | 11 | 화살 1발 | 쌍화살 / 화살 소나기 / 응급 처치 |
| 세공사 | 110 | 100 | 11 | 보석 2개 던지기 | 보석 던지기 / 수정 폭발 / 응급 처치 |
| 종술사 | 120 | 100 | 11 | 음파 1발 (사거리 260) | 울림 파동 / 메아리 / 맑은 종소리 / 응급 처치 |

견습기사의 공명 모습은 **서약**입니다(금빛 망토). 스킬은 빛의 창 / 심판의 창 / 서약의 방벽 / 응급 처치입니다.
종술사의 공명 모습: **여운** — 울림 폭풍 / 겹메아리 / 여운의 종 (R 은 응급 처치).
`type: "buff"` 스킬(수호 태세, 서약의 방벽, 맑은 종소리, 여운의 종)은 `duration` 초 동안 `stats`만큼 능력치를 올립니다. `attackRate`는 공격력 % 증가이고, `attackSpeed`·`cpGain`은 %입니다. 스킬 레벨마다 10%씩 더 오릅니다.
버프가 걸려 있는 동안은 HUD의 레벨 옆에 이름과 남은 초가 보입니다.

**공격 흐름** (엔진 원작 코드 `game/Player.js`, `game/actor/Actor.js`, `game/skill/*`의 방식을 옮김):
몬스터를 누르면 사거리까지 다가가서 **공격 동작**을 시작하고, 동작의 **발사 프레임**(`triggerFrame`)에 스킬이 실행됩니다.
투사체는 대상을 따라 날아가 닿는 순간 맞고, 맞은 자리에 타격 이펙트와 데미지 숫자가 나옵니다.

| 항목 | 뜻 |
|---|---|
| `attackFps` | 공격 동작 속도 (초당 장 수) |
| `triggerFrame` | 공격 동작에서 실제로 발사·타격하는 프레임 번호 (0부터) |
| `basicAttack` | 기본 공격. 형식은 스킬과 같음 ([6. 스킬](#6-스킬)의 `continuous`, `melee` 등). `cooldown`은 공격 간격(초) |

레벨과 경험치는 직업과 상관없이 이어지고, 전체 저장(`localStorage`의 `jewel_save`)에 들어갑니다.
직업을 바꾸면 HP는 바꾸기 전과 같은 비율로 유지되고, CP 는 그대로입니다.

직업을 바꾸면 무기도 정리됩니다 (`ItemActions.fitWeaponsToJob`).
- 새 직업이 쓸 수 없는 무기(무기1·2 칸)는 가방으로 옮깁니다.
  가방이 가득 차면 가방에 있는 맞는 무기와 자리를 맞바꾸고, 맞는 무기도 없으면 그대로 둡니다(안내가 뜹니다).
- 무기1 칸이 비면 가방에서 가장 좋은 맞는 무기를 장착합니다 (필요 레벨 → 공격력 순).
- 처음 고른 직업은 시작 무기(`jobs.<직업>.startItems`)를 한 번 받습니다.
  가방에 자리가 없어도 무기1 칸이 비어 있으면 바로 장착합니다. 그래도 못 받으면 다음에 그 직업을 고를 때 다시 받습니다.
- 무기2 칸을 비웠으면 무기 칸은 1로 돌아갑니다.

## 5. 몬스터

| 이름(key) | 몬스터 | 특징 | 사는 곳 | HP | 공격 | 경험치 | 저항 | 상태 저항 |
|---|---|---|---|---|---|---|---|---|
| `jelly` | 초록 젤리 | 느림. 먼저 공격하지 않음 | 광장 주변 | 40 | 4 | 5 | 불 −25 | — |
| `crab` | 돌껍질 게 | 단단하고 느림 | 연못가 모래밭 | 90 | 8 | 12 | 얼음 25, 번개 −25 | 약화 25 |
| `bat` | 보석 박쥐 | 약하지만 빠름. 날아서 물·나무 위로도 다님 | 들판·숲 | 30 | 5 | 8 | 번개 25, 독 −25 | — |
| `mushroom` | 가시 버섯 | 느리고 단단함 | 그늘 숲 | 140 | 14 | 22 | 불 −50, 독 50 | — |
| `wolf` | 이끼 늑대 | 빠름 | 그늘 숲 | 200 | 20 | 35 | 불 −25, 얼음 25 | 행동 제한 25 |
| `golem` | 수정 골렘 | 우두머리 | 그늘 숲 | 2500 | 45 | 600 | 불 25, 얼음 −25, 번개 25, 독 50 | 행동 제한 50, 약화 25 |

**파일**: `monsters/<몬스터>.png` + `monsters/<몬스터>.json` (직업과 같은 JSON Hash 형식)

- 그림은 **오른쪽을 보는 모습**으로 그립니다. 왼쪽으로 갈 때는 게임이 좌우를 뒤집습니다.
- 필요한 애니메이션: `idle`(가만히), `move`(이동). 지금 임시 그림은 각각 4장
- `die`(쓰러짐)는 없어도 됩니다. 있으면 한 번 재생하고 1.2초 동안 그 자리에 남았다가 사라지고, 없으면 바로 흐려지며 사라집니다.
- 프레임 크기는 자유입니다(지금: 젤리 48×40, 게 56×40, 박쥐 48×48). 크기를 바꾸면 `anchor`를 발(그림자) 위치에 맞추세요.

**출현 위치**: 맵(.tmj)의 오브젝트 레이어에 **점(Point) 오브젝트**를 찍고 **클래스(Class)**(Tiled 1.8 이하는 Type)에 몬스터 이름(`jelly` 등)을 적습니다.
점 하나에 한 마리가 나타나고, 그 주변(반경 120px)을 돌아다닙니다. 주인공을 쫓다가 처음 자리에서 500px 넘게 멀어지면 돌아가면서 HP를 회복합니다.

`monsters.<몬스터>` 항목:

| 항목 | 뜻 |
|---|---|
| `name` | 화면에 보이는 이름 |
| `spritesheet`, `anchor` | 스프라이트시트 JSON 경로, 발 위치 (직업과 같음) |
| `hp`, `attack` | 체력, 공격력 (주는 데미지 = 공격력 × 0.85~1.15) |
| `speed` | 쫓을 때 이동 속도 (초당 픽셀). 돌아다닐 때는 절반 |
| `aggressive` | `false`면 먼저 공격하지 않고, 맞으면 쫓아옴 (기본 `true`) |
| `flying` | `true`면 막힌 칸을 무시하고 날아다님 |
| `aggroRange` | 이 거리 안에 주인공이 들어오면 쫓아옴 |
| `attackRange`, `attackCooldown` | 공격 거리(픽셀), 공격 간격(초) |
| `exp` | 쓰러뜨렸을 때 주는 경험치 |
| `respawn` | 쓰러진 뒤 다시 나타나기까지 걸리는 시간(초) |
| `resist` | 원소 → 저항 %. 예: `{"fire": -25, "ice": 25}`. −100~75로 자름. 음수는 약점(피해가 늚). 없는 원소(물리 포함)는 0 |
| `statusResist` | 상태 이상 계열(`control`·`weaken`·`erosion`) → %. 0~90. 걸릴 확률과 지속 시간을 둘 다 줄임 |

**몬스터 추가**: 스프라이트시트를 `monsters/`에 넣고 → `manifest.json`의 `monsters`에 추가 → 맵에 그 이름으로 점을 찍으면 됩니다.

## 6. 스킬

스킬은 `manifest.json`의 `skills`에 적습니다. 그림은 `effects`의 이펙트 이름으로 고릅니다([이펙트](#이펙트)).
직업의 `skills` 목록에 이름을 넣으면 새로 시작할 때 Q 칸부터 들어갑니다. 스킬 창(K)에서 끌어다 단축 칸 Q W E R A S D F 에 놓을 수도 있습니다.
보석 공명 중에는 `resonance.skills` 의 같은 순서 스킬로 바뀝니다.

| 이름(key) | 스킬 | 종류 | 효과 | CP | 재사용 |
|---|---|---|---|---|---|
| `fan_throw` | 부채 던지기 | continuous | 단검 7개를 부채꼴로 던짐, 각 ×0.5 | 6 | 2.5초 |
| `shockwave` | 충격파 | explosion | 대상 주변 반경 90에 ×1.5, 화면 흔들림 | 8 | 4초 |
| `whirl` | 회전 베기 | self_area | 자기 주변 반경 110에 ×1.4 | 8 | 3초 |
| `shield_bash` | 방패 밀치기 | melee | ×2.2, 60px 밀어냄 | 6 | 4초 |
| `twin_arrow` | 쌍화살 | continuous | 화살 2발, 각 ×0.9 | 5 | 1.5초 |
| `arrow_shower` | 화살 소나기 | rain | 대상 주변에 1.5초 동안 화살이 쏟아짐, 한 발에 ×0.5 | 12 | 6초 |
| `gem_throw` | 보석 던지기 | continuous | 보석 3개, 각 ×0.7 | 6 | 2초 |
| `crystal_burst` | 수정 폭발 | explosion | 수정이 떨어져 반경 100에 ×1.8, 화면 흔들림 | 14 | 6초 |
| `first_aid` | 응급 처치 | heal | 최대 HP의 30% 회복 | 15 | 10초 |
| `ring_wave` | 울림 파동 | self_area | 자기 주변 반경 115에 ×1.3, 30px 밀어냄 | 8 | 3.5초 |
| `echo_burst` | 메아리 | explosion | 0.2초 뒤 대상 주변 반경 95에 ×1.6 | 10 | 5초 |
| `clear_chime` | 맑은 종소리 | buff | 10초 동안 공격 속도 +15%, CP 충전 +20% | 10 | 18초 |
| `toll_storm` | 울림 폭풍 | self_area | 자기 주변 반경 135에 ×1.7, 40px 밀어냄 | 12 | 4초 |
| `echo_rain` | 겹메아리 | rain | 대상 주변에 1.5초 동안 종소리가 쏟아짐, 한 번에 ×0.8 | 25 | 6초 |
| `lingering_chime` | 여운의 종 | buff | 10초 동안 공격 속도 +20%, CP 충전 +30%, HP 회복 +3 | 14 | 18초 |

데미지 = 주인공 공격력 × `power` × 0.85~1.15

**종류(`type`)** — 앞의 넷은 엔진 원작 코드 `game/skill/ActiveSkill.js`의 종류를 옮긴 것입니다(`jewel/skill/ActiveSkill.js`).

| 종류 | 원작 코드 | 동작 | 쓰는 항목 |
|---|---|---|---|
| `continuous` | `SKILL_TYPE_BIT_GLIDER` | 발사 프레임에 투사체 `shots`발을 공격 방향의 수직으로 20px 간격 벌려 동시에 던짐 | `shots`, `missile`, `speed`, `power`, `hitEffect` |
| (투사체) | `SKILL_TYPE_SPECIAL_MISSILE` | 대상을 따라 날아가다 더 가까워지지 않으면 맞음 | — |
| `explosion` | `SKILL_TYPE_EXPLOSION_DEPEND_ON_IMAGE` | 발사 프레임 → `castingTime`초 뒤 폭발 그림, 그림의 데미지 프레임에 범위 타격 | `effect`, `radius`, `power`, `castingTime`, `shake` |
| `rain` | `SKILL_TYPE_WATER_FALL` | 대상 둘레에 `strikes`번 떨어진 뒤, `duration`초 동안 1/60초마다 `1/(period+1)` 확률로 범위 안 무작위 위치에 떨어짐. 한 번에 반경 `strikeRadius` | `effect`, `radius`, `strikes`, `strikeRadius`, `duration`, `period`, `power` |
| `melee` | (추가) | 발사 프레임에 대상을 `hits`번 때림 | `hits`, `power`, `knockback`, `hitEffect`, `shake` |
| `self_area` | (추가) | 자기 주변 범위를 때림 | `effect`, `radius`, `power`, `hitEffect`, `shake` |
| `heal` | (추가) | 최대 HP × `heal` 만큼 회복 | `effect`, `heal` |
| `buff` | (추가) | `duration`초 동안 `stats`만큼 능력치를 올림 (`attackRate`는 공격력 %, `attackSpeed`·`cpGain`은 %) | `effect`, `tint`, `stats`, `duration` |

공통 항목: `name`(화면 이름), `range`(사거리, 멀면 다가간 뒤 사용), `cp`(쓰는 CP), `cooldown`(초), `sound`(효과음 이름), `color`(스킬 칸 테두리 색), `knockback`(밀어내는 거리 px), `shake`(화면 흔들림 세기 px)

| 항목 | 뜻 |
|---|---|
| `element` | 피해 원소: `physical`(물리, 없으면 이것)·`fire`·`ice`·`lightning`·`poison`. [원소와 상태 이상](#원소와-상태-이상) 참고 |
| `status` | 맞힐 때 거는 상태 이상: `{"type": "slow", "chance": 100, "time": 2, "power": 30}`. `chance`는 맞을 때마다의 확률(%), `time`은 초, `power`는 종류마다 뜻이 다름(기절·빙결에는 없음) |
| `cpGainOnHit` | 맞히면 얻는 CP. **한 번 시전에 처음 맞힐 때 한 번만** (여러 마리·여러 발이어도). CP 충전 %가 더해짐 |

대상을 고르지 않고 스킬을 쓰면 사거리 안팎의 가장 가까운 몬스터를 자동으로 고릅니다.

### 원소와 상태 이상

`manifest.json`의 `combat` 블록에 적습니다(`jewel/Combat.js`, `jewel/Monster.js`).

**원소** (`combat.elements`, 이름 → `name` 화면 이름, `color` 스킬 창 글자색, `digits` 데미지 숫자 색 이름)

| 원소 | 이름 | 데미지 숫자 |
|---|---|---|
| `physical` | 물리 (`element`가 없거나 모르는 이름이면 물리. 기본 공격은 모두 물리) | 하양, 치명타는 노랑 |
| `fire` | 불 | 주황 |
| `ice` | 얼음 | 파랑 |
| `lightning` | 번개 | 하늘색 |
| `poison` | 독 | 보라 |

원소 치명타는 같은 색으로 크게(×1.4) 나옵니다. 균열타는 흰 테두리의 빨강·진홍 숫자(위 `#ff4d4d`, 아래 `#9c0a0a`)입니다.

**피해 계산** (순서대로)
1. 피해 = 공격력 × `power` × 0.85~1.15, 치명타면 ×1.5
2. 원소 저항: × (1 − 저항/100). 저항은 `resistFloor`(−100)~`resistCap`(75)로 자름
3. 방어 약화: × (1 + 세기/100). 스킬로 빙결을 깨는 타격이면 × (1 + `breakBonus`/100)
4. `max(1, 반올림)` 한 뒤 균열타 피해를 더함 (균열타는 저항·약화를 받지 않음). 숫자는 합계 하나

**상태 이상** (`combat.status`, 3계열·6종)

| 계열 | 종류 | 이름 | 효과 | `power` (상한) | 겹칠 때 |
|---|---|---|---|---|---|
| 행동 제한 `control` | `stun` | 기절 | 움직이지도 공격하지도 못함. 서 있는 그림 | — | 남은 시간과 새 시간 중 긴 쪽 |
| 행동 제한 `control` | `freeze` | 빙결 | 아무것도 못 함. 그림이 멈춤. **스킬에 맞으면 깨지고 그 타격은 +30%** (기본 공격으로는 안 깨짐) | — | 긴 쪽 |
| 약화 `weaken` | `slow` | 둔화 | 이동 속도·공격 간격 충전·애니메이션 속도 × (1 − p/100) | % (60) | 센 것 하나만: 세기가 크면 바꿈(시간도 새로), 같으면 시간만 긴 쪽, 작으면 무시 |
| 약화 `weaken` | `armor_down` | 방어 약화 | 받는 피해 × (1 + p/100). 지속 피해에도 | % (50) | 둔화와 같음 |
| 약화 `weaken` | `attack_down` | 공격 약화 | 주는 피해 × (1 − p/100) | % (50) | 둔화와 같음 |
| 침식 `erosion` | `poison` | 중독 | `tick`(0.5초)마다 독 원소 지속 피해. 겹마다 `round(time/0.5)`번 | 겹 하나의 초당 % (맞힌 피해 기준) | 겹침, 최대 `maxStacks`(5)겹. 가득 차면 남은 횟수가 가장 적은 겹을 바꿈 |

- `combat.status.<종류>` 항목: `name`, `family`(계열), `color`(이름 글자·HUD 색), `tint`(몬스터 덧칠 색), `maxPower`(세기 상한), `clearedBy`(이 약화를 지우는 버프 능력치), 중독만 `element`·`tick`·`maxStacks`, 빙결만 `breakBonus`(깨는 타격의 추가 피해 %)·`breakColor`.
- **계열 저항**: 몬스터의 `statusResist`(0~`statusResistCap` 90)는 **두 번** 듭니다. 걸릴 확률 = `chance` × (1 − 저항/100), 지속 시간 = `time` × (1 − 저항/100). 세기는 줄이지 않습니다.
- **중독**: 한 박자 피해 = `max(1, round(모든 겹의 초당 피해 합 × 0.5 × (1 − 독 저항/100) × (1 + 방어 약화/100)))`. 원소 저항이 지속 피해에도 듭니다. 치명타·균열타·밀어내기·CP·흰 번쩍임·히트스톱은 없고, 숫자는 독 색으로 작게 나옵니다. 지속 피해로 쓰러져도 보통 처치와 같습니다.
- **빙결이 깨지는 때**: **스킬**에 맞을 때 피해를 주기 **전에** 깨지고, 그 타격의 피해가 `breakBonus`(30)% 늘며 "깨짐!" 글자(`breakColor`, 얼음 숫자 색)가 뜹니다. 그 스킬이 다시 빙결을 걸 수 있습니다. 기본 공격과 지속 피해로는 깨지지 않으므로, 기본 공격을 계속해도 빙결은 정한 시간만큼 갑니다.
- 쓰러뜨린 공격은 상태 이상을 걸지 않습니다. 쓰러짐·다시 나타남·집으로 돌아가기 시작에 모두 사라지고, 돌아가는 중에는 걸리지 않습니다.
- 처음 걸릴 때 머리 위에 이름 글자가 뜨고, 체력 막대 위에 아이콘(`status_<종류>`)이 붙습니다. 대상·우두머리 HUD에 이름과 남은 초가 나옵니다.
- **주인공 약화**: 주인공은 약화 3종만 받습니다(둔화: 이동·공격 속도 −p%, 방어 약화: 방어력 × (1 − p/100), 공격 약화: 공격력 −p%). 직업을 바꿔도 남고, 쓰러지면 지워집니다. 지금은 주인공에게 약화를 거는 몬스터가 없습니다.

**버프 규칙**
- **같은 칸 짝 버프**: 같은 단축 칸의 기본·공명 짝 버프(수호 태세 ↔ 서약의 방벽, 맑은 종소리 ↔ 여운의 종)는 하나만 켜집니다. 하나를 쓰면 짝이 꺼집니다. 다른 칸의 버프끼리는 함께 켜집니다.
- **버프가 약화를 지움**: 버프 능력치 중 0보다 큰 것이 약화의 `clearedBy`에 있으면 그 약화를 지웁니다(공격 약화 ← `attack`·`attackRate`, 방어 약화 ← `defense`, 둔화 ← `speed`·`attackSpeed`).

**균열타** (`combat.crack`)
- 직접 타격(기본 공격·스킬)마다 주인공의 균열타 확률(`chance` 2%, 상한 `maxChance` 20%)로 터집니다. 지속 피해에는 없습니다.
- 더하는 피해 = 맞기 전 현재 HP × `rate`(15)%. 우두머리는 최대 HP × `bossCap`(3)%가 상한.
- 숫자는 균열타 색으로 크게, 위에 "균열!" 글자(`color` `#ff4d4d`, 1초). 캐릭터 창·가방 창 능력치에 "균열타 2%"가 나옵니다.

**히트스톱과 흰 번쩍임** (`combat.hitStop`, `combat.hitFlash`)
- 주인공 공격이 치명타면 `crit`(0.05)초, 균열타면 `crack`(0.08)초 게임 시간을 멈춥니다. `hit`을 0보다 크게 두면 보통 타격도 멈춥니다(기본 0).
- 멈춘 동안과 끝난 뒤 `gap`(0.12)초 동안은 새로 멈추지 않습니다. `rain`의 낙하 타격, 지속 피해, 몬스터가 주인공을 때릴 때는 멈추지 않습니다.
- 멈춘 동안에도 카메라·화면 흔들림·맵 이동의 어두워짐·그리기는 계속됩니다.
- 맞은 몬스터는 `hitFlash`(0.08)초 동안 흰 실루엣이 됩니다. 지속 피해는 번쩍이지 않습니다.

**공격 스킬의 원소·상태 이상**

| 직업 | 모습 | key | 스킬 | 원소 | 상태 | 확률 | 시간 | 세기 |
|---|---|---|---|---|---|---|---|---|
| 견습기사 | 기본 | `charge_thrust` | 돌격 찌르기 | 물리 | 기절 | 35 | 1 | — |
| 견습기사 | 기본 | `spear_sweep` | 창 휘두르기 | 물리 | 둔화 | 100 | 2 | 30 |
| 견습기사 | 서약 | `light_lance` | 빛의 창 | 번개 | 기절 | 40 | 1 | — |
| 견습기사 | 서약 | `oath_judgment` | 심판의 창 | 불 | 방어 약화 | 100 | 4 | 25 |
| 모험가 | 기본 | `fan_throw` | 부채 던지기 | 독 | 중독 | 40 | 3 | 10 |
| 모험가 | 기본 | `shockwave` | 충격파 | 물리 | 둔화 | 100 | 2 | 30 |
| 모험가 | 질풍 | `gale_blades` | 질풍 칼날 | 독 | 중독 | 50 | 3 | 10 |
| 모험가 | 질풍 | `cyclone` | 회오리 | 물리 | 공격 약화 | 60 | 4 | 20 |
| 전사 | 기본 | `whirl` | 회전 베기 | 물리 | 공격 약화 | 50 | 3 | 20 |
| 전사 | 기본 | `shield_bash` | 방패 밀치기 | 물리 | 기절 | 100 | 1.5 | — |
| 전사 | 강철 | `earth_split` | 대지 가르기 | 불 | 방어 약화 | 100 | 4 | 25 |
| 전사 | 강철 | `steel_whirl` | 강철 회전 | 불 | 방어 약화 | 60 | 3 | 20 |
| 궁수 | 기본 | `twin_arrow` | 쌍화살 | 물리 | 둔화 | 40 | 2 | 30 |
| 궁수 | 기본 | `arrow_shower` | 화살 소나기 | 독 | 중독 | 35 | 3 | 10 |
| 궁수 | 별빛 | `star_volley` | 별빛 화살 | 번개 | 기절 | 15 | 1 | — |
| 궁수 | 별빛 | `meteor_rain` | 유성우 | 불 | 방어 약화 | 40 | 3 | 20 |
| 세공사 | 기본 | `gem_throw` | 보석 던지기 | 얼음 | 둔화 | 40 | 2 | 30 |
| 세공사 | 기본 | `crystal_burst` | 수정 폭발 | 얼음 | 빙결 | 100 | 2.5 | — |
| 세공사 | 수정 | `crystal_rain` | 수정 비 | 얼음 | 둔화 | 50 | 2 | 30 |
| 세공사 | 수정 | `grand_burst` | 대폭발 | 불 | 방어 약화 | 100 | 4 | 30 |
| 종술사 | 기본 | `ring_wave` | 울림 파동 | 번개 | 기절 | 30 | 1 | — |
| 종술사 | 기본 | `echo_burst` | 메아리 | 번개 | 공격 약화 | 100 | 4 | 25 |
| 종술사 | 여운 | `toll_storm` | 울림 폭풍 | 번개 | 기절 | 40 | 1.2 | — |
| 종술사 | 여운 | `echo_rain` | 겹메아리 | 얼음 | 둔화 | 50 | 2 | 30 |

버프와 응급 처치에는 원소·상태 이상이 없습니다. 빙결은 한 번만 때리는 폭발 스킬에만 붙입니다(여러 번 때리는 스킬은 다음 타격에 바로 깨지므로).

**CP를 버는 스킬** — `cp` 0, `cpGainOnHit` 6~8, 물리, 상태 이상 없음. 스킬 레벨은 위력만 올립니다.
직업의 `skills`와 `resonance.skills` **둘 다 맨 끝**에 같은 key를 넣어, 두 모습에서 같은 칸·같은 스킬입니다.

| 직업 | key | 스킬 | 종류 | 위력 | 맞히면 CP | 재사용 |
|---|---|---|---|---|---|---|
| 견습기사 | `rally_thrust` | 기합 찌르기 | melee 1번 | ×0.9 | +7 | 2.5초 |
| 모험가 | `quick_toss` | 재빠른 던지기 | continuous 1 | ×0.9 | +6 | 2초 |
| 전사 | `spirit_cut` | 기세 베기 | melee 1번 | ×1 | +8 | 2.5초 |
| 궁수 | `focus_shot` | 집중 사격 | continuous 1 | ×1 | +7 | 2.5초 |
| 세공사 | `spark_gem` | 반짝 보석 | continuous 1 | ×0.9 | +7 | 2.5초 |
| 종술사 | `tap_bell` | 가벼운 종 | continuous 1 | ×0.9 | +7 | 2.5초 |

**센 스킬** — 직업마다 공명 모습 공격 스킬 중 CP가 큰 쪽(`oath_judgment` 25, `cyclone` 25, `steel_whirl` 25, `meteor_rain` 28, `grand_burst` 30, `echo_rain` 25)은 CP 25 이상을 씁니다.

새 게임이나 직업을 고를 때 CP 스킬은 견습기사·종술사는 A, 나머지는 R 칸에 들어갑니다.
**예전 저장**을 불러오면 단축 칸은 저장된 그대로입니다. 새 스킬은 스킬 창(K)에서 끌어다 놓거나 직업을 다시 고르면 들어갑니다.
스킬 창(K)의 설명 줄 아래에 원소(원소 색)와 상태 이상·CP 글이 나옵니다.

### 이펙트

**파일**: `effects/effects.png` + `effects/effects.json` (애니메이션 이름은 JSON의 `animations`)

`manifest.json`의 `effects.anims`에서 이펙트 이름 → 그림을 정합니다.

| 항목 | 뜻 |
|---|---|
| `frames` | 스프라이트시트의 애니메이션 이름. 여러 개면 맞을 때마다 무작위로 하나 (`hit`) |
| `fps` | 초당 장 수 |
| `anchor` | 그림에서 기준점 위치 (폭발은 바닥에 닿는 점) |
| `damageFrame` | 이 프레임에 범위 데미지 (`explosion`, `rain`) |
| `spin` | 투사체가 날아가며 돎 (보석) |

| 이펙트 | 그림 |
|---|---|
| `hit` | 타격 불꽃 2종 (6장) |
| `dagger`, `arrow`, `gem`, `lance`, `wave` | 투사체 (오른쪽을 향한 한 장, 날아가는 방향으로 돌려 그림). `lance`는 빛의 창, `wave`는 음파 |
| `crystal_explosion` | 수정이 떨어져 터짐 (10장, 3번째에 데미지) |
| `shock` | 땅을 따라 퍼지는 충격파 (8장) |
| `whirl` | 회전 칼바람 (8장) |
| `rain_hit` | 화살 한 발이 꽂힘 (6장) |
| `heal`, `levelup` | 회복, 레벨 업 |
| `guard` | 몸을 감싸는 방패막이 (8장, 흰빛이라 스킬의 `tint`로 색을 바꿈) |
| `chime` | 바닥에 퍼지는 종소리 고리 2겹과 떠오르는 점 (8장, 2번째에 데미지, 흰색이라 스킬의 `tint`로 색을 입힘) |

**데미지 숫자**: `effects.digits`의 `white`(몬스터가 받은 데미지), `yellow`(치명타), `red`(주인공이 받은 데미지), `green`(회복), `fire`·`ice`·`lightning`·`poison`(원소 데미지), `crack`(균열타, 흰 테두리)은 숫자 그림 이름 앞부분입니다(`digit_w0`~`digit_w9` 등). `width`는 한 글자 간격(px). 지속 피해(중독) 숫자는 작게(×0.8) 나옵니다.
**상태 이상 아이콘**: `status_<종류>`(`status_freeze` 등 6개, 10×10) 한 장씩. 몬스터 체력 막대 위에 붙습니다.
숫자는 엔진 원작 코드 `game/RS_HitEffect.js`처럼 크게(280%) 튀어나왔다가 줄어들고, 82프레임 동안 위로 떠오르다 사라집니다(`jewel/HitEffect.js`).

## 7. 탭 아이콘

`public/favicon.png`를 덮어쓰면 됩니다(정사각형 PNG, 64×64 권장).

## 8. 임시 리소스 다시 만들기

```bash
yarn gen:placeholders
```

`public/resources/`의 타일·오브젝트·직업별 주인공·마을 사람·몬스터·아이템 아이콘·맵·효과음·배경음 악보와 `public/favicon.png`를 **모두 덮어씁니다**.
직접 그린 리소스로 바꾼 뒤에는 실행하지 마세요(`manifest.json`은 건드리지 않습니다).
임시 맵(`meadow.tmj`)의 지형·오브젝트·몬스터 출현 위치도 이 스크립트가 만든 것이므로, Tiled로 고친 맵이 있다면 마찬가지로 주의하세요.

## 9. 리소스를 다른 서버에 둘 때

리소스 용량이 커져서 저장소 밖(CDN 등)에 두고 싶다면, 빌드할 때 주소를 지정합니다.

```bash
VITE_RESOURCE_BASE=https://cdn.example.com/jewel yarn build
```

그 서버에는 `public/resources/`와 같은 구조로 파일을 올리고, 게임 사이트 주소에서 읽을 수 있도록 CORS를 허용해야 합니다.

## 10. 단일 HTML 파일로 빌드할 때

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

## 11. 출처 기록

리소스를 바꿀 때마다 [CREDITS.md](CREDITS.md)에 만든 사람·출처·라이선스를 적어 두세요.
외부 자산을 쓴다면 CC0처럼 이용 조건이 분명한 것을 쓰는 것이 안전합니다.

## 12. 아이템·마을 사람·퀘스트·소리

`manifest.json`에 있는 나머지 항목입니다.

| 항목 | 뜻 |
|---|---|
| `items.spritesheet` | 아이템 아이콘 시트 (`icon_<이름>` 프레임, 32×32) |
| `items.list` | 아이템 이름 → `name`, `kind`, `icon`, `level`, `weapon`, `stats`, `restore`(`hp`·`cp`), `price`, `stack`, `desc` |
| `items.grades`, `items.options`, `items.groups` | 등급(보통·고급·희귀)과 추가 옵션 범위, 드롭 묶음 |
| 장비 칸 | 투구·목걸이·갑옷·장갑·허리띠·신발 각 1, **무기 2** (`weapon` 무기1, `weapon2` 무기2: 보석 공명 중·X로 바꿨을 때 씀), **반지 8** (`ring1`~`ring8`) |
| `monsters.<이름>.gold`, `drops` | 떨어뜨리는 골드 `[최소, 최대]`, 드롭 표 (`item` 또는 `group`, `chance`, `count`) |
| `monsters.<이름>.boss` | 우두머리 (가까이 가면 화면 위에 큰 체력 막대) |
| `startItems`, `startGold` | 새로 시작할 때 받는 물건과 골드 (직업별 `jobs.<직업>.startItems` 도 더함) |
| `startQuickbar` | 새로 시작할 때 단축 칸 맨 뒤(D·F)에 놓을 물약 |
| `startMap`, `townMap` | 처음 맵, 귀환 주문서로 가는 맵 |
| `npcs` | 마을 사람 이름 → `name`, `spritesheet`(8방향 `stand_<방향>`), `greeting`(인사), `shop`(파는 아이템), `storage`(창고), `quests` |
| `quests` | 퀘스트 이름 → `name`, `giver`, `desc`, `done`, `goal`(`kill`·`collect`, `target`, `count`), `level`, `requires`, `reward`(`exp`, `gold`, `items`) |
| `sounds` | 효과음 이름 → `{ src, volume, jitter }` (WAV·MP3·OGG). 게임 코드가 부르는 이름: `hit` `crit` `swing` `cast` `hurt` `monsterDie` `heroDie` `coin` `pickup` `potion` `equip` `levelup` `quest` `questDone` `portal` `transform` `click` |
| `music` | 배경음 이름 → 악보 JSON. 맵 속성 `bgm` 으로 고름 (형식은 `scripts/gen/sound.mjs` 의 `MUSIC`) |

**맵에 넣는 것** (Tiled 점 오브젝트): 오브젝트 종류 이름, 몬스터 이름, `npc`(이름 = `npcs` 의 이름), `portal`(속성 `to` 도착 맵, `spawn` 도착 지점), `spawn`(이름 있는 도착 지점, `default` 는 처음 위치).
맵 속성: `title`(화면 이름), `bgm`(배경음), `safe`(`true` 면 몬스터 없는 마을).
