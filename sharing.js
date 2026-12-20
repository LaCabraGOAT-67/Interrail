import { tripStore, canManage } from './trip-store.js?v=roles4';
const memberRole = m => m.role==='editor' && m.admin===true ? 'admin' : m.role;

const dialog = document.querySelector('#shareDialog');
const joinDialog = document.querySelector('#joinDialog');
const status = document.querySelector('#shareStatus');
const select = document.querySelector('#tripSelect');
const roleNames = { owner: 'Propietario', admin: 'Administrador', editor: 'Puede editar', viewer: 'Solo ver' };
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
    return 'Firebase ha denegado la operación. Revisa los permisos y las reglas de acceso de admin.rules.';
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
  document.querySelector('#personalNotice').hidden = true;
  boxes.forEach(input => { input.disabled = true; input.checked = false; });
  progress.textContent = '0 / 4';
  document.querySelector('#tripRole').textContent = '';
}

function selectProject(id) {
  if (activeTrip?.id !== id) clearProject();
  const trip = tripList.find(item => item.id === id);
  if (!trip) { clearProject(); return; }
  activeTrip = trip;
  document.querySelector('#personalNotice').hidden = !(trip.ownerUid===user.uid && trip.memberIds.length===1 && tripList.some(t=>t.ownerUid!==user.uid));
  window.dispatchEvent(new CustomEvent('interrail-project', { detail: { trip, firestore, db, user } }));
  select.value = trip.id;
  try { localStorage.setItem('interrail-last:'+user.uid,trip.id); } catch {}
  const role = memberRole(trip.members[user.uid]);
  document.querySelector('#tripRole').textContent = roleNames[role];
  boxes.forEach(input => { input.disabled = role === 'viewer'; });
  renderChecklist(trip.checklist);
  cloudStatus(role === 'viewer' ? 'Solo lectura' : 'Preparativos sincronizados');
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
  for (const value of ['viewer', 'editor', 'admin']) {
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
  const manager = canManage(activeTrip,user.uid);
  share.classList.toggle('invite',manager);
  share.textContent = manager ? 'Invitar al viaje' : 'Miembros';
  document.querySelector('#shareTitle').textContent = share.textContent;
  document.querySelector('.share-intro').hidden = !manager;
  for (const element of dialog.querySelectorAll('.share-divider, [for="linkRole"], #linkRole, #createInviteLink')) element.hidden = !manager;
  document.querySelector('#inviteForm').hidden = !manager;
  document.querySelector('#createInviteLink').disabled = !manager;
  document.querySelector('#newTrip').disabled = !backendReady;
  document.querySelector('#pendingRequests').hidden = !manager;
  document.querySelector('#membersSection').hidden = !activeTrip;
  document.querySelector('#activeInvites').hidden = !manager;
  const members = document.querySelector('#memberList');
  members.replaceChildren();
  if (!activeTrip) return;
  const tripId = activeTrip.id;
  for (const [uid, member] of Object.entries(activeTrip.members)) {
    const element = row(member.name, member.email);
    if (manager && uid !== user.uid && uid !== activeTrip.ownerUid) {
      const permission = roleSelect(memberRole(member));
      permission.addEventListener('change', async () => {
        permission.disabled = true;
        try { await api({ action: 'changeRole', tripId, uid, role: permission.value }); }
        catch (error) { permission.value = memberRole(member); message(errorMessage(error), true); }
        finally { permission.disabled = false; }
      });
      element.append(permission, button('Retirar', () => api({ action: 'removeMember', tripId, uid }), 'danger'));
    } else element.append(document.createTextNode(roleNames[memberRole(member)]));
    members.append(element);
  }
  if (!manager) {
    document.querySelector('#inviteLinkResult').hidden=true;
    document.querySelector('#inviteLink').value='';
    document.querySelector('#inviteList').replaceChildren();
    document.querySelector('#requestList').replaceChildren();
    message('El propietario y los administradores gestionan los accesos.');
    return;
  }
  message('');
  stopRequests = firestore.onSnapshot(firestore.collection(db, 'interrailTrips', tripId, 'requests'), snapshot => {
    const list = document.querySelector('#requestList');
    list.replaceChildren();
    for (const doc of snapshot.docs) {
      if (doc.id === activeTrip.ownerUid) {
        firestore.deleteDoc(doc.ref).catch(() => message('No se pudo retirar tu solicitud duplicada. Inténtalo recargando.', true));
        continue;
      }
      if (activeTrip.memberIds.includes(doc.id)) continue;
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
  const query = firestore.query(firestore.collection(db, 'interrailInvites'), activeTrip.ownerUid===user.uid ? firestore.where('ownerUid','==',user.uid) : firestore.where('tripId','==',tripId));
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

const requestButton = document.querySelector('#requestAccess');
const joinStatus = document.querySelector('#joinStatus');
const params = () => new URL(location.href).searchParams;
let invitedId, stopPending, invitation;

function blockTrip(text) {
  stopRequests?.();
  stopInvites?.();
  dialog.close();
  clearProject();
  document.querySelector('.layout').hidden = true;
  joinStatus.textContent = text;
  requestButton.hidden = true;
  if (!joinDialog.open) joinDialog.showModal();
}
function openApproved() {
  if (!invitedId || !tripList.some(t=>t.id===invitedId)) return false;
  const url = new URL(location.href);
  url.searchParams.delete('invite');
  url.searchParams.set('trip',invitedId);
  history.replaceState(null,'',url);
  stopPending?.();
  invitation = invitedId = null;
  joinDialog.close();
  document.querySelector('.layout').hidden = false;
  selectProject(url.searchParams.get('trip'));
  watchAccess();
  return true;
}
async function inspectInvitation() {
  const token = params().get('invite');
  if (!token) return;
  const valid = () => invitation === token && generation === session;
  const session = generation;
  invitation = token;
  blockTrip('Comprobando invitación…');
  try {
    const {data} = await api({action:'inspectInvite', token});
    if (!valid()) return;
    invitedId = data.tripId;
    if (openApproved()) return;
    const ref = firestore.doc(db,'interrailTrips',invitedId,'requests',user.uid);
    stopPending = firestore.onSnapshot(ref, snap=>{
      if (!valid()) return;
      const req = snap.data();
      requestButton.hidden = true;
      if (req?.status==='pending') joinStatus.textContent = 'Solicitud enviada. El viaje se abrirá aquí cuando te acepten.';
      else if (req?.status==='approved' || data.isOwner) joinStatus.textContent = 'Comprobando tu acceso…';
      else if (req?.status==='rejected' && req.inviteId===token) joinStatus.textContent = 'Solicitud rechazada. Pide otra invitación.';
      else {
        joinStatus.textContent = 'Invitación a '+data.name+' · '+roleNames[data.role]+'. Necesitas aprobación para acceder.';
        requestButton.hidden = false;
      }
    },err=>{if(valid()) joinStatus.textContent=errorMessage(err);});
    requestButton.disabled = false;
    requestButton.onclick = async ()=>{
      if (!valid()) return;
      requestButton.disabled = true;
      try { await api({action:'requestAccess',token}); }
      catch(err) { if(valid()) joinStatus.textContent=errorMessage(err); }
      finally { requestButton.disabled=false; }
    };
  } catch(err) { if(valid()) joinStatus.textContent=errorMessage(err); }
}

window.addEventListener('interrail-ready', async event => {
  const token = ++generation;
  user = event.detail.user;
  firestore = event.detail.firestore;
  db = firestore.getFirestore(event.detail.auth.app);
  api = tripStore(firestore, db, user);
  try {
    if (params().get('invite')) blockTrip('Comprobando invitación…');
    else await api({ action: 'ensureTrip' });
    if (token !== generation) return;
    backendReady = true;

    stopTrips?.();
    const query = firestore.query(firestore.collection(db, 'interrailTrips'), firestore.where('memberIds', 'array-contains', user.uid));
    stopTrips = firestore.onSnapshot(query, {includeMetadataChanges:true}, snapshot => {
      if (token !== generation) return;
      if (snapshot.metadata.fromCache) {
        tripList = [];
        if (activeTrip) {
          clearProject();
          dialog.close();
          stopRequests?.(); stopInvites?.();
          document.querySelector('#view').textContent='Sin conexión. Esperando a verificar el acceso…';
        }
        return;
      }
      tripList = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))
        .filter(t=>t.memberIds.includes(user.uid) && Object.hasOwn(roleNames,t.members[user.uid]?.role));
      const previousId = activeTrip?.id;
      const managed = canManage(activeTrip,user.uid);
      select.replaceChildren();
      for (const trip of tripList) {
        const option = document.createElement('option');
        option.value = trip.id;
        option.textContent = (trip.ownerUid===user.uid ? 'Mi viaje · ' : 'De '+(trip.members[trip.ownerUid]?.name || 'otro viajero')+' · ')+trip.name;
        select.append(option);
      }
      if (params().get('invite')) { openApproved(); return; }
      let last;
      try { last=localStorage.getItem('interrail-last:'+user.uid); } catch {}
      const id = previousId || params().get('trip') || last || user.uid;
      if (!tripList.some(t=>t.id===id)) {
        blockTrip('No tienes acceso a este viaje con tu cuenta actual.');
        return;
      }
      joinDialog.close();
      document.querySelector('.layout').hidden = false;
      selectProject(id);
      if (previousId !== id || managed !== canManage(activeTrip,user.uid) || dialog.open) watchAccess();
    }, () => { if(token===generation) blockTrip('No se pudo verificar tu acceso. Comprueba la conexión y recarga.'); });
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
  stopPending?.();
  invitation = invitedId = null;
  document.querySelector('.layout').hidden = false;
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
joinDialog.addEventListener('cancel',e=>e.preventDefault());
document.querySelector('#joinClose').onclick = ()=>{
  const url = new URL(location.href);
  url.searchParams.delete('invite');
  url.searchParams.set('trip',user.uid);
  url.hash='inicio';
  location.replace(url.href);
};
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
