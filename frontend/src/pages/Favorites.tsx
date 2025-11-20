import { useEffect, useState, useMemo } from 'react';
import { api, FavoriteItem, Track } from '@/lib/api';
import { usePlayer } from '@/contexts/PlayerContext';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { TrackCard } from '@/components/TrackCard';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Search, X, Heart } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const Favorites = () => {
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const { playTrack } = usePlayer();
  const { isConnected, playUri, loadHistory, setTracksList, currentTrackId, isPlaying, pause } = useSpotifyPlayer();
  const { toast } = useToast();

  useEffect(() => {
    loadFavorites();
  }, []);

  const loadFavorites = async () => {
    try {
      const data = await api.getFavorites();
      setFavorites(data || []);
      // Update tracks list in context for "Next" button navigation
      const tracksWithSpotify = (data || [])
        .filter((item) => item.track_info?.spotify_url)
        .map((item) => ({
          id: item.track_id || item._id,
          spotifyUrl: item.track_info.spotify_url!,
          title: item.track_info.title,
          artist: item.track_info.artist,
        }));
      setTracksList(tracksWithSpotify);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load favorites from server',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  // Convert FavoriteItem to Track format
  const tracks: Track[] = useMemo(() => {
    return favorites.map((item) => ({
      id: item.track_id || item._id,
      title: item.track_info.title,
      artist: item.track_info.artist,
      genres: item.track_info.genres || [],
      album_cover: item.track_info.album_cover,
      spotify_url: item.track_info.spotify_url,
      duration_sec: item.track_info.duration_sec,
    }));
  }, [favorites]);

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
    // fallback to local audio player
    playTrack(track);
    try { await api.recordListen(track.id as any); } catch {}
  };

  // Extract unique artists and genres
  const { artists, genres } = useMemo(() => {
    const artistSet = new Set<string>();
    const genreSet = new Set<string>();
    
    tracks.forEach((track) => {
      if (track.artist) {
        artistSet.add(track.artist);
      }
      if (track.genres) {
        track.genres.forEach((genre) => genreSet.add(genre));
      }
    });

    return {
      artists: Array.from(artistSet).sort(),
      genres: Array.from(genreSet).sort(),
    };
  }, [tracks]);

  // Filter tracks based on selected artist, genre, or search query
  const filteredTracks = useMemo(() => {
    let filtered = tracks;

    // Filter by selected artist
    if (selectedArtist) {
      filtered = filtered.filter((track) => track.artist === selectedArtist);
    }

    // Filter by selected genre
    if (selectedGenre) {
      filtered = filtered.filter((track) => track.genres?.includes(selectedGenre));
    }

    // Filter by search query (title, artist, or genre)
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter((track) => {
        const titleMatch = track.title.toLowerCase().includes(query);
        const artistMatch = track.artist.toLowerCase().includes(query);
        const genreMatch = track.genres?.some((genre) => genre.toLowerCase().includes(query));
        return titleMatch || artistMatch || genreMatch;
      });
    }

    return filtered;
  }, [tracks, selectedArtist, selectedGenre, searchQuery]);

  // Update tracks list in context when filtered tracks change
  useEffect(() => {
    const tracksWithSpotify = filteredTracks
      .filter((track) => track.spotify_url)
      .map((track) => ({
        id: track.id || '',
        spotifyUrl: track.spotify_url!,
        title: track.title,
        artist: track.artist,
      }));
    setTracksList(tracksWithSpotify);
  }, [filteredTracks, setTracksList]);

  const handleTabChange = (value: string) => {
    setActiveTab(value);
    setSelectedArtist(null);
    setSelectedGenre(null);
    setSearchQuery(''); // Clear search when switching tabs
  };

  const clearSearch = () => {
    setSearchQuery('');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
      </div>
    );
  }

  return (
    <div className="p-6 pb-32 md:pb-24 text-white">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-3xl font-bold flex items-center gap-2 text-white">
          <Heart className="h-8 w-8 text-[#1DB954] fill-[#1DB954]" />
          Favorites
        </h1>
      </div>

      {/* Search Bar */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#b3b3b3]" />
        <Input
          type="text"
          placeholder="Search by title, artist, or genre..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10 pr-10 bg-[#2a2a2a] border-[#404040] text-white placeholder:text-[#b3b3b3] focus:border-[#1DB954]"
        />
        {searchQuery && (
          <Button
            variant="ghost"
            size="icon"
            onClick={clearSearch}
            className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {searchQuery && (
        <div className="mb-4 text-sm text-[#b3b3b3]">
          Found {filteredTracks.length} {filteredTracks.length === 1 ? 'track' : 'tracks'} for "{searchQuery}"
        </div>
      )}
      
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-6">
          <TabsTrigger value="all">All Favorites</TabsTrigger>
          <TabsTrigger value="artists">Artists</TabsTrigger>
          <TabsTrigger value="genres">Genres</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-0">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTracks.map((track) => {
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
          {filteredTracks.length === 0 && (
            <p className="text-center text-[#b3b3b3] mt-12">
              {searchQuery ? `No tracks found for "${searchQuery}"` : 'No favorite tracks yet'}
            </p>
          )}
        </TabsContent>

        <TabsContent value="artists" className="mt-0">
          {selectedArtist ? (
            <div>
              <div className="flex items-center gap-4 mb-6">
                <Button
                  variant="ghost"
                  onClick={() => setSelectedArtist(null)}
                  className="mb-0"
                >
                  ← Back to Artists
                </Button>
                <h2 className="text-2xl font-semibold">{selectedArtist}</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTracks.map((track) => {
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
              {filteredTracks.length === 0 && (
                <p className="text-center text-[#b3b3b3] mt-12">
                  {searchQuery ? `No tracks by ${selectedArtist} matching "${searchQuery}"` : `No tracks by ${selectedArtist}`}
                </p>
              )}
            </div>
          ) : (
            <div>
              {searchQuery && (
                <div className="mb-4 text-sm text-[#b3b3b3]">
                  Filtering artists by "{searchQuery}"
                </div>
              )}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {artists
                  .filter((artist) => {
                    if (!searchQuery.trim()) return true;
                    return artist.toLowerCase().includes(searchQuery.toLowerCase());
                  })
                  .map((artist) => {
                    const artistTracks = tracks.filter((t) => t.artist === artist);
                    return (
                      <Card
                        key={artist}
                        className="p-4 hover:shadow-md transition-smooth cursor-pointer bg-[#181818] border-[#282828] hover:bg-[#282828]"
                        onClick={() => setSelectedArtist(artist)}
                      >
                        <h3 className="font-semibold text-base truncate mb-2 text-white">{artist}</h3>
                        <p className="text-sm text-[#b3b3b3]">
                          {artistTracks.length} {artistTracks.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </Card>
                    );
                  })}
              </div>
              {artists.filter((artist) => {
                if (!searchQuery.trim()) return true;
                return artist.toLowerCase().includes(searchQuery.toLowerCase());
              }).length === 0 && (
                <p className="text-center text-[#b3b3b3] mt-12">
                  {searchQuery ? `No artists found for "${searchQuery}"` : 'No artists available'}
                </p>
              )}
            </div>
          )}
        </TabsContent>

        <TabsContent value="genres" className="mt-0">
          {selectedGenre ? (
            <div>
              <div className="flex items-center gap-4 mb-6">
                <Button
                  variant="ghost"
                  onClick={() => setSelectedGenre(null)}
                  className="mb-0"
                >
                  ← Back to Genres
                </Button>
                <Badge variant="secondary" className="text-lg px-3 py-1">
                  {selectedGenre}
                </Badge>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredTracks.map((track) => {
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
              {filteredTracks.length === 0 && (
                <p className="text-center text-[#b3b3b3] mt-12">
                  {searchQuery ? `No tracks in ${selectedGenre} genre matching "${searchQuery}"` : `No tracks in ${selectedGenre} genre`}
                </p>
              )}
            </div>
          ) : (
            <div>
              {searchQuery && (
                <div className="mb-4 text-sm text-[#b3b3b3]">
                  Filtering genres by "{searchQuery}"
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                {genres
                  .filter((genre) => {
                    if (!searchQuery.trim()) return true;
                    return genre.toLowerCase().includes(searchQuery.toLowerCase());
                  })
                  .map((genre) => {
                    const genreTracks = tracks.filter((t) => t.genres?.includes(genre));
                    return (
                      <Card
                        key={genre}
                        className="p-4 hover:shadow-md transition-smooth cursor-pointer min-w-[150px] bg-[#181818] border-[#282828] hover:bg-[#282828]"
                        onClick={() => setSelectedGenre(genre)}
                      >
                        <Badge variant="secondary" className="text-base mb-2 bg-[#2a2a2a] text-white">
                          {genre}
                        </Badge>
                        <p className="text-sm text-[#b3b3b3] mt-2">
                          {genreTracks.length} {genreTracks.length === 1 ? 'track' : 'tracks'}
                        </p>
                      </Card>
                    );
                  })}
              </div>
              {genres.filter((genre) => {
                if (!searchQuery.trim()) return true;
                return genre.toLowerCase().includes(searchQuery.toLowerCase());
              }).length === 0 && (
                <p className="text-center text-[#b3b3b3] mt-12">
                  {searchQuery ? `No genres found for "${searchQuery}"` : 'No genres available'}
                </p>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default Favorites;

