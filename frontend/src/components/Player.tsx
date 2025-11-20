import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { Play, Pause, Music, SkipForward, SkipBack, Heart, Volume2, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useState, useEffect } from 'react';

const formatTime = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const Player = () => {
  const {
    currentTrack,
    currentTrackId,
    isPlaying,
    progress,
    duration,
    volume,
    pause,
    resume,
    seek,
    setVolume,
    isConnected,
    playNext,
    playPrevious,
    hasNext,
    hasPrevious,
  } = useSpotifyPlayer();
  const { toast } = useToast();
  const [isFavorite, setIsFavorite] = useState(false);
  const [isToggling, setIsToggling] = useState(false);

  // Check if current track is favorited
  useEffect(() => {
    if (currentTrackId) {
      api.checkFavorite(currentTrackId)
        .then(setIsFavorite)
        .catch(() => setIsFavorite(false));
    } else {
      setIsFavorite(false);
    }
  }, [currentTrackId]);

  const handleToggleFavorite = async () => {
    if (!currentTrackId || isToggling) return;

    setIsToggling(true);
    try {
      if (isFavorite) {
        await api.removeFavorite(currentTrackId);
        setIsFavorite(false);
        toast({
          title: 'Removed from favorites',
          description: `${currentTrack?.name} has been removed from your favorites`,
        });
      } else {
        await api.addFavorite(currentTrackId);
        setIsFavorite(true);
        toast({
          title: 'Added to favorites',
          description: `${currentTrack?.name} has been added to your favorites`,
        });
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update favorite',
        variant: 'destructive',
      });
    } finally {
      setIsToggling(false);
    }
  };

  if (!currentTrack || !isConnected) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-[#181818] border-t border-[#282828] z-50 pb-16 md:pb-0">
      <div className="max-w-screen-2xl mx-auto px-4 py-3">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="h-12 w-12 bg-muted rounded-md flex items-center justify-center flex-shrink-0 overflow-hidden">
              {currentTrack.image ? (
                <img src={currentTrack.image} alt={currentTrack.name} className="w-full h-full object-cover" />
              ) : (
                <Music className="h-6 w-6 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium text-sm truncate text-white">{currentTrack.name}</p>
              <p className="text-xs text-white/70 truncate">{currentTrack.artist}</p>
            </div>
          </div>

          <div className="flex-1 hidden md:flex flex-col gap-2 max-w-md">
            <Slider
              value={[progress]}
              max={duration || 1}
              step={1000}
              onValueChange={(value) => seek(value[0])}
              className="cursor-pointer"
            />
            <div className="flex justify-between text-xs text-white/70">
              <span>{formatTime(progress)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            <Button
              variant="ghost"
              size="icon"
              onClick={playPrevious}
              disabled={!hasPrevious}
              className="flex-shrink-0 hover:bg-[#2a2a2a] text-white/70"
            >
              <SkipBack className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={isPlaying ? pause : resume}
              className="flex-shrink-0 hover:bg-[#2a2a2a] text-white"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5" />
              ) : (
                <Play className="h-5 w-5" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={playNext}
              disabled={!hasNext}
              className="flex-shrink-0 hover:bg-[#2a2a2a] text-white/70"
            >
              <SkipForward className="h-5 w-5" />
            </Button>
            {currentTrackId && (
              <Button
                variant="ghost"
                size="icon"
                onClick={handleToggleFavorite}
                disabled={isToggling}
                className="flex-shrink-0 hover:bg-[#2a2a2a]"
                title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              >
                <Heart
                  className={`h-5 w-5 ${isFavorite ? 'text-red-500 fill-red-500' : 'text-white/70'}`}
                />
              </Button>
            )}
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  if (volume > 0) {
                    setVolume(0);
                  } else {
                    setVolume(0.7);
                  }
                }}
                className="flex-shrink-0 hover:bg-[#2a2a2a]"
                title={`Volume: ${Math.round(volume * 100)}%`}
              >
                {volume === 0 ? (
                  <VolumeX className="h-5 w-5 text-white/70" />
                ) : (
                  <Volume2 className="h-5 w-5 text-white/70" />
                )}
              </Button>
              <Slider
                value={[volume]}
                max={1}
                min={0}
                step={0.01}
                onValueChange={(value) => setVolume(value[0])}
                className="w-24 cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="md:hidden mt-2">
          <Slider
            value={[progress]}
            max={duration || 1}
            step={1000}
            onValueChange={(value) => seek(value[0])}
            className="cursor-pointer"
          />
          <div className="flex justify-between text-xs text-white/70 mt-1">
            <span>{formatTime(progress)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
