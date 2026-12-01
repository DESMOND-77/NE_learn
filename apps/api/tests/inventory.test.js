import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const lab=JSON.parse(readFileSync(new URL('../../../content/labs/lab-inventaire-python.json',import.meta.url),'utf8'));
test('fichiers distribués : inventaire Python valide, doublon et JSON invalide',()=>{
  const dir=mkdtempSync(join(tmpdir(),'ne-inventory-'));
  try {
    for(const f of lab.files)writeFileSync(join(dir,f.name),f.content);
    const run=()=>spawnSync('python3',[join(dir,'inventaire.py'),join(dir,'inventaire.json')],{encoding:'utf8'});
    let r=run();assert.equal(r.status,0);assert.match(r.stdout,/Inventaire valide : 2 équipements/);
    const items=JSON.parse(readFileSync(join(dir,'inventaire.json'),'utf8'));items[1].ipv4=items[0].ipv4;
    writeFileSync(join(dir,'inventaire.json'),JSON.stringify(items));r=run();assert.equal(r.status,1);assert.match(r.stderr,/IPv4 dupliquée/);
    writeFileSync(join(dir,'inventaire.json'),'{');r=run();assert.equal(r.status,2);assert.match(r.stderr,/Lecture impossible/);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
