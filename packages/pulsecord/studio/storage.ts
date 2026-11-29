// SPDX-License-Identifier: GPL-3.0-or-later
import { cleanConfig, defaults, StudioConfig } from "./model";
let database: Promise<IDBDatabase> | undefined;
function db() {
    return database ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open("PulseCordStudio", 1);
        request.onupgradeneeded = () => request.result.createObjectStore("local");
        request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); database = undefined; }; resolve(request.result); };
        request.onerror = () => { database = undefined; reject(Error("Le stockage Studio est indisponible.")); };
        request.onblocked = () => { database = undefined; reject(Error("Ferme les anciens panneaux Studio pour libérer le stockage.")); };
    });
}
export async function readLocal<T>(key: string): Promise<T | undefined> {
    const store = (await db()).transaction("local", "readonly").objectStore("local");
    return new Promise((resolve, reject) => { const request = store.get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
}
export async function writeLocal(key: string, value: unknown) {
    const transaction = (await db()).transaction("local", "readwrite");
    if (value === undefined) transaction.objectStore("local").delete(key); else transaction.objectStore("local").put(value, key);
    await new Promise<void>((resolve, reject) => { transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); transaction.onabort = () => reject(transaction.error ?? Error("Écriture locale annulée.")); });
}
let config = cleanConfig(defaults), revision = 0;
const listeners = new Set<() => void>();
export const configSnapshot = () => config;
export const subscribeConfig = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
function changed() { revision++; for (const listener of listeners) listener(); }
let saves: Promise<unknown> = Promise.resolve();
export async function loadConfig() { const token = revision; const saved = await readLocal<StudioConfig>("config"); if (token === revision && saved) { config = cleanConfig(saved); changed(); } }
export function updateConfig(patch: Partial<StudioConfig>) {
    config = cleanConfig({ ...config, ...patch }); changed(); const snapshot = config;
    const result = saves.then(() => writeLocal("config", snapshot)); saves = result.catch(() => {}); return result;
}
export function closeStorage() { const closing = database; database = undefined; void saves.finally(() => closing?.then(value => value.close())).catch(() => {}); }
