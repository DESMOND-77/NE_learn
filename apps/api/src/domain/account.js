import { audit } from '../infrastructure/database.js';
import { HttpError } from '../middleware/security.js';

export function createAccountService(db,auth){
  return {
    profile(user,name,ip){
      if(typeof name!=='string'||name.trim().length<2||name.trim().length>60)throw new HttpError(400,'Le nom doit contenir entre 2 et 60 caractères.');
      db.prepare('UPDATE users SET name=? WHERE id=?').run(name.trim(),user.id);
      audit(db,'profile.name_changed',{userId:user.id,ip});
      return {user:auth.publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id))};
    },
    async password(user,currentPassword,newPassword,ip){
      const expectedHash=await auth.verifyCurrentPassword(user.id,currentPassword);
      await auth.changePassword(user.id,newPassword,ip,expectedHash);
      return {ok:true};
    },
    export(user){
      const all=(sql)=>db.prepare(sql).all(user.id);
      return {exportedAt:new Date().toISOString(),profile:user,
        lessons:all('SELECT course_id AS courseId,lesson_id AS lessonId,completed_at AS completedAt FROM lesson_progress WHERE user_id=?'),
        labs:all('SELECT lab_id AS labId,checklist,completed_at AS completedAt FROM lab_progress WHERE user_id=?').map(l=>({...l,checklist:JSON.parse(l.checklist)})),
        quizAttempts:all('SELECT id,quiz_id AS quizId,score,total,percent,by_topic AS byTopic,details,created_at AS createdAt FROM quiz_attempts WHERE user_id=?').map(a=>({...a,byTopic:JSON.parse(a.byTopic),details:JSON.parse(a.details)})),
        groups:all('SELECT g.id,g.name,m.joined_at AS joinedAt FROM group_members m JOIN learning_groups g ON g.id=m.group_id WHERE m.user_id=?'),
        ownedGroups:all('SELECT id,name,created_at AS createdAt FROM learning_groups WHERE owner_id=?')};
    },
    async delete(user,password,confirmation,ip){
      if(confirmation!=='SUPPRIMER')throw new HttpError(400,'Saisis SUPPRIMER pour confirmer.');
      const expectedHash=await auth.verifyCurrentPassword(user.id,password);
      db.exec('BEGIN IMMEDIATE');
      try {
        const current=db.prepare('SELECT role,password_hash FROM users WHERE id=?').get(user.id);
        if(!current || current.password_hash!==expectedHash)throw new HttpError(401,'La session a changé, reconnecte-toi.');
        if(current.role==='admin' && db.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").get().n<=1)throw new HttpError(409,'Le dernier administrateur ne peut pas supprimer son compte.');
        // Les références personnelles des anciens événements sont anonymisées ; les données liées sont effacées par cascade.
        db.prepare('UPDATE audit_events SET user_id=NULL,ip=NULL,detail=NULL WHERE user_id=?').run(user.id);
        db.prepare("UPDATE audit_events SET detail=NULL WHERE event='admin.role_changed' AND detail LIKE ?").run(`${user.id}:%`);
        db.prepare('DELETE FROM users WHERE id=?').run(user.id);
        audit(db,'account.deleted',{ip:null});
        db.exec('COMMIT');
      } catch(e){db.exec('ROLLBACK');throw e;}
      return {ok:true};
    },
    users(actor,query='',offset=0){
      if(actor.role!=='admin')throw new HttpError(403,'Accès administrateur requis.');
      if(typeof query!=='string'||query.length>100||!Number.isInteger(offset)||offset<0||offset>100000)throw new HttpError(400,'Recherche invalide.');
      const rows=db.prepare(`SELECT id,name,email,role,academic_level,created_at FROM users
        WHERE instr(lower(email),lower(?))>0 OR instr(lower(name),lower(?))>0 ORDER BY created_at DESC,id LIMIT 51 OFFSET ?`).all(query.trim(),query.trim(),offset);
      return {users:rows.slice(0,50).map(auth.publicUser),offset,hasMore:rows.length>50};
    },
    setRole(actor,targetId,role,ip){
      if(actor.role!=='admin')throw new HttpError(403,'Accès administrateur requis.');
      if(!['student','teacher','admin'].includes(role))throw new HttpError(400,'Rôle invalide.');
      if(targetId===actor.id)throw new HttpError(400,'Impossible de modifier son propre rôle.');
      db.exec('BEGIN IMMEDIATE');
      try {
        const target=db.prepare('SELECT * FROM users WHERE id=?').get(targetId);
        if(!target)throw new HttpError(404,'Compte introuvable.');
        if(target.role==='admin'&&role!=='admin'&&db.prepare("SELECT count(*) AS n FROM users WHERE role='admin'").get().n<=1)throw new HttpError(409,'Au moins un administrateur est requis.');
        if(role==='student'&&db.prepare('SELECT 1 FROM learning_groups WHERE owner_id=? LIMIT 1').get(targetId))throw new HttpError(409,'Supprime d’abord les groupes de ce responsable.');
        if(role!=='student'&&db.prepare('SELECT 1 FROM group_members WHERE user_id=? LIMIT 1').get(targetId))throw new HttpError(409,'Ce compte doit d’abord quitter ses groupes étudiants.');
        db.prepare('UPDATE users SET role=? WHERE id=?').run(role,targetId);
        audit(db,'admin.role_changed',{userId:actor.id,ip,detail:`${targetId}:${target.role}->${role}`});
        db.exec('COMMIT');return {user:auth.publicUser({...target,role})};
      }catch(e){db.exec('ROLLBACK');throw e;}
    }
  };
}
