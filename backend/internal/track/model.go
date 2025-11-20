package track

import "go.mongodb.org/mongo-driver/bson/primitive"

type Track struct {
	ID          primitive.ObjectID `bson:"_id,omitempty" json:"id"`
	Title       string             `bson:"title" json:"title"`
	Artist      string             `bson:"artist" json:"artist"`
	Album       string             `bson:"album" json:"album"`
	Genres      []string           `bson:"genres" json:"genres"`
	DurationSec int                `bson:"duration_sec" json:"duration_sec"`
	// 👉 вот эти два поля добавляем
	AlbumCover string `bson:"album_cover,omitempty" json:"album_cover,omitempty"`
	SpotifyURL string `bson:"spotify_url,omitempty" json:"spotify_url,omitempty"`

	// если ты будешь позже проигрывать локальные файлы
	FilePath string `bson:"file_path,omitempty" json:"file_path,omitempty"`
}
