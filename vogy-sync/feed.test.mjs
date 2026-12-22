import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {checkVersion,unpack} from './read-feed.mjs';
import {inspect,prepare,dataFiles} from './pages-snapshot.mjs';

const read=async n=>JSON.parse(await readFile(new URL('../'+n,import.meta.url),'utf8'));
const baseline=await read('schedule-version.json');
const {from,to}=baseline;
const data=await Promise.all(dataFiles.map(read));
const checkedAt=new Date().toISOString();
const packet=gzipSync(JSON.stringify({schema:1,from,to,checkedAt,data}));
const v={...baseline,checkedAt,bytes:packet.length,sha256:createHash('sha256').update(packet).digest('hex')};

test('Only complete exports pass the transport checks',()=>{
  checkVersion(v,null);
  assert.throws(()=>checkVersion(v,{updatedAt:new Date(Date.now()+60000).toISOString()}));
  assert.throws(()=>checkVersion({...v,checkedAt:'2000-01-01T12:00:00Z'},null));
  assert.throws(()=>unpack(v,packet.subarray(0,-1)));
  assert.throws(()=>unpack({...v,sha256:'a'.repeat(64)},packet));
  assert.throws(()=>unpack({...v,lessons:1},packet));
  assert.equal(inspect(unpack(v,packet),{from,to},baseline).lessons,baseline.lessons);
});

test('Reject empty default group, missing teacher, invalid references, incomplete periods',()=>{
  const [catalog,bundle,fast]=data;
  assert.throws(()=>inspect([catalog,bundle,{...fast,lessons:[]}],{from,to},baseline),/стартовая группа/);
  const teachers={...bundle.teachers},id=Object.keys(teachers)[0];
  const teacher=teachers[id];
  const validate=()=>inspect([catalog,{...bundle,teachers},fast],{from,to},baseline);
  delete teachers[id];
  assert.throws(validate);
  teachers[id]={...teacher,lessonIds:['missing']};
  assert.throws(validate);
  teachers[id]={...teacher,loadedPeriods:[]};
  assert.throws(validate);
});
test('Reject loss of one teaching day even when weekly counts look plausible',()=>{
  const [catalog,bundle,fast]=structuredClone(data);
  const date=Object.keys(baseline.counts).find(d=>baseline.counts[d]>=30);
  assert(date);
  for(const [id,l] of Object.entries(bundle.lessons))if(l.date===date)delete bundle.lessons[id];
  for(const t of Object.values(bundle.teachers))t.lessonIds=t.lessonIds.filter(i=>bundle.lessons[i]);
  fast.lessons=fast.lessons.filter(l=>l.date!==date);
  assert.throws(()=>inspect([catalog,bundle,fast],{from,to},baseline),/целый учебный день/);
});
test('Ignore a new download timestamp, carry a real change, keep previous data on error',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'vogy-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const output=join(dir,'out'), input=structuredClone(data);
  const build=async()=>{
    await Promise.all(dataFiles.map((name,i)=>writeFile(join(dir,name),JSON.stringify(input[i]))));
    return prepare(dir,output,{from,to},baseline,baseline.app);
  };
  input[2].lastUpdated=checkedAt;
  assert.equal((await build()).deploy,false);
  Object.values(input[1].lessons)[0].room='999';
  const changed=await build();
  assert.equal(changed.deploy,true);
  assert.notEqual(changed.meta.revision,baseline.revision);
  const before=await readFile(join(output,'schedule-version.json'),'utf8');
  input[2].lessons=[];
  await assert.rejects(build());
  assert.equal(await readFile(join(output,'schedule-version.json'),'utf8'),before);
});
