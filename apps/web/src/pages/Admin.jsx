import React,{useState,useEffect,useCallback} from 'react';
import {Link} from 'react-router-dom';
import {useApp} from '../lib/store.jsx';
import {get,patch} from '../lib/api.js';
import {PageHeader,Notice,EmptyState,Spinner} from '../components/ui.jsx';
function UserRow({item,current,onSave,busy}){
 const [role,setRole]=useState(item.role);useEffect(()=>setRole(item.role),[item.role]);
 return <tr><td>{item.name}</td><td>{item.email}</td><td><select aria-label={`Rôle de ${item.name}`} value={role} disabled={item.id===current||busy} onChange={e=>setRole(e.target.value)}><option value="student">Étudiant</option><option value="teacher">Enseignant</option><option value="admin">Administrateur</option></select></td><td><button className="btn small secondary" disabled={item.id===current||role===item.role||busy} onClick={()=>onSave(item,role)}>Enregistrer</button></td></tr>;
}
export default function Admin(){
 const {user,notify}=useApp(),[query,setQuery]=useState(''),[search,setSearch]=useState(''),[offset,setOffset]=useState(0),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const refresh=useCallback(()=>get(`/admin/users?q=${encodeURIComponent(search)}&offset=${offset}`).then(setData),[search,offset]);
 useEffect(()=>{if(user?.role==='admin')refresh().catch(e=>setError(e.message));},[user,refresh]);
 if(!user)return <EmptyState title="Connecte-toi"><Link to="/connexion" className="btn primary">Se connecter</Link></EmptyState>;
 if(user.role!=='admin')return <Notice type="warning">Cette page est réservée aux administrateurs.</Notice>;
 const save=async(item,role)=>{if(!window.confirm(`Attribuer le rôle ${role} à ${item.name} ?`))return;setBusy(true);setError('');try{await patch(`/admin/users/${item.id}/role`,{role});await refresh();notify('Rôle mis à jour.');}catch(e){setError(e.message);}finally{setBusy(false);}};
 return <div><PageHeader eyebrow="ADMINISTRATION" title="Gestion des rôles" description="Attribue les rôles enseignant ou administrateur aux comptes de confiance."/><Notice type="warning">Un enseignant gère ses propres groupes et voit le suivi de leurs membres. Un administrateur peut modifier les rôles : réserve cet accès aux personnes autorisées. Les comptes étudiants inscrits à un groupe doivent le quitter avant changement de rôle.</Notice>{error&&<Notice type="warning">{error}</Notice>}<section className="panel"><form onSubmit={e=>{e.preventDefault();setOffset(0);setSearch(query);}}><label>Rechercher un compte<input value={query} maxLength={100} onChange={e=>setQuery(e.target.value)} placeholder="Nom ou e-mail"/></label><button className="btn secondary">Rechercher</button></form>{!data?<Spinner/>:<><div className="table-scroll"><table><thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Action</th></tr></thead><tbody>{data.users.map(u=><UserRow key={u.id} item={u} current={user.id} onSave={save} busy={busy}/>)}</tbody></table></div>{!data.users.length&&<p>Aucun compte trouvé.</p>}<div className="button-row"><button className="btn secondary" disabled={!offset||busy} onClick={()=>setOffset(Math.max(0,offset-50))}>Précédent</button><button className="btn secondary" disabled={!data.hasMore||busy} onClick={()=>setOffset(offset+50)}>Suivant</button></div></>}</section></div>;
}
