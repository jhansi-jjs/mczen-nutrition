import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 120;

const BACKEND_URL = process.env.BACKEND_INTERNAL_URL || "http://127.0.0.1:8001";

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const targetPath = path.join("/");
  const search = request.nextUrl.search || "";
  const targetUrl = `${BACKEND_URL}/${targetPath}${search}`;

  const headers = new Headers();
  const authHeader = request.headers.get("authorization");
  const contentType = request.headers.get("content-type");
  if (authHeader) headers.set("authorization", authHeader);
  if (contentType) headers.set("content-type", contentType);

  let body: BodyInit | undefined;
  if (request.method !== "GET" && request.method !== "HEAD") {
    body = await request.arrayBuffer();
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      signal: AbortSignal.timeout(120000),
    });

    const responseHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) responseHeaders.set("content-type", upstreamType);

    if (upstream.status === 204) {
      return new NextResponse(null, { status: 204 });
    }

    const buf = await upstream.arrayBuffer();
    return new NextResponse(buf, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (err) {
    console.error("Proxy error:", err);
    return NextResponse.json(
      { detail: "Backend service temporarily unavailable or timed out." },
      { status: 502 }
    );
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
