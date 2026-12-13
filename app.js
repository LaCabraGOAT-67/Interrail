const boxes = [...document.querySelectorAll('#checklist input[type="checkbox"]')];
const progress = document.querySelector('#checkProgress');
const toast = document.querySelector('#toast');
let toastTimer;
let currentUid = null;
const storageKey = () => currentUid ? `rumbo-checklist:${currentUid}` : 'rumbo-checklist';

function saveChecklist() {
  const checklist = boxes.map(box => box.checked);
  localStorage.setItem(storageKey(), JSON.stringify(checklist));
  const done = boxes.filter(box => box.checked).length;
  progress.textContent = `${done} / ${boxes.length}`;
  document.querySelector('#saveStatus').innerHTML = currentUid ? '<i></i> Sincronizando…' : '<i></i> Guardado en este dispositivo';
  if (currentUid) window.dispatchEvent(new CustomEvent('rumbo-checklist-changed', { detail: checklist }));
}

try {
  const saved = JSON.parse(localStorage.getItem(storageKey()) || '[]');
  boxes.forEach((box, index) => { box.checked = Boolean(saved[index]); });
} catch (_) { /* A damaged local value should not prevent the page from working. */ }
saveChecklist();
boxes.forEach(box => box.addEventListener('change', saveChecklist));

window.addEventListener('rumbo-auth-changed', event => {
  currentUid = event.detail?.uid || null;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) || '[]');
    boxes.forEach((box, index) => { box.checked = Boolean(saved[index]); });
  } catch (_) { boxes.forEach(box => { box.checked = false; }); }
  saveChecklist();
});

window.addEventListener('rumbo-checklist-cloud', event => {
  const checklist = event.detail?.checklist;
  if (!Array.isArray(checklist) || checklist.length !== boxes.length) return;
  boxes.forEach((box, index) => { box.checked = Boolean(checklist[index]); });
  localStorage.setItem(storageKey(), JSON.stringify(boxes.map(box => box.checked)));
  progress.textContent = `${boxes.filter(box => box.checked).length} / ${boxes.length}`;
  document.querySelector('#saveStatus').innerHTML = '<i></i> Sincronizado';
});

window.addEventListener('rumbo-cloud-status', event => {
  const status = document.querySelector('#saveStatus');
  status.innerHTML = `<i></i> ${event.detail?.text || 'Guardado en este dispositivo'}`;
});

document.querySelector('#shareButton').addEventListener('click', async () => {
  const message = '¡Vamos a organizar nuestro Interrail!';
  try {
    if (navigator.share) await navigator.share({ title: document.title, text: message, url: location.href });
    else if (navigator.clipboard) {
      await navigator.clipboard.writeText(location.href);
      showToast('Enlace copiado. ¡Compártelo con el grupo!');
    } else showToast('Copia el enlace de la barra del navegador para compartirlo.');
  } catch (error) {
    if (error.name !== 'AbortError') showToast('No se pudo compartir ahora. Prueba copiando el enlace.');
  }
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2800);
}
