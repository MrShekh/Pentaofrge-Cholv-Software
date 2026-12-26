'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { LicenseState } from '@/lib/pentaforgeLicense';

export default function SuspendedPage() {
  const router = useRouter();
  const [license, setLicense] = useState<LicenseState | null>(null);
  const [checking, setChecking] = useState(true);

  async function checkStatus(force = false) {
    setChecking(true);
    try {
      const res = await fetch(force ? '/api/license/status?refresh=1' : '/api/license/status', {
        cache: 'no-store',
      });
      const data: LicenseState = await res.json();
      setLicense(data);
      if (data.valid) {
        router.replace('/');
      }
    } catch {
      // Keep screen visible if offline
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    void checkStatus(false);
  }, []);

  async function handleSignOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.replace('/login');
  }

  const pay = license?.paymentInfo;

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 p-5">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-7 text-center shadow-2xl">
        <span className="inline-block rounded-full bg-red-500/15 border border-red-500/30 px-3.5 py-1 text-xs font-semibold text-red-300 mb-4">
          Service Temporarily Paused
        </span>

        <h1 className="text-xl font-bold text-white mb-2">
          Annual Maintenance Renewal Pending
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed mb-4">
          Access to this software has been temporarily paused because the annual server &amp; maintenance renewal is pending.
        </p>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300 leading-relaxed mb-5">
          Your ledger, customer, and karigar data is 100% safe and untouched. Access reactivates immediately once renewal is confirmed.
        </div>

        {(pay?.paymentQrDataUrl || pay?.upiId) && (
          <div className="rounded-xl bg-white text-slate-900 p-4 mb-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Pay via Google Pay / UPI
            </p>
            {pay.paymentQrDataUrl && (
              <img
                src={pay.paymentQrDataUrl}
                alt="Google Pay QR Code"
                className="w-48 h-48 object-contain mx-auto mb-2"
              />
            )}
            {pay.upiPayeeName && (
              <p className="text-sm font-semibold">{pay.upiPayeeName}</p>
            )}
            {pay.upiId && (
              <p className="text-sm font-mono font-bold text-blue-700">
                UPI: {pay.upiId}
              </p>
            )}
          </div>
        )}

        <p className="text-xs text-slate-400 mb-5">
          {pay?.companyName || 'PentaForge Support'}
          {pay?.supportPhone ? ` · Call / WhatsApp: ${pay.supportPhone}` : ''}
        </p>

        <div className="flex flex-wrap gap-2.5 justify-center">
          <button
            onClick={() => void checkStatus(true)}
            disabled={checking}
            className="rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm px-4 py-2.5 transition disabled:opacity-60"
          >
            {checking ? 'Checking...' : 'Check Status Again'}
          </button>
          <button
            onClick={() => void handleSignOut()}
            className="rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-200 font-medium text-sm px-4 py-2.5 transition"
          >
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
}
