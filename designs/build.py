"""designs/base.html에 디자인을 입혀 index.html(실제 사이트)과 preview.html(비교용)을 만듭니다.
기능은 base.html, 겉모습은 skins.css에서 고칩니다. original.html은 디자인 교체 전 원본이며 건드리지 않습니다."""
from hashlib import md5
from pathlib import Path
root = Path(__file__).resolve().parent.parent
s = (root / 'designs/base.html').read_text(encoding='utf-8')
SKINS = [('yarn', '털실공방'), ('main', '지금 사이트'), ('', '원본'), ('gallery-c', 'C 지금'), ('gallery-c1', 'C-1 카드'), ('gallery-c2', 'C-2 순서'),
         ('gallery-c3', 'C-3 아래 메뉴'), ('studio', '작업실')]
ver = md5((root / 'designs/skins.css').read_bytes() + (root / 'designs/yarn.css').read_bytes()).hexdigest()[:8]  # 바뀐 디자인이 바로 보이도록
early = """<script>
    (() => {
      const names = %s;
      let d = new URLSearchParams(location.search).get('d');
      if (d === null) { try { d = localStorage.getItem('chatbot_tool_preview_skin'); } catch (e) {} }
      if (d === null || (d && !names.includes(d))) d = 'yarn';
      if (d && names.includes(d)) document.documentElement.dataset.skin = d;
      let m = 'dark';
      try { m = localStorage.getItem('chatbot_tool_mode') || 'dark'; } catch (e) {}
      document.documentElement.dataset.mode = m === 'light' ? 'light' : 'dark';
    })();
  </script>""" % [k for k, _ in SKINS if k]
head = f'''  <meta name="robots" content="noindex" />
  <link rel="stylesheet" href="designs/skins.css?v={ver}" />
  <link rel="stylesheet" href="designs/yarn.css?v={ver}" />
  {early}
</head>'''
buttons = '\n'.join(f'    <button type="button" data-skin-name="{k}">{n}</button>' for k, n in SKINS)
bar = f'''  <div id="skinBar" role="group" aria-label="디자인 고르기">
{buttons}
  </div>
  <script>
    (() => {{
      const root = document.documentElement;
      const bar = document.getElementById('skinBar');
      const mark = () => bar.querySelectorAll('button').forEach((b) => {{
        const on = b.dataset.skinName === (root.dataset.skin || '');
        b.setAttribute('aria-pressed', String(on));
        if (on) bar.scrollTo({{ left: b.offsetLeft - 60 }});
      }});
      bar.addEventListener('click', (e) => {{
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset.skinName;
        if (d) root.dataset.skin = d; else delete root.dataset.skin;
        try {{ localStorage.setItem('chatbot_tool_preview_skin', d); }} catch (err) {{}}
        const u = new URL(location.href);
        u.searchParams.delete('d');
        history.replaceState(null, '', u);
        mark();
      }});
      mark();

      const modeBtn = document.getElementById('btnMode');
      const markMode = () => {{ modeBtn.textContent = root.dataset.mode === 'light' ? '어둡게' : '밝게'; }};
      modeBtn.addEventListener('click', () => {{
        root.dataset.mode = root.dataset.mode === 'light' ? 'dark' : 'light';
        try {{ localStorage.setItem('chatbot_tool_mode', root.dataset.mode); }} catch (err) {{}}
        markMode();
      }});
      markMode();
    }})();
  </script>
</body>'''
def swap(old, new, n=1):
    global s
    assert s.count(old) == n, old
    s = s.replace(old, new)

# 밝게/어둡게 버튼
swap('<button type="button" id="btnResetAll" class="btn-reset-all">초기화</button>',
     '<div class="header-actions"><button type="button" id="btnMode">밝게</button>'
     '<button type="button" id="btnResetAll" class="btn-reset-all">초기화</button></div>')
# 카드 이름에서 반복되는 부분을 시안이 숨길 수 있게 나눔 (원본 디자인에서는 그대로 보임)
for v in ('primaryVar', 'secondaryVar'):
    swap('<div class="card-title">${escapeHtml(state.%s)}: ${escapeHtml(item.val)}</div>' % v,
         '<div class="card-title"><span class="label-key">${escapeHtml(state.%s)}: </span>${escapeHtml(item.val)}</div>' % v)
