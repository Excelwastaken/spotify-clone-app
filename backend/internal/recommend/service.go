package recommend

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

type Service struct {
	db *mongo.Database
}

func NewService(db *mongo.Database) *Service {
	return &Service{db: db}
}

// UserTrackInteraction represents user interaction with a track
type UserTrackInteraction struct {
	UserID  primitive.ObjectID
	TrackID primitive.ObjectID
}

// TrackSimilarity represents similarity between two tracks
type TrackSimilarity struct {
	TrackID    primitive.ObjectID
	Similarity float64
}

// RecommendationScore represents a recommended track with its score
type RecommendationScore struct {
	TrackID primitive.ObjectID
	Score   float64
}

// TrackInfo represents track information for content-based filtering
type TrackInfo struct {
	ID     primitive.ObjectID
	Title  string
	Artist string
	Genres []string
}

// HybridRecommendation represents a recommendation with scores from both methods
type HybridRecommendation struct {
	TrackID    primitive.ObjectID
	CFScore    float64
	CBFScore   float64
	FinalScore float64
}

// GetRecommendations implements hybrid recommendation system (CF + CBF)
func (s *Service) GetRecommendations(userID string) ([]bson.M, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	userObjID, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		return nil, fmt.Errorf("invalid user ID: %w", err)
	}

	userTracks, err := s.getUserTracks(ctx, userObjID)
	if err != nil {
		return nil, fmt.Errorf("failed to get user tracks: %w", err)
	}

	if len(userTracks) == 0 {
		return s.GetPopularTracks(ctx, 30)
	}

	usersWithFavorites, err := s.countUsersWithFavorites(ctx)
	if err != nil {
		usersWithFavorites = 25
	}

	var alpha float64
	if usersWithFavorites < 10 {
		alpha = 0.3 // More weight to CBF
	} else if usersWithFavorites <= 50 {
		alpha = 0.5 // Equal weights
	} else {
		alpha = 0.7 // More weight to CF
	}

	trackUsers, err := s.buildTrackUserMatrix(ctx)
	if err != nil {
		return nil, fmt.Errorf("failed to build track-user matrix: %w", err)
	}

	cfRecommendations := s.getItemBasedRecommendations(userTracks, trackUsers)
	cfFiltered := s.filterUserTracks(cfRecommendations, userTracks)

	cbfRecommendations, err := s.getContentBasedRecommendations(ctx, userObjID, userTracks)
	if err != nil {
		return nil, fmt.Errorf("failed to get content-based recommendations: %w", err)
	}

	hybridRecs := s.combineRecommendations(cfFiltered, cbfRecommendations, alpha)

	sort.Slice(hybridRecs, func(i, j int) bool {
		return hybridRecs[i].FinalScore > hybridRecs[j].FinalScore
	})

	topRecs := hybridRecs
	if len(hybridRecs) > 30 {
		topRecs = hybridRecs[:30]
	}

	if len(topRecs) < 10 {
		popularTracks, err := s.GetPopularTracks(ctx, 30-len(topRecs))
		if err == nil {
			popularFiltered := s.filterPopularTracksByID(popularTracks, userTracks)
			for _, track := range popularFiltered {
				if id, ok := track["_id"].(primitive.ObjectID); ok {
					topRecs = append(topRecs, HybridRecommendation{
						TrackID:    id,
						CFScore:    0.0,
						CBFScore:   0.0,
						FinalScore: 0.0, // Popular tracks get lowest priority
					})
				}
			}
			if len(topRecs) > 30 {
				topRecs = topRecs[:30]
			}
		}
	}

	trackIDs := make([]primitive.ObjectID, 0, len(topRecs))
	for _, rec := range topRecs {
		trackIDs = append(trackIDs, rec.TrackID)
	}

	return s.getTracksWithInfoFromIDs(ctx, trackIDs)
}

// getUserTracks gets all tracks that user has favorited (ONLY favorites, no history)
func (s *Service) getUserTracks(ctx context.Context, userID primitive.ObjectID) (map[primitive.ObjectID]bool, error) {
	userTracks := make(map[primitive.ObjectID]bool)

	favoritesCursor, err := s.db.Collection("favorites").Find(ctx, bson.M{"user_id": userID})
	if err != nil {
		return nil, err
	}
	defer favoritesCursor.Close(ctx)

	for favoritesCursor.Next(ctx) {
		var item bson.M
		if err := favoritesCursor.Decode(&item); err != nil {
			continue
		}
		if trackID, ok := item["track_id"].(primitive.ObjectID); ok {
			userTracks[trackID] = true
		}
	}

	return userTracks, nil
}

