# 아키텍처

[몬스터 관리](../js/monster-manager.js)는 공통 UI 1.0을 사용해 창별 초안과 선택 상태를 관리하고 기존 API를 통해 저장한다. [몬스터 모듈](../js/monster.js)은 공용 로드·저장, 전투 선택 및 유닛 생성을 유지한다.

개발자 전용 UI 카탈로그는 기존 페이지 라우터에서 최초 진입 시 [예제](../js/ui-catalog.js)를 구성한다. [DesignUI](../js/design.js)는 아이콘 표시 매핑을 호출 시 재사용하며 [전용 CSS](../css/design.css)와 함께 선택적으로 사용한다. [사용 계약](frontend/README.md)

[성장](growth.md): user_store.py가 활동 정산·스탯·소유권을 관리하며 dungeon_store.py와 함께 growth.py의 공통 지급 로직을 사용합니다. 정가 거래는 계정 잠금 아래 두 계정 스냅샷을 trade.pending으로 기록해 중단 시 재적용합니다.

거점 이동은 navigation.py의 route_directory로 방향별 목록을, player_rows로 출발 가능한 실제 이동 행을 구성합니다. 투기장은 js/arena.js → js/users.js → user_store.py → arena_store.py로 매칭·정산하며 기존 전투 세션에 양쪽 용병을 전달합니다.

