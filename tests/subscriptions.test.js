import { resolveChain } from '../electron/domain/proxyChain.js';
import test from 'node:test';
import { buildMihomoConfig } from '../electron/domain/mihomoConfig.js';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { ProxyService } from '../electron/services/proxyService.js';
import { ProxyCoordinator } from '../electron/services/proxyCoordinator.js';
import { createSubscriptionService, downloadSubscription, parseSubscription } from '../electron/services/subscriptions.js';

const yaml = (port = 1080) => `proxies:
  - { name: Tokyo, type: socks5, server: example.org, port: ${port}, username: test, password: fakePassword }
  - { name: Bad, type: unsupported, server: example.org, port: 443 }
proxy-groups:
  - { name: Test, type: select, proxies: [Tokyo] }
rules:
  - MATCH,DIRECT`;

test('Only Clash nodes are converted, without rules or groups', () => {
    const { candidates, total } = parseSubscription(yaml());
    assert.equal(total, 2);
    assert.equal(candidates.size, 1);
    assert.equal(candidates.get('Tokyo').config.outbounds[0].server_port, 1080);
    assert.doesNotMatch(JSON.stringify(candidates.get('Tokyo')), /MATCH|DIRECT/);
    assert.throws(() => parseSubscription('rules: [MATCH]'));
    assert.throws(() => parseSubscription('proxies: []'));
});

test('Single-hop VLESS is accepted and chained VLESS and SSR have separate reasons', async () => {
    const { candidates, issues } = parseSubscription(`proxies:
  - { name: Single, type: vless, server: example.org, port: 443, tls: true, uuid: 77777777-1111-4111-8111-123456789abc }
  - { name: Chained, type: vless, dialer-proxy: First }
  - { name: Legacy, type: ssr }
  - { name: Single, type: vless }`);
    assert.deepEqual(issues.map(i => i.reason), ['chain', 'ssr', 'duplicate']);
    assert.equal(candidates.get('Single').config.outbounds[0].type, 'vless');
    if (process.env.CABIN_TEST_REAL_CORE) {
        const manager = new ProxyService({ repository: {} });
        const result = await manager.checkSubscriptionNodes([...candidates]);
        assert.equal(result.checked.length, 1);
    }
});

const homeYaml = `proxies:
  - { name: First, type: ssr, server: example.org, port: 10443, cipher: aes-256-cfb, protocol: auth_aes128_md5, obfs: plain, password: test, udp: true, interface-name: test }
  - { name: Home, type: vless, server: example.org, port: 443, uuid: 77777777-1111-4111-8111-123456789abc, dialer-proxy: 家宽前置代理 }
proxy-groups:
  - {name: 家宽前置代理, type: select, proxies: [First, Home, DIRECT]}
rules:
  - MATCH,DIRECT
external-controller: 0.0.0.0:9000`;

test('Home VLESS keeps the exit node with or without an explicit first hop', () => {
    const plain = parseSubscription(homeYaml);
    assert.deepEqual(plain.routes.get('Home').options, ['First']);
    assert.equal(plain.candidates.get('Home').mihomo.length, 1);
    assert.equal(plain.candidates.get('Home').mihomo[0].type, 'vless');
    const choice = new Map([['Home', 'First']]);
    const via = parseSubscription(homeYaml, choice);
    const config = buildMihomoConfig(via.candidates.get('Home').mihomo, 12345);
    assert.deepEqual(config.rules, ['MATCH,Cabin-Exit']);
    assert.equal(config.proxies[0]['dialer-proxy'], config.proxies[1].name);
    assert.equal(config.proxies[1].type, 'ssr');
    assert.equal(config.proxies[1].udp, false);
    assert.equal(config['allow-lan'], false);
    assert.doesNotMatch(JSON.stringify(config), /interface-name|external-controller|DIRECT/);
    for (const changed of [homeYaml.replace('[First, Home', '[Home'), homeYaml.replace(', dialer-proxy: 家宽前置代理', '')]) {
        const missing = parseSubscription(changed, choice);
        assert.equal(missing.candidates.has('Home'), false);
        assert.equal(missing.issues[0].reason, 'missingHop');
    }
});

