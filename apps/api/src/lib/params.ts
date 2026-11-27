/** Normalize Express 5 route parameters, which may be strings or string arrays. */
export function routeParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}