3D 지도는 [map.js](../assets/world3d/map.js)의 투영을 [screen-map.js](../assets/world3d/screen-map.js)의 화면 좌표 그리기·공간 인덱스, [nature.js](../assets/world3d/nature.js)의 선택 영역과 공유합니다. [legend.js](../assets/world3d/legend.js)는 경로 종류 설정을 읽습니다. 지형 명칭 변경은 기존 이동망 잠금 안에서 [별도 문서](data_structure.md#자연지형-편집)만 저장합니다.

던전: js/dungeon.js → prepareBattleSession(hunt.initialize로 자원 복원) → 즉시 runBattleTick 또는 기존 전투창 gameLoop → battleResultSink → renderMemberTable·renderRecordEvents. 관전 중단 시 결과를 제출하지 않는다. server.py의 개발자 API와 user_store.py의 유저 명령이 지역 잠금 안에서 dungeon_store.py를 호출한다. 최종 클리어와 보상은 같은 사용자 저장에서 처리한다. tools/jushin_sim.cjs는 balance/simulator/engine.cjs의 별도 던전 실행 환경에서 실제 스킵 경로를 호출한다. [저장 계약](data_structure.md#던전-알파)

[3D 월드맵](world3d.md): js/worldmap.js에서 읽기 전용 거점 목록을 assets/world3d/index.html에 전달합니다. Blender 생성기와 Three.js 렌더러는 GLB와 좌표 JSON을 통해 연결되며 지역 저장 API를 변경하지 않습니다. 자연지형 계산은 [world_nature.py](../tools/world_nature.py)를 Blender와 격자 생성기가 공유하며, [render_nature.py](../tools/render_nature.py)가 같은 GLB를 2D에 투영합니다.

[로컬 모드](users.md): `js/users.js`가 세션 및 화면별 조회 범위를 정하고 `server.py`가 테스트 세션을 검사합니다. `user_store.py`는 소유분과 정의를 결합하고 `region_store.apply_action`에 유저 상태를 전달합니다.

지역: `js/region-table.js`는 거점 목록의 필터·정렬·가상 스크롤과 설비 집계를 담당합니다. 상세 편집·저장: `js/regions.js` → `POST /api/region` → `region_store.py`(정의 검증·진행 명령·저장). 사냥은 기존 전투 세션과 틱을 사용합니다. [상세](regions.md)

### 무렌더링 스킬 처리 (2026-12-16)

[시뮬레이터](../balance/simulator/engine.cjs)가 고정 카탈로그를 정규화하고 ID 인덱스를 만든 뒤 [VM 전용 캐시](../js/simulation-skills.js)를 설치한다. 브라우저 편집기와 일반 재생에는 설치하지 않는다. [캐시 계약](SKILL_ENGINE_CHANGELOG.md#2026-12-16-시뮬레이션-스킬-캐시).

### 로봇 순환 모듈 (2026-12-07)

`js/robot.js`를 main 초기화 전에 로드한다. 효과 틱에서 순환을 갱신하고 기존 장비 로드아웃 교체와 능력치 재계산을 사용한다. 캐릭터 생성은 모드별 장비 스냅샷을 제공하고 장비/UI 모듈은 공용 모드 정의를 참조한다. [계약](SKILL_ENGINE.md#어정쩡-로봇-구현--2026-12-07).


### 복제술사 (2026-12-07)

기존 전투 전 선택 UI/선택 저장과 액션 실행/소환 상속을 재사용했다. 복제 슬롯 후보 검사와 런타임 원본 복사/계수 변환을 스킬 모듈에서 처리한다. [계약](SKILL_ENGINE.md#복제술사-구현--2026-12-07).


### 인형술사 확장 (2026-12-07)

기존 소환/명령/진영 전환을 재사용하고 임시 인형 명령 검색·피해 회복·롤백·기본 스탯 오라를 효과 모듈에 연결했다. [계약](SKILL_ENGINE.md#인형술사-전체-재개편--2026-12-07).


### 드루이드 치료·피격 성장 (2026-12-07)

효과 생성 시 비용별 해제 분류를 기록하고 해제 이벤트로 자연정화를 실행한다. 꽃밭은 기존 필드 오라·받는 회복 배율을 확장하고 꽃씨는 피해 이벤트에서 한 번만 성장/회복한다. [계약](SKILL_ENGINE.md#드루이드-전체-재개편--2026-12-07).


### 몽마 이동 영역·진영 전환 (2026-12-07)

수면구름은 전투 필드의 이동·접촉 처리로 구현한다. 상태 모듈의 진영 전환은 실제 참가 배열과 side를 함께 바꾸고 행동 풀은 매 행동 시 갱신한다. 패배/기록 구성원은 원래 진영을 따른다. [계약](SKILL_ENGINE.md#몽마-전체-재개편--2026-12-07).


### 바이킹 확장 (2026-12-07)

스킬 특성을 능력치 재계산·피해 경감·전투 몸체 크기·장비 슬롯에 연결했다. 등 방패는 장비 모듈에서 능력치와 발동/공격 경로를 구분한다. [계약](SKILL_ENGINE.md#바이킹-전체-구현--2026-12-07).


- 제독의 스킬별 장전/시전 스냅샷·자연 MP 재생은 `battle.js`, MP 무료 판정·장판 선택/오라·피해와 이동 경로는 `skill.js`, 근접 반응 소비·남은 수명 전달은 `skill-effects.js`에 연결한다. 기존 필드/시전/자원/충돌/이벤트를 재사용하며 편집 메타데이터와 툴팁은 기존 스킬 편집기·전투 상태창에서 보존/표시한다. [계약](SKILL_ENGINE.md#제독-장전반응-파도장판-강화-2026-11-21).

- 갑사의 선택 소환체 능력치·한도·AI 합성은 `entity.js`, 주변 소환체/집중포화 집계와 능력치 적용은 `skill-effects.js`, 이동/시전 대상 추적과 생성/사망 갱신은 `battle.js`에 연결한다. `skill.js`는 새 규칙의 정규화와 기존 선택 최대 3개 규칙을 제공한다. [계약](SKILL_ENGINE.md#갑사-공학자선택-강화-2026-11-21).

- 조련사의 동반 야수 명령·합체 수명/능력치·HP 정산은 `skill-effects.js`, 소환/사망/기본 공격/쿨다운 연결은 `battle.js`, 선택 정규화·명령 분배는 `skill.js`를 사용한다. `entity.js`의 영구 소환 정의와 기존 선택 UI/상태창을 재사용한다. [계약](SKILL_ENGINE.md#조련사-선택-야수합체-2026-11-20).

- 광전사의 치명 피해 자동 시전은 `battle.js` 사망 확정 전 훅, 피해/선택/적중 차단은 `skill.js`, 피해 저장·HP 하한·지연 재적용은 `skill-effects.js`를 사용한다. 기존 궁 해금·횟수·피해·회복·기록 경로를 재사용한다. [계약](SKILL_ENGINE.md#치명-피해-자동-시전피해-저장-회복-2026-11-18).


- 검의무희의 검별 상태·배정·회수·자율 공격은 `battle.js`의 기존 독립 무기 구조를 확장한다. `skill.js`는 명령·조건·선택·피해, `skill-effects.js`는 효과 수명에 연결된 검 예약, `equipment.js`/`ui.js`는 장비 제한·개별 무기 공격력, `ui-battle-view.js`는 가용 검 수를 맡는다. [현행 계약](SKILL_ENGINE.md#독립-검-배정회수자율-공격-2026-11-18).


- 반복 부활/사망 위치·부활 전용 스킬/공통 패배 상태는 battle.js, 실행 조건과 선택 보정은 skill.js, 실제 피격 피해 전달은 skill-effects.js, 패시브 설정/표시는 skill-passives.js·skill-editor-view.js·ui-battle-view.js에 연결된다. 기존 사망·부활·피해 이벤트 경로를 재사용한다. [공작 계약](SKILL_ENGINE.md#공작반복-부활공통-패배-상태-2026-11-11).

- 치명상 형태 전환은 battle.js의 사망 진입 전 검사와 대상/행동 분리, skill-effects.js의 기존 변신/만료·형태 조회, skill.js의 피해/회복 차단·슬롯 치환, ui-battle-view.js의 현재 스킬·복귀 타이머를 사용한다. [영혼수확자 계약](SKILL_ENGINE.md#영혼수확자치명상-형태-전환-2026-11-09).

- 각질형은 skill-passives.js의 근접 피격 필터, skill-effects.js의 단계별 중첩/시간제 보호막과 반응 실행, skill.js의 피해 흡수·파괴 감지·자기 중첩 계수, ui-battle-view.js의 BP 합산 표시를 사용한다. [계약](SKILL_ENGINE.md#각질형단계별-스택파괴-반응-보호막-2026-11-09).

- 선택 강화는 character.js의 선택/저장 제한과 skill.js의 공통 런타임 보정 경로를 사용한다. skill-passives.js는 보정된 반복 패시브를 실행하고 skill-channel.js는 회차 비용, battle.js는 결계 축적/만료, skill-effects.js와 피해 진입점은 무피해 시간을 처리한다. [계약](SKILL_ENGINE.md#혈청형-개편캐릭터-선택-강화-2026-11-09).

- 정령 반복 생산은 `skill-passives.js`와 효과 틱, 재료 비용/현재 소환자 계수는 `skill.js`, 완료 시 소모/Entity 행동은 `battle.js`, 실제 능력치/제한 해제는 `skill-effects.js`에 연결된다. Entity 선택/장착은 기존 Entity·스킬 편집/저장 계약을 확장했다. [상세](SKILL_ENGINE.md#정령술사-개편-2026-11-09).


- 독립 룬: `js/rune.js`가 정의 로드/관리·선택 UI·설치 객체·주기 실행/렌더링을 담당한다. `skill.js`는 설치/타이머 감소 액션, `battle.js`는 틱/정리 연결, `team.js`는 선택 전달, `rune_store.py`는 저장 검증을 맡는다. `simulation_jobs.py`와 헤드리스 엔진도 정의를 스냅샷에 포함한다. 효과 실행은 기존 스킬 액션을 재사용한다. [계약](SKILL_ENGINE.md#독립-룬-시스템룬술사-2026-11-07).


- 인형술사의 소환수 사망 연동은 `battle.js` 사망 처리, 받는 피해/명령·치유 진입점은 `skill.js`, 치유 흡수·추가타·저주는 `skill-effects.js`를 사용한다. Entity 필드는 Python 저장 검증과 JS 편집/생성에 연결된다. [계약](SKILL_ENGINE.md#인형술사-2026-11-07).


- 화염술사 누적 피해는 `skill.js` 실제 피해와 `skill-effects.js` 지속 피해 부착에서 수집하고 효과 갱신에서 잔여량을 분배한다. 일반 이벤트 패시브와 중복 발동하지 않는다. [계약](SKILL_ENGINE.md#화염술사-개편-2026-11-07).


- 저격수 고립 패시브 평가는 `skill-effects.js`의 효과 갱신에서 수행한다. 같은 모듈이 은신과 피격 변신 해제를 처리하며, `battle.js`의 공격 실행 및 `skill.js`의 실제 피해 처리에 연결한다. [계약](SKILL_ENGINE.md#저격수-개편-2026-11-07).


수도승 연환의 중첩과 만료는 기존 `skill-passives.js` → `skill-effects.js` 흐름을 사용한다. `skill-effects.js`는 한 효과의 `stackBonuses`를 능력치 계산에 펼치고 공격속도 증가율을 공격 간격으로 환산한다. `battle.js`의 독립 무기도 같은 증가율을 사용한다. 퇴마공은 기존 `skill.js`의 `combo` 실행기를 재사용한다. [계약](SKILL_ENGINE.md#수도승-연환퇴마공-2026-11-07).

별 기준 액션은 `skill.js`의 `originEntityId` 실행 경로에서 기존 액션을 소유자의 능력치로 실행한다. `battle.js`가 명령 전용 소환수의 행동·충돌/지속 인원 제외·숨김 생명주기 및 원형/선형 추적 필드를 처리한다. Entity 설정·편집은 `entity.js`, 선택 불리언 검증은 `entity_store.py`, 명령·거리 감쇠·자원 흡수 UI는 `skill-editor-view.js`에 연결했다. [별소환사 계약](SKILL_ENGINE.md#별소환사-지원-확장-2026-11-06).

몽마의 수면·현혹·위장은 `skill-effects.js`, 직접 공격의 상태 보정은 `skill-passives.js`, 피해·적중 대상 연결·등급 필터는 `skill.js`가 담당한다. `battle.js`는 현혹 접근과 위장 표시·타겟 선정을 처리한다. `entityGrade`는 `ui.js` 정규화 및 캐릭터·몬스터·Entity 편집/전투 생성에 연결하며 Entity API의 정수 검증은 `entity_store.py`에서 수행한다. [계약](SKILL_ENGINE.md#몽마-지원-확장-2026-11-05).

광대 지원은 기존 모듈 경계를 유지한다. 완료 비용 스냅샷은 `battle-events.js` → `skill-passives.js`의 환급 계수로 전달하며, 근접 피해는 `skill.js` → `skill-effects.js`의 반응 실행을 호출한다. 방어구 유형은 `equipment.js`에서 산출해 `character.js`의 전투 유닛·장비 세트에 전달한다. 분신 배치는 `battle.js`, 대체 능력치 계승은 `entity.js`가 처리한다. [계약](SKILL_ENGINE.md#광대-지원-확장-2026-11-05).

## AI 작업용 빠른 탐색 지도 (2026-11-04)

이 표는 **수정 시작 위치**를 안내합니다. 전역 호출·동적 이벤트·데이터 계약 때문에 관련 파일을 전부 열거한 목록은 아닙니다. 변경 전 실제 호출부와 영향 범위를 확인하세요.

| 변경 목적 | 먼저 확인할 코드·함수 | 함께 확인할 의존성·계약 |
| --- | --- | --- |
| 초기화·화면 진입 | `js/main.js: initApp`, `js/ui.js: showPage` | `index.html`의 script 순서·DOM ID, `js/api.js` |
| 캐릭터 관리·전투 유닛 생성 | `js/character.js: loadCharacterJson, saveCharacterFromForm, createCharacter` | `js/ui.js: applyCharacterStatAbilities`, `js/team.js`, 캐릭터 배열 인덱스·[데이터 구조](data_structure.md) |
| 전투 참가·양측 선택 | `js/team.js: createSquadFromCharacterIds, createDuelSquad` | `js/character.js`, `js/battle.js`, `js/synergy.js`, [팀 UI](TEAM_UI.md) |
| 스탯 규칙 | `js/stats.js` 모달 → 공용 JSON API | `js/main.js`와 전투 테스트 엔진이 캐릭터 정규화 전 `js/ui.js`의 공통 규칙을 설정합니다. |
| 아이템·장비·스탯 | `js/equipment.js: normalizeItemJson, getCharacterEquipmentBonus, equipItemToSlot` | `js/ui.js: applyCharacterStatAbilities`, `js/stats.js`, `js/category.js`, `js/skill.js` |
| 스킬 정의·정규화·선택 | `js/skill.js: normalizeSkillJson, normalizeSkillAction, resolveSelectedSkillIds` | `js/skill-effects.js`, `js/skill-passives.js`, `js/skill-channel.js`, [스킬 엔진](SKILL_ENGINE.md) |
| 스킬 비용·쿨다운·시전 | `js/skill.js: getResolvedSkillCooldownTicks`, `js/battle.js: tryUseReadySkill, startCast, updateCast` | `js/team.js`의 선택 스킬, `js/ui.js`의 전투 표시, 스킬 JSON |
| 전투 실행·이동·공격 | `js/battle.js: resetUnitForBattle, takeAction, resolveSkillTarget` | `js/ui.js`의 공통 피해·공격 속성 계산, `js/battle-events.js`, `js/record.js` |
| 소환 Entity | `js/entity.js: getSummonConfiguration, saveEntityEditor` | `entity_store.py`, `server.py`, `js/battle.js`, [Entity 계약](ENTITIES.md) |
| 공용 시너지 | `js/synergy.js`, `js/synergy-ui.js` | `js/team.js`, `js/character.js`, `js/record.js`, [시너지 계약](synergy/SYNERGY_SYSTEM.md) |
| 전투 기록·기여도 | `js/battle-events.js`, `js/record.js` | `js/battle.js`, `server.py`, `data/battle-records.json` |
| 저장·이미지 API | `js/api.js: loadJsonFile, saveJsonFile, uploadImageAsset` | `server.py: BattleHandler`, `entity_store.py`, [저장 구조](data_structure.md) |
| 기대 DPS·전투력 표시 | `js/expected-dps.js`, `js/combat-power.js` | `js/equipment.js`, `js/character.js`, `js/combat-power-ui.js`; 전투 계산·저장과 구분 |
| 시뮬레이션·성능 | `js/simulation.js`, `simulation_jobs.py`, `balance/simulator/engine.cjs` | `balance/simulator/service.cjs`, `pool.cjs`, `battle-worker.cjs`, [실행 가이드](balance/SIMULATION_GUIDE.md) |
| GLB 캐릭터 제작 | `character-viewer.html`, `js/character-viewer/main-assembler.js`, `assembler.js` | `js/character-viewer/equipment-visibility.js`, GLB 카탈로그·로컬 프리셋, [파츠 규격](CHARACTER_PARTS_GLB.md) |

### 실행·의존성 경로

- **브라우저:** `index.html`은 일반 `<script>` 태그로 파일을 순서대로 로드합니다. `js/ui.js`와 `js/api.js`가 먼저 로드되고, 스킬 관련 모듈 → `js/skill.js` → 장비·캐릭터·팀 → `js/battle.js` → `js/main.js` 순으로 이어집니다. `js/expected-dps.js`는 `js/main.js` 앞에 로드됩니다. 파일 분리·이동 시 전역 심볼과 실제 태그 순서를 재확인하세요.
- **초기화:** `initApp` → 데이터 로드/정규화 → 화면 렌더. 초기화 데이터의 참조 순서는 아래 `모듈 관계` 절을 따릅니다.
- **저장:** 화면 이벤트 → 도메인 모듈의 저장 함수 → `js/api.js` → `server.py` → `data/*.json`; Entity는 `js/entity.js` → `/api/entities` → `entity_store.py` 및 `data/entities/*.json` 경로입니다. API 조회 시 Entity 자동 이전 가능성을 고려하세요.
- **전투:** 팀/캐릭터 선택 → `createSquadFromCharacterIds`·`createCharacter` → `js/battle.js`의 전투 틱·스킬 처리 → `js/battle-events.js` 집계 → `js/record.js` 기록 저장. 스킬·장비·시너지 변경은 유닛 생성 시점과 전투 중 보정 양쪽을 확인하세요.
- **시뮬레이션:** 브라우저 `js/simulation.js` → 서버 Job API → `simulation_jobs.py` → Node 공통 서비스/Worker → 실제 전투 모듈을 로드하는 `engine.cjs` → 결과 저장·조회. 브라우저 화면 자체에서 반복 전투를 계산하지 않습니다.
- **캐릭터 집중 분석:** `focus.cjs`가 실제 엔진의 스킬/장비 정규화 함수로 후보를 만들고 동일 회차 비교용 편성·Seed를 계획합니다. 기존 `service.cjs`/`pool.cjs`를 재사용하며 `engine.cjs`는 해당 전투 동안 분석 캐릭터 복사본에만 후보를 적용하고 복원합니다. `focus-preview.cjs`는 미리보기 API, `js/simulation-focus.js`는 저장된 계획/통계의 보고서 렌더링을 담당합니다.
- **3D 분리:** `character-viewer.html`의 GLB 조립기와 `character-viewer-legacy.html`의 절차형 JS 뷰어는 별개입니다. Legacy 의존 코드가 현재 GLB 경로에서도 쓰이는지는 제거 전 [감사 보고서](GLB_LEGACY_AUDIT.md)와 실제 호출부를 대조하세요.

### 검증 경로 및 주의

- 기능 변경 시 위 표의 **시작 파일뿐 아니라 호출부·전역 상태·저장 스키마**를 확인합니다. 파일 크기나 줄 수만으로 분리 여부를 결정하지 않습니다.
- 1:1 전투의 전용 검증은 [duel.test.cjs](../tests/duel.test.cjs), 스킬 엔진의 기존 검증은 [skill-engine.test.cjs](../tests/skill-engine.test.cjs)를 참조합니다. 그 외 기능의 테스트 파일은 실제 존재와 범위를 확인한 뒤 선택합니다.
- **문서·UI만 변경한 경우**에는 정적 확인을 기본으로 하고, 핵심 로직 변경 시 영향 범위에 맞는 검증을 수행합니다. 세부 실행 정책은 [AGENTS.md](../AGENTS.md)를 따릅니다.
- 이 지도는 코드 탐색 보조 자료이며, 각 함수의 **전체 호출 관계를 자동 분석해 검증한 결과는 아닙니다.** 특히 동적 HTML 이벤트와 전역 함수는 코드 변경 직전에 다시 추적해야 합니다.


## 기대 DPS 표시

[expected-dps.js](../js/expected-dps.js)는 복사한 캐릭터에 공통 능력치·계수·장비 스킬 보정 함수를 적용하는 읽기 전용 표시 모듈입니다. [equipment.js](../js/equipment.js)의 무기 선택 상세와 [character.js](../js/character.js)의 스킬 hover/focus에서 호출하며 전투 실행이나 저장값을 추가하지 않습니다. [계산 계약·검증 상태](EXPECTED_DPS.md).

## 캐릭터 1:1 전투

[team.js](../js/team.js)는 duel 모드의 양측 1~10명 선택·별도 선택 스킬을 관리하며 기존 createSquadFromCharacterIds로 각각 한 명을 생성한다. [battle.js](../js/battle.js)는 시작 시 양측을 다시 구성하고 미선택을 차단한다. 저장 팀에 의존하지 않으며 전투 루프·저장된 캐릭터·팀 스키마는 유지한다. 검증은 [duel.test.cjs](../tests/duel.test.cjs)에 있다.

## 스킬·시너지 그림 편집

[record-images.js](../js/record-images.js)는 개별 그림 미리보기·보관함·업로드 UI를 공유한다. 스킬/시너지 편집기는 선택 경로만 각 레코드의 icon에 저장하고 [api.js](../js/api.js)의 업로드 함수를 재사용한다. [server.py](../server.py)는 허용된 skills/synergies 이미지 보관함의 읽기 전용 목록을 제공하며 공통 단어 아이콘 매핑과 분리한다. [상세](RECORD_IMAGES.md).

## 종합전투력

[combat-power.js](../js/combat-power.js)는 순수 최종 스탯 계산기와 기존 applyCharacterStatAbilities를 호출하는 빌드 어댑터, 중앙 설정·버전·기여도를 제공합니다. [combat-power-ui.js](../js/combat-power-ui.js)는 포맷과 툴팁·비교 표시만 담당합니다. character/stats/equipment 화면은 같은 어댑터를 사용합니다. [보고서 CLI](../balance/simulator/combat-power-report.cjs)는 [공통 진단 로더](../balance/simulator/build-context.cjs)로 실제 엔진의 정규화 함수를 불러오며 현재 데이터·과거 입력 스냅샷의 CP를 분석합니다. 전투 실행이나 게임 저장 경로에는 CP를 삽입하지 않습니다. [상세](balance/COMBAT_POWER.md).

## 공용 스탯 시너지 연결

`js/synergy.js`는 정의 로드·검증과 DOM 독립 평가를 담당하고 `js/synergy-ui.js`는 관리 모달/표와 팀 미리보기를 담당합니다. `team.js`의 편성 유닛 생성에서 평가 결과를 `character.js`로 전달하며 `ui.js`/`equipment.js`의 기존 스탯 계산을 재사용합니다. `skill.js`의 장비 loadout은 시너지/장비 무효화 조합을 복원합니다. `battle.js`/`record.js`는 활성 시너지 스냅샷을 기록합니다. Node 엔진은 동일 모듈을 로드하고 Python Job과 CLI 모두 정의를 입력 스냅샷에 포함합니다. [상세 흐름](synergy/SYNERGY_SYSTEM.md).

아이템 관리의 10열 정렬·편집·삭제와 장비 보정 수집은 `js/equipment.js`가 담당합니다. 표의 카테고리 열만 숨기고 편집·필터·데이터는 유지합니다. `ui.js`는 유효 스탯을 기존 공식으로 계산하고, `character.js`는 세트별 전투 스냅샷을 만듭니다. `skill.js`의 허용 대상 열거·런타임 복사를 활성/기본/독립 무기/패시브가 공유합니다. [구조·제한](ITEM_MANAGEMENT.md).

기능 범위는 [프로젝트 개요](project_overview.md), 저장 필드는 [데이터 구조](data_structure.md)를 참고합니다. 독립 3D 도구는 [CharacterViewer](CHARACTER_VIEWER.md)와 [환경 시스템](ENVIRONMENT_SYSTEM.md)에 상세히 기록합니다.

## 폴더 구조

아이템 생성의 날짜별 배치 도구는 [generate_sample_items_20261010.py](../tools/generate_sample_items_20261010.py), 생성 원칙·결과는 [data-generation](data-generation/DATA_GENERATION_RULES.md)에 있습니다. 게임 런타임은 기존 `data/items.json` → `loadItemJson` → 아이템/장비 화면 흐름을 그대로 사용합니다. [생성 데이터 검증](../tests/test_generated_items.py)은 기존 장비 UI 테스트의 격리 서버를 재사용합니다.

```text
.
├── index.html
├── character-viewer.html
├── environment-viewer.html
├── server.py
├── entity_store.py
├── css/
├── js/
├── data/
├── assets/
├── docs/
├── tests/
└── tools/
```

## 파일 역할

- 소환 생명주기: `js/entity.js`/`entity_store.py`가 종류 편집·검증을 맡고, `js/battle.js`가 소유 관계·저장/활성 개체 조회·사망/제거/재활성화·종료 정리를 담당합니다. `js/battle-events.js`의 이벤트 큐 전달 완료 후 사망 소환수를 정리합니다. `js/ui.js`/`js/record.js`/headless 어댑터는 캐릭터 집계에서 소환수를 제외합니다. [상세 계약](ENTITIES.md#소환수-생명주기-2026-10-11).

- `balance/simulator/engine.cjs`: Node VM에서 실제 전투 모듈을 로드하고 가상 시계·seed·출력 어댑터·전체 이벤트 누적을 연결합니다. 전투 수식은 복제하지 않습니다.
- `balance/simulator/runner.cjs`, `report.cjs`: 균형 무작위 팀 편성·순차 실행·집계·목표 비교·JSON/Markdown 저장·재현 CLI입니다. [전투 재사용 경로](balance/SIMULATION_GUIDE.md)를 참고합니다.
- `js/simulation.js`: 전투 테스트의 설정·1초 polling·진행률·중단·숫자 정렬·대시보드·목표 편집·이력 조회입니다. 브라우저는 반복 전투를 계산하지 않습니다.
- `js/battle-events.js`의 소환 원인별 부분합을 `js/simulation-analysis.js`에서 직접 행동과 합쳐 일반 기록과 테스트의 총 기여 표에 표시합니다. [귀속 규칙](BATTLE_CONTRIBUTIONS.md#소환-스킬별-총-기여)
- `js/simulation-action-worker.js`: 이전 기록에서 저널을 순차 처리하고 클래스별 행동 통계만 화면에 반환합니다. 새 결과의 `report.cjs`와 동일한 `simulation-analysis.js` 집계를 사용합니다.
- `js/simulation-analysis.js`: Node 보고서와 브라우저 과거 결과 조회가 공유하는 순수 1:1 클래스/상대 계열 집계 및 로컬 통계 의견 생성기입니다. 외부 AI 호출 없이 저장된 결과만 분석합니다. `simulation.js`가 클래스 선택·상성표·의견을 표시합니다.
- `balance/simulator/pool.cjs`, `battle-worker.cjs`: 공통 service 내부의 Worker 풀입니다. 부모가 고정 순서로 편성/seed를 배정하고 Worker마다 독립 엔진을 재사용합니다. 원래 전투 ID 순으로 집계하며 중단/실패 시 추가 배정을 멈추고 진행 전투 결과를 회수합니다. 웹 서버의 단일 Job 정책은 유지합니다.
- `simulation_jobs.py`: 단일 실행 잠금, 입력 스냅샷, Node 자식 프로세스, 영속 Job/진행 상태·이력·실패 복구를 관리합니다. `server.py`가 `/api/simulations` 및 `/api/simulation-targets`를 연결합니다.
- `balance/simulator/service.cjs`, `worker.cjs`: CLI와 서버의 공통 실행 서비스 및 stdout 진행 이벤트·전투별 journal·부분 결과 저장 어댑터입니다. 취소는 전투 사이에서 처리하며 실제 전투 틱/규칙은 유지합니다.
- `js/battle.js`의 선택적 `battleResultSink`: headless 결과 수신 경로입니다. 기본값 null에서는 기존 화면과 전투 기록 저장을 유지합니다.

- `index.html`: 단일 페이지 앱의 DOM 구조, 모달, 페이지 섹션, 주요 입력 요소와 독립 CharacterViewer 직접 진입 메뉴를 정의합니다.
- `character-viewer.html`, `environment-viewer.html`: 게임과 독립된 3D 캐릭터·환경 개발용 화면입니다.
- `css/style.css`: 공통 UI, 관리 화면, 전투 화면, 반응형 레이아웃 스타일을 담당합니다.
- `server.py`: 정적 파일 서버, JSON API, Entity API 라우팅, 이미지 업로드/생성 API를 제공합니다.
- `entity_store.py`: `data/entities/*.json` 저장소와 소환 Entity 참조 무결성을 관리합니다.
- `js/main.js`: 앱 초기화 순서, 데이터 로드, 첫 렌더링, 전투 루프 시작점입니다.
- `js/api.js`: `/api/*` fetch 로드/저장 공통 함수와 이미지 업로드 유틸리티입니다.
- `js/ui.js`: 전역 DOM 참조, 상수, 기본 데이터, 전역 상태, 공통 정규화/렌더 유틸리티를 포함합니다.
- `js/battle.js`: 자동 전투 세션 준비, 이동, 충돌, 공격, 스킬 실행, 소환, 예비대, 부활, 전투 종료를 담당합니다.
- `js/battle-events.js`: 상세 개체 이벤트와 독립된 전투 전체 소유자 기여도 누적을 담당합니다. 기록과 headless가 공통 집계를 사용합니다. [집계 구조](BATTLE_CONTRIBUTIONS.md).
- `js/character.js`: 캐릭터 데이터 로드/저장, CRUD, 전투 유닛 생성, 선택 UI를 담당합니다. 관리 표는 원본 인덱스를 보존한 복사 목록만 정렬하고, 수정 창의 개별 삭제는 기존 팀 참조 정리 함수를 재사용합니다. [관리 UI](CHARACTER_UI.md).
- `js/monster.js`: 몬스터 데이터 로드/저장, CRUD, 적 전투 유닛 생성을 담당합니다.
- `js/team.js`: 캐릭터·몬스터 선택, 무작위 구성, 스킬 배율과 공용 시너지 연동을 담당합니다.
- `js/equipment.js`: 아이템 데이터, 장비 착용, 장비 세트, 장비 능력치 합산을 담당합니다. 인벤토리 선택·검색·아이콘 드래그 미리보기·슬롯 강조는 UI 상태로만 유지하며 기존 판정/저장 함수를 호출합니다. `equipmentItemTableBody` ID는 호환을 유지하지만 현재는 표 본문이 아닌 그리드 컨테이너입니다. [장비 UI](EQUIPMENT_UI.md)를 참고하세요.
- `js/category.js`: 무기/방어구 카테고리 관리와 카테고리 기반 무기 전투 속성을 담당합니다. 무기 DPS 편집 탭은 기존 스킬 선택 목록을 재사용하고 Item·Category API에 능력치/주기를 저장하며 DPS를 즉시 계산합니다.
- `js/stats.js`: 캐릭터 기본 스탯 배분과 파생 능력치 계산을 담당합니다.
- `js/skill.js`: 스킬 데이터, 액션·선택지 편집, 스킬 정규화, 선택 스킬 치환, 선택지 기반 런타임 보정, 스킬 실행 대상/계수 계산을 담당합니다. 팀편성 선택값은 `team.js`가 저장하고 전투 직전 선택값은 전투 준비 상태에서 관리합니다.
- `js/skill-effects.js`: 상태와 버프 계열의 지속 효과를 담당합니다.
- `js/skill-passives.js`: 패시브 스킬 발동 조건과 트리거를 담당합니다.
- `js/skill-channel.js`: 채널링 스킬의 지속 시전 처리를 담당합니다.
- `js/record.js`: 전투 기록 저장, 정규화, 목록, 페이지네이션, 상세 이벤트 표시를 담당합니다.
- `js/layout.js`: 화면별 레이아웃 크기와 위치 설정을 담당합니다.
- `js/image-generator.js`: 이미지 생성 화면, Provider 설정, 생성 이미지 저장을 담당합니다.
- 같은 모듈의 내 스타일 관리 UI는 범용 `/api/image-styles` 배열 API로 이름·스타일 문장의 CRUD를 처리합니다. 별도 서버 라우트나 외부 AI 호출 없이 동작합니다.
- `js/entity.js`: 소환 Entity 관리 UI와 API 연동을 담당합니다.
- `js/portrait/*`: 캐릭터 초상/외형 조합과 카탈로그 로직을 담당합니다. `PartSpace.js`는 모델 로드 시 루트→Head 좌표계를 고정합니다. `BlankAppearance.js`는 `Face_Anchor` 아래 눈·눈썹·코·입 Anchor와 독립 그룹을 관리합니다. `IndependentHair.js`는 별도 `Hair_Anchor` 아래 공통 `Hair_Cap`과 스타일 파츠를 구성합니다. 선택 상태, 파츠 수명주기, 스타일 transform과 머리색을 카테고리별로 관리합니다.
- `js/character-viewer/equipment.js`: 게임 장비 로직과 분리된 3D 개발용 장비 슬롯, 본 Attachment Anchor, 테스트 장비 인스턴스의 생성·해제를 담당합니다. 외형 프리셋에는 장비 ID만 저장하며 게임 캐릭터의 `equipment` 필드는 변경하지 않습니다.
- `js/character-viewer/*`, `js/environment/*`, `js/three/*`: Three.js 기반 3D 뷰어와 환경 미리보기를 담당합니다.
- `data/*.json`: 앱에서 실제로 읽고 쓰는 콘텐츠 데이터입니다.
- `assets/`: 이미지, 캐릭터 GLB, 장비 GLB, Three.js vendor 파일을 보관합니다.
- `tests/`: Node/Python 기반 회귀 테스트를 보관합니다.
- `tools/`: SD 캐릭터/장비/모델 준비 스크립트를 보관합니다.

## 모듈 관계

앱 초기화는 `js/main.js`에서 시작됩니다. 초기화 순서는 몬스터, 진영, 전투 기록, 카테고리, 아이템, Entity, 스킬, 캐릭터, 팀 순서입니다. 이 순서는 참조 관계 때문에 중요합니다.

주요 참조 흐름은 다음과 같습니다.

- `server.py`는 `data/*.json`, `data/entities/*.json`, `assets/images/*`를 읽고 씁니다.
- `js/api.js`는 프론트엔드의 공통 저장/로드 경로입니다.
- `js/ui.js`의 전역 상태를 각 도메인 모듈이 공유합니다.
- `character.js`, `monster.js`, `team.js`는 전투용 유닛 배열인 `playerSquad`, `enemySquad`를 구성합니다.
- `equipment.js`, `stats.js`, `category.js`는 캐릭터 능력치와 공격 속성 계산에 관여합니다.
- `skill.js`와 관련 스킬 모듈은 `battle.js`에서 호출되어 전투 액션을 처리합니다.
- `battle-events.js`는 전투 중 이벤트를 모으고, `record.js`는 전투 종료 시 해당 이벤트를 기록으로 저장합니다.
- `entity_store.py`는 소환 액션이 참조하는 Entity 파일과 `skills.json` 사이의 무결성을 보장합니다.

## 실행 흐름

1. `python server.py`로 서버를 실행합니다.
2. 브라우저에서 `http://127.0.0.1:8000/`을 엽니다.
3. `index.html`이 CSS/JS를 직접 로드합니다.
4. `main.js`가 JSON 데이터를 불러오고 각 화면을 렌더링합니다.
5. 전투 시작 시 선택된 캐릭터/팀/몬스터를 전투 유닛으로 변환합니다.
6. `setTimeout` 기반 `gameLoop()`가 경과 시간에 맞춰 제한된 수의 전투 틱을 실행하고 Canvas 2D와 상태 UI를 갱신합니다. 브라우저의 타이머 제한으로 백그라운드 진행 속도는 달라질 수 있습니다.
7. 전투 종료 시 `data/battle-records.json`에 결과를 저장합니다.

## 아이콘 표시 모듈 (2026-10-05)

- `js/icons.js`: 아이콘 설정 조회·저장, 업로드·미리보기, 공통 HTML 렌더링과 이미지 실패 대체 표시.
- `js/icon-background.js`: 가장자리 연결 배경색 제거, 알파 보존, 최대 384px Canvas 변환과 경로·강도별 64개 Promise 캐시. `icons.js`보다 먼저 로드하고 목록 이미지 로드 이벤트와 편집 미리보기에서 공통 사용합니다.
- `js/main.js`에서 초기 설정을 조회하고 `js/ui.js`에서 아이콘 관리 화면을 전환합니다. 각 도메인의 목록 렌더러가 공통 표시 함수를 호출합니다.
- 저장은 기존 범용 JSON API와 이미지 업로드 API를 사용합니다. 상세 범위는 [아이콘 관리](ICONS.md)를 참고합니다.
# GLB Character Assembler (2026-10-16)

- `character-viewer.html`은 현재 GLB 전용 조립 UI다.
- `js/character-viewer/main-assembler.js`가 Base, 애니메이션, 상단 작업을 연결한다.
- `js/character-viewer/assembler.js`가 성별로 필터링한 레지스트리 기반 신체/장비 선택 상태, 파츠 색상, 무작위 조합, 저장/복원을 관리한다. `part-colors.js`는 머리·눈·의류·발 장비·머리 장비별 팔레트와 색상 변경 대상 머티리얼을 분리한다.
- `CharacterPartPreview`는 신체와 장비가 공유하는 GLTFLoader, attachment, Skeleton 재바인딩, token 경쟁 방지, dispose 계층이다.
- `js/character-viewer/equipment-visibility.js`는 GLB `hideHair`/`bodyHide` 메타데이터를 읽어 Hair 렌더링과 기본 신체 triangle mask를 적용한다. 선택 상태는 바꾸지 않으며 의류 해제 시 원본 Geometry를 복원한다.
- `character-viewer-legacy.html`과 `main-legacy.js`는 이전 JS 절차형 제작 환경을 보존한다.

- 승려 선택 확장(2026-11-21): 기존 선택 보정과 시전 완료 횟수·쿨다운·지속 효과 경로로 조건부 버프 복사, 궁 추가 사용, 교대 피해를 처리한다. [현행 계약](SKILL_ENGINE.md#승려-개편-기본궁선택-6종-2026-11-21).

- 별소환사 재개편(2026-11-21): 선택 보정은 사거리/감쇠/필드 시간과 지연 액션을 구성한다. 시전 완료에서 쿨다운 초기화·지연 예약을 처리하며 필드 틱에서 지연 실행과 실제 피해 비례 HP 비용을 처리한다. 소환 생성은 새 개체에만 패시브 필드를 초기화한다. [계약](SKILL_ENGINE.md#별소환사-재개편-기본궁선택-6종-2026-11-21).

- 악마 재개편(2026-11-21): 소환수 수 기반 마력·피해 감소, 수명 만료 보호막/실제 MP 반환, 1회 피격 퇴장과 왕 생존 보정, 선택 수명·개체 수·군단 연장을 기존 소환/효과/시전 경로에 연결했다. [현행 계약](SKILL_ENGINE.md#악마-재개편-패시브기본궁선택-6종-2026-11-21).

- 수호자 개편(2026-11-21): 직접 단일 공격자 이력/시간제 방어력, 노력의 저장·일격 전환·완료 후 CD, 시전자 기준 능력치 전달과 사망 후 전용 도발을 기존 피해/효과/AI 경로에 연결했다. [계약](SKILL_ENGINE.md#수호자-재개편-패시브기본궁선택-6종-2026-11-21).

- 집행가(처형인) 개편(2026-11-22): 기존 채널 시작/정리·실제 피해 순차 실행·연결 효과·사망 이벤트에 채널 선택/조건부 회복과 제한된 궁 연쇄 사용권을 연결했다. 다른 궁의 기본 1회 제한은 유지한다. [계약](SKILL_ENGINE.md#집행가처형인-재개편-패시브기본궁선택-6종-2026-11-22).

- 2026-11-22 마법사냥꾼: 패시브·기본 4종·궁극기·선택 6종을 연결했다. 시전 완료 시 지역 내 MP 스킬 반송, 실행별 자원 소진 조건, 보호막 제거와 선택 자원 교환은 [스킬 엔진 계약](SKILL_ENGINE.md#마법사냥꾼-재개편--2026-11-22)을 따른다.

- 2026-11-22 질병형: 도트 흡혈·성장·복합 피해와 자신의 디버프 집계/지속시간 초기화를 기존 효과·액션 엔진에 연결하고 12종을 구현했다. [현행 계약](SKILL_ENGINE.md#질병형-재개편--2026-11-22).

- 2026-11-22 각질형: 고정 비용 지속 필드·진입 반응·자연 만료 반응·채널 외부 대상 지정 차단과 스택 선택을 기존 엔진에 연결했다. [12종 현행 계약](SKILL_ENGINE.md#각질형-재개편--2026-11-22).

- 2026-12-01 광대: 패시브 상시 능력치·평타 보정·소환 계승률·치유 반전·방어구별 강제 이동·양 변이 도주 선택을 기존 모듈에 연결했다. [12종 현행 계약](SKILL_ENGINE.md#광대-전체-재개편--2026-12-01).

- 2026-12-01 응원가: 실제 ST 지불 누적 성장·채널 범위 액션 생존·즉시 시전 차단을 기존 모듈에 연결해 12종을 구현했다. [계약](SKILL_ENGINE.md#응원가-전체-재개편--2026-12-01).

### 마귀 폭발·재견인 · 2026-12-01

`skill.js`는 폭발 중심/연쇄 경로 스냅샷·폭발별 대상 보정·중심 견인을 처리한다. `battle.js`는 필드 틱별 인원 집계/회복 1회·최초 대상 경계 이탈 재견인·전체 운석 즉시 회차 실행을 처리한다. 선택 보정은 기존 런타임 경로를 재사용하며 편집 메타데이터에서 신규 액션 속성을 보존한다. [계약](SKILL_ENGINE.md#마귀-전체-구현--2026-12-01).

### 학자 전체 재개편 · 2026-12-01

학자의 일시 스킬 제한은 `skill.js`의 기존 비활성 판정에서 버프를 읽고, 기본 공격 상태는 피해 처리 후 `skill-effects.js`에서 부여한다. 효과 수명·해제는 기존 경로를 재사용한다. [현재 계약](SKILL_ENGINE.md#학자-전체-재개편--2026-12-01).

### 이단심문관 전체 구현 · 2026-12-01

`skill-channel.js`에서 고문 완료/기록·격리/4회 후유증/선택 보상을 관리한다. `skill.js`/`skill-effects.js`의 타겟·직접·광역·주기 실행과 `battle.js`의 AI 이동/스킬 선택/기본 공격 준비 및 독립 무기에서 관련 계약을 적용한다. 기존 채널과 효과 정리 경로를 재사용한다. [현재 계약](SKILL_ENGINE.md#이단심문관-전체-구현--2026-12-01).

### 룬술사 전체 재개편 · 2026-12-06

`rune.js`의 `pulseBattleRune`을 자연 주기/즉시 발동/궁 발동이 공유한다. 설치 시 선택 수·분류 통일 보정을 스냅샷하며 전투 중 `nextTick`은 소수 틱 단축을 보존한다. 채널 실제 진행/정리는 `skill-channel.js`, 근접 조건/차단은 `skill.js`, 지혜의 파생 능력치 적용은 기존 `skill-effects.js` 계산을 재사용한다. Python 룬 검증과 관리 UI에도 분류·차단 지원을 연결했다. [현재 계약](SKILL_ENGINE.md#룬술사-전체-재개편--2026-12-06).


## 2026-12-09 — 금기술사

금기술사는 기존 스킬/지속 효과/전투 모듈에서 전투 시작 시 선택 규칙을 수집해 적용한다. 캐릭터 UI는 금기술 선택을 담당하고 팀 선택 UI는 제외한다. 공통 치유 이벤트 direct 정보로 직접 치유 답례를 판정한다.

[상세 계약·검증](SKILL_ENGINE.md#금기술사-1차-구현--2026-12-09).

`RegionStore.read("items")`와 장비 API는 `growth.equipment_catalog`로 파생 정의를 계산한다. 고용·착용·AI는 `user_store.EquipmentPolicy`를 공유한다.
