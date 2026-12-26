const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, If-Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified, X-Video-Url',
    'Access-Control-Max-Age': '600'
};

export function corsPreflight(request) {
    if (request.method !== 'OPTIONS') return null;
    return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export function withApiCors(response) {
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(CORS_HEADERS)) headers.set(name, value);
    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers
    });
}
