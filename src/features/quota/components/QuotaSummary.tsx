import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ProviderArtwork } from '@/components/common/ProviderArtwork';
import type { ResolvedTheme } from '@/types';
import {
  getAuthFileIcon,
  getThemeSurfaceIconBackground,
  getTypeLabel,
  isThemeSurfaceIconProvider,
} from '@/features/authFiles/constants';
import { useNow } from '@/hooks/useNow';
import { buildResetDisplay } from '@/utils/quota';
import type { QuotaFileEntry } from '../logic';
import type { QuotaCardState } from '../providers';
import { buildProviderSummaries } from '../summary';
import { QuotaMeter } from './QuotaMeter';
import { bindQuotaClasses } from '../types';
import bodyStyles from './QuotaBody.module.scss';
import styles from './QuotaSummary.module.scss';

const classes = bindQuotaClasses(bodyStyles, 'QuotaBody.module.scss');

interface QuotaSummaryProps {
  entries: QuotaFileEntry[];
  quotaFor: (entry: QuotaFileEntry) => QuotaCardState | undefined;
  resolvedTheme: ResolvedTheme;
}

export function QuotaSummary({ entries, quotaFor, resolvedTheme }: QuotaSummaryProps) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const summaries = useMemo(() => buildProviderSummaries(entries, quotaFor), [entries, quotaFor]);
  if (summaries.length === 0) return null;

  return (
    <section className={styles.summary} aria-label={t('quota_management.summary_label')}>
      {summaries.map((summary) => {
        const provider = getTypeLabel(t, summary.type);
        const resetTimes = summary.segments
          .map((segment) => segment?.resetAtMs)
          .filter((time): time is number => typeof time === 'number' && time > now);
        const reset = resetTimes.length
          ? buildResetDisplay(null, Math.min(...resetTimes), now, i18n.resolvedLanguage)
          : null;
        const label = summary.window?.labelKey
          ? t(summary.window.labelKey, summary.window.labelParams ?? {})
          : summary.window?.label;
        return (
          <article className={styles.provider} key={summary.type}>
            <div className={styles.heading}>
              <span className={styles.brand}>
                <span
                  className={styles.iconWrap}
                  style={
                    isThemeSurfaceIconProvider(summary.type)
                      ? { background: getThemeSurfaceIconBackground(resolvedTheme) }
                      : undefined
                  }
                >
                  <ProviderArtwork
                    provider={summary.type}
                    src={getAuthFileIcon(summary.type, resolvedTheme)}
                  >
                    {provider.slice(0, 1).toUpperCase()}
                  </ProviderArtwork>
                </span>
                {provider}
              </span>
              <span className={styles.count}>
                {t('quota_management.meta_credentials', { count: summary.count })}
              </span>
            </div>
            <div className={styles.window}>{label || t('quota_management.summary_available')}</div>
            <div className={styles.balance}>
              <strong>
                {summary.remaining === null ? '--' : `${Math.round(summary.remaining)}%`}
              </strong>
              <span>{t('quota_management.summary_capacity', { capacity: summary.capacity })}</span>
            </div>
            <div className={styles.segments}>
              {summary.segments.map((segment, index) => (
                <div
                  key={index}
                  title={
                    segment?.remaining == null
                      ? t('quota_management.summary_unknown')
                      : t('quota_management.remaining_percent', {
                          percent: Math.round(segment.remaining),
                        })
                  }
                >
                  <QuotaMeter percent={segment?.remaining ?? null} classes={classes} />
                </div>
              ))}
            </div>
            <div className={styles.reset}>
              {reset ? (
                <>
                  <span>{reset.relative}</span>
                  <span> · {reset.absolute}</span>
                </>
              ) : (
                t(
                  summary.remaining === summary.capacity
                    ? 'quota_management.no_reset_pending'
                    : summary.knownCount
                      ? 'quota_management.reset_unavailable'
                      : 'quota_management.summary_unknown'
                )
              )}
            </div>
            <div className={styles.caption}>
              {summary.knownCount === summary.count
                ? t('quota_management.summary_available')
                : t('quota_management.summary_loaded', {
                    loaded: summary.knownCount,
                    total: summary.count,
                  })}
            </div>
          </article>
        );
      })}
    </section>
  );
}
