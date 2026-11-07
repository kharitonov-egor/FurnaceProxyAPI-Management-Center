import { describe, expect, test } from 'bun:test';
import type { TFunction } from 'i18next';
import { getCodexPlanLabel } from '../src/features/quota/planLabel';
import { buildProviderSummaries, getSummaryWindows } from '../src/features/quota/summary';
import type { QuotaCardState } from '../src/features/quota/providers';

const claudeWindow = {
  id: 'seven-day',
  label: '7-day',
  usedPercent: 40,
  resetAtMs: null,
  periodHours: 168,
};

describe('quota ledger integration with upstream state', () => {
  test('retained Claude usage still reaches ledger rows after a failed refresh', () => {
    const quota = {
      status: 'error',
      windows: [claudeWindow],
      observedAt: 1,
    } as unknown as QuotaCardState;
    expect(getSummaryWindows('claude', quota).map((window) => window.remaining)).toEqual([60]);
  });

  test('other providers stay unknown until a read succeeds', () => {
    const quota = { status: 'error', windows: [claudeWindow] } as unknown as QuotaCardState;
    expect(getSummaryWindows('codex', quota)).toEqual([]);
  });

  test('plugin bucket groups feed the provider summary', () => {
    const quota = {
      status: 'success',
      groups: [{ id: 'main', buckets: [{ id: 'all', label: 'All', remainingFraction: 0.25 }] }],
      summary: [],
    } as unknown as QuotaCardState;
    const [summary] = buildProviderSummaries(
      [{ type: 'plugin', file: { name: 'plugin.json' } }],
      () => quota
    );
    expect(summary?.remaining).toBe(25);
  });

  test('plugin cards keep their full body in the ledger', async () => {
    const source = await Bun.file('src/features/quota/components/QuotaCard.tsx').text();
    expect(source).toContain("const ledgerRow = layout === 'ledger' && entry.type !== 'plugin';");
  });

  test('plan labels follow the current Codex plan tiers', () => {
    const t = ((key: string) => key) as unknown as TFunction;
    expect(getCodexPlanLabel('pro', t)).toBe('codex_quota.plan_pro');
    expect(getCodexPlanLabel('plus', t)).toBe('codex_quota.plan_plus');
    expect(getCodexPlanLabel('self_serve_business_prolite', t)).toBe(
      'codex_quota.plan_business_premium'
    );
  });
});
