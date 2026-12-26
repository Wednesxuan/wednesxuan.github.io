import { corsPreflight, withApiCors } from './_cors.js';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ALLOWED_VIDEOS = {
    BV1AEWszDE8i: '33178061834'
};
const ALLOWED_QUALITIES = new Set(['64', '16']);
const playUrlCache = new Map();

function getCacheKey(bvid, cid, qn) {
    return `${bvid}:${cid}:${qn}`;
}

async function resolvePlayUrl(bvid, cid, qn) {
    const key = getCacheKey(bvid, cid, qn);
    const cached = playUrlCache.get(key);
    if (cached && cached.expiresAt > Date.now() + 60000) return cached.url;

    const api = new URL('https://api.bilibili.com/x/player/playurl');
    api.searchParams.set('bvid', bvid);
    api.searchParams.set('cid', cid);
    api.searchParams.set('qn', qn);
    api.searchParams.set('fnval', '0');
    api.searchParams.set('platform', 'html5');
    api.searchParams.set('high_quality', '1');
    api.searchParams.set('try_look', '1');

    const response = await fetch(api, {
        headers: {
            'User-Agent': USER_AGENT
        }
    });

    if (!response.ok) throw new Error(`Bilibili API HTTP ${response.status}`);

    const payload = await response.json();
    if (payload.code !== 0) throw new Error(`Bilibili API ${payload.code}: ${payload.message || 'unknown error'}`);

    const entry = payload.data?.durl?.[0];
    if (!entry?.url) throw new Error('Bilibili API 没有返回 MP4 地址');

    const deadline = Number(new URL(entry.url).searchParams.get('deadline'));
    const expiresAt = Number.isFinite(deadline) && deadline > 0
        ? deadline * 1000
        : Date.now() + 10 * 60 * 1000;

    playUrlCache.set(key, { url: entry.url, expiresAt });
    return entry.url;
}

async function requestPlayurl(bvid, cid, qn) {
    const api = new URL('https://api.bilibili.com/x/player/playurl');
    api.searchParams.set('bvid', bvid);
    api.searchParams.set('cid', cid);
    api.searchParams.set('qn', qn);
    api.searchParams.set('fnval', '0');
    api.searchParams.set('platform', 'html5');
    api.searchParams.set('high_quality', '1');
    api.searchParams.set('try_look', '1');

    const response = await fetch(api, {
        headers: { 'User-Agent': USER_AGENT }
    });
    if (!response.ok) throw new Error(`Bilibili API HTTP ${response.status}`);
    const payload = await response.json();
    if (payload.code !== 0) throw new Error(`Bilibili API ${payload.code}: ${payload.message || 'unknown error'}`);
    return payload.data || {};
}

async function requestQualityList(bvid, cid) {
    const data = await requestPlayurl(bvid, cid, '64');
    const formats = Array.isArray(data.support_formats) ? data.support_formats : [];
    const fallbackQualities = Array.isArray(data.accept_quality) ? data.accept_quality : [];
    const fallbackLabels = Array.isArray(data.accept_description) ? data.accept_description : [];

    let labels = formats
        .map(format => ({
            quality: String(format?.quality ?? ''),
            label: String(format?.display_desc || format?.new_description || '').trim()
        }))
        .filter(item => ALLOWED_QUALITIES.has(item.quality) && item.label);

    if (!labels.length) {
        labels = fallbackQualities
            .map((quality, index) => ({
                quality: String(quality),
                label: String(fallbackLabels[index] || `${quality}P`).replace(/^.*?(?:高清|超清|蓝光|流畅)\s*/, '').trim() || `${quality}P`
            }))
            .filter(item => ALLOWED_QUALITIES.has(item.quality));
    }

    return labels.map(item => ({
        label: item.label,
        url: `/api/bilibili-video?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=${item.quality}`,
        source: 'bilibili'
    }));
}

async function fetchUpstream(url, request) {
    const headers = new Headers({
        'User-Agent': USER_AGENT
    });

    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);

    return fetch(url, {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'follow'
    });
}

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
    const bvid = requestUrl.searchParams.get('bvid') || '';
    const cid = requestUrl.searchParams.get('cid') || '';
    const qn = requestUrl.searchParams.get('qn') || '64';
    const wantsList = requestUrl.searchParams.get('list') === '1';
    if (ALLOWED_VIDEOS[bvid] !== cid) {
        return new Response('Video not allowed', { status: 404 });
    }
    if (wantsList) {
        try {
            const qualities = await requestQualityList(bvid, cid);
            return new Response(JSON.stringify({ qualities }), {
                status: 200,
                headers: {
                    'Content-Type': 'application/json; charset=utf-8',
                    'Cache-Control': 'no-store'
                }
            });
        } catch (error) {
            return new Response(`Bilibili 清晰度列表解析失败：${error.message}`, { status: 502 });
        }
    }
    if (!ALLOWED_QUALITIES.has(qn)) {
        return new Response('Video not allowed', { status: 404 });
    }

    let upstreamUrl;
    try {
        upstreamUrl = await resolvePlayUrl(bvid, cid, qn);
    } catch (error) {
        return new Response(`Bilibili 地址解析失败：${error.message}`, { status: 502 });
    }

    let upstream = await fetchUpstream(upstreamUrl, request);

    if (upstream.status === 403) {
        playUrlCache.delete(getCacheKey(bvid, cid, qn));
        try {
            upstreamUrl = await resolvePlayUrl(bvid, cid, qn);
            upstream = await fetchUpstream(upstreamUrl, request);
        } catch (error) {
            return new Response(`Bilibili 地址解析失败：${error.message}`, { status: 502 });
        }
    }

    const headers = new Headers();
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
    }
    if (upstream.ok && upstream.url) headers.set('X-Video-Url', encodeURIComponent(upstream.url));
    headers.set('Cache-Control', 'no-store');

    return new Response(upstream.body, {
        status: upstream.status,
        headers
    });
}
