import { useEffect, useState } from 'react';
import { Button, Field, Input, Spinner, makeStyles, tokens } from '@fluentui/react-components';
import { AddRegular, ArrowSyncRegular, DeleteRegular } from '@fluentui/react-icons';
import ProxyChainDialog from './ProxyChainDialog';
import { useI18n } from '../../i18n';
import { getSubscriptionsApi } from '../../services/proxyApi';
import type { ManagedProxy, ProxySubscription } from '../../types';

const useStyles = makeStyles({
    page: { flex: 1, minWidth: 0, overflowY: 'auto', padding: '24px' },
    content: { maxWidth: '960px', margin: '0 auto', display: 'grid', gap: '16px' },
    row: { display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px' },
    grow: { flex: '1 1 200px', minWidth: 0, overflowWrap: 'anywhere' },
    card: {
        border: '1px solid ' + tokens.colorNeutralStroke2,
        backgroundColor: tokens.colorNeutralBackground1,
        borderRadius: tokens.borderRadiusLarge, padding: '18px',
        display: 'grid', gap: '12px',
    },
    muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
    list: { maxHeight: '280px', overflowY: 'auto' },
    node: {
        display: 'flex', padding: '8px 0', gap: '12px',
        borderBottom: '1px solid ' + tokens.colorNeutralStroke2,
    },
    error: { color: tokens.colorPaletteRedForeground1 },
});

function SkipDetails({ item }: { item: ProxySubscription }) {
    const { t } = useI18n();
    const css = useStyles();
    if (!item.skipped) return null;
    if (!item.issues?.length) return <span className={css.muted}>
        {t('旧记录没有跳过明细，请点击更新。', 'Refresh to view reasons for skipped nodes.')}
    </span>;
    const reasons: Record<string, string> = {
        ssr: t('SSR 参数无效或包含代理链', 'Invalid SSR configuration or chain'),
        missingMihomo: t('请安装 Mihomo 后更新订阅', 'Install Mihomo and refresh'),
        missingHop: t('前置节点已失效，保留原配置', 'Hop missing. Previous configuration retained'),
        mihomo: t('未通过 Mihomo 配置校验', 'Rejected by Mihomo'),
        chain: t('需要前置代理，暂不支持 dialer-proxy 链式连接', 'Requires an unsupported dialer-proxy chain'),
        duplicate: t('订阅内节点重名', 'Duplicate node name'),
        name: t('名称为空、超过 80 字或含控制字符', 'Invalid or missing name'),
        protocol: t('当前不支持该协议', 'Unsupported protocol'),
        uuid: t('UUID 缺失或无效', 'Missing or invalid UUID'),
        password: t('密码或认证信息无效', 'Invalid password or authentication'),
        port: t('端口无效', 'Invalid port'),
        transport: t('传输参数不受支持或无效', 'Unsupported or invalid transport'),
        busy: t('节点正在使用，请停止后更新', 'Stop the active proxy and retry'),
        tls: t('TLS 或证书配置无效', 'Invalid TLS or certificate settings'),
        timeout: t('sing-box 校验超时', 'sing-box validation timed out'),
        core: t('未通过 sing-box 配置校验', 'Rejected by sing-box'),
        config: t('节点配置无效或不兼容', 'Invalid or incompatible configuration'),
    };
    const groups = new Map<string, typeof item.issues>();
    for (const issue of item.issues) {
        if (!groups.has(issue.reason)) groups.set(issue.reason, []);
        groups.get(issue.reason)?.push(issue);
    }
    return <div>
        <strong>{t('跳过原因', 'Skipped nodes')}</strong>
        {[...groups].map(([reason, nodes]) => <details key={reason} style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer' }}>{reasons[reason] || reasons.config} · {nodes.length}</summary>
            <div className={css.list}>
                {nodes.map((node, index) => <div className={css.node} key={index}>
                    <span className={css.grow}>{node.name}</span>
                    <span className={css.muted}>{node.protocol}</span>
                </div>)}
            </div>
        </details>)}
    </div>;
}

export default function SubscriptionsPage({ proxies, onRefresh, onProfiles }: {
    proxies: ManagedProxy[];
    onRefresh: () => void;
    onProfiles: () => void;
}) {
    const css = useStyles();
    const { t } = useI18n();
    const api = getSubscriptionsApi();
    const [editor, setEditor] = useState<{ preferred: string[]; initial?: ManagedProxy }>();
    const [core, setCore] = useState<{ available: boolean; canInstall: boolean }>();
    const [items, setItems] = useState<ProxySubscription[]>([]);
    const [name, setName] = useState('');
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [confirm, setConfirm] = useState('');
    const [editing, setEditing] = useState('');
    const [replacement, setReplacement] = useState('');
    const byId = new Map(proxies.map(proxy => [proxy.id, proxy]));

    useEffect(() => {
        let active = true;
        api?.mihomo().then(value => { if (active) setCore(value); }).catch(() => {});
        api?.list().then(list => { if (active) setItems(list); })
            .catch(() => { if (active) setError(t('无法读取订阅', 'Could not load subscriptions')); });
        return () => { active = false; };
    }, [api, t]);

    async function installCore() {
        if (!api || busy) return;
        setBusy('install');
        setError('');
        setMessage('');
        try {
            await api.installMihomo();
            setCore(await api.mihomo());
            setMessage(t('Mihomo 已安装。请更新已有订阅以导入之前跳过的节点。', 'Mihomo installed. Refresh your subscriptions to import skipped nodes.'));
        } catch {
            setError(t('Mihomo 安装失败。请检查 GitHub 连接，或安装 Clash Verge 后重试。', 'Mihomo installation failed. Check GitHub connectivity or install Clash Verge.'));
        } finally { setBusy(''); }
    }

    async function update(id = '', remove = false, newUrl?: string, route?: { key: string; via: string }) {
        if (!api || busy) return;
        setBusy(id || 'new');
        setError('');
        setMessage('');
        setConfirm('');
        try {
            if (remove) {
                await api.remove(id);
                setMessage(t('已取消订阅，节点保留在代理列表中。', 'Subscription removed. Proxies were retained.'));
            } else {
                const result = await api.sync(id ? { id, url: newUrl, route } : { name: name.trim(), url: url.trim() });
                if (!id) { setName(''); setUrl(''); }
                setMessage(t(
                    `新增或更新 ${result.changed} 个节点，跳过 ${result.skipped} 个。在浏览器环境的代理设置中选择节点。`,
                    `Added or updated ${result.changed}, skipped ${result.skipped}. Select a proxy in your profile settings.`,
                ) + (result.inUse ? t('部分节点正在使用，请停止后再更新。', 'Stop active proxies before retrying.') : ''));
                onRefresh();
            }
            setEditing('');
            setReplacement('');
            setItems(await api.list());
        } catch (err) {
            setError(err instanceof Error ? err.message.replace(/^.*Error: /, '') : t('操作失败', 'Operation failed'));
        } finally { setBusy(''); }
    }

    return <section className={css.page}>
        <div className={css.content}>
            <div className={css.row}>
                <div className={css.grow}>
                    <h2 style={{ margin: 0 }}>{t('订阅', 'Subscriptions')}</h2>
                    <span className={css.muted}>{t('导入 Clash YAML 节点，忽略分流规则。', 'Import Clash YAML nodes without routing rules.')}</span>
                </div>
                <Button onClick={onProfiles}>{t('配置浏览器环境', 'Open profiles')}</Button>
            </div>
            {core && !core.available && <div className={css.row}>
                <span className={css.grow}>{t('SSR 和家宽 VLESS 需要 Mihomo。', 'SSR and residential VLESS require Mihomo.')}</span>
                {core.canInstall ? <Button disabled={!!busy} onClick={installCore}>
                    {busy === 'install' ? t('正在下载并校验…', 'Downloading and verifying…') : t('安装 Mihomo', 'Install Mihomo')}
                </Button> : <span>CABIN_MIHOMO_PATH</span>}
            </div>}
            <form className={css.card} onSubmit={event => { event.preventDefault(); void update(); }}>
                <div className={css.row} style={{ alignItems: 'end' }}>
                    <Field label={t('订阅名称', 'Name')} required>
                        <Input type="text" autoComplete="off" value={name} maxLength={32} placeholder={t('例如：工作节点', 'Work')}
                            onChange={(_, data) => setName(data.value)} disabled={!!busy} />
                    </Field>
                    <Field className={css.grow} label={t('订阅地址', 'Subscription URL')} required>
                        <Input type="text" spellCheck={false} autoComplete="off" value={url} placeholder="https://…"
                            onChange={(_, data) => setUrl(data.value)} disabled={!!busy} />
                    </Field>
                    <Button type="submit" appearance="primary" icon={busy === 'new' ? <Spinner size="tiny" /> : <AddRegular />}
                        disabled={!api || !!busy || !name.trim() || !url.trim()}>{t('添加并下载', 'Add and download')}</Button>
                </div>
                <span className={css.muted}>{t('更新按节点名称匹配，保留本地已有节点。只添加可信来源。', 'Refresh matches nodes by name and retains old entries. Use trusted sources only.')}</span>
            </form>
            {error && <div role="alert" className={css.error}>{error}</div>}
            {message && <div role="status">{message}</div>}
            {!items.length && <div className={css.muted}>{t('暂无订阅。添加后可在此查看节点和手动更新。', 'No subscriptions. Add one to inspect and refresh its nodes.')}</div>}
            {items.map(item => <article className={css.card} key={item.id}>
                <div className={css.row}>
                    <div className={css.grow}>
                        <strong>{item.name}</strong>
                        <div className={css.muted}>{new Date(item.updated).toLocaleString()} · {t(`跳过 ${item.skipped} 个`, `${item.skipped} skipped`)}</div>
                    </div>
                    <Button disabled={!!busy} icon={busy === item.id ? <Spinner size="tiny" /> : <ArrowSyncRegular />}
                        onClick={() => update(item.id)}>{t('更新', 'Refresh')}</Button>
                    <Button disabled={!!busy} onClick={() => {
                        setConfirm(''); setEditing(item.id); setReplacement('');
                    }}>{t('更换链接', 'Change URL')}</Button>
                    <Button disabled={!!busy} icon={<DeleteRegular />} onClick={() => { setEditing(''); setReplacement(''); setConfirm(item.id); }}>{t('取消订阅', 'Unsubscribe')}</Button>
                </div>
                {editing === item.id && <form className={css.row} onSubmit={event => {
                    event.preventDefault();
                    void update(item.id, false, replacement.trim());
                }}>
                    <Field className={css.grow} label={t('新订阅地址（成功更新后替换）', 'New URL (saved after successful sync)')}>
                        <Input type="text" spellCheck={false} autoComplete="off" value={replacement}
                            disabled={!!busy} placeholder="https://…" onChange={(_, data) => setReplacement(data.value)} />
                    </Field>
                    <Button type="submit" appearance="primary" disabled={!!busy || !replacement.trim()}>{t('保存并更新', 'Save and refresh')}</Button>
                    <Button type="button" disabled={!!busy} onClick={() => { setEditing(''); setReplacement(''); }}>{t('取消', 'Cancel')}</Button>
                </form>}
                {confirm === item.id && <div className={css.row}>
                    <span className={css.grow}>{t('取消后保留已导入的代理和环境绑定。确认取消？', 'Keep proxies and profile bindings, and remove this subscription?')}</span>
                    <Button onClick={() => setConfirm('')}>{t('返回', 'Back')}</Button>
                    <Button appearance="primary" onClick={() => update(item.id, true)}>{t('确认取消订阅', 'Confirm')}</Button>
                </div>}
                <div className={css.row}>
                    <Button icon={<AddRegular />} disabled={!!busy}
                        onClick={() => setEditor({ preferred: item.nodeIds })}>
                        {t('创建链式代理', 'Create Proxy Chain')}
                    </Button>
                    <span className={css.muted}>{t('自选前置和出口，可跨订阅组合。', 'Choose an entry and exit across subscriptions.')}</span>
                </div>
                {proxies.filter(p => p.chain?.some(id => item.nodeIds.includes(id))).map(p =>
                    <div key={p.id} className={css.row}>
                        <div className={css.grow}>
                            <strong>{p.name}</strong>
                            <div className={css.muted}>{p.host}</div>
                        </div>
                        <Button disabled={!!busy || p.status === 'running'}
                            onClick={() => setEditor({ preferred: item.nodeIds, initial: p })}>
                            {t('编辑', 'Edit')}
                        </Button>
                    </div>)}
                {item.routes.filter(route => route.via).map(route =>
                    <div className={css.row} key={route.key}>
                        <span className={css.grow}>{t('旧版前置', 'Legacy route')} · {route.via} → {route.key}</span>
                        <Button disabled={!!busy} onClick={() => update(item.id, false, undefined, { key: route.key, via: '' })}>
                            {t('恢复为独立出口', 'Restore standalone exit')}
                        </Button>
                    </div>)}
                <details>
                    <summary style={{ cursor: 'pointer' }}>{t(`本地节点（${item.nodeIds.length}）`, `Local nodes (${item.nodeIds.length})`)}</summary>
                    <div className={css.list}>
                        {item.nodeIds.map(id => {
                            const proxy = byId.get(id);
                            return proxy && <div key={id} className={css.node}>
                                <span className={css.grow}>{proxy.name}</span>
                                <span className={css.muted}>{proxy.protocol.toUpperCase()}</span>
                            </div>;
                        })}
                    </div>
                </details>
                <SkipDetails item={item} />
            </article>)}
        </div>
        {editor && <ProxyChainDialog {...editor} proxies={proxies} onClose={() => setEditor(undefined)}
            onSaved={() => {
                setEditor(undefined);
                setError('');
                setMessage(t('代理链已保存，可在浏览器环境中选择。', 'Chain saved. Select it in your profile settings.'));
                onRefresh();
            }} />}
    </section>;
}
