import { tripStore } from './trip-store.js';

const dialog = document.querySelector('#shareDialog');
const joinDialog = document.querySelector('#joinDialog');
const status = document.querySelector('#shareStatus');
const select = document.querySelector('#tripSelect');
const roleNames = { owner: 'Propietario', editor: 'Puede editar', viewer: 'Solo ver' };
let user;
let api;
let firestore;
let db;
let activeTrip;
let tripList = [];
let stopTrips;
let stopRequests;
let stopInvites;
let backendReady = false;
let generation = 0;
const progress = document.querySelector('#checkProgress');
const boxes = [...document.querySelectorAll('#checklist input')];
const share = document.querySelector('#shareButton');
function renderChecklist(values) {
  boxes.forEach((box, i) => { box.checked = values[i]; });
  progress.textContent = values.filter(Boolean).length + ' / 4';
}


function message(text, error = false) {
  status.textContent = text;
  status.classList.toggle('error', error);
}

function errorMessage(error) {
  if (error.code === 'permission-denied') {
    return 'Firebase necesita las reglas de viajes compartidos. Añade el bloque firestore-sharing.rules que está en el repositorio.';
  }
  return error.message || 'No se pudo completar la operación.';
}

function cloudStatus(text) {
  document.querySelector('#saveStatus').textContent = text;
}

function clearProject() {
  window.dispatchEvent(new Event('planner-clear'));
  document.querySelector('#inviteLinkResult').hidden = true;
  document.querySelector('#inviteLink').value = '';
  document.querySelector('#inviteEmail').value = '';
  message('');
  activeTrip = null;
  boxes.forEach(input => { input.disabled = true; input.checked = false; });
  progress.textContent = '0 / 4';
  document.querySelector('#tripRole').textContent = '';
}

function selectProject(id) {
  if (activeTrip?.id !== id) clearProject();
  const trip = tripList.find(item => item.id === id);
  if (!trip) { clearProject(); return; }
  activeTrip = trip;
  window.dispatchEvent(new CustomEvent('interrail-project', { detail: { trip, firestore, db, user } }));
  select.value = trip.id;
  const role = trip.members[user.uid]?.role;
  document.querySelector('#tripRole').textContent = roleNames[role];
  boxes.forEach(input => { input.disabled = role === 'viewer'; });
  renderChecklist(trip.checklist);
  cloudStatus(role === 'viewer' ? 'Solo lectura' : 'Sincronizado');
  const url = new URL(location.href);
  url.searchParams.set('trip', trip.id);
  history.replaceState(null, '', url);

}

function button(text, handler, className = '') {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.className = className;
  element.addEventListener('click', async () => {
    element.disabled = true;
    try { await handler(); }
    catch (error) { message(errorMessage(error), true); }
    finally { element.disabled = false; }
  });
  return element;
}

function row(name, email) {
  const element = document.createElement('div');
  element.className = 'share-row';
  const label = document.createElement('div');
  label.textContent = name;
  const small = document.createElement('small');
  small.textContent = email;
  label.append(small);
  element.append(label);
  return element;
}

function roleSelect(role) {
  const element = document.createElement('select');
  element.setAttribute('aria-label', 'Permiso de acceso');
  for (const value of ['viewer', 'editor']) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = roleNames[value];
    element.append(option);
  }
  element.value = role;
  return element;
}

