export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round(value: number, digits = 4): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function percent(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function ex(value: number, digits = 3): string {
  return `${value.toFixed(digits)} Ex`;
}

export function score(value: number): string {
  return `${Math.round(value)}/100`;
}
