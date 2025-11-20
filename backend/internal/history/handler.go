package history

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

func (h *Handler) GetHistory(c *gin.Context) {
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

	history, err := h.repo.GetHistoryWithTracks(userObjID, h.db)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to fetch history"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"user_id": userIDRaw,
		"history": history,
	})
}

func (h *Handler) AddListen(c *gin.Context) {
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

	listen := &Listen{
		UserID:    userObjID,
		TrackID:   trackObjID,
		Timestamp: primitive.NewDateTimeFromTime(time.Now()),
	}

	if err := h.repo.Insert(listen); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"status":  "listen recorded",
		"user_id": userIDRaw,
	})
}
