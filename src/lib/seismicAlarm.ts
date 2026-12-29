import type { AlarmSoundType, EarthquakeEvent, MotionSensitivity } from '../types';

export const SENSITIVITY_THRESHOLDS: Record<MotionSensitivity, number> = {
  alta: 1.1,
  media: 2.3,
  baja: 4.2,
};

export function calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export async function fetchRecentEarthquakes(
  userLocation?: { lat: number; lng: number } | null,
): Promise<EarthquakeEvent[]> {
  const res = await fetch(
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
    { cache: 'no-store' },
  );
  if (!res.ok) {
    throw new Error('No se pudo consultar el servicio sísmico en este momento.');
  }
  const data = (await res.json()) as {
    features?: Array<{
      id: string;
      properties: {
        mag: number | null;
        place: string | null;
        time: number;
        url: string;
      };
      geometry: {
        coordinates: [number, number, number];
      };
    }>;
  };

  const features = data.features ?? [];
  return features
    .filter((f) => typeof f.properties.mag === 'number')
    .map((f) => {
      const [lng, lat, depthKm] = f.geometry.coordinates;
      const distanceKm = userLocation
        ? calculateDistanceKm(userLocation.lat, userLocation.lng, lat, lng)
        : undefined;
      return {
        id: f.id,
        magnitude: Number((f.properties.mag ?? 0).toFixed(1)),
        place: f.properties.place || 'Ubicación desconocida',
        timeMs: f.properties.time,
        depthKm: Math.round(depthKm ?? 0),
        lat,
        lng,
        url: f.properties.url || '',
        distanceKm,
      };
    })
    .sort((a, b) => b.timeMs - a.timeMs);
}

export function formatRelativeTimeEs(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 60) return `Hace ${diffSec}s`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  return `Hace ${Math.floor(diffHours / 24)} d`;
}

/**
 * Web Audio API anti-theft & seismic alarm synthesizer.
 * Works offline with zero external audio assets.
 */
class AlarmSirenEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeOscillators: OscillatorNode[] = [];
  private patternTimer: number | null = null;
  private running = false;
  private currentPhase = 0;

  private ensureContext(): AudioContext {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!this.ctx || this.ctx.state === 'closed') {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
    } catch {
      // Ignore audio unlock errors in restricted environments
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0.05, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(clamped * 0.55, this.ctx.currentTime, 0.03);
    }
  }

  public start(type: AlarmSoundType, volume: number): void {
    this.stop();
    this.running = true;
    this.currentPhase = 0;

    try {
      const ctx = this.ensureContext();
      const master = ctx.createGain();
      master.gain.value = Math.max(0.05, Math.min(1, volume)) * 0.55;
      master.connect(ctx.destination);
      this.masterGain = master;

      if (type === 'antirobo') {
        this.runAntiTheftCycle(ctx, master);
      } else if (type === 'sismo') {
        this.runSeismicCycle(ctx, master);
      } else {
        this.runHornCycle(ctx, master);
      }
    } catch (err) {
      console.error('Error starting siren audio:', err);
    }
  }

  private clearOscillators(): void {
    for (const osc of this.activeOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeOscillators = [];
  }

  /** Classic loud multi-phase car / anti-theft alarm siren */
  private runAntiTheftCycle(ctx: AudioContext, master: GainNode): void {
    const step = () => {
      if (!this.running) return;
      this.clearOscillators();
      const now = ctx.currentTime;
      const mode = this.currentPhase % 3;
      this.currentPhase += 1;

      if (mode === 0) {
        // Fast high-low car alarm wail
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2600;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.85, now);
        osc.frequency.setValueAtTime(720, now);
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.42;
          osc.frequency.linearRampToValueAtTime(1750, t + 0.21);
          osc.frequency.linearRampToValueAtTime(720, t + 0.42);
        }
        osc.connect(filter);
        filter.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 1.7);
        this.activeOscillators.push(osc);
        this.patternTimer = window.setTimeout(step, 1700);
      } else if (mode === 1) {
        // Rapid alternating anti-theft chirps
        const osc = ctx.createOscillator();
        osc.type = 'square';
        const g = ctx.createGain();
        osc.frequency.setValueAtTime(1180, now);
        for (let i = 0; i < 8; i++) {
          const t = now + i * 0.16;
          osc.frequency.setValueAtTime(i % 2 === 0 ? 1580 : 940, t);
          g.gain.setValueAtTime(0.75, t);
          g.gain.setValueAtTime(0.05, t + 0.12);
        }
        osc.connect(g);
        g.connect(master);
        osc.start(now);
        osc.stop(now + 1.32);
        this.activeOscillators.push(osc);
        this.patternTimer = window.setTimeout(step, 1320);
      } else {
        // Sharp dual-tone panic sweep
        const oscA = ctx.createOscillator();
        const oscB = ctx.createOscillator();
        oscA.type = 'sawtooth';
        oscB.type = 'square';
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.55, now);
        oscA.frequency.setValueAtTime(620, now);
        oscA.frequency.exponentialRampToValueAtTime(2100, now + 0.55);
        oscA.frequency.exponentialRampToValueAtTime(620, now + 1.1);
        oscB.frequency.setValueAtTime(930, now);
        oscB.frequency.exponentialRampToValueAtTime(1400, now + 0.55);
        oscB.frequency.exponentialRampToValueAtTime(930, now + 1.1);
        oscA.connect(g);
        oscB.connect(g);
        g.connect(master);
        oscA.start(now);
        oscB.start(now);
        oscA.stop(now + 1.15);
        oscB.stop(now + 1.15);
        this.activeOscillators.push(oscA, oscB);
        this.patternTimer = window.setTimeout(step, 1150);
      }
    };
    step();
  }

  /** Dual-tone official seismic alert pattern */
  private runSeismicCycle(ctx: AudioContext, master: GainNode): void {
    const step = () => {
      if (!this.running) return;
      this.clearOscillators();
      const now = ctx.currentTime;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const g = ctx.createGain();
      oscA.type = 'sawtooth';
      oscB.type = 'triangle';
      oscA.frequency.value = 853;
      oscB.frequency.value = 960;

      // Two urgent bursts per cycle
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.9, now + 0.02);
      g.gain.setValueAtTime(0.9, now + 0.72);
      g.gain.linearRampToValueAtTime(0.001, now + 0.76);
      g.gain.setValueAtTime(0.001, now + 0.92);
      g.gain.linearRampToValueAtTime(0.9, now + 0.94);
      g.gain.setValueAtTime(0.9, now + 1.65);
      g.gain.linearRampToValueAtTime(0.001, now + 1.7);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 2200;

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(g);
      g.connect(master);
      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 1.75);
      oscB.stop(now + 1.75);
      this.activeOscillators.push(oscA, oscB);
      this.patternTimer = window.setTimeout(step, 1850);
    };
    step();
  }

  /** Pulsed emergency klaxon / horn */
  private runHornCycle(ctx: AudioContext, master: GainNode): void {
    const step = () => {
      if (!this.running) return;
      this.clearOscillators();
      const now = ctx.currentTime;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.value = 420;
      oscB.frequency.value = 515;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.95, now);
      g.gain.setValueAtTime(0.02, now + 0.34);
      g.gain.setValueAtTime(0.95, now + 0.44);
      g.gain.setValueAtTime(0.02, now + 0.78);
      oscA.connect(g);
      oscB.connect(g);
      g.connect(master);
      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 0.85);
      oscB.stop(now + 0.85);
      this.activeOscillators.push(oscA, oscB);
      this.patternTimer = window.setTimeout(step, 980);
    };
    step();
  }

  public stop(): void {
    this.running = false;
    if (this.patternTimer !== null) {
      window.clearTimeout(this.patternTimer);
      this.patternTimer = null;
    }
    this.clearOscillators();
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
  }

  public isPlaying(): boolean {
    return this.running;
  }
}

export const alarmSiren = new AlarmSirenEngine();
