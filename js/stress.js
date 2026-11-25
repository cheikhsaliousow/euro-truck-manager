/* ============================================================
   Mode de test de charge (usage interne).
   Ouvre le jeu avec ?stress=200 pour créer plusieurs centaines
   de camions qui roulent simultanément sur la carte.
   ============================================================ */

import { S } from './store.js';
import { VEHICLES } from './data.js';
import { citiesOf } from './continents.js';
import { createVehicle } from './fleet.js';
import { refreshTruckMarker, updateTruckPosition } from './map.js';

export function startFleetStress(count = 200) {
  if (!S.started || !S.company || !S.map) return false;
  const cities = citiesOf(S.company.continent).filter(city => Array.isArray(city.coords));
  if (!cities.length) return false;

  const specs = VEHICLES.filter(vehicle => vehicle.kind !== 'trailer');
  S.stressMode = true;
  S.activeSaveSlot = 3;
  S.fleet = [];
  S.trailers = [];
  S.missions = [];
  S.offers = [];
  S.truck = null;
  S.activeVehicleId = null;
  S.activeTrailerId = null;

  const total = Math.max(1, Math.min(500, Math.round(count)));
  for (let index = 0; index < total; index += 1) {
    const from = cities[Math.floor(Math.random() * cities.length)];
    let to = cities[Math.floor(Math.random() * cities.length)];
    if (to.name === from.name) {
      to = cities[(cities.indexOf(from) + 1) % cities.length];
    }
    const spec = specs[index % specs.length];
    const truck = createVehicle(spec, from.name);
    truck.status = 'transfer';
    truck.stressRoute = [from.coords, to.coords];
    truck.stressOffset = Math.random();
    truck.stressPosition = from.coords.slice();
    truck.transfer = {
      fromCity: from.name,
      toCity: to.name,
      departAt: S.gameMinutes,
      arriveAt: S.gameMinutes + 100000,
      distanceKm: 0,
      siteId: null
    };
    S.fleet.push(truck);
  }

  S.truck = S.fleet[0];
  S.activeVehicleId = S.truck.id;
  refreshTruckMarker();
  updateTruckPosition();
  clearInterval(S._stressTimer);
  S._stressTimer = setInterval(updateTruckPosition, 250);
  return true;
}
