package memory

import (
	"encoding/binary"
	"fmt"
	"math"

	"github.com/daulet/tokenizers"
	ort "github.com/yalue/onnxruntime_go"
)

func InitONNX(){
	ort.SetSharedLibraryPath("/usr/lib/libonnxruntime.so")
	err := ort.InitializeEnvironment()
	if err != nil {
		fmt.Println("Error initializing ONNX environment:", err)
	}
}

func DestroyONNX(){
	err := ort.DestroyEnvironment()
	if err != nil {
		fmt.Println("Error destroying ONNX environment:", err)
	}
}

func GenerateEmbedding(text string) []float32 {
	tk, err := tokenizers.FromFile("model/tokenizer.json")
	if err != nil {
		panic(err)
	}
	defer func(){
		err := tk.Close()
		if err != nil {
			fmt.Println("Error closing tokenizer:", err)
		}
	}()
	var encodedOptions []tokenizers.EncodeOption
	encodedOptions = append(encodedOptions, tokenizers.WithReturnTypeIDs())
	encodedOptions = append(encodedOptions, tokenizers.WithReturnAttentionMask())
	encoded := tk.EncodeWithOptions(text, true, encodedOptions...)
	
	ids := encoded.IDs
	mask := encoded.AttentionMask
	seqLen := int64(len(ids))
	inputIDs := make([]int64, seqLen)
	attmask := make([]int64, seqLen)
	tokenTypeIDs := make([]int64, seqLen)
	for i := range ids {
		inputIDs[i] = int64(ids[i])
		attmask[i] = int64(mask[i])
		tokenTypeIDs[i] = 0
	}

	session, err := ort.NewDynamicAdvancedSession("model/model_int8.onnx",
		[]string{"input_ids", "attention_mask", "token_type_ids"}, 
		[]string{"last_hidden_state"},
		nil,
	)
	if err != nil {
		panic(err)
	}
	defer func(){
		err := session.Destroy()
		if err != nil {
			fmt.Println("Error closing session:", err)
		}
	}()
	
	shape := ort.NewShape(1, seqLen)
	inputTensor, err := ort.NewTensor(shape, inputIDs)
	if err != nil {
		fmt.Println("Error creating input tensor:", err)
	}
	maskTensor, err := ort.NewTensor(shape, attmask)
	if err != nil {
		fmt.Println("Error creating mask tensor:", err)
	}
	tokenTypeTensor, err := ort.NewTensor(shape, tokenTypeIDs)
	if err != nil {
		fmt.Println("Error creating token type tensor:", err)
	}
	defer func(){
		err := inputTensor.Destroy()
		if err != nil{
			fmt.Println("Error destroying input tensor:", err)
		}
		err = maskTensor.Destroy()
		if err != nil {
			fmt.Println("Error destroying mask tensor:", err)
		}
		err = tokenTypeTensor.Destroy()
		if err != nil {
			fmt.Println("Error destroying token type tensor:", err)
		}
	}()

	outputTensor, err := ort.NewEmptyTensor[float32](ort.NewShape(1, seqLen, 768))
	if err != nil {
		fmt.Println("Error creating output tensor:", err)
	}
	defer func(){
		err := outputTensor.Destroy()
		if err != nil {
			fmt.Println("Error destroying output tensor:", err)
		}
	}()

	err = session.Run([]ort.ArbitraryTensor{inputTensor, maskTensor, tokenTypeTensor}, []ort.ArbitraryTensor{outputTensor})
	if err != nil {
		panic(err)
	}

	rawOutput := outputTensor.GetData()

	sentenceVec := make([]float32, 768)
	var validTokens int

	for i := 0; i < int(seqLen); i++{
		if attmask[i] == 1{
			validTokens++
			for j := range 768{
				sentenceVec[j] += rawOutput[i*768 + j]
			}
		}
	}

	for j := range 768 {
		sentenceVec[j] /= float32(validTokens)
	}

	var sumSquares float32
	for j := range 768 {
		sumSquares += sentenceVec[j] * sentenceVec[j]
	}

	magnitude := float32(math.Sqrt(float64(sumSquares)))
	for j := range 768 {
		sentenceVec[j] /= magnitude
	}

	return sentenceVec
}

func SerializeFloat32(vec []float32) []byte{
	buf := make([]byte, len(vec)*4)
	for i, f := range vec{
		binary.LittleEndian.PutUint32(buf[i*4:], math.Float32bits(f))
	}
	return buf
}