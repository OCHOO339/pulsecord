// SPDX-License-Identifier: GPL-3.0-or-later
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
const require=createRequire(new URL('../upstream/equicord/package.json',import.meta.url));
const {build}=require('esbuild');
const brand=JSON.parse(await readFile('brand.json','utf8'));
brand.logo='data:image/png;base64,'+(await readFile('assets/pulsecord-avatar.png')).toString('base64');
const companion='data:image/png;base64,'+(await readFile('assets/studio/companion.png')).toString('base64');
await mkdir('dist/studio',{recursive:true});
const fixture=process.argv.includes('--fixture');
const result=await build({
 stdin:{contents:`import {startStudio,openStudio,stopStudio} from './packages/pulsecord/studio/runtime'; globalThis.__PulseCordStudioModule={startStudio,openStudio,stopStudio}; ${fixture?'':"void startStudio({open:true,respectReducedMotion:false}).then(()=>console.info('PulseCord Studio prêt, sans redémarrage.')).catch(console.error);"}`,resolveDir:process.cwd(),sourcefile:'pulsecord-studio-entry.ts'},
 bundle:true,format:'iife',platform:'browser',target:'chrome130',minify:!fixture,write:false,
 plugins:[{name:'pulsecord-runtime',setup(builder){
  builder.onResolve({filter:/^@webpack(?:\/common)?$|^@api\/Badges$/},args=>({path:args.path,namespace:'studio-api'}));
  builder.onLoad({filter:/.*/,namespace:'studio-api'},args=>({contents:fixture?`module.exports=globalThis.__studioFixture[${JSON.stringify(args.path)}];`:`module.exports=${args.path==='@webpack'?'Vencord.Webpack':args.path==='@webpack/common'?'Vencord.Webpack.Common':'Vencord.Api.Badges'};`,loader:'js'}));
  builder.onResolve({filter:/^\.\.\/brand$/},args=>({path:'brand',namespace:'studio-data'}));
  builder.onResolve({filter:/^\.\/assets$/},args=>({path:'assets',namespace:'studio-data'}));
  builder.onLoad({filter:/.*/,namespace:'studio-data'},args=>({contents:args.path==='brand'?`export const brand=${JSON.stringify(brand)};`:`export const companionImage=${JSON.stringify(companion)};`,loader:'js'}));
 } }]
});
const output=result.outputFiles[0].contents;
const file=fixture?'dist/studio/studio-fixture.js':'dist/studio/pulsecord-studio-live.js';
await writeFile(file,output);
await writeFile(file+'.json',JSON.stringify({version:brand.version,sha256:createHash('sha256').update(output).digest('hex'),size:output.length},null,2));
console.log(`${file}: ${output.length} bytes; no Discord restart or reload was performed.`);
