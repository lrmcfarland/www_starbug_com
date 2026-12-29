import React, { useState, useEffect, useRef } from "react";
import DatePicker from "react-datepicker";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import "react-datepicker/dist/react-datepicker.css";
import { CascadeSelect } from "primereact/cascadeselect";
import Plot from "react-plotly.js";

const MARKED_TIME_FORMAT = "yyyy-MM-dd'T'HH:mm:ss.SSSXXX";
const DATE_PICKER_FORMAT = "yyyy-MM-dd'T'HH:mm:ss";

type KeyboardTimeInputProps = {
  value: string;
  onChange: (time: string) => void;
};

type TimezoneGroup = {
  zone: string;
  zones: TimezoneOption[];
};

type TimezoneOption = {
  city: string;
  code?: string;
  zones?: TimezoneOption[];
};

type Measurement = { value: number; units: string };
type TimestampedMeasurement = Measurement & { timestamp: number };
type DailyBodyPositionData = {
  time: string[];
  altitude: number[];
  azimuth: number[];
};

function isDailyBodyPositionData(
  data: unknown,
): data is DailyBodyPositionData {
  if (
    typeof data !== "object" ||
    data === null ||
    !("time" in data) ||
    !("altitude" in data) ||
    !("azimuth" in data) ||
    !Array.isArray(data.time) ||
    !Array.isArray(data.altitude) ||
    !Array.isArray(data.azimuth) ||
    data.time.length === 0 ||
    data.time.length !== data.altitude.length ||
    data.time.length !== data.azimuth.length
  ) {
    return false;
  }

  return (
    data.time.every(
      (time: unknown) =>
        typeof time === "string" && Number.isFinite(Date.parse(time)),
    ) &&
    data.altitude.every(
      (altitude: unknown) =>
        typeof altitude === "number" && Number.isFinite(altitude),
    ) &&
    data.azimuth.every(
      (azimuth: unknown) =>
        typeof azimuth === "number" && Number.isFinite(azimuth),
    )
  );
}

type DailyBodyPositionPoint = {
  time: string;
  altitude: number;
  azimuth: number;
};

function useDailyBodyPosition(
  endpoint: string,
  bodyName: string,
  markedTime: string,
  observerLatitude: string,
  observerLongitude: string,
  isLongitudeWest: boolean,
) {
  const [points, setPoints] = useState<DailyBodyPositionPoint[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrentRequest = true;
    setPoints(null);
    setError(null);

    const latitude = Number(observerLatitude);
    const longitude = Number(observerLongitude);
    if (
      observerLatitude.trim() === "" ||
      observerLongitude.trim() === "" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return () => {
        isCurrentRequest = false;
      };
    }

    const fetchPath = async () => {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            datetime: markedTime,
            "observer latitude": { value: latitude, units: "degrees" },
            "observer longitude": {
              value: convertLongitudeToBackendWest(longitude, isLongitudeWest),
              units: "degrees",
            },
          }),
        });
        const data: unknown = await response.json();
        if (!response.ok || !isDailyBodyPositionData(data)) {
          const errorMessage =
            typeof data === "object" &&
            data !== null &&
            "error" in data &&
            typeof data.error === "string"
              ? data.error
              : `Unable to retrieve the ${bodyName} path`;
          throw new Error(errorMessage);
        }

        if (isCurrentRequest) {
          setPoints(
            data.time.map((time, index) => ({
              time,
              altitude: data.altitude[index],
              azimuth: data.azimuth[index],
            })),
          );
        }
      } catch (requestError) {
        if (isCurrentRequest) {
          setError(getRequestErrorMessage(requestError));
        }
      }
    };

    void fetchPath();
    return () => {
      isCurrentRequest = false;
    };
  }, [
    endpoint,
    bodyName,
    markedTime,
    observerLatitude,
    observerLongitude,
    isLongitudeWest,
  ]);

  return { points, error };
}

type CombinedDailyPositionPlotProps = {
  markedTime: string;
  observerLatitude: string;
  observerLongitude: string;
  isLongitudeWest: boolean;
  decimalPlaces: number;
  sunPath: DailyBodyPositionPoint[] | null;
  sunPathError: string | null;
  sunAltitude: TimestampedMeasurement | null;
  sunAzimuth: TimestampedMeasurement | null;
  moonPath: DailyBodyPositionPoint[] | null;
  moonPathError: string | null;
  moonAltitude: TimestampedMeasurement | null;
  moonAzimuth: TimestampedMeasurement | null;
};

function CombinedDailyPositionPlot({
  markedTime,
  observerLatitude,
  observerLongitude,
  isLongitudeWest,
  decimalPlaces,
  sunPath,
  sunPathError,
  sunAltitude,
  sunAzimuth,
  moonPath,
  moonPathError,
  moonAltitude,
  moonAzimuth,
}: CombinedDailyPositionPlotProps) {
  const markedTimestamp = new Date(markedTime).getTime();
  const latitude = Number(observerLatitude);
  const longitude = Number(observerLongitude);
  const hasValidObserverCoordinates =
    observerLatitude.trim() !== "" &&
    observerLongitude.trim() !== "" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;
  const latitudeDMS = formatDMSString(decimalToDMS(latitude, { decimalPlaces }), {
    decimalPlaces,
  });
  const longitudeDMS = formatDMSString(
    decimalToDMS(longitude, { decimalPlaces }),
    { decimalPlaces },
  );
  const observerSubtitle = hasValidObserverCoordinates
    ? `Lat ${latitudeDMS}, Lon ${longitudeDMS} ${isLongitudeWest ? "W" : "E"}`
    : "Observer: TBD";
  const plotTitle = `${markedTime.slice(0, 10)}`;

  return (
    <fieldset>
      <legend>Altitude over time for the day</legend>
      {sunPathError && (
        <p className="navigator-sun-position-error" role="status">
          {sunPathError}
        </p>
      )}
      {moonPathError && (
        <p className="navigator-moon-position-error" role="status">
          {moonPathError}
        </p>
      )}
      {(sunPath || moonPath) && (
        <Plot
          data={[
            ...(sunPath
              ? [
                  {
                    x: sunPath.map((point) => point.time),
                    y: sunPath.map((point) => point.altitude),
                    customdata: sunPath.map((point) =>
                      convertSouthAzimuthToNorth(point.azimuth),
                    ),
                    name: "Sun Path",
                    type: "scatter" as const,
                    mode: "lines+markers" as const,
                    line: { color: "#f59e0b", width: 3 },
                    marker: { size: 5, color: "#fbbf24" },
                    hovertemplate:
                      "<b>Sun: %{x|%H:%M}</b><br>" +
                      "Azimuth: %{customdata:.1f}°<br>" +
                      "Altitude: %{y:.1f}°<extra></extra>",
                  },
                ]
              : []),
            ...(sunAltitude !== null &&
            sunAzimuth !== null &&
            sunAltitude.timestamp === markedTimestamp &&
            sunAzimuth.timestamp === markedTimestamp
              ? [
                  {
                    x: [markedTime],
                    y: [sunAltitude.value],
                    customdata: [sunAzimuth.value],
                    name: "Marked Sun Altitude",
                    type: "scatter" as const,
                    mode: "markers" as const,
                    marker: {
                      size: 14,
                      color: "#ef4444",
                      symbol: "circle",
                    },
                    hovertemplate:
                      "<b>Current Sun (%{x|%H:%M})</b><br>" +
                      "Azimuth: %{customdata:.1f}°<br>" +
                      "Altitude: %{y:.1f}°<extra></extra>",
                  },
                ]
              : []),
            ...(moonPath
              ? [
                  {
                    x: moonPath.map((point) => point.time),
                    y: moonPath.map((point) => point.altitude),
                    customdata: moonPath.map((point) =>
                      convertSouthAzimuthToNorth(point.azimuth),
                    ),
                    name: "Moon Path",
                    type: "scatter" as const,
                    mode: "lines+markers" as const,
                    line: { color: "#a1a1aa", width: 3 },
                    marker: { size: 5, color: "#e5e7eb" },
                    hovertemplate:
                      "<b>Moon: %{x|%H:%M}</b><br>" +
                      "Azimuth: %{customdata:.1f}°<br>" +
                      "Altitude: %{y:.1f}°<extra></extra>",
                  },
                ]
              : []),
            ...(moonAltitude !== null &&
            moonAzimuth !== null &&
            moonAltitude.timestamp === markedTimestamp &&
            moonAzimuth.timestamp === markedTimestamp
              ? [
                  {
                    x: [markedTime],
                    y: [moonAltitude.value],
                    customdata: [moonAzimuth.value],
                    name: "Marked Moon Altitude",
                    type: "scatter" as const,
                    mode: "markers" as const,
                    marker: {
                      size: 14,
                      color: "#38bdf8",
                      symbol: "circle",
                    },
                    hovertemplate:
                      "<b>Current Moon (%{x|%H:%M})</b><br>" +
                      "Azimuth: %{customdata:.1f}°<br>" +
                      "Altitude: %{y:.1f}°<extra></extra>",
                  },
                ]
              : []),
          ]}
          layout={{
            title: {
              text: plotTitle,
              subtitle: { text: observerSubtitle },
              x: 0.5,
              xanchor: "center",
              y: 0.98,
              yanchor: "top",
            },
            xaxis: {
              type: "date",
              title: "Time",
              tickformat: "%H:%M",
              dtick: 3600000,
              gridcolor: "#333",
            },
            yaxis: {
              title: { text: "Altitude (°)", standoff: 12 },
              range: [-90, 90],
              gridcolor: "#333",
            },
            margin: { t: 70 },
            paper_bgcolor: "#111",
            plot_bgcolor: "#111",
            font: { color: "#fff" },
            showlegend: true,
          }}
          useResizeHandler
          style={{ width: "100%", height: "450px" }}
        />
      )}
    </fieldset>
  );
}

const STAR_CATALOG: Record<
  string,
  { rightAscension: number; declination: number; constellation: string }
> = {
  Aldebaran: {
    rightAscension: 4.6,
    declination: 16.51,
    constellation: "Taurus",
  },
  Antares: {
    rightAscension: 16.56,
    declination: -59.27,
    constellation: "Scorpius",
  },
  Betelgeuse: {
    rightAscension: 5.92,
    declination: 7.407,
    constellation: "Orion",
  },
  Polaris: {
    rightAscension: 2.5303,
    declination: 89.2641,
    constellation: "Ursa Minor",
  },
  Rigel: {
    rightAscension: 5.26,
    declination: -8.21,
    constellation: "Orion",
  },
  Sirius: {
    rightAscension: 6.75,
    declination: -16.72,
    constellation: "Canis Major",
  }
};

const ZODIAC: Record<
  string,
  { name: string; ecliptic_longitude: number; ecliptic_latitude: number;  }
