package weather

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	defaultForecastDays = 3
	maxForecastDays     = 7
	ipGeoCacheTTL       = 2 * time.Hour
	httpTimeout         = 8 * time.Second
)

type LocationInfo struct {
	Name      string
	Region    string
	Country   string
	Latitude  float64
	Longitude float64
	Timezone  string
	AutoIP    bool
}

type Client struct {
	HTTPClient     *http.Client
	IPWhoIsURL     string
	IPAPIURL       string
	GeocodingBase  string
	ForecastBase   string
	mu             sync.Mutex
	cachedIPGeo    *LocationInfo
	cachedIPGeoExp time.Time
}

func NewClient() *Client {
	return &Client{
		HTTPClient:    &http.Client{Timeout: httpTimeout},
		IPWhoIsURL:    "https://ipwho.is/",
		IPAPIURL:      "http://ip-api.com/json/?fields=status,country,regionName,city,lat,lon,timezone",
		GeocodingBase: "https://geocoding-api.open-meteo.com/v1/search",
		ForecastBase:  "https://api.open-meteo.com/v1/forecast",
	}
}

var defaultClient = NewClient()

// FetchWeatherReport resolves either the given location or auto-detected IP location
// and returns a formatted current + hourly + daily weather report from Open-Meteo.
func FetchWeatherReport(ctx context.Context, location string, days int) (string, error) {
	return defaultClient.FetchReport(ctx, location, days)
}

func (c *Client) FetchReport(ctx context.Context, location string, days int) (string, error) {
	if ctx == nil {
		ctx = context.Background()
	}
	if days <= 0 {
		days = defaultForecastDays
	} else if days > maxForecastDays {
		days = maxForecastDays
	}

	var loc LocationInfo
	var err error
	trimmedLoc := strings.TrimSpace(location)
	if trimmedLoc == "" {
		loc, err = c.detectIPLocation(ctx)
		if err != nil {
			return "", fmt.Errorf("failed to auto-detect device location: %w", err)
		}
	} else {
		loc, err = c.geocodeLocation(ctx, trimmedLoc)
		if err != nil {
			return "", err
		}
	}

	forecast, err := c.fetchForecast(ctx, loc.Latitude, loc.Longitude, days)
	if err != nil {
		return "", err
	}

	return formatWeatherReport(loc, forecast), nil
}

func (c *Client) detectIPLocation(ctx context.Context) (LocationInfo, error) {
	c.mu.Lock()
	if c.cachedIPGeo != nil && time.Now().Before(c.cachedIPGeoExp) {
		cached := *c.cachedIPGeo
		c.mu.Unlock()
		return cached, nil
	}
	c.mu.Unlock()

	loc, err := c.fetchIPWhoIs(ctx)
	if err != nil {
		loc, err = c.fetchIPAPI(ctx)
		if err != nil {
			return LocationInfo{}, err
		}
	}
	loc.AutoIP = true

	c.mu.Lock()
	c.cachedIPGeo = &loc
	c.cachedIPGeoExp = time.Now().Add(ipGeoCacheTTL)
	c.mu.Unlock()

	return loc, nil
}

func (c *Client) fetchIPWhoIs(ctx context.Context) (LocationInfo, error) {
	var resp struct {
		Success   bool    `json:"success"`
		Message   string  `json:"message"`
		City      string  `json:"city"`
		Region    string  `json:"region"`
		Country   string  `json:"country"`
		Latitude  float64 `json:"latitude"`
		Longitude float64 `json:"longitude"`
		Timezone  struct {
			ID string `json:"id"`
		} `json:"timezone"`
	}
	if err := c.getJSON(ctx, c.IPWhoIsURL, &resp); err != nil {
		return LocationInfo{}, err
	}
	if !resp.Success {
		return LocationInfo{}, fmt.Errorf("ipwho.is failed: %s", resp.Message)
	}
	return LocationInfo{
		Name:      resp.City,
		Region:    resp.Region,
		Country:   resp.Country,
		Latitude:  resp.Latitude,
		Longitude: resp.Longitude,
		Timezone:  resp.Timezone.ID,
	}, nil
}

func (c *Client) fetchIPAPI(ctx context.Context) (LocationInfo, error) {
	var resp struct {
		Status     string  `json:"status"`
		Message    string  `json:"message"`
		City       string  `json:"city"`
		RegionName string  `json:"regionName"`
		Country    string  `json:"country"`
		Lat        float64 `json:"lat"`
		Lon        float64 `json:"lon"`
		Timezone   string  `json:"timezone"`
	}
	if err := c.getJSON(ctx, c.IPAPIURL, &resp); err != nil {
		return LocationInfo{}, err
	}
	if resp.Status != "success" {
		return LocationInfo{}, fmt.Errorf("ip-api failed: %s", resp.Message)
	}
	return LocationInfo{
		Name:      resp.City,
		Region:    resp.RegionName,
		Country:   resp.Country,
		Latitude:  resp.Lat,
		Longitude: resp.Lon,
		Timezone:  resp.Timezone,
	}, nil
}

