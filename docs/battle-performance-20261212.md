# 2026-12-12 전투 성능 조사 (부분 계측)

후속 조사 완료: [새 페이지 비교·CPU 프로파일·첫 수정 대상](battle-performance-confirmed-20261212.md). 아래 수치는 이전 예비 실행이며 상태창 우선 제안은 후속 CPU 실측에 따라 스킬 ID 검색 우선으로 정정한다.

전투 규칙·스킬 수치·배속 코드는 수정하지 않았다. 브라우저 런타임에만 함수 래퍼를 설치해 performance.now()로 호출 횟수·누적·최대 시간을 수집했다. 매 틱 콘솔 출력은 없다. DevTools Performance trace와 호출 스택은 확보하지 못했다. 영상의 조합과 36초 응답 없음 구간은 아직 확인하지 못했다.

## 실행 경로

- js/battle.js: startBattle → prepareBattleSession.
- gameLoop: setTimeout 스케줄링 → elapsed 기반 tickCount → runBattleTick 반복 → draw → updateStatusUI.
- runBattleTick: 자원 → 효과 → 규칙/재진입/필드/소환수 → 이동/충돌 → updateCombat → 투사체/연출.
- js/ui-battle-view.js: updateStatusUI → renderStatus → 양쪽 innerHTML 교체. renderBattleEventLogs는 별도 로그 DOM 추가.
- js/battle.js: showImmediateBattleResult도 runBattleTick을 실행하지만 1000회마다만 양보한다. updateResources는 Date.now() 경과 시간을 사용하므로 일반 실행과 동일 결과를 보장하는 비교 수단으로 쓰지 않았다.

## 예비 실측

로컬 서버 Chromium, x1. LCG seed 12345(1664525,1013904223,2^32), randomizeBattleCharacters(3)부터 적용. 갑사/성직자/별소환사 vs 검의무희/화염술사/영혼수확자. 영상 조합으로 확인된 것은 아니다.

일반 실행: 승리, 종료 1231틱(전투 시각 20.517초). 계측 시작부터 조회까지 74.949초이며 종료 후 대기 포함으로 실제 전투 소요시간이 아니다.

| 함수 | 누적 ms | 최대 호출 ms |
|---|---:|---:|
| runBattleTick | 50114.6 | 344.6 |
| updateCombat | 18899.5 | 144.8 |
| updateMovement | 16699.7 | 112.8 |
| updateBattleEffects | 11888.8 | 86.4 |
| updateStatusUI | 9730.3 | 52.0 |
| draw | 2170.3 | 89.9 |
| renderBattleEventLogs | 125.9 | 66.5 |

중첩 함수 누적 시간은 합산하면 안 된다. 화면/틱 통계에 전투 전후 호출도 포함된다. 측정된 함수 호출 최대값은 브라우저 메인 스레드 task 최대값과 다르다.

일반 실행 최종 HP: 갑사 980.015, 성직자 2000, 별소환사 876.1 / 검의무희 0, 화염술사 0, 영혼수확자 1801(영혼 상태 패배 판정).

화면 비활성 비교는 같은 시드를 다시 적용하고 같은 편성을 만든 뒤 draw/updateStatusUI/renderBattleEventLogs만 no-op으로 교체했다. 48.921초 조회 시점 904틱 진행 중, 틱 누적 46491.5ms·최대 230.7ms. 완료 결과는 후속 기록 필요. 같은 페이지를 재사용했으므로 워밍업·전역 상태 차이도 남아 있다.

## 잠정 판단과 남은 검증

画面 비활성 완료 결과: 실제 55.695초, 승리, 1228틱(20.467초), 최종 HP 751.2/2000/876.1 대 0/0/1801. 일반 실행과 승패는 같지만 종료 틱과 갑사 HP가 다르다. 틱 누적 52302.5ms, 최대 230.7ms. 시드만으로 동일 결과가 보장되지 않았으며 실시간 자원 회복과 초기 전역 상태 차이를 분리 검증해야 한다.

화면을 꺼도 계산 부담이 크다. 첫 수정 후보는 상태창 전체 innerHTML 교체를 변경된 값만 갱신하도록 바꾸는 것이다(미적용). 이것만으로 응답 없음이 해결된다고 단정하지 않는다.

영상 조합/36초 구간, 브라우저 Performance trace와 가장 긴 task의 스택, 프레임별 틱 수, 전투 시작~종료 정확한 실시간, 동일 초기 상태에서의 최종 결과 비교가 남아 있다. 장기 task의 원인 함수를 확정하려면 updateCombat/updateMovement 하위 호출까지 CPU 샘플링이 필요하다.
