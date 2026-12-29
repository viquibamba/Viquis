import { useEffect, useState } from 'react';
import {
  Activity,
  BellRing,
  LocateFixed,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Volume2,
} from 'lucide-react';
import type {
  ActiveAlarmState,
  AlarmSoundType,
  EarthquakeEvent,
  MotionSensitivity,
  SeismicSettings,
} from '../types';
import { SENSITIVITY_THRESHOLDS, formatRelativeTimeEs } from '../lib/seismicAlarm';

interface SeismicAlarmOverlayProps {
  alarm: ActiveAlarmState;
  onStop: () => void;
}

export function EmergencyAlarmOverlay({ alarm, onStop }: SeismicAlarmOverlayProps) {
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    setElapsedSec(Math.max(0, Math.floor((Date.now() - alarm.startedAtMs) / 1000)));
    const timer = window.setInterval(() => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - alarm.startedAtMs) / 1000)));
    }, 500);
    return () => window.clearInterval(timer);
  }, [alarm.startedAtMs]);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={alarm.title}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 text-center animate-viquis-alarm bg-red-950"
    >
      <div className="w-full max-w-[400px] flex flex-col items-center">
        <div className="w-24 h-24 rounded-full bg-red-500/25 border-2 border-red-300/70 flex items-center justify-center mb-6 shadow-[0_0_60px_rgba(239,68,68,0.65)] animate-pulse">
          <Siren className="w-12 h-12 text-white" strokeWidth={2} />
        </div>

        <span className="text-xs font-bold uppercase tracking-[0.22em] text-red-200 mb-2">
          {alarm.source === 'usgs'
            ? 'Alerta sísmica en tiempo real'
            : alarm.source === 'motion'
              ? 'Sensor de movimiento / anti-robo'
              : 'Prueba de sirena anti-robo'}
        </span>

        <h2 className="text-3xl font-extrabold text-white tracking-tight leading-tight">
          {alarm.title}
        </h2>

        {typeof alarm.magnitude === 'number' && (
          <div className="mt-4 rounded-2xl bg-black/45 border border-red-300/40 px-5 py-2.5">
            <span className="text-3xl font-black text-amber-300 tabular-nums">
              M {alarm.magnitude.toFixed(1)}
            </span>
          </div>
        )}

        <p className="mt-4 text-sm text-red-100 leading-relaxed max-w-[320px]">
          {alarm.detail}
        </p>

        <div className="mt-5 text-xs font-mono text-red-200/90 tabular-nums">
          Alarma sonando: {elapsedSec}s
        </div>

        <button
          type="button"
          onClick={onStop}
          className="mt-8 w-full h-14 rounded-full bg-white text-black text-base font-extrabold tracking-wide shadow-2xl hover:bg-zinc-200 active:scale-[0.98] transition-all"
        >
          DETENER ALARMA
        </button>

        <p className="mt-4 text-[11px] text-red-200/75">
          {alarm.source === 'usgs'
            ? 'Mantén la calma, aléjate de ventanas y sigue las indicaciones de protección civil.'
            : 'Alarma activa a volumen configurado. Pulsa el botón blanco para silenciarla.'}
        </p>
      </div>
    </div>
  );
}

interface SeismicAlarmPanelProps {
  armed: boolean;
  settings: SeismicSettings;
  motionLevel: number;
  motionStatus: string | null;
  earthquakes: EarthquakeEvent[];
  quakesLoading: boolean;
  quakesError: string | null;
  lastCheckedAtMs: number | null;
  userLocation: { lat: number; lng: number } | null;
  locationLoading: boolean;
  onToggleArmed: () => void;
  onUpdateSettings: (patch: Partial<SeismicSettings>) => void;
  onTriggerTest: (kind: 'test' | 'simulated_quake') => void;
  onRefreshQuakes: () => void;
  onRequestLocation: () => void;
  onClearLocation: () => void;
}

const SOUND_OPTIONS: Array<{ id: AlarmSoundType; label: string; desc: string }> = [
  { id: 'antirobo', label: 'Anti-robo', desc: 'Sirena de carro fuerte' },
  { id: 'sismo', label: 'Sismo', desc: 'Tono dual oficial' },
  { id: 'bocina', label: 'Bocina', desc: 'Claxon de emergencia' },
];

const SENSITIVITY_OPTIONS: Array<{ id: MotionSensitivity; label: string }> = [
  { id: 'alta', label: 'Alta' },
  { id: 'media', label: 'Media' },
  { id: 'baja', label: 'Baja' },
];

const MAG_OPTIONS = [2.5, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0, 11.0];
const DISTANCE_OPTIONS: Array<{ value: number | null; label: string }> = [
  { value: null, label: 'Global' },
  { value: 500, label: '500 km' },
  { value: 1500, label: '1500 km' },
  { value: 3000, label: '3000 km' },
];

function getMagBadgeStyle(mag: number): string {
  if (mag >= 9) return 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/50';
  if (mag >= 7) return 'bg-red-600/25 text-red-200 border-red-400/50';
  if (mag >= 6) return 'bg-red-500/20 text-red-300 border-red-500/40';
  if (mag >= 5) return 'bg-orange-500/20 text-orange-300 border-orange-500/40';
  if (mag >= 4) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  return 'bg-zinc-800 text-zinc-300 border-zinc-700';
}

