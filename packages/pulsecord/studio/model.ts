// SPDX-License-Identifier: GPL-3.0-or-later
export interface ProfileCard { title: string; bio: string; color: string; banner: string; animated: boolean }
export interface StudioConfig {
    messageEffects: boolean; reactionEffects: boolean; voiceGlow: boolean; pet: boolean; petAnimation: boolean;
    respectReducedMotion: boolean; effect: "slide" | "fade" | "spring"; duration: number;
    volume: number; favorites: string[]; speakerColors: Record<string, string>;
    petPosition: { right: number; bottom: number }; profile: ProfileCard;
}
export const defaults: StudioConfig = {
    messageEffects: true, reactionEffects: true, voiceGlow: true, pet: true, petAnimation: true, respectReducedMotion: true,
    effect: "slide", duration: 180, volume: 0.55, favorites: [], speakerColors: {},
    petPosition: { right: 22, bottom: 76 },
    profile: { title: "", bio: "", color: "#f8c332", banner: "", animated: true }
};
export const validId = (value: unknown): value is string => typeof value === "string" && /^[1-9]\d{16,19}$/.test(value) && BigInt(value) <= 18446744073709551615n;
export const validColor = (value: unknown): value is string => typeof value === "string" && /^#[a-f\d]{6}$/i.test(value);
export function cleanProfile(value: Partial<ProfileCard>): ProfileCard {
    const title = String(value.title ?? "").slice(0, 48), bio = String(value.bio ?? "").slice(0, 140);
    let banner = String(value.banner ?? "").trim();
    if (banner) { const url = new URL(banner); if (url.protocol !== "https:" || url.username || url.password || banner.length > 400) throw Error("Utilise une adresse HTTPS de bannière de 400 caractères maximum."); banner = url.href; }
    return { title, bio, color: validColor(value.color) ? value.color : defaults.profile.color, banner, animated: value.animated !== false };
}
export function cleanConfig(raw: Partial<StudioConfig> = {}): StudioConfig {
    const result = { ...defaults, profile: { ...defaults.profile }, speakerColors: {}, favorites: [] } as StudioConfig;
    for (const key of ["messageEffects", "reactionEffects", "voiceGlow", "pet", "petAnimation", "respectReducedMotion"] as const) if (typeof raw[key] === "boolean") result[key] = raw[key]!;
    if (["slide", "fade", "spring"].includes(raw.effect!)) result.effect = raw.effect!;
    if (Number.isFinite(raw.duration)) result.duration = Math.min(350, Math.max(100, raw.duration!));
    if (Number.isFinite(raw.volume)) result.volume = Math.min(1, Math.max(0, raw.volume!));
    result.favorites = [...new Set((raw.favorites ?? []).filter(value => typeof value === "string" && /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n))].slice(0, 16);
    for (const [id, color] of Object.entries(raw.speakerColors ?? {}).slice(0, 100)) if (validId(id) && validColor(color)) result.speakerColors[id] = color;
    if (raw.petPosition) for (const key of ["right", "bottom"] as const) if (Number.isFinite(raw.petPosition[key])) result.petPosition[key] = Math.max(0, Math.min(4000, raw.petPosition[key]));
    try { result.profile = cleanProfile(raw.profile ?? {}); } catch { /* Invalid saved URLs never enter image markup. */ }
    return result;
}
export interface Lyric { time: number; text: string }
export function parseLrc(text: string): Lyric[] {
    if (text.length > 200000) throw Error("Le fichier de paroles dépasse 200 Ko.");
    const lines: Lyric[] = []; let characters = 0;
    for (const line of text.split(/\r?\n/)) {
        const times = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
        const content = line.replace(/\[[^\]]*\]/g, "").trim().slice(0, 500);
        for (const match of times) if (Number(match[2]) < 60 && characters + content.length <= 200000) { lines.push({ time: Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] ?? "0"}`), text: content }); characters += content.length; }
    }
    return lines.sort((a, b) => a.time - b.time).slice(0, 4000);
}
export const formatTime = (seconds: number) => `${Math.floor((Number.isFinite(seconds) ? seconds : 0) / 60)}:${String(Math.floor((Number.isFinite(seconds) ? seconds : 0) % 60)).padStart(2, "0")}`;
