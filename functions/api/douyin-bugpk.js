import { corsPreflight, withApiCors } from './_cors.js';

const ALLOWED_VIDEOS = new Map([
    ['7562454328633363738', { requireBackups: true }],
    ['7725470464918686991', { label: '1080P60', codec: 'HEVC', fps: 60 }]
]);
const CACHE_TTL = 5 * 60 * 1000;
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PROBE_GEARS = new Map([
    ['1080p', 'adapt_lowest_1080_1'],
    ['720p', 'normal_720_0'],
    ['540p', 'low_540_0']
]);
const cache = new Map();

function normalizeCodec(value) {
    const codec = String(value || '').toLowerCase();
    if (codec.includes('265') || codec.includes('hevc') || codec.includes('hvc1')) return 'HEVC';
    if (codec.includes('264') || codec.includes('avc')) return 'AVC';
    return '';
}

function getBackupLabel(item) {
    const quality = typeof item.quality === 'string' ? item.quality.trim() : '';
    if (quality) return quality.toUpperCase();
    const height = Number(item.height);
    if (Number.isFinite(height) && height > 0) return `${height}P`;
    return String(item.label || '').trim();
}

function buildQualities(data, video, awemeId) {
    const backups = Array.isArray(data.video_backup)
        ? data.video_backup.filter(item => item && typeof item.url === 'string' && item.url)
        : [];

    if (backups.length) {
        const list = backups
            .slice()
            .sort((a, b) => (Number(b.height) || 0) - (Number(a.height) || 0))
            .map(item => {
                const quality = {
                    label: getBackupLabel(item),
                    url: item.url,
                    source: 'douyin'
                };
                const codec = normalizeCodec(item.codec);
                if (codec) quality.codec = codec;
                const fps = Number(item.fps);
                if (Number.isFinite(fps) && fps > 0) quality.fps = fps;
                const gear = PROBE_GEARS.get(String(item.quality || '').toLowerCase());
                if (gear) {
                    quality.probeSrc = `/api/douyin-video?aweme_id=${encodeURIComponent(awemeId)}&gear=${encodeURIComponent(gear)}`;
                }
                return quality;
            });
        if (list.length) return list;
    }

    if (video.requireBackups) throw new Error('没有返回转码清晰度');
    if (typeof data.url !== 'string' || !data.url) throw new Error('没有返回视频直链');

    const quality = { label: video.label || '原画', url: data.url, source: 'douyin' };
    if (video.codec) quality.codec = video.codec;
    if (video.fps) quality.fps = video.fps;
    return [quality];
}

export async function onRequest(context) {
    const preflight = corsPreflight(context.request);
    if (preflight) return preflight;
    return withApiCors(await handleRequest(context));
}

async function handleRequest(context) {
    const { request } = context;
    if (request.method !== 'GET') {
        return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET' } });
    }

    const awemeId = new URL(request.url).searchParams.get('aweme_id') || '';
    const video = ALLOWED_VIDEOS.get(awemeId);
    if (!video) return new Response('Video not allowed', { status: 404 });

    const cached = cache.get(awemeId);
    if (cached && cached.expiresAt > Date.now() + 30000) {
        return new Response(JSON.stringify({ qualities: cached.qualities }), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store'
            }
        });
    }

    const apiKey = typeof context.env?.BUGPK_API_KEY === 'string'
        ? context.env.BUGPK_API_KEY.trim()
        : '';
    if (!apiKey) {
        return new Response('BUGPK_API_KEY 未配置', { status: 503 });
    }

    try {
        const link = `https://www.douyin.com/video/${awemeId}`;
        const response = await fetch(`https://api-new.ifphp.com/api/svparse?url=${encodeURIComponent(link)}`, {
            headers: {
                'X-API-Key': apiKey,
                'User-Agent': USER_AGENT,
                Accept: 'application/json'
            },
            signal: AbortSignal.timeout(25000)
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const payload = await response.json();
        if (Number(payload?.code) !== 200) {
            throw new Error(String(payload?.msg || payload?.message || `code ${payload?.code}`));
        }

        const qualities = buildQualities(payload.data || {}, video, awemeId);
        cache.set(awemeId, { qualities, expiresAt: Date.now() + CACHE_TTL });

        return new Response(JSON.stringify({ qualities }), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store'
            }
        });
    } catch (error) {
        return new Response(`抖音新版接口解析失败：${error.message}`, { status: 502 });
    }
}
