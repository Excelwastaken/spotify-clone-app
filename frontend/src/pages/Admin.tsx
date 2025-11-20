import { useState, useEffect } from 'react';
import { api } from '@/lib/api';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { Loader2, Users, Music, History, Heart, Shield, ShieldCheck, User, Edit2, Save, X, Trash2, Plus } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Pagination } from '@/components/Pagination';
import { cn } from '@/lib/utils';

const Admin = () => {
  const [activeTab, setActiveTab] = useState<'stats' | 'users' | 'tracks'>('stats');
  const [stats, setStats] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [tracks, setTracks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [tracksPage, setTracksPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [tracksTotalPages, setTracksTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [tracksTotal, setTracksTotal] = useState(0);
  const [editingTrack, setEditingTrack] = useState<string | null>(null);
  const [isCreatingTrack, setIsCreatingTrack] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [newTrackForm, setNewTrackForm] = useState<any>({
    title: '',
    artist: '',
    album: '',
    genres: '',
    duration_sec: 0,
    album_cover: '',
    spotify_url: '',
  });
  const { toast } = useToast();
  const { user, updateUser } = useAuth();

  useEffect(() => {
    if (activeTab === 'stats') {
      loadStats();
    } else if (activeTab === 'users') {
      loadUsers();
    } else if (activeTab === 'tracks') {
      loadTracks();
    }
  }, [activeTab, currentPage, tracksPage]);

  const loadStats = async () => {
    try {
      setIsLoading(true);
      const data = await api.getAdminStats();
      setStats(data);
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to load statistics',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const loadUsers = async () => {
    try {
      setIsLoadingUsers(true);
      const data = await api.getAdminUsers(currentPage, 20);
      setUsers(data.users);
      setTotalPages(data.pagination.totalPages);
      setTotal(data.pagination.total);
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to load users',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleRoleChange = async (userId: string, newRole: 'user' | 'admin') => {
    try {
      await api.updateUserRole(userId, newRole);
      toast({
        title: 'Success',
        description: 'User role updated successfully',
      });
      loadUsers(); // Reload users
      if (activeTab === 'stats') {
        loadStats(); // Reload stats
      }
      // Если изменили роль текущего пользователя, обновляем профиль
      if (user && userId === user.id) {
        try {
          const profile = await api.getProfile();
          updateUser({
            id: profile.id,
            username: profile.username,
            email: profile.email,
            role: profile.role || 'user',
          });
        } catch (error) {
          console.warn('Failed to reload profile:', error);
        }
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update user role',
        variant: 'destructive',
      });
    }
  };

  const loadTracks = async () => {
    try {
      setIsLoadingTracks(true);
      const data = await api.getTracks(tracksPage, 20);
      setTracks(data.tracks);
      setTracksTotalPages(data.pagination.totalPages);
      setTracksTotal(data.pagination.total);
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to load tracks',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingTracks(false);
    }
  };

  const handleEditTrack = (track: any) => {
    setEditingTrack(track.id);
    setEditForm({
      title: track.title || '',
      artist: track.artist || '',
      album: track.album || '',
      genres: track.genres?.join(', ') || '',
      duration_sec: track.duration_sec || 0,
      album_cover: track.album_cover || '',
      spotify_url: track.spotify_url || '',
    });
  };

  const handleSaveTrack = async (trackId: string) => {
    try {
      const updates: any = {};
      if (editForm.title) updates.title = editForm.title;
      if (editForm.artist) updates.artist = editForm.artist;
      if (editForm.album !== undefined) updates.album = editForm.album;
      if (editForm.genres) {
        updates.genres = editForm.genres.split(',').map((g: string) => g.trim()).filter((g: string) => g);
      }
      if (editForm.duration_sec !== undefined) updates.duration_sec = parseInt(editForm.duration_sec) || 0;
      if (editForm.album_cover !== undefined) updates.album_cover = editForm.album_cover;
      if (editForm.spotify_url !== undefined) updates.spotify_url = editForm.spotify_url;

      await api.updateTrack(trackId, updates);
      toast({
        title: 'Success',
        description: 'Track updated successfully',
      });
      setEditingTrack(null);
      loadTracks();
      if (activeTab === 'stats') {
        loadStats();
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update track',
        variant: 'destructive',
      });
    }
  };

  const handleCancelEdit = () => {
    setEditingTrack(null);
    setEditForm({});
  };

  const handleDeleteTrack = async (trackId: string) => {
    if (!confirm('Are you sure you want to delete this track?')) {
      return;
    }

    try {
      await api.deleteTrack(trackId);
      toast({
        title: 'Success',
        description: 'Track deleted successfully',
      });
      loadTracks();
      if (activeTab === 'stats') {
        loadStats();
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to delete track',
        variant: 'destructive',
      });
    }
  };

  const handleCreateTrack = async () => {
    try {
      if (!newTrackForm.title || !newTrackForm.artist) {
        toast({
          title: 'Error',
          description: 'Title and Artist are required',
          variant: 'destructive',
        });
        return;
      }

      const trackData: any = {
        title: newTrackForm.title,
        artist: newTrackForm.artist,
      };

      if (newTrackForm.album) trackData.album = newTrackForm.album;
      if (newTrackForm.genres) {
        trackData.genres = newTrackForm.genres.split(',').map((g: string) => g.trim()).filter((g: string) => g);
      }
      if (newTrackForm.duration_sec) trackData.duration_sec = parseInt(newTrackForm.duration_sec) || 0;
      if (newTrackForm.album_cover) trackData.album_cover = newTrackForm.album_cover;
      if (newTrackForm.spotify_url) trackData.spotify_url = newTrackForm.spotify_url;

      await api.createTrack(trackData);
      toast({
        title: 'Success',
        description: 'Track created successfully',
      });
      setIsCreatingTrack(false);
      setNewTrackForm({
        title: '',
        artist: '',
        album: '',
        genres: '',
        duration_sec: 0,
        album_cover: '',
        spotify_url: '',
      });
      loadTracks();
      if (activeTab === 'stats') {
        loadStats();
      }
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to create track',
        variant: 'destructive',
      });
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleTracksPageChange = (page: number) => {
    setTracksPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="p-6 pb-32 md:pb-24 text-white">
      <div className="flex items-center gap-3 mb-6">
        <Shield className="h-8 w-8 text-[#1DB954]" />
        <h1 className="text-3xl font-bold text-white">Admin Panel</h1>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-6 border-b border-[#282828]">
        <button
          onClick={() => {
            setActiveTab('stats');
            setCurrentPage(1);
          }}
          className={cn(
            "px-4 py-2 font-medium transition-colors border-b-2",
            activeTab === 'stats'
              ? "border-[#1DB954] text-white"
              : "border-transparent text-[#b3b3b3] hover:text-white"
          )}
        >
          Statistics
        </button>
        <button
          onClick={() => {
            setActiveTab('users');
            setCurrentPage(1);
          }}
          className={cn(
            "px-4 py-2 font-medium transition-colors border-b-2",
            activeTab === 'users'
              ? "border-[#1DB954] text-white"
              : "border-transparent text-[#b3b3b3] hover:text-white"
          )}
        >
          Users
        </button>
        <button
          onClick={() => {
            setActiveTab('tracks');
            setTracksPage(1);
          }}
          className={cn(
            "px-4 py-2 font-medium transition-colors border-b-2",
            activeTab === 'tracks'
              ? "border-[#1DB954] text-white"
              : "border-transparent text-[#b3b3b3] hover:text-white"
          )}
        >
          Tracks
        </button>
      </div>

      {/* Content */}
      {activeTab === 'stats' && (
        <div>
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
            </div>
          ) : stats ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <Card className="bg-[#181818] border-[#282828]">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-[#b3b3b3]">Total Users</CardTitle>
                  <Users className="h-4 w-4 text-[#1DB954]" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.users.total}</div>
                  <p className="text-xs text-[#b3b3b3] mt-1">
                    {stats.users.admins} admins, {stats.users.regular} regular
                  </p>
                </CardContent>
              </Card>

              <Card className="bg-[#181818] border-[#282828]">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-[#b3b3b3]">Tracks</CardTitle>
                  <Music className="h-4 w-4 text-[#1DB954]" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.tracks}</div>
                </CardContent>
              </Card>

              <Card className="bg-[#181818] border-[#282828]">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-[#b3b3b3]">History Records</CardTitle>
                  <History className="h-4 w-4 text-[#1DB954]" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.history}</div>
                </CardContent>
              </Card>

              <Card className="bg-[#181818] border-[#282828]">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium text-[#b3b3b3]">Favorites</CardTitle>
                  <Heart className="h-4 w-4 text-[#1DB954]" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-white">{stats.favorites}</div>
                </CardContent>
              </Card>
            </div>
          ) : null}
        </div>
      )}

      {activeTab === 'users' && (
        <div>
          {isLoadingUsers ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
            </div>
          ) : (
            <>
              <div className="mb-4 text-sm text-[#b3b3b3]">
                Showing {users.length} of {total} users
              </div>
              <div className="space-y-2">
                {users.map((user) => (
                  <Card key={user.id} className="bg-[#181818] border-[#282828]">
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4 flex-1">
                          <div className="h-10 w-10 rounded-full bg-[#1DB954] flex items-center justify-center">
                            {user.role === 'admin' ? (
                              <ShieldCheck className="h-5 w-5 text-white" />
                            ) : (
                              <User className="h-5 w-5 text-white" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold text-white truncate">{user.username || 'No username'}</h3>
                              <Badge
                                variant={user.role === 'admin' ? 'default' : 'secondary'}
                                className={cn(
                                  "text-xs",
                                  user.role === 'admin'
                                    ? "bg-[#1DB954] text-white"
                                    : "bg-[#2a2a2a] text-[#b3b3b3]"
                                )}
                              >
                                {user.role || 'user'}
                              </Badge>
                            </div>
                            <p className="text-sm text-[#b3b3b3] truncate">{user.email}</p>
                          </div>
                        </div>
                        <Select
                          value={user.role || 'user'}
                          onValueChange={(value: 'user' | 'admin') => handleRoleChange(user.id, value)}
                        >
                          <SelectTrigger className="w-[120px] bg-[#2a2a2a] border-[#404040] text-white">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent className="bg-[#181818] border-[#282828]">
                            <SelectItem value="user" className="text-white focus:bg-[#2a2a2a]">
                              User
                            </SelectItem>
                            <SelectItem value="admin" className="text-white focus:bg-[#2a2a2a]">
                              Admin
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              {totalPages > 1 && (
                <Pagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                />
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'tracks' && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <div className="text-sm text-[#b3b3b3]">
              Showing {tracks.length} of {tracksTotal} tracks
            </div>
            <Button
              onClick={() => setIsCreatingTrack(true)}
              className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Track
            </Button>
          </div>

          {isCreatingTrack && (
            <Card className="bg-[#181818] border-[#282828] mb-4">
              <CardContent className="p-4">
                <div className="space-y-4">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-lg font-semibold text-white">Create New Track</h3>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setIsCreatingTrack(false);
                        setNewTrackForm({
                          title: '',
                          artist: '',
                          album: '',
                          genres: '',
                          duration_sec: 0,
                          album_cover: '',
                          spotify_url: '',
                        });
                      }}
                      className="text-[#b3b3b3] hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="new-title" className="text-white">Title *</Label>
                      <Input
                        id="new-title"
                        value={newTrackForm.title}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, title: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="Track title"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-artist" className="text-white">Artist *</Label>
                      <Input
                        id="new-artist"
                        value={newTrackForm.artist}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, artist: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="Artist name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-album" className="text-white">Album</Label>
                      <Input
                        id="new-album"
                        value={newTrackForm.album}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, album: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="Album name"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-duration" className="text-white">Duration (seconds)</Label>
                      <Input
                        id="new-duration"
                        type="number"
                        value={newTrackForm.duration_sec}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, duration_sec: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="0"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-genres" className="text-white">Genres (comma separated)</Label>
                      <Input
                        id="new-genres"
                        value={newTrackForm.genres}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, genres: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="rock, pop, jazz"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="new-album-cover" className="text-white">Album Cover URL</Label>
                      <Input
                        id="new-album-cover"
                        value={newTrackForm.album_cover}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, album_cover: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="https://..."
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="new-spotify-url" className="text-white">Spotify URL</Label>
                      <Input
                        id="new-spotify-url"
                        value={newTrackForm.spotify_url}
                        onChange={(e) => setNewTrackForm({ ...newTrackForm, spotify_url: e.target.value })}
                        className="bg-[#2a2a2a] border-[#404040] text-white"
                        placeholder="spotify:track:..."
                      />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      onClick={handleCreateTrack}
                      className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                    >
                      <Save className="h-4 w-4 mr-2" />
                      Create Track
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => {
                        setIsCreatingTrack(false);
                        setNewTrackForm({
                          title: '',
                          artist: '',
                          album: '',
                          genres: '',
                          duration_sec: 0,
                          album_cover: '',
                          spotify_url: '',
                        });
                      }}
                      className="bg-[#2a2a2a] border-[#404040] text-white hover:bg-[#333]"
                    >
                      <X className="h-4 w-4 mr-2" />
                      Cancel
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {isLoadingTracks ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {tracks.map((track) => (
                  <Card key={track.id} className="bg-[#181818] border-[#282828]">
                    <CardContent className="p-4">
                      {editingTrack === track.id ? (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label htmlFor="title" className="text-white">Title</Label>
                              <Input
                                id="title"
                                value={editForm.title}
                                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="artist" className="text-white">Artist</Label>
                              <Input
                                id="artist"
                                value={editForm.artist}
                                onChange={(e) => setEditForm({ ...editForm, artist: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="album" className="text-white">Album</Label>
                              <Input
                                id="album"
                                value={editForm.album}
                                onChange={(e) => setEditForm({ ...editForm, album: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="duration" className="text-white">Duration (seconds)</Label>
                              <Input
                                id="duration"
                                type="number"
                                value={editForm.duration_sec}
                                onChange={(e) => setEditForm({ ...editForm, duration_sec: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="genres" className="text-white">Genres (comma separated)</Label>
                              <Input
                                id="genres"
                                value={editForm.genres}
                                onChange={(e) => setEditForm({ ...editForm, genres: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                                placeholder="rock, pop, jazz"
                              />
                            </div>
                            <div className="space-y-2">
                              <Label htmlFor="album_cover" className="text-white">Album Cover URL</Label>
                              <Input
                                id="album_cover"
                                value={editForm.album_cover}
                                onChange={(e) => setEditForm({ ...editForm, album_cover: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                            <div className="space-y-2 md:col-span-2">
                              <Label htmlFor="spotify_url" className="text-white">Spotify URL</Label>
                              <Input
                                id="spotify_url"
                                value={editForm.spotify_url}
                                onChange={(e) => setEditForm({ ...editForm, spotify_url: e.target.value })}
                                className="bg-[#2a2a2a] border-[#404040] text-white"
                              />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              onClick={() => handleSaveTrack(track.id)}
                              className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                            >
                              <Save className="h-4 w-4 mr-2" />
                              Save
                            </Button>
                            <Button
                              variant="outline"
                              onClick={handleCancelEdit}
                              className="bg-[#2a2a2a] border-[#404040] text-white hover:bg-[#333]"
                            >
                              <X className="h-4 w-4 mr-2" />
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4 flex-1 min-w-0">
                            {track.album_cover && (
                              <img
                                src={track.album_cover}
                                alt={track.title}
                                className="h-16 w-16 rounded object-cover flex-shrink-0"
                              />
                            )}
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold text-white truncate">{track.title}</h3>
                              <p className="text-sm text-[#b3b3b3] truncate">{track.artist}</p>
                              {track.album && (
                                <p className="text-xs text-[#b3b3b3] truncate">{track.album}</p>
                              )}
                              {track.genres && track.genres.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {track.genres.slice(0, 3).map((genre: string, idx: number) => (
                                    <Badge
                                      key={idx}
                                      variant="secondary"
                                      className="text-xs bg-[#2a2a2a] text-[#b3b3b3] border-0"
                                    >
                                      {genre}
                                    </Badge>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditTrack(track)}
                              className="bg-[#2a2a2a] border-[#404040] text-white hover:bg-[#333]"
                            >
                              <Edit2 className="h-4 w-4 mr-2" />
                              Edit
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleDeleteTrack(track.id)}
                              className="bg-red-600/20 border-red-600/50 text-red-400 hover:bg-red-600/30 hover:border-red-600"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
              {tracksTotalPages > 1 && (
                <Pagination
                  currentPage={tracksPage}
                  totalPages={tracksTotalPages}
                  onPageChange={handleTracksPageChange}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default Admin;

