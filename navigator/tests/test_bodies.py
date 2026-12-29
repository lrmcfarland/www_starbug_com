"""Tests for navicomp.bodies module."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from navicomp import ValueWithUnits
from navicomp.bodies import moon, sun, plot_data
from navicomp.transforms.units import dms_to_degrees, hms_to_hours


class TestSunPosition:

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1992, 10, 13, 0, 0, tzinfo=ZoneInfo("UTC")),
                {
                    "right_ascension": ValueWithUnits(value=13.225389, units="hours"),
                    "declination": ValueWithUnits(value=-7.78507, units="degrees"),
                    "distance": ValueWithUnits(
                        value=8.297285211, units="light minutes"
                    ),
                },
                1e-3,  # TODO this is true not apparent position in ex. 25.a
            )  # Meeus ex. 25.a
        ],
    )
    def test_sun_position_la(
        self,
        a_datetime: datetime,
        expected: dict[str, ValueWithUnits],
        absolute_tolerance: float,
    ):
        """Test sun position low accuracy."""
        result = sun.Meeus.sun_position_la(a_datetime=a_datetime)
        for name, expected_value in expected.items():
            assert result[name]["value"] == pytest.approx(
                expected_value["value"], abs=absolute_tolerance
            )
            assert result[name]["units"] == expected_value["units"]


class TestMoonPosition:

    @pytest.mark.parametrize(
        ("a_datetime", "expected", "absolute_tolerance"),
        [
            (
                datetime(1992, 4, 12, 0, 0, tzinfo=ZoneInfo("UTC")),
                {
                    "right_ascension": ValueWithUnits(
                        value=hms_to_hours(8, 58, 45.2),
                        units="hours",
                    ),
                    "declination": ValueWithUnits(
                        value=dms_to_degrees(13, 46, 6),
                        units="degrees",
                    ),
                    "ecliptic_longitude": ValueWithUnits(
                        value=133.162655, units="degrees"
                    ),
                    "ecliptic_latitude": ValueWithUnits(
                        value=dms_to_degrees(-3, 13, 45), units="degrees"
                    ),
                    "distance": ValueWithUnits(value=1.228882, units="light seconds"),
                },
                1e-4,
            )  # Meeus ex. 47.a
        ],
    )
    def test_moon_position(
        self,
        a_datetime: datetime,
        expected: dict[str, ValueWithUnits],
        absolute_tolerance: float,
    ):
        """Test moon position.

        Meeus nutation longitude (0, 0, np.float64(16.4828982705961)) is off
        expect 16.595 < TODO check algorithm

        Meeus nutation obliquity (0, 0, np.float64(1.2232391950182147)) dms
        Meeus true obliquity (23, 26, np.float64(26.286339770082012)) dms
        expect 23, 26, 26.29
        """
        result = moon.Meeus.moon_position(a_datetime=a_datetime)
        for name, expected_value in expected.items():
            assert result[name]["value"] == pytest.approx(
                expected_value["value"], abs=absolute_tolerance
            )
            assert result[name]["units"] == expected_value["units"]


class TestSunPlotData:

    @pytest.mark.parametrize(
        ("φ", "L", "a_datetime", "expected", "absolute_tolerance"),
        [
            (
                ValueWithUnits(value=0, units="degrees"),
                ValueWithUnits(value=0, units="degrees"),
                datetime(2026, 12, 28, 0, 0, tzinfo=ZoneInfo("UTC")),
                {
                    "right_ascension": ValueWithUnits(value=13.225389, units="hours"),
                    "declination": ValueWithUnits(value=-7.78507, units="degrees"),
                    "distance": ValueWithUnits(
                        value=8.297285211, units="light minutes"
                    ),
                },
                1e-3,
            )  # Meeus ex. 25.a
        ],
    )
    def test_daily_sun_position_plotdata(
        self,
        φ: ValueWithUnits,
        L: ValueWithUnits,
        a_datetime: datetime,
        expected: dict[str, ValueWithUnits],
        absolute_tolerance: float,
    ):
        """Test sun plot data"""
        result = plot_data.daily_sun_position(
            φ=φ,
            L=L,
            a_datetime=a_datetime,
        )
        print(result, expected, absolute_tolerance)
        # TODO assert something.
