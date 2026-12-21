import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { metric } from '@vercel/functions';
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from './_lib/rate-limit.js';

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, no-cache, must-revalidate',
  'CDN-Cache-Control': 'no-store',
  'Vercel-CDN-Cache-Control': 'no-store',
};

export async function GET(request) {
  const startedAt = performance.now();
  let outcome = 'success';

  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit('cv', ip);

    if (!rl.configured) {
      outcome = 'misconfigured';
      return Response.json(
        {
          error: 'service_unavailable',
          message: 'Serviço temporariamente indisponível. Tente novamente mais tarde.',
        },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    if (!rl.success) {
      outcome = 'rate_limited';
      return rateLimitExceededResponse('cv', rl);
    }

    const pdfPath = path.join(process.cwd(), 'api', '_data', 'cv-joao-victor-conde.pdf');
    const pdfBuffer = await readFile(pdfPath);

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="CV-Joao-Victor-Conde.pdf"',
        ...NO_STORE_HEADERS,
        ...rl.headers,
      },
    });
  } catch (err) {
    outcome = 'error';
    console.error('[api/cv]', err);
    return Response.json(
      {
        error: 'internal_error',
        message: 'Não foi possível baixar o CV no momento. Tente novamente.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  } finally {
    metric('cv.downloads', 1, { outcome });
    metric('cv.duration_ms', performance.now() - startedAt, { outcome });
  }
}
