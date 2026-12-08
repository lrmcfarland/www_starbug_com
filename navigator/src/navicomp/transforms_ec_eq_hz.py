"""Ecliptic, equatorial, and horizontal astronomical transformations."""

import datetime
import logging
import os

import numpy as np

from navicomp import ValueWithUnits, time
from navicomp.transforms import find_radians, find_hours, hours_to_hms, degrees_to_dms

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S%z",
)


class Error(Exception):
    """Base class for exceptions in this module."""

    pass


class Meeus:
    """Transformations for astronomical calculations.

    Meeus, 2009, Astronomical Algorithms, 2nd Edition
    """

    @staticmethod
    def Ec2Eq(
        λ: ValueWithUnits,
        β: ValueWithUnits,
        a_datetime: datetime,
    ) -> dict[str, ValueWithUnits]:
        """Convert ecliptic to equatorial coordinates.

        Meeus, p. 93,

        13.3 13.4 Conversion of Ecliptic into Equatorial Coordinates.

        Args:
            λ (ValueWithUnits): ecliptic_longitude.
            β (ValueWithUnits): ecliptic_latitude.
            a_datetime (datetime): datetime of observation.

        Returns a dictionary of:
            right_ascension (ValueWithUnits): Right ascension.
            declination (ValueWithUnits): Declination.
        """
        λ_rad = find_radians(λ, "ecliptic_longitude")
        β_rad = find_radians(β, "ecliptic_latitude")

        ε_true = time.Meeus.obliquity_true(a_datetime)
        ε_true_rad = find_radians(ε_true["obliquity true"], "Ec2Eq")

        α_rad = np.arctan2(
            np.sin(λ_rad) * np.cos(ε_true_rad) - np.tan(β_rad) * np.sin(ε_true_rad),
            np.cos(λ_rad),
        )
        δ_rad = np.arcsin(
            np.sin(β_rad) * np.cos(ε_true_rad)
            + np.cos(β_rad) * np.sin(ε_true_rad) * np.sin(λ_rad)
        )

        logging.debug(f"Meeus Ec2Eq RA {np.degrees(α_rad) / 15.0} hours.")
        logging.debug(f"Meeus Ec2Eq declination {np.degrees(δ_rad)} degrees.")

        return {
            "right_ascension": ValueWithUnits(
                value=np.degrees(α_rad) / 15.0, units="hours"
            ),
            "declination": ValueWithUnits(value=np.degrees(δ_rad), units="degrees"),
        }

    @staticmethod
    def Eq2Ec(
        α: ValueWithUnits,
        δ: ValueWithUnits,
        a_datetime: datetime,
    ) -> dict[str, ValueWithUnits]:
        """Convert equatorial to ecliptic coordinates.

        Meeus, 2nd, p. 93,
        13.1 13.2 Conversion of Equatorial into Ecliptic Coordinates.

        Args:
            α (ValueWithUnits): Right ascension.
            δ (ValueWithUnits): Declination.
            a_datetime (datetime): datetime of observation.

        Returns a dictionary of:
            ecliptic_longitude (ValueWithUnits): ecliptic longitude.
            ecliptic_latitude (ValueWithUnits): ecliptic latitude.
        """
        α_rad = find_radians(α, "Right ascension")
        δ_rad = find_radians(δ, "Declination")
        ε_true = time.Meeus.obliquity_true(a_datetime)
        ε_true_rad = find_radians(ε_true["obliquity true"], "Eq2Ec")

        λ_rad = np.arctan2(
            np.sin(α_rad) * np.cos(ε_true_rad) + np.tan(δ_rad) * np.sin(ε_true_rad),
            np.cos(α_rad),
        )
        β_rad = np.arcsin(
            np.sin(δ_rad) * np.cos(ε_true_rad)
            - np.cos(δ_rad) * np.sin(ε_true_rad) * np.sin(α_rad)
        )

        logging.debug(
            f"Meeus Eq2Ec longitude {np.degrees(λ_rad)} latitude {np.degrees(β_rad)}"
        )

        return {
            "ecliptic_longitude": ValueWithUnits(
                value=np.degrees(λ_rad), units="degrees"
            ),
            "ecliptic_latitude": ValueWithUnits(
                value=np.degrees(β_rad), units="degrees"
            ),
        }

    @staticmethod
    def Eq2Hz(
        α: ValueWithUnits,
        δ: ValueWithUnits,
        φ: ValueWithUnits,
        L: ValueWithUnits,
        a_datetime: datetime,
    ) -> dict[str, ValueWithUnits]:
        """Convert horizontal to equatorial coordinates.

        Meeus, 2009, 13.6 and 13.6

        Args:
            α (ValueWithUnits): Right ascension.
            δ (ValueWithUnits): Declination.
            φ (ValueWithUnits): Observer's latitude positive north,
                negative south of the equator.
            L (ValueWithUnits): Observer's longitude positive west,
                negative east of Greenwich.
            a_datetime (datetime): datetime of observation.

        TODO: azimuth north and IAU longitude positive east options

        Returns a dictionary of:
            azimuth (ValueWithUnits): Azimuth measured westward from south.
            altitude (ValueWithUnits): Altitude positive above the horizon.

        """
        α_hrs = find_hours(α, "right_ascension")
        δ_rad = find_radians(δ, "Declination")
        φ_rad = find_radians(φ, "Latitude")
        L_hrs = find_hours(L, "Longitude")
        θ_hrs = find_hours(time.Meeus.GAST(a_datetime=a_datetime), "Eq2Hz")

        H = θ_hrs - L_hrs - α_hrs
        H_rad = np.radians(15 * H)

        A_rad = np.arctan2(
            np.sin(H_rad), np.cos(H_rad) * np.sin(φ_rad) - np.tan(δ_rad) * np.cos(φ_rad)
        )

        h_rad = np.arcsin(
            np.sin(φ_rad) * np.sin(δ_rad)
            + np.cos(φ_rad) * np.cos(δ_rad) * np.cos(H_rad)
        )

        logging.debug(f"Meeus Eq2Hz azimuth {degrees_to_dms(np.degrees(A_rad))}")
        logging.debug(f"Meeus Eq2Hz altitude {degrees_to_dms(np.degrees(h_rad))}")

        return {
            "azimuth": ValueWithUnits(value=np.degrees(A_rad), units="degrees"),
            "altitude": ValueWithUnits(value=np.degrees(h_rad), units="degrees"),
        }

    @staticmethod
    def Hz2Eq(
        A: ValueWithUnits,
        h: ValueWithUnits,
        φ: ValueWithUnits,
        L: ValueWithUnits,
        a_datetime: datetime,
    ) -> dict[str, ValueWithUnits]:
        """Convert equatorial to horizontal coordinates

        Meeus, 2009, p. 94

        Args:
            A (ValueWithUnits): Azimuth measured westward from south.
            h (ValueWithUnits): Altitude positive above the horizon.
            φ (ValueWithUnits): Observer's latitude positive north,
                negative south of the equator.
            L (ValueWithUnits): Observer's longitude positive west,
                negative east of Greenwich.
            a_datetime (datetime): datetime of observation.

        TODO: azimuth north and IAU longitude positive east options

        Returns a dictionary of:
            right_ascension (ValueWithUnits): Right ascension.
            declination (ValueWithUnits): Declination.
        """

        A_rad = find_radians(A, "Azimuth")
        h_rad = find_radians(h, "Altitude")
        φ_rad = find_radians(φ, "Latitude")
        L_hrs = find_hours(L, "Longitude")
        θ_hrs = find_hours(time.Meeus.GAST(a_datetime=a_datetime), "Eq2Hz")

        H_rad = np.arctan2(
            np.sin(A_rad), np.cos(A_rad) * np.sin(φ_rad) + np.tan(h_rad) * np.cos(φ_rad)
        )

        δ_rad = np.arcsin(
            np.sin(φ_rad) * np.sin(h_rad)
            - np.cos(φ_rad) * np.cos(h_rad) * np.cos(A_rad)
        )

        α_hrs = (θ_hrs - L_hrs - np.degrees(H_rad) / 15.0) % 24.0

        logging.debug(f"Meeus Hz2Eq RA {hours_to_hms(α_hrs)}")
        logging.debug(f"Meeus Hz2Eq declination {degrees_to_dms(h_rad)}")

        return {
            "right_ascension": ValueWithUnits(value=α_hrs, units="hours"),
            "declination": ValueWithUnits(value=np.degrees(δ_rad), units="degrees"),
        }
