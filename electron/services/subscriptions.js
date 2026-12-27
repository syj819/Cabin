import { normalizeMihomoNode } from '../domain/mihomoConfig.js';
import { randomUUID } from 'node:crypto';
import { parseClashYaml } from '../domain/clashYamlParser.js';
import { convertClashProxyToOutbound } from '../domain/clashProxyConverter.js';
import { normalizeProxyConfig } from '../domain/singboxConfig.js';

const MAX_BYTES = 1024 * 1024;

export async function downloadSubscription(url, request = fetch) {
    let target;
    try {
        target = new URL(url);
        if (!['https:', 'http:'].includes(target.protocol) ||
            target.username || target.password) throw new Error();
    } catch {
        throw new Error('请填写有效的 HTTP 或 HTTPS 订阅地址');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
        const response = await request(target, {
            signal: controller.signal,
            headers: { 'User-Agent': 'Clash.Meta/1.19.0', Accept: 'application/yaml, text/yaml, */*' },
        });
        if (!response.ok || !response.body) throw new Error();
        const chunks = [];
        let size = 0;
        for await (const chunk of response.body) {
            size += chunk.length;
            if (size > MAX_BYTES) throw new Error();
            chunks.push(chunk);
        }
        return Buffer.concat(chunks).toString('utf8');
    } catch {
        throw new Error('下载失败，请检查订阅地址、网络及文件大小（上限 1 MiB）');
    } finally {
        clearTimeout(timer);
        controller.abort();
    }
}

export function parseSubscription(text, selected = new Map()) {
    let doc;
    try {
        doc = parseClashYaml(text);
    } catch {
        throw new Error('订阅内容无法解析，请确认返回 Clash YAML');
    }
    const nodes = Array.isArray(doc) ? doc : doc?.proxies;
    if (!Array.isArray(nodes) || !nodes.length) {
        throw new Error('未找到节点，请使用带 proxies 列表的 Clash YAML 订阅');
    }
    const groups = new Map((Array.isArray(doc['proxy-groups']) ? doc['proxy-groups'] : [])
        .filter(g => g?.type === 'select' && Array.isArray(g.proxies))
        .map(g => [g.name, g.proxies]));
    const sources = new Map();
    for (const node of nodes) {
        if (typeof node?.name === 'string' && !node['dialer-proxy'] &&
            ['ssr', 'trojan'].includes(node.type) && !sources.has(node.name.trim())) {
            sources.set(node.name.trim(), node);
        }
    }
    const routes = new Map();
    const candidates = new Map();
    const issues = [];
    const labels = new Map();
    for (const [index, node] of nodes.entries()) {
        const key = typeof node?.name === 'string' ? node.name.trim() : '';
        const type = typeof node?.type === 'string' ? node.type.trim().toLowerCase() : '';
        const protocol = /^[a-z0-9_-]{1,24}$/.test(type) ? type.toUpperCase() : '?';
        const label = { name: key.slice(0, 80) || '#' + (index + 1), protocol };
        if (!key || key.length > 80 || /[\r\n\t]/.test(key) || candidates.has(key)) {
            issues.push({ ...label, reason: candidates.has(key) ? 'duplicate' : 'name' });
            continue;
        }
        try {
            const dialer = node['dialer-proxy'];
            // Only the named home broadband group permits an explicit no-hop
            // override. Never drop an arbitrary chain from another subscription.
            const home = type === 'vless' && typeof dialer === 'string' &&
                dialer.includes('家宽前置代理') && groups.has(dialer);
            if (selected.get(key) && !home) {
                issues.push({ ...label, reason: 'missingHop' });
                continue;
            }
            if (home) {
                const options = [...new Set(groups.get(dialer).filter(n => sources.has(n)))];
                const via = selected.get(key) || '';
                if (via && !options.includes(via)) {
                    issues.push({ ...label, reason: 'missingHop' });
                    continue;
                }
                const mihomo = [normalizeMihomoNode(node)];
                if (via) mihomo.push(normalizeMihomoNode(sources.get(via)));
                candidates.set(key, { mode: 'json', mihomo });
                routes.set(key, { key, options, via });
            } else if (type === 'ssr' && !dialer) {
                candidates.set(key, { mode: 'json', mihomo: [normalizeMihomoNode(node)] });
            } else {
                const { outbound } = convertClashProxyToOutbound(node);
                candidates.set(key, { mode: 'json', config: normalizeProxyConfig(outbound) });
            }
            labels.set(key, label);
        } catch (error) {
            // Only report known categories. Never persist raw node data or errors.
            const message = error.message || '';
            const reason = type === 'ssr' ? 'ssr'
                : message.includes('dialer-proxy') ? 'chain'
                : message.includes('代理协议类型') ? 'protocol'
                : message.includes('UUID') ? 'uuid'
                : message.includes('密码') ? 'password'
                : message.includes('传输') ? 'transport'
                : message.includes('端口') ? 'port'
                : 'config';
            issues.push({ ...label, reason });
        }
    }
    if (!candidates.size) throw new Error('没有可导入的节点，请检查协议和节点字段');
    return { candidates, total: nodes.length, issues, labels, routes };
}

