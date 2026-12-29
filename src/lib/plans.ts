import type { ViquisPlan } from '../types';

export type SupportedCurrency = 'COP' | 'USD' | 'EUR' | 'MXN' | 'PEN' | 'ARS' | 'BRL' | 'CLP';

export interface CurrencyConfig {
  code: SupportedCurrency;
  label: string;
  symbol: string;
  /** Approximate units per 1 USD relative to COP = 4200 */
  perCop: number;
  decimals: number;
}

export const CURRENCIES: CurrencyConfig[] = [
  { code: 'COP', label: 'COP', symbol: '$', perCop: 1, decimals: 0 },
  { code: 'USD', label: 'USD', symbol: 'US$', perCop: 1 / 4200, decimals: 2 },
  { code: 'EUR', label: 'EUR', symbol: '€', perCop: 1 / 4550, decimals: 2 },
  { code: 'MXN', label: 'MXN', symbol: 'MX$', perCop: 20 / 4200, decimals: 0 },
  { code: 'PEN', label: 'PEN', symbol: 'S/', perCop: 3.75 / 4200, decimals: 2 },
  { code: 'ARS', label: 'ARS', symbol: 'AR$', perCop: 1000 / 4200, decimals: 0 },
  { code: 'BRL', label: 'BRL', symbol: 'R$', perCop: 5.8 / 4200, decimals: 2 },
  { code: 'CLP', label: 'CLP', symbol: 'CL$', perCop: 960 / 4200, decimals: 0 },
];

export const HACKER_MIN_COP = 2000;
export const HACKER_MAX_COP = 20000000;

export interface PlanDefinition {
  id: ViquisPlan;
  name: string;
  imageLimit: number | null; // null = infinite
  priceCop: number; // base price in COP (0 for free/admin)
  tagline: string;
  accent: string;
  badge?: string;
}

export const PLAN_LIST: PlanDefinition[] = [
  {
    id: 'free',
    name: 'Gratis',
    imageLimit: 60,
    priceCop: 0,
    tagline: 'Ideal para probar Viquis todos los días.',
    accent: 'border-[#2E2E34] bg-[#161619]',
  },
  {
    id: 'pro',
    name: 'Pro',
    imageLimit: 4000,
    priceCop: 2000,
    tagline: 'Más capacidad para estudio y proyectos.',
    accent: 'border-sky-500/40 bg-[#121821]',
  },
  {
    id: 'plus',
    name: 'Plus',
    imageLimit: 6000,
    priceCop: 12000,
    tagline: 'Razonamiento ágil y 6.000 imágenes.',
    accent: 'border-emerald-500/40 bg-[#111C17]',
  },
  {
    id: 'lite',
    name: 'Lite',
    imageLimit: 10000,
    priceCop: 25000,
    tagline: '10.000 imágenes y memoria persistente.',
    accent: 'border-indigo-500/40 bg-[#151524]',
  },
  {
    id: 'ultra',
    name: 'Ultra',
    imageLimit: 100000,
    priceCop: 90000,
    tagline: 'Potencia intensiva con 100.000 imágenes.',
    accent: 'border-amber-500/45 bg-[#1E170F]',
    badge: 'Popular',
  },
  {
    id: 'premium',
    name: 'Premium',
    imageLimit: 3000000,
    priceCop: 450000,
    tagline: 'Escala masiva con 3.000.000 imágenes.',
    accent: 'border-purple-500/50 bg-[#1A1324]',
  },
  {
    id: 'hacker',
    name: 'Viquis Hacker',
    imageLimit: null,
    priceCop: HACKER_MIN_COP,
    tagline: 'Imágenes infinitas con aporte desde 2.000 hasta 20.000.000 COP.',
    accent: 'border-emerald-400/60 bg-gradient-to-br from-[#0E1F18] to-[#0E1117]',
    badge: 'Infinito',
  },
  {
    id: 'admin',
    name: 'Admin',
    imageLimit: null,
    priceCop: 0,
    tagline: 'Imágenes infinitas y acceso total exclusivo del administrador.',
    accent: 'border-[#F59220]/70 bg-gradient-to-br from-[#2B1908] to-[#14100C]',
    badge: 'Solo tú',
  },
];

export function getPlanDefinition(plan: ViquisPlan | undefined): PlanDefinition {
  return PLAN_LIST.find((p) => p.id === plan) ?? PLAN_LIST[0];
}

export function getPlanImageLimit(plan: ViquisPlan | undefined): number | null {
  return getPlanDefinition(plan).imageLimit;
}

export function formatImageLimit(limit: number | null): string {
  if (limit === null) return '∞';
  return limit.toLocaleString('es-CO');
}

export function formatPriceFromCop(amountCop: number, currencyCode: SupportedCurrency): string {
  const cfg = CURRENCIES.find((c) => c.code === currencyCode) ?? CURRENCIES[0];
  const converted = amountCop * cfg.perCop;
  const formatted = converted.toLocaleString('es-CO', {
    minimumFractionDigits: cfg.decimals,
    maximumFractionDigits: cfg.decimals,
  });
  return `${cfg.symbol}${formatted} ${cfg.code}`;
}
