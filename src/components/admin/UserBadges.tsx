// The state of an account at a glance: role, e-mail confirmation, a block (with its end) and a switched-off AI.
import React from 'react';
import { BadgeCheck, Ban, ShieldUser } from 'lucide-react';
import type { AdminUser } from '../../lib/adminApi';
import { useI18n } from '../../i18n/I18nContext';
import { formatDateTime } from './format';

export const UserBadges: React.FC<{ user: AdminUser }> = ({ user }) => {
  const { t, lang } = useI18n();
  return (
    <span className="flex flex-wrap gap-1.5">
      {user.role === 'admin' && (
        <span className="ar-badge ar-badge-blue">
          <ShieldUser className="w-3 h-3" aria-hidden /> {t('admin.badge.admin')}
        </span>
      )}
      {user.isEmailVerified ? (
        <span className="ar-badge ar-badge-green">
          <BadgeCheck className="w-3 h-3" aria-hidden /> {t('admin.badge.verified')}
        </span>
      ) : (
        <span className="ar-badge">{t('admin.badge.unverified')}</span>
      )}
      {user.blocked && (
        <span className="ar-badge ar-badge-rose">
          <Ban className="w-3 h-3" aria-hidden /> {user.blocked.until ? t('admin.badge.blockedUntil', { until: formatDateTime(user.blocked.until, lang) }) : t('admin.badge.blocked')}
        </span>
      )}
      {user.aiLimits?.disabled && <span className="ar-badge ar-badge-amber">{t('admin.badge.aiOff')}</span>}
    </span>
  );
};
