import worker from './worker.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE quota(day TEXT PRIMARY KEY, n INTEGER NOT NULL)');
const env={TRIP_ID:'demo',OPENAI_API_KEY:'fake',DB:{prepare:q=>({first:()=>db.prepare(q).get()})}};
const project='ra3-centro-de-estudio';
const payload=Buffer.from(JSON.stringify({aud:project,iss:'https://securetoken.google.com/'+project,sub:'ana',email_verified:true})).toString('base64url');
function ask(trip='demo',web=false) {
  const body=JSON.stringify({question:'¿Dónde?',context:'{}',history:'',web,trip});
  const headers={origin:'https://lacabragoat-67.github.io',authorization:'Bearer test.'+payload+'.test','content-length':String(Buffer.byteLength(body))};
  return worker.fetch(new Request('https://example.org/chat',{method:'POST',headers,body}),env);
}
let member=false, calls=0;
global.fetch=async (url,options)=>{
  if(url.startsWith('https://firestore.googleapis.com/')){
    if(!member) return new Response(null,{status:403});
    const ana={mapValue:{fields:{role:{stringValue:'viewer'}}}};
    return Response.json({fields:{members:{mapValue:{fields:{ana}}},memberIds:{arrayValue:{values:[{stringValue:'ana'}]}}}});
  }
  assert.equal(url,'https://api.openai.com/v1/responses');
  const body=JSON.parse(options.body);
  assert.equal(body.store,false);
  assert.equal(body.max_tool_calls,calls===0?1:undefined);
  calls++;
  return Response.json({output:[{type:'message',content:[{type:'output_text',text:'Hola'}]}]});
};
assert.equal((await ask()).status,403);
member=true;
assert.equal((await ask('other')).status,403);
for(let i=0;i<10;i++) assert.equal((await ask('demo',i===0)).status,200);
assert.equal((await ask()).status,429);
assert.equal(calls,10);
console.log('OK');
