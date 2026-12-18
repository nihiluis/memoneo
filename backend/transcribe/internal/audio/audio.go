// Package audio decodes uploaded recordings (m4a, webm, ogg, wav, ...) with ffmpeg.
package audio

import (
	"bytes"
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"os/exec"
	"strconv"
)

var ErrTooLong = errors.New("audio is too long")

type Decoder struct {
	SampleRate int
	MaxSeconds int
}

// Decode returns mono float32 samples in [-1, 1] at d.SampleRate.
func (d *Decoder) Decode(ctx context.Context, path string) ([]float32, error) {
	// Decode one second past the limit so over-long audio is rejected instead of silently cut.
	cmd := exec.CommandContext(ctx, "ffmpeg",
		"-nostdin", "-hide_banner", "-loglevel", "error",
		"-i", path,
		"-t", strconv.Itoa(d.MaxSeconds+1),
		"-f", "s16le", "-acodec", "pcm_s16le", "-ac", "1", "-ar", strconv.Itoa(d.SampleRate),
		"-",
	)
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return nil, fmt.Errorf("ffmpeg: %w: %s", err, bytes.TrimSpace(stderr.Bytes()))
	}

	pcm := stdout.Bytes()
	samples := make([]float32, len(pcm)/2)
	for i := range samples {
		samples[i] = float32(int16(binary.LittleEndian.Uint16(pcm[i*2:]))) / 32768
	}
	if len(samples) > d.MaxSeconds*d.SampleRate {
		return nil, ErrTooLong
	}
	return samples, nil
}
