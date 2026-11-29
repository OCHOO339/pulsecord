// Stage the verified build for the next natural Discord launch. Never stop/relaunch Discord.
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import * as core from '../packages/installer/core.mjs';
import {sourceFingerprint} from './source-fingerprint.mjs';
const require=createRequire(import.meta.url),{saveBundle}=require('../packages/installer/launcher-state.cjs');
if(process.platform!=='win32')throw Error('This local staging command is for Windows Discord.');
const stamp=JSON.parse(await readFile('upstream/equicord/dist/pulsecord-build.json','utf8'));
if(stamp.sourceHash!==sourceFingerprint())throw Error('Compile the current source before staging.');
const target=(await core.discover()).filter(item=>item.name.startsWith('Discord ')).sort((a,b)=>b.name.localeCompare(a.name,undefined,{numeric:true}))[0];
if(!target)throw Error('Discord Stable not found.');
await core.activateUpdate(target.resources,path.resolve('dist/bundle'));
await saveBundle(path.resolve('dist/bundle'),path.join(process.env.LOCALAPPDATA,'PulseCord','bundles','Discord'));
console.log('PulseCord staged for the next natural launch. Discord was not stopped, reloaded or restarted.');
