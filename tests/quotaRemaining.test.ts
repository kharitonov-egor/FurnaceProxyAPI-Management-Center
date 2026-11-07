import { describe, expect, test } from 'bun:test';
import { remainingFromCounts, remainingFromUsedPercent } from '@/features/quota/remaining';
import {
  buildProviderSummaries,
  getSummaryWindows,
  maskQuotaEmails,
} from '@/features/quota/summary';
import { buildCodexQuotaWindows } from '@/features/quota/providers/codex/data';
import type { QuotaFileEntry } from '@/features/quota/logic';
import type { CodexQuotaState, KimiQuotaState, MetaQuotaState } from '@/types';
import type { TFunction } from 'i18next';

const t = ((key: string) => key) as TFunction;
const entry = (name: string): QuotaFileEntry => ({ type: 'codex', file: { name, type: 'codex' } });
const quota = (usedPercent: number | null): CodexQuotaState => ({
  status: 'success',
  windows: [{ id: 'weekly', label: 'Weekly limit', usedPercent, resetLabel: '', periodHours: 168 }],
});

describe('quota remaining', () => {
  test.each([
    [0, 100],
    [37, 63],
    [100, 0],
    [120, 0],
    [-10, 100],
  ])('%i percent used leaves %i percent available', (used, remaining) =>
    expect(remainingFromUsedPercent(used)).toBe(remaining)
  );

  test.each([null, undefined, NaN, Infinity])('keeps unknown usage %s unknown', (used) => {
    expect(remainingFromUsedPercent(used)).toBeNull();
  });

  test('derives remaining capacity from counts without inventing a zero-limit budget', () => {
    expect(remainingFromCounts(0, 100)).toBe(100);
    expect(remainingFromCounts(25, 100)).toBe(75);
    expect(remainingFromCounts(100, 100)).toBe(0);
    expect(remainingFromCounts(0, 0)).toBeNull();
  });

  test('renders an unused Codex payload as full remaining capacity without reset metadata', () => {
    const windows = buildCodexQuotaWindows(
      {
        rate_limit: { primary_window: { used_percent: 0, limit_window_seconds: 604800 } },
      },
      t
    );
    const observed: CodexQuotaState = { status: 'success', windows };
    expect(getSummaryWindows('codex', observed)[0].remaining).toBe(100);
    expect(buildProviderSummaries([entry('unused.json')], () => observed)[0].remaining).toBe(100);
  });

  test('summarizes the standard weekly window even when model limits arrive first', () => {
    const first: CodexQuotaState = {
      ...quota(10),
      windows: [
        { ...quota(0).windows[0], id: 'spark-weekly', label: 'Spark', usedPercent: 0 },
        quota(10).windows[0],
      ],
    };
    const summary = buildProviderSummaries([entry('one.json'), entry('two.json')], ({ file }) =>
      file.name === 'one.json' ? first : quota(30)
    )[0];
    expect(summary.window?.id).toBe('weekly');
    expect(summary.remaining).toBe(160);
    expect(summary.capacity).toBe(200);
    expect(summary.knownCount).toBe(2);
  });

  test('unloaded, failed, and unknown credentials do not turn into full or empty capacity', () => {
    for (const missing of [undefined, { status: 'error' as const }, quota(null)]) {
      const summary = buildProviderSummaries(
        [entry('known.json'), entry('unknown.json')],
        ({ file }) => (file.name === 'known.json' ? quota(0) : missing)
      )[0];
      expect(summary.remaining).toBeNull();
      expect(summary.capacity).toBe(200);
      expect(summary.knownCount).toBe(1);
    }
  });

  test('does not add a session-only credential to a weekly total', () => {
    const session: CodexQuotaState = {
      status: 'success',
      windows: [
        { id: 'five-hour', label: '5-hour', usedPercent: 0, resetLabel: '', periodHours: 5 },
      ],
    };
    const summary = buildProviderSummaries(
      [entry('weekly.json'), entry('session.json')],
      ({ file }) => (file.name === 'weekly.json' ? quota(20) : session)
    )[0];
    expect(summary.window?.id).toBe('weekly');
    expect(summary.remaining).toBeNull();
    expect(summary.knownCount).toBe(1);
  });

  test('unused Kimi counts and Meta percentages both produce 100% remaining', () => {
    const kimi: KimiQuotaState = {
      status: 'success',
      rows: [{ id: 'weekly', used: 0, limit: 100 }],
    };
    const meta: MetaQuotaState = {
      status: 'success',
      data: { windows: [{ id: 'weekly', usedPercent: 0 }] },
    };
    expect(getSummaryWindows('kimi', kimi)[0].remaining).toBe(100);
    expect(getSummaryWindows('meta', meta)[0].remaining).toBe(100);
  });
});

describe('quota email masking', () => {
  test('masks filenames and Devin identity labels while preserving recognizable provider names', () => {
    const masked = maskQuotaEmails('codex-alice@company.example.json · alice@company.example');
    expect(masked).toBe('codex-a•••@c•••.example.json · a•••@c•••.example');
    expect(masked).not.toContain('alice');
    expect(masked).not.toContain('company');
    expect(maskQuotaEmails('codex-work.json')).toBe('codex-work.json');
    expect(maskQuotaEmails('alice-smith@company.example')).toBe('a•••@c•••.example');
  });
});