function watchAccess() {
  stopRequests?.();
  stopInvites?.();
  const owner = activeTrip?.ownerUid === user?.uid;
  share.classList.toggle('invite',owner);
  share.textContent = owner ? 'Invitar al viaje' : 'Miembros';
  document.querySelector('#shareTitle').textContent = share.textContent;
  document.querySelector('.share-intro').hidden = !owner;
  for (const element of dialog.querySelectorAll('.share-divider, [for="linkRole"], #linkRole, #createInviteLink')) element.hidden = !owner;
  document.querySelector('#inviteForm').hidden = !owner;
  document.querySelector('#createInviteLink').disabled = !owner;
  document.querySelector('#newTrip').disabled = !backendReady;
  document.querySelector('#pendingRequests').hidden = !owner;
  document.querySelector('#membersSection').hidden = !activeTrip;
  document.querySelector('#activeInvites').hidden = !owner;
  const members = document.querySelector('#memberList');
  members.replaceChildren();
  if (!activeTrip) return;
  const tripId = activeTrip.id;
  for (const [uid, member] of Object.entries(activeTrip.members)) {
    const element = row(member.name, member.email);
    if (owner && uid !== user.uid) {
      const permission = roleSelect(member.role);
      permission.addEventListener('change', async () => {
        permission.disabled = true;
        try { await api({ action: 'changeRole', tripId, uid, role: permission.value }); }
        catch (error) { permission.value = member.role; message(errorMessage(error), true); }
        finally { permission.disabled = false; }
      });
      element.append(permission, button('Retirar', () => api({ action: 'removeMember', tripId, uid }), 'danger'));
    } else element.append(document.createTextNode(roleNames[member.role]));
    members.append(element);
  }
  if (!owner) { message('El propietario del viaje gestiona las invitaciones y los permisos.'); return; }
  stopRequests = firestore.onSnapshot(firestore.collection(db, 'interrailTrips', tripId, 'requests'), snapshot => {
    const list = document.querySelector('#requestList');
    list.replaceChildren();
    for (const doc of snapshot.docs) {
      if (doc.id === user.uid) {
        firestore.deleteDoc(doc.ref).catch(() => message('No se pudo retirar tu solicitud duplicada. Inténtalo recargando.', true));
        continue;
      }
      const request = doc.data();
      if (request.status !== 'pending') continue;
      const element = row(request.name, request.email);
      const permission = roleSelect(request.role);
      element.append(permission, button('Aprobar', async () => {
        const result = await api({ action: 'approve', tripId, uid: doc.id, role: permission.value });
        message('Acceso aprobado. El viaje aparecerá en la cuenta de esa persona.');
      }), button('Rechazar', () => api({ action: 'reject', tripId, uid: doc.id }), 'danger'));
      list.append(element);
    }
    if (!list.childElementCount) list.textContent = 'No hay solicitudes pendientes.';
    document.querySelector('#shareButton').textContent = list.childElementCount ? `Invitar · ${list.childElementCount} pendientes` : 'Invitar al viaje';
  }, error => message(errorMessage(error), true));
  const query = firestore.query(firestore.collection(db, 'interrailInvites'), firestore.where('ownerUid', '==', user.uid));
  stopInvites = firestore.onSnapshot(query, snapshot => {
    const list = document.querySelector('#inviteList');
    list.replaceChildren();
    for (const doc of snapshot.docs) {
      const invite = doc.data();
      if (invite.tripId !== tripId || !invite.active || invite.expiresAt < Date.now()) continue;
      const element = row(invite.email || 'Enlace compartido', `${roleNames[invite.role]} · Caduca ${new Date(invite.expiresAt).toLocaleDateString('es')}`);
      element.append(button('Desactivar', () => api({ action: 'revokeInvite', tripId, inviteId: doc.id }), 'danger'));
      list.append(element);
    }
    if (!list.childElementCount) list.textContent = 'No hay enlaces activos.';
  }, error => message(errorMessage(error), true));
}

async function createInvite(email) {
  if (!backendReady) throw new Error('Las invitaciones están pendientes de activar en Firebase.');
  if (!activeTrip) throw new Error('Selecciona un viaje.');
  const role = document.querySelector(email ? '#inviteRole' : '#linkRole').value;
  const result = await api({ action: 'createInvite', tripId: activeTrip.id, role, email });
  document.querySelector('#inviteLink').value = result.data.url;
  document.querySelector('#inviteLinkResult').hidden = false;
  message(email
    ? 'Enlace creado para ese correo. Cópialo y envíaselo por el medio que prefieras.'
    : 'Enlace creado. Cada persona deberá iniciar sesión y solicitar acceso. Caduca en 7 días.');
}

async function inspectInvitation() {
  const token = new URL(location.href).searchParams.get('invite');
  if (!token) return;
  if (!joinDialog.open) joinDialog.showModal();
  try {
    const requestButton = document.querySelector('#requestAccess');
    requestButton.hidden = true;
    const { data } = await api({ action: 'inspectInvite', token });
    if (data.isOwner) {
      document.querySelector('#joinStatus').textContent = 'Este viaje ya es tuyo. Como propietario, ya tienes acceso completo.';
      return;
    }
    document.querySelector('#joinStatus').textContent = `Te han invitado a ${data.name} con permiso «${roleNames[data.role]}». Envía la solicitud para que el propietario apruebe tu acceso.`;
    requestButton.hidden = false;
    requestButton.onclick = async () => {
      requestButton.disabled = true;
      try {
        const result = await api({ action: 'requestAccess', token });
        document.querySelector('#joinStatus').textContent = 'Solicitud registrada. El propietario la verá en Invitar al viaje. Cuando la apruebe, el viaje aparecerá en tu selector.';
        requestButton.hidden = true;
      } catch (error) { document.querySelector('#joinStatus').textContent = errorMessage(error); }
      finally { requestButton.disabled = false; }
    };
  } catch (error) { document.querySelector('#joinStatus').textContent = errorMessage(error); }
}

