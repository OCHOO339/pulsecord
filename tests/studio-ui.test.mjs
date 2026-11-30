import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),execute=promisify(execFile);
test('Studio panels, shared cards, favorites, mini voice and hot reload work without duplicated resources',{timeout:60000},async()=>{
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 await execute(process.execPath,['scripts/build-studio-live.mjs','--fixture'],{env,windowsHide:true,timeout:20000});
 const {stdout}=await execute(require('electron'),['tests/studio-ui.cjs'],{env,windowsHide:true,timeout:40000,maxBuffer:1024*1024});
 const result=JSON.parse(stdout.trim());for(const key of ['root','voice','mini','compact','favorites','shortcut','sharedCard','noImplicitPublication','hotLoad','cleanup','localMusic','cover','lyrics','newMessagesOnly','backgroundPause','noFloatingButton','panelMotion','reducedMotion','pausedMotion','voiceOutput','vocalSoundboard','deviceDisconnect'])assert.equal(result[key],true,key);
});
