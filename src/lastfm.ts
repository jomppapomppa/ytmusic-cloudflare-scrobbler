import md5 from 'md5';

export interface ScrobbleTrack {
  artist: string;
  track: string;
  album?: string;
  timestamp: number;
}

export class LastFM {
  private apiUrl = 'https://ws.audioscrobbler.com/2.0/';

  constructor(
    private apiKey: string,
    private apiSecret: string,
    private sessionKey: string
  ) {}

  private generateSignature(params: Record<string, string>): string {
    const sortedKeys = Object.keys(params)
      .filter(key => key !== 'format' && key !== 'callback')
      .sort();
    let signature = '';
    for (const key of sortedKeys) {
      signature += key + params[key];
    }
    signature += this.apiSecret;
    return md5(signature);
  }

  async scrobble(tracks: ScrobbleTrack[]): Promise<any> {
    if (tracks.length === 0) return;

    // Last.fm allows up to 50 tracks per batch
    // If we have more than 50, we should chunk them
    const chunkSize = 50;
    for (let i = 0; i < tracks.length; i += chunkSize) {
      const chunk = tracks.slice(i, i + chunkSize);
      const params: Record<string, string> = {
        method: 'track.scrobble',
        api_key: this.apiKey,
        sk: this.sessionKey,
        format: 'json',
      };

      for (let j = 0; j < chunk.length; j++) {
        const t = chunk[j];
        params[`artist[${j}]`] = t.artist;
        params[`track[${j}]`] = t.track;
        params[`timestamp[${j}]`] = t.timestamp.toString();
        if (t.album) {
          params[`album[${j}]`] = t.album;
        }
      }

      const api_sig = this.generateSignature(params);
      const body = new URLSearchParams({ ...params, api_sig });

      const response = await fetch(this.apiUrl, {
        method: 'POST',
        body: body,
      });

      if (!response.ok) {
        const error = await response.text();
        console.error(`Last.fm Batch Scrobble Error (Chunk ${i / chunkSize}):`, error);
      } else {
        console.log(`Successfully scrobbled batch of ${chunk.length} tracks`);
      }
    }
  }

  async updateNowPlaying(track: ScrobbleTrack): Promise<any> {
    const params: Record<string, string> = {
      method: 'track.updateNowPlaying',
      api_key: this.apiKey,
      sk: this.sessionKey,
      artist: track.artist,
      track: track.track,
      format: 'json',
    };

    if (track.album) {
      params.album = track.album;
    }

    const api_sig = this.generateSignature(params);
    const body = new URLSearchParams({ ...params, api_sig });

    const response = await fetch(this.apiUrl, {
      method: 'POST',
      body: body,
    });

    if (!response.ok) {
      const error = await response.text();
      console.error('Last.fm Now Playing Error:', error);
    }
  }
}
