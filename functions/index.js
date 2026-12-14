const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret, defineString } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { randomBytes, createHash } = require('node:crypto');
const nodemailer = require('nodemailer');

initializeApp();
const db = getFirestore();
const smtpPassword = defineSecret('INTERRAIL_SMTP_PASSWORD');
const smtpHost = defineString('INTERRAIL_SMTP_HOST');
const smtpUser = defineString('INTERRAIL_SMTP_USER');
const smtpFrom = defineString('INTERRAIL_SMTP_FROM');
const site = 'https://lacabragoat-67.github.io/Interrail/';
const roles = ['viewer', 'editor'];
const inviteHash = token => createHash('sha256').update(token).digest('hex');

function requireValue(condition, message) {
  if (!condition) throw new HttpsError('invalid-argument', message);
}

async function tripForOwner(id, uid) {
  requireValue(typeof id === 'string' && !id.includes('/'), 'Viaje no válido.');
  const ref = db.collection('interrailTrips').doc(id);
  const trip = (await ref.get()).data();
  if (!trip || trip.ownerUid !== uid) throw new HttpsError('permission-denied', 'Solo el propietario puede gestionar el acceso.');
  return { ref, trip };
}

async function sendMail(to, subject, text) {
  try {
    const transport = nodemailer.createTransport({
      host: smtpHost.value(), port: 465, secure: true,
      auth: { user: smtpUser.value(), pass: smtpPassword.value() },
    });
    await transport.sendMail({ from: smtpFrom.value(), to, subject, text });
    return true;
  } catch (error) {
    console.error('Email delivery failed', error.code || 'SMTP error');
    return false;
  }
}

