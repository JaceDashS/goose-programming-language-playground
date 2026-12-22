import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { buildCspHeader, config, generateNonce, proxy } from "./proxy";

describe("proxy CSP", () => {
  it("generates distinct 128-bit base64 nonces", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toBe(b);
    expect(Buffer.from(a, "base64")).toHaveLength(16);
    expect(Buffer.from(b, "base64")).toHaveLength(16);
  });

  it("builds the enforced production CSP without unsafe-inline or unsafe-eval in script-src", () => {
    const csp = buildCspHeader("TEST_NONCE==", false);
    expect(csp).toBe(
      "default-src 'self'; " +
        "script-src 'self' 'nonce-TEST_NONCE==' 'strict-dynamic' https://accounts.google.com/gsi/client https://challenges.cloudflare.com; " +
        "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; " +
        "img-src 'self' data: blob:; " +
        "font-src 'self' data:; " +
        "connect-src 'self' https://api.jace-s.com wss://api.jace-s.com https://accounts.google.com/gsi/; " +
        "frame-src https://accounts.google.com/gsi/ https://challenges.cloudflare.com; " +
        "worker-src 'self' blob:; " +
        "object-src 'none'; " +
        "base-uri 'self'; " +
        "form-action 'self'; " +
        "frame-ancestors 'none'",
    );
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).not.toContain("report-uri");
  });

  it("adds unsafe-eval to script-src only in development mode", () => {
    const csp = buildCspHeader("DEV_NONCE==", true);
    expect(csp).toContain("script-src 'self' 'nonce-DEV_NONCE==' 'strict-dynamic' 'unsafe-eval' https://accounts.google.com/gsi/client https://challenges.cloudflare.com");
  });

  it("sets matching nonce headers on both upstream request and browser response and rotates per request", () => {
    const first = proxy(new NextRequest("https://goose-playground.jace-s.com/"));
    const second = proxy(new NextRequest("https://goose-playground.jace-s.com/"));

    const csp1 = first.headers.get("Content-Security-Policy");
    const csp2 = second.headers.get("Content-Security-Policy");
    expect(csp1).toBeTruthy();
    expect(csp2).toBeTruthy();
    expect(csp1).not.toBe(csp2);

    const nonce1 = csp1?.match(/'nonce-([^']+)'/)?.[1];
    const nonce2 = csp2?.match(/'nonce-([^']+)'/)?.[1];
    expect(nonce1).toBeTruthy();
    expect(nonce2).toBeTruthy();
    expect(nonce1).not.toBe(nonce2);

    // NextResponse.next({ request: { headers } }) stores forwarded request headers under x-middleware-request-*
    expect(first.headers.get("x-middleware-request-x-nonce")).toBe(nonce1);
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(csp1);
  });

  it("matches HTML routes and excludes API, Next static assets, metadata, and public image files", () => {
    const source = config.matcher[0].source;
    const inner = source.slice(2, -1); // strip leading "/(" and trailing ")" -> "(?!...).*"
    const re = new RegExp(`^/${inner}$`);

    expect(re.test("/")).toBe(true);
    expect(re.test("/some-page")).toBe(true);

    expect(re.test("/api/run")).toBe(false);
    expect(re.test("/_next/static/chunks/main.js")).toBe(false);
    expect(re.test("/_next/image")).toBe(false);
    expect(re.test("/favicon.ico")).toBe(false);
    expect(re.test("/robots.txt")).toBe(false);
    expect(re.test("/sitemap.xml")).toBe(false);
    expect(re.test("/icon-192.png")).toBe(false);
    expect(re.test("/icon-512.png")).toBe(false);
    expect(re.test("/apple-icon.png")).toBe(false);
    expect(re.test("/Goose-Playground.png")).toBe(false);
  });
});
