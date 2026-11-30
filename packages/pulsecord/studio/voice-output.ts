// SPDX-License-Identifier: GPL-3.0-or-later
import { FluxDispatcher, MediaEngineStore } from "@webpack/common";
export interface OutputDevice { id: string; name: string }
interface OutputState { enabled: boolean; outputId: string; inputId: string; outputName: string; inputName: string; error: string }
let state: OutputState = { enabled: false, outputId: "", inputId: "", outputName: "", inputName: "", error: "" };
let previousInput = "", revision = 0;
const listeners = new Set<() => void>();
const elements = new Set<HTMLMediaElement>();
export const outputSnapshot = () => state;
export const subscribeOutput = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function change(patch: Partial<OutputState>) { state = { ...state, ...patch }; for (const listener of listeners) listener(); }
export async function voiceDevices(): Promise<{ outputs: OutputDevice[]; inputs: OutputDevice[] }> {
    if (!navigator.mediaDevices?.enumerateDevices || !("setSinkId" in HTMLMediaElement.prototype)) throw Error("La sélection de sortie audio n'est pas disponible dans ce client.");
    const devices = await navigator.mediaDevices.enumerateDevices();
    return { outputs: devices.filter(device => device.kind === "audiooutput" && device.deviceId !== "default" && device.deviceId !== "communications").map(device => ({ id: device.deviceId, name: device.label || "Sortie audio sans nom" })),
        inputs: Object.values(MediaEngineStore.getInputDevices()).map(device => ({ id: device.id, name: device.name })) };
}
export async function routeAudio(audio: HTMLMediaElement) {
    const token = revision;
    if (state.enabled) {
        audio.pause();
        if (MediaEngineStore.getInputDeviceId() !== state.inputId) { stopVoiceOutput(); throw Error("Le micro Discord a changé. Réactive la diffusion vocale pour reconnecter l'audio."); }
        await audio.setSinkId(state.outputId);
        if (token !== revision || !state.enabled) { await audio.setSinkId(""); throw Error("La diffusion vocale a été arrêtée."); }
    } else if (audio.sinkId) await audio.setSinkId("");
    elements.add(audio);
}
export function releaseAudio(audio: HTMLMediaElement) { elements.delete(audio); }
export function stopVoiceOutput() {
    revision++;
    // Never let a playing vocal clip fall back to the loudspeakers.
    for (const audio of elements) audio.pause();
    if (state.enabled && previousInput && MediaEngineStore.getInputDeviceId() === state.inputId) FluxDispatcher.dispatch({ type: "AUDIO_SET_INPUT_DEVICE", id: previousInput });
    previousInput = ""; navigator.mediaDevices?.removeEventListener("devicechange", deviceChanged);
    change({ enabled: false });
}
export async function startVoiceOutput(outputId: string, inputId: string) {
    const token = ++revision, devices = await voiceDevices();
    if (token !== revision) throw Error("La configuration audio a changé. Réessaie.");
    if (!devices.outputs.some(device => device.id === outputId) || !devices.inputs.some(device => device.id === inputId)) throw Error("Choisis une sortie vers ton câble virtuel et son entrée micro Discord.");
    // Probe before changing Discord's microphone or interrupting playback.
    const probe = new Audio(); try { await probe.setSinkId(outputId); } finally { probe.removeAttribute("src"); }
    if (token !== revision) throw Error("La configuration audio a changé. Réessaie.");
    stopVoiceOutput(); previousInput = MediaEngineStore.getInputDeviceId();
    FluxDispatcher.dispatch({ type: "AUDIO_SET_INPUT_DEVICE", id: inputId });
    change({ enabled: true, outputId, inputId, outputName: devices.outputs.find(device => device.id === outputId)!.name, inputName: devices.inputs.find(device => device.id === inputId)!.name, error: "" });
    navigator.mediaDevices.addEventListener("devicechange", deviceChanged);
}
async function deviceChanged() {
    const token = revision;
    try {
        const devices = await voiceDevices();
        if (token !== revision || !state.enabled) return;
        if (!devices.outputs.some(device => device.id === state.outputId) || !devices.inputs.some(device => device.id === state.inputId)) throw Error("Le périphérique vocal a été déconnecté. Diffusion arrêtée.");
    } catch (error) { if (token === revision && state.enabled) { stopVoiceOutput(); change({ error: String((error as Error).message) }); } }
}
