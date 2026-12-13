export function isLocalDevMode(env: Record<string, unknown> = import.meta.env): boolean {
  return env.DEV === true && env.MODE === 'development' && typeof env.VITE_API_ORIGIN !== 'string';
}
