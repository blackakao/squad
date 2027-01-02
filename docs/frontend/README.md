# 프론트엔드 전환 현황 · 2027-01-03

[디자인 기준](DESIGN_RULES.md) · [공통 동작](../../js/design.js) · [스타일](../../css/design.css) · [카탈로그 예제](../../js/ui-catalog.js)

## 검토 방법

서버 실행 후 개발자 모드 **기타 → UI 카탈로그**. 사용자 3차 승인 완료. 다음은 회귀 확인 절차다. 예시는 메모리 전용이며 새로고침하면 사라진다.

1. 기본 표의 점수와 기준일을 각각 세 번 누른다. 음수·0·결측·천 단위, 기본 순서 복원, 스크롤 중 고정 헤더와 좁은 폭의 줄바꿈을 비교한다.
2. 이름 검색·점수 필터로 빈 목록을 만들고 검색 조건 초기화를 누른다. 중앙 창에서 Tab 이동, 배경 차단, 취소와 초기화를 확인한다.
3. 다른 두 행을 열고 제목 이동, 크기 조절, 앞뒤 전환, 같은 행 재선택을 확인한다. 점수에 빈 값·소수를 넣거나 실패 재현을 선택한다. 입력 유지·닫기 확인·정상 저장 후 정렬과 필터를 확인한다.
4. 보조 표의 활동 상세는 읽기 전용이다. 알림 반복 클릭과 로딩·빈 목록·오류·완료 전환을 확인한다.
5. 기본·보조 표 내부를 스크롤한 뒤 표 밖에서 페이지를 스크롤한다. 상단에 남은 헤더로 정렬하고 표 끝에서 사라지는지 확인한다. 두 13열 표의 창 너비를 바꿔 비교한다. 자동 너비 표의 메모는 마우스를 올리거나 행을 열어 전문을 확인한다. 분석용 표만 가로 스크롤을 허용한다.
6. 포커스 모달에서 휠·배경 클릭·Tab/Shift+Tab을 확인한다. 두 비포커스 버튼으로 A·B를 열고 다시 A를 눌러 중복 없이 앞으로 오는지 확인한다.
7. A·B는 기본 표와 별도인 예시다. 무수정 닫기, 점수 변경 후 닫기, 원복 후 닫기, 정상 저장 후 닫기, 변경 후 실패 재현으로 저장하고 닫기를 비교한다. 두 번째와 마지막만 [폐기 확인](DESIGN_RULES.md#53-공통)이 필요하다. 계속 편집과 폐기 모두 확인한다.

공통 옵션: 열의 `ellipsis:true`는 말줄임과 전문 툴팁, 표의 `analysisWidth`는 분석용 최소 너비다. 창의 `closeOnSave:false`는 성공 후 창을 유지한다. 호출자가 저장 성공 시에만 `dirty` 비교 기준을 갱신한다.

## 구현 조사와 재사용 경계

### 2차 검수

- 공통 표는 내부 스크롤 요소에 table-responsive를 함께 지정한다. bootstrap-ui.js가 중간에 overflow 래퍼를 추가하면 sticky 기준이 실제 스크롤 요소와 달라진다. 내부는 CSS sticky, 페이지는 기존 상단 가림 높이 보정을 사용한다.
- 비포커스 창의 `closeOnOutside` 기본값은 submit이 있으면 true, 없으면 false다. 비교·참조용으로 저장 동작이 있는 경우 false를 명시한다. 포커스 창에는 적용하지 않는다.
- 검증: A를 열고 빈 여백 클릭 → 닫힘. 변경 후 → 유지. 원복 또는 정상 저장 후 → 닫힘. 변경 후 저장 실패 → 유지, 취소 → 폐기 확인. A를 이동한 뒤 B와 A를 차례로 열어 두 창 유지 및 중복 방지를 확인한다. 보조 표 활동 상세는 여백 클릭으로 닫히지 않는다.

- [화면 전환](../../js/ui-page-navigation.js)과 [계정 메뉴](../../js/users.js)의 허용 목록을 유지한다. 지역·거점·자원·월드맵은 지역 루트, 가방·유저는 유저 루트를 공유한다. 전투 루트는 root다. 라우트와 메뉴 노출은 다르다.
- [기존 스타일](../../css/style.css)은 Bootstrap, CSS 변수, .page/.panel/.data-table/.modal과 화면 ID별 규칙이 혼재한다. [레이아웃](../../js/layout.js)은 사용자 치수 설정도 적용한다. 기존 표의 첫·끝 열 고정 폭, 전투 분석의 우측 정렬과 nowrap을 새 표가 상속하지 않도록 du- 클래스로 분리했다. 별도 뷰어는 character-viewer.css, environment-viewer.css, 3D 지도는 map.css를 쓴다.
- [캐릭터](../../js/character.js)와 [아이템](../../js/equipment-editor-view.js)은 별도 열 정의와 양방향 정렬, [던전](../../js/dungeon.js)은 문자열 비교, [지역 표](../../js/region-table.js)는 필터·가상 스크롤을 결합한다. AI 보고 표도 자체 HTML 생성기다. 기존 함수는 도메인 상태·인덱스에 의존해 직접 공유하지 않고 복사 정렬, 한국어 숫자 인식 비교와 aria-sort 패턴을 재사용했다.
- 숨김 클래스 기반 오버레이와 네이티브 dialog가 공존한다. 캐릭터의 변경 감지와 저장 후 닫기는 별도 정책이다. Bootstrap 버튼·일반 버튼·행별 수정/해제, 인라인 이벤트와 위임 이벤트, 폼별 숫자 검증·상태 문구가 혼재한다. 새 창은 기존 네이티브 방식을 확장한다.
- [아이콘 정의](../ICONS.md)의 표시 매핑과 원본 키 분리를 유지한다. 기존 categoryIconContent의 경로 검증과 배경 처리 경로를 재사용하되 텍스트 대체 시 중복 이름을 피한다. 초상화·장비·기록 스냅샷은 각각 다른 출처다. 숫자는 화면별 로캘 변환·반올림·문자열 조립이 혼재하므로 정렬 키에 표시 문자열을 넘기지 않는다.

## 적용 현황과 예상 난이도

전환 상태: 미착수 → 진행 중 → 검수 대기 → 완료(사용자 승인). 난이도 하=단순 표시, 중=폼·정렬·연동, 상=복합 상태·특수 조작. 모든 페이지는 공통 레이아웃·버튼과 해당 데이터의 아이콘·숫자 표시를 기본 대상으로 한다. 미착수 행의 유의점은 승인된 예외가 아니다.

| 페이지 | 관련 소스 | 적용 대상 | 난이도 | 전환 상태 | 검증 상태 | 예외·유의점 | 기존 코드 제거 여부 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| UI 카탈로그 | [ui-catalog.js](../../js/ui-catalog.js) | 전체 | 중 | 완료 | 사용자 3차 승인 | 메모리 예시 | 신규 |
| 로그 | [logger.js](../../js/logger.js) | 상태 | 하 | 미착수 | 미검증 | 읽기 전용 출력, 갱신·스크롤 | 유지 |
| 진영 | [faction.js](../../js/faction.js) | 표·편집 | 중 | 미착수 | 미검증 | 아이콘·소속 캐릭터 목록, 이름 참조 | 유지 |
| 몬스터 | [monster-manager.js](../../js/monster-manager.js) · [monster.js](../../js/monster.js) | 기본·보조 표, 편집·확인, 상태 | 중 | 검수 대기 | [격리 서버 검증](MONSTER.md) | 스킬 다중 선택·자원 행, 전투 선택 별도 | 구 목록·단일 폼 제거 |
| 캐릭터 | [character.js](../../js/character.js) | 표·편집 | 상 | 미착수 | 미검증 | 정렬·필터·편집 초안·유저 권한 | 유지 |
| 스탯 | [stats.js](../../js/stats.js) | 표·확인 | 상 | 미착수 | 미검증 | 규칙·기본값 dialog와 계산 표시 | 유지 |
| 장비 착용 | [equipment.js](../../js/equipment.js) | 표·참조 | 상 | 미착수 | 미검증 | 슬롯·툴팁·비교·장착 동작 | 유지 |
| 아이템 | [equipment-editor-view.js](../../js/equipment-editor-view.js) | 표·편집 | 중 | 미착수 | 미검증 | 슬롯 필터·원본 인덱스·수정 열 | 유지 |
| 장비 카테고리 | [category.js](../../js/category.js) | 표·입력 | 상 | 미착수 | 미검증 | 인라인 수치 편집·분류 참조 | 유지 |
| 스킬 및 Entity 편집 | [skill.js](../../js/skill.js) · [entity.js](../../js/entity.js) | 표·편집 | 상 | 미착수 | 미검증 | 동적 액션·미리보기·종속 입력 | 유지 |
| 스킬 부가 자원 | [rune.js](../../js/rune.js) | 표·편집 | 중 | 미착수 | 미검증 | 룬 선택·외부 자원 연결 | 유지 |
| 시너지 | [synergy-ui.js](../../js/synergy-ui.js) | 표·편집 | 중 | 미착수 | 미검증 | 조건 편집·오버레이 | 유지 |
| 전투 및 팀 편성 | [battle.js](../../js/battle.js) · [team.js](../../js/team.js) | 아이콘·상태 | 상 | 미착수 | 미검증 | Canvas·참가 선택·슬롯 조작·실시간 상태 | 유지 |
| 전투 테스트 | [simulation.js](../../js/simulation.js) · [simulation-focus.js](../../js/simulation-focus.js) | 표·참조 | 상 | 미착수 | 미검증 | 설정 dialog·일반/집중 분석·비교표 | 유지 |
| 전투 기록 | [record.js](../../js/record.js) | 표·참조 | 상 | 미착수 | 미검증 | 페이지네이션·상세·과거 이미지와 수치 | 유지 |
| 던전 | [dungeon.js](../../js/dungeon.js) | 표·편집 | 상 | 미착수 | 미검증 | 목록 정렬·보상·파티·실행 상태 | 유지 |
| 지역 관리 | [regions.js](../../js/regions.js) · [region-table.js](../../js/region-table.js) | 표·편집 | 상 | 미착수 | 미검증 | 가상 행·시설 비교·지도 연동 | 유지 |
| 자원 관리 | [regions.js](../../js/regions.js) | 표·편집 | 중 | 미착수 | 미검증 | 탭별 검색·정렬·참조 | 유지 |
| 월드맵 및 3D 지도 부속 UI | [worldmap.js](../../js/worldmap.js) · [worldmap-2d.js](../../js/worldmap-2d.js) · [3D](../../assets/world3d/index.html) | 패널·참조 | 상 | 미착수 | 미검증 | 지도 이벤트·패널·던전 진입 | 유지 |
| 거점 활동 및 투기장 | [regions.js](../../js/regions.js) · [arena.js](../../js/arena.js) | 표·확인 | 상 | 미착수 | 미검증 | 이동·예약·활동 상태와 선택 창 | 유지 |
| 유저 현황/유저모드 | [users.js](../../js/users.js) | 표·편집 | 상 | 미착수 | 미검증 | 계정 전환·길드원·접근 제한 | 유지 |
| 인벤토리 | [users.js](../../js/users.js) | 표·참조 | 중 | 미착수 | 미검증 | 유저별 보유량과 사용 동작 | 유지 |
| AI 플레이 테스트·보고 | [ai-play.js](../../js/ai-play.js) · [ai-dashboard.js](../../js/ai-dashboard.js) | 표·상태 | 상 | 미착수 | 미검증 | 진행 갱신·자체 비교표·상세 | 유지 |
| 아이콘 관리 | [icons.js](../../js/icons.js) | 표·편집 | 중 | 미착수 | 미검증 | 미리보기·매핑 해제·파일 입력 | 유지 |
| 이미지 생성 설정 | [image-generator.js](../../js/image-generator.js) | 입력·상태 | 중 | 미착수 | 미검증 | 공급자별 입력·생성 진행 상태 | 유지 |
| 레이아웃 설정 | [layout.js](../../js/layout.js) | 표·입력 | 중 | 미착수 | 미검증 | 단위·페이지별 사용자 치수 | 유지 |
| 캐릭터 뷰어·기존 버전·환경 뷰어 | [character-viewer](../../character-viewer.html) · [character-viewer-legacy](../../character-viewer-legacy.html) · [environment-viewer](../../environment-viewer.html) | 입력·참조 | 상 | 미착수 | 미검증 | 별도 HTML·Three.js 조작과 편집 패널 | 유지 |

시설 미리보기·감사 HTML은 문서용 산출물, balance의 복제본은 과거 벤치마크이므로 앱 전환 대상과 구분한다.

## 사용 계약

- DesignUI.page(host, title, actions, filters, ...content)는 전용 호스트 내용을 교체한다. button은 Promise가 끝날 때까지 비활성화한다. field는 node와 input을 반환한다. required, min, max, step, readOnly 등은 실제 정책을 전달한다. status와 notify는 상태와 일시 알림이다.
- table은 node와 update(rows)를 반환한다. columns에 key 또는 value(row), label, type(number/date/기본 문자), 선택적 digits·width·render(value,row)·sortable:false를 지정한다. 날짜는 ISO 또는 시각값을 사용한다. secondary:true는 보조 표다. onRow와 안정적인 rowKey(기본 id)를 제공한다. update로 같은 표를 갱신해야 정렬·선택·스크롤을 재사용한다. 필터·페이지네이션은 호출자가 소유한다.
- identity는 이름과 src, classIcon 또는 group/key 매핑을 받는다. number는 표시 전용이다. 식별자는 문자 열로 둔다. DOM 노드나 일반 텍스트를 전달하며 사용자 문자열을 HTML로 해석하지 않는다.
- focusModal은 showModal, floatingDialog는 show를 사용한다. 창의 host는 표 갱신으로 교체되지 않는 영역으로 둔다. 비포커스 창 key는 화면·데이터·용도를 포함한다. 내용은 content, 변경 여부는 dirty, 저장은 submit으로 연결한다. false 반환 시 열어 두고 예외 발생 시 입력을 보존한다. 복구가 어려운 동작은 확인 창에서 실행한다.

## 후속 전환

[몬스터 관리](MONSTER.md)의 사용자 검수 후 다음 페이지를 전환한다. [캐릭터](../CHARACTER_UI.md)의 3가지 종료 선택, [아이템](../ITEM_MANAGEMENT.md)의 최소 폭과 수정 열, [팀](../TEAM_UI.md)의 편성 동작은 해당 페이지 전환 시 별도 검토한다. 가상화·서버 페이지네이션·단위·기존 사용자 치수나 화면 이동 시 창 유지 등 카탈로그 밖의 요구는 페이지별로 승인 범위를 확인한다.
