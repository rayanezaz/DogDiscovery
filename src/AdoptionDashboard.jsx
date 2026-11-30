import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { api } from './api';
import { Button, Empty, Photo, Modal, Field } from './components';

const statuses = {
  pending: ['Pending', 'Your application is waiting for review.', 'Review the introduction and message the applicant before deciding.'],
  accepted: ['Accepted', 'Your application was accepted. Message the owner to arrange next steps.', 'You accepted this application. Message the adopter to arrange next steps.'],
  rejected: ['Declined', 'This application wasn’t selected. You can keep exploring other dogs.', 'This request was declined or closed when another adoption was accepted.'],
  withdrawn: ['Withdrawn', 'You withdrew this application.', 'The applicant withdrew this request.'],
};
const dateLabel = value => new Date(value.replace(' ', 'T') + 'Z').toLocaleDateString(undefined, {month:'short',day:'numeric',year:'numeric'});

export function AdoptionDashboard({ applications, dogs, user, onOpen, onAccept, onDecide, busy, notify }) {
  const [view,setView] = useState(()=>applications.some(a=>a.applicant_id===user.id)?'sent':dogs.length?'received':'sent');
  const [filter,setFilter] = useState('all');
  const [message,setMessage] = useState(null);
  const [sending,setSending] = useState(false);
  const [messageError,setMessageError] = useState('');
  const [confirm,setConfirm] = useState(null);
  const incoming = applications.filter(a=>a.owner_id===user.id);
  const sent = applications.filter(a=>a.applicant_id===user.id);
  // Owners start on incoming requests; people with both roles can switch explicitly.
  const effectiveView = view;
  const list = effectiveView==='received' ? incoming : sent;
  const matches = (a,key) => key==='all' || (key==='past' ? ['rejected','withdrawn'].includes(a.status) : a.status===key);
  const visible = list.filter(a=>matches(a,filter));
  const groups = effectiveView==='received' ? [...new Set(visible.map(a=>a.dog_id))].map(id=>({id,name:visible.find(a=>a.dog_id===id).dog_name,items:visible.filter(a=>a.dog_id===id)})) : [{id:'sent',items:visible}];
  async function send(e) {
    e.preventDefault();setSending(true);setMessageError('');
    try {
      const result=await api(`/adoptions/${message.id}/conversation`,{method:'POST',body:{body:new FormData(e.currentTarget).get('body')}});
      setMessage(null);location.hash=`/messages/${result.conversation.id}`;notify('Message sent.');
    } catch(e) {setMessageError(e.message);} finally {setSending(false);}
  }
  return <section className="adoption-dashboard" aria-label="Adoption dashboard">
    <div className="page-subheading"><div><h2>A step closer to home.</h2><p>Follow your applications and help your dogs find their people.</p></div></div>
    <div className="adoption-summary">
      {[['Your pending applications',sent.filter(a=>a.status==='pending').length],['Your accepted applications',sent.filter(a=>a.status==='accepted').length],['Requests awaiting review',incoming.filter(a=>a.status==='pending').length],['Available dogs',dogs.filter(d=>d.status==='available').length]].map(([label,count])=><div key={label}><strong>{count}</strong><span>{label}</span></div>)}
    </div>
    <div className="adoption-views" aria-label="Application direction">{[['sent','My applications',sent.length],['received','Incoming requests',incoming.length]].map(([key,label,count])=><button key={key} aria-pressed={effectiveView===key} onClick={()=>{setView(key);setFilter('all');}}>{label} <span>{count}</span></button>)}</div>
    <div className="adoption-filters" aria-label="Filter applications">{[['all','All'],['pending','Pending'],['accepted','Accepted'],['past','Past applications']].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label} <span>{list.filter(a=>matches(a,key)).length}</span></button>)}</div>
    <p className="adoption-count" role="status">{visible.length} {visible.length===1?'application':'applications'} shown</p>
    {!visible.length ? <Empty title={list.length?'No applications in this view.':effectiveView==='received'?'No requests yet.':'Your journey is just beginning.'} action={list.length?<button className="button secondary" onClick={()=>setFilter('all')}>Show all applications</button>:effectiveView==='sent'?<a href="#/" className="button">Discover dogs <ArrowUpRight size={17}/></a>:null}>{list.length?'Choose another status to see your other applications.':effectiveView==='received'?'Requests for your dogs will appear here, grouped by listing.':'Find a dog you connect with and send an introduction. You can follow its progress here.'}</Empty> : groups.map(group=><section key={group.id} className="adoption-group" aria-label={group.name?`Requests for ${group.name}`:'Your applications'}>
      {group.name && <div className="adoption-group-heading"><h3>{group.name}</h3><span>{group.items.length} {group.items.length===1?'request':'requests'}</span></div>}
      <div className="application-list">{group.items.map(a=>{
        const owner=a.owner_id===user.id;const status=statuses[a.status];
        return <article key={a.id} className="application"><Photo src={a.image} alt={a.dog_name}/><div className="application-body">
          <span className={`status-pill ${a.status}`}>{status[0]}</span><h3>{owner?`${a.applicant_name} would love to meet ${a.dog_name}`:`Your introduction to ${a.dog_name}`}</h3>
          <p className="application-next">{status[owner?2:1]}</p><small>Submitted {dateLabel(a.created_at)}</small>
          <details className="application-introduction"><summary>{owner?'Read introduction':'Your original introduction'}</summary><p>{a.note}</p></details>
          <div className="form-actions"><button className="text-link" onClick={()=>onOpen(a.dog_id)}>View {a.dog_name}<ArrowUpRight size={15}/></button><Button className="secondary" onClick={()=>{setMessage(a);setMessageError('');}}>{owner?'Message applicant':'Message owner'}</Button>
          {a.status==='pending' && (owner?<><Button disabled={busy} onClick={()=>onAccept(a)}>Accept adoption</Button><button className="text-link" disabled={busy} onClick={()=>setConfirm({application:a,status:'rejected'})}>Decline</button></>:<button className="text-link" disabled={busy} onClick={()=>setConfirm({application:a,status:'withdrawn'})}>Withdraw request</button>)}</div>
        </div></article>;
      })}</div>
    </section>)}
    {message && <Modal title={message.owner_id===user.id?`Message ${message.applicant_name}`:`Message ${message.dog_name}’s owner`} onClose={()=>{if(!sending)setMessage(null);}}><form className="form-stack" onSubmit={send}><Field label={`Your message about ${message.dog_name}`}><textarea name="body" rows={4} required minLength={1} maxLength={2000} placeholder="Ask a question or arrange next steps…"/></Field>{messageError && <p className="form-error" role="alert">{messageError}</p>}<Button loading={sending}>Send message</Button></form></Modal>}
    {confirm && <Modal title={confirm.status==='withdrawn'?'Withdraw your application?':'Decline this request?'} onClose={()=>{if(!busy)setConfirm(null);}}><p>{confirm.status==='withdrawn'?'This closes your application. You won’t be able to submit another application for this dog.':'The applicant will see this request as declined. This decision cannot be undone here.'}</p><div className="form-actions"><Button loading={busy} onClick={async()=>{if(await onDecide(confirm.application.id,confirm.status))setConfirm(null);}}>{confirm.status==='withdrawn'?'Confirm withdrawal':'Confirm decline'}</Button><button className="text-link" disabled={busy} onClick={()=>setConfirm(null)}>Keep pending</button></div></Modal>}
  </section>;
}
