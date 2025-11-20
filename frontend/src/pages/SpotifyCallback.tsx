import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { exchangeCodeForToken } from '@/lib/spotifyAuth';
import { useSpotifyPlayer } from '@/contexts/SpotifyPlayerContext';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

const SpotifyCallback = () => {
  const navigate = useNavigate();
  const { connectWithToken } = useSpotifyPlayer();
  const { toast } = useToast();

  useEffect(() => {
    const run = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const error = params.get('error');
      if (error) {
        toast({ title: 'Spotify auth failed', description: error, variant: 'destructive' });
        navigate('/profile', { replace: true });
        return;
      }
      if (!code) {
        toast({ title: 'Spotify auth failed', description: 'Missing authorization code', variant: 'destructive' });
        navigate('/profile', { replace: true });
        return;
      }
      try {
        const tokenData = await exchangeCodeForToken(code);
        await connectWithToken(tokenData.access_token);
        toast({ title: 'Spotify connected' });
        navigate('/profile', { replace: true });
      } catch (e) {
        toast({
          title: 'Token exchange failed',
          description: e instanceof Error ? e.message : 'Unknown error',
          variant: 'destructive',
        });
        navigate('/profile', { replace: true });
      }
    };
    run();
  }, [connectWithToken, navigate, toast]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#121212]">
      <Loader2 className="h-8 w-8 animate-spin text-[#1DB954]" />
    </div>
  );
};

export default SpotifyCallback;


