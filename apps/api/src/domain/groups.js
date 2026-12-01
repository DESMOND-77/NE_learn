import {randomBytes, randomUUID, createHash} from 'node:crypto';
import {HttpError} from '../middleware/security.js';
import {audit} from '../infrastructure/database.js';
const hash = value => createHash('sha256').update(value).digest('hex');
const newCode = () => randomBytes(32).toString('base64url');
const now = () => new Date().toISOString();
const teacher = user => user.role==='teacher' || user.role==='admin';

export function createGroupsService(db,catalog) {
  const courseMap=new Map(catalog.courses.map(c=>[c.id,c]));
  const labMap=new Map(catalog.labs.map(l=>[l.id,l]));
  const quizMap=new Map(catalog.quizzes.map(q=>[q.id,q]));
  function groupFor(user,id,ownerOnly=false) {
    const row=db.prepare('SELECT g.id,g.name,g.owner_id,g.created_at,u.name AS owner_name FROM learning_groups g JOIN users u ON u.id=g.owner_id WHERE g.id=?').get(id);
    const owns=row && row.owner_id===user.id && teacher(user);
    const member=row && db.prepare('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?').get(id,user.id);
    if(!row || (!owns && (ownerOnly || !member))) throw new HttpError(404,'Groupe introuvable.');
    return {row,owns:!!owns};
  }
  function resource(type,id){return type==='course'?courseMap.get(id):type==='lab'?labMap.get(id):type==='quiz'?quizMap.get(id):null;}
  function progress(userId,a){
    const r=resource(a.type,a.resource_id);
    if (!r) return {completed:false,available:false};
    if(a.type==='quiz'){const best=db.prepare('SELECT MAX(percent) AS best FROM quiz_attempts WHERE user_id=? AND quiz_id=?').get(userId,r.id).best;return {completed:best!==null&&best>=(r.passingPercent??70),available:true};}
    if(a.type==='lab') return {completed:!!db.prepare('SELECT 1 FROM lab_progress WHERE user_id=? AND lab_id=? AND completed_at IS NOT NULL').get(userId,r.id),available:true};
    const done=new Set(db.prepare('SELECT lesson_id FROM lesson_progress WHERE user_id=? AND course_id=?').all(userId,r.id).map(x=>x.lesson_id));
    return {completed:r.lessons.every(l=>done.has(l.id)),available:true,lessonsDone:r.lessons.filter(l=>done.has(l.id)).length,lessonsTotal:r.lessons.length};
  }
  return {
    list(user){
      return db.prepare(`SELECT g.id,g.name,g.owner_id,g.created_at,u.name AS owner_name,
          (SELECT count(*) FROM group_members m WHERE m.group_id=g.id) AS member_count
        FROM learning_groups g JOIN users u ON u.id=g.owner_id
        WHERE (g.owner_id=? AND ?=1) OR EXISTS (SELECT 1 FROM group_members m WHERE m.group_id=g.id AND m.user_id=?)
        ORDER BY g.created_at DESC`).all(user.id,teacher(user)?1:0,user.id).map(g=>({id:g.id,name:g.name,ownerName:g.owner_name,createdAt:g.created_at,memberCount:g.member_count,role:g.owner_id===user.id?'owner':'member'}));
    },
    create(user,name,ip){
      if(!teacher(user))throw new HttpError(403,'Rôle enseignant ou administrateur requis.');
      if(typeof name!=='string'||name.trim().length<2||name.trim().length>100)throw new HttpError(400,'Le nom du groupe doit contenir entre 2 et 100 caractères.');
      if(db.prepare('SELECT count(*) AS n FROM learning_groups WHERE owner_id=?').get(user.id).n>=100)throw new HttpError(400,'Limite de groupes atteinte.');
      const id=randomUUID(),code=newCode();
      db.prepare('INSERT INTO learning_groups(id,name,owner_id,invitation_hash,created_at) VALUES(?,?,?,?,?)').run(id,name.trim(),user.id,hash(code),now());
      audit(db,'group.created',{userId:user.id,ip,detail:id});
      return {group:{id,name:name.trim()},invitationCode:code};
    },
    rotate(user,id,ip){groupFor(user,id,true);const code=newCode();db.prepare('UPDATE learning_groups SET invitation_hash=? WHERE id=?').run(hash(code),id);audit(db,'group.invitation_rotated',{userId:user.id,ip,detail:id});return {invitationCode:code};},
    join(user,code,ip){
      if(user.role!=='student')throw new HttpError(403,'Seuls les comptes étudiants peuvent rejoindre un groupe.');
      if(typeof code!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(code.trim()))throw new HttpError(400,'Code d’invitation invalide.');
      const group=db.prepare('SELECT id,name FROM learning_groups WHERE invitation_hash=?').get(hash(code.trim()));
      if(!group)throw new HttpError(404,'Code d’invitation invalide ou expiré.');
      if(db.prepare('SELECT 1 FROM group_members WHERE group_id=? AND user_id=?').get(group.id,user.id))return {group,joined:false};
      if(db.prepare('SELECT count(*) AS n FROM group_members WHERE group_id=?').get(group.id).n>=500)throw new HttpError(400,'Ce groupe a atteint sa capacité.');
      db.prepare('INSERT INTO group_members(group_id,user_id,joined_at) VALUES(?,?,?)').run(group.id,user.id,now());
      audit(db,'group.joined',{userId:user.id,ip,detail:group.id});return {group,joined:true};
    },
    detail(user,id){
      const {row,owns}=groupFor(user,id);
      const rows=db.prepare('SELECT id,type,resource_id,created_at FROM group_assignments WHERE group_id=? ORDER BY created_at,id').all(id);
      const assignments=rows.map(a=>({id:a.id,type:a.type,resourceId:a.resource_id,title:resource(a.type,a.resource_id)?.title||'Ressource indisponible',createdAt:a.created_at,...(!owns?progress(user.id,a):{})}));
      const members=owns?db.prepare(`SELECT u.id,u.name,u.email,m.joined_at FROM group_members m JOIN users u ON u.id=m.user_id WHERE m.group_id=? ORDER BY u.name`).all(id).map(m=>({id:m.id,name:m.name,email:m.email,joinedAt:m.joined_at,completed:rows.filter(a=>progress(m.id,a).completed).length,total:rows.length})):undefined;
      return {group:{id:row.id,name:row.name,ownerName:row.owner_name,role:owns?'owner':'member',createdAt:row.created_at},assignments,...(owns?{members}:{})};
    },
    assign(user,id,type,resourceId,ip){
      groupFor(user,id,true);
      if(!['course','lab','quiz'].includes(type)||typeof resourceId!=='string'||!resource(type,resourceId))throw new HttpError(400,'Ressource pédagogique introuvable.');
      if(db.prepare('SELECT count(*) AS n FROM group_assignments WHERE group_id=?').get(id).n>=100)throw new HttpError(400,'Limite de ressources du groupe atteinte.');
      if(db.prepare('SELECT 1 FROM group_assignments WHERE group_id=? AND type=? AND resource_id=?').get(id,type,resourceId))throw new HttpError(409,'Cette ressource est déjà affectée.');
      const assignmentId=randomUUID();db.prepare('INSERT INTO group_assignments(id,group_id,type,resource_id,created_at) VALUES(?,?,?,?,?)').run(assignmentId,id,type,resourceId,now());
      audit(db,'group.assignment_added',{userId:user.id,ip,detail:`${id}:${type}:${resourceId}`});return {id:assignmentId};
    },
    unassign(user,id,assignmentId,ip){groupFor(user,id,true);const r=db.prepare('DELETE FROM group_assignments WHERE id=? AND group_id=?').run(assignmentId,id);if(!r.changes)throw new HttpError(404,'Ressource introuvable.');audit(db,'group.assignment_removed',{userId:user.id,ip,detail:id});return {ok:true};},
    removeMember(user,id,memberId,ip){groupFor(user,id,true);const r=db.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').run(id,memberId);if(!r.changes)throw new HttpError(404,'Membre introuvable.');audit(db,'group.member_removed',{userId:user.id,ip,detail:id});return {ok:true};},
    leave(user,id,ip){groupFor(user,id);const r=db.prepare('DELETE FROM group_members WHERE group_id=? AND user_id=?').run(id,user.id);if(!r.changes)throw new HttpError(400,'Le responsable ne peut pas quitter son groupe.');audit(db,'group.left',{userId:user.id,ip,detail:id});return {ok:true};},
    delete(user,id,ip){groupFor(user,id,true);db.prepare('DELETE FROM learning_groups WHERE id=?').run(id);audit(db,'group.deleted',{userId:user.id,ip,detail:id});return {ok:true};}
  };
}