// buildTrackUserMatrix builds a matrix: trackID -> set of userIDs who favorited it (ONLY favorites)
func (s *Service) buildTrackUserMatrix(ctx context.Context) (map[primitive.ObjectID]map[primitive.ObjectID]bool, error) {
	trackUsers := make(map[primitive.ObjectID]map[primitive.ObjectID]bool)

	favoritesCursor, err := s.db.Collection("favorites").Find(ctx, bson.M{})
	if err != nil {
		return nil, err
	}
	defer favoritesCursor.Close(ctx)

	for favoritesCursor.Next(ctx) {
		var item bson.M
		if err := favoritesCursor.Decode(&item); err != nil {
			continue
		}
		userID, userOK := item["user_id"].(primitive.ObjectID)
		trackID, trackOK := item["track_id"].(primitive.ObjectID)
		if !userOK || !trackOK {
			continue
		}

		if trackUsers[trackID] == nil {
			trackUsers[trackID] = make(map[primitive.ObjectID]bool)
		}
		trackUsers[trackID][userID] = true
	}

	return trackUsers, nil
}

// calculateCosineSimilarity calculates cosine similarity between two tracks
func calculateCosineSimilarity(usersA, usersB map[primitive.ObjectID]bool) float64 {
	if len(usersA) == 0 || len(usersB) == 0 {
		return 0.0
	}

	intersection := 0
	for userID := range usersA {
		if usersB[userID] {
			intersection++
		}
	}

	if intersection == 0 {
		return 0.0
	}

	denominator := math.Sqrt(float64(len(usersA) * len(usersB)))
	if denominator == 0 {
		return 0.0
	}

	return float64(intersection) / denominator
}

// getItemBasedRecommendations gets recommendations using item-based CF
func (s *Service) getItemBasedRecommendations(userTracks map[primitive.ObjectID]bool, trackUsers map[primitive.ObjectID]map[primitive.ObjectID]bool) []RecommendationScore {
	recommendationScores := make(map[primitive.ObjectID]float64)

	for userTrackID := range userTracks {
		userTrackUsers := trackUsers[userTrackID]
		if len(userTrackUsers) == 0 {
			continue
		}

		for candidateTrackID, candidateUsers := range trackUsers {
			if candidateTrackID == userTrackID {
				continue
			}

			similarity := calculateCosineSimilarity(userTrackUsers, candidateUsers)
			if similarity > 0 {
				recommendationScores[candidateTrackID] += similarity
			}
		}
	}

	var recommendations []RecommendationScore
	for trackID, score := range recommendationScores {
		recommendations = append(recommendations, RecommendationScore{
			TrackID: trackID,
			Score:   score,
		})
	}

	sort.Slice(recommendations, func(i, j int) bool {
		return recommendations[i].Score > recommendations[j].Score
	})

	return recommendations
}

// filterUserTracks removes tracks that user already has
func (s *Service) filterUserTracks(recommendations []RecommendationScore, userTracks map[primitive.ObjectID]bool) []RecommendationScore {
	var filtered []RecommendationScore
	for _, rec := range recommendations {
		if !userTracks[rec.TrackID] {
			filtered = append(filtered, rec)
		}
	}
	return filtered
}

// GetPopularTracks gets most popular tracks by listen count (public method)
func (s *Service) GetPopularTracks(ctx context.Context, limit int) ([]bson.M, error) {
	pipeline := mongo.Pipeline{
		{
			{Key: "$group", Value: bson.D{
				{Key: "_id", Value: "$track_id"},
				{Key: "count", Value: bson.D{{Key: "$sum", Value: 1}}},
			}},
		},
		{
			{Key: "$sort", Value: bson.D{{Key: "count", Value: -1}}},
		},
		{
			{Key: "$limit", Value: limit},
		},
		{
			{Key: "$lookup", Value: bson.D{
				{Key: "from", Value: "track"},
				{Key: "localField", Value: "_id"},
				{Key: "foreignField", Value: "_id"},
				{Key: "as", Value: "track_info"},
			}},
		},
		{
			{Key: "$unwind", Value: bson.D{
				{Key: "path", Value: "$track_info"},
				{Key: "preserveNullAndEmptyArrays", Value: true},
			}},
		},
		{
			{Key: "$project", Value: bson.D{
				{Key: "_id", Value: "$track_info._id"},
				{Key: "title", Value: "$track_info.title"},
				{Key: "artist", Value: "$track_info.artist"},
				{Key: "genres", Value: "$track_info.genres"},
				{Key: "spotify_url", Value: "$track_info.spotify_url"},
				{Key: "album_cover", Value: "$track_info.album_cover"},
				{Key: "duration_sec", Value: "$track_info.duration_sec"},
			}},
		},
	}

	cursor, err := s.db.Collection("history").Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	var result []bson.M
	if err := cursor.All(ctx, &result); err != nil {
		return nil, err
	}

	return result, nil
}

