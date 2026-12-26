import { corsPreflight, withApiCors } from './_cors.js';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const OWNER = 'Wednesxuan';
const REPO = 'wednesxuan.github.io';
const ALLOWED_TAG = /^[A-Za-z0-9._-]{1,60}$/;
const ALLOWED_ASSET = /^[A-Za-z0-9._-]{1,100}$/;

export async function onRequest(context) {
    const preflight = corsPreflight(context.request);
    if (preflight) return preflight;
    return withApiCors(await handleRequest(context));
}

async function handleRequest(context) {
    const { request } = context;
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }

    const requestUrl = new URL(request.url);
    const tag = requestUrl.searchParams.get('tag') || '';
    const asset = requestUrl.searchParams.get('asset') || '';
    if (!ALLOWED_TAG.test(tag) || !ALLOWED_ASSET.test(asset)) {
        return new Response('Invalid release parameters', { status: 400 });
    }

    const releaseUrl = `https://github.com/${OWNER}/${REPO}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(asset)}`;
    const headers = new Headers({
        'User-Agent': USER_AGENT,
        Accept: '*/*'
    });
    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);

    let upstream;
    try {
        upstream = await fetch(releaseUrl, {
            method: request.method === 'HEAD' ? 'HEAD' : 'GET',
            headers,
            redirect: 'follow'
        });
    } catch (error) {
        return new Response(`GitHub Releases 资源读取失败：${error.message}`, { status: 502 });
    }

    if (!upstream.ok) {
        try { await upstream.body?.cancel(); } catch { /* 忽略取消读取失败 */ }
        return new Response('GitHub Releases 资源暂不可用', { status: upstream.status || 502 });
    }

    const responseHeaders = new Headers();
    for (const name of ['content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const value = upstream.headers.get(name);
        if (value) responseHeaders.set(name, value);
    }
    responseHeaders.set('Content-Type', asset.toLowerCase().endsWith('.mp4') ? 'video/mp4' : (upstream.headers.get('content-type') || 'application/octet-stream'));
    responseHeaders.set('Cache-Control', 'no-store');
    if (upstream.url) responseHeaders.set('X-Video-Url', encodeURIComponent(upstream.url));

    return new Response(request.method === 'HEAD' ? null : upstream.body, {
        status: upstream.status,
        headers: responseHeaders
    });
}
