import { useMemo, useState } from 'react';
import { ArrowsLeftRight, CheckCircle, CloudArrowDown, CloudCheck, TextColumns, X } from '@phosphor-icons/react';
import { SearchField } from './SearchField';
import { Sheet } from './Sheet';
import { VERSIONS, abbrOf, findVersion, type VersionInfo } from '../data/catalog';
import { useLibrary } from '../state/library';
import { useSettings } from '../state/settings';
import { useUI } from '../state/ui';
import { trackFeature } from '../analytics';
import { useT } from '../i18n';
import { Button } from './Button';
import { Chip } from './Chip';
import { Empty } from './Empty';
import { ProgressBar } from './ProgressBar';

const COVERAGE = { nt: 'covNt', ot: 'covOt', partial: 'covPartial' } as const;

/** Pick two Bible versions to read side by side in the reader. */
export function ParallelSheet() {
  const t = useT();
  const [q, setQ] = useState('');
  const [slot, setSlot] = useState<1 | 2>(2);
  const { versionId, compareVersionId, uiLang, set, swapCompare } = useSettings();
  const { installed, downloading, failed, download } = useLibrary();
  const { notify, close } = useUI();

  const activeCompare = compareVersionId && installed[compareVersionId] && compareVersionId !== versionId ? compareVersionId : null;
  const firstInfo = findVersion(versionId);
  const secondInfo = activeCompare ? findVersion(activeCompare) : undefined;

  const names = useMemo(() => new Intl.DisplayNames([uiLang], { type: 'language' }), [uiLang]);
  const native = (code: string) => {
    try {
      return new Intl.DisplayNames([code], { type: 'language' }).of(code) ?? '';
    } catch {
      return '';
    }
  };

  const matches = (v: VersionInfo) => {
    const term = q.trim().toLowerCase();
    return !term || `${names.of(v.lang) ?? v.lang} ${native(v.lang)} ${v.name} ${abbrOf(v.id)}`.toLowerCase().includes(term);
  };

  const mineIds = new Set(Object.keys(installed));
  const mine = VERSIONS.filter((v) => mineIds.has(v.id) && matches(v)).sort((a, b) => {
    const rank = (id: string) => (id === versionId ? 0 : id === activeCompare ? 1 : 2);
    return rank(a.id) - rank(b.id) || a.name.localeCompare(b.name);
  });

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const map = new Map<string, VersionInfo[]>();
    for (const v of VERSIONS) {
      if (installed[v.id]) continue;
      const label = `${names.of(v.lang) ?? v.lang} ${native(v.lang)} ${v.name} ${abbrOf(v.id)}`.toLowerCase();
      if (term && !label.includes(term)) continue;
      map.set(v.lang, [...(map.get(v.lang) ?? []), v]);
    }
    const prefs = [uiLang, ...(navigator.languages ?? [])].map((l) => l.toLowerCase().split('-')[0]);
    const rank = (code: string) => {
      const i = prefs.indexOf(code);
      return i < 0 ? prefs.length : i;
    };
    const collator = new Intl.Collator(uiLang);
    return [...map.entries()].sort(
      ([a], [b]) => rank(a) - rank(b) || collator.compare(names.of(a) ?? a, names.of(b) ?? b),
    );
  }, [q, names, uiLang, installed]);

  const assign = (id: string) => {
    if (slot === 1) {
      if (id === versionId) return;
      set('versionId', id);
      const nextSecond = id === activeCompare ? versionId : activeCompare;
      if (nextSecond) {
        trackFeature('compare');
        notify(t('parallelComparing', { a: abbrOf(id), b: abbrOf(nextSecond) }));
        close();
      } else {
        notify(t('versionToast', { abbr: abbrOf(id) }));
        setSlot(2);
      }
      return;
    }
    if (id === versionId) return;
    set('compareVersionId', id);
    trackFeature('compare');
    notify(t('parallelComparing', { a: abbrOf(versionId), b: abbrOf(id) }));
    close();
  };

  const get = async (id: string) => {
    if (await download(id)) {
      assign(id);
    } else {
      notify(navigator.onLine ? t('downloadError') : t('offlineShort'));
    }
  };

  const stopCompare = () => {
    set('compareVersionId', null);
    notify(t('parallelClosed'));
    close();
  };

  const renderRow = (v: VersionInfo) => {
    const isDown = !!installed[v.id];
    const prog = downloading[v.id];
    const isFirst = v.id === versionId;
    const isSecond = v.id === activeCompare;
    const disabledPick = !isDown || (slot === 2 && isFirst) || (slot === 1 && isFirst);
    const active = (slot === 1 && isFirst) || (slot === 2 && isSecond);

    return (
      <div key={v.id} className={`ver ${active ? 'active' : ''}`}>
        <button
          className="grow"
          disabled={disabledPick}
          onClick={() => assign(v.id)}
          aria-label={`${v.name}${active ? `, ${t('selected')}` : ''}`}
        >
          <div className="nm" dir={v.rtl ? 'rtl' : undefined} style={v.rtl ? { textAlign: 'left' } : undefined}>{v.name}</div>
          <div className="meta">
            <span className="abbr">{abbrOf(v.id)}</span>
            {mineIds.has(v.id) && <Chip>{names.of(v.lang) ?? v.lang}</Chip>}
            {v.coverage && <Chip>{t(COVERAGE[v.coverage])}</Chip>}
            {v.rtl && <Chip>RTL</Chip>}
            {isFirst && <Chip accent>{t('parallelFirst')}</Chip>}
            {isSecond && <Chip accent>{t('parallelSecond')}</Chip>}
            {!isFirst && !isSecond && isDown && <Chip>{t('downloaded')}</Chip>}
            <span className="abbr light">{t.mb(v.sizeMb)}</span>
          </div>
        </button>
        <div className="state">
          {prog !== undefined ? (
            <ProgressBar value={prog} />
          ) : !isDown ? (
            <button
              className="icon-btn"
              aria-label={failed[v.id] ? t('retryDownload', { name: v.name }) : t('downloadVersion', { name: v.name })}
              onClick={() => get(v.id)}
            >
              <CloudArrowDown size={26} weight="light" />
            </button>
          ) : active ? (
            <CheckCircle size={26} weight="fill" aria-label={t('selected')} />
          ) : (
            <CloudCheck size={26} weight="light" aria-label={t('downloaded')} />
          )}
        </div>
      </div>
    );
  };

  return (
    <Sheet
      title={t('parallelTitle')}
      icon={TextColumns}
      onClose={close}
      tall
      pinned={
        <div className="parallel-pin">
          <div className="parallel-slots" role="group" aria-label={t('parallelTitle')}>
            <button
              type="button"
              className={`parallel-slot${slot === 1 ? ' active' : ''}`}
              aria-pressed={slot === 1}
              onClick={() => setSlot(1)}
            >
              <span className="parallel-slot-lbl">{t('parallelFirst')}</span>
              <b>{abbrOf(versionId)}</b>
              <span className="parallel-slot-nm">{firstInfo?.name ?? versionId}</span>
            </button>
            <button
              type="button"
              className="icon-btn parallel-swap"
              disabled={!activeCompare}
              aria-label={t('parallelSwap')}
              title={t('parallelSwap')}
              onClick={() => {
                swapCompare();
                if (activeCompare) notify(t('parallelComparing', { a: abbrOf(activeCompare), b: abbrOf(versionId) }));
              }}
            >
              <ArrowsLeftRight size={20} weight="regular" />
            </button>
            <button
              type="button"
              className={`parallel-slot${slot === 2 ? ' active' : ''}`}
              aria-pressed={slot === 2}
              onClick={() => setSlot(2)}
            >
              <span className="parallel-slot-lbl">{t('parallelSecond')}</span>
              <b>{activeCompare ? abbrOf(activeCompare) : '—'}</b>
              <span className="parallel-slot-nm">{secondInfo?.name ?? t('parallelPickSecond')}</span>
            </button>
          </div>
          <SearchField value={q} onChange={setQ} placeholder={t('searchLibrary')} aria-label={t('searchLibrary')} />
        </div>
      }
      footer={
        activeCompare ? (
          <Button block icon={X} onClick={stopCompare}>{t('parallelStop')}</Button>
        ) : undefined
      }
    >
      {mine.length === 0 && groups.length === 0 && <Empty compact>{t('noVersions')}</Empty>}

      {mine.length > 0 && (
        <section>
          <h2 className="lang-title">{t('myVersions')}</h2>
          {mine.length === 1 && !q && <p className="hint parallel-hint">{t('parallelNeedSecond')}</p>}
          {mine.map(renderRow)}
        </section>
      )}

      {groups.map(([lang, versions]) => {
        const nat = native(lang);
        const loc = names.of(lang) ?? lang;
        return (
          <section key={lang}>
            <h2 className="lang-title">
              {loc}
              {nat && nat !== loc && <small>{nat}</small>}
            </h2>
            {versions.map(renderRow)}
          </section>
        );
      })}
    </Sheet>
  );
}
