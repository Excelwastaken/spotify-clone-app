const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID as string;

// Нормализуем redirect URI: используем 127.0.0.1 вместо localhost
function getRedirectUri(): string {
  if (import.meta.env.VITE_SPOTIFY_REDIRECT_URI) {
    return import.meta.env.VITE_SPOTIFY_REDIRECT_URI as string;
  }
  const origin = window.location.origin;
  // Заменяем localhost на 127.0.0.1 и всегда используем https
  if (origin.includes('localhost')) {
    const port = window.location.port || '5173';
    return `https://127.0.0.1:${port}/spotify/callback`;
  }
  // Если уже 127.0.0.1, просто заменяем http на https если нужно
  if (origin.startsWith('http://127.0.0.1')) {
    return origin.replace('http://', 'https://') + '/spotify/callback';
  }
  return `${origin}/spotify/callback`;
}

const REDIRECT_URI = getRedirectUri();

// Логируем для отладки (только в dev режиме)
if (import.meta.env.DEV) {
  console.log('[Spotify Auth] Redirect URI:', REDIRECT_URI);
  if (CLIENT_ID) {
    console.log('[Spotify Auth] Client ID:', CLIENT_ID.substring(0, 8) + '...' + CLIENT_ID.substring(CLIENT_ID.length - 4));
  } else {
    console.error('[Spotify Auth] Client ID: MISSING! Set VITE_SPOTIFY_CLIENT_ID in .env');
  }
}

const SCOPES = [
  'streaming',
  'user-read-playback-state',
  'user-modify-playback-state',
].join(' ');

function base64UrlEncode(buffer: ArrayBuffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sha256(plain: string) {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return await crypto.subtle.digest('SHA-256', data);
}

function generateCodeVerifier(): string {
  const array = new Uint8Array(64);
  crypto.getRandomValues(array);
  return Array.from(array, (i) => ('0' + i.toString(16)).slice(-2)).join('');
}

export async function createAuthorizationUrl(): Promise<string> {
  if (!CLIENT_ID || CLIENT_ID.trim() === '') {
    throw new Error('Missing VITE_SPOTIFY_CLIENT_ID. Please set it in your .env file.');
  }
  const verifier = generateCodeVerifier();
  const challenge = base64UrlEncode(await sha256(verifier));
  sessionStorage.setItem('spotify_pkce_verifier', verifier);
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    scope: SCOPES,
    redirect_uri: REDIRECT_URI,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });
  const authUrl = `https://accounts.spotify.com/authorize?${params.toString()}`;
  if (import.meta.env.DEV) {
    console.log('[Spotify Auth] Authorization URL created');
    console.log('[Spotify Auth] Full URL:', authUrl);
    console.log('[Spotify Auth] Parameters:', {
      response_type: 'code',
      client_id: CLIENT_ID.substring(0, 8) + '...',
      scope: SCOPES,
      redirect_uri: REDIRECT_URI,
      code_challenge_method: 'S256',
      code_challenge: challenge.substring(0, 20) + '...',
    });
  }
  return authUrl;
}

export async function exchangeCodeForToken(code: string) {
  const verifier = sessionStorage.getItem('spotify_pkce_verifier') || '';
  if (!verifier) throw new Error('Missing PKCE verifier');

  const form = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'authorization_code',
    code,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
  });

  if (import.meta.env.DEV) {
    console.log('[Spotify Auth] Exchanging code with redirect_uri:', REDIRECT_URI);
  }

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!res.ok) {
    const text = await res.text();
    if (import.meta.env.DEV) {
      console.error('[Spotify Auth] Token exchange failed:', text);
      console.error('[Spotify Auth] Used redirect_uri:', REDIRECT_URI);
    }
    throw new Error(text || 'Token exchange failed');
  }
  const data = await res.json();
  persistTokens(data);
  return data as {
    access_token: string;
    token_type: string;
    expires_in: number;
    refresh_token?: string;
    scope: string;
  };
}

export function persistTokens(data: {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}) {
  const expiry = Date.now() + (data.expires_in - 30) * 1000; // 30s skew
  localStorage.setItem('spotify_access_token', data.access_token);
  if (data.refresh_token) {
    localStorage.setItem('spotify_refresh_token', data.refresh_token);
  }
  localStorage.setItem('spotify_token_expiry', String(expiry));
}

export function getStoredAccessToken(): string | null {
  return localStorage.getItem('spotify_access_token');
}

export function isTokenExpired(): boolean {
  const expiry = Number(localStorage.getItem('spotify_token_expiry') || 0);
  return !expiry || Date.now() > expiry;
}

export async function refreshAccessTokenIfNeeded(): Promise<string | null> {
  const access = getStoredAccessToken();
  if (access && !isTokenExpired()) return access;
  const refreshToken = localStorage.getItem('spotify_refresh_token');
  if (!refreshToken) return null;

  const form = new URLSearchParams({
    client_id: CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });
  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form.toString(),
  });
  if (!res.ok) {
    return null;
  }
  const data = await res.json();
  persistTokens(data);
  return data.access_token as string;
}


