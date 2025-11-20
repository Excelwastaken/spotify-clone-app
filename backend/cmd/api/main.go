package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"

	"musicapp/backend/internal/admin"
	"musicapp/backend/internal/config"
	"musicapp/backend/internal/favorites"
	"musicapp/backend/internal/history"
	"musicapp/backend/internal/recommend"
	"musicapp/backend/internal/track"
	"musicapp/backend/internal/user"
)

var db *mongo.Database

func main() {
	// Load configuration
	cfg := config.Load()
	log.Println("Configuration loaded")

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	client, err := mongo.Connect(ctx, options.Client().ApplyURI(cfg.MongoURI))
	if err != nil {
		log.Fatalf("Failed to connect to MongoDB: %v", err)
	}

	if err := client.Ping(ctx, nil); err != nil {
		log.Fatalf("Failed to ping MongoDB: %v", err)
	}
	log.Println("Connected to MongoDB")

	db = client.Database(cfg.DatabaseName)

	user.InitJWTSecret(cfg)
	user.InitJWTMiddleware(cfg)

	r := gin.Default()

	// CORS middleware
	r.Use(func(c *gin.Context) {
		origin := c.Request.Header.Get("Origin")
		allowed := false
		for _, allowedOrigin := range cfg.CORSOrigins {
			if allowedOrigin == "*" || allowedOrigin == origin {
				allowed = true
				break
			}
		}
		if allowed {
			c.Writer.Header().Set("Access-Control-Allow-Origin", origin)
		}
		c.Writer.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
		c.Writer.Header().Set("Access-Control-Allow-Credentials", "true")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	// Health endpoint
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "ok"})
	})

	// User auth endpoints
	userHandler := user.NewUserHandler(db)
	r.POST("/auth/register", userHandler.RegisterUser)
	r.POST("/auth/login", userHandler.LoginUser)

	// Public track endpoints
	trackHandler := track.NewHandler(db)
	r.POST("/tracks", trackHandler.CreateTrack)
	r.GET("/tracks", trackHandler.ListTracks)

	// Authenticated endpoints require JWT
	historyHandler := history.NewHandler(db)
	recommendHandler := recommend.NewHandler(db)
	favoritesHandler := favorites.NewHandler(db)

	auth := r.Group("/")
	auth.Use(user.JWTAuthMiddleware()) // JWT-protected group

	auth.POST("/listen", historyHandler.AddListen)
	auth.GET("/history", historyHandler.GetHistory)
	auth.GET("/recommendations/:user_id", recommendHandler.GetRecommendations)
	auth.GET("/popular-tracks", recommendHandler.GetPopularTracks)

	// Favorites endpoints
	auth.POST("/favorites", favoritesHandler.AddFavorite)
	auth.DELETE("/favorites/:track_id", favoritesHandler.RemoveFavorite)
	auth.GET("/favorites", favoritesHandler.GetFavorites)
	auth.GET("/favorites/check/:track_id", favoritesHandler.CheckFavorite)

	// Profile endpoints
	auth.GET("/profile", userHandler.GetProfile)
	auth.PUT("/profile", userHandler.UpdateProfile)

	// Admin endpoints
	adminHandler := admin.NewAdminHandler(db)
	adminGroup := auth.Group("/admin")
	adminGroup.Use(user.JWTAuthMiddleware())
	{
		adminGroup.GET("/users", adminHandler.ListUsers)
		adminGroup.PUT("/users/:id/role", adminHandler.UpdateUserRole)
		adminGroup.PUT("/tracks/:id", adminHandler.UpdateTrack)
		adminGroup.DELETE("/tracks/:id", adminHandler.DeleteTrack)
		adminGroup.POST("/tracks", adminHandler.CreateTrack)
		adminGroup.GET("/stats", adminHandler.GetStats)
	}

	srv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: r,
	}

	// Graceful shutdown
	go func() {
		log.Printf("Server starting on port %s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit
	log.Println("Shutting down server...")

	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer shutdownCancel()

	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}

	if err := client.Disconnect(shutdownCtx); err != nil {
		log.Printf("Error disconnecting MongoDB: %v", err)
	}

	log.Println("Server exited")
}
