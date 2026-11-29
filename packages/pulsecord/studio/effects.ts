// SPDX-License-Identifier: GPL-3.0-or-later
import { configSnapshot } from "./storage";
const incoming = new Set<string>();
export function noteIncomingMessage(id: unknown) { if (typeof id === "string" && /^\d{17,20}$/.test(id)) { incoming.add(id); if (incoming.size > 200) incoming.delete(incoming.values().next().value!); } }
export function motionAllowed() { return !document.hidden && document.hasFocus() && (!configSnapshot().respectReducedMotion || !matchMedia("(prefers-reduced-motion: reduce)").matches); }
export function startMessageEffects() {
    const selector = '[id^="chat-messages-"]', seen = new Set<string>();
    for (const element of document.querySelectorAll<HTMLElement>(selector)) seen.add(element.id);
    const animations = new Set<Animation>();
    let observer: MutationObserver | undefined, locator: MutationObserver | undefined, root: Element | null = null;
    function enter(element: HTMLElement) {
        if (!element.id || seen.has(element.id)) return;
        seen.add(element.id); if (seen.size > 3000) seen.delete(seen.values().next().value!);
        const id = element.id.split("-").at(-1)!;
        if (!incoming.delete(id)) return;
        const config = configSnapshot();
        if (!config.messageEffects || !motionAllowed() || !element.isConnected || !element.getClientRects().length) return;
        const end = { opacity: 1, transform: "translateY(0) scale(1)", filter: "blur(0px)" };
        const start = config.effect === "fade" ? { ...end, opacity: 0.45 } : { opacity: 0.5, transform: config.effect === "spring" ? "translateY(5px) scale(.98)" : "translateY(6px) scale(1)", filter: "blur(1px)" };
        const animation = element.animate([start, end], { duration: config.duration, easing: "cubic-bezier(.16,1,.3,1)" });
        animations.add(animation); void animation.finished.catch(() => {}).finally(() => animations.delete(animation));
    }
    observer = new MutationObserver(records => {
        let budget = 30;
        for (const record of records) for (const node of record.addedNodes) {
            if (!(node instanceof HTMLElement) || budget <= 0) continue;
            if (node.matches(selector)) { enter(node); budget--; }
            for (const child of node.querySelectorAll<HTMLElement>(selector)) { if (budget-- <= 0) break; enter(child); }
        }
    });
    function locate() {
        if (root?.isConnected) return;
        observer?.disconnect(); root = document.querySelector('[data-list-id="chat-messages"],#chat-messages');
        if (!root) return;
        for (const element of root.querySelectorAll<HTMLElement>(selector)) seen.add(element.id);
        observer!.observe(root, { childList: true, subtree: true });
    }
    locator = new MutationObserver(locate); locator.observe(document.getElementById("app-mount") ?? document.body, { childList: true, subtree: true }); locate();
    return () => { observer?.disconnect(); locator?.disconnect(); for (const animation of animations) animation.cancel(); animations.clear(); seen.clear(); incoming.clear(); };
}
export function animateReaction(messageId: string) {
    if (!/^\d+$/.test(messageId) || !configSnapshot().reactionEffects || !motionAllowed()) return;
    const message = document.querySelector(`[id^="chat-messages-"][id$="-${messageId}"]`);
    const reaction = message?.querySelector<HTMLElement>('[class*="reaction_"]');
    reaction?.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }], { duration: 220, easing: "ease-out" });
}
