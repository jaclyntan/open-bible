import { useEffect, useState, useSyncExternalStore } from 'react';
import { DeviceMobile, GearSix, Heart, ListChecks, Notepad, ShareNetwork, SunHorizon, TextColumns, Translate, CaretRight, SignOut, UserCircle } from '@phosphor-icons/react';
import { accountAvailable, useAccount, warmAccount } from '../state/account';
import { abbrOf } from '../data/catalog';
import { useLibrary } from '../state/library';
import { useSettings } from '../state/settings';
import { useStudy } from '../state/study';
import { Sheet } from './Sheet';
import { useUI } from '../state/ui';
import { go, type Route } from '../router';
import { useT } from '../i18n';
import { appUrl } from '../link';
import { checkForUpdate } from '../update';
import { installAvailable, requestInstall, subscribeInstall } from '../install';
import { shareOrCopy } from '../share';
import { Row } from './Row';
import { PlanCard } from './PlanCard';

export function MenuSheet() {
  const t = useT();
  const { close, open, notify } = useUI();
  const canInstall = useSyncExternalStore(subscribeInstall, installAvailable);

  const nav = (r: Route) => {
    close();
    go(r);
  };

  const share = async () => {
    const url = appUrl();
    close();
    const result = await shareOrCopy({ title: 'Open Bible', text: t('shareText'), url });
    if (result === 'copied') notify(t('linkCopied'));
    else if (result === 'failed') notify(t('linkCopyFailed'));
  };

  const user = useAccount((s) => s.user);
  const canSignIn = accountAvailable() && !user;
  useEffect(() => {
    if (accountAvailable()) void warmAccount().catch(() => undefined);
  }, []);

  const signIn = async () => {
    const result = await useAccount.getState().signIn();
    if (result === 'restored') notify(t('accountRestored'));
    else if (result === 'offline') notify(t('signInOffline'));
    else if (result === 'failed') notify(t('signInFailed'));
  };

  const [checking, setChecking] = useState(false);
  // Redundant shortcut for the Settings update: tapping the version checks for and applies the latest one.
  const update = async () => {
    if (checking) return;
    setChecking(true);
    const r = await checkForUpdate();
    setChecking(false);
    notify(t(r === 'updating' ? 'updateFound' : r === 'offline' ? 'updateOffline' : 'updateLatest'));
  };

  const signOut = () => void useAccount.getState().signOut().catch(() => notify(t('signInFailed')));

  const versionId = useSettings((s) => s.versionId);
  const compareVersionId = useSettings((s) => s.compareVersionId);
  const compareInstalled = useLibrary((s) => !!(compareVersionId && s.installed[compareVersionId]));
  const activeCompare = compareVersionId && compareInstalled && compareVersionId !== versionId ? compareVersionId : null;
  const favCount = useStudy((s) => Object.keys(s.favourites).length);

  const openFavourites = () => {
    useUI.setState({ studyTab: 'favourites' });
    open('study');
  };

  const all: { icon: typeof Notepad; label: string; sub?: string; run: () => void }[] = [
    ...(canSignIn ? [{ icon: UserCircle, label: t('signIn'), run: signIn }] : []),
    { icon: Heart, label: t('favourites'), sub: favCount > 0 ? String(favCount) : undefined, run: openFavourites },
    {
      icon: Notepad,
      label: t('study'),
      run: () => {
        useUI.setState({ studyTab: 'verses' });
        open('study');
      },
    },
    { icon: TextColumns, label: t('parallelTitle'), sub: activeCompare ? `${abbrOf(versionId)} · ${abbrOf(activeCompare)}` : undefined, run: () => open('parallel') },
    { icon: SunHorizon, label: t('devotional'), run: () => open('devotional') },
    { icon: ListChecks, label: t('plansTitle'), run: () => open('plans') },
    { icon: Translate, label: t('library'), run: () => open('library') },
    { icon: GearSix, label: t('settings'), run: () => nav('/settings') },
    { icon: ShareNetwork, label: t('shareApp'), run: share },
    {
      icon: DeviceMobile,
      label: t('install'),
      run: async () => {
        // The native prompt comes before closing the menu: closing touches the history and would interfere with the prompt.
        if (await requestInstall()) close();
        else open('install');
      },
    },
  ];
  const items = canInstall ? all : all.filter((i) => i.icon !== DeviceMobile);

  return (
    <Sheet title={t('menu')} hideTitle onClose={close}>
      <PlanCard />
      <ul>
        {items.map(({ icon: Icon, label, sub, run }) => (
          <li key={label}>
            <Row icon={Icon} iconSize={26} title={label} sub={sub} onClick={run} end={<CaretRight size={18} weight="light" color="var(--muted)" />} />
          </li>
        ))}
      </ul>
      {user && (
        <div className="menu-account">
          {user.photo ? <img src={user.photo} alt="" referrerPolicy="no-referrer" /> : <UserCircle size={36} weight="light" aria-hidden="true" />}
          <b>{user.name}</b>
          <button className="menu-signout" onClick={signOut}>
            <SignOut size={18} weight="regular" aria-hidden="true" />
            {t('signOut')}
          </button>
        </div>
      )}
      <button className="menu-version" onClick={update} disabled={checking}>{checking ? t('updateChecking') : `Open Bible v${__APP_VERSION__}`}</button>
    </Sheet>
  );
}
