// SPDX-License-Identifier: GPL-3.0-or-later
import { React } from "@webpack/common";
const paths = {
    voice: "M4 13v-1a8 8 0 0 1 16 0v1M4 12H3v6h4v-6H4m16 0h1v6h-4v-6h3M17 20h-5",
    sound: "M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4",
    music: "M9 18V5l11-2v13M9 8l11-2M9 18a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3Zm11-2a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3Z",
    message: "M21 11a8 8 0 0 1-8 8H7l-4 3V7a4 4 0 0 1 4-4h6a8 8 0 0 1 8 8ZM7 9h10M7 13h7",
    card: "M3 5h18v14H3ZM3 10h18M7 14h4m4 0h2",
    pet: "M5 11 3 3l7 4h4l7-4-2 8v5l-7 5-7-5v-5ZM8 12h.01M16 12h.01M10 16h4",
    close: "m6 6 12 12M6 18 18 6", play: "m8 5 11 7-11 7Z", pause: "M8 5v14M16 5v14",
    next: "m5 5 10 7-10 7ZM19 5v14", previous: "m19 5-10 7 10 7ZM5 5v14",
    star: "m12 3 2.8 5.8 6.4.9-4.6 4.5 1.1 6.4-5.7-3-5.7 3 1.1-6.4-4.6-4.5 6.4-.9Z",
    upload: "M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6", trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
    bolt: "m13 2-9 12h7l-1 8 10-13h-8Z", pin: "M8 3h8l-1 7 4 4v2H5v-2l4-4ZM12 16v6",
    volume: "m11 4-6 5H2v6h3l6 5ZM15 8a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14"
};
export type IconName = keyof typeof paths;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>; }
