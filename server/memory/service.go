package memory

import (
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/fsnotify/fsnotify"
)

type MemoryServ struct{
	MemoryRepo *MemoryRepo
	Watcher    *fsnotify.Watcher
}

func NewMemoryServ(memoryRepo *MemoryRepo, watcher *fsnotify.Watcher) *MemoryServ {
	return &MemoryServ{MemoryRepo: memoryRepo, Watcher: watcher}
}

func (s *MemoryServ) StartWatcher() {
	folderPath := filepath.Join(".", "memories")
	err := os.MkdirAll(folderPath, 0755)
	if err != nil {
		fmt.Println("Error creating folder:", err)
	}
	err = s.Watcher.Add(folderPath)
	if err != nil {
		fmt.Println("Error adding folder to watcher:", err)
	}

	go func() {
		for {
			select {
			case event, ok := <-s.Watcher.Events:
				if !ok {
					return
				}
				if !strings.HasSuffix(event.Name, ".txt") || filepath.Base(filepath.Dir(event.Name)) != "memories" {
					continue
				}
				title := filepath.Base(event.Name)

				if event.Op&fsnotify.Write == fsnotify.Write || event.Op&fsnotify.Create == fsnotify.Create {
					content, err := os.ReadFile(event.Name)
					if err == nil {
						err := s.MemoryRepo.UpsertMemory(title, string(content))
						if err != nil {
							fmt.Println("Error upserting memory:", err)
						}
					}
				} else if event.Op&fsnotify.Remove == fsnotify.Remove || event.Op&fsnotify.Rename == fsnotify.Rename {
					err := s.MemoryRepo.DeleteMemory(title)
					if err != nil {
						fmt.Println("Error deleting memory:", err)
					}
				}
			case err, ok := <-s.Watcher.Errors:
				if !ok {
					return
				}
				fmt.Println("Watcher error:", err)
			}
		}
	}()
}

func (s *MemoryServ) SaveMemory(title, content string) error {
	folderPath := filepath.Join(".", "memories")
	if err := os.MkdirAll(folderPath, 0755); err != nil {
		fmt.Println("failed to create folder")
	}

	if !strings.HasSuffix(title, ".txt") {
		title += ".txt"
	}
	path := filepath.Join(folderPath, title)
	return os.WriteFile(path, []byte(content), 0755)
}

func (s *MemoryServ) GetMemory(query string) (string, error) {
	results, err := s.MemoryRepo.SearchMemory(query)
	if err != nil {
		return "Error searching memories", err
	}

	if len(results) > 0 {
		return strings.Join(results, "\n"), nil
	}
	return "No memory found matching query: " + query, nil
}

func (s *MemoryServ) UpdateMemory(title, newContent, mode string) error {
	if !strings.HasSuffix(title, ".txt") {
		title += ".txt"
	}
	path := filepath.Join(".", "memories", title)
	
	switch mode {
	case "overwrite":
		if err := os.WriteFile(path, []byte(newContent), 0755); err != nil {
			return err
		}
		return nil
	case "append":
		file, err := os.OpenFile(path, os.O_APPEND|os.O_WRONLY, 0755)
		if err != nil {
			return err
		}
		defer func(){
			err := file.Close()
			if err != nil {
				fmt.Println("Error closing memory file:", err)
			}
		}()
		if _, err = file.WriteString("\n" + newContent); err != nil {
			return err
		}
		return nil
	}
	return fmt.Errorf("unknown update mode: %s", mode)
}

func (s *MemoryServ) DeleteMemory(title string) error {
	if !strings.HasSuffix(title, ".txt") {
		title += ".txt"
	}
	folderPath := filepath.Join(".", "memories")
	trashPath := filepath.Join(folderPath, "trash")
	err := os.MkdirAll(trashPath, 0755)
	if err != nil {
		return err
	}
	
	file := filepath.Join(folderPath, title)
	trash := filepath.Join(trashPath, title)
	
	if err := os.Rename(file, trash); err != nil {
		return err
	}
	return nil
}