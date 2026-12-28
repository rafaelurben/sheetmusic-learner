/*
 * (C) 2026. - Rafael Urben
 */
export default interface ErrorPayload {
  error: string;
  code?: string;
  message: string;
  params?: Record<string, unknown>;
}
