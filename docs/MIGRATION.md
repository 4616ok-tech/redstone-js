# 원래 구조와 바뀐 점

이 저장소는 LostMyCode의 **RedStoneJS**를 포크해서 시작했습니다.
보석 이야기로 바꾸면서 **엔진 코드는 살리고, 리소스는 모두 새로 만든 것으로 교체**하고 있습니다.
이 문서는 "원래는 무엇이었고, 지금은 무엇으로 바뀌었는지"를 기록합니다.

- **원래 상태를 볼 수 있는 마지막 커밋**: `7fbf1f6` (이 커밋까지는 원래 진입점이 실행됨)
- 원래 파일 보기 예: `git show 7fbf1f6:src/game.jsx`

## 한눈에 보기

| | 원래 (RedStoneJS) | 지금 (보석 이야기) |
|---|---|---|
| 진입점 | `src/game.jsx` → `game/RedStone.js` | `src/game.jsx` → `jewel/Game.js` |
| 리소스 위치 | 외부 CDN `https://rs-data-cdn.sigr.io` (`game/Config.js`) | 저장소 안 `public/resources/` (`jewel/ResourceManager.js`) |
| 리소스 목록 | 코드 곳곳에 파일 경로를 직접 적음 | `public/resources/manifest.json` 한 곳 |
| 리소스 형식 | 전용 바이너리 형식(.rmd .sad .sd .mpr .rso .rfo .rbd .dat 등)을 코드로 해석 | 일반 형식(PNG, JSON, Tiled 맵) |
| 원격 스크립트 | CDN의 `custom/duh.js`를 받아 `Function()`으로 실행 | **제거** (보안 문제) |
| 배포 주소 | `CNAME` = `rs.sigr.io` | `CNAME` 삭제, GitHub Pages 기본 주소. `vite.config.js`에 `base: './'` |
| 제목/소개 | RedStoneJS | 보석 이야기 |

참고: 원래 코드는 `.sad .sd .dat .mpr .smi .rmd` 파일을 요청할 때 주소 끝에 `.txt`를 붙여서 받았습니다(`utils/index.js`의 `fetchBinaryFile`).

## 리소스별 대응표

경로는 모두 원래 CDN(`https://rs-data-cdn.sigr.io`) 기준입니다.