func (c *Client) geocodeLocation(ctx context.Context, query string) (LocationInfo, error) {
	u, err := url.Parse(c.GeocodingBase)
	if err != nil {
		return LocationInfo{}, err
	}
	q := u.Query()
	q.Set("name", query)
	q.Set("count", "1")
	q.Set("language", "en")
	q.Set("format", "json")
	u.RawQuery = q.Encode()

	var resp struct {
		Results []struct {
			Name      string  `json:"name"`
			Admin1    string  `json:"admin1"`
			Country   string  `json:"country"`
			Latitude  float64 `json:"latitude"`
			Longitude float64 `json:"longitude"`
			Timezone  string  `json:"timezone"`
		} `json:"results"`
	}
	if err := c.getJSON(ctx, u.String(), &resp); err != nil {
		return LocationInfo{}, err
	}
	if len(resp.Results) == 0 {
		return LocationInfo{}, fmt.Errorf("location %q not found", query)
	}
	r := resp.Results[0]
	return LocationInfo{
		Name:      r.Name,
		Region:    r.Admin1,
		Country:   r.Country,
		Latitude:  r.Latitude,
		Longitude: r.Longitude,
		Timezone:  r.Timezone,
	}, nil
}

type openMeteoForecast struct {
	Timezone string `json:"timezone"`
	Current  struct {
		Time               string  `json:"time"`
		Temperature        float64 `json:"temperature_2m"`
		RelativeHumidity   float64 `json:"relative_humidity_2m"`
		ApparentTemp       float64 `json:"apparent_temperature"`
		Precipitation      float64 `json:"precipitation"`
		Rain               float64 `json:"rain"`
		WeatherCode        int     `json:"weather_code"`
		WindSpeed          float64 `json:"wind_speed_10m"`
		IsDay              int     `json:"is_day"`
	} `json:"current"`
	Hourly struct {
		Time                     []string  `json:"time"`
		Temperature              []float64 `json:"temperature_2m"`
		PrecipitationProbability []float64 `json:"precipitation_probability"`
		Precipitation            []float64 `json:"precipitation"`
		WeatherCode              []int     `json:"weather_code"`
	} `json:"hourly"`
	Daily struct {
		Time                        []string  `json:"time"`
		WeatherCode                 []int     `json:"weather_code"`
		TempMax                     []float64 `json:"temperature_2m_max"`
		TempMin                     []float64 `json:"temperature_2m_min"`
		PrecipitationProbabilityMax []float64 `json:"precipitation_probability_max"`
		PrecipitationSum            []float64 `json:"precipitation_sum"`
	} `json:"daily"`
}

func (c *Client) fetchForecast(ctx context.Context, lat, lon float64, days int) (*openMeteoForecast, error) {
	u, err := url.Parse(c.ForecastBase)
	if err != nil {
		return nil, err
	}
	q := u.Query()
	q.Set("latitude", fmt.Sprintf("%.4f", lat))
	q.Set("longitude", fmt.Sprintf("%.4f", lon))
	q.Set("timezone", "auto")
	q.Set("forecast_days", fmt.Sprintf("%d", days))
	q.Set("current", "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,wind_speed_10m,is_day")
	q.Set("hourly", "temperature_2m,precipitation_probability,precipitation,weather_code")
	q.Set("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum")
	u.RawQuery = q.Encode()

	var forecast openMeteoForecast
	if err := c.getJSON(ctx, u.String(), &forecast); err != nil {
		return nil, err
	}
	return &forecast, nil
}

func (c *Client) getJSON(ctx context.Context, rawURL string, target any) error {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
	if err != nil {
		return err
	}
	req.Header.Set("User-Agent", "Familia-PC/1.0")

	resp, err := c.HTTPClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("HTTP %d from %s", resp.StatusCode, rawURL)
	}
	return json.NewDecoder(resp.Body).Decode(target)
}

func formatLocationLabel(loc LocationInfo) string {
	var parts []string
	if strings.TrimSpace(loc.Name) != "" {
		parts = append(parts, loc.Name)
	}
	if strings.TrimSpace(loc.Region) != "" && !strings.EqualFold(loc.Region, loc.Name) {
		parts = append(parts, loc.Region)
	}
	if strings.TrimSpace(loc.Country) != "" {
		parts = append(parts, loc.Country)
	}
	label := strings.Join(parts, ", ")
	if label == "" {
		label = fmt.Sprintf("%.2f, %.2f", loc.Latitude, loc.Longitude)
	}
	if loc.AutoIP {
		label += " (auto-detected via device IP)"
	}
	return label
}

