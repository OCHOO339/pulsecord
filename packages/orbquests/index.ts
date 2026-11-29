/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import definePlugin from "@utils/types";
import { findByCodeLazy, findByPropsLazy, findLazy } from "@webpack";
import { ChannelStore, FluxDispatcher, GuildChannelStore, QuestStore, RestAPI } from "@webpack/common";

type TaskName = "WATCH_VIDEO" | "PLAY_ON_DESKTOP" | "STREAM_ON_DESKTOP" | "PLAY_ACTIVITY" | "WATCH_VIDEO_ON_MOBILE";
type Quest = { id: string; config: any; userStatus?: any; };

const SUPPORTED_TASKS: TaskName[] = [
    "WATCH_VIDEO", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY", "WATCH_VIDEO_ON_MOBILE"
];
const PREFIX = "[OrbQuestQueue]";
const DISCOVERY_INTERVAL_MS = 10 * 60_000;
const BACKOFF_MS = 15 * 60_000;

// Discord's own Quest actions. No code injection/eval/console paste is necessary.
const enrollQuest = findByCodeLazy('type:"QUESTS_ENROLL_BEGIN",') as
    (id: string, metadata: Record<string, unknown>) => Promise<{ type?: string; }>;
const refreshQuests = findByCodeLazy("QUESTS_FETCH_CURRENT_QUESTS_BEGIN") as () => Promise<unknown>;
const RunningGameStore = findByPropsLazy("getRunningGames", "getGameForPID") as any;
const ApplicationStreamingStore = findByPropsLazy("getStreamerActiveStreamMetadata") as any;
const QuestCTA = findLazy((m: any) => !!m?.START_QUEST && !!m?.ACCEPT_QUEST) as { START_QUEST: string; ACCEPT_QUEST: string; };

let enabled = false;
let active = false;
let activeController: AbortController | null = null;
let refreshInterval: ReturnType<typeof setInterval> | undefined;
let scanTimeout: ReturnType<typeof setTimeout> | undefined;
const cooldownUntil = new Map<string, number>();
const completedThisSession = new Set<string>();

function log(...args: unknown[]) { console.log(PREFIX, ...args); }
function notice(message: string) {
    log(message);
}

function getQuests(): Quest[] {
    const map = QuestStore?.quests;
    return map instanceof Map ? [...map.values()] as Quest[] : [];
}

function getQuest(id: string): Quest | undefined {
    return (QuestStore as any)?.getQuest?.(id) as Quest | undefined;
}

function isOrbQuest(q: Quest): boolean {
    // Orbs are present in rewardsConfig.rewards[].orbQuantity.
    return !!q.config?.rewardsConfig?.rewards?.some((reward: any) => Number(reward?.orbQuantity) > 0);
}

function taskOf(q: Quest): { name: TaskName; data: any; } | null {
    const tasks = q.config?.taskConfigV2?.tasks ?? q.config?.taskConfig?.tasks;
    if (!tasks) return null;
    for (const name of SUPPORTED_TASKS) {
        if (tasks[name]?.target > 0) return { name, data: tasks[name] };
    }
    return null;
}

function eligible(q: Quest): boolean {
    if (!q?.id || !q.config || !isOrbQuest(q)) return false;
    if (q.userStatus?.claimedAt || completedThisSession.has(q.id)) return false;
    if (new Date(q.config.expiresAt).getTime() <= Date.now()) return false;
    if (!q.userStatus?.completedAt && !taskOf(q)) return false;
    return (cooldownUntil.get(q.id) ?? 0) <= Date.now();
}

function scheduleScan() {
    if (!enabled || scanTimeout) return;
    scanTimeout = setTimeout(() => {
        scanTimeout = undefined;
        void processQueue();
    }, 350);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.reject(new Error("Plugin stopped"));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener("abort", cancel);
            resolve();
        }, ms);
        function cancel() {
            clearTimeout(timer);
            signal.removeEventListener("abort", cancel);
            reject(new Error("Plugin stopped"));
        }
        signal.addEventListener("abort", cancel, { once: true });
    });
}

