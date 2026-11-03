package main

import (
	"charlotte-server/memory"
	"charlotte-server/network"
	"charlotte-server/word"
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

	memory.InitONNX()
	defer memory.DestroyONNX()

	watcher, err := fsnotify.NewWatcher()
    if err != nil {
        log.Fatal(err)
    }
    defer watcher.Close()

	r := gin.Default()
	SetupV1Routes(r, SetupApp(db, watcher))

	log.Println("Server running in port 8080...")
	_ = r.Run(":8080")
}

func SetupApp(db *sql.DB, watcher *fsnotify.Watcher) Deps{
	memRepo := memory.NewMemoryRepo(db)
	memService := memory.NewMemoryServ(memRepo, watcher)
	memService.StartWatcher()
	memHandler := memory.NewMemoryHandler(memService)

	wordService := word.NewWordService()
	wordHandler := word.NewWordHandler(wordService)

	netRepo := network.NewNetRepo(db)
	netServ := network.NewNetServ(netRepo)
	netHand := network.NewNetHand(netServ)

	return Deps{
		mem:  memHandler,
		word: wordHandler,
		net: netHand,
	}
}