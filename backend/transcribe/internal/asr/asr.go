// Package asr turns 16 kHz mono samples into text with sherpa-onnx.
package asr

import (
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	sherpa "github.com/k2-fsa/sherpa-onnx-go/sherpa_onnx"
)

const SampleRate = 16000

type Config struct {
	// nemo_transducer (Parakeet, Nemotron offline) or whisper.
	ModelType string
	// Directory with the model's encoder/decoder(/joiner) .onnx files and tokens.txt.
	ModelDir string
	// Silero VAD model. Recordings are split into speech segments with it: decoding
	// minutes of audio in one pass drops text, and Whisper only sees 30 s at a time.
	VADModel string
	// Optional language hint (whisper only), e.g. "de". Empty means auto-detect.
	Language   string
	NumThreads int
	Provider   string
}

type Transcriber interface {
	Transcribe(samples []float32) (string, error)
}

// Recognizer is not safe for concurrent use; jobs are processed one at a time.
type Recognizer struct {
	config     *Config
	recognizer *sherpa.OfflineRecognizer
	// Longest segment handed to the model in one go.
	maxSegmentSeconds float32
}

func New(config *Config) (*Recognizer, error) {
	modelConfig := sherpa.OfflineModelConfig{
		NumThreads: config.NumThreads,
		Provider:   config.Provider,
		ModelType:  config.ModelType,
	}

	var err error
	maxSegmentSeconds := float32(25)
	switch config.ModelType {
	case "nemo_transducer":
		t := &modelConfig.Transducer
		if t.Encoder, err = findModelFile(config.ModelDir, "encoder"); err != nil {
			return nil, err
		}
		if t.Decoder, err = findModelFile(config.ModelDir, "decoder"); err != nil {
			return nil, err
		}
		if t.Joiner, err = findModelFile(config.ModelDir, "joiner"); err != nil {
			return nil, err
		}
	case "whisper":
		w := &modelConfig.Whisper
		if w.Encoder, err = findModelFile(config.ModelDir, "encoder"); err != nil {
			return nil, err
		}
		if w.Decoder, err = findModelFile(config.ModelDir, "decoder"); err != nil {
			return nil, err
		}
		w.Language = config.Language
		w.Task = "transcribe"
		w.TailPaddings = -1
		// Whisper's window is 30 s; leave room for the tail padding.
		maxSegmentSeconds = 20
		// sherpa-onnx infers the whisper variant from the files, not ModelType.
		modelConfig.ModelType = ""
	default:
		return nil, fmt.Errorf("unsupported ASR_MODEL_TYPE %q (use nemo_transducer or whisper)", config.ModelType)
	}

	tokens, err := filepath.Glob(filepath.Join(config.ModelDir, "*tokens.txt"))
	if err != nil || len(tokens) == 0 {
		return nil, fmt.Errorf("no tokens.txt in %s", config.ModelDir)
	}
	modelConfig.Tokens = tokens[0]

	if _, err := os.Stat(config.VADModel); err != nil {
		return nil, fmt.Errorf("vad model: %w", err)
	}

	recognizer := sherpa.NewOfflineRecognizer(&sherpa.OfflineRecognizerConfig{
		FeatConfig:     sherpa.FeatureConfig{SampleRate: SampleRate, FeatureDim: 80},
		ModelConfig:    modelConfig,
		DecodingMethod: "greedy_search",
	})
	if recognizer == nil {
		return nil, fmt.Errorf("unable to load %s model from %s", config.ModelType, config.ModelDir)
	}

	return &Recognizer{config: config, recognizer: recognizer, maxSegmentSeconds: maxSegmentSeconds}, nil
}

func (r *Recognizer) Close() {
	sherpa.DeleteOfflineRecognizer(r.recognizer)
}

func (r *Recognizer) Transcribe(samples []float32) (string, error) {
	segments := r.speechSegments(samples)
	texts := make([]string, 0, len(segments))
	for _, segment := range segments {
		stream := sherpa.NewOfflineStream(r.recognizer)
		stream.AcceptWaveform(SampleRate, segment)
		r.recognizer.Decode(stream)
		text := strings.TrimSpace(stream.GetResult().Text)
		sherpa.DeleteOfflineStream(stream)

		if text != "" {
			texts = append(texts, text)
		}
	}

	return strings.Join(texts, " "), nil
}

func (r *Recognizer) speechSegments(samples []float32) [][]float32 {
	const windowSize = 512
	vad := sherpa.NewVoiceActivityDetector(&sherpa.VadModelConfig{
		SileroVad: sherpa.SileroVadModelConfig{
			Model:              r.config.VADModel,
			Threshold:          0.5,
			MinSilenceDuration: 0.5,
			MinSpeechDuration:  0.25,
			WindowSize:         windowSize,
			MaxSpeechDuration:  r.maxSegmentSeconds,
		},
		SampleRate: SampleRate,
		NumThreads: 1,
		Provider:   "cpu",
	}, float32(len(samples))/SampleRate+1)
	defer sherpa.DeleteVoiceActivityDetector(vad)

	var segments [][]float32
	drain := func() {
		for !vad.IsEmpty() {
			segments = append(segments, vad.Front().Samples)
			vad.Pop()
		}
	}

	for start := 0; start < len(samples); start += windowSize {
		end := min(start+windowSize, len(samples))
		vad.AcceptWaveform(samples[start:end])
		drain()
	}
	vad.Flush()
	drain()

	return segments
}

// findModelFile picks e.g. encoder.int8.onnx over encoder.onnx when both exist.
func findModelFile(dir string, part string) (string, error) {
	matches, err := filepath.Glob(filepath.Join(dir, "*"+part+"*.onnx"))
	if err != nil || len(matches) == 0 {
		return "", fmt.Errorf("no %s .onnx file in %s", part, dir)
	}
	sort.SliceStable(matches, func(i, j int) bool {
		return strings.Contains(matches[i], "int8") && !strings.Contains(matches[j], "int8")
	})
	return matches[0], nil
}
