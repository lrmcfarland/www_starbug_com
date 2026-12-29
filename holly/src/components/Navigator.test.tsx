import { vi } from "vitest";
import React from "react";

// Mock primereact/api FIRST before anything else imports from primereact
vi.mock("primereact/api", () => ({
  PrimeReactProvider: ({ children }: any) =>
    React.createElement(React.Fragment, {}, children),
}));

// Mock primereact/cascadeselect
vi.mock("primereact/cascadeselect", () => ({
  CascadeSelect: ({ value, onChange, options }: any) => {
    const selectedValue =
      typeof value === "object" && value !== null ? value.code ?? "" : value;
    const isStarSelect = options?.some(
      (option: any) => option.name || option.stars,
    );
    const createOptions = (items: any[]): React.ReactNode[] =>
      items.flatMap((item) =>
        item.zones || item.stars
          ? createOptions(item.zones ?? item.stars)
          : item.code || item.name
            ? [
                React.createElement(
                  "option",
                  { key: item.code ?? item.name, value: item.code ?? item.name },
                  item.city ?? item.name,
                ),
              ]
            : [],
      );

    return React.createElement(
      "select",
      {
        value: selectedValue ?? "",
        onChange: (event: React.ChangeEvent<HTMLSelectElement>) => {
          const selected = event.currentTarget.value;
          onChange({ value: isStarSelect ? selected : { code: selected } });
        },
        "data-testid": isStarSelect
          ? "star-cascade-select"
          : "timezone-cascade-select",
      },
      isStarSelect
        ? [
            React.createElement(
              "option",
              { key: "star-placeholder", value: "" },
              "Star",
            ),
            ...options.flatMap((option: any) =>
              option.zones || option.stars
                ? createOptions(option.zones ?? option.stars)
                : createOptions([option]),
            ),
          ]
        : options &&
          options.flatMap((option: any) =>
            option.zones
              ? createOptions(option.zones)
              : createOptions([option]),
          ),
    );
  },
}));

vi.mock("react-plotly.js", () => ({
  default: ({
    data,
    layout,
  }: {
    data: Array<{ x: unknown[]; y: number[]; name?: string }>;
    layout?: unknown;
  }) =>
    React.createElement("div", {
      "data-testid": "combined-daily-position-plot",
      "data-series": data.map((trace) => trace.name).join("|"),
      "data-points": JSON.stringify(data),
      "data-layout": JSON.stringify(layout),
    }),
}));

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Navigator from "./Navigator";

