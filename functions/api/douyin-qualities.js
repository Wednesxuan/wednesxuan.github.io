import { getDouyinQualityList } from './_douyin.js';
import { corsPreflight, withApiCors } from './_cors.js';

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
    if (!/^\d{12,30}$/.test(awemeId)) {
        return new Response('Invalid aweme id', { status: 400 });
    }

    try {
        const qualities = await getDouyinQualityList(awemeId);
        return new Response(JSON.stringify({ qualities }), {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store'
            }
        });
    } catch (error) {
        return new Response(`抖音清晰度列表解析失败：${error.message}`, { status: 502 });
    }
}
