package favorites

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

type Handler struct {
	repo *Repository
	db   *mongo.Database
}

func NewHandler(db *mongo.Database) *Handler {
	return &Handler{
		repo: NewRepository(db),
		db:   db,
	}
}

func (h *Handler) AddFavorite(c *gin.Context) {
	var input struct {
		TrackID string `json:"track_id"`
	}

	if err := c.BindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid input"})
		return
	}

	userIDRaw, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found in token"})
		return
	}

	userObjID, err1 := primitive.ObjectIDFromHex(userIDRaw.(string))
	trackObjID, err2 := primitive.ObjectIDFromHex(input.TrackID)
	if err1 != nil || err2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	exists, err := h.repo.Exists(userObjID, trackObjID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}
	if exists {
		c.JSON(http.StatusOK, gin.H{"status": "already favorited"})
		return
	}

	favorite := &Favorite{
		UserID:    userObjID,
		TrackID:   trackObjID,
		CreatedAt: primitive.NewDateTimeFromTime(time.Now()),
	}

	if err := h.repo.Insert(favorite); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":  "favorite added",
		"user_id": userIDRaw,
	})
}

func (h *Handler) RemoveFavorite(c *gin.Context) {
	trackID := c.Param("track_id")

	userIDRaw, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found in token"})
		return
	}

	userObjID, err1 := primitive.ObjectIDFromHex(userIDRaw.(string))
	trackObjID, err2 := primitive.ObjectIDFromHex(trackID)
	if err1 != nil || err2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	if err := h.repo.Delete(userObjID, trackObjID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":  "favorite removed",
		"user_id": userIDRaw,
	})
}

func (h *Handler) GetFavorites(c *gin.Context) {
	userIDRaw, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found in token"})
		return
	}

	userObjID, err := primitive.ObjectIDFromHex(userIDRaw.(string))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid user id"})
		return
	}

	favorites, err := h.repo.GetFavoritesWithTracks(userObjID, h.db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch favorites"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"user_id":  userIDRaw,
		"favorites": favorites,
	})
}

func (h *Handler) CheckFavorite(c *gin.Context) {
	trackID := c.Param("track_id")

	userIDRaw, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "user not found in token"})
		return
	}

	userObjID, err1 := primitive.ObjectIDFromHex(userIDRaw.(string))
	trackObjID, err2 := primitive.ObjectIDFromHex(trackID)
	if err1 != nil || err2 != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid id"})
		return
	}

	isFavorite, err := h.repo.Exists(userObjID, trackObjID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"is_favorite": isFavorite,
	})
}

