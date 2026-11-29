const {app,BrowserWindow}=require('electron');
const fs=require('node:fs/promises'),path=require('node:path');
const {createRequire}=require('node:module');
const {build}=createRequire(path.resolve('upstream/equicord/package.json'))('esbuild');
app.disableHardwareAcceleration();
app.whenReady().then(async()=>{
 try{
  await fs.mkdir('dist/qa',{recursive:true});
  const bridge=await build({entryPoints:['tests/studio-fixture-entry.tsx'],bundle:true,write:false,format:'iife',platform:'browser',jsx:'transform',define:{'process.env.NODE_ENV':'"production"'}});
  let font=await fs.readFile('assets/fonts/cause.css','utf8');
  for(const name of (await fs.readdir('assets/fonts')).filter(name=>name.endsWith('.woff2')))font=font.replaceAll(`url(${name})`,`url(data:font/woff2;base64,${(await fs.readFile(path.join('assets/fonts',name))).toString('base64')})`);
  const html=`<!doctype html><html><head><meta charset="utf-8"><style>${font}:root{--font-primary:Cause}body{margin:0;background:#16161c;color:#f4f2eb;font:16px Cause,system-ui}#fixture-chat{max-width:650px;margin:70px 100px}#fixture-chat p{background:#23232a;padding:16px;border-radius:9px;margin-top:25px}#fixture-chat h1{font-size:26px}#fixture-chat h2{font-size:17px;color:#b5b2a9}</style></head><body><main id="fixture-chat" data-list-id="chat-messages"><h1>Conversation de démonstration</h1><h2>Le Studio reste à côté du chat</h2><p id="chat-messages-223456789012345678-423456789012345678">Message de démonstration.</p></main></body></html>`;
  await fs.writeFile('dist/qa/studio-fixture.html',html);
  const win=new BrowserWindow({show:false,width:1280,height:850,webPreferences:{partition:'studio-qa-'+process.pid,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,autoplayPolicy:'no-user-gesture-required'}});
  await win.loadFile(path.resolve('dist/qa/studio-fixture.html'));
  await win.webContents.executeJavaScript('document.fonts.ready.then(()=>true)');
  await win.webContents.executeJavaScript(bridge.outputFiles[0].text);
  await win.webContents.executeJavaScript(await fs.readFile('dist/studio/studio-fixture.js','utf8'));
  const capture=async()=>{
   // Hidden QA windows may defer animation frames; capture the settled layout.
   await win.webContents.executeJavaScript(`document.getAnimations().filter(animation=>animation.effect?.getComputedTiming().iterations!==Infinity).forEach(animation=>animation.finish())`);
   await new Promise(resolve=>setTimeout(resolve,100));
   return(await win.webContents.capturePage()).toPNG();
  };
  const result=await win.webContents.executeJavaScript(`(async()=>{
   Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>true});
   const {startStudio}=__PulseCordStudioModule;await startStudio({open:true,respectReducedMotion:false});
   const wait=()=>new Promise(resolve=>setTimeout(resolve,260));await wait();
   const check=(value,message)=>{if(!value)throw Error(message);};
   check(document.querySelectorAll('#pulsecord-studio-root').length===1,'One Studio root is required');
   check(!document.querySelector('.pcs-launcher'),'Floating Studio button must be removed');
   const root=document.querySelector('.pcs-root'),panel=document.querySelector('.pcs-drawer');
   const pet=document.querySelector('.pcs-pet img');
   check(getComputedStyle(pet).animationName==='pcs-pet-alive','Companion must animate at rest');
   check(getComputedStyle(panel).animationName==='pcs-drawer-reveal','Panel opening must animate');
   check(getComputedStyle(document.querySelector('.pcs-content')).animationName==='pcs-tab-reveal','Tab content must animate');
   root.setAttribute('data-motion','false');check(getComputedStyle(panel).animationName==='pcs-drawer-fade','Reduced motion must keep a gentle fade');
   check(getComputedStyle(pet).animationName==='pcs-pet-breathe','Reduced motion must keep gentle companion breathing');
   root.setAttribute('data-motion','true');root.setAttribute('data-paused','true');check(getComputedStyle(panel).animationName==='none','Background panels must not animate');root.setAttribute('data-paused','false');
   root.setAttribute('data-paused','true');check(getComputedStyle(pet).animationPlayState==='paused','Companion must pause in the background');root.setAttribute('data-paused','false');
   document.querySelector('.pcs-pet button').click();await wait();
   check(getComputedStyle(pet).animationName.includes('pcs-pet-hop'),'Activating the companion must trigger a reaction');
   check(getComputedStyle(pet).animationIterationCount.includes('infinite'),'Companion must resume breathing after its reaction');
   document.querySelector('.pcs-pet').setAttribute('data-reacting','false');
   document.querySelector('.pcs-pet button').focus();
   check(getComputedStyle(pet).animationIterationCount.includes('infinite'),'Keeping focus on the companion must not freeze its idle animation');
   document.querySelector('.pcs-pet button').blur();
   PulseCordStudio.open('voice');await wait();
   check(document.querySelector('.pcs-content').textContent.includes('Camille (exemple)'),'Voice members must render');
   const mini=[...document.querySelectorAll('button')].find(button=>button.textContent.includes('Ouvrir la mini-fenêtre'));mini.click();await wait();
   check(__studioTest.calls.some(call=>call.type==='alwaysOnTop'&&call.value),'Mini voice must request always-on-top');
   check(document.querySelector('#studio-mini-fixture')?.textContent.includes('Alex (exemple)'),'Mini voice must render participants');
   __studioFixture['@webpack/common'].PopoutActions.close();await wait();
   window.__studioQa={wait,check};return{root:true,voice:true,mini:true,noFloatingButton:true,panelMotion:true,reducedMotion:true,pausedMotion:true};
  })()`);
  await fs.writeFile('dist/qa/studio-voice.png',await capture());
  for(const tab of ['sounds','music','profile','pet']){
   await win.webContents.executeJavaScript(`PulseCordStudio.open(${JSON.stringify(tab)});__studioQa.wait()`);
   await fs.writeFile(`dist/qa/studio-${tab}.png`,await capture());
  }
  const media=await win.webContents.executeJavaScript(`(async()=>{
   const {wait,check}=__studioQa;PulseCordStudio.open('music');await wait();
   const until=async predicate=>{for(let i=0;i<25&&!predicate();i++)await wait();check(predicate(),'Async media control did not appear');};
   const buffer=new ArrayBuffer(44+3200),data=new DataView(buffer),ascii=(at,value)=>{for(let i=0;i<value.length;i++)data.setUint8(at+i,value.charCodeAt(i));};
   ascii(0,'RIFF');data.setUint32(4,3236,true);ascii(8,'WAVE');ascii(12,'fmt ');data.setUint32(16,16,true);data.setUint16(20,1,true);data.setUint16(22,1,true);data.setUint32(24,8000,true);data.setUint32(28,16000,true);data.setUint16(32,2,true);data.setUint16(34,16,true);ascii(36,'data');data.setUint32(40,3200,true);
   const input=document.querySelector('input[type=file][multiple]'),transfer=new DataTransfer();transfer.items.add(new File([buffer],'Démonstration sonore.wav',{type:'audio/wav'}));input.files=transfer.files;input.dispatchEvent(new Event('change',{bubbles:true}));
   await until(()=>!!document.querySelector('.pcs-tracks li'));
   document.querySelector('.pcs-tracks button').click();await until(()=>!!document.querySelector('input[accept=".lrc,text/plain"]'));
   document.querySelector('button[aria-label="Pause"]')?.click();
   const lyrics=document.querySelector('input[accept=".lrc,text/plain"]'),lyricsTransfer=new DataTransfer();lyricsTransfer.items.add(new File(['[00:00.00]Paroles de démonstration\\n[00:01.00]Deuxième ligne'],'demo.lrc',{type:'text/plain'}));lyrics.files=lyricsTransfer.files;lyrics.dispatchEvent(new Event('change',{bubbles:true}));await until(()=>!!document.querySelector('.pcs-lyrics'));
   check(document.querySelector('.pcs-lyrics').textContent.includes('Paroles de démonstration'),'LRC lyrics must render');
   const coverInput=document.querySelector('input[accept="image/png,image/jpeg,image/webp"]'),coverData=document.querySelector('.pcs-player-cover').src.split(',')[1],coverTransfer=new DataTransfer();coverTransfer.items.add(new File([Uint8Array.from(atob(coverData),c=>c.charCodeAt(0))],'cover.png',{type:'image/png'}));coverInput.files=coverTransfer.files;coverInput.dispatchEvent(new Event('change',{bubbles:true}));await until(()=>document.querySelector('.pcs-player-cover').src.startsWith('blob:'));
   let focused=true;Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>focused});const native=Element.prototype.animate;let animations=0;Element.prototype.animate=function(...args){if(this.id.startsWith('chat-messages-'))animations++;return native.apply(this,args);};
   const append=id=>{const node=document.createElement('p');node.id='chat-messages-223456789012345678-'+id;node.textContent='Message de test';document.querySelector('#fixture-chat').append(node);};
   append('323456789012345678');await wait();check(animations===0,'History must not animate');
   const emit=id=>__studioTest.emit('MESSAGE_CREATE',{channelId:'223456789012345678',message:{id,author:{id:'669936721730863105'}}});emit('523456789012345678');append('523456789012345678');await wait();check(animations===1,'New messages must animate');
   focused=false;emit('623456789012345678');append('623456789012345678');await wait();check(animations===1,'Background messages must not animate');Element.prototype.animate=native;delete document.hasFocus;
   return{localMusic:true,cover:true,lyrics:true,newMessagesOnly:true,backgroundPause:true};
  })()`);
  await fs.writeFile('dist/qa/studio-music-loaded.png',await capture());
  const extra=await win.webContents.executeJavaScript(`(async()=>{
   const {wait,check}=__studioQa;
   PulseCordStudio.open('sounds');await wait();
   const favorite=document.querySelector('button[aria-label^="Ajouter Son de démonstration"]');check(favorite,'Favorite control missing');favorite.click();await wait();
   document.dispatchEvent(new KeyboardEvent('keydown',{code:'Digit1',ctrlKey:true,altKey:true,shiftKey:true,bubbles:true,cancelable:true}));await wait();
   check(__studioTest.calls.some(call=>call.url?.endsWith('send-soundboard-sound')),'Favorite shortcut must use the real soundboard route');
   PulseCordStudio.open('profile','669936721730863105');await wait();
   check(document.querySelector('.pcs-content').textContent.includes('Profil de démonstration'),'Shared card must render');
   check(!__studioTest.calls.some(call=>call.body?.action==='profile-write'),'Viewing a card must not publish anything');
   const before=__studioTest.listenerCount();await __PulseCordStudioModule.startStudio({open:true});await wait();
   check(__studioTest.listenerCount()===before,'Hot loading must not duplicate listeners');
   check(document.querySelectorAll('#pulsecord-studio-root').length===1,'Hot loading must not duplicate roots');
   check(document.documentElement.scrollWidth<=innerWidth,'Desktop must not overflow');
   PulseCordStudio.stop();await wait();
   check(!document.querySelector('#pulsecord-studio-root')&&!document.querySelector('#pulsecord-studio-styles'),'Stop must remove Studio UI and styles');
   check(__studioTest.listenerCount()===0&&__studioTest.badges.size===0,'Stop must remove listeners and badges');
   return{favorites:true,shortcut:true,sharedCard:true,noImplicitPublication:true,hotLoad:true,cleanup:true};
  })()`);
  await win.webContents.executeJavaScript(`__PulseCordStudioModule.startStudio({open:true}).then(()=>true)`);win.setSize(480,700);await new Promise(resolve=>setTimeout(resolve,260));
  await fs.writeFile('dist/qa/studio-compact.png',await capture());
  result.compact=await win.webContents.executeJavaScript('document.documentElement.scrollWidth<=innerWidth');if(!result.compact)throw Error('Compact layout overflows');
  Object.assign(result,media,extra);await fs.writeFile('dist/qa/studio-ui.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));app.exit(0);
 }catch(error){console.error(error);app.exit(1);}
});
