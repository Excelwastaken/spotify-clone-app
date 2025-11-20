import { useEffect, useState } from 'react';
import { api, HistoryItem, Track, extractTrackId } from '@/lib/api';
import { TrackCard } from '@/components/TrackCard';
import { usePlayer } from '@/contexts/PlayerContext';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Clock } from 'lucide-react';

const History = () => {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { playTrack } = usePlayer();
  const { isConnected, playUri, currentTrackId, isPlaying, pause } = useSpotifyPlayer();
  const { toast } = useToast();

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const data = await api.getHistory();
      // Убеждаемся, что data - это массив
      setHistory(Array.isArray(data) ? data : []);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load history',
        variant: 'destructive',
      });
      // В случае ошибки устанавливаем пустой массив
      setHistory([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePlay = async (track: Track) => {
    const url = (track as any).spotify_url || (track as any).spotifyUrl || track.spotify_url;
    const trackIdStr = extractTrackId(track) || '';
    
    if (url && isConnected) {
      try {
        const trackInfo = {
          id: trackIdStr,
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
    try { await api.recordListen(trackIdStr as any); } catch {}
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  };

  // Convert HistoryItem to Track format
  const historyTracks: Track[] = (history || []).map((item) => ({
    id: item.track_id || item._id,
    title: item.track_info?.title || 'Unknown',
    artist: item.track_info?.artist || 'Unknown Artist',
    genres: item.track_info?.genres || [],
    spotify_url: item.track_info?.spotify_url,
    album_cover: item.track_info?.album_cover,
  }));

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
      </div>
    );
  }

  return (
    <div className="p-6 pb-32 md:pb-24 text-white">
      <h1 className="text-3xl font-bold mb-6 text-white">Listening History</h1>
      
      {history.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="h-24 w-24 rounded-full bg-[#181818] flex items-center justify-center mb-6">
            <Clock className="h-12 w-12 text-[#b3b3b3]" />
          </div>
          <h2 className="text-2xl font-semibold text-white mb-2">No listening history yet</h2>
          <p className="text-[#b3b3b3] text-center max-w-md">
            Start playing tracks to see your listening history here. Your recently played tracks will appear in this section.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {historyTracks.map((track, index) => {
            const trackIdStr = extractTrackId(track) || '';
            const isActive = currentTrackId === trackIdStr;
            const isCurrentlyPlaying = isActive && isPlaying;
            const historyItem = history[index];
            return (
              <div key={trackIdStr || track.id || index} className="relative">
                <TrackCard 
                  track={track} 
                  onPlay={handlePlay}
                  onPause={pause}
                  isCurrentlyPlaying={isCurrentlyPlaying}
                  isActive={isActive}
                />
                {historyItem && historyItem.timestamp && (
                  <div className="absolute top-2 right-2 flex items-center gap-1 text-xs text-[#b3b3b3] bg-[#121212]/80 backdrop-blur-sm px-2 py-1 rounded">
                    <Clock className="h-3 w-3" />
                    {formatDate(historyItem.timestamp)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default History;
