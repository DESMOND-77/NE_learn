/** Bilans de liaison simplifiés ; les puissances sont des dBm et les gains/pertes des dB. */
export class LinkBudgetError extends Error {
  constructor(message) { super(message); this.name = 'LinkBudgetError'; }
}
function number(value, label, { min = -Infinity, max = Infinity, exclusiveMin = false } = {}) {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') throw new LinkBudgetError(`${label} : valeur numérique requise.`);
  const n = Number(value);
  if (!Number.isFinite(n) || n > max || (exclusiveMin ? n <= min : n < min)) throw new LinkBudgetError(`${label} : valeur hors limites.`);
  return n;
}
function finiteResult(...values) {
  if (values.some(value => !Number.isFinite(value))) throw new LinkBudgetError('Résultat hors plage numérique.');
}
/** Bilan passif : puissance reçue et marges de sensibilité/saturation. */
export function opticalLinkBudget({ txDbm, fiberKm, attenuationDbPerKm, connectorLossDb, spliceLossDb, otherLossDb, receiverSensitivityDbm, receiverMaxDbm }) {
  const tx = number(txDbm, 'Puissance émise', {min:-100,max:100});
  const length = number(fiberKm, 'Longueur', {min:0,max:10000});
  const attenuation = number(attenuationDbPerKm, 'Atténuation linéique', {min:0,max:100});
  const connectors = number(connectorLossDb, 'Pertes des connecteurs', {min:0,max:1000});
  const splices = number(spliceLossDb, 'Pertes des soudures', {min:0,max:1000});
  const other = number(otherLossDb, 'Autres pertes', {min:0,max:1000});
  const sensitivity = number(receiverSensitivityDbm, 'Sensibilité', {min:-200,max:100});
  const max = number(receiverMaxDbm, 'Puissance maximale du récepteur', {min:-200,max:100});
  if (max < sensitivity) throw new LinkBudgetError('La puissance maximale du récepteur doit être au moins égale à sa sensibilité.');
  const fiberLossDb = length * attenuation, totalLossDb = fiberLossDb + connectors + splices + other;
  const rxDbm = tx - totalLossDb, sensitivityMarginDb = rxDbm - sensitivity, overloadMarginDb = max - rxDbm;
  finiteResult(fiberLossDb,totalLossDb,rxDbm,sensitivityMarginDb,overloadMarginDb);
  return { fiberLossDb,totalLossDb,rxDbm,sensitivityMarginDb,overloadMarginDb,withinReceiverRange:sensitivityMarginDb>=0&&overloadMarginDb>=0 };
}
/** Friis : champ lointain, antennes alignées, espace libre et trajet direct sans obstacle. */
export function radioLinkBudget({ frequencyGHz, distanceKm, txDbm, txGainDbi, rxGainDbi, otherLossDb, receiverSensitivityDbm }) {
  const f = number(frequencyGHz,'Fréquence', {min:0,max:1000,exclusiveMin:true});
  const d = number(distanceKm,'Distance', {min:0,max:1000000,exclusiveMin:true});
  const tx = number(txDbm,'Puissance émise',{min:-100,max:100});
  const gt = number(txGainDbi,'Gain émission',{min:-100,max:100});
  const gr = number(rxGainDbi,'Gain réception',{min:-100,max:100});
  const other = number(otherLossDb,'Autres pertes',{min:0,max:1000});
  const sensitivity = number(receiverSensitivityDbm,'Sensibilité',{min:-200,max:100});
  const freeSpaceLossDb = 20 * Math.log10(4 * Math.PI * (d*1000) * (f*1e9) / 299792458);
  const rxDbm = tx + gt + gr - freeSpaceLossDb - other;
  const sensitivityMarginDb = rxDbm - sensitivity;
  finiteResult(freeSpaceLossDb,rxDbm,sensitivityMarginDb);
  return {freeSpaceLossDb,rxDbm,sensitivityMarginDb};
}