| 종류 | 원래 리소스 | 원래 읽던 코드 | 지금 | 상태 |
|---|---|---|---|---|
| 맵 목록 | `mapList.dat` | `game/RedStone.js` `loadMapList()` | `manifest.json`의 `maps` | ✅ 교체 |
| 맵 | `Scenario/<맵>.rmd` (기본 `[000]T01.rmd`) | `game/RS_Map.js`, `game/GameMap.js` | `maps/*.tmj` (Tiled), `jewel/TiledMap.js`, `jewel/FieldMap.js` | ✅ 교체 |
| 바닥 타일 | `Mapset/<맵셋>/tile.mpr` | `game/models/Texture.js` (`loadTexture`) | `tiles/meadow-tiles.png` (Tiled 타일셋) | ✅ 교체 |
| 오브젝트 | `Mapset/<맵셋>/<맵셋>_Objects.zip` (.rso/.rfo) | `ZippedTextures` (`game/models/Texture.js`) | `objects/*.png` + `manifest.json`의 `objects` | ✅ 교체 |
| 건물 | `Mapset/<맵셋>/<맵셋>_Buildings.zip` (.rbd) | 위와 같음 | 오브젝트로 통합 (큰 이미지 + `blockCells`) | ⬜ 아직 없음 |
| 충돌 정보 | `.rmd` 안의 칸 정보 | `GameMap.getBlock()` | 타일 속성 `blocked`, 충돌 레이어, 오브젝트 `blocking` | ✅ 교체 |
| 주인공 | `Heros/Rogue01.sad`, `Archer01.sad`, `Wizard01.sad` | `engine/WrappedAnim.js` (`loadAnimation`) | `characters/<직업>.png` + `.json` | ✅ 교체 (새 직업 6종: 견습기사·모험가·전사·궁수·세공사·종술사) |
| 기본 직업·직업 변경 | `defaultJob.dat`, 직업 변경 메뉴 | `game/Hero.js`, `src/components/SystemPanel.jsx` | `manifest.json`의 `jobs`·`defaultJob`, 직업 변경 패널(`src/components/JobPanel.jsx`) | ✅ 교체 |
| 길드 아이콘 | `custom/rs_guild_icon.png` | `game/Player.js` | — | 사용 안 함 |
| 몬스터 | `monsters/*.sad`, `job2.dat` | `game/models/MonsterSource.js`, `game/actor/*` | `monsters/<몬스터>.png` + `.json`, `manifest.json`의 `monsters`, 맵의 점 오브젝트로 출현 위치 지정 (`jewel/Monster.js`, `jewel/Monsters.js`) | ✅ 교체 (새 몬스터 6종: 초록 젤리·돌껍질 게·보석 박쥐·가시 버섯·이끼 늑대·수정 골렘) |
| NPC | `NPC/*.sad` | `game/actor/*` | — | ⬜ 아직 없음 |
| 스킬 | `skill2_decrypted.dat` | `game/models/Skill2.js`, `game/skill/*` | `manifest.json`의 `skills` + 직업의 `basicAttack`·`skills` (`jewel/skill/`, `jewel/Combat.js`) | ✅ 교체 (새 스킬 35종, 실행 방식은 원작 코드를 옮김) |
| 이펙트 | `effect_data.dat`, `Effects/*.sad` | `game/EffectDataManager.js`, `game/ImageData.js` | `effects/effects.png` + `.json`, `manifest.json`의 `effects` (`jewel/Effects.js`) | ✅ 교체 (임시 그림) |
| 데미지 숫자 | `Interface/hitText.sd` | `game/RS_HitEffect.js`, `game/HitEffectManager.js` | `effects.png`의 숫자 그림 (`jewel/HitEffect.js`) | ✅ 교체 |
| 주인공 공격 동작 | `Heros/*.sad`의 공격 동작 | `game/actor/Actor.js` (`isTriggerFrame`) | `characters/<직업>.png`의 `attack_<방향>` | ✅ 교체 |
| 포털 | `Interface/gateAnm.sad` | `game/GameMap.js` `renderPortals()` | — | ⬜ 미전환 (6단계) |
| 미니맵 | `Scenario/Minimap/<맵>.tga` | `game/Minimap.js` | — | ⬜ 미전환 (6단계) |
| 게임 UI | `Interface/interface.sd`, `shopIcon.sad`, `name_bar.sd`, `hitText.sd`, `etc_anm.sad`, `Misc/iconSkill.smi`, `Interface/game_v240203.zip` | `game/interface/CommonUI.js`, `GameBottomInterface.js` | React 화면 표시(`DisplayLog`, `HelpOverlay`, `JobPanel`, `Hud`: HP·CP·경험치, 공용 단축 칸, 공격 대상) | 🔶 일부 (스킬 아이콘 그림 없음) |
| 로딩 화면 | `Interface/loading.sd`, `loading2.sd`, `loading_bg.sd` | `game/interface/LoadingScreen.js` | 왼쪽 위 글자로 진행 상황 표시 | 🔶 임시 |
| 배경음악 | `bgm.dat`, `Bgm/<파일>` | `game/SoundManager.js`, `game/BgmPlayer.js` | — | ⬜ 미전환 (7단계) |
| 효과음 | `Sound/*.wav`, `Sound/monster/<이름>.wav` | `game/SoundManager.js` | — | ⬜ 미전환 (7단계) |
| 원격 스크립트 | `custom/duh.js` | `src/game.jsx` | — | ❌ 제거 |

## 저장소 정적 파일

`public/` 폴더의 파일은 빌드하면 그대로 배포되므로, 원래 파일은 배포되지 않는 `legacy/public/`로 옮겼습니다.

| 원래 위치 | 내용 | 지금 |
|---|---|---|
| `public/favicon.ico` | 붉은 돌 모양 탭 아이콘 | `legacy/public/favicon.ico`로 이동. 새 아이콘은 `public/favicon.png` (파란 보석) |
| `public/card.jpg` | "RedStoneJS" 소개 카드 (SNS 미리보기 이미지) | `legacy/public/card.jpg`로 이동. `index.html`의 og:image 제거 |
| `public/unzip.min.js` | zlib.js (MIT). 원래 리소스의 zip 묶음을 풀 때 사용 | `legacy/public/unzip.min.js`로 이동. 새 구조에는 필요 없음 |

