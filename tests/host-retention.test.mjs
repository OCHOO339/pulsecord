import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import * as core from '../packages/installer/core.mjs';
const {installHostRetention,pendingHost}=createRequire(import.meta.url)('../packages/installer/host-retention.cjs');
async function fixture(t) {
 const root=await fs.realpath(await fs.mkdtemp(path.join(tmpdir(),'pulsecord-host-test-')));
 t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const bundle=path.join(root,'bundle');await fs.mkdir(bundle);
 const code='// verified active bundle';await fs.writeFile(path.join(bundle,'patcher.js'),code);
 await fs.writeFile(path.join(bundle,'bundle.json'),JSON.stringify({format:1,version:'0.4.7',files:{'patcher.js':createHash('sha256').update(code).digest('hex')}}));
 async function host(version){const resources=path.join(root,'Discord','app-'+version,'resources');await fs.mkdir(resources,{recursive:true});await fs.writeFile(path.join(resources,'app.asar'),'original-'+version);return resources;}
 const old=await host('1.0.9');await core.install(old,bundle,new URL('../packages/updates/loader.cjs',import.meta.url));
 const app=new EventEmitter();let quits=0;const errors=[];
 app.quit=()=>{let prevented=false;app.emit('before-quit',{preventDefault(){prevented=true;}});if(!prevented){quits++;app.emit('will-quit');}};
 return{root,old,host,app,errors,quits:()=>quits,log:{info(){},error(...args){errors.push(args);}}};
}
const settle=async check=>{for(let i=0;i<200&&!check();i++)await new Promise(resolve=>setTimeout(resolve,5));assert.ok(check());};
test('Discord update handoff waits for a verified install, preserves loader ownership and runs only once',async t=>{
 const f=await fixture(t);await f.host('1.0.10');const target=await f.host('1.0.11');
 assert.equal(pendingHost(f.old),target);
 let installs=0,complete;const gate=new Promise(resolve=>complete=resolve);
 installHostRetention({...f,resources:f.old,platform:'win32',core:{...core,async install(...args){installs++;await gate;return core.install(...args);}}});
 let validAtRelaunch;f.app.on('will-quit',()=>{validAtRelaunch=core.getInstallation(target);});
 f.app.quit();f.app.quit();assert.equal(f.quits(),0);
 await settle(()=>installs===1);complete();await settle(()=>f.quits()===1);
 const state=await validAtRelaunch;assert.equal(state.current,(await core.getInstallation(f.old)).current);
 assert.ok(state.loaderHash);assert.equal(await fs.readFile(path.join(target,'_app.asar'),'utf8'),'original-1.0.11');
 assert.equal(installs,1);assert.equal(f.errors.length,0);
});
test('normal quits and other platforms do not reinstall or block shutdown',async t=>{
 const f=await fixture(t);installHostRetention({...f,resources:f.old,platform:'win32',core});f.app.quit();assert.equal(f.quits(),1);
 const g=await fixture(t);await g.host('1.0.10');installHostRetention({...g,resources:g.old,platform:'linux',core});g.app.quit();assert.equal(g.quits(),1);
});
test('host repair rejects other mods and resumes shutdown without damaging the new host',async t=>{
 const f=await fixture(t),target=await f.host('1.0.10');await fs.writeFile(path.join(target,'_app.asar'),'other mod');
 installHostRetention({...f,resources:f.old,platform:'win32',core});f.app.quit();await settle(()=>f.quits()===1);
 assert.equal(f.errors.length,1);assert.equal(await fs.readFile(path.join(target,'app.asar'),'utf8'),'original-1.0.10');
});