async function enroll(q: Quest, task: TaskName, signal: AbortSignal) {
    if (q.userStatus?.enrolledAt) return;
    const cta = task === "WATCH_VIDEO" || task === "PLAY_ACTIVITY"
        ? QuestCTA.START_QUEST : QuestCTA.ACCEPT_QUEST;
    const result = await enrollQuest(q.id, {
        questContent: 1, questContentCTA: cta,
        sourceQuestContent: 1, sourceQuestContentCTA: cta,
        questContentPosition: 1, questContentRowIndex: 1
    });
    if (signal.aborted) throw new Error("Plugin stopped");
    if (result?.type && !["success", "previous_in_flight_request"].includes(result.type)) {
        throw new Error(`Enrollment refused: ${result.type}`);
    }
    log(`Accepted: ${q.config.messages?.questName ?? q.id}`);
    await sleep(1000, signal);
}

async function claim(q: Quest, signal: AbortSignal) {
    const fresh = getQuest(q.id) ?? q;
    if (fresh.userStatus?.claimedAt) return;
    const platforms: number[] = fresh.config?.rewardsConfig?.platforms ?? [];
    const platform = platforms.includes(4) ? 4 : (platforms[0] ?? 0);
    await RestAPI.post({
        url: `/quests/${q.id}/claim-reward`,
        body: { platform, location: 1 },
        signal
    } as any);
    notice(`Orbs réclamés : ${q.config.messages?.questName ?? q.id}`);
}

async function videoQuest(q: Quest, task: TaskName, target: number, signal: AbortSignal) {
    let done = Number((getQuest(q.id) ?? q).userStatus?.progress?.[task]?.value ?? 0);
    while (done < target) {
        const step = Math.min(7, target - done);
        await sleep(step * 1000, signal);
        const timestamp = Math.min(target, done + step + Math.random());
        const response = await RestAPI.post({
            url: `/quests/${q.id}/video-progress`, body: { timestamp }, signal
        } as any);
        done = Math.min(target, done + step);
        log(`Video ${q.id}: ${Math.floor(done)}/${target}`);
        if ((response as any)?.body?.completed_at) break;
    }
    if (!signal.aborted) {
        const fresh = getQuest(q.id);
        if (!fresh?.userStatus?.completedAt) {
            await RestAPI.post({ url: `/quests/${q.id}/video-progress`, body: { timestamp: target }, signal } as any);
        }
    }
}

// Wait for Discord's heartbeat events; do not launch another quest until this one finishes.
function waitForHeartbeats(q: Quest, task: TaskName, target: number, signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
        const initial = Number(q.userStatus?.progress?.[task]?.value ?? 0);
        let observed = initial;
        let lastChange = Date.now();
        const deadline = Date.now() + Math.max(240_000, (target - initial) * 1000 + 300_000);
        let settled = false;
        const done = (error?: Error) => {
            if (settled) return;
            settled = true;
            clearInterval(interval);
            FluxDispatcher.unsubscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", heartbeat);
            signal.removeEventListener("abort", cancelled);
            if (error) reject(error);
            else resolve();
        };
        const cancelled = () => done(new Error("Plugin stopped"));
        const heartbeat = (data: any) => {
            const id = data?.questId ?? data?.userStatus?.questId;
            if (id !== q.id) return;
            const progress = Number(data.userStatus?.progress?.[task]?.value ?? data.userStatus?.streamProgressSeconds ?? 0);
            if (progress > observed) {
                observed = progress;
                lastChange = Date.now();
                log(`${q.config.messages?.questName ?? q.id}: ${Math.floor(observed)}/${target}`);
            }
            if (observed >= target || data.userStatus?.completedAt) done();
        };
        const check = () => {
            const fresh = getQuest(q.id);
            const progress = Number(fresh?.userStatus?.progress?.[task]?.value ?? 0);
            if (progress > observed) { observed = progress; lastChange = Date.now(); }
            if (fresh?.userStatus?.completedAt || observed >= target) return done();
            if (Date.now() > deadline || Date.now() - lastChange > 240_000) {
                done(new Error("Aucune progression depuis 4 minutes (ou délai dépassé)"));
            }
        };
        FluxDispatcher.subscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", heartbeat);
        signal.addEventListener("abort", cancelled, { once: true });
        const interval = setInterval(check, 3000);
        check();
    });
}

