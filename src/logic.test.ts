import { describe, it, expect } from 'vitest';
import { findNewTracks, calculateScrobbleData } from './index';
import { HistoryTrack } from './ytmusic';

describe('Scrobbler Logic', () => {
  describe('findNewTracks', () => {
    const history: HistoryTrack[] = [
      { videoId: 'A', track: 'Song A', artist: 'Artist', duration: 200 },
      { videoId: 'B', track: 'Song B', artist: 'Artist', duration: 200 },
      { videoId: 'C', track: 'Song C', artist: 'Artist', duration: 200 },
      { videoId: 'D', track: 'Song D', artist: 'Artist', duration: 200 },
    ];

    it('identifies new tracks since last marker', () => {
      const lastIds = ['C', 'D'];
      const result = findNewTracks(history, lastIds);
      expect(result.map(t => t.videoId)).toEqual(['A', 'B']);
    });

    it('handles consecutive plays of the same song', () => {
      const duplicateHistory: HistoryTrack[] = [
        { videoId: 'A', track: 'Song A', artist: 'Artist', duration: 200 },
        { videoId: 'A', track: 'Song A', artist: 'Artist', duration: 200 },
        { videoId: 'B', track: 'Song B', artist: 'Artist', duration: 200 },
      ];
      const lastIds = ['A', 'B']; // Last run ended at the first A and B
      const result = findNewTracks(duplicateHistory, lastIds);
      expect(result).toHaveLength(1);
      expect(result[0].videoId).toBe('A');
    });

    it('returns only the latest track if marker is lost', () => {
      const lastIds = ['Z']; // Not in history
      const result = findNewTracks(history, lastIds);
      expect(result).toHaveLength(1);
      expect(result[0].videoId).toBe('A');
    });
  });

  describe('calculateScrobbleData', () => {
    it('chains timestamps backward correctly', () => {
      const newTracks: HistoryTrack[] = [
        { videoId: 'A', track: 'Song A', artist: 'Artist', duration: 600 }, // Latest (10 min)
        { videoId: 'B', track: 'Song B', artist: 'Artist', duration: 300 }, // Oldest (5 min)
      ];
      const now = 10000;
      const result = calculateScrobbleData(newTracks, now);
      
      // Order should be chronological: B (Oldest) then A (Latest)
      expect(result[0].track).toBe('Song B');
      expect(result[1].track).toBe('Song A');
      
      // A ends at 10000, starts at 9400
      // B ends at 9400, starts at 9100
      expect(result[1].timestamp).toBe(9400); // Latest starts at 9400
      expect(result[0].timestamp).toBe(9100); // Oldest starts at 9100
    });
  });
});