// getTracksWithInfoFromIDs converts track IDs to full track information
func (s *Service) getTracksWithInfoFromIDs(ctx context.Context, trackIDs []primitive.ObjectID) ([]bson.M, error) {
	if len(trackIDs) == 0 {
		return []bson.M{}, nil
	}

	cursor, err := s.db.Collection("track").Find(ctx, bson.M{"_id": bson.M{"$in": trackIDs}})
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	trackMap := make(map[primitive.ObjectID]bson.M)
	for cursor.Next(ctx) {
		var track bson.M
		if err := cursor.Decode(&track); err != nil {
			continue
		}
		if id, ok := track["_id"].(primitive.ObjectID); ok {
			trackMap[id] = track
		}
	}

	var result []bson.M
	for _, trackID := range trackIDs {
		if track, exists := trackMap[trackID]; exists {
			result = append(result, track)
		}
	}

	return result, nil
}

// countUsersWithFavorites counts distinct users who have favorites
func (s *Service) countUsersWithFavorites(ctx context.Context) (int, error) {
	pipeline := mongo.Pipeline{
		{
			{Key: "$group", Value: bson.D{
				{Key: "_id", Value: "$user_id"},
			}},
		},
		{
			{Key: "$count", Value: "count"},
		},
	}

	cursor, err := s.db.Collection("favorites").Aggregate(ctx, pipeline)
	if err != nil {
		return 0, err
	}
	defer cursor.Close(ctx)

	if cursor.Next(ctx) {
		var result bson.M
		if err := cursor.Decode(&result); err != nil {
			return 0, err
		}
		if count, ok := result["count"].(int32); ok {
			return int(count), nil
		}
	}

	return 0, nil
}

// getUserTracksWithInfo gets user's favorited tracks with full track information
func (s *Service) getUserTracksWithInfo(ctx context.Context, userID primitive.ObjectID) ([]TrackInfo, error) {
	var tracks []TrackInfo

	pipeline := mongo.Pipeline{
		{{Key: "$match", Value: bson.D{{Key: "user_id", Value: userID}}}},
		{
			{Key: "$lookup", Value: bson.D{
				{Key: "from", Value: "track"},
				{Key: "localField", Value: "track_id"},
				{Key: "foreignField", Value: "_id"},
				{Key: "as", Value: "track_info"},
			}},
		},
		{{Key: "$unwind", Value: "$track_info"}},
	}

	cursor, err := s.db.Collection("favorites").Aggregate(ctx, pipeline)
	if err != nil {
		return nil, err
	}
	defer cursor.Close(ctx)

	for cursor.Next(ctx) {
		var item bson.M
		if err := cursor.Decode(&item); err != nil {
			continue
		}
		trackInfo := item["track_info"].(bson.M)
		tracks = append(tracks, parseTrackInfo(trackInfo))
	}

	return tracks, nil
}

// parseTrackInfo parses track information from bson.M
func parseTrackInfo(trackInfo bson.M) TrackInfo {
	info := TrackInfo{}
	if id, ok := trackInfo["_id"].(primitive.ObjectID); ok {
		info.ID = id
	}
	if title, ok := trackInfo["title"].(string); ok {
		info.Title = title
	}
	if artist, ok := trackInfo["artist"].(string); ok {
		info.Artist = artist
	}
	if genres, ok := trackInfo["genres"].(bson.A); ok {
		for _, g := range genres {
			if genre, ok := g.(string); ok {
				info.Genres = append(info.Genres, genre)
			}
		}
	}
	return info
}