async function desktopGameQuest(q: Quest, appId: string, target: number, signal: AbortSignal) {
    if (!(window as any).DiscordNative) throw new Error("Nécessite Discord Desktop, pas le navigateur");
    if (!RunningGameStore?.getRunningGames) throw new Error("RunningGameStore introuvable");
    const result = await RestAPI.get({ url: `/applications/public?application_ids=${appId}`, signal } as any);
    const app = (result as any)?.body?.[0];
    if (!app) throw new Error("Application Discord introuvable");
    const exeName = app.executables?.find((e: any) => e.os === "win32")?.name?.replace(">", "")
        ?? app.name.replace(/[\/\\:*?"<>|]/g, "");
    const pid = Math.floor(Math.random() * 30000) + 1000;
    const fakeGame = {
        cmdLine: `C:\\Program Files\\${app.name}\\${exeName}`,
        exeName,
        exePath: `c:/program files/${app.name.toLowerCase()}/${exeName}`,
        hidden: false, isLauncher: false, id: appId, name: app.name,
        pid, pidPath: [pid], processName: app.name, start: Date.now()
    };
    const previousGames = RunningGameStore.getRunningGames();
    const originalGetGames = RunningGameStore.getRunningGames;
    const originalGetForPID = RunningGameStore.getGameForPID;
    try {
        RunningGameStore.getRunningGames = () => [fakeGame];
        RunningGameStore.getGameForPID = (id: number) => id === pid ? fakeGame : undefined;
        FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: previousGames, added: [fakeGame], games: [fakeGame] });
        log(`Simulation du jeu : ${app.name}`);
        await waitForHeartbeats(q, "PLAY_ON_DESKTOP", target, signal);
    } finally {
        RunningGameStore.getRunningGames = originalGetGames;
        RunningGameStore.getGameForPID = originalGetForPID;
        FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: [fakeGame], added: previousGames, games: previousGames });
    }
}

async function streamQuest(q: Quest, appId: string, target: number, signal: AbortSignal) {
    if (!(window as any).DiscordNative) throw new Error("Nécessite Discord Desktop");
    if (!ApplicationStreamingStore?.getStreamerActiveStreamMetadata) throw new Error("ApplicationStreamingStore introuvable");
    const original = ApplicationStreamingStore.getStreamerActiveStreamMetadata;
    try {
        ApplicationStreamingStore.getStreamerActiveStreamMetadata = () => ({
            id: appId, pid: Math.floor(Math.random() * 30000) + 1000, sourceName: null
        });
        log("Un vrai partage d'écran en vocal, avec une autre personne, reste nécessaire.");
        await waitForHeartbeats(q, "STREAM_ON_DESKTOP", target, signal);
    } finally {
        ApplicationStreamingStore.getStreamerActiveStreamMetadata = original;
    }
}

function activityChannel(): string | undefined {
    const dm = (ChannelStore as any)?.getSortedPrivateChannels?.()?.[0]?.id;
    if (dm) return dm;
    const guilds = (GuildChannelStore as any)?.getAllGuilds?.() ?? {};
    return (Object.values(guilds) as any[]).find(g => g?.VOCAL?.length)?.VOCAL?.[0]?.channel?.id;
}

async function activityQuest(q: Quest, target: number, signal: AbortSignal) {
    const channelId = activityChannel();
    if (!channelId) throw new Error("Aucun salon vocal ou privé disponible");
    const streamKey = `call:${channelId}:1`;
    let previousProgress = -1;
    let lastChange = Date.now();
    while (!signal.aborted) {
        const res = await RestAPI.post({
            url: `/quests/${q.id}/heartbeat`, body: { stream_key: streamKey, terminal: false }, signal
        } as any);
        const progress = Number((res as any)?.body?.progress?.PLAY_ACTIVITY?.value ?? 0);
        log(`Activité ${q.id}: ${progress}/${target}`);
        if (progress >= target || (res as any)?.body?.completed_at) {
            await RestAPI.post({ url: `/quests/${q.id}/heartbeat`, body: { stream_key: streamKey, terminal: true }, signal } as any);
            return;
        }
        if (progress > previousProgress) {
            previousProgress = progress;
            lastChange = Date.now();
        }
        if (Date.now() - lastChange > 240_000) throw new Error("Progression de l'activité bloquée");
        await sleep(20_000, signal);
    }
}

