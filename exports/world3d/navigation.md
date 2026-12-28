# 이동망 정적 검증

일반 830 (탐험거점 포함), 탐험지역 10, 3D 840, 예약 0.
3D 누락 [], 초과 [], 중복(원본/3D) [] / [], 좌표·레이어 캐시 불일치 [].
검토 좌표 128: {'steep': 109, '절벽': 15, 'sea': 2, 'lake': 2}. 절벽은 격자 중심과 실제 표면 판정 차이.
경로 1478, 검토 중 1478, 차단 0, 전체 고립 138.

검토 경로 포함, 통행 조건·방향을 무시한 약연결 기준. 국내 연결망은 국외 경유 제외, 고립은 국외 연결 포함.

|국가·세력|거점|국내 경로|국내 연결망 수|최대 연결망 거점|고립|
|---|---:|---:|---:|---:|---:|
|쥬신|40|97|1|40|0|
|슈련|30|20|15|6|11|
|달빛교단|60|91|13|48|11|
|릴마리온|25|32|6|5|1|
|신성교단|20|20|7|14|6|
|북방한계령 이북|15|12|4|12|3|
|소악마 군단|30|33|11|20|10|
|쀼랜드|35|84|1|35|0|
|돌연변이|30|73|1|30|0|
|남부 대륙 공동수도권|5|6|1|5|0|
|철의 요정|25|17|10|16|9|
|숲의 요정|30|55|3|28|2|
|누레아 왕국|25|53|2|14|0|
|중립지대|15|35|1|15|0|
|뤼크 왕국|80|188|4|77|3|
|휼제국|100|226|9|81|7|
|프라가 제국|130|203|34|95|31|
|테오카틀 왕국|80|145|12|69|11|
|퓐프크로넨 산맥|40|4|36|4|33|
|봉인의 섬|15|29|1|15|0|
|누레아 죽음의 땅 (탐험지역)|10|20|1|10|0|

## 경로 테스트

- 검토 포함 True: {'path': ['PRAGA-001', 'PRAGA-013', 'PRAGA-007', 'PRAGA-010'], 'distance': 34.563, 'seconds': 34.563}
- 검토 포함 False: {'error': '연결 경로 없음: 검토 중'}

## 고립 거점

FOREST-013, FOREST-020, HOLY-006, HOLY-008, HOLY-009, HOLY-014, HOLY-017, HOLY-019, HYUL-014, HYUL-024, HYUL-026, HYUL-038, HYUL-041, HYUL-053, HYUL-055, IMP-001, IMP-008, IMP-010, IMP-011, IMP-013, IMP-014, IMP-015, IMP-016, IMP-027, IMP-028, IRON-003, IRON-005, IRON-006, IRON-011, IRON-014, IRON-016, IRON-019, IRON-023, IRON-024, MOON-017, MOON-030, MOON-032, MOON-036, MOON-037, MOON-042, MOON-045, MOON-048, MOON-049, MOON-051, MOON-052, MOUNT-002, MOUNT-003, MOUNT-004, MOUNT-005, MOUNT-006, MOUNT-007, MOUNT-008, MOUNT-009, MOUNT-010, MOUNT-011, MOUNT-012, MOUNT-013, MOUNT-014, MOUNT-015, MOUNT-016, MOUNT-017, MOUNT-018, MOUNT-021, MOUNT-022, MOUNT-024, MOUNT-025, MOUNT-027, MOUNT-028, MOUNT-029, MOUNT-030, MOUNT-031, MOUNT-033, MOUNT-034, MOUNT-035, MOUNT-036, MOUNT-037, MOUNT-039, MOUNT-040, NAV-006, NORTH-006, NORTH-014, NORTH-015, PRAGA-015, PRAGA-016, PRAGA-017, PRAGA-018, PRAGA-019, PRAGA-020, PRAGA-021, PRAGA-022, PRAGA-024, PRAGA-026, PRAGA-027, PRAGA-028, PRAGA-029, PRAGA-030, PRAGA-032, PRAGA-033, PRAGA-035, PRAGA-036, PRAGA-039, PRAGA-075, PRAGA-077, PRAGA-080, PRAGA-084, PRAGA-087, PRAGA-088, PRAGA-090, PRAGA-093, PRAGA-099, PRAGA-100, PRAGA-102, PRAGA-103, RYUK-018, RYUK-035, RYUK-038, SHU-001, SHU-002, SHU-003, SHU-006, SHU-007, SHU-009, SHU-012, SHU-016, SHU-017, SHU-019, SHU-020, TEO-009, TEO-010, TEO-015, TEO-036, TEO-045, TEO-049, TEO-052, TEO-055, TEO-058, TEO-071, TEO-079

## 좌표 검토

