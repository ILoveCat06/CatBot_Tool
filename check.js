// 이미지 점검: 빠진 이미지, 확장자가 다른 이미지, 중복 이미지를 찾습니다.
(() => {
  'use strict';

  const { state, buildUrl, createLazyCursor, probeSingleUrl, detectServerMode, copyToClipboard, showToast, escapeHtml } = window.workshop;
  const $ = (id) => document.getElementById(id);
  const EXTENSIONS = ['webp', 'png', 'jpg', 'jpeg', 'gif', 'avif'];
  const EXT_RE = /\.(webp|png|jpe?g|gif|avif)(?=$|[?#])/i;
  const SCAN_WORKERS = 24;
  const PIXEL_WORKERS = 6;
  const TAIL_TRIES = 3; // 끝부분은 연달아 이만큼 없으면 확장자 찾기를 그만둠

  const dialog = $('check');
  const button = $('btnCheck');
  const out = $('checkResult');
  const fmt = (n) => n.toLocaleString();

  let run = { id: 0, key: '', busy: false, result: null };

  const currentKey = () => JSON.stringify([state.cleanTemplate, state.varNames.map((v) => state.varParsed[v]), state.showSuspects]);

  async function pool(count, workers, job, alive) {
    let next = 0;
    const work = async () => {
      while (next < count && alive()) await job(next++);
    };
    await Promise.all(Array.from({ length: Math.min(workers, count) }, work));
  }

  function setProgress(text, p) {
    $('checkProgress').classList.toggle('hidden', text === null);
    if (text === null) return;
    $('checkStatus').textContent = `${text} ${Math.round(p * 100)}%`;
    $('checkFill').style.width = `${p * 100}%`;
    $('checkFill').style.setProperty('--p', String(p));
  }

  // ---- 1. 빠진 이미지와 확장자 ----
  async function startCheck() {
    const id = run.id + 1;
    run = { id, key: currentKey(), busy: true, result: null };
    const alive = () => run.id === id;
    out.textContent = '';
    $('checkDup').classList.add('hidden');
    $('dupResult').textContent = '';
    button.textContent = '점검 중';
    setProgress('서버 확인 중', 0);
    await detectServerMode();
    if (!alive()) return;

    // 마지막 변수(보통 번호)를 한 줄로 놓고, 나머지 변수의 조합을 묶음으로 봄
    const lineVar = state.varNames[state.varNames.length - 1];
    const values = [...state.varParsed[lineVar]];
    const template = state.cleanTemplate;
    const cursor = createLazyCursor(state.varNames, {});
    const total = cursor.total;
    const status = new Uint8Array(total); // 0 없음, 1 있음, 2 응답 없음, 3 다른 확장자
    const found = [];
    let done = 0;
    let timeoutsInRow = 0;
    let dead = false;

    await pool(total, SCAN_WORKERS, async (i) => {
      const { url } = cursor.getAt(i);
      const res = await probeSingleUrl(url);
      if (!alive()) return;
      status[i] = res.ok ? 1 : res.timeout ? 2 : 0;
      if (res.ok) found.push({ i, url });
      timeoutsInRow = res.timeout ? timeoutsInRow + 1 : 0;
      if (timeoutsInRow >= SCAN_WORKERS) dead = true;
      setProgress('빠진 이미지 찾는 중', ++done / total);
    }, () => alive() && !dead);
    if (!alive()) return;
    if (dead) {
      finish({ dead: true });
      return;
    }

    // 묶음마다 빠진 자리를 모으고, 다른 확장자로 올라가 있는지 확인
    const size = values.length;
    const groups = Array.from({ length: total / size }, (_, g) => ({ start: g * size }));
    const numeric = values.every((v) => /^\d+$/.test(v));
    const extMatch = template.match(EXT_RE);
    const altExts = extMatch ? EXTENSIONS.filter((e) => e !== extMatch[1].toLowerCase()) : [];
    const wrongExt = [];
    let doneGroups = 0;
    await pool(groups.length, 8, async (g) => {
      const { start } = groups[g];
      let last = -1;
      for (let k = 0; k < size; k++) if (status[start + k] === 1) last = k;
      let tailMisses = 0;
      for (let k = 0; k < size && altExts.length && alive(); k++) {
        if (status[start + k] !== 0) continue;
        const isTail = k > last;
        if (isTail && tailMisses >= TAIL_TRIES) break;
        const { url } = cursor.getAt(start + k);
        const tries = await Promise.all(altExts.map(async (ext) => {
          const altUrl = url.replace(EXT_RE, `.${ext}`);
          return (await probeSingleUrl(altUrl)).ok ? { ext, url: altUrl } : null;
        }));
        const hit = tries.find(Boolean);
        if (hit) {
          status[start + k] = 3;
          wrongExt.push({ i: start + k, ...hit });
          tailMisses = 0;
        } else if (isTail) tailMisses++;
      }
      if (alive()) setProgress('확장자 확인 중', ++doneGroups / groups.length);
    }, alive);
    if (!alive()) return;

    const name = (i) => cursor.getAt(i).valuesMap;
    const groupName = (start) => {
      const map = name(start);
      return state.varNames.slice(0, -1).map((v) => map[v]).join(' / ') || lineVar;
    };
    const missing = [];
    const empty = [];
    const tails = [];
    let missingCount = 0;
    let timeouts = 0;
    for (const { start } of groups) {
      const cells = Array.from(status.subarray(start, start + size));
      timeouts += cells.filter((c) => c === 2).length;
      const last = cells.reduce((acc, c, k) => (c ? k : acc), -1);
      if (last === -1) {
        empty.push(groupName(start));
        continue;
      }
      // 번호라면 마지막 이미지 뒤는 '빠진 것'이 아니라 '거기까지만 있는 것'으로 봄
      const end = numeric ? last : size - 1;
      const gaps = [];
      for (let k = 0; k <= end; k++) if (cells[k] === 0) gaps.push(k);
      if (gaps.length) missing.push({ name: groupName(start), list: ranges(gaps, values, numeric), count: gaps.length });
      missingCount += gaps.length;
      if (numeric && last < size - 1) tails.push(`${groupName(start)}: ${values[last]}번까지`);
    }
    wrongExt.sort((a, b) => a.i - b.i);
    finish({
      total,
      okCount: found.length,
      ext: extMatch ? extMatch[1] : '',
      missing,
      missingCount,
      empty,
      tails,
      timeouts,
      wrongExt: wrongExt.map((w) => ({ ...w, name: Object.values(name(w.i)).join(' / ') })),
      urls: [...found, ...wrongExt].sort((a, b) => a.i - b.i).map((x) => ({ url: x.url, name: Object.values(name(x.i)).join(' / ') })),
    });
  }

  // 이어진 번호는 04~07처럼 줄임
  function ranges(idx, values, numeric) {
    const parts = [];
    for (let a = 0; a < idx.length;) {
      let b = a;
      while (numeric && b + 1 < idx.length && idx[b + 1] === idx[b] + 1) b++;
      parts.push(b - a >= 2 ? `${values[idx[a]]}~${values[idx[b]]}` : idx.slice(a, b + 1).map((k) => values[k]).join(', '));
      a = b + 1;
    }
    return parts.join(', ');
  }

  function finish(result) {
    run.busy = false;
    run.result = result;
    button.textContent = '이미지 점검';
    setProgress(null);
    renderResult(result);
  }

  // ---- 화면 ----
  function section(kind, title, rows, note = '') {
    const LIMIT = 30;
    const li = rows.map((r) => `<li><b>${escapeHtml(r[0])}</b>${r[1] ? `<span>${escapeHtml(r[1])}</span>` : ''}</li>`);
    const more = li.length > LIMIT ? `<details class="check-more"><summary>나머지 ${fmt(li.length - LIMIT)}개 보기</summary><ul>${li.slice(LIMIT).join('')}</ul></details>` : '';
    return `<section class="check-item-box ${kind}"><h3>${escapeHtml(title)}</h3>${note ? `<p>${escapeHtml(note)}</p>` : ''}${li.length ? `<ul>${li.slice(0, LIMIT).join('')}</ul>` : ''}${more}</section>`;
  }

  function renderResult(r) {
    if (r.dead) {
      out.innerHTML = section('warn', '이미지 서버가 응답하지 않아요', [], '잠시 뒤 다시 점검해 주세요.');
      return;
    }
    const html = [];
    const clean = !r.missingCount && !r.wrongExt.length && !r.empty.length;
    html.push(`<p class="check-summary">${fmt(r.total)}개 조합 중 <b>${fmt(r.okCount)}장</b>이 제대로 열려요.</p>`);
    if (r.missingCount) html.push(section('warn', `빠진 이미지 ${fmt(r.missingCount)}개`, r.missing.map((m) => [m.name, m.list])));
    if (r.wrongExt.length) {
      html.push(section('warn', `확장자가 다른 이미지 ${fmt(r.wrongExt.length)}개`, r.wrongExt.map((w) => [w.name, `.${w.ext}로 올라가 있어요`]),
        `.${r.ext}로 바꿔서 다시 올려야 인식돼요.`));
    }
    if (r.empty.length) html.push(section('warn', `이미지가 하나도 없는 묶음 ${fmt(r.empty.length)}개`, r.empty.map((n) => [n]), '이름이나 대소문자가 맞는지 확인해 보세요.'));
    if (r.timeouts) html.push(section('info', `응답이 없던 이미지 ${fmt(r.timeouts)}개`, [], '있는지 없는지 확인하지 못했어요. 다시 점검해 보세요.'));
    if (clean) html.push(section('ok', r.timeouts ? '확인된 것 중에는 빠진 이미지가 없어요' : '빠진 이미지가 없어요', []));
    if (r.tails.length) {
      html.push(`<details class="check-more"><summary>묶음별 마지막 번호 보기</summary><p>적은 범위보다 일찍 끝나는 묶음이에요. 더 있어야 한다면 뒤쪽이 빠진 거예요.</p><ul>${r.tails.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul></details>`);
    }
    html.push(`<div class="prompt-actions">${clean ? '' : '<button type="button" class="btn-sm-primary" data-act="copy">목록 복사</button>'}<button type="button" class="btn-sm-ghost" data-act="again">다시 점검</button></div>`);
    out.innerHTML = html.join('');
    $('checkDup').classList.remove('hidden');
    $('btnDupOnline').disabled = r.urls.length < 2;
  }

  function reportText(r) {
    const lines = [];
    if (r.missingCount) lines.push(`[빠진 이미지 ${r.missingCount}개]`, ...r.missing.map((m) => `${m.name}: ${m.list}`), '');
    if (r.wrongExt.length) lines.push(`[.${r.ext}로 바꿔야 하는 이미지 ${r.wrongExt.length}개]`, ...r.wrongExt.map((w) => `${w.name}: ${w.url}`), '');
    if (r.empty.length) lines.push(`[이미지가 하나도 없는 묶음 ${r.empty.length}개]`, ...r.empty, '');
    return lines.join('\n').trim();
  }

  // ---- 2. 중복 이미지 ----
  const SIDE = 64;
  function sniff(bytes) {
    const s = String.fromCharCode(...bytes.slice(0, 12));
    if (s.startsWith('\x89PNG')) return 'png';
    if (s.startsWith('\xff\xd8\xff')) return 'jpg';
    if (s.startsWith('RIFF') && s.slice(8) === 'WEBP') return 'webp';
    if (s.startsWith('GIF8')) return 'gif';
    if (s.slice(4, 12) === 'ftypavif') return 'avif';
    return '';
  }

  async function readPicture(blob) {
    const type = sniff(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = SIDE;
    c.height = SIDE;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, SIDE, SIDE);
    ctx.drawImage(bmp, 0, 0, SIDE, SIDE);
    const ratio = bmp.width / bmp.height;
    bmp.close();
    return { type, ratio, data: ctx.getImageData(0, 0, SIDE, SIDE).data };
  }

  // 압축 방식이 달라 생긴 잡티는 넘기고, 표정처럼 일부만 다른 그림은 다른 그림으로 봄
  function samePicture(a, b) {
    if (Math.abs(a.ratio - b.ratio) > 0.02) return false;
    let sum = 0;
    for (let i = 0; i < a.data.length; i++) {
      const d = Math.abs(a.data[i] - b.data[i]);
      if (d > 26) return false;
      sum += d;
    }
    return sum / (SIDE * SIDE * 3) < 2.5;
  }

  async function findDuplicates(items, load) {
    const id = run.id;
    const alive = () => run.id === id;
    const box = $('dupResult');
    box.textContent = '';
    const buttons = [$('btnDupOnline'), $('btnDupFiles')];
    buttons.forEach((b) => { b.disabled = true; });
    const pics = new Array(items.length);
    let done = 0;
    let failed = 0;
    await pool(items.length, PIXEL_WORKERS, async (i) => {
      try { pics[i] = await readPicture(await load(items[i])); } catch (e) { failed++; }
      if (alive()) setDup(`비교하는 중 ${fmt(++done)} / ${fmt(items.length)}`);
    }, alive);
    if (!alive()) return;
    setDup('');
    $('btnDupFiles').disabled = false;
    $('btnDupOnline').disabled = !run.result || !run.result.urls || run.result.urls.length < 2;

    if (failed === items.length) {
      box.innerHTML = section('warn', '이미지를 읽지 못했어요', [], load === loadUrl
        ? '이 이미지 서버는 다른 사이트에서 그림을 비교하는 걸 막고 있어요. 올리기 전 원본 파일이 있다면 기기 파일에서 찾아보세요.'
        : '이미지 파일이 맞는지 확인해 주세요.');
      return;
    }
    const groups = [];
    pics.forEach((p, i) => {
      if (!p) return;
      const g = groups.find((x) => samePicture(x.pic, p));
      if (g) g.names.push(items[i].name);
      else groups.push({ pic: p, names: [items[i].name] });
    });
    const dups = groups.filter((g) => g.names.length > 1);
    const same = (a, b) => a === b || (/^jpe?g$/.test(a) && /^jpe?g$/.test(b));
    const extOf = (it) => ((it.url || it.name).match(EXT_RE) || [])[1]?.toLowerCase() || '';
    const fake = items.map((it, i) => [it, pics[i]]).filter(([it, p]) => p && p.type && extOf(it) && !same(extOf(it), p.type));
    const html = [];
    html.push(dups.length
      ? section('warn', `같은 그림 ${fmt(dups.length)}묶음`, dups.map((g) => [g.names.join(', ')]))
      : section('ok', '같은 그림이 없어요', []));
    if (fake.length) {
      html.push(section('warn', `이름과 실제 형식이 다른 파일 ${fmt(fake.length)}개`, fake.map(([it, p]) => [it.name, `이름은 .${extOf(it)}, 실제로는 ${p.type}`]),
        '이름만 바꾸면 형식은 그대로예요. 변환 프로그램으로 바꿔야 해요.'));
    }
    if (load !== loadUrl) {
      const other = items.filter((it) => extOf(it) !== 'webp');
      if (other.length) html.push(section('info', `webp가 아닌 파일 ${fmt(other.length)}개`, other.map((it) => [it.name])));
    }
    if (failed) html.push(section('info', `읽지 못한 이미지 ${fmt(failed)}개`, []));
    box.innerHTML = html.join('');
  }
  const setDup = (t) => { $('dupStatus').textContent = t; };

  async function loadUrl(item) {
    // 미리보기 때 저장된 응답은 비교용으로 못 쓸 수 있어, 실패하면 새로 받음
    const get = async (cache) => {
      const res = await fetch(item.url, { cache, credentials: 'omit' });
      if (!res.ok) throw new Error(String(res.status));
      return res.blob();
    };
    try { return await get('default'); } catch (e) { return get('reload'); }
  }
  const loadFile = async (item) => item.file;

  // ---- 이벤트 ----
  button.addEventListener('click', () => {
    if (!state.varNames.length) {
      showToast('변수가 있어야 점검할 수 있습니다.', 'warning');
      return;
    }
    const empty = state.varNames.find((v) => !(state.varParsed[v] || []).length);
    if (empty) {
      showToast(`{${empty}} 변수의 값을 입력해 주세요.`, 'warning');
      return;
    }
    dialog.showModal();
    if (run.key !== currentKey()) startCheck();
  });
  $('btnCheckClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  $('btnCheckStop').addEventListener('click', () => {
    run = { id: run.id + 1, key: '', busy: false, result: null };
    button.textContent = '이미지 점검';
    setProgress(null);
    dialog.close();
  });
  out.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'again') startCheck();
    if (act === 'copy') {
      const ok = copyToClipboard(reportText(run.result), dialog);
      showToast(ok ? '목록을 복사했습니다.' : '복사에 실패했습니다.', ok ? 'success' : 'warning');
    }
  });
  $('btnDupOnline').addEventListener('click', () => findDuplicates(run.result.urls, loadUrl));
  $('btnDupFiles').addEventListener('click', () => $('dupInput').click());
  $('dupInput').addEventListener('change', (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    if (files.length) findDuplicates(files.map((file) => ({ name: file.name, file })), loadFile);
  });
})();
