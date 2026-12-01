import Constants from 'expo-constants';

/**
 * Base URL of the backend API.
 *
 * Order of precedence:
 * 1. EXPO_PUBLIC_API_BASE_URL at build time (used by the staging deployment, #22)
 * 2. `extra.apiBaseUrl` in app.json (local development default)
 */
export const API_BASE_URL: string =
  process.env.EXPO_PUBLIC_API_BASE_URL ??
  (Constants.expoConfig?.extra?.apiBaseUrl as string | undefined) ??
  'http://localhost:5000';

/**
 * Commit the client was built from. The staging build sets EXPO_PUBLIC_GIT_COMMIT
 * from Render's RENDER_GIT_COMMIT (#22); local builds show "dev".
 */
export const CLIENT_COMMIT: string = process.env.EXPO_PUBLIC_GIT_COMMIT || 'dev';

/** First 7 characters of a commit hash, the length GitHub shows. */
export function shortCommit(commit: string): string {
  return /^[0-9a-f]{8,}$/i.test(commit) ? commit.slice(0, 7) : commit;
}

export type HealthResponse = {
  status: string;
  service: string;
  commit: string;
};

/**
 * A sleeping staging backend takes 20 to 40 s to wake (docs/deployment.md), so the
 * first health check waits well past that before it gives up.
 */
const HEALTH_TIMEOUT_MS = 90_000;

export async function fetchHealth(): Promise<HealthResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`);
    }
    return (await response.json()) as HealthResponse;
  } finally {
    clearTimeout(timer);
  }
}
