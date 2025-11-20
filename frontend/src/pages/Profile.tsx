import { useAuth } from '@/contexts/AuthContext';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LogOut, Mail, User as UserIcon, Edit2, Save, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useState, useEffect } from 'react';
import { createAuthorizationUrl } from '@/lib/spotifyAuth';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';

const Profile = () => {
  const { user, logout, updateUser } = useAuth();
  const { isSdkReady, isConnected, connectWithToken, disconnect, deviceId } = useSpotifyPlayer();
  const [token, setToken] = useState('');
  const { toast } = useToast();
  
  // Profile editing state
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [originalUsername, setOriginalUsername] = useState('');
  const [originalEmail, setOriginalEmail] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('spotify_access_token') || '';
    if (stored) setToken(stored);
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setIsLoadingProfile(true);
      const profile = await api.getProfile();
      setUsername(profile.username || '');
      setEmail(profile.email || '');
      setOriginalUsername(profile.username || '');
      setOriginalEmail(profile.email || '');
      // Важно сохранить роль при обновлении пользователя!
      updateUser({
        id: profile.id,
        username: profile.username,
        email: profile.email,
        role: profile.role || 'user', // Сохраняем роль из профиля (API всегда возвращает актуальную роль)
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'Failed to load profile',
        variant: 'destructive',
      });
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const handleEdit = () => {
    setIsEditing(true);
  };

  const handleCancel = () => {
    setUsername(originalUsername);
    setEmail(originalEmail);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!username.trim() && !email.trim()) {
      toast({
        title: 'Error',
        description: 'Username or email is required',
        variant: 'destructive',
      });
      return;
    }

    if (username.trim().length > 0 && username.trim().length < 3) {
      toast({
        title: 'Error',
        description: 'Username must be at least 3 characters',
        variant: 'destructive',
      });
      return;
    }

    setIsLoading(true);
    try {
      const updates: { username?: string; email?: string } = {};
      if (username.trim() !== originalUsername) {
        updates.username = username.trim();
      }
      if (email.trim() !== originalEmail) {
        updates.email = email.trim();
      }

      if (Object.keys(updates).length === 0) {
        setIsEditing(false);
        setIsLoading(false);
        return;
      }

      const updated = await api.updateProfile(updates);
      setOriginalUsername(updated.username);
      setOriginalEmail(updated.email);
      updateUser({
        id: updated.id,
        username: updated.username,
        email: updated.email,
        role: updated.role,
      });
      setIsEditing(false);
      toast({
        title: 'Success',
        description: 'Profile updated successfully',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update profile',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoadingProfile) {
    return (
      <div className="p-6 pb-32 md:pb-24 max-w-2xl mx-auto text-white flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="h-8 w-8 border-4 border-[#1DB954] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-[#b3b3b3]">Loading profile...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 pb-32 md:pb-24 max-w-2xl mx-auto text-white">
      <h1 className="text-3xl font-bold mb-6 text-white">Profile</h1>
      
      <Card className="bg-[#181818] border-[#282828]">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="h-16 w-16 bg-[#1DB954] rounded-full flex items-center justify-center">
                <UserIcon className="h-8 w-8 text-white" />
              </div>
              <div>
                <CardTitle className="text-white">Your Account</CardTitle>
                <CardDescription className="text-[#b3b3b3]">Manage your profile settings</CardDescription>
              </div>
            </div>
            {!isEditing && (
              <Button
                variant="outline"
                size="icon"
                onClick={handleEdit}
                className="border-[#404040] hover:bg-[#2a2a2a]"
              >
                <Edit2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Profile Information */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">Profile Information</h3>
              {isEditing && (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancel}
                    disabled={isLoading}
                    className="border-[#404040] hover:bg-[#2a2a2a]"
                  >
                    <X className="h-4 w-4 mr-1" />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSave}
                    disabled={isLoading}
                    className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
                  >
                    <Save className="h-4 w-4 mr-1" />
                    {isLoading ? 'Saving...' : 'Save'}
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-white">Username</Label>
                {isEditing ? (
                  <Input
                    id="username"
                    type="text"
                    placeholder="Enter username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="bg-[#2a2a2a] border-[#404040] text-white placeholder:text-[#b3b3b3] focus:border-[#1DB954]"
                    disabled={isLoading}
                  />
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-[#2a2a2a] rounded-lg">
                    <UserIcon className="h-5 w-5 text-[#b3b3b3]" />
                    <div>
                      <p className="text-sm text-[#b3b3b3]">Username</p>
                      <p className="font-medium text-white">{user?.username || 'Not set'}</p>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email" className="text-white">Email</Label>
                {isEditing ? (
                  <Input
                    id="email"
                    type="email"
                    placeholder="Enter email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-[#2a2a2a] border-[#404040] text-white placeholder:text-[#b3b3b3] focus:border-[#1DB954]"
                    disabled={isLoading}
                  />
                ) : (
                  <div className="flex items-center gap-3 p-3 bg-[#2a2a2a] rounded-lg">
                    <Mail className="h-5 w-5 text-[#b3b3b3]" />
                    <div>
                      <p className="text-sm text-[#b3b3b3]">Email</p>
                      <p className="font-medium text-white">{user?.email || 'Not set'}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Spotify Player Section */}
          <div className="space-y-3 border-t border-[#282828] pt-6">
            <div>
              <CardTitle className="text-lg text-white">Spotify Player</CardTitle>
              <CardDescription className="text-[#b3b3b3]">Connect your Spotify account (Premium required)</CardDescription>
            </div>
            <div>
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    const url = await createAuthorizationUrl();
                    window.location.href = url;
                  } catch (e) {
                    toast({
                      title: 'Failed to start Spotify auth',
                      description: e instanceof Error ? e.message : 'Unknown error',
                      variant: 'destructive',
                    });
                  }
                }}
                className="bg-[#2a2a2a] hover:bg-[#333] text-white"
              >
                Sign in with Spotify
              </Button>
            </div>
            <div className="space-y-2">
              <Label htmlFor="spotifyToken" className="text-white">Spotify Access Token</Label>
              <Input
                id="spotifyToken"
                type="text"
                placeholder="Paste Spotify OAuth access token (with streaming scope)"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="bg-[#2a2a2a] border-[#404040] text-white placeholder:text-[#b3b3b3] focus:border-[#1DB954]"
              />
            </div>
            <div className="flex items-center gap-3">
              <Button
                onClick={async () => {
                  await connectWithToken(token);
                }}
                disabled={!isSdkReady || !token}
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                {isConnected ? 'Reconnect' : 'Connect'}
              </Button>
              <Button onClick={disconnect} variant="secondary" disabled={!isConnected} className="bg-[#2a2a2a] hover:bg-[#333] text-white">
                Disconnect
              </Button>
            </div>
            <p className="text-sm text-[#b3b3b3]">
              SDK: {isSdkReady ? 'Ready' : 'Loading...'} · Status: {isConnected ? 'Connected' : 'Disconnected'} {deviceId ? `· Device: ${deviceId}` : ''}
            </p>
          </div>

          {/* Sign Out */}
          <div className="border-t border-[#282828] pt-6">
            <Button
              onClick={logout}
              variant="destructive"
              className="w-full bg-red-600 hover:bg-red-700 text-white"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Sign Out
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Profile;
