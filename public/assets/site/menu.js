/* The menu button on phones. */
const button = document.getElementById('menu');
const open = (on) => button.setAttribute('aria-expanded', String(on));
button.addEventListener('click', () => open(button.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', (event) => { if (!event.target.closest('#menu')) open(false); });
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || button.getAttribute('aria-expanded') !== 'true') return;
  open(false);
  button.focus();
});
