// SPDX-License-Identifier: GPL-3.0-or-later
const path = require('node:path');
const fs = process.versions.electron ? require('original-fs') : require('node:fs');

function newer(a, b) {
    const left = a.slice(4).split('.').map(Number), right = b.slice(4).split('.').map(Number);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        if ((left[i] || 0) !== (right[i] || 0)) return (left[i] || 0) > (right[i] || 0);
    }
    return false;
}
function pendingHost(resources) {
    const current = path.dirname(path.resolve(resources)), root = path.dirname(current);
    if (!/^app-\d+(?:\.\d+)*$/.test(path.basename(current)) || !['Discord', 'DiscordPTB', 'DiscordCanary', 'DiscordDevelopment'].includes(path.basename(root))) return;
    if (fs.realpathSync(current) !== current || fs.realpathSync(root) !== root) throw Error('Discord host path is redirected');
    let latest = path.basename(current);
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory() && !entry.isSymbolicLink() && /^app-\d+(?:\.\d+)*$/.test(entry.name) && newer(entry.name, latest)) latest = entry.name;
    }
    if (latest === path.basename(current)) return;
    const target = path.join(root, latest, 'resources');
    if (fs.existsSync(path.join(target, '.mycord.json')) || !fs.existsSync(path.join(target, 'app.asar'))) return;
    return target;
}

function installHostRetention({ app, core, resources, platform = process.platform, log = console }) {
    if (platform !== 'win32') return;
    let readyToQuit = false, repairing;
    app.on('before-quit', event => {
        if (readyToQuit) return;
        if (repairing) { event.preventDefault(); return; }
        let target;
        try { target = pendingHost(resources); }
        catch (error) { log.error('[PulseCord] Host update scan failed', error); return; }
        if (!target) return;
        // Discord spawns the updated executable on will-quit. Delay that handoff
        // until its new resources contain the same verified PulseCord bundle.
        event.preventDefault();
        repairing = (async () => {
            const state = await core.getInstallation(resources);
            await core.install(target, path.join(resources, 'mycord-versions', state.current), path.join(resources, 'mycord-loader.cjs'));
            log.info('[PulseCord] Preserved installation after Discord host update:', path.basename(path.dirname(target)));
        })().catch(error => log.error('[PulseCord] Could not preserve installation after Discord update', error))
            .finally(() => { readyToQuit = true; app.quit(); });
    });
}
module.exports = { installHostRetention, pendingHost };
