import React, { createContext, useContext, useState, useRef, ReactNode } from 'react';
import { Track } from '@/lib/api';

interface PlayerContextType {
  currentTrack: Track | null;
  isPlaying: boolean;
  progress: number;
  duration: number;
  playTrack: (track: Track) => void;
  pause: () => void;
  resume: () => void;
  seek: (time: number) => void;
}

const PlayerContext = createContext<PlayerContextType | undefined>(undefined);

export const PlayerProvider = ({ children }: { children: ReactNode }) => {
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const playTrack = (track: Track) => {
  if (!audioRef.current) {
    audioRef.current = new Audio();
    audioRef.current.addEventListener('timeupdate', () =>
      setProgress(audioRef.current?.currentTime || 0)
    );
    audioRef.current.addEventListener('loadedmetadata', () =>
      setDuration(audioRef.current?.duration || 0)
    );
    audioRef.current.addEventListener('ended', () => setIsPlaying(false));
  }

  const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8080';
  const musicUrl = track.file_path
    ? `${BASE_URL}/${track.file_path.replace(/^\.?\/*/, '')}`
    : `${BASE_URL}/music/default.mp3`;

  audioRef.current.src = musicUrl;
  audioRef.current.play();

  setCurrentTrack(track);
  setIsPlaying(true);
  };


  const pause = () => {
    audioRef.current?.pause();
    setIsPlaying(false);
  };

  const resume = () => {
    audioRef.current?.play();
    setIsPlaying(true);
  };

  const seek = (time: number) => {
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setProgress(time);
    }
  };

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        isPlaying,
        progress,
        duration,
        playTrack,
        pause,
        resume,
        seek,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
};

export const usePlayer = () => {
  const context = useContext(PlayerContext);
  if (context === undefined) {
    throw new Error('usePlayer must be used within a PlayerProvider');
  }
  return context;
};