async function runOne(q: Quest, signal: AbortSignal) {
    const title = q.config.messages?.questName ?? q.id;
    if (q.userStatus?.completedAt) {
        await claim(q, signal);
        return;
    }
    const task = taskOf(q);
    if (!task) throw new Error("Type de quête non pris en charge");
    await enroll(q, task.name, signal);
    notice(`Quête démarrée : ${title} (${task.name})`);
    const current = getQuest(q.id) ?? q;
    const target = Number(task.data.target);
    const appId = String(q.config.application?.id ?? task.data.applications?.[0]?.id ?? "");
    switch (task.name) {
        case "WATCH_VIDEO":
        case "WATCH_VIDEO_ON_MOBILE":
            await videoQuest(current, task.name, target, signal);
            break;
        case "PLAY_ON_DESKTOP":
            if (!appId) throw new Error("ID d'application manquant");
            await desktopGameQuest(current, appId, target, signal);
            break;
        case "STREAM_ON_DESKTOP":
            if (!appId) throw new Error("ID d'application manquant");
            await streamQuest(current, appId, target, signal);
            break;
        case "PLAY_ACTIVITY":
            await activityQuest(current, target, signal);
            break;
    }
    if (signal.aborted) return;
    await sleep(1500, signal);
    await claim(q, signal);
    log(`Terminé : ${title}`);
}

async function processQueue() {
    if (!enabled || active) return;
    active = true;
    try {
        while (enabled) {
            const pending = getQuests().filter(eligible).sort((a, b) =>
                new Date(a.config.expiresAt).getTime() - new Date(b.config.expiresAt).getTime()
            );
            const next = pending[0];
            if (!next) break;
            const controller = new AbortController();
            activeController = controller;
            try {
                await runOne(next, controller.signal);
                if (!controller.signal.aborted) completedThisSession.add(next.id);
            } catch (error) {
                if (!controller.signal.aborted) {
                    cooldownUntil.set(next.id, Date.now() + BACKOFF_MS);
                    console.warn(PREFIX, `Quête ${next.id} reportée de 15 minutes`, error);
                }
            } finally {
                if (activeController === controller) activeController = null;
            }
        }
    } finally {
        active = false;
    }
}

async function refresh() {
    if (!enabled) return;
    try { await refreshQuests(); }
    catch (error) { console.warn(PREFIX, "Récupération des quêtes impossible", error); }
    scheduleScan();
}

export default definePlugin({
    name: "OrbQuestQueue",
    description: "Détecte, accepte et traite les quêtes Orbs une à la fois, puis réclame les récompenses.",
    authors: [{ name: "Local", id: 1n }],
    flux: {
        QUESTS_FETCH_CURRENT_QUESTS_SUCCESS: scheduleScan,
        QUESTS_ENROLL_SUCCESS: scheduleScan,
        QUESTS_USER_STATUS_UPDATE: scheduleScan,
        QUESTS_CLAIM_REWARD_SUCCESS: scheduleScan
    },
    start() {
        enabled = true;
        completedThisSession.clear();
        cooldownUntil.clear();
        refreshInterval = setInterval(() => void refresh(), DISCOVERY_INTERVAL_MS);
        void refresh();
        scheduleScan();
        log("Activé : uniquement les quêtes donnant des Orbs ; traitement séquentiel.");
    },
    stop() {
        enabled = false;
        activeController?.abort();
        if (refreshInterval) clearInterval(refreshInterval);
        if (scanTimeout) clearTimeout(scanTimeout);
        refreshInterval = undefined;
        scanTimeout = undefined;
        log("Désactivé, tâche active annulée.");
    }
});