import type {
  AntigravityQuotaState,
  ClaudeQuotaState,
  CodexQuotaState,
  CopilotQuotaState,
  DevinQuotaState,
  GoogleUltraQuotaState,
  KimiQuotaState,
  MetaQuotaState,
  XaiQuotaState,
} from '@/types';
import { QUOTA_TAB_ORDER } from './constants';
import type { QuotaFileEntry } from './logic';
import type { QuotaCardState } from './providers';
import { hasClaudeUsageData } from './providers/claude/data';
import type { QuotaProviderType } from './providers/types';
import {
  normalizeRemainingPercent,
  remainingFromCounts,
  remainingFromUsedPercent,
} from './remaining';

export interface QuotaSummaryWindow {
  id: string;
  label: string;
  labelKey?: string;
  labelParams?: Record<string, string | number>;
  remaining: number | null;
  resetAtMs?: number | null;
  periodHours?: number | null;
}

/** Uses normalized store data; reset metadata is optional for a valid quota observation. */
export function getSummaryWindows(
  type: QuotaProviderType,
  quota?: QuotaCardState
): QuotaSummaryWindow[] {
  // Claude keeps its last observation on screen while refreshing or after a failed read.
  const usable =
    quota?.status === 'success' ||
    (type === 'claude' && hasClaudeUsageData(quota as ClaudeQuotaState | undefined));
  if (!quota || !usable) return [];
  switch (type) {
    case 'claude':
    case 'codex':
      return ((quota as ClaudeQuotaState | CodexQuotaState).windows ?? []).map((window) => ({
        ...window,
        remaining: remainingFromUsedPercent(window.usedPercent),
      }));
    case 'antigravity':
    case 'plugin':
      return (quota as AntigravityQuotaState).groups.flatMap((group) =>
        group.buckets.map((bucket) => ({
          ...bucket,
          id: `${group.id}:${bucket.id}`,
          remaining: normalizeRemainingPercent(bucket.remainingFraction * 100),
        }))
      );
    case 'google-ultra':
      return (quota as GoogleUltraQuotaState).groups.flatMap((group) =>
        group.buckets.map((bucket) => ({
          ...bucket,
          label: '',
          labelKey: bucket.label,
          remaining: normalizeRemainingPercent(bucket.remainingFraction * 100),
        }))
      );
    case 'copilot': {
      const data = (quota as CopilotQuotaState).data;
      if (!data) return [];
      return [
        {
          id: 'premium',
          label: '',
          labelKey: 'copilot_quota.premium',
          remaining: normalizeRemainingPercent(data.percentRemaining),
        },
      ];
    }
    case 'devin':
      return (quota as DevinQuotaState).windows.map((window) => ({
        ...window,
        label: window.label ?? '',
        labelKey: `devin_quota.${window.id}`,
        remaining: normalizeRemainingPercent(window.remainingPercent),
      }));
    case 'kimi':
      return (quota as KimiQuotaState).rows.map((row) => ({
        ...row,
        label: row.label ?? '',
        remaining: remainingFromCounts(row.used, row.limit),
      }));
    case 'meta':
      return ((quota as MetaQuotaState).data?.windows ?? []).map((window) => ({
        id: window.id,
        label: '',
        labelKey: `meta_quota.${window.id}`,
        remaining: remainingFromUsedPercent(window.usedPercent),
        resetAtMs: window.resetAt === undefined ? null : window.resetAt * 1000,
        periodHours: window.id === 'weekly' ? 168 : (window.durationMinutes ?? 0) / 60,
      }));
    case 'xai': {
      const billing = (quota as XaiQuotaState).billing;
      if (!billing || billing.mode === 'paid-health') return [];
      if (billing.periodType === 'weekly') {
        return [
          {
            id: 'weekly',
            label: '',
            labelKey: 'xai_quota.weekly_limit',
            remaining: remainingFromUsedPercent(billing.usagePercent),
            resetAtMs: billing.resetAtMs,
            periodHours: 168,
          },
        ];
      }
      return [
        {
          id: 'monthly',
          label: '',
          labelKey: 'xai_quota.monthly_credits',
          remaining: remainingFromUsedPercent(billing.usedPercent),
          resetAtMs: billing.billingPeriodEnd ? Date.parse(billing.billingPeriodEnd) : null,
          periodHours: billing.periodHours,
        },
      ];
    }
  }
}

export interface ProviderQuotaSummary {
  type: QuotaProviderType;
  count: number;
  window?: QuotaSummaryWindow;
  segments: (QuotaSummaryWindow | undefined)[];
  knownCount: number;
  remaining: number | null;
  capacity: number;
}

/** Sum the same quota scope across credentials, never a mixture of session and model limits. */
export function buildProviderSummaries(
  entries: QuotaFileEntry[],
  quotaFor: (entry: QuotaFileEntry) => QuotaCardState | undefined
): ProviderQuotaSummary[] {
  return QUOTA_TAB_ORDER.flatMap((type) => {
    const providerEntries = entries.filter((entry) => entry.type === type);
    if (providerEntries.length === 0) return [];
    const windows = providerEntries.map((entry) => getSummaryWindows(type, quotaFor(entry)));
    const available = windows.flat();
    const preferredIds = type === 'claude' ? ['seven-day-fable', 'seven-day'] : ['weekly'];
    const window =
      preferredIds.map((id) => available.find((item) => item.id === id)).find(Boolean) ??
      [...available].sort((a, b) => (b.periodHours ?? 0) - (a.periodHours ?? 0))[0];
    const segments = windows.map((items) => items.find((item) => item.id === window?.id));
    const known = segments.filter((item) => item?.remaining != null);
    return [
      {
        type,
        count: providerEntries.length,
        window,
        segments,
        knownCount: known.length,
        remaining:
          known.length === segments.length
            ? known.reduce((sum, item) => sum + (item?.remaining ?? 0), 0)
            : null,
        capacity: providerEntries.length * 100,
      },
    ];
  });
}

/** Mask email addresses in both visible labels and their tooltips. */
export function maskQuotaEmails(value: string): string {
  return value.replace(/([^\s@]+)@([^\s@]+)/g, (_match, local: string, domain: string) => {
    const prefix =
      QUOTA_TAB_ORDER.map((type) => `${type}-`).find((value) => local.startsWith(value)) ?? '';
    const address = local.slice(prefix.length);
    const suffix = domain.endsWith('.json') ? '.json' : '';
    const hostname = suffix ? domain.slice(0, -suffix.length) : domain;
    const dot = hostname.lastIndexOf('.');
    const ending = dot >= 0 ? hostname.slice(dot) : '';
    return `${prefix}${address.slice(0, 1)}•••@${hostname.slice(0, 1)}•••${ending}${suffix}`;
  });
}
