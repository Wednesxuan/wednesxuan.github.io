const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';
const SEC_SDK_SALT = 'A96D855A08C0A9707F8BEF0D9A527E4E';
const AID = '6383';
const DETAIL_CACHE_TTL = 5 * 60 * 1000;
const ORIGINAL_LINES = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12];

const detailCache = new Map();
const detailPending = new Map();

function md5Hex(input) {
    const data = new TextEncoder().encode(input);
    const bitLength = data.length * 8;
    const paddedLength = (((data.length + 8) >> 6) + 1) << 6;
    const buffer = new Uint8Array(paddedLength);
    buffer.set(data);
    buffer[data.length] = 0x80;

    const view = new DataView(buffer.buffer);
    view.setUint32(paddedLength - 8, bitLength >>> 0, true);
    view.setUint32(paddedLength - 4, Math.floor(bitLength / 0x100000000), true);

    const shifts = [
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];
    const constants = new Uint32Array(64);
    for (let i = 0; i < 64; i += 1) {
        constants[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    }

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    for (let offset = 0; offset < paddedLength; offset += 64) {
        const words = new Uint32Array(16);
        for (let i = 0; i < 16; i += 1) {
            words[i] = view.getUint32(offset + i * 4, true);
        }

        let a = a0;
        let b = b0;
        let c = c0;
        let d = d0;

        for (let i = 0; i < 64; i += 1) {
            let f;
            let g;
            if (i < 16) {
                f = (b & c) | (~b & d);
                g = i;
            } else if (i < 32) {
                f = (d & b) | (~d & c);
                g = (5 * i + 1) % 16;
            } else if (i < 48) {
                f = b ^ c ^ d;
                g = (3 * i + 5) % 16;
            } else {
                f = c ^ (b | ~d);
                g = (7 * i) % 16;
            }

            f = (f + a + constants[i] + words[g]) >>> 0;
            a = d;
            d = c;
            c = b;
            b = (b + ((f << shifts[i]) | (f >>> (32 - shifts[i])))) >>> 0;
        }

        a0 = (a0 + a) >>> 0;
        b0 = (b0 + b) >>> 0;
        c0 = (c0 + c) >>> 0;
        d0 = (d0 + d) >>> 0;
    }

    let result = '';
    for (const word of [a0, b0, c0, d0]) {
        for (let i = 0; i < 4; i += 1) {
            result += ((word >>> (i * 8)) & 0xff).toString(16).padStart(2, '0');
        }
    }
    return result;
}

function getSetCookies(response) {
    if (typeof response.headers.getSetCookie === 'function') {
        const cookies = response.headers.getSetCookie();
        if (cookies && cookies.length) return cookies;
    }

    const raw = response.headers.get('set-cookie') || '';
    return raw ? raw.split(/,(?=\s*[A-Za-z0-9_-]+=)/) : [];
}

function getCookie(response, name) {
    for (const cookie of getSetCookies(response)) {
        const pair = cookie.split(';')[0];
        const index = pair.indexOf('=');
        if (index > 0 && pair.slice(0, index).trim() === name) {
            return pair.slice(index + 1).trim();
        }
    }
    return '';
}

async function registerTtwid() {
    const response = await fetch('https://www.douyin.com/ttwid/register', {
        method: 'POST',
        headers: {
            'User-Agent': USER_AGENT,
            'content-type': 'application/json'
        },
        body: JSON.stringify({ aid: 6383, service: 'www.douyin.com' })
    });
    if (!response.ok) throw new Error(`ttwid register HTTP ${response.status}`);
    const ttwid = getCookie(response, 'ttwid');
    try { await response.body?.cancel(); } catch { /* 取消读取失败不影响结果 */ }
    if (!ttwid) throw new Error('ttwid register 没有返回 Cookie');
    return ttwid;
}

async function requestDetail(awemeId) {
    const ttwid = await registerTtwid();
    const home = await fetch('https://www.douyin.com/', {
        headers: {
            'User-Agent': USER_AGENT,
            Cookie: `ttwid=${ttwid}`
        }
    });
    if (!home.ok) throw new Error(`抖音首页 HTTP ${home.status}`);

    const nonce = getCookie(home, '__ac_nonce');
    const jarUifid = getCookie(home, 'UIFID_TEMP') || getCookie(home, 'uifid');
    let uifid = jarUifid || home.headers.get('x-tt-trace-host') || '';
    try { await home.body?.cancel(); } catch { /* 取消读取失败不影响结果 */ }

    // 优先尝试 related 接口响应头里的 UIFID_TEMP，失败时沿用首页的追踪标识。
    try {
        const related = new URL('https://www.douyin.com/aweme/v1/web/aweme/related/');
        related.searchParams.set('device_platform', 'webapp');
        related.searchParams.set('aid', AID);
        related.searchParams.set('channel', 'channel_pc_web');
        related.searchParams.set('aweme_id', awemeId);
        related.searchParams.set('count', '10');
        related.searchParams.set('pc_client_type', '1');
        related.searchParams.set('version_code', '190500');
        related.searchParams.set('version_name', '19.5.0');
        related.searchParams.set('platform', 'PC');
        const relatedResponse = await fetch(related, {
            headers: {
                'User-Agent': USER_AGENT,
                Cookie: `ttwid=${ttwid}`
            }
        });
        const relatedUifid = relatedResponse.headers.get('uifid_temp') || relatedResponse.headers.get('uifid-temp');
        if (relatedUifid) uifid = relatedUifid;
        try { await relatedResponse.body?.cancel(); } catch { /* 取消读取失败不影响结果 */ }
    } catch {
        /* related 失败不阻断 detail 请求 */
    }

    if (!uifid) throw new Error('没有拿到 UIFID');

    const timestamp = String(Math.floor(Date.now() / 1000));
    const query = new URLSearchParams([
        ['device_platform', 'webapp'],
        ['aid', AID],
        ['channel', 'channel_pc_web'],
        ['aweme_id', awemeId],
        ['pc_client_type', '1'],
        ['version_code', '190500'],
        ['version_name', '19.5.0'],
        ['cookie_enabled', 'true'],
        ['platform', 'PC'],
        ['uifid', uifid],
        ['timestamp', timestamp]
    ]).toString();
    const signature = md5Hex(`${uifid}_${timestamp}_${SEC_SDK_SALT}_${query}`);

    const detailUrl = `https://www.douyin.com/aweme/v1/web/aweme/detail/?${query}&x-secsdk-web-signature=${signature}`;
    const detailResponse = await fetch(detailUrl, {
        headers: {
            'User-Agent': USER_AGENT,
            Referer: `https://www.douyin.com/video/${awemeId}`,
            Cookie: `passport_csrf_token=${crypto.randomUUID().replace(/-/g, '')}; ttwid=${ttwid}${nonce ? `; __ac_nonce=${nonce}` : ''}`,
            Accept: 'application/json',
            uifid,
            'x-secsdk-web-signature': signature,
            'x-secsdk-web-expire': timestamp
        }
    });

    const text = await detailResponse.text();
    if (!detailResponse.ok) throw new Error(`抖音 detail HTTP ${detailResponse.status}: ${text.slice(0, 120)}`);

    let payload;
    try {
        payload = JSON.parse(text);
    } catch {
        throw new Error('抖音 detail 返回的不是 JSON');
    }

    if (!payload?.aweme_detail) {
        throw new Error(`抖音 detail 没有返回视频数据（${text.length} 字节）`);
    }
    return payload.aweme_detail;
}

export async function getDouyinDetail(awemeId, options = {}) {
    const cached = detailCache.get(awemeId);
    if (!options.forceRefresh && cached && cached.expiresAt > Date.now()) return cached.value;
    if (!options.forceRefresh && detailPending.has(awemeId)) return detailPending.get(awemeId);

    const pending = (async () => {
        let lastError;
        for (let attempt = 0; attempt < 2; attempt += 1) {
            try {
                const detail = await requestDetail(awemeId);
                detailCache.set(awemeId, { value: detail, expiresAt: Date.now() + DETAIL_CACHE_TTL });
                return detail;
            } catch (error) {
                lastError = error;
            }
        }
        detailCache.delete(awemeId);
        throw lastError;
    })().finally(() => detailPending.delete(awemeId));

    detailPending.set(awemeId, pending);
    return pending;
}

export function findDouyinGear(detail, gearName) {
    return (detail?.video?.bit_rate || []).find(item => item?.gear_name === gearName) || null;
}

export async function resolveDouyinOriginal(detail) {
    const videoId = detail?.video?.play_addr?.uri || '';
    if (!videoId) return { available: false, url: '', line: null };

    for (const line of ORIGINAL_LINES) {
        const target = new URL('https://www.douyin.com/aweme/v1/play/');
        target.searchParams.set('video_id', videoId);
        target.searchParams.set('ratio', 'default');
        target.searchParams.set('line', String(line));
        target.searchParams.set('aid', AID);

        let response;
        try {
            response = await fetch(target, {
                method: 'GET',
                headers: { 'User-Agent': USER_AGENT },
                redirect: 'manual'
            });
        } catch {
            continue;
        }

        const location = response.headers.get('location') || '';
        try { await response.body?.cancel(); } catch { /* 取消读取失败不影响结果 */ }
        if (!location) continue;

        let parsed;
        try {
            parsed = new URL(location);
        } catch {
            continue;
        }

        if (parsed.hostname.startsWith('v26-web')) continue;

        const isOriginal = parsed.pathname.includes('tos-cn-v-');
        if (isOriginal) return { available: true, url: parsed.href, line };
        if (parsed.pathname.includes('tos-cn-ve-')) return { available: false, url: '', line };
    }

    return { available: false, url: '', line: null };
}

export async function getDouyinQualityList(awemeId) {
    const detail = await getDouyinDetail(awemeId);
    const heights = new Map();

    for (const item of detail?.video?.bit_rate || []) {
        const playAddr = item?.play_addr;
        if (!playAddr || !Array.isArray(playAddr.url_list) || !playAddr.url_list.length) continue;
        const height = Number(playAddr.height);
        const width = Number(playAddr.width);
        const rate = Number(item.bit_rate);
        const gear = typeof item.gear_name === 'string' ? item.gear_name : '';
        const codec = item.is_h265 ? 'HEVC' : 'AVC';
        const fps = Number(item.FPS);
        if (!height || !gear) continue;
        const gearLevel = Number((gear.match(/_(\d{3,4})_/) || [])[1]) || height;

        const previous = heights.get(height);
        if (!previous || rate > previous.rate) {
            heights.set(height, { height, width, rate, gear, quality: gearLevel, codec, fps: Number.isFinite(fps) ? fps : undefined });
        }
    }

    const qualities = [...heights.values()]
        .sort((a, b) => b.height - a.height)
        .map(item => ({
            label: item.quality >= 2160 ? '4K' : `${item.quality}P`,
            url: `/api/douyin-video?aweme_id=${encodeURIComponent(awemeId)}&gear=${encodeURIComponent(item.gear)}`,
            source: 'douyin',
            codec: item.codec,
            fps: item.fps
        }));

    let original = { available: false };
    try {
        original = await resolveDouyinOriginal(detail);
    } catch {
        /* 原画判断失败时不提供原画选项 */
    }

    if (original.available) {
        qualities.unshift({
            label: '原画',
            url: `/api/douyin-video?aweme_id=${encodeURIComponent(awemeId)}&gear=original`,
            source: 'douyin'
        });
    }

    return qualities;
}

export { md5Hex, USER_AGENT };
