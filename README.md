# Music Recommendation System

A web application for music discovery with personalized recommendations. Built with Go (Gin) + MongoDB backend and React + TypeScript frontend. Features Spotify Web Playback SDK integration for music streaming, hybrid recommendation engine (Item-based CF + Content-Based Filtering), user favorites, listening history, and search functionality.

## 🚀 Features

- **Music Catalog**: Browse tracks with metadata (title, artist, genres, album covers)
- **Spotify Integration**: Play music through Spotify Web Playback SDK (requires Premium)
- **Recommendation Engine**: Hybrid system combining Collaborative Filtering and Content-Based Filtering
- **User Features**: Registration, authentication, favorites, listening history
- **Search & Filter**: Search by title, artist, genre with filtering capabilities
- **Responsive UI**: Modern interface built with React, TypeScript, and shadcn/ui

## 📋 Prerequisites

- **Go** 1.25.1 or higher
- **Node.js** 18+ and npm
- **MongoDB** 4.4+ (running locally or remote)
- **Spotify Developer Account** (for OAuth and Web Playback SDK)
- **mkcert** (for local HTTPS certificates)

## 🛠️ Installation

### 1. Clone the Repository

```bash
git clone <repository-url>
cd spotify_clone_app
```

### 2. Install MongoDB

Make sure MongoDB is installed and running:

```bash
# macOS (using Homebrew)
brew install mongodb-community
brew services start mongodb-community

# Or use Docker
docker run -d -p 27017:27017 --name mongodb mongo:latest
```

### 3. Backend Setup

```bash
cd backend

# Install Go dependencies
go mod download

# The backend will connect to MongoDB at mongodb://localhost:27017
# Database name: "musicapp"
```

### 4. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Generate SSL certificates for HTTPS (required for Spotify OAuth)
# Install mkcert first: brew install mkcert (macOS) or follow mkcert docs
mkcert -install
mkcert localhost 127.0.0.1

# Move certificates to frontend/cert directory
mkdir -p cert
mv localhost+1.pem cert/localhost.pem
mv localhost+1-key.pem cert/localhost-key.pem
```

### 5. Environment Variables

#### Backend (.env in backend/ directory)

Create `backend/.env`:

```env
MONGO_URI=mongodb://localhost:27017
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
```

#### Frontend (.env in frontend/ directory)

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:8080
VITE_SPOTIFY_CLIENT_ID=your_spotify_client_id
VITE_SPOTIFY_REDIRECT_URI=https://127.0.0.1:5173/spotify/callback
```

### 6. Spotify Developer Setup

