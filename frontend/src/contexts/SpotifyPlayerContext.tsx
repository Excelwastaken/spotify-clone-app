import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { refreshAccessTokenIfNeeded } from '@/lib/spotifyAuth';
import { api, HistoryItem } from '@/lib/api';

type SpotifyPlayer = Spotify.Player;

interface HistoryTrack {
  id: string;
  spotifyUrl: string;
  title: string;
  artist: string;
}

interface TracksListTrack {
  id: string;
  spotifyUrl: string;
  title?: string;
  artist?: string;
}

interface PlaybackSessionTrack {
  id: string;
  spotifyUrl: string;
  title: string;
  artist: string;
}

interface SpotifyContextType {
  isSdkReady: boolean;
  isConnected: boolean;
  deviceId: string | null;
  connectWithToken: (accessToken: string) => Promise<void>;
  disconnect: () => void;
  playUri: (spotifyUriOrUrl: string, trackInfo?: { id?: string; title?: string; artist?: string }, recordInHistory?: boolean) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  setVolume: (volume: number) => Promise<void>;
  // Playback state
  isPlaying: boolean;
  volume: number;
  currentTrack: {
    name: string;
    artist: string;
    album: string;
    image: string;
    duration: number;
  } | null;
  currentTrackId: string | null;
  progress: number;
  duration: number;
  seek: (positionMs: number) => Promise<void>;
  // History navigation
  historyTracks: HistoryTrack[];
  currentHistoryIndex: number;
  loadHistory: () => Promise<void>;
  // Tracks list navigation (for "Next" button)
  tracksList: TracksListTrack[];
  currentTracksListIndex: number;
  setTracksList: (tracks: TracksListTrack[]) => void;
  // Playback session (order of tracks played in current session)
  playbackSession: PlaybackSessionTrack[];
  currentSessionIndex: number;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  hasNext: boolean;
  hasPrevious: boolean;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

const SpotifyPlayerContext = createContext<SpotifyContextType | undefined>(undefined);

function loadSpotifySdk(): Promise<void> {
  return new Promise((resolve) => {
    if (window.Spotify) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.async = true;
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    document.body.appendChild(script);
  });
}

function parseSpotifyUri(input: string): string | null {
  if (!input) return null;
  // Accept forms:
  // - spotify:track:ID
  // - https://open.spotify.com/track/ID
  // - https://open.spotify.com/track/ID?si=...
  if (input.startsWith('spotify:track:')) return input;
  try {
    const url = new URL(input);
    if (url.hostname.includes('open.spotify.com')) {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts[0] === 'track' && parts[1]) {
        return `spotify:track:${parts[1]}`;
      }
    }
  } catch {
    // not a URL, ignore
  }
  return null;
}

