// API guard: unknown /api/* route par HTML 404 ki jagah JSON 404,
// ghalat method par khaali 405 ki jagah JSON 405 (+ Allow header),
// aur CORS preflight (OPTIONS) ka saaf 204 jawab.
// NOTE: naya API route banao to is table mein bhi add karo, warna
// middleware use 404 de dega.
import { NextResponse } from 'next/server';

const ROUTES = [
  [/^\/api\/auth\/forgot$/, ['POST']],
  [/^\/api\/auth\/login$/, ['POST']],
  [/^\/api\/auth\/me$/, ['GET']],
  [/^\/api\/auth\/resend-otp$/, ['POST']],
  [/^\/api\/auth\/reset-password$/, ['POST']],
  [/^\/api\/auth\/signup$/, ['POST']],
  [/^\/api\/auth\/verify-otp$/, ['POST']],
  [/^\/api\/family\/board$/, ['GET', 'POST', 'DELETE']],
  [/^\/api\/family\/board\/join$/, ['POST']],
  [/^\/api\/family\/board\/[^/]+$/, ['GET']],
  [/^\/api\/family\/location$/, ['GET', 'POST']],
  [/^\/api\/family\/share$/, ['POST', 'DELETE']],
  [/^\/api\/family\/status$/, ['GET']],
  [/^\/api\/journey\/end$/, ['POST']],
  [/^\/api\/journey\/reached$/, ['POST']],
  [/^\/api\/journey\/sos$/, ['POST']],
  [/^\/api\/journey\/start$/, ['POST']],
  [/^\/api\/journey\/update$/, ['POST']],
  [/^\/api\/live\/[^/]+$/, ['GET']],
  [/^\/api\/profile$/, ['GET', 'PATCH']],
  [/^\/api\/relay-web$/, ['POST']],
  [/^\/api\/reports$/, ['GET', 'POST']],
];

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': process.env.CORS_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

export function middleware(req) {
  const pathname = req.nextUrl.pathname.replace(/\/+$/, '') || '/api';
  const hit = ROUTES.find(([re]) => re.test(pathname));
  if (!hit) {
    return NextResponse.json(
      { ok: false, error: 'Ye API route mojood nahi hai' },
      { status: 404, headers: corsHeaders() }
    );
  }
  const allowed = hit[1];
  if (req.method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: { ...corsHeaders(), Allow: [...allowed, 'OPTIONS'].join(', ') },
    });
  }
  const methodOk = allowed.includes(req.method) || (req.method === 'HEAD' && allowed.includes('GET'));
  if (!methodOk) {
    return NextResponse.json(
      { ok: false, error: 'Ye method is route par allowed nahi hai' },
      {
        status: 405,
        headers: { ...corsHeaders(), Allow: [...allowed, 'OPTIONS'].join(', ') },
      }
    );
  }
  return NextResponse.next();
}

export const config = { matcher: ['/api', '/api/:path*'] };
