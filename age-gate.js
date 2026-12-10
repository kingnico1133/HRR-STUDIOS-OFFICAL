/* HRR Studios neutral age screen — prepared for review, not activated.
   Do not enable until a responsible adult operator has reviewed the service,
   audience classification, privacy notice, and applicable consent requirements.
   This is a self-declaration screen, NOT age verification. */
(() => {
  'use strict';
  const AGE_GATE_ENABLED = false; // Change only after adult policy approval.
  if (!AGE_GATE_ENABLED) return;

  const KEY = 'hrr_age_screen_v1';
  let state = '';
  try { state = sessionStorage.getItem(KEY) || ''; } catch (_) {}
  if (state === '13plus') return;

  const style = document.createElement('style');
  style.textContent = [
    '#hrr-age-screen{position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;background:rgba(5,5,7,.97);color:#f5f1f1;font-family:system-ui,-apple-system,sans-serif}',
    '#hrr-age-screen *{box-sizing:border-box}',
    '#hrr-age-screen .hrr-age-card{width:min(100%,440px);padding:30px;border:1px solid #49343a;background:#111014;box-shadow:0 24px 90px #0009}',
    '#hrr-age-screen h1{margin:0 0 12px;font-size:27px;letter-spacing:-.04em}',
    '#hrr-age-screen p{color:#c0b7ba;font-size:14px;line-height:1.65}',
    '#hrr-age-screen .hrr-age-actions{display:grid;gap:10px;margin-top:22px}',
    '#hrr-age-screen button{min-height:46px;padding:10px 14px;border:1px solid #a52b3a;background:#a52b3a;color:#fff;font:700 13px system-ui;cursor:pointer}',
    '#hrr-age-screen button.secondary{border-color:#57464b;background:transparent;color:#eee}',
    '#hrr-age-screen button:focus-visible{outline:3px solid #fff;outline-offset:3px}'
  ].join('');
  document.head.appendChild(style);

  const root = document.createElement('div');
  root.id = 'hrr-age-screen';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-labelledby', 'hrr-age-title');

  const card = document.createElement('section');
  card.className = 'hrr-age-card';
  const heading = document.createElement('h1');
  heading.id = 'hrr-age-title';
  heading.textContent = state === 'under13' ? 'Access unavailable' : 'Before you continue';
  const copy = document.createElement('p');
  copy.textContent = state === 'under13'
    ? 'This service is intended for people aged 13 and older. You cannot continue.'
    : 'HRR Studios is intended for people aged 13 and older. Please confirm whether you are at least 13.';
  card.append(heading, copy);

  if (state !== 'under13') {
    const actions = document.createElement('div');
    actions.className = 'hrr-age-actions';
    const yes = document.createElement('button');
    yes.type = 'button';
    yes.textContent = 'I am 13 or older';
    yes.addEventListener('click', () => {
      try { sessionStorage.setItem(KEY, '13plus'); } catch (_) {}
      root.remove();
      style.remove();
    });
    const no = document.createElement('button');
    no.type = 'button';
    no.className = 'secondary';
    no.textContent = 'I am under 13';
    no.addEventListener('click', () => {
      try { sessionStorage.setItem(KEY, 'under13'); } catch (_) {}
      heading.textContent = 'Access unavailable';
      copy.textContent = 'This service is intended for people aged 13 and older. You cannot continue.';
      actions.remove();
    });
    actions.append(yes, no);
    card.appendChild(actions);
  }
  root.appendChild(card);
  const mount = () => {
    document.body.appendChild(root);
    if (state !== 'under13') card.querySelector('button')?.focus();
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
