import { Platform } from 'react-native';

export const DJANGO_HOST: string = 'refq-rafeeq-back.hf.space';
export const AI_HOST: string = 'refq-rafeeq-ai.hf.space';

// ── Full URLs (no ports needed — HF Spaces uses 443/7860) ──
export const API_BASE_URL = `https://${DJANGO_HOST}`;
export const FASTAPI_BASE_URL = `https://${AI_HOST}`;
export const ALERTS_WS_URL = `wss://${AI_HOST}/ws/alerts/`;
export const ASSISTANT_WS_URL = `wss://${AI_HOST}/ws/assistant/`;

// // Centralized backend IP/Host address
// // Update this single value when your local IP or ngrok address changes.
// export const BACKEND_HOST: string = '192.168.1.66';
// // Ports for backend services
// export const DJANGO_PORT = '8000';
// export const FASTAPI_PORT = '8001';

// // Check if BACKEND_HOST is a standard IP address or localhost
// const isIpAddress = /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(BACKEND_HOST) || BACKEND_HOST === 'localhost';

// // 1. Base URL for Django APIs (Axios/fetch client)
// export const API_BASE_URL = isIpAddress
//   ? `http://${BACKEND_HOST}:${DJANGO_PORT}`
//   : `https://${BACKEND_HOST}`;

// // 2. Base URL for FastAPI / WebRTC streaming APIs
// export const FASTAPI_BASE_URL = isIpAddress
//   ? `http://${BACKEND_HOST}:${FASTAPI_PORT}`
//   : `https://${BACKEND_HOST}`;

// // 3. WS URL for Alert WebSocket connections (Fixed to DJANGO_PORT)
// export const ALERTS_WS_URL = isIpAddress
//   ? `ws://${BACKEND_HOST}:${DJANGO_PORT}/ws/alerts/`
//   : `wss://${BACKEND_HOST}/ws/alerts/`;

// // 4. WS URL for Assistant WebSocket connections (Fixed to DJANGO_PORT)
// export const ASSISTANT_WS_URL = isIpAddress
//   ? `ws://${BACKEND_HOST}:${DJANGO_PORT}/ws/assistant/`
//   : `wss://${BACKEND_HOST}/ws/assistant/`;

const ANDROID_FALLBACK_BASE_URLS = ['http://10.0.2.2:8000', 'http://127.0.0.1:8000'];
const IOS_FALLBACK_BASE_URLS = ['http://127.0.0.1:8000'];

export const buildApiUrl = (path: string) => `${API_BASE_URL}${path}`;

export const API_ENDPOINTS = {
  register: buildApiUrl('/users/register/'),
  login: buildApiUrl('/users/login/'),
  dashboardStats: buildApiUrl('/dashboard/stats/'),
};

const getFallbackBaseUrls = () => {
  const fallbackUrls =
    Platform.OS === 'android' ? ANDROID_FALLBACK_BASE_URLS : IOS_FALLBACK_BASE_URLS;

  return [API_BASE_URL, ...fallbackUrls];
};

const fetchWithTimeout = async (url: string, options: RequestInit, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const parseJsonSafely = async (response: Response) => {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
};

export const postWithFallback = async (path: string, payload: Record<string, unknown>) => {
  const baseUrls = getFallbackBaseUrls();
  let lastError: unknown = null;

  for (const baseUrl of baseUrls) {
    const url = `${baseUrl}${path}`;

    try {
      const response = await fetchWithTimeout(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const data = await parseJsonSafely(response);
      return { response, data, usedUrl: url };
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(
    `Unable to reach backend (${API_BASE_URL}). If using USB, run: adb reverse tcp:8000 tcp:8000. Error: ${(lastError as Error)?.message || 'Network request failed'
    }`
  );
};