package sense

import (
	"context"
	"runtime"
	"strings"
	"sync"
	"time"
)

const (
	defaultSampleInterval = 2 * time.Minute
	defaultMaxSamples     = 30
)

// StateTracker maintains thread-safe OS sensor history and frontend interaction state.
type StateTracker struct {
	mu              sync.RWMutex
	snapshotFn      func() OSSnapshot
	foregroundFn    func() (string, string)
	nowFn           func() time.Time
	maxSamples      int
	sampleInterval  time.Duration
	samplingEnabled bool
	toggleCh        chan bool

	samples      []AppSample
	lastSnapshot *OSSnapshot
	sameAppStreak int
	sameAppSince  time.Time

	interaction UserInteractionState
}

// NewStateTracker creates a StateTracker wired to the live OS sensor functions.
func NewStateTracker() *StateTracker {
	return NewStateTrackerWithFuncs(GetOSSnapshot, GetForegroundApp, time.Now)
}

// NewStateTrackerWithFuncs allows injecting custom sensor/clock functions for testing.
func NewStateTrackerWithFuncs(
	snapshotFn func() OSSnapshot,
	foregroundFn func() (string, string),
	nowFn func() time.Time,
) *StateTracker {
	return &StateTracker{
		snapshotFn:     snapshotFn,
		foregroundFn:   foregroundFn,
		nowFn:          nowFn,
		maxSamples:     defaultMaxSamples,
		sampleInterval: defaultSampleInterval,
		toggleCh:       make(chan bool, 4),
		samples:        make([]AppSample, 0, defaultMaxSamples),
	}
}

// Start runs the lightweight background 2-minute foreground sampler loop until ctx is canceled.
func (t *StateTracker) Start(ctx context.Context, initialEnabled bool) {
	if runtime.GOOS != "windows" {
		return
	}

	t.SetSamplingEnabled(initialEnabled)

	go func() {
		var ticker *time.Ticker
		var tickCh <-chan time.Time

		applyState := func(enabled bool) {
			if enabled {
				if ticker == nil {
					ticker = time.NewTicker(t.sampleInterval)
					tickCh = ticker.C
					t.RecordAppSample()
				}
			} else {
				if ticker != nil {
					ticker.Stop()
					ticker = nil
					tickCh = nil
				}
			}
		}

		t.mu.RLock()
		enabled := t.samplingEnabled
		t.mu.RUnlock()
		applyState(enabled)

		defer func() {
			if ticker != nil {
				ticker.Stop()
			}
		}()

		for {
			select {
			case <-ctx.Done():
				return
			case next := <-t.toggleCh:
				applyState(next)
			case <-tickCh:
				t.RecordAppSample()
			}
		}
	}()
}

// SetSamplingEnabled dynamically starts or stops the 2-minute foreground sampler.
func (t *StateTracker) SetSamplingEnabled(enabled bool) {
	t.mu.Lock()
	changed := t.samplingEnabled != enabled
	t.samplingEnabled = enabled
	if !enabled {
		t.samples = t.samples[:0]
	}
	t.mu.Unlock()

	if changed {
		select {
		case t.toggleCh <- enabled:
		default:
		}
	}
}

// RecordAppSample captures the current foreground app and appends it to the ring buffer.
func (t *StateTracker) RecordAppSample() {
	if t.foregroundFn == nil {
		return
	}
	proc, title := t.foregroundFn()
	if strings.TrimSpace(proc) == "" {
		return
	}

	sample := AppSample{
		Timestamp:   t.nowFn(),
		ProcessName: proc,
		WindowTitle: title,
	}

	t.mu.Lock()
	defer t.mu.Unlock()

	if len(t.samples) >= t.maxSamples {
		copy(t.samples, t.samples[1:])
		t.samples[len(t.samples)-1] = sample
		return
	}
	t.samples = append(t.samples, sample)
}

// SummarizeRecentActivity returns a summary of the ring buffer without mutating it.
func (t *StateTracker) SummarizeRecentActivity() ActivitySummary {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.summarizeLocked()
}

func (t *StateTracker) summarizeLocked() ActivitySummary {
	total := len(t.samples)
	if total == 0 {
		return ActivitySummary{RecentApps: []string{}}
	}

	counts := make(map[string]int)
	switchCount := 0
	var prevProc string

	for i, s := range t.samples {
		counts[s.ProcessName]++
		if i > 0 && !strings.EqualFold(s.ProcessName, prevProc) {
			switchCount++
		}
		prevProc = s.ProcessName
	}

	dominant := ""
	maxCount := 0
	for proc, c := range counts {
		if c > maxCount {
			maxCount = c
			dominant = proc
		}
	}

	seen := make(map[string]struct{})
	recent := make([]string, 0, 5)
	for i := total - 1; i >= 0 && len(recent) < 5; i-- {
		p := t.samples[i].ProcessName
		key := strings.ToLower(p)
		if _, ok := seen[key]; !ok {
			seen[key] = struct{}{}
			recent = append(recent, p)
		}
	}

	return ActivitySummary{
		TotalSamples: total,
		SwitchCount:  switchCount,
		DominantApp:  dominant,
		RecentApps:   recent,
	}
}

// UpdateInteraction updates the user's current chat/mic/TTS activity state from the frontend.
func (t *StateTracker) UpdateInteraction(isTyping, isRecording, isSpeaking bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.interaction.IsTyping = isTyping
	t.interaction.IsRecording = isRecording
	t.interaction.IsSpeaking = isSpeaking
}

// MarkUserChatActivity records the timestamp of the user's latest chat interaction.
func (t *StateTracker) MarkUserChatActivity() {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.interaction.LastUserChatAt = t.nowFn()
}

// GetInteractionState returns a copy of the current user interaction state.
func (t *StateTracker) GetInteractionState() UserInteractionState {
	t.mu.RLock()
	defer t.mu.RUnlock()
	return t.interaction
}

// CaptureAndCompare captures a fresh OS snapshot and compares it against the previous check.
func (t *StateTracker) CaptureAndCompare() TemporalContext {
	current := t.snapshotFn()

	t.mu.Lock()
	defer t.mu.Unlock()

	var prevCopy *OSSnapshot
	appSwitched := false

	if t.lastSnapshot == nil {
		t.sameAppStreak = 1
		t.sameAppSince = current.Timestamp
	} else {
		snapshotVal := *t.lastSnapshot
		prevCopy = &snapshotVal

		if current.ProcessName != "" && strings.EqualFold(current.ProcessName, t.lastSnapshot.ProcessName) {
			t.sameAppStreak++
		} else {
			appSwitched = true
			t.sameAppStreak = 1
			t.sameAppSince = current.Timestamp
		}
	}

	recent := t.summarizeLocked()

	stored := current
	t.lastSnapshot = &stored

	return TemporalContext{
		Current:        current,
		Previous:       prevCopy,
		AppSwitched:    appSwitched,
		SameAppStreak:  t.sameAppStreak,
		SameAppSince:   t.sameAppSince,
		RecentActivity: recent,
	}
}

