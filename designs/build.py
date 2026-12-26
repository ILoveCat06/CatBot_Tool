"""index.html로 디자인 비교 페이지(preview.html)를 만듭니다. index.html은 바꾸지 않습니다."""
from hashlib import md5
from pathlib import Path
root = Path(__file__).resolve().parent.parent
s = (root / 'index.html').read_text(encoding='utf-8')
SKINS = [('', '원본'), ('gallery-c', 'C 지금'), ('gallery-c1', 'C-1 카드'), ('gallery-c2', 'C-2 순서'),
         ('gallery-c3', 'C-3 아래 메뉴'), ('studio', '작업실')]
ver = md5((root / 'designs/skins.css').read_bytes()).hexdigest()[:8]  # 바뀐 디자인이 바로 보이도록
early = """<script>
    (() => {
      const names = %s;
      let d = new URLSearchParams(location.search).get('d');
      if (d === null) { try { d = localStorage.getItem('chatbot_tool_preview_skin'); } catch (e) {} }
      if (d === null || (d && !names.includes(d))) d = 'gallery-c';
      if (d && names.includes(d)) document.documentElement.dataset.skin = d;
      let m = 'dark';
      try { m = localStorage.getItem('chatbot_tool_mode') || 'dark'; } catch (e) {}
      document.documentElement.dataset.mode = m === 'light' ? 'light' : 'dark';
    })();
  </script>""" % [k for k, _ in SKINS if k]
head = f'''  <meta name="robots" content="noindex" />
  <link rel="stylesheet" href="designs/skins.css?v={ver}" />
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
assert s.count('</head>') == 1 and s.count('</body>') == 1
s = s.replace('</head>', head).replace('</body>', bar)
(root / 'preview.html').write_text(s, encoding='utf-8')
