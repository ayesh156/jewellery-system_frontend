import { useEffect, useRef, useState } from 'react';
import { RotateCcw, MessageCircle, Shield, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';
import { resetDemoData } from '../demo/mockApi';

type DemoRole = 'admin' | 'manager' | 'sales';

const ROLES: Array<{ key: DemoRole; label: string }> = [
  { key: 'admin', label: 'Admin' },
  { key: 'manager', label: 'Manager' },
  { key: 'sales', label: 'Sales' },
];

/**
 * Fixed top demo control bar rendered only when `VITE_DEMO_MODE === 'true'`.
 * Measures its rendered height into `--demo-banner-height` on `<html>` so
 * `Layout` and `PrintPreviewWrapper` offset cleanly without overlap or gaps,
 * and hides completely in `@media print`.
 */
export function DemoBanner() {
  const bannerRef = useRef<HTMLDivElement>(null);
  const { user, login } = useAuth();
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    const el = bannerRef.current;
    if (!el) return;

    const updateHeight = () => {
      const height = el.getBoundingClientRect().height;
      document.documentElement.style.setProperty('--demo-banner-height', `${Math.ceil(height)}px`);
    };

    updateHeight();

    const observer = new ResizeObserver(updateHeight);
    observer.observe(el);
    window.addEventListener('resize', updateHeight);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateHeight);
      document.documentElement.style.setProperty('--demo-banner-height', '0px');
    };
  }, []);

  const handleRoleSwitch = async (role: DemoRole) => {
    if (switching || user?.role === role) return;
    setSwitching(true);
    try {
      await login(role, 'demo123');
      toast.success(`Switched to ${role.charAt(0).toUpperCase() + role.slice(1)} role`);
    } catch {
      toast.error('Failed to switch demo role');
    } finally {
      setSwitching(false);
    }
  };

  const handleReset = () => {
    resetDemoData();
    toast.success('Demo data reset to fresh sample state');
    window.location.reload();
  };

  return (
    <>
      <style>{`
        @media print {
          :root {
            --demo-banner-height: 0px !important;
          }
        }
      `}</style>
      <div
        ref={bannerRef}
        className="fixed top-0 left-0 right-0 z-[90] print:hidden bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 text-slate-100 border-b border-amber-500/30 shadow-md"
      >
        <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Left: Demo badge & brand attribution */}
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold shrink-0">
              <Sparkles className="w-3 h-3" />
              LIVE DEMO
            </span>
            <span className="truncate text-slate-200 font-medium">
              Live Interactive Demo — Aurelia Gold &amp; Jewellery POS by{' '}
              <span className="text-amber-300 font-semibold">Nebula Infinite</span>{' '}
              <span className="hidden sm:inline text-slate-400">(Sample Data)</span>
            </span>
          </div>

          {/* Right: Role Switcher + Reset + WhatsApp CTA */}
          <div className="flex items-center flex-wrap gap-2 ml-auto">
            {/* Role Switcher */}
            <div className="inline-flex items-center bg-slate-800/90 border border-slate-700 rounded-lg p-0.5">
              <span className="hidden md:inline-flex items-center gap-1 px-1.5 text-[11px] text-slate-400">
                <Shield className="w-3 h-3 text-amber-400" />
                Role:
              </span>
              {ROLES.map((r) => {
                const active = user?.role === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    disabled={switching}
                    onClick={() => handleRoleSwitch(r.key)}
                    className={
                      active
                        ? 'px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 font-semibold transition-colors'
                        : 'px-2 py-0.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-700/70 transition-colors'
                    }
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>

            {/* Reset Demo Data */}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-medium transition-colors"
              title="Restore all sample records in localStorage"
            >
              <RotateCcw className="w-3 h-3 text-amber-400" />
              <span>Reset Demo Data</span>
            </button>

            {/* WhatsApp CTA */}
            <a
              href="https://wa.me/94783233760"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
            >
              <MessageCircle className="w-3 h-3" />
              <span>Get This POS</span>
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
