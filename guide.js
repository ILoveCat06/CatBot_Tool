// 사용법 창: 보고 있는 탭의 설명부터 엽니다.
(() => {
  'use strict';

  const SEEN_KEY = 'chatbot_tool_guide_seen';
  const dialog = document.getElementById('guide');
  const body = dialog.querySelector('.guide-body');
  const tabs = dialog.querySelectorAll('[data-guide]');
  const hint = document.getElementById('guideHint');

  const show = (name) => {
    tabs.forEach((b) => {
      b.classList.toggle('active', b.dataset.guide === name);
      b.setAttribute('aria-pressed', String(b.dataset.guide === name));
    });
    dialog.querySelectorAll('[data-guide-page]').forEach((p) => p.classList.toggle('hidden', p.dataset.guidePage !== name));
    body.scrollTop = 0;
  };
  const dismissHint = () => {
    hint.classList.add('hidden');
    try { localStorage.setItem(SEEN_KEY, '1'); } catch (e) {}
  };
  const open = () => {
    show(document.getElementById('tabPrompt').classList.contains('hidden') ? 'viewer' : 'prompt');
    dialog.showModal();
    body.scrollTop = 0;
    dismissHint();
  };

  document.getElementById('btnGuide').addEventListener('click', open);
  document.getElementById('btnHintOpen').addEventListener('click', open);
  document.getElementById('btnHintClose').addEventListener('click', dismissHint);
  document.getElementById('btnGuideClose').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  tabs.forEach((b) => b.addEventListener('click', () => show(b.dataset.guide)));

  let seen = false;
  try { seen = localStorage.getItem(SEEN_KEY) === '1'; } catch (e) {}
  hint.classList.toggle('hidden', seen);
})();
