/** Modèle abstrait d'une pile MPLS, sans TTL, distribution de labels ni routage. */
export class MplsError extends Error { constructor(message){super(message);this.name='MplsError';} }
function label(value) {
  if ((typeof value!=='number' && typeof value!=='string') || String(value).trim()==='') throw new MplsError('Saisis un label entier.');
  const n=Number(value);
  if(!Number.isInteger(n)||n<16||n>1048575) throw new MplsError('Le label doit être un entier entre 16 et 1 048 575 ; les labels réservés 0 à 15 sont exclus.');
  return n;
}
export function mplsOperation(stack,action,nextLabel) {
  if(!Array.isArray(stack)||stack.length>8) throw new MplsError('Pile invalide ou trop longue.');
  const old=stack.map(label), result=[...old];
  if(action==='push') {if(result.length>=8)throw new MplsError('Maximum de huit labels dans ce modèle.');result.unshift(label(nextLabel));}
  else if(action==='swap'){if(!result.length)throw new MplsError('Impossible de remplacer une pile vide.');result[0]=label(nextLabel);}
  else if(action==='pop'){if(!result.length)throw new MplsError('Impossible de retirer un label d’une pile vide.');result.shift();}
  else throw new MplsError('Opération inconnue.');
  return {stack:result,labels:result.map((value,i)=>({value,bottomOfStack:i===result.length-1}))};
}