1. Go to [Spotify Developer Dashboard](https://developer.spotify.com/dashboard)
2. Create a new app
3. Get your **Client ID** and **Client Secret**
4. Add redirect URI: `https://127.0.0.1:5173/spotify/callback`
5. Enable the following scopes:
   - `streaming`
   - `user-read-playback-state`
   - `user-modify-playback-state`

## 🎯 Usage

### Start Backend

```bash
cd backend
go run cmd/api/main.go
```

Backend will run on `http://localhost:8080`

### Start Frontend

```bash
cd frontend
npm run dev
```

Frontend will run on `https://127.0.0.1:5173` (HTTPS required for Spotify OAuth)

### Populate Database with Tracks

Use the Spotify seed script to populate the database with tracks:

```bash
cd backend

# Make sure .env file exists with SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET
go run cmd/spotify_seed/main.go
```

This script will:
- Fetch track metadata from Spotify API
- Add tracks to MongoDB (checks for duplicates)
- Target: 200 tracks with diverse genres

## 📖 API Endpoints

### Public Endpoints

- `POST /auth/register` - Register new user
- `POST /auth/login` - Login user (returns JWT token)
- `GET /tracks` - Get all tracks
- `POST /tracks` - Create new track (admin)
- `GET /health` - Health check

### Protected Endpoints (require JWT token in Authorization header)

- `POST /listen` - Record a listen event
- `GET /history` - Get user's listening history
- `GET /recommendations/:user_id` - Get personalized recommendations
- `GET /popular-tracks` - Get popular tracks
- `POST /favorites` - Add track to favorites
- `DELETE /favorites/:track_id` - Remove track from favorites
- `GET /favorites` - Get user's favorites
- `GET /favorites/check/:track_id` - Check if track is favorited

### Example API Usage

```bash
# Register
curl -X POST http://localhost:8080/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"user","email":"user@example.com","password":"password123"}'

# Login
curl -X POST http://localhost:8080/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"user@example.com","password":"password123"}'

# Get tracks (with auth token)
curl -X GET http://localhost:8080/tracks \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## 🎵 How Recommendations Work

The system uses a **hybrid recommendation approach**:

1. **Item-based Collaborative Filtering (CF)**: Finds similar tracks using cosine similarity based on which users favorited them
2. **Content-Based Filtering (CBF)**: Matches tracks by genres (weight 1.0) and artists (weight 2.0) from user's favorites
3. **Adaptive Weighting**: Adjusts weights based on user count:
   - < 10 users: α = 0.3 (more CBF)
   - 10-50 users: α = 0.5 (equal weights)
   - > 50 users: α = 0.7 (more CF)
4. **Final Score**: `FinalScore = α × CF_Score + (1-α) × CBF_Score`
5. **Fallback**: If recommendations < 10, fills with popular tracks

## 🏗️ Project Structure

```
.
├── backend/
│   ├── cmd/
│   │   ├── api/           # Main API server
│   │   └── spotify_seed/  # Script to populate tracks
│   └── internal/
│       ├── favorites/     # Favorites handlers/repositories
│       ├── history/       # Listening history
│       ├── recommend/     # Recommendation engine
│       ├── track/         # Track management
│       └── user/          # User authentication
├── frontend/
│   ├── src/
│   │   ├── components/    # React components
│   │   ├── contexts/     # React contexts (Auth, Player)
│   │   ├── lib/           # API client, utilities
│   │   └── pages/        # Page components
│   └── cert/             # SSL certificates
└── README.md
```

## 🔧 Configuration

### MongoDB Connection

Default connection: `mongodb://localhost:27017`

To change, modify `backend/cmd/api/main.go`:
```go
client, err := mongo.Connect(ctx, options.Client().ApplyURI("mongodb://your-uri"))
db = client.Database("musicapp") // Change database name here
```

### Backend Port

Default: `8080`

To change, modify `backend/cmd/api/main.go`:
```go
r.Run(":YOUR_PORT")
```

### Frontend Port

Default: `5173`

To change, modify `frontend/vite.config.ts`:
```typescript
server: {
  port: YOUR_PORT,
}
```

## 🐛 Troubleshooting

### Spotify OAuth Issues

- Ensure redirect URI in Spotify Dashboard matches exactly: `https://127.0.0.1:5173/spotify/callback`
- Check that SSL certificates are in `frontend/cert/` directory
- Verify `VITE_SPOTIFY_CLIENT_ID` is set in frontend `.env`

### MongoDB Connection Issues

- Verify MongoDB is running: `mongosh` or check service status
- Check connection string in `backend/cmd/api/main.go`
- Ensure database name matches: `musicapp`

### Frontend Can't Connect to Backend

- Verify backend is running on port 8080
- Check `VITE_API_URL` in frontend `.env`
- Check CORS settings in backend (currently allows all origins)

## 📝 Notes

- **Spotify Premium Required**: Web Playback SDK requires Spotify Premium subscription
- **HTTPS Required**: Spotify OAuth requires HTTPS, hence local SSL certificates
- **JWT Secret**: Currently hardcoded in `backend/internal/user/handler.go` - change for production
- **CORS**: Currently allows all origins - restrict for production

## 🚀 Production Deployment

For production deployment:

1. Set proper environment variables
2. Use production MongoDB instance
3. Configure proper CORS origins
4. Change JWT secret to secure random string
5. Use production SSL certificates
6. Set up proper logging and monitoring
7. Consider adding rate limiting
8. Add API documentation (Swagger/OpenAPI)

## 📄 License

This project is created for educational purposes.