import React, { useEffect, useRef, useState } from 'react';
import { Send, MessageCircle, ArrowLeft, ArrowDown } from 'lucide-react';
import { api } from './api';
import { useStore } from './store';
import { Button, Empty, Photo, Loading } from './components';
const date = value => new Date(value.replace(' ','T')+'Z');
const timestamp = value => date(value).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});

export function Messages({ selected,onOpen }) {
  const { user,ready,setAuthOpen,notify,inbox,refreshInbox }=useStore();
  const {conversations}=inbox;
  const [messages,setMessages]=useState([]);
  const [drafts,setDrafts]=useState({});
  const [loading,setLoading]=useState(Boolean(selected));
  const [sending,setSending]=useState(null);
  const [error,setError]=useState('');
  const [retry,setRetry]=useState(0);
  const [newReplies,setNewReplies]=useState(false);
  const feed=useRef(null), end=useRef(null), nearBottom=useRef(true), lastRead=useRef(0), generation=useRef(0);
  const current=conversations.find(c=>c.id===Number(selected));
  const draftKey=`${user?.id}:${selected}`;
  const text=drafts[draftKey]||'';

  async function markRead(last,token=generation.current) {
    if(!last || last<=lastRead.current || !nearBottom.current || document.visibilityState!=='visible')return;
    const previous=lastRead.current;lastRead.current=last;
    try {await api(`/conversations/${selected}/read`,{method:'POST',body:{message_id:last}});if(generation.current===token)refreshInbox();}
    catch {if(generation.current===token)lastRead.current=previous;}
  }
  useEffect(()=>{
    const token=++generation.current;
    let active=true,running=false,latest=0;
    setMessages([]);setError('');setLoading(Boolean(selected));setNewReplies(false);nearBottom.current=true;lastRead.current=0;
    if(!user || !selected){setLoading(false);return;}
    async function load(){
      if(running || document.visibilityState!=='visible')return;
      running=true;
      try {
        const result=await api(`/conversations/${selected}/messages`);
        if(!active)return;
        const last=result.messages.at(-1)?.id||0;
        if(last!==latest){
          setMessages(result.messages);
          if(!nearBottom.current && latest)setNewReplies(true);
          latest=last;
        }
        setError('');await markRead(last,token);
      }catch(e){if(active)setError(e.message);}finally{if(active)setLoading(false);running=false;}
    }
    load();const timer=setInterval(load,3000);
    document.addEventListener('visibilitychange',load);window.addEventListener('online',load);
    return()=>{active=false;generation.current++;clearInterval(timer);document.removeEventListener('visibilitychange',load);window.removeEventListener('online',load);};
  },[user?.id,selected,retry]);
  useEffect(()=>{if(nearBottom.current)end.current?.scrollIntoView({block:'nearest'});},[messages]);
  function scrollToLatest(){nearBottom.current=true;setNewReplies(false);end.current?.scrollIntoView({block:'nearest'});markRead(messages.at(-1)?.id);}
  async function send(e){
    e.preventDefault();if(!text.trim()||!current||sending)return;
    const target=selected, key=draftKey, token=generation.current, body=text;
    setSending(key);
    try {
      await api(`/conversations/${target}/messages`,{method:'POST',body:{body}});
      setDrafts(prev=>({...prev,[key]:prev[key]===body?'':prev[key]}));refreshInbox();
      if(generation.current===token){nearBottom.current=true;setRetry(x=>x+1);}
    }catch(e){notify(e.message,true);}finally{setSending(null);}
  }
  if(!ready)return <Loading/>;
  return <main className="wrap messages-page"><div className="section-heading"><div><div className="eyebrow">A GOOD CONNECTION STARTS WITH HELLO</div><h1>Your conversations.</h1><p>Talk with adopters and carers. Messages update automatically while you’re here.</p></div><MessageCircle className="heading-paw" size={40}/></div>
    {!user?<Empty title="Say hello to a new beginning." action={<Button onClick={()=>setAuthOpen(true)}>Sign in to your messages</Button>}>Your private conversations with adopters and carers live here.</Empty>:<>
      {inbox.error && <div className="message-sync-error" role="status"><span>{inbox.error}</span><button className="text-link" onClick={refreshInbox}>Retry inbox</button></div>}
      {inbox.loading?<Loading/>:conversations.length || selected?<div className={`inbox ${selected?'has-selection':''}`}>
        <aside className="conversation-list" aria-label="Conversations">{conversations.map(c=><a href={`#/messages/${c.id}`} key={c.id} aria-current={c.id===Number(selected)?'page':undefined} className={`${c.id===Number(selected)?'active':''} ${c.unread_count?'unread':''}`}><Photo src={c.image} alt={c.dog_name}/><div className="conversation-preview"><div className="conversation-preview-title"><strong>{c.participant}</strong>{c.unread_count>0 && <b className="unread-badge" aria-label={`${c.unread_count} unread messages`}>{c.unread_count>99?'99+':c.unread_count}</b>}</div><span>About {c.dog_name}</span><p>{c.last_sender_id===user.id?'You: ':''}{c.last_message || 'Start the conversation'}</p>{c.last_message_at && <time dateTime={date(c.last_message_at).toISOString()}>{timestamp(c.last_message_at)}</time>}</div></a>)}</aside>
        <section className="conversation" aria-label="Selected conversation">{selected?<>
          <header><a href="#/messages" className="mobile-back" aria-label="Back to conversations"><ArrowLeft size={20}/></a>{current && <><Photo src={current.image} alt={current.dog_name}/><div><strong>{current.participant}</strong><button onClick={()=>onOpen(current.dog_id)}>About {current.dog_name} ↗</button></div></>}</header>
          {error && <div className="message-sync-error" role="status"><span>Couldn’t update this conversation. {error}</span><button className="text-link" onClick={()=>setRetry(x=>x+1)}>Retry conversation</button></div>}
          {loading?<Loading/>:<div ref={feed} className="message-feed" onScroll={()=>{const el=feed.current;nearBottom.current=el.scrollHeight-el.scrollTop-el.clientHeight<60;if(nearBottom.current){setNewReplies(false);markRead(messages.at(-1)?.id);}}}>{!messages.length && !error && <p className="conversation-empty">Say hello to start your conversation.</p>}{messages.map(m=><div className={`message ${m.sender_id===user.id?'outgoing':''}`} key={m.id}><small>{m.sender_id===user.id?'You':m.sender_name}</small><p>{m.body}</p><time dateTime={date(m.created_at).toISOString()}>{timestamp(m.created_at)}</time></div>)}<div ref={end}/></div>}
          {newReplies && <button className="new-replies" onClick={scrollToLatest}><ArrowDown size={16}/> New messages · Jump to latest</button>}
          {current && <form onSubmit={send} className="message-compose"><div className="message-input"><textarea aria-label="Your message" aria-describedby="message-compose-help" value={text} onChange={e=>setDrafts(prev=>({...prev,[draftKey]:e.target.value}))} maxLength={2000} placeholder="Write a message…" rows={2} required/><span id="message-compose-help">{sending===draftKey?'Sending…':`${text.length.toLocaleString()} / 2,000 · Draft kept while you switch conversations`}</span></div><Button loading={sending===draftKey} disabled={Boolean(sending)||!text.trim()} aria-label="Send message"><Send size={19}/></Button></form>}
        </>:<Empty title="Pick a conversation.">Choose a person on the left to read messages and reply.</Empty>}</section>
      </div>:!inbox.error && <Empty title="Your first hello is waiting." action={<a className="button" href="#/">Find a dog to meet</a>}>Open a dog’s profile and choose “Ask a question” to start a conversation.</Empty>}
    </>}
  </main>;
}
