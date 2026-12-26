"""index.html로 디자인 비교 페이지(preview.html)를 만듭니다. index.html은 바꾸지 않습니다."""
from hashlib import md5
from pathlib import Path
root = Path(__file__).resolve().parent.parent
s = (root / 'index.html').read_text(encoding='utf-8')
SKINS = [('', '원본'), ('messenger', '1 메신저'), ('calmcat', '2 고양이'),
         ('gallery', '3 갤러리'), ('studio', '4 작업실'), ('light', '5 밝은 화면')]
ver = md5((root / 'designs/skins.css').read_bytes()).hexdigest()[:8]  # 바뀐 디자인이 바로 보이도록
early = """<script>
    (() => {
      const names = %s;
      let d = new URLSearchParams(location.search).get('d');
      if (d === null) { try { d = localStorage.getItem('chatbot_tool_preview_skin'); } catch (e) {} }
      if (d && names.includes(d)) document.documentElement.dataset.skin = d;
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
    }})();
  </script>
</body>'''
assert s.count('</head>') == 1 and s.count('</body>') == 1
s = s.replace('</head>', head).replace('</body>', bar)
(root / 'preview.html').write_text(s, encoding='utf-8')
