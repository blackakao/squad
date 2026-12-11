# 전투 성능 후속 계측 — 2026-12-12

최적화 코드는 적용하지 않았다. 이전의 상태창 우선 수정 제안은 아래 CPU 실측에 따라 스킬 ID 검색 우선으로 정정한다.

## 조건과 방법

영상 조합 대신 허용된 이전 편성: 갑사/성직자/별소환사 대 검의무희/화염술사/영혼수확자. 각각 새 Chromium 페이지에서 x1, LCG seed 12345를 랜덤 3명 편성 직전 적용했다. 초기 ID·HP/MP/ST·위치·별 소환 상태는 완전히 일치했다. 두 실행은 순차 실행했다.

브라우저 런타임 래퍼로 시작 호출부터 승패 sink까지 기록했다. 규칙·자원 계산·배속 코드는 수정하지 않았다. 매 틱 출력 없이 자원 전후와 이벤트를 메모리에 수집했다. 승패 sink로 사용자 전투 기록 저장을 대체했다. 화면 비활성은 draw/updateStatusUI/renderBattleEventLogs만 생략했다. CPU 프로파일은 화면 비활성 실행에서 CDP Profiler로 수집했다. DevTools trace는 수집하지 않았다. 계측·CPU 샘플링 자체의 오버헤드가 있으므로 두 소요시간을 순수 렌더링 성능 차이로 해석하지 않는다.

## 결과

- 일반: 실제 62.2854초, 승리, 1231틱(전투 시각 20.5167초).
- 화면 비활성: 실제 64.5447초, 승리, 1231틱. 일반 실행과 본체 최종 HP가 모두 같다.
- 본체 최종 HP: 980.015/2000/876.1 대 0/0/1801. 영혼수확자는 영혼 상태로 패배 판정된다.
- 일반 최장 gameLoop: 29,642.4ms, 432틱, 틱 계산 29,581.0ms, 단일 틱 최대 134.7ms, 계측 화면 갱신 66.8ms. 마지막 화면/정리 측정 등 중첩 비용을 독립 합계로 더하지 않는다.
- 화면 비활성 최장: 29,350.4ms, 228틱, 틱 계산 29,348.5ms, 단일 틱 최대 379.5ms.

일반 최장 콜백은 시작 후 7.652초에 시작했다. 직전 콜백 시작과의 간격 7204.7ms를 16.667ms로 나눠 432틱을 처리했다. 따라서 비싼 틱 한 개가 아니라 밀린 틱 수백 개의 연속 처리가 장기 정지의 직접 원인이다. js/ui.js:291의 최대 600틱과 js/battle.js:2522의 elapsed 기반 catch-up이 이를 허용한다. 이전 호출의 계산 지연도 다음 elapsed에 포함돼 다시 큰 배치를 만든다. 29초 이상 메인 스레드를 양보하지 않는 증상은 재현했으나 영상과 같은 응답 없음 대화상자는 확인하지 못했다. 페이지 준비·계측 설치 지연이 첫 catch-up을 증폭했을 수 있어 영상의 정확한 최초 유발 요인은 미확정이다.

## CPU 샘플링 (자체 / 하위 포함)

동일 소스 함수의 여러 호출 경로를 합산한 시간이며 중첩 항목끼리 합산하지 않는다. GC·네이티브·표본 오차로 경계 시간과 차이가 난다.

- js/skill.js:1104 getSkillById: 15,329.9 / 44,352.3ms.
- js/skill.js:1105 Array.find 비교 콜백: 29,902.0 / 29,902.0ms.
- js/skill.js:1205 getRuntimeSelectionSkill: 2,202.4 / 12,132.0ms.
- js/battle.js:1091 updateCombat: 50.0 / 23,212.2ms.
- js/battle.js:942 updateMovement: 13.9 / 20,545.0ms.
- js/skill-effects.js:1487 updateBattleEffects: 96.3 / 13,569.2ms.

대표 스택:

1. gameLoop → runBattleTick → updateCombat → takeAction → tryUseReadySkill → getEquippedSkills → getRuntimeSelectionSkill → getSelectedSkillModifiers → limitOptionalSkillIds → getSkillById → Array.find 비교.
2. gameLoop → runBattleTick → updateMovement → moveUnit → getEquippedSkills → 같은 선택 보정/검색 경로.
3. gameLoop → runBattleTick → updateBattleEffects → updateRepeatingPassives → getSkillById / getRuntimeSelectionSkill.

## 동일 틱 자원 차이

초기 스냅샷 및 2틱 갱신 직전 값은 같다. 최초 자원 차이는 2틱 updateResources 직후다. Date.now 기반 경과 입력이 일반 366ms, 화면 비활성 379ms였다. 성직자 MP는 190 → 190.366 / 190.379, ST는 100 → 99.634 / 99.621로 갈린다. 위치·HP 차이 없이 시간 입력만으로 차이를 설명할 수 있다. 이번에는 이 차이가 종료 틱·HP 차이로 이어지지 않았으나 MP/ST 최종값은 다르다. 과거 실행의 최종 HP 차이까지 이번 실험으로 소급 확정하지 않는다.

## 첫 수정 대상 (제안만)

getSkillById의 매번 전체 배열 find를 ID 인덱스 조회로 교체하는 것 한 가지를 우선한다. 이동·전투·효과 공통 경로에 집중된 약 44.35초의 하위 포함 CPU 비용이 근거다. 로드·정규화·편집·삭제 시 인덱스 갱신과 기존 중복 ID의 첫 항목 선택 계약을 보존해야 한다. 실제 개선폭과 결과 동일성은 변경 후 별도 검증해야 한다. catch-up의 긴 비양보 구간도 확인했지만 이번에는 스케줄러·배속 정책을 변경하지 않았다.

## 원자료

마지막 콜백 행은 승패 확정 후 콜백 반환까지 포함한다. 실제 전투 소요시간·최종 상태는 sink 진입 시점에 고정했다. 화면 시간에는 틱 내부 로그 갱신도 포함되어 틱 시간과 중첩된다. CPU 프로파일 경계는 CDP 시작~종료로 준비/완료 직후 소량의 여유 구간을 포함한다.

- [재사용 가능한 개발용 계측 스크립트](../balance/benchmarks/20261212-browser/probe.js)

- [일반 콜백·자원·이벤트](../balance/benchmarks/20261212-browser/normal.json)
- [화면 비활성 콜백·자원·이벤트](../balance/benchmarks/20261212-browser/off.json)
- [Chromium CPU 프로파일](../balance/benchmarks/20261212-browser/cpu.cpuprofile): DevTools Performance에서 불러올 수 있다.
