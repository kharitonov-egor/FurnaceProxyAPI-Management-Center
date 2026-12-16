import type { TFunction } from 'i18next';
import type {
  AntigravityQuotaState,
  ClaudeQuotaState,
  CodexQuotaState,
  DevinQuotaState,
  MetaQuotaState,
  XaiQuotaState,
} from '@/types';
import {
  BUSINESS_PREMIUM_CODEX_PLAN_TYPE,
  normalizePlanType,
  PRO_CODEX_PLAN_TYPE,
  PRO_LITE_CODEX_PLAN_TYPES,
  PRO_MAX_CODEX_PLAN_TYPES,
} from '@/utils/quota';
import type { QuotaCardState } from './providers';
import type { QuotaProviderType } from './providers/types';

export function getCodexPlanLabel(
  planType: string | null | undefined,
  t: TFunction
): string | null {
  const normalized = normalizePlanType(planType);
  if (!normalized) return null;
  if (normalized === BUSINESS_PREMIUM_CODEX_PLAN_TYPE) {
    return t('codex_quota.plan_business_premium');
  }
  if (PRO_MAX_CODEX_PLAN_TYPES.has(normalized)) return t('codex_quota.plan_promax');
  if (normalized === PRO_CODEX_PLAN_TYPE) return t('codex_quota.plan_pro');
  if (PRO_LITE_CODEX_PLAN_TYPES.has(normalized)) return t('codex_quota.plan_prolite');
  if (['plus', 'team', 'free'].includes(normalized)) return t(`codex_quota.plan_${normalized}`);
  return planType || normalized;
}

export function getQuotaPlanLabel(
  type: QuotaProviderType,
  quota: QuotaCardState | undefined,
  t: TFunction
): string | null {
  if (quota?.status !== 'success') return null;
  switch (type) {
    case 'codex':
      return getCodexPlanLabel((quota as CodexQuotaState).planType, t);
    case 'claude': {
      const plan = (quota as ClaudeQuotaState).planType;
      return plan ? t(`claude_quota.${plan}`, { defaultValue: plan }) : null;
    }
    case 'antigravity':
    case 'plugin': {
      const subscription = (quota as AntigravityQuotaState).subscription;
      const plan = subscription?.plan;
      if (plan && ['free', 'pro', 'ultra', 'ultra-lite'].includes(plan)) {
        return t(`antigravity_subscription.plan_${plan.replace('-', '_')}`);
      }
      return subscription?.tierName || subscription?.tierId || null;
    }
    case 'devin':
      return (quota as DevinQuotaState).plan;
    case 'meta':
      return (quota as MetaQuotaState).data?.planName ?? null;
    case 'xai':
      return (quota as XaiQuotaState).billing?.planLabel ?? null;
    case 'copilot':
    case 'google-ultra':
    case 'kimi':
      return null;
  }
}
