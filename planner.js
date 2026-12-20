// Each entry has its own document so adding one never replaces another.
export function openPlan({trip, user, firestore: F, db}, refresh) {
  const key = 'interrail-plan:' + user.uid + ':' + trip.id;
  const collection = F.collection(db, 'interrailTrips', trip.id, 'planner');
  let local = {};
  try { local = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const state = {mode:'loading', items:{}, local, save, importLocal};
  let closed = false, checkedTimes = false;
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
    if (!closed && !checkedTimes && mode==='shared' && user.uid===trip.ownerUid && !items.visitTimesV1) {
      checkedTimes=true;
      import('./visit-times.js').then(({fillVisitTimes})=>
        fillVisitTimes({trip,user,firestore:F,db},collection,items,()=>closed)
      ).then(count=>{
        if(closed || count===undefined)return;
        state.timeNotice='Duraciones estimadas guardadas en '+count+' visitas. Puedes ajustarlas en Editar.';
        refresh();
      }).catch(()=>{
        if(closed)return;
        state.timeNotice='No se pudieron guardar las duraciones. Recarga para reintentar.';
        refresh();
      });
    }
  }, error => show({}, error.code === 'permission-denied' ? 'denied' : 'error'));
  state.close = () => { closed = true; stop(); };

  async function save(id, value, expected) {
    if (closed || !['owner','editor'].includes(trip.members[user.uid]?.role)) throw Error('Solo lectura');
    if (!['shared','saving'].includes(state.mode)) throw Error('Espera a recuperar la conexión.');
    const ref = F.doc(collection,id);
    if (id === 'route') {
      return F.runTransaction(db, async tx=>{
        const current = await tx.get(ref);
        if (current.data()?.json !== expected) throw Error('route-changed');
        tx.set(ref,{json:JSON.stringify(value)});
      });
    }
    if (value) await F.setDoc(ref,{json:JSON.stringify(value)});
    else await F.deleteDoc(ref);
  }

  async function importLocal() {
    if (closed || state.mode !== 'shared' || !['owner','editor'].includes(trip.members[user.uid]?.role)) return;
    const entries = Object.entries(local);
    await F.runTransaction(db,async tx => {
      const docs = await Promise.all(entries.map(([id])=>tx.get(F.doc(collection,id))));
      docs.forEach((doc,i)=>{
        if (!doc.exists()) tx.set(doc.ref,{json:JSON.stringify(entries[i][1])});
      });
    });
    // Retain a backup in case shared settings already existed.
    localStorage.setItem(key+':backup',JSON.stringify(local));
    localStorage.removeItem(key);
    state.local = {};
    if (!closed) refresh();
  }
  return state;
}
