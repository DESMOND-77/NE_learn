import React, { useState } from 'react';
import { opticalLinkBudget, radioLinkBudget } from '@ne-learn/core/link-budget';
import { Notice } from './ui.jsx';

const opticalFields = [
  ['txDbm','Puissance émise (dBm)','0'], ['fiberKm','Longueur de fibre (km)','20'],
  ['attenuationDbPerKm','Atténuation (dB/km)','0.25'], ['connectorLossDb','Pertes des connecteurs (dB)','1'],
  ['spliceLossDb','Pertes des soudures (dB)','0.5'], ['otherLossDb','Autres pertes (dB)','0.5'],
  ['receiverSensitivityDbm','Sensibilité du récepteur (dBm)','-18'], ['receiverMaxDbm','Maximum du récepteur (dBm)','-3'],
];
const radioFields = [
  ['frequencyGHz','Fréquence (GHz)','2.4'], ['distanceKm','Distance (km)','1'], ['txDbm','Puissance émise (dBm)','20'],
  ['txGainDbi','Gain antenne émission (dBi)','10'], ['rxGainDbi','Gain antenne réception (dBi)','10'],
  ['otherLossDb','Autres pertes (dB)','2'], ['receiverSensitivityDbm','Sensibilité du récepteur (dBm)','-80'],
];
const defaults = fields => Object.fromEntries(fields.map(([key,,value])=>[key,value]));
const fmt = n => n.toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:2});
export function LinkBudgets({ initialMode='optical' }) {
  const [mode,setMode]=useState(initialMode),[optical,setOptical]=useState(()=>defaults(opticalFields)),[radio,setRadio]=useState(()=>defaults(radioFields));
  const isOptical=mode==='optical', fields=isOptical?opticalFields:radioFields, values=isOptical?optical:radio, setValues=isOptical?setOptical:setRadio;
  let result,error; try {result=isOptical?opticalLinkBudget(values):radioLinkBudget(values);}catch(e){error=e.message;}
  return <div>
    <div className="tabs"><button type="button" className={isOptical?'active':''} onClick={()=>setMode('optical')}>Fibre optique</button><button type="button" className={!isOptical?'active':''} onClick={()=>setMode('radio')}>Radio espace libre</button></div>
    <div className="form-row three">{fields.map(([key,label])=><label key={key}>{label}<input type="number" step="any" value={values[key]} onChange={e=>setValues({...values,[key]:e.target.value})}/></label>)}</div>
    {error?<Notice type="warning">{error}</Notice>:<div className="big-result" aria-live="polite">
      <span>Puissance reçue estimée</span><strong>{fmt(result.rxDbm)} dBm</strong>
      {isOptical?<><p>Perte fibre = {values.fiberKm} km × {values.attenuationDbPerKm} dB/km = {fmt(result.fiberLossDb)} dB ; pertes totales = {fmt(result.totalLossDb)} dB.</p><p>Pr = Ptx − pertes = {values.txDbm} − {fmt(result.totalLossDb)} = {fmt(result.rxDbm)} dBm.</p><p>Marge de sensibilité = {fmt(result.sensitivityMarginDb)} dB ; marge avant saturation = {fmt(result.overloadMarginDb)} dB. {result.withinReceiverRange?'Dans la plage saisie.':'Hors de la plage saisie.'}</p></>:<><p>Perte en espace libre = 20 log₁₀(4πdf/c) = {fmt(result.freeSpaceLossDb)} dB (d en mètres, f en hertz, c = 299 792 458 m/s).</p><p>Pr = Ptx + Gtx + Grx − perte en espace libre − autres pertes = {fmt(result.rxDbm)} dBm ; marge sur la sensibilité = {fmt(result.sensitivityMarginDb)} dB.</p></>}
    </div>}
    <Notice type="info">{isOptical?'Modèle passif : les pertes saisies sont des totaux. Une marge positive ne garantit pas la disponibilité : vérifier dispersion, budget de vieillissement et limites du matériel.':'Modèle de Friis en champ lointain, espace libre, antennes alignées et polarisations adaptées. Ne prédit ni obstacles, zone de Fresnel, trajets multiples, interférences, disponibilité, réglementation ni saturation du récepteur.'}</Notice>
  </div>;
}
