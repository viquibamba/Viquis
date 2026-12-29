import { useState } from 'react';
import { Check, Crown, Infinity as InfinityIcon, Shield, Terminal } from 'lucide-react';
import type { UserProfile, ViquisPlan } from '../types';
import {
  CURRENCIES,
  HACKER_MAX_COP,
  HACKER_MIN_COP,
  PLAN_LIST,
  type SupportedCurrency,
  formatImageLimit,
  formatPriceFromCop,
  getPlanDefinition,
} from '../lib/plans';
import { ViquisLogo, ViquisVerifiedBadge } from './ViquisLogo';

interface PlansModalContentProps {
  profile: UserProfile;
  isAdminAccount: boolean;
  onAdminSelectPlan: (plan: ViquisPlan) => void;
}

const PRESET_HACKER_COP = [2000, 15000, 100000, 500000, 2000000, 20000000];

export function PlansModalContent({
  profile,
  isAdminAccount,
  onAdminSelectPlan,
}: PlansModalContentProps) {
  const [currency, setCurrency] = useState<SupportedCurrency>('COP');
  const [hackerAmountCop, setHackerAmountCop] = useState<number>(HACKER_MIN_COP);
  const [selectedNotice, setSelectedNotice] = useState<string | null>(null);

  const activePlan = getPlanDefinition(profile.plan);
  const visiblePlans = PLAN_LIST.filter((p) => p.id !== 'free' && (p.id !== 'admin' || isAdminAccount));

  const handlePlanAction = (planId: ViquisPlan, planName: string, priceLabel: string) => {
    if (isAdminAccount) {
      onAdminSelectPlan(planId);
      setSelectedNotice(`Plan ${planName} activado en tu cuenta de administrador.`);
      return;
    }
    setSelectedNotice(
      `Seleccionaste ${planName} (${priceLabel}). El sistema de pagos reales aún no está conectado en esta vista previa.`,
    );
  };

  return (
    <div className="space-y-4">
      {/* Active plan summary */}
      <div className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-br from-[#1C1C22] to-[#121216] border border-[#32323A]">
        <div className="flex items-center gap-3 min-w-0">
          <ViquisLogo size={42} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-base font-bold text-white truncate">
                Plan {activePlan.name}
              </span>
              {activePlan.id === 'admin' && <ViquisVerifiedBadge size={16} />}
            </div>
            <div className="text-xs text-[#A1A1AA] tabular-nums">
              Imágenes:{' '}
              <span className="text-white font-semibold">
                {profile.imageCount.toLocaleString('es-CO')} / {formatImageLimit(activePlan.imageLimit)}
              </span>
            </div>
          </div>
        </div>
        {activePlan.imageLimit === null && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-300 shrink-0">
            <InfinityIcon className="w-3.5 h-3.5" />
            Ilimitado
          </span>
        )}
      </div>

      {/* Currency Switcher */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-[#A1A1AA]">Moneda</div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {CURRENCIES.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => setCurrency(c.code)}
              className={`h-8 px-3 rounded-full border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                currency === c.code
                  ? 'bg-white text-black border-white'
                  : 'bg-[#161619] text-[#A1A1AA] border-[#2C2C32] hover:text-white'
              }`}
            >
              {c.code}
            </button>
          ))}
        </div>
      </div>

      {selectedNotice && (
        <div className="rounded-xl bg-[#261607] border border-[#724417] px-3.5 py-2.5 text-xs text-[#F5B06B] leading-relaxed">
          {selectedNotice}
        </div>
      )}

      {/* Plan Cards */}
      <div className="space-y-3">
        {visiblePlans.map((plan) => {
          const isCurrent = profile.plan === plan.id;
          const isHacker = plan.id === 'hacker';
          const isAdmin = plan.id === 'admin';
          const displayPrice = isAdmin
            ? 'Exclusivo admin'
            : isHacker
              ? formatPriceFromCop(hackerAmountCop, currency)
              : formatPriceFromCop(plan.priceCop, currency);

          return (
            <div
              key={plan.id}
              className={`rounded-2xl border p-4 space-y-3 transition-colors ${plan.accent}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {isAdmin && <Crown className="w-4 h-4 text-[#F59220] shrink-0" />}
                    {isHacker && <Terminal className="w-4 h-4 text-emerald-400 shrink-0" />}
                    <span className="text-sm font-bold text-white">{plan.name}</span>
                    {plan.badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          isAdmin
                            ? 'bg-[#F59220]/20 text-[#F5B06B]'
                            : isHacker
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#B4B4BC] mt-1 leading-relaxed">{plan.tagline}</p>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-extrabold text-white tabular-nums">
                    {plan.imageLimit === null ? '∞ img' : `${formatImageLimit(plan.imageLimit)} img`}
                  </div>
                  <div className="text-[11px] text-[#A1A1AA] tabular-nums mt-0.5">
                    {displayPrice}
                  </div>
                </div>
              </div>

              {/* Custom flexible pricing for Viquis Hacker (2.000 COP to 20.000.000 COP) */}
              {isHacker && (
                <div className="space-y-2.5 rounded-xl bg-black/35 border border-emerald-500/25 p-3">
                  <div className="flex items-center justify-between text-[11px] text-emerald-200 tabular-nums">
                    <span>Tu aporte ({currency})</span>
                    <span className="font-bold">
                      {formatPriceFromCop(hackerAmountCop, currency)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={HACKER_MIN_COP}
                    max={HACKER_MAX_COP}
                    step={2000}
                    value={hackerAmountCop}
                    onChange={(e) => setHackerAmountCop(Number(e.target.value))}
                    aria-label="Monto para Viquis Hacker"
                    className="w-full accent-emerald-400"
                  />
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {PRESET_HACKER_COP.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setHackerAmountCop(preset)}
                        className={`h-7 px-2.5 rounded-lg border text-[10.5px] font-semibold whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                          hackerAmountCop === preset
                            ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                            : 'bg-[#111618] border-[#2A3330] text-[#9CA3AF] hover:text-white'
                        }`}
                      >
                        {formatPriceFromCop(preset, currency)}
                      </button>
                    ))}
                  </div>
                  <div className="text-[10.5px] text-[#8E8E93] tabular-nums">
                    Rango: {formatPriceFromCop(HACKER_MIN_COP, currency)} —{' '}
                    {formatPriceFromCop(HACKER_MAX_COP, currency)}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() => handlePlanAction(plan.id, plan.name, displayPrice)}
                disabled={isCurrent}
                className={`w-full h-10 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  isCurrent
                    ? 'bg-white/10 text-white/70 border border-white/15 cursor-default'
                    : isAdmin
                      ? 'bg-[#F59220] text-black hover:bg-[#FFA43B]'
                      : isHacker
                        ? 'bg-emerald-400 text-black hover:bg-emerald-300'
                        : 'bg-white text-black hover:bg-[#E5E5EA]'
                }`}
              >
                {isCurrent ? (
                  <>
                    <Check className="w-4 h-4" />
                    Plan activo
                  </>
                ) : isAdminAccount ? (
                  <>
                    <Shield className="w-3.5 h-3.5" />
                    Activar {plan.name} (Admin)
                  </>
                ) : (
                  `Elegir ${plan.name}`
                )}
              </button>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] text-[#8E8E93] text-center leading-relaxed pt-1">
        Precios de referencia en {currency} (conversión aproximada). Los pagos reales aún no están
        habilitados en esta vista previa; el plan <strong>Admin</strong> es exclusivo para{' '}
        <strong>viquibamba@gmail.com</strong>.
      </p>
    </div>
  );
}
