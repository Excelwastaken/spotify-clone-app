package favorites

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/mongo"
)

type Repository struct {
	col *mongo.Collection
}

func NewRepository(db *mongo.Database) *Repository {
	return &Repository{
		col: db.Collection("favorites"),
	}
}

func (r *Repository) Insert(f *Favorite) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := r.col.InsertOne(ctx, f)
	return err
}

func (r *Repository) Delete(userID, trackID interface{}) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := r.col.DeleteOne(ctx, bson.M{
		"user_id":  userID,
		"track_id": trackID,
	})
	return err
}

func (r *Repository) Exists(userID, trackID interface{}) (bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	count, err := r.col.CountDocuments(ctx, bson.M{
		"user_id":  userID,
		"track_id": trackID,
	})
	return count > 0, err
}

func (r *Repository) GetFavoritesWithTracks(userID interface{}, db *mongo.Database) ([]bson.M, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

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
		{
			{Key: "$unwind", Value: bson.D{
				{Key: "path", Value: "$track_info"},
				{Key: "preserveNullAndEmptyArrays", Value: true},
			}},
		},
		{
			{Key: "$project", Value: bson.D{
				{Key: "_id", Value: 1},
				{Key: "track_id", Value: 1},
				{Key: "created_at", Value: 1},
				{Key: "track_info.title", Value: 1},
				{Key: "track_info.artist", Value: 1},
				{Key: "track_info.genres", Value: 1},
				{Key: "track_info.spotify_url", Value: 1},
				{Key: "track_info.album_cover", Value: 1},
				{Key: "track_info.duration_sec", Value: 1},
			}},
		},
		{
			{Key: "$sort", Value: bson.D{{Key: "created_at", Value: -1}}},
		},
	}

	cursor, err := db.Collection("favorites").Aggregate(ctx, pipeline)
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

