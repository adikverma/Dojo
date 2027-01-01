import { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { ALL_ANDROID_FILES, FILE_GROUPS, type AndroidProjectFile } from '../androidProject';

export function SourceExplorer() {
  const [query, setQuery] = useState('');
  const [selectedPath, setSelectedPath] = useState(
    'app/src/main/java/dev/dojo/app/domain/session/SessionStateMachine.kt',
  );
  const [copied, setCopied] = useState(false);

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_ANDROID_FILES;
    return ALL_ANDROID_FILES.filter(
      (f) => f.path.toLowerCase().includes(q) || f.purpose.toLowerCase().includes(q),
    );
  }, [query]);

  const activeFile: AndroidProjectFile | undefined =
    filteredFiles.find((f) => f.path === selectedPath) ?? filteredFiles[0];

  const handleCopy = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const lines = activeFile ? activeFile.content.split('\n') : [];

  return (
    <div className="space-y-6">
      <div className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171917] sm:text-3xl">
          Native Android project source (Phases 1–3)
        </h1>
        <p className="mt-2 text-[15px] leading-relaxed text-[#585D59]">
          Browse all {ALL_ANDROID_FILES.length} live Kotlin, Compose, Room, DataStore, WorkManager, XML, and Gradle files
          straight from the repository root. Built for Android 14+ (<code className="font-mono text-[13px]">minSdk 34</code>,{' '}
          <code className="font-mono text-[13px]">targetSdk 35</code>) with zero network permission.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[310px_minmax(0,1fr)] items-start">
        <aside className="rounded-xl border border-[#E2E4DF] bg-white overflow-hidden">
          <div className="border-b border-[#E2E4DF] p-3">
            <label htmlFor="source-file-search" className="sr-only">
              Filter source files
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#585D59]" />
              <input
                id="source-file-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search files..."
                className="w-full rounded-lg border border-[#E2E4DF] bg-[#F6F6F3] py-2 pl-9 pr-3 text-xs text-[#171917] placeholder:text-[#585D59] focus:border-[#235347] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-[620px] overflow-y-auto dojo-scroll divide-y divide-[#E2E4DF]">
            {filteredFiles.length === 0 ? (
              <p className="p-4 text-xs text-[#585D59]">No files match "{query}".</p>
            ) : (
              FILE_GROUPS.map((group) => {
                const items = filteredFiles.filter((f) => f.group === group);
                if (items.length === 0) return null;
                return (
                  <div key={group} className="py-2">
                    <div className="px-3 pb-1 pt-1 text-[11px] font-semibold text-[#585D59]">
                      {group}
                    </div>
                    {items.map((file) => {
                      const fileName = file.path.split('/').pop() ?? file.path;
                      const isDuplicateName =
                        ALL_ANDROID_FILES.filter(
                          (candidate) => candidate.path.split('/').pop() === fileName,
                        ).length > 1;
                      const displayLabel =
                        isDuplicateName && file.path.startsWith('app/')
                          ? `app/${fileName}`
                          : fileName;
                      const isSelected = activeFile?.path === file.path;
                      return (
                        <button
                          key={file.path}
                          type="button"
                          onClick={() => {
                            setSelectedPath(file.path);
                            setCopied(false);
                          }}
                          className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                            isSelected
                              ? 'bg-[#E8F0ED] font-semibold text-[#171917]'
                              : 'text-[#585D59] hover:bg-[#F6F6F3] hover:text-[#171917]'
                          }`}
                        >
                          <span className="truncate font-mono text-[12px]">{displayLabel}</span>
                          <span className="ml-2 shrink-0 text-[10px] text-[#585D59] tabular-nums">
                            {file.content.split('\n').length}L
                          </span>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        <section className="rounded-xl border border-[#E2E4DF] bg-white overflow-hidden min-w-0">
          {activeFile ? (
            <>
              <div className="flex flex-col gap-3 border-b border-[#E2E4DF] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[12px] font-medium text-[#171917]">
                    {activeFile.path}
                  </div>
                  <p className="mt-0.5 text-xs text-[#585D59]">{activeFile.purpose}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#E2E4DF] bg-white px-3 py-1.5 text-xs font-medium text-[#171917] transition-colors hover:bg-[#F6F6F3] whitespace-nowrap"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#235347]" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy file'}
                </button>
              </div>
              <div className="max-h-[620px] overflow-auto bg-[#FAFAF8] p-4 dojo-scroll">
                <pre className="font-mono text-[12px] leading-[1.6] text-[#171917]">
                  <code>
                    {lines.map((line, i) => (
                      <div key={i} className="flex">
                        <span className="mr-4 inline-block w-8 shrink-0 select-none text-right text-[#8A8F89] tabular-nums">
                          {i + 1}
                        </span>
                        <span className="whitespace-pre">{line || ' '}</span>
                      </div>
                    ))}
                  </code>
                </pre>
              </div>
            </>
          ) : (
            <div className="p-8 text-sm text-[#585D59]">Select a file on the left to inspect its source.</div>
          )}
        </section>
      </div>
    </div>
  );
}