> = {
  Aries: {
    name: "♈ Aries",
    ecliptic_longitude: 0,
    ecliptic_latitude: 0,
  },
  Taurus: {
    name: "♉ Taurus",
    ecliptic_longitude: 30,
    ecliptic_latitude: 0,
  },
  Gemini: {
    name: "♊ Gemini",
    ecliptic_longitude: 60,
    ecliptic_latitude: 0,
  },
  Cancer: {
    name: "♋ Cancer",
    ecliptic_longitude: 90,
    ecliptic_latitude: 0,
  },
  Leo: {
    name: "♌ Leo",
    ecliptic_longitude: 120,
    ecliptic_latitude: 0,
  },
  Virgo: {
    name: "♍ Virgo",
    ecliptic_longitude: 150,
    ecliptic_latitude: 0,
  },
  Libra: {
    name: "♎ Libra",
    ecliptic_longitude: 180,
    ecliptic_latitude: 0,
  },
  Scorpio: {
    name: "♏ Scorpio",
    ecliptic_longitude: 210,
    ecliptic_latitude: 0,
  },
  Sagittarius: {
    name: "♐ Sagittarius",
    ecliptic_longitude: 240,
    ecliptic_latitude: 0,
  },
  Capricorn: {
    name: "♑ Capricorn",
    ecliptic_longitude: 270,
    ecliptic_latitude: 0,
  },
  Aquarius: {
    name: "♒ Aquarius",
    ecliptic_longitude: 300,
    ecliptic_latitude: 0,
  },
  Pisces: {
    name: "♓ Pisces",
    ecliptic_longitude: 330,
    ecliptic_latitude: 0,
  }
};

function normalizeAzimuth(value: number): number {
  return ((value % 360) + 360) % 360;
}

function convertSouthAzimuthToNorth(value: number): number {
  return normalizeAzimuth(value + 180);
}

function convertNorthAzimuthToSouth(value: number): number {
  return normalizeAzimuth(value + 180);
}

function convertLongitudeToBackendWest(
  value: number,
  isLongitudeWest: boolean,
): number {
  return isLongitudeWest ? value : -value;
}

function isTimezoneGroups(value: unknown): value is TimezoneGroup[] {
  function isTimezoneOption(option: unknown): option is TimezoneOption {
    if (typeof option !== "object" || option === null || !("city" in option)) {
      return false;
    }
    if (typeof option.city !== "string") {
      return false;
    }
    if ("code" in option && typeof option.code !== "string") {
      return false;
    }
    if ("zones" in option) {
      return (
        Array.isArray(option.zones) && option.zones.every(isTimezoneOption)
      );
    }
    return "code" in option;
  }

  return (
    Array.isArray(value) &&
    value.every(
      (group) =>
        typeof group.zone === "string" &&
        Array.isArray(group.zones) &&
        group.zones.every(isTimezoneOption),
    )
  );
}

function findTimezoneOption(
  groups: TimezoneGroup[],
  code: string,
): TimezoneOption | undefined {
  function findOption(options: TimezoneOption[]): TimezoneOption | undefined {
    for (const option of options) {
      if (option.code === code) {
        return option;
      }
      if (option.zones) {
        const match = findOption(option.zones);
        if (match) {
          return match;
        }
      }
    }
    return undefined;
  }

  for (const group of groups) {
    const match = findOption(group.zones);
    if (match) {
      return match;
    }
  }
  return undefined;
}

function getRequestErrorMessage(error: unknown): string {
  if (error instanceof TypeError) {
    return "Navigator service is unavailable. Please check your connection and try again.";
  }

  if (error instanceof SyntaxError) {
    return "Navigator service returned an unexpected response. Please check that the service is running and try again.";
  }

  return error instanceof Error ? error.message : "Request failed";
}

function KeyboardTimeInput({ value, onChange }: KeyboardTimeInputProps) {
  const displayedTime = value;

  return (
    <input
      type="time"
      step="1"
      value={displayedTime}
      onChange={(event) => onChange(event.currentTarget.value)}
    />
  );
}

/**
 * Converts a decimal coordinate into Degrees, Minutes, and Seconds (DMS).
 */
interface DMS {
  degrees: number;
  minutes: number;
  seconds: number;
  isNegative: boolean;
}

interface FormatOptions {
  decimalPlaces?: number;
  hourFormat?: boolean; // Format as hours, minutes, and seconds instead of degrees, minutes, and seconds
}

/**
 * Converts a decimal coordinate into Degrees, Minutes, and Seconds (DMS).
 */
function decimalToDMS(decimal: number, options: FormatOptions = {}): DMS {
  const decimalPlaces = options.decimalPlaces ?? 2;
  const absolute = Math.abs(decimal);

  const degrees = Math.floor(absolute);

  const minutesNotTruncated = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesNotTruncated);

  // Calculate seconds and fix floating point precision based on desired decimal places
  const secondsRaw = (minutesNotTruncated - minutes) * 60;
  const multiplier = Math.pow(10, decimalPlaces);
  const seconds = Math.round(secondsRaw * multiplier) / multiplier;

  const signedDegrees = decimal < 0 ? -degrees : degrees;

  return { degrees: signedDegrees, minutes, seconds, isNegative: decimal < 0 };
}

/**
 * Formats a DMS object into a zero-padded string: DD°MM'SS.SS"
 */
function formatDMSString(dms: DMS, options: FormatOptions = {}): string {
  const decimalPlaces = options.decimalPlaces ?? 2;

  // Separate the sign from degrees for padding calculation
  const isNegative = dms.isNegative;
  const absDegrees = Math.abs(dms.degrees);

  // Pad degrees to 2 digits, minutes to 2 digits
  const padDegrees = String(absDegrees).padStart(2, "0");
  const padMinutes = String(dms.minutes).padStart(2, "0");

  // Format seconds with fixed decimal places, then pad the whole number part to 2 digits
  const secondsStr = dms.seconds.toFixed(decimalPlaces);
  const [wholeSeconds, fractionalSeconds] = secondsStr.split(".");
  const padWholeSeconds = wholeSeconds.padStart(2, "0");

  // Reconstruct seconds string depending on if there are decimal places
  const padSeconds = fractionalSeconds
    ? `${padWholeSeconds}.${fractionalSeconds}`
    : padWholeSeconds;
  const sign = isNegative ? "-" : "";

  if (options.hourFormat) {
    return `${sign}${padDegrees}:${padMinutes}:${padSeconds} h:m:s`;
  } else {
    return `${sign}${padDegrees}°${padMinutes}'${padSeconds}"`;
  }
}

/**
 * Formats a decimal precision.
 */
function formatDecimal(
  decimal: number,
  units: string,
  options: FormatOptions = {},
): string {
  const decimalPlaces = options.decimalPlaces ?? 2;
  const decimalStr = decimal.toFixed(decimalPlaces);
  return `${decimalStr} ${units}`;
}

function formatSiderealMeasurement(
  measurement: Measurement,
  isDMSFormat: boolean,
  options: FormatOptions = {},
): string {
  if (!isDMSFormat) {
    return formatDecimal(measurement.value, measurement.units, options);
  }

  return formatDMSString(decimalToDMS(measurement.value, options), options);
}

type ObserverLocationDisplayProps = {
  markedTime: string;
  handleMarkCurrentTime: () => void;
  selectedDate: Date;
  timeString: string;
  currentTimezone: string;
  ianaTimezones: TimezoneGroup[];
  handleTimezoneChange: (timezone: string) => void;
  setMarkedTime: (value: string) => void;
  handleMarkCurrentLocation: () => void;
  observerLatitude: string;
  observerLongitude: string;
  onObserverLatitudeChange: (value: string) => void;
  onObserverLongitudeChange: (value: string) => void;
  isLongitudeWest: boolean;
  decimalPlaces: number;
  isDMSFormat: boolean;
};

