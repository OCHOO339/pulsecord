// SPDX-License-Identifier: GPL-3.0-or-later
import { React, SoundboardStore, UserStore, useStateFromStores } from "@webpack/common";
import { brand } from "../brand";
import { CompanionArt } from "./companion-art";
import { audioSnapshot, importAudio, nextTrack, playTrack, previewSound, removeAudio, seek, setCover, setLyrics, setVolume, subscribeAudio, togglePlayback } from "./audio";
import { Icon } from "./icons";
import { cleanProfile, formatTime, ProfileCard } from "./model";
import { getProfile, publishProfile } from "./profiles";
import { getSounds, playDiscordSound, refreshSounds, Sound } from "./soundboard";
import { configSnapshot, subscribeConfig, updateConfig } from "./storage";
import { openMiniVoice, VoiceList } from "./voice";
import { voiceDevices, startVoiceOutput, stopVoiceOutput, outputSnapshot, subscribeOutput, OutputDevice } from "./voice-output";
export type Run = (task: () => void | Promise<unknown>, success?: string) => void;
export const useConfig = () => React.useSyncExternalStore(subscribeConfig, configSnapshot);
function VoiceOutputPanel({ run }: { run: Run }) {
    const output = React.useSyncExternalStore(subscribeOutput, outputSnapshot);
    const [devices, setDevices] = React.useState<{ outputs: OutputDevice[]; inputs: OutputDevice[] }>();
    const [sink, setSink] = React.useState(""), [input, setInput] = React.useState("");
    return <section aria-label="Diffusion dans le micro"><h3>Diffuser en vocal</h3>
        <p className="pcs-muted">Envoie la musique et les sons vers un câble virtuel. Avec Voicemeeter : sortie « Voicemeeter Input », micro Discord « Voicemeeter Out B1 ». Active B1 sur la piste virtuelle et sur ton vrai micro dans Voicemeeter pour transmettre les deux.</p>
        <button onClick={() => run(async () => { const next = await voiceDevices(); setDevices(next); setSink(output.enabled ? output.outputId : next.outputs.find(device => /Voicemeeter Input|CABLE Input|BlackHole/i.test(device.name))?.id ?? ""); setInput(output.enabled ? output.inputId : next.inputs.find(device => /Voicemeeter (Out B1|Output)|CABLE Output|BlackHole/i.test(device.name))?.id ?? ""); })}>Détecter les périphériques</button>
        {devices && <><label><span>Sortie vers le câble virtuel</span><select aria-label="Sortie de diffusion" disabled={output.enabled} value={sink} onChange={event => setSink(event.target.value)}><option value="">Choisir une sortie</option>{devices.outputs.map(device => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label>
            <label><span>Entrée micro utilisée par Discord</span><select aria-label="Micro de diffusion" disabled={output.enabled} value={input} onChange={event => setInput(event.target.value)}><option value="">Choisir une entrée</option>{devices.inputs.map(device => <option key={device.id} value={device.id}>{device.name}</option>)}</select></label></>}
        <button className={output.enabled ? "" : "pcs-primary"} disabled={!output.enabled && (!sink || !input)} onClick={() => run(async () => { if (output.enabled) stopVoiceOutput(); else await startVoiceOutput(sink, input); })}>{output.enabled ? "Arrêter la diffusion vocale" : "Activer la diffusion vocale"}</button>
        <p role="status" className="pcs-section-note">{output.error || (output.enabled ? `Sortie connectée : ${output.outputName} → ${output.inputName}. Le bus B1 de Voicemeeter doit être activé. Lance la lecture pour diffuser ; arrêter restaure ton ancien micro.` : "Écoute locale. La diffusion reste désactivée à chaque lancement.")}</p>
    </section>;
}
function Toggle({ checked, onChange, children }: { checked: boolean; onChange: (value: boolean) => void; children: React.ReactNode }) { return <label className="pcs-toggle"><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />{children}</label>; }
function FileInput({ title, accept, multiple = false, onFiles }: { title: string; accept: string; multiple?: boolean; onFiles: (files: File[]) => void }) { return <label className="pcs-label-file"><span>{title}</span><input type="file" accept={accept} multiple={multiple} onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ""; if (files.length) onFiles(files); }} /></label>; }
function RemoveButton({ name, onRemove }: { name: string; onRemove: () => void }) {
    const [confirm, setConfirm] = React.useState(false);
    return confirm ? <span className="pcs-confirm">Retirer ?<button onClick={() => { setConfirm(false); onRemove(); }}>Oui</button><button onClick={() => setConfirm(false)}>Non</button></span>
        : <button className="pcs-icon-button" title={`Retirer ${name}`} aria-label={`Retirer ${name}`} onClick={() => setConfirm(true)}><Icon name="trash" size={16} /></button>;
}
export function VoicePanel({ run }: { run: Run }) {
    const config = useConfig();
    return <><h2>Ton vocal, en petit</h2><p className="pcs-muted">Garde les participants visibles au-dessus de tes autres fenêtres.</p><button className="pcs-primary" onClick={() => run(openMiniVoice)}><Icon name="pin" /> Ouvrir la mini-fenêtre</button>
        <Toggle checked={config.voiceGlow} onChange={value => run(() => updateConfig({ voiceGlow: value }))}>Halo autour de la personne qui parle</Toggle>
        <div className="pcs-divider" /><VoiceList editable /><p className="pcs-muted">Choisis une couleur par personne. La mini-fenêtre reprend ces couleurs.</p></>;
}
export function SoundsPanel({ run }: { run: Run }) {
    const output = React.useSyncExternalStore(subscribeOutput, outputSnapshot);
    const config = useConfig(), library = React.useSyncExternalStore(subscribeAudio, audioSnapshot);
    const nativeSounds = useStateFromStores([SoundboardStore], getSounds);
    const [loaded, setLoaded] = React.useState<Sound[]>([]), [filter, setFilter] = React.useState(""), [busy, setBusy] = React.useState(false);
    const merged = [...new Map([...nativeSounds, ...loaded].map(sound => [sound.soundId, sound])).values()];
    const sounds = merged.filter(sound => sound.name.toLocaleLowerCase().includes(filter.toLocaleLowerCase())).sort((a, b) => {
        const ai = config.favorites.indexOf(a.soundId), bi = config.favorites.indexOf(b.soundId);
        return (ai < 0 ? 100 : ai) - (bi < 0 ? 100 : bi) || a.name.localeCompare(b.name);
    });
    return <><h2>Soundboard</h2><p className="pcs-muted">{output.enabled ? "Les sons passent par ton micro virtuel, sans utiliser le soundboard Nitro." : "Les sons Discord sont joués dans ton salon vocal, selon tes permissions."}</p><VoiceOutputPanel run={run} />
        <button disabled={busy} onClick={() => run(async () => { setBusy(true); try { setLoaded(await refreshSounds()); } finally { setBusy(false); } })}>{busy ? "Chargement…" : "Charger les sons Discord"}</button>
        <input className="pcs-filter" aria-label="Rechercher un son" placeholder="Rechercher un son" value={filter} onChange={event => setFilter(event.target.value)} />
        {!sounds.length && <p className="pcs-section-note">Charge les sons Discord, ou rejoins un serveur pour retrouver ses sons.</p>}
        <ul className="pcs-sounds">{sounds.slice(0, 80).map(sound => { const favorite = config.favorites.indexOf(sound.soundId); return <li key={sound.soundId}><button className="pcs-icon-button" aria-label={`Jouer ${sound.name}`} onClick={() => run(() => playDiscordSound(sound.soundId))}><Icon name="play" size={16} /></button><span title={sound.name}>{sound.name}</span>{favorite >= 0 && favorite < 8 && <kbd>{favorite + 1}</kbd>}<button className="pcs-icon-button" aria-label={`${favorite >= 0 ? "Retirer" : "Ajouter"} ${sound.name} des favoris`} aria-pressed={favorite >= 0} onClick={() => run(async () => { if (favorite < 0 && config.favorites.length >= 16) throw Error("Tu peux conserver 16 favoris maximum."); await updateConfig({ favorites: favorite < 0 ? [...config.favorites, sound.soundId] : config.favorites.filter(id => id !== sound.soundId) }); })}><Icon name="star" size={16} /></button></li>; })}</ul>
        <p className="pcs-muted">Dans Discord : Ctrl + Alt + Maj + 1 à 8 joue les huit premiers favoris.</p><div className="pcs-divider" /><h3>Sons locaux</h3><p className="pcs-muted">{output.enabled ? "Ces sons sont diffusés vers le micro virtuel sélectionné." : "Écoute locale. Active la diffusion vocale ci-dessus pour les envoyer au micro."}</p>
        <FileInput title="Ajouter des sons locaux" accept="audio/*" multiple onFiles={files => run(() => importAudio(files, "sounds"))} />
        <ul className="pcs-sounds">{library.sounds.map(sound => <li key={sound.id}><button className="pcs-icon-button" aria-label={`Écouter ${sound.name}`} onClick={() => run(() => previewSound(sound.id))}><Icon name="play" size={16} /></button><span>{sound.name}</span><RemoveButton name={sound.name} onRemove={() => run(() => removeAudio(sound.id))} /></li>)}</ul>
    </>;
}
export function EffectsPanel({ run }: { run: Run }) {
    const config = useConfig();
    return <><h2>Messages en mouvement</h2><p className="pcs-muted">Des effets locaux sur les nouveaux messages et les réactions. Le contenu envoyé reste celui de Discord.</p>
        <Toggle checked={config.messageEffects} onChange={value => run(() => updateConfig({ messageEffects: value }))}>Animer l'arrivée des messages</Toggle>
        <Toggle checked={config.reactionEffects} onChange={value => run(() => updateConfig({ reactionEffects: value }))}>Animer les réactions</Toggle>
        <label><span>Animation des messages</span><select value={config.effect} onChange={event => run(() => updateConfig({ effect: event.target.value as typeof config.effect }))}><option value="slide">Glissement léger</option><option value="fade">Fondu</option><option value="spring">Petit rebond</option></select></label>
        <label><span>Durée : {config.duration} ms</span><input type="range" min={100} max={350} step={10} value={config.duration} onChange={event => run(() => updateConfig({ duration: Number(event.target.value) }))} /></label>
        <Toggle checked={config.respectReducedMotion} onChange={value => run(() => updateConfig({ respectReducedMotion: value }))}>Respecter la réduction des mouvements du système</Toggle>
        <p className="pcs-section-note">Les effets sont suspendus lorsque Discord est masqué ou sans le focus. Aucun ancien message n'est réanimé à l'ouverture du Studio.</p></>;
}
function useBlobUrl(blob?: Blob) {
    const [url, setUrl] = React.useState("");
    React.useEffect(() => { if (!blob) { setUrl(""); return; } const value = URL.createObjectURL(blob); setUrl(value); return () => URL.revokeObjectURL(value); }, [blob]);
    return url;
}
export function MusicPanel({ run }: { run: Run }) {
    const audio = React.useSyncExternalStore(subscribeAudio, audioSnapshot), config = useConfig();
    const track = audio.tracks.find(item => item.id === audio.current), cover = useBlobUrl(track?.cover);
    const currentLyric = track?.lyrics?.findLastIndex(line => line.time <= audio.position) ?? -1;
    const lyricRef = React.useRef<HTMLDivElement>(null);
    React.useEffect(() => { lyricRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest", behavior: "auto" }); }, [currentLyric]);
    return <><h2>Musique</h2><p className="pcs-muted">Ta bibliothèque locale, avec pochettes et paroles synchronisées.</p><VoiceOutputPanel run={run} />
        {audio.tracks.length ? <><img className="pcs-player-cover" src={cover || brand.logo} alt={track ? `Pochette de ${track.name}` : "PulseCord"} /><div className="pcs-player-title"><h3>{track?.name ?? "Choisis une piste"}</h3><small>{track?.artist ?? `${audio.tracks.length} pistes disponibles`}</small></div>
            <div className="pcs-transport"><button aria-label="Piste précédente" onClick={() => run(() => nextTrack(-1))}><Icon name="previous" /></button><button className="pcs-primary" aria-label={audio.playing ? "Pause" : "Lecture"} onClick={() => run(togglePlayback)}><Icon name={audio.playing ? "pause" : "play"} /></button><button aria-label="Piste suivante" onClick={() => run(() => nextTrack(1))}><Icon name="next" /></button></div>
            <input className="pcs-progress" type="range" aria-label="Position de lecture" min={0} max={audio.duration || 1} step={0.1} value={Math.min(audio.position, audio.duration || 1)} disabled={!audio.current} onChange={event => seek(Number(event.target.value))} /><div className="pcs-time"><span>{formatTime(audio.position)}</span><span>{formatTime(audio.duration)}</span></div>
        </> : <div className="pcs-empty"><Icon name="music" size={32} /><h3>Ajoute ta première piste</h3><p>Les fichiers restent sur cet appareil.</p></div>}
        <label className="pcs-row"><Icon name="volume" size={18} /><span>Volume</span><input className="pcs-grow" type="range" aria-label="Volume local" min={0} max={1} step={0.01} value={config.volume} onChange={event => { const volume = Number(event.target.value); setVolume(volume); run(() => updateConfig({ volume })); }} /></label>
        {audio.error && <p role="status" className="pcs-section-note">{audio.error}</p>}
        {!!track?.lyrics?.length && <div ref={lyricRef} className="pcs-lyrics" aria-label="Paroles">{track.lyrics.map((line, index) => <p key={`${line.time}:${index}`} data-active={index === currentLyric}>{line.text || "♪"}</p>)}</div>}
        <FileInput title="Ajouter des pistes" accept="audio/*" multiple onFiles={files => run(() => importAudio(files, "tracks"))} />
        {track && <><FileInput title="Choisir une pochette" accept="image/png,image/jpeg,image/webp" onFiles={files => run(() => setCover(track.id, files[0]))} /><FileInput title="Importer des paroles LRC" accept=".lrc,text/plain" onFiles={files => run(async () => { if (files[0].size > 200000) throw Error("Le fichier LRC doit faire moins de 200 Ko."); await setLyrics(track.id, await files[0].text()); })} /></>}
        <ul className="pcs-tracks">{audio.tracks.map(item => <li key={item.id}><button className="pcs-icon-button" aria-label={`Lire ${item.name}`} onClick={() => run(() => playTrack(item.id))}><Icon name="play" size={16} /></button><span data-current={item.id === audio.current} title={item.name}>{item.name}</span><RemoveButton name={item.name} onRemove={() => run(() => removeAudio(item.id))} /></li>)}</ul>
    </>;
}
export function ProfilePreview({ profile, fallbackName = "Carte PulseCord", animate = true }: { profile: ProfileCard; fallbackName?: string; animate?: boolean }) {
    return <article className="pcs-profile-card" style={{ "--pcs-card-color": profile.color } as React.CSSProperties}><div className="pcs-profile-banner" data-animate={profile.animated && animate}>{profile.banner && <img src={profile.banner} referrerPolicy="no-referrer" alt="" onError={event => { event.currentTarget.style.display = "none"; }} />}</div><div className="pcs-profile-body"><h3>{profile.title || fallbackName}</h3>{profile.bio && <p>{profile.bio}</p>}<small>Carte personnalisée PulseCord</small></div></article>;
}
export function ProfilePanel({ run, userId }: { run: Run; userId?: string }) {
    const config = useConfig(), me = UserStore.getCurrentUser();
    const [card, setCard] = React.useState<ProfileCard | null>(null), [loading, setLoading] = React.useState(false), [failure, setFailure] = React.useState(""), [publishing, setPublishing] = React.useState(false);
    const [bannerDraft, setBannerDraft] = React.useState(config.profile.banner);
    const other = !!userId && userId !== me?.id;
    React.useEffect(() => { if (!other) return; let active = true; setLoading(true); setFailure(""); void getProfile(userId!).then(value => { if (active) setCard(value); }).catch(error => { if (active) setFailure(String(error.message ?? error)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [userId, other]);
    if (other) return <><h2>Carte PulseCord</h2>{loading ? <p role="status">Chargement de la carte…</p> : failure ? <p role="status">{failure}</p> : card ? <ProfilePreview profile={card} fallbackName={UserStore.getUser(userId!)?.globalName || UserStore.getUser(userId!)?.username} animate={!config.respectReducedMotion || !matchMedia("(prefers-reduced-motion: reduce)").matches} /> : <p className="pcs-section-note">Cet utilisateur n'a pas publié de carte.</p>}</>;
    const edit = (value: Partial<ProfileCard>) => run(() => updateConfig({ profile: { ...config.profile, ...value } }));
    return <><h2>Ta carte PulseCord</h2><p className="pcs-muted">Crée une présentation visible par les autres clients PulseCord après publication.</p><ProfilePreview profile={config.profile} fallbackName={me?.globalName || me?.username} animate={!config.respectReducedMotion || !matchMedia("(prefers-reduced-motion: reduce)").matches} />
        <label><span>Titre</span><input value={config.profile.title} maxLength={48} placeholder={me?.globalName || me?.username || "Ton titre"} onChange={event => edit({ title: event.target.value })} /></label>
        <label><span>Présentation</span><textarea rows={3} maxLength={140} value={config.profile.bio} placeholder="Une courte présentation" onChange={event => edit({ bio: event.target.value })} /></label>
        <label><span>Bannière HTTPS, GIF accepté</span><input type="url" value={bannerDraft} placeholder="https://…" maxLength={400} onChange={event => setBannerDraft(event.target.value)} onBlur={event => run(() => updateConfig({ profile: cleanProfile({ ...config.profile, banner: event.target.value }) }))} /></label>
        <label className="pcs-row"><span className="pcs-grow">Couleur de la carte</span><input type="color" value={config.profile.color} onChange={event => edit({ color: event.target.value })} /></label>
        <Toggle checked={config.profile.animated} onChange={value => edit({ animated: value })}>Animer la bannière</Toggle>
        <p className="pcs-section-note">Publier rend publics ton ID Discord et le contenu de cette carte. La bannière externe peut être chargée par les autres clients. Ta clé privée reste locale. La publication est liée à cet appareil. Une carte n'est pas une identité Discord vérifiée.</p>
        <div className="pcs-actions"><button className="pcs-primary" disabled={publishing} onClick={() => run(async () => { setPublishing(true); try { const profile = cleanProfile({ ...config.profile, banner: bannerDraft }); await updateConfig({ profile }); await publishProfile(profile); } finally { setPublishing(false); } }, "Carte publiée. Les autres clients PulseCord peuvent la consulter.")}>{publishing ? "Publication…" : "Publier ma carte"}</button><button disabled={publishing} onClick={() => run(async () => { setPublishing(true); try { await publishProfile(null); } finally { setPublishing(false); } }, "La carte publiée depuis cet appareil a été retirée.")}>Retirer la carte de cet appareil</button></div>
    </>;
}
export function CompanionPanel({ run, react }: { run: Run; react: () => void }) {
    const config = useConfig();
    return <><h2>Ton compagnon</h2><div className="pcs-pet-preview"><button aria-label="Animer le compagnon" onClick={react}><CompanionArt preview /></button></div><p className="pcs-muted">Il se balance au repos et réagit aux messages de la conversation ouverte ou qui te mentionnent. L'aperçu est lui aussi animé.</p>
        <Toggle checked={config.petAnimation} onChange={value => run(() => updateConfig({ petAnimation: value }))}>Animer le compagnon</Toggle>
        <Toggle checked={config.pet} onChange={value => run(() => updateConfig({ pet: value }))}>Afficher le compagnon</Toggle><p>Fais-le glisser pour le déplacer. Un clic ouvre le Studio.</p><button onClick={react}>Tester sa réaction</button><button onClick={() => run(() => updateConfig({ petPosition: { right: 22, bottom: 76 } }))}>Réinitialiser sa position</button><p className="pcs-section-note">Le compagnon réagit localement : aucun message n'est enregistré ni envoyé au registre.</p></>;
}