## 엔진 코드에서 살린 것

| 원래 코드 | 지금 | 방식 |
|---|---|---|
| `game/Camera.js` | 그대로 사용 | 맵 크기 안에서 카메라 위치 제한, 화면 안 판정 |
| `game/Listener.js` | 그대로 사용 | 쓰지 않던 import 2줄만 삭제(옛 코드 전체가 딸려 오는 것을 막기 위해), 창이 포커스를 잃으면 눌린 키 초기화 추가 |
| `utils/RectUtils.js` | 그대로 사용 | 카메라의 사각형 겹침 판정 |
| `src/components/DisplayLog.jsx`, `utils/DisplayLogUpdater.js` | 그대로 사용 | 왼쪽 위 상태 표시 |
| `game/MainCanvas.js` | `jewel/Game.js` | PIXI 렌더러 + 티커 + 카메라 중심 이동 구조를 그대로 따름 |
| `game/GameMap.js` | `jewel/FieldMap.js` | 10×10칸 묶음 + `cacheAsBitmap` + 화면 밖 묶음 생략, 세로 위치로 앞뒤 정렬 |
| `game/Player.js` | `jewel/Hero.js` | 8방향 이름 규칙, 방향키/마우스 이동, 가로·세로 따로 충돌 검사 |
| `game/skill/ActiveSkill.js`, `game/skill/SkillManager.js` | `jewel/skill/ActiveSkill.js`, `jewel/skill/SkillManager.js` | 동작을 그대로 옮김: 연속 공격(BIT_GLIDER, 20px 간격 부채꼴 투사체), 투사체(SPECIAL_MISSILE), 시간차 폭발(EXPLOSION_DEPEND_ON_IMAGE), 연속 낙하(WATER_FALL). 원작 스킬 데이터 대신 `manifest.json`의 수치를 읽음 |
| `game/RS_HitEffect.js`, `game/HitEffectManager.js` | `jewel/HitEffect.js` | 동작을 그대로 옮김: 타격 그림 + 숫자(HitTextZoom 확대 표, 82프레임 상승, 32프레임 흐려짐) |
| `game/actor/Actor.js`, `game/Player.js` | `jewel/Hero.js`, `jewel/Combat.js`, `jewel/Monster.js` | 공격 동작의 발사 프레임(`isTriggerFrame`)에 스킬 실행, 맞은 자리를 몸통 안에서 무작위로(HEOP_HIT_ZONE), 쓰러짐 동작 후 시체가 남음. 몬스터 AI는 새로 작성 |

## 아직 남아 있는 원래 코드 (레거시)

아래 코드는 저장소에 그대로 있지만 **지금은 불러오지 않습니다**(빌드 결과에도 들어가지 않음).
몬스터·스킬·소리 등을 옮겨 올 때 참고하고, 전환이 끝나면 정리합니다([개발 계획](ROADMAP.md) 9단계).

- `game/` — `Camera.js`, `Listener.js`, `Config.js`(카메라 여백 상수) 외 전부
- `engine/`, `common/`, `reverse/`, `test/`
- `utils/` — `DisplayLogUpdater.js`, `RectUtils.js` 외 전부
- `src/components/` — `App.jsx`, `DisplayLog.jsx`, `HelpOverlay.jsx`, `JobPanel.jsx`, `Hud.jsx` 외 전부
- 원래 코드에서만 쓰는 패키지: `iconv-lite`, `tga-js`, `sonner`, `react-icons`, `stats.js`, `vite-plugin-node-polyfills`

## 바뀐 커밋

| 커밋 | 내용 |
|---|---|
| `d0f5c32` | 원격 스크립트 실행 제거, `CNAME` 삭제, 배포 설정 정리 |
| `7fbf1f6` | README 소개 문구 수정 |
| `f020568` | 보석 이야기로 전환: 새 진입점, 리소스 구조, 임시 리소스, 문서 |
| `289d123` | 단일 HTML 파일 빌드 |
| `77de760` | 이동은 방향키·마우스로만 (Q W E R A S D F는 스킬 단축키) |
| `b1da084` | 직업 4종과 직업 변경 |
| `795a987` | 몬스터 3종과 전투 (처음 버전) |
