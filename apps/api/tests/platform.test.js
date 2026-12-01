import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../src/infrastructure/database.js';
import {createAuthService} from '../src/infrastructure/auth.js';
import {loadCatalog} from '../src/infrastructure/content.js';
import {createApp} from '../src/app.js';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const catalog=loadCatalog(fileURLToPath(new URL('../../../content/',import.meta.url)));
let db,server,base;
const password='MotDePasseSolide-2026!';
async function req(path,{method='GET',body,cookie='',headers={}}={}){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});
 return {status:r.status,data:await r.json(),headers:r.headers,cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
async function register(email,name){const r=await req('/auth/register',{method:'POST',body:{email,name,password,academicLevel:1}});assert.equal(r.status,201);return {cookie:r.cookie,user:r.data.user};}
before(async()=>{db=openDatabase(':memory:');const app=createApp({db,catalog});await new Promise(r=>server=app.listen(0,'127.0.0.1',r));base=`http://127.0.0.1:${server.address().port}/api`;});
after(async()=>{await new Promise(r=>server.close(r));db.close();});
test('une connexion en concurrence avec une révocation ne recrée pas de session obsolète',async()=>{
 const database=openDatabase(':memory:');const auth=createAuthService(database);
 try {
  const user=await auth.register({name:'Compte test',email:'race@example.org',password},'127.0.0.1');
  const login=auth.login({email:user.email,password},'127.0.0.1');
  // La vérification scrypt est en attente ; simuler un changement de mot de passe déjà validé.
  database.prepare('UPDATE users SET password_hash=? WHERE id=?').run('hachage-modifié',user.id);
  await assert.rejects(login,{status:401});
  assert.equal(database.prepare('SELECT count(*) AS n FROM sessions').get().n,0);
 } finally {database.close();}
});
test('migration additive et redémarrage préservent les données',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ne-migrate-'));
 try{const path=join(dir,'app.sqlite');let d=openDatabase(path);
  // Reproduit une base v1 avec un utilisateur et de la progression, puis rouvre deux fois.
  d.exec(`DROP TABLE group_assignments; DROP TABLE group_members; DROP TABLE learning_groups; DELETE FROM schema_migrations WHERE version>=2;
    INSERT INTO users(id,email,name,password_hash,role,academic_level,created_at) VALUES('ancien','ancien@example.org','Ancien','hachage','student',1,'2026-01-01');
    INSERT INTO lesson_progress(user_id,course_id,lesson_id,completed_at) VALUES('ancien','modele-osi','pourquoi-des-couches','2026-01-01');`);
  d.close();d=openDatabase(path);assert.deepEqual(d.prepare('SELECT version FROM schema_migrations ORDER BY version').all().map(x=>x.version),[1,2,3]);assert.equal(d.prepare('SELECT count(*) AS n FROM lesson_progress WHERE user_id=?').get('ancien').n,1);d.close();
  d=openDatabase(path);assert.equal(d.prepare('SELECT count(*) AS n FROM learning_groups').get().n,0);d.close();}finally{rmSync(dir,{recursive:true,force:true});}
});
test('migration v2 vers v3 conserve les affectations de groupes',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ne-migrate-v2-'));
 try {const path=join(dir,'app.sqlite');let d=openDatabase(path);
  d.exec(`INSERT INTO users(id,email,name,password_hash,role,academic_level,created_at) VALUES('prof','prof@example.org','Prof','hachage','teacher',1,'2026');
    INSERT INTO learning_groups VALUES('g','Groupe','prof','hash','2026');
    INSERT INTO group_assignments VALUES('a','g','course','modele-osi','2026');
    CREATE TABLE group_assignments_v2 (id TEXT PRIMARY KEY, group_id TEXT NOT NULL REFERENCES learning_groups(id) ON DELETE CASCADE, type TEXT NOT NULL CHECK(type IN ('course','lab')), resource_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(group_id,type,resource_id));
    INSERT INTO group_assignments_v2 SELECT * FROM group_assignments; DROP TABLE group_assignments; ALTER TABLE group_assignments_v2 RENAME TO group_assignments;
    DELETE FROM schema_migrations WHERE version=3;`);d.close();d=openDatabase(path);
  assert.equal(d.prepare('SELECT resource_id FROM group_assignments WHERE id=?').get('a').resource_id,'modele-osi');
  d.prepare('INSERT INTO group_assignments VALUES(?,?,?,?,?)').run('b','g','quiz','quiz-osi','2026');
  assert.equal(d.prepare('PRAGMA foreign_key_check').all().length,0);d.close();
 } finally {rmSync(dir,{recursive:true,force:true});}
});
test('administration, groupes et protection des données entre comptes',async()=>{
 const admin=await register('admin-platform@example.org','Administrateur');const prof=await register('prof-platform@example.org','Enseignant');const student=await register('student-platform@example.org','Étudiante');const stranger=await register('other-platform@example.org','Autre');
 db.prepare("UPDATE users SET role='admin' WHERE id=?").run(admin.user.id);
 assert.equal((await req('/admin/users',{cookie:student.cookie})).status,403);
 assert.equal((await req('/groups',{method:'POST',cookie:student.cookie,body:{name:'Intrusion'}})).status,403);
 let r=await req(`/admin/users/${prof.user.id}/role`,{method:'PATCH',cookie:admin.cookie,body:{role:'teacher'}});assert.equal(r.status,200);assert.equal(r.data.user.role,'teacher');
 assert.equal((await req(`/admin/users/${admin.user.id}/role`,{method:'PATCH',cookie:admin.cookie,body:{role:'student'}})).status,400);
 r=await req('/groups',{method:'POST',cookie:prof.cookie,body:{name:'Réseaux A'}});assert.equal(r.status,201);const id=r.data.group.id,code=r.data.invitationCode;
 assert.match(code,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(db.prepare('SELECT invitation_hash FROM learning_groups WHERE id=?').get(id).invitation_hash,code);
 assert.equal((await req(`/groups/${id}`,{cookie:stranger.cookie})).status,404);
 assert.equal((await req(`/groups/${id}/assignments`,{method:'POST',cookie:student.cookie,body:{type:'course',resourceId:'modele-osi'}})).status,404);
 assert.equal((await req('/groups/join',{method:'POST',cookie:student.cookie,body:{code:'invalide'}})).status,400);
 r=await req('/groups/join',{method:'POST',cookie:student.cookie,body:{code}});assert.equal(r.status,200);assert.equal(r.data.joined,true);
 assert.equal((await req('/groups/join',{method:'POST',cookie:student.cookie,body:{code}})).data.joined,false);
 r=await req(`/groups/${id}/assignments`,{method:'POST',cookie:prof.cookie,body:{type:'course',resourceId:'modele-osi'}});assert.equal(r.status,201);const assignment=r.data.id;
 assert.equal((await req(`/groups/${id}/assignments`,{method:'POST',cookie:prof.cookie,body:{type:'course',resourceId:'modele-osi'}})).status,409);
 const quizAssignment=await req(`/groups/${id}/assignments`,{method:'POST',cookie:prof.cookie,body:{type:'quiz',resourceId:'quiz-osi'}});assert.equal(quizAssignment.status,201);
 assert.equal((await req(`/groups/${id}/assignments`,{method:'POST',cookie:prof.cookie,body:{type:'course',resourceId:'introuvable'}})).status,400);
 r=await req(`/groups/${id}`,{cookie:student.cookie});assert.equal(r.data.members,undefined);assert.equal(r.data.assignments[0].completed,false);
 assert.equal((await req(`/groups/${id}/members/${student.user.id}`,{method:'DELETE',cookie:student.cookie})).status,404);
 const course=catalog.courses.find(c=>c.id==='modele-osi');for(const lesson of course.lessons)assert.equal((await req(`/progress/lessons/modele-osi/${lesson.id}`,{method:'PUT',cookie:student.cookie,body:{complete:true}})).status,200);
 r=await req(`/groups/${id}`,{cookie:student.cookie});assert.equal(r.data.assignments[0].completed,true);
 r=await req(`/groups/${id}`,{cookie:prof.cookie});assert.equal(r.data.members[0].completed,1);assert.equal(r.data.members[0].total,2);
 const quiz=catalog.quizzes.find(q=>q.id==='quiz-osi');const publicQuiz=await req('/quizzes/quiz-osi',{cookie:student.cookie});const answers=Object.fromEntries(quiz.questions.map(q=>[q.id,q.type==='match'?Object.fromEntries(q.pairs.map((p,i)=>[i,publicQuiz.data.questions.find(z=>z.id===q.id).choices.find(c=>c.text===p.right).id])):q.answer]));
 assert.equal((await req('/quizzes/quiz-osi/submissions',{method:'POST',cookie:student.cookie,body:{responses:answers}})).data.percent,100);
 r=await req(`/groups/${id}`,{cookie:prof.cookie});assert.equal(r.data.members[0].completed,2);
 assert.equal((await req(`/admin/users/${prof.user.id}/role`,{method:'PATCH',cookie:admin.cookie,body:{role:'student'}})).status,409);
 assert.equal((await req(`/admin/users/${student.user.id}/role`,{method:'PATCH',cookie:admin.cookie,body:{role:'teacher'}})).status,409);
 r=await req(`/groups/${id}/invitation`,{method:'POST',cookie:prof.cookie,body:{}});const newCode=r.data.invitationCode;assert.notEqual(code,newCode);
 assert.equal((await req('/groups/join',{method:'POST',cookie:stranger.cookie,body:{code}})).status,404);
 assert.equal((await req('/groups/join',{method:'POST',cookie:stranger.cookie,body:{code:newCode}})).status,200);
 assert.equal((await req(`/groups/${id}/membership`,{method:'DELETE',cookie:stranger.cookie})).status,200);
 assert.equal((await req(`/groups/${id}/assignments/${assignment}`,{method:'DELETE',cookie:prof.cookie})).status,200);
 assert.equal((await req(`/groups/${id}/members/${student.user.id}`,{method:'DELETE',cookie:prof.cookie})).status,200);
 assert.equal((await req(`/groups/${id}`,{cookie:student.cookie})).status,404);
 assert.equal((await req(`/groups/${id}`,{method:'DELETE',cookie:prof.cookie})).status,200);
 assert.equal((await req(`/admin/users/${prof.user.id}/role`,{method:'PATCH',cookie:admin.cookie,body:{role:'student'}})).status,200);
});
test('compte : export, revalidation du mot de passe, sessions et suppression',async()=>{
 const u=await register('private-platform@example.org','Données personnelles');
 let r=await req('/account/profile',{method:'PATCH',cookie:u.cookie,body:{name:'Nom corrigé'}});assert.equal(r.data.user.name,'Nom corrigé');
 r=await req('/account/export',{cookie:u.cookie});assert.equal(r.data.profile.email,'private-platform@example.org');assert.equal(r.data.profile.password_hash,undefined);assert.equal(r.headers.get('cache-control'),'no-store');
 const second=await req('/auth/login',{method:'POST',body:{email:u.user.email,password}});assert.equal(second.status,200);
 r=await req('/account/password',{method:'POST',cookie:u.cookie,body:{currentPassword:'faux',newPassword:'NouveauMotDePasse2026!'}});assert.equal(r.status,401);
 assert.equal((await req('/auth/me',{cookie:u.cookie})).data.user.id,u.user.id);
 r=await req('/account/password',{method:'POST',cookie:u.cookie,body:{currentPassword:password,newPassword:'NouveauMotDePasse2026!'}});assert.equal(r.status,200);
 assert.equal((await req('/auth/me',{cookie:u.cookie})).data.user,null);assert.equal((await req('/auth/me',{cookie:second.cookie})).data.user,null);
 assert.equal((await req('/auth/login',{method:'POST',body:{email:u.user.email,password}})).status,401);
 const login=await req('/auth/login',{method:'POST',body:{email:u.user.email,password:'NouveauMotDePasse2026!'}});assert.equal(login.status,200);
 assert.equal((await req('/account',{method:'DELETE',cookie:login.cookie,body:{password:'incorrect',confirmation:'SUPPRIMER'}})).status,401);
 assert.equal((await req('/account',{method:'DELETE',cookie:login.cookie,body:{password:'NouveauMotDePasse2026!',confirmation:'non'}})).status,400);
 assert.equal((await req('/account',{method:'DELETE',cookie:login.cookie,body:{password:'NouveauMotDePasse2026!',confirmation:'SUPPRIMER'}})).status,200);
 assert.equal((await req('/auth/me',{cookie:login.cookie})).data.user,null);assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE id=?').get(u.user.id).n,0);
});

test('le dernier administrateur et les données de groupes sont protégés',async()=>{
 const admin=await req('/auth/login',{method:'POST',body:{email:'admin-platform@example.org',password}});assert.equal(admin.status,200);
 assert.equal((await req('/account',{method:'DELETE',cookie:admin.cookie,body:{password,confirmation:'SUPPRIMER'}})).status,409);
 const teacher=await register('delete-teacher@example.org','Professeur test');
 db.prepare("UPDATE users SET role='teacher' WHERE id=?").run(teacher.user.id);
 const student=await register('delete-member@example.org','Membre test');
 const group=await req('/groups',{method:'POST',cookie:teacher.cookie,body:{name:'Groupe éphémère'}});
 await req('/groups/join',{method:'POST',cookie:student.cookie,body:{code:group.data.invitationCode}});
 assert.equal((await req('/account',{method:'DELETE',cookie:teacher.cookie,body:{password,confirmation:'SUPPRIMER'},headers:{Origin:'https://evil.example'}})).status,403);
 assert.equal((await req('/account',{method:'DELETE',cookie:teacher.cookie,body:{password,confirmation:'SUPPRIMER'}})).status,200);
 assert.equal((await req('/groups',{cookie:student.cookie})).data.length,0);
 assert.equal(db.prepare('SELECT count(*) AS n FROM users WHERE id=?').get(student.user.id).n,1);
});
