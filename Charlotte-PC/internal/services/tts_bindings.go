//go:build bindings

package services

// Dummy TtsService for Wails bindings generator to prevent loading CGO dependencies
// and triggering DLL conflicts.
type TtsService struct {}

func NewTtsService() (*TtsService, error) {
	return &TtsService{}, nil
}

func (s *TtsService) Generate(text string) ([]float32, int, error) {
	return nil, 0, nil
}
