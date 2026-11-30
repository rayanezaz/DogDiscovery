import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:net';
import {isUnavailable,startupAdvice} from '../server/availability.js';

test('startup advice distinguishes restoration, credentials and certificates without exposing secrets',()=>{
  const tenant={code:'XX000',message:'(ENOTFOUND) tenant/user postgres.private-project not found'};
  assert.equal(isUnavailable(tenant),true);
  assert.match(startupAdvice(tenant),/restoring/);
  assert.match(startupAdvice({code:'28P01',message:'password=SECRET'}),/authentication/);
  assert.match(startupAdvice({code:'SELF_SIGNED_CERT_IN_CHAIN'}),/PGSSLROOTCERT/);
  assert.equal(isUnavailable({code:'23505'}),false);
  for(const error of [tenant,{code:'28P01',message:'password=SECRET'},{message:'postgresql://user:SECRET@host'}]) {
    assert.doesNotMatch(startupAdvice(error),/SECRET|private-project/);
  }
});

test('web server serves its interface and safe 503 errors when the database cannot start',{timeout:25000},async()=>{
  const reservation=createServer();await new Promise(resolve=>reservation.listen(0,'127.0.0.1',resolve));
  const port=reservation.address().port;await new Promise(resolve=>reservation.close(resolve));
  const child=spawn(process.execPath,['server/index.js','--production'],{env:{...process.env,NODE_ENV:'production',HOST:'127.0.0.1',PORT:String(port),DATABASE_URL:'postgresql://local:SECRET@127.0.0.1:1/unavailable',PGSSLROOTCERT:''},stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
  try {
    let response;
    for(let i=0;i<80;i++) {
      try {response=await fetch(`http://127.0.0.1:${port}/api/health`);if(response.status===503)break;} catch {}
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    assert.equal(response?.status,503);assert.equal(response.headers.get('retry-after'),'15');
    assert.match((await response.json()).error,/trouble connecting/);
    const page=await fetch(`http://127.0.0.1:${port}/`);assert.equal(page.status,200);assert.match(await page.text(),/id="root"/);
    for(let i=0;i<50 && !output.includes('Retrying');i++)await new Promise(resolve=>setTimeout(resolve,100));
    assert.match(output,/Retrying the database connection/);assert.doesNotMatch(output,/SECRET|pg-pool\/index/);
  }finally{
    child.kill('SIGTERM');await new Promise(resolve=>child.exitCode!==null?resolve():child.once('exit',resolve));
  }
});
