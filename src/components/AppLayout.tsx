'use client';

import React, { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { MobileQuickBar } from './MobileQuickBar';
import { QuickTransactionModal } from './QuickTransactionModal';
import { TransactionType } from '@prisma/client';
import { CheckCircle2 } from 'lucide-react';
import type { LicenseState } from '@/lib/pentaforgeLicense';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const isAuthPage =
    pathname === '/login' ||
    pathname === '/forgot-password' ||
    pathname === '/reset-password' ||
    pathname === '/suspended';

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [user, setUser] = useState<{ name: string; username: string; role: string } | null>(null);
  const [license, setLicense] = useState<LicenseState | null>(null);

  const [quickTxOpen, setQuickTxOpen] = useState(false);
  const [quickTxType, setQuickTxType] = useState<TransactionType>(TransactionType.IN);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        if (data.license) {
          setLicense(data.license);
          if (!data.license.valid && !isAuthPage) {
            router.push('/suspended');
            return;
          }
        }
        if (data.user) {
          setUser(data.user);
        } else if (!isAuthPage) {
          router.push('/login');
        }
      })
      .catch(() => {});

    // Register PWA service worker for Android Home Screen installation
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [pathname, router, isAuthPage]);

  const handleOpenQuickTx = (type: TransactionType) => {
    setQuickTxType(type);
    setQuickTxOpen(true);
  };

  const handleSuccess = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => {
      setSuccessToast(null);
    }, 3500);
    window.dispatchEvent(new Event('transaction-updated'));
  };

  if (isAuthPage) {
    return <main className="min-h-screen bg-slate-100">{children}</main>;
  }

  return (
    <div className="min-h-screen bg-[#fafbfc] text-slate-900 flex">
      {/* Clean minimalist sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-60 min-w-0 transition-all duration-200">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          user={user}
        />

        {license && license.valid && (license.maintenanceStatus === 'OVERDUE' || license.maintenanceStatus === 'DUE') && (
          <div
            className={`px-4 py-2 text-xs text-white text-center font-medium no-print ${
              license.maintenanceStatus === 'OVERDUE' ? 'bg-red-700' : 'bg-amber-700'
            }`}
          >
            <strong>
              {license.maintenanceStatus === 'OVERDUE'
                ? 'Annual maintenance renewal is OVERDUE.'
                : 'Annual maintenance renewal is due soon.'}
            </strong>{' '}
            Please clear renewal to avoid service pause
            {license.paymentInfo?.upiId ? ` (UPI: ${license.paymentInfo.upiId})` : ''}
            {license.paymentInfo?.supportPhone ? ` · Contact: ${license.paymentInfo.supportPhone}` : ''}.
          </div>
        )}

        <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-5 lg:px-6 py-4 md:py-5 pb-20 md:pb-8">
          {children}
        </main>

        <MobileQuickBar onOpenQuickTx={handleOpenQuickTx} />
      </div>

      {/* Quick Transaction Entry Modal */}
      <QuickTransactionModal
        isOpen={quickTxOpen}
        onClose={() => setQuickTxOpen(false)}
        onSuccess={handleSuccess}
        initialType={quickTxType}
      />

      {/* Floating Success Toast */}
      {successToast && (
        <div className="fixed top-16 right-4 z-50 flex items-center gap-2.5 p-3.5 bg-slate-900 text-white rounded-lg shadow-lg border border-slate-700 max-w-md animate-in fade-in slide-in-from-top-3 duration-200 no-print text-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-medium">{successToast}</span>
        </div>
      )}
    </div>
  );
}