exports.manageTrip = onCall({ region: 'europe-west1', secrets: [smtpPassword], maxInstances: 5 }, async request => {
  const user = request.auth;
  if (!user || !user.token.email_verified) throw new HttpsError('unauthenticated', 'Inicia sesión con un correo verificado.');
  const uid = user.uid;
  const email = user.token.email;
  const data = request.data || {};
  const action = data.action;

  if (action === 'ensureTrip' || action === 'createTrip') {
    const ref = action === 'ensureTrip' ? db.collection('interrailTrips').doc(uid) : db.collection('interrailTrips').doc();
    await db.runTransaction(async tx => {
      const existing = await tx.get(ref);
      if (existing.exists) return;
      const previous = await tx.get(db.collection('tripMembers').doc(uid));
      const checklist = previous.data()?.checklist;
      tx.create(ref, {
        name: 'Interrail con amigos', ownerUid: uid, ownerEmail: email,
        members: { [uid]: { role: 'owner', email, name: user.token.name || email } },
        memberIds: [uid], checklist: Array.isArray(checklist) && checklist.length === 4 ? checklist : [false, false, false, false],
        createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
      });
    });
    return { tripId: ref.id };
  }

  if (action === 'createInvite') {
    const { trip } = await tripForOwner(data.tripId, uid);
    requireValue(roles.includes(data.role), 'Permiso no válido.');
    const targetEmail = (data.email || '').trim().toLowerCase();
    requireValue(!targetEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail), 'Correo no válido.');
    const token = randomBytes(32).toString('base64url');
    const ref = db.collection('interrailInvites').doc(inviteHash(token));
    const url = `${site}?invite=${token}`;
    await ref.create({ tripId: data.tripId, ownerUid: uid, tripName: trip.name, email: targetEmail,
      role: data.role, active: true, expiresAt: Date.now() + 7 * 86400000, createdAt: FieldValue.serverTimestamp() });
    let emailSent = false;
    if (targetEmail) emailSent = await sendMail(targetEmail, 'Invitación a un viaje Interrail',
      `${user.token.name || email} te invita a ${trip.name}.\n\nAbre este enlace e inicia sesión para solicitar acceso. El propietario aprobará tu solicitud.\n${url}\n\nEl enlace caduca en 7 días.`);
    return { url, emailSent, inviteId: ref.id };
  }

  if (action === 'inspectInvite' || action === 'requestAccess') {
    requireValue(typeof data.token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(data.token), 'Enlace no válido.');
    const inviteId = inviteHash(data.token);
    const invite = (await db.collection('interrailInvites').doc(inviteId).get()).data();
    if (!invite || !invite.active || invite.expiresAt < Date.now()) throw new HttpsError('not-found', 'La invitación ha caducado o ha sido retirada.');
    if (invite.email && invite.email !== email.toLowerCase()) throw new HttpsError('permission-denied', `Esta invitación corresponde a otro correo. Inicia sesión con el correo invitado.`);
    if (action === 'inspectInvite') return { name: invite.tripName, role: invite.role, tripId: invite.tripId };
    const requestRef = db.doc(`interrailTrips/${invite.tripId}/requests/${uid}`);
    const created = await db.runTransaction(async tx => {
      const previous = await tx.get(requestRef);
      if (previous.exists && (previous.data().status === 'pending' || previous.data().inviteId === inviteId)) return false;
      tx.set(requestRef, { uid, email, name: user.token.name || email, role: invite.role,
        status: 'pending', inviteId, createdAt: FieldValue.serverTimestamp() });
      return true;
    });
    const trip = (await db.doc(`interrailTrips/${invite.tripId}`).get()).data();
    let emailSent = false;
    if (created) emailSent = await sendMail(trip.ownerEmail, 'Solicitud de acceso a tu viaje Interrail',
      `${user.token.name || email} (${email}) solicita acceso a ${trip.name}.\n\nAbre la web y pulsa Invitar al viaje para aprobar o rechazar la solicitud y elegir sus permisos.\n${site}?trip=${invite.tripId}`);
    return { tripId: invite.tripId, emailSent, alreadyRequested: !created };
  }

  if (action === 'approve' || action === 'reject') {
    const { ref } = await tripForOwner(data.tripId, uid);
    requireValue(typeof data.uid === 'string' && !data.uid.includes('/'), 'Cuenta no válida.');
    requireValue(action === 'reject' || roles.includes(data.role), 'Permiso no válido.');
    const requestRef = ref.collection('requests').doc(data.uid);
    const result = await db.runTransaction(async tx => {
      const trip = (await tx.get(ref)).data();
      const pending = (await tx.get(requestRef)).data();
      if (trip.ownerUid !== uid || !pending || pending.status !== 'pending') throw new HttpsError('failed-precondition', 'Esta solicitud ya fue atendida.');
      if (action === 'approve') {
        tx.update(ref, { [`members.${data.uid}`]: { role: data.role, email: pending.email, name: pending.name }, memberIds: FieldValue.arrayUnion(data.uid) });
      }
      tx.update(requestRef, { status: action === 'approve' ? 'approved' : 'rejected' });
      return { email: pending.email, name: trip.name };
    });
    const emailSent = await sendMail(result.email, action === 'approve' ? 'Acceso aprobado a tu viaje Interrail' : 'Solicitud de acceso resuelta',
      action === 'approve' ? `Ya puedes acceder a ${result.name}.\n${site}?trip=${data.tripId}` : `Tu solicitud de acceso a ${result.name} ha sido rechazada.`);
    return { emailSent };
  }

  if (action === 'changeRole' || action === 'removeMember') {
    const { ref } = await tripForOwner(data.tripId, uid);
    requireValue(typeof data.uid === 'string' && !data.uid.includes('/') && data.uid !== uid, 'No puedes modificar al propietario.');
    requireValue(action === 'removeMember' || roles.includes(data.role), 'Permiso no válido.');
    await db.runTransaction(async tx => {
      const trip = (await tx.get(ref)).data();
      if (!trip.members[data.uid]) throw new HttpsError('not-found', 'Esta persona ya no tiene acceso.');
      tx.update(ref, action === 'removeMember'
        ? { [`members.${data.uid}`]: FieldValue.delete(), memberIds: FieldValue.arrayRemove(data.uid) }
        : { [`members.${data.uid}.role`]: data.role });
    });
    return { ok: true };
  }

  if (action === 'revokeInvite') {
    await tripForOwner(data.tripId, uid);
    requireValue(typeof data.inviteId === 'string' && /^[a-f0-9]{64}$/.test(data.inviteId), 'Invitación no válida.');
    const ref = db.collection('interrailInvites').doc(data.inviteId);
    const invite = (await ref.get()).data();
    if (invite?.tripId !== data.tripId) throw new HttpsError('permission-denied', 'Invitación de otro viaje.');
    await ref.update({ active: false });
    return { ok: true };
  }
  throw new HttpsError('invalid-argument', 'Operación no válida.');
});
