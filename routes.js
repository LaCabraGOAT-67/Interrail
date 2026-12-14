export const cities = {
  Sofía: [23.32,42.7,'Bulgaria'], Bucarest: [26.1,44.43,'Rumanía'], Budapest: [19.04,47.5,'Hungría'],
  Praga: [14.42,50.08,'Chequia'], Varsovia: [21.01,52.23,'Polonia'], Berlín: [13.4,52.52,'Alemania'],
  Copenhague: [12.57,55.68,'Dinamarca'], Hamburgo: [10,53.55,'Alemania'], París: [2.35,48.86,'Francia'],
  Barcelona: [2.17,41.39,'España'], Cádiz: [-6.29,36.53,'España'], Riga: [24.11,56.95,'Letonia'],
  Vilna: [25.28,54.69,'Lituania'], Tallin: [24.75,59.44,'Estonia'], Estocolmo: [18.07,59.33,'Suecia'],
  Ámsterdam: [4.9,52.37,'Países Bajos'], Bruselas: [4.35,50.85,'Bélgica']
};
export const routes = [
  {name:'Balcanes y Europa Central', start:'Sofía Bucarest Budapest Praga', flight:[50,110], seats:[75,110], photo:'praga'},
  {name:'Báltico y Escandinavia', start:'Riga Vilna', flight:[70,145], seats:[95,145], photo:'nyhavn'},
  {name:'Báltico con Estonia', start:'Tallin Riga Vilna', flight:[70,145], seats:[95,145], photo:'nyhavn'}
];
export function stops(route, via) {
  return [...routes[route].start.split(' '), 'Varsovia','Berlín','Copenhague',
    ...(route === 1 ? ['Estocolmo'] : []),'Hamburgo', ...(route ? [via] : []),'París','Barcelona','Cádiz'];
}
export const legs = {
  Sofía: ['10 h','Directo de verano. Consultar la reserva obligatoria en taquilla.'],
  Bucarest: ['Nocturno','Ister o Dacia. Litera estimada en 15–25 €. Sin transbordo tras medianoche se usa un día de pase.'],
  Budapest: ['7 h','EuroCity directo. Valorar una parada intermedia.'],
  Praga: ['8 h','EuroCity directo a Varsovia.'],
  Varsovia: ['5 h 30','Berlin-Warszawa-Express directo.'],
  Berlín: ['7 h','Vía Hamburgo. Reservar asiento en verano.'],
  Copenhague: ['4 h 30','EuroCity o ICE directo hacia el sur.'],
  Suecia: ['5 h 30','Tren rápido SJ por el puente de Öresund.'],
  Estocolmo: ['Nocturno','SJ o Snälltåget. Alternativa diurna vía Copenhague.'],
  Hamburgo: ['8 h','Alta velocidad vía Frankfurt o Mannheim. Reserva estimada en 15–20 €.'],
  Benelux: ['5–6 h','Consultar las conexiones hacia Países Bajos o Bélgica.'],
  Eurostar: ['1 h 30–3 h 30','Eurostar a París. Comprobar plazas para el pase.'],
  París: ['6 h 30','TGV INOUI. Reservar pronto (35–37 €). Alternativa vía Hendaya o Perpiñán y regionales.'],
  Barcelona: ['Por confirmar','AVE o Alvia. Prever 10–15 € de reserva y comprobar los días de viaje en el país de residencia.'],
  Tallin: ['5 h 30','Cambio coordinado en Valga.'],
  Riga: ['4 h','Tren directo hacia Vilna.'],
  Vilna: ['8–9 h','Enlace coordinado en la frontera polaca.']
};
export function leg(from, route) {
  if (from === 'Copenhague' && route === 1) return legs.Suecia;
  if (from === 'Hamburgo' && route) return legs.Benelux;
  return legs[from] || legs.Eurostar;
}
export function transport(route, adult, discount) {
  const {flight,seats} = routes[route];
  const pass = (adult ? [220,224] : [168,170]).map(v => v * (discount ? 1 : 2));
  return {pass, flight, seats, total:pass.map((v,i)=> v + flight[i] + seats[i])};
}
export function schedule(route, via, start, nights) {
  const list = stops(route,via);
  let day = 0;
  return list.map((city,i)=>{
    const date = typeof start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(start) && Number.isFinite(Date.parse(start)) ? new Date(start+'T12:00:00Z') : null;
    if (date) date.setUTCDate(date.getUTCDate()+day);
    const stay = i === list.length-1 ? 0 : Number.isInteger(nights[city]) && nights[city] >= 0 && nights[city] <= 30 ? nights[city] : 2;
    const stop = {city, date, stay, day};
    day += stay + (leg(city,route)[0] === 'Nocturno' ? 1 : 0);
    return stop;
  });
}
