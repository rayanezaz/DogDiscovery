import React, { useEffect, useState } from 'react';
import { Plus, MapPin, LogOut, ArrowUpRight, Trash2 } from 'lucide-react';
import { AdoptionDashboard } from './AdoptionDashboard';
import { api } from './api';
import { useStore } from './store';
import { Button, DogCard, Empty, Loading, Field, ImageUpload, Photo, Modal } from './components';

export function Profile({ onOpen,onEdit,onCreate, workspace = false, section = 'listings' }) {
  const { user,setUser,ready,version,refresh,notify,setAuthOpen,signOut }=useStore();
  const tab=workspace?(section==='applications'?'applications':'listings'):'settings'; const [dogs,setDogs]=useState([]);const [applications,setApplications]=useState([]);
  const [loadError,setLoadError]=useState('');
  const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const [avatar,setAvatar]=useState([]); const [remove,setRemove]=useState(null); const [confirmAccept,setConfirmAccept]=useState(null);
  useEffect(()=>{setAvatar(user?.avatar?[user.avatar]:[]);},[user]);
  useEffect(()=>{
    if(!user || !workspace){setLoading(false);return;}
    let active=true; setLoading(true);setLoadError('');
    Promise.all([api('/dogs?mine=true'),api('/adoptions')]).then(([d,a])=>{if(active){setDogs(d.dogs);setApplications(a.adoptions);}}).catch(e=>{if(active)setLoadError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[user,version,workspace]);
  if(!ready) return <Loading/>;
  if(!user) return <main className="wrap account-page"><Empty title="Make yourself at home." action={<Button onClick={()=>setAuthOpen(true)}>Sign in or create an account <ArrowUpRight size={17}/></Button>}>{workspace?'Sign in to manage listings and follow your adoption requests.':'Sign in to update your photo, location, and profile.'}</Empty></main>;
  async function decide(id,status){setBusy(true);try{await api(`/adoptions/${id}`,{method:'PATCH',body:{status}});refresh();setConfirmAccept(null);notify(status==='accepted'?'A forever home, found. The listing and applications are updated.':'Application updated.');return true;}catch(e){notify(e.message,true);}finally{setBusy(false);}}
  async function deleteDog(){setBusy(true);try{await api(`/dogs/${remove.id}`,{method:'DELETE'});refresh();setRemove(null);notify('Listing deleted.');}catch(e){notify(e.message,true);}finally{setBusy(false);}}
  async function updateProfile(e){e.preventDefault();setBusy(true);setError('');try{const body={...Object.fromEntries(new FormData(e.currentTarget)),avatar:avatar[0]||null};const data=await api('/profile',{method:'PATCH',body});setUser(data.user);refresh();notify('Your profile is looking good.');}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <main className={`wrap account-page ${workspace?'adoptions-page':'profile-settings-page'}`}>{workspace?<div className="section-heading"><div><div className="eyebrow">THE NEXT CHAPTER</div><h1>Listings &amp; adoptions.</h1><p>Manage your dogs and follow every adoption request in one place.</p></div></div>:<div className="profile-heading"><div className="avatar">{user.avatar?<Photo src={user.avatar} alt={user.name}/>:user.name.slice(0,1)}</div><div><div className="eyebrow">YOUR LITTLE CORNER</div><h1>Hello, {user.name.split(' ')[0]}.</h1><p><MapPin size={15}/>{user.location || 'A dog person, somewhere wonderful'}</p></div><button className="text-link signout" onClick={signOut}><LogOut size={16}/> Sign out</button></div>}
    {workspace && <nav className="account-tabs" aria-label="Adoption sections">{[['listings','My listings'],['applications','Adoption requests']].map(([key,label])=><a key={key} href={`#/adoptions/${key}`} aria-current={tab===key?'page':undefined} className={tab===key?'active':''}>{label}{key==='applications' && applications.filter(x=>x.status==='pending').length>0 && <b>{applications.filter(x=>x.status==='pending').length}</b>}</a>)}</nav>}

    {error && <p role="alert" className="form-error">{error}</p>}
    {workspace && loadError && <Empty title="We couldn’t load your dashboard." action={<Button onClick={refresh}>Try again</Button>}>{loadError}</Empty>}
    {!loadError && tab==='listings' && <><div className="page-subheading"><div><h2>Good dogs. Great stories.</h2><p>Keep your listings up to date and help the right people find them.</p></div><Button onClick={onCreate}><Plus size={17}/> List a dog</Button></div>{loading?<Loading/>:dogs.length?<div className="dog-grid">{dogs.map(dog=><div key={dog.id}><DogCard dog={dog} onOpen={onOpen} onEdit={dog.status==='adopted'?undefined:onEdit}/>{dog.status!=='adopted' && <button className="delete-link" onClick={()=>setRemove(dog)}><Trash2 size={13}/> Delete listing</button>}</div>)}</div>:<Empty title="A new beginning starts with a story." action={<Button onClick={onCreate}><Plus size={17}/> Create your first listing</Button>}>Add photos, share their personality, and help a dog find their people.</Empty>}</>}
    {!loadError && tab==='applications' && (loading?<Loading/>:<AdoptionDashboard applications={applications} dogs={dogs} user={user} onOpen={onOpen} onAccept={setConfirmAccept} onDecide={decide} busy={busy} notify={notify}/>)}
    {tab==='settings' && <form className="form-stack settings-form" onSubmit={updateProfile}><h2>A little about you.</h2><ImageUpload images={avatar} onChange={setAvatar} single/><div className="form-grid"><Field label="Name" name="name" defaultValue={user.name} required minLength={2} maxLength={80}/><Field label="Location" name="location" defaultValue={user.location} placeholder="City, state" maxLength={100}/></div><Field label="Email address" value={user.email} disabled/><Field label="Your story"><textarea name="bio" rows={4} defaultValue={user.bio} maxLength={1000} placeholder="Your favorite adventures, your home, and what makes you a dog person…"/></Field><Button loading={busy}>Save profile</Button></form>}
    {remove && <Modal title={`Delete ${remove.name}’s listing?`} onClose={()=>setRemove(null)}><p>This will also remove saved references, applications, and conversations for this listing. To keep those records, edit the listing and pause it instead.</p><div className="form-actions"><Button className="danger" loading={busy} onClick={deleteDog}>Delete listing</Button><button className="text-link" onClick={()=>setRemove(null)}>Keep listing</button></div></Modal>}
    {confirmAccept && <Modal title={`A forever home for ${confirmAccept.dog_name}?`} onClose={()=>setConfirmAccept(null)}><p>Accepting {confirmAccept.applicant_name}’s request marks this dog as adopted and closes all other pending applications. The adoption is kept as a permanent record.</p><div className="form-actions"><Button loading={busy} onClick={()=>decide(confirmAccept.id,'accepted')}>Confirm adoption</Button><button className="text-link" onClick={()=>setConfirmAccept(null)}>Not yet</button></div></Modal>}
  </main>;
}
