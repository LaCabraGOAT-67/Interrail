import {original, cities, schedule, locate, transport} from './routes.js';
import {openPlan} from './planner.js?v=visits1';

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
  ['budapest','Budapest, Hungría','Jakub Hałun','20190503_Hungarian_Parliament_Building_1814_2263_DxO.jpg','by-sa/4.0'],
  ['praga','Praga, Chequia','Moyan Brenn','Prague_(6365119737).jpg','by/2.0'],
  ['nyhavn','Copenhague, Dinamarca','Jakub Hałun','Nyhavn,_Copenhagen,_20220616_1930_6610.jpg','by-sa/4.0']
];
const source = p => '<a target="_blank" rel="noopener" href="https://commons.wikimedia.org/wiki/File:'+p[3]+'">'+p[2]+'</a> · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/'+p[4]+'/">CC '+p[4].replace('/',' ').toUpperCase()+'</a>';
let slide, coverTimer, showingLogin=false;
function startCover() {
  let first, last;
  try {
    first=localStorage.getItem('interrail-first-photo');
    last=localStorage.getItem('interrail-last-photo');
  } catch {}
  const choices=photos.filter(([id],i)=>id!==first && id!==last && i!==slide);
  const pool=choices.length ? choices : photos.filter((_,i)=>i!==slide);
  slide=photos.indexOf(pool[Math.floor(Math.random()*pool.length)]);
  try { localStorage.setItem('interrail-first-photo',photos[slide][0]); } catch {}
  cover(0);
}
function scheduleCover() {
  clearTimeout(coverTimer);
  if (showingLogin && !document.hidden) coverTimer=setTimeout(()=>cover(1),5000);
}
function syncCover() {
  const locked=document.body.classList.contains('auth-locked');
  if (locked===showingLogin) return;
  showingLogin=locked;
  if (locked) startCover();
  else clearTimeout(coverTimer);
}
function cover(delta) {
  slide = (slide+delta+photos.length)%photos.length;
  const p = photos[slide];
  try { localStorage.setItem('interrail-last-photo',p[0]); } catch {}
  $('#cover').src = './assets/'+p[0]+'.webp';
  $('#place').innerHTML = icon('map-pin')+p[1];
  $('#author').innerHTML = source(p);
  scheduleCover();
}
new MutationObserver(syncCover).observe(document.body,{attributeFilter:['class']});
document.addEventListener('visibilitychange',scheduleCover);
syncCover();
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
  count = Number(settings.people) || trip.memberIds.length;
  stops = schedule(values.route?.destinations,settings.start,settings.nights);
  route = stops.length===original.length && stops.every((s,i)=>s.city===original[i]) ? 'Balcanes y Europa Central' : 'Ruta personalizada';
  entries = Object.entries(values).filter(([id])=>id.startsWith('item-')).map(([id,value])=>({...value,id}))
    .sort((a,b)=>String(a.day||'9999').localeCompare(String(b.day||'9999')));
}
function budget() {
  return transport(settings.age==='adult',settings.discount!==false);
}
function render() {
  if (!trip) return;
  const hash = location.hash.slice(1).replace(/-panel$/,'');
  section = Object.hasOwn(sections,hash) ? hash : 'inicio';
  $('nav').querySelectorAll('a').forEach(a=>a.classList.toggle('active',a.hash==='#'+section));
  const role = trip.members[uid].role;
  editable = ['owner','editor'].includes(role) && plan.mode==='shared';
  calculate();
  $('#planStatus').textContent = {denied:'Plan bloqueado',shared:'Plan sincronizado',saving:'Guardando…',offline:'Sin conexión',loading:'Conectando…',error:'Error de conexión'}[plan.mode];
  let notice = '';
  if (['denied','error','loading','offline'].includes(plan.mode)) {
    view.innerHTML = plan.mode==='denied' ? '<aside>Firestore ha denegado el acceso al plan. Revisa las reglas de sincronización. '+action('info','Ver cómo')+'</aside>' :
      '<aside>'+(plan.mode==='loading'?'Cargando el plan compartido…':'Sin conexión al plan. Comprueba la red y recarga.')+'</aside>';
    return;
  }
  if (plan.mode === 'shared' && editable && Object.keys(plan.local).length) notice = '<aside>Hay datos guardados en este dispositivo. '+action('merge','Revisar antes de compartir')+'</aside>';
  if (['error','offline'].includes(plan.mode)) notice = '<aside>No se pudo sincronizar el plan. Comprueba tu conexión y recarga.</aside>';
  if (role==='viewer') notice+='<aside>Solo lectura · Puedes consultar este viaje, pero no editarlo.</aside>';
  if (route==='Ruta personalizada' && ['tesoreria','inicio','ruta'].includes(section)) notice+='<aside>Los importes de transporte corresponden a la ruta original. Revisa precios y días de pase tras cambiar los destinos.</aside>';
  if(section==='turismo' && plan.timeNotice) notice+='<aside>'+esc(plan.timeNotice)+'</aside>';
  const content = section==='inicio' ? home() : section==='ruta' ? itinerary() : section==='tesoreria' ? treasury() : section==='equipo' ? team() : places();
  view.innerHTML = notice+content;
  prep.hidden = section!=='inicio' && section!=='equipo';
  if (!prep.hidden) $('#tasks').append(prep);
}

