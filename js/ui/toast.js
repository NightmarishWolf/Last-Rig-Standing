// A short message at the bottom of the menu page.
let timer = null;
export function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(timer); timer = setTimeout(() => el.classList.add('hidden'), 2600);
}
