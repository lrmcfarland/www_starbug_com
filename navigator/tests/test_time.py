"""Tests for navicomp.time module."""

import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from navicomp import ValueWithUnits
import navicomp.time
from navicomp.transforms.units import dms_to_degrees


class TestTimeZones:

    @pytest.mark.parametrize(
        ("timezone", "matches"),
        [
            ("America/Argentina/Buenos_Aires", True),
            ("Etc/GMT+5", True),
            ("UTC", True),
            ("America//Buenos_Aires", False),
            ("America/Argentina/", False),
            ("America Buenos_Aires", False),
        ],
    )
    def test_timezone_pattern(self, timezone: str, matches: bool):
        assert bool(navicomp.time.timezone_pattern.fullmatch(timezone)) == matches

    def test_available_timezones(self):
        """Test timezones are grouped for a cascade selector."""
        tzones = json.loads(navicomp.time.timezones())
        assert isinstance(tzones, list)

        assert tzones[0]["zone"] == "Africa"
        assert tzones[0]["zones"][0]["city"] == "Abidjan"
        assert tzones[0]["zones"][0]["code"] == "Africa/Abidjan"

        assert tzones[1]["zone"] == "America"
        assert tzones[1]["zones"][0]["city"] == "Adak"
        assert tzones[1]["zones"][0]["code"] == "America/Adak"

        argentina = next(
            zone for zone in tzones[1]["zones"] if zone["city"] == "Argentina"
        )
        assert argentina["zone"] == "Argentina"
        assert argentina["zones"][0]["city"] == "Buenos_Aires"
        assert argentina["zones"][0]["code"] == "America/Argentina/Buenos_Aires"

        assert tzones[14]["zone"] == "Other"
        assert len(tzones[14]["zones"]) == 45
        assert tzones[14]["zones"][10]["city"] == "GB-Eire"
        assert tzones[14]["zones"][14]["city"] == "GMT0"
        assert tzones[14]["zones"][40]["city"] == "UTC"
        assert tzones[14]["zones"][-1]["city"] == "Zulu"

    def test_available_timezones_includes_nonzero_gmt_offsets(self, monkeypatch):
        monkeypatch.setattr(navicomp.time, "available_timezones", lambda: {"UTC"})

        tzones = json.loads(navicomp.time.timezones())
        etc = next(zone for zone in tzones if zone["zone"] == "Etc")
        timezone_codes = {zone["code"] for zone in etc["zones"]}

        assert timezone_codes == {
            *(f"Etc/GMT+{offset}" for offset in range(1, 13)),
            *(f"Etc/GMT-{offset}" for offset in range(1, 15)),
        }

    @pytest.mark.parametrize(
        ("a_datetime", "expected"),
        [
            (datetime(2000, 1, 1, tzinfo=ZoneInfo("UTC")), "UTC"),
            (datetime(2000, 1, 1, tzinfo=ZoneInfo("America/New_York")), "EST"),
            (datetime(2000, 1, 1, tzinfo=ZoneInfo("America/Los_Angeles")), "PST"),
            (datetime(2000, 1, 1, tzinfo=ZoneInfo("America/Phoenix")), "MST"),
        ],
    )
    def test_utc(self, a_datetime: datetime, expected: str):
        """Test datetime timezone names."""
        assert a_datetime.tzname() == expected

    @pytest.mark.parametrize(
        ("latitude", "longitude", "expected"),
        [
            (
                ValueWithUnits(value=34.0522, units="degrees"),
                ValueWithUnits(value=-118.2437, units="degrees"),
                "America/Los_Angeles",
            ),
            (
                ValueWithUnits(value=19.4326, units="degrees"),
                ValueWithUnits(value=-99.1332, units="degrees"),
                "America/Mexico_City",
            ),
            (
                ValueWithUnits(value=40.7128, units="degrees"),
                ValueWithUnits(value=-74.0060, units="degrees"),
                "America/New_York",
            ),
            (
                ValueWithUnits(value=-23.5505, units="degrees"),
                ValueWithUnits(value=-46.6333, units="degrees"),
                "America/Sao_Paulo",
            ),
            (
                ValueWithUnits(value=28.6139, units="degrees"),
                ValueWithUnits(value=77.2090, units="degrees"),
                "Asia/Kolkata",
            ),
            (
                ValueWithUnits(value=39.9042, units="degrees"),
                ValueWithUnits(value=116.4074, units="degrees"),
                "Asia/Shanghai",
            ),
            (
                ValueWithUnits(value=1.3521, units="degrees"),
                ValueWithUnits(value=103.8198, units="degrees"),
                "Asia/Singapore",
            ),
            (
                ValueWithUnits(value=35.6895, units="degrees"),
                ValueWithUnits(value=139.6917, units="degrees"),
                "Asia/Tokyo",
            ),
            (
                ValueWithUnits(value=-33.8688, units="degrees"),
                ValueWithUnits(value=151.2093, units="degrees"),
                "Australia/Sydney",
            ),
            (
                ValueWithUnits(value=52.5200, units="degrees"),
                ValueWithUnits(value=13.4050, units="degrees"),
                "Europe/Berlin",
            ),
            (
                ValueWithUnits(value=51.5074, units="degrees"),
                ValueWithUnits(value=-0.1278, units="degrees"),
                "Europe/London",
            ),
            (
                ValueWithUnits(value=55.7558, units="degrees"),
                ValueWithUnits(value=37.6173, units="degrees"),
                "Europe/Moscow",
            ),
            (
                ValueWithUnits(value=48.8566, units="degrees"),
                ValueWithUnits(value=2.3522, units="degrees"),
                "Europe/Paris",
            ),
            (
                ValueWithUnits(value=41.9028, units="degrees"),
                ValueWithUnits(value=12.4964, units="degrees"),
                "Europe/Rome",
            ),
            (
                ValueWithUnits(value=-36.8509, units="degrees"),
                ValueWithUnits(value=174.7645, units="degrees"),
                "Pacific/Auckland",
            ),
        ],
    )
    def test_timezone_from_coordinates(
        self, latitude: ValueWithUnits, longitude: ValueWithUnits, expected: str
    ):
        """Test timezone retrieval from coordinates."""
        result = navicomp.time.timezone_from_coordinates(latitude, longitude)
        assert result == expected

    def test_timezone_from_coordinates_uses_provided_finder(self):
        class StubTimezoneFinder:
            def __init__(self):
                self.request = None

            def timezone_at(self, *, lat: float, lng: float):
                self.request = {"lat": lat, "lng": lng}
                return "America/Los_Angeles"

        finder = StubTimezoneFinder()
        result = navicomp.time.timezone_from_coordinates(
            ValueWithUnits(value=37.7749, units="degrees"),
            ValueWithUnits(value=-122.4194, units="degrees"),
            tzf=finder,
        )

        assert result == "America/Los_Angeles"
        assert finder.request == {"lat": 37.7749, "lng": -122.4194}


