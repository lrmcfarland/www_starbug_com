"""Sun position algorithms."""

import datetime
import logging
import numpy as np
import os

from navicomp import ValueWithUnits, time
from navicomp.transforms.units import find_radians

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S%z",
)


class Meeus:
    """Sun position algorithms.

    Meeus 2nd. ch. 25 Solar Coordinates

    """

    @staticmethod
    def sun_position_la(a_datetime: datetime) -> dict[str, ValueWithUnits]:
        """Sun position low accuracy.

        Meeus, eq. 25.6 and 25.7 for true position.

        TODO apparent position

        Args:
            a_datetime (datetime): datetime of observation.

        Returns a dictionary of:
            right_ascension (ValueWithUnits): Right ascension.
            declination (ValueWithUnits): Declination.
        """
        T = time.Meeus.Julian_centuries(a_datetime=a_datetime)
        logging.debug(f"T = {T} centuries")

        Lo_deg = 280.46646 + 36000.76983 * T + 0.0003032 * T**2
        logging.debug(f"Lo = {Lo_deg} degrees")

        M_deg = 357.52911 + 35999.05029 * T - 0.0001537 * T**2
        logging.debug(f"M = {M_deg} degrees")
        M_rad = np.radians(M_deg)

        e = 0.016708634 - 0.000042037 * T - 0.0000001267 * T**2
        logging.debug(f"e {e}")

        C = (
            (1.914602 - 0.004817 * T - 0.000014 * T**2) * np.sin(M_rad)
            + (0.019993 - 0.000101 * T) * np.sin(2 * M_rad)
            + 0.000289 * np.sin(3 * M_rad)
        )
        logging.debug(f"C {C}")

        ν = M_deg + C
        logging.debug(f"ν {ν}")

        sun_true_longitude = (Lo_deg + C) % 360
        logging.debug(f"sun_true_longitude {sun_true_longitude}")
        sun_tl_rad = np.radians(sun_true_longitude)

        obliquity = time.Meeus.obliquity_true(a_datetime)
        logging.debug(f"obliquity {obliquity}")
        ε_true_rad = find_radians(
            obliquity["obliquity_true"], "sun position low accuracy"
        )

        α_true_rad = np.arctan2(
            np.cos(ε_true_rad) * np.sin(sun_tl_rad), np.cos(sun_tl_rad)
        )
        δ_true_rad = np.arcsin(np.sin(ε_true_rad) * np.sin(sun_tl_rad))

        R = 1.000001018 * (1 - e**2) / (1 + e * np.cos(np.deg2rad(ν)))
        logging.debug(f"R {R} astronomical units")

        return {
            "right_ascension": ValueWithUnits(
                value=np.rad2deg(α_true_rad) % 360 / 15, units="hours"
            ),
            "declination": ValueWithUnits(
                value=np.rad2deg(δ_true_rad), units="degrees"
            ),
            "distance": ValueWithUnits(value=R * 8.31675, units="light minutes"),
        }
