export interface HistoryTrack {
  artist: string;
  track: string;
  album?: string;
  videoId: string;
  duration?: number;
}

export class YTMusic {
  private config: any = {};
  private cookies: string = '';

  async initialize(options: { cookies?: string, config?: any }) {
    this.cookies = options.cookies || '';

    // Clean cookies if they are wrapped in extra quotes
    if ((this.cookies.startsWith('"') && this.cookies.endsWith('"')) ||
      (this.cookies.startsWith("'") && this.cookies.endsWith("'"))
    ) {
      this.cookies = this.cookies.slice(1, -1);
    }

    if (options.config) {
      this.config = options.config;
      return;
    }

    const response = await fetch('https://music.youtube.com/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cookie': this.cookies,
      }
    });

    const html = await response.text();

    // Improved ytcfg extraction
    // 1. Look for ytcfg.set({...})
    const setConfigs = html.match(/ytcfg\.set\((\{.*?\})\);/g) || [];
    for (const match of setConfigs) {
      try {
        const jsonMatch = match.match(/ytcfg\.set\((\{.*?\})\);/);
        if (jsonMatch) {
          Object.assign(this.config, JSON.parse(jsonMatch[1]));
        }
      } catch (e) { }
    }

    // 2. Look for individual ytcfg.set('KEY', value)
    const keyConfigs = html.match(/ytcfg\.set\(['"](.+?)['"],\s*(.+?)\);/g) || [];
    for (const match of keyConfigs) {
      try {
        const parts = match.match(/ytcfg\.set\(['"](.+?)['"],\s*(.+?)\);/);
        if (parts) {
          const key = parts[1];
          let value = parts[2];
          if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
            value = value.slice(1, -1);
          } else if (value === 'true') {
            (value as any) = true;
          } else if (value === 'false') {
            (value as any) = false;
          } else if (!isNaN(Number(value))) {
            (value as any) = Number(value);
          }
          this.config[key] = value;
        }
      } catch (e) { }
    }

    if (!this.config.INNERTUBE_API_KEY) {
      console.warn('Could not find INNERTUBE_API_KEY in ytcfg. Initialization might be incomplete.');
    }
  }

  getConfig() {
    return this.config;
  }

  async constructRequest(endpoint: string, body: any) {
    const apiKey = this.config.INNERTUBE_API_KEY;
    const clientName = this.config.INNERTUBE_CLIENT_NAME || 'WEB_REMIX';
    const clientVersion = this.config.INNERTUBE_CLIENT_VERSION || '1.20240501.01.00';
    const origin = 'https://music.youtube.com';

    const url = `https://music.youtube.com/youtubei/v1/${endpoint}?key=${apiKey}&alt=json`;

    const headers: any = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Content-Type': 'application/json',
      'X-YouTube-Client-Name': this.config.INNERTUBE_CONTEXT_CLIENT_NAME || '67',
      'X-YouTube-Client-Version': clientVersion,
      'X-YouTube-Page-CL': this.config.PAGE_CL || '',
      'X-YouTube-Page-Label': this.config.PAGE_BUILD_LABEL || '',
      'X-Goog-Visitor-Id': this.config.VISITOR_DATA || '',
      'X-Goog-AuthUser': '0',
      'Origin': origin,
      'Referer': `${origin}/`,
      'cookie': this.cookies,
    };

    // Try to add SAPISIDHASH for authentication
    try {
      const sapisidMatch = this.cookies.match(/SAPISID=([^;]+)/);
      if (sapisidMatch) {
        const sapisid = sapisidMatch[1];
        const timestamp = Math.floor(Date.now() / 1000);
        const msg = `${timestamp} ${sapisid} ${origin}`;
        const encoder = new TextEncoder();
        const data = encoder.encode(msg);
        const hashBuffer = await crypto.subtle.digest('SHA-1', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        headers['Authorization'] = `SAPISIDHASH ${timestamp}_${hashHex}`;
        console.log('SAPISIDHASH generated');
      } else {
        console.log('SAPISID cookie not found');
      }
    } catch (e) {
      console.warn('Failed to generate SAPISIDHASH:', e);
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        context: {
          client: {
            clientName: clientName,
            clientVersion: clientVersion,
            hl: this.config.HL || 'en',
            gl: this.config.GL || 'US',
            utcOffsetMinutes: -new Date().getTimezoneOffset(),
          },
          user: {
            enableSafetyMode: false,
          }
        },
        ...body
      })
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`YT Music API error (${response.status}): ${errorText}`);
    }

    return response.json();
  }
}

export class YTMusicScrobbler extends YTMusic {
  constructor() {
    super();
  }

  async getHistory(): Promise<HistoryTrack[]> {
    console.log('Fetching history from Innertube...');
    const data: any = await this.constructRequest('browse', {
      browseId: 'FEmusic_history',
    });

    const tracks: HistoryTrack[] = [];

    try {
      const contents = data.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents;

      // Check if we are prompted to sign in
      const serviceTrackingParams = data.responseContext?.serviceTrackingParams;
      const loggedInParam = serviceTrackingParams?.find((p: any) => p.service === 'GFEEDBACK')?.params?.find((k: any) => k.key === 'logged_in');
      console.log('Logged in param:', loggedInParam?.value);

      if (loggedInParam && loggedInParam.value === '0') {
        console.error('YT Music says: NOT LOGGED IN. Please check your cookies.');
      }

      if (!contents) {
        return [];
      }

      console.log(`Found ${contents.length} sections in history`);

      for (let i = 0; i < contents.length; i++) {
        const section = contents[i];
        // The shelf can be directly on the section or inside itemSectionRenderer
        const shelf = section.musicShelfRenderer || section.itemSectionRenderer?.contents?.[0]?.musicShelfRenderer;
        const items = shelf?.contents;

        if (!items) {
          continue;
        }

        for (const item of items) {
          const renderer = item.musicResponsiveListItemRenderer;
          if (!renderer) continue;

          const videoId = renderer.playlistItemData?.videoId;
          const flexColumns = renderer.flexColumns;
          if (!videoId || !flexColumns) continue;

          const track = flexColumns[0].musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;

          // YT Music history columns:
          // Col 0: Title
          // Col 1: Artist, Album, Views (Runs)
          // Col 2: Duration (if present)
          const artistRuns = flexColumns[1].musicResponsiveListItemFlexColumnRenderer?.text?.runs;
          const artist = artistRuns?.[0]?.text;
          const album = artistRuns?.[2]?.text;

          // Try to find duration in columns
          let durationSeconds = 240; // Default fallback (4 mins)
          for (const col of flexColumns) {
            const text = col.musicResponsiveListItemFlexColumnRenderer?.text?.runs?.[0]?.text;
            if (text && text.includes(':') && /^\d+:\d+(:\d+)?$/.test(text)) {
              const parts = text.split(':').map(Number);
              if (parts.length === 2) durationSeconds = parts[0] * 60 + parts[1];
              if (parts.length === 3) durationSeconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
              break;
            }
          }

          if (track && artist) {
            tracks.push({
              track,
              artist,
              album,
              videoId,
              duration: durationSeconds
            });
          }
        }
      }
    } catch (e) {
      console.error('Error parsing YT Music history:', e);
    }

    return tracks;
  }
}

