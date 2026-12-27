/** 既定値の形に合わせて外部データを取り込む。型が違う値・負数・未知のキーは捨てる */
export function mergeDefaults<T extends object>(defaults: T, input: unknown): T {
  if (typeof input !== 'object' || !input || Array.isArray(input)) return defaults;
  const out: Record<string, unknown> = {};
  for (const [key, def] of Object.entries(defaults)) {
    const value: unknown = Object.prototype.hasOwnProperty.call(input, key)
      ? (input as Record<string, unknown>)[key]
      : undefined;
    if (def && typeof def === 'object') out[key] = mergeDefaults(def, value);
    else if (typeof def === 'number') out[key] = Number.isFinite(value) && (value as number) >= 0 ? value : def;
    else out[key] = typeof value === typeof def ? value : def;
  }
  return out as T;
}
