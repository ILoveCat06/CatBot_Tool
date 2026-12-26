// 상태창 탭: 짧은 상태창 형식과, 기호의 뜻을 챗봇에게 알려주는 프롬프트를 만듭니다.
(() => {
  'use strict';

  const { copyToClipboard, showToast } = window.workshop;
  const $ = (id) => document.getElementById(id);
  const STORAGE_KEY = 'chatbot_tool_status_v1';

  // sym 기호, name 이름, value 시작 값, rule 챗봇에게 알려줄 뜻, hide 비면 숨김
  // 보면 바로 아는 값(날짜, 시간, 날씨)은 기호도 붙이지 않음
  const CATALOG = {
    '시간·장소': {
      date: { name: '날짜', value: '3월 2일(월)', rule: '' },
      time: { name: '시간', value: '16:20', rule: '장면이 흐른 만큼 진행' },
      weather: { name: '날씨', value: '맑음', rule: '' },
      place: { sym: '📍', name: '장소', value: '골목 카페', rule: '지금 있는 곳' },
    },
    인물: {
      who: { name: '이름', value: '하나', rule: '' },
      mood: { name: '감정', value: '🥰설렘', rule: '이모지 1개+짧은 단어 1개' },
      love: { sym: '❤️', name: '호감도', value: '35', rule: '{{char}}가 {{user}}를 좋아하는 정도(0~100). 하트 개수가 아님. 한 번에 최대 5까지만 변화' },
      relation: { sym: '🔗', name: '관계', value: '단골손님', rule: '{{char}}가 보는 {{user}}와의 사이' },
      outfit: { sym: '👚', name: '옷차림', value: '앞치마', rule: '지금 입은 옷' },
      action: { sym: '🎬', name: '행동', value: '컵을 닦는 중', rule: '지금 하는 행동, 10자 이내' },
      thought: { sym: '💭', name: '속마음', value: '오늘도 와 줬네', rule: '{{char}}가 말하지 않은 생각 1문장. {{user}}는 모름' },
    },
    모험: {
      goal: { sym: '🎯', name: '목표', value: '숲의 출구 찾기', rule: '지금 진행 중인 목표 1개' },
      turn: { sym: '🔁', name: '턴', value: '1', rule: '답변할 때마다 1씩 증가' },
      level: { name: '레벨', value: 'LV.1', rule: '{{user}}의 레벨' },
      hp: { sym: '🩸', name: '체력', value: '100/100', rule: '{{user}}의 현재/최대 체력. 0이 되면 쓰러짐' },
      mp: { sym: '🔷', name: '마나', value: '50/50', rule: '{{user}}의 현재/최대 마나. 마법을 쓰면 감소' },
      money: { sym: '💰', name: '소지금', value: '120', rule: '{{user}}가 가진 돈' },
      weapon: { sym: '⚔️', name: '무기', value: '낡은 검', rule: '{{user}}가 들고 있는 무기' },
      bag: { sym: '🎒', name: '가방', value: '빵, 밧줄', rule: '{{user}}가 가진 물건. 쉼표로 구분', hide: true },
      party: { sym: '👥', name: '동료', value: '하나', rule: '함께 다니는 인물. 쉼표로 구분', hide: true },
    },
    진행: {
      chapter: { sym: '📖', name: '챕터', value: '1.첫 만남', rule: '번호.제목. 큰 사건이 끝나면 다음 번호로' },
      event: { sym: '❗', name: '사건', value: '갑작스러운 비', rule: '지금 벌어지는 사건', hide: true },
      plan: { sym: '🗓️', name: '예정', value: '토요일 영화', rule: '앞으로 할 약속이나 곧 일어날 일', hide: true },
      choices: { name: '선택지', value: '3', rule: '{{user}}가 할 수 있는 서로 다른 행동. 각 20자 이내', kind: 'choices' },
      commands: { sym: '⌨️', name: '명령어', value: '!일기 !다음날', rule: '{{user}}가 입력하면 실행. !일기=오늘 일기 보여주기, !다음날=다음 날 아침으로 이동', kind: 'fixed' },
    },
  };
  const BASE = Object.assign({}, ...Object.values(CATALOG));
  // 줄마다 묶은 기본 구성
  const PRESETS = {
    basic: [['date', 'time', 'place'], ['who', 'mood', 'love'], ['thought']],
    romance: [['date', 'time', 'weather', 'place'], ['who', 'mood', 'outfit', 'love', 'relation'], ['thought'], ['plan'], ['choices']],
    adventure: [['goal', 'turn'], ['time', 'place'], ['hp', 'mp', 'level', 'money'], ['weapon', 'bag', 'party'], ['choices']],
  };
  const PRESET_VALUES = { adventure: { place: '안개 낀 숲' } };
  const SAMPLE_CHOICES = {
    basic: ['웃으며 인사한다', '창가 자리에 앉는다', '추천 메뉴를 묻는다', '조용히 책을 편다'],
    adventure: ['발자국을 따라간다', '나무 위에 올라간다', '동료에게 의견을 묻는다', '잠시 쉰다'],
  };

  let uid = 0;
  const make = (key, br) => ({ id: ++uid, key, sym: '', rule: '', hide: false, kind: '', ...BASE[key], br });
  const presetItems = (p) => PRESETS[p].flatMap((line) => line.map((key, i) => {
    const it = make(key, i === 0);
    const value = PRESET_VALUES[p]?.[key];
    return value ? { ...it, value } : it;
  }));

  const fresh = () => ({ preset: 'basic', sets: {}, style: 'sym', colon: false, wrap: 'none', place: 'end' });
  let data = fresh();
  const items = () => (data.sets[data.preset] ||= presetItems(data.preset));

  // ---- 상태창 그리기 ----
  const label = (it, style) => {
    if (style === 'name') return `${it.name}:`;
    // 직접 만든 항목은 기호가 없으면 무슨 값인지 알 수 없으니 이름을 씀
    if (!it.sym) return it.key.startsWith('custom') ? `${it.name}:` : '';
    return data.colon ? `${it.sym}:` : it.sym;
  };
  const choiceCount = (it) => Math.min(6, Math.max(2, parseInt(it.value, 10) || 3));
  function cell(it, mode, style) {
    if (it.kind === 'choices') {
      const n = choiceCount(it);
      const samples = SAMPLE_CHOICES[data.preset] || SAMPLE_CHOICES.basic;
      return Array.from({ length: n }, (_, i) => `${i + 1}.${mode === 'form' ? '{선택지}' : samples[i] || '다른 행동'}`).join('\n');
    }
    if (mode === 'form' && it.kind !== 'fixed') return `${label(it, style)}{${it.name}}`;
    return `${label(it, style)}${it.value.trim() || '-'}`;
  }
  function draw(mode, style = data.style) {
    const lines = [];
    for (const it of items()) {
      if (mode !== 'form' && it.hide && !it.value.trim()) continue;
      const text = cell(it, mode, style);
      if (it.br || !lines.length || it.kind === 'choices' || lines[lines.length - 1].block) lines.push({ parts: [text], block: it.kind === 'choices' });
      else lines[lines.length - 1].parts.push(text);
    }
    const body = lines.map((l) => l.parts.join(' | ')).join('\n');
    if (data.wrap === 'code') return `\`\`\`\n${body}\n\`\`\``;
    if (data.wrap === 'quote') return body.split('\n').map((l) => `> ${l}`).join('\n');
    return body;
  }

  // ---- 챗봇용 프롬프트 ----
  function buildPrompt() {
    const list = items();
    const bySym = data.style === 'sym';
    const symbols = list.filter((it) => bySym && it.sym && it.kind !== 'choices');
    const others = list.filter((it) => !symbols.includes(it) && it.rule.trim());
    const hidden = list.filter((it) => it.hide).map((it) => it.name);
    const out = [
      '[상태창]',
      `매 답변의 ${data.place === 'end' ? '맨 끝' : '맨 처음'}에 아래 형식의 상태창을 한 번 출력한다.`,
      '',
      '# 형식',
      draw('form'),
    ];
    if (symbols.length) out.push('', '# 기호 뜻', ...symbols.map((it) => `${it.sym}=${it.name}${it.rule.trim() ? `: ${it.rule.trim()}` : ''}`));
    if (others.length) out.push('', '# 항목 뜻', ...others.map((it) => `${it.name}: ${it.rule.trim()}`));
    out.push(
      '',
      '# 규칙',
      '- {} 자리에 실제 값만 넣고, 순서와 기호와 줄바꿈은 바꾸지 않는다.',
      '- 직전 상태창의 값을 이어받아, 이번 장면에서 달라진 것만 고친다.',
      `- 알 수 없는 값은 지어내지 말고 -로 쓴다.${hidden.length ? ` 단, ${hidden.join(', ')}은(는) 내용이 없으면 통째로 뺀다.` : ''}`,
      ...(symbols.length ? ['- 기호의 뜻은 설명하지 않는다.'] : []),
      '',
      '# 첫 상태창',
      draw('start'),
    );
    return out.join('\n');
  }

  // ---- 화면 ----
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  function summaryText(it) {
    const s = it.kind === 'choices' ? `${choiceCount(it)}개` : it.value.trim() || '비어 있음';
    return [it.sym || '–', it.name, s];
  }

  function field(it, prop, title, attrs = {}) {
    const wrap = el('label', 'status-field');
    wrap.append(el('span', '', title));
    const input = el(attrs.area ? 'textarea' : 'input', 'plain-input');
    if (attrs.area) input.rows = 2;
    else input.type = attrs.type || 'text';
    if (attrs.type === 'number') { input.min = 2; input.max = 6; }
    input.value = it[prop];
    input.dataset.prop = prop;
    input.autocomplete = 'off';
    if (attrs.placeholder) input.placeholder = attrs.placeholder;
    wrap.append(input);
    return wrap;
  }
  function check(it, prop, title) {
    const wrap = el('label', 'check-item');
    const input = el('input');
    input.type = 'checkbox';
    input.checked = Boolean(it[prop]);
    input.dataset.prop = prop;
    wrap.append(input, el('span', '', title));
    return wrap;
  }

  function renderItems(openId) {
    const box = $('statusItems');
    const open = new Set([...box.querySelectorAll('details[open]')].map((d) => Number(d.dataset.id)));
    if (openId) open.add(openId);
    box.textContent = '';
    const list = items();
    list.forEach((it, i) => {
      const d = el('details', `status-item${it.br || i === 0 || it.kind === 'choices' ? ' starts-line' : ''}`);
      d.dataset.id = it.id;
      d.open = open.has(it.id);
      const s = el('summary');
      const [a, b, c] = summaryText(it);
      s.append(el('span', 'status-sym', a), el('b', '', b), el('span', 'status-val', c));
      const body = el('div', 'status-edit');
      if (it.kind === 'choices') {
        body.append(field(it, 'value', '개수', { type: 'number' }));
      } else {
        const row = el('div', 'status-two');
        row.append(field(it, 'sym', '기호', { placeholder: '없음' }), field(it, 'name', '이름'));
        body.append(row, field(it, 'value', it.kind === 'fixed' ? '보여줄 글' : '시작 값'));
      }
      body.append(field(it, 'rule', '챗봇에게 알려줄 뜻과 규칙', { area: true, placeholder: '예: 0~100, 한 번에 5까지만 변화' }));
      const checks = el('div', 'tag-options');
      if (it.kind !== 'choices' && i > 0) checks.append(check(it, 'br', '새 줄에서 시작'));
      if (it.kind !== 'choices' && it.kind !== 'fixed') checks.append(check(it, 'hide', '내용이 없으면 숨기기'));
      const acts = el('div', 'prompt-actions');
      [['up', '위로', i === 0], ['down', '아래로', i === list.length - 1], ['remove', '빼기', list.length === 1]].forEach(([act, text, off]) => {
        const btn = el('button', 'btn-sm-ghost', text);
        btn.type = 'button';
        btn.dataset.act = act;
        btn.disabled = off;
        acts.append(btn);
      });
      body.append(checks, acts);
      d.append(s, body);
      box.append(d);
    });
  }

  function renderPicker() {
    const box = $('statusPicker');
    const used = new Set(items().map((it) => it.key));
    box.textContent = '';
    for (const [group, defs] of Object.entries(CATALOG)) {
      const row = el('div', 'tag-row');
      for (const [key, def] of Object.entries(defs)) {
        const b = el('button', 'tag-chip', `${def.sym ? `${def.sym} ` : ''}${def.name}`);
        b.type = 'button';
        b.dataset.key = key;
        b.setAttribute('aria-pressed', String(used.has(key)));
        row.append(b);
      }
      box.append(el('h3', 'status-group', group), row);
    }
  }

  function renderOutput() {
    const text = draw('start');
    $('statusPreview').textContent = text;
    const long = draw('start', 'name').length;
    const now = text.length;
    $('statusCount').textContent = data.style === 'sym' && long > now
      ? `${now}자 (이름으로 쓰면 ${long}자)` : `${now}자`;
    const prompt = buildPrompt();
    $('statusPrompt').value = prompt;
    $('statusPromptCount').textContent = `${prompt.length.toLocaleString()}자`;

    const warn = [];
    if (data.style === 'sym') {
      const seen = new Map();
      items().forEach((it) => { if (it.sym && it.kind !== 'choices') seen.set(it.sym.trim(), [...(seen.get(it.sym.trim()) || []), it.name]); });
      for (const [sym, names] of seen) if (names.length > 1) warn.push(`${sym} 기호를 ${names.join(', ')}에 함께 쓰고 있어요. 하나를 바꿔야 챗봇이 헷갈리지 않아요.`);
      const noMeaning = items().filter((it) => it.sym && !it.rule.trim() && it.kind !== 'choices').map((it) => `${it.sym}${it.name}`);
      if (noMeaning.length) warn.push(`${noMeaning.join(', ')}의 뜻을 적어두면 챗봇이 더 정확히 써요.`);
    }
    if (now > 300) warn.push('상태창이 길어요. 매 답변마다 나오니 꼭 필요한 항목만 남겨보세요.');
    $('statusWarn').textContent = '';
    warn.forEach((w) => $('statusWarn').append(el('div', 'report-line warn', w)));
    $('statusWarn').classList.toggle('hidden', !warn.length);

    const seg = (id, key) => document.querySelectorAll(`#${id} button`).forEach((b) => {
      b.classList.toggle('active', b.dataset.v === data[key]);
      b.setAttribute('aria-pressed', String(b.dataset.v === data[key]));
    });
    seg('statusPreset', 'preset');
    seg('statusStyle', 'style');
    seg('statusWrap', 'wrap');
    seg('statusPlace', 'place');
    $('statusColon').checked = data.colon;
    $('statusColonWrap').classList.toggle('hidden', data.style !== 'sym');
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) {}
  }
  const renderAll = (openId) => { renderItems(openId); renderPicker(); renderOutput(); };

  // ---- 이벤트 ----
  const find = (target) => {
    const d = target.closest('.status-item');
    const i = d ? items().findIndex((it) => it.id === Number(d.dataset.id)) : -1;
    return { d, i, it: items()[i] };
  };
  $('statusItems').addEventListener('input', (e) => {
    const { d, it } = find(e.target);
    const prop = e.target.dataset.prop;
    if (!it || !prop) return;
    if (e.target.type === 'checkbox') {
      it[prop] = e.target.checked;
      if (prop === 'br') d.classList.toggle('starts-line', it.br);
    } else {
      it[prop] = e.target.value.replace(/\n/g, ' ');
      if (prop === 'sym') it.sym = it.sym.trim();
      const parts = d.querySelectorAll('summary > *');
      summaryText(it).forEach((t, k) => { parts[k].textContent = t; });
    }
    renderOutput();
  });
  $('statusItems').addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const { i, it } = find(e.target);
    if (!act || !it) return;
    const list = items();
    if (act === 'remove') list.splice(i, 1);
    else {
      const j = act === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
    }
    renderAll();
    if (act !== 'remove') $('statusItems').querySelector(`[data-id="${it.id}"] [data-act="${act}"]`)?.focus({ preventScroll: true });
  });
  $('statusPicker').addEventListener('click', (e) => {
    const key = e.target.closest('[data-key]')?.dataset.key;
    if (!key) return;
    const list = items();
    const at = list.findIndex((it) => it.key === key);
    if (at >= 0) {
      if (list.length === 1) { showToast('항목이 하나는 있어야 합니다.', 'warning'); return; }
      list.splice(at, 1);
    } else {
      // 선택지와 명령어는 늘 아래쪽에 있도록, 나머지는 그 앞에 넣음
      const tail = list.findIndex((it) => it.kind);
      const item = make(key, true);
      if (tail < 0 || item.kind) list.push(item);
      else list.splice(tail, 0, item);
    }
    renderAll();
  });
  $('btnStatusCustom').addEventListener('click', () => {
    const item = { id: ++uid, key: `custom${uid}`, sym: '', name: '새 항목', value: '', rule: '', hide: false, kind: '', br: true };
    items().push(item);
    renderAll(item.id);
    const d = $('statusItems').querySelector(`[data-id="${item.id}"]`);
    d.scrollIntoView({ block: 'nearest' });
    d.querySelector('[data-prop="name"]').select();
  });
  [['statusPreset', 'preset'], ['statusStyle', 'style'], ['statusWrap', 'wrap'], ['statusPlace', 'place']].forEach(([id, key]) => {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      data[key] = b.dataset.v;
      if (key === 'preset') renderAll();
      else renderOutput();
    });
  });
  $('statusColon').addEventListener('change', (e) => { data.colon = e.target.checked; renderOutput(); });
  $('btnStatusDefault').addEventListener('click', () => {
    delete data.sets[data.preset];
    renderAll();
    showToast('처음 구성으로 되돌렸습니다.', 'info');
  });
  const copy = (text, done) => {
    const ok = copyToClipboard(text);
    showToast(ok ? done : '복사에 실패했습니다.', ok ? 'success' : 'warning');
  };
  $('btnCopyStatusPrompt').addEventListener('click', () => copy(buildPrompt(), '프롬프트를 복사했습니다.'));
  $('btnCopyStatus').addEventListener('click', () => copy(draw('start'), '상태창을 복사했습니다.'));

  document.addEventListener('status:reset', () => {
    data = fresh();
    renderAll();
  });

  // ---- 시작 ----
  try {
    const d = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (d && PRESETS[d.preset]) {
      const str = (v) => (typeof v === 'string' ? v : '');
      data = { ...fresh(), preset: d.preset, colon: d.colon === true };
      if (d.style === 'name') data.style = 'name';
      if (['code', 'quote'].includes(d.wrap)) data.wrap = d.wrap;
      if (d.place === 'start') data.place = 'start';
      for (const p of Object.keys(PRESETS)) {
        if (!Array.isArray(d.sets?.[p]) || !d.sets[p].length) continue;
        data.sets[p] = d.sets[p].map((it) => ({
          id: ++uid, key: str(it.key), sym: str(it.sym), name: str(it.name), value: str(it.value), rule: str(it.rule),
          hide: it.hide === true, br: it.br === true, kind: ['choices', 'fixed'].includes(it.kind) ? it.kind : '',
        }));
      }
    }
  } catch (e) {}
  renderAll();
})();
