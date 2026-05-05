import { describe, it, expect, vi, beforeEach } from 'vitest';
import { YTMusic, YTMusicScrobbler } from './ytmusic';

describe('YTMusic Client', () => {
  let yt: YTMusic;

  beforeEach(() => {
    yt = new YTMusic();
    vi.stubGlobal('fetch', vi.fn());
  });

  describe('initialize', () => {
    it('extracts ytcfg from HTML homepage', async () => {
      const mockHtml = `
        <html>
          <script>
            ytcfg.set({
              "INNERTUBE_API_KEY": "test-api-key",
              "INNERTUBE_CLIENT_VERSION": "1.2.3"
            });
            ytcfg.set("HL", "en-GB");
          </script>
        </html>
      `;

      vi.mocked(fetch).mockResolvedValue({
        status: 200,
        text: () => Promise.resolve(mockHtml),
      } as any);

      await yt.initialize({ cookies: 'SID=abc; SAPISID=def;' });

      expect((yt as any).config.INNERTUBE_API_KEY).toBe('test-api-key');
      expect((yt as any).config.HL).toBe('en-GB');
      expect((yt as any).cookies).toBe('SID=abc; SAPISID=def;');
    });

    it('initializes with pre-existing config', async () => {
      const mockConfig = { INNERTUBE_API_KEY: 'cached-key' };
      await yt.initialize({ config: mockConfig });
      expect((yt as any).config.INNERTUBE_API_KEY).toBe('cached-key');
      expect(fetch).not.toHaveBeenCalled();
    });

    it('trims extra quotes from cookies', async () => {
      vi.mocked(fetch).mockResolvedValue({
        status: 200,
        text: () => Promise.resolve(''),
      } as any);

      await yt.initialize({ cookies: '"quoted-cookie"' });
      expect((yt as any).cookies).toBe('quoted-cookie');

      await yt.initialize({ cookies: "'single-quoted-cookie'" });
      expect((yt as any).cookies).toBe('single-quoted-cookie');
    });
  });

  describe('constructRequest', () => {
    it('sends correct headers and context', async () => {
      (yt as any).config = {
        INNERTUBE_API_KEY: 'api-key',
        INNERTUBE_CLIENT_NAME: 'WEB_REMIX',
        INNERTUBE_CLIENT_VERSION: '1.2.3',
      };
      (yt as any).cookies = 'SAPISID=my-sapisid;';

      vi.mocked(fetch).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      } as any);

      await yt.constructRequest('test-endpoint', { foo: 'bar' });

      const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
      
      expect(url).toContain('test-endpoint');
      expect(url).toContain('key=api-key');
      
      const headers = init.headers as any;
      expect(headers['X-YouTube-Client-Name']).toBe('67');
      expect(headers['cookie']).toBe('SAPISID=my-sapisid;');
      expect(headers['Authorization']).toContain('SAPISIDHASH');

      const body = JSON.parse(init.body as string);
      expect(body.foo).toBe('bar');
      expect(body.context.client.clientName).toBe('WEB_REMIX');
    });
  });
});

describe('YTMusicScrobbler', () => {
  it('parses history items correctly', async () => {
    const scrobbler = new YTMusicScrobbler();
    
    // Mock constructRequest directly to avoid fetch complexity
    vi.spyOn(scrobbler, 'constructRequest').mockResolvedValue({
      contents: {
        singleColumnBrowseResultsRenderer: {
          tabs: [{
            tabRenderer: {
              content: {
                sectionListRenderer: {
                  contents: [{
                    musicShelfRenderer: {
                      contents: [{
                        musicResponsiveListItemRenderer: {
                          playlistItemData: { videoId: 'vid1' },
                          flexColumns: [
                            {
                              musicResponsiveListItemFlexColumnRenderer: {
                                text: { runs: [{ text: 'Song Name' }] }
                              }
                            },
                            {
                              musicResponsiveListItemFlexColumnRenderer: {
                                text: { runs: [{ text: 'Artist Name' }, {}, { text: 'Album Name' }] }
                              }
                            },
                            {
                              musicResponsiveListItemFlexColumnRenderer: {
                                text: { runs: [{ text: '3:45' }] }
                              }
                            }
                          ]
                        }
                      }]
                    }
                  }]
                }
              }
            }
          }]
        }
      },
      responseContext: {}
    });

    const history = await scrobbler.getHistory();
    
    expect(history).toHaveLength(1);
    expect(history[0]).toEqual({
      track: 'Song Name',
      artist: 'Artist Name',
      album: 'Album Name',
      videoId: 'vid1',
      duration: 225 // 3*60 + 45
    });
  });
});
