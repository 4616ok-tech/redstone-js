# 보석 이야기 개발 계획

## 진행 상황

| 단계 | 내용 | 상태 |
|---|---|---|
| 0 | 보안·배포 정리 | ✅ 완료 |
| 1 | 리소스 교체 구조 | ✅ 완료 |
| 2 | 임시 리소스로 맵 1개 + 주인공 이동, 직업 변경 | ✅ 완료 |
| 3 | 리소스 채우기 | ⏭ 다음 |
| 4 | 몬스터와 전투 | |
| 5 | 보석 시스템 | |
| 6 | 맵 확장 (포털·미니맵) | |
| 7 | 소리 | |
| 8 | 품질·모바일 | |
| 9 | 레거시 정리 | |

## 끝난 단계

**0. 보안·배포 정리**
- 외부 CDN 스크립트를 `Function()`으로 실행하던 코드 제거
- 원 작성자 도메인이 적힌 `CNAME` 삭제, 배포 설정 정리(Node 22, `yarn --frozen-lockfile`)

**1. 리소스 교체 구조**
- 모든 리소스를 `manifest.json` 한 곳에서 관리 (`jewel/ResourceManager.js`)
- 맵은 Tiled 형식(`jewel/TiledMap.js`), 캐릭터는 스프라이트시트 JSON
- 원래 구조와 바뀐 점은 [MIGRATION.md](MIGRATION.md), 교체 방법은 [RESOURCES.md](RESOURCES.md)

**2. 임시 리소스로 움직이는 첫 화면**
- 코드로 그린 임시 리소스(`scripts/gen-placeholders.mjs`): 타일 8종, 오브젝트 7종, 8방향 주인공 4직업
- 맵 "초록 들판" (64×96칸): 광장, 흙길, 연못, 숲, 보석 덩어리
- 직업 4종(모험가·전사·궁수·세공사): 화면에서 바꾸면 저장되어 다음에도 유지. 지금은 모습과 이동 속도만 다름
- 방향키/마우스 이동, 충돌, 앞뒤 정렬, 가린 오브젝트 반투명, 화면 밖 생략

## 앞으로

**3. 리소스 채우기**
- 주인공, 타일, 오브젝트를 직접 그린 그림이나 CC0 자산으로 교체 ([RESOURCES.md](RESOURCES.md) 순서대로)
- 로딩 화면, SNS 미리보기 카드(og:image)
- 출처를 [CREDITS.md](CREDITS.md)에 기록

**4. 몬스터와 전투**
- `manifest.json`에 `monsters` 추가: 스프라이트시트 + 능력치(JSON)
- Tiled 오브젝트로 몬스터 출현 위치 지정, 돌아다니기·추적 AI
- 클릭으로 공격, 체력·데미지 숫자, 쓰러짐·다시 나타남
- 스킬 단축키 8칸: Q W E R / A S D F (이동은 방향키·마우스라 겹치지 않음)
- 직업별 능력치와 스킬 (전사: 근접·방어, 궁수: 원거리, 모험가: 균형, 세공사: 보석 채집·세공 보너스)
- 참고할 레거시 코드: `game/actor/Actor.js`, `game/actor/ActorManager.js`, `game/HitEffectManager.js`, `game/skill/*`

**5. 보석 시스템** (보석 이야기만의 특색)
- 맵의 보석 덩어리를 캐서 보석 얻기 → 인벤토리
- 보석 세공·장착으로 능력치나 스킬 강화
- UI는 React 패널로 (레거시 `src/components/InventoryPanel.jsx`, `EzInterfaceContainer.jsx` 구조 참고)
- 저장: 브라우저 localStorage (레거시 `game/SaveData.js` 방식)

**6. 맵 확장**
- Tiled 오브젝트 `portal`(속성: 도착 맵, 도착 지점)로 맵 이동
- 미니맵: 맵 데이터로 자동 생성
- 맵별 배경음악 지정

**7. 소리**
- `manifest.json`에 `audio`(배경음악·효과음) 추가
- 레거시 `game/BgmPlayer.js`의 음악 전환(크로스페이드), 설정 패널(`SettingsPanel.jsx`) 다시 연결

**8. 품질·모바일**
- 단위 테스트(Vitest): Tiled 맵 해석, 충돌, 방향 계산
- 모바일 터치 이동
- 번들 나누기(현재 약 670KB), PR마다 빌드 확인하는 CI

**9. 레거시 정리**
- 전환이 끝나면 쓰지 않는 원래 코드와 패키지 삭제 (목록은 [MIGRATION.md](MIGRATION.md#아직-남아-있는-원래-코드-레거시))
- 원래 코드는 git 기록(`7fbf1f6`)으로 언제든 볼 수 있음
