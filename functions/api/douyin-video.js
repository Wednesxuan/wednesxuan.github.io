import { USER_AGENT, getDouyinDetail, findDouyinGear, resolveDouyinOriginal } from './_douyin.js';
import { corsPreflight, withApiCors } from './_cors.js';

const ALLOWED_RATIOS = new Set(['default', '720p', '1080p']);
const FALLBACK_LINES = [2, 1, 3, 4, 6, 7, 8, 9, 10, 11, 12];
const ALLOWED_AWEME = /^\d{12,30}$/;
const ALLOWED_GEAR = /^[A-Za-z0-9_-]{1,100}$/;

function isUsableStatus(status) {
    return status === 200 || status === 206;
}

async function fetchWithVideoHeaders(url, request, referer) {
    const headers = new Headers({
        'User-Agent': USER_AGENT
    });
    if (referer) headers.set('Referer', referer);

    const range = request.headers.get('Range');
    if (range) headers.set('Range', range);

    return fetch(url, {
        method: request.method === 'HEAD' ? 'HEAD' : 'GET',
        headers,
        redirect: 'follow'
    });
}

async function fetchPlayUrl(videoId, ratio, line, request) {
    const target = new URL('https://www.douyin.com/aweme/v1/play/');
    target.searchParams.set('video_id', videoId);
    target.searchParams.set('ratio', ratio);
    target.searchParams.set('line', String(line));
    target.searchParams.set('aid', '6383');

    return fetchWithVideoHeaders(target, request);
}

function upstreamFailed(response) {
    try { response.body?.cancel(); } catch { /* 忽略取消读取失败 */ }
}

function makeProxyResponse(upstream) {
    const headers = new Headers();
    for (const name of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag', 'last-modified']) {
        const value = upstream.headers.get(name);
        if (value) headers.set(name, value);
    }
    if (upstream.ok) headers.set('Accept-Ranges', 'bytes');
    if (upstream.ok && upstream.url) headers.set('X-Video-Url', encodeURIComponent(upstream.url));
    headers.set('Cache-Control', 'no-store');

    return new Response(upstream.body, {
        status: upstream.status,
        headers
    });
}

async function getGearTarget(detail, gear) {
    if (gear === 'original') {
        const original = await resolveDouyinOriginal(detail);
        if (!original.available) return null;
        return { url: original.url, referer: '' };
    }

    const item = findDouyinGear(detail, gear);
    const url = item?.play_addr?.url_list?.[0] || '';
    if (!url) return null;
    return { url, referer: 'https://www.douyin.com/' };
}

async function handleGearRequest(awemeId, gear, request) {
    try {
        let detail = await getDouyinDetail(awemeId);
        let target = await getGearTarget(detail, gear);
        if (!target) return new Response('该清晰度暂不可用', { status: 404 });

        let upstream = await fetchWithVideoHeaders(target.url, request, target.referer);

        if (upstream.status === 403) {
            upstreamFailed(upstream);
            detail = await getDouyinDetail(awemeId, { forceRefresh: true });
            target = await getGearTarget(detail, gear);
            if (!target) return new Response('该清晰度暂不可用', { status: 404 });
            upstream = await fetchWithVideoHeaders(target.url, request, target.referer);
        }

        return makeProxyResponse(upstream);
    } catch (error) {
        return new Response(`抖音清晰度解析失败：${error.message}`, { status: 502 });
    }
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
    const awemeId = requestUrl.searchParams.get('aweme_id') || '';
    const gear = requestUrl.searchParams.get('gear') || '';

    // 新的自动清晰度列表：通过作品 ID + gear 取文件，普通档位使用 detail 直链。
    if (awemeId || gear) {
        if (!ALLOWED_AWEME.test(awemeId) || !ALLOWED_GEAR.test(gear)) {
            return new Response('Invalid video parameters', { status: 400 });
        }
        return handleGearRequest(awemeId, gear, request);
    }

    const videoId = requestUrl.searchParams.get('vid') || '';
    const ratio = requestUrl.searchParams.get('ratio') || 'default';
    const requestedLine = Number(requestUrl.searchParams.get('line') || '2');

    if (!/^[A-Za-z0-9_-]{10,80}$/.test(videoId) || !ALLOWED_RATIOS.has(ratio) || !Number.isInteger(requestedLine) || requestedLine < 1 || requestedLine > 20) {
        return new Response('Invalid video parameters', { status: 400 });
    }

    const lines = [requestedLine, ...FALLBACK_LINES.filter(line => line !== requestedLine)];
    let upstream = null;

    for (const line of lines) {
        const candidate = await fetchPlayUrl(videoId, ratio, line, request);
        if (isUsableStatus(candidate.status)) {
            upstream = candidate;
            break;
        }
        upstreamFailed(candidate);
    }

    if (!upstream) {
        return new Response('抖音视频线路暂不可用', { status: 502 });
    }

    return makeProxyResponse(upstream);
}