// getContentBasedRecommendations finds tracks similar to user's favorite tracks
func (s *Service) getContentBasedRecommendations(ctx context.Context, userID primitive.ObjectID, userTracks map[primitive.ObjectID]bool) ([]RecommendationScore, error) {
	userTracksInfo, err := s.getUserTracksWithInfo(ctx, userID)
	if err != nil {
		return nil, err
	}

	if len(userTracksInfo) == 0 {
		return []RecommendationScore{}, nil
	}

	userGenres := make(map[string]int)  // genre -> count
	userArtists := make(map[string]int) // artist -> count

	for _, track := range userTracksInfo {
		for _, genre := range track.Genres {
			userGenres[strings.ToLower(genre)]++
		}
		if track.Artist != "" {
			userArtists[strings.ToLower(track.Artist)]++
		}
	}

	trackScores := make(map[primitive.ObjectID]float64)

	cursor, err := s.db.Collection("track").Find(ctx, bson.M{})
	if err != nil {
		return []RecommendationScore{}, nil
	}
	defer cursor.Close(ctx)

	for cursor.Next(ctx) {
		var track bson.M
		if err := cursor.Decode(&track); err != nil {
			continue
		}

		trackID, ok := track["_id"].(primitive.ObjectID)
		if !ok {
			continue
		}

		if userTracks[trackID] {
			continue
		}

		score := 0.0

		if genres, ok := track["genres"].(bson.A); ok {
			for _, g := range genres {
				if genre, ok := g.(string); ok {
					genreLower := strings.ToLower(genre)
					if count, exists := userGenres[genreLower]; exists {
						score += float64(count) * 1.0 // More weight if user favorited this genre more
					}
				}
			}
		}

		if artist, ok := track["artist"].(string); ok {
			artistLower := strings.ToLower(artist)
			if count, exists := userArtists[artistLower]; exists {
				score += float64(count) * 2.0 // Artists get higher weight
			}
		}

		if score > 0 {
			trackScores[trackID] = score
		}
	}

	var recommendations []RecommendationScore
	for trackID, score := range trackScores {
		recommendations = append(recommendations, RecommendationScore{
			TrackID: trackID,
			Score:   score,
		})
	}

	sort.Slice(recommendations, func(i, j int) bool {
		return recommendations[i].Score > recommendations[j].Score
	})

	return recommendations, nil
}

// combineRecommendations combines CF and CBF recommendations with weighted scores
func (s *Service) combineRecommendations(cfRecs []RecommendationScore, cbfRecs []RecommendationScore, alpha float64) []HybridRecommendation {
	cfMap := make(map[primitive.ObjectID]float64)
	for _, rec := range cfRecs {
		cfMap[rec.TrackID] = rec.Score
	}

	cbfMap := make(map[primitive.ObjectID]float64)
	for _, rec := range cbfRecs {
		cbfMap[rec.TrackID] = rec.Score
	}

	allTrackIDs := make(map[primitive.ObjectID]bool)
	for trackID := range cfMap {
		allTrackIDs[trackID] = true
	}
	for trackID := range cbfMap {
		allTrackIDs[trackID] = true
	}

	cfMax := 0.0
	for _, score := range cfMap {
		if score > cfMax {
			cfMax = score
		}
	}

	cbfMax := 0.0
	for _, score := range cbfMap {
		if score > cbfMax {
			cbfMax = score
		}
	}

	var hybridRecs []HybridRecommendation
	for trackID := range allTrackIDs {
		cfScore := 0.0
		if score, exists := cfMap[trackID]; exists {
			if cfMax > 0 {
				cfScore = score / cfMax // Normalize
			}
		}

		cbfScore := 0.0
		if score, exists := cbfMap[trackID]; exists {
			if cbfMax > 0 {
				cbfScore = score / cbfMax // Normalize
			}
		}

		finalScore := alpha*cfScore + (1-alpha)*cbfScore

		hybridRecs = append(hybridRecs, HybridRecommendation{
			TrackID:    trackID,
			CFScore:    cfScore,
			CBFScore:   cbfScore,
			FinalScore: finalScore,
		})
	}

	return hybridRecs
}

// filterPopularTracksByID removes tracks that user already has from popular tracks
func (s *Service) filterPopularTracksByID(popularTracks []bson.M, userTracks map[primitive.ObjectID]bool) []bson.M {
	var filtered []bson.M
	for _, track := range popularTracks {
		if id, ok := track["_id"].(primitive.ObjectID); ok {
			if !userTracks[id] {
				filtered = append(filtered, track)
			}
		}
	}
	return filtered
}
