package user

import "go.mongodb.org/mongo-driver/bson/primitive"

type User struct {
	ID           primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Username     string             `bson:"username" json:"username"`
	Email        string             `bson:"email" json:"email"`
	PasswordHash string             `bson:"password_hash" json:"password_hash"`
	Role         string             `bson:"role" json:"role"` // "user" or "admin"
	CreatedAt    primitive.DateTime `bson:"created_at" json:"created_at"`
}
