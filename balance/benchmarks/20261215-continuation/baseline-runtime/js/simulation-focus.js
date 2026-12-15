/* Focus report uses the immutable plan stored with the selected job. */
const SimulationFocusReport = (() => {
  const html=value=>escapeHtml(String(value ?? ''));
  const number=value=>Number(value || 0).toLocaleString('ko-KR',{maximumFractionDigits:2});
  function icon(item,label) {
    const source=recordImagePath(item?.icon || item?.image || '');
    const equipment=label && item?.slot && typeof equipmentItemIcon==='function'?equipmentItemIcon(item):'';
    return `<span class="simulation-setting-icon" title="${html(item?.name || label)}">${source?`<img src="${html(source)}" alt="${html(item.name)}">`:equipment || `<span class="icon-fallback">${html((item?.name || '—').slice(0,2))}</span>`}<span>${html(label)}</span><span>${html(item?.name || '미착용')}</span></span>`;
  }
  function setting(plan,variant) {
    const optional=variant.skillIds.map(id=>plan.catalog.skills.find(s=>s.id===id)).filter(s=>s?.slot==='optional');
    const legacy=!plan.catalog.skills.some(s=>s.slot);
    return `<p><strong>스탯:</strong> ${plan.catalog.stats.map(s=>`${html(s.label)} ${number(variant.attributes[s.key])}`).join(' · ')}</p>
      <h5>${legacy?'스킬 (이전 기록: 선택 구분 없음)':'선택 스킬'}</h5><div class="simulation-setting-icons">${(legacy?variant.skillIds.map(id=>plan.catalog.skills.find(s=>s.id===id)||{name:id}):optional).map(s=>icon(s,'')).join('') || '선택 없음'}</div>
      <h5>장비</h5><div class="simulation-setting-icons">${plan.catalog.slots.map(s=>icon(s.items.find(i=>i.id===variant.equipment[s.key]),s.label)).join('')}</div>`;
  }
  function render(run) {
    const plan=run.focusPlan,summary=run.focusSummary;
    const labels={COMPLETED:'완료',CANCELLED:'중단',FAILED:'실패'};
    return `<h4>캐릭터 집중 분석 보고서 · ${html(plan.name)}</h4><p>${html(labels[run.status] || run.status)} · ${number(run.completed)} / ${number(run.settings.count)}회 · Seed ${run.settings.seed}</p>
      ${run.error?`<p class="simulation-error">${html(run.error)}</p>`:''}
      <p>조합 공간 상한 ${html(plan.rawSpace)}개 · 선정 세팅 ${plan.variants.length}개 · 스탯 ${html(plan.statAllocation || '50/50/50')} · 추천 최소 ${summary.minSamples}회</p>
      <p class="simulation-note">장비 슬롯 간 제약 적용 전의 조합 공간입니다. 전체 공간을 모두 검증했다는 뜻이 아닙니다. 같은 회차에서는 세팅 간 동일 편성·Seed를 사용하고 회차마다 무작위 편성과 진영 교대를 적용합니다. 전투 규모는 합산하지 않습니다.</p>
      <ul>${plan.notes.map(note=>`<li>${html(note)}</li>`).join('')}</ul>
      ${plan.skippedSizes.length?`<p>등록 인원 부족으로 제외한 규모: ${plan.skippedSizes.map(n=>`${n}:${n}`).join(', ')}</p>`:''}
      ${summary.stages.map(stage=>{
        const best=stage.ranking.find(r=>r.variantId===stage.best),variant=plan.variants.find(v=>v.id===stage.best);
        const measured=stage.ranking.filter(r=>r.battles),min=measured.length?Math.min(...measured.map(r=>r.battles)):0,max=measured.length?Math.max(...measured.map(r=>r.battles)):0;
        return `<section><h4>${stage.teamSize} vs ${stage.teamSize} · ${number(stage.completed)} / ${number(stage.planned)}회</h4>
          <p>측정 세팅 ${measured.length}/${plan.variants.length}개 · 측정 세팅별 ${min}~${max}회 출전</p>
          ${best?`<p><strong>${stage.provisional?'표본 부족 · 임시 최고 관측 후보':'표본 기준 충족 · 최고 관측 후보'}: </strong> · ${number(best.winRate)}% (${best.wins}승/${best.battles}회) · 같은 최고 승률 ${stage.tiedBest}개</p><button type="button" class="simulation-setting-preview" data-focus-setting="${html(variant.id)}">${setting(plan,variant)}</button>`:'<p>미측정: 앞 단계에서 예산이 소진되었거나 작업이 중단되었습니다.</p>'}
          <p class="simulation-note">무승부·시간 초과도 승률 분모에 포함합니다. ${stage.provisional?'표본이 부족하므로 최적 세팅으로 확정하지 않습니다.':'표본 기준 충족만으로 통계적 우월성을 확정하지 않습니다.'} 예산이 회차 중 끝나면 세팅별 표본 수가 다를 수 있습니다.</p>
          <div class="simulation-table-wrap"><table class="data-table"><thead><tr><th>세팅</th><th>출전</th><th>승/패</th><th>무승부/시간 초과</th><th>승률</th><th>DPS</th><th>HPS</th><th>평균 생존(초)</th><th>표본</th></tr></thead><tbody>${stage.ranking.map(r=>`<tr><th><button type="button" class="simulation-setting-preview" data-focus-setting="${html(r.variantId)}">${setting(plan,plan.variants.find(v=>v.id===r.variantId))}</button></th><td>${r.battles}</td><td>${r.wins}/${r.losses}</td><td>${r.draws}/${r.timeouts}</td><td>${r.winRate==null?'미측정':number(r.winRate)+'%'}</td><td>${number(r.dps)}</td><td>${number(r.hps)}</td><td>${number(r.survival)}</td><td>${r.lowSample?'부족':'충족'}</td></tr>`).join('')}</tbody></table></div></section>`;
      }).join('')}
      <dialog class="simulation-setting-dialog" aria-labelledby="simulationSettingTitle"><header><h4 id="simulationSettingTitle"></h4><button type="button" data-close-setting aria-label="세팅 상세 닫기">닫기</button></header><div data-setting-body></div></dialog>
      <p class="simulation-note">보고서는 관측 결과를 로컬에서 집계합니다. 생성형 AI·토큰 비용은 없으며 원본 캐릭터에 추천을 자동 적용하지 않습니다.</p>`;
  }
  function bind(host,run) {
    const dialog=host.querySelector('dialog');
    host.querySelectorAll('[data-focus-setting]').forEach(button=>button.addEventListener('click',()=>{
      const variant=run.focusPlan.variants.find(v=>v.id===button.dataset.focusSetting);
      if(!variant)return;
      dialog.querySelector('h4').textContent=run.focusPlan.name;
      dialog.querySelector('[data-setting-body]').innerHTML=setting(run.focusPlan,variant);
      dialog.querySelectorAll('img').forEach(img=>img.addEventListener('error',()=>{const fallback=document.createElement('span');fallback.className='icon-fallback';fallback.textContent=img.alt.slice(0,2)||'—';img.replaceWith(fallback);},{once:true}));
      dialog.showModal();
    }));
    dialog.querySelector('[data-close-setting]').onclick=()=>dialog.close();
    dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();}});
  }
  return {render,bind};
})();