function mapPanel() {
  const north = stops.some(s=>locate(s.city)?.[1]>56) ? 62 : 57.8;
  const height = (north-34)*15;
  const width = height*1.53;
  const left = 321-width/2;
  const points = stops.map(({city})=>{
    const point=locate(city);
    return point ? [(point[0]+22)*10,(68-point[1])*15] : null;
  });
  const markers = stops.map(({city},i)=>{
    if (!points[i]) return '';
    const [x,y]=points[i];
    const side = ['Hamburgo','Berlín','París','Tallin','Ámsterdam','Bruselas','Barcelona','Praga'].includes(city);
    return `<g data-action="stop" data-value="${i}" tabindex="0" role="button" aria-label="Ver ${esc(city)}" transform="translate(${x} ${y})">
      <circle r="6" fill="${i===0||i===stops.length-1?'#ffbf28':'white'}" stroke="#262052" stroke-width="2.6"/>
      <text x="${side?-11:11}" y="4" text-anchor="${side?'end':'start'}">${esc(city)}</text></g>`;
  }).join('');
  return `<div class="map"><svg viewBox="${left} ${(68-north)*15} ${width} ${height}" aria-label="Mapa esquemático de la ruta">
    <image width="760" height="600" href="assets/europa.svg"/>
    <polyline points="${points.filter(Boolean).join(' ')}" fill="none" stroke="#4c46bd" stroke-width="3" stroke-linejoin="round"/>
    ${markers}</svg></div>${points.includes(null)?'<p>El mapa une solo las ciudades con coordenadas conocidas.</p>':''}`;
}
function home() {

  const countries = new Set(stops.map(s=>locate(s.city)?.[2]).filter(Boolean)).size;
  const span = stops.at(-1).day+1;
  const when = settings.start ? date(stops[0].date)+' – '+date(stops.at(-1).date) : 'Verano 2027';
  return `<div class="hero praga"><div class="hero-top">${icon('calendar-days')}${when}</div>
    <h1>${esc(trip.name)}</h1>
    <div class="meta"><span>${icon('map-pin')}${countries} países</span><span>${icon('train-front')}${stops.length-1} trayectos</span><span>${icon('moon')}${span-1} noches</span><span>${icon('users-round')}${count} ${count===1?'viajero':'viajeros'}</span></div>
    ${action('settings',editable?'Configurar viaje':'Ver detalles','settings-2','glass')}</div>
    <div class="columns"><div>${panel('Nuestra ruta',`<div class="route-title"><strong>${route}</strong><span>${esc(stops[0].city)} → ${esc(stops.at(-1).city)}</span></div>`+mapPanel(),'<a href="#ruta">Ver itinerario '+icon('arrow-right')+'</a>')}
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
  return title(settingsButton())+`<div class="columns route-grid"><div>${panel(route,`
    <p>${stops.length} destinos · ${stops.length-1} trayectos · ${nightsLabel(stops.at(-1).day)}</p>
    ${stops.length>11 || stops.at(-2).day+stops.at(-2).stay-stops[0].stay>=59?'<aside>Revisa si el viaje cabe en los 10 días de pase y los dos meses de validez.</aside>':''}
    <p>Vuelo de ida a ${esc(stops[0].city)}. Fechas y tiempos estimados. ${editable?'Pulsa una parada para modificarla, moverla o quitarla.':''}</p>
    ${stops.map(({city,date:d,stay,time},i)=>`<button class="stop" data-action="stop" data-value="${i}"><strong>${i+1}</strong>
      <span><b>${esc(city)}</b><small>${date(d)||esc(locate(city)?.[2]||'Fecha pendiente')}${stay?' · '+nightsLabel(stay):''}</small></span>
      <small>${i===stops.length-1?'Llegada':time}</small>${icon('chevron-right')}</button>`).join('')}`,
      editable && stops.length<60?action('addStop','Añadir destino','plus','primary-action'):'')}
    </div><div class="stack">${panel('Mapa del recorrido',mapPanel())}
    ${panel('Global Pass Flexible','<b>10 días de tren en 2 meses</b><p>'+tips.ruta+'</p><p>Confirmad la cobertura del pase antes de reservar.</p><a target="_blank" rel="noopener" href="https://www.interrail.eu/es/plan-your-trip/rail-planner-app">Rail Planner ↗</a>')}
    </div></div>`+records('ruta');
}
function treasury() {
  const b = budget();
  const nights = stops.reduce((sum,s)=>sum+s.stay,0);
  const daily = (stops.at(-1).day+1)*(+settings.food||0);
  const beds = nights*(+settings.bed||0);
  const total = b.total.map(n=>n+daily+beds);
  const lines = [['Pase de 10 días',range(b.pass)],['Vuelo de ida',range(b.flight)],['Reservas de tren',range(b.seats)],['Alojamiento · '+nights+' noches',settings.bed?money(beds):'Por definir'],['Comida · '+(stops.at(-1).day+1)+' días',settings.food?money(daily):'Por definir']];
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
    ${panel('Paradas de la ruta',stops.slice(0,-1).map(s=>line(esc(s.city),date(s.date)||nightsLabel(s.stay))).join(''))}</div></div>`;
}
function visitTime(minutes) {
  const hours=Math.floor(minutes/60), rest=minutes%60;
  return [hours && hours+' h',rest && rest+' min'].filter(Boolean).join(' ');
}

