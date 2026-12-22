import { NextResponse, type NextRequest } from "next/server";

/**
 * Generates a fresh 128-bit cryptographic nonce per HTML request so Next.js can tag its own
 * Turbopack and RSC Flight inline scripts without enabling `'unsafe-inline'` in `script-src`.
 */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Buffer.from(bytes).toString("base64");
}

/**
 * Builds the enforced Content-Security-Policy header for a single HTML response.
 * In development only, `'unsafe-eval'` is added because React reconstructs server error stacks with eval.
 */
export function buildCspHeader(
  nonce: string,
  isDev = process.env.NODE_ENV === "development",
): string {
  const scriptSrc = [
    "'self'",
    `'nonce-${nonce}'`,
    "'strict-dynamic'",
    ...(isDev ? ["'unsafe-eval'"] : []),
    "https://accounts.google.com/gsi/client",
    "https://challenges.cloudflare.com",
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https://api.jace-s.com wss://api.jace-s.com https://accounts.google.com/gsi/",
    "frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/**
 * Sets both request headers (`x-nonce` and `Content-Security-Policy` so Next.js SSR extracts the
 * nonce and applies it to framework/Flight `<script>` tags) and the browser response CSP header.
 */
export function proxy(request: NextRequest): NextResponse {
  const nonce = generateNonce();
  const csp = buildCspHeader(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    /*
     * Match HTML document routes only; skip API routes, Next.js static/image assets,
     * metadata files, public image/icon files, and router prefetches.
     */
    {
      source:
        "/((?!api|_next/static|_next/image|favicon\\.ico|robots\\.txt|sitemap\\.xml|.*\\.(?:png|ico|svg|webp|jpg|jpeg|gif|woff2?)$).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
