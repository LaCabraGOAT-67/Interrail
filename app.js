import {routes, cities, schedule, leg, transport} from './routes.js';
import {openPlan} from './planner.js';

const $ = selector => document.querySelector(selector);
const icon = name => '<svg class="icon" aria-hidden="true"><use href="assets/icons.svg#'+name+'"/></svg>';
const esc = value => String(value ?? '').replace(/[&<>"']/g,c => '&#'+c.charCodeAt(0)+';');
const currency = new Intl.NumberFormat('es-ES',{style:'currency',currency:'EUR',minimumFractionDigits:0});
const money = v => currency.format(v);
const range = pair => pair[0].toLocaleString('es-ES')+'–'+money(pair[1]);
const date = d => d?.toLocaleDateString('es-ES',{day:'numeric', month:'short',timeZone:'UTC'}) || '';
const sections = {
  inicio:['Resumen','layout-dashboard'], ruta:['Transporte y ruta','train-front'],
  tesoreria:['Tesorería','wallet'], turismo:['Turismo','compass'],
  comida:['Comida','utensils'], alojamiento:['Alojamiento','bed-double'], equipo:['Equipo','users-round']
};
const tips = {
  ruta:'Comprueba en Rail Planner los horarios y suplementos. Para trayectos de menos de 20–25 €, comparad el billete suelto con gastar un día del pase.',
  turismo:'Llevad el Carné Joven Europeo y el de estudiante. Consultad en cada visita las tarifas reducidas y la reserva de hora.',
  alojamiento:'Buscad opciones con cocina y cancelación gratuita. Comparad el precio de la web del alojamiento con Booking y Hostelworld.',
  comida:'Desayunar y cenar en el hostel puede ahorraros unos 15–25 € diarios por persona según vuestro plan. Apuntad mercados, compras o restaurantes.',
  tesoreria:'En países con otra divisa, elegid pagar en moneda local y registrad aquí el importe final en euros.'
};
const photos = [
  ['tren','Viaducto de Landwasser, Suiza','Champer','GlacierLandwasser.jpg','by-sa/3.0'],
  ['praga','Praga, Chequia','Moyan Brenn','Prague_(6365119737).jpg','by/2.0'],
  ['nyhavn','Nyhavn, Dinamarca','Jakub Hałun','Nyhavn,_Copenhagen,_20220616_1930_6610.jpg','by-sa/4.0']
];
const source = p => '<a target="_blank" rel="noopener" href="https://commons.wikimedia.org/wiki/File:'+p[3]+'">'+p[2]+'</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/'+p[4]+'/">CC '+p[4].replace('/',' ').toUpperCase()+'</a>';
let slide = 0;
function cover(delta) {
  slide = (slide+delta+photos.length)%photos.length;
  const p = photos[slide];
  $('#cover').src = './assets/'+p[0]+'.webp';
  $('#place').innerHTML = icon('map-pin')+p[1];
  $('#author').innerHTML = source(p);
}
cover(0);
$('#prev').onclick = ()=> cover(-1);
$('#next').onclick = ()=> cover(1);
$('nav').innerHTML = Object.entries(sections).map(([id,[label,img]])=>`<a href="#${id}">${icon(img)}${label}</a>`).join('');

const edit = $('#edit');
const view = $('#view');
const prep = $('#preparations');
let plan, trip, uid, section, settings, route, stops, editable, entries, count, timer;
function notify(text) {
  $('#toast').textContent = text;
  $('#toast').classList.add('show');
  clearTimeout(timer);
  timer = setTimeout(()=>$('#toast').classList.remove('show'),3500);
}
function clear() {
  plan?.close();
  plan = trip = null;
  edit.close();
  $('#editor').replaceChildren();
  view.textContent = 'Cargando el viaje…';
  prep.hidden = true;
  $('#planStatus').textContent = '';
}
window.addEventListener('planner-clear',clear);
window.addEventListener('interrail-project',({detail})=>{
  const oldRole = trip?.members[uid]?.role;
  const role = detail.trip.members[detail.user.uid].role;
  if (trip?.id !== detail.trip.id || oldRole !== role || uid !== detail.user.uid) {
    clear();
    plan = openPlan(detail,render);
  }
  trip = detail.trip;
  uid = detail.user.uid;
  render();
});
window.addEventListener('hashchange',()=> { render(); window.scrollTo(0,0); });
function action(id,label,img,style='soft',value='') {
  return `<button data-action="${id}" data-value="${esc(value)}" class="${style}">${img?icon(img):''}${label}</button>`;
}
const heading = (title,controls='')=>`<div class="heading"><h2>${title}</h2>${controls}</div>`;
const panel = (title,body,controls='')=>`<section class="panel">${heading(title,controls)}${body}</section>`;
function options(items,selected) {
  return Object.entries(items).map(([v,label])=>`<option value="${esc(v)}" ${String(selected)===v?'selected':''}>${esc(label)}</option>`).join('');
}
function calculate() {
  const values = plan.items;
  settings = values.settings || {};
  route = [1,2].includes(values.route?.index) ? values.route.index : 0;
  count = Number(settings.people) || trip.memberIds.length;
  stops = schedule(route, settings.via === 'Bruselas' ? 'Bruselas':'Ámsterdam',settings.start,settings.nights||{});
  entries = Object.entries(values).filter(([id])=>id.startsWith('item-')).map(([id,value])=>({...value,id}))
    .sort((a,b)=>String(a.day||'9999').localeCompare(String(b.day||'9999')));
}
function budget(i=route) {
  return transport(i,settings.age==='adult',settings.discount!==false);
}
function render() {
  if (!trip) return;
  const hash = location.hash.slice(1).replace(/-panel$/,'');
  section = Object.hasOwn(sections,hash) ? hash : 'inicio';
  $('nav').querySelectorAll('a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section));
  const role = trip.members[uid].role;
  editable = role !== 'viewer' && ['local','shared','saving'].includes(plan.mode);
  calculate();
  $('#planStatus').textContent = {local:'Plan local',shared:'Plan sincronizado',saving:'Guardando…',offline:'Sin conexión',loading:'Conectando…',error:'Error de conexión'}[plan.mode];
  let notice = '';
  if (plan.mode === 'local') notice = '<aside>Plan guardado solo en este dispositivo. Para compartir las novedades, quien administra Firebase debe activar la sincronización. '+action('info','Ver cómo')+'</aside>';
  if (plan.mode === 'shared' && editable && Object.keys(plan.local).length) notice = '<aside>Hay datos guardados en este dispositivo. '+action('merge','Revisar antes de compartir')+'</aside>';
  if (['error','offline'].includes(plan.mode)) notice = '<aside>No se pudo sincronizar el plan. Comprueba tu conexión y recarga.</aside>';
  const content = section==='inicio' ? home() : section==='ruta' ? itinerary() : section==='tesoreria' ? treasury() : section==='equipo' ? team() : places();
  view.innerHTML = notice+content;
  prep.hidden = section!=='inicio' && section!=='equipo';
  if (!prep.hidden) $('#tasks').append(prep);
}

function mapPanel() {
  const north = route === 0 ? 57.8 : 62;
  const height = (north-34)*15;
  const width = height*1.53;
  const left = 321-width/2;
  const points = stops.map(({city})=>[(cities[city][0]+22)*10,(68-cities[city][1])*15]);
  const markers = stops.map(({city},i)=>{
    const [x,y]=points[i];
    const side = ['Hamburgo','Berlín','París','Tallin','Ámsterdam','Bruselas','Barcelona','Praga'].includes(city);
    return `<g data-action="stop" data-value="${i}" tabindex="0" role="button" aria-label="Ver ${city}" transform="translate(${x} ${y})">
      <circle r="6" fill="${i===0||i===10?'#ffbf28':'white'}" stroke="#262052" stroke-width="2.6"/>
      <text x="${side?-11:11}" y="4" text-anchor="${side?'end':'start'}">${city}</text></g>`;
  }).join('');
  return `<div class="map"><svg viewBox="${left} ${(68-north)*15} ${width} ${height}" aria-label="Mapa esquemático de la ruta">
    <image width="760" height="600" href="assets/europa.svg"/>
    <polyline points="${points.join(' ')}" fill="none" stroke="#4c46bd" stroke-width="3" stroke-linejoin="round"/>
    ${markers}</svg></div>`;
}
function home() {
  const r = routes[route];
  const countries = new Set(stops.map(s=>cities[s.city][2])).size;
  const span = stops[10].day+1;
  const when = settings.start ? date(stops[0].date)+' – '+date(stops[10].date) : 'Verano 2027';
  return `<div class="hero ${r.photo}"><div class="hero-top">${icon('calendar-days')}${when}</div>
    <h1>${esc(trip.name)}</h1>
    <div class="meta"><span>${icon('map-pin')}${countries} países</span><span>${icon('train-front')}10 días de pase</span><span>${icon('moon')}${span-1} noches</span><span>${icon('users-round')}${count} ${count===1?'viajero':'viajeros'}</span></div>
    ${action('settings',editable?'Configurar viaje':'Ver detalles','settings-2','glass')}</div>
    <div class="columns"><div>${panel('Nuestra ruta',`<div class="route-title"><strong>${r.name}</strong><span>${stops[0].city} → Cádiz</span></div>`+mapPanel(),'<a href="#ruta">Ver itinerario '+icon('arrow-right')+'</a>')}
    </div><div class="stack">${panel('Transporte por persona',budgetSummary(),'<a href="#tesoreria">Desglose '+icon('arrow-right')+'</a>')}<div id="tasks"></div></div></div>
    ${commissions()}`;
}
function budgetSummary() {
  const b = budget();
  const labels = ['Pase','Vuelo','Reservas'];
  return `<strong class="price">${range(b.total)}</strong>
    <p>${settings.age==='adult'?'28–30':'18–27'} años · ${settings.discount===false?'Sin descuento':'50 % Verano Joven por confirmar'}</p>
    <div class="bar">${[b.pass,b.flight,b.seats].map(pair=>'<i style="flex:'+pair[1]+'"></i>').join('')}</div>
    <div class="legend">${labels.map((v,i)=>'<span>'+v+'</span>').join('')}</div>`;
}
const departments = Object.keys(tips);
function commissions() {
  return `<section class="commissions">${heading('Comisiones','<a href="#equipo">Organizar equipo '+icon('arrow-right')+'</a>')}
    <div class="tiles">${departments.map(key=>`<a href="#${key}">${icon(sections[key][1])}<b>${sections[key][0]}</b><span>${esc(plan.items['team-'+key]?.person || 'Sin asignar')}</span></a>`).join('')}</div></section>`;
}
const title = (buttons='')=>`<div class="title"><h1>${sections[section][0]}</h1>${buttons}</div>`;
const settingsButton = ()=>action('settings',editable?'Configurar viaje':'Ver detalles','settings-2');
const nightsLabel = n => n+' '+(n===1?'noche':'noches');
function itinerary() {
  return title(settingsButton())+`<div class="choices">${routes.map((r,i)=>
    action('route',`<small>Opción ${['1','2A','2B'][i]} · Ida a ${r.start.split(' ')[0]}</small><b>${r.name}</b>${range(budget(i).total)} / persona`,null,i===route?'chosen':'',i)).join('')}</div>
    <div class="columns route-grid"><div>${panel(routes[route].name,`
    <p>${icon('plane-takeoff')} Vuelo desde España a ${stops[0].city} · ${range(budget().flight)}</p>
    ${stops[9].day-stops[0].stay>=59?'<aside>Revisad la validez del pase. Entre el primer y el último tren hay al menos 59 días.</aside>':''}
    <p>Fechas de llegada estimadas. Los tiempos y reservas del plan están pendientes de comprobar.</p>
    ${stops.map(({city,date:d,stay},i)=>`<button class="stop" data-action="stop" data-value="${i}"><strong>${i===10?icon('check'):i+1}</strong>
      <span><b>${city}${i<10?' → '+stops[i+1].city:''}</b><small>${date(d)||cities[city][2]}${stay?' · '+nightsLabel(stay):''}</small></span>
      <small>${i===10?'Llegada':leg(city,route)[0]}</small>${icon('chevron-right')}</button>`).join('')}`)}
    </div><div class="stack">${panel('Mapa del recorrido',mapPanel())}
    ${panel('Global Pass Flexible','<b>10 días de tren en 2 meses</b><p>'+tips.ruta+'</p><p>El itinerario propone dos jornadas finales en España. Confirmad la cobertura del pase antes de reservar.</p><a target="_blank" rel="noopener" href="https://www.interrail.eu/es/plan-your-trip/rail-planner-app">Rail Planner ↗</a>')}
    </div></div>`+records('ruta');
}
function treasury() {
  const b = budget();
  const nights = stops.reduce((sum,s)=>sum+s.stay,0);
  const daily = (stops[10].day+1)*(+settings.food||0);
  const beds = nights*(+settings.bed||0);
  const total = b.total.map(n=>n+daily+beds);
  const lines = [['Pase de 10 días',range(b.pass)],['Vuelo de ida',range(b.flight)],['Reservas de tren',range(b.seats)],['Alojamiento · '+nights+' noches',settings.bed?money(beds):'Por definir'],['Comida · '+(stops[10].day+1)+' días',settings.food?money(daily):'Por definir']];
  const paid = entries.filter(e=>e.kind==='tesoreria');
  const sum = paid.reduce((n,e)=>n+Number(e.amount),0);
  const payers = new Map();
  for (const e of paid) payers.set(e.person,(payers.get(e.person)||0)+Number(e.amount));
  return title(settingsButton())+`<div class="columns">
    ${panel('Estimación por persona',budgetSummary()+lines.map(([k,v])=>line(k,v)).join('')+
      line('Subtotal por persona',range(total))+line('Grupo de '+count,range(total.map(n=>n*count)))+
      '<p>Suma de partidas estimadas para la misma franja de edad. El descuento de 2027 está por confirmar. Sin él se duplica el importe previsto del pase. Faltan visitas y otros extras.</p>')}
    ${panel('Gastos pagados','<strong class="price">'+money(sum)+'</strong><p>'+money(sum/count)+' por persona si se reparte entre '+count+'.</p>'+
      [...payers].map(([who,n])=>line(esc(who),money(n))).join('')+'<p>'+tips.tesoreria+'</p><p>Solo cuentan los gastos registrados aquí. Los precios de las demás secciones son previsiones.</p>')}
    </div>`+records('tesoreria');
}
function line(label,value) {return `<div class="line"><span>${label}</span><b>${value}</b></div>`;}
function places() {
  const ideas = {
    alojamiento:['Buscar hostels con cocina','Comparar la tarifa directa y el desayuno','Anotar la fecha límite de cancelación'],
    turismo:['Revisar el Carné Joven y el de estudiante','Consultar días de entrada gratuita','Guardar horarios y entradas'],
    comida:['Localizar supermercados cerca del hostel','Planear desayunos y cenas en grupo','Apuntar platos típicos']
  };
  return title()+`<div class="columns"><div>${records(section)}</div><div class="stack">${panel('Para tener en cuenta','<p>'+tips[section]+'</p>'+ideas[section].map(i=>'<p>'+icon('check')+i+'</p>').join(''))}
    ${panel('Paradas de la ruta',stops.slice(0,-1).map(s=>line(s.city,date(s.date)||nightsLabel(s.stay))).join(''))}</div></div>`;
}
function records(kind) {
  const items = entries.filter(e=>e.kind===kind);
  const label = {tesoreria:'Gastos',alojamiento:'Alojamientos',turismo:'Visitas',comida:'Sitios y compras',ruta:'Billetes y reservas'}[kind];
  const html = items.map(e=>`<article><div><b>${esc(e.title)}</b><small>${[e.city,e.person,e.day&&date(new Date(e.day+'T12:00Z')),e.state].filter(Boolean).map(esc).join(' · ')}</small>
    <p>${esc(e.note)}</p>${/^https?:\/\//i.test(e.link)?'<a href="'+esc(e.link)+'" rel="noopener noreferrer" target="_blank">Abrir enlace ↗</a>':''}</div>
    <strong>${e.amount?money(+e.amount):''}</strong>${editable?action('record','Editar','pencil','soft',e.id):''}</article>`).join('');
  return panel(label,html||'<div class="empty">'+icon(sections[kind][1])+'<p>Aún no hay registros en esta sección.</p></div>',editable?action('record','Añadir','plus','primary-action'):'');
}
function team() {
  return title(action('members','Ver miembros','users-round'))+`<div class="columns">${panel('Responsables',departments.map(k=>`<article><div><b>${sections[k][0]}</b><small>${esc(plan.items['team-'+k]?.person||'Sin asignar')}</small><p>${esc(plan.items['team-'+k]?.note)}</p></div>${editable?action('team','Asignar',null,'soft',k):''}</article>`).join(''))}
    <div class="stack"><div id="tasks"></div>${panel('Antes de salir','<p>Comprobad la convocatoria de Verano Joven en Renfe, la documentación y las tarjetas sin comisiones.</p><p>El grupo propone viajar con mochila de 40–50 L y pasar dos o tres noches en cada parada.</p>')}</div></div>`;
}
function popup(label,html) {
  $('#editor').innerHTML = '<h2>'+esc(label)+'</h2>'+html;
  if (!edit.open) edit.showModal();
  edit.scrollTop=0;
}
function field(key,label,value='',type='text',attrs='') {
  return `<label>${label}<input type="${type}" name="${key}" value="${esc(value)}" maxlength="400" ${attrs}></label>`;
}
function pick(key,label,items,value) {
  return `<label>${label}<select name="${key}">${options(items,value)}</select></label>`;
}
function form(title,html,save,remove) {
  popup(title,`<form><fieldset ${editable?'':'disabled'}>${html}</fieldset>${editable?'<button class="primary-action">Guardar cambios</button>':''}</form>`+(remove&&editable?'<button class="danger" id="remove">Eliminar</button>':''));
  const box = $('#editor form');
  const current = plan;
  async function submit(fn) {
    if (!editable || current !== plan) return;
    $('#editor').inert = true;
    try {
      await fn();
      if (current === plan) edit.close();
    } catch {
      if (current === plan && !box.querySelector('[role=alert]')) box.insertAdjacentHTML('beforeend','<p role="alert">No se pudo guardar. Comprueba los permisos y la conexión.</p>');
    }
    finally { $('#editor').inert = false; }
  }
  box.onsubmit = event=>{
    event.preventDefault();
    submit(()=>save(Object.fromEntries(new FormData(box))));
  };
  if ($('#remove')) $('#remove').onclick = ()=>{ if (confirm('¿Eliminar este registro del viaje?')) submit(remove); };
}
const amountAttrs = 'step="0.01" min="0" max="1000000"';
function configure() {
  const s = settings;
  form('Configurar viaje',`<div class="fields">
    ${field('start','Llegada a la primera ciudad',s.start,'date')}
    ${field('people','Viajeros',count,'number','min="1" max="50" required')}
    ${pick('age','Tarifa por persona',{young:'18–27 años',adult:'28–30 años'},s.age)}
    ${pick('discount','Verano Joven 2027',{yes:'Simular el 50 %',no:'Sin descuento'},s.discount===false?'no':'yes')}
    ${field('bed','€/noche por persona',s.bed,'number',amountAttrs)}
    ${field('food','€/día en comida',s.food,'number',amountAttrs)}</div>
    ${pick('via','Parada en las rutas bálticas',{Ámsterdam:'Ámsterdam',Bruselas:'Bruselas'},s.via)}
    <p>La convocatoria de 2027 está pendiente. Las noches se ajustan en cada parada de la ruta.</p>`,
    values=>plan.save('settings',{...values,discount:values.discount==='yes',nights:s.nights||{}}));
}
function stopInfo(index) {
  const s = stops[index];
  if (!s) return;
  const [time,note] = leg(s.city,route);
  if (index===10) return popup('Cádiz','<p>Fin del viaje '+date(s.date)+'</p>');
  form(s.city+' → '+stops[index+1].city,`<p>Día de pase ${index+1} de 10 · ${time}</p><p>${note}</p>
    ${field('stay','Noches de alojamiento en '+s.city,s.stay,'number','min="0" max="30" required')}
    <p>${time==='Nocturno'?'Se añade una noche en el tren.':''} Las fechas son orientativas.</p>`,
    values=>plan.save('settings',{...settings,nights:{...settings.nights,[s.city]:Number(values.stay)}}));
}
function record(id) {
  const item = plan.items[id] || {};
  const paid = section==='tesoreria';
  const key = id || 'item-'+crypto.randomUUID();
  const kind = section;
  form((id?'Editar · ':'Añadir · ')+sections[kind][0],
    field('title','Concepto',item.title,'text','required')+
    '<div class="fields">'+field('city','Ciudad',item.city,'text','list="cities"')+
    field('day','Fecha',item.day,'date')+
    field('amount',paid?'Total pagado (€)':'Precio estimado (€)',item.amount,'number',paid?'min="0.01" step="0.01" required max="1000000"':amountAttrs)+
    (paid?field('person','Quién pagó',item.person,'text','required'):pick('state','Estado',{'Idea':'Idea','Pendiente':'Pendiente','Confirmado':'Confirmado'},item.state))+'</div>'+
    field('link','Enlace',item.link,'url','pattern="https?://.+" placeholder="https://"')+
    field('note','Notas',item.note)+
    '<datalist id="cities">'+options(Object.fromEntries(stops.map(s=>[s.city,s.city])))+'</datalist>',
    values=>plan.save(key,{kind,...values}),id?()=>plan.save(key,null):null);
}
function assign(key) {
  const item = plan.items['team-'+key]||{};
  form(sections[key][0],field('person','Responsables',item.person,'text','list="names"')+
    field('note','Próxima tarea',item.note)+'<datalist id="names">'+Object.values(trip.members).map(m=>'<option value="'+esc(m.name)+'"></option>').join('')+'</datalist>',
    values=>plan.save('team-'+key,values));
}
const actions = {
  close:()=>edit.close(), settings:configure, stop:v=>stopInfo(+v), team:assign, record,
  members:()=>$('#shareButton').click(),
  route:async v=>{
    if (!editable) {notify('Solo los editores y el propietario pueden elegir la ruta.');return;}
    await plan.save('route',{index:+v});
  },
  info:()=>popup('Sincronizar el plan','<p>Quien administra Firebase debe añadir <a href="https://raw.githubusercontent.com/LaCabraGOAT-67/Interrail/main/planner.rules" target="_blank">estas reglas</a> antes de las dos últimas llaves de Firestore y pulsar Publicar. Luego recarga la web.</p><p>Hasta entonces, la ruta, los importes y las fichas nuevas se guardan en este navegador. La lista de preparativos y los accesos ya se comparten.</p>'),
  merge:()=>popup('Compartir el plan local','<p>Se añadirán al viaje los registros que falten. En caso de coincidencia se conserva la versión del grupo. Al terminar se quita la copia local.</p>'+action('import','Compartir con el grupo',null,'primary-action')),
  import:async ()=>{await plan.importLocal();edit.close();},
  credits:()=>popup('Fuentes y fotografías','<p>Recorridos y estimaciones de los documentos de planificación del grupo. Cartografía de Natural Earth. El mapa une las paradas de forma esquemática.</p>'+photos.map(p=>'<p>'+p[1]+' · '+source(p)+' · Recorte y compresión web</p>').join('')+'<a href="assets/lucide.txt">Lucide</a> · <a href="assets/OFL.txt">DM Sans</a>')
};
document.addEventListener('click',async event=>{
  const target = event.target.closest('[data-action]');
  if (!target) return;
  try { await actions[target.dataset.action](target.dataset.value || ''); }
  catch { notify('No se pudo completar la acción. Comprueba la conexión.'); }
});
document.addEventListener('keydown',event=>{
  if (event.target.matches('g[data-action]') && ['Enter',' '].includes(event.key)) {
    event.preventDefault();
    stopInfo(+event.target.dataset.value);
  }
});
