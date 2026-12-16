export function errorMessage(error: unknown, fallback = 'Something went wrong. Try again.'): string {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return fallback;
}
