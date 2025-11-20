package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/joho/godotenv"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type Track struct {
	Title       string   `bson:"title" json:"title"`
	Artist      string   `bson:"artist" json:"artist"`
	Genres      []string `bson:"genres" json:"genres"`
	AlbumCover  string   `bson:"album_cover" json:"album_cover"`
	SpotifyURL  string   `bson:"spotify_url" json:"spotify_url"`
	DurationSec int      `bson:"duration_sec" json:"duration_sec"`
}

func main() {
	if err := godotenv.Load(); err != nil {
		log.Println("⚠️  No .env file found, using environment variables")
	}

	clientID := os.Getenv("SPOTIFY_CLIENT_ID")
	clientSecret := os.Getenv("SPOTIFY_CLIENT_SECRET")
	mongoURI := os.Getenv("MONGO_URI")
	if mongoURI == "" {
		mongoURI = "mongodb://localhost:27017"
	}

	if clientID == "" || clientSecret == "" {
		log.Fatal("❌ Missing SPOTIFY_CLIENT_ID or SPOTIFY_CLIENT_SECRET")
	}

	token := getSpotifyToken(clientID, clientSecret)

	connectCtx, connectCancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer connectCancel()

	client, err := mongo.Connect(connectCtx, options.Client().ApplyURI(mongoURI))
	if err != nil {
		log.Fatal("Failed to connect to MongoDB:", err)
	}
	defer client.Disconnect(context.Background())

	ctx := context.Background()

	db := client.Database("musicapp")
	coll := db.Collection("track")

	// Fetch existing tracks to prevent duplicates
	existingTracks, err := getExistingTracks(ctx, coll)
	if err != nil {
		log.Fatal("Failed to get existing tracks:", err)
	}
	log.Printf("📊 Found %d existing tracks in database\n", len(existingTracks))

	genres := []string{
		"pop", "rock", "jazz", "classical", "electronic", "hip-hop", "rap",
		"country", "blues", "reggae", "folk", "metal", "punk", "indie",
		"r&b", "soul", "funk", "disco", "techno", "house", "trance",
		"ambient", "latin", "world", "k-pop", "j-pop", "bollywood",
		"african", "arabic", "flamenco", "salsa", "bossa nova", "kazakh",
		"alternative", "grunge", "progressive rock", "hard rock", "soft rock",
		"dance", "edm", "dubstep", "drum and bass", "garage", "trap",
		"gospel", "christian", "new age", "meditation", "instrumental",
	}
	targetCount := 200

	var newTracks []Track
	addedCount := 0

	tracksPerGenre := targetCount / len(genres)
	remainingTracks := targetCount % len(genres)

	for i, genre := range genres {
		if addedCount >= targetCount {
			break
		}

		genreTarget := tracksPerGenre
		if i < remainingTracks {
			genreTarget++
		}

		if genreTarget == 0 {
			continue
		}

		log.Printf("🔍 Searching for %s tracks (target: %d)...\n", genre, genreTarget)

		tracks := fetchPopularTracks(token, genre, existingTracks, genreTarget)

		for _, track := range tracks {
			if addedCount >= targetCount {
				break
			}
			if isDuplicate(track, existingTracks) {
				continue
			}

			insertCtx, insertCancel := context.WithTimeout(context.Background(), 10*time.Second)
			_, err := coll.InsertOne(insertCtx, track)
			insertCancel()
			if err != nil {
				log.Printf("⚠️  Insert error for %s - %s: %v\n", track.Artist, track.Title, err)
				continue
			}

			existingTracks = append(existingTracks, track)
			newTracks = append(newTracks, track)
			addedCount++
			log.Printf("✅ [%d/%d] Added: %s - %s (%s)\n", addedCount, targetCount, track.Artist, track.Title, strings.Join(track.Genres, ", "))
		}

		if i < len(genres)-1 {
			time.Sleep(500 * time.Millisecond)
		}
	}

	fmt.Printf("\n✅ Successfully inserted %d new unique tracks into MongoDB\n", len(newTracks))

	genreCount := make(map[string]int)
	for _, track := range newTracks {
		for _, genre := range track.Genres {
			genreCount[genre]++
		}
	}
	fmt.Println("\n📊 Tracks by genre:")
	for genre, count := range genreCount {
		fmt.Printf("  %s: %d tracks\n", genre, count)
	}
}

// Spotify API helpers

