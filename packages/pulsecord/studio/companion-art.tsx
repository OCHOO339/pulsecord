// SPDX-License-Identifier: GPL-3.0-or-later
import { React } from "@webpack/common";
import { companionImage } from "./assets";
import { brand } from "../brand";
import { configSnapshot, subscribeConfig } from "./storage";
export const companionReactionEvent = "pulsecord-companion-reaction";
export function CompanionArt({ preview = false }: { preview?: boolean }) {
    const image = React.useRef<HTMLImageElement>(null);
    const config = React.useSyncExternalStore(subscribeConfig, configSnapshot);
    React.useEffect(() => {
        const element = image.current;
        if (!element || !config.petAnimation) return;
        let stopped = false, reaction: Animation | undefined;
        const reduced = config.respectReducedMotion && matchMedia("(prefers-reduced-motion: reduce)").matches;
        const idle = element.animate(reduced
            ? [{ transform: "translateY(0) scale(1)" }, { transform: "translateY(-3px) scale(1.035)" }, { transform: "translateY(0) scale(1)" }]
            : [{ transform: "translateY(0) rotate(-3deg)" }, { transform: "translateY(-9px) rotate(3deg)" }, { transform: "translateY(0) rotate(-3deg)" }],
        { duration: 2400, iterations: Infinity, easing: "ease-in-out" });
        function react() {
            if (stopped || document.hidden) return;
            reaction?.cancel(); idle.pause();
            const current = element!.animate(reduced
                ? [{ transform: "scale(1)" }, { transform: "scale(1.06)" }, { transform: "scale(1)" }]
                : [{ transform: "translateY(0) scale(1)" }, { transform: "translateY(-17px) rotate(-7deg) scale(1.06)", offset: .4 }, { transform: "translateY(0) scale(1)" }],
            { duration: 580, easing: "cubic-bezier(.16,1,.3,1)" });
            reaction = current;
            void current.finished.then(() => { if (!stopped && reaction === current) { reaction = undefined; if (!document.hidden) idle.play(); } }).catch(() => {});
        }
        function visibility() { if (document.hidden) { reaction?.cancel(); reaction = undefined; idle.pause(); } else if (!reaction) idle.play(); }
        const button = element.parentElement;
        button?.addEventListener("pointerenter", react); button?.addEventListener("focus", react);
        window.addEventListener(companionReactionEvent, react); document.addEventListener("visibilitychange", visibility); visibility();
        return () => { stopped = true; idle.cancel(); reaction?.cancel(); button?.removeEventListener("pointerenter", react); button?.removeEventListener("focus", react); window.removeEventListener(companionReactionEvent, react); document.removeEventListener("visibilitychange", visibility); };
    }, [config.petAnimation, config.respectReducedMotion]);
    return <img ref={image} className="pcs-companion-art" src={companionImage || brand.logo} alt={preview ? "Petit renard doré PulseCord" : ""} width={preview ? 150 : 82} height={preview ? 150 : 82} draggable={false} />;
}
