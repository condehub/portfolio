import { metric } from '@vercel/functions';
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from './_lib/rate-limit.js';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePayload(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Dados inválidos. Preencha todos os campos.' };
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2 || name.length > 120) {
    return { error: 'Informe um nome válido (entre 2 e 120 caracteres).' };
  }

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return { error: 'Informe um endereço de e-mail válido.' };
  }

  if (message.length < 5 || message.length > 4000) {
    return { error: 'A mensagem deve ter entre 5 e 4000 caracteres.' };
  }

  return { data: { name, email, message } };
}

export async function POST(request) {
  const startedAt = performance.now();
  let outcome = 'success';

  try {
    let body;
    try {
      body = await request.json();
    } catch {
      outcome = 'validation_error';
      return Response.json(
        {
          error: 'invalid_json',
          message: 'Formato de requisição inválido.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const validation = validatePayload(body);
    if (validation.error) {
      outcome = 'validation_error';
      return Response.json(
        {
          error: 'validation_error',
          message: validation.error,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const accessKey = process.env.WEB3FORMS_KEY;
    if (!accessKey) {
      outcome = 'misconfigured';
      console.error('[api/contact] WEB3FORMS_KEY não configurada no ambiente.');
      return Response.json(
        {
          error: 'service_unavailable',
          message: 'Serviço de contato temporariamente indisponível.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const ip = getClientIp(request);
    const rl = await checkRateLimit('contact', ip);

    if (!rl.configured) {
      outcome = 'misconfigured';
      return Response.json(
        {
          error: 'service_unavailable',
          message: 'Serviço de contato temporariamente indisponível.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    if (!rl.success) {
      outcome = 'rate_limited';
      return rateLimitExceededResponse('contact', rl);
    }

    const { name, email, message } = validation.data;
    const upstreamRes = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_key: accessKey,
        name,
        email,
        message,
        from_name: 'Portfolio — Contato',
      }),
    });

    let upstreamData = null;
    try {
      upstreamData = await upstreamRes.json();
    } catch {
      upstreamData = null;
    }

    if (!upstreamRes.ok || !upstreamData?.success) {
      outcome = 'upstream_error';
      console.error('[api/contact] Falha no Web3Forms:', upstreamRes.status, upstreamData);
      return Response.json(
        {
          error: 'upstream_error',
          message: 'Erro ao enviar sua mensagem. Tente novamente em instantes.',
        },
        { status: 502, headers: { ...NO_STORE_HEADERS, ...rl.headers } }
      );
    }

    return Response.json(
      {
        success: true,
        remaining: rl.remaining,
      },
      {
        status: 200,
        headers: {
          ...NO_STORE_HEADERS,
          ...rl.headers,
        },
      }
    );
  } catch (err) {
    outcome = 'error';
    console.error('[api/contact]', err);
    return Response.json(
      {
        error: 'internal_error',
        message: 'Erro interno ao enviar mensagem. Tente novamente.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  } finally {
    metric('contact.submissions', 1, { outcome });
    metric('contact.duration_ms', performance.now() - startedAt, { outcome });
  }
}