test('Downloads are bounded and errors omit URL secrets', async () => {
    await assert.rejects(downloadSubscription('file:///private'));
    await assert.rejects(downloadSubscription('https://example.org/?secret', async () =>
        new Response('x'.repeat(1024 * 1024 + 1))), error => !error.message.includes('secret'));
});

test('Download, refresh, retain profile references and unsubscribe', async t => {
    let body = yaml();
    const server = createServer((req, res) => res.end(body));
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => server.close());
    const url = 'http://127.0.0.1:' + server.address().port + '/?token=exampleToken';
    const cache = {};
    const store = {
        get: (key, fallback) => structuredClone(cache[key] ?? fallback),
        set: (key, value) => Object.assign(cache, typeof key === 'string' ? { [key]: value } : key),
    };
    const secretStorage = {
        isEncryptionAvailable: () => true,
        encryptString: s => Buffer.from(s),
        decryptString: b => b.toString(),
    };
    const manager = new ProxyService({ store, secretStorage,
        ...(process.env.CABIN_TEST_REAL_CORE ? {} : { core: { check: async () => {} } }),
    });
    const bindings = [];
    const coordinator = new ProxyCoordinator({
        proxyManager: manager, chromeManager: { getProxyBindings: async () => bindings },
    });
    const { sync, list, remove } = createSubscriptionService(coordinator);
    assert.deepEqual(await sync({ name: 'Work', url }), { changed: 1, skipped: 1, inUse: 0 });
    const [{ id, nodeIds: [proxyId] }] = list();
    assert.equal(list()[0].issues[0].reason, 'protocol');
    const proxy = () => manager.list().find(item => item.id === proxyId);
    assert.equal(proxy().name, '[Work] Tokyo');
    assert.equal(proxy().port, 1080);
    assert.doesNotMatch(JSON.stringify([cache, list()]), /exampleToken|fakePassword/);
    bindings.push({ proxyId, id: 'profile', isRunning: true });
    body = yaml(8000);
    assert.equal((await sync({ id })).inUse, 1);
    assert.equal(proxy().port, 1080);
    assert.equal(list()[0].issues[1].reason, 'busy');
    bindings[0].isRunning = false;
    assert.equal((await sync({ id })).changed, 1);
    assert.equal(proxy().port, 8000);
    assert.equal((await sync({ id })).changed, 0);
    assert.equal(list()[0].nodeIds.length, 1);
    const previousSecret = cache.subscriptions[0].secret;
    await sync({ id, url: url + '2' });
    assert.notEqual(cache.subscriptions[0].secret, previousSecret);
    const nextSecret = cache.subscriptions[0].secret;
    body = 'proxies: []';
    await assert.rejects(sync({ id, url: url + '3' }));
    assert.equal(cache.subscriptions[0].secret, nextSecret);
    await assert.rejects(sync({ id }));
    assert.equal(proxy().port, 8000);
    await remove(id);
    assert.deepEqual(list(), []);
    assert.equal(proxy().port, 8000);
});

test('independent Trojan and residential VLESS form an ordered Mihomo chain', () => {
    const home = parseSubscription(homeYaml).candidates.get('Home');
    const entry = parseSubscription('proxies:\n  - { name: Relay, type: trojan, server: relay.example.org, port: 443, password: example }').candidates.get('Relay');
    const { mihomo } = resolveChain(['entry', 'exit'], 'chain', id => id === 'entry' ? entry : home);
    const config = buildMihomoConfig(mihomo, 0);
    assert.equal(config.proxies[0].type, 'vless');
    assert.equal(config.proxies[1].type, 'trojan');
    assert.equal(config.proxies[0]['dialer-proxy'], config.proxies[1].name);
    assert.deepEqual(config.rules, ['MATCH,Cabin-Exit']);
    assert.equal(home.mihomo.length, 1);
});
