// Only include fields explicitly selected for this question. Never export raw Firestore objects.
export function tripContext({stops, count, settings, entries, budget, route, items, checklist, departments, sections}) {
  const sums = entries.filter(e=>e.kind==='tesoreria').reduce((n,e)=>n+Number(e.amount||0),0);
  const day = date=>date?.toISOString().slice(0,10);
  return {
    'Ruta y fechas': {
      ruta:route, temporada:settings.start?undefined:'Verano 2027 (provisional)',
      pasePrevisto:'Global Pass flexible de 10 días en 2 meses',
      destinos:stops.map((s,i)=>({ciudad:s.city,llegada:day(s.date),noches:s.stay,
        siguienteTrayectoEstimado:i<stops.length-1?s.time:undefined}))
    },
    'Presupuesto y gastos': {
      viajeros:count, moneda:'EUR', transportePorPersonaRutaOriginal:budget,
      tarifa:settings.age==='adult'?'28–30':'18–27', descuentoSimulado:settings.discount===false?'Sin descuento':'50 % pendiente de confirmar',
      alojamientoPorNoche:settings.bed||undefined, comidaPorDia:settings.food||undefined,
      totalPagadoGrupo:Math.round(sums*100)/100
    },
    'Visitas, comida y reservas': entries.filter(e=>['turismo','alojamiento','comida','ruta'].includes(e.kind))
      .map(e=>({sección:sections[e.kind][0],concepto:e.title,ciudad:e.city,fecha:e.day,estado:e.state,precioEUR:e.amount})),
    'Equipo y preparativos': {
      responsables: Object.fromEntries(departments.map(k=>[sections[k][0],items['team-'+k]?.person||'Sin asignar'])),
      preparativos:checklist
    }
  };
}

// Configure only after budget approval. This URL is public. Credentials stay in the Worker.
const endpoint = '';
let session;
export function forgetAssistant() {
  session?.controller?.abort();
  session=null;
}

export function mountAssistant(root, user, trip, data) {
  const state=session??={messages:[],draft:'',selected:new Set(['Ruta y fechas']),web:false};
  const get=selector=>root.querySelector(selector);
  root.innerHTML=`<div class="title"><h1>Asistente de viaje</h1></div>
    <div class="columns ai"><section class="panel">
    <div class="heading"><h2>Chat con GPT</h2><button class="soft" id="restart">Nueva conversación</button></div>
    ${endpoint?'':'<aside>Chat pendiente de activación. Puedes preparar una consulta y revisar los datos. No se enviará nada.</aside>'}
    <div id="thread" role="log" aria-label="Conversación"></div>
    <div id="ideas"><p>¿Qué quieres organizar?</p></div>
    <form id="ask"><textarea aria-label="Pregunta" maxlength="1200" required placeholder="Pregunta sobre el viaje o sobre Interrail…" rows="4"></textarea>
    <div class="ai-tools"><label><input id="web" type="checkbox"> Buscar en internet</label>
    <button class="primary-action">Enviar pregunta</button></div></form>
    <p id="feedback" role="status"></p></section>
    <section class="panel"><h2>Datos del viaje</h2>
    <p>Selecciona lo que podrá consultar el asistente. Desmarca todo para hacer una pregunta general.</p>
    <div id="scope"></div><details><summary>Revisar datos seleccionados</summary><pre></pre></details>
    <p>Al enviar, OpenAI recibe la pregunta, el resumen seleccionado y parte de la conversación. Si cambias la selección, se reinicia la conversación. Evita incluir datos privados.</p>
    <p>El chat se mantiene en esta pestaña hasta recargar, cambiar de viaje o cerrar sesión.</p></section></div>`;
  const input=get('textarea'), thread=get('#thread'), send=get('#ask button'), feedback=get('#feedback');
  const context=()=>JSON.stringify(Object.fromEntries(Object.entries(data).filter(([key])=>state.selected.has(key))));
  function draw(){
    thread.replaceChildren();
    for(const msg of state.messages){
      const bubble=document.createElement('div');
      bubble.className=msg.ask?'question':'response';
      bubble.textContent=msg.text;
      if(!msg.ask){
        const info=document.createElement('small');
        info.textContent=msg.searched?'Búsqueda web realizada':'Sin búsqueda web';
        bubble.append(info);
        for(const source of msg.sources||[]){
          if(!/^https:\/\//.test(source.url)) continue;
          const link=document.createElement('a');
          link.href=source.url;link.target='_blank';link.rel='noopener noreferrer';
          link.textContent=source.title||source.url;
          bubble.append(link);
        }
      }
      thread.append(bubble);
    }
    thread.scrollTop=thread.scrollHeight;
    get('#ideas').hidden=!!state.messages.length;
    get('pre').textContent=state.selected.size?JSON.stringify(JSON.parse(context()),null,2):'Sin datos del viaje';
    const long=context().length>10000;
    send.disabled=!endpoint||!!state.controller||long;
    feedback.textContent=long?'Selecciona menos datos para reducir el tamaño.':state.controller?'Consultando…':state.error||'';
    for(const el of root.querySelectorAll('input,textarea,#restart,#ideas button')) el.disabled=!!state.controller;
  }
  for(const key of Object.keys(data)){
    const label=document.createElement('label'), box=document.createElement('input');
    box.type='checkbox';box.checked=state.selected.has(key);
    box.onchange=()=>{
      if(box.checked) state.selected.add(key); else state.selected.delete(key);
      state.messages=[];state.error='';draw();
    };
    label.append(box,key);get('#scope').append(label);
  }
  for(const idea of ['¿Qué trenes de la ruta necesitan reserva?','¿Cómo reparto los gastos en la web?','¿Qué requisitos tiene Verano Joven 2027?']){
    const b=document.createElement('button');b.textContent=idea;b.className='soft';
    b.onclick=()=>{state.draft=input.value=idea;input.focus();};
    get('#ideas').append(b);
  }
  input.value=state.draft;
  input.oninput=()=>state.draft=input.value;
  get('#web').checked=state.web;
  get('#web').onchange=e=>state.web=e.target.checked;
  get('#restart').onclick=()=>{state.messages=[];state.error='';state.draft=input.value='';draw();};
  state.refresh=()=>{input.value=state.draft;draw();};
  get('#ask').onsubmit=async e=>{
    e.preventDefault();
    const question=input.value.trim();
    if(!question || !endpoint || send.disabled || state!==session) return;
    const history=state.messages.slice(-4).map(m=>(m.ask?'Usuario':'Asistente')+' — '+m.text).join('\n').slice(-5000);
    const body=JSON.stringify({question,history,context:context(),trip:trip.id,web:state.web});
    state.controller=new AbortController();
    const signal=state.controller.signal;
    state.error='';draw();
    try {
      const token=await user.getIdToken();
      const response=await fetch(endpoint,{method:'POST',signal,referrerPolicy:'no-referrer',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body});
      if(!response.ok){
        state.error=({401:'Vuelve a iniciar sesión.',403:'Este viaje o cuenta no tiene acceso al chat.',429:'El grupo ha agotado las 10 consultas de hoy.',413:'Reduce los datos seleccionados.'})[response.status]||'El asistente no está disponible. Inténtalo más tarde.';
        return;
      }
      const result=await response.json();
      state.messages.push({ask:true,text:question},{text:result.answer,sources:result.sources,searched:result.searched});
      state.draft='';
    } catch { state.error='No se pudo conectar con el asistente.'; }
    finally { state.controller=null;if(session===state) state.refresh(); }
  };
  draw();
}