class TestJulianDay:

    @pytest.mark.parametrize(
        ("a_datetime", "expected"),
        [
            (datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")), 2451545.0),
            (datetime(1999, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC")), 2451179.5),
            (datetime(1987, 1, 27, 0, 0, tzinfo=ZoneInfo("UTC")), 2446822.5),
            (datetime(1987, 6, 19, 12, 0, tzinfo=ZoneInfo("UTC")), 2446966.0),
            (datetime(1988, 1, 27, 0, 0, tzinfo=ZoneInfo("UTC")), 2447187.5),
            (datetime(1988, 6, 19, 12, 0, tzinfo=ZoneInfo("UTC")), 2447332.0),
            (datetime(1977, 4, 26, 9, 36, tzinfo=ZoneInfo("UTC")), 2443259.9),
            (datetime(1900, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC")), 2415020.5),
            (datetime(1858, 11, 17, tzinfo=ZoneInfo("UTC")), 2400000.5),  # MJD epoch
            (datetime(1600, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC")), 2305447.5),
            (datetime(1600, 12, 31, 0, 0, tzinfo=ZoneInfo("UTC")), 2305812.5),
            (
                datetime(837, 4, 10, 7, 12, 0, tzinfo=ZoneInfo("UTC")),
                2026871.8,
            ),  # Halley's Comet
            (datetime(333, 1, 27, 12, 0, tzinfo=ZoneInfo("UTC")), 1842713.0),
        ],
    )
    def test_Julian_day(self, a_datetime: datetime, expected: float):
        """Test Modified Julian Date calculation for various UTC datetimes.

        Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009, p. 62

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (float): The expected Modified Julian Date.
        """
        result = navicomp.time.Transforms.Julian_day(a_datetime)
        assert result["value"] == expected

    @pytest.mark.parametrize(
        ("a_datetime", "expected"),
        [
            (
                datetime(1957, 10, 4, 10, 29, tzinfo=ZoneInfo("Europe/Moscow")),
                2436115.8118055556,
            ),  # Sputnik 1 launch, TODO different from AA p.61 2436116.31.
        ],
    )
    def test_Julian_day_with_timezone(self, a_datetime: datetime, expected: float):
        """Test Modified Julian Date calculation for various non-UTC datetimes.

        Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009, p. 62

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (float): The expected Modified Julian Date.
        """
        result = navicomp.time.Transforms.Julian_day(a_datetime)
        assert result["value"] == expected


# ---------------
# ----- IAU -----
# ---------------


class TestIAU:
    """Test IAU algorithms."""

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 27.407),
                1e-4,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 21.448),
                1e-4,
            ),  # google
            (
                datetime(2026, 11, 23, 1, 4, 18, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 8.86),
                1e-4,
            ),  # google
            (
                datetime(2026, 11, 28, 10, 9, 45, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 8.853),
                1e-4,
            ),
        ],
    )
    def test_obliquity_mean(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test the mean obliquity of the ecliptic calculation.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected obliquity string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.IAU.obliquity_mean(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(0, 0, 9.443),
                1e-3,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(1987, 4, 10, 19, 21, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(0, 0, 9.443),
                1e-3,
            ),  # Meeus p. 95, Example 13.b
            (
                datetime(2026, 11, 28, 10, 9, 45, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(0, 0, 7.034),
                1e-3,
            ),
        ],
    )
    def test_obliquity_nutation(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test the mean obliquity of the ecliptic calculation.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected obliquity string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.IAU.obliquity_nutation(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)


# -----------------
# ----- Meeus -----
# -----------------


class TestMeeus:
    """Test the Meeus implementation of astronomical calculations."""

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(13, 10, 46.1351),
                1e-5,
            ),
        ],
    )
    def test_GAST(self, a_datetime: datetime, expected: str, absolute_tolerance: float):
        """Test Meeus GMST calculation for various UTC datetimes.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected GMST string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Meeus.GAST(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(13, 10, 46.3668),
                1e-7,
            ),  # Meeus p. 88, Example 12.a
            (
                datetime(1987, 4, 10, 19, 21, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(8, 34, 57.0896),
                1e-7,
            ),  # Meeus p. 89, Example 12.b
            (
                datetime(1994, 6, 16, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(11, 39, 5.0672),
                1e-7,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
            (
                datetime(2050, 8, 18, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(15, 49, 11.5745),
                1e-10,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
        ],
    )
    def test_GMST(self, a_datetime: datetime, expected: str, absolute_tolerance: float):
        """Test Meeus GMST calculation for various UTC datetimes.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected GMST string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Meeus.GMST(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_Julian_day", "expected"),
        [
            (2451545.0, datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC"))),
            (2451179.5, datetime(1999, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (2446822.5, datetime(1987, 1, 27, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (2446966.0, datetime(1987, 6, 19, 12, 0, tzinfo=ZoneInfo("UTC"))),
            (2447187.5, datetime(1988, 1, 27, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (2447332.0, datetime(1988, 6, 19, 12, 0, tzinfo=ZoneInfo("UTC"))),
            (
                2443259.9,
                datetime(1977, 4, 26, 9, 35, 59, tzinfo=ZoneInfo("UTC")),
            ),  # rounds different from AA p.61 2443259.9 == 1977, 4, 26, 9, 36, 0
            (2415020.5, datetime(1900, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (2400000.5, datetime(1858, 11, 17, tzinfo=ZoneInfo("UTC"))),  # MJD epoch
            (2305447.5, datetime(1600, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (2305812.5, datetime(1600, 12, 31, 0, 0, tzinfo=ZoneInfo("UTC"))),
            (
                2026871.8,
                datetime(837, 4, 10, 7, 12, 0, tzinfo=ZoneInfo("UTC")),
            ),  # Halley's Comet
            (1842713.0, datetime(333, 1, 27, 12, 0, tzinfo=ZoneInfo("UTC"))),
        ],
    )
    def test_Julian_date(self, a_Julian_day: float, expected: datetime):
        """Test Modified Julian Date calculation for various UTC datetimes.

        Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009, p. 62

        Args:
            a_Julian_day (float): The input Modified Julian Date.
            expected (datetime): The expected datetime in UTC.
        """
        result = navicomp.time.Meeus.Julian_date(a_Julian_day)
        assert result == expected

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 27.407),
                1e-6,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 21.448),
                1e-9,
            ),  # google
            (
                datetime(2026, 11, 23, 1, 4, 18, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 8.86),
                1e-6,
            ),  # google
        ],
    )
    def test_obliquity_mean(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test the mean obliquity of the ecliptic calculation.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected obliquity string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Meeus.obliquity_mean(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 19, 21, tzinfo=ZoneInfo("UTC")),
                {
                    "nutation_longitude": ValueWithUnits(
                        value=dms_to_degrees(0, 0, -3.788), units="degrees"
                    ),
                    "nutation_obliquity": ValueWithUnits(
                        value=dms_to_degrees(0, 0, 9.443), units="degrees"
                    ),
                },
                1e-4,
            ),  # Meeus ex. 13.b and 22.a
        ],
    )
    def test_nutations_simple(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test Meeus nutation simplified calculations.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected nutations.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Meeus.nutations_simple(a_datetime)

        assert "nutation_longitude" in result
        assert "nutation_obliquity" in result

        assert (
            result["nutation_longitude"]["units"]
            == expected["nutation_longitude"]["units"]
        )
        assert result["nutation_longitude"]["value"] == pytest.approx(
            expected["nutation_longitude"]["value"], abs=absolute_tolerance
        )

        assert (
            result["nutation_obliquity"]["units"]
            == expected["nutation_obliquity"]["units"]
        )
        assert result["nutation_obliquity"]["value"] == pytest.approx(
            expected["nutation_obliquity"]["value"], abs=absolute_tolerance
        )

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 36.850),
                1e-5,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 15.678),
                1e-5,
            ),
            (
                datetime(2026, 11, 23, 1, 4, 18, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 16.08),
                1e-4,
            ),
        ],
    )
    def test_obliquity_true(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test the mean obliquity of the ecliptic calculation.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected obliquity string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Meeus.obliquity_true(a_datetime)
        assert result["obliquity_true"]["value"] == pytest.approx(
            expected, abs=absolute_tolerance
        )


# ---------------
# ----- USN -----
# ---------------


class TestUSN:
    """Test the US Naval Observatory implementation of astronomical calculations."""

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (datetime(2026, 9, 26, 12, 0, tzinfo=ZoneInfo("UTC")), 2461310.0, 1e-10),
            (
                datetime(2024, 7, 10, 18, 12, 41, tzinfo=ZoneInfo("UTC")),
                2460502.258808,
                1e-6,
            ),
        ],
    )
    def test_Julian_day_USN(
        self, a_datetime: datetime, expected: float, absolute_tolerance: float
    ):
        """Test Modified Julian Date calculation for various datetimes.

        US Naval Observatory data with Meeus' algorithm

        https://aa.usno.navy.mil/data/JulianDate

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (float): The expected Modified Julian Date.
            absolute_tolerance (float): The absolute tolerance for the comparison.
        """
        result = navicomp.time.Transforms.Julian_day(a_datetime)
        assert abs(result["value"] - expected) < absolute_tolerance

    @pytest.mark.parametrize(
        ("a_Julian_day", "expected", "absolute_tolerance"),
        [
            (
                2461305.312604,
                datetime(2026, 9, 21, 19, 30, 9, tzinfo=ZoneInfo("UTC")),
                timedelta(seconds=2),
            ),
            (
                2460502.258808,
                datetime(2024, 7, 10, 18, 12, 41, tzinfo=ZoneInfo("UTC")),
                timedelta(microseconds=1),
            ),
            (
                2437855.798611,
                datetime(1962, 7, 10, 7, 10, 0, tzinfo=ZoneInfo("UTC")),
                timedelta(seconds=2),
            ),
        ],
    )
    def test_Julian_date_USN(
        self,
        a_Julian_day: float,
        expected: datetime,
        absolute_tolerance: timedelta,
    ):
        """Test Modified Julian Date calculation for various UTC datetimes.

        US Naval Observatory data with Meeus' algorithm

        https://aa.usno.navy.mil/data/JulianDate

        Args:
            a_Julian_day (float): The input Modified Julian Date.
            expected (datetime): The expected datetime in UTC.
            absolute_tolerance (timedelta): The absolute tolerance for the comparison.
        """
        result = navicomp.time.Meeus.Julian_date(a_Julian_day)
        assert abs(result - expected) < absolute_tolerance

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(13, 10, 46.3668),
                1e-5,
            ),  # Meeus p. 88, Example 12.a
            (
                datetime(1987, 4, 10, 19, 21, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(8, 34, 57.0896),
                1e-5,
            ),  # Meeus p. 89, Example 12.b
            (
                datetime(1994, 6, 16, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(11, 39, 5.0672),
                1e-5,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
            (
                datetime(2050, 8, 18, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(15, 49, 11.5745),
                1e-5,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
        ],
    )
    def test_GMST(self, a_datetime: datetime, expected: str, absolute_tolerance: float):
        """Test GMST USN calculation for various UTC datetimes.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected GMST string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.GMST(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(13, 10, 46.3668),
                1e-6,
            ),  # Meeus p. 88, Example 12.a
            (
                datetime(1987, 4, 10, 19, 21, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(8, 34, 57.0896),
                1e-6,
            ),  # Meeus p. 89, Example 12.b
            (
                datetime(1994, 6, 16, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(11, 39, 5.0672),
                1e-6,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
            (
                datetime(2050, 8, 18, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(15, 49, 11.5745),
                1e-5,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
        ],
    )
    def test_GMST_simplified(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test GMST USN calculation for various UTC datetimes.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected GMST string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.GMST_simplified(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 27.407),
                1e-3,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 21.448),
                1e-5,
            ),  # google
            (
                datetime(2026, 11, 23, 1, 4, 18, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 8.86),
                1e-3,
            ),  # google
        ],
    )
    def test_obliquity_mean(
        self, a_datetime: datetime, expected: str, absolute_tolerance: float
    ):
        """Test the mean obliquity of the ecliptic calculation.

        Approximate of what IAU uses.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected obliquity string representation.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.obliquity_mean(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1994, 6, 16, 18, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(11, 39, 5.8974),
                1e-3,
            ),  # https://www2.arnes.si/~gljsentvid10/sidereal.htm
        ],
    )
    def test_GAST(self, a_datetime: datetime, expected: str, absolute_tolerance: float):
        """Test Greenwich Apparent Sidereal Time (GAST).

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected GAST jn hours.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.GAST(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "a_longitude", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                ValueWithUnits(value=0.0, units="degrees"),  # Longitude at Greenwich.
                # AI OG: 13 + 10 / 60 + 46.3668 / 3600,
                dms_to_degrees(13, 10, 46.3668),
                1e-5,
            ),  # Meeus, 2009, p. 88.
        ],
    )
    def test_LMST(
        self,
        a_datetime: datetime,
        a_longitude: ValueWithUnits,
        expected: float,
        absolute_tolerance: float,
    ):
        """Test Local Mean Sidereal Time (LMST).

        Args:
            a_datetime (datetime): The input datetime in UTC.
            a_longitude (ValueWithUnits): The longitude in degrees
            (positive east, negative west).
            expected (float): The expected LMST in hours.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.LMST(a_datetime, a_longitude)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "a_longitude", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                ValueWithUnits(value=0.0, units="degrees"),  # Longitude at Greenwich.
                # AI OG: 13 + 10 / 60 + 46.3668 / 3600,
                dms_to_degrees(13, 10, 46.1351),
                1e-4,
            ),  # Meeus, 2009, p. 88.
        ],
    )
    def test_LAST(
        self,
        a_datetime: datetime,
        a_longitude: ValueWithUnits,
        expected: float,
        absolute_tolerance: float,
    ):
        """Test Local Apparent Sidereal Time (LAST).

        Args:
            a_datetime (datetime): The input datetime in UTC.
            a_longitude (ValueWithUnits): The longitude in degrees
            (positive east, negative west).
            expected (float): The expected LAST in hours.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.USN.LAST(a_datetime, a_longitude)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)


# ---------------------
# ----- Wikipedia -----
# ---------------------


class TestWikipedia:
    """Test the Wikipedia implementation of astronomical calculations."""

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(2017, 1, 1, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(100, 37, 12.4365),
                1e-5,
            ),  # https://en.wikipedia.org/wiki/Sidereal_time
        ],
    )
    def test_ERA(self, a_datetime: datetime, expected: str, absolute_tolerance: float):
        """Test Earth Rotation Angle (ERA).

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (str): The expected ERA in hours.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Wikipedia.ERA(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1987, 4, 10, 0, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 27.407),
                1e-6,
            ),  # Meeus p. 148, Example 22.a
            (
                datetime(2000, 1, 1, 12, 0, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 21.448),
                1e-9,
            ),  # google
            (
                datetime(2026, 11, 23, 1, 4, 18, tzinfo=ZoneInfo("UTC")),
                dms_to_degrees(23, 26, 8.86),
                1e-6,
            ),  # google
        ],
    )
    def test_obliquity_mean(
        self,
        a_datetime: datetime,
        expected: float,
        absolute_tolerance: float,
    ):
        """Test mean obliquity of the ecliptic.

        Args:
            a_datetime (datetime): The input datetime in UTC.
            expected (float): The expected obliquity in degrees.
            absolute_tolerance (float): The absolute tolerance for the approximation.
        """
        result = navicomp.time.Wikipedia.obliquity_mean(a_datetime)
        assert result["value"] == pytest.approx(expected, abs=absolute_tolerance)
        assert result["units"] == "degrees"
