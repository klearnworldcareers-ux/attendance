import { createClient, type User } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.NEXT_PUBLIC_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string | undefined;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    JSON.stringify({
      error:
        'Supabase is not configured. Connect the Supabase integration in project settings.',
    })
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // PKCE returns ?code= to /auth/callback, which detectSessionInUrl exchanges for a session.
    flowType: 'pkce',
  },
});

// A disabled provider makes /authorize return a raw JSON error page, so check before redirecting.
export async function isGoogleProviderEnabled(): Promise<boolean> {
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: supabaseAnonKey as string },
    });
    if (!res.ok) return true;
    const settings = (await res.json()) as { external?: { google?: boolean } };
    return settings.external?.google !== false;
  } catch {
    return true;
  }
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'jithendrachowdarygogineni55@gmail.com';

export interface AuthUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
}

export function toAuthUser(user: User | null | undefined): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = meta[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  };
  return {
    uid: user.id,
    email: user.email ?? null,
    emailVerified: Boolean(user.email_confirmed_at),
    displayName: pick('display_name', 'full_name', 'name'),
    photoURL: pick('avatar_url', 'picture'),
  };
}

export function getAuthRedirectUrl(): string {
  return (
    (import.meta.env.NEXT_PUBLIC_DEV_SUPABASE_REDIRECT_URL as string | undefined) ??
    `${window.location.origin}/auth/callback`
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

// Throws a JSON-encoded error so ErrorBoundary can extract a readable message.
export function handleDbError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const message =
    error && typeof error === 'object' && 'message' in error
      ? String((error as { message: unknown }).message)
      : String(error);
  console.error('Database error:', { operationType, path, message });
  throw new Error(JSON.stringify({ error: message, operationType, path }));
}