func formatWeatherReport(loc LocationInfo, f *openMeteoForecast) string {
	var sb strings.Builder
	tz := f.Timezone
	if tz == "" {
		tz = loc.Timezone
	}

	fmt.Fprintf(&sb, "Weather for %s [timezone: %s]:\n", formatLocationLabel(loc), tz)
	fmt.Fprintf(&sb, "- Current (%s): %s, %.1f°C (feels like %.1f°C), humidity %.0f%%, wind %.1f km/h, precipitation %.1f mm\n",
		f.Current.Time,
		DescribeWMOCode(f.Current.WeatherCode),
		f.Current.Temperature,
		f.Current.ApparentTemp,
		f.Current.RelativeHumidity,
		f.Current.WindSpeed,
		f.Current.Precipitation,
	)

	// Next 18 hours breakdown (starting at or after current time)
	startIdx := 0
	for i, tStr := range f.Hourly.Time {
		if tStr >= f.Current.Time {
			startIdx = i
			break
		}
	}
	endIdx := startIdx + 18
	if endIdx > len(f.Hourly.Time) {
		endIdx = len(f.Hourly.Time)
	}

	if startIdx < endIdx {
		var peakProb float64 = -1
		peakTime := ""
		var hourlyParts []string

		for i := startIdx; i < endIdx; i++ {
			prob := sliceVal(f.Hourly.PrecipitationProbability, i)
			precip := sliceVal(f.Hourly.Precipitation, i)
			temp := sliceVal(f.Hourly.Temperature, i)
			code := sliceInt(f.Hourly.WeatherCode, i)

			if prob > peakProb {
				peakProb = prob
				peakTime = shortHour(f.Hourly.Time[i])
			}

			// Sample every 2 hours (plus any hour with significant rain chance >= 40%)
			if (i-startIdx)%2 == 0 || prob >= 40 || precip > 0 {
				hourlyParts = append(hourlyParts, fmt.Sprintf("%s: %s %.0f°C (rain %.0f%%, %.1fmm)",
					shortHour(f.Hourly.Time[i]),
					DescribeWMOCode(code),
					temp,
					prob,
					precip,
				))
			}
		}

		if peakProb >= 0 {
			fmt.Fprintf(&sb, "- Rain Risk (next 18h): peak %.0f%% around %s\n", peakProb, peakTime)
		}
		if len(hourlyParts) > 0 {
			fmt.Fprintf(&sb, "- Upcoming Hours: %s\n", strings.Join(hourlyParts, " | "))
		}
	}

	if len(f.Daily.Time) > 0 {
		sb.WriteString("- Daily Forecast:\n")
		for i, day := range f.Daily.Time {
			fmt.Fprintf(&sb, "  * %s: %s, %.0f°C–%.0f°C, max rain chance %.0f%%, total precip %.1f mm\n",
				day,
				DescribeWMOCode(sliceInt(f.Daily.WeatherCode, i)),
				sliceVal(f.Daily.TempMin, i),
				sliceVal(f.Daily.TempMax, i),
				sliceVal(f.Daily.PrecipitationProbabilityMax, i),
				sliceVal(f.Daily.PrecipitationSum, i),
			)
		}
	}

	return strings.TrimSpace(sb.String())
}

func shortHour(iso string) string {
	if idx := strings.Index(iso, "T"); idx >= 0 && len(iso) >= idx+6 {
		return iso[idx+1 : idx+6]
	}
	return iso
}

func sliceVal(s []float64, idx int) float64 {
	if idx >= 0 && idx < len(s) {
		return s[idx]
	}
	return 0
}

func sliceInt(s []int, idx int) int {
	if idx >= 0 && idx < len(s) {
		return s[idx]
	}
	return 0
}

// DescribeWMOCode maps WMO Weather interpretation codes used by Open-Meteo to English labels.
func DescribeWMOCode(code int) string {
	switch code {
	case 0:
		return "Clear sky"
	case 1:
		return "Mainly clear"
	case 2:
		return "Partly cloudy"
	case 3:
		return "Overcast"
	case 45, 48:
		return "Foggy"
	case 51:
		return "Light drizzle"
	case 53:
		return "Moderate drizzle"
	case 55:
		return "Dense drizzle"
	case 56, 57:
		return "Freezing drizzle"
	case 61:
		return "Slight rain"
	case 63:
		return "Moderate rain"
	case 65:
		return "Heavy rain"
	case 66, 67:
		return "Freezing rain"
	case 71, 73, 75, 77:
		return "Snow"
	case 80:
		return "Slight rain showers"
	case 81:
		return "Moderate rain showers"
	case 82:
		return "Violent rain showers"
	case 85, 86:
		return "Snow showers"
	case 95:
		return "Thunderstorm"
	case 96, 99:
		return "Thunderstorm with hail"
	default:
		return fmt.Sprintf("Weather code %d", code)
	}
}
