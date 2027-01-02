// Opt-in DOM components. Callers own data, filtering and persistence.
const DesignUI = (() => {
  const missing = value => value == null || value === '' || Number.isNaN(value);
  const collator = new Intl.Collator('ko', {numeric:true});
  const windows = new Map();
  let layer = 1050, serial = 0;

  function el(tag, className = '', ...children) {
    const node = document.createElement(tag);
    node.className = className;
    node.append(...children);
    return node;
  }

  function number(value, digits) {
    if (missing(value) || !Number.isFinite(Number(value))) return '-';
    const options = digits == null ? {maximumSignificantDigits: 17}
      : {minimumFractionDigits:digits, maximumFractionDigits:digits};
    return Number(value).toLocaleString('ko-KR', options);
  }

  function identity(name, {src, group, key, classIcon} = {}) {
    const label = missing(name) ? '-' : String(name);
    const icon = el('span', 'du-icon', '◆');
    icon.setAttribute('aria-hidden', 'true');
    const paths = [src, classIcon].filter(Boolean);
    if (group) {
      const template = document.createElement('template');
      template.innerHTML = categoryIconContent(group, key, label);
      const mapped = template.content.querySelector('img');
      if (mapped) paths.push(mapped);
    }
    function next() {
      const path = paths.shift();
      if (!path) return icon.replaceChildren('◆');
      const img = path instanceof HTMLImageElement ? path : new Image();
      img.alt = '';
      img.onerror = next;
      if (typeof path === 'string') img.src = path;
      icon.replaceChildren(img);
    }
    next();
    return el('span', 'du-identity', icon, el('span','',label));
  }

  function button(label, action, kind = 'neutral') {
    const b = el('button', 'du-btn du-' + kind, label);
    b.type = 'button';
    b.onclick = () => {
      if (b.disabled) return;
      const result = action(b);
      if (result?.then) {
        b.disabled = true;
        return Promise.resolve(result).finally(() => { b.disabled = false; });
      }
    };
    return b;
  }

  function field(label, {choices, ...props} = {}) {
    const input = el(choices ? 'select' : 'input', 'du-input');
    if (choices) for (const [value,text] of choices) input.add(new Option(text,value));
    Object.assign(input,props);
    const error = el('small','du-error');
    error.setAttribute('aria-live','polite');
    input.oninvalid = input.oninput = () => {
      error.textContent = input.validationMessage;
      input.setAttribute('aria-invalid', String(!input.validity.valid));
    };
    return {input, node:el('label','du-field',label + (props.required ? ' *' : ''),input,error)};
  }

  function status(kind, message) {
    const node = el('div','du-state du-' + kind,message);
    node.setAttribute('role',kind === 'error' ? 'alert' : 'status');
    return node;
  }

  function notify(message, kind = 'success', host = document.body) {
    host.querySelector(':scope > .du-toast')?.remove();
    const toast = status(kind,message);
    toast.classList.add('du-toast');
    host.append(toast);
    setTimeout(() => toast.remove(), 3000);
  }

  function page(host, title, actions, filters, ...content) {
    host.replaceChildren(el('div','du-page',el('header','du-line',el('h3','',title),...actions),
      ...(filters.length ? [el('div','du-line',...filters)] : []), ...content));
  }

  // Sticky positioning follows the inner scroll port. Offset it only when
  // the page clips that port, keeping the actual sortable header in place.
  function pinHeaders() {
    for (const port of document.querySelectorAll('.du-scroll')) {
      const bounds = port.getBoundingClientRect();
      if (!bounds.height) continue;
      const offset = Math.max(0, -bounds.top - port.clientTop);
      const value = Math.min(offset, port.clientHeight) + 'px';
      if (port.style.getPropertyValue('--du-pin') !== value) {
        port.style.setProperty('--du-pin', value);
      }
    }
  }
  window.addEventListener('scroll', pinHeaders, {passive:true});
  window.addEventListener('resize', pinHeaders);

  function table({label, columns, rows = [], secondary = false, analysisWidth, onRow, rowKey = row => row.id}) {
    const head = el('tr'), body = el('tbody');
    const grid = el('table','du-table' + (secondary ? ' du-sub' : ''),el('thead','',head),body);
    grid.setAttribute('aria-label',label);
    // bootstrap-ui.js reuses this port instead of adding a second overflow ancestor.
    const node = el('div','du-scroll table-responsive',grid);
    if (analysisWidth) grid.style.minWidth = analysisWidth;
    if (columns.length >= 10) grid.classList.add('du-dense');
    new ResizeObserver(pinHeaders).observe(node);
    node.tabIndex = 0;
    let active = null, direction = 0, selected;
    const read = (row,c) => c.value ? c.value(row) : row[c.key];
    function compare(a,b) {
      const x = read(a,active), y = read(b,active);
      if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y));
      if (active.type === 'number') return Number(x) - Number(y);
      if (active.type === 'date') return new Date(x) - new Date(y);
      return collator.compare(x,y);
    }
    for (const c of columns) {
      const th = el('th');
      th.scope = 'col';
      if (c.width) th.style.width = c.width;
      if (c.sortable === false) th.textContent = c.label;
      else {
        const sort = button(c.label, () => {
          direction = active !== c ? 1 : direction === 1 ? -1 : 0;
          active = direction ? c : null;
          draw();
        }, 'sort');
        th.append(sort);
        th.onclick = event => { if (event.target === th) sort.click(); };
      }
      head.append(th);
    }
    function draw() {
      const top = node.scrollTop;
      columns.forEach((c,i) => {
        const th = head.cells[i];
        if (th.firstElementChild) th.setAttribute('aria-sort',active !== c ? 'none' :
          direction === 1 ? 'ascending' : 'descending');
      });
      const view = active ? [...rows].sort((a,b) => direction * compare(a,b)) : rows;
      const fragment = document.createDocumentFragment();
      if (!view.length) {
        const cell = el('td','',status('empty','데이터가 없습니다.'));
        cell.colSpan = columns.length;
        fragment.append(el('tr','',cell));
      }
      for (const row of view) {
        const tr = el('tr');
        if (onRow) {
          tr.tabIndex = 0;
          tr.classList.toggle('du-selected', selected !== undefined && selected === rowKey(row));
          tr.onclick = event => {
            if (event.target.closest('button,a,input,select,textarea,label')) return;
            selected = rowKey(row);
            body.querySelector('.du-selected')?.classList.remove('du-selected');
            tr.classList.add('du-selected');
            onRow(row);
          };
          tr.onkeydown = e => {
            if (e.target === tr && ['Enter',' '].includes(e.key)) {
              e.preventDefault();
              tr.click();
            }
          };
        }
        for (const c of columns) {
          const v = read(row,c);
          const output = c.render ? c.render(v,row) : c.type === 'number' ? number(v,c.digits) : v;
          const cell = el('td','',missing(output) ? '-' : output);
          if (c.ellipsis) {
            cell.classList.add('du-ellipsis');
            cell.title = cell.textContent;
          }
          tr.append(cell);
        }
        fragment.append(tr);
      }
      body.replaceChildren(fragment);
      node.scrollTop = top;
    }
    draw();
    return {node,update(next) { rows = next; draw(); }};
  }

  // Only a completed background click can dismiss the frontmost editor.
  // Wait until the target handler has had a chance to open or raise a sibling.
  let outsideStart;
  const inDialog = target => target.closest('dialog,[role="dialog"],[role="alertdialog"],.modal');
  document.addEventListener('pointerdown', event => {
    outsideStart = null;
    if (!windows.size || event.button !== 0 || !event.isPrimary || inDialog(event.target)) return;
    for (const entry of windows.values()) {
      if (!entry.box.open || !entry.box.getClientRects().length) continue;
      if (!outsideStart || +entry.box.style.zIndex > +outsideStart.box.style.zIndex) outsideStart = entry;
    }
  },true);
  document.addEventListener('pointercancel', () => { outsideStart = null; },true);
  document.addEventListener('click', event => {
    const entry = outsideStart;
    outsideStart = null;
    if (!entry || !event.detail || inDialog(event.target)) return;
    const before = layer;
    setTimeout(() => {
      if (layer === before && !document.querySelector('dialog:modal')) entry.dismiss();
    },0);
  },true);

  function dialog({host = document.body, key, title, content, modal = false, resize = false,
                   dirty = () => false, submit, action = '저장', kind = 'primary',
                   cancelLabel = '취소', closeOnSave = true, closeOnOutside = Boolean(submit)}) {
    if (!modal && windows.get(key)?.box.open) return windows.get(key).raise();
    const box = el('dialog','du-window');
    const heading = el('h4','',title);
    heading.id = 'du-title-' + ++serial;
    box.setAttribute('aria-labelledby',heading.id);
    let busy = false;
    function close() {
      if (busy) return;
      if (!dirty()) return box.close();
      const prompt = dialog({host:box,modal:true,title:'저장하지 않은 변경사항',
        content:'변경사항을 폐기하고 창을 닫으시겠습니까?',
        cancelLabel:'계속 편집',action:'변경사항 폐기',kind:'danger',
        submit:() => { prompt.addEventListener('close', () => box.close(), {once:true}); }});
    }
    const bar = el('header','du-line',heading,button('닫기',close));
    const area = el('div','du-content',content);
    box.append(bar,area);
    if (submit) {
      const save = button(action,async () => {
        for (const input of area.querySelectorAll('input,select,textarea')) {
          if (!input.reportValidity()) return;
        }
        busy = true;
        area.inert = true;
        try {
          if (await submit() !== false) {
            area.querySelector(':scope > .du-save-error')?.remove();
            if (closeOnSave) box.close();
          }
        } catch (error) {
          area.querySelector(':scope > .du-save-error')?.remove();
          const warning = status('error','저장 실패: ' + error.message + ' 입력을 확인하고 다시 시도하세요.');
          warning.classList.add('du-save-error');
          area.prepend(warning);
          area.scrollTop = 0;
        } finally { busy = false; area.inert = false; }
      },kind);
      box.append(el('footer','du-line',button(cancelLabel,close),save));
    }
    box.oncancel = e => { e.preventDefault(); close(); };
    host.append(box);
    function place(x,y) {
      box.style.left = Math.max(0,Math.min(x,innerWidth - box.offsetWidth)) + 'px';
      box.style.top = Math.max(0,Math.min(y,innerHeight - box.offsetHeight)) + 'px';
    }
    function fit() {
      if (box.getClientRects().length) place(box.offsetLeft,box.offsetTop);
    }
    function raise() {
      box.style.zIndex = ++layer;
      box.focus({preventScroll:true});
      return box;
    }
    box.onclose = () => {
      if (windows.get(key)?.box === box) windows.delete(key);
      window.removeEventListener('resize',fit);
      box.remove();
    };
    if (modal) {
      box.onkeydown = event => {
        if (event.key !== 'Tab' || event.target.closest('dialog') !== box) return;
        const controls = [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex]')]
          .filter(control => control.tabIndex >= 0 && !control.matches(':disabled') &&
            !control.closest('[inert]') && control.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      };
      box.showModal();
    }
    else {
      key ??= Symbol();
      box.classList.add('du-floating');
      if (resize) box.classList.add('du-resize');
      box.show();
      const shift = windows.size % 6 * 26;
      place((innerWidth-box.offsetWidth)/2 + shift,(innerHeight-box.offsetHeight)/3 + shift);
      windows.set(key,{box,raise,dismiss() {
        if (closeOnOutside && box.open && !busy && !dirty()) box.close();
      }});
      box.onpointerdown = box.onfocusin = () => { box.style.zIndex = ++layer; };
      bar.onpointerdown = e => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const dx = e.clientX-box.offsetLeft, dy = e.clientY-box.offsetTop;
        bar.setPointerCapture(e.pointerId);
        bar.onpointermove = move => place(move.clientX-dx,move.clientY-dy);
        bar.onlostpointercapture = () => { bar.onpointermove = null; };
      };
      window.addEventListener('resize',fit);
      raise();
    }
    return box;
  }
  return {el,number,identity,button,field,status,notify,page,table,
    focusModal:opts => dialog({...opts,modal:true}),
    floatingDialog:opts => dialog({...opts,modal:false})};
})();
