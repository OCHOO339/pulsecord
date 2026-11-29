// SPDX-License-Identifier: GPL-3.0-or-later
import { addProfileBadge, removeProfileBadge, ProfileBadge } from "@api/Badges";
import { createRoot, FluxDispatcher, React, SelectedChannelStore, UserStore } from "@webpack/common";
import { brand } from "../brand";
import { companionImage } from "./assets";
import { loadLibrary, stopAudio } from "./audio";
import { animateReaction, noteIncomingMessage, startMessageEffects } from "./effects";
import { Icon, IconName } from "./icons";
import { CompanionPanel, EffectsPanel, MusicPanel, ProfilePanel, Run, SoundsPanel, useConfig, VoicePanel } from "./panels";
import { getProfile } from "./profiles";
import { soundShortcut } from "./soundboard";
import { closeStorage, configSnapshot, loadConfig, subscribeConfig, updateConfig } from "./storage";
import { studioCss } from "./theme";
import { closeMiniVoice } from "./voice";

type Tab = "voice" | "sounds" | "messages" | "music" | "profile" | "pet";
const tabs: { id: Tab; label: string; icon: IconName }[] = [
    { id: "voice", label: "Vocal", icon: "voice" }, { id: "sounds", label: "Sons", icon: "sound" },
    { id: "messages", label: "Messages", icon: "message" }, { id: "music", label: "Musique", icon: "music" },
    { id: "profile", label: "Profil", icon: "card" }, { id: "pet", label: "Compagnon", icon: "pet" }
];
interface View { open: boolean; tab: Tab; userId?: string; status: string; reaction: number; paused: boolean }
let view: View = { open: false, tab: "voice", status: "", reaction: 0, paused: false };
const viewListeners = new Set<() => void>();
const snapshot = () => view;
const subscribeView = (listener: () => void) => { viewListeners.add(listener); return () => { viewListeners.delete(listener); }; };
function updateView(patch: Partial<View>) { view = { ...view, ...patch }; for (const listener of viewListeners) listener(); }
let oldFocus: HTMLElement | null = null;
export function openStudio(tab: Tab = view.tab, userId?: string) { if (!view.open) oldFocus = document.activeElement as HTMLElement; updateView({ open: true, tab, userId }); }
function closeStudio() { updateView({ open: false }); if (oldFocus?.isConnected) oldFocus.focus({ preventScroll: true }); oldFocus = null; }
const run: Run = (task, success) => { void Promise.resolve().then(task).then(() => { if (success) updateView({ status: success }); }).catch(error => updateView({ status: String(error?.message ?? error) })); };
function reactPet() { updateView({ reaction: view.reaction + 1 }); }
let boundaryClass: React.ComponentType<{ children: React.ReactNode }> | undefined;
function StudioBoundary(props: { children: React.ReactNode }) {
    // Renderer modules load before Discord initializes React. Defer class creation.
    boundaryClass ??= class extends React.Component<{ children: React.ReactNode }, { error: string }> {
        state = { error: "" };
        static getDerivedStateFromError(error: Error) { return { error: error.message }; }
        render() { return this.state.error ? <div className="pcs-root pcs-inline-page" role="status"><h2>Studio momentanément indisponible</h2><p>{this.state.error}</p><button onClick={() => this.setState({ error: "" })}>Réessayer</button></div> : this.props.children; }
    };
    return React.createElement(boundaryClass, props);
}
function Content({ tab, userId }: { tab: Tab; userId?: string }) {
    return <StudioBoundary>{tab === "voice" ? <VoicePanel run={run} /> : tab === "sounds" ? <SoundsPanel run={run} /> : tab === "messages" ? <EffectsPanel run={run} /> : tab === "music" ? <MusicPanel run={run} /> : tab === "profile" ? <ProfilePanel run={run} userId={userId} /> : <CompanionPanel run={run} react={reactPet} />}</StudioBoundary>;
}
function Navigation({ tab }: { tab: Tab }) { return <nav className="pcs-tabs" role="tablist" aria-label="Fonctions du Studio" onKeyDown={event => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault(); const index = tabs.findIndex(item => item.id === tab);
    const target = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    updateView({ tab: tabs[target].id, userId: undefined }); event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]')[target]?.focus();
}}>{tabs.map(item => <button key={item.id} role="tab" tabIndex={tab === item.id ? 0 : -1} aria-selected={tab === item.id} onClick={() => updateView({ tab: item.id, userId: undefined })}><Icon name={item.icon} size={19} />{item.label}</button>)}</nav>; }
function Companion({ reaction, paused }: { reaction: number; paused: boolean }) {
    const config = useConfig(), [reacting, setReacting] = React.useState(false), [position, setPosition] = React.useState(config.petPosition);
    const drag = React.useRef<{ x: number; y: number; right: number; bottom: number; moved: boolean } | undefined>(undefined);
    React.useEffect(() => setPosition(config.petPosition), [config.petPosition.right, config.petPosition.bottom]);
    React.useEffect(() => { if (!reaction || paused) return; setReacting(false); const start = setTimeout(() => setReacting(true), 0); const end = setTimeout(() => setReacting(false), 1500); return () => { clearTimeout(start); clearTimeout(end); }; }, [reaction, paused]);
    if (!config.pet) return null;
    return <div className="pcs-pet" data-reacting={reacting} style={{ right: Math.max(0, Math.min(innerWidth - 82, position.right)), bottom: Math.max(0, Math.min(innerHeight - 88, position.bottom)) }}
        onPointerDown={event => { if (event.button !== 0) return; drag.current = { x: event.clientX, y: event.clientY, right: position.right, bottom: position.bottom, moved: false }; event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { const start = drag.current; if (!start) return; const dx = event.clientX - start.x, dy = event.clientY - start.y; if (Math.abs(dx) + Math.abs(dy) > 5) start.moved = true; if (start.moved) setPosition({ right: Math.max(0, Math.min(innerWidth - 82, start.right - dx)), bottom: Math.max(0, Math.min(innerHeight - 88, start.bottom - dy)) }); }}
        onPointerUp={event => { const start = drag.current; if (!start) return; drag.current = undefined; if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); if (start.moved) run(() => updateConfig({ petPosition: position })); else openStudio("pet"); }}
        onPointerCancel={() => { drag.current = undefined; }}>
        <button aria-label="Compagnon PulseCord : ouvrir le Studio" title="Fais-moi glisser pour me déplacer" onClick={event => { if (event.detail === 0) openStudio("pet"); }}><img src={companionImage || brand.logo} alt="" draggable={false} /></button>{reacting && <span aria-hidden="true" />}
    </div>;
}
function StudioApp() {
    const current = React.useSyncExternalStore(subscribeView, snapshot), config = useConfig();
    const drawer = React.useRef<HTMLElement>(null);
    React.useEffect(() => { if (current.open) drawer.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true }); }, [current.open]);
    const motion = !config.respectReducedMotion || !matchMedia("(prefers-reduced-motion: reduce)").matches;
    return <div className="pcs-root" data-motion={motion} data-paused={current.paused}>
        <Companion reaction={current.reaction} paused={current.paused} />
        <button className="pcs-launcher" aria-expanded={current.open} aria-controls="pulsecord-studio-drawer" title="Studio PulseCord · Ctrl + Alt + Maj + P" onClick={() => current.open ? closeStudio() : openStudio()}><img src={brand.logo} alt="" />Studio</button>
        {current.open && <aside ref={drawer} className="pcs-drawer" id="pulsecord-studio-drawer" aria-label="Studio PulseCord">
            <header className="pcs-drawer-header"><img src={brand.logo} alt="" /><h1 tabIndex={-1}>Studio PulseCord</h1><button className="pcs-icon-button" aria-label="Fermer le Studio" onClick={closeStudio}><Icon name="close" /></button></header>
            <Navigation tab={current.tab} /><main className="pcs-content" role="tabpanel" aria-label={tabs.find(tab => tab.id === current.tab)?.label} key={`${current.tab}:${current.userId ?? ""}`}><Content tab={current.tab} userId={current.userId} /></main>
            {current.status && <div className="pcs-status" role="status"><button aria-label="Masquer le message" onClick={() => updateView({ status: "" })}><Icon name="close" size={14} /></button>{current.status}</div>}
        </aside>}
    </div>;
}
export function StudioSettings() {
    const current = React.useSyncExternalStore(subscribeView, snapshot);
    return <div className="pcs-root pcs-inline-page" data-paused={current.paused}><style>{studioCss}</style><h1>Studio PulseCord</h1><Navigation tab={current.tab} /><div className="pcs-content"><Content tab={current.tab} userId={current.userId} /></div>{current.status && <p role="status">{current.status}</p>}</div>;
}
function CardBadge({ userId }: { userId: string }) {
    const [visible, setVisible] = React.useState(false);
    React.useEffect(() => { let active = true; void getProfile(userId).then(card => { if (active) setVisible(!!card); }).catch(() => {}); return () => { active = false; }; }, [userId]);
    return visible ? <button type="button" style={{ border: 0, background: "transparent", cursor: "pointer", padding: 0, display: "inline-flex" }} title="Voir la carte PulseCord" aria-label="Voir la carte PulseCord" onClick={event => { event.stopPropagation(); openStudio("profile", userId); }}><img src={brand.logo} alt="" width={19} height={19} /></button> : null;
}
const cardBadge: ProfileBadge = { id: "pulsecord-studio-profile", name: "Carte PulseCord", description: "Carte personnalisée partagée sur PulseCord", component: CardBadge };
interface StudioPublic { version: string; open: typeof openStudio; stop: () => void; configure: typeof updateConfig; react: typeof reactPet }
const host = window as Window & { PulseCordStudio?: StudioPublic };
export async function startStudio(options: { open?: boolean; respectReducedMotion?: boolean } = {}) {
    host.PulseCordStudio?.stop();
    let stopped = false, root: ReturnType<typeof createRoot> | undefined, element: HTMLDivElement | undefined, style: HTMLStyleElement | undefined, stopEffects: (() => void) | undefined, unsubscribe: (() => void) | undefined;
    const message = (event: any) => {
        noteIncomingMessage(event.message?.id);
        const author = event.message?.author?.id, self = UserStore.getCurrentUser()?.id;
        if (!author || author === self || document.hidden) return;
        if (event.channelId === SelectedChannelStore.getChannelId() || event.message?.channel_id === SelectedChannelStore.getChannelId() || event.message?.mentions?.some((user: any) => user.id === self)) reactPet();
    };
    const reaction = (event: any) => animateReaction(event.messageId ?? event.message_id ?? "");
    const keyboard = (event: KeyboardEvent) => {
        if (event.code === "KeyP" && event.ctrlKey && event.altKey && event.shiftKey && !event.repeat && !event.getModifierState("AltGraph")) { event.preventDefault(); if (view.open) closeStudio(); else openStudio(); return; }
        if (event.key === "Escape" && view.open && element?.contains(document.activeElement)) { event.preventDefault(); closeStudio(); return; }
        soundShortcut(event, status => updateView({ status, open: true, tab: "sounds" }));
    };
    const visibility = () => updateView({ paused: document.hidden || !document.hasFocus() });
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const configChanged = () => { document.documentElement.toggleAttribute("data-pcs-voice", configSnapshot().voiceGlow); updateView({}); };
    const api: StudioPublic = { version: "1.0.0", open: openStudio, configure: updateConfig, react: reactPet, stop() {
        if (stopped) return; stopped = true; stopEffects?.(); unsubscribe?.();
        document.removeEventListener("keydown", keyboard); document.removeEventListener("visibilitychange", visibility); window.removeEventListener("focus", visibility); window.removeEventListener("blur", visibility); media.removeEventListener("change", configChanged);
        FluxDispatcher.unsubscribe("MESSAGE_CREATE", message); FluxDispatcher.unsubscribe("MESSAGE_REACTION_ADD", reaction);
        removeProfileBadge(cardBadge); closeMiniVoice(); stopAudio(); root?.unmount(); element?.remove(); style?.remove(); closeStorage(); document.documentElement.removeAttribute("data-pcs-voice");
        if (host.PulseCordStudio === api) delete host.PulseCordStudio;
    } };
    host.PulseCordStudio = api;
    await loadConfig().catch(error => updateView({ status: String(error.message ?? error) }));
    if (stopped) return api;
    if (typeof options.respectReducedMotion === "boolean") await updateConfig({ respectReducedMotion: options.respectReducedMotion }).catch(error => updateView({ status: String(error.message ?? error) }));
    await loadLibrary().catch(error => updateView({ status: String(error.message ?? error) }));
    if (stopped) return api;
    style = document.createElement("style"); style.id = "pulsecord-studio-styles"; style.textContent = studioCss; document.head.append(style);
    element = document.createElement("div"); element.id = "pulsecord-studio-root"; document.body.append(element); root = createRoot(element); root.render(<StudioBoundary><StudioApp /></StudioBoundary>);
    addProfileBadge(cardBadge); stopEffects = startMessageEffects(); unsubscribe = subscribeConfig(configChanged); configChanged(); visibility();
    FluxDispatcher.subscribe("MESSAGE_CREATE", message); FluxDispatcher.subscribe("MESSAGE_REACTION_ADD", reaction);
    document.addEventListener("keydown", keyboard); document.addEventListener("visibilitychange", visibility); window.addEventListener("focus", visibility); window.addEventListener("blur", visibility); media.addEventListener("change", configChanged);
    if (options.open) openStudio();
    return api;
}
export function stopStudio() { host.PulseCordStudio?.stop(); }
