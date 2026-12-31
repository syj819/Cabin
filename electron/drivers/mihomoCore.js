import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';

const children = new Set();
function killAll() {
    for (const child of children) child.kill();
}

import { managedMihomoPath } from './mihomoInstaller.js';

let dataRoot;
export function configureMihomo(root) {
    dataRoot = root;
}
export function hasMihomo() {
    return Boolean(binary());
}

function binary() {
    const options = [
        process.env.CABIN_MIHOMO_PATH,
        dataRoot && managedMihomoPath(dataRoot),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Clash Verge', 'verge-mihomo.exe'),
        path.join(process.resourcesPath || '', 'mihomo', 'mihomo.exe'),
    ];
    const file = options.find(p => p && path.isAbsolute(p) && existsSync(p));
    return file;
}

function launch(config, check, onExit) {
    const exe = binary();
    if (!exe) throw new Error('未找到 Mihomo，请在订阅页安装');
    const dir = mkdtempSync(path.join(tmpdir(), 'cabin-mihomo-'));
    const dispose = () => {
        try { rmSync(dir, { recursive: true, force: true }); } catch { /* temporary cache only */ }
    };
    let child;
    try {
        child = spawn(exe, [...(check ? ['-t'] : []), '-d', dir, '-f', '-'], {
            windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
        });
    } catch {
        dispose();
        throw new Error('Mihomo 启动失败');
    }
    children.add(child);
    if (children.size === 1) process.once('exit', killAll);
    let stopping = false;
    let ready = false;
    let ended = false;
    // Never send raw core output to application logs. It may contain secrets.
    let tail = '';
    const inspect = chunk => {
        tail = (tail + chunk.toString()).slice(-4096);
        if (tail.includes('HTTP proxy listening at: 127.0.0.1:' + config.port)) ready = true;
    };
    child.stdout.on('data', inspect);
    child.stderr.on('data', inspect);
    child.stdin.on('error', () => {});
    child.on('error', () => {});
    const closed = new Promise(resolve => child.once('close', code => {
        ended = true;
        children.delete(child);
        if (!children.size) process.removeListener('exit', killAll);
        dispose();
        resolve(code);
        if (!check) onExit({ unexpected: !stopping, code });
    }));
    child.stdin.end(JSON.stringify(config));
    return {
        closed, ready: () => ready && !ended, ended: () => ended,
        async stop() {
            stopping = true;
            if (!ended) child.kill();
            await closed;
        },
    };
}

export const mihomoCore = {
    async check(config) {
        const handle = launch(config, true);
        const timer = setTimeout(() => void handle.stop(), 10000);
        try {
            if (await handle.closed !== 0) throw new Error('Mihomo 配置校验失败');
        } finally { clearTimeout(timer); }
    },
    async start(config, { onExit }) {
        const handle = launch(config, false, onExit);
        const deadline = Date.now() + 8000;
        while (Date.now() < deadline && !handle.ended()) {
            if (handle.ready()) {
                const connected = await new Promise(resolve => {
                    const socket = net.connect(config.port, '127.0.0.1');
                    socket.once('connect', () => { socket.destroy(); resolve(true); });
                    socket.once('error', () => resolve(false));
                    socket.setTimeout(500, () => { socket.destroy(); resolve(false); });
                });
                if (connected && handle.ready()) return handle;
            }
            await delay(40);
        }
        await handle.stop();
        throw new Error('Mihomo 启动失败，请检查内核和节点配置');
    },
};
