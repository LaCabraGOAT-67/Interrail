// Firestore rules enforce ownership and membership for every write.
export function canManage(trip, uid) {
  const m=trip?.members?.[uid];
  return !!trip && (trip.ownerUid===uid || (m?.role==='editor' && m.admin===true && trip.memberIds.includes(uid)));
}

// Admin is an extra capability on an editor, so the existing planner permissions still apply.
function permission(value) {
  if (!['admin','viewer','editor'].includes(value)) throw Error('Permiso no válido.');
  return {role:value==='admin'?'editor':value, admin:value==='admin'};
}

export function tripStore(F, db, user) {
  const tripRef = id => F.doc(db, 'interrailTrips', id);
  const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const fail = message => { throw new Error(message); };

  async function managedTrip(id) {
    const ref = tripRef(id);
    const trip = (await F.getDoc(ref)).data();
    if (!canManage(trip,user.uid)) fail('Sin permiso para gestionar el acceso.');
    return { ref, trip };
  }

  async function invitation(token) {
    if (!/^[a-f0-9]{64}$/.test(token || '')) fail('Enlace no válido.');
    let snapshot;
    try { snapshot = await F.getDoc(F.doc(db, 'interrailInvites', token)); }
    catch (error) {
      if (error.code === 'permission-denied') fail('El enlace no está disponible para esta cuenta, ha caducado o ha sido desactivado.');
      throw error;
    }
    const invite = snapshot.data();
    if (!invite || !invite.active || invite.expiresAt < Date.now()) fail('La invitación ha caducado o se ha desactivado.');
    if (invite.email && invite.email !== user.email.toLowerCase()) fail('Inicia sesión con el correo al que se dirige la invitación.');
    return invite;
  }

  return async function api(data) {
    if (data.action === 'ensureTrip' || data.action === 'createTrip') {
      const id = data.action === 'ensureTrip' ? user.uid : `${user.uid}_${randomToken().slice(0, 32)}`;
      const ref = tripRef(id);
      // Creation uses a transaction so two tabs never overwrite an existing trip.
      await F.runTransaction(db, async tx => {
        const existing = await tx.get(ref);
        if (existing.exists()) return;
        const previous = data.action === 'ensureTrip' ? await tx.get(F.doc(db, 'tripMembers', user.uid)) : null;
        const old = previous?.data()?.checklist;
        const checklist = Array.isArray(old) && old.length === 4 && old.every(value => typeof value === 'boolean') ? old : [false, false, false, false];
        tx.set(ref, { name: data.name || 'Interrail con amigos', ownerUid: user.uid,
          members: { [user.uid]: { role: 'owner', email: user.email, name: user.displayName || user.email } },
          memberIds: [user.uid], checklist, createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() });
      });
      return { data: { tripId: id } };
    }

    if (data.action === 'createInvite') {
      const { trip } = await managedTrip(data.tripId);
      const email = (data.email || '').trim().toLowerCase();
      if (email && Object.values(trip.members).some(m=>m.email?.toLowerCase()===email)) fail('Esta persona ya tiene acceso.');
      const token = randomToken();
      await F.setDoc(F.doc(db, 'interrailInvites', token), { tripId: data.tripId, tripName: trip.name,
        ownerUid: trip.ownerUid, email, role: data.role,
        active: true, expiresAt: Date.now() + 7 * 86400000, createdAt: F.serverTimestamp() });
      const url = new URL(location.origin + location.pathname);
      url.searchParams.set('invite', token);
      return { data: { url: url.href } };
    }

    if (data.action === 'inspectInvite') {
      const invite = await invitation(data.token);
      return { data: { name: invite.tripName, role: invite.role, tripId: invite.tripId, isOwner: invite.ownerUid === user.uid } };
    }

    if (data.action === 'requestAccess') {
      const invite = await invitation(data.token);
      if (invite.ownerUid === user.uid) fail('Ya eres el propietario. No necesitas solicitar acceso.');
      const ref = F.doc(db, 'interrailTrips', invite.tripId, 'requests', user.uid);
      const previous = await F.getDoc(ref);
      if (previous.exists()) {
        const previousData = previous.data();
        if (previousData.status !== 'rejected') return { data: { tripId: invite.tripId, alreadyRequested: true } };
        if (previousData.inviteId === data.token) fail('Tu solicitud fue rechazada. Pide una nueva invitación al propietario.');
      }
      await F.setDoc(ref, { uid: user.uid, email: user.email, name: (user.displayName || user.email).slice(0, 200),
        role: invite.role, status: 'pending', inviteId: data.token, createdAt: F.serverTimestamp() });
      return { data: { tripId: invite.tripId } };
    }

    if (data.action === 'approve' || data.action === 'reject') {
      const { ref } = await managedTrip(data.tripId);
      if (data.uid === user.uid) fail('No puedes aprobar ni cambiar tu propio acceso desde aquí.');
      await F.runTransaction(db, async tx => {
        const trip = (await tx.get(ref)).data();
        if (!canManage(trip,user.uid) || data.uid===trip.ownerUid) fail('No se puede modificar este acceso.');
        const requestRef = F.doc(db, 'interrailTrips', data.tripId, 'requests', data.uid);
        const pending = (await tx.get(requestRef)).data();
        if (!pending || pending.status !== 'pending') fail('Esta solicitud ya fue atendida.');
        if (data.action === 'approve') {
          if (trip.memberIds.includes(data.uid)) fail('Esta persona ya tiene acceso.');
          const members = { ...trip.members, [data.uid]: { ...permission(data.role), name: pending.name, email: pending.email } };
          tx.update(ref, { members, memberIds: [...new Set([...trip.memberIds, data.uid])] });
        }
        tx.update(requestRef, { status: data.action === 'approve' ? 'approved' : 'rejected' });
      });
      return { data: {} };
    }

    if (data.action === 'changeRole' || data.action === 'removeMember') {
      const { ref } = await managedTrip(data.tripId);
      if (data.uid === user.uid) fail('No puedes cambiar tus propios permisos.');
      await F.runTransaction(db, async tx => {
        const trip = (await tx.get(ref)).data();
        if (!canManage(trip,user.uid) || data.uid===trip.ownerUid) fail('No se puede modificar este acceso.');
        const members = { ...trip.members };
        if (!members[data.uid]) fail('Esta persona ya no tiene acceso.');
        if (data.action === 'removeMember') delete members[data.uid];
        else members[data.uid] = { ...members[data.uid], ...permission(data.role) };
        tx.update(ref, { members, memberIds: Object.keys(members) });
        if (data.action === 'removeMember') tx.delete(F.doc(db, 'interrailTrips', data.tripId, 'requests', data.uid));
      });
      return { data: {} };
    }

    if (data.action === 'revokeInvite') {
      await managedTrip(data.tripId);
      await F.updateDoc(F.doc(db, 'interrailInvites', data.inviteId), { active: false });
      return { data: {} };
    }
    fail('Operación no válida.');
  };
}
