package sense

import "time"

// OSSnapshot holds a point-in-time capture of OS-level hard sensors.
type OSSnapshot struct {
	Timestamp      time.Time     `json:"timestamp"`
	ProcessName    string        `json:"processName"`
	WindowTitle    string        `json:"windowTitle"`
	OpenApps       []string      `json:"openApps"`
	IdleDuration   time.Duration `json:"-"`
	IdleSeconds    int64         `json:"idleSeconds"`
	IsScreenLocked bool          `json:"isScreenLocked"`
	HasBattery     bool          `json:"hasBattery"`
	BatteryPercent int           `json:"batteryPercent"`
	IsCharging     bool          `json:"isCharging"`
}

// AppSample records a lightweight foreground application sample for the ring buffer.
type AppSample struct {
	Timestamp   time.Time `json:"timestamp"`
	ProcessName string    `json:"processName"`
	WindowTitle string    `json:"windowTitle"`
}

// ActivitySummary summarizes recent app-switching behavior from the ring buffer.
type ActivitySummary struct {
	TotalSamples int      `json:"totalSamples"`
	SwitchCount  int      `json:"switchCount"`
	DominantApp  string   `json:"dominantApp"`
	RecentApps   []string `json:"recentApps"`
}

// TemporalContext combines the current snapshot with previous state and recent patterns.
type TemporalContext struct {
	Current        OSSnapshot      `json:"current"`
	Previous       *OSSnapshot     `json:"previous,omitempty"`
	AppSwitched    bool            `json:"appSwitched"`
	SameAppStreak  int             `json:"sameAppStreak"`
	SameAppSince   time.Time       `json:"sameAppSince"`
	RecentActivity ActivitySummary `json:"recentActivity"`
}

// UserInteractionState tracks active user interactions reported by chat/frontend.
type UserInteractionState struct {
	IsTyping       bool      `json:"isTyping"`
	IsRecording    bool      `json:"isRecording"`
	IsSpeaking     bool      `json:"isSpeaking"`
	LastUserChatAt time.Time `json:"lastUserChatAt"`
}

