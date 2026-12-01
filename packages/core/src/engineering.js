/** Dimensionnements simplifiés : valeurs prévisionnelles et hypothèses explicites. */
export class EngineeringError extends Error {
  constructor(message) { super(message); this.name = 'EngineeringError'; }
}
function value(input, label, min, max, exclusive = false) {
  if ((typeof input !== 'number' && typeof input !== 'string') || String(input).trim() === '') throw new EngineeringError(`${label} : valeur numérique requise.`);
  const n=Number(input);
  if(!Number.isFinite(n) || n>max || (exclusive?n<=min:n<min)) throw new EngineeringError(`${label} : valeur hors limites.`);
  return n;
}
/** Utilisation moyenne ; le débit d'entrée et la capacité doivent être exprimés dans la même unité. */
export function capacityPlan({trafficMbps, capacityMbps, reservePercent}) {
  const traffic=value(trafficMbps,'Trafic moyen',0,1e9), capacity=value(capacityMbps,'Capacité',0,1e9,true), reserve=value(reservePercent,'Réserve',0,99.99);
  const utilizationPercent=traffic/capacity*100;
  const usableMbps=capacity*(1-reserve/100);
  const requiredMbps=traffic/(1-reserve/100);
  return {utilizationPercent,usableMbps,requiredMbps,withinTarget:traffic<=usableMbps};
}
/** Disponibilité stationnaire idéale d'un composant réparable ; le temps de fonctionnement est exclu du temps de réparation. */
export function availabilityPlan({uptimeHours, repairHours, horizonHours=8760}) {
  const up=value(uptimeHours,'Temps moyen de fonctionnement',0,1e9,true), repair=value(repairHours,'Temps moyen de réparation',0,1e9), horizon=value(horizonHours,'Durée observée',0,1e9,true);
  const availability=up/(up+repair);
  return {availability,availabilityPercent:100*availability,expectedDowntimeHours:horizon*(1-availability),horizonHours:horizon};
}
