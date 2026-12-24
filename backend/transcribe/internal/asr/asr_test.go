package asr

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	sherpa "github.com/k2-fsa/sherpa-onnx-go/sherpa_onnx"
)

// Runs against a real model. Point ASR_TEST_MODEL_DIR at an unpacked
// sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8 directory and ASR_TEST_VAD_MODEL
// at silero_vad.onnx to enable it (scripts/download-models.sh fetches both).
func TestRecognizerTranscribesSampleWavs(t *testing.T) {
	modelDir := os.Getenv("ASR_TEST_MODEL_DIR")
	if modelDir == "" {
		t.Skip("ASR_TEST_MODEL_DIR not set")
	}

	recognizer, err := New(&Config{
		ModelType:  "nemo_transducer",
		ModelDir:   modelDir,
		VADModel:   os.Getenv("ASR_TEST_VAD_MODEL"),
		NumThreads: 4,
		Provider:   "cpu",
	})
	if err != nil {
		t.Fatal(err)
	}
	defer recognizer.Close()

	wavs, _ := filepath.Glob(filepath.Join(modelDir, "test_wavs", "*.wav"))
	if len(wavs) == 0 {
		t.Fatal("no test wavs in model dir")
	}
	for _, path := range wavs {
		wave := sherpa.ReadWave(path)
		if wave == nil {
			t.Fatalf("%s: unable to read wav", path)
		}

		// In production ffmpeg resamples to 16 kHz; the bundled wavs may not be.
		text, err := recognizer.Transcribe(resample(wave.Samples, wave.SampleRate, SampleRate))
		if err != nil {
			t.Fatal(err)
		}
		t.Logf("%s: %s", filepath.Base(path), text)
		if len(strings.Fields(text)) < 3 {
			t.Errorf("%s: transcript too short: %q", path, text)
		}
	}
}

func resample(samples []float32, from int, to int) []float32 {
	if from == to {
		return samples
	}
	out := make([]float32, int(int64(len(samples))*int64(to)/int64(from)))
	for i := range out {
		pos := float64(i) * float64(from) / float64(to)
		j := int(pos)
		frac := float32(pos - float64(j))
		next := min(j+1, len(samples)-1)
		out[i] = samples[j]*(1-frac) + samples[next]*frac
	}
	return out
}
