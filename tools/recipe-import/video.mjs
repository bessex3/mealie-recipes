import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const api = 'https://api.scrapecreators.com';
const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const string = value => typeof value === 'string' && value.trim() ? value : undefined;

function safeUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {}
}

export function videoTarget(value) {
  const url = new URL(value);
  if (!safeUrl(value) || url.port) throw new Error('Use a public HTTPS video URL.');
  if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) {
    const id = url.hostname === 'youtu.be' ? url.pathname.slice(1) :
      url.pathname === '/watch' ? url.searchParams.get('v') : /^\/shorts\/([^/]+)\/?$/.exec(url.pathname)?.[1];
    if (/^[\w-]{11}$/.test(id || '')) return { platform: 'youtube', url: 'https://www.youtube.com/watch?v=' + id };
  }
  if (['www.tiktok.com', 'tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) &&
      (/^\/@[^/]+\/video\/\d+\/?$/.test(url.pathname) ||
       (['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) && /^\/[\w-]+\/?$/.test(url.pathname)))) {
    return { platform: 'tiktok', url: url.origin + url.pathname };
  }
  throw new Error('Provide a YouTube video, YouTube Short, or TikTok video URL.');
}

function transcriptFrom(data) {
  return string(data?.transcript_only_text) || string(data?.transcript) ||
    (Array.isArray(data?.transcript) ? string(data.transcript.map(item => item?.text || '').join(' ')) : undefined);
}

export function summarizeVideo(target, details, captions) {
  const post = details.aweme_detail;
  const author = post?.author;
  const description = string(details.description) || string(post?.desc);
  const links = [
    ...(Array.isArray(details.descriptionLinks) ? details.descriptionLinks : [])
      .map(link => typeof link === 'string' ? link : link?.url ?? link?.href ?? link?.link),
    ...(description?.match(/https:\/\/[^\s<>"']+/g) || []).map(link => link.replace(/[.,;)\]]+$/, ''))
  ].map(safeUrl).filter(Boolean);
  const covers = [details.thumbnail, ...['cover', 'origin_cover', 'dynamic_cover']
    .flatMap(key => post?.video?.[key]?.url_list || [])].map(safeUrl).filter(Boolean);
  return {
    ...target,
    title: string(details.title),
    creator: string(details.channel?.title) || string(author?.nickname) || string(author?.unique_id),
    creatorUrl: safeUrl(details.channel?.url) ||
      (string(author?.unique_id) && 'https://www.tiktok.com/@' + encodeURIComponent(author.unique_id)),
    description,
    linkCandidates: [...new Set(links)],
    photoCandidates: [...new Set(covers)].map(url => ({ url, kind: 'video cover', reuse: 'unverified' })),
    chapters: details.chapters,
    transcript: transcriptFrom(captions) || transcriptFrom(details),
    timestampedTranscript: Array.isArray(captions?.transcript) ? captions.transcript : undefined
  };
}

export async function collectVideo(input, { key = process.env.SCRAPECREATORS_API_KEY, fetcher = fetch } = {}) {
  const target = videoTarget(input);
  if (!key?.trim()) throw new Error('Bind SCRAPECREATORS_API_KEY before running video intake.');
  const calls = [];
  async function get(path, extra = {}) {
    const url = new URL(path, api);
    url.search = new URLSearchParams({ url: target.url, ...extra });
    const call = { endpoint: path, charged: null, remaining: null };
    calls.push(call);
    try {
      const response = await fetcher(url, { headers: { 'x-api-key': key, Accept: 'application/json' },
        redirect: 'error', signal: AbortSignal.timeout(30_000) });
      call.httpStatus = response.status;
      const data = await response.json();
      call.charged = integer(data?.credits_charged) ?? (data?.cached === true ? 0 : null);
      call.remaining = integer(data?.credits_remaining);
      if (response.ok && data && data.success !== false && !data.error) return data;
    } catch {
      // The API may have accepted the request before a transport failure.
    }
    return undefined;
  }
  const youtube = target.platform === 'youtube';
  const details = await get(youtube ? '/v1/youtube/video' : '/v2/tiktok/video',
    youtube ? {} : { get_transcript: 'true' });
  const captions = details && youtube && !transcriptFrom(details)
    ? await get('/v1/youtube/video/transcript') : undefined;
  const evidence = details && summarizeVideo(target, details, captions);
  if (evidence) evidence.status = evidence.transcript ? 'ready' : 'transcript-unavailable';
  return {
    evidence, details, captions, calls,
    credits: { consumed: calls.every(call => call.charged !== null)
      ? calls.reduce((sum, call) => sum + call.charged, 0) : null,
    remaining: calls.at(-1)?.remaining ?? null }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [, , url, out] = process.argv;
    if (!url || !out) throw new Error('Usage: node video.mjs <video-url> <new-output-directory>');
    if (!process.env.SCRAPECREATORS_API_KEY?.trim()) throw new Error('Bind SCRAPECREATORS_API_KEY before running video intake.');
    videoTarget(url);
    await mkdir(out, { mode: 0o700 });
    const result = await collectVideo(url);
    await writeFile(join(out, 'video-intake.json'), JSON.stringify(result, null, 2) + '\n', { mode: 0o600 });
    console.log(JSON.stringify({ result: result.evidence?.status || 'retrieval-failed',
      credits: result.credits, calls: result.calls }));
    if (!result.evidence?.transcript) process.exitCode = 2;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
