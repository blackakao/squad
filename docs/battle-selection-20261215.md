# 반복 런타임 변환 축소 — 2026-12-15

## 조사와 재사용 경계

[상태창 보고](battle-status-20261215.md)와 [CPU 프로파일](../balance/benchmarks/20261215-status/remaining.cpuprofile)을 기준으로 조사했다. 행동 선택은 takeAction → tryUseReadySkill → getEquippedSkills → getRuntimeSelectionSkill 경로이며 후보마다 변환하고 선택 결과를 pendingAction에 보관한다. 콤보는 단계별 actions와 resourceCosts를 다시 구성한다. 반복 패시브는 updateRepeatingPassives에서 모든 passive를 매 틱 변환한 뒤 repeatInterval을 검사했다.

변환은 선택 옵션·activeEffects.skillModifiers·근접 장착 조건·HP 임계값·사용 횟수·처형 연쇄·로봇 모듈·요정 보정·복제 슬롯 등에 의존한다. getEquippedSkills는 변신 skillIds·융합 장비·복제 스킬과 getFormSkill/getRuntimeItemSkill을 먼저 적용한다. 결과는 변환 내부에서 actions/coefficients/channel/combo 등에 쓰이며, 이후 시전 상태에 보관되므로 공유 객체 캐시는 도입하지 않았다. 앞선 반복 패시브도 자원·효과를 변경할 수 있어 같은 패시브 처리 루프 전체를 캐시 범위로 잡지 않았다.

이번 변경은 [updateRepeatingPassives](../js/skill-passives.js#L112)의 사전 필터 한 곳이다. 일반 passive에서 원본 repeatInterval이 양수가 아니면 변환하지 않는다. getRuntimeSelectionSkill의 repeatIntervalAdd는 기존 양수 주기만 보정하고 새 반복 주기를 만들지 않는다. 로봇/요정 보정도 반복 주기를 추가하지 않음을 확인했다. 스킬 전체를 교체할 수 있는 copyChoice는 예외로 기존 변환 경로를 유지했다. 실제 반복 passive는 여전히 매 호출 최신 상태로 변환한다. 행동 선택 경로·스킬 수치·자원 시간·스케줄러는 유지했다. [index.html](../index.html)의 스크립트 캐시 키 갱신 포함.

## 동일 입력 동작 검증

새 페이지, 동일 10대10 LCG 12345, 1~240틱. 진단 페이지에서만 Date.now를 `1800000000000 + combatEventTick * 1000 / 60`으로 고정하고 직접 틱 실행했다. 매 틱 위치/HP/MP/ST/반복 타이머/pending 스킬·대상과 startCast 선택 스킬·대상을 비교했다. 피해를 포함한 이벤트 JSON 및 순서도 비교했다.

- 기본 편성: 240틱 상태 동일, 시전 100개 동일, 이벤트 408개 동일. 최초 분기 없음.
- 변신 skillIds 및 runtimeCopiedSkills 주입 진단: 240틱 상태 동일, 시전 95개 동일, 이벤트 468개 동일. 최초 분기 없음. 실제 변신/복제 시전 전체 조합을 검증한 것은 아니다.
- 별도 [테스트](../tests/repeat-passive-prefilter.test.cjs): 비반복 변환 제외, 반복·복제 예외 유지, 앞선 패시브가 자원을 바꾼 뒤 다음 패시브가 최신 자원을 보는지 비교. 통과.
- 같은 240틱 고정 시계의 전체 변환 호출: 전 17,377 → 후 12,097 (5,280회, 약 30.4% 감소). 변경 전 함수는 새 페이지 메모리에서 사전 필터만 제거하여 동일 소스로 재현했다.

## 화면 ON·실제 시계·프로파일러 OFF 각 3회

동일 10대10·시드12345·x1, 매회 새 Chromium 페이지. 첫 약 5초 후 약 10초 진행 구간. 실제 Date.now와 스케줄러 유지. 변환 함수 호출은 재귀 포함, 틱 시간은 runBattleTick wall time. 결과 저장은 sink로 차단. 성능 측정 중 다른 진단을 겹쳐 실행한 초기 기준 시도는 폐기하고 기준 3회를 다시 순차 실행했다.

| 실행 | 변환 호출 수 | 틱 평균 ms | 틱 p95 ms | 틱/초 | 대기 증가/초 |
|---|---:|---:|---:|---:|---:|
| 전 1 | 10,364 | 21.34 | 33.5 | 16.49 | 43.30 |
| 전 2 | 13,863 | 17.64 | 31.2 | 18.88 | 41.45 |
| 전 3 | 12,689 | 17.54 | 30.2 | 19.32 | 40.73 |
| 후 1 | 22,205 | 11.63 | 18.0 | 30.02 | 30.02 |
| 후 2 | 22,278 | 11.35 | 18.4 | 30.84 | 29.25 |
| 후 3 | 20,095 | 11.35 | 20.3 | 30.31 | 29.51 |

후에는 더 많은 틱·다른 진행 구간을 처리하므로 10초 총 변환 수가 오히려 높다. 이 수치를 고정 틱당 호출 감소와 혼동하지 않는다. 실제 시간에 따른 자원 차이와 OS 부하도 있으므로 처리량 증가를 전부 변경 한 줄의 순수 효과로 해석하지 않는다. 평균 틱 계산은 줄었지만 화면 ON x1은 여전히 60틱/초 미달이며 대기가 증가한다. 전투 종료 결과 동등성과 전체 직업 조합은 미검증이다.

## 산출물 및 검사

[요약](../balance/benchmarks/20261215-selection/summary.json), [성능 실행 스크립트](../balance/benchmarks/20261215-selection/benchmark.js). 관련 테스트 1개, JS 문법 및 변경 공백 검사 통과. 공유 런타임 캐시나 행동 선택의 추가 변경은 적용하지 않았다.
