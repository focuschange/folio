import { useAppStore } from '../../store/useAppStore';
import { GitBranch, Sparkles } from 'lucide-react';
import { countWords, countLines } from '../../utils/markdownUtils';
import { formatTokens } from '../../utils/aiPricing';

export function StatusBar() {
  const theme = useAppStore(s => s.settings.theme);
  const tabs = useAppStore(s => s.tabs);
  const activeTabId = useAppStore(s => s.activeTabId);
  const gitBranch = useAppStore(s => s.gitBranch);
  const aiUsage = useAppStore(s => s.aiUsage);
  const aiBudget = useAppStore(s => s.settings.aiMonthlyBudgetUsd);
  const activeTab = tabs.find(t => t.id === activeTabId);

  // #104: budget warning colors — amber at 80%, red at 100%.
  const overBudget = aiBudget > 0 && aiUsage.costUsd >= aiBudget;
  const nearBudget = aiBudget > 0 && !overBudget && aiUsage.costUsd >= aiBudget * 0.8;
  const aiColor = overBudget ? 'text-red-400' : nearBudget ? 'text-amber-400' : '';
  const totalTokens = aiUsage.inputTokens + aiUsage.outputTokens;

  const content = activeTab?.content || '';
  const words = countWords(content);
  const lines = countLines(content);
  const line = activeTab?.cursorLine || 1;
  const col = activeTab?.cursorColumn || 1;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
  };

  const itemClass = `px-2 py-0.5 text-xs cursor-default select-none truncate ${
    theme === 'dark' ? 'hover:bg-zinc-700' : 'hover:bg-zinc-200'
  } transition-colors rounded`;

  return (
    <div className={`flex items-center justify-between px-2 h-6 border-t text-xs select-none shrink-0 ${
      theme === 'dark' ? 'bg-zinc-900 border-zinc-700 text-zinc-400' : 'bg-zinc-50 border-zinc-200 text-zinc-500'
    }`}>
      <div className="flex items-center gap-1 min-w-0">
        {gitBranch && (
          <span className={`${itemClass} flex items-center gap-1`}>
            <GitBranch size={12} />
            {gitBranch}
          </span>
        )}
        {activeTab && (
          <span
            className={`${itemClass} cursor-pointer`}
            onClick={() => copyToClipboard(activeTab.path)}
            title="Click to copy path"
          >
            {activeTab.path}
          </span>
        )}
      </div>
      <div className="flex items-center gap-1">
        {totalTokens > 0 && (
          <span
            className={`${itemClass} cursor-pointer flex items-center gap-1 ${aiColor}`}
            onClick={() => copyToClipboard(
              `AI usage ${aiUsage.month}: in ${aiUsage.inputTokens} tok, out ${aiUsage.outputTokens} tok, ~$${aiUsage.costUsd.toFixed(4)}`
            )}
            title={`이번 달 AI 사용량 (추정)\n입력 ${aiUsage.inputTokens.toLocaleString()} tok · 출력 ${aiUsage.outputTokens.toLocaleString()} tok\n비용 ~$${aiUsage.costUsd.toFixed(4)}${aiBudget > 0 ? ` / 예산 $${aiBudget}` : ''}\n마지막 요청: in ${aiUsage.lastInputTokens} · out ${aiUsage.lastOutputTokens}\n(클릭 시 복사)`}
          >
            <Sparkles size={11} />
            {formatTokens(totalTokens)} · ${aiUsage.costUsd < 0.01 && aiUsage.costUsd > 0 ? aiUsage.costUsd.toFixed(4) : aiUsage.costUsd.toFixed(2)}
            {overBudget && ' ⚠'}
          </span>
        )}
        {activeTab && (
          <>
            <span className={itemClass}>
              Ln {line}, Col {col}
            </span>
            <span className={itemClass}>
              {words} words, {lines} lines
            </span>
            <span className={`${itemClass} cursor-pointer`}>
              {activeTab.encoding}
            </span>
            <span className={`${itemClass} cursor-pointer`}>
              {activeTab.language}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
