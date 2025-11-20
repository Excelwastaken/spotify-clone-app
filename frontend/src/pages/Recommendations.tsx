import { useEffect, useState } from 'react';
import { api, Track } from '@/lib/api';
import { usePlayer } from '@/contexts/PlayerContext';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { useAuth } from '@/contexts/AuthContext';
import { TrackCard } from '@/components/TrackCard';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Sparkles, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const Recommendations = () => {
  const [personalizedTracks, setPersonalizedTracks] = useState<Track[]>([]);
  const [isLoadingPersonalized, setIsLoadingPersonalized] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const { playTrack } = usePlayer();
  const { isConnected, playUri, loadHistory, currentTrackId, isPlaying, pause } = useSpotifyPlayer();
  const { token, user } = useAuth();
  const { toast } = useToast();

  useEffect(() => {
    loadPersonalizedRecommendations();
  }, [token]);

  const loadPersonalizedRecommendations = async (showLoading = true) => {
    if (showLoading) {
      setIsLoadingPersonalized(true);
    }
    try {
      const userId = user?.id?.toString();
      if (!userId) {
        console.warn('No user id found for recommendations');
        setIsLoadingPersonalized(false);
        return;
      }

      const data = await api.getRecommendations(userId);
      setPersonalizedTracks(data);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load personalized recommendations',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingPersonalized(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadPersonalizedRecommendations(false);
      toast({
        title: 'Success',
        description: 'Recommendations refreshed',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to refresh recommendations',
        variant: 'destructive',
      });
    } finally {
      setIsRefreshing(false);
    }
  };


  const handlePlay = async (track: Track) => {
    const url = (track as any).spotify_url || (track as any).spotifyUrl || track.spotify_url;
    if (url && isConnected) {
      try {
        const trackInfo = {
          id: track.id as string,
          title: track.title,
          artist: track.artist,
        };
        await playUri(url, trackInfo, true);
      } catch (err) {
        toast({
          title: 'Spotify playback failed',
          description: err instanceof Error ? err.message : 'Could not start playback',
          variant: 'destructive',
        });
      }
      return;
    }
    playTrack(track);
    try { await api.recordListen(track.id as any); } catch {}
  };

  if (isLoadingPersonalized) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
      </div>
    );
  }

  return (
    <div className="p-6 pb-32 md:pb-24 text-white">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold text-white">Recommendations</h1>
        <Button
          variant="outline"
          size="icon"
          onClick={handleRefresh}
          disabled={isRefreshing || isLoadingPersonalized}
          className="flex-shrink-0"
          title="Refresh recommendations"
        >
          <RefreshCw className={cn("h-4 w-4", (isRefreshing || isLoadingPersonalized) && "animate-spin")} />
        </Button>
      </div>

      {/* Personalized Recommendations Section */}
      <div>
        <div className="flex items-center gap-3 mb-6">
          <Sparkles className="h-6 w-6 text-[#1DB954]" />
          <h2 className="text-2xl font-semibold text-white">Recommended for You</h2>
        </div>
        {isLoadingPersonalized ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {personalizedTracks.map((track) => {
                const isActive = currentTrackId === (track.id as string);
                const isCurrentlyPlaying = isActive && isPlaying;
                return (
                  <TrackCard 
                    key={track.id} 
                    track={track} 
                    onPlay={handlePlay}
                    onPause={pause}
                    isCurrentlyPlaying={isCurrentlyPlaying}
                    isActive={isActive}
                  />
                );
              })}
            </div>
            {personalizedTracks.length === 0 && (
              <div className="text-center py-12">
                <p className="text-[#b3b3b3]">
                  No personalized recommendations yet. Start listening to tracks to get personalized suggestions!
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Recommendations;
