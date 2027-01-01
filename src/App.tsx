import { useState } from 'react';
import { Download } from 'lucide-react';
import { downloadAndroidProjectZip } from './androidProject';
import { HonestLimitsView } from './components/HonestLimitsView';
import { SimulatorView } from './components/SimulatorView';
import { SourceExplorer } from './components/SourceExplorer';
import { TestPlanView } from './components/TestPlanView';

type ViewId = 'simulator' | 'source' | 'testplan' | 'limits';

const NAV_ITEMS: Array<{ id: ViewId; label: string }> = [
  { id: 'simulator', label: 'Simulator' },
  { id: 'source', label: 'Source Code' },
  { id: 'testplan', label: 'Test Plan' },
  { id: 'limits', label: 'Honest Limits' },
];

export default function App() {
  const [view, setView] = useState<ViewId>('simulator');
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAndroidProjectZip();
    } finally {
      window.setTimeout(() => setDownloading(false), 500);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F6F3] text-[#171917]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#E2E4DF] bg-[#F6F6F3]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 md:h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setView('simulator')}
            className="font-[var(--font-display)] text-lg font-bold tracking-tight text-[#171917] whitespace-nowrap shrink-0"
          >
            Dojo
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#585D59]"
          >
            {NAV_ITEMS.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#235347] text-[#171917]'
                      : 'border-transparent hover:text-[#171917]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#235347] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1B4238] disabled:opacity-70 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{downloading ? 'Preparing ZIP…' : 'Download Android ZIP'}</span>
          </button>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="flex md:hidden items-center gap-1 overflow-x-auto border-t border-[#E2E4DF] px-4 py-1.5 dojo-scroll"
        >
          {NAV_ITEMS.map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#E8F0ED] text-[#173A31]'
                    : 'text-[#585D59] hover:text-[#171917]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
        {view === 'simulator' && <SimulatorView />}
        {view === 'source' && <SourceExplorer />}
        {view === 'testplan' && <TestPlanView />}
        {view === 'limits' && <HonestLimitsView />}
      </main>

      <footer className="border-t border-[#E2E4DF] mt-12">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-xs text-[#585D59] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <span>Dojo · Phases 1–3 offline Android build &amp; interactive companion</span>
          <span>No servers, no accounts, no analytics, no INTERNET permission</span>
        </div>
      </footer>
    </div>
  );
}