export function SeismicAlarmPanel({
  armed,
  settings,
  motionLevel,
  motionStatus,
  earthquakes,
  quakesLoading,
  quakesError,
  lastCheckedAtMs,
  userLocation,
  locationLoading,
  onToggleArmed,
  onUpdateSettings,
  onTriggerTest,
  onRefreshQuakes,
  onRequestLocation,
  onClearLocation,
}: SeismicAlarmPanelProps) {
  const threshold = SENSITIVITY_THRESHOLDS[settings.motionSensitivity];
  const barPercent = Math.min(100, Math.round((motionLevel / (threshold * 1.4)) * 100));

  const filteredQuakes = earthquakes.filter((q) => {
    if (q.magnitude < settings.minMagnitude) return false;
    if (
      settings.maxDistanceKm !== null &&
      typeof q.distanceKm === 'number' &&
      q.distanceKm > settings.maxDistanceKm
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Main Armed / Disarmed Control */}
      <div
        className={`rounded-2xl border p-4 transition-colors ${
          armed
            ? 'bg-[#2A1010] border-[#7F1D1D]'
            : 'bg-[#161619] border-[#26262B]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                armed
                  ? 'bg-red-500/25 text-red-300 border border-red-500/40'
                  : 'bg-[#222227] text-[#F59220] border border-[#34343B]'
              }`}
            >
              {armed ? (
                <ShieldAlert className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white">
                {armed ? 'Vigilancia activa' : 'Vigilancia desactivada'}
              </div>
              <p className="text-xs text-[#A1A1AA] mt-0.5 leading-relaxed">
                {armed
                  ? 'Monitoreando sensor de movimiento y sismos USGS. Si se detecta peligro sonará la alarma.'
                  : 'Actívala para disparar la alarma anti-robo ante sacudidas o sismos recientes.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleArmed}
            aria-label={armed ? 'Desactivar vigilancia de sismos' : 'Activar vigilancia de sismos'}
            className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${
              armed ? 'bg-red-500' : 'bg-[#32323A]'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white transition-transform ${
                armed ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Immediate Test / Simulate Controls */}
        <div className="grid grid-cols-2 gap-2 mt-3.5">
          <button
            type="button"
            onClick={() => onTriggerTest('test')}
            className="h-10 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Siren className="w-4 h-4" />
            Probar anti-robo
          </button>
          <button
            type="button"
            onClick={() => onTriggerTest('simulated_quake')}
            className="h-10 rounded-xl bg-[#24160A] border border-[#724417] hover:bg-[#331E0D] text-[#F5B06B] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <BellRing className="w-4 h-4" />
            Simular sismo (M{settings.minMagnitude >= 6 ? settings.minMagnitude.toFixed(1) : '6.4'})
          </button>
        </div>
        <p className="text-[11px] text-[#A1A1AA] mt-2 leading-snug">
          Cada alarma usa un tono distinto: sirena rápida para <strong>anti-robo</strong> y tono
          dual grave para <strong>sismos</strong> (solo suena, sin vibración).
        </p>
      </div>

      {/* Alarm Sound & Volume */}
      <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Volume2 className="w-4 h-4 text-[#F59220]" />
            Sonido de alarma
          </span>
          <span className="text-xs text-[#8E8E93] tabular-nums">
            {Math.round(settings.volume * 100)}%
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {SOUND_OPTIONS.map((opt) => {
            const active = settings.soundType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateSettings({ soundType: opt.id })}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'bg-[#261607] border-[#724417] text-white'
                    : 'bg-[#111114] border-[#26262C] text-[#A1A1AA] hover:border-[#3F3F48]'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="text-[10px] text-[#8E8E93] leading-tight mt-0.5">{opt.desc}</div>
              </button>
            );
          })}
        </div>

        <input
          type="range"
          min={0.2}
          max={1}
          step={0.05}
          value={settings.volume}
          onChange={(e) => onUpdateSettings({ volume: Number(e.target.value) })}
          aria-label="Volumen de la alarma"
          className="w-full accent-[#F59220]"
        />

        <p className="text-[11px] text-[#8E8E93]">
          Solo suena la alarma (sin vibración).
        </p>
      </div>

      {/* Motion Sensor (Anti-theft / Local Tremor) */}
      <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-white flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-rose-400" />
            Sensor de movimiento (local)
          </span>
          <button
            type="button"
            onClick={() => onUpdateSettings({ motionEnabled: !settings.motionEnabled })}
            aria-label="Activar o desactivar sensor de movimiento"
            className={`w-10 h-6 rounded-full p-0.5 transition-colors ${
              settings.motionEnabled ? 'bg-rose-500' : 'bg-[#32323A]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.motionEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {SENSITIVITY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onUpdateSettings({ motionSensitivity: opt.id })}
              className={`flex-1 h-8 rounded-lg border text-xs font-medium transition-colors ${
                settings.motionSensitivity === opt.id
                  ? 'bg-[#2A1414] border-rose-500/50 text-rose-200'
                  : 'bg-[#111114] border-[#26262C] text-[#A1A1AA] hover:border-[#3F3F48]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#8E8E93] tabular-nums">
            <span>Sacudida actual: {motionLevel.toFixed(2)} m/s²</span>
            <span>Umbral: {threshold.toFixed(1)} m/s²</span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#0C0C0E] overflow-hidden border border-[#222226]">
            <div
              className={`h-full transition-all duration-150 ${
                motionLevel >= threshold
                  ? 'bg-red-500'
                  : motionLevel >= threshold * 0.6
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
              }`}
              style={{ width: `${barPercent}%` }}
            />
          </div>
          {motionStatus && (
            <p className="text-[11px] text-[#8E8E93] pt-0.5">{motionStatus}</p>
          )}
        </div>
      </div>

      {/* Real-time USGS Feed */}
      <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-white">Sismos en vivo (USGS)</div>
            <div className="text-[11px] text-[#8E8E93]">
              {lastCheckedAtMs
                ? `Actualizado ${formatRelativeTimeEs(lastCheckedAtMs).toLowerCase()}`
                : 'Últimas 24 horas'}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={userLocation ? onClearLocation : onRequestLocation}
              disabled={locationLoading}
              aria-label="Filtrar por mi ubicación"
              className={`h-8 px-2.5 rounded-lg border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                userLocation
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-[#111114] border-[#26262C] text-[#A1A1AA] hover:text-white'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5" />
              {locationLoading ? 'Buscando...' : userLocation ? 'Cerca' : 'Ubicación'}
            </button>
            <button
              type="button"
              onClick={onRefreshQuakes}
              disabled={quakesLoading}
              aria-label="Actualizar sismos"
              className="w-8 h-8 rounded-lg bg-[#111114] border border-[#26262C] flex items-center justify-center text-[#A1A1AA] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quakesLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Magnitude threshold pills (up to M11.0 precautionary) */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <span className="text-[11px] text-[#8E8E93] mr-0.5 shrink-0">Alerta ≥</span>
            {MAG_OPTIONS.map((mag) => (
              <button
                key={mag}
                type="button"
                onClick={() => onUpdateSettings({ minMagnitude: mag })}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                  settings.minMagnitude === mag
                    ? 'bg-[#261607] border-[#724417] text-[#F5B06B]'
                    : 'bg-[#111114] border-[#26262C] text-[#A1A1AA]'
                }`}
              >
                M{mag.toFixed(1)}
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-[#8E8E93]">
            Rango preventivo hasta <strong>M11.0</strong> por si ocurre un evento extremo.
          </p>
        </div>

        {userLocation && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] text-[#8E8E93] mr-1">Radio:</span>
            {DISTANCE_OPTIONS.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => onUpdateSettings({ maxDistanceKm: opt.value })}
                className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors ${
                  settings.maxDistanceKm === opt.value
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                    : 'bg-[#111114] border-[#26262C] text-[#A1A1AA]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-xs pt-0.5">
          <span className="text-[#D4D4D8]">Disparar alarma con sismos nuevos (USGS)</span>
          <button
            type="button"
            onClick={() => onUpdateSettings({ usgsPollingEnabled: !settings.usgsPollingEnabled })}
            aria-label="Activar o desactivar alertas USGS"
            className={`w-10 h-6 rounded-full p-0.5 transition-colors ${
              settings.usgsPollingEnabled ? 'bg-[#F59220]' : 'bg-[#32323A]'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                settings.usgsPollingEnabled ? 'translate-x-4' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {quakesError && (
          <div className="rounded-xl bg-[#2A1414] border border-[#6E2C2C] px-3 py-2 text-xs text-rose-300">
            {quakesError}
          </div>
        )}

        <div className="space-y-2 max-h-56 overflow-y-auto viquis-scroll pr-0.5">
          {quakesLoading && earthquakes.length === 0 ? (
            <div className="text-xs text-[#8E8E93] text-center py-6">
              Consultando sismos recientes...
            </div>
          ) : filteredQuakes.length === 0 ? (
            <div className="text-xs text-[#8E8E93] text-center py-6">
              No hay sismos con esos filtros en las últimas 24 horas.
            </div>
          ) : (
            filteredQuakes.slice(0, 12).map((q) => (
              <div
                key={q.id}
                className="flex items-center gap-3 rounded-xl bg-[#111114] border border-[#222228] px-3 py-2.5"
              >
                <span
                  className={`min-w-[46px] text-center rounded-lg border px-1.5 py-1 text-xs font-bold tabular-nums ${getMagBadgeStyle(
                    q.magnitude,
                  )}`}
                >
                  {q.magnitude.toFixed(1)}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-white truncate">{q.place}</div>
                  <div className="text-[11px] text-[#8E8E93] tabular-nums">
                    {formatRelativeTimeEs(q.timeMs)} · Prof. {q.depthKm} km
                    {typeof q.distanceKm === 'number' ? ` · ${q.distanceKm} km` : ''}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