function visitsByCity(items,card) {
  const key=name=>name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
  const groups=new Map(stops.map(({city})=>[key(city),{city,rows:[]}]));
  const unassigned={city:'Sin ciudad',rows:[]};
  for(const item of items) {
    const city=String(item.city||'').trim();
    if(!city){unassigned.rows.push(item);continue;}
    const id=key(city);
    if(!groups.has(id)) groups.set(id,{city,rows:[]});
    groups.get(id).rows.push(item);
  }
  return [...groups.values(),unassigned].filter(group=>group.rows.length).map(({city,rows})=>{
    const total=rows.reduce((n,row)=>n+(Number(row.duration)||0),0);
    const missing=rows.filter(row=>!Number(row.duration)).length;
    const info=[rows.length+(rows.length===1?' visita':' visitas'),visitTime(total),missing?missing+' sin duración':''].filter(Boolean);
    return `<details class="city-visits" open><summary>${esc(city)}<small>${info.join(' · ')}</small></summary>${rows.map(card).join('')}</details>`;
  }).join('');
}
function records(kind) {
  const items = entries.filter(e=>e.kind===kind);
  const label = {tesoreria:'Gastos',alojamiento:'Alojamientos',turismo:'Visitas',comida:'Sitios y compras',ruta:'Billetes y reservas'}[kind];
  const card = e=>`<article><div><b>${esc(e.title)}</b><small>${[kind==='turismo'?visitTime(+e.duration):e.city,e.person,e.day&&date(new Date(e.day+'T12:00Z')),e.state].filter(Boolean).map(esc).join(' · ')}</small>
    <p>${esc(e.note)}</p>${/^https?:\/\//i.test(e.link)?'<a href="'+esc(e.link)+'" rel="noopener noreferrer" target="_blank">Abrir enlace ↗</a>':''}</div>
    <strong>${e.amount?money(+e.amount):''}</strong>${editable?action('record','Editar','pencil','soft',e.id):''}</article>`;
  const html=kind==='turismo'?visitsByCity(items,card):items.map(card).join('');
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
      if (current === plan && !box.querySelector('[role=alert]')) box.insertAdjacentHTML('beforeend','<p role="alert">No se pudo guardar. Si el itinerario ha cambiado, cierra y vuelve a abrir la ficha. Comprueba también tu conexión.</p>');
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
    <p>La convocatoria de 2027 está pendiente. Las noches se ajustan en cada parada de la ruta.</p>`,
    values=>plan.save('settings',{...values,discount:values.discount==='yes',nights:s.nights||{}}));
}
function stopInfo(index) {
  const adding=index===undefined;
  const item=stops[index];
  if (!adding && !item) return;
  const last=stops.length-1;
  const position=adding?last:index;
  const snapshot=JSON.stringify(plan.items.route);
  const list=stops.map(({city,duration})=>({city,stay:duration}));
  const persist=destinations=>plan.save('route',{destinations},snapshot);
  const otherStops=list.filter((_,i)=>i!==index);
  const positions=Object.fromEntries(Array.from({length:otherStops.length+1},(_,i)=>[i,
    (i+1)+' · '+(i===0?'Inicio':i===otherStops.length?'Final':'Después de '+otherStops[i-1].city)]));
  const next=stops[index+1];
  form(adding?'Añadir destino':item.city,
    (next?'<p>Hacia '+esc(next.city)+' · '+item.time+'</p><p>'+item.note+'</p>':'')+
    field('city','Ciudad',item?.city,'text','required list="destinations" pattern=".*\\S.*"')+
    '<datalist id="destinations">'+Object.keys(cities).map(c=>'<option value="'+esc(c)+'"></option>').join('')+'</datalist>'+
    pick('position','Posición en la ruta',positions,position)+
    field('stay','Noches de alojamiento',list[index]?.stay??2,'number','min="0" max="30" required')+
    '<p>La última parada marca la llegada. Sus noches no se suman. Solo las ciudades sugeridas aparecen en el mapa.</p>',
    values=>{
      const city=values.city.trim();
      const names=Object.keys(cities);
      const result=[...otherStops];
      result.splice(+values.position,0,{city:names.find(n=>n.localeCompare(city,'es',{sensitivity:'base'})===0)||city,stay:+values.stay});
      return persist(result);
    },!adding && list.length>2?()=>persist(otherStops):null);
  $('#editor [name=city]').maxLength=70;
  if ($('#remove')) $('#remove').textContent='Quitar destino';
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
    (kind==='turismo'?`<fieldset class="duration"><legend>Duración de la visita (opcional)</legend><div class="fields">
    ${field('hours','Horas',Math.floor(item.duration/60)||'','number','min="0" max="999" step="1" placeholder="0"')}
    ${field('minutes','Minutos',item.duration%60||'','number','min="0" max="59" step="1" placeholder="0"')}</div></fieldset>`:'')+
    field('link','Enlace',item.link,'url','pattern="https?://.+" placeholder="https://"')+
    field('note','Notas',item.note)+
    '<datalist id="cities">'+options(Object.fromEntries(stops.map(s=>[s.city,s.city])))+'</datalist>',
    ({hours,minutes,...values})=>{
      if(kind==='turismo'){
        values.duration=Number(hours||0)*60+Number(minutes||0);
        values.city=values.city.trim();
      }
      return plan.save(key,{kind,...values});
    },id?()=>plan.save(key,null):null);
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
  addStop:()=>stopInfo(),
  info:()=>popup('Sincronizar el plan','<p>Quien administra Firebase debe añadir <a href="https://raw.githubusercontent.com/LaCabraGOAT-67/Interrail/main/planner.rules" target="_blank">estas reglas</a> antes de las dos últimas llaves de Firestore y pulsar Publicar. Luego recarga la web.</p><p>La edición se bloquea hasta conectar con el plan compartido. Si tienes datos locales anteriores, podrás importarlos al recuperar el acceso.</p>'),
  merge:()=>popup('Compartir el plan local','<p>Se añadirán al viaje los registros que falten. En caso de coincidencia se conserva la versión del grupo. Se conserva una copia de seguridad local.</p>'+Object.values(plan.local).map(v=>'<p>'+esc(v.person||v.title||'Configuración anterior')+'</p>').join('')+action('import','Compartir con el grupo',null,'primary-action')),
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
