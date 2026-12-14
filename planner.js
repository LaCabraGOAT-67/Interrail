// Each entry has its own document so adding one never replaces another.
export function openPlan({trip, user, firestore: F, db}, refresh) {
  const key = 'interrail-plan:' + user.uid + ':' + trip.id;
  const collection = F.collection(db, 'interrailTrips', trip.id, 'planner');
  let local = {};
  try { local = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const state = {mode:'loading', items:{}, local, save, importLocal};
  let closed = false;
  function show(items,mode) {
    if (closed) return;
    state.items = items;
    state.mode = mode;
    refresh();
  }
  const stop = F.onSnapshot(collection, {includeMetadataChanges:true}, snap => {
    const items = Object.create(null);
    for (const doc of snap.docs) {
      try {
        const value = JSON.parse(doc.data().json);
        if (value && typeof value === 'object') items[doc.id] = value;
      } catch {}
    }
    const mode = snap.metadata.fromCache ? 'offline' : snap.metadata.hasPendingWrites ? 'saving' : 'shared';
    show(items,mode);
  }, error => show(local, error.code === 'permission-denied' ? 'local' : 'error'));
  state.close = () => { closed = true; stop(); };

  async function save(id, value) {
    if (closed || trip.members[user.uid].role === 'viewer') throw Error('Solo lectura');
    if (state.mode === 'local') {
      const updated = {...local, [id]:value};
      if (!value) delete updated[id];
      localStorage.setItem(key,JSON.stringify(updated));
      local = state.local = updated;
      show(local,'local');
      return;
    }
    if (!['shared','saving'].includes(state.mode)) throw Error('Espera a recuperar la conexión.');
    const ref = F.doc(collection,id);
    if (value) await F.setDoc(ref,{json:JSON.stringify(value)});
    else await F.deleteDoc(ref);
  }

  async function importLocal() {
    if (closed || state.mode !== 'shared' || trip.members[user.uid].role === 'viewer') return;
    const entries = Object.entries(local);
    await F.runTransaction(db,async tx => {
      const docs = await Promise.all(entries.map(([id])=>tx.get(F.doc(collection,id))));
      docs.forEach((doc,i)=>{
        if (!doc.exists()) tx.set(doc.ref,{json:JSON.stringify(entries[i][1])});
      });
    });
    localStorage.removeItem(key);
    state.local = {};
    if (!closed) refresh();
  }
  return state;
}
