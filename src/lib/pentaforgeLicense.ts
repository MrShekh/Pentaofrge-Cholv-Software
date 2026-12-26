export interface LicensePaymentInfo {
  companyName: string;
  supportPhone: string | null;
  upiId: string | null;
  upiPayeeName: string | null;
  paymentQrDataUrl: string | null;
}

export interface LicenseState {
  configured: boolean;
  valid: boolean;
  status: string;
  maintenanceStatus: 'ACTIVE' | 'DUE' | 'OVERDUE' | 'NOT_ENROLLED' | null;
  expiresAt: string | null;
  paymentInfo: LicensePaymentInfo;
}

interface CacheEntry {
  state: LicenseState;
  cachedAt: number;
}

const VALID_TTL_MS = 60_000;
const INVALID_TTL_MS = 30_000;

const g = globalThis as unknown as {
  _cholPfCache?: Map<string, CacheEntry>;
  _cholPfInFlight?: Map<string, Promise<LicenseState>>;
  _cholPfInstallId?: Promise<string>;
};

const cache = (g._cholPfCache ??= new Map<string, CacheEntry>());
const inFlight = (g._cholPfInFlight ??= new Map<string, Promise<LicenseState>>());

export function fallbackPaymentInfo(): LicensePaymentInfo {
  return {
    companyName: process.env.PENTAFORGE_SUPPORT_NAME || 'PentaForge',
    supportPhone: process.env.PENTAFORGE_SUPPORT_PHONE || '9106744325',
    upiId: process.env.PENTAFORGE_UPI_ID || 'shekhasifofficial2024-1@oksbi',
    upiPayeeName: process.env.PENTAFORGE_UPI_PAYEE_NAME || 'Shekh Asif',
    paymentQrDataUrl: null,
  };
}

export function clearLicenseCache() {
  cache.clear();
  inFlight.clear();
}

function normalizeOrigin(raw?: string): string | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim()).origin;
  } catch {
    return null;
  }
}

async function getInstallationId(licenseKey: string): Promise<string> {
  const configured = process.env.PENTAFORGE_INSTALLATION_ID?.trim();
  if (configured) return configured;
  if (!g._cholPfInstallId) {
    g._cholPfInstallId = (async () => {
      const encoded = new TextEncoder().encode(`cholvala:${licenseKey}`);
      const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
      const bytes = new Uint8Array(digest.slice(0, 16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
    })();
  }
  return g._cholPfInstallId;
}

function isTruthyEnv(val?: string): boolean {
  return ['true', '1', 'yes'].includes((val || '').trim().toLowerCase());
}

export async function validateAppLicense(opts?: { force?: boolean }): Promise<LicenseState> {
  const origin = normalizeOrigin(process.env.PENTAFORGE_API_URL);
  const isSuspended =
    process.env.APP_SUSPENDED !== undefined
      ? isTruthyEnv(process.env.APP_SUSPENDED)
      : !origin;

  if (isSuspended) {
    return {
      configured: true,
      valid: false,
      status: 'SUSPENDED',
      maintenanceStatus: 'OVERDUE',
      expiresAt: null,
      paymentInfo: fallbackPaymentInfo(),
    };
  }

  if (isTruthyEnv(process.env.APP_MAINTENANCE_WARNING)) {
    return {
      configured: true,
      valid: true,
      status: 'ACTIVE',
      maintenanceStatus: 'OVERDUE',
      expiresAt: null,
      paymentInfo: fallbackPaymentInfo(),
    };
  }

  const licenseKey = process.env.PENTAFORGE_LICENSE_KEY?.trim();

  if (!origin || !licenseKey) {
    return {
      configured: false,
      valid: true,
      status: 'UNCONFIGURED',
      maintenanceStatus: null,
      expiresAt: null,
      paymentInfo: fallbackPaymentInfo(),
    };
  }

  if (!opts?.force) {
    const entry = cache.get(licenseKey);
    if (entry) {
      const ttl = entry.state.valid ? VALID_TTL_MS : INVALID_TTL_MS;
      if (Date.now() - entry.cachedAt < ttl) {
        return entry.state;
      }
    }
    const existing = inFlight.get(licenseKey);
    if (existing) return existing;
  }

  const run = async (): Promise<LicenseState> => {
    try {
      const installationId = await getInstallationId(licenseKey);
      const res = await fetch(`${origin}/api/v1/licenses/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          licenseKey,
          installationId,
          appVersion: process.env.PENTAFORGE_APP_VERSION || '1.0.0',
          platform: 'WEB',
          deviceName: process.env.NEXT_PUBLIC_APP_NAME || 'Cholvala Software',
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        const prev = cache.get(licenseKey);
        if (prev) return prev.state;
        return {
          configured: true,
          valid: true,
          status: 'OFFLINE_FALLBACK',
          maintenanceStatus: null,
          expiresAt: null,
          paymentInfo: fallbackPaymentInfo(),
        };
      }

      const data = await res.json();
      const fallback = fallbackPaymentInfo();
      const serverPay = data.paymentInfo && typeof data.paymentInfo === 'object' ? data.paymentInfo : null;

      const state: LicenseState = {
        configured: true,
        valid: Boolean(data.valid),
        status: typeof data.status === 'string' ? data.status : data.valid ? 'ACTIVE' : 'SUSPENDED',
        maintenanceStatus: data.maintenanceStatus ?? null,
        expiresAt: data.expiresAt ?? null,
        paymentInfo: {
          companyName: serverPay?.companyName || fallback.companyName,
          supportPhone: serverPay?.supportPhone || fallback.supportPhone,
          upiId: serverPay?.upiId || fallback.upiId,
          upiPayeeName: serverPay?.upiPayeeName || fallback.upiPayeeName,
          paymentQrDataUrl: serverPay?.paymentQrDataUrl || null,
        },
      };

      cache.set(licenseKey, { state, cachedAt: Date.now() });
      return state;
    } catch {
      const prev = cache.get(licenseKey);
      if (prev) return prev.state;
      return {
        configured: true,
        valid: true,
        status: 'OFFLINE_FALLBACK',
        maintenanceStatus: null,
        expiresAt: null,
        paymentInfo: fallbackPaymentInfo(),
      };
    } finally {
      inFlight.delete(licenseKey);
    }
  };

  const promise = run();
  inFlight.set(licenseKey, promise);
  return promise;
}
