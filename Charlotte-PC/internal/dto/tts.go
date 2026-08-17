package dto

type TtsResponse struct {
	Audio      []float32 `json:"audio"`
	SampleRate int       `json:"sampleRate"`
}