export function createSubscriptionService(integration, download = downloadSubscription) {
    const manager = integration.proxyManager;
    const repository = manager.repository;
    const read = () => repository.store.get('subscriptions', []);
    const pending = new Set();

    function list() {
        const records = new Set(repository.getRecords().map(record => record.id));
        return read().map(({ id, name, updated, skipped, nodes, issues, routes = [] }) => ({
            id, name, updated, skipped, issues, routes,
            nodeIds: nodes.filter(item => records.has(item.id)).map(item => item.id),
        }));
    }

    const remove = id => integration.run(() => {
        if (pending.has(id)) throw new Error('订阅正在更新');
        repository.store.set('subscriptions', read().filter(item => item.id !== id));
    });

    async function sync(input) {
        const previous = input?.id && read().find(item => item.id === input.id);
        if (input?.id && !previous) throw new Error('订阅不存在');
        const name = previous?.name || (typeof input?.name === 'string' && input.name.trim());
        if (!name || name.length > 32 || /[\r\n\t]/.test(name)) throw new Error('请填写 1–32 字的订阅名称');
        const id = previous?.id || randomUUID();
        if (pending.has(id)) throw new Error('订阅正在更新');
        if (!previous && read().some(item => item.name === name)) throw new Error('订阅名称已存在');
        pending.add(id);
        try {
            const secret = previous && input.url === undefined
                ? previous.secret : repository.encryptPayload({ url: input.url });
            const { url } = repository.decrypt(secret);
            const storedRoutes = new Map(previous?.routes?.map(route => [route.key, route]));
            const selected = new Map([...storedRoutes].map(([key, route]) => [key, route.via]));
            if (input.route) {
                const { key, via } = input.route;
                const existing = storedRoutes.get(key);
                if (!existing || (via !== '' && !existing.options.includes(via))) throw new Error('请刷新订阅后重新选择前置代理');
                selected.set(key, via);
            }
            const { candidates, issues, labels, routes } = parseSubscription(await download(url), selected);
            if (input.route && !routes.has(input.route.key)) throw new Error('前置代理或家宽节点不可用，已保留原配置');
            // Keep network I/O and sing-box validation outside the profile operation queue.
            const { checked, rejected } = await manager.checkSubscriptionNodes([...candidates]);
            for (const [key, reason] of rejected) issues.push({ ...labels.get(key), reason });
            if (input.route && rejected.has(input.route.key)) throw new Error('前置代理配置校验失败，已保留原配置');
            if (!checked.length) {
                if (issues.some(issue => issue.reason === 'missingMihomo')) {
                    throw new Error('未找到 Mihomo，请安装 Clash Verge 或设置 CABIN_MIHOMO_PATH');
                }
                throw new Error('全部节点校验失败，请检查节点配置和代理内核');
            }
            return await integration.run(async () => {
                const subscriptions = read().filter(item => item.id !== id);
                if (subscriptions.some(item => item.name === name)) throw new Error('订阅名称已存在');
                const records = new Map(repository.getRecords().map(record => [record.id, record]));
                const old = new Map(previous?.nodes.map(item => [item.key, item.id]));
                const busy = new Set((await integration.chromeManager.getProxyBindings())
                    .filter(binding => binding.isRunning).map(binding => binding.proxyId));
                const changes = [];
                let inUse = 0;
                for (const [key, data] of checked) {
                    const current = records.get(old.get(key));
                    if (current) {
                        if (JSON.stringify(repository.decodePayload(current)) === JSON.stringify(data)) continue;
                        try {
                            manager.assertStopped(current.id);
                        } catch (error) {
                            if (error.code !== 'PROXY_IN_USE') throw error;
                            busy.add(current.id);
                        }
                        if (busy.has(current.id)) {
                            if (input.route?.key === key) throw new Error('请先停止家宽节点和关联环境，再更换前置代理');
                            issues.push({ ...labels.get(key), reason: 'busy' });
                            inUse++;
                            continue;
                        }
                    }
                    const proxyId = current?.id || randomUUID();
                    records.set(proxyId, {
                        id: proxyId, version: 2, name: ('[' + name + '] ' + key).slice(0, 80),
                        payload: repository.encryptPayload(data),
                    });
                    old.set(key, proxyId);
                    changes.push(proxyId);
                }
                if (manager.closed) throw new Error('代理服务正在退出');
                const nodes = [...old].filter(([, proxyId]) => records.has(proxyId))
                    .map(([key, proxyId]) => ({ key, id: proxyId }));
                const skipped = issues.length;
                const failed = new Set(issues.filter(issue => issue.reason !== 'duplicate').map(issue => issue.name));
                for (const [key] of checked) {
                    if (failed.has(key)) continue;
                    if (routes.has(key)) storedRoutes.set(key, routes.get(key));
                    else storedRoutes.delete(key);
                }
                subscriptions.push({ id, name, updated: Date.now(), secret, nodes, skipped, issues,
                    routes: [...storedRoutes.values()].filter(route => records.has(old.get(route.key))) });
                repository.persist([...records.values()], subscriptions);
                for (const proxyId of changes) manager.runtimes.delete(proxyId);
                manager.notifyChange();
                return { changed: changes.length, skipped, inUse };
            });
        } finally {
            pending.delete(id);
        }
    }
    return { list, remove, sync };
}
