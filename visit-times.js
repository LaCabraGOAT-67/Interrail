// One-time import. Keep the trip identifier and private itinerary out of the public bundle.
const target='e9ff41e98fdb58ea829460a78708e1dea23d89f8ad822d007931e404dcae072e';
const minutes={
  "4b465d849f882928b174afedd509ca59518c95148afe1236740bd0a3821e4261": 480,
  "2c65793b0d6e0460dd9eca9866cfaaa18db00fa78380090ef8e659817c7f5201": 40,
  "c2fe4dea2248459d95347b782451d322878767d2c283b1ee00e081abe5e574dd": 30,
  "7958ab3e17a7f380ec8ca9bd40088fb255c0313ccf7fbb56058681796d63a5cf": 180,
  "d99725b877e4ff561f5745284b67a9f7fc2a11c024209db3c63662ab67f8dd98": 60,
  "da3bfbbb78d04ca029290defcafdffdbad961a64cef484ab9b8a0318afff94c3": 90,
  "d5a1275fc8b5d880c76ef5e145d8a2d87b755ac789868764657391084d4369b3": 90,
  "da01d62daf700a28bf3f6694ff31721ea17c6d8c3058de07ab35cb5da497e429": 270,
  "514e4c9b59d1a707f86887c9aefeb42de52d6b6cf8cd93d11ab86f02c4fff468": 90,
  "0cdc46df0f5bec65aac44f277571fde9408650d2ec4f65386f764209a31ffbdf": 30,
  "376e9eb5963185538e5df58a69f6ee520887b27f3f8b653b6f9ebb1d56db5ace": 30
};
const normalize=text=>String(text??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
async function digest(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
}
export const marker='visitTimesV1';
export async function fillVisitTimes({trip, user, firestore:F, db},collection,items,closed){
  if (user.uid!==trip.ownerUid || items[marker] || await digest(trip.id)!==target) return;
  const candidates=new Map();
  for(const [id,value] of Object.entries(items)){
    if(!id.startsWith('item-') || value.kind!=='turismo') continue;
    const key=await digest([trip.id,normalize(value.city),normalize(value.title)].join('|'));
    if(!minutes[key])continue;
    // Ignore duplicate titles rather than guessing which record was requested.
    candidates.set(key,candidates.has(key)?null:{id,value,duration:minutes[key]});
  }
  const rows=[...candidates.values()].filter(Boolean);
  if(!rows.length || closed())return;
  const flag=F.doc(collection,marker);
  return F.runTransaction(db,async tx=>{
    if((await tx.get(flag)).exists())return;
    const docs=await Promise.all(rows.map(row=>tx.get(F.doc(collection,row.id))));
    if(closed())return;
    let count=0;
    docs.forEach((doc,i)=>{
      if(!doc.exists())return;
      const latest=JSON.parse(doc.data().json);
      const {value,duration}=rows[i];
      if(latest.kind!=='turismo'||latest.city!==value.city||latest.title!==value.title||Number(latest.duration)>0)return;
      tx.update(doc.ref,{json:JSON.stringify({...latest,duration})});
      count++;
    });
    tx.set(flag,{json:JSON.stringify({count})});
    return count;
  });
}
