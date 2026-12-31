// Construct a new, single-route HTTP proxy. Never pass through subscription
// listeners, external controllers, scripts, providers, interfaces or rules.
const fields = {
    http: ['username', 'password', 'tls', 'sni', 'skip-cert-verify'],
    socks5: ['username', 'password'],
    ss: ['cipher', 'password'],
    ssr: ['cipher', 'password', 'protocol', 'protocol-param', 'obfs', 'obfs-param'],
    trojan: ['password', 'sni', 'skip-cert-verify', 'client-fingerprint'],
    vless: ['uuid', 'flow', 'network', 'tls', 'servername', 'client-fingerprint',
        'packet-encoding', 'skip-cert-verify', 'ip-version'],
};

function pick(obj, keys) {
    const result = {};
    for (const key of keys) {
        const value = obj?.[key];
        if (['string', 'number', 'boolean'].includes(typeof value)) result[key] = value;
    }
    return result;
}

export function normalizeMihomoNode(node) {
    const type = String(node?.type || '').toLowerCase();
    const port = Number(node?.port);
    if (!Object.hasOwn(fields, type) || typeof node.server !== 'string' ||
        !node.server.trim() || !Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('无效的 Mihomo 节点');
    }
    if (node.network && node.network !== 'tcp') throw new Error('不支持的传输方式');
    if (type === 'ssr' && (!node.cipher || !node.protocol || !node.obfs || !node.password)) {
        throw new Error('SSR 参数缺失');
    }
    if (type === 'vless' && (!node.uuid || (node.encryption && node.encryption !== 'none'))) {
        throw new Error('VLESS 配置无效');
    }
    const entry = { type, server: node.server.trim(), port, ...pick(node, fields[type]), udp: false };
    if (type === 'vless') {
        if (node['reality-opts']) entry['reality-opts'] = pick(node['reality-opts'], ['public-key', 'short-id']);
        if (node.smux) entry.smux = pick(node.smux, ['enabled', 'protocol', 'max-connections',
            'min-streams', 'max-streams', 'padding']);
    }
    return entry;
}

export function buildMihomoConfig(nodes, port) {
    if (!Array.isArray(nodes) || ![1, 2].includes(nodes.length)) throw new Error('代理链无效');
    const proxies = nodes.map((node, i) => ({
        ...normalizeMihomoNode(node), name: i ? 'Cabin-Hop' : 'Cabin-Exit',
    }));
    if (proxies.length === 2) proxies[0]['dialer-proxy'] = 'Cabin-Hop';
    return {
        port, 'allow-lan': false, 'bind-address': '127.0.0.1', mode: 'rule',
        'log-level': 'info', 'ipv6': true, 'geodata-mode': false,
        profile: { 'store-selected': false, 'store-fake-ip': false },
        proxies, rules: ['MATCH,Cabin-Exit'],
    };
}