function ObserverLocationDisplay({
  markedTime,
  handleMarkCurrentTime,
  selectedDate,
  timeString,
  currentTimezone,
  ianaTimezones,
  handleTimezoneChange,
  setMarkedTime,
  handleMarkCurrentLocation,
  observerLatitude,
  observerLongitude,
  onObserverLatitudeChange,
  onObserverLongitudeChange,
  isLongitudeWest,
  decimalPlaces,
  isDMSFormat,
}: ObserverLocationDisplayProps) {
  const latitude =
    observerLatitude.trim() === "" ? null : Number(observerLatitude);
  const longitude =
    observerLongitude.trim() === "" ? null : Number(observerLongitude);
  const displayedLatitude =
    latitude !== null && Number.isFinite(latitude)
      ? { value: latitude, units: "degrees" }
      : null;
  const displayedLongitude =
    longitude !== null && Number.isFinite(longitude)
      ? { value: longitude, units: "degrees" }
      : null;

  return (
    <>
      <div className="navigator-location-content">
        <fieldset>
          <legend>Observer Location</legend>
          <table className="navigator-location-table">
            <tbody>
              <tr>
                <th scope="row">
                  <button
                    title="Mark Current Time"
                    onClick={handleMarkCurrentTime}
                  >
                    Mark
                  </button>
                </th>
                <td colSpan={2}>
                  <DatePicker
                    className="date-time-picker"
                    selected={selectedDate}
                    onChange={(date: Date | null) => {
                      if (date) {
                        const utcDate = fromZonedTime(date, currentTimezone);
                        setMarkedTime(
                          formatInTimeZone(
                            utcDate,
                            currentTimezone,
                            MARKED_TIME_FORMAT,
                          ),
                        );
                      }
                    }}
                    showTimeInput
                    dateFormat={DATE_PICKER_FORMAT}
                    customTimeInput={React.createElement(KeyboardTimeInput, {
                      value: timeString,
                      onChange: (time: string) => {
                        const localDate = formatInTimeZone(
                          new Date(markedTime),
                          currentTimezone,
                          "yyyy-MM-dd",
                        );
                        const updatedDate = fromZonedTime(
                          `${localDate}T${time}`,
                          currentTimezone,
                        );
                        setMarkedTime(
                          formatInTimeZone(
                            updatedDate,
                            currentTimezone,
                            MARKED_TIME_FORMAT,
                          ),
                        );
                      },
                    })}
                  />
                </td>
              </tr>
              <tr>
                <th scope="row" title="Timezone">
                  TZ
                </th>
                <td colSpan={2}>
                  <CascadeSelect
                    value={findTimezoneOption(ianaTimezones, currentTimezone)}
                    options={ianaTimezones}
                    optionLabel="city"
                    optionGroupLabel="zone"
                    optionGroupChildren={["zones", "zones"]}
                    onChange={(tz: {
                      value: TimezoneOption & { code: string };
                    }) => handleTimezoneChange(tz.value.code)}
                    placeholder="Select a timezone"
                    className="navigator-cascade-select navigator-timezone-select"
                  />
                </td>
              </tr>
              <tr>
                <th scope="row" colSpan={2}>
                  <button
                    title="Mark Current Location"
                    onClick={handleMarkCurrentLocation}
                  >
                    Current Location
                  </button>
                </th>
              </tr>
              <tr>
                <th scope="row">
                  <label htmlFor="navigator-observer-latitude" title="Observer Latitude">
                    Lat.
                  </label>
                </th>
                <td>
                  <input
                    id="navigator-observer-latitude"
                    className="navigator-location-input"
                    type="number"
                    min="-90"
                    max="90"
                    step="any"
                    value={observerLatitude}
                    onChange={(event) =>
                      onObserverLatitudeChange(event.currentTarget.value)
                    }
                    placeholder="e.g. 37.7749"
                  />
                </td>
                <td className="navigator-observer-latitude-units">
                  {displayedLatitude
                    ? formatSiderealMeasurement(
                        displayedLatitude,
                        isDMSFormat,
                        {
                          hourFormat: false,
                          decimalPlaces,
                        },
                      )
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <label
                    htmlFor="navigator-observer-longitude"
                    title={`Observer Longitude ${isLongitudeWest ? "West" : "East"}`}
                  >
                    Lon. {isLongitudeWest ? "W" : "E"}
                  </label>
                </th>
                <td>
                  <input
                    id="navigator-observer-longitude"
                    aria-label="Lon."
                    className="navigator-location-input"
                    type="number"
                    min="-180"
                    max="180"
                    step="any"
                    value={observerLongitude}
                    onChange={(event) =>
                      onObserverLongitudeChange(event.currentTarget.value)
                    }
                    placeholder="e.g. -122.4194"
                  />
                </td>
                <td className="navigator-observer-longitude-units">
                  {displayedLongitude
                    ? formatSiderealMeasurement(
                        displayedLongitude,
                        isDMSFormat,
                        {
                          hourFormat: false,
                          decimalPlaces,
                        },
                      )
                    : "TBD"}
                </td>
              </tr>
            </tbody>
          </table>
          <ObserverLocationMap
            observerLatitude={observerLatitude}
            observerLongitude={observerLongitude}
            isLongitudeWest={isLongitudeWest}
          />
        </fieldset>
      </div>
    </>
  );
}

function ObserverLocationMap({
  observerLatitude,
  observerLongitude,
  isLongitudeWest,
}: {
  observerLatitude: string;
  observerLongitude: string;
  isLongitudeWest: boolean;
}) {
  const latitude = Number(observerLatitude);
  const longitude = Number(observerLongitude);
  const hasValidCoordinates =
    observerLatitude.trim() !== "" &&
    observerLongitude.trim() !== "" &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180;
  const mapLongitude = isLongitudeWest ? -longitude : longitude;

  return (
    <>
      <h2></h2>
      {hasValidCoordinates ? (
        <iframe
          className="navigator-location-map"
          title="Google Maps centered on observer location"
          src={`https://www.google.com/maps?q=${latitude},${mapLongitude}&z=12&output=embed`}
          loading="lazy"
          allowFullScreen
        />
      ) : (
        <p role="status">Enter valid observer coordinates to show the map.</p>
      )}
    </>
  );
}

type SunPositionDisplayProps = {
  markedTime: string;
  sunError: string | null;
  sunRA: TimestampedMeasurement | null;
  sunDec: TimestampedMeasurement | null;
  sunAlt: TimestampedMeasurement | null;
  sunAz: TimestampedMeasurement | null;
  sunRange: TimestampedMeasurement | null;
  decimalPlaces: number;
  isDMSFormat: boolean;
  isAzimuthSouth: boolean;
};

function SunPositionDisplay({
  markedTime,
  sunError,
  sunRA,
  sunDec,
  sunAlt,
  sunAz,
  sunRange,
  decimalPlaces,
  isDMSFormat,
  isAzimuthSouth,
}: SunPositionDisplayProps) {
  const markedTimestamp = new Date(markedTime).getTime();

  return (
    <>
      <div className="navigator-sun-position-content">
        <fieldset>
          <legend>Sun</legend>
          <table className="navigator-data-table">
            <tbody>
              <tr>
                <th scope="row">Time</th>
                <td>{markedTime}</td>
              </tr>
              <tr>
                <th title="Declination" scope="row">
                  Dec
                </th>
                <td className="navigator-sun-dec-value">
                  {sunDec?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(sunDec, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Right ascension" scope="row">
                  R.A.
                </th>
                <td className="navigator-sun-ra-value">
                  {sunRA?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(sunRA, isDMSFormat, {
                        hourFormat: true,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Altitude above the horizon" scope="row">
                  Alt.
                </th>
                <td className="navigator-sun-alt-value">
                  {sunAlt?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(sunAlt, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th
                  title={`Azimuth from ${isAzimuthSouth ? "South" : "North"}`}
                  scope="row"
                >
                  Az. {isAzimuthSouth ? "S" : "N"}
                </th>
                <td className="navigator-sun-az-value">
                  {sunAz?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(
                        {
                          ...sunAz,
                          value: isAzimuthSouth
                            ? convertNorthAzimuthToSouth(sunAz.value)
                            : sunAz.value,
                        },
                        isDMSFormat,
                        { hourFormat: false, decimalPlaces },
                      )
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th scope="row">Range</th>
                <td className="navigator-sun-range-value">
                  {sunRange?.timestamp === markedTimestamp
                    ? formatDecimal(sunRange.value, sunRange.units, {
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
            </tbody>
          </table>
          {sunError && (
            <p className="navigator-sun-position-error" role="status">
              {sunError}
            </p>
          )}
        </fieldset>
      </div>
    </>
  );
}

type MoonPositionDisplayProps = {
  markedTime: string;
  moonError: string | null;
  moonRA: TimestampedMeasurement | null;
  moonDec: TimestampedMeasurement | null;
  moonAlt: TimestampedMeasurement | null;
  moonAz: TimestampedMeasurement | null;
  moonRange: TimestampedMeasurement | null;
  decimalPlaces: number;
  isDMSFormat: boolean;
  isAzimuthSouth: boolean;
};

function MoonPositionDisplay({
  markedTime,
  moonError,
  moonRA,
  moonDec,
  moonAlt,
  moonAz,
  moonRange,
  decimalPlaces,
  isDMSFormat,
  isAzimuthSouth,
}: MoonPositionDisplayProps) {
  const markedTimestamp = new Date(markedTime).getTime();
  return (
    <div className="navigator-moon-position-content">
      <fieldset>
        <legend>Moon</legend>
        <table className="navigator-data-table">
          <tbody>
            <tr>
              <th scope="row">Time</th>
              <td>{markedTime}</td>
            </tr>
            <tr>
              <th title="Declination" scope="row">
                Dec
              </th>
              <td className="navigator-moon-dec-value">
                {moonDec?.timestamp === markedTimestamp
                  ? formatSiderealMeasurement(moonDec, isDMSFormat, {
                      hourFormat: false,
                      decimalPlaces,
                    })
                  : "TBD"}
              </td>
            </tr>
            <tr>
              <th title="Right ascension" scope="row">
                R.A.
              </th>
              <td className="navigator-moon-ra-value">
                {moonRA?.timestamp === markedTimestamp
                  ? formatSiderealMeasurement(moonRA, isDMSFormat, {
                      hourFormat: true,
                      decimalPlaces,
                    })
                  : "TBD"}
              </td>
            </tr>
            <tr>
              <th title="Altitude above the horizon" scope="row">
                Alt.
              </th>
              <td className="navigator-moon-alt-value">
                {moonAlt?.timestamp === markedTimestamp
                  ? formatSiderealMeasurement(moonAlt, isDMSFormat, {
                      hourFormat: false,
                      decimalPlaces,
                    })
                  : "TBD"}
              </td>
            </tr>
            <tr>
              <th
                title={`Azimuth from ${isAzimuthSouth ? "South" : "North"}`}
                scope="row"
              >
                Az. {isAzimuthSouth ? "S" : "N"}
              </th>
              <td className="navigator-moon-az-value">
                {moonAz?.timestamp === markedTimestamp
                  ? formatSiderealMeasurement(
                      {
                        ...moonAz,
                        value: isAzimuthSouth
                          ? convertNorthAzimuthToSouth(moonAz.value)
                          : moonAz.value,
                      },
                      isDMSFormat,
                      { hourFormat: false, decimalPlaces },
                    )
                  : "TBD"}
              </td>
            </tr>
            <tr>
              <th scope="row">Range</th>
              <td className="navigator-moon-range-value">
                {moonRange?.timestamp === markedTimestamp
                  ? formatDecimal(moonRange.value, moonRange.units, {
                      decimalPlaces,
                    })
                  : "TBD"}
              </td>
            </tr>
          </tbody>
        </table>
        {moonError && (
          <p className="navigator-moon-position-error" role="status">
            {moonError}
          </p>
        )}
      </fieldset>
    </div>
  );
}

type SiderealTimeDisplayProps = {
  markedTime: string;
  julianDay: TimestampedMeasurement | null;
  obliquity_mean: TimestampedMeasurement | null;
  nutation_longitude: TimestampedMeasurement | null;
  nutation_obliquity: TimestampedMeasurement | null;
  obliquity_true: TimestampedMeasurement | null;
  gmst: TimestampedMeasurement | null;
  lmst: TimestampedMeasurement | null;
  gast: TimestampedMeasurement | null;
  last: TimestampedMeasurement | null;
  era: TimestampedMeasurement | null;
  decimalPlaces: number;
  isDMSFormat: boolean;
};

function SiderealTimeDisplay({
  markedTime,
  julianDay,
  obliquity_mean,
  nutation_longitude,
  nutation_obliquity,
  obliquity_true,
  gmst,
  gast,
  lmst,
  last,
  era,
  decimalPlaces,
  isDMSFormat,
}: SiderealTimeDisplayProps) {
  const markedTimestamp = new Date(markedTime).getTime();

  return (
    <>
      <div className="navigator-sidereal-content">
        <details>
          <summary>Sidereal Time</summary>
          <fieldset aria-label="Sidereal Time">
            <table className="navigator-data-table">
              <tbody>
              <tr>
                <th scope="row">Time</th>
                <td>{markedTime}</td>
              </tr>
              <tr>
                <th scope="row">Julian Day</th>
                <td className="navigator-julian-day-value">
                  {julianDay?.timestamp === markedTimestamp
                    ? formatDecimal(julianDay.value, julianDay.units, {
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Nutation" scope="row">
                  Nutation
                </th>
              </tr>
              <tr>
                <td title="Nutation in Longitude" scope="row">
                  Lon.
                </td>
                <td className="navigator-nutation-longitude-value">
                  {nutation_longitude?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(nutation_longitude, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <td title="Nutation in Obliquity" scope="row">
                   Obliquity
                </td>
                <td className="navigator-nutation-obliquity-value">
                  {nutation_obliquity?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(nutation_obliquity, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Obliquity of the Ecliptic" scope="row">
                  Obliquity
                </th>
              </tr>
              <tr>
                <td title="Mean Obliquity of the Ecliptic" scope="row">
                  Mean
                </td>
                <td className="navigator-obliquity-mean-value">
                  {obliquity_mean?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(obliquity_mean, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <td title="True Obliquity of the Ecliptic" scope="row">
                  True
                </td>
                <td className="navigator-obliquity-true-value">
                  {obliquity_true?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(obliquity_true, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Greenwich Mean Sidereal Time" scope="row">
                  GMST
                </th>
                <td className="navigator-gmst-value">
                  {gmst?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(gmst, isDMSFormat, {
                        hourFormat: true,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Greenwich Apparent Sidereal Time" scope="row">
                  GAST
                </th>
                <td className="navigator-gast-value">
                  {gast?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(gast, isDMSFormat, {
                        hourFormat: true,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Local Mean Sidereal Time" scope="row">
                  LMST
                </th>
                <td className="navigator-lmst-value">
                  {lmst?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(lmst, isDMSFormat, {
                        hourFormat: true,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Local Apparent Sidereal Time" scope="row">
                  LAST
                </th>
                <td className="navigator-last-value">
                  {last?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(last, isDMSFormat, {
                        hourFormat: true,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              <tr>
                <th title="Earth Rotation Angle" scope="row">
                  ERA
                </th>
                <td className="navigator-era-value">
                  {era?.timestamp === markedTimestamp
                    ? formatSiderealMeasurement(era, isDMSFormat, {
                        hourFormat: false,
                        decimalPlaces,
                      })
                    : "TBD"}
                </td>
              </tr>
              </tbody>
            </table>
          </fieldset>
        </details>
      </div>
    </>
  );
}

type EcEqHzTranslationDisplayProps = {
  markedTime: string;
  observerLatitude: string;
  observerLongitude: string;
  onZodiacSelection: (zodiacName: string) => void;
  onStarSelection: (starName: string) => void;
  onConvertEquatorialToEcliptic: (
    rightAscension: string,
    declination: string,
  ) => void;
  onConvertEclipticToEquatorial: (
    eclipticLatitude: string,
    eclipticLongitude: string,
  ) => void;
  onConvertEquatorialToHorizontal: (
    rightAscension: string,
    declination: string,
  ) => void;
  onConvertHorizontalToEquatorial: (altitude: string, azimuth: string) => void;
  rightAscension: TimestampedMeasurement | null;
  declination: TimestampedMeasurement | null;
  eclipticLatitude: TimestampedMeasurement | null;
  eclipticLongitude: TimestampedMeasurement | null;
  altitude: TimestampedMeasurement | null;
  azimuth: TimestampedMeasurement | null;
  decimalPlaces: number;
  isDMSFormat: boolean;
  isAzimuthSouth: boolean;
};

function EcEqHzTranslationDisplay({
  markedTime,
  observerLatitude,
  observerLongitude,
  onZodiacSelection,
  onStarSelection,
  onConvertEquatorialToEcliptic,
  onConvertEclipticToEquatorial,
  onConvertEquatorialToHorizontal,
  onConvertHorizontalToEquatorial,
  rightAscension,
  declination,
  eclipticLatitude,
  eclipticLongitude,
  altitude,
  azimuth,
  decimalPlaces,
  isDMSFormat,
  isAzimuthSouth,
}: EcEqHzTranslationDisplayProps) {
  const [rightAscensionInput, setRightAscensionInput] = useState("0");
  const [declinationInput, setDeclinationInput] = useState("0");
  const [selectedZodiac, setSelectedZodiac] = useState<string | null>(null);
  const [selectedStar, setSelectedStar] = useState<string | null>(null);
  const [eclipticLatitudeInput, setEclipticLatitudeInput] = useState("0");
  const [eclipticLongitudeInput, setEclipticLongitudeInput] = useState("0");
  const previousEclipticCoordinates = useRef({
    latitude: eclipticLatitudeInput,
    longitude: eclipticLongitudeInput,
  });
  const [altitudeInput, setAltitudeInput] = useState("0");
  const [azimuthInput, setAzimuthInput] = useState("0");
  const markedTimestamp = new Date(markedTime).getTime();
  const rightAscensionValue = Number(rightAscensionInput);
  const declinationValue = Number(declinationInput);
  const eclipticLatitudeValue = Number(eclipticLatitudeInput);
  const eclipticLongitudeValue = Number(eclipticLongitudeInput);
  const altitudeValue = Number(altitudeInput);
  const azimuthValue = Number(azimuthInput);
  const displayedRightAscension =
    rightAscension !== null &&
    rightAscensionInput.trim() !== "" &&
    Number.isFinite(rightAscensionValue)
      ? { ...rightAscension, value: rightAscensionValue }
      : null;
  const displayedDeclination =
    declination !== null &&
    declinationInput.trim() !== "" &&
    Number.isFinite(declinationValue)
      ? { ...declination, value: declinationValue }
      : null;
  const displayedEclipticLatitude =
    eclipticLatitude !== null &&
    eclipticLatitudeInput.trim() !== "" &&
    Number.isFinite(eclipticLatitudeValue)
      ? { ...eclipticLatitude, value: eclipticLatitudeValue }
      : null;
  const displayedEclipticLongitude =
    eclipticLongitude !== null &&
    eclipticLongitudeInput.trim() !== "" &&
    Number.isFinite(eclipticLongitudeValue)
      ? { ...eclipticLongitude, value: eclipticLongitudeValue }
      : null;
  const displayedAltitude =
    altitude?.timestamp === markedTimestamp &&
    altitudeInput.trim() !== "" &&
    Number.isFinite(altitudeValue)
      ? { ...altitude, value: altitudeValue }
      : null;
  const displayedAzimuth =
    azimuth?.timestamp === markedTimestamp &&
    azimuthInput.trim() !== "" &&
    Number.isFinite(azimuthValue)
      ? { ...azimuth, value: azimuthValue }
      : null;

  const zodiacList = Object.entries(ZODIAC).map(([name, coordinates]) => ({
    name,
    displayName: coordinates.name,
  }));

  const starList = Object.entries(STAR_CATALOG).reduce<
    { constellation: string; stars: { name: string; ra: number; dec: number }[] }[]
  >((groups, [name, coordinates]) => {
    const existingGroup = groups.find(
      (group) => group.constellation === coordinates.constellation,
    );
    const star = {
      name,
      ra: coordinates.rightAscension,
      dec: coordinates.declination,
    };

    if (existingGroup) {
      existingGroup.stars.push(star);
    } else {
      groups.push({
        constellation: coordinates.constellation,
        stars: [star],
      });
    }

    return groups;
  }, []).map((group) => ({
    ...group,
    stars: [...group.stars].sort((a, b) => a.name.localeCompare(b.name)),
  })).sort((a, b) => a.constellation.localeCompare(b.constellation));

  useEffect(() => {
    if (rightAscension?.timestamp === markedTimestamp) {
      setRightAscensionInput(String(rightAscension.value));
    }
  }, [markedTimestamp, rightAscension]);

  useEffect(() => {
    if (declination?.timestamp === markedTimestamp) {
      setDeclinationInput(String(declination.value));
    }
  }, [declination, markedTimestamp]);

  useEffect(() => {
    if (eclipticLatitude?.timestamp === markedTimestamp) {
      setEclipticLatitudeInput(String(eclipticLatitude.value));
    }
  }, [eclipticLatitude, markedTimestamp]);

  useEffect(() => {
    if (eclipticLongitude?.timestamp === markedTimestamp) {
      setEclipticLongitudeInput(String(eclipticLongitude.value));
    }
  }, [eclipticLongitude, markedTimestamp]);

  useEffect(() => {
    const coordinatesChanged =
      previousEclipticCoordinates.current.latitude !== eclipticLatitudeInput ||
      previousEclipticCoordinates.current.longitude !== eclipticLongitudeInput;
    previousEclipticCoordinates.current = {
      latitude: eclipticLatitudeInput,
      longitude: eclipticLongitudeInput,
    };

    if (!coordinatesChanged) return;

    const longitude = Number(eclipticLongitudeInput);
    const normalizedLongitude = longitude === 360 ? 0 : longitude;
    const matchingZodiac =
      eclipticLongitudeInput.trim() !== "" &&
      Number.isFinite(normalizedLongitude) &&
      normalizedLongitude >= 0 &&
      normalizedLongitude < 360
        ? Object.entries(ZODIAC).find(
            ([, coordinates]) =>
              normalizedLongitude >= coordinates.ecliptic_longitude &&
              normalizedLongitude < coordinates.ecliptic_longitude + 30,
          )?.[0] ?? null
        : null;

    setSelectedZodiac(matchingZodiac);
  }, [eclipticLatitudeInput, eclipticLongitudeInput, selectedZodiac]);

  useEffect(() => {
    if (altitude?.timestamp === markedTimestamp) {
      setAltitudeInput(String(altitude.value));
    }
  }, [altitude, markedTimestamp]);

  useEffect(() => {
    if (azimuth?.timestamp === markedTimestamp) {
      setAzimuthInput(
        String(
          isAzimuthSouth
            ? azimuth.value
            : convertSouthAzimuthToNorth(azimuth.value),
        ),
      );
    }
  }, [azimuth, markedTimestamp, isAzimuthSouth]);

  return (
    <>
      <div className="navigator-translation-display">
        <details>
          <summary>Stars</summary>
          <fieldset aria-label="Stars">
          <div className="navigator-translation-content">
            <fieldset>
              <legend>Ecliptic coordinates</legend>
              <table className="navigator-translation-table">
                <tbody>
                  <tr>
                    <th scope="row"></th>
                    <td colSpan={2} scope="row">
                      <select
                        aria-label="Zodiac"
                        value={selectedZodiac ?? ""}
                        onChange={(event) => {
                          const zodiacName = event.currentTarget.value;
                          setSelectedZodiac(zodiacName || null);
                          const zodiacCoordinates = ZODIAC[zodiacName];
                          if (!zodiacCoordinates) return;
                          setEclipticLatitudeInput(
                            String(zodiacCoordinates.ecliptic_latitude),
                          );
                          setEclipticLongitudeInput(
                            String(zodiacCoordinates.ecliptic_longitude),
                          );
                          onZodiacSelection(zodiacName);
                        }}
                        className="navigator-cascade-select navigator-zodiac-select"
                      >
                        <option value="">Zodiac</option>
                        {zodiacList.map((zodiac) => (
                          <option key={zodiac.name} value={zodiac.name}>
                            {zodiac.displayName}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                  <tr>
                    <th title="Ecliptic Latitude" scope="row">Lat.</th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="ecliptic_latitude (degrees)"
                        type="number"
                        min="-90"
                        max="90"
                        step="any"
                        value={eclipticLatitudeInput}
                        onChange={(event) =>
                          setEclipticLatitudeInput(event.currentTarget.value)
                        }
                      />
                    </td>
                    <td className="navigator-ecliptic-latitude-value">
                      {displayedEclipticLatitude
                        ? formatSiderealMeasurement(
                            displayedEclipticLatitude,
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <th title="Ecliptic Longitude" scope="row">Lon.</th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="ecliptic_longitude (degrees)"
                        type="number"
                        min="0"
                        max="360"
                        step="any"
                        value={eclipticLongitudeInput}
                        onChange={(event) =>
                          setEclipticLongitudeInput(event.currentTarget.value)
                        }
                      />
                    </td>
                    <td className="navigator-ecliptic-longitude-value">
                      {displayedEclipticLongitude
                        ? formatSiderealMeasurement(
                            displayedEclipticLongitude,
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <button
                        type="button"
                        className="navigator-arrow-button"
                        aria-label="To equatorial"
                        title="To equatorial"
                        onClick={() =>
                          onConvertEclipticToEquatorial(
                            eclipticLatitudeInput,
                            eclipticLongitudeInput,
                          )
                        }
                      >
                        <span aria-hidden="true">⬇</span>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </fieldset>
            <fieldset>
              <legend>Equatorial coordinates</legend>
              <table className="navigator-translation-table">
                <tbody>
                  <tr>
                    <td>
                      <button
                        type="button"
                        className="navigator-arrow-button"
                        title="To ecliptic"
                        onClick={() =>
                          onConvertEquatorialToEcliptic(
                            rightAscensionInput,
                            declinationInput,
                          )
                        }
                      >
                        <span aria-hidden="true">⬆</span>
                      </button>
                    </td>
                    <td colSpan={2} scope="row">
                      <CascadeSelect
                        value={selectedStar}
                        options={starList}
                        optionLabel="name"
                        optionValue="name"
                        optionGroupLabel="constellation"
                        optionGroupChildren={["stars", "stars"]}
                        onChange={(event: { value: string }) => {
                          setSelectedStar(event.value);
                          onStarSelection(event.value);
                        }}
                        placeholder="Star"
                        className="navigator-cascade-select navigator-star-select"
                      />
                    </td>
                  </tr>
                  <tr>
                    <th title="Declination" scope="row">
                      Dec.
                    </th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="Declination (degrees)"
                        type="number"
                        min="-90"
                        max="90"
                        step="any"
                        value={declinationInput}
                        onChange={(event) => {
                          setSelectedStar(null);
                          setDeclinationInput(event.currentTarget.value);
                        }}
                      />
                    </td>
                    <td className="navigator-declination-value">
                      {displayedDeclination
                        ? formatSiderealMeasurement(
                            displayedDeclination,
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <th title="Right ascension" scope="row">
                      R.A.
                    </th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="Right ascension (hours)"
                        type="number"
                        min="0"
                        max="24"
                        step="any"
                        value={rightAscensionInput}
                        onChange={(event) => {
                          setSelectedStar(null);
                          setRightAscensionInput(event.currentTarget.value);
                        }}
                      />
                    </td>
                    <td className="navigator-right-ascension-value">
                      {displayedRightAscension
                        ? formatSiderealMeasurement(
                            displayedRightAscension,
                            isDMSFormat,
                            {
                              hourFormat: true,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <button
                        type="button"
                        className="navigator-arrow-button"
                        title="To horizontal"
                        onClick={() =>
                          onConvertEquatorialToHorizontal(
                            rightAscensionInput,
                            declinationInput,
                          )
                        }
                      >
                        <span aria-hidden="true">⬇</span>
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </fieldset>
            <fieldset>
              <legend>Horizontal coordinates</legend>
              <table className="navigator-translation-table">
                <tbody>
                  <tr>
                    <td>
                      <button
                        type="button"
                        className="navigator-arrow-button"
                        title="To equatorial"
                        onClick={() =>
                          onConvertHorizontalToEquatorial(
                            altitudeInput,
                            azimuthInput,
                          )
                        }
                      >
                        <span aria-hidden="true">⬆</span>
                      </button>
                    </td>
                  </tr>
                  <tr>
                    <th title="Altitude above the horizon" scope="row">Alt.</th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="Altitude (degrees)"
                        type="number"
                        min="-90"
                        max="90"
                        step="any"
                        value={altitudeInput}
                        onChange={(event) =>
                          setAltitudeInput(event.currentTarget.value)
                        }
                      />
                    </td>
                    <td className="navigator-altitude-value">
                      {displayedAltitude
                        ? formatSiderealMeasurement(
                            displayedAltitude,
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <th
                      title={`Azimuth from ${isAzimuthSouth ? "South" : "North"}`}
                      scope="row"
                    >
                      Az. {isAzimuthSouth ? "S" : "N"}
                    </th>
                    <td>
                      <input
                        className="navigator-location-input"
                        aria-label="Azimuth (degrees)"
                        type="number"
                        min="0"
                        max="360"
                        step="any"
                        value={azimuthInput}
                        onChange={(event) =>
                          setAzimuthInput(event.currentTarget.value)
                        }
                      />
                    </td>
                    <td className="navigator-azimuth-value">
                      {displayedAzimuth
                        ? formatSiderealMeasurement(
                            displayedAzimuth,
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <th title="Observer" colSpan={2}>Observer</th>
                  </tr>
                  <tr>
                    <td>Lat.</td>
                    <td>
                      {observerLatitude && observerLatitude.trim() !== ""
                        ? formatSiderealMeasurement(
                            {
                              value: Number(observerLatitude),
                              units: "degrees",
                            },
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                  <tr>
                    <td>Lon.</td>
                    <td>
                      {observerLongitude && observerLongitude.trim() !== ""
                        ? formatSiderealMeasurement(
                            {
                              value: Number(observerLongitude),
                              units: "degrees",
                            },
                            isDMSFormat,
                            {
                              hourFormat: false,
                              decimalPlaces,
                            },
                          )
                        : "TBD"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </fieldset>
          </div>
          </fieldset>
        </details>
      </div>
    </>
  );
}

type OptionsDisplayProps = {
  decimalPlaces: number;
  onDecimalPlacesChange: (decimalPlaces: number) => void;
  isDMSFormat: boolean;
  onDMSFormatChange: (isDMSFormat: boolean) => void;
  isAzimuthSouth: boolean;
  onAzimuthSouthChange: (isAzimuthSouth: boolean) => void;
  isLongitudeWest: boolean;
  onLongitudeWestChange: (isLongitudeWest: boolean) => void;
};

function OptionsDisplay({
  decimalPlaces,
  onDecimalPlacesChange,
  isDMSFormat,
  onDMSFormatChange,
  isAzimuthSouth,
  onAzimuthSouthChange,
  isLongitudeWest,
  onLongitudeWestChange,
}: OptionsDisplayProps) {
  return (
    <>
      <div className="navigator-options-content">
        <details>
          <summary>Options</summary>
          <fieldset aria-label="Options">
          <table className="navigator-options-table">
            <tbody>
              <tr>
                <th scope="row">
                  <label htmlFor="decimalPlaces">Decimal Places</label>
                </th>
                <td>
                  <input
                    id="decimalPlaces"
                    type="number"
                    min="0"
                    max="16"
                    value={decimalPlaces}
                    onChange={(event) =>
                      onDecimalPlacesChange(Number(event.currentTarget.value))
                    }
                  />
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <label htmlFor="dmsFormatToggle">DMS Format</label>
                </th>
                <td>
                  <input
                    id="dmsFormatToggle"
                    type="checkbox"
                    checked={isDMSFormat}
                    onChange={(event) =>
                      onDMSFormatChange(event.currentTarget.checked)
                    }
                  />
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <label htmlFor="azimuthSouthToggle">Azimuth South</label>
                </th>
                <td>
                  <input
                    id="azimuthSouthToggle"
                    type="checkbox"
                    checked={isAzimuthSouth}
                    onChange={(event) =>
                      onAzimuthSouthChange(event.currentTarget.checked)
                    }
                  />
                </td>
              </tr>
              <tr>
                <th scope="row">
                  <label htmlFor="longitudeWestToggle">
                    Observer Longitude
                    <br />
                    Positive West
                  </label>
                </th>
                <td>
                  <input
                    id="longitudeWestToggle"
                    type="checkbox"
                    aria-label="Observer Longitude Positive West"
                    checked={isLongitudeWest}
                    onChange={(event) =>
                      onLongitudeWestChange(event.currentTarget.checked)
                    }
                  />
                </td>
              </tr>
            </tbody>
          </table>
          </fieldset>
        </details>
      </div>
    </>
  );
}

function NavigatorDisplay({ timezone = "UTC" }: { timezone?: string }) {
  const [markedTime, setMarkedTime] = useState<string>(
    formatInTimeZone(new Date(), timezone, MARKED_TIME_FORMAT),
  );
  const [currentTimezone, setCurrentTimezone] = useState<string>(timezone);
  const [ianaTimezones, setIanaTimezones] = useState<TimezoneGroup[]>([]);
  const [timezoneError, setTimezoneError] = useState<string | null>(null);
  const [coordinateTimezoneError, setCoordinateTimezoneError] = useState<
    string | null
  >(null);

  const timeString = formatInTimeZone(
    new Date(markedTime),
    currentTimezone,
    "HH:mm:ss",
  );
  const selectedDate = toZonedTime(new Date(markedTime), currentTimezone);

  const [observerLatitude, setObserverLatitude] = useState<string>("0");
  const [observerLongitude, setObserverLongitude] = useState<string>("0");
  const previousObserverCoordinates = useRef({
    latitude: observerLatitude,
    longitude: observerLongitude,
  });

  const [sunRA, setSunRA] = useState<TimestampedMeasurement | null>(null);
  const [sunDec, setSunDec] = useState<TimestampedMeasurement | null>(null);
  const [sunAlt, setSunAlt] = useState<TimestampedMeasurement | null>(null);
  const [sunAz, setSunAz] = useState<TimestampedMeasurement | null>(null);
  const [sunRange, setSunRange] = useState<TimestampedMeasurement | null>(null);
  const [sunError, setSunError] = useState<string | null>(null);

  const [moonRA, setMoonRA] = useState<TimestampedMeasurement | null>(null);
  const [moonDec, setMoonDec] = useState<TimestampedMeasurement | null>(null);
  const [moonAlt, setMoonAlt] = useState<TimestampedMeasurement | null>(null);
  const [moonAz, setMoonAz] = useState<TimestampedMeasurement | null>(null);
  const [moonRange, setMoonRange] =
    useState<TimestampedMeasurement | null>(null);
  const [moonError, setMoonError] = useState<string | null>(null);

  const [julianDay, setJulianDay] = useState<TimestampedMeasurement | null>(
    null,
  );
  const [julianDayError, setJulianDayError] = useState<string | null>(null);

  const [nutationLongitude, setNutationLongitude] =
    useState<TimestampedMeasurement | null>(null);
  const [nutationObliquity, setNutationObliquity] =
    useState<TimestampedMeasurement | null>(null);
  const [obliquityMean, setObliquityMean] =
    useState<TimestampedMeasurement | null>(null);
  const [obliquityTrue, setObliquityTrue] =
    useState<TimestampedMeasurement | null>(null);
  const [obliquityError, setObliquityError] =
    useState<string | null>(null);

  const [gmst, setGmst] = useState<TimestampedMeasurement | null>(null);
  const [gmstError, setGmstError] = useState<string | null>(null);

  const [gast, setGast] = useState<TimestampedMeasurement | null>(null);
  const [gastError, setGastError] = useState<string | null>(null);

  const [lmst, setLmst] = useState<TimestampedMeasurement | null>(null);
  const [lmstError, setLmstError] = useState<string | null>(null);

  const [last, setLast] = useState<TimestampedMeasurement | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const [era, setEra] = useState<TimestampedMeasurement | null>(null);
  const [eraError, setEraError] = useState<string | null>(null);

  const [rightAscension, setRightAscension] =
    useState<TimestampedMeasurement | null>(null);
  const [declination, setDeclination] = useState<TimestampedMeasurement | null>(
    null,
  );
  const [eclipticLatitude, setEclipticLatitude] =
    useState<TimestampedMeasurement | null>(null);
  const [eclipticLongitude, setEclipticLongitude] =
    useState<TimestampedMeasurement | null>(null);

  const [altitude, setAltitude] = useState<TimestampedMeasurement | null>(null);
  const [azimuth, setAzimuth] = useState<TimestampedMeasurement | null>(null);
  const [translationError, setTranslationError] = useState<string | null>(null);

  const [decimalPlaces, setDecimalPlaces] = useState<number>(2);

  const [isDMSFormat, setIsDMSFormat] = useState<boolean>(true);
  const [isAzimuthSouth, setIsAzimuthSouth] = useState<boolean>(false);
  const [isLongitudeWest, setIsLongitudeWest] = useState<boolean>(false);
  const previousIsLongitudeWest = useRef(isLongitudeWest);

  useEffect(() => {
    getIANAtimezones();
  }, []);

  useEffect(() => {
    const previousCoordinates = previousObserverCoordinates.current;
    if (
      previousCoordinates.latitude === observerLatitude &&
      previousCoordinates.longitude === observerLongitude
    ) {
      return;
    }

    previousObserverCoordinates.current = {
      latitude: observerLatitude,
      longitude: observerLongitude,
    };

    const latitude = Number(observerLatitude);
    const longitude = Number(observerLongitude);
    if (
      observerLatitude.trim() === "" ||
      observerLongitude.trim() === "" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return;
    }

    let isCurrentRequest = true;
    setCoordinateTimezoneError(null);
    const timezoneLongitude = -convertLongitudeToBackendWest(
      longitude,
      isLongitudeWest,
    );
    void fetchTimezoneFromCoordinates(
      latitude,
      timezoneLongitude,
      () => isCurrentRequest,
    );
    return () => {
      isCurrentRequest = false;
    };
  }, [observerLatitude, observerLongitude, isLongitudeWest]);

  useEffect(() => {
    let isCurrentRequest = true;
    void fetchJulianDay(markedTime, () => isCurrentRequest);
    void fetchObliquity(markedTime, () => isCurrentRequest);
    void fetchGMST(markedTime, () => isCurrentRequest);
    void fetchGAST(markedTime, () => isCurrentRequest);
    void fetchERA(markedTime, () => isCurrentRequest);
    return () => {
      isCurrentRequest = false;
    };
  }, [markedTime]);

  useEffect(() => {
    let isCurrentRequest = true;
    setSunRA(null);
    setSunDec(null);
    setSunAlt(null);
    setSunAz(null);
    setSunRange(null);
    setSunError(null);

    const latitude = Number(observerLatitude);
    const longitude = Number(observerLongitude);
    if (
      observerLatitude.trim() === "" ||
      observerLongitude.trim() === "" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      if (observerLatitude.trim() !== "" || observerLongitude.trim() !== "") {
        setSunError(
          "Enter valid observer latitude and longitude to calculate the Sun position.",
        );
      }
      return () => {
        isCurrentRequest = false;
      };
    }

    const backendLongitude = convertLongitudeToBackendWest(
      longitude,
      isLongitudeWest,
    );
    void fetchSunPosition(markedTime, latitude, backendLongitude, () =>
      isCurrentRequest,
    );
    return () => {
      isCurrentRequest = false;
    };
  }, [markedTime, observerLatitude, observerLongitude, isLongitudeWest]);

  useEffect(() => {
    let isCurrentRequest = true;
    setMoonRA(null);
    setMoonDec(null);
    setMoonAlt(null);
    setMoonAz(null);
    setMoonRange(null);
    setMoonError(null);

    const latitude = Number(observerLatitude);
    const longitude = Number(observerLongitude);
    if (
      observerLatitude.trim() === "" ||
      observerLongitude.trim() === "" ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      if (observerLatitude.trim() !== "" || observerLongitude.trim() !== "") {
        setMoonError(
          "Enter valid observer latitude and longitude to calculate the Moon position.",
        );
      }
      return () => {
        isCurrentRequest = false;
      };
    }

    const backendLongitude = convertLongitudeToBackendWest(
      longitude,
      isLongitudeWest,
    );
    void fetchMoonPosition(markedTime, latitude, backendLongitude, () =>
      isCurrentRequest,
    );
    return () => {
      isCurrentRequest = false;
    };
  }, [markedTime, observerLatitude, observerLongitude, isLongitudeWest]);

  useEffect(() => {
    if (previousIsLongitudeWest.current !== isLongitudeWest) {
      previousIsLongitudeWest.current = isLongitudeWest;
      setObserverLongitude((currentLongitude) => {
        if (currentLongitude.trim() === "") return currentLongitude;
        const value = Number(currentLongitude);
        return Number.isFinite(value) ? String(-value) : currentLongitude;
      });
    }
  }, [isLongitudeWest]);

  useEffect(() => {
    let isCurrentRequest = true;
    const backendLongitude = convertLongitudeToBackendWest(
      Number(observerLongitude || 0),
      isLongitudeWest,
    );
    void fetchLMST(markedTime, backendLongitude, () => isCurrentRequest);
    void fetchLAST(markedTime, backendLongitude, () => isCurrentRequest);
    return () => {
      isCurrentRequest = false;
    };
  }, [markedTime, observerLongitude, isLongitudeWest]);

  function handleTimezoneChange(timezone: string) {
    setCurrentTimezone(timezone);
    setMarkedTime(
      formatInTimeZone(new Date(markedTime), timezone, MARKED_TIME_FORMAT),
    );
  }

  function handleMarkCurrentTime() {
    const timestamp = formatInTimeZone(
      new Date(),
      currentTimezone,
      MARKED_TIME_FORMAT,
    );
    setMarkedTime(timestamp);
  }

  function handleMarkCurrentLocation() {
    setIsLongitudeWest(false);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((position) => {
        const { latitude, longitude } = position.coords;
        setObserverLatitude(String(latitude));
        setObserverLongitude(String(longitude));
      });
    }
  }

  async function getIANAtimezones() {
    try {
      const response = await fetch("/api/timezones", {
        method: "GET",
        headers: { "Content-Type": "application/json" },
      });
      const data: unknown = await response.json();

      if (!response.ok || !isTimezoneGroups(data)) {
        throw new Error("Unable to retrieve timezones");
      }

      setIanaTimezones(data);
    } catch (error) {
      console.error("Error fetching timezones:", error);
      setTimezoneError(getRequestErrorMessage(error));
    }
  }

  async function fetchTimezoneFromCoordinates(
    latitude: number,
    longitude: number,
    isCurrentRequest: () => boolean,
  ) {
    try {
      const response = await fetch("/api/timezone_from_coordinates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ latitude, longitude }),
      });
      const data: { timezone?: unknown; error?: string } =
        await response.json();

      if (
        !response.ok ||
        typeof data.timezone !== "string" ||
        data.timezone.length === 0
      ) {
        throw new Error(data.error ?? "Unable to retrieve timezone");
      }

      if (isCurrentRequest()) {
        handleTimezoneChange(data.timezone);
        setCoordinateTimezoneError(null);
      }
    } catch (error) {
      if (isCurrentRequest()) {
        console.error("Error fetching timezone from coordinates:", error);
        setCoordinateTimezoneError(getRequestErrorMessage(error));
      }
    }
  }

  async function fetchJulianDay(
    datetime: string,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/julian_day", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime }),
      });
      const data: {
        julian_day?: { value: number; units: string };
        error?: string;
      } = await response.json();

      if (!response.ok || data.julian_day === undefined) {
        throw new Error(data.error ?? "Unable to retrieve Julian day");
      }

      if (isCurrentRequest()) {
        setJulianDay({
          timestamp: new Date(datetime).getTime(),
          ...data.julian_day,
        });
        setJulianDayError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setJulianDayError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchSunPosition(
    datetime: string,
    latitude: number,
    longitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/sun_position", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          "observer latitude": { value: latitude, units: "degrees" },
          "observer longitude": { value: longitude, units: "degrees" },
        }),
      });
      const data: {
        right_ascension?: Measurement;
        declination?: Measurement;
        altitude?: Measurement;
        azimuth?: Measurement;
        distance?: Measurement;
        error?: string;
      } = await response.json();

      if (
        !response.ok ||
        data.right_ascension === undefined ||
        data.declination === undefined ||
        data.altitude === undefined ||
        data.azimuth === undefined ||
        data.distance === undefined ||
        !Number.isFinite(data.right_ascension.value) ||
        !Number.isFinite(data.declination.value) ||
        !Number.isFinite(data.altitude.value) ||
        !Number.isFinite(data.azimuth.value) ||
        !Number.isFinite(data.distance.value) ||
        typeof data.right_ascension.units !== "string" ||
        typeof data.declination.units !== "string" ||
        typeof data.altitude.units !== "string" ||
        typeof data.azimuth.units !== "string" ||
        typeof data.distance.units !== "string"
      ) {
        throw new Error(data.error ?? "Unable to retrieve Sun position");
      }

      if (isCurrentRequest()) {
        const timestamp = new Date(datetime).getTime();
        setSunRA({ timestamp, ...data.right_ascension });
        setSunDec({ timestamp, ...data.declination });
        setSunAlt({ timestamp, ...data.altitude });
        setSunAz({
          timestamp,
          ...data.azimuth,
          value: convertSouthAzimuthToNorth(data.azimuth.value),
        });
        setSunRange({ timestamp, ...data.distance });
        setSunError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        console.error("Error fetching Sun position:", requestError);
        setSunError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchMoonPosition(
    datetime: string,
    latitude: number,
    longitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/moon_position", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          "observer latitude": { value: latitude, units: "degrees" },
          "observer longitude": { value: longitude, units: "degrees" },
        }),
      });
      const data: {
        right_ascension?: Measurement;
        declination?: Measurement;
        altitude?: Measurement;
        azimuth?: Measurement;
        distance?: Measurement;
        error?: string;
      } = await response.json();

      if (
        !response.ok ||
        data.right_ascension === undefined ||
        data.declination === undefined ||
        data.altitude === undefined ||
        data.azimuth === undefined ||
        data.distance === undefined ||
        !Number.isFinite(data.right_ascension.value) ||
        !Number.isFinite(data.declination.value) ||
        !Number.isFinite(data.altitude.value) ||
        !Number.isFinite(data.azimuth.value) ||
        !Number.isFinite(data.distance.value) ||
        typeof data.right_ascension.units !== "string" ||
        typeof data.declination.units !== "string" ||
        typeof data.altitude.units !== "string" ||
        typeof data.azimuth.units !== "string" ||
        typeof data.distance.units !== "string"
      ) {
        throw new Error(data.error ?? "Unable to retrieve Moon position");
      }

      if (isCurrentRequest()) {
        const timestamp = new Date(datetime).getTime();
        setMoonRA({ timestamp, ...data.right_ascension });
        setMoonDec({ timestamp, ...data.declination });
        setMoonAlt({ timestamp, ...data.altitude });
        setMoonAz({
          timestamp,
          ...data.azimuth,
          value: convertSouthAzimuthToNorth(data.azimuth.value),
        });
        setMoonRange({ timestamp, ...data.distance });
        setMoonError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        console.error("Error fetching Moon position:", requestError);
        setMoonError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchObliquity(
    datetime: string,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/obliquity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime }),
      });
      const data: {
        obliquity_mean?: { value: number; units: string };
        obliquity_true?: { value: number; units: string };
        nutation?: {
          nutation_longitude?: { value: number; units: string };
          nutation_obliquity?: { value: number; units: string };
        };
        error?: string;
      } = await response.json();

      const nutationLongitude = data.nutation?.nutation_longitude;
      const nutationObliquity = data.nutation?.nutation_obliquity;
      if (
        !response.ok ||
        data.obliquity_mean === undefined ||
        data.obliquity_true === undefined ||
        nutationLongitude === undefined ||
        nutationObliquity === undefined
      ) {
        throw new Error(data.error ?? "Unable to retrieve obliquity");
      }

      if (isCurrentRequest()) {
        const timestamp = new Date(datetime).getTime();
        setObliquityMean({ timestamp, ...data.obliquity_mean });
        setObliquityTrue({ timestamp, ...data.obliquity_true });
        setNutationLongitude({ timestamp, ...nutationLongitude });
        setNutationObliquity({ timestamp, ...nutationObliquity });
        setObliquityError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setObliquityError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchGMST(
    datetime: string,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/gmst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime }),
      });
      const data: { gmst?: { value: number; units: string }; error?: string } =
        await response.json();

      if (!response.ok || data.gmst === undefined) {
        throw new Error(data.error ?? "Unable to retrieve GMST");
      }

      if (isCurrentRequest()) {
        setGmst({ timestamp: new Date(datetime).getTime(), ...data.gmst });
        setGmstError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setGmstError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchGAST(
    datetime: string,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/gast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime }),
      });
      const data: { gast?: { value: number; units: string }; error?: string } =
        await response.json();

      if (!response.ok || data.gast === undefined) {
        throw new Error(data.error ?? "Unable to retrieve GAST");
      }

      if (isCurrentRequest()) {
        setGast({ timestamp: new Date(datetime).getTime(), ...data.gast });
        setGastError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setGastError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchLMST(
    datetime: string,
    observerLongitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/lmst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          "observer longitude": {
            value: observerLongitude,
            units: "degrees",
          },
        }),
      });
      const data: { lmst?: { value: number; units: string }; error?: string } =
        await response.json();

      if (!response.ok || data.lmst === undefined) {
        throw new Error(data.error ?? "Unable to retrieve LMST");
      }

      if (isCurrentRequest()) {
        setLmst({ timestamp: new Date(datetime).getTime(), ...data.lmst });
        setLmstError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setLmstError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchLAST(
    datetime: string,
    observerLongitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/last", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          "observer longitude": {
            value: observerLongitude,
            units: "degrees",
          },
        }),
      });
      const data: { last?: { value: number; units: string }; error?: string } =
        await response.json();

      if (!response.ok || data.last === undefined) {
        throw new Error(data.error ?? "Unable to retrieve LAST");
      }

      if (isCurrentRequest()) {
        setLast({ timestamp: new Date(datetime).getTime(), ...data.last });
        setLastError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setLastError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchERA(
    datetime: string,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/era", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ datetime }),
      });
      const data: { era?: { value: number; units: string }; error?: string } =
        await response.json();

      if (!response.ok || data.era === undefined) {
        throw new Error(data.error ?? "Unable to retrieve ERA");
      }

      if (isCurrentRequest()) {
        setEra({ timestamp: new Date(datetime).getTime(), ...data.era });
        setEraError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setEraError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchEc2Eq(
    datetime: string,
    eclipticLatitude: number,
    eclipticLongitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/ec2eq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          ecliptic_latitude: { value: eclipticLatitude, units: "degrees" },
          ecliptic_longitude: { value: eclipticLongitude, units: "degrees" },
        }),
      });
      const data:
        | {
            right_ascension?: { value: number; units: string };
            declination?: { value: number; units: string };
            error?: string;
          }
        | undefined = await response.json();

      if (
        !response.ok ||
        data === undefined ||
        data.right_ascension === undefined ||
        data.declination === undefined
      ) {
        throw new Error(
          data?.error ?? "Unable to retrieve equatorial coordinates",
        );
      }

      if (isCurrentRequest()) {
        setRightAscension({
          timestamp: new Date(datetime).getTime(),
          ...data.right_ascension,
        });
        setDeclination({
          timestamp: new Date(datetime).getTime(),
          ...data.declination,
        });
        setTranslationError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setTranslationError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchEq2Ec(
    datetime: string,
    rightAscension: number,
    declination: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/eq2ec", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          right_ascension: { value: rightAscension, units: "hours" },
          declination: { value: declination, units: "degrees" },
        }),
      });
      const data:
        | {
            ecliptic_latitude?: { value: number; units: string };
            ecliptic_longitude?: { value: number; units: string };
            error?: string;
          }
        | undefined = await response.json();

      if (
        !response.ok ||
        data === undefined ||
        data.ecliptic_latitude === undefined ||
        data.ecliptic_longitude === undefined
      ) {
        throw new Error(
          data?.error ?? "Unable to retrieve ecliptic coordinates",
        );
      }

      if (isCurrentRequest()) {
        setEclipticLatitude({
          timestamp: new Date(datetime).getTime(),
          ...data.ecliptic_latitude,
        });
        setEclipticLongitude({
          timestamp: new Date(datetime).getTime(),
          ...data.ecliptic_longitude,
        });
        setTranslationError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setTranslationError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchEquatorialToHorizontal(
    datetime: string,
    rightAscension: number,
    declination: number,
    observerLatitude: number,
    observerLongitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/eq2hz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          right_ascension: { value: rightAscension, units: "hours" },
          declination: { value: declination, units: "degrees" },
          "observer latitude": { value: observerLatitude, units: "degrees" },
          "observer longitude": { value: observerLongitude, units: "degrees" },
        }),
      });
      const data:
        | {
            altitude?: { value: number; units: string };
            azimuth?: { value: number; units: string };
            error?: string;
          }
        | undefined = await response.json();

      if (
        !response.ok ||
        data === undefined ||
        data.altitude === undefined ||
        data.azimuth === undefined
      ) {
        throw new Error(
          data?.error ?? "Unable to retrieve horizontal coordinates",
        );
      }

      if (isCurrentRequest()) {
        setAltitude({
          timestamp: new Date(datetime).getTime(),
          ...data.altitude,
        });
        setAzimuth({
          timestamp: new Date(datetime).getTime(),
          ...data.azimuth,
        });
        setTranslationError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setTranslationError(getRequestErrorMessage(requestError));
      }
    }
  }

  async function fetchHorizontalToEquatorial(
    datetime: string,
    altitude: number,
    azimuth: number,
    observerLatitude: number,
    observerLongitude: number,
    isCurrentRequest: () => boolean = () => true,
  ) {
    try {
      const response = await fetch("/api/hz2eq", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          datetime,
          altitude: { value: altitude, units: "degrees" },
          azimuth: { value: azimuth, units: "degrees" },
          "observer latitude": { value: observerLatitude, units: "degrees" },
          "observer longitude": { value: observerLongitude, units: "degrees" },
        }),
      });
      const data:
        | {
            right_ascension?: { value: number; units: string };
            declination?: { value: number; units: string };
            error?: string;
          }
        | undefined = await response.json();

      if (
        !response.ok ||
        data === undefined ||
        data.right_ascension === undefined ||
        data.declination === undefined
      ) {
        throw new Error(
          data?.error ?? "Unable to retrieve equatorial coordinates",
        );
      }

      if (isCurrentRequest()) {
        setRightAscension({
          timestamp: new Date(datetime).getTime(),
          ...data.right_ascension,
        });
        setDeclination({
          timestamp: new Date(datetime).getTime(),
          ...data.declination,
        });
        setTranslationError(null);
      }
    } catch (requestError) {
      if (isCurrentRequest()) {
        setTranslationError(getRequestErrorMessage(requestError));
      }
    }
  }

  function parseCoordinates(
    values: string[],
    coordinateNames: string[],
  ): number[] | null {
    if (
      values.some(
        (value) => value.trim() === "" || !Number.isFinite(Number(value)),
      )
    ) {
      setTranslationError(
        `Enter a valid value for ${coordinateNames.join(" and ")}.`,
      );
      return null;
    }

    const coordinates = values.map(Number);
    for (let index = 0; index < coordinates.length; index += 1) {
      if (
        coordinateNames[index] === "right_ascension" &&
        (coordinates[index] < 0 || coordinates[index] > 24)
      ) {
        setTranslationError("Right ascension must be between 0 and 24 hours.");
        return null;
      }
      if (
        coordinateNames[index] === "declination" &&
        (coordinates[index] < -90 || coordinates[index] > 90)
      ) {
        setTranslationError("Declination must be between -90 and 90 degrees.");
        return null;
      }
      if (
        coordinateNames[index] === "ecliptic_latitude" &&
        (coordinates[index] < -90 || coordinates[index] > 90)
      ) {
        setTranslationError(
          "Ecliptic latitude must be between -90 and 90 degrees.",
        );
        return null;
      }
      if (
        coordinateNames[index] === "ecliptic_longitude" &&
        (coordinates[index] < 0 || coordinates[index] > 360)
      ) {
        setTranslationError(
          "Ecliptic longitude must be between 0 and 360 degrees.",
        );
        return null;
      }
      if (
        coordinateNames[index] === "altitude" &&
        (coordinates[index] < -90 || coordinates[index] > 90)
      ) {
        setTranslationError("Altitude must be between -90 and 90 degrees.");
        return null;
      }
      if (
        coordinateNames[index] === "azimuth" &&
        (coordinates[index] < -360 || coordinates[index] > 360)
      ) {
        setTranslationError("Azimuth must be between -360 and 360 degrees.");
        return null;
      }
    }

    return coordinates;
  }

  function handleConvertEq2Ec(
    rightAscensionInput: string,
    declinationInput: string,
  ) {
    const coordinates = parseCoordinates(
      [rightAscensionInput, declinationInput],
      ["right_ascension", "declination"],
    );
    if (!coordinates) return;
    setTranslationError(null);
    void fetchEq2Ec(markedTime, coordinates[0], coordinates[1]);
  }

  function handleConvertEc2Eq(
    eclipticLatitudeInput: string,
    eclipticLongitudeInput: string,
  ) {
    const coordinates = parseCoordinates(
      [eclipticLatitudeInput, eclipticLongitudeInput],
      ["ecliptic_latitude", "ecliptic_longitude"],
    );
    if (!coordinates) return;
    setTranslationError(null);
    void fetchEc2Eq(markedTime, coordinates[0], coordinates[1]);
  }

  function handleStarSelection(starName: string) {
    const starCoordinates = STAR_CATALOG[starName];
    if (!starCoordinates) {
      setTranslationError(`Coordinates for ${starName} not found.`);
      return;
    }
    setRightAscension({
      timestamp: new Date(markedTime).getTime(),
      value: starCoordinates.rightAscension,
      units: "hours",
    });
    setDeclination({
      timestamp: new Date(markedTime).getTime(),
      value: starCoordinates.declination,
      units: "degrees",
    });
    setTranslationError(null);
  }

  function handleZodiacSelection(zodiacName: string) {
    const zodiacCoordinates = ZODIAC[zodiacName];
    if (!zodiacCoordinates) {
      setTranslationError(`Coordinates for ${zodiacName} not found.`);
      return;
    }
    setEclipticLatitude({
      timestamp: new Date(markedTime).getTime(),
      value: zodiacCoordinates.ecliptic_latitude,
      units: "degrees",
    });
    setEclipticLongitude({
      timestamp: new Date(markedTime).getTime(),
      value: zodiacCoordinates.ecliptic_longitude,
      units: "degrees",
    });
    setTranslationError(null);
  }

  function handleConvertEquatorialToHorizontal(
    rightAscensionInput: string,
    declinationInput: string,
  ) {
    const coordinates = parseCoordinates(
      [rightAscensionInput, declinationInput],
      ["right_ascension", "declination"],
    );
    const observerCoordinates = parseCoordinates(
      [observerLatitude, observerLongitude],
      ["observer latitude", "observer longitude"],
    );
    if (!coordinates || !observerCoordinates) return;
    const observerLongitudeForApi = convertLongitudeToBackendWest(
      observerCoordinates[1],
      isLongitudeWest,
    );
    setTranslationError(null);
    void fetchEquatorialToHorizontal(
      markedTime,
      coordinates[0],
      coordinates[1],
      observerCoordinates[0],
      observerLongitudeForApi,
    );
  }

  function handleConvertHorizontalToEquatorial(
    altitudeInput: string,
    azimuthInput: string,
  ) {
    const coordinates = parseCoordinates(
      [altitudeInput, azimuthInput],
      ["altitude", "azimuth"],
    );
    const observerCoordinates = parseCoordinates(
      [observerLatitude, observerLongitude],
      ["observer latitude", "observer longitude"],
    );
    if (!coordinates || !observerCoordinates) return;
    const observerLongitudeForApi = convertLongitudeToBackendWest(
      observerCoordinates[1],
      isLongitudeWest,
    );
    const azimuthForApi = isAzimuthSouth
      ? coordinates[1]
      : convertNorthAzimuthToSouth(coordinates[1]);
    setTranslationError(null);
    void fetchHorizontalToEquatorial(
      markedTime,
      coordinates[0],
      azimuthForApi,
      observerCoordinates[0],
      observerLongitudeForApi,
    );
  }

  const { points: sunPath, error: sunPathError } = useDailyBodyPosition(
    "/api/daily_sun_position",
    "Sun",
    markedTime,
    observerLatitude,
    observerLongitude,
    isLongitudeWest,
  );
  const { points: moonPath, error: moonPathError } = useDailyBodyPosition(
    "/api/daily_moon_position",
    "Moon",
    markedTime,
    observerLatitude,
    observerLongitude,
    isLongitudeWest,
  );

  const errors = Array.from(
    new Set(
      [
        timezoneError,
        coordinateTimezoneError,
        julianDayError,
        obliquityError,
        gmstError,
        gastError,
        lmstError,
        lastError,
        eraError,
        translationError,
      ].filter((error): error is string => error !== null),
    ),
  );

  return (
    <div>
      {errors.length > 0 && (
        <div
          className="navigator-error-messages"
          role="alert"
          aria-live="assertive"
        >
          <strong>Navigator error</strong>
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="starbug-card">
        <ObserverLocationDisplay
          handleMarkCurrentTime={handleMarkCurrentTime}
          selectedDate={selectedDate}
          timeString={timeString}
          currentTimezone={currentTimezone}
          ianaTimezones={ianaTimezones}
          handleTimezoneChange={handleTimezoneChange}
          setMarkedTime={setMarkedTime}
          handleMarkCurrentLocation={handleMarkCurrentLocation}
          markedTime={markedTime}
          observerLatitude={observerLatitude}
          observerLongitude={observerLongitude}
          onObserverLatitudeChange={setObserverLatitude}
          onObserverLongitudeChange={setObserverLongitude}
          isLongitudeWest={isLongitudeWest}
          decimalPlaces={decimalPlaces}
          isDMSFormat={isDMSFormat}
        />
      </div>
      <div className="starbug-card">
        <CombinedDailyPositionPlot
          markedTime={markedTime}
          observerLatitude={observerLatitude}
          observerLongitude={observerLongitude}
          isLongitudeWest={isLongitudeWest}
          decimalPlaces={decimalPlaces}
          sunPath={sunPath}
          sunPathError={sunPathError}
          sunAltitude={sunAlt}
          sunAzimuth={sunAz}
          moonPath={moonPath}
          moonPathError={moonPathError}
          moonAltitude={moonAlt}
          moonAzimuth={moonAz}
        />
      </div>
      <div className="starbug-card">
        <SunPositionDisplay
          markedTime={markedTime}
          sunError={sunError}
          sunRA={sunRA}
          sunDec={sunDec}
          sunAlt={sunAlt}
          sunAz={sunAz}
          sunRange={sunRange}
          decimalPlaces={decimalPlaces}
          isDMSFormat={isDMSFormat}
          isAzimuthSouth={isAzimuthSouth}
        />
      </div>
      <div className="starbug-card">
        <MoonPositionDisplay
          markedTime={markedTime}
          moonError={moonError}
          moonRA={moonRA}
          moonDec={moonDec}
          moonAlt={moonAlt}
          moonAz={moonAz}
          moonRange={moonRange}
          decimalPlaces={decimalPlaces}
          isDMSFormat={isDMSFormat}
          isAzimuthSouth={isAzimuthSouth}
        />
      </div>
      <div className="starbug-card">
        <EcEqHzTranslationDisplay
          markedTime={markedTime}
          observerLatitude={observerLatitude}
          observerLongitude={observerLongitude}
          onZodiacSelection={handleZodiacSelection}
          onStarSelection={handleStarSelection}
          onConvertEquatorialToEcliptic={handleConvertEq2Ec}
          onConvertEclipticToEquatorial={handleConvertEc2Eq}
          onConvertEquatorialToHorizontal={handleConvertEquatorialToHorizontal}
          onConvertHorizontalToEquatorial={handleConvertHorizontalToEquatorial}
          rightAscension={rightAscension}
          declination={declination}
          eclipticLatitude={eclipticLatitude}
          eclipticLongitude={eclipticLongitude}
          altitude={altitude}
          azimuth={azimuth}
          decimalPlaces={decimalPlaces}
          isDMSFormat={isDMSFormat}
          isAzimuthSouth={isAzimuthSouth}
        />
      </div>
      <div className="starbug-card">
        <SiderealTimeDisplay
          markedTime={markedTime}
          julianDay={julianDay}
          obliquity_mean={obliquityMean}
          nutation_longitude={nutationLongitude}
          nutation_obliquity={nutationObliquity}
          obliquity_true={obliquityTrue}
          gmst={gmst}
          lmst={lmst}
          gast={gast}
          last={last}
          era={era}
          decimalPlaces={decimalPlaces}
          isDMSFormat={isDMSFormat}
        />
      </div>
      <div className="starbug-card">
        <OptionsDisplay
          decimalPlaces={decimalPlaces}
          onDecimalPlacesChange={setDecimalPlaces}
          isDMSFormat={isDMSFormat}
          onDMSFormatChange={setIsDMSFormat}
          isAzimuthSouth={isAzimuthSouth}
          onAzimuthSouthChange={setIsAzimuthSouth}
          isLongitudeWest={isLongitudeWest}
          onLongitudeWestChange={setIsLongitudeWest}
        />
      </div>
    </div>
  );
}

function ReferencesDisplay() {
  const references: { name: string; url: string }[] = [
    {
      name: "Astronomical coordinate system",
      url: "https://en.wikipedia.org/wiki/Astronomical_coordinate_system",
    },
    {
      name: "Geographic coordinate system",
      url: "https://en.wikipedia.org/wiki/Geographic_coordinate_system",
    },
    {
      name: "IANA Time Zone Database",
      url: "https://www.iana.org/time-zones",
    },
    {
      name: "Julian day",
      url: "https://en.wikipedia.org/wiki/Julian_day",
    },
    {
      name: "Sidereal time",
      url: "https://en.wikipedia.org/wiki/Sidereal_time",
    },
    {
      name: "USN Julian Date Converter",
      url: "https://aa.usno.navy.mil/data/JulianDate",
    },
  ].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <>
      <div className="navigator-references-content">
        <details>
          <summary>References</summary>
          <fieldset aria-label="References">
          <ul>
            {references.map((ref) => (
              <li key={ref.url}>
                <a href={ref.url} target="_blank" rel="noopener noreferrer">
                  {ref.name}
                </a>
              </li>
            ))}
          </ul>
          </fieldset>
        </details>
      </div>
    </>
  );
}

export const Navigator: React.FC = () => {
  return (
    <div className="navigator-container">
      <div className="starbug-div">
        <div>
          <h1>Navigator</h1>
        </div>

        <div className="starbug-card">
          <NavigatorDisplay timezone="UTC" />
        </div>

        <div className="starbug-card">
          <ReferencesDisplay />
        </div>
      </div>
    </div>
  );
};

export default Navigator;
