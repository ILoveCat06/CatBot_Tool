"""index.html로 디자인 비교 페이지(preview.html)를 만듭니다. index.html은 바꾸지 않습니다."""
from pathlib import Path
root = Path(__file__).resolve().parent.parent
s = (root / 'index.html').read_text(encoding='utf-8')
SKINS = [('', '지금 디자인'), ('select', 'A 캐릭터 선택창'), ('artbook', 'B 설정집'),
         ('chat', 'C 메신저'), ('cat', 'D 고양이'), ('mat', 'E 커팅 매트')]
fonts = 'https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Gothic+A1:wght@400;600;700;800&family=Gowun+Dodum&family=Hahmlet:wght@700;800&family=IBM+Plex+Sans+KR:wght@400;600;700&family=Jua&family=Noto+Sans+KR:wght@400;700&display=swap'
early = """<script>
    (() => {
      const names = %s;
      let d = new URLSearchParams(location.search).get('d');
      if (d === null) { try { d = localStorage.getItem('chatbot_tool_preview_skin'); } catch (e) {} }
      if (d && names.includes(d)) document.documentElement.dataset.skin = d;
    })();
  </script>""" % [k for k, _ in SKINS if k]
head = f'''  <meta name="robots" content="noindex" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link rel="stylesheet" href="{fonts}" />
  <link rel="stylesheet" href="designs/skins.css" />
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
