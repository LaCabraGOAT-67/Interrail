import { firebaseConfig } from './firebase-config.js';

const dialog = document.querySelector('#accountDialog');
const status = document.querySelector('#authStatus');
const googleButton = document.querySelector('#googleSignIn');
const signOutButton = document.querySelector('#signOut');
const accountLabel = document.querySelector('#accountLabel');
const accountInitial = document.querySelector('#accountInitial');
const accountPhoto = document.querySelector('#accountPhoto');
const profile = document.querySelector('#accountProfile');
const layout = document.querySelector('.layout');
let firebaseAuth;
let firestore;
let authSdk;
let currentUser = null;
let ready = false;
let checklistRef = null;
let stopWatching = null;
let saveTimer;
let cloudReady = false;
let lastCloudValue = '';
let sharedTripActive = false;

function setStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

function setGate(locked) {
  document.body.classList.toggle('auth-locked', locked);
  layout.inert = locked;
  if (locked && !dialog.open) dialog.showModal();
  if (!locked && dialog.open) dialog.close();
}

function setCloudStatus(message, isError = false) {
  window.dispatchEvent(new CustomEvent('rumbo-cloud-status', { detail: { text: message, isError } }));
  document.querySelector('#saveStatus').classList.toggle('is-error', isError);
  document.querySelector('#saveStatus').classList.toggle('is-cloud', !isError && message === 'Sincronizado');
}

function describeError(error) {
  const messages = {
    'auth/unauthorized-domain': 'Este dominio no está autorizado. Añade lacabragoat-67.github.io a los dominios autorizados en Firebase.',
    'auth/operation-not-allowed': 'Activa el proveedor Google en Firebase Authentication.',
    'auth/popup-blocked': 'El navegador bloqueó la ventana de Google. Permite ventanas emergentes e inténtalo de nuevo.',
    'auth/popup-closed-by-user': 'Se cerró la ventana de Google antes de terminar.',
    'auth/cancelled-popup-request': 'Ya hay una ventana de acceso abierta.',
    'permission-denied': 'Firebase ha rechazado la lectura o escritura. Revisa las reglas de Firestore del archivo FIREBASE_SETUP.md.',
    'unavailable': 'No hay conexión con Firebase ahora mismo. La lista sigue guardada en este dispositivo.',
  };
  return messages[error?.code] || `No se pudo completar la operación. ${error?.code || error?.message || ''}`;
}

function checklistNow() {
  return [...document.querySelectorAll('#checklist input[type="checkbox"]')].map(input => input.checked);
}

function validChecklist(value) {
  return Array.isArray(value) && value.length === 4 && value.every(item => typeof item === 'boolean');
}

function showProfile(user) {
  const signedIn = Boolean(user);
  document.querySelector('#accountIntro').textContent = signedIn
    ? 'Tu lista se guarda en tu cuenta y puedes recuperarla en otros dispositivos.'
    : 'Inicia sesión con Google para entrar y recuperar tu lista.';
  profile.hidden = !signedIn;
  googleButton.hidden = signedIn;
  signOutButton.hidden = !signedIn;
  if (!signedIn) {
    accountLabel.textContent = 'Iniciar sesión';
    accountInitial.hidden = false;
    accountInitial.textContent = '↗';
    accountPhoto.hidden = true;
    accountPhoto.removeAttribute('src');
    return;
  }
  const name = user.displayName || user.email?.split('@')[0] || 'Mi cuenta';
  document.querySelector('#profileName').textContent = name;
  document.querySelector('#profileEmail').textContent = user.email || '';
  const initial = name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || 'G';
  document.querySelector('#profileInitial').textContent = initial;
  accountLabel.textContent = name.split(/\s+/)[0];
  accountInitial.textContent = initial[0];
  accountInitial.hidden = false;
  accountPhoto.hidden = true;
  accountPhoto.removeAttribute('src');
  document.querySelector('#profilePhoto').hidden = true;
  document.querySelector('#profileInitial').hidden = false;
  const photoUrl = user.photoURL;
  if (photoUrl && photoUrl.startsWith('https://')) {
    accountPhoto.onload = () => { accountPhoto.hidden = false; accountInitial.hidden = true; };
    accountPhoto.onerror = () => { accountPhoto.hidden = true; };
    accountPhoto.src = photoUrl;
    const profilePhoto = document.querySelector('#profilePhoto');
    profilePhoto.onload = () => { profilePhoto.hidden = false; document.querySelector('#profileInitial').hidden = true; };
    profilePhoto.onerror = () => { profilePhoto.hidden = true; };
    profilePhoto.src = photoUrl;
  }
}

function setChecklist(value) {
  if (!validChecklist(value)) return;
  window.dispatchEvent(new CustomEvent('rumbo-checklist-cloud', { detail: { checklist: value } }));
}

async function writeChecklist(value) {
  if (!cloudReady || !checklistRef || !validChecklist(value)) return;
  try {
    lastCloudValue = JSON.stringify(value);
    await firestore.setDoc(checklistRef, { checklist: value, updatedAt: firestore.serverTimestamp() });
    setCloudStatus('Sincronizado');
  } catch (error) {
    setCloudStatus('Guardado en este dispositivo', true);
    setStatus(describeError(error), true);
  }
}

