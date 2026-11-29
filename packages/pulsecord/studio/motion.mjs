// SPDX-License-Identifier: GPL-3.0-or-later
// Scoped to Studio. These rules can also be applied to the running client via QuickCSS.
export const studioMotionCss = `
.pcs-root .pcs-launcher{display:none!important}
.pcs-root:not([data-paused=true]) .pcs-drawer{animation:pcs-drawer-fade 120ms ease-out both!important}
.pcs-root:not([data-paused=true]) .pcs-content{animation:pcs-tab-fade 120ms ease-out both!important}
.pcs-root[data-motion=true]:not([data-paused=true]) .pcs-drawer{transform-origin:100% 50%;animation:pcs-drawer-reveal 210ms cubic-bezier(.16,1,.3,1) both!important}
.pcs-root[data-motion=true]:not([data-paused=true]) .pcs-content{animation:pcs-tab-reveal 170ms cubic-bezier(.16,1,.3,1) both!important}
.pcs-root button{transition:background-color 120ms ease-out,border-color 120ms ease-out,color 120ms ease-out!important}
.pcs-root[data-motion=true]:not([data-paused=true]) button{transition:background-color 120ms ease-out,border-color 120ms ease-out,color 120ms ease-out,transform 100ms cubic-bezier(.16,1,.3,1)!important}
.pcs-root[data-motion=true]:not([data-paused=true]) button:active:not(:disabled){transform:scale(.96)}
.pcs-root .pcs-tabs button{position:relative;overflow:hidden}
.pcs-root .pcs-tabs button[aria-selected=true]::after{content:'';position:absolute;height:2px;left:13px;right:13px;bottom:2px;border-radius:2px;background:currentColor}
.pcs-root[data-motion=true]:not([data-paused=true]) .pcs-tabs button[aria-selected=true]::after{animation:pcs-tab-mark 160ms cubic-bezier(.16,1,.3,1) both!important}
.pcs-root .pcs-voice .pcs-avatar,.pcs-mini .pcs-voice .pcs-avatar{transition:border-color 150ms ease-out,box-shadow 150ms ease-out!important}
.pcs-root[data-motion=false] .pcs-voice .pcs-avatar{transition:box-shadow 100ms ease-out!important}
.pcs-root[data-paused=true] .pcs-drawer,.pcs-root[data-paused=true] .pcs-content,.pcs-root[data-paused=true] button,.pcs-root[data-paused=true] button::after{animation:none!important;transition:none!important}
@keyframes pcs-drawer-reveal{from{opacity:.65;transform:translateX(16px);clip-path:inset(0 0 0 9% round 12px)}to{opacity:1;transform:translateX(0);clip-path:inset(0 round 12px)}}
@keyframes pcs-tab-reveal{from{opacity:.55;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
@keyframes pcs-drawer-fade{from{opacity:.7}to{opacity:1}}
@keyframes pcs-tab-fade{from{opacity:.7}to{opacity:1}}
@keyframes pcs-tab-mark{from{transform:scaleX(.25);opacity:.5}to{transform:scaleX(1);opacity:1}}
@media(prefers-reduced-motion:reduce){.pcs-root:not([data-motion=true]) .pcs-drawer{animation-name:pcs-drawer-fade!important}.pcs-root:not([data-motion=true]) .pcs-content{animation-name:pcs-tab-fade!important}.pcs-mini .pcs-voice .pcs-avatar{transition:none!important}}
`;
