(() => {
    'use strict';

    const $ = id => document.getElementById(id);

    const els = {
        player: $('player'),
        video: $('video'),
        playerLoading: $('playerLoading'),
        playerLoadingText: $('playerLoadingText'),
        bigPlay: $('bigPlay'),
        seek: $('seek'),
        playToggle: $('playToggle'),
        currentTime: $('currentTime'),
        duration: $('duration'),
        muteToggle: $('muteToggle'),
        volume: $('volume'),
        speedToggle: $('speedToggle'),
        speedLabel: $('speedLabel'),
        speedMenu: $('speedMenu'),
        qualityToggle: $('qualityToggle'),
        qualityLabel: $('qualityLabel'),
        qualityMenu: $('qualityMenu'),
        partsAnchor: $('partsAnchor'),
        partsToggle: $('partsToggle'),
        partsMenu: $('partsMenu'),
        sourceOptions: $('sourceOptions'),
        settingsToggle: $('settingsToggle'),
        settingsMenu: $('settingsMenu'),
        autoplayToggle: $('autoplayToggle'),
        loopToggle: $('loopToggle'),
        fullscreenToggle: $('fullscreenToggle'),
        playerMessage: $('playerMessage'),
        playerMessageTitle: $('playerMessageTitle'),
        playerMessageDetail: $('playerMessageDetail'),
        playerMessageCode: $('playerMessageCode'),
        playerRetry: $('playerRetry'),
        sourceFallback: $('sourceFallback'),
        sourceFallbackText: $('sourceFallbackText'),
        sourceFallbackButton: $('sourceFallbackButton'),
        videoTitle: $('videoTitle'),
        metaChips: $('metaChips'),
        publishedChip: $('publishedChip'),
        publishedText: $('publishedText'),
        editedChip: $('editedChip'),
        editedText: $('editedText'),
        sourceChip: $('sourceChip'),
        sourceText: $('sourceText'),
        descriptionBlock: $('descriptionBlock'),
        videoDescription: $('videoDescription'),
        watchLayout: $('watchLayout'),
        partsPanel: $('partsPanel'),
        partsCount: $('partsCount'),
        partsList: $('partsList'),
        contextMenu: $('contextMenu'),
        contextShortcuts: $('contextShortcuts'),
        contextHistory: $('contextHistory'),
        contextVersion: $('contextVersion'),
        contextStats: $('contextStats'),
        shortcutsDialog: $('shortcutsDialog'),
        shortcutsClose: $('shortcutsClose'),
        statsPanel: $('statsPanel'),
        statsClose: $('statsClose'),
        statId: $('statId'),
        statSource: $('statSource'),
        statPath: $('statPath'),
        statResolution: $('statResolution'),
        statVideoBitrate: $('statVideoBitrate'),
        statAudioBitrate: $('statAudioBitrate'),
        statLoadSpeed: $('statLoadSpeed'),
        statBuffered: $('statBuffered'),
        statFrames: $('statFrames'),
        statState: $('statState')
    };

    const hashParams = new URLSearchParams(location.hash.slice(1));
    const hashVideoId = (hashParams.get('video') || '').trim();
    const queryVid = (new URLSearchParams(location.search).get('vid') || '').trim();
    const pathParts = location.pathname.split('/').filter(Boolean);
    const lastPathPart = decodeURIComponent(pathParts[pathParts.length - 1] || '');
    const pathMatch = lastPathPart.match(/^(\d+)(?:\.html)?$/);
    const pathVideoId = pathMatch ? pathMatch[1] : '';
    const videoId = (hashVideoId || pathVideoId).trim();
    const requestedVid = (queryVid || (hashParams.get('vid') || '').trim()).trim();

    const pageDir = new URL('./', location.href);
    if (pathVideoId && !hashVideoId) {
        const parts = location.pathname.replace(/\/+$/, '').split('/');
        parts.pop();
        pageDir.pathname = `${parts.join('/')}/`;
    }

    const infoUrl = videoId
        ? new URL(`${encodeURIComponent(videoId)}/info.json`, pageDir)
        : null;
    const API_ORIGIN = location.hostname.endsWith('.github.io') ? 'https://wednesxuan.pages.dev' : '';

    const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
    const CHECK_SVG = '<svg class="menu-check" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
    const AUTOPLAY_STORAGE_KEY = 'wednesxuan-video-autoplay';
    const LOOP_STORAGE_KEY = 'wednesxuan-video-loop';
    const SEEK_MAX = 10000;
    const MSE_CHUNK_SIZE = 4 * 1024 * 1024;
    const MSE_SEEK_CHUNK_SIZE = 1024 * 1024;
    const MSE_TAIL_PROBE_SIZE = 256 * 1024;
    const MSE_BUFFER_AHEAD = 25;
    const MSE_MODULE_SOURCES = {
        mp4box: [
            'https://registry.npmmirror.com/mp4box/0.6.5/files/dist/mp4box.all.js',
            'https://cdn.jsdelivr.net/npm/mp4box@0.6.5/dist/mp4box.all.js'
        ],
        muxer: [
            'https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.mjs',
            'https://unpkg.com/mp4-muxer@5.2.2/build/mp4-muxer.mjs'
        ]
    };
    const MSE_MUXER_TARBALL = 'https://registry.npmmirror.com/mp4-muxer/-/mp4-muxer-5.2.2.tgz';

    function readAutoplayPreference() {
        try {
            return localStorage.getItem(AUTOPLAY_STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    }

    function readLoopPreference() {
        try {
            return localStorage.getItem(LOOP_STORAGE_KEY) === '1';
        } catch {
            return false;
        }
    }

    const state = {
        info: null,
        qualities: [],
        sources: [],
        activeQuality: 0,
        activeSource: 0,
        rate: 1,
        ready: false,
        started: false,
        loading: false,
        autoplay: readAutoplayPreference(),
        loop: readLoopPreference(),
        seeking: false,
        pendingSeek: null,
        bufferedRatio: 0,
        hideTimer: 0,
        statsTimer: 0,
        fallbackTimer: 0,
        fallbackOption: null,
        usingMirror: false,
        progressRaf: 0,
        coverPoster: '',
        seekPosterActive: false,
        collectionInfo: null,
        parts: [],
        activeVid: ''
    };

    const bitrateCache = new Map();
    const resolvedVideoUrls = new Map();
    const mseState = {
        token: 0,
        active: false,
        mediaSource: null,
        objectUrl: '',
        abortController: null,
        file: null,
        downloading: false,
        downloadStartedAt: 0,
        downloadSamples: [],
        bootstrap: null
    };
    let mseModulesPromise = null;

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[character]);
    }

    function formatQualityLabel(label, fps) {
        const value = Number(fps);
        if (!Number.isFinite(value) || value <= 30) return label;
        if (/(?:帧|fps)/i.test(label)) return label;
        const suffix = String(Math.round(value));
        if (label.endsWith(suffix)) return label;
        return `${label}${suffix}`;
    }

    function formatTime(value) {
        if (!Number.isFinite(value) || value <= 0) return '0:00';

        const total = Math.floor(value);
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const seconds = String(total % 60).padStart(2, '0');

        return hours > 0
            ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
            : `${minutes}:${seconds}`;
    }

    function formatDate(value) {
        if (!value) return '';

        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return '';

        return new Intl.DateTimeFormat('sv-SE', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZone: 'Asia/Shanghai'
        }).format(date);
    }

    function resolveUrl(value) {
        if (typeof value !== 'string' || !value.trim()) return '';

        try {
            const url = new URL(value.trim(), infoUrl);
            if (API_ORIGIN && url.origin === location.origin && url.pathname.startsWith('/api/')) {
                return new URL(url.pathname + url.search, API_ORIGIN).href;
            }
            return url.href;
        } catch {
            return '';
        }
    }

    function getSourceDisplayName(source) {
        const name = typeof source === 'string' ? source.trim() : '';
        if (!name) return '';

        switch (name.toLowerCase()) {
            case 'bilibili':
                return 'bilibili';
            case 'douyin':
                return 'Douyin';
            case 'github':
                return 'GitHub';
            default:
                return name;
        }
    }

    function getSourceLabel(source) {
        if (source === 0 || source === '0') return 'GitHub';
        if (typeof source === 'string' && source.trim()) return getSourceDisplayName(source);
        return '未知来源';
    }

    function getSourceBadge(source) {
        if (source === 0 || source === '0') return 'GitHub';
        if (typeof source === 'string' && source.trim()) return `${getSourceDisplayName(source)}[外链]`;
        return '未知来源';
    }

    function getSourceRole(source) {
        if (source === 0 || source === '0') return 'direct';
        const name = typeof source === 'string' ? source.trim().toLowerCase() : '';
        if (name.includes('douyin')) return 'douyin';
        if (name.includes('bilibili')) return 'bilibili';
        return name;
    }

    function findSourceIndexByRole(role) {
        return state.sources.findIndex(group => getSourceRole(group.source) === role);
    }

    function hideSourceFallbackPrompt() {
        els.sourceFallback.hidden = true;
        state.fallbackOption = null;
    }

    function clearSourceWatchdog() {
        window.clearTimeout(state.fallbackTimer);
        state.fallbackTimer = 0;
        hideSourceFallbackPrompt();
    }

    function getNextSourceFallback(timedOut = false) {
        const quality = state.qualities[state.activeQuality];
        if (!quality) return null;

        const role = getSourceRole(quality.source ?? state.info?.source);
        const currentName = state.usingMirror ? '镜像' : (role === 'direct' ? '直连' : getSourceLabel(quality.source));
        const failureMessage = timedOut ? `${currentName} 10 秒内没有正常播放` : `${currentName}加载失败`;

        if (role === 'direct' && !state.usingMirror && quality.mirrorSrc) {
            return {
                kind: 'mirror',
                message: failureMessage,
                buttonText: '切换到 gh-proxy 镜像'
            };
        }

        if (role === 'direct' || role === 'douyin') {
            let index = findSourceIndexByRole(role === 'direct' ? 'douyin' : 'bilibili');
            if (index < 0 && role === 'direct') index = findSourceIndexByRole('bilibili');
            if (index >= 0) {
                return {
                    kind: 'source',
                    sourceIndex: index,
                    message: failureMessage,
                    buttonText: `切换到 ${getSourceLabel(state.sources[index].source)}`
                };
            }
        }

        return null;
    }

    function showSourceFallbackPrompt(option) {
        state.fallbackOption = option;
        els.sourceFallbackText.textContent = option.message;
        els.sourceFallbackButton.textContent = option.buttonText || '';
        els.sourceFallbackButton.hidden = !option.buttonText;
        els.sourceFallback.hidden = false;
    }

    function handleSourceFailure(title, detail, code, keepLoading = false) {
        window.clearTimeout(state.fallbackTimer);
        state.fallbackTimer = 0;

        const option = getNextSourceFallback(keepLoading);
        if (option) {
            if (!keepLoading) hideLoading();
            showSourceFallbackPrompt(option);
            return;
        }

        if (keepLoading) {
            const quality = state.qualities[state.activeQuality];
            const sourceText = quality
                ? `当前来源：${getSourceBadge(quality.source)} ${quality.label}。`
                : '';
            showSourceFallbackPrompt({
                kind: 'timeout',
                message: `${sourceText}10 秒内没有正常播放，仍在继续加载…`
            });
            return;
        }

        showPlayerError(title, detail, code);
    }

    function armSourceWatchdog() {
        window.clearTimeout(state.fallbackTimer);
        hideSourceFallbackPrompt();
        state.fallbackTimer = window.setTimeout(() => {
            state.fallbackTimer = 0;
            if (!state.started) return;

            const quality = state.qualities[state.activeQuality];
            const sourceText = quality
                ? `当前来源：${getSourceBadge(quality.source)} ${quality.label}。`
                : '';
            handleSourceFailure('视频加载超时', `当前来源 10 秒内没有正常播放。${sourceText}`, '106', true);
        }, 10000);
    }

    function runSourceFallback() {
        const option = state.fallbackOption;
        if (!option) return;

        if (option.kind === 'mirror') {
            const quality = state.qualities[state.activeQuality];
            if (!quality?.mirrorSrc) return;
            clearSourceWatchdog();
            state.usingMirror = true;
            quality.src = quality.mirrorSrc;
            retryPlayback();
            return;
        }

        if (option.kind === 'source') {
            clearSourceWatchdog();
            state.usingMirror = false;
            switchSource(option.sourceIndex);
        }
    }

    function formatBitrate(value, codec) {
        const bitsPerSecond = Number(value);

        if (!Number.isFinite(bitsPerSecond) || bitsPerSecond <= 0) return '—';
        const rate = `${Math.round(bitsPerSecond / 1000)}kbps`;
        return codec ? `${rate}[${codec}]` : rate;
    }

    const VIDEO_CODEC_NAMES = {
        avc1: 'AVC',
        avc3: 'AVC',
        hvc1: 'HEVC',
        hev1: 'HEVC',
        vp09: 'VP9',
        av01: 'AV1',
        mp4v: 'MPEG-4'
    };

    const AUDIO_CODEC_NAMES = {
        mp4a: 'AAC',
        opus: 'Opus',
        'ac-3': 'AC-3',
        'ec-3': 'E-AC-3',
        flac: 'FLAC',
        alac: 'ALAC'
    };

    function readAscii(bytes, start, length) {
        let text = '';
        for (let i = 0; i < length; i += 1) text += String.fromCharCode(bytes[start + i]);
        return text;
    }

    function readChildBoxes(bytes, start, end) {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const boxes = [];
        let offset = start;

        while (offset + 8 <= end) {
            let size = view.getUint32(offset);
            const type = readAscii(bytes, offset + 4, 4);
            let headerSize = 8;

            if (size === 1) {
                if (offset + 16 > end) break;
                size = Number(view.getBigUint64(offset + 8));
                headerSize = 16;
            } else if (size === 0) {
                size = end - offset;
            }

            if (size < headerSize || offset + size > end) break;
            boxes.push({ type, dataStart: offset + headerSize, end: offset + size });
            offset += size;
        }

        return boxes;
    }

    function childBox(bytes, parent, type) {
        if (!parent) return null;
        return readChildBoxes(bytes, parent.dataStart, parent.end).find(box => box.type === type) || null;
    }

    function parseMp4Bitrates(bytes) {
        const moovChildren = readChildBoxes(bytes, 0, bytes.length);
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let videoBitrate = null;
        let audioBitrate = null;
        let audioTrackFound = false;
        let videoCodec = null;
        let audioCodec = null;
        let fps = null;

        for (const trak of moovChildren.filter(box => box.type === 'trak')) {
            const mdia = childBox(bytes, trak, 'mdia');
            const mdhd = childBox(bytes, mdia, 'mdhd');
            const hdlr = childBox(bytes, mdia, 'hdlr');
            const stbl = childBox(bytes, childBox(bytes, mdia, 'minf'), 'stbl');
            const stsz = childBox(bytes, stbl, 'stsz');
            const stsd = childBox(bytes, stbl, 'stsd');

            if (!mdhd || !hdlr || !stsz) continue;

            const handler = readAscii(bytes, hdlr.dataStart + 8, 4);
            if (handler !== 'vide' && handler !== 'soun') continue;

            const version = bytes[mdhd.dataStart];
            let cursor = mdhd.dataStart + 4 + (version === 1 ? 16 : 8);
            if (cursor + 4 > mdhd.end) continue;

            const timescale = view.getUint32(cursor);
            cursor += 4;

            let duration;
            if (version === 1) {
                if (cursor + 8 > mdhd.end) continue;
                duration = Number(view.getBigUint64(cursor));
            } else {
                if (cursor + 4 > mdhd.end) continue;
                duration = view.getUint32(cursor);
            }

            if (!timescale || !duration) continue;

            const sampleSize = view.getUint32(stsz.dataStart + 4);
            const sampleCount = view.getUint32(stsz.dataStart + 8);
            let totalBytes = 0;

            if (sampleSize > 0) {
                totalBytes = sampleSize * sampleCount;
            } else {
                const entriesEnd = stsz.end;
                let entry = stsz.dataStart + 12;

                if (entry + sampleCount * 4 > entriesEnd) continue;

                for (let i = 0; i < sampleCount; i += 1) {
                    totalBytes += view.getUint32(entry);
                    entry += 4;
                }
            }

            if (!totalBytes) continue;

            const bitrate = totalBytes * 8 / (duration / timescale);
            if (!Number.isFinite(bitrate)) continue;

            let codec = null;
            if (stsd && stsd.dataStart + 16 <= stsd.end) {
                const codecType = readAscii(bytes, stsd.dataStart + 12, 4);
                const codecNames = handler === 'vide' ? VIDEO_CODEC_NAMES : AUDIO_CODEC_NAMES;
                codec = codecNames[codecType] || codecType.trim().toUpperCase() || null;
            }

            if (handler === 'vide' && videoBitrate === null) {
                videoBitrate = bitrate;
                videoCodec = codec;
                fps = sampleCount / (duration / timescale);
            }

            if (handler === 'soun') {
                audioTrackFound = true;
                if (audioBitrate === null) {
                    audioBitrate = bitrate;
                    audioCodec = codec;
                }
            }
        }

        if (videoBitrate === null) throw new Error('未找到可用的 MP4 视频轨道');
        return {
            videoBitrate,
            audioBitrate: audioTrackFound ? audioBitrate : null,
            videoCodec,
            audioCodec: audioTrackFound ? audioCodec : null,
            fps
        };
    }

    async function fetchByteRange(url, start, end) {
        const response = await fetch(url, {
            headers: { Range: `bytes=${start}-${end}` },
            cache: 'no-store',
            referrerPolicy: 'no-referrer'
        });

        if (response.status !== 206) {
            throw new Error(`Range 请求返回 HTTP ${response.status}`);
        }

        const range = response.headers.get('Content-Range') || '';
        const match = /\/(\d+)\s*$/.exec(range);
        if (!match) throw new Error('服务器没有返回文件大小');

        const bytes = new Uint8Array(await response.arrayBuffer());
        if (!bytes.length) throw new Error('读取到的数据为空');

        return { bytes, total: Number(match[1]) };
    }

    function findMoovInFullFile(bytes) {
        const topBoxes = readChildBoxes(bytes, 0, bytes.length);
        const moov = topBoxes.find(box => box.type === 'moov');
        return moov ? bytes.subarray(moov.dataStart, moov.end) : null;
    }

    async function readMp4Moov(url) {
        const response = await fetch(url, {
            headers: { Range: 'bytes=0-15' },
            cache: 'no-store',
            referrerPolicy: 'no-referrer'
        });
        rememberResolvedVideoUrl(response, url);

        if (response.status === 200) {
            /*
             * 有些托管会忽略 Range（Cloudflare Pages 对 MP4 返回 200 整文件）。
             * 此时直接解析已经拿到的完整 MP4。
             */
            const declared = Number(response.headers.get('content-length') || 0);
            if (declared > 256 * 1024 * 1024) throw new Error('文件过大，无法读取完整元数据');
            const bytes = new Uint8Array(await response.arrayBuffer());
            const moov = findMoovInFullFile(bytes);
            if (!moov) throw new Error('未找到 moov 元数据');
            return moov;
        }

        if (response.status !== 206) {
            throw new Error(`Range 请求返回 HTTP ${response.status}`);
        }

        const range = response.headers.get('Content-Range') || '';
        const match = /\/(\d+)\s*$/.exec(range);
        if (!match) throw new Error('服务器没有返回文件大小');

        const firstBytes = new Uint8Array(await response.arrayBuffer());
        if (!firstBytes.length) throw new Error('读取到的数据为空');

        const total = Number(match[1]);
        let offset = 0;
        let header = firstBytes;

        for (let step = 0; step < 100 && offset + 8 <= total; step += 1) {
            if (header.length < 8) throw new Error('MP4 盒子头不完整');

            const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
            let size = view.getUint32(0);
            const type = readAscii(header, 4, 4);
            let headerSize = 8;

            if (size === 1) {
                if (header.length < 16) throw new Error('MP4 大盒子头不完整');
                size = Number(view.getBigUint64(8));
                headerSize = 16;
            } else if (size === 0) {
                size = total - offset;
            }

            if (size < headerSize || offset + size > total) throw new Error('MP4 盒子大小异常');

            if (type === 'moov') {
                if (size - headerSize > 64 * 1024 * 1024) throw new Error('moov 元数据过大');
                if (size === headerSize) return new Uint8Array();
                return (await fetchByteRange(url, offset + headerSize, offset + size - 1)).bytes;
            }

            offset += size;
            if (offset + 8 <= total) {
                header = (await fetchByteRange(url, offset, Math.min(offset + 15, total - 1))).bytes;
            }
        }

        throw new Error('未找到 moov 元数据');
    }

    async function detectMp4Bitrates(url) {
        const moov = await readMp4Moov(url);
        return parseMp4Bitrates(moov);
    }

    function rememberResolvedVideoUrl(response, requestUrl) {
        const header = response.headers.get('X-Video-Url');
        if (!header) return;

        let resolved;
        try {
            resolved = decodeURIComponent(header);
        } catch {
            return;
        }

        if (resolvedVideoUrls.get(requestUrl) === resolved) return;
        resolvedVideoUrls.set(requestUrl, resolved);
        const owner = state.qualities.find(item => item.probeSrc === requestUrl && item.src === item.directSrc);
        if (owner) resolvedVideoUrls.set(owner.src, resolved);
        updateStats();
    }

    function resolveQualities(info) {
        const list = [];

        if (Array.isArray(info.qualities)) {
            info.qualities.forEach((item, index) => {
                if (!item || typeof item !== 'object') return;
                const raw = item.video ?? item.url ?? item.value ?? item.src;
                const src = resolveUrl(raw);
                if (!src) return;
                const rawLabel = typeof item.label === 'string' && item.label.trim()
                    ? item.label.trim()
                    : `清晰度 ${index + 1}`;
                const label = formatQualityLabel(rawLabel, item.fps ?? item.FPS);
                list.push({
                    label,
                    src,
                    source: item.source,
                    fps: Number(item.fps ?? item.FPS) || undefined,
                    codec: item.codec,
                    videoBitrate: item.videoBitrate,
                    audioBitrate: item.audioBitrate,
                    loader: 'mse'
                });
            });
        }

        if (!list.length) {
            const raw = String(info.source) === '0'
                ? info.video
                : (info.url || info.video);
            const src = resolveUrl(raw);
            if (src) list.push({ label: '原画', src, source: info.source, loader: 'mse' });
        }

        return list;
    }

    function getSourceLink(info, name) {
        const links = info?.sourceLinks;
        if (!links || typeof links !== 'object' || Array.isArray(links)) return '';
        const key = Object.keys(links).find(entry => entry.toLowerCase() === name.toLowerCase());
        const raw = key ? links[key] : '';
        return typeof raw === 'string' ? resolveUrl(raw) : '';
    }

    function renderSourceNames(info) {
        let parts = [];
        if (typeof info.source === 'string') {
            parts = info.source.split('/').map(part => part.trim()).filter(Boolean);
        } else if (info.source !== undefined && info.source !== null && String(info.source).trim()) {
            parts = [getSourceLabel(info.source)];
        }
        const links = info?.sourceLinks && typeof info.sourceLinks === 'object' && !Array.isArray(info.sourceLinks)
            ? info.sourceLinks
            : {};
        const names = parts.length ? parts : Object.keys(links);

        els.sourceText.replaceChildren();
        names.forEach((name, index) => {
            if (index > 0) els.sourceText.append(document.createTextNode(' / '));

            const displayName = getSourceDisplayName(name) || name;
            const link = getSourceLink(info, name);
            if (!link) {
                els.sourceText.append(document.createTextNode(displayName));
                return;
            }

            const anchor = document.createElement('a');
            anchor.className = 'meta-source-link';
            anchor.href = link;
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
            anchor.title = `打开 ${displayName} 原视频页`;
            anchor.textContent = displayName;
            els.sourceText.append(anchor);
        });

        if (!names.length) els.sourceText.textContent = '未知来源';
    }

    function renderInfo(info) {
        const title = typeof info.title === 'string' && info.title.trim()
            ? info.title.trim()
            : '未命名视频';

        els.videoTitle.textContent = title;
        document.title = `${title} · Wednesxuan 的小网站`;

        const published = formatDate(info.publishedAt);
        if (published) {
            els.publishedText.textContent = published;
            els.publishedChip.hidden = false;
        }

        const edited = formatDate(info.editedAt);
        if (edited) {
            els.editedText.textContent = edited;
            els.editedChip.hidden = false;
        }

        renderSourceNames(info);
        els.sourceChip.hidden = false;
        els.metaChips.hidden = false;

        if (typeof info.description === 'string' && info.description.trim()) {
            els.videoDescription.textContent = info.description.trim();
            els.descriptionBlock.hidden = false;
        }

    }

    function normalizeParts(info) {
        if (!Array.isArray(info?.parts)) return [];

        const parts = [];
        const seen = new Set();
        for (const entry of info.parts) {
            const data = entry && typeof entry === 'object' ? { ...entry } : { vid: entry };
            const vid = String(data.vid ?? '').trim();
            if (!/^\d+$/.test(vid) || seen.has(vid)) continue;

            seen.add(vid);
            const title = typeof data.title === 'string' && data.title.trim()
                ? data.title.trim()
                : `第${parts.length + 1}P`;
            parts.push({ ...data, vid, title });
        }
        return parts;
    }

    function mergePartInfo(info, part) {
        if (!part) return info;

        return {
            ...info,
            ...part,
            title: info.title,
            description: info.description,
            publishedAt: info.publishedAt,
            editedAt: info.editedAt,
            cover: info.cover,
            parts: info.parts
        };
    }

    function updatePartUrl(vid) {
        try {
            const url = new URL(location.href);
            if (hashVideoId) {
                const params = new URLSearchParams(url.hash.slice(1));
                params.set('video', videoId);
                if (vid === videoId) params.delete('vid');
                else params.set('vid', vid);
                url.hash = params.toString();
            } else if (vid === videoId) {
                url.searchParams.delete('vid');
            } else {
                url.searchParams.set('vid', vid);
            }
            history.replaceState(null, '', url.href);
        } catch { /* 地址栏不可修改时不影响播放 */ }
    }

    function renderPartsUI() {
        const parts = state.parts;
        const multiple = parts.length > 1;
        els.watchLayout.classList.toggle('has-parts', multiple);
        els.partsPanel.hidden = !multiple;
        els.partsAnchor.hidden = !multiple;

        if (!multiple) {
            els.partsList.innerHTML = '';
            els.partsMenu.innerHTML = '';
            return;
        }

        const activeIndex = Math.max(0, parts.findIndex(part => part.vid === state.activeVid));
        const countText = `${activeIndex + 1}/${parts.length}`;
        els.partsCount.textContent = `(${countText})`;

        els.partsList.innerHTML = parts.map((part, index) => {
            const duration = Number(part.duration);
            const durationText = Number.isFinite(duration) && duration > 0 ? formatTime(duration) : '';
            const current = part.vid === state.activeVid ? ' aria-current="true"' : '';
            return `
                <button class="part-chip" type="button" data-part-vid="${escapeHTML(part.vid)}" title="第${index + 1}P：${escapeHTML(part.title)}"${current}>
                    <span class="part-chip-title">${escapeHTML(part.title)}</span>
                    ${durationText ? `<span class="part-chip-duration">${escapeHTML(durationText)}</span>` : ''}
                </button>
            `;
        }).join('');

        els.partsMenu.innerHTML = `
            <p class="menu-title parts-menu-head"><span>视频选集</span><span class="parts-menu-count">(${countText})</span></p>
            ${parts.map(part => `
                <button class="menu-item parts-menu-item" type="button" role="menuitemradio" data-part-vid="${escapeHTML(part.vid)}" aria-checked="${part.vid === state.activeVid}">
                    <span class="parts-menu-title">${escapeHTML(part.title)}</span>${CHECK_SVG}
                </button>
            `).join('')}
        `;
    }

    async function switchPart(vid) {
        const info = state.collectionInfo;
        const part = state.parts.find(item => item.vid === vid);
        if (!info || !part) return;

        closeMenus();
        if (vid === state.activeVid) return;

        const wasPlaying = state.started && !els.video.paused && !els.video.ended;
        const nextInfo = mergePartInfo(info, part);
        returnToPoster();
        state.activeVid = vid;
        state.info = nextInfo;
        updatePartUrl(vid);
        renderInfo(state.info);
        renderPartsUI();

        await setupVideo(nextInfo);
        if (state.info !== nextInfo) return;
        if (wasPlaying && !state.started) startPlayback();
    }

    function renderSpeedMenu() {
        const rows = SPEEDS.map(speed => `
            <button class="menu-item" type="button" role="menuitemradio" data-speed="${speed}" aria-checked="${speed === state.rate}">
                <span>${speed}×</span>${CHECK_SVG}
            </button>
        `).join('');

        els.speedMenu.innerHTML = `<p class="menu-title">播放速度</p>${rows}`;
    }

    function getActiveQualityIndices() {
        const group = state.sources[state.activeSource];
        return group ? group.indices : state.qualities.map((_, index) => index);
    }

    function renderQualityMenu() {
        const rows = getActiveQualityIndices().map(index => {
            const item = state.qualities[index];
            return `
                <button class="menu-item" type="button" role="menuitemradio" data-quality="${index}" aria-checked="${index === state.activeQuality}">
                    <span>${escapeHTML(item.label)}</span>${CHECK_SVG}
                </button>
            `;
        }).join('');

        els.qualityMenu.innerHTML = `<p class="menu-title">清晰度</p>${rows}`;
    }

    function renderSourceMenu() {
        if (state.sources.length <= 1) {
            els.sourceOptions.hidden = true;
            els.sourceOptions.innerHTML = '';
            return;
        }

        const rows = state.sources.map((group, index) => {
            const direct = group.source === 0 || group.source === '0';
            const name = escapeHTML(getSourceLabel(group.source));
            const kind = direct ? '' : '<span class="source-kind">外链</span>';

            return `
                <button class="source-option" type="button" role="menuitemradio" data-source-index="${index}" aria-checked="${index === state.activeSource}">
                    <span class="source-name">${name}${kind}</span>
                    <span class="source-radio" aria-hidden="true"></span>
                </button>
            `;
        }).join('');

        els.sourceOptions.hidden = false;
        els.sourceOptions.innerHTML = `<p class="menu-title">视频来源</p><div class="source-list">${rows}</div>`;
    }

    function groupQualitiesBySource(qualities, info) {
        const groups = [];

        qualities.forEach((item, index) => {
            const source = item.source ?? info?.source;
            const key = source === undefined || source === null ? '' : String(source);
            let group = groups.find(entry => entry.key === key);

            if (!group) {
                group = { key, source, label: getSourceBadge(source), indices: [] };
                groups.push(group);
            }

            group.indices.push(index);
        });

        return groups.map(({ key, ...group }) => group);
    }

    function getQualitySourceKey(quality, info = state.info) {
        const source = quality?.source ?? info?.source;
        return source === undefined || source === null ? '' : String(source);
    }

    function applyDiscoveredQualities(sourceKey, rawItems) {
        const key = String(sourceKey);
        const activeSourceKey = state.sources[state.activeSource]
            ? String(state.sources[state.activeSource].source)
            : '';

        // 当前播放的来源不替换，避免正在播放时视频地址突然改变。
        if (state.started && activeSourceKey === key) return;

        const items = rawItems.map((item, index) => {
            const src = resolveUrl(item?.url ?? item?.src ?? item?.video);
            if (!src) return null;
            const rawLabel = typeof item.label === 'string' && item.label.trim()
                ? item.label.trim()
                : `清晰度 ${index + 1}`;
            const label = formatQualityLabel(rawLabel, item.fps ?? item.FPS);
            const quality = {
                ...item,
                label,
                src,
                source: item.source ?? sourceKey,
                loader: 'mse'
            };
            if (typeof item.probeSrc === 'string' && item.probeSrc.trim()) {
                quality.probeSrc = resolveUrl(item.probeSrc);
            }
            return quality;
        }).filter(Boolean);

        if (!items.length) return;

        const oldQualities = state.qualities;
        const oldActive = oldQualities[state.activeQuality];
        const previousSourceOrder = state.sources.map(group => String(group.source));
        const rest = oldQualities.filter(quality => getQualitySourceKey(quality) !== key);

        state.qualities = rest.concat(items);
        state.sources = groupQualitiesBySource(state.qualities, state.info);
        const order = new Map(previousSourceOrder.map((source, index) => [source, index]));
        state.sources.sort((a, b) => (order.get(String(a.source)) ?? Number.MAX_SAFE_INTEGER) - (order.get(String(b.source)) ?? Number.MAX_SAFE_INTEGER));

        let activeSource = state.sources.findIndex(group => String(group.source) === activeSourceKey);
        if (activeSource < 0) activeSource = 0;
        state.activeSource = activeSource;

        let activeQuality = oldActive
            ? state.qualities.findIndex(quality => quality.src === oldActive.src && quality.label === oldActive.label)
            : -1;
        if (activeQuality < 0) activeQuality = state.sources[activeSource]?.indices[0] ?? 0;
        state.activeQuality = activeQuality;

        renderSourceMenu();
        renderQualityMenu();
        els.qualityLabel.textContent = state.qualities[state.activeQuality]?.label || '';
    }

    async function fetchBilibiliQualitiesFromBugPk(link, discoveryEndpoint) {
        const response = await fetch(`https://api.bugpk.com/api/bilibili?url=${encodeURIComponent(link)}`, { cache: 'no-store' });
        if (!response.ok) throw new Error(`BugPk API HTTP ${response.status}`);
        const payload = await response.json();
        if (Number(payload?.code) !== 200) throw new Error('BugPk API 解析失败');

        const data = payload.data || {};
        const page = Number(new URL(link).searchParams.get('p')) || 1;
        let directUrl = '';
        if (Array.isArray(data.videos) && data.videos.length) {
            const selected = data.videos.find(video => Number(video?.index) === page);
            directUrl = selected?.url || '';
        } else {
            directUrl = data.url || '';
        }
        if (typeof directUrl !== 'string' || !directUrl) throw new Error('BugPk API 没有返回当前分 P 地址');

        let probeSrc = '';
        try {
            const probe = new URL(resolveUrl(discoveryEndpoint));
            probe.searchParams.delete('list');
            probe.searchParams.set('qn', '64');
            probeSrc = probe.href;
        } catch { /* 探测地址失败只影响码率显示 */ }

        return [{ label: '720P', url: directUrl, source: 'bilibili', directSrc: directUrl, probeSrc }];
    }

    async function refreshDiscoveredQualities(info) {
        const discovery = info && typeof info.qualityDiscovery === 'object' && info.qualityDiscovery;
        if (!discovery) return;

        const entries = Object.entries(discovery).filter(([, endpoint]) => typeof endpoint === 'string' && endpoint.trim());
        if (!entries.length) return;

        const results = await Promise.all(entries.map(async ([sourceKey, endpoint]) => {
            if (String(sourceKey).toLowerCase() === 'bilibili') {
                const link = info?.sourceLinks?.bilibili;
                if (typeof link === 'string' && link.trim()) {
                    try {
                        return { sourceKey, qualities: await fetchBilibiliQualitiesFromBugPk(link, endpoint) };
                    } catch { /* 直接请求失败时回退到 CF Function */ }
                }
            }
            try {
                const response = await fetch(resolveUrl(endpoint), { cache: 'no-store' });
                if (!response.ok) return null;
                const payload = await response.json();
                if (!Array.isArray(payload?.qualities) || !payload.qualities.length) return null;
                return { sourceKey, qualities: payload.qualities };
            } catch {
                return null;
            }
        }));

        if (state.info !== info) return;
        for (const result of results) {
            if (result) applyDiscoveredQualities(result.sourceKey, result.qualities);
        }
    }

    function syncAutoplayToggle() {
        els.autoplayToggle.setAttribute('aria-checked', String(state.autoplay));
    }

    function setAutoplay(enabled) {
        state.autoplay = Boolean(enabled);

        try {
            localStorage.setItem(AUTOPLAY_STORAGE_KEY, state.autoplay ? '1' : '0');
        } catch {
            /* 无法写入本地存储时仅在当前页面生效 */
        }

        syncAutoplayToggle();
    }

    function syncLoopToggle() {
        els.loopToggle.setAttribute('aria-checked', String(state.loop));
    }

    function setLoop(enabled) {
        state.loop = Boolean(enabled);
        els.video.loop = state.loop;

        try {
            localStorage.setItem(LOOP_STORAGE_KEY, state.loop ? '1' : '0');
        } catch {
            /* 无法写入本地存储时仅在当前页面生效 */
        }

        syncLoopToggle();
    }

    function getBufferedEnd() {
        const buffered = els.video.buffered;
        let end = 0;

        for (let i = 0; i < buffered.length; i++) {
            end = Math.max(end, buffered.end(i));
        }

        return end;
    }

    function setSeekStyleProperty(name, value) {
        els.seek.style.setProperty(name, value);
        const wrap = els.seek.closest('.seek-wrap');
        if (wrap) wrap.style.setProperty(name, value);
    }

    function getBufferedAhead() {
        const video = els.video;
        const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        const buffered = video.buffered;
        let end = 0;

        for (let i = 0; i < buffered.length; i += 1) {
            const start = buffered.start(i);
            const nextEnd = buffered.end(i);
            if (nextEnd <= current) continue;
            if (start > (end || current) + 0.05) break;
            if (nextEnd > end) end = nextEnd;
        }

        return Math.max(0, end - current);
    }

    function formatBufferedAhead(seconds) {
        if (!Number.isFinite(seconds) || seconds <= 0) return '0 秒';
        if (seconds < 0.05) return '不足 0.1 秒';
        return `${seconds.toFixed(1)} 秒`;
    }

    function updateBufferedUI() {
        const video = els.video;
        const total = Number.isFinite(video.duration) ? video.duration : 0;
        const progress = Number(els.seek.value) / SEEK_MAX;

        state.bufferedRatio = total > 0 ? Math.min(1, getBufferedEnd() / total) : 0;

        const buffered = Math.max(progress, state.bufferedRatio);
        setSeekStyleProperty('--buffered', buffered.toFixed(5));
    }

    function resetBufferedUI() {
        state.bufferedRatio = 0;
        setSeekStyleProperty('--buffered', '0');
    }

    function updateTimeUI() {
        const video = els.video;
        const total = Number.isFinite(video.duration) ? video.duration : 0;

        els.duration.textContent = formatTime(total);

        if (state.seeking) {
            updateBufferedUI();
            return;
        }

        const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        els.currentTime.textContent = formatTime(current);

        if (total > 0) {
            const ratio = Math.min(1, Math.max(0, current / total));
            els.seek.value = String(Math.round(ratio * SEEK_MAX));
            setSeekStyleProperty('--progress', ratio.toFixed(5));
        }

        els.seek.setAttribute('aria-valuetext', `${formatTime(current)} / ${formatTime(total)}`);
        updateBufferedUI();
    }

    function updateProgressFrame() {
        state.progressRaf = 0;
        const video = els.video;
        if (video.paused || video.ended) return;

        if (!state.seeking) {
            const total = Number.isFinite(video.duration) ? video.duration : 0;
            const current = Number.isFinite(video.currentTime) ? video.currentTime : 0;
            if (total > 0) {
                const ratio = Math.min(1, Math.max(0, current / total));
                els.seek.value = String(Math.round(ratio * SEEK_MAX));
                setSeekStyleProperty('--progress', ratio.toFixed(5));
            }
        }

        state.progressRaf = window.requestAnimationFrame(updateProgressFrame);
    }

    function startProgressLoop() {
        if (state.progressRaf || els.video.paused || els.video.ended) return;
        state.progressRaf = window.requestAnimationFrame(updateProgressFrame);
    }

    function stopProgressLoop() {
        if (state.progressRaf) window.cancelAnimationFrame(state.progressRaf);
        state.progressRaf = 0;
    }

    function updateVolumeUI() {
        const video = els.video;
        const muted = video.muted || video.volume === 0;

        els.volume.value = String(video.volume);
        els.volume.style.setProperty('--volume', `${Math.round(video.volume * 100)}%`);
        els.player.dataset.muted = String(muted);
        els.muteToggle.setAttribute('aria-label', muted ? '取消静音' : '静音');
        els.volume.setAttribute('aria-valuetext', `${Math.round(video.volume * 100)}%`);
    }

    function updateStats() {
        const video = els.video;
        const total = Number.isFinite(video.duration) ? video.duration : 0;
        const activeQuality = state.qualities[state.activeQuality] || {};

        els.statId.textContent = state.activeVid || videoId || '—';
        const sourceLabel = activeQuality.source ?? state.info?.source;
        els.statSource.textContent = sourceLabel == null || sourceLabel === '' ? '—' : getSourceBadge(sourceLabel);

        let shownSource = '—';
        const requestSource = activeQuality.src || video.currentSrc || video.src;
        const resolvedSource = activeQuality.src ? resolvedVideoUrls.get(activeQuality.src) : '';

        try {
            const target = resolvedSource || requestSource;
            if (target) {
                const parsed = new URL(target);
                shownSource = parsed.hostname || '—';
            }
        } catch { /* 保留默认值 */ }

        els.statPath.textContent = shownSource;

        const detected = bitrateCache.get(activeQuality.src);
        const videoBitrate = detected?.videoBitrate ?? activeQuality.videoBitrate ?? state.info?.videoBitrate;
        const audioBitrate = detected?.audioBitrate ?? activeQuality.audioBitrate ?? state.info?.audioBitrate;
        const fpsValue = Number(detected?.fps);
        const shownFps = Number.isFinite(fpsValue) && fpsValue > 0
            ? fpsValue.toFixed(3).replace(/\.?0+$/, '')
            : '';

        els.statResolution.textContent = video.videoWidth > 0
            ? `${video.videoWidth} x ${video.videoHeight}${shownFps ? `@${shownFps}` : ''}`
            : '未知';

        if (detected?.status === 'loading' && videoBitrate == null) {
            els.statVideoBitrate.textContent = '正在检测…';
            els.statAudioBitrate.textContent = '正在检测…';
        } else if (detected?.status === 'failed' && videoBitrate == null) {
            els.statVideoBitrate.textContent = '无法检测';
            els.statAudioBitrate.textContent = '无法检测';
        } else {
            els.statVideoBitrate.textContent = formatBitrate(videoBitrate, detected?.videoCodec);
            els.statAudioBitrate.textContent = detected?.status === 'ready' && detected.audioBitrate === null
                ? '无音频'
                : formatBitrate(audioBitrate);
        }

        const bufferedAhead = getBufferedAhead();
        els.statBuffered.textContent = total > 0
            ? formatBufferedAhead(bufferedAhead)
            : '—';
        const loadSpeed = getMseDownloadSpeed();
        els.statLoadSpeed.textContent = loadSpeed === null ? '—' : `${loadSpeed.toFixed(2)} MB/s`;

        if (typeof video.getVideoPlaybackQuality === 'function') {
            const quality = video.getVideoPlaybackQuality();
            els.statFrames.textContent = `${quality.droppedVideoFrames} / ${quality.totalVideoFrames}`;
        } else {
            els.statFrames.textContent = '当前浏览器不支持';
        }

        els.statState.textContent = video.error
            ? `出错（${video.error.code}）`
            : !state.started ? '未加载'
                : video.paused ? '暂停' : (video.readyState < 3 ? '缓冲中' : '播放中');
    }

    function ensureBitrateDetection() {
        const quality = state.qualities[state.activeQuality];
        if (!quality || bitrateCache.has(quality.src)) return;

        const entry = { status: 'loading', videoBitrate: null, audioBitrate: null };
        bitrateCache.set(quality.src, entry);
        const probeSrc = quality.probeSrc || quality.mirrorSrc || quality.src;

        detectMp4Bitrates(probeSrc).then(result => {
            entry.status = 'ready';
            entry.videoBitrate = result.videoBitrate;
            entry.audioBitrate = result.audioBitrate;
            entry.videoCodec = result.videoCodec;
            entry.audioCodec = result.audioCodec;
            entry.fps = result.fps;

            if (state.qualities[state.activeQuality]?.src === quality.src) updateStats();
        }).catch(error => {
            entry.status = 'failed';
            if (state.qualities[state.activeQuality]?.src === quality.src) updateStats();
            console.warn('无法自动检测 MP4 码率：', error);
        });
    }

    function showStats() {
        els.statsPanel.hidden = false;
        ensureBitrateDetection();
        updateStats();
        clearInterval(state.statsTimer);
        state.statsTimer = window.setInterval(updateStats, 1000);
        wakeControls();
    }

    function hideStats() {
        els.statsPanel.hidden = true;
        clearInterval(state.statsTimer);
        state.statsTimer = 0;
    }

    function closeShortcutsDialog() {
        if (els.shortcutsDialog.hidden) return;

        els.shortcutsDialog.hidden = true;
        if (document.activeElement instanceof Element && els.shortcutsDialog.contains(document.activeElement)) {
            els.player.focus({ preventScroll: true });
        }
    }

    function openShortcutsDialog() {
        closeMenus();
        hideStats();
        els.shortcutsDialog.hidden = false;
        wakeControls();
        els.shortcutsClose.focus({ preventScroll: true });
    }

    function setupPlayerVersion() {
        const history = Array.isArray(window.PLAYER_HISTORY) ? window.PLAYER_HISTORY : [];
        const version = history[0]?.version || '';
        els.contextVersion.textContent = version;

        try {
            const target = new URL('/update/videoplayer/', location.href);
            target.searchParams.set('from', location.href);
            els.contextHistory.href = target.href;
        } catch {
            /* 地址无法解析时沿用 HTML 中的默认链接 */
        }
    }

    function setSpeed(rate) {
        state.rate = rate;
        els.video.playbackRate = rate;
        els.speedLabel.textContent = `${rate}×`;
        els.speedMenu.querySelectorAll('.menu-item').forEach(item => {
            item.setAttribute('aria-checked', String(Number(item.dataset.speed) === rate));
        });
    }

    function closeMenus() {
        document.querySelectorAll('.player-menu').forEach(menu => {
            menu.hidden = true;
        });

        document.querySelectorAll('[aria-haspopup="menu"]').forEach(button => {
            button.setAttribute('aria-expanded', 'false');
        });
    }

    function toggleMenu(menu, button) {
        const shouldOpen = menu.hidden;
        closeMenus();

        if (shouldOpen) {
            menu.hidden = false;
            button.setAttribute('aria-expanded', 'true');
        }
    }

    function wakeControls() {
        els.player.classList.remove('controls-hidden');
        clearTimeout(state.hideTimer);
        state.hideTimer = 0;

        if (!els.video.paused && !els.video.ended) {
            state.hideTimer = window.setTimeout(() => {
                if (document.querySelector('.player-menu:not([hidden])')) return;
                if (state.loading || !els.sourceFallback.hidden) return;
                if (!els.video.paused && !els.video.ended) {
                    els.player.classList.add('controls-hidden');
                }
            }, 2600);
        }
    }

    function showLoading(text) {
        state.loading = true;
        els.playerLoadingText.textContent = text;
        els.playerLoading.hidden = false;
        els.player.dataset.loading = 'true';
    }

    function hideLoading() {
        state.loading = false;
        els.playerLoading.hidden = true;
        els.player.dataset.loading = 'false';
    }

    // 数字错误码：1-4 对应 HTMLMediaElement.error.code；101-107 为本播放器定义的错误。
    function showPlayerError(title, detail, code = '') {
        state.ready = false;
        clearTimeout(state.hideTimer);
        window.clearTimeout(state.fallbackTimer);
        state.fallbackTimer = 0;
        hideSourceFallbackPrompt();
        els.player.dataset.ready = 'false';
        els.player.dataset.playing = 'false';
        els.player.dataset.errorCode = code;
        els.player.classList.remove('controls-hidden');
        hideLoading();
        els.playerMessageTitle.textContent = title;
        els.playerMessageDetail.textContent = detail;
        els.playerMessageCode.textContent = code ? `错误码：${code}` : '';
        els.playerMessageCode.hidden = !code;
        els.playerMessage.hidden = false;
    }

    function retryPlayback() {
        els.playerMessage.hidden = true;
        els.playerMessageCode.hidden = true;
        delete els.player.dataset.errorCode;
        els.player.classList.remove('controls-hidden');

        if (!state.info || !state.qualities.length) {
            state.ready = false;
            boot();
            return;
        }

        const quality = state.qualities[state.activeQuality];
        if (!quality) return;

        const video = els.video;
        const resumeTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
        bitrateCache.delete(quality.src);
        state.ready = true;
        els.player.dataset.ready = 'true';
        state.started = false;
        els.player.dataset.started = 'false';

        startPlayback(resumeTime);
        if (resumeTime > 0) {
            video.addEventListener('loadedmetadata', () => {
                try { video.currentTime = Math.min(resumeTime, video.duration || resumeTime); } catch { /* 忽略无法定位的情况 */ }
            }, { once: true });
        }
    }

    function returnToPoster() {
        const video = els.video;

        restorePrimaryPoster();
        stopMsePlayback();
        video.pause();
        video.removeAttribute('src');
        video.load();

        state.started = false;
        state.seeking = false;
        state.pendingSeek = null;
        window.clearTimeout(state.fallbackTimer);
        state.fallbackTimer = 0;
        hideSourceFallbackPrompt();
        hideLoading();
        els.player.dataset.started = 'false';
        els.player.dataset.playing = 'false';
        els.playerMessage.hidden = true;
        els.playToggle.setAttribute('aria-label', '播放');
        els.seek.disabled = true;
        els.seek.value = '0';
        setSeekStyleProperty('--progress', '0');
        setSeekStyleProperty('--buffered', '0');
        updateTimeUI();
        wakeControls();
    }

    function playVideo() {
        const playPromise = els.video.play();

        if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(error => {
                if (error && error.name === 'AbortError') return;

                if (error && error.name === 'NotAllowedError') {
                    returnToPoster();
                    return;
                }

                handleSourceFailure('播放失败', '浏览器未能开始播放，请检查视频格式或地址。', '105');
            });
        }
    }

    function setVideoCrossOriginForQuality(quality) {
        if (String(quality?.source ?? '').toLowerCase() === 'douyin') {
            els.video.crossOrigin = 'anonymous';
        } else {
            els.video.removeAttribute('crossorigin');
        }
    }

    async function importMseModule(urls, name) {
        let lastError = null;
        for (const url of urls) {
            try {
                return await import(url);
            } catch (error) {
                lastError = error;
                console.warn(`[播放器] 无法从 ${url} 加载 ${name}`, error);
            }
        }
        throw lastError || new Error(`${name} 加载失败`);
    }

    async function loadMuxerFromNpmMirrorTarball() {
        if (typeof DecompressionStream !== 'function' || typeof Blob !== 'function') {
            throw new Error('当前浏览器不支持从 npm 压缩包加载模块');
        }

        const response = await fetch(MSE_MUXER_TARBALL);
        if (!response.ok || !response.body) throw new Error(`淘宝 npm mirror 的 mp4-muxer 压缩包返回 HTTP ${response.status}`);

        const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
        const tar = new Uint8Array(await new Response(stream).arrayBuffer());
        const decoder = new TextDecoder();
        let offset = 0;

        while (offset + 512 <= tar.length) {
            const name = decoder.decode(tar.subarray(offset, offset + 100)).replace(/\0.*$/, '');
            const sizeText = decoder.decode(tar.subarray(offset + 124, offset + 136)).replace(/\0.*$/, '').trim();
            const size = parseInt(sizeText || '0', 8);
            if (!Number.isFinite(size)) break;

            if (name === 'package/build/mp4-muxer.mjs') {
                const data = tar.slice(offset + 512, offset + 512 + size);
                const blobUrl = URL.createObjectURL(new Blob([data], { type: 'text/javascript' }));
                try {
                    return await import(blobUrl);
                } finally {
                    URL.revokeObjectURL(blobUrl);
                }
            }

            offset += 512 + Math.ceil(size / 512) * 512;
        }

        throw new Error('淘宝 npm mirror 的 mp4-muxer 压缩包里没有找到目标模块');
    }

    function loadMseModules() {
        if (!mseModulesPromise) {
            const mp4boxPromise = importMseModule(MSE_MODULE_SOURCES.mp4box, 'MP4Box');
            const muxerPromise = loadMuxerFromNpmMirrorTarball().catch(error => {
                console.warn('[播放器] 从淘宝 npm mirror 压缩包加载 mp4-muxer 失败，改试 CDN 文件', error);
                return importMseModule(MSE_MODULE_SOURCES.muxer, 'mp4-muxer');
            });
            mseModulesPromise = Promise.all([
                mp4boxPromise,
                muxerPromise
            ]).then(([mp4box, muxer]) => ({ mp4box, muxer })).catch(error => {
                mseModulesPromise = null;
                throw error;
            });
        }
        return mseModulesPromise;
    }

    function mseBoxContent(buffer, box) {
        const headerSize = box.hdr_size || 8;
        return buffer.slice(box.start + headerSize, box.start + box.size);
    }

    function mseAudioSpecificConfig(buffer, entry) {
        if (!entry.esds) return null;
        const esds = buffer.slice(entry.esds.start, entry.esds.start + entry.esds.size);

        for (let i = 0; i + 1 < esds.length; i++) {
            if (esds[i] !== 0x05) continue;

            let position = i + 1;
            let length = 0;

            for (let n = 0; n < 4 && position < esds.length; n++) {
                const value = esds[position++];
                length = (length << 7) | (value & 0x7f);
                if (!(value & 0x80)) break;
            }

            if (length > 0 && position + length <= esds.length) {
                return esds.slice(position, position + length);
            }
        }

        return null;
    }

    function stopMsePlayback() {
        mseState.token += 1;
        mseState.active = false;
        mseState.downloading = false;
        mseState.downloadStartedAt = 0;
        mseState.downloadSamples = [];
        mseState.mediaSource = null;

        if (mseState.abortController) {
            mseState.abortController.abort();
            mseState.abortController = null;
        }

        if (mseState.objectUrl) {
            URL.revokeObjectURL(mseState.objectUrl);
            mseState.objectUrl = '';
        }

        if (mseState.file) {
            try { mseState.file.stop(); } catch { /* 已经停止解析 */ }
            mseState.file = null;
        }
    }

    function failMsePlayback(token, detail, code = '107') {
        if (token !== mseState.token) return;

        stopMsePlayback();
        try { els.video.pause(); } catch { /* 忽略已经停止的媒体元素 */ }
        handleSourceFailure('视频加载失败', detail, code);
    }

    function appendMseBuffer(sourceBuffer, data) {
        return new Promise((resolve, reject) => {
            function cleanup() {
                sourceBuffer.removeEventListener('updateend', onEnd);
                sourceBuffer.removeEventListener('error', onError);
            }
            function onEnd() {
                cleanup();
                resolve();
            }
            function onError() {
                cleanup();
                reject(sourceBuffer.error || new Error('SourceBuffer 追加失败'));
            }
            sourceBuffer.addEventListener('updateend', onEnd, { once: true });
            sourceBuffer.addEventListener('error', onError, { once: true });

            try {
                sourceBuffer.appendBuffer(data);
            } catch (error) {
                cleanup();
                reject(error);
            }
        });
    }

    function createMseQueue(sourceBuffer, token, label) {
        let tail = Promise.resolve();

        return {
            push(data) {
                const copy = data instanceof ArrayBuffer
                    ? data
                    : data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
                tail = tail.then(() => appendMseBuffer(sourceBuffer, copy)).catch(error => {
                    if (token !== mseState.token) return;
                    console.error(`[播放器] MSE ${label} SourceBuffer 失败`, error);
                    failMsePlayback(token, `视频缓冲失败：${label} SourceBuffer 报错（${error.message || error.name}）。`, '107');
                });
                return tail;
            },
            idle() {
                return tail;
            }
        };
    }

    function recordMseDownloadBytes(bytes) {
        if (!mseState.downloading || !(bytes > 0)) return;

        const now = performance.now();
        const samples = mseState.downloadSamples;
        const last = samples[samples.length - 1];
        if (last && now - last.time < 200) {
            last.bytes += bytes;
            last.time = now;
        } else {
            samples.push({ time: now, bytes });
        }

        while (samples.length && samples[0].time < now - 3000) samples.shift();
    }

    function getMseDownloadSpeed() {
        if (!mseState.downloading) return null;

        const now = performance.now();
        const samples = mseState.downloadSamples;
        while (samples.length && samples[0].time < now - 3000) samples.shift();
        if (!samples.length) return 0;

        let bytes = 0;
        for (const sample of samples) bytes += sample.bytes;
        const elapsed = Math.max(0.25, (now - Math.max(mseState.downloadStartedAt, now - 3000)) / 1000);
        return bytes / elapsed / (1024 * 1024);
    }

    async function readMseResponseBuffer(response) {
        if (!response.body || typeof response.body.getReader !== 'function') {
            const buffer = await response.arrayBuffer();
            recordMseDownloadBytes(buffer.byteLength);
            return buffer;
        }

        const reader = response.body.getReader();
        const chunks = [];
        let length = 0;
        try {
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (!value?.byteLength) continue;
                chunks.push(value);
                length += value.byteLength;
                recordMseDownloadBytes(value.byteLength);
            }
        } finally {
            try { reader.releaseLock(); } catch { /* 忽略释放失败 */ }
        }

        if (chunks.length === 1 && chunks[0].byteOffset === 0 && chunks[0].byteLength === chunks[0].buffer.byteLength) {
            return chunks[0].buffer;
        }

        const bytes = new Uint8Array(length);
        let offset = 0;
        for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
        }
        return bytes.buffer;
    }

    function getMseRequestUrl(quality) {
        /*
         * GitHub Release 的下载地址不支持浏览器跨域请求。
         * 直连源仍走原来的 GitHub 镜像回退，MSE 取流时改走已有的 github-release 同源代理。
         */
        return quality.probeSrc && quality.directSrc && quality.src === quality.directSrc
            ? quality.probeSrc
            : quality.src;
    }

    async function loadMsePlayback(quality, token, signal, shouldPlay, startTime = 0) {
        const video = els.video;
        /*
         * 首次点击播放时会先等模块、元数据和首块下载。若等 canplay 才 play()，
         * 加载稍久后浏览器的用户激活可能已经过期，play() 会被 NotAllowedError 拦下。
         * 因此在点击的同步调用栈里就先挂上 MediaSource 并发起 play()，让加载完成后直接开始。
         */
        const mediaSource = new MediaSource();
        mseState.mediaSource = mediaSource;
        mseState.objectUrl = URL.createObjectURL(mediaSource);
        video.removeAttribute('crossorigin');
        video.src = mseState.objectUrl;
        video.load();
        if (shouldPlay) playVideo();

        const modules = await loadMseModules();
        if (token !== mseState.token) return;

        mseState.downloading = true;
        mseState.downloadStartedAt = performance.now();
        mseState.downloadSamples = [];

        const MP4Box = modules.mp4box;
        const MM = modules.muxer;
        const requestUrl = getMseRequestUrl(quality);
        const cachedBootstrap = mseState.bootstrap?.requestUrl === requestUrl
            ? mseState.bootstrap
            : null;

        let metadataBuffers = [];
        let firstBuffer = null;
        let totalSize = 0;
        let info = null;
        let parseFailed = null;
        let file = null;
        let offset = 0;
        let sequentialEnd = 0;
        let endOfFile = false;
        let streamChunkSize = MSE_CHUNK_SIZE;

        function createParser() {
            file = MP4Box.createFile();
            mseState.file = file;
            info = null;
            parseFailed = null;
            file.onReady = value => { if (!info) info = value; };
            file.onError = () => { if (!parseFailed) parseFailed = new Error('MP4 解析失败'); };
            for (const buffer of metadataBuffers) file.appendBuffer(buffer);
        }

        if (cachedBootstrap) {
            /* 拖动进度条时复用已解析的 moov 和头部数据，不再重新下载 4MB 元数据。 */
            metadataBuffers = cachedBootstrap.buffers.slice();
            firstBuffer = metadataBuffers[0];
            totalSize = cachedBootstrap.totalSize;
            offset = cachedBootstrap.offset;
            sequentialEnd = cachedBootstrap.sequentialEnd;
            endOfFile = totalSize > 0 && offset >= sequentialEnd;
            createParser();
            await new Promise(resolve => setTimeout(resolve, 0));
            if (token !== mseState.token) return;
        } else {
            const firstResponse = await fetch(requestUrl, {
                headers: { Range: `bytes=0-${MSE_CHUNK_SIZE - 1}` },
                signal,
                referrerPolicy: 'no-referrer'
            });
            rememberResolvedVideoUrl(firstResponse, requestUrl);

            if (firstResponse.status !== 206) {
                throw new Error(`服务器没有按范围返回视频（HTTP ${firstResponse.status}）`);
            }

            firstBuffer = await readMseResponseBuffer(firstResponse);
            if (token !== mseState.token) return;

            const totalMatch = /\/(\d+)\s*$/.exec(firstResponse.headers.get('content-range') || '');
            totalSize = totalMatch ? Number(totalMatch[1]) : 0;
            firstBuffer.fileStart = 0;
            metadataBuffers = [firstBuffer];
            createParser();

            offset = firstBuffer.byteLength;
            sequentialEnd = totalSize;
            endOfFile = totalSize > 0 && offset >= totalSize;

            /*
             * 有些视频把 moov 放在文件末尾。先尝试只取尾部的一小块，
             * 这样不必为了找到元数据而把整个文件顺序下载一遍。
             */
            if (!info && !parseFailed && totalSize - offset > MSE_TAIL_PROBE_SIZE) {
                const tailStart = totalSize - MSE_TAIL_PROBE_SIZE;
                const tailResponse = await fetch(requestUrl, {
                    headers: { Range: `bytes=${tailStart}-${totalSize - 1}` },
                    signal,
                    referrerPolicy: 'no-referrer'
                });
                if (token !== mseState.token) return;
                if (tailResponse.status === 206) {
                    const tailChunk = await readMseResponseBuffer(tailResponse);
                    if (token !== mseState.token) return;
                    if (tailChunk.byteLength) {
                        tailChunk.fileStart = tailStart;
                        metadataBuffers.push(tailChunk);
                        file.appendBuffer(tailChunk);
                        await new Promise(resolve => setTimeout(resolve, 0));
                        if (info) {
                            sequentialEnd = tailStart;
                            endOfFile = offset >= sequentialEnd;
                        }
                    }
                } else {
                    try { await tailResponse.body?.cancel(); } catch { /* 忽略 */ }
                }

                if (!info) {
                    /* 尾部不是元数据或探测窗口不够大，按原来的顺序读取方式重新开始。 */
                    metadataBuffers = [firstBuffer];
                    createParser();
                }
            }

            while (!info && !parseFailed && !endOfFile) {
                if (token !== mseState.token) return;
                const initRangeEnd = totalSize
                    ? Math.min(offset + MSE_CHUNK_SIZE - 1, sequentialEnd - 1)
                    : offset + MSE_CHUNK_SIZE - 1;
                const initRequestLength = initRangeEnd - offset + 1;
                const initResponse = await fetch(requestUrl, {
                    headers: { Range: `bytes=${offset}-${initRangeEnd}` },
                    signal,
                    referrerPolicy: 'no-referrer'
                });
                if (!totalSize && initResponse.status === 416) {
                    endOfFile = true;
                    break;
                }
                if (initResponse.status !== 206) throw new Error(`视频元数据分块返回 HTTP ${initResponse.status}`);
                const initChunk = await readMseResponseBuffer(initResponse);
                if (token !== mseState.token) return;
                if (!initChunk.byteLength) throw new Error('视频元数据分块为空');
                const gotEndOfFile = initChunk.byteLength < initRequestLength || (totalSize > 0 && offset + initChunk.byteLength >= sequentialEnd);
                initChunk.fileStart = offset;
                offset += initChunk.byteLength;
                metadataBuffers.push(initChunk);
                file.appendBuffer(initChunk);
                if (gotEndOfFile) endOfFile = true;
                await new Promise(resolve => setTimeout(resolve, 0));
            }
        }

        if (parseFailed) throw parseFailed;
        if (!info) {
            file.flush();
            await new Promise(resolve => setTimeout(resolve, 0));
        }
        if (!info) throw new Error('视频中没有找到 MP4 元数据');
        if (token !== mseState.token) return;

        if (!cachedBootstrap) {
            mseState.bootstrap = {
                requestUrl,
                totalSize,
                buffers: metadataBuffers,
                offset,
                sequentialEnd
            };
        }

        const videoTrack = info.videoTracks?.[0];
        const audioTrack = info.audioTracks?.[0] || null;
        if (!videoTrack) throw new Error('视频缺少视频轨');

        const videoMime = `video/mp4; codecs="${videoTrack.codec}"`;
        const audioMime = audioTrack ? `audio/mp4; codecs="${audioTrack.codec}"` : '';
        if (!window.MediaSource || !MediaSource.isTypeSupported(videoMime) || (audioTrack && !MediaSource.isTypeSupported(audioMime))) {
            throw new Error('当前浏览器不支持该视频的 MSE 解码方式');
        }

        const videoMuxerCodec = /^(?:hvc1|hev1)/i.test(videoTrack.codec || '')
            ? 'hevc'
            : /^(?:avc1|avc3)/i.test(videoTrack.codec || '') ? 'avc' : '';
        const audioMuxerCodec = audioTrack && /^mp4a/i.test(audioTrack.codec || '') ? 'aac' : '';
        if (!videoMuxerCodec || (audioTrack && !audioMuxerCodec)) throw new Error('当前视频编码不在 MSE 加载器支持范围内');

        async function readSourceBox(box) {
            if (!box) return null;
            if (box.start + box.size <= firstBuffer.byteLength) {
                return new Uint8Array(firstBuffer, box.start, box.size).slice();
            }
            const response = await fetch(requestUrl, {
                headers: { Range: `bytes=${box.start}-${box.start + box.size - 1}` },
                signal,
                referrerPolicy: 'no-referrer'
            });
            if (response.status !== 206) throw new Error(`解码配置分块返回 HTTP ${response.status}`);
            return new Uint8Array(await readMseResponseBuffer(response));
        }

        const videoEntry = file.getTrackById(videoTrack.id).mdia.minf.stbl.stsd.entries[0];
        const videoCodecBox = videoEntry.hvcC || videoEntry.avcC;
        if (!videoCodecBox) throw new Error('读取视频解码配置失败');
        const videoBoxBytes = await readSourceBox(videoCodecBox);
        if (token !== mseState.token) return;
        const videoDescription = videoBoxBytes.slice(videoCodecBox.hdr_size || 8);

        let audioDescription = null;
        if (audioTrack) {
            const audioEntry = file.getTrackById(audioTrack.id).mdia.minf.stbl.stsd.entries[0];
            if (!audioEntry.esds) throw new Error('读取音频解码配置失败');
            const audioBoxBytes = await readSourceBox(audioEntry.esds);
            if (token !== mseState.token) return;
            audioDescription = mseAudioSpecificConfig(audioBoxBytes, { esds: { start: 0, size: audioBoxBytes.length } });
            if (!audioDescription) throw new Error('读取音频解码配置失败');
        }

        const durationSeconds = info.duration / info.timescale;
        const requestedStartTime = Number.isFinite(startTime) ? Math.max(0, startTime) : 0;
        const seekTime = requestedStartTime > 0
            ? Math.min(requestedStartTime, Math.max(0, durationSeconds - 0.05))
            : 0;

        let videoTimestampOffset = 0;
        let audioTimestampOffset = 0;
        file.setExtractionOptions(videoTrack.id, 'video', { nbSamples: 60 });
        if (audioTrack) file.setExtractionOptions(audioTrack.id, 'audio', { nbSamples: 120 });
        if (seekTime > 0) {
            offset = file.seek(seekTime, true).offset;
            endOfFile = totalSize > 0 && offset >= sequentialEnd;
            streamChunkSize = MSE_SEEK_CHUNK_SIZE;

            const videoSeekSample = file.getTrackById(videoTrack.id).samples[file.getTrackById(videoTrack.id).nextSample];
            if (videoSeekSample) videoTimestampOffset = videoSeekSample.dts / videoSeekSample.timescale;
            if (audioTrack) {
                const audioSeekTrack = file.getTrackById(audioTrack.id);
                const audioSeekSample = audioSeekTrack.samples[audioSeekTrack.nextSample];
                if (audioSeekSample) audioTimestampOffset = audioSeekSample.dts / audioSeekSample.timescale;
            }
        }

        await new Promise((resolve, reject) => {
            if (mediaSource.readyState === 'open') {
                resolve();
                return;
            }
            mediaSource.addEventListener('sourceopen', resolve, { once: true });
            mediaSource.addEventListener('sourceerror', () => reject(new Error('MediaSource 打开失败')), { once: true });
        });
        if (token !== mseState.token) return;

        if (Number.isFinite(durationSeconds) && durationSeconds > 0) {
            mediaSource.duration = durationSeconds;
        }
        if (seekTime > 0) {
            try { video.currentTime = seekTime; } catch { /* 等媒体准备好后由播放流程校正 */ }
        }

        const videoBuffer = mediaSource.addSourceBuffer(videoMime);
        if (seekTime > 0) videoBuffer.timestampOffset = videoTimestampOffset;
        const videoQueue = createMseQueue(videoBuffer, token, '视频');

        const videoTarget = new MM.StreamTarget({
            onData(data, position) {
                if (token === mseState.token) videoQueue.push(data);
            }
        });
        const videoMuxer = new MM.Muxer({
            target: videoTarget,
            video: {
                codec: videoMuxerCodec,
                width: videoTrack.track_width || 1920,
                height: videoTrack.track_height || 1080
            },
            fastStart: 'fragmented',
            firstTimestampBehavior: 'offset'
        });
        let audioQueue = null;
        let audioMuxer = null;
        if (audioTrack) {
            const audioBuffer = mediaSource.addSourceBuffer(audioMime);
            if (seekTime > 0) audioBuffer.timestampOffset = audioTimestampOffset;
            audioQueue = createMseQueue(audioBuffer, token, '音频');
            const audioTarget = new MM.StreamTarget({
                onData(data, position) {
                    if (token === mseState.token) audioQueue.push(data);
                }
            });
            audioMuxer = new MM.Muxer({
                target: audioTarget,
                audio: {
                    codec: audioMuxerCodec,
                    sampleRate: audioTrack.audio?.sample_rate || 48000,
                    numberOfChannels: audioTrack.audio?.channel_count || 2
                },
                fastStart: 'fragmented',
                firstTimestampBehavior: 'offset'
            });
        }

        const videoMeta = { decoderConfig: { codec: videoTrack.codec, description: videoDescription } };
        const audioMeta = audioTrack ? { decoderConfig: { codec: audioTrack.codec, description: audioDescription } } : null;
        const videoTimescale = videoTrack.timescale;
        const audioTimescale = audioTrack?.timescale;
        let expectedVideoSamples = 0;
        let expectedAudioSamples = 0;

        file.onError = () => failMsePlayback(token, 'MP4 解析失败。', '107');
        file.onSamples = (id, user, samples) => {
            if (token !== mseState.token) return;

            try {
                if (id === videoTrack.id) {
                    for (const sample of samples) {
                        const data = sample.data instanceof Uint8Array ? sample.data : new Uint8Array(sample.data);
                        const timestamp = Math.round(sample.cts * 1e6 / videoTimescale);
                        const duration = Math.round(sample.duration * 1e6 / videoTimescale);
                        const compositionOffset = Math.round((sample.cts - sample.dts) * 1e6 / videoTimescale);
                        videoMuxer.addVideoChunkRaw(data, sample.is_sync ? 'key' : 'delta', timestamp, duration, videoMeta, compositionOffset);
                        expectedVideoSamples += 1;
                    }
                } else if (audioTrack && id === audioTrack.id) {
                    for (const sample of samples) {
                        const data = sample.data instanceof Uint8Array ? sample.data : new Uint8Array(sample.data);
                        const timestamp = Math.round(sample.cts * 1e6 / audioTimescale);
                        const duration = Math.round(sample.duration * 1e6 / audioTimescale);
                        audioMuxer.addAudioChunkRaw(data, sample.is_sync ? 'key' : 'delta', timestamp, duration, audioMeta);
                        expectedAudioSamples += 1;
                    }
                }
            } catch (error) {
                failMsePlayback(token, `视频样本封装失败：${error.message || error}`, '107');
            }
        };

        let playRequested = false;
        video.addEventListener('canplay', () => {
            if (token !== mseState.token || playRequested) return;
            playRequested = true;
            restorePrimaryPoster();
            if (shouldPlay && video.paused) playVideo();
        }, { once: true });

        file.start();

        while (!endOfFile) {
            if (token !== mseState.token) return;

            while (video.buffered.length && video.buffered.end(video.buffered.length - 1) - video.currentTime > MSE_BUFFER_AHEAD) {
                if (token !== mseState.token) return;
                await new Promise(resolve => setTimeout(resolve, 200));
            }

            const rangeEnd = totalSize
                ? Math.min(offset + streamChunkSize - 1, sequentialEnd - 1)
                : offset + streamChunkSize - 1;
            const requestLength = rangeEnd - offset + 1;
            const response = await fetch(requestUrl, {
                headers: { Range: `bytes=${offset}-${rangeEnd}` },
                signal,
                referrerPolicy: 'no-referrer'
            });
            if (!totalSize && response.status === 416) {
                endOfFile = true;
                break;
            }
            if (response.status !== 206) throw new Error(`视频分块返回 HTTP ${response.status}`);

            const chunk = await readMseResponseBuffer(response);
            if (token !== mseState.token) return;
            if (!chunk.byteLength) throw new Error('视频分块为空');
            const gotEndOfFile = chunk.byteLength < requestLength || (totalSize > 0 && offset + chunk.byteLength >= sequentialEnd);

            chunk.fileStart = offset;
            offset += chunk.byteLength;
            file.appendBuffer(chunk);
            if (gotEndOfFile) endOfFile = true;
            if (streamChunkSize !== MSE_CHUNK_SIZE) streamChunkSize = MSE_CHUNK_SIZE;
            await new Promise(resolve => setTimeout(resolve, 0));
        }

        file.flush();
        videoMuxer.finalize();
        if (audioMuxer) audioMuxer.finalize();
        await Promise.all([videoQueue.idle(), audioQueue ? audioQueue.idle() : Promise.resolve()]);
        if (token !== mseState.token) return;

        if (mediaSource.readyState === 'open') {
            try { mediaSource.endOfStream(); } catch { /* 已结束或不再打开 */ }
        }

        console.info('[播放器] MSE 流式加载结束', { videoSamples: expectedVideoSamples, audioSamples: expectedAudioSamples });
    }

    function startMsePlayback(quality, shouldPlay = true, startTime = 0) {
        stopMsePlayback();
        const token = mseState.token;
        const controller = new AbortController();
        mseState.abortController = controller;
        mseState.active = true;

        loadMsePlayback(quality, token, controller.signal, shouldPlay, startTime)
            .catch(error => {
                if (token !== mseState.token || error?.name === 'AbortError') return;
                console.error('[播放器] MSE 加载失败', error);
                const message = String(error?.message || error || '');
                const networkFailure = error?.name === 'TypeError' && /fetch|network|load/i.test(message);
                const detail = networkFailure
                    ? 'MSE 组件或视频分块请求失败，请检查网络连接后重新加载。'
                    : `MSE 加载失败：${message}`;
                failMsePlayback(token, detail, '107');
            })
            .finally(() => {
                if (token === mseState.token) mseState.downloading = false;
            });
    }

    function startPlayback(startTime = 0) {
        if (!state.ready) return;
        const video = els.video;

        if (!state.started) {
            const quality = state.qualities[state.activeQuality];
            if (!quality) return;

            state.started = true;
            els.player.dataset.started = 'true';
            showLoading('正在加载视频…');
            video.preload = 'metadata';
            resetBufferedUI();

            if (quality.loader === 'mse') {
                armSourceWatchdog();
                startMsePlayback(quality, true, startTime);
                wakeControls();
                return;
            }

            setVideoCrossOriginForQuality(quality);
            video.src = quality.src;
            video.load();
            armSourceWatchdog();
            ensureBitrateDetection();
        }

        if (video.ended) {
            try { video.currentTime = 0; } catch { /* 忽略无法定位的情况 */ }
        }

        playVideo();
        wakeControls();
    }

    function togglePlay() {
        if (!state.ready) return;

        const video = els.video;

        if (!state.started) {
            startPlayback();
            return;
        }

        if (video.paused || video.ended) {
            startPlayback();
        } else {
            video.pause();
        }
    }

    function isTimeBuffered(time) {
        const buffered = els.video.buffered;
        for (let index = 0; index < buffered.length; index += 1) {
            if (time >= buffered.start(index) - 0.05 && time < buffered.end(index) - 0.15) {
                return true;
            }
        }
        return false;
    }

    function holdCurrentFrameAsPoster() {
        const video = els.video;
        if (!video.videoWidth || !video.videoHeight || video.readyState < 2) return;

        try {
            const scale = Math.min(1, 1280 / video.videoWidth);
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            const context = canvas.getContext('2d');
            if (!context) return;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            els.video.poster = canvas.toDataURL('image/jpeg', .82);
            state.seekPosterActive = true;
        } catch { /* 无法取得画面时保留原封面 */ }
    }

    function restorePrimaryPoster() {
        if (!state.seekPosterActive) return;

        state.seekPosterActive = false;
        if (state.coverPoster) els.video.poster = state.coverPoster;
        else els.video.removeAttribute('poster');
    }

    function seekPlaybackTo(time) {
        const video = els.video;
        if (!Number.isFinite(video.duration) || video.duration <= 0) return;

        const target = Math.max(0, Math.min(time, video.duration));
        const quality = state.qualities[state.activeQuality];
        if (state.started && quality?.loader === 'mse' && !isTimeBuffered(target)) {
            const shouldContinue = !video.paused || state.loading;
            holdCurrentFrameAsPoster();
            resetBufferedUI();
            armSourceWatchdog();
            try { video.pause(); } catch { /* 忽略暂停失败 */ }
            startMsePlayback(quality, shouldContinue, target);
            wakeControls();
            return;
        }

        try { video.currentTime = target; } catch { /* 忽略无法定位的情况 */ }
    }

    function seekBy(seconds) {
        seekPlaybackTo(els.video.currentTime + seconds);
    }

    function changeVolume(delta) {
        const video = els.video;
        video.muted = false;
        video.volume = Math.min(1, Math.max(0, video.volume + delta));
    }

    function toggleMute() {
        const video = els.video;

        if (video.muted || video.volume === 0) {
            if (video.volume === 0) video.volume = 0.5;
            video.muted = false;
        } else {
            video.muted = true;
        }
    }

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if (els.player.requestFullscreen) {
                await els.player.requestFullscreen();
            } else if (els.player.webkitRequestFullscreen) {
                els.player.webkitRequestFullscreen();
            }
        } catch {
            /* 浏览器拒绝全屏时不打断播放 */
        }
    }

    function updateFullscreenUI() {
        const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);

        els.player.dataset.fullscreen = String(active);
        els.fullscreenToggle.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
    }

    function switchSource(index) {
        const group = state.sources[index];
        if (!group) return;

        closeMenus();
        if (index === state.activeSource && state.ready) return;

        if (getSourceRole(group.source) === 'direct') {
            for (const qualityIndex of group.indices) {
                const quality = state.qualities[qualityIndex];
                if (quality?.directSrc) quality.src = quality.directSrc;
            }
        }

        state.usingMirror = false;
        state.activeSource = index;
        renderSourceMenu();
        switchQuality(group.indices[0]);
    }

    function switchQuality(index) {
        const next = state.qualities[index];
        if (!next) return;

        closeMenus();
        if (index === state.activeQuality && state.ready) return;

        const video = els.video;
        const resumeTime = video.currentTime || 0;
        const wasPlaying = !video.paused && !video.ended;
        const wasInError = !state.ready;

        state.activeQuality = index;
        state.usingMirror = false;
        els.qualityLabel.textContent = next.label;
        renderQualityMenu();
        resetBufferedUI();
        ensureBitrateDetection();
        stopMsePlayback();

        if (wasInError) {
            els.playerMessage.hidden = true;
            els.playerMessageCode.hidden = true;
            delete els.player.dataset.errorCode;
            state.ready = true;
            els.player.dataset.ready = 'true';
            state.started = false;
            els.player.dataset.started = 'false';
            startPlayback(resumeTime);
            return;
        }

        if (!state.started) return;

        if (next.loader === 'mse') {
            showLoading('正在加载视频…');
            armSourceWatchdog();
            startMsePlayback(next, wasPlaying, resumeTime);
            wakeControls();
            return;
        }

        video.addEventListener('loadedmetadata', () => {
            try {
                video.currentTime = Math.min(resumeTime, video.duration || resumeTime);
            } catch {
                /* 忽略无法定位的情况 */
            }

            if (wasPlaying) video.play().catch(() => {});
        }, { once: true });

        showLoading('正在加载视频…');
        setVideoCrossOriginForQuality(next);
        video.src = next.src;
        video.load();
        armSourceWatchdog();
        wakeControls();
    }

    async function setupVideo(info) {
        const cover = resolveUrl(info.cover);
        state.coverPoster = cover;
        state.seekPosterActive = false;
        if (cover) els.video.poster = cover;
        else els.video.removeAttribute('poster');

        state.qualities = resolveQualities(info);
        for (const quality of state.qualities) {
            if (getSourceRole(quality.source) !== 'direct' || !/^https?:\/\//i.test(quality.src)) continue;
            quality.directSrc = quality.src;
            if (quality.src.startsWith('https://github.com/')) {
                quality.mirrorSrc = `https://gh-proxy.com/${quality.src}`;
                const releaseMatch = quality.src.match(/^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/([^/]+)\/([^/?#]+)/);
                if (releaseMatch) {
                    const tag = decodeURIComponent(releaseMatch[1]);
                    const asset = decodeURIComponent(releaseMatch[2]);
                    quality.probeSrc = resolveUrl(`/api/github-release?tag=${encodeURIComponent(tag)}&asset=${encodeURIComponent(asset)}`);
                }
            }
        }
        state.sources = groupQualitiesBySource(state.qualities, info);

        if (!state.qualities.length) {
            showPlayerError('没有可用的视频地址', 'info.json 中缺少 video 或 url 字段。', '104');
            return;
        }

        state.activeSource = 0;
        state.activeQuality = 0;
        state.usingMirror = false;
        clearSourceWatchdog();
        renderSourceMenu();
        els.qualityLabel.textContent = state.qualities[0].label;
        renderQualityMenu();

        if (info.awaitQualityDiscovery) await refreshDiscoveredQualities(info);
        if (state.info !== info) return;

        state.ready = true;
        els.player.dataset.ready = 'true';
        delete els.player.dataset.errorCode;
        els.playerMessage.hidden = true;
        hideLoading();
        updateTimeUI();

        if (!info.awaitQualityDiscovery) refreshDiscoveredQualities(info);
        if (state.autoplay) startPlayback();
    }

    async function boot() {
        renderSpeedMenu();
        syncAutoplayToggle();
        els.video.loop = state.loop;
        syncLoopToggle();

        if (!videoId) {
            els.videoTitle.textContent = '未指定视频';
            showPlayerError('缺少视频编号', '请访问 /video/1，或在地址末尾加上 #video=1。', '103');
            return;
        }

        try {
            const response = await fetch(infoUrl, { cache: 'no-store' });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const info = await response.json();
            if (!info || typeof info !== 'object') {
                throw new Error('info.json 的内容不是对象');
            }

            state.collectionInfo = info;
            state.parts = normalizeParts(info);
            const activePart = state.parts.find(part => part.vid === requestedVid) || state.parts[0] || null;
            state.activeVid = activePart ? activePart.vid : videoId;
            state.info = activePart ? mergePartInfo(info, activePart) : info;
            renderInfo(info);
            renderPartsUI();
            if (requestedVid && activePart && activePart.vid !== requestedVid) updatePartUrl(activePart.vid);
            await setupVideo(state.info);
        } catch (error) {
            els.videoTitle.textContent = '读取视频信息失败';

            if (location.protocol === 'file:') {
                showPlayerError('本地直接打开无法读取 info.json', '请用 preview.cmd 或 server.mjs 启动本地服务器后访问 /video/1，或者部署到 GitHub Pages。', '102');
            } else {
                showPlayerError('无法读取视频信息', `请确认 ${infoUrl.pathname} 存在且内容为有效的 JSON。${error.message ? `（${error.message}）` : ''}`, '101');
            }

            console.warn('读取视频信息失败：', error);
        }
    }

    // ---------------------------------------------------------
    // 视频元素事件
    // ---------------------------------------------------------
    els.video.addEventListener('loadedmetadata', () => {
        els.seek.disabled = false;
        els.video.playbackRate = state.rate;
        updateTimeUI();
    });

    els.video.addEventListener('timeupdate', updateTimeUI);
    els.video.addEventListener('durationchange', updateTimeUI);
    els.video.addEventListener('progress', updateBufferedUI);
    els.video.addEventListener('volumechange', updateVolumeUI);

    els.video.addEventListener('play', () => {
        els.player.dataset.playing = 'true';
        els.playToggle.setAttribute('aria-label', '暂停');
        startProgressLoop();
        wakeControls();
    });

    els.video.addEventListener('pause', () => {
        els.player.dataset.playing = 'false';
        els.playToggle.setAttribute('aria-label', '播放');
        els.player.classList.remove('controls-hidden');
        clearTimeout(state.hideTimer);
        stopProgressLoop();
    });

    els.video.addEventListener('ended', () => {
        els.player.dataset.playing = 'false';
        els.playToggle.setAttribute('aria-label', '播放');
        els.player.classList.remove('controls-hidden');
        stopProgressLoop();
    });

    els.video.addEventListener('waiting', () => {
        if (!state.ready || els.video.paused) return;
        showLoading('正在缓冲…');
        if (!state.fallbackTimer && els.sourceFallback.hidden && !mseState.active) armSourceWatchdog();
    });

    els.video.addEventListener('playing', () => {
        hideLoading();
        clearSourceWatchdog();
        startProgressLoop();
        wakeControls();
    });

    els.video.addEventListener('canplay', () => {
        if (state.ready) hideLoading();
    });

    els.video.addEventListener('error', () => {
        const code = els.video.error ? els.video.error.code : 0;
        const quality = state.qualities[state.activeQuality];
        const sourceText = quality
            ? `当前来源：${getSourceBadge(quality.source)} ${quality.label}。`
            : '';
        const errorCode = String(code || 0);
        const detail = code === 4
            ? `当前浏览器无法播放这个视频（格式不支持或地址不可用）。${sourceText}`
            : `请检查视频地址或网络连接。${sourceText}`;
        console.error('[播放器] 视频加载失败', { code: errorCode, source: quality?.src, error: els.video.error });
        handleSourceFailure('视频加载失败', detail, errorCode);
    });

    // ---------------------------------------------------------
    // 播放器交互
    // ---------------------------------------------------------
    els.bigPlay.addEventListener('click', togglePlay);
    els.playToggle.addEventListener('click', togglePlay);
    els.video.addEventListener('click', togglePlay);

    els.seek.addEventListener('pointerdown', () => {
        state.seeking = true;
    });

    els.seek.addEventListener('input', () => {
        const total = els.video.duration;
        if (!Number.isFinite(total) || total <= 0) return;

        state.seeking = true;
        const ratio = Number(els.seek.value) / SEEK_MAX;
        state.pendingSeek = ratio * total;
        setSeekStyleProperty('--progress', ratio.toFixed(5));
        els.currentTime.textContent = formatTime(ratio * total);
        els.seek.setAttribute('aria-valuetext', `${formatTime(ratio * total)} / ${formatTime(total)}`);
        updateBufferedUI();
    });

    function commitSeek() {
        if (!state.seeking) return;

        state.seeking = false;

        if (state.pendingSeek !== null) {
            const target = state.pendingSeek;
            state.pendingSeek = null;
            seekPlaybackTo(target);
        }

        updateTimeUI();
    }

    els.seek.addEventListener('change', commitSeek);
    els.seek.addEventListener('pointerup', commitSeek);
    els.seek.addEventListener('pointercancel', commitSeek);
    window.addEventListener('pointerup', commitSeek);

    els.volume.addEventListener('input', () => {
        const value = Number(els.volume.value);
        els.video.volume = value;
        els.video.muted = value === 0;
    });

    els.muteToggle.addEventListener('click', toggleMute);
    els.fullscreenToggle.addEventListener('click', toggleFullscreen);

    els.player.addEventListener('contextmenu', event => {
        event.preventDefault();
        if (!els.shortcutsDialog.hidden) return;
        closeMenus();

        const rect = els.player.getBoundingClientRect();
        els.contextMenu.hidden = false;

        const maxLeft = Math.max(8, rect.width - els.contextMenu.offsetWidth - 8);
        const maxTop = Math.max(8, rect.height - els.contextMenu.offsetHeight - 8);
        els.contextMenu.style.left = `${Math.min(Math.max(8, event.clientX - rect.left), maxLeft)}px`;
        els.contextMenu.style.top = `${Math.min(Math.max(8, event.clientY - rect.top), maxTop)}px`;

        wakeControls();
    });

    els.contextStats.addEventListener('click', () => {
        closeMenus();
        showStats();
    });

    els.contextShortcuts.addEventListener('click', openShortcutsDialog);

    els.contextHistory.addEventListener('click', () => {
        closeMenus();
    });

    els.shortcutsClose.addEventListener('click', closeShortcutsDialog);

    els.shortcutsDialog.addEventListener('click', event => {
        if (event.target === els.shortcutsDialog) closeShortcutsDialog();
    });

    els.statsClose.addEventListener('click', hideStats);

    els.speedToggle.addEventListener('click', () => {
        toggleMenu(els.speedMenu, els.speedToggle);
        wakeControls();
    });

    els.qualityToggle.addEventListener('click', () => {
        toggleMenu(els.qualityMenu, els.qualityToggle);
        wakeControls();
    });

    els.partsToggle.addEventListener('click', () => {
        toggleMenu(els.partsMenu, els.partsToggle);
        wakeControls();
    });

    els.settingsToggle.addEventListener('click', () => {
        toggleMenu(els.settingsMenu, els.settingsToggle);
        wakeControls();
    });

    els.autoplayToggle.addEventListener('click', () => {
        setAutoplay(!state.autoplay);
        closeMenus();
        wakeControls();
    });

    els.loopToggle.addEventListener('click', () => {
        setLoop(!state.loop);
        closeMenus();
        wakeControls();
    });

    els.speedMenu.addEventListener('click', event => {
        const button = event.target.closest('button[data-speed]');
        if (!button) return;

        setSpeed(Number(button.dataset.speed));
        closeMenus();
        wakeControls();
    });

    els.qualityMenu.addEventListener('click', event => {
        const button = event.target.closest('button[data-quality]');
        if (!button) return;

        switchQuality(Number(button.dataset.quality));
        wakeControls();
    });

    els.partsMenu.addEventListener('click', event => {
        const button = event.target.closest('button[data-part-vid]');
        if (!button) return;
        switchPart(button.dataset.partVid);
    });

    els.partsList.addEventListener('click', event => {
        const button = event.target.closest('button[data-part-vid]');
        if (!button) return;
        switchPart(button.dataset.partVid);
    });

    els.sourceOptions.addEventListener('click', event => {
        const button = event.target.closest('button[data-source-index]');
        if (!button) return;

        switchSource(Number(button.dataset.sourceIndex));
        wakeControls();
    });

    document.addEventListener('click', event => {
        if (!(event.target instanceof Element) || !event.target.closest('.menu-anchor')) {
            closeMenus();
        }
    });

    document.addEventListener('fullscreenchange', updateFullscreenUI);
    document.addEventListener('webkitfullscreenchange', updateFullscreenUI);

    els.player.addEventListener('pointermove', wakeControls);
    els.player.addEventListener('pointerdown', wakeControls);

    els.playerRetry.addEventListener('click', retryPlayback);
    els.sourceFallbackButton.addEventListener('click', runSourceFallback);

    // ---------------------------------------------------------
    // 键盘快捷键
    // ---------------------------------------------------------
    document.addEventListener('keydown', event => {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

        if (event.key === 'Escape') {
            closeMenus();
            hideStats();
            closeShortcutsDialog();
            return;
        }

        if (!els.shortcutsDialog.hidden) return;

        if (!state.ready) return;

        const target = event.target;
        if (target instanceof Element && target.closest('input, select, textarea, [contenteditable="true"]')) {
            return;
        }

        const onButton = target instanceof Element && Boolean(target.closest('button, a, [role="button"]'));
        let handled = true;

        switch (event.key) {
            case ' ':
            case 'Spacebar':
                /* 焦点在按钮上时沿用按钮自身的空格行为 */
                if (onButton) return;
                togglePlay();
                break;
            case 'k':
            case 'K':
                togglePlay();
                break;
            case 'ArrowLeft':
                seekBy(-5);
                break;
            case 'ArrowRight':
                seekBy(5);
                break;
            case 'ArrowUp':
                changeVolume(0.05);
                break;
            case 'ArrowDown':
                changeVolume(-0.05);
                break;
            case 'm':
            case 'M':
                toggleMute();
                break;
            case 'f':
            case 'F':
                toggleFullscreen();
                break;
            default:
                handled = false;
        }

        if (handled) {
            event.preventDefault();
            wakeControls();
        }
    });

    window.addEventListener('hashchange', () => {
        const nextId = (new URLSearchParams(location.hash.slice(1)).get('video') || '').trim();
        const nextVid = (new URLSearchParams(location.hash.slice(1)).get('vid') || '').trim();
        if (nextId !== videoId || (nextVid && nextVid !== state.activeVid)) location.reload();
    });

    setupPlayerVersion();
    boot();
})();
