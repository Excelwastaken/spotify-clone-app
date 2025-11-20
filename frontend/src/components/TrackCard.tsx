import React, { useState, useEffect } from 'react';
import { Track, api, extractTrackId } from '@/lib/api';
import { Play, Pause, Heart, MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';

interface TrackCardProps {
  track: Track;
  onPlay: (track: Track) => void;
  onPause?: () => void;
  isCurrentlyPlaying?: boolean;
  isActive?: boolean;
}

export const TrackCard = ({ 
  track, 
  onPlay, 
  onPause,
  isCurrentlyPlaying = false,
  isActive = false 
}: TrackCardProps) => {
  const isActiveTrack = isActive || isCurrentlyPlaying;
  const [isFavorite, setIsFavorite] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const { toast } = useToast();
  const trackId = extractTrackId(track);

  // Check if track is favorited
  useEffect(() => {
    if (trackId) {
      api.checkFavorite(trackId)
        .then(setIsFavorite)
        .catch(() => setIsFavorite(false));
    } else {
      setIsFavorite(false);
    }
  }, [trackId]);

  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!trackId || isToggling) return;

    setIsToggling(true);
    try {
      if (isFavorite) {
        await api.removeFavorite(trackId);
        setIsFavorite(false);
        toast({
          title: 'Removed from favorites',
          description: `${track.title} has been removed from your favorites`,
        });
      } else {
        await api.addFavorite(trackId);
        setIsFavorite(true);
        toast({
          title: 'Added to favorites',
          description: `${track.title} has been added to your favorites`,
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

  return (
    <div
      className={cn(
        "group relative rounded-lg bg-[#181818] hover:bg-[#282828] p-4 transition-all duration-200 cursor-pointer",
        isActiveTrack && "bg-[#2a2a2a]"
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Album Cover - Larger like Spotify */}
      <div className="relative mb-4 aspect-square w-full overflow-hidden rounded-md bg-[#333] shadow-lg">
        {track.album_cover || (track as any).albumCover ? (
          <img
            src={track.album_cover || (track as any).albumCover}
            alt={track.title}
            className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex items-center justify-center w-full h-full text-[#b3b3b3]">
            <span className="text-4xl">🎵</span>
          </div>
        )}
        
        {/* Play Button Overlay - Spotify style */}
        <div className={cn(
          "absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200",
          isActiveTrack && "opacity-100"
        )}>
          <Button
            size="icon"
            onClick={(e) => {
              e.stopPropagation();
              if (isCurrentlyPlaying && onPause) {
                onPause();
              } else {
                onPlay(track);
              }
            }}
            className={cn(
              "h-14 w-14 rounded-full shadow-2xl transition-all duration-200",
              isActiveTrack 
                ? "bg-[#1DB954] hover:bg-[#1ed760] hover:scale-110" 
                : "bg-[#1DB954] hover:bg-[#1ed760] hover:scale-110"
            )}
          >
            {isCurrentlyPlaying ? (
              <Pause className="h-6 w-6 text-black ml-0.5" />
            ) : (
              <Play className="h-6 w-6 text-black ml-1" />
            )}
          </Button>
        </div>
        
        {/* Active indicator */}
        {isActiveTrack && (
          <div className="absolute top-2 right-2">
            <div className="h-2 w-2 rounded-full bg-[#1DB954] animate-pulse" />
          </div>
        )}
      </div>

      {/* Track Info */}
      <div className="min-w-0">
        <h3 className={cn(
          "font-semibold text-base truncate mb-1 text-white",
          isActiveTrack && "text-[#1DB954]"
        )}>
          {track.title}
        </h3>
        <p className="text-sm text-[#b3b3b3] truncate mb-2">{track.artist}</p>
        
        {/* Genres - Minimal */}
        {track.genres && track.genres.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {track.genres.slice(0, 2).map((genre, index) => (
              <Badge 
                key={index} 
                variant="secondary" 
                className="text-xs bg-[#2a2a2a] text-[#b3b3b3] border-0"
              >
                {genre}
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Action buttons - Show on hover */}
      <div className={cn(
        "absolute top-4 right-4 flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity",
        isActiveTrack && "opacity-100"
      )}>
        {trackId && (
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleFavorite}
            disabled={isToggling}
            className="h-8 w-8 hover:bg-[#333] text-white"
          >
            <Heart
              className={cn(
                "h-4 w-4 transition-colors",
                isFavorite ? "text-[#1DB954] fill-[#1DB954]" : "text-[#b3b3b3]"
              )}
            />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 hover:bg-[#333] text-[#b3b3b3]"
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};