export const SpotifyPlayerProvider = ({ children }: { children: ReactNode }) => {
  const [isSdkReady, setIsSdkReady] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTrack, setCurrentTrack] = useState<{
    name: string;
    artist: string;
    album: string;
    image: string;
    duration: number;
  } | null>(null);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.7); // Default volume 70%
  const [historyTracks, setHistoryTracks] = useState<HistoryTrack[]>([]);
  const [currentHistoryIndex, setCurrentHistoryIndex] = useState(-1);
  const [tracksList, setTracksList] = useState<TracksListTrack[]>([]);
  const [currentTracksListIndex, setCurrentTracksListIndex] = useState(-1);
  const [playbackSession, setPlaybackSession] = useState<PlaybackSessionTrack[]>([]);
  const [currentSessionIndex, setCurrentSessionIndex] = useState(-1);
  const playerRef = useRef<SpotifyPlayer | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const progressIntervalRef = useRef<number | null>(null);

  useEffect(() => {
    loadSpotifySdk().then(() => setIsSdkReady(true));
  }, []);

  const connectWithToken = useCallback(async (accessToken: string) => {
    const sanitized = accessToken.trim().replace(/^Bearer\s+/i, '');
    accessTokenRef.current = sanitized;
    localStorage.setItem('spotify_access_token', sanitized);

    if (!window.Spotify) {
      await loadSpotifySdk();
    }

    // Validate token early to surface clear errors
    try {
      const res = await fetch('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${sanitized}` },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || 'Invalid Spotify access token or missing scopes');
      }
    } catch (e) {
      throw e instanceof Error ? e : new Error('Failed to validate Spotify token');
    }

    if (playerRef.current) {
      try {
        await playerRef.current.disconnect();
      } catch {}
    }

    playerRef.current = new window.Spotify!.Player({
      name: 'MusicApp Web Player',
      getOAuthToken: (cb) => {
        if (accessTokenRef.current) cb(accessTokenRef.current);
      },
      volume: 0.7,
    });

    async function transferToThisDevice(targetDeviceId: string, play: boolean) {
      try {
        await callWebApi('/me/player', 'PUT', {
          device_ids: [targetDeviceId],
          play,
        });
      } catch (e) {
        // ignore; subsequent play call may still succeed
        console.warn('Transfer playback failed:', e);
      }
    }

    playerRef.current.addListener('ready', async ({ device_id }) => {
      setDeviceId(device_id);
      setIsConnected(true);
      // Make this web player the active device (don't autostart)
      await transferToThisDevice(device_id, false);
    });
    playerRef.current.addListener('not_ready', () => {
      setIsConnected(false);
    });
    playerRef.current.addListener('initialization_error', ({ message }) => {
      console.error('Spotify init error:', message);
    });
    playerRef.current.addListener('authentication_error', ({ message }) => {
      console.error('Spotify auth error:', message);
      setIsConnected(false);
    });
    playerRef.current.addListener('account_error', ({ message }) => {
      console.error('Spotify account error:', message);
    });
    playerRef.current.addListener('player_state_changed', (state) => {
      if (!state) {
        setIsPlaying(false);
        setCurrentTrack(null);
        setCurrentTrackId(null);
        setProgress(0);
        setDuration(0);
        if (progressIntervalRef.current) {
          clearInterval(progressIntervalRef.current);
          progressIntervalRef.current = null;
        }
        return;
      }
      setIsPlaying(!state.paused);
      if (state.track_window.current_track) {
        const track = state.track_window.current_track;
        setCurrentTrack({
          name: track.name,
          artist: track.artists.map((a) => a.name).join(', '),
          album: track.album.name,
          image: track.album.images[0]?.url || '',
          duration: track.duration_ms,
        });
        setDuration(track.duration_ms);
      }
      setProgress(state.position);
      // Update progress every second
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
      progressIntervalRef.current = window.setInterval(() => {
        if (playerRef.current) {
          playerRef.current.getCurrentState().then((state) => {
            if (state) {
              setProgress(state.position);
            }
          });
        }
      }, 1000);
    });

    const ok = await playerRef.current.connect();
    if (!ok) {
      throw new Error('Failed to connect Spotify player');
    }
    
    // Set initial volume after connection
    if (playerRef.current) {
      try {
        await playerRef.current.setVolume(volume);
      } catch (error) {
        console.error('Failed to set initial volume:', error);
      }
    }
  }, [volume]);

  // Auto-connect if token already stored (with refresh)
  useEffect(() => {
    const autoConnect = async () => {
      const refreshed = await refreshAccessTokenIfNeeded();
      const existing = refreshed || localStorage.getItem('spotify_access_token');
      if (existing && isSdkReady) {
        try {
          await connectWithToken(existing);
          // Load history after connecting
          await loadHistory();
        } catch (e) {
          console.warn('Auto-connect failed:', e);
        }
      }
    };
    if (isSdkReady) {
      autoConnect();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSdkReady]);
  const disconnect = useCallback(() => {
    if (playerRef.current) {
      try {
        playerRef.current.disconnect();
      } catch {}
    }
    if (progressIntervalRef.current) {
      clearInterval(progressIntervalRef.current);
      progressIntervalRef.current = null;
    }
    setIsConnected(false);
    setDeviceId(null);
    setIsPlaying(false);
    setCurrentTrack(null);
    setCurrentTrackId(null);
    setProgress(0);
    setDuration(0);
  }, []);

  async function callWebApi(path: string, method: 'PUT' | 'POST' | 'GET', body?: unknown) {
    const token = accessTokenRef.current || localStorage.getItem('spotify_access_token') || '';
    if (!token) {
      throw new Error('Spotify token is missing. Connect in Profile first.');
    }
    const res = await fetch(`https://api.spotify.com/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `Spotify API error ${res.status}`);
    }
    return res.status !== 204 ? res.json() : null;
  }

  const loadHistory = useCallback(async () => {
    try {
      const history = await api.getHistory();
      const tracks: HistoryTrack[] = history
        .filter((item: HistoryItem) => item.track_info?.spotify_url)
        .map((item: HistoryItem) => ({
          id: item.track_id || item._id,
          spotifyUrl: item.track_info.spotify_url!,
          title: item.track_info.title,
          artist: item.track_info.artist,
        }));
      setHistoryTracks(tracks);
    } catch (error) {
      console.error('Failed to load history:', error);
      setHistoryTracks([]);
    }
  }, []);

  const playUri = useCallback(
    async (spotifyUriOrUrl: string, trackInfo?: { id?: string; title?: string; artist?: string }, recordInHistory: boolean = true) => {
      if (!deviceId) throw new Error('Spotify device is not ready');
      const uri = parseSpotifyUri(spotifyUriOrUrl);
      if (!uri) throw new Error('Invalid spotify_url');
      // Ensure this device is active before play
      try {
        await callWebApi('/me/player', 'PUT', { device_ids: [deviceId], play: false });
      } catch {}
      await callWebApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, 'PUT', {
        uris: [uri],
      });
      
      // Record in history if needed
      if (recordInHistory && trackInfo?.id) {
        try {
          await api.recordListen(trackInfo.id);
          // Reload history after recording
          await loadHistory();
        } catch (error) {
          console.error('Failed to record listen:', error);
        }
      }

      // Update playback session - add track to session in order of playback
      if (trackInfo) {
        // Save current track ID for like button
        if (trackInfo.id) {
          setCurrentTrackId(trackInfo.id);
        }
        
        setPlaybackSession((session) => {
          const newSession = [...session];
          const sessionTrack: PlaybackSessionTrack = {
            id: trackInfo.id || '',
            spotifyUrl: spotifyUriOrUrl,
            title: trackInfo.title || '',
            artist: trackInfo.artist || '',
          };
          // If track is already in session, remove it and add to end
          const existingIndex = newSession.findIndex((t) => {
            const trackUri = parseSpotifyUri(t.spotifyUrl);
            return trackUri === uri;
          });
          if (existingIndex !== -1) {
            newSession.splice(existingIndex, 1);
          }
          newSession.push(sessionTrack);
          setCurrentSessionIndex(newSession.length - 1);
          return newSession;
        });
      }

      // Update current index if track is in tracks list
      setTracksList((tracks) => {
        const index = tracks.findIndex((track) => {
          const trackUri = parseSpotifyUri(track.spotifyUrl);
          return trackUri === uri;
        });
        if (index !== -1) {
          setCurrentTracksListIndex(index);
        }
        return tracks;
      });
    },
    [deviceId, loadHistory]
  );

  const pause = useCallback(async () => {
    if (deviceId) {
      try {
        await callWebApi('/me/player', 'PUT', { device_ids: [deviceId], play: false });
      } catch {}
    }
    await callWebApi('/me/player/pause', 'PUT');
  }, []);

  const resume = useCallback(async () => {
    if (deviceId) {
      try {
        await callWebApi('/me/player', 'PUT', { device_ids: [deviceId], play: false });
      } catch {}
    }
    await callWebApi('/me/player/play', 'PUT');
  }, []);

  const seek = useCallback(
    async (positionMs: number) => {
      if (!deviceId) return;
      await callWebApi(`/me/player/seek?position_ms=${positionMs}`, 'PUT');
      setProgress(positionMs);
    },
    [deviceId]
  );

  const setVolume = useCallback(
    async (newVolume: number) => {
      // Clamp volume between 0 and 1
      const clampedVolume = Math.max(0, Math.min(1, newVolume));
      if (playerRef.current) {
        try {
          await playerRef.current.setVolume(clampedVolume);
          setVolumeState(clampedVolume);
        } catch (error) {
          console.error('Failed to set volume:', error);
        }
      }
    },
    []
  );

  const setTracksListHandler = useCallback((tracks: TracksListTrack[]) => {
    setTracksList(tracks);
    setCurrentTracksListIndex(-1); // Reset index when list changes
  }, []);

  const findCurrentTrackIndex = useCallback(
    (spotifyUri: string): number => {
      return historyTracks.findIndex((track) => {
        const trackUri = parseSpotifyUri(track.spotifyUrl);
        return trackUri === spotifyUri;
      });
    },
    [historyTracks]
  );

  // Update current index when track changes
  useEffect(() => {
    if (currentTrack && playerRef.current) {
      playerRef.current.getCurrentState().then((state) => {
        if (state?.track_window.current_track) {
          const uri = state.track_window.current_track.uri;
          // Update tracks list index
          const tracksListIndex = tracksList.findIndex((track) => {
            const trackUri = parseSpotifyUri(track.spotifyUrl);
            return trackUri === uri;
          });
          if (tracksListIndex !== -1) {
            setCurrentTracksListIndex(tracksListIndex);
          }
          // Update session index
          const sessionIndex = playbackSession.findIndex((track) => {
            const trackUri = parseSpotifyUri(track.spotifyUrl);
            return trackUri === uri;
          });
          if (sessionIndex !== -1) {
            setCurrentSessionIndex(sessionIndex);
          }
        }
      });
    }
  }, [currentTrack, tracksList, playbackSession]);

  const playNext = useCallback(async () => {
    // Next track from tracks list (not history)
    if (currentTracksListIndex >= 0 && currentTracksListIndex < tracksList.length - 1) {
      const nextIndex = currentTracksListIndex + 1;
      const nextTrack = tracksList[nextIndex];
      if (nextTrack) {
        const trackInfo = {
          id: nextTrack.id,
          title: nextTrack.title || '',
          artist: nextTrack.artist || '',
        };
        await playUri(nextTrack.spotifyUrl, trackInfo, true);
        setCurrentTracksListIndex(nextIndex);
      }
    }
  }, [currentTracksListIndex, tracksList, playUri]);

  const playPrevious = useCallback(async () => {
    // Previous track from playback session (order of tracks played)
    if (currentSessionIndex > 0) {
      const prevIndex = currentSessionIndex - 1;
      const prevTrack = playbackSession[prevIndex];
      if (prevTrack) {
        const trackInfo = {
          id: prevTrack.id,
          title: prevTrack.title,
          artist: prevTrack.artist,
        };
        // Play without adding to session (just navigate)
        if (!deviceId) return;
        const uri = parseSpotifyUri(prevTrack.spotifyUrl);
        if (!uri) return;
        try {
          await callWebApi('/me/player', 'PUT', { device_ids: [deviceId], play: false });
        } catch {}
        await callWebApi(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, 'PUT', {
          uris: [uri],
        });
        // Record in history
        if (trackInfo.id) {
          try {
            await api.recordListen(trackInfo.id);
            await loadHistory();
          } catch (error) {
            console.error('Failed to record listen:', error);
          }
        }
        // Update session index without adding to session
        setCurrentSessionIndex(prevIndex);
        // Update tracks list index if needed
        setTracksList((tracks) => {
          const index = tracks.findIndex((track) => {
            const trackUri = parseSpotifyUri(track.spotifyUrl);
            return trackUri === uri;
          });
          if (index !== -1) {
            setCurrentTracksListIndex(index);
          }
          return tracks;
        });
      }
    }
  }, [currentSessionIndex, playbackSession, deviceId, loadHistory]);

  const hasNext = currentTracksListIndex >= 0 && currentTracksListIndex < tracksList.length - 1;
  const hasPrevious = currentSessionIndex > 0;

  useEffect(() => {
    return () => {
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current);
      }
    };
  }, []);

  return (
    <SpotifyPlayerContext.Provider
      value={{
        isSdkReady,
        isConnected,
        deviceId,
        connectWithToken,
        disconnect,
        playUri,
        pause,
        resume,
        setVolume,
        isPlaying,
        currentTrack,
        currentTrackId,
        progress,
        duration,
        volume,
        seek,
        historyTracks,
        currentHistoryIndex,
        loadHistory,
        tracksList,
        currentTracksListIndex,
        setTracksList: setTracksListHandler,
        playbackSession,
        currentSessionIndex,
        playNext,
        playPrevious,
        hasNext,
        hasPrevious,
      }}
    >
      {children}
    </SpotifyPlayerContext.Provider>
  );
};

export const useSpotifyPlayer = () => {
  const ctx = useContext(SpotifyPlayerContext);
  if (!ctx) throw new Error('useSpotifyPlayer must be used within SpotifyPlayerProvider');
  return ctx;
};


