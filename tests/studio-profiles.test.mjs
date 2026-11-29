import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../upstream/equicord/package.json',import.meta.url));
const compile=async name=>(await require('esbuild').transform(await readFile('packages/pulsecord/studio/'+name+'.ts','utf8'),{loader:'ts',format:'cjs'})).code;
const modelContext={module:{exports:{}},URL};vm.runInNewContext(await compile('model'),modelContext);
const source=await compile('profiles');
test('profile publication signs every public field, keeps keys local and separates accounts',async()=>{
 const saved=new Map(),requests=[];let userId='1366054228480753755';
 const context={module:{exports:{}},crypto:webcrypto,TextEncoder,Uint8Array,btoa,atob,Date,
 VencordNative:{pluginHelpers:{PulseCord:{communityRequest:async(operation,body)=>{assert.equal(operation,'register');requests.push(JSON.parse(body));return{status:200,body:JSON.stringify({ok:true,profiles:{}})};}}}},
 require(name){if(name==='@webpack/common')return{UserStore:{getCurrentUser:()=>({id:userId})}};if(name==='./model')return modelContext.module.exports;if(name==='./storage')return{readLocal:async key=>saved.get(key),writeLocal:async(key,value)=>saved.set(key,structuredClone(value))};throw Error(name);}};
 vm.runInNewContext(source,context);const api=context.module.exports;
 const profile=modelContext.module.exports.cleanProfile({title:'Une carte',bio:'Présentation',color:'#f8c332'});await api.publishProfile(profile);
 const body=requests[0];assert.deepEqual(Object.keys(body).sort(),['action','profile','publicKey','signature','timestamp','userId']);
 const key=await webcrypto.subtle.importKey('raw',Buffer.from(body.publicKey,'base64url'),{name:'Ed25519'},false,['verify']);
 assert.ok(await webcrypto.subtle.verify('Ed25519',key,Buffer.from(body.signature,'base64url'),new TextEncoder().encode(`pulsecord-card-v1\nprofile-write\n${body.publicKey}\n${body.userId}\n${body.timestamp}\n${JSON.stringify(body.profile)}`)));
 for(const value of saved.values())assert.ok(!JSON.stringify(requests).includes(value.privateKey));
 userId='669936721730863105';await api.publishProfile(profile);assert.notEqual(requests[1].publicKey,body.publicKey);
 await api.publishProfile(null);assert.equal(requests.at(-1).action,'profile-delete');assert.equal(requests.at(-1).profile,null);
});