func getSpotifyToken(clientID, clientSecret string) string {
	auth := base64.StdEncoding.EncodeToString([]byte(clientID + ":" + clientSecret))

	req, _ := http.NewRequest("POST", "https://accounts.spotify.com/api/token", nil)
	req.Header.Set("Authorization", "Basic "+auth)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.URL.RawQuery = "grant_type=client_credentials"

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		log.Fatal("Failed to get token:", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var result map[string]interface{}
	json.Unmarshal(body, &result)

	token, ok := result["access_token"].(string)
	if !ok {
		log.Fatalf("Unexpected token response: %v", result)
	}
	return token
}

// getExistingTracks returns all tracks currently stored in MongoDB.
func getExistingTracks(ctx context.Context, coll *mongo.Collection) ([]Track, error) {
	findCtx, findCancel := context.WithTimeout(ctx, 30*time.Second)
	defer findCancel()

	cursor, err := coll.Find(findCtx, bson.M{})
	if err != nil {
		return nil, err
	}
	defer cursor.Close(findCtx)

	var tracks []Track
	for cursor.Next(findCtx) {
		var t Track
		if err := cursor.Decode(&t); err != nil {
			continue
		}
		tracks = append(tracks, t)
	}
	return tracks, nil
}

// isDuplicate reports whether the track already exists in the provided slice.
func isDuplicate(track Track, existing []Track) bool {
	for _, existingTrack := range existing {
		if track.SpotifyURL != "" && existingTrack.SpotifyURL != "" {
			if track.SpotifyURL == existingTrack.SpotifyURL {
				return true
			}
		}
		if strings.EqualFold(track.Title, existingTrack.Title) &&
			strings.EqualFold(track.Artist, existingTrack.Artist) {
			return true
		}
	}
	return false
}

// fetchPopularTracks queries Spotify for popular tracks in a specific genre.
func fetchPopularTracks(token, genre string, existing []Track, maxCount int) []Track {
	var tracks []Track
	offset := 0
	limit := 50
	maxOffset := 2000

	searchQuery := buildSearchQuery(genre)

	for len(tracks) < maxCount && offset < maxOffset {
		searchURL := fmt.Sprintf("https://api.spotify.com/v1/search?q=%s&type=track&limit=%d&offset=%d",
			url.QueryEscape(searchQuery), limit, offset)

		req, _ := http.NewRequest("GET", searchURL, nil)
		req.Header.Set("Authorization", "Bearer "+token)

		client := &http.Client{Timeout: 10 * time.Second}
		resp, err := client.Do(req)
		if err != nil {
			log.Printf("⚠️  Failed to fetch %s tracks (offset %d): %v\n", genre, offset, err)
			break
		}

		if resp.StatusCode != http.StatusOK {
			resp.Body.Close()
			log.Printf("⚠️  Spotify API returned status %d for %s (offset %d)\n", resp.StatusCode, genre, offset)
			break
		}

		body, _ := io.ReadAll(resp.Body)
		resp.Body.Close()

		var data map[string]interface{}
		if err := json.Unmarshal(body, &data); err != nil {
			log.Printf("⚠️  Failed to parse response for %s: %v\n", genre, err)
			break
		}

		tracksData, ok := data["tracks"].(map[string]interface{})
		if !ok {
			break
		}

		items, ok := tracksData["items"].([]interface{})
		if !ok || len(items) == 0 {
			break
		}

		for _, item := range items {
			if len(tracks) >= maxCount {
				break
			}

			track := item.(map[string]interface{})
			name, _ := track["name"].(string)
			artists, _ := track["artists"].([]interface{})
			if len(artists) == 0 {
				continue
			}
			artist := artists[0].(map[string]interface{})
			artistName, _ := artist["name"].(string)

			album, _ := track["album"].(map[string]interface{})
			images, _ := album["images"].([]interface{})
			imageURL := ""
			if len(images) > 0 {
				imageURL, _ = images[0].(map[string]interface{})["url"].(string)
			}

			externalURLs, _ := track["external_urls"].(map[string]interface{})
			spotifyURL, _ := externalURLs["spotify"].(string)

			durationMs, _ := track["duration_ms"].(float64)
			durationSec := int(durationMs / 1000)

			newTrack := Track{
				Title:       name,
				Artist:      artistName,
				Genres:      []string{genre},
				AlbumCover:  imageURL,
				SpotifyURL:  spotifyURL,
				DurationSec: durationSec,
			}

			if !isDuplicate(newTrack, existing) && !isDuplicate(newTrack, tracks) {
				tracks = append(tracks, newTrack)
			}
		}

		offset += limit
		time.Sleep(200 * time.Millisecond)
	}

	return tracks
}

// buildSearchQuery adjusts the Spotify search query for specific genres.
func buildSearchQuery(genre string) string {
	genreLower := strings.ToLower(genre)

	switch genreLower {
	case "kazakh", "казахский":
		return "artist:Dimash OR artist:Ерке OR artist:Ерболат OR artist:Moldanazar OR artist:Sadr OR artist:ALEM OR artist:Sadraddin OR artist:Kazakhstan OR artist:Qazaq OR artist:Қазақ OR tag:kazakhstan OR tag:qazaq"
	case "k-pop", "kpop":
		return "genre:k-pop year:2020-2024"
	case "j-pop", "jpop":
		return "genre:j-pop year:2020-2024"
	case "hip-hop", "hip hop":
		return "genre:hip-hop year:2020-2024"
	case "r&b", "rnb", "r and b":
		return "genre:r&b year:2020-2024"
	case "drum and bass", "drumandbass":
		return "genre:\"drum and bass\" year:2020-2024"
	case "progressive rock", "prog rock":
		return "genre:\"progressive rock\" year:2020-2024"
	case "hard rock":
		return "genre:\"hard rock\" year:2020-2024"
	case "soft rock":
		return "genre:\"soft rock\" year:2020-2024"
	case "new age":
		return "genre:\"new age\" year:2020-2024"
	case "bossa nova":
		return "genre:\"bossa nova\" year:2020-2024"
	default:
		return fmt.Sprintf("genre:%s year:2020-2024", genre)
	}
}
