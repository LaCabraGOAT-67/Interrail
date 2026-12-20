export const cities = {
  Sofía: [23.32,42.7,'Bulgaria'], Bucarest: [26.1,44.43,'Rumanía'], Budapest: [19.04,47.5,'Hungría'],
  Praga: [14.42,50.08,'Chequia'], Varsovia: [21.01,52.23,'Polonia'], Berlín: [13.4,52.52,'Alemania'],
  Copenhague: [12.57,55.68,'Dinamarca'], Hamburgo: [10,53.55,'Alemania'], París: [2.35,48.86,'Francia'],
  Barcelona: [2.17,41.39,'España'], Cádiz: [-6.29,36.53,'España'], Riga: [24.11,56.95,'Letonia'],
  Vilna: [25.28,54.69,'Lituania'], Tallin: [24.75,59.44,'Estonia'], Estocolmo: [18.07,59.33,'Suecia'],
  Ámsterdam: [4.9,52.37,'Países Bajos'], Bruselas: [4.35,50.85,'Bélgica']
};
Object.assign(cities,{
  Viena:[16.37,48.21,'Austria'], Bratislava:[17.11,48.15,'Eslovaquia'], Múnich:[11.58,48.14,'Alemania'],
  Milán:[9.19,45.46,'Italia'], Venecia:[12.33,45.44,'Italia'], Roma:[12.5,41.9,'Italia'],
  Lyon:[4.84,45.76,'Francia'], Madrid:[-3.7,40.42,'España'], Sevilla:[-5.99,37.39,'España'],
  Londres:[-0.13,51.51,'Reino Unido'], Zúrich:[8.54,47.38,'Suiza'], Cracovia:[19.94,50.06,'Polonia']
});
export const original = 'Sofía Bucarest Budapest Praga Varsovia Berlín Copenhague Hamburgo París Barcelona Cádiz'.split(' ');
export const locate = name => Object.hasOwn(cities,name) ? cities[name] : null;
export const legs = {
  Sofía: ['10 h','Directo de verano. Consultar la reserva obligatoria en taquilla.'],
  Bucarest: ['Nocturno','Ister o Dacia. Litera estimada en 15–25 €. Sin transbordo tras medianoche se usa un día de pase.'],
  Budapest: ['7 h','EuroCity directo. Valorar una parada intermedia.'],
  Praga: ['8 h','EuroCity directo a Varsovia.'],
  Varsovia: ['5 h 30','Berlin-Warszawa-Express directo.'],
  Berlín: ['7 h','Vía Hamburgo. Reservar asiento en verano.'],
  Copenhague: ['4 h 30','EuroCity o ICE directo hacia el sur.'],
  Hamburgo: ['8 h','Alta velocidad vía Frankfurt o Mannheim. Reserva estimada en 15–20 €.'],
  París: ['6 h 30','TGV INOUI. Reservar pronto (35–37 €). Alternativa vía Hendaya o Perpiñán y regionales.'],
  Barcelona: ['Por confirmar','AVE o Alvia. Prever 10–15 € de reserva y comprobar los días de viaje en el país de residencia.'],
};
export function transport(adult, discount) {
  const flight=[50,110], seats=[75,110];
  const pass = (adult ? [220,224] : [168,170]).map(v => v * (discount ? 1 : 2));
  return {pass, flight, seats, total:pass.map((v,i)=> v + flight[i] + seats[i])};
}
export function schedule(saved, start, nights={}) {
  const list = Array.isArray(saved) && saved.length>=2 && saved.length<=60 &&
    saved.every(s=>typeof s?.city==='string' && s.city.trim() && s.city.length<=70)
    ? saved : original.map(city=>({city,stay:nights?.[city]}));
  let day=0;
  return list.map(({city,stay},i)=>{
    const date=typeof start==='string' && /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(Date.parse(start)) ? new Date(start+'T12:00Z') : null;
    if (date) date.setUTCDate(date.getUTCDate()+day);
    const next=list[i+1]?.city;
    const [time,note]=next && original.includes(city) && original[original.indexOf(city)+1]===next
      ? legs[city] : ['Por confirmar','Consulta el trayecto y las reservas en Rail Planner.'];
    const duration=Number.isInteger(stay) && stay>=0 && stay<=30 ? stay : 2;
    const stop={city, date, duration, stay:next?duration:0, day, time, note};
    day+=stop.stay+(time==='Nocturno'?1:0);
    return stop;
  });
}