window.addEventListener('interrail-ready', async event => {
  const token = ++generation;
  user = event.detail.user;
  firestore = event.detail.firestore;
  db = firestore.getFirestore(event.detail.auth.app);
  api = tripStore(firestore, db, user);
  try {
    await api({ action: 'ensureTrip' });
    if (token !== generation) return;
    backendReady = true;

    stopTrips?.();
    const query = firestore.query(firestore.collection(db, 'interrailTrips'), firestore.where('memberIds', 'array-contains', user.uid));
    stopTrips = firestore.onSnapshot(query, snapshot => {
      if (token !== generation) return;
      tripList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const previousId = activeTrip?.id;
      select.replaceChildren();
      for (const trip of tripList) {
        const option = document.createElement('option');
        option.value = trip.id;
        option.textContent = trip.name + (trip.ownerUid === user.uid ? ' · Mi viaje' : ' · Compartido');
        select.append(option);
      }
      const requested = new URL(location.href).searchParams.get('trip');
      const id = previousId || requested || user.uid;
      selectProject(tripList.some(trip => trip.id === id) ? id : tripList[0]?.id);
      if (previousId !== activeTrip?.id || dialog.open) watchAccess();
    }, error => { clearProject(); message(errorMessage(error), true); cloudStatus('No se pudo cargar el viaje'); });
    await inspectInvitation();
  } catch (error) {
    if (token !== generation) return;
    backendReady = false;
    document.querySelector('#view').textContent = 'No se pudo cargar el viaje. Comprueba tu conexión y recarga la página.';
    message(errorMessage(error), true);
    if (new URL(location.href).searchParams.has('invite')) {
      if (!joinDialog.open) joinDialog.showModal();
      document.querySelector('#joinStatus').textContent = errorMessage(error);
    }
  }
});

window.addEventListener('interrail-reset', () => {
  select.replaceChildren();
  tripList = [];
  document.querySelector('#memberList').replaceChildren();
  document.querySelector('#requestList').replaceChildren();
  document.querySelector('#inviteList').replaceChildren();
  generation++;
  backendReady = false;
  stopTrips?.();
  stopRequests?.();
  stopInvites?.();
  clearProject();
  if (dialog.open) dialog.close();
  if (joinDialog.open) joinDialog.close();
});

boxes.forEach((box, i) => box.addEventListener('change', async () => {
  if (!activeTrip || !['owner', 'editor'].includes(activeTrip.members[user.uid]?.role)) return;
  const id = activeTrip.id;
  const checked = box.checked;
  const ref = firestore.doc(db, 'interrailTrips', id);
  box.disabled = true;
  cloudStatus('Guardando…');
  try {
    await firestore.runTransaction(db, async tx => {
      const checklist = (await tx.get(ref)).data().checklist;
      checklist[i] = checked;
      tx.update(ref, { checklist, updatedAt: firestore.serverTimestamp() });
    });
    if (activeTrip?.id === id) cloudStatus('Sincronizado');
  } catch {
    if (activeTrip?.id === id) {
      renderChecklist(activeTrip.checklist);
      cloudStatus('No se guardó el cambio');
    }
  } finally {
    box.disabled = !activeTrip || activeTrip.members[user.uid]?.role === 'viewer';
  }
}));

select.addEventListener('change', () => { selectProject(select.value); watchAccess(); });
document.querySelector('#shareButton').addEventListener('click', () => {
  dialog.showModal();
  if (backendReady) watchAccess();
  else message('Para activar las invitaciones, falta añadir las reglas de viajes compartidos en Firebase.', true);
});
document.querySelector('#shareClose').addEventListener('click', () => dialog.close());
document.querySelector('#joinClose').addEventListener('click', () => {
  joinDialog.close();
  const url = new URL(location.href);
  url.searchParams.delete('invite');
  history.replaceState(null, '', url);
});
document.querySelector('#inviteForm').addEventListener('submit', async event => {
  event.preventDefault();
  const submit = event.submitter;
  submit.disabled = true;
  try { await createInvite(document.querySelector('#inviteEmail').value.trim()); }
  catch (error) { message(errorMessage(error), true); }
  finally { submit.disabled = false; }
});
document.querySelector('#createInviteLink').addEventListener('click', async event => {
  event.target.disabled = true;
  try { await createInvite(''); }
  catch (error) { message(errorMessage(error), true); }
  finally { event.target.disabled = false; }
});
document.querySelector('#copyInviteLink').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(document.querySelector('#inviteLink').value); message('Enlace copiado.'); }
  catch { document.querySelector('#inviteLink').select(); message('Selecciona el enlace y cópialo.'); }
});
document.querySelector('#newTrip').addEventListener('click', async event => {
  event.target.disabled = true;
  try {
    const name = prompt('Nombre del nuevo viaje', 'Interrail con amigos');
    if (!name?.trim()) return;
    const result = await api({ action: 'createTrip', name: name.trim().slice(0, 100) });
    const url = new URL(location.href);
    url.searchParams.set('trip', result.data.tripId);
    history.replaceState(null, '', url);
    if (tripList.some(trip => trip.id === result.data.tripId)) {
      selectProject(result.data.tripId);
      watchAccess();
    } else activeTrip = null;
    message('Viaje creado.');
  } catch (error) { message(errorMessage(error), true); }
  finally { event.target.disabled = false; }
});
