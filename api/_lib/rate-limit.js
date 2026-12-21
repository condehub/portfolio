import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';

export const LIMIT_PER_DAY = 2;
export const WINDOW_MS = 24 * 60 * 60 * 1000;

const PREFIXES = {
  cv: 'portfolio:rl:cv',
  contact: 'portfolio:rl:contact',
};

const ACTION_LABELS = {
  cv: 'downloads do CV',
  contact: 'envios de mensagem',
};

let limiters = null;
let warnedDevFallback = false;
const devBuckets = new Map();

function getRedisCredentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

function getLimiters() {
  if (limiters) return limiters;

  const creds = getRedisCredentials();
  if (!creds) return null;

  const redis = new Redis({ url: creds.url, token: creds.token });

  limiters = {
    cv: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LIMIT_PER_DAY, '24 h'),
      prefix: PREFIXES.cv,
      analytics: false,
    }),
    contact: new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(LIMIT_PER_DAY, '24 h'),
      prefix: PREFIXES.contact,
      analytics: false,
    }),
  };

  return limiters;
}

export function getClientIp(request) {
  const candidates = [
    request.headers.get('x-vercel-forwarded-for'),
    request.headers.get('x-real-ip'),
    request.headers.get('x-forwarded-for'),
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const first = raw.split(',')[0].trim();
    if (first) {
      return first.replace(/^::ffff:/i, '');
    }
  }

  return 'unknown';
}

export function formatRemainingTime(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  if (safeSeconds < 60) {
    return 'menos de 1 min';
  }

  const totalMinutes = Math.ceil(safeSeconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return `${minutes} min`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}min`;
}

function buildHeaders({ limit, remaining, reset, success, retryAfterSeconds }) {
  const headers = {
    'X-RateLimit-Limit': String(limit),
    'X-RateLimit-Remaining': String(Math.max(0, remaining)),
    'X-RateLimit-Reset': String(Math.ceil(reset / 1000)),
  };

  if (!success) {
    headers['Retry-After'] = String(retryAfterSeconds);
  }

  return headers;
}

function checkDevMemoryLimit(scope, ip) {
  if (!warnedDevFallback) {
    warnedDevFallback = true;
    console.warn(
      '[rate-limit] UPSTASH_REDIS_REST_URL/TOKEN ausentes fora da Vercel; usando fallback local em memória (2 req/24h).'
    );
  }

  const now = Date.now();
  const key = `${PREFIXES[scope]}:${ip}`;
  const cutoff = now - WINDOW_MS;
  const timestamps = (devBuckets.get(key) || []).filter((ts) => ts > cutoff);

  if (timestamps.length >= LIMIT_PER_DAY) {
    const oldest = timestamps[0];
    const reset = oldest + WINDOW_MS;
    const retryAfterSeconds = Math.max(1, Math.ceil((reset - now) / 1000));
    devBuckets.set(key, timestamps);

    return {
      configured: true,
      success: false,
      limit: LIMIT_PER_DAY,
      remaining: 0,
      reset,
      retryAfterSeconds,
      headers: buildHeaders({
        limit: LIMIT_PER_DAY,
        remaining: 0,
        reset,
        success: false,
        retryAfterSeconds,
      }),
    };
  }

  timestamps.push(now);
  devBuckets.set(key, timestamps);

  const remaining = LIMIT_PER_DAY - timestamps.length;
  const reset = timestamps[0] + WINDOW_MS;

  return {
    configured: true,
    success: true,
    limit: LIMIT_PER_DAY,
    remaining,
    reset,
    retryAfterSeconds: 0,
    headers: buildHeaders({
      limit: LIMIT_PER_DAY,
      remaining,
      reset,
      success: true,
      retryAfterSeconds: 0,
    }),
  };
}

export async function checkRateLimit(scope, ip) {
  if (!PREFIXES[scope]) {
    throw new Error(`Escopo de rate limit inválido: ${scope}`);
  }

  const activeLimiters = getLimiters();

  if (!activeLimiters) {
    if (process.env.VERCEL === '1') {
      console.error(
        '[rate-limit] Credenciais do Upstash Redis (UPSTASH_REDIS_REST_URL/TOKEN) não configuradas na Vercel.'
      );
      return {
        configured: false,
        success: false,
        limit: LIMIT_PER_DAY,
        remaining: 0,
        reset: Date.now() + WINDOW_MS,
        retryAfterSeconds: 0,
        headers: {},
      };
    }

    return checkDevMemoryLimit(scope, ip);
  }

  const result = await activeLimiters[scope].limit(ip);
  const retryAfterSeconds = result.success
    ? 0
    : Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));

  return {
    configured: true,
    success: result.success,
    limit: result.limit,
    remaining: result.remaining,
    reset: result.reset,
    retryAfterSeconds,
    headers: buildHeaders({
      limit: result.limit,
      remaining: result.remaining,
      reset: result.reset,
      success: result.success,
      retryAfterSeconds,
    }),
  };
}

export function rateLimitExceededResponse(scope, rlResult) {
  const actionLabel = ACTION_LABELS[scope] || 'requisições';
  const waitText = formatRemainingTime(rlResult.retryAfterSeconds);

  return Response.json(
    {
      error: 'rate_limit_exceeded',
      message: `Limite diário atingido (${LIMIT_PER_DAY} ${actionLabel} a cada 24h). Tente novamente em ${waitText}.`,
      retryAfterSeconds: rlResult.retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'CDN-Cache-Control': 'no-store',
        'Vercel-CDN-Cache-Control': 'no-store',
        ...rlResult.headers,
      },
    }
  );
}