swap('<div class="card-title">${escapeHtml(label)}</div>', '<div class="card-title">${finalTitle(item, label)}</div>')
swap('      function createFinalImageCard(item) {', '''      function finalTitle(item, label) {
        const entries = Object.entries(item.vars || {});
        if (!entries.length) return escapeHtml(label);
        const isFixed = (k) => (state.viewType === 'detail1' || state.viewType === 'stage3') && k === state.primaryVar
          || state.viewType === 'stage3' && k === state.secondaryVar;
        // 이미 제목에 나온 값을 앞으로 모아, 숨겨도 구분점이 남지 않게 함
        const sorted = [...entries.filter(([k]) => isFixed(k)), ...entries.filter(([k]) => !isFixed(k))];
        return sorted.map(([k, v], i) => {
          const sep = i < sorted.length - 1 ? ' · ' : '';
          return `<span class="${isFixed(k) ? 'label-fixed' : ''}">${escapeHtml(k)}:${escapeHtml(v)}${sep}</span>`;
        }).join('');
      }

      function createFinalImageCard(item) {''')
# 털실공방 로고와 로딩. 뭉치는 중심이 (0, 0)이고 반지름이 13
BALL = ('<circle class="yarn-ball" r="13"/>'
        '<g class="yarn-strand"><path d="M-10.500-5.500C-5-9.500 3-9.500 9.500-6.500M-12 0C-6-5 4-5.500 11.800-2.500"/>'
        '<path d="M-7.500 9C-6 3 0-1.500 6.500-1.800M-2 11.800C-1 6.500 3.500 2.500 10 2"/></g>')

# 로고에만 붙는 귀 (굴러가는 뭉치에는 없음)
EARS = '<path class="yarn-ear" d="M-11.500-5L-10.800-15.200Q-10.600-16.600-9.400-15.900L-1.500-11.500zM11.500-5L10.800-15.200Q10.600-16.600 9.400-15.900L1.500-11.500z"/>'

SCROLL_JS = """  <script>
    (() => {
      const grid = document.querySelector('.toolbar-grid');
      const bar = document.getElementById('toolScroll');
      let hideTimer = 0;
      let dragging = false;
      const range = () => grid.scrollWidth - grid.clientWidth;

      const update = () => {
        const max = range();
        const has = max > 2;
        bar.classList.toggle('is-off', !has);
        grid.classList.toggle('more-left', has && grid.scrollLeft > 2);
        grid.classList.toggle('more-right', has && grid.scrollLeft < max - 2);
        if (!has) return;
        const size = grid.clientWidth / grid.scrollWidth;
        const p = Math.min(1, Math.max(0, grid.scrollLeft / max));
        bar.style.setProperty('--size', size);
        bar.style.setProperty('--left', p * (1 - size));
        bar.style.setProperty('--turn', `${grid.scrollLeft * 4}deg`);
      };
      const wake = () => {
        bar.classList.add('is-active');
        clearTimeout(hideTimer);
        if (!dragging) hideTimer = setTimeout(() => bar.classList.remove('is-active'), 900);
      };
      const moveTo = (x) => {
        const r = bar.getBoundingClientRect();
        const size = grid.clientWidth / grid.scrollWidth;
        const left = (x - r.left) / r.width - size / 2;
        grid.scrollLeft = (left / (1 - size)) * range();
        wake();
      };

      grid.addEventListener('scroll', () => { update(); wake(); }, { passive: true });
      bar.addEventListener('pointerdown', (e) => {
        dragging = true;
        bar.setPointerCapture(e.pointerId);
        moveTo(e.clientX);
      });
      bar.addEventListener('pointermove', (e) => { if (dragging) moveTo(e.clientX); });
      ['pointerup', 'pointercancel'].forEach((t) => bar.addEventListener(t, () => { dragging = false; wake(); }));

      const ro = new ResizeObserver(update);
      [grid, ...grid.children].forEach((el) => ro.observe(el));
      update();
    })();
  </script>
"""

def yarn(page):
    def put(old, new):
        nonlocal page
        assert page.count(old) == 1, old
        page = page.replace(old, new)
    put('<div class="app-logo">✦</div>', '<div class="app-logo"><span class="plain-only">✦</span>'
        '<svg class="yarn-only" viewBox="0 0 42 40" aria-hidden="true">'
        '<path class="yarn-tail" d="M19 36.500H31c5 0 7-3.500 5.500-7"/>'
        f'<g transform="translate(19 22.500) scale(1.12)">{EARS}{BALL}</g></svg></div>')
    put('<h1 class="app-title">챗봇 에셋 & 프롬프트 도구</h1>', '<h1 class="app-title"><span class="plain-only">챗봇 에셋 & 프롬프트 도구</span>'
        '<span class="yarn-only">털실공방<small>챗봇 제작 도구 모음</small></span></h1>')
    put('<title>챗봇 에셋 & 프롬프트 도구</title>', '<title>털실공방 - 챗봇 제작 도구 모음</title>\n'
        '  <link rel="icon" href="designs/yarn-icon.svg" type="image/svg+xml" />')
    put('<div class="progress-fill" id="progressFill"></div>',
        f'<div class="progress-fill" id="progressFill"><svg class="yarn-only" viewBox="-13 -13 26 26" aria-hidden="true">{BALL}</svg></div>')
    put('els.progressFill.style.width = `${pct}%`;', "els.progressFill.style.width = `${pct}%`;\n        els.progressFill.style.setProperty('--p', String(pct / 100));")
    put('<div class="main-grid cols-2" id="main-grid"></div>', '<div class="main-grid cols-2" id="main-grid"></div>\n'
        '      <div class="yarn-loader" role="status"><svg viewBox="0 0 240 50" aria-hidden="true">'
        '<path class="yarn-tail thread" pathLength="1" d="M20 46c10-5 16 3 28 0s18-3 30 0 18 3 30 0 18-3 30 0 18 2 30 0 18-1 32 0"/>'
        f'<g class="roll"><g transform="translate(0 47)"><g class="shrink"><g transform="translate(0 -19.500) scale(1.500)"><g class="spin">{BALL}</g></g></g></g></g>'
        '</svg><span>이미지를 찾고 있어요</span></div>')
    # 보기 옵션을 옆으로 미는 바. 움직이는 동안에만 털실공이 나타남
    put('          <div class="progress-section">', f'''          <div class="tool-scroll yarn-only" id="toolScroll" aria-hidden="true">
            <div class="tool-scroll-thumb"></div>
            <svg class="tool-scroll-ball" viewBox="-13 -13 26 26">{BALL}</svg>
          </div>
          <div class="progress-section">''')
    put('  <div class="toast-container"', SCROLL_JS + '  <div class="toast-container"')
    put('        await detectServerMode();', "        els.mainGrid.innerHTML = '';\n        els.tabViewer.classList.add('is-detecting');\n"
        "        await detectServerMode();\n        els.tabViewer.classList.remove('is-detecting');")
    return page

(root / 'designs/yarn-icon.svg').write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-15 -17.500 30 32"><style>.yarn-ball,.yarn-ear{fill:#4f9d8b}.yarn-strand{fill:none;stroke:#fff;stroke-width:1.900;stroke-linecap:round}</style>'
    + EARS + BALL + '</svg>', encoding='utf-8')

assert s.count('</head>') == 1 and s.count('</body>') == 1
(root / 'preview.html').write_text(yarn(s).replace('</head>', head).replace('</body>', bar), encoding='utf-8')

# 실제 사이트: 확정안만 넣고 고르는 바는 뺌
site_early = '''<script>
    (() => {
      let m = 'dark';
      try { m = localStorage.getItem('chatbot_tool_mode') || 'dark'; } catch (e) {}
      document.documentElement.dataset.mode = m === 'light' ? 'light' : 'dark';
    })();
  </script>'''
site_head = f'''  <link rel="stylesheet" href="designs/skins.css?v={ver}" />
  {site_early}
</head>'''
site_foot = '''  <script>
    (() => {
      const root = document.documentElement;
      const modeBtn = document.getElementById('btnMode');
      const markMode = () => { modeBtn.textContent = root.dataset.mode === 'light' ? '어둡게' : '밝게'; };
      modeBtn.addEventListener('click', () => {
        root.dataset.mode = root.dataset.mode === 'light' ? 'dark' : 'light';
        try { localStorage.setItem('chatbot_tool_mode', root.dataset.mode); } catch (e) {}
        markMode();
      });
      markMode();
    })();
  </script>
</body>'''
swap('<html lang="ko">', '<html lang="ko" data-skin="main" data-mode="dark">')
(root / 'index.html').write_text(s.replace('</head>', site_head).replace('</body>', site_foot), encoding='utf-8')
