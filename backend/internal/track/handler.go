package track

import (
	"net/http"
	"strconv"
	"strings"

	"github.com/gin-gonic/gin"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
)

type Handler struct {
	repo *Repository
}

func NewHandler(db *mongo.Database) *Handler {
	return &Handler{
		repo: NewRepository(db),
	}
}

func (h *Handler) CreateTrack(c *gin.Context) {
	var input struct {
		Title       string   `json:"title"`
		Artist      string   `json:"artist"`
		Album       string   `json:"album"`
		Genres      []string `json:"genres"`
		DurationSec int      `json:"duration_sec"`
	}

	if err := c.BindJSON(&input); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid payload"})
		return
	}

	t := &Track{
		Title:       input.Title,
		Artist:      input.Artist,
		Album:       input.Album,
		Genres:      input.Genres,
		DurationSec: input.DurationSec,
	}

	if err := h.repo.Insert(t); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	c.JSON(http.StatusOK, t)
}

func (h *Handler) ListTracks(c *gin.Context) {
	query := c.Query("query")
	genre := c.Query("genre")

	pageStr := c.DefaultQuery("page", "1")
	limitStr := c.DefaultQuery("limit", "20")

	page, err := strconv.ParseInt(pageStr, 10, 64)
	if err != nil || page < 1 {
		page = 1
	}

	limit, err := strconv.ParseInt(limitStr, 10, 64)
	if err != nil || limit < 1 || limit > 100 {
		limit = 20
	}

	filter := bson.M{}

	if query != "" {
		filter["$or"] = []bson.M{
			{"title": bson.M{"$regex": query, "$options": "i"}},
			{"artist": bson.M{"$regex": query, "$options": "i"}},
		}
	}

	if genre != "" {
		if len(filter) > 0 {
			filter = bson.M{
				"$and": []bson.M{
					filter,
					{"genres": strings.ToLower(genre)},
				},
			}
		} else {
			filter["genres"] = strings.ToLower(genre)
		}
	}

	tracks, total, err := h.repo.FindAllPaginated(filter, page, limit)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	totalPages := (total + limit - 1) / limit
	if totalPages == 0 {
		totalPages = 1
	}

	c.JSON(http.StatusOK, gin.H{
		"tracks": tracks,
		"pagination": gin.H{
			"page":       page,
			"limit":      limit,
			"total":      total,
			"totalPages": totalPages,
		},
	})
}
