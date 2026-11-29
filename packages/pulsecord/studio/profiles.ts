// SPDX-License-Identifier: GPL-3.0-or-later
import type { PluginNative } from "@utils/types";
import { UserStore } from "@webpack/common";
import { cleanProfile, ProfileCard, validId } from "./model";
import { readLocal, writeLocal } from "./storage";
interface KeyPair { publicKey: string; privateKey: string }
const encode = (buffer: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const decode = (value: string) => Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), c => c.charCodeAt(0));
async function request(body: unknown) {
    const native = VencordNative.pluginHelpers.PulseCord as PluginNative<typeof import("../native")>;
    const json = JSON.stringify(body); if (new TextEncoder().encode(json).length > 2048) throw Error("La carte est trop volumineuse.");
    const result = await native.communityRequest("register", json);
    if (result.status !== 200) throw Error(`Le registre des cartes est indisponible (${result.status}). Réessaie dans un instant.`);
    return JSON.parse(result.body);
}
const keyPromises = new Map<string, Promise<KeyPair>>();
function installationKey(userId: string) {
    const existing = keyPromises.get(userId); if (existing) return existing;
    const result = (async () => {
        const saved = await readLocal<KeyPair>(`profile-key:${userId}`); if (saved) return saved;
        const pair = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
        const key = { publicKey: encode(await crypto.subtle.exportKey("raw", pair.publicKey)), privateKey: encode(await crypto.subtle.exportKey("pkcs8", pair.privateKey)) };
        await writeLocal(`profile-key:${userId}`, key); return key;
    })().catch(error => { keyPromises.delete(userId); throw error; });
    if (keyPromises.size > 20) keyPromises.delete(keyPromises.keys().next().value!);
    keyPromises.set(userId, result); return result;
}
const cache = new Map<string, { value: ProfileCard | null; expires: number }>();
export async function getProfile(userId: string): Promise<ProfileCard | null> {
    if (!validId(userId)) return null;
    const saved = cache.get(userId); if (saved && saved.expires > Date.now()) return saved.value;
    const result = await request({ action: "profiles", userIds: [userId] });
    const card = result.profiles?.[userId] ? cleanProfile(result.profiles[userId]) : null;
    if (cache.size > 100) cache.delete(cache.keys().next().value!);
    cache.set(userId, { value: card, expires: Date.now() + 60000 }); return card;
}
export async function publishProfile(profile: ProfileCard | null) {
    const userId = UserStore.getCurrentUser()?.id;
    if (!validId(userId)) throw Error("Connecte un compte Discord avant de publier ta carte.");
    const key = await installationKey(userId), timestamp = Date.now();
    const value = profile === null ? null : cleanProfile(profile);
    const action = value === null ? "profile-delete" : "profile-write";
    const message = `pulsecord-card-v1\n${action}\n${key.publicKey}\n${userId}\n${timestamp}\n${JSON.stringify(value)}`;
    const privateKey = await crypto.subtle.importKey("pkcs8", decode(key.privateKey), { name: "Ed25519" }, false, ["sign"]);
    const signature = encode(await crypto.subtle.sign("Ed25519", privateKey, new TextEncoder().encode(message)));
    if (UserStore.getCurrentUser()?.id !== userId) throw Error("Le compte Discord a changé. Vérifie la carte avant de la publier.");
    await request({ action, userId, publicKey: key.publicKey, timestamp, signature, profile: value });
    cache.delete(userId);
}
