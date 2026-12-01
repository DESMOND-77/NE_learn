import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDatabase,audit} from '../apps/api/src/infrastructure/database.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const path=resolve(process.env.DB_PATH || resolve(root,'data/ne-learn.sqlite'));
const email=process.argv[2]?.trim().toLowerCase();
if (!email || process.argv.length!==3) { console.error('Usage : npm run admin:promote -- adresse@example.org'); process.exit(1); }
if (!existsSync(path)) {console.error(`Base introuvable : ${path}`);process.exit(1);}
const db=openDatabase(path);
try {
  const user=db.prepare('SELECT id,role FROM users WHERE email=?').get(email);
  if(!user){console.error('Compte introuvable : crée d’abord le compte par l’interface.');process.exitCode=1;}
  else if(db.prepare('SELECT 1 FROM group_members WHERE user_id=? LIMIT 1').get(user.id)){console.error('Ce compte doit d’abord quitter ses groupes étudiants.');process.exitCode=1;}
  else {db.prepare("UPDATE users SET role='admin' WHERE id=?").run(user.id);audit(db,'admin.offline_promoted',{userId:user.id});console.log('Compte promu administrateur.');}
} finally {db.close();}
