import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const version = '1.19.35';
const url = 'https://github.com/MetaCubeX/mihomo/releases/download/v' + version +
    '/mihomo-windows-amd64-compatible-v' + version + '.zip';
const archiveHash = 'ef7dd4dfd66a3c0f89325b6a69a946ca0962f5419c2e35df70d64647cde5dc6a';
const exeHash = 'c9fd94ddd922bbf0151d046f3b3db4f4be02da9f8bfc32cf288acde0cd507f27';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
let pending;

export function managedMihomoPath(root) {
    return path.join(root, 'mihomo', version, 'mihomo.exe');
}

async function download(root) {
    if (!root || process.platform !== 'win32' || process.arch !== 'x64') {
        throw new Error('仅支持 Windows x64');
    }
    const target = managedMihomoPath(root);
    const dir = path.dirname(target);
    await mkdir(dir, { recursive: true });
    const temp = await mkdtemp(path.join(dir, 'install-'));
    try {
        const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
        if (!response.ok) throw new Error();
        const chunks = [];
        let length = 0;
        for await (const chunk of response.body) {
            length += chunk.length;
            if (length > 32 * 1024 * 1024) throw new Error();
            chunks.push(chunk);
        }
        const data = Buffer.concat(chunks);
        if (digest(data) !== archiveHash) throw new Error();
        const zip = path.join(temp, 'mihomo.zip');
        await writeFile(zip, data);
        const exe = 'mihomo-windows-amd64-compatible.exe';
        await promisify(execFile)(path.join(process.env.SystemRoot, 'System32', 'tar.exe'),
            ['-xf', zip, '-C', temp, exe], { windowsHide: true, timeout: 60000 });
        const source = path.join(temp, exe);
        if (digest(await readFile(source)) !== exeHash) throw new Error();
        await rename(source, target);
        return true;
    } catch {
        throw new Error('Mihomo 下载、校验或安装失败，请检查网络及目录权限');
    } finally {
        await rm(temp, { recursive: true, force: true });
    }
}

export function installMihomo(root) {
    pending ??= download(root).finally(() => { pending = undefined; });
    return pending;
}
