import { normalizeProxyConfig } from './singboxConfig.js';
import { normalizeMihomoNode } from './mihomoConfig.js';

const tcpTypes = new Set(['http', 'socks', 'shadowsocks', 'trojan', 'vless', 'vmess']);

export function validateChain(ids, self) {
    if (!Array.isArray(ids) || ids.length !== 2 ||
        ids.some(id => typeof id !== 'string' || !id.trim() || id === self) ||
        new Set(ids).size !== ids.length) {
        throw new Error('请选择两个不同的代理节点，不能引用自身');
    }
    return [...ids];
}

export function isChainMember(data) {
    if (!data || data.chain || data.mode === 'direct') return false;
    if (data.mihomo) return data.mihomo.length === 1;
    const config = data.config;
    const node = config?.outbounds?.[0];
    return config?.outbounds?.length === 1 && !config.endpoints?.length &&
        !config.dns && !config.route?.default_domain_resolver && !node.detour &&
        tcpTypes.has(node.type) && !!node.server && !!node.server_port &&
        node.transport?.type !== 'quic' && node.network !== 'udp';
}

// Only translate the common TCP subset. Never silently discard transport or TLS settings.
function toMihomo(data) {
    if (data.mihomo) return normalizeMihomoNode(data.mihomo[0]);
    const n = data.config.outbounds[0];
    const type = { socks: 'socks5', shadowsocks: 'ss' }[n.type] || n.type;
    const tls = n.tls || {};
    const allowed = ['tag', 'type', 'server', 'server_port', 'username', 'password',
        'version', 'method', 'uuid', 'flow', 'tls', 'network', 'packet_encoding'];
    if (Object.keys(n).some(k => !allowed.includes(k)) ||
        Object.keys(tls).some(k => !['enabled', 'server_name', 'insecure', 'utls', 'reality'].includes(k)) ||
        (type === 'socks5' && n.version && n.version !== '5') ||
        (type === 'trojan' && !tls.enabled) ||
        (type !== 'vless' && (tls.reality?.enabled || n.packet_encoding)) ||
        (type === 'ss' && tls.enabled) || (type === 'socks5' && tls.enabled)) {
        throw new Error('与 Mihomo 节点混用仅支持兼容的 TCP 配置，请更换节点');
    }
    return normalizeMihomoNode({
        type, server: n.server, port: n.server_port, username: n.username,
        password: n.password, cipher: n.method, uuid: n.uuid, flow: n.flow,
        tls: !!tls.enabled, [type !== 'vless' ? 'sni' : 'servername']: tls.server_name,
        'skip-cert-verify': tls.insecure, 'packet-encoding': n.packet_encoding,
        'client-fingerprint': tls.utls?.enabled ? tls.utls.fingerprint : undefined,
        'reality-opts': tls.reality?.enabled ? {
            'public-key': tls.reality.public_key, 'short-id': tls.reality.short_id,
        } : undefined,
    });
}

// Stored order is the connection order (entry first). Core configs dial backwards from exit.
export function resolveChain(ids, self, lookup) {
    const members = validateChain(ids, self).map(id => lookup(id));
    if (!members.every(isChainMember)) throw new Error('链中存在不可用节点，不能使用直连、嵌套链或复杂配置');
    if (members.some(m => m.mihomo)) {
        return { mode: 'json', mihomo: members.map(toMihomo).reverse() };
    }
    const outbounds = members.map((m, i) => ({
        ...m.config.outbounds[0], tag: 'hop-' + (i + 1),
        ...(i ? { detour: 'hop-' + i } : {}),
    }));
    return { mode: 'json', ipVersion: members.at(-1).ipVersion,
        config: normalizeProxyConfig({ outbounds, route: { final: outbounds.at(-1).tag } }) };
}
