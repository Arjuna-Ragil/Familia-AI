package memory

import (
	"database/sql"
	"fmt"
)

type MemoryRepo struct {
	DB *sql.DB
}

func NewMemoryRepo(db *sql.DB) *MemoryRepo {
	return &MemoryRepo{DB: db}
}

func (r *MemoryRepo) UpsertMemory(title, content string) error {
	var id int64
	err := r.DB.QueryRow(`
		INSERT INTO memories (title, content) VALUES (?, ?)
		ON CONFLICT(title) DO UPDATE SET content=excluded.content
		RETURNING id
	`, title, content).Scan(&id)
	if err != nil {
		return err
	}

	textEmbed := title + ". " + content
	vecFloat := GenerateEmbedding(textEmbed)
	vecByte := SerializeFloat32(vecFloat)

	_, err = r.DB.Exec("DELETE FROM memories_vec WHERE rowid = ?", id)
	if err != nil {
		return err
	}
	_, err = r.DB.Exec("INSERT INTO memories_vec (rowid, embedding) VALUES (?, ?)", id, vecByte)
	if err != nil {
		return err
	}
	return nil
}

func (r *MemoryRepo) DeleteMemory(title string) error {
	_, err := r.DB.Exec("DELETE FROM memories_vec WHERE rowid IN (SELECT id FROM memories WHERE title = ?)", title)
	if err != nil {
		return err
	}
	_, err = r.DB.Exec("DELETE FROM memories WHERE title = ?", title)
	return err
}

func (r *MemoryRepo) SearchMemory(query string) ([]string, error) {
	vecFloat := GenerateEmbedding(query)
	vecByte := SerializeFloat32(vecFloat)

	rows, err := r.DB.Query(`
		SELECT m.title, m.content
		FROM memories_vec v
		JOIN memories m ON m.id = v.rowid
		WHERE v.embedding MATCH ? AND k = 5
	`, vecByte)
	if err != nil {
		return nil, err
	}
	defer func(){
		err := rows.Close()
		if err != nil {
			fmt.Println("Error closing memory rows:", err)
		}
	}()

	var results []string
	for rows.Next() {
		var title, content string
		if err := rows.Scan(&title, &content); err != nil {
			continue
		}
		results = append(results, fmt.Sprintf("--- %s ---\n%s\n", title, content))
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return results, nil
}
