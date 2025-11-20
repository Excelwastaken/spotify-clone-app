// Minimal typings for Spotify Web Playback SDK used in this project
// Reference: https://developer.spotify.com/documentation/web-playback-sdk

export {};

declare global {
  namespace Spotify {
    interface PlayerInit {
      name: string;
      getOAuthToken: (cb: (token: string) => void) => void;
      volume?: number;
    }

    interface ReadyEvent {
      device_id: string;
    }

    interface NotReadyEvent {
      device_id: string;
    }

    interface ErrorEvent {
      message: string;
    }

    interface PlaybackState {
      context: {
        uri: string | null;
        metadata: Record<string, unknown>;
      };
      disallows: {
        pausing: boolean;
        peeking_next: boolean;
        peeking_prev: boolean;
        seeking: boolean;
        skipping_next: boolean;
        skipping_prev: boolean;
      };
      paused: boolean;
      position: number;
      repeat_mode: number;
      shuffle: boolean;
      track_window: {
        current_track: Track | null;
        next_tracks: Track[];
        previous_tracks: Track[];
      };
    }

    interface Track {
      album: {
        name: string;
        images: Array<{ url: string; height: number; width: number }>;
      };
      artists: Array<{ name: string; uri: string }>;
      duration_ms: number;
      id: string;
      is_playable: boolean;
      name: string;
      uri: string;
    }

    class Player {
      constructor(options: PlayerInit);
      connect(): Promise<boolean>;
      disconnect(): Promise<void>;
      getCurrentState(): Promise<PlaybackState | null>;
      setVolume(volume: number): Promise<void>;
      addListener(event: 'ready', cb: (event: ReadyEvent) => void): boolean;
      addListener(event: 'not_ready', cb: (event: NotReadyEvent) => void): boolean;
      addListener(event: 'player_state_changed', cb: (state: PlaybackState | null) => void): boolean;
      addListener(
        event: 'initialization_error' | 'authentication_error' | 'account_error',
        cb: (event: ErrorEvent) => void
      ): boolean;
      removeListener(event: string, cb?: (...args: any[]) => void): boolean;
    }
  }
}


