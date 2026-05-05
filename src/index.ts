import { YTMusicScrobbler, HistoryTrack } from './ytmusic';
import { LastFM, ScrobbleTrack } from './lastfm';

export interface Env {
  YTMUSIC_KV: KVNamespace;
  YTMUSIC_COOKIES: string;
  LASTFM_API_KEY: string;
  LASTFM_API_SECRET: string;
  LASTFM_SESSION_KEY: string;
}

/**
 * Finds tracks in the history that haven't been scrobbled yet by matching the last known sequence.
 */
export function findNewTracks(history: HistoryTrack[], lastScrobbledIds: string[]): HistoryTrack[] {
  let matchIndex = -1;

  if (lastScrobbledIds.length > 0) {
    // Look for the sequence in history, starting from the OLDEST items
    for (let i = history.length - lastScrobbledIds.length; i >= 0; i--) {
      let match = true;
      for (let j = 0; j < lastScrobbledIds.length; j++) {
        if (history[i + j].videoId !== lastScrobbledIds[j]) {
          match = false;
          break;
        }
      }
      if (match) {
        matchIndex = i;
        break; // Found the oldest match, everything before it is new
      }
    }
  }

  if (matchIndex !== -1) {
    return history.slice(0, matchIndex);
  } else {
    // Fallback: scrobble only the most recent if marker not found, or top 5 if first run
    return lastScrobbledIds.length === 0 ? history.slice(0, 5) : history.slice(0, 1);
  }
}

/**
 * Calculates scrobble timestamps by chaining durations backward from a start time.
 */
export function calculateScrobbleData(newTracks: HistoryTrack[], now: number): ScrobbleTrack[] {
  let currentTime = now;
  const scrobbleData: ScrobbleTrack[] = [];

  // newTracks is Latest -> Oldest
  for (let i = 0; i < newTracks.length; i++) {
    const t = newTracks[i];
    const duration = t.duration || 240;
    
    // This track ends at currentTime, so its start timestamp is currentTime - duration
    scrobbleData.push({
      artist: t.artist,
      track: t.track,
      album: t.album,
      timestamp: currentTime - duration,
    });
    
    // The previous track (next in history) must have ended when this one started
    currentTime -= duration;
  }

  // Return chronological order (Oldest -> Newest)
  return scrobbleData.reverse();
}

class Scrobbler {
  private yt = new YTMusicScrobbler();
  private lastfm: LastFM;

  constructor(private env: Env) {
    this.lastfm = new LastFM(env.LASTFM_API_KEY, env.LASTFM_API_SECRET, env.LASTFM_SESSION_KEY);
  }

  async run() {
    console.log('Starting Scrobbler run...');

    this.validateConfig();

    try {
      await this.initializeYT();

      const history = await this.yt.getHistory();
      if (history.length === 0) {
        console.log('No history found or error fetching history');
        return;
      }

      const lastScrobbledIdsJson = await this.env.YTMUSIC_KV.get('last_scrobbled_ids');
      const lastScrobbledIds: string[] = lastScrobbledIdsJson ? JSON.parse(lastScrobbledIdsJson) : [];
      
      const newTracks = findNewTracks(history, lastScrobbledIds);

      if (newTracks.length === 0) {
        console.log('No new tracks to scrobble');
        return;
      }

      console.log(`Found ${newTracks.length} new tracks to scrobble`);

      const now = Math.floor(Date.now() / 1000);
      const scrobbleData = calculateScrobbleData(newTracks, now);

      await this.lastfm.scrobble(scrobbleData);

      const newLastScrobbledIds = history.slice(0, 5).map(t => t.videoId);
      await this.env.YTMUSIC_KV.put('last_scrobbled_ids', JSON.stringify(newLastScrobbledIds));

      console.log('Scrobble run completed successfully');
    } catch (e) {
      console.error('Scrobbler run failed:', e);
    }
  }

  private validateConfig() {
    const missing: string[] = [];
    if (!this.env.YTMUSIC_COOKIES) missing.push('YTMUSIC_COOKIES');
    if (!this.env.LASTFM_API_KEY) missing.push('LASTFM_API_KEY');
    if (!this.env.LASTFM_API_SECRET) missing.push('LASTFM_API_SECRET');
    if (!this.env.LASTFM_SESSION_KEY) missing.push('LASTFM_SESSION_KEY');
    if (!this.env.YTMUSIC_KV) missing.push('YTMUSIC_KV');

    if (missing.length > 0) {
      throw new Error(`Missing configuration: ${missing.join(', ')}`);
    }
  }

  private async initializeYT() {
    console.log(`Initializing YT Music with cookie length: ${this.env.YTMUSIC_COOKIES?.length || 0}`);
    
    const cachedConfig = await this.env.YTMUSIC_KV.get('yt_config');
    if (cachedConfig) {
      console.log('Using cached YT Music config');
      await this.yt.initialize({ 
        cookies: this.env.YTMUSIC_COOKIES, 
        config: JSON.parse(cachedConfig) 
      });
    } else {
      console.log('Fetching fresh YT Music config...');
      await this.yt.initialize({ cookies: this.env.YTMUSIC_COOKIES });
      const config = this.yt.getConfig();
      if (config.INNERTUBE_API_KEY) {
        await this.env.YTMUSIC_KV.put('yt_config', JSON.stringify(config), { expirationTtl: 86400 });
        console.log('Cached fresh YT Music config for 24h');
      }
    }
  }
}

export default {
  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext) {
    const scrobbler = new Scrobbler(env);
    ctx.waitUntil(scrobbler.run());
  },

  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    const url = new URL(request.url);
    if (url.pathname === '/scrobble') {
      const scrobbler = new Scrobbler(env);
      await scrobbler.run();
      return new Response('Scrobbler triggered');
    }
    return new Response('YT Music Scrobbler Worker is running');
  },
};
