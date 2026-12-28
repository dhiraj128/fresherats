import { NextResponse } from 'next/server';

const ALLOWED_STATIC_ORIGINS = new Set([
  'http://localhost:3000',
  'https://fresherats.in',
  'https://www.fresherats.in',
]);

export function resolveAllowedCorsOrigin(request: Request): string | null {
  const origin = request.headers.get('origin')?.trim();
  if (!origin) return null;
  if (origin.startsWith('chrome-extension://')) return origin;
  if (ALLOWED_STATIC_ORIGINS.has(origin)) return origin;
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return origin;
  if (/^https:\/\/([a-z0-9-]+\.)?fresherats\.in$/i.test(origin)) return origin;
  return null;
}

export function buildCorsHeaders(request: Request): Record<string, string> {
  const allowedOrigin = resolveAllowedCorsOrigin(request);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }
  return headers;
}

export function withCors(request: Request, response: NextResponse): NextResponse {
  const headers = buildCorsHeaders(request);
  for (const [k, v] of Object.entries(headers)) {
    response.headers.set(k, v);
  }
  return response;
}

export function corsJson(
  request: Request,
  body: unknown,
  init?: ResponseInit
): NextResponse {
  const res = NextResponse.json(body, init);
  return withCors(request, res);
}

export function corsPreflight(request: Request): NextResponse {
  return new NextResponse(null, {
    status: 204,
    headers: buildCorsHeaders(request),
  });
}
