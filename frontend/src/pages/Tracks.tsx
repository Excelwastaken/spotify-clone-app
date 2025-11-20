import { useEffect, useState, useMemo } from 'react';
import { api, Track, extractTrackId } from '@/lib/api';
import { usePlayer } from '@/contexts/PlayerContext';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { TrackCard } from '@/components/TrackCard';
import { Pagination } from '@/components/Pagination';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Search, X, TrendingUp, Play, Pause } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

const Tracks = () => {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [topTracks, setTopTracks] = useState<Track[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingTopTracks, setIsLoadingTopTracks] = useState(true);
  const [activeTab, setActiveTab] = useState('all');
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit] = useState(20);
  
  const { playTrack } = usePlayer();
  const { isConnected, playUri, loadHistory, setTracksList, currentTrackId, isPlaying, pause } = useSpotifyPlayer();
  const { toast } = useToast();

  useEffect(() => {
    loadTopTracks();
  }, []);

  useEffect(() => {
    if (activeTab === 'all') {
      loadTracks();
    }
  }, [currentPage, searchQuery, selectedGenre, activeTab]);

  const loadTracks = async () => {
    try {
      setIsLoading(true);
      // Передаем searchQuery как query параметр, selectedGenre как genre
      const response = await api.getTracks(
        currentPage, 
        limit, 
        searchQuery || undefined, 
        selectedGenre || undefined
      );
      const tracksData = response.tracks || [];
      setTracks(tracksData);
      setTotalPages(response.pagination.totalPages);
      setTotal(response.pagination.total);
      
      // Update tracks list in context for "Next" button navigation
      const tracksWithSpotify = tracksData
        .filter((track) => track.spotify_url)
        .map((track) => ({
          id: track.id || '',
          spotifyUrl: track.spotify_url!,
          title: track.title,
          artist: track.artist,
        }));
      setTracksList(tracksWithSpotify);
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load tracks from server',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadTopTracks = async () => {
    try {
      const data = await api.getPopularTracks();
      // Take only first 15 tracks and make them fixed
      setTopTracks((data || []).slice(0, 15));
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load top tracks',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingTopTracks(false);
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
    // fallback to local audio player
    playTrack(track);
    try { await api.recordListen(trackIdStr as any); } catch {}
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
    setCurrentPage(1); // Reset to first page
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearSearch = () => {
    setSearchQuery('');
    setCurrentPage(1);
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setCurrentPage(1); // Reset to first page when searching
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
        <h1 className="text-3xl font-bold text-white">All Tracks</h1>
      </div>

      {/* Top Tracks Section - Compact Horizontal Scroll */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <TrendingUp className="h-5 w-5 text-[#1DB954]" />
          <h2 className="text-xl font-semibold text-white">Top Tracks</h2>
        </div>
        {isLoadingTopTracks ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-[#1DB954]" />
          </div>
        ) : topTracks.length > 0 ? (
          <div className="overflow-x-auto pb-4 -mx-6 px-6">
            <div className="flex gap-3 min-w-max">
              {topTracks.map((track) => {
                const trackIdStr = extractTrackId(track) || '';
                const isActive = currentTrackId === trackIdStr;
                const isCurrentlyPlaying = isActive && isPlaying;
                return (
                  <div
                    key={trackIdStr || Math.random()}
                    className="flex-shrink-0 w-[180px] group relative rounded-lg bg-[#181818] hover:bg-[#282828] p-3 transition-all duration-200 cursor-pointer"
                  >
                    {/* Compact Album Cover */}
                    <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-md bg-[#333] shadow-lg">
                      {track.album_cover || (track as any).albumCover ? (
                        <img
                          src={track.album_cover || (track as any).albumCover}
                          alt={track.title}
                          className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex items-center justify-center w-full h-full text-muted-foreground">
                          <span className="text-3xl">🎵</span>
                        </div>
                      )}

                      {/* Play Button Overlay */}
                      <div className={cn(
                        "absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200",
                        isActive && "opacity-100"
                      )}>
                        <Button
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCurrentlyPlaying && pause) {
                              pause();
                            } else {
                              handlePlay(track);
                            }
                          }}
                          className={cn(
                            "h-12 w-12 rounded-full shadow-2xl transition-all duration-200",
                            isActive
                              ? "bg-[#1DB954] hover:bg-[#1ed760] hover:scale-110"
                              : "bg-[#1DB954] hover:bg-[#1ed760] hover:scale-110"
                          )}
                        >
                          {isCurrentlyPlaying ? (
                            <Pause className="h-5 w-5 text-black ml-0.5" />
                          ) : (
                            <Play className="h-5 w-5 text-black ml-1" />
                          )}
                        </Button>
                      </div>

                      {/* Active indicator */}
                      {isActive && (
                        <div className="absolute top-2 right-2">
                          <div className="h-2 w-2 rounded-full bg-[#1DB954] animate-pulse" />
                        </div>
                      )}
                    </div>

                    {/* Compact Track Info */}
                    <div className="min-w-0">
                      <h3 className={cn(
                        "font-semibold text-sm truncate mb-1 text-white",
                        isActive && "text-[#1DB954]"
                      )}>
                        {track.title}
                      </h3>
                      <p className="text-xs text-[#b3b3b3] truncate">{track.artist}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="text-center py-6">
            <p className="text-[#b3b3b3] text-sm">
              No top tracks available yet.
            </p>
          </div>
        )}
      </div>

      {/* Search Bar */}
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-[#b3b3b3]" />
        <Input
          type="text"
          placeholder="Search by title, artist, or genre..."
          value={searchQuery}
          onChange={(e) => handleSearchChange(e.target.value)}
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
          <TabsTrigger value="all">All Tracks</TabsTrigger>
          <TabsTrigger value="artists">Artists</TabsTrigger>
          <TabsTrigger value="genres">Genres</TabsTrigger>
        </TabsList>

        <TabsContent value="all" className="mt-0">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
            </div>
          ) : (
            <>
              <div className="mb-4 text-sm text-[#b3b3b3]">
                Showing {tracks.length} of {total} tracks
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {tracks.map((track) => {
                  const trackIdStr = extractTrackId(track) || '';
                  const isActive = currentTrackId === trackIdStr;
                  const isCurrentlyPlaying = isActive && isPlaying;
                  return (
                    <TrackCard 
                      key={track.id || trackIdStr} 
                      track={track} 
                      onPlay={handlePlay}
                      onPause={pause}
                      isCurrentlyPlaying={isCurrentlyPlaying}
                      isActive={isActive}
                    />
                  );
                })}
              </div>
              {tracks.length === 0 && (
                <p className="text-center text-[#b3b3b3] mt-12">
                  {searchQuery ? `No tracks found for "${searchQuery}"` : 'No tracks available'}
                </p>
              )}
              {totalPages > 1 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              )}
            </>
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

export default Tracks;
