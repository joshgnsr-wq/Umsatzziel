import { useEffect, useState } from 'react';
import { useAppData, useToday } from './state';
import Dashboard from './components/Dashboard';
import CalendarView from './components/CalendarView';
import PeriodsView from './components/PeriodsView';
import SettingsView from './components/SettingsView';

type Tab = 'home' | 'calendar' | 'periods' | 'settings';

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'home', label: 'Heute', icon: 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10' },
  { id: 'calendar', label: 'Kalender', icon: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5' },
  { id: 'periods', label: 'Zeiträume', icon: 'M4 5h16M4 12h16M4 19h10' },
  { id: 'settings', label: 'Einstellungen', icon: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z' },
];

export default function App() {
  const [data, dispatch] = useAppData();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('home');

  useEffect(() => {
    const root = document.documentElement;
    if (data.settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', data.settings.theme);
    const dark =
      data.settings.theme === 'dark' ||
      (data.settings.theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0f1115' : '#f6f7f9');
  }, [data.settings.theme]);

  return (
    <div className="app">
      <main className="content">
        {tab === 'home' && <Dashboard data={data} dispatch={dispatch} today={today} onOpenPeriods={() => setTab('periods')} />}
        {tab === 'calendar' && <CalendarView data={data} dispatch={dispatch} today={today} />}
        {tab === 'periods' && <PeriodsView data={data} dispatch={dispatch} today={today} onDone={() => setTab('home')} />}
        {tab === 'settings' && <SettingsView data={data} dispatch={dispatch} />}
      </main>
      <nav className="tabbar" aria-label="Navigation">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            <span>{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
