package recommend

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/mongo"
)

type Handler struct {
	service *Service
}

func NewHandler(db *mongo.Database) *Handler {
	return &Handler{
		service: NewService(db),
	}
}

func (h *Handler) GetRecommendations(c *gin.Context) {
	userID := c.Param("user_id")

	recs, err := h.service.GetRecommendations(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to get recommendations"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"user_id":         userID,
		"recommendations": recs,
	})
}

func (h *Handler) GetPopularTracks(c *gin.Context) {
	ctx := c.Request.Context()

	recs, err := h.service.GetPopularTracks(ctx, 15)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to get popular tracks"})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"tracks": recs,
	})
}
