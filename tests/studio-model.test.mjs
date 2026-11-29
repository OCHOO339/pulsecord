import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
const require=createRequire(new URL('../upstream/equicord/package.json',import.meta.url));
const {code}=await require('esbuild').transform(await readFile('packages/pulsecord/studio/model.ts','utf8'),{loader:'ts',format:'cjs'});
const context={module:{exports:{}},URL};vm.runInNewContext(code,context);const model=context.module.exports;
test('Studio configuration bounds resource use and preserves spaces while typing',()=>{
 const config=model.cleanConfig({duration:9999,volume:5,favorites:['1','1','bad'],speakerColors:{'1366054228480753755':'#ffcc00','bad':'red'},profile:{title:'Pulse ',bio:'Salut tout le monde ',color:'#f8c332',banner:'',animated:true}});
 assert.equal(config.duration,350);assert.equal(config.volume,1);assert.deepEqual([...config.favorites],['1']);assert.equal(config.profile.title,'Pulse ');
 assert.deepEqual(Object.keys(config.speakerColors),['1366054228480753755']);
});
test('profile cards reject executable URLs and credentials; plain text remains plain data',()=>{
 for(const banner of ['javascript:alert(1)','http://example.test/a','https://name:password@example.test/a'])assert.throws(()=>model.cleanProfile({banner}));
 const card=model.cleanProfile({title:'<script>test</script>',banner:'https://example.test/banner.gif'});assert.equal(card.title,'<script>test</script>');assert.equal(card.banner,'https://example.test/banner.gif');
});
test('LRC parser handles fractional timestamps, duplicates, unsorted lines and malformed input',()=>{
 const lines=model.parseLrc('[00:12.50]Deux\n[00:01.5][00:02.25]Un\n[00:99]Ignoré\n[artist:Demo]');
 assert.deepEqual(Array.from(lines,line=>line.time),[1.5,2.25,12.5]);assert.equal(lines[0].text,'Un');assert.throws(()=>model.parseLrc('x'.repeat(200001)));
});
