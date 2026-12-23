"""Tests for navicomp.bodies module."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest

from navicomp import ValueWithUnits
import navicomp.bodies.sun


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

        result = navicomp.bodies.sun.Meeus.sun_position_la(a_datetime=a_datetime)

        for name, expected_value in expected.items():
            assert result[name]["value"] == pytest.approx(
                expected_value["value"], abs=absolute_tolerance
            )
            assert result[name]["units"] == expected_value["units"]
