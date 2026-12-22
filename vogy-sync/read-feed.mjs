// Import only the three JSON documents from the Vogy schedule export. No executable files.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { writeFile, readFile, mkdtemp, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const origin='https://api.myvogy.ru/vogy-feed-v1/';
const assert=(ok,message)=>{if(!ok)throw Error(message)};
const limit=12000000;
// Keep both HTTPS reads on one connection. No redirects, server-supplied paths or shell.
async function downloadPair(){
  const tmp=await mkdtemp(join(tmpdir(),'vogy-https-'));
  try {
    const ts='?check='+Date.now();
    try {
      await promisify(execFile)('curl',['--disable','--fail-early','--fail','--silent','--show-error',
        '--proto','=https','--connect-timeout','7','--max-time','42','--max-filesize',String(limit),
        '-o','manifest',origin+'version.json'+ts,'-o','data',origin+'schedule.bin'+ts],
        {cwd:tmp,timeout:85000,maxBuffer:16384});
    }catch(error){
      const status=error.stderr?.match(/error: (\d{3})/)?.[1];
      throw Object.assign(Error('HTTPS transfer failed ('+(status??error.code)+')'),
        {network:!['403','429'].includes(status),stop:['403','429'].includes(status)});
    }
    const meta=await readFile(join(tmp,'manifest'));
    assert(meta.length<=8192,'Manifest too large');
    return [JSON.parse(meta),await readFile(join(tmp,'data'))];
  }finally{await rm(tmp,{recursive:true,force:true})}
}
async function download(name,max) {
  const r=await fetch(origin+name+'?check='+Date.now(),{
    signal:AbortSignal.timeout(45000),redirect:'error',cache:'no-store'
  });
  if(r.status!==200)throw Object.assign(Error('Export HTTP '+r.status),
    {network:![403,429].includes(r.status),stop:[403,429].includes(r.status)});
  const chunks=[];let n=0;
  for await (const chunk of r.body){
    n+=chunk.length;
    assert(n<=max,'Export too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export function checkVersion(v,previous,now=Date.now()){
  const time=Date.parse(v?.checkedAt);
  assert(v?.schema===1 && /^[a-f0-9]{64}$/.test(v.sha256) &&
    Number.isInteger(v.bytes) && v.bytes>0 && v.bytes<=limit &&
    ['groups','teachers','lessons'].every(k=>Number.isSafeInteger(v[k])&&v[k]>0),'Invalid export manifest');
  assert(Number.isFinite(time) && time<=now+120000 && time>=now-13*3600000,'Outdated export');
  assert(!previous||time>=Date.parse(previous.updatedAt),'Older than live schedule');
}
export function unpack(v,body){
  assert(body.length===v.bytes && createHash('sha256').update(body).digest('hex')===v.sha256,'Incomplete export');
  const obj=JSON.parse(gunzipSync(body,{maxOutputLength:64000000}).toString('utf8'));
  assert(obj.schema===1 && obj.checkedAt===v.checkedAt && obj.from===v.from && obj.to===v.to &&
    Array.isArray(obj.data)&&obj.data.length===3,'Bad export envelope');
  const [catalog,bundle]=obj.data;
  assert(catalog.groups?.length===v.groups && catalog.teachers?.length===v.teachers &&
    Object.keys(bundle.lessons).length===v.lessons,'Invalid export counts');
  return obj.data;
}
export async function fetchFeed(previous,period,files,processData){
  let exported,version,body;
  const tries=process.env.GITHUB_ACTIONS==='true'?7:3;
  for(let i=0;i<tries;i++){
    try {
      const pair=process.env.GITHUB_ACTIONS==='true' && i!==1 ? await downloadPair():null;
      version=pair?pair[0]:JSON.parse(await download('version.json',8192));
      checkVersion(version,previous);
      const dates=period(new Date(version.checkedAt));
      assert(dates.from===version.from && dates.to===version.to,'Unexpected export dates');
      body=pair?pair[1]:await download('schedule.bin',limit);
      exported=unpack(version,body);
      break;
    } catch(e) {
      console.log('[vogy] download '+(i+1)+' failed: '+(e.cause?.code||(e.network?e.message:e.name)));
      if(e.stop || i===tries-1 || (!e.network&&!e.cause?.code&&e.name!=='TimeoutError'&&i>=1)){
        if(e.cause?.code||e.name==='TimeoutError')e.network=true;
        throw e;
      }
      await wait(Math.min(6000,2000*(i+1)));
    }
  }
  console.log('[vogy] received '+version.checkedAt+' / '+version.bytes+' bytes');
  const dir=await mkdtemp(join(tmpdir(),'vogy-input-'));
  try{
    await Promise.all(files.map((file,i)=>writeFile(join(dir,file),JSON.stringify(exported[i]))));
    return await processData(dir,{from:version.from,to:version.to},version.checkedAt,version,body);
  }finally{await rm(dir,{recursive:true,force:true})}
}
