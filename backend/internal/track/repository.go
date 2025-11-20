package track

import (
	"context"
	"time"

	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

type Repository struct {
	col *mongo.Collection
}

func NewRepository(db *mongo.Database) *Repository {
	return &Repository{
		col: db.Collection("track"),
	}
}

func (r *Repository) Insert(t *Track) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := r.col.InsertOne(ctx, t)
	return err
}

func (r *Repository) FindAll(filter bson.M) ([]Track, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	cur, err := r.col.Find(ctx, filter)
	if err != nil {
		return nil, err
	}
	defer cur.Close(ctx)

	var tracks []Track
	for cur.Next(ctx) {
		var t Track
		if err := cur.Decode(&t); err != nil {
			return nil, err
		}
		tracks = append(tracks, t)
	}
	return tracks, nil
}

func (r *Repository) FindAllPaginated(filter bson.M, page, limit int64) ([]Track, int64, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	total, err := r.col.CountDocuments(ctx, filter)
	if err != nil {
		return nil, 0, err
	}

	skip := (page - 1) * limit

	findOptions := options.Find()
	findOptions.SetSkip(skip)
	findOptions.SetLimit(limit)
	cur, err := r.col.Find(ctx, filter, findOptions)
	if err != nil {
		return nil, 0, err
	}
	defer cur.Close(ctx)

	var tracks []Track
	for cur.Next(ctx) {
		var t Track
		if err := cur.Decode(&t); err != nil {
			return nil, 0, err
		}
		tracks = append(tracks, t)
	}
	return tracks, total, nil
}

func (r *Repository) GetCollection() *mongo.Collection {
	return r.col
}

func (r *Repository) Update(id primitive.ObjectID, updates bson.M) error {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	_, err := r.col.UpdateOne(ctx, bson.M{"_id": id}, bson.M{"$set": updates})
	return err
}

func (r *Repository) FindByID(id primitive.ObjectID) (*Track, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var track Track
	err := r.col.FindOne(ctx, bson.M{"_id": id}).Decode(&track)
	if err != nil {
		return nil, err
	}
	return &track, nil
}
