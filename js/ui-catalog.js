// Synthetic, session-only rows. No gameplay data or API writes.
function renderUiCatalog(host) {
  const {el, page, table, identity, button, field, status, notify, floatingDialog, focusModal} = DesignUI;
  const names = ['가람','나래','다온','라온','마루','보라'];
  const rows = Array.from({length:18}, (_,i) => ({
    id:'C-' + (1001+i), name:names[i%6] + ' ' + (1+Math.floor(i/6)),
    src:i%6 === 5 ? '' : 'assets/images/portraits/character-00' + (1+i%5) + '.png',
    points:[1000,0,null,-1500,1000000,98][i%6],
    date:'2027-01-' + String(18-i).padStart(2,'0')
  }));
  const search = field('이름 검색',{type:'search',placeholder:'캐릭터 이름'});
  const filter = field('점수',{choices:[['all','전체'],['known','기록 있음'],['missing','기록 없음']]});
  const nameColumn = {label:'이름',key:'name',render:(name,row) => identity(name,row)};
  const points = {label:'점수',key:'points',type:'number'};
  const main = table({label:'기본 테이블',rows,onRow:edit,columns:[
    {label:'코드',key:'id',width:'19%'}, nameColumn, {...points,width:'24%'},
    {label:'기준일',key:'date',type:'date',width:'26%'}
  ]});
  const sub = table({label:'보조 테이블',secondary:true,columns:[
    {label:'활동',key:'name',render:(name,row) => identity(name,{group:'activity',key:row.id})},
    {label:'변동량',type:'number',key:'change',digits:2},
    {label:'상태',key:'state',render:(value,row) => status(row.kind,value)}
  ],rows:[
    {id:'hunt',name:'사냥',change:1500,kind:'success',state:'완료'},
    {id:'move',name:'이동',change:-1250.5,kind:'warning',state:'주의'},
    {id:'inn',name:'숙소',change:0,kind:'neutral',state:'대기'},
    {id:'gather',name:'채집',change:2400,kind:'success',state:'완료'},
    {id:'fish',name:'낚시',change:180,kind:'neutral',state:'대기'},
    {id:'mine',name:'채광',change:3050,kind:'success',state:'완료'},
    {id:'training',name:'훈련소',change:-1000,kind:'warning',state:'주의'},
    {id:'market',name:'토산물 상점',change:12750,kind:'success',state:'완료'},
    {id:'shop',name:'소모품점',change:-2300,kind:'warning',state:'주의'}
  ],onRow:row => floatingDialog({host,key:'activity:'+row.id,title:'활동 상세',
    content:el('div','du-line',identity(row.name,{group:'activity',key:row.id}),
      DesignUI.number(row.change,2),status(row.kind,row.state))})});

  const details = rows.map((row,i) => ({
    ...row, level:10+i, rank:i+1, wins:32-i, losses:i, gold:12000+i*120,
    group:['정찰대','수비대','지원대'][i%3], zone:['북부','남부'][i%2],
    note:'원정 기록 ' + (i+1) + ' · 다음 집결지까지 이동 경로를 확인합니다.',
    description:'장거리 이동 후 휴식하고 부족한 보급품을 보충합니다. ' + row.id
  }));
  const columns = [
    {...nameColumn,width:'12%'},{label:'코드',key:'id',width:'7%'},
    {label:'조',key:'group',width:'7%'},{label:'지역',key:'zone',width:'6%'},
    ...[['순위','rank'],['레벨','level'],['승','wins'],['패','losses']].map(([label,key]) =>
      ({label,key,type:'number',width:'5%'})),
    {...points,width:'9%'},{label:'골드',key:'gold',type:'number',width:'8%'},
    {label:'기준일',key:'date',type:'date',width:'10%'},
    {label:'메모',key:'note',ellipsis:true,width:'9%'},
    {label:'설명',key:'description'}
  ];
  function inspect(row) {
    floatingDialog({host,key:'sample:'+row.id,title:'기록 상세 · ' + row.id,resize:true,
      content:el('div','du-page',identity(row.name,row),el('p','',row.note),el('p','',row.description))});
  }
  const compact = table({label:'13열 자동 너비',columns,rows:details,onRow:inspect});
  const analysis = table({label:'13열 비교 분석',columns,rows:details,analysisWidth:'90rem',onRow:inspect});

  function refresh() {
    main.update(rows.filter(row => row.name.includes(search.input.value.trim()) &&
      (filter.input.value === 'all' || (row.points == null) === (filter.input.value === 'missing'))));
  }
  search.input.addEventListener('input',refresh);
  filter.input.addEventListener('change',refresh);

  function edit(row, keepOpen = false) {
    const original = String(row.points ?? '');
    const score = field('점수 (필수, 정수)',{type:'number',value:original,required:true,step:1});
    const fail = field('저장 예시',{choices:[['ok','정상'],['fail','실패 재현']]});
    const current = () => score.input.value === '' ? null : score.input.valueAsNumber;
    const dirty = () => score.input.validity.badInput || current() !== row.points;
    const state = status('neutral','변경 없음');
    score.input.addEventListener('input',() => {
      state.textContent = dirty() ? '저장하지 않은 변경사항이 있습니다.' : '변경 없음';
    });
    floatingDialog({host,key:'catalog:'+row.id,title:'비포커스 · 점수 수정 · ' + row.id,resize:true,
      content:el('div','du-page',identity(row.name,row),score.node,fail.node,state),
      dirty,closeOnSave:!keepOpen,
      submit:() => {
        if (fail.input.value === 'fail') throw new Error('저장 예시를 정상으로 변경하세요.');
        row.points = score.input.valueAsNumber;
        state.textContent = '저장 완료 · 변경 없음';
        refresh();
        notify('예시 점수를 저장했습니다.','success',host);
      }});
  }

  const sampleA = {...rows[0],id:'A'};
  const sampleB = {...rows[1],id:'B'};
  const states = el('div','du-line');
  const samples = [
    ['loading','로딩','데이터를 불러오는 중입니다…'],
    ['empty','빈 목록','데이터가 없습니다.'],
    ['error','오류','목록을 불러오지 못했습니다. 연결을 확인하고 다시 시도하세요.'],
    ['success','완료','목록을 불러왔습니다.']
  ];
  const actions = samples.map(([kind,label,message]) => button(label,() => {
    states.replaceChildren(status(kind,message));
  }));
  states.append(status('loading',samples[0][2]));
  page(host,'UI 카탈로그',[
    button('알림 표시',() => notify('작업이 완료되었습니다.','success',host),'primary'),
    button('검색 조건 초기화',() => focusModal({host,title:'검색 조건 초기화',
      content:'이름 검색과 점수 필터를 초기화하시겠습니까?',action:'초기화',kind:'danger',
      submit:() => {
        search.input.value = '';
        filter.input.value = 'all';
        refresh();
        notify('검색 조건을 초기화했습니다.','success',host);
      }}),'danger')
  ],[search.node,filter.node],
    el('h4','','모달 및 미저장 확인'),
    el('div','du-line',
      button('포커스 모달 열기',() => focusModal({host,title:'포커스 모달',
        content:'배경 클릭과 스크롤이 차단됩니다. Tab 키로 창 안에서 이동하세요.',
        action:'확인',submit:() => {}}),'primary'),
      button('비포커스 모달 열기',() => edit(sampleA,true)),
      button('다른 비포커스 모달 열기',() => edit(sampleB,true))),
    el('small','','위 두 수정 창은 저장 후에도 열려 있습니다. 점수를 바꾼 뒤 저장 예시에서 정상 또는 실패 재현을 선택하세요.'),
    el('h4','','기본 테이블 · 행 클릭 시 비포커스 수정 창'),
    main.node,el('h4','','보조 테이블 · 읽기 전용 상세'),sub.node,
    el('h4','','13열 자동 너비 · 메모는 말줄임과 툴팁, 설명은 줄바꿈'),compact.node,
    el('h4','','분석용 예외 · 13열 가로 스크롤'),analysis.node,
    el('h4','','상태 표시'),el('div','du-line',...actions),states,
    el('small','','예시 데이터만 사용하며 새로고침하면 변경 내용이 사라집니다.'));
}
