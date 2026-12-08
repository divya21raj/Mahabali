import { describe, expect, it } from 'vitest';
import type { WorkoutSet } from '../types/models.ts';
import { formatPerformance } from './format.ts';
import { epleyOneRepMax, setVolumeKg } from './metrics.ts';
import { fromKilograms, toKilograms, weightForInput } from './units.ts';

describe('units and estimates', () => {
  it('converts pounds through kilograms and back', () => {
    const kilograms = toKilograms(135, 'lb');
    expect(kilograms).toBeCloseTo(61.235, 2);
    expect(fromKilograms(kilograms, 'lb')).toBeCloseTo(135, 4);
  });

  it('keeps an exact entry when the display unit does not change', () => {
    expect(weightForInput(60, 'kg', 'kg')).toBe('60');
    expect(weightForInput(60.5, 'kg', 'kg')).toBe('60.5');
  });

  it('uses Epley for multi-rep sets and treats a single as the actual load', () => {
    expect(epleyOneRepMax(100, 1)).toEqual({ value: 100, estimated: false });
    expect(epleyOneRepMax(100, 5)?.value).toBeCloseTo(100 * (1 + 5 / 30));
    expect(epleyOneRepMax(100, 5)?.estimated).toBe(true);
    expect(epleyOneRepMax(0, 5)).toBeNull();
    expect(epleyOneRepMax(100, 0)).toBeNull();
  });

  it('excludes warm-up sets from volume and includes drop sets', () => {
    const warmup: Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'> = {
      weight: 100,
      unit: 'kg',
      reps: 10,
      setType: 'warmup',
    };
    const drop: Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'> = {
      weight: 50,
      unit: 'kg',
      reps: 5,
      setType: 'drop',
    };
    expect(setVolumeKg(warmup)).toBe(0);
    expect(setVolumeKg(drop)).toBe(250);
  });

  it('formats the previous session like a gym log', () => {
    const sets: Pick<WorkoutSet, 'weight' | 'unit' | 'reps' | 'setType'>[] = [
      { weight: 40, unit: 'kg', reps: 10, setType: 'warmup' },
      { weight: 60, unit: 'kg', reps: 8, setType: 'normal' },
      { weight: 60, unit: 'kg', reps: 8, setType: 'normal' },
      { weight: 60, unit: 'kg', reps: 7, setType: 'normal' },
    ];
    expect(formatPerformance(sets, 'kg')).toBe('60 kg × 8, 8, 7');
  });
});
