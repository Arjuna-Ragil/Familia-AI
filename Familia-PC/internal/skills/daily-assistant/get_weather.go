package dailyassistant

import (
	"context"
	"encoding/json"
	"strings"
	"time"

	"Familia/internal/helpers"
	"Familia/internal/helpers/weather"
)

type GetWeatherArgs struct {
	Location string `json:"location,omitempty"` // Optional city/region; leave empty to auto-detect via IP
	Days     int    `json:"days,omitempty"`     // Optional forecast days (1-7, default 3)
}

func init() {
	helpers.RegisterTool("get_weather", runGetWeather)
}

func runGetWeather(argumentsJSON string) string {
	var args GetWeatherArgs
	if strings.TrimSpace(argumentsJSON) != "" {
		if err := json.Unmarshal([]byte(argumentsJSON), &args); err != nil {
			return "Error parsing get_weather arguments: " + err.Error()
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	report, err := weather.FetchWeatherReport(ctx, args.Location, args.Days)
	if err != nil {
		return "Error fetching weather: " + err.Error()
	}
	return report
}
