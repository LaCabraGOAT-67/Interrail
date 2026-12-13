const boxes = [...document.querySelectorAll('#checklist input[type="checkbox"]')];
const progress = document.querySelector('#checkProgress');
const toast = document.querySelector('#toast');
let toastTimer;

function saveChecklist() {
  localStorage.setItem('rumbo-checklist', JSON.stringify(boxes.map(box => box.checked)));
  const done = boxes.filter(box => box.checked).length;
  progress.textContent = `${done} / ${boxes.length}`;
}

try {
  const saved = JSON.parse(localStorage.getItem('rumbo-checklist') || '[]');
  boxes.forEach((box, index) => { box.checked = Boolean(saved[index]); });
} catch (_) { /* A damaged local value should not prevent the page from working. */ }
saveChecklist();
boxes.forEach(box => box.addEventListener('change', saveChecklist));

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