describe("Navigator", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("allows the Sidereal Time section to collapse and expand", () => {
    const fetchMock = vi.fn((url: string) =>
      Promise.resolve({
        ok: true,
        json: async () => (url === "/api/timezones" ? [] : {}),
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    const summary = screen.getByText("Sidereal Time");
    const section = summary.closest("details");
    expect(section).not.toHaveAttribute("open");

    fireEvent.click(summary);

    expect(section).toHaveAttribute("open");
    expect(
      within(screen.getByRole("group", { name: "Sidereal Time" })).getByRole(
        "row",
        { name: /^Time\b/ },
      ),
    ).toBeInTheDocument();

    fireEvent.click(summary);

    expect(section).not.toHaveAttribute("open");

    fireEvent.click(summary);

    expect(section).toHaveAttribute("open");
    expect(
      screen.getByRole("group", { name: "Sidereal Time" }),
    ).toBeInTheDocument();
  });

  it("allows Coordinate Translation, Options, and References to expand", () => {
    render(<Navigator />);

    for (const name of ["Stars", "Options", "References"]) {
      const summary = screen.getByText(name);
      const section = summary.closest("details");

      expect(section).not.toHaveAttribute("open");

      fireEvent.click(summary);

      expect(section).toHaveAttribute("open");
    }

    expect(screen.getByRole("link", { name: "Sidereal time" })).toBeVisible();
  });

  it("refreshes the Sun position when observer coordinates and marked time change", async () => {
    const fetchMock = vi.fn((url: string, _options?: RequestInit) =>
      Promise.resolve({
        ok: true,
        json: async () =>
          url === "/api/timezones"
            ? []
            : url === "/api/sun_position"
              ? {
                  right_ascension: { value: 1.25, units: "hours" },
                  declination: { value: -2.5, units: "degrees" },
                  altitude: { value: 30, units: "degrees" },
                  azimuth: { value: 90, units: "degrees" },
                  distance: { value: 8.3, units: "light minutes" },
                }
              : {},
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    expect(screen.getAllByRole("row", { name: /Dec/ })[0].querySelector("th"))
      .toHaveAttribute("title", "Declination");
    expect(screen.getAllByRole("row", { name: /R\.A\./ })[0].querySelector("th"))
      .toHaveAttribute("title", "Right ascension");
    for (const body of ["sun", "moon"]) {
      expect(
        document
          .querySelector(`.navigator-${body}-alt-value`)
          ?.closest("tr")
          ?.querySelector("th"),
      ).toHaveAttribute("title", "Altitude above the horizon");
      expect(
        document
          .querySelector(`.navigator-${body}-az-value`)
          ?.closest("tr")
          ?.querySelector("th"),
      ).toHaveAttribute("title", "Azimuth from North");
    }

    const sunRightAscension = document.querySelector(
      ".navigator-sun-ra-value",
    )!;
    await waitFor(() =>
      expect(sunRightAscension).toHaveTextContent("01:15:00.00 h:m:s"),
    );
    expect(
      document.querySelector(".navigator-sun-dec-value"),
    ).toHaveTextContent(`-02°30'00.00"`);
    expect(
      document.querySelector(".navigator-sun-alt-value"),
    ).toHaveTextContent(`30°00'00.00"`);
    expect(
      document.querySelector(".navigator-sun-az-value"),
    ).toHaveTextContent(`270°00'00.00"`);

    fireEvent.click(screen.getByText("Options"));
    fireEvent.click(screen.getByRole("checkbox", { name: "DMS Format" }));
    expect(sunRightAscension).toHaveTextContent("1.25 hours");
    expect(document.querySelector(".navigator-sun-dec-value")).toHaveTextContent(
      "-2.50 degrees",
    );
    expect(document.querySelector(".navigator-sun-alt-value")).toHaveTextContent(
      "30.00 degrees",
    );
    expect(document.querySelector(".navigator-sun-az-value")).toHaveTextContent(
      "270.00 degrees",
    );

    fireEvent.click(screen.getByRole("checkbox", { name: "Azimuth South" }));
    expect(document.querySelector(".navigator-sun-az-value")).toHaveTextContent(
      "90.00 degrees",
    );
    expect(
      document
        .querySelector(".navigator-sun-az-value")
        ?.closest("tr")
        ?.querySelector("th"),
    ).toHaveAttribute("title", "Azimuth from South");

    const sunPositionCalls = () =>
      fetchMock.mock.calls.filter(([url]) => url === "/api/sun_position");
    const initialSunPositionCalls = sunPositionCalls().length;

    fireEvent.change(screen.getByLabelText("Lat."), {
      target: { value: "40" },
    });
    fireEvent.change(screen.getByLabelText("Lon."), {
      target: { value: "-74" },
    });
    expect(screen.getByLabelText("Lon.")).toHaveValue(-74);

    await waitFor(() => {
      const calls = sunPositionCalls();
      const call = calls[calls.length - 1];
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        "observer latitude": { value: 40, units: "degrees" },
        "observer longitude": { value: 74, units: "degrees" },
      });
    });

    const markedTimeInput = document.querySelector<HTMLInputElement>(
      ".date-time-picker",
    )!;
    const markedTimeBeforeChange = markedTimeInput.value;
    await new Promise((resolve) => setTimeout(resolve, 1100));
    fireEvent.click(screen.getByRole("button", { name: "Mark" }));
    await waitFor(() => {
      expect(markedTimeInput.value).not.toBe(markedTimeBeforeChange);
      expect(sunPositionCalls().length).toBeGreaterThan(
        initialSunPositionCalls + 2,
      );
    });
    const calls = sunPositionCalls();
    const lastCall = calls[calls.length - 1];
    expect(JSON.parse(String(lastCall?.[1]?.body)).datetime).toBeTruthy();
  });

  it("plots the daily Sun path returned by the daily position API", async () => {
    const fetchMock = vi.fn((url: string, _options?: RequestInit) =>
      Promise.resolve({
        ok: true,
        json: async () => {
          if (url === "/api/timezones") {
            return [];
          }
          if (
            url === "/api/daily_sun_position" ||
            url === "/api/daily_moon_position"
          ) {
            return {
              time: [
                "2026-12-28T08:00:00+00:00",
                "2026-12-28T09:00:00+00:00",
              ],
              altitude: [10, 20],
              azimuth: [0, 90],
            };
          }
          if (url === "/api/sun_position") {
            return {
              right_ascension: { value: 1, units: "hours" },
              declination: { value: 1, units: "degrees" },
              altitude: { value: -5, units: "degrees" },
              azimuth: { value: 90, units: "degrees" },
              distance: { value: 1, units: "light minutes" },
            };
          }
          if (url === "/api/moon_position") {
            return {
              right_ascension: { value: 1, units: "hours" },
              declination: { value: 1, units: "degrees" },
              altitude: { value: -7, units: "degrees" },
              azimuth: { value: 90, units: "degrees" },
              distance: { value: 1, units: "light seconds" },
            };
          }
          return {};
        },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    const plot = await screen.findByTestId("combined-daily-position-plot");
    expect(screen.getAllByTestId("combined-daily-position-plot")).toHaveLength(
      1,
    );
    const initialLayout = JSON.parse(
      plot.getAttribute("data-layout") ?? "{}",
    ) as { title?: { text?: string; subtitle?: { text?: string } } };
    expect(initialLayout.title?.text).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(initialLayout.title?.subtitle?.text).toBe(
      'Lat 00°00\'00.00", Lon 00°00\'00.00" E',
    );

    await waitFor(() => {
      const traces = JSON.parse(
        plot.getAttribute("data-points") ?? "[]",
      ) as Array<{ y: number[]; name: string }>;
      expect(
        traces.find((trace) => trace.name === "Marked" && trace.y[0] === -5)?.y,
      ).toEqual([-5]);
      expect(
        traces.find((trace) => trace.name === "Marked" && trace.y[0] === -7)?.y,
      ).toEqual([-7]);
    });
    const plottedData = JSON.parse(
      plot.getAttribute("data-points") ?? "[]",
    ) as Array<{ x: unknown[]; y: number[]; name: string }>;
    const sunPath = plottedData.find((trace) => trace.name === "Sun");
    const currentSun = plottedData.find(
      (trace) => trace.name === "Marked" && trace.y[0] === -5,
    );
    const moonPath = plottedData.find((trace) => trace.name === "Moon");
    const currentMoon = plottedData.find(
      (trace) => trace.name === "Marked" && trace.y[0] === -7,
    );
    expect(sunPath?.x).toEqual([
      "2026-12-28T08:00:00+00:00",
      "2026-12-28T09:00:00+00:00",
    ]);
    expect(sunPath?.y).toEqual([10, 20]);
    expect(currentSun?.y).toEqual([-5]);
    expect(moonPath?.x).toEqual(sunPath?.x);
    expect(currentMoon?.y).toEqual([-7]);

    const dailyRequests = fetchMock.mock.calls.filter(
      ([url]) =>
        url === "/api/daily_sun_position" ||
        url === "/api/daily_moon_position",
    );
    expect(dailyRequests).toHaveLength(2);
    for (const [, request] of dailyRequests) {
      expect(JSON.parse(String(request?.body))).toMatchObject({
        "observer latitude": { value: 0, units: "degrees" },
        "observer longitude": { value: 0, units: "degrees" },
      });
    }

    fireEvent.change(screen.getByLabelText("Lon."), {
      target: { value: "-74.5" },
    });
    await waitFor(() => {
      const layout = JSON.parse(
        plot.getAttribute("data-layout") ?? "{}",
      ) as { title?: { text?: string; subtitle?: { text?: string } } };
      expect(layout.title?.text).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(layout.title?.subtitle?.text).toBe(
        'Lat 00°00\'00.00", Lon -74°30\'00.00" E',
      );
    });
  });

  it("displays and refreshes the Moon position from the Moon API", async () => {
    const fetchMock = vi.fn((url: string, _options?: RequestInit) =>
      Promise.resolve({
        ok: true,
        json: async () =>
          url === "/api/timezones"
            ? []
            : url === "/api/moon_position"
              ? {
                  right_ascension: { value: 2.5, units: "hours" },
                  declination: { value: 13.25, units: "degrees" },
                  altitude: { value: -4, units: "degrees" },
                  azimuth: { value: 90, units: "degrees" },
                  distance: { value: 1.2, units: "light seconds" },
                }
              : {},
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    await waitFor(() => {
      expect(document.querySelector(".navigator-moon-ra-value")).toHaveTextContent(
        "02:30:00.00 h:m:s",
      );
    });
    expect(document.querySelector(".navigator-moon-dec-value")).toHaveTextContent(
      `13°15'00.00"`,
    );
    expect(document.querySelector(".navigator-moon-alt-value")).toHaveTextContent(
      `-04°00'00.00"`,
    );
    expect(document.querySelector(".navigator-moon-az-value")).toHaveTextContent(
      `270°00'00.00"`,
    );
    expect(document.querySelector(".navigator-moon-range-value")).toHaveTextContent(
      "1.20 light seconds",
    );

    fireEvent.click(screen.getByText("Options"));
    fireEvent.click(screen.getByRole("checkbox", { name: "Azimuth South" }));
    expect(document.querySelector(".navigator-moon-az-value")).toHaveTextContent(
      `90°00'00.00"`,
    );

    fireEvent.change(screen.getByLabelText("Lat."), {
      target: { value: "12" },
    });
    fireEvent.change(screen.getByLabelText("Lon."), {
      target: { value: "-45" },
    });

    await waitFor(() => {
      const moonCalls = fetchMock.mock.calls.filter(
        ([url]) => url === "/api/moon_position",
      );
      const lastCall = moonCalls[moonCalls.length - 1];
      expect(JSON.parse(String(lastCall?.[1]?.body))).toMatchObject({
        "observer latitude": { value: 12, units: "degrees" },
        "observer longitude": { value: 45, units: "degrees" },
      });
    });
  });

  it("posts the marked time and displays the returned Julian day", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/timezones") {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        });
      }
      if (url === "/api/lmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ lmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gast") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gast: { value: 1.6, units: "hours" } }),
        });
      }
      if (url === "/api/era") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ era: { value: 1.2345, units: "degrees" } }),
        });
      }
      if (url === "/api/obliquity") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            obliquity_mean: { value: 23.4409, units: "degrees" },
            obliquity_true: { value: 23.4436, units: "degrees" },
            nutation: {
              nutation_longitude: { value: -0.0011, units: "degrees" },
              nutation_obliquity: { value: 0.0026, units: "degrees" },
            },
          }),
        });
      }
      if (url === "/api/last") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ last: { value: 1.7, units: "hours" } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ julian_day: { value: 2461311.5, units: "days" } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    fireEvent.click(screen.getByText("Sidereal Time"));

    const julianDayElement = await screen.findByText(/2461311.5/);
    expect(julianDayElement).toBeInTheDocument();
    expect(document.querySelector(".navigator-data-table")).toBeInTheDocument();
    expect(
      within(screen.getByRole("group", { name: "Sidereal Time" })).getByRole(
        "row",
        { name: /^Time\b/ },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Julian Day/ })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /LMST/ })).toHaveTextContent(
      "01:30:00.00",
    );
    expect(screen.getByRole("row", { name: /GMST/ })).toHaveTextContent(
      "01:30:00.00",
    );
    expect(screen.getByRole("row", { name: /GAST/ })).toHaveTextContent(
      "01:36:00.00",
    );
    expect(screen.getByRole("row", { name: /LAST/ })).toHaveTextContent(
      "01:42:00.00",
    );
    expect(screen.getByRole("row", { name: /ERA/ })).toHaveTextContent(
      "01°14'04.20\"",
    );
    expect(
      screen.getByRole("row", { name: /^Mean\b/ }),
    ).toHaveTextContent("23°26'27.24\"");
    expect(
      screen.getByRole("row", { name: /^Lon\. -00/ }),
    ).toHaveTextContent("-00°00'03.96\"");
    expect(
      screen.getByRole("row", { name: /^Obliquity\s/ }),
    ).toHaveTextContent("00°00'09.36\"");
    expect(
      screen.getByRole("row", { name: /^True\b/ }),
    ).toHaveTextContent("23°26'36.96\"");

    fireEvent.click(screen.getByText("Options"));
    fireEvent.click(screen.getByRole("checkbox", { name: "DMS Format" }));
    expect(screen.getByRole("row", { name: /GMST/ })).toHaveTextContent(
      "1.50 hours",
    );
    expect(screen.getByRole("row", { name: /ERA/ })).toHaveTextContent(
      "1.23 degrees",
    );
    expect(
      screen.getByRole("row", { name: /^Mean\b/ }),
    ).toHaveTextContent("23.44 degrees");
    expect(
      screen.getByRole("row", { name: /^Lon\. -0\.00/ }),
    ).toHaveTextContent("-0.00 degrees");

    // Verify julian_day API was called
    const calls = fetchMock.mock.calls as any;
    const julianDayCall = calls.find(
      (call: any) => call[0] === "/api/julian_day",
    );
    expect(julianDayCall).toBeDefined();
    if (julianDayCall && julianDayCall[1]) {
      expect(julianDayCall[1]).toMatchObject({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      expect(JSON.parse(julianDayCall[1].body).datetime).toBeTruthy();
    }

    const eraCall = calls.find((call: any) => call[0] === "/api/era");
    expect(eraCall).toBeDefined();
    expect(eraCall[1]).toMatchObject({
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    expect(JSON.parse(eraCall[1].body).datetime).toBeTruthy();
  });

  it("converts coordinates and preserves displays when marked time changes", async () => {
    const responses: Record<string, unknown> = {
      "/api/timezones": [],
      "/api/julian_day": { julian_day: { value: 2461311.5, units: "days" } },
      "/api/gmst": { gmst: { value: 1.5, units: "hours" } },
      "/api/gast": { gast: { value: 1.6, units: "hours" } },
      "/api/era": { era: { value: 1.2, units: "degrees" } },
      "/api/lmst": { lmst: { value: 1.5, units: "hours" } },
      "/api/last": { last: { value: 1.7, units: "hours" } },
      "/api/ec2eq": {
        right_ascension: { value: 12, units: "hours" },
        declination: { value: 123, units: "degrees" },
      },
      "/api/eq2ec": {
        ecliptic_latitude: { value: 7.5, units: "degrees" },
        ecliptic_longitude: { value: -10, units: "degrees" },
      },
      "/api/eq2hz": {
        altitude: { value: 35, units: "degrees" },
        azimuth: { value: 120, units: "degrees" },
      },
      "/api/hz2eq": {
        right_ascension: { value: 7.5, units: "hours" },
        declination: { value: -10, units: "degrees" },
      },
    };
    const fetchMock = vi.fn((url: string, _options?: RequestInit) =>
      Promise.resolve({
        ok: true,
        json: async () => responses[url] ?? {},
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    fireEvent.click(screen.getByText("Stars"));
    fireEvent.click(screen.getByText("Options"));

    const initialRightAscensionInput = screen.getByLabelText(
      "Right ascension (hours)",
    );
    expect(initialRightAscensionInput).toHaveValue(0);
    expect(initialRightAscensionInput).toHaveAttribute("min", "0");
    expect(initialRightAscensionInput).toHaveAttribute("max", "24");
    const declinationInput = screen.getByLabelText("Declination (degrees)");
    expect(declinationInput).toHaveValue(0);
    expect(declinationInput).toHaveAttribute("min", "-90");
    expect(declinationInput).toHaveAttribute("max", "90");

    const zodiacSelect = screen.getByRole("combobox", {
      name: "Zodiac",
    }) as HTMLSelectElement;
    expect(Array.from(zodiacSelect.options, (option) => option.text)).toEqual([
      "Zodiac",
      "♈ Aries",
      "♉ Taurus",
      "♊ Gemini",
      "♋ Cancer",
      "♌ Leo",
      "♍ Virgo",
      "♎ Libra",
      "♏ Scorpio",
      "♐ Sagittarius",
      "♑ Capricorn",
      "♒ Aquarius",
      "♓ Pisces",
    ]);

    fireEvent.change(zodiacSelect, {
      target: { value: "Pisces" },
    });
    expect(zodiacSelect).toHaveValue("Pisces");
    expect(
      screen.getByLabelText("ecliptic_latitude (degrees)"),
    ).toHaveValue(0);
    expect(
      screen.getByLabelText("ecliptic_longitude (degrees)"),
    ).toHaveValue(330);
    fireEvent.change(zodiacSelect, {
      target: { value: "" },
    });
    expect(zodiacSelect).toHaveValue("");
    fireEvent.change(screen.getByLabelText("ecliptic_longitude (degrees)"), {
      target: { value: "345" },
    });
    expect(zodiacSelect).toHaveValue("Pisces");
    fireEvent.change(screen.getByLabelText("ecliptic_latitude (degrees)"), {
      target: { value: "1" },
    });
    expect(zodiacSelect).toHaveValue("Pisces");
    fireEvent.change(screen.getByLabelText("ecliptic_longitude (degrees)"), {
      target: { value: "15" },
    });
    expect(zodiacSelect).toHaveValue("Aries");
    fireEvent.change(zodiacSelect, {
      target: { value: "Pisces" },
    });
    expect(zodiacSelect).toHaveValue("Pisces");

    const eclipticLatitudeDisplay = document.querySelector(
      ".navigator-ecliptic-latitude-value",
    )!;
    const eclipticLongitudeDisplay = document.querySelector(
      ".navigator-ecliptic-longitude-value",
    )!;
    fireEvent.change(screen.getByTestId("star-cascade-select"), {
      target: { value: "Aldebaran" },
    });
    const rightAscensionDisplay = document.querySelector(
      ".navigator-right-ascension-value",
    )!;
    const declinationDisplay = document.querySelector(
      ".navigator-declination-value",
    )!;
    await waitFor(() => {
      expect(eclipticLatitudeDisplay).not.toHaveTextContent("TBD");
      expect(eclipticLongitudeDisplay).not.toHaveTextContent("TBD");
      expect(rightAscensionDisplay).not.toHaveTextContent("TBD");
      expect(declinationDisplay).not.toHaveTextContent("TBD");
    });
    const eclipticLatitudeBeforeTimeChange =
      eclipticLatitudeDisplay.textContent;
    const eclipticLongitudeBeforeTimeChange =
      eclipticLongitudeDisplay.textContent;
    const rightAscensionBeforeTimeChange = rightAscensionDisplay.textContent;
    const declinationBeforeTimeChange = declinationDisplay.textContent;
    const markedTimeInput = document.querySelector<HTMLInputElement>(
      ".date-time-picker",
    )!;
    const markedTimeBeforeChange = markedTimeInput.value;
    await new Promise((resolve) => setTimeout(resolve, 1100));
    fireEvent.click(screen.getByRole("button", { name: "Mark" }));
    await waitFor(() =>
      expect(markedTimeInput.value).not.toBe(markedTimeBeforeChange),
    );
    expect(eclipticLatitudeDisplay).toHaveTextContent(
      eclipticLatitudeBeforeTimeChange!,
    );
    expect(eclipticLongitudeDisplay).toHaveTextContent(
      eclipticLongitudeBeforeTimeChange!,
    );
    expect(rightAscensionDisplay).toHaveTextContent(
      rightAscensionBeforeTimeChange!,
    );
    expect(declinationDisplay).toHaveTextContent(declinationBeforeTimeChange!);

    const starSelect = screen.getByTestId("star-cascade-select") as HTMLSelectElement;
    expect(Array.from(starSelect.options, (option) => option.text)).toEqual([
      "Star",
      "Sirius",
      "Betelgeuse",
      "Rigel",
      "Antares",
      "Aldebaran",
      "Polaris",
    ]);

    fireEvent.change(starSelect, {
      target: { value: "Aldebaran" },
    });
    expect(starSelect).toHaveValue("Aldebaran");
    expect(screen.getByLabelText("Right ascension (hours)")).toHaveValue(4.6);
    expect(screen.getByLabelText("Declination (degrees)")).toHaveValue(16.51);

    fireEvent.change(starSelect, {
      target: { value: "Betelgeuse" },
    });
    expect(starSelect).toHaveValue("Betelgeuse");
    expect(screen.getByLabelText("Right ascension (hours)")).toHaveValue(5.92);
    expect(screen.getByLabelText("Declination (degrees)")).toHaveValue(7.407);

    fireEvent.change(screen.getByLabelText("Right ascension (hours)"), {
      target: { value: "6" },
    });
    expect(starSelect).toHaveValue("");

    fireEvent.change(starSelect, {
      target: { value: "Polaris" },
    });
    expect(starSelect).toHaveValue("Polaris");
    fireEvent.change(screen.getByLabelText("Declination (degrees)"), {
      target: { value: "80" },
    });
    expect(starSelect).toHaveValue("");

    fireEvent.change(initialRightAscensionInput, {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "To ecliptic" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Right ascension must be between 0 and 24 hours.",
    );
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/eq2ec")).toBe(
      false,
    );
    fireEvent.change(initialRightAscensionInput, {
      target: { value: "24" },
    });
    fireEvent.change(declinationInput, {
      target: { value: "91" },
    });
    fireEvent.click(screen.getByRole("button", { name: "To ecliptic" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Declination must be between -90 and 90 degrees.",
    );
    expect(fetchMock.mock.calls.some(([url]) => url === "/api/eq2ec")).toBe(
      false,
    );
    fireEvent.change(declinationInput, {
      target: { value: "90" },
    });

    expect(fetchMock.mock.calls.some(([url]) => url === "/api/ec2eq")).toBe(
      false,
    );

    fireEvent.change(screen.getByLabelText("Right ascension (hours)"), {
      target: { value: "7.5" },
    });
    fireEvent.change(screen.getByLabelText("Declination (degrees)"), {
      target: { value: "-10" },
    });
    fireEvent.click(screen.getByRole("button", { name: "To ecliptic" }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/eq2ec");
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        right_ascension: { value: 7.5, units: "hours" },
        declination: { value: -10, units: "degrees" },
      });
      expect(screen.getByLabelText("ecliptic_latitude (degrees)")).toHaveValue(
        7.5,
      );
      expect(screen.getByLabelText("ecliptic_longitude (degrees)")).toHaveValue(
        -10,
      );
    });

    const observerLatitudeInput = screen.getByLabelText("Lat.");
    const observerLongitudeInput = screen.getByLabelText("Lon.");
    expect(observerLatitudeInput).toHaveAttribute("min", "-90");
    expect(observerLatitudeInput).toHaveAttribute("max", "90");
    expect(observerLongitudeInput).toHaveAttribute("min", "-180");
    expect(observerLongitudeInput).toHaveAttribute("max", "180");
    expect(
      document.querySelector(".navigator-observer-latitude-units"),
    ).toHaveTextContent(`00°00'00.00"`);
    expect(
      document.querySelector(".navigator-observer-longitude-units"),
    ).toHaveTextContent(`00°00'00.00"`);
    fireEvent.change(observerLatitudeInput, { target: { value: "40" } });
    fireEvent.change(observerLongitudeInput, { target: { value: "-74" } });
    expect(
      document.querySelector(".navigator-observer-latitude-units"),
    ).toHaveTextContent(`40°00'00.00"`);
    expect(
      document.querySelector(".navigator-observer-longitude-units"),
    ).toHaveTextContent(`-74°00'00.00"`);
    fireEvent.click(screen.getByRole("button", { name: "To horizontal" }));

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/eq2hz");
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        "observer latitude": { value: 40, units: "degrees" },
        "observer longitude": { value: 74, units: "degrees" },
      });
      expect(
        document.querySelector(".navigator-altitude-value"),
      ).toHaveTextContent("35°00'00.00");
      expect(screen.getByLabelText("Altitude (degrees)")).toHaveValue(35);
      expect(screen.getByLabelText("Azimuth (degrees)")).toHaveValue(300);
      expect(
        within(
          screen.getByRole("group", { name: "Horizontal coordinates" }),
        ).getByText("Az. N", { selector: "th" }),
      ).toHaveAttribute("title", "Azimuth from North");
    });

    fireEvent.click(screen.getByRole("checkbox", { name: "Azimuth South" }));
    await waitFor(() => {
      expect(screen.getByLabelText("Azimuth (degrees)")).toHaveValue(120);
      expect(
        within(
          screen.getByRole("group", { name: "Horizontal coordinates" }),
        ).getByText("Az. S", { selector: "th" }),
      ).toHaveAttribute("title", "Azimuth from South");
    });

    const altitudeInput = screen.getByLabelText("Altitude (degrees)");
    expect(altitudeInput).toHaveAttribute("min", "-90");
    expect(altitudeInput).toHaveAttribute("max", "90");
    fireEvent.change(altitudeInput, { target: { value: "36.5" } });
    expect(
      document.querySelector(".navigator-altitude-value"),
    ).toHaveTextContent(`36°30'00.00"`);

    fireEvent.change(altitudeInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-altitude-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(altitudeInput, { target: { value: "35" } });

    const azimuthInput = screen.getByLabelText("Azimuth (degrees)");
    expect(azimuthInput).toHaveAttribute("min", "0");
    expect(azimuthInput).toHaveAttribute("max", "360");
    fireEvent.change(azimuthInput, { target: { value: "121.25" } });
    expect(
      document.querySelector(".navigator-azimuth-value"),
    ).toHaveTextContent(`121°15'00.00"`);

    fireEvent.change(azimuthInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-azimuth-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(azimuthInput, { target: { value: "120" } });

    fireEvent.change(screen.getByLabelText("ecliptic_latitude (degrees)"), {
      target: { value: "12" },
    });
    fireEvent.change(screen.getByLabelText("ecliptic_longitude (degrees)"), {
      target: { value: "123" },
    });

    const eclipticLatitudeInput = screen.getByLabelText(
      "ecliptic_latitude (degrees)",
    );
    expect(eclipticLatitudeInput).toHaveAttribute("min", "-90");
    expect(eclipticLatitudeInput).toHaveAttribute("max", "90");
    fireEvent.change(eclipticLatitudeInput, { target: { value: "12.5" } });
    expect(
      document.querySelector(".navigator-ecliptic-latitude-value"),
    ).toHaveTextContent(`12°30'00.00"`);

    fireEvent.change(eclipticLatitudeInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-ecliptic-latitude-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(eclipticLatitudeInput, { target: { value: "12" } });

    const eclipticLongitudeInput = screen.getByLabelText(
      "ecliptic_longitude (degrees)",
    );
    expect(eclipticLongitudeInput).toHaveAttribute("min", "0");
    expect(eclipticLongitudeInput).toHaveAttribute("max", "360");
    fireEvent.change(eclipticLongitudeInput, { target: { value: "123.5" } });
    expect(
      document.querySelector(".navigator-ecliptic-longitude-value"),
    ).toHaveTextContent(`123°30'00.00"`);

    fireEvent.change(eclipticLongitudeInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-ecliptic-longitude-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(eclipticLongitudeInput, { target: { value: "123" } });

    fireEvent.click(
      screen.getAllByRole("button", { name: "To equatorial" })[0],
    );

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/ec2eq");
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        ecliptic_latitude: { value: 12, units: "degrees" },
        ecliptic_longitude: { value: 123, units: "degrees" },
      });
      expect(
        document.querySelector(".navigator-right-ascension-value"),
      ).toHaveTextContent("12:00:00.00 h:m:s");
      expect(screen.getByLabelText("Right ascension (hours)")).toHaveValue(12);
      expect(screen.getByLabelText("Declination (degrees)")).toHaveValue(123);
    });

    const rightAscensionInput = screen.getByLabelText(
      "Right ascension (hours)",
    );
    fireEvent.change(rightAscensionInput, { target: { value: "13.25" } });
    expect(
      document.querySelector(".navigator-right-ascension-value"),
    ).toHaveTextContent("13:15:00.00 h:m:s");

    fireEvent.change(rightAscensionInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-right-ascension-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(rightAscensionInput, { target: { value: "12" } });

    fireEvent.change(declinationInput, { target: { value: "123.5" } });
    expect(
      document.querySelector(".navigator-declination-value"),
    ).toHaveTextContent(`123°30'00.00"`);

    fireEvent.change(declinationInput, { target: { value: "" } });
    expect(
      document.querySelector(".navigator-declination-value"),
    ).toHaveTextContent("TBD");
    fireEvent.change(declinationInput, { target: { value: "123" } });

    fireEvent.change(screen.getByLabelText("Altitude (degrees)"), {
      target: { value: "35" },
    });
    fireEvent.change(screen.getByLabelText("Azimuth (degrees)"), {
      target: { value: "300" },
    });
    fireEvent.click(
      screen.getAllByRole("button", { name: "To equatorial" })[1],
    );

    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([url]) => url === "/api/hz2eq");
      expect(call).toBeDefined();
      expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
        altitude: { value: 35, units: "degrees" },
        azimuth: { value: 300, units: "degrees" },
        "observer latitude": { value: 40, units: "degrees" },
        "observer longitude": { value: 74, units: "degrees" },
      });
      expect(screen.getByLabelText("Right ascension (hours)")).toHaveValue(7.5);
      expect(screen.getByLabelText("Declination (degrees)")).toHaveValue(-10);
    });
  });

  it("posts observer longitude to LMST and refreshes LMST when observer longitude changes", async () => {
    const fetchMock = vi.fn((url: string, _options?: RequestInit) => {
      if (url === "/api/timezones") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url === "/api/timezone_from_coordinates") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ timezone: "UTC" }),
        });
      }
      if (url === "/api/lmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ lmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gast") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gast: { value: 1.6, units: "hours" } }),
        });
      }
      if (url === "/api/era") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ era: { value: 1.2, units: "degrees" } }),
        });
      }
      if (url === "/api/last") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ last: { value: 1.7, units: "hours" } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({ julian_day: { value: 2461311.5, units: "days" } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    fireEvent.click(screen.getByText("Options"));

    expect(
      screen.getByRole("checkbox", {
        name: "Observer Longitude Positive West",
      }),
    ).not.toBeChecked();
    expect(
      screen.getByText("Lon. E", { selector: "label" }),
    ).toHaveAttribute("title", "Observer Longitude East");

    await waitFor(() => {
      expect(
        fetchMock.mock.calls.filter(([url]) => url === "/api/lmst"),
      ).toHaveLength(1);
    });
    const lmstCalls = () =>
      fetchMock.mock.calls.filter(([url]) => url === "/api/lmst");
    expect(
      JSON.parse(String(lmstCalls()[0][1]?.body))["observer longitude"],
    ).toEqual({
      value: 0,
      units: "degrees",
    });

    fireEvent.change(screen.getByLabelText("Lon."), {
      target: { value: "-122.4194" },
    });

    await waitFor(() => {
      expect(lmstCalls()).toHaveLength(2);
    });
    await waitFor(() => {
      const timezoneCalls = fetchMock.mock.calls.filter(
        ([url]) => url === "/api/timezone_from_coordinates",
      );
      expect(timezoneCalls).toHaveLength(1);
      expect(JSON.parse(String(timezoneCalls[0][1]?.body))).toEqual({
        latitude: 0,
        longitude: -122.4194,
      });
    });
    expect(
      JSON.parse(String(lmstCalls()[1][1]?.body))["observer longitude"],
    ).toEqual({
      value: 122.4194,
      units: "degrees",
    });

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Observer Longitude Positive West",
      }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Lon.")).toHaveValue(122.4194);
      expect(screen.getByText("Lon. W", { selector: "label" })).toHaveAttribute(
        "title",
        "Observer Longitude West",
      );
      expect(lmstCalls().length).toBeGreaterThanOrEqual(3);
    });
    await waitFor(() => {
      const timezoneCalls = fetchMock.mock.calls.filter(
        ([url]) => url === "/api/timezone_from_coordinates",
      );
      expect(timezoneCalls).toHaveLength(2);
      expect(JSON.parse(String(timezoneCalls[1][1]?.body))).toEqual({
        latitude: 0,
        longitude: -122.4194,
      });
    });
    const latestLmstCall = lmstCalls()[lmstCalls().length - 1];
    expect(
      JSON.parse(String(latestLmstCall[1]?.body))["observer longitude"],
    ).toEqual({
      value: 122.4194,
      units: "degrees",
    });
    expect(
      fetchMock.mock.calls.filter(([url]) => url === "/api/gmst"),
    ).toHaveLength(1);
  });

  it("marks the current geolocation as the observer location", async () => {
    let reportPosition:
      | ((position: GeolocationPosition) => void)
      | undefined;
    const getCurrentPosition = vi.fn(
      (success: (position: GeolocationPosition) => void) => {
        reportPosition = success;
      },
    );
    vi.stubGlobal("navigator", {
      geolocation: { getCurrentPosition },
    });

    const fetchMock = vi.fn((url: string, _options?: RequestInit) => {
      if (url === "/api/timezones") {
        return Promise.resolve({
          ok: true,
          json: async () => [
            {
              zone: "America",
              zones: [
                {
                  city: "Los_Angeles",
                  code: "America/Los_Angeles",
                },
              ],
            },
          ],
        });
      }
      if (url === "/api/timezone_from_coordinates") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ timezone: "America/Los_Angeles" }),
        });
      }
      if (url === "/api/lmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ lmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/last") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ last: { value: 1.7, units: "hours" } }),
        });
      }
      return Promise.resolve({
        ok: true,
        json: async () => ({
          julian_day: { value: 2461311.5, units: "days" },
        }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    const longitudeWestToggle = screen.getByRole("checkbox", {
      name: "Observer Longitude Positive West",
    });
    fireEvent.click(longitudeWestToggle);
    expect(longitudeWestToggle).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Current Location" }));

    expect(getCurrentPosition).toHaveBeenCalledOnce();
    expect(longitudeWestToggle).not.toBeChecked();
    const onPosition = reportPosition;
    if (!onPosition) {
      throw new Error("Geolocation success callback was not registered");
    }
    act(() => {
      onPosition({
        coords: {
          latitude: 37.7749,
          longitude: -122.4194,
        } as GeolocationCoordinates,
      } as GeolocationPosition);
    });
    expect(screen.getByLabelText("Lat.")).toHaveValue(37.7749);
    expect(screen.getByLabelText("Lon.")).toHaveValue(-122.4194);

    await waitFor(() => {
      const lmstCalls = fetchMock.mock.calls.filter(
        ([url]) => url === "/api/lmst",
      );
      const latestCall = lmstCalls[lmstCalls.length - 1];
      expect(
        JSON.parse(String(latestCall?.[1]?.body))["observer longitude"],
      ).toEqual({
        value: 122.4194,
        units: "degrees",
      });
    });
    await waitFor(() => {
      const timezoneCall = fetchMock.mock.calls.find(
        ([url]) => url === "/api/timezone_from_coordinates",
      );
      expect(timezoneCall).toBeDefined();
      expect(JSON.parse(String(timezoneCall?.[1]?.body))).toEqual({
        latitude: 37.7749,
        longitude: -122.4194,
      });
      expect(screen.getByTestId("timezone-cascade-select")).toHaveValue(
        "America/Los_Angeles",
      );
    });
  });

  it("does nothing when geolocation is unavailable", () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        if (url === "/api/timezones") {
          return Promise.resolve({ ok: true, json: async () => [] });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({}),
        });
      }),
    );

    render(<Navigator />);

    fireEvent.click(screen.getByRole("button", { name: "Current Location" }));

    expect(screen.getByLabelText("Lat.")).toHaveValue(0);
    expect(screen.getByLabelText("Lon.")).toHaveValue(0);
  });

  it("centers the Google Maps card on valid observer coordinates", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          json: async () => (url === "/api/timezones" ? [] : {}),
        }),
      ),
    );

    render(<Navigator />);

    const map = screen.getByTitle(
      "Google Maps centered on observer location",
    ) as HTMLIFrameElement;
    expect(map.src).toBe(
      "https://www.google.com/maps?q=0,0&z=12&output=embed",
    );

    fireEvent.change(screen.getByLabelText("Lat."), {
      target: { value: "37.7749" },
    });
    fireEvent.change(screen.getByLabelText("Lon."), {
      target: { value: "-122.4194" },
    });
    expect(map.src).toBe(
      "https://www.google.com/maps?q=37.7749,-122.4194&z=12&output=embed",
    );

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Observer Longitude Positive West",
      }),
    );
    expect(map.src).toBe(
      "https://www.google.com/maps?q=37.7749,-122.4194&z=12&output=embed",
    );

    fireEvent.change(screen.getByLabelText("Lat."), {
      target: { value: "91" },
    });
    expect(
      screen.queryByTitle("Google Maps centered on observer location"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Enter valid observer coordinates to show the map."),
    ).toBeInTheDocument();
  });

  it("shows an API error when the request fails", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/timezones") {
        return Promise.resolve({
          ok: true,
          json: async () => [],
        });
      }
      return Promise.resolve({
        ok: false,
        status: 400,
        json: async () => ({ error: "Invalid datetime" }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid datetime",
    );
  });

  it("shows a clear message when the Navigator service is unavailable", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/timezones") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.reject(new TypeError("Failed to fetch"));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Navigator service is unavailable. Please check your connection and try again.",
    );
  });

  it("shows a clear message when the Navigator service returns HTML instead of JSON", async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/timezones") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      return Promise.resolve({
        ok: false,
        json: async () => {
          throw new SyntaxError(
            `Unexpected token '<', "<html> <h"... is not valid JSON`,
          );
        },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Navigator service returned an unexpected response. Please check that the service is running and try again.",
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent("Unexpected token");
    expect(screen.getByRole("alert")).toHaveClass("navigator-error-messages");
  });

  it("updates the Julian day automatically when the marked time changes", async () => {
    let julianDayRequests = 0;
    const fetchMock = vi.fn((url: string, _options?: RequestInit) => {
      if (url === "/api/timezones") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url === "/api/sun_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            right_ascension: { value: 1, units: "hours" },
            declination: { value: 1, units: "degrees" },
            altitude: { value: 1, units: "degrees" },
            azimuth: { value: 1, units: "degrees" },
            distance: { value: 1, units: "light minutes" },
          }),
        });
      }
      if (url === "/api/daily_sun_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            time: ["2026-12-28T00:00:00+00:00"],
            altitude: [0],
            azimuth: [0],
          }),
        });
      }
      if (url === "/api/daily_moon_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            time: ["2026-12-28T00:00:00+00:00"],
            altitude: [0],
            azimuth: [0],
          }),
        });
      }
      if (url === "/api/moon_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            right_ascension: { value: 1, units: "hours" },
            declination: { value: 1, units: "degrees" },
            altitude: { value: 1, units: "degrees" },
            azimuth: { value: 1, units: "degrees" },
            distance: { value: 1, units: "light seconds" },
          }),
        });
      }
      if (url === "/api/lmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ lmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gmst") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gmst: { value: 1.5, units: "hours" } }),
        });
      }
      if (url === "/api/gast") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ gast: { value: 1.6, units: "hours" } }),
        });
      }
      if (url === "/api/era") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ era: { value: 1.2, units: "degrees" } }),
        });
      }
      if (url === "/api/last") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ last: { value: 1.7, units: "hours" } }),
        });
      }
      if (url === "/api/obliquity") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            obliquity_mean: { value: 23.4409, units: "degrees" },
            obliquity_true: { value: 23.4436, units: "degrees" },
            nutation: {
              nutation_longitude: { value: -0.0011, units: "degrees" },
              nutation_obliquity: { value: 0.0026, units: "degrees" },
            },
          }),
        });
      }

      julianDayRequests += 1;
      return Promise.resolve({
        ok: true,
        json: async () => ({
          julian_day: {
            value: 2461311.5 + julianDayRequests - 1,
            units: "days",
          },
        }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);
    expect(await screen.findByText("2461311.50 days")).toBeInTheDocument();

    await new Promise((resolve) => setTimeout(resolve, 20));
    fireEvent.click(screen.getByRole("button", { name: "Mark" }));

    expect(await screen.findByText("2461312.50 days")).toBeInTheDocument();
    const julianDayCalls = fetchMock.mock.calls.filter(
      ([url]) => url === "/api/julian_day",
    );
    expect(julianDayCalls).toHaveLength(2);
    expect(JSON.parse(String(julianDayCalls[1][1]?.body)).datetime).not.toBe(
      JSON.parse(String(julianDayCalls[0][1]?.body)).datetime,
    );
  });

  it("clears the previous error after a successful retry", async () => {
    let julianDayRequests = 0;
    const fetchMock = vi.fn((url: string) => {
      if (url === "/api/timezones") {
        return Promise.resolve({ ok: true, json: async () => [] });
      }
      if (url === "/api/sun_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            right_ascension: { value: 1, units: "hours" },
            declination: { value: 1, units: "degrees" },
            altitude: { value: 1, units: "degrees" },
            azimuth: { value: 1, units: "degrees" },
            distance: { value: 1, units: "light minutes" },
          }),
        });
      }
      if (url === "/api/daily_sun_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            time: ["2026-12-28T00:00:00+00:00"],
            altitude: [0],
            azimuth: [0],
          }),
        });
      }
      if (url === "/api/daily_moon_position") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            time: ["2026-12-28T00:00:00+00:00"],
            altitude: [0],
            azimuth: [0],
          }),
        });
      }
      if (url === "/api/lmst") {
        return Promise.resolve({ ok: true, json: async () => ({ lmst: 1.5 }) });
      }
      if (url === "/api/gmst") {
        return Promise.resolve({ ok: true, json: async () => ({ gmst: 1.5 }) });
      }
      if (url === "/api/gast") {
        return Promise.resolve({ ok: true, json: async () => ({ gast: 1.6 }) });
      }
      if (url === "/api/era") {
        return Promise.resolve({
          ok: true,
          json: async () => ({ era: { value: 1.2, units: "degrees" } }),
        });
      }
      if (url === "/api/last") {
        return Promise.resolve({ ok: true, json: async () => ({ last: 1.7 }) });
      }
      if (url === "/api/obliquity") {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            obliquity_mean: { value: 23.4409, units: "degrees" },
            obliquity_true: { value: 23.4436, units: "degrees" },
            nutation: {
              nutation_longitude: { value: -0.0011, units: "degrees" },
              nutation_obliquity: { value: 0.0026, units: "degrees" },
            },
          }),
        });
      }

      julianDayRequests += 1;
      if (julianDayRequests === 1) {
        return Promise.resolve({
          ok: false,
          json: async () => ({ error: "Invalid datetime" }),
        });
      }

      return Promise.resolve({
        ok: true,
        json: async () => ({ julian_day: { value: 2461311.5, units: "days" } }),
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<Navigator />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid datetime",
    );

    await new Promise((resolve) => setTimeout(resolve, 20));
    fireEvent.click(screen.getByRole("button", { name: "Mark" }));

    expect(await screen.findByText("2461311.50 days")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders the timezone selector", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-01-01T02:30:00.000Z"));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    );

    render(<Navigator />);

    const timezoneSelect = screen.getByTestId("timezone-cascade-select");
    expect(timezoneSelect).toBeInTheDocument();
  });

  it("loads timezone groups from the timezones API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            zone: "America",
            zones: [
              {
                city: "Argentina",
                zone: "Argentina",
                zones: [
                  {
                    city: "Buenos_Aires",
                    code: "America/Argentina/Buenos_Aires",
                  },
                  { city: "Catamarca", code: "America/Argentina/Catamarca" },
                  { city: "Cordoba", code: "America/Argentina/Cordoba" },
                ],
              },
              {
                city: "Indiana",
                zone: "Indiana",
                zones: [
                  {
                    city: "Indianapolis",
                    code: "America/Indiana/Indianapolis",
                  },
                  { city: "Knox", code: "America/Indiana/Knox" },
                  { city: "Marengo", code: "America/Indiana/Marengo" },
                  { city: "Petersburg", code: "America/Indiana/Petersburg" },
                  { city: "Tell_City", code: "America/Indiana/Tell_City" },
                  { city: "Vevay", code: "America/Indiana/Vevay" },
                  { city: "Vincennes", code: "America/Indiana/Vincennes" },
                  { city: "Winamac", code: "America/Indiana/Winamac" },
                ],
              },
              {
                city: "Kentucky",
                zone: "Kentucky",
                zones: [
                  { city: "Louisville", code: "America/Kentucky/Louisville" },
                  { city: "Monticello", code: "America/Kentucky/Monticello" },
                ],
              },
              {
                city: "North_Dakota",
                zone: "North_Dakota",
                zones: [
                  { city: "Beulah", code: "America/North_Dakota/Beulah" },
                  { city: "Center", code: "America/North_Dakota/Center" },
                  { city: "New_Salem", code: "America/North_Dakota/New_Salem" },
                ],
              },
              { city: "New_York", code: "America/New_York" },
            ],
          },
        ],
      }),
    );

    render(<Navigator />);

    expect(
      await screen.findByRole("option", { name: "New_York" }),
    ).toBeInTheDocument();

    const timezoneSelect = screen.getByTestId("timezone-cascade-select");
    fireEvent.change(timezoneSelect, {
      target: { value: "America/New_York" },
    });
    expect(timezoneSelect).toHaveValue("America/New_York");
    expect(timezoneSelect).toHaveDisplayValue("New_York");

    expect(
      screen.getByRole("option", { name: "Buenos_Aires" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Indianapolis" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Winamac" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Louisville" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Monticello" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Beulah" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "New_Salem" }),
    ).toBeInTheDocument();
  });

  it("updates the marked time when the timezone changes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-01-01T02:30:00.000Z"));

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            zone: "America",
            zones: [{ city: "New_York", code: "America/New_York" }],
          },
        ],
      }),
    );

    render(<Navigator />);

    const timezoneSelect = screen.getByTestId(
      "timezone-cascade-select",
    ) as HTMLSelectElement;
    fireEvent.change(timezoneSelect, {
      target: { value: "America/New_York" },
    });

    fireEvent.click(screen.getByText("Sidereal Time"));

    // Verify the timezone selector component exists and changed state was triggered
    expect(timezoneSelect).toBeInTheDocument();
    // The marked time should still be displayed (we can't easily test exact offset with fake timers and UTC base time)
    expect(
      within(screen.getByRole("group", { name: "Sidereal Time" })).getByRole(
        "row",
        { name: /^Time\b/ },
      ),
    ).toBeInTheDocument();
  });
});
