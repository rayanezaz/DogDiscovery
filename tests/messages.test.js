import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createAuthFixture } from './supabase-fixture.js';
import { createTestDatabase } from './postgres-fixture.js';
import { createApp } from '../server/app.js';

let server, repo, base, directory, database, auth;
before(async()=>{
  directory=await mkdtemp(join(tmpdir(),'dog-discovery-test-'));
  database=await createTestDatabase();auth=await createAuthFixture();
  const app=await createApp({database:database.url,uploads:directory,seed:true,auth:{url:auth.url,key:auth.key},uploadStorage:'local'});repo=app.repo;
  server=app.app.listen(0,'127.0.0.1');await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject);});
  base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{if(server)await new Promise(resolve=>server.close(resolve));await repo?.close();await database?.cleanup();await auth?.close();if(directory)await rm(directory,{recursive:true,force:true});});
async function request(path,{method='GET',body,cookie,headers={}}={}){
  const response=await fetch(base+path,{method,redirect:'manual',headers:{...(body && !(body instanceof FormData)?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...headers},body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
  const data=response.headers.get('content-type')?.includes('application/json')?await response.json():await response.text();
  const jar=new Map((cookie||'').split('; ').filter(Boolean).map(x=>[x.slice(0,x.indexOf('=')),x.slice(x.indexOf('=')+1)]));
  const setCookies=response.headers.getSetCookie();
  for(const header of setCookies) {
    const pair=header.split(';')[0],i=pair.indexOf('='),name=pair.slice(0,i),value=pair.slice(i+1);
    if(!value || /max-age=0/i.test(header))jar.delete(name);else jar.set(name,value);
  }
  return {status:response.status,data,cookie:[...jar].map(([key,value])=>`${key}=${value}`).join('; '),setCookies,location:response.headers.get('location')};
}
async function login(email='alex@dogdiscovery.demo') {const r=await request('/api/auth/login',{method:'POST',body:{email,password:'Discover123!'}});assert.equal(r.status,200);return r.cookie;}

test('unread counts and read positions are private, persistent, and never move backwards',async()=>{
  const owner=await login('rescue@dogdiscovery.demo');
  const applicant=await request('/api/auth/register',{method:'POST',body:{name:'Unread Adopter',email:'unread@example.com',password:'long-password'}});
  const outsider=await login();
  const ownerId=(await request('/api/auth/me',{cookie:owner})).data.user.id;
  const dog=await repo.get("SELECT id FROM dogs WHERE owner_id=? AND status='available' LIMIT 1",ownerId);
  const started=await request('/api/conversations',{method:'POST',cookie:applicant.cookie,body:{dog_id:dog.id,body:'First unread message'}});
  const threadId=started.data.conversation.id;
  const inbox=async cookie=>(await request('/api/conversations',{cookie})).data.conversations.find(c=>c.id===threadId);
  assert.equal((await inbox(owner)).unread_count,1);
  assert.equal((await inbox(applicant.cookie)).unread_count,0);
  assert.equal(await inbox(outsider),undefined);
  const first=(await inbox(owner)).last_id;
  await request(`/api/conversations/${threadId}/messages`,{cookie:owner});
  assert.equal((await inbox(owner)).unread_count,1,'Fetching alone does not mark a thread read');
  assert.equal((await request(`/api/conversations/${threadId}/read`,{method:'POST',cookie:outsider,body:{message_id:first}})).status,404);
  assert.equal((await request(`/api/conversations/${threadId}/read`,{method:'POST',cookie:owner,body:{message_id:first+999999}})).status,400);
  assert.equal((await request(`/api/conversations/${threadId}/messages`,{method:'POST',cookie:applicant.cookie,body:{body:'Second unread message'}})).status,201);
  assert.equal((await request(`/api/conversations/${threadId}/read`,{method:'POST',cookie:owner,body:{message_id:first}})).status,200);
  assert.equal((await inbox(owner)).unread_count,1,'New arrivals stay unread beyond the acknowledged message');
  const second=(await inbox(owner)).last_id;
  assert.equal((await request(`/api/conversations/${threadId}/read`,{method:'POST',cookie:owner,body:{message_id:second}})).status,200);
  assert.equal((await request(`/api/conversations/${threadId}/read`,{method:'POST',cookie:owner,body:{message_id:first}})).status,200);
  assert.equal((await inbox(owner)).unread_count,0);
  assert.equal((await repo.get('SELECT last_read_message_id FROM conversation_reads WHERE conversation_id=? AND user_id=?',threadId,ownerId)).last_read_message_id,second);
  assert.equal((await request(`/api/conversations/${threadId}/messages`,{method:'POST',cookie:owner,body:{body:'Owner reply'}})).status,201);
  assert.equal((await inbox(applicant.cookie)).unread_count,1);
  assert.equal((await inbox(owner)).unread_count,0);
  assert.equal((await inbox(owner)).last_sender_id,ownerId);
  assert.ok((await inbox(owner)).last_message_at);
});
