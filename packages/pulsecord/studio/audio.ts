// SPDX-License-Identifier: GPL-3.0-or-later
import { Lyric, parseLrc } from "./model";
import { configSnapshot, readLocal, writeLocal } from "./storage";
import { routeAudio, releaseAudio, stopVoiceOutput } from "./voice-output";
export interface LocalAudio { id: string; name: string; artist: string; size: number; cover?: Blob; lyrics?: Lyric[] }
export interface AudioState { tracks: LocalAudio[]; sounds: LocalAudio[]; current: string; playing: boolean; position: number; duration: number; error: string }
let state: AudioState = { tracks: [], sounds: [], current: "", playing: false, position: 0, duration: 0, error: "" };
const listeners = new Set<() => void>();
export const audioSnapshot = () => state;
export const subscribeAudio = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
function change(patch: Partial<AudioState>) { state = { ...state, ...patch }; for (const listener of listeners) listener(); }
let player: HTMLAudioElement | undefined, currentUrl = "", preview: HTMLAudioElement | undefined, previewUrl = "";
let lifecycle = 0;
function getPlayer() {
    if (player) return player;
    player = new Audio(); player.preload = "metadata";
    player.onplay = () => change({ playing: true, error: "" });
    player.onpause = () => change({ playing: false });
    player.ontimeupdate = () => change({ position: player?.currentTime ?? 0 });
    player.onloadedmetadata = () => change({ duration: Number.isFinite(player?.duration) ? player!.duration : 0 });
    player.onerror = () => change({ playing: false, error: "Ce fichier audio ne peut pas être lu. Essaie un MP3, Ogg ou WAV." });
    player.onended = () => { void nextTrack(1).catch(error => change({ error: String(error) })); };
    return player;
}
export async function loadLibrary() {
    const token = lifecycle;
    const saved = await readLocal<{ tracks: LocalAudio[]; sounds: LocalAudio[] }>("library");
    if (token === lifecycle && saved) change({ tracks: saved.tracks.slice(0, 40), sounds: saved.sounds.slice(0, 24) });
}
async function saveLibrary() { await writeLocal("library", { tracks: state.tracks, sounds: state.sounds }); }
function entrySize(item: LocalAudio) { return item.size + (item.cover?.size ?? 0) + (item.lyrics?.reduce((sum, line) => sum + line.text.length * 2 + 16, 0) ?? 0); }
function librarySize() { return [...state.tracks, ...state.sounds].reduce((sum, item) => sum + entrySize(item), 0); }
let operations: Promise<unknown> = Promise.resolve();
function serialize<T>(operation: () => Promise<T>): Promise<T> { const result = operations.then(operation); operations = result.catch(() => {}); return result; }
export function importAudio(files: File[], kind: "tracks" | "sounds") {
    return serialize(async () => {
        const maximum = kind === "tracks" ? 40 : 24;
        for (const file of files) {
            if (state[kind].length >= maximum) throw Error(`La limite est de ${maximum} fichiers. Retire un fichier pour en ajouter un autre.`);
            if (!file.type.startsWith("audio/") && !/\.(mp3|ogg|wav|m4a|flac|opus)$/i.test(file.name)) throw Error("Choisis un fichier audio MP3, Ogg, WAV, M4A ou FLAC.");
            if (!file.size || file.size > (kind === "tracks" ? 60 : 10) * 1024 * 1024) throw Error(kind === "tracks" ? "Chaque piste doit faire au maximum 60 Mo." : "Chaque son doit faire au maximum 10 Mo.");
            const total = librarySize();
            if (total + file.size > 300 * 1024 * 1024) throw Error("La bibliothèque locale est limitée à 300 Mo. Retire des fichiers avant de continuer.");
            const entry = { id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, "").slice(0, 100), artist: "Fichier local", size: file.size };
            await writeLocal(`audio:${entry.id}`, file); change({ [kind]: [...state[kind], entry] }); await saveLibrary();
        }
    });
}
export async function playTrack(id: string) {
    if (!state.tracks.some(track => track.id === id)) throw Error("Cette piste n'est plus dans la bibliothèque.");
    const token = lifecycle, blob = await readLocal<Blob>(`audio:${id}`);
    if (token !== lifecycle) return;
    if (!(blob instanceof Blob)) throw Error("Le fichier local est introuvable. Importe-le à nouveau.");
    const audio = getPlayer(); audio.pause(); if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(blob); audio.src = currentUrl; audio.volume = configSnapshot().volume;
    change({ current: id, position: 0, duration: 0, error: "" });
    try { await routeAudio(audio); await audio.play(); } catch (error) { change({ error: String((error as Error).message || "Clique sur Lecture pour autoriser la lecture audio.") }); }
}
export async function togglePlayback() { if (!state.current) { if (state.tracks[0]) await playTrack(state.tracks[0].id); return; } const audio = getPlayer(); if (audio.paused) { await routeAudio(audio); await audio.play(); } else audio.pause(); }
export async function nextTrack(direction: number) { const list = state.tracks; if (!list.length) return; const index = Math.max(0, list.findIndex(track => track.id === state.current)); await playTrack(list[(index + direction + list.length) % list.length].id); }
export function seek(seconds: number) { if (player && Number.isFinite(seconds)) { player.currentTime = Math.max(0, Math.min(state.duration, seconds)); change({ position: player.currentTime }); } }
export function setVolume(volume: number) { if (player) player.volume = volume; if (preview) preview.volume = volume; }
export function stopPreview() { if (preview) { preview.pause(); releaseAudio(preview); preview.onended = preview.onerror = null; preview.removeAttribute("src"); preview.load(); preview = undefined; } if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = ""; }
export async function previewSound(id: string) {
    const token = lifecycle, blob = await readLocal<Blob>(`audio:${id}`); if (token !== lifecycle) return;
    if (!(blob instanceof Blob)) throw Error("Le son local est introuvable.");
    stopPreview(); previewUrl = URL.createObjectURL(blob); preview = new Audio(previewUrl); preview.volume = configSnapshot().volume;
    const audio = preview; audio.onended = stopPreview; audio.onerror = stopPreview;
    try { await routeAudio(audio); if (preview === audio) await audio.play(); else releaseAudio(audio); } catch (error) { if (preview === audio) stopPreview(); else releaseAudio(audio); throw error; }
}
export async function playVocalSound(soundId: string) {
    if (!/^[1-9]\d{0,19}$/.test(soundId)) throw Error("Identifiant de son invalide.");
    stopPreview(); preview = new Audio(`https://cdn.discordapp.com/soundboard-sounds/${soundId}`);
    const audio = preview; audio.volume = configSnapshot().volume; audio.onended = stopPreview; audio.onerror = stopPreview;
    try { await routeAudio(audio); if (preview === audio) await audio.play(); else releaseAudio(audio); } catch (error) { if (preview === audio) stopPreview(); else releaseAudio(audio); throw error; }
}
export function removeAudio(id: string) {
    return serialize(async () => {
        if (state.current === id) { player?.pause(); if (currentUrl) URL.revokeObjectURL(currentUrl); currentUrl = ""; player?.removeAttribute("src"); change({ current: "", playing: false, position: 0, duration: 0 }); }
        stopPreview(); await writeLocal(`audio:${id}`, undefined);
        change({ tracks: state.tracks.filter(item => item.id !== id), sounds: state.sounds.filter(item => item.id !== id) }); await saveLibrary();
    });
}
export function setCover(id: string, file: File) {
    return serialize(async () => {
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 3 * 1024 * 1024) throw Error("Choisis une pochette PNG, JPEG ou WebP de moins de 3 Mo.");
        const previous = state.tracks.find(track => track.id === id)?.cover?.size ?? 0;
        if (librarySize() - previous + file.size > 300 * 1024 * 1024) throw Error("La bibliothèque locale est limitée à 300 Mo.");
        change({ tracks: state.tracks.map(track => track.id === id ? { ...track, cover: file } : track) }); await saveLibrary();
    });
}
export function setLyrics(id: string, text: string) {
    return serialize(async () => {
        const lyrics = parseLrc(text); if (!lyrics.length) throw Error("Aucune ligne horodatée trouvée. Utilise un fichier LRC comme [00:12.50]Texte.");
        const track = state.tracks.find(track => track.id === id);
        if (track && librarySize() - entrySize(track) + entrySize({ ...track, lyrics }) > 300 * 1024 * 1024) throw Error("La bibliothèque locale est limitée à 300 Mo.");
        change({ tracks: state.tracks.map(track => track.id === id ? { ...track, lyrics } : track) }); await saveLibrary();
    });
}
export function stopAudio() {
    stopVoiceOutput(); if (player) releaseAudio(player);
    lifecycle++; if (player) { player.pause(); player.onplay = player.onpause = player.ontimeupdate = player.onloadedmetadata = player.onerror = player.onended = null; player.removeAttribute("src"); player.load(); player = undefined; }
    if (currentUrl) URL.revokeObjectURL(currentUrl); currentUrl = ""; stopPreview(); change({ playing: false, current: "", position: 0, duration: 0 });
}
