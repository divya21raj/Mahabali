import type { WeightUnit } from '../types/models.ts';

/** Exact pounds per kilogram. Values are stored as entered, then converted through kilograms. */
export const POUNDS_PER_KILOGRAM = 0.45359237;

export function toKilograms(weight: number, unit: WeightUnit): number {
  return unit === 'kg' ? weight : weight * POUNDS_PER_KILOGRAM;
}

export function fromKilograms(kilograms: number, unit: WeightUnit): number {
  return unit === 'kg' ? kilograms : kilograms / POUNDS_PER_KILOGRAM;
}

export function roundWeight(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/** Preserve an exact entry when the units already match, so 60 kg does not become 59.9. */
export function weightForInput(weight: number, from: WeightUnit, to: WeightUnit): string {
  if (from === to) return String(weight);
  return String(roundWeight(fromKilograms(toKilograms(weight, from), to)));
}

export function weightStep(unit: WeightUnit): number {
  return unit === 'kg' ? 2.5 : 5;
}

export function formatWeightNumber(weight: number, from: WeightUnit, to: WeightUnit): string {
  return weightForInput(weight, from, to);
}

export function volumeInUnit(volumeKg: number, unit: WeightUnit): number {
  return Math.round(fromKilograms(volumeKg, unit));
}

export function formatVolume(volumeKg: number, unit: WeightUnit): string {
  return `${volumeInUnit(volumeKg, unit).toLocaleString()} ${unit}`;
}

export function formatWeight(weight: number, from: WeightUnit, to: WeightUnit): string {
  return `${formatWeightNumber(weight, from, to)} ${to}`;
}
