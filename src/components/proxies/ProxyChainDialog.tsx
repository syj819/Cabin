import { useState } from 'react';
import {
    Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface,
    DialogTitle, Field, Input, Select, tokens,
} from '@fluentui/react-components';
import { useI18n } from '../../i18n';
import { proxyApi } from '../../services/proxyApi';
import type { ManagedProxy } from '../../types';

interface Props {
    proxies: ManagedProxy[];
    initial?: ManagedProxy;
    preferred?: string[];
    onSaved: (id: string) => void;
    onClose: () => void;
}

export default function ProxyChainDialog({ proxies, initial, preferred, onSaved, onClose }: Props) {
    const { t } = useI18n();
    const [name, setName] = useState(initial?.name || '');
    const [entry, setEntry] = useState(initial?.chain?.[0] || '');
    const [exit, setExit] = useState(initial?.chain?.[1] || '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const local = new Set(preferred);
    const nodes = proxies.filter(p => p.chainEligible && !p.chain && !p.isBuiltin);
    const options = (other: string, current: string) => {
        const render = (p: ManagedProxy) => <option key={p.id} value={p.id} disabled={p.id === other}>
            {p.name} · {p.protocol.toUpperCase()} · {p.host}:{p.port}
        </option>;
        return <>
            <option value="">{t('请选择节点', 'Select a node')}</option>
            {current && !nodes.some(p => p.id === current) &&
                <option value={current} disabled>{t('节点不可用，请重新选择', 'Unavailable — select another node')}</option>}
            {preferred ? <>
                <optgroup label={t('当前订阅', 'This subscription')}>{nodes.filter(p => local.has(p.id)).map(render)}</optgroup>
                <optgroup label={t('其他代理', 'Other proxies')}>{nodes.filter(p => !local.has(p.id)).map(render)}</optgroup>
            </> : nodes.map(render)}
        </>;
    };
    const valid = name.trim() && entry !== exit && [entry, exit].every(id => nodes.some(p => p.id === id));
    async function save() {
        if (!valid || busy) return;
        setBusy(true);
        setError('');
        try {
            const saved = await proxyApi.save({ mode: 'chain', id: initial?.id, name: name.trim(), chain: [entry, exit] });
            onSaved(saved.id);
        } catch (err) {
            setError(err instanceof Error ? err.message.replace(/^.*Error: /, '') : t('保存失败', 'Save failed'));
            setBusy(false);
        }
    }
    return <Dialog open onOpenChange={(_, data) => { if (!data.open && !busy) onClose(); }}>
        <DialogSurface>
            <DialogBody>
                <DialogTitle>{initial ? t('编辑链式代理', 'Edit Proxy Chain') : t('创建链式代理', 'Create Proxy Chain')}</DialogTitle>
                <DialogContent style={{ display: 'grid', gap: 14 }}>
                    <Field label={t('代理链名称', 'Chain name')} required>
                        <Input value={name} disabled={busy} maxLength={80}
                            placeholder={t('例如：香港中转 → 美国出口', 'Example: HK entry → US exit')}
                            onChange={(_, d) => setName(d.value)} />
                    </Field>
                    <Field label={t('前置节点', 'Entry proxy')} required>
                        <Select value={entry} disabled={busy} onChange={(_, d) => setEntry(d.value)}>
                            {options(exit, entry)}
                        </Select>
                    </Field>
                    <Field label={t('出口节点', 'Exit proxy')} required>
                        <Select value={exit} disabled={busy} onChange={(_, d) => setExit(d.value)}>
                            {options(entry, exit)}
                        </Select>
                    </Field>
                    <div style={{ color: tokens.colorNeutralForeground3 }}>
                        {nodes.length < 2 ? t('请先添加至少两个兼容的独立节点。', 'Add at least two compatible standalone nodes first.')
                            : t('浏览器 → 前置节点 → 出口节点 → 网站。保存后，在浏览器环境的代理设置中选择这条链。',
                                'Browser → entry → exit → website. Select the saved chain in your profile settings.')}
                    </div>
                    {error && <div role="alert" style={{ color: tokens.colorPaletteRedForeground1 }}>{error}</div>}
                </DialogContent>
                <DialogActions>
                    <Button disabled={busy} onClick={onClose}>{t('取消', 'Cancel')}</Button>
                    <Button appearance="primary" disabled={busy || !valid} onClick={save}>
                        {busy ? t('校验中…', 'Validating…') : t('保存', 'Save')}
                    </Button>
                </DialogActions>
            </DialogBody>
        </DialogSurface>
    </Dialog>;
}
