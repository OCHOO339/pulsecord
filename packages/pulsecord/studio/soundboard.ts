// SPDX-License-Identifier: GPL-3.0-or-later
import { ChannelStore, RestAPI, SoundboardStore } from "@webpack/common";
import { voiceChannelId } from "./voice";
import { configSnapshot } from "./storage";
import { outputSnapshot } from "./voice-output";
import { playVocalSound } from "./audio";
export interface Sound { soundId: string; name: string; guildId: string; available: boolean }
const fetched = new Map<string, Sound>();
export function getSounds(): Sound[] {
    const values = SoundboardStore.getSounds();
    const unique = new Map<string, Sound>([...values.values()].flat().map(sound => [sound.soundId, sound]));
    for (const sound of fetched.values()) if (!unique.has(sound.soundId)) unique.set(sound.soundId, sound);
    return [...unique.values()].filter(sound => sound.available || outputSnapshot().enabled).slice(0, 500);
}
export async function refreshSounds() {
    const channelId = voiceChannelId(), guildId = channelId ? ChannelStore.getChannel(channelId)?.guild_id : undefined;
    const responses = await Promise.all([RestAPI.get({ url: "/soundboard-default-sounds" }), ...(guildId ? [RestAPI.get({ url: `/guilds/${guildId}/soundboard-sounds` })] : [])]);
    fetched.clear();
    for (let i = 0; i < responses.length; i++) {
        const body = responses[i].body; const values = Array.isArray(body) ? body : body?.items ?? [];
        for (const item of values.slice(0, 500)) if (typeof item.sound_id === "string" && typeof item.name === "string") fetched.set(item.sound_id, { soundId: item.sound_id, name: item.name, guildId: item.guild_id ?? (i ? guildId : ""), available: item.available !== false });
    }
    return getSounds();
}
let lastPlayed = 0, busy = false;
export async function playDiscordSound(soundId: string) {
    if (busy || Date.now() - lastPlayed < 1500) throw Error("Attends un instant avant de jouer un autre son.");
    const channelId = voiceChannelId(), channel = channelId ? ChannelStore.getChannel(channelId) : undefined;
    const sound = SoundboardStore.getSoundById(soundId) ?? fetched.get(soundId);
    if (!channelId || !channel?.guild_id) throw Error("Rejoins un salon vocal de serveur pour utiliser le soundboard Discord.");
    if (!sound) throw Error("Ce son n'est pas disponible dans Discord.");
    if (outputSnapshot().enabled) { await playVocalSound(sound.soundId); return; }
    if (!sound.available) throw Error("Ce son n'est pas disponible dans Discord.");
    busy = true; lastPlayed = Date.now();
    try {
        await RestAPI.post({ url: `/channels/${channelId}/send-soundboard-sound`, body: { sound_id: sound.soundId, ...(sound.guildId && sound.guildId !== channel.guild_id ? { source_guild_id: sound.guildId } : {}) } });
    } catch { throw Error("Discord n'a pas autorisé ce son. Vérifie les permissions vocales et soundboard du salon."); }
    finally { busy = false; }
}
export function soundShortcut(event: KeyboardEvent, report: (message: string) => void) {
    if (event.repeat || !event.ctrlKey || !event.altKey || !event.shiftKey || event.metaKey || event.getModifierState("AltGraph")) return;
    const number = /^Digit([1-8])$/.exec(event.code); if (!number) return;
    const soundId = configSnapshot().favorites[Number(number[1]) - 1]; if (!soundId) return;
    event.preventDefault(); void playDiscordSound(soundId).catch(error => report(String(error.message ?? error)));
}
