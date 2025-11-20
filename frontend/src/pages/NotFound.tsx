import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Home, Music } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#121212] p-4">
      <Card className="w-full max-w-md bg-[#181818] border-[#282828]">
        <CardHeader className="text-center">
          <div className="flex justify-center mb-4">
            <div className="h-16 w-16 bg-[#2a2a2a] rounded-full flex items-center justify-center">
              <Music className="h-8 w-8 text-[#b3b3b3]" />
            </div>
          </div>
          <CardTitle className="text-4xl font-bold mb-2 text-white">404</CardTitle>
          <CardDescription className="text-lg text-[#b3b3b3]">
            Oops! Page not found
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-center text-[#b3b3b3]">
            The page you're looking for doesn't exist or has been moved.
          </p>
          <div className="flex gap-3">
            <Button asChild className="flex-1">
              <Link to="/tracks">
                <Home className="h-4 w-4 mr-2" />
                Go to Tracks
              </Link>
            </Button>
            <Button asChild variant="outline" className="flex-1">
              <Link to="/">Home</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default NotFound;
