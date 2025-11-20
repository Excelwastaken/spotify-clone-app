package config

import (
	"log"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	MongoURI            string
	DatabaseName        string
	JWTSecret           string
	Port                string
	SpotifyClientID     string
	SpotifyClientSecret string
	CORSOrigins         []string
}

func Load() *Config {
	_ = godotenv.Load()

	config := &Config{
		MongoURI:            getEnv("MONGO_URI", "mongodb://localhost:27017"),
		DatabaseName:        getEnv("DATABASE_NAME", "musicapp"),
		JWTSecret:            getEnv("JWT_SECRET", "supersecretkey_123_change_in_production"),
		Port:                getEnv("PORT", "8080"),
		SpotifyClientID:     getEnv("SPOTIFY_CLIENT_ID", ""),
		SpotifyClientSecret: getEnv("SPOTIFY_CLIENT_SECRET", ""),
		CORSOrigins:         getEnvSlice("CORS_ORIGINS", []string{"*"}),
	}

	if config.JWTSecret == "supersecretkey_123_change_in_production" {
		log.Println("WARNING: Using default JWT secret. Set JWT_SECRET in .env for production!")
	}

	return config
}

func getEnv(key, defaultValue string) string {
	value := os.Getenv(key)
	if value == "" {
		return defaultValue
	}
	return value
}

func getEnvSlice(key string, defaultValue []string) []string {
	value := os.Getenv(key)
	if value == "" {
		return defaultValue
	}
	if value == "*" {
		return []string{"*"}
	}
	return []string{value}
}

