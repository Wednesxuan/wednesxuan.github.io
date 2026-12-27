import { corsPreflight, withApiCors } from './_cors.js';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const ALLOWED_VIDEOS = {
    BV1AEWszDE8i: { cid: '33178061834', page: 1 },
    BV1nrx4z8EZB: { cid: '37840683891', page: 24 }
};
const CACHE_TTL = 5 * 60 * 1000;
const bugPkCache = new Map();
const playUrlCache = new Map();

function getCacheKey(bvid, qn) {
    return `${bvid}:${qn}`;
}

function getVideoLink(bvid, page) {
    return `https://www.bilibili.com/video/${bvid}/?p=${page}`;
}

function normalizeLegacy(payload, page) {
    const data = payload?.data || {};
    const videos = Array.isArray(data.videos) ? data.videos : [];
    let url = '';

    if (videos.length) {
        const selected = videos.find(item => Number(item?.index) === page);
        url = selected?.url || '';
    } else {
        url = data.url || '';
    }

    if (typeof url !== 'string' || !url) throw new Error('BugPk 旧接口没有返回当前分 P 的视频地址');
    return [{ qn: '64', label: '720P', url }];
}

async function loadBugPkData(bvid) {
    const meta = ALLOWED_VIDEOS[bvid];
    if (!meta) throw new Error('视频不在允许列表');

    const cached = bugPkCache.get(bvid);
    if (cached && cached.expiresAt > Date.now() + 30000) return cached.list;

    const link = getVideoLink(bvid, meta.page);
    const response = await fetch(`https://api.bugpk.com/api/bilibili?url=${encodeURIComponent(link)}`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(25000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (Number(payload?.code) !== 200) throw new Error(String(payload?.message || payload?.msg || `code ${payload?.code}`));

    const list = normalizeLegacy(payload, meta.page);
    bugPkCache.set(bvid, { list, expiresAt: Date.now() + CACHE_TTL });
    return list;
}

async function resolvePlayUrl(bvid, qn) {
    const key = getCacheKey(bvid, qn);
    const cached = playUrlCache.get(key);
    if (cached && cached.expiresAt > Date.now() + 30000) return cached.url;

    const list = await loadBugPkData(bvid);
    const entry = list.find(item => item.qn === qn);
    if (!entry) throw new Error('当前视频没有这个清晰度');

    let expiresAt = Date.now() + CACHE_TTL;
    try {
        const deadline = Number(new URL(entry.url).searchParams.get('deadline'));
        if (Number.isFinite(deadline) && deadline > 0) expiresAt = Math.min(expiresAt, deadline * 1000);
    } catch { /* 忽略无法解析的 deadline */ }

    playUrlCache.set(key, { url: entry.url, expiresAt });
    return entry.url;
}

async function requestQualityList(bvid, cid) {
    const list = await loadBugPkData(bvid);
    return list.map(item => ({
        label: item.label,
        url: `/api/bilibili-video?bvid=${encodeURIComponent(bvid)}&cid=${encodeURIComponent(cid)}&qn=${item.qn}`,
        source: 'bilibili'
    }));
}

async function fetchUpstream(url, request) {
    const headers = new Headers({
        'User-Agent': USER_AGENT,
        'Referer': 'https://www.bilibili.com/'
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
    const video = ALLOWED_VIDEOS[bvid];
    if (!video || video.cid !== cid) {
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
    if (qn !== '64') {
        return new Response('当前解析接口只提供 720P', { status: 404 });
    }

    let upstreamUrl;
    try {
        upstreamUrl = await resolvePlayUrl(bvid, qn);
    } catch (error) {
        return new Response(`Bilibili 地址解析失败：${error.message}`, { status: 502 });
    }

    let upstream;
    try {
        upstream = await fetchUpstream(upstreamUrl, request);
    } catch (error) {
        return new Response(`Bilibili 视频读取失败：${error.message}`, { status: 502 });
    }

    if (upstream.status === 403) {
        playUrlCache.delete(getCacheKey(bvid, qn));
        bugPkCache.delete(bvid);
        try {
            upstreamUrl = await resolvePlayUrl(bvid, qn);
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
    if (upstream.ok) headers.set('Accept-Ranges', 'bytes');
    if (upstream.ok && upstream.url) headers.set('X-Video-Url', encodeURIComponent(upstream.url));
    headers.set('Cache-Control', 'no-store');

    return new Response(upstream.body, {
        status: upstream.status,
        headers
    });
}