|ID|이름|사유|
|---|---|---|
|SHU-001|모토라|steep|
|SHU-002|키마웨|절벽|
|SHU-003|지와라|steep|
|SHU-006|춤바라|steep|
|SHU-007|은고메|steep|
|SHU-009|바하리|절벽|
|SHU-012|음와니|steep|
|SHU-016|키시와|절벽|
|SHU-017|카부라|절벽|
|SHU-019|사바나|steep|
|SHU-020|키사라|절벽|
|MOON-017|쇼카푸라|steep|
|MOON-030|카일라사|steep|
|MOON-032|파르바타|steep|
|MOON-036|샨티기리|steep|
|MOON-037|두르가푸르|steep|
|MOON-042|바수다|steep|
|MOON-045|수바르나|steep|
|MOON-048|아므리타|절벽|
|MOON-049|메가라|절벽|
|MOON-051|사가라|steep|
|MOON-052|모티푸르|steep|
|NAV-006|지크스하임|절벽|
|HOLY-006|아이젠슈네|steep|
|HOLY-008|슈네크로이츠|steep|
|HOLY-009|에비히탈|steep|
|HOLY-014|발트하임|steep|
|HOLY-017|탄넨탈|steep|
|HOLY-019|팍스|sea|
|NORTH-006|타마르|steep|
|NORTH-014|아수르|steep|
|IMP-001|디스|steep|
|IMP-008|루체르노|steep|
|IMP-010|바르바리차|steep|
|IMP-011|알리키노|steep|
|IMP-013|카냐초|steep|
|IMP-014|리비코코|steep|
|IMP-015|드라기냐초|steep|
|IMP-016|파르파렐로|steep|
|IMP-027|인페르네토|steep|
|IMP-028|페카투치오|절벽|
|IRON-003|모르바르|절벽|
|IRON-005|카르탈|steep|
|IRON-006|타르곤|steep|
|IRON-011|타르벨|steep|
|IRON-014|린카르|steep|
|IRON-016|카르드룬|steep|
|IRON-024|카르룬|steep|
|FOREST-013|탈레린|steep|
|FOREST-020|탈리엔|sea|
|RYUK-018|우테스|steep|
|RYUK-035|글루보코예|lake|
|RYUK-038|오스트로프|lake|
|HYUL-014|퉁저우|steep|
|HYUL-024|카이펑|절벽|
|HYUL-026|쉬창|steep|
|HYUL-038|란저우|steep|
|HYUL-041|칭양|steep|
|HYUL-053|마오저우|steep|
|HYUL-055|진촨|steep|
|PRAGA-015|프리덴스토어|steep|
|PRAGA-016|크로이츠브뤼케|steep|
|PRAGA-017|하일리겐베크|steep|
|PRAGA-019|펠젠토어|steep|
|PRAGA-020|브뤼켄바흐|steep|
|PRAGA-022|호엔베르크|steep|
|PRAGA-026|베르크하임|steep|
|PRAGA-027|에르츠도르프|steep|
|PRAGA-028|탄넨베르크|steep|
|PRAGA-029|알펜호프|steep|
|PRAGA-030|티프탈|steep|
|PRAGA-032|펠젠브뤼케|steep|
|PRAGA-033|라우슈바흐|steep|
|PRAGA-035|클람도르프|steep|
|PRAGA-036|아벤트펠스|steep|
|PRAGA-039|쾨니히스그라프|steep|
|PRAGA-075|탄넨하임|steep|
|PRAGA-077|빌트바흐|steep|
|PRAGA-080|블라우바스티온|steep|
|PRAGA-084|룬넨호프|steep|
|PRAGA-087|마기어토어|steep|
|PRAGA-088|네벨잘|steep|
|PRAGA-090|바펜라거|steep|
|PRAGA-093|로스하임|steep|
|PRAGA-099|오스트토어|steep|
|PRAGA-100|호엔파스|steep|
|PRAGA-102|베르크슈타이크|steep|
|PRAGA-103|그렌츠펠스|steep|
|TEO-009|쿨우아칸|steep|
|TEO-010|소치밀코|절벽|
|TEO-015|테틀란|절벽|
|TEO-036|오스토틀란|steep|
|TEO-045|아우에우에틀란|steep|
|TEO-049|토치틀란|절벽|
|TEO-052|칠란|steep|
|TEO-055|테포스틀란|steep|
|TEO-058|테스카테페크|steep|
|TEO-071|아틀라말코|steep|
|MOUNT-002|미텔파스|steep|
|MOUNT-003|호흐마르크트|steep|
|MOUNT-004|라스트하임|steep|
|MOUNT-005|펠젠호프|steep|
|MOUNT-006|베르게르베르게|절벽|
|MOUNT-007|슈타인촐|steep|
|MOUNT-009|바이스티거호프|steep|
|MOUNT-010|바이스펠스|steep|
|MOUNT-011|바이스크바엘레|steep|
|MOUNT-012|티거파스|steep|
|MOUNT-013|슈네브뤼케|steep|
|MOUNT-014|베스트촐|steep|
|MOUNT-015|펠스라스트|steep|
|MOUNT-017|드라헨크바엘레|steep|
|MOUNT-018|블라우탈|steep|
|MOUNT-021|드라헨브뤼케|steep|
|MOUNT-022|오스트라스트|steep|
|MOUNT-024|노르트파스|steep|
|MOUNT-025|둔켈펠스|steep|
|MOUNT-027|슈바르츠크바엘레|steep|
|MOUNT-028|노르트촐|steep|
|MOUNT-029|로트포겔호프|steep|
|MOUNT-030|로트펠스|steep|
|MOUNT-031|몬트크바엘레|steep|
|MOUNT-033|포겔라스트|steep|
|MOUNT-035|골트드라헨호프|steep|
|MOUNT-036|힘멜스제|steep|
|MOUNT-037|골트크바엘레|steep|
|MOUNT-039|호흐라스트|steep|
|MOUNT-040|골트촐|steep|
