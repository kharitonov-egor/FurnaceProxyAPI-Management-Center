import { useTranslation } from 'react-i18next';
import { useNow } from '@/hooks/useNow';
import { buildResetDisplay } from '@/utils/quota';
import type { QuotaCardState } from '../providers';
import type { QuotaProviderType } from '../providers/types';
import { getSummaryWindows } from '../summary';
import { bindQuotaClasses } from '../types';
import { QuotaMeter } from './QuotaMeter';
import bodyStyles from './QuotaBody.module.scss';
import styles from './QuotaLedgerBody.module.scss';

const classes = bindQuotaClasses(bodyStyles, 'QuotaBody.module.scss');

export function QuotaLedgerBody({
  type,
  quota,
}: {
  type: QuotaProviderType;
  quota: QuotaCardState;
}) {
  const { t, i18n } = useTranslation();
  const now = useNow();
  const windows = getSummaryWindows(type, quota);
  // The reference leads Claude rows with its model-specific weekly allowance.
  const ordered =
    type === 'claude'
      ? [...windows].sort(
          (a, b) => Number(b.id === 'seven-day-fable') - Number(a.id === 'seven-day-fable')
        )
      : windows;

  if (ordered.length === 0) {
    return <div className={styles.empty}>{t('quota_management.summary_unknown')}</div>;
  }

  return (
    <div className={styles.windows}>
      {ordered.map((window, index) => {
        const label = window.labelKey ? t(window.labelKey, window.labelParams ?? {}) : window.label;
        const reset = buildResetDisplay(null, window.resetAtMs, now, i18n.resolvedLanguage);
        return (
          <div className={styles.window} key={window.id}>
            <div className={styles.heading}>
              <span title={label}>{label}</span>
              <strong
                title={
                  window.remaining === null
                    ? t('quota_management.summary_unknown')
                    : t('quota_management.remaining_percent', {
                        percent: Math.round(window.remaining),
                      })
                }
              >
                {window.remaining === null ? '--' : `${Math.round(window.remaining)}%`}
              </strong>
            </div>
            <div
              role={window.remaining === null ? undefined : 'meter'}
              aria-label={t('quota_management.window_remaining', { window: label })}
              aria-valuemin={window.remaining === null ? undefined : 0}
              aria-valuemax={window.remaining === null ? undefined : 100}
              aria-valuenow={window.remaining ?? undefined}
            >
              <QuotaMeter percent={window.remaining} classes={classes} index={index} />
            </div>
            <div className={styles.reset}>
              {reset ? (
                <>
                  <span>{reset.relative}</span>
                  <span> · {reset.absolute}</span>
                </>
              ) : (
                t(
                  window.remaining === 100
                    ? 'quota_management.no_reset_pending'
                    : 'quota_management.reset_unavailable'
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
