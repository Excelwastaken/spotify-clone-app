package history

import "go.mongodb.org/mongo-driver/bson/primitive"

type Listen struct {
	ID        primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	UserID    primitive.ObjectID `bson:"user_id" json:"user_id"`
	TrackID   primitive.ObjectID `bson:"track_id" json:"track_id"`
	Timestamp primitive.DateTime `bson:"timestamp" json:"timestamp"`
}
