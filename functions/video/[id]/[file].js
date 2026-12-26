const RANGE_PATTERN = /^bytes=(\d*)-(\d*)$/;
const assetCache = new Map();

function parseRange(value, size) {
    const match = RANGE_PATTERN.exec(String(value || '').trim());
    if (!match) return null;

    const startText = match[1];
    const endText = match[2];
    let start;
    let end;

    if (!startText && !endText) return { invalid: true };

    if (!startText) {
        const suffix = Number(endText);
        if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true };
        start = Math.max(0, size - suffix);
        end = size - 1;
    } else {
        start = Number(startText);
        end = endText === '' ? size - 1 : Math.min(Number(endText), size - 1);
    }

    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= size) {
        return { invalid: true };
    }

    return { start, end };
}

async function loadAsset(context) {
    const key = new URL(context.request.url).pathname;
    let pending = assetCache.get(key);

    if (!pending) {
        pending = context.next().then(async response => {
            if (response.status === 206) return { passthrough: response };
            if (!response.ok) return { response };

            const bytes = new Uint8Array(await response.arrayBuffer());
            return { bytes, headers: new Headers(response.headers) };
        });
        assetCache.set(key, pending);
    }

    try {
        return await pending;
    } catch (error) {
        assetCache.delete(key);
        throw error;
    }
}

export async function onRequest(context) {
    const { request } = context;
    const url = new URL(request.url);

    if (!url.pathname.toLowerCase().endsWith('.mp4')) {
        return context.next();
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response('Method Not Allowed', {
            status: 405,
            headers: { Allow: 'GET, HEAD' }
        });
    }

    const asset = await loadAsset(context);
    if (asset.passthrough) return asset.passthrough;
    if (asset.response) return asset.response;

    const headers = new Headers(asset.headers);
    const size = asset.bytes.length;
    headers.set('Accept-Ranges', 'bytes');

    const range = parseRange(request.headers.get('Range'), size);

    if (range && range.invalid) {
        headers.set('Content-Range', `bytes */${size}`);
        headers.delete('Content-Length');
        return new Response(null, { status: 416, headers });
    }

    if (!range) {
        headers.set('Content-Length', String(size));
        return new Response(request.method === 'HEAD' ? null : asset.bytes, {
            status: 200,
            headers
        });
    }

    const chunk = asset.bytes.subarray(range.start, range.end + 1);
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    headers.set('Content-Length', String(chunk.length));

    return new Response(request.method === 'HEAD' ? null : chunk, {
        status: 206,
        headers
    });
}