async function startCloudSync(user) {
  stopWatching?.();
  stopWatching = null;
  cloudReady = false;
  checklistRef = firestore.doc(firestore.getFirestore(firebaseAuth.app), 'tripMembers', user.uid);
  setCloudStatus('Conectando…');
  try {
    const snapshot = await firestore.getDoc(checklistRef);
    const localChecklist = checklistNow();
    if (snapshot.exists()) {
      const remote = snapshot.data().checklist;
      if (!validChecklist(remote)) throw new Error('Los datos guardados no tienen el formato esperado.');
      setChecklist(remote);
      lastCloudValue = JSON.stringify(remote);
    } else {
      lastCloudValue = JSON.stringify(localChecklist);
      await firestore.setDoc(checklistRef, { checklist: localChecklist, updatedAt: firestore.serverTimestamp() });
    }
    cloudReady = true;
    setStatus('Tu lista está vinculada a esta cuenta de Google.');
    setCloudStatus('Sincronizado');
    stopWatching = firestore.onSnapshot(checklistRef, next => {
      if (!next.exists()) return;
      const remote = next.data().checklist;
      if (!validChecklist(remote)) return;
      const serialized = JSON.stringify(remote);
      if (serialized === lastCloudValue) return;
      lastCloudValue = serialized;
      setChecklist(remote);
      setCloudStatus('Sincronizado');
    }, error => {
      setCloudStatus('Guardado en este dispositivo', true);
      setStatus(describeError(error), true);
    });
  } catch (error) {
    cloudReady = false;
    setCloudStatus('Guardado en este dispositivo', true);
    setStatus(describeError(error), true);
  }
}

async function initialize() {
  if (ready) return true;
  const missing = ['apiKey', 'authDomain', 'projectId', 'appId'].filter(key => !firebaseConfig[key]);
  if (missing.length) {
    document.body.classList.remove('auth-checking');
    setStatus('Falta conectar Firebase. Sigue FIREBASE_SETUP.md y añade la configuración de tu proyecto en firebase-config.js.');
    return false;
  }
  try {
    const sdk = 'https://www.gstatic.com/firebasejs/10.12.5/';
    const [appModule, authModule, firestoreModule] = await Promise.all([
      import(`${sdk}firebase-app.js`),
      import(`${sdk}firebase-auth.js`),
      import(`${sdk}firebase-firestore.js`),
    ]);
    const app = appModule.initializeApp(firebaseConfig);
    firebaseAuth = authModule.getAuth(app);
    authSdk = authModule;
    firebaseAuth.languageCode = 'es';
    firestore = firestoreModule;
    try {
      await authModule.setPersistence(firebaseAuth, authModule.browserLocalPersistence);
    } catch {
      await authModule.setPersistence(firebaseAuth, authModule.browserSessionPersistence);
    }
    await import('./sharing.js');
    ready = true;
    authModule.onAuthStateChanged(firebaseAuth, async user => {
      sharedTripActive = false;
      currentUser = user;
      document.querySelectorAll('#checklist input').forEach(input => { input.disabled = !user; });
      showProfile(user);
      window.dispatchEvent(new CustomEvent('rumbo-auth-changed', { detail: { uid: user?.uid || null, email: user?.email || '', name: user?.displayName || '' } }));
      document.body.classList.remove('auth-checking');
      if (!user) {
        setGate(true);
        stopWatching?.();
        stopWatching = null;
        cloudReady = false;
        checklistRef = null;
        setStatus('Inicia sesión con Google para acceder al viaje.');
        setCloudStatus('Guardado en este dispositivo');
        return;
      }
      setGate(false);
      setStatus('Sesión iniciada. Cargando tu lista…');
      await startCloudSync(user);
      if (firebaseAuth.currentUser?.uid !== user.uid) return;
      window.dispatchEvent(new CustomEvent('interrail-ready', { detail: { user, auth: firebaseAuth, firestore } }));
    }, error => {
      document.body.classList.remove('auth-checking');
      setStatus(describeError(error), true);
    });
    return true;
  } catch (error) {
    document.body.classList.remove('auth-checking');
    setStatus(`No se pudo conectar con Firebase. ${describeError(error)}`, true);
    return false;
  }
}

dialog.close();
dialog.showModal();
initialize();

document.querySelector('#accountToggle').addEventListener('click', async () => {
  if (!dialog.open) dialog.showModal();
  if (!ready && !currentUser) await initialize();
});
document.querySelector('#accountClose').addEventListener('click', () => { if (!document.body.classList.contains('auth-locked')) dialog.close(); });
dialog.addEventListener('click', event => { if (event.target === dialog && !document.body.classList.contains('auth-locked')) dialog.close(); });
dialog.addEventListener('cancel', event => { if (document.body.classList.contains('auth-locked')) event.preventDefault(); });
dialog.addEventListener('close', () => { if (document.body.classList.contains('auth-locked') && !dialog.open) dialog.showModal(); });

googleButton.addEventListener('click', async () => {
  if (!(await initialize())) return;
  googleButton.disabled = true;
  setStatus('Abriendo Google…');
  try {
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await authSdk.signInWithPopup(firebaseAuth, provider);
  } catch (error) {
    setStatus(describeError(error), true);
  } finally {
    googleButton.disabled = false;
  }
});

signOutButton.addEventListener('click', async () => {
  if (!firebaseAuth) return;
  try { await authSdk.signOut(firebaseAuth); }
  catch (error) { setStatus(describeError(error), true); }
});

window.addEventListener('rumbo-checklist-changed', event => {
  if (!currentUser || !cloudReady || sharedTripActive) return;
  clearTimeout(saveTimer);
  setCloudStatus('Sincronizando…');
  saveTimer = setTimeout(() => writeChecklist(event.detail), 450);
});

window.addEventListener('interrail-shared-active', () => {
  sharedTripActive = true;
  stopWatching?.();
  stopWatching = null;
  clearTimeout(saveTimer);
});
