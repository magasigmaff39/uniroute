// «Админ-панель»: overview, users, AI alerts, the security log and errors. The menu shows it only to admins, but the
// real gate is the server — every /api/admin call checks the role (ADMIN_EMAILS + a verified address) itself.
import React, { useState } from 'react';
import { ShieldUser } from 'lucide-react';
import type { UserAccount } from '../../lib/auth';
import { useI18n } from '../../i18n/I18nContext';
import { EmptyState, SectionHeader, SectionTabs } from '../cabinet/ui';
import { OverviewTab } from './OverviewTab';
import { UsersTab } from './UsersTab';
import { AlertsTab } from './AlertsTab';
import { ErrorsTab, SecurityTab } from './LogTabs';
import './admin.css';

type AdminTab = 'overview' | 'users' | 'alerts' | 'security' | 'errors';

export const AdminSection: React.FC<{ user: UserAccount }> = ({ user }) => {
  const { t } = useI18n();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [openUserId, setOpenUserId] = useState<string | null>(null);

  if (user.role !== 'admin') {
    return <EmptyState icon={<ShieldUser className="w-6 h-6" />} title={t('admin.denied')} text={t('admin.deniedText')} />;
  }

  const openUser = (id: string) => {
    setOpenUserId(id);
    setTab('users');
  };

  return (
    <div className="ar-viz space-y-5 py-2 sm:py-4">
      <SectionHeader kicker={t('admin.kicker')} title={t('admin.title')} subtitle={t('admin.subtitle')} />
      <SectionTabs
        value={tab}
        onChange={setTab}
        items={(['overview', 'users', 'alerts', 'security', 'errors'] as const).map((id) => ({ id, label: t(`admin.tab.${id}`) }))}
      />
      <div role="tabpanel">
        {tab === 'overview' && <OverviewTab onOpenUser={openUser} onOpenTab={setTab} />}
        {tab === 'users' && <UsersTab self={user} openId={openUserId} onOpen={setOpenUserId} />}
        {tab === 'alerts' && <AlertsTab onOpenUser={openUser} />}
        {tab === 'security' && <SecurityTab />}
        {tab === 'errors' && <ErrorsTab />}
      </div>
    </div>
  );
};
