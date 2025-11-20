package admin

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"musicapp/backend/internal/track"
	"musicapp/backend/internal/user"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type Handler struct {
	db        *mongo.Database
	userRepo  *user.Repository
	trackRepo *track.Repository
}

func NewAdminHandler(db *mongo.Database) *Handler {
	return &Handler{
		db:        db,
		userRepo:  user.NewRepository(db),
		trackRepo: track.NewRepository(db),
	}
}

// checkAdmin ensures that the current user is an administrator.
func (h *Handler) checkAdmin(c *gin.Context) (*user.User, bool) {
	userIDRaw, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found in token"})
		return nil, false
	}

	userObjID, err := primitive.ObjectIDFromHex(userIDRaw.(string))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return nil, false
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var u user.User
	err = h.userRepo.GetCollection().FindOne(ctx, bson.M{"_id": userObjID}).Decode(&u)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "user not found"})
		return nil, false
	}

	if u.Role != "admin" {
		c.JSON(http.StatusForbidden, gin.H{"error": "admin access required"})
		return nil, false
	}

	return &u, true
}

func (h *Handler) ListUsers(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	pageStr := c.DefaultQuery("page", "1")
	limitStr := c.DefaultQuery("limit", "20")

	page, _ := strconv.ParseInt(pageStr, 10, 64)
	if page < 1 {
		page = 1
	}

	limit, _ := strconv.ParseInt(limitStr, 10, 64)
	if limit < 1 || limit > 100 {
		limit = 20
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	total, err := h.userRepo.GetCollection().CountDocuments(ctx, bson.M{})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to count users"})
		return
	}

	skip := (page - 1) * limit
	findOptions := options.Find()
	findOptions.SetSkip(skip)
	findOptions.SetLimit(limit)
	cur, err := h.userRepo.GetCollection().Find(ctx, bson.M{}, findOptions)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch users"})
		return
	}
	defer cur.Close(ctx)

	var users []user.User
	for cur.Next(ctx) {
		var u user.User
		if err := cur.Decode(&u); err != nil {
			continue
		}
		u.PasswordHash = ""
		users = append(users, u)
	}

	totalPages := (total + limit - 1) / limit
	if totalPages == 0 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
		"users": users,
		"pagination": gin.H{
			"page":       page,
			"limit":      limit,
			"total":      total,
			"totalPages": totalPages,
		},
	})
}

func (h *Handler) UpdateUserRole(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	userID := c.Param("id")
	userObjID, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	var input struct {
		Role string `json:"role" binding:"required,oneof=user admin"`
	}

	if err := c.BindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input: " + err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err = h.userRepo.GetCollection().UpdateOne(
		ctx,
		bson.M{"_id": userObjID},
		bson.M{"$set": bson.M{"role": input.Role}},
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update user role"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "role updated", "role": input.Role})
}

func (h *Handler) UpdateTrack(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	trackID := c.Param("id")
	trackObjID, err := primitive.ObjectIDFromHex(trackID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid track id"})
		return
	}

	var input struct {
		Title       *string   `json:"title"`
		Artist      *string   `json:"artist"`
		Album       *string   `json:"album"`
		Genres      *[]string `json:"genres"`
		DurationSec *int      `json:"duration_sec"`
		AlbumCover  *string   `json:"album_cover"`
		SpotifyURL  *string   `json:"spotify_url"`
	}

	if err := c.BindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input: " + err.Error()})
		return
	}

	updates := bson.M{}
	if input.Title != nil {
		updates["title"] = *input.Title
	}
	if input.Artist != nil {
		updates["artist"] = *input.Artist
	}
	if input.Album != nil {
		updates["album"] = *input.Album
	}
	if input.Genres != nil {
		updates["genres"] = *input.Genres
	}
	if input.DurationSec != nil {
		updates["duration_sec"] = *input.DurationSec
	}
	if input.AlbumCover != nil {
		updates["album_cover"] = *input.AlbumCover
	}
	if input.SpotifyURL != nil {
		updates["spotify_url"] = *input.SpotifyURL
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "no fields to update"})
		return
	}

	err = h.trackRepo.Update(trackObjID, updates)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update track"})
		return
	}

	updatedTrack, err := h.trackRepo.FindByID(trackObjID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch updated track"})
		return
	}

	c.JSON(http.StatusOK, updatedTrack)
}

func (h *Handler) DeleteTrack(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	trackID := c.Param("id")
	trackObjID, err := primitive.ObjectIDFromHex(trackID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid track id"})
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err = h.trackRepo.GetCollection().DeleteOne(ctx, bson.M{"_id": trackObjID})
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete track"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"status": "track deleted"})
}

func (h *Handler) CreateTrack(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	var input struct {
		Title       string   `json:"title" binding:"required"`
		Artist      string   `json:"artist" binding:"required"`
		Album       string   `json:"album"`
		Genres      []string `json:"genres"`
		DurationSec int      `json:"duration_sec"`
		AlbumCover  string   `json:"album_cover"`
		SpotifyURL  string   `json:"spotify_url"`
	}

	if err := c.BindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input: " + err.Error()})
		return
	}

	track := &track.Track{
		Title:       input.Title,
		Artist:      input.Artist,
		Album:       input.Album,
		Genres:      input.Genres,
		DurationSec: input.DurationSec,
		AlbumCover:  input.AlbumCover,
		SpotifyURL:  input.SpotifyURL,
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := h.trackRepo.GetCollection().InsertOne(ctx, track)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to create track"})
		return
	}

	c.JSON(http.StatusCreated, track)
}

func (h *Handler) GetStats(c *gin.Context) {
	if _, ok := h.checkAdmin(c); !ok {
		return
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	userCount, _ := h.userRepo.GetCollection().CountDocuments(ctx, bson.M{})
	adminCount, _ := h.userRepo.GetCollection().CountDocuments(ctx, bson.M{"role": "admin"})

	trackCount, _ := h.trackRepo.GetCollection().CountDocuments(ctx, bson.M{})

	historyCount, _ := h.db.Collection("history").CountDocuments(ctx, bson.M{})

	favoritesCount, _ := h.db.Collection("favorites").CountDocuments(ctx, bson.M{})

	c.JSON(http.StatusOK, gin.H{
		"users": gin.H{
			"total":   userCount,
			"admins":  adminCount,
			"regular": userCount - adminCount,
		},
		"tracks":    trackCount,
		"history":   historyCount,
		"favorites": favoritesCount,
	})
}
