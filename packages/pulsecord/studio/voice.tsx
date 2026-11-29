// SPDX-License-Identifier: GPL-3.0-or-later
import { findStoreLazy, findComponentByCodeLazy } from "@webpack";
import { ChannelStore, PopoutActions, PopoutWindowStore, React, SelectedChannelStore, UserStore, useStateFromStores, VoiceStateStore } from "@webpack/common";
import { configSnapshot, subscribeConfig, updateConfig } from "./storage";
import { studioCss } from "./theme";
import { Icon } from "./icons";
const SpeakingStore = findStoreLazy("SpeakingStore") as any;
const PopoutWindow = findComponentByCodeLazy("Missing guestWindow reference") as React.ComponentType<any>;
const miniKey = "pulsecord-studio-voice";
export const voiceChannelId = () => SelectedChannelStore.getVoiceChannelId();
export function VoiceList({ editable = false }: { editable?: boolean }) {
    const config = React.useSyncExternalStore(subscribeConfig, configSnapshot);
    const { channel, members } = useStateFromStores([SelectedChannelStore, VoiceStateStore, UserStore, SpeakingStore], () => {
        const id = voiceChannelId(), channel = id ? ChannelStore.getChannel(id) : undefined;
        const states = id ? Object.values(VoiceStateStore.getVoiceStatesForChannel(id) ?? {}) as any[] : [];
        const members = states.map(state => ({ state, user: UserStore.getUser(state.userId ?? state.user_id), speaking: SpeakingStore.isSpeaking(state.userId ?? state.user_id) })).filter(item => item.user);
        return { channel, members };
    });
    if (!channel) return <div className="pcs-empty"><Icon name="voice" size={32} /><h3>Rejoins un salon vocal</h3><p>Les participants et leur prise de parole apparaîtront ici.</p></div>;
    return <section className="pcs-voice"><h3>{channel.name || "Appel privé"}</h3><p className="pcs-muted">{members.length} participant{members.length > 1 ? "s" : ""}</p>
        <ul>{members.map(({ state, user, speaking }) => <li key={user.id} data-speaking={speaking && config.voiceGlow} style={{ "--pcs-person": config.speakerColors[user.id] ?? "#f8c332" } as React.CSSProperties}>
            <span className="pcs-avatar"><img src={user.getAvatarURL?.(undefined, 64, false)} alt="" width={36} height={36} /></span>
            <span className="pcs-person-name">{user.globalName || user.username}<small>{speaking ? "Parle" : state.selfDeaf || state.deaf ? "Casque coupé" : state.selfMute || state.mute ? "Micro coupé" : "Connecté"}</small></span>
            {editable && <input type="color" aria-label={`Couleur de ${user.globalName || user.username}`} value={config.speakerColors[user.id] ?? "#f8c332"} onChange={event => { void updateConfig({ speakerColors: { ...config.speakerColors, [user.id]: event.target.value } }); }} />}
        </li>)}</ul>
    </section>;
}
export function openMiniVoice() {
    if (!voiceChannelId()) throw Error("Rejoins un salon vocal avant d'ouvrir la mini-fenêtre.");
    if (PopoutWindowStore.getWindowOpen(miniKey)) { PopoutWindowStore.getWindow(miniKey)?.focus(); return; }
    PopoutActions.open(miniKey, () => <PopoutWindow withTitleBar windowKey={miniKey} title="PulseCord · Vocal" channelId={voiceChannelId()}><style>{studioCss}</style><div className="pcs-mini"><VoiceList /><p className="pcs-muted">Fenêtre toujours au premier plan</p></div></PopoutWindow>, { defaultWidth: 320, defaultHeight: 400 });
    PopoutActions.setAlwaysOnTop(miniKey, true);
}
export function closeMiniVoice() { if (PopoutWindowStore.getWindowOpen(miniKey)) PopoutActions.close(miniKey); }
