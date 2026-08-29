package main

import (
	"charlotte-server/memory"
	"charlotte-server/tts"
	"database/sql"
	_ "embed"
	"log"
	"os"

	sqlite_vec "github.com/asg017/sqlite-vec-go-bindings/cgo"
	"github.com/fsnotify/fsnotify"
	"github.com/gin-gonic/gin"
	_ "github.com/mattn/go-sqlite3"
)

//go:embed schema.sql
var dbSchema string

func main() {
	sqlite_vec.Auto()
	os.MkdirAll("memories", 0755)
	db, err := sql.Open("sqlite3", "memories/memories.db")
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	_, err = db.Exec(dbSchema)
	if err != nil {
		log.Fatal(err)
	}

	watcher, err := fsnotify.NewWatcher()
    if err != nil {
        log.Fatal(err)
    }
    defer watcher.Close()

	r := gin.Default()
	SetupV1Routes(r, SetupApp(db, watcher))

	log.Println("Server jalan di port 8080...")
	_ = r.Run(":8080")
}

func SetupApp(db *sql.DB, watcher *fsnotify.Watcher) Deps{
	ttsService, _ := tts.NewTtsService()
	ttsHandler := tts.NewTtsHandler(ttsService)

	memoryRepo := memory.NewMemoryRepo(db)
	memoryServ := memory.NewMemoryServ(memoryRepo, watcher)
	memoryServ.StartWatcher()
	memoryHandler := memory.NewMemoryHandler(memoryServ)

	return Deps{
		tts: ttsHandler,
		mem: memoryHandler,
	}
}