import { describe, it, expect, vi, beforeEach } from 'vitest';
import worker from './index';
import { YTMusicScrobbler } from './ytmusic';
import { LastFM } from './lastfm';

// Mock KV
const mockKV = {
  get: vi.fn(),
  put: vi.fn(),
};

// Mock Env
const mockEnv = {
  YTMUSIC_KV: mockKV,
  YTMUSIC_COOKIES: 'mock_cookies',
  LASTFM_API_KEY: 'key',
  LASTFM_API_SECRET: 'secret',
  LASTFM_SESSION_KEY: 'session',
} as any;

// Mock ExecutionContext
const mockCtx = {
  waitUntil: vi.fn(),
} as any;

// Mock the external API dependencies
vi.mock('./ytmusic', () => {
  const YTMusicScrobbler = vi.fn().mockImplementation(function() {
    return {
      initialize: vi.fn().mockResolvedValue(undefined),
      getConfig: vi.fn().mockReturnValue({ INNERTUBE_API_KEY: 'mock-key' }),
      getHistory: vi.fn().mockResolvedValue([
        { videoId: 'new1', track: 'Track 1', artist: 'Artist 1', duration: 300 },
        { videoId: 'old1', track: 'Track 0', artist: 'Artist 0', duration: 300 },
      ]),
    };
  });
  return { YTMusicScrobbler };
});

vi.mock('./lastfm', () => {
  const LastFM = vi.fn().mockImplementation(function() {
    return {
      scrobble: vi.fn().mockResolvedValue({}),
    };
  });
  return { LastFM };
});

describe('Worker Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('responds with status message on root path', async () => {
    const request = new Request('http://example.com/');
    const response = await worker.fetch(request, mockEnv, mockCtx);
    expect(await response.text()).toContain('is running');
  });

  it('performs a scrobble run on /scrobble', async () => {
    // Set up a marker in the mock KV
    mockKV.get.mockResolvedValueOnce(JSON.stringify(['old1']));

    const request = new Request('http://example.com/scrobble');
    const response = await worker.fetch(request, mockEnv, mockCtx);
    
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('Scrobbler triggered');
    
    // Check if KV was updated with the new sequence
    expect(mockKV.put).toHaveBeenCalledWith('last_scrobbled_ids', expect.stringContaining('new1'));
  });

  it('caches YT Music config if not present', async () => {
    mockKV.get.mockResolvedValue(null); // No config, no marker

    const request = new Request('http://example.com/scrobble');
    await worker.fetch(request, mockEnv, mockCtx);

    expect(mockKV.put).toHaveBeenCalledWith('yt_config', expect.stringContaining('mock-key'), expect.any(Object));
  });
});
