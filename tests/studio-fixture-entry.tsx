import React from "react";
import { createRoot } from "react-dom/client";
const fixture = globalThis as any;
let revision = 0;
const storeListeners = new Set<() => void>(), events = new Map<string, Set<(data: any) => void>>(), badges = new Set();
const store = { addChangeListener(fn: () => void) { storeListeners.add(fn); }, removeChangeListener(fn: () => void) { storeListeners.delete(fn); } };
const avatar = (letter: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="32" fill="#35353e"/><text x="32" y="43" text-anchor="middle" fill="#f8c332" font-size="34" font-family="sans-serif">${letter}</text></svg>`)}`;
const users = new Map([['1366054228480753755', { id:'1366054228480753755',username:'Camille (exemple)',getAvatarURL:()=>avatar('C') }],['669936721730863105',{id:'669936721730863105',username:'Alex (exemple)',getAvatarURL:()=>avatar('A')}]]);
const sounds = [{soundId:'1',name:'Son de démonstration',available:true,guildId:''}];
const calls: any[] = [];
let inputId = 'physical-microphone';
let miniRoot: ReturnType<typeof createRoot> | undefined;
const common = {
 React,createRoot,
 MediaEngineStore:{getInputDeviceId:()=>inputId,getInputDevices:()=>({physical:{id:'physical-microphone',name:'Microphone réel'},virtual:{id:'virtual-microphone',name:'Voicemeeter Out B1'}})},
 useStateFromStores(stores: any[],get: () => unknown) { React.useSyncExternalStore(listener=>{for(const item of stores)item.addChangeListener?.(listener);return()=>{for(const item of stores)item.removeChangeListener?.(listener);};},()=>revision);return get(); },
 UserStore:{...store,getCurrentUser:()=>users.get('1366054228480753755'),getUser:(id:string)=>users.get(id)},
 SelectedChannelStore:{...store,getVoiceChannelId:()=> '123456789012345678',getChannelId:()=> '223456789012345678'},
 ChannelStore:{...store,getChannel:()=>({id:'123456789012345678',name:'Salon de démonstration',guild_id:'323456789012345678'})},
 VoiceStateStore:{...store,getVoiceStatesForChannel:()=>Object.fromEntries([...users].map(([id])=>[id,{userId:id,selfMute:false,selfDeaf:false}]))},
 SoundboardStore:{...store,getSounds:()=>new Map([['',sounds]]),getSoundById:(id:string)=>sounds.find(sound=>sound.soundId===id)},
 FluxDispatcher:{dispatch(event:any){calls.push(event);if(event.type==='AUDIO_SET_INPUT_DEVICE')inputId=event.id;},subscribe(name:string,handler:(data:any)=>void){if(!events.has(name))events.set(name,new Set());events.get(name)!.add(handler);},unsubscribe(name:string,handler:(data:any)=>void){events.get(name)?.delete(handler);}},
 RestAPI:{async get(){return{body:[{sound_id:'1',name:'Son de démonstration',available:true}]};},async post(options:any){calls.push(options);return{};}},
 PopoutWindowStore:{getWindowOpen:()=>!!document.getElementById('studio-mini-fixture'),getWindow:()=>window},
 PopoutActions:{open(key:string,render:()=>React.ReactNode){calls.push({type:'popout',key});const element=document.createElement('div');element.id='studio-mini-fixture';element.style.cssText='position:fixed;top:30px;left:30px;width:320px;z-index:20000';document.body.append(element);miniRoot=createRoot(element);miniRoot.render(render());},close(){miniRoot?.unmount();miniRoot=undefined;document.getElementById('studio-mini-fixture')?.remove();},setAlwaysOnTop(key:string,value:boolean){calls.push({type:'alwaysOnTop',key,value});}}
};
fixture.__studioFixture={
 '@webpack/common':common,
 '@webpack':{findStoreLazy:()=>({...store,isSpeaking:(id:string)=>id==='1366054228480753755'}),findComponentByCodeLazy:()=>({children}:any)=>children},
 '@api/Badges':{addProfileBadge:(badge:any)=>badges.add(badge),removeProfileBadge:(badge:any)=>badges.delete(badge)}
};
fixture.VencordNative={pluginHelpers:{PulseCord:{async communityRequest(_operation:string,body:string){const data=JSON.parse(body);calls.push({type:'registry',body:data});return{status:200,body:JSON.stringify(data.action==='profiles'?{format:1,profiles:{'669936721730863105':{title:'Profil de démonstration',bio:'Une carte partagée entre clients PulseCord.',color:'#f8c332',banner:'',animated:true}}}:{ok:true})};}}}};
fixture.__studioTest={calls,badges,emit(name:string,data:any){for(const handler of events.get(name)??[])handler(data);},listenerCount:()=>[...events.values()].reduce((n,set)=>n+set.size,0),storeListenerCount:()=>storeListeners.size,refresh(){revision++;for(const listener of storeListeners)listener();}};
