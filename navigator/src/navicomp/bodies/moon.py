"""Moon position algorithms."""

import datetime
import logging
import numpy as np
import os

from navicomp import ValueWithUnits, time
from navicomp.transforms.ec_eq_hz import Meeus as CoordinateTransforms

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S%z",
)


class Meeus:
    """Moon position algorithms.

    Meeus 2nd. ch. 47 Position of the Moon

    """

    # table 47.A Meeus pp. 339-340

    table_47a = (
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": 0, "Csin": 6288774, "Ccos": -20905355},
        {"D": 2, "Msun": 0, "Mmoon": -1, "F": 0, "Csin": 1274027, "Ccos": -3699111},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": 0, "Csin": 658314, "Ccos": -2955968},
        {"D": 0, "Msun": 0, "Mmoon": 2, "F": 0, "Csin": 213618, "Ccos": -569925},
        {"D": 0, "Msun": 1, "Mmoon": 0, "F": 0, "Csin": -185116, "Ccos": 48888},
        {"D": 0, "Msun": 0, "Mmoon": 0, "F": 2, "Csin": -114332, "Ccos": -3149},
        {"D": 2, "Msun": 0, "Mmoon": -2, "F": 0, "Csin": 58793, "Ccos": 246158},
        {"D": 2, "Msun": -1, "Mmoon": -1, "F": 0, "Csin": 57066, "Ccos": -152138},
        {"D": 2, "Msun": 0, "Mmoon": 1, "F": 0, "Csin": 53322, "Ccos": -170733},
        {"D": 2, "Msun": -1, "Mmoon": 0, "F": 0, "Csin": 45758, "Ccos": -204586},
        {"D": 0, "Msun": 1, "Mmoon": -1, "F": 0, "Csin": -40923, "Ccos": -129620},
        {"D": 1, "Msun": 0, "Mmoon": 0, "F": 0, "Csin": -34720, "Ccos": 108743},
        {"D": 0, "Msun": 1, "Mmoon": 1, "F": 0, "Csin": -30383, "Ccos": 104755},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": -2, "Csin": 15327, "Ccos": 10321},
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": 2, "Csin": -12528, "Ccos": 0},
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": -2, "Csin": 10980, "Ccos": 79661},
        {"D": 4, "Msun": 0, "Mmoon": -1, "F": 0, "Csin": 10675, "Ccos": -34782},
        {"D": 0, "Msun": 0, "Mmoon": 3, "F": 0, "Csin": 10034, "Ccos": -23210},
        {"D": 4, "Msun": 0, "Mmoon": -2, "F": 0, "Csin": 8548, "Ccos": -21636},
        {"D": 2, "Msun": 1, "Mmoon": -1, "F": 0, "Csin": -7888, "Ccos": 24208},
        {"D": 2, "Msun": 1, "Mmoon": 0, "F": 0, "Csin": -6766, "Ccos": 30824},
        {"D": 1, "Msun": 0, "Mmoon": -1, "F": 0, "Csin": -5163, "Ccos": -8379},
        {"D": 1, "Msun": 1, "Mmoon": 0, "F": 0, "Csin": 4987, "Ccos": -16675},
        {"D": 2, "Msun": -1, "Mmoon": 1, "F": 0, "Csin": 4036, "Ccos": -12831},
        {"D": 2, "Msun": 0, "Mmoon": 2, "F": 0, "Csin": 3994, "Ccos": -10445},
        {"D": 4, "Msun": 0, "Mmoon": 0, "F": 0, "Csin": 3861, "Ccos": -11650},
        {"D": 2, "Msun": 0, "Mmoon": -3, "F": 0, "Csin": 3665, "Ccos": 14403},
        {"D": 0, "Msun": 1, "Mmoon": -2, "F": 0, "Csin": -2689, "Ccos": -7003},
        {"D": 2, "Msun": 0, "Mmoon": -1, "F": 2, "Csin": -2602, "Ccos": 0},
        {"D": 2, "Msun": -1, "Mmoon": -2, "F": 0, "Csin": 2390, "Ccos": 10056},
        {"D": 1, "Msun": 0, "Mmoon": 1, "F": 0, "Csin": -2348, "Ccos": 6322},
        {"D": 2, "Msun": -2, "Mmoon": 0, "F": 0, "Csin": 2236, "Ccos": -9884},
        {"D": 0, "Msun": 1, "Mmoon": 2, "F": 0, "Csin": -2120, "Ccos": 5751},
        {"D": 0, "Msun": 2, "Mmoon": 0, "F": 0, "Csin": -2069, "Ccos": 0},
        {"D": 2, "Msun": -2, "Mmoon": -1, "F": 0, "Csin": 2048, "Ccos": -4950},
        {"D": 2, "Msun": 0, "Mmoon": 1, "F": -2, "Csin": -1773, "Ccos": 4130},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": 2, "Csin": -1595, "Ccos": 0},
        {"D": 4, "Msun": -1, "Mmoon": -1, "F": 0, "Csin": 1215, "Ccos": -3958},
        {"D": 0, "Msun": 0, "Mmoon": 2, "F": 2, "Csin": -1110, "Ccos": 0},
        {"D": 3, "Msun": 0, "Mmoon": -1, "F": 0, "Csin": -892, "Ccos": 3258},
        {"D": 2, "Msun": 1, "Mmoon": 1, "F": 0, "Csin": -810, "Ccos": 2616},
        {"D": 4, "Msun": -1, "Mmoon": -2, "F": 0, "Csin": 759, "Ccos": -1897},
        {"D": 0, "Msun": 2, "Mmoon": -1, "F": 0, "Csin": -713, "Ccos": -2117},
        {"D": 2, "Msun": 2, "Mmoon": -1, "F": 0, "Csin": -700, "Ccos": 2354},
        {"D": 2, "Msun": 1, "Mmoon": -2, "F": 0, "Csin": 691, "Ccos": 0},
        {"D": 2, "Msun": -1, "Mmoon": 0, "F": -2, "Csin": 596, "Ccos": 0},
        {"D": 4, "Msun": 0, "Mmoon": 1, "F": 0, "Csin": 549, "Ccos": -1423},
        {"D": 0, "Msun": 0, "Mmoon": 4, "F": 0, "Csin": 537, "Ccos": -1117},
        {"D": 4, "Msun": -1, "Mmoon": 0, "F": 0, "Csin": 520, "Ccos": -1571},
        {"D": 1, "Msun": 0, "Mmoon": -2, "F": 0, "Csin": -487, "Ccos": -1739},
        {"D": 2, "Msun": 1, "Mmoon": 0, "F": -2, "Csin": -399, "Ccos": 0},
        {"D": 0, "Msun": 0, "Mmoon": 2, "F": -2, "Csin": -381, "Ccos": -4421},
        {"D": 1, "Msun": 1, "Mmoon": 1, "F": 0, "Csin": 351, "Ccos": 0},
        {"D": 3, "Msun": 0, "Mmoon": -2, "F": 0, "Csin": -340, "Ccos": 0},
        {"D": 4, "Msun": 0, "Mmoon": -3, "F": 0, "Csin": 330, "Ccos": 0},
        {"D": 2, "Msun": -1, "Mmoon": 2, "F": 0, "Csin": 327, "Ccos": 0},
        {"D": 0, "Msun": 2, "Mmoon": 1, "F": 0, "Csin": -323, "Ccos": 1165},
        {"D": 1, "Msun": 1, "Mmoon": -1, "F": 0, "Csin": 299, "Ccos": 0},
        {"D": 2, "Msun": 0, "Mmoon": 3, "F": 0, "Csin": 294, "Ccos": 0},
        {"D": 2, "Msun": 0, "Mmoon": -1, "F": -2, "Csin": 0, "Ccos": 8752},
    )

    # table 47.B Meeus p. 341

    table_47b = (
        {"D": 0, "Msun": 0, "Mmoon": 0, "F": 1, "Csin": 5128122},
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": 1, "Csin": 280602},
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": -1, "Csin": 277693},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": -1, "Csin": 173237},
        {"D": 2, "Msun": 0, "Mmoon": -1, "F": 1, "Csin": 55413},
        {"D": 2, "Msun": 0, "Mmoon": -1, "F": -1, "Csin": 46271},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": 1, "Csin": 32573},
        {"D": 0, "Msun": 0, "Mmoon": 2, "F": 1, "Csin": 17198},
        {"D": 2, "Msun": 0, "Mmoon": 1, "F": -1, "Csin": 9266},
        {"D": 0, "Msun": 0, "Mmoon": 2, "F": -1, "Csin": 8822},
        {"D": 2, "Msun": -1, "Mmoon": 0, "F": -1, "Csin": 8216},
        {"D": 2, "Msun": 0, "Mmoon": -2, "F": -1, "Csin": 4324},
        {"D": 2, "Msun": 0, "Mmoon": 1, "F": 1, "Csin": 4200},
        {"D": 2, "Msun": 1, "Mmoon": 0, "F": -1, "Csin": -3359},
        {"D": 2, "Msun": -1, "Mmoon": -1, "F": 1, "Csin": 2463},
        {"D": 2, "Msun": -1, "Mmoon": 0, "F": 1, "Csin": 2211},
        {"D": 2, "Msun": -1, "Mmoon": -1, "F": -1, "Csin": 2065},
        {"D": 0, "Msun": 1, "Mmoon": -1, "F": -1, "Csin": -1870},
        {"D": 4, "Msun": 0, "Mmoon": -1, "F": -1, "Csin": 1828},
        {"D": 0, "Msun": 1, "Mmoon": 0, "F": 1, "Csin": -1794},
        {"D": 0, "Msun": 0, "Mmoon": 0, "F": 3, "Csin": -1749},
        {"D": 0, "Msun": 1, "Mmoon": -1, "F": 1, "Csin": -1565},
        {"D": 1, "Msun": 0, "Mmoon": 0, "F": 1, "Csin": -1491},
        {"D": 0, "Msun": 1, "Mmoon": 1, "F": 1, "Csin": -1475},
        {"D": 0, "Msun": 1, "Mmoon": 1, "F": -1, "Csin": -1410},
        {"D": 0, "Msun": 1, "Mmoon": 0, "F": -1, "Csin": -1344},
        {"D": 1, "Msun": 0, "Mmoon": 0, "F": -1, "Csin": -1335},
        {"D": 0, "Msun": 0, "Mmoon": 3, "F": 1, "Csin": 1107},
        {"D": 4, "Msun": 0, "Mmoon": 0, "F": -1, "Csin": 1021},
        {"D": 4, "Msun": 0, "Mmoon": -1, "F": 1, "Csin": 833},
        # second column
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": -3, "Csin": 777},
        {"D": 4, "Msun": 0, "Mmoon": -2, "F": 1, "Csin": 671},
        {"D": 2, "Msun": 0, "Mmoon": 0, "F": -3, "Csin": 607},
        {"D": 2, "Msun": 0, "Mmoon": 2, "F": -1, "Csin": 596},
        {"D": 2, "Msun": -1, "Mmoon": 1, "F": -1, "Csin": 491},
        {"D": 2, "Msun": 0, "Mmoon": -2, "F": 1, "Csin": -451},
        {"D": 0, "Msun": 0, "Mmoon": 3, "F": -1, "Csin": 439},
        {"D": 2, "Msun": 0, "Mmoon": 2, "F": 1, "Csin": 422},
        {"D": 2, "Msun": 0, "Mmoon": -3, "F": -1, "Csin": 421},
        {"D": 2, "Msun": 1, "Mmoon": -1, "F": 1, "Csin": -366},
        {"D": 2, "Msun": 1, "Mmoon": 0, "F": 1, "Csin": -351},
        {"D": 4, "Msun": 0, "Mmoon": 0, "F": 1, "Csin": 331},
        {"D": 2, "Msun": -1, "Mmoon": 1, "F": 1, "Csin": 315},
        {"D": 2, "Msun": -2, "Mmoon": 0, "F": -1, "Csin": 302},
        {"D": 0, "Msun": 0, "Mmoon": 1, "F": 3, "Csin": -283},
        {"D": 2, "Msun": 1, "Mmoon": 1, "F": -1, "Csin": -229},
        {"D": 1, "Msun": 1, "Mmoon": 0, "F": -1, "Csin": 223},
        {"D": 1, "Msun": 1, "Mmoon": 0, "F": 1, "Csin": 223},
        {"D": 0, "Msun": 1, "Mmoon": -2, "F": -1, "Csin": -220},
        {"D": 2, "Msun": 1, "Mmoon": -1, "F": -1, "Csin": -220},
        {"D": 1, "Msun": 0, "Mmoon": 1, "F": 1, "Csin": -185},
        {"D": 2, "Msun": -1, "Mmoon": -2, "F": -1, "Csin": 181},
        {"D": 0, "Msun": 1, "Mmoon": 2, "F": 1, "Csin": -177},
        {"D": 4, "Msun": 0, "Mmoon": -2, "F": -1, "Csin": 176},
        {"D": 4, "Msun": -1, "Mmoon": -1, "F": -1, "Csin": 166},
        {"D": 1, "Msun": 0, "Mmoon": 1, "F": -1, "Csin": -164},
        {"D": 4, "Msun": 0, "Mmoon": 1, "F": -1, "Csin": 132},
        {"D": 1, "Msun": 0, "Mmoon": -1, "F": -1, "Csin": -119},
        {"D": 4, "Msun": -1, "Mmoon": 0, "F": -1, "Csin": 115},
        {"D": 2, "Msun": -2, "Mmoon": 0, "F": 1, "Csin": 107},
    )

    @classmethod
    def moon_position(cls, a_datetime: datetime) -> dict[str, ValueWithUnits]:
        """Position of the Moon.

        Meeus, 2nd. ch. 47

        Args:
            a_datetime (datetime): datetime of observation.

        Returns a dictionary of:
            right_ascension (ValueWithUnits): Right ascension.
            declination (ValueWithUnits): Declination.
        """
        T = time.Meeus.Julian_centuries(a_datetime=a_datetime)
        logging.debug(f"T = {T} centuries")

        #  Moon's mean longitude eq. 47.1
        Lmoon = (
            218.3164477
            + 481267.88123421 * T
            - 0.0015786 * T**2
            + T**3 / 538841.0
            - T**4 / 65194000.0
        ) % 360
        logging.debug(f"Lmoon = {Lmoon} degrees")

        #  Mean elongation of the Moon eq. 47.2
        Dmoon = (
            297.8501921
            + 445267.1114034 * T
            - 0.0018819 * T**2
            + T**3 / 545868.0
            - T**4 / 113065000.0
        ) % 360
        logging.debug(f"Dmoon = {Dmoon} degrees")

        # Sun's mean anomaly eq. 47.3
        Msun = (
            357.5291092 + 35999.0502909 * T - 0.0001536 * T**2 + T**3 / 24490000.0
        ) % 360
        logging.debug(f"Msun = {Msun} degrees")

        # Moon's mean anomaly eq. 47.4
        Mmoon = (
            134.9633964
            + 477198.8675055 * T
            + 0.0087414 * T**2
            + T**3 / 69699.0
            - T**4 / 14712000.0
        ) % 360
        logging.debug(f"Mmoon = {Mmoon} degrees")

        # Moon's argument of latitude eq. 47.5
        F = (
            93.2720950
            + 483202.0175233 * T
            - 0.0036539 * T**2
            - T**3 / 3526000.0
            + T**4 / 863310000.0
        ) % 360
        logging.debug(f"F = {F} degrees")

        # eccentricity of Earth's orbit decreasing with time. eq. 47.6
        E = 1.0 - 0.002516 * T - 0.0000074 * T**2
        E2 = E**2
        logging.debug(f"E = {E}")

        # further arguments p. 338
        A1 = (119.75 + 131.849 * T) % 360  # Venus
        A2 = (53.09 + 479264.290 * T) % 360  # Jupyter
        A3 = (313.45 + 481266.484 * T) % 360
        logging.debug(f"A1 {A1}, A2 {A2}, A3 {A3} degrees")

        addΣl = (
            3958 * np.sin(np.radians(A1))
            + 1962 * np.sin(np.radians(Lmoon - F))
            + 318 * np.sin(np.radians(A2))
        )

        addΣb = (
            -2235 * np.sin(np.radians(Lmoon))
            + 382 * np.sin(np.radians(A3))
            + 175 * np.sin(np.radians(A1 - F))
            + 175 * np.sin(np.radians(A1 + F))
            + 127 * np.sin(np.radians(Lmoon - Mmoon))
            - 115 * np.sin(np.radians(Lmoon + Mmoon))
        )

        # Periodic terms
        Σl = 0
        Σr = 0
        for record in cls.table_47a:

            a_rad = np.radians(
                record["D"] * Dmoon
                + record["Msun"] * Msun
                + record["Mmoon"] * Mmoon
                + record["F"] * F
            )
            # logging.debug(f"a_rad {a_rad}")

            if record["Msun"] == 1 or record["Msun"] == -1:
                Σl += record["Csin"] * E * np.sin(a_rad)
                Σr += record["Ccos"] * E * np.cos(a_rad)

            elif record["Msun"] == 2 or record["Msun"] == -2:
                Σl += record["Csin"] * E2 * np.sin(a_rad)
                Σr += record["Ccos"] * E2 * np.cos(a_rad)

            else:
                Σl += record["Csin"] * np.sin(a_rad)
                Σr += record["Ccos"] * np.cos(a_rad)

        logging.debug(f"Σr {Σr}")
        logging.debug(f"Σl {Σl} + additive {Σl + addΣl}")

        Σb = 0
        for record in cls.table_47b:

            b_rad = np.radians(
                record["D"] * Dmoon
                + record["Msun"] * Msun
                + record["Mmoon"] * Mmoon
                + record["F"] * F
            )
            # logging.debug(f"b_rad {b_rad}")

            if record["Msun"] == 1 or record["Msun"] == -1:
                Σb += record["Csin"] * E * np.sin(b_rad)

            elif record["Msun"] == 2 or record["Msun"] == -2:
                Σb += record["Csin"] * E2 * np.sin(b_rad)

            else:
                Σb += record["Csin"] * np.sin(b_rad)

        logging.debug(f"Σb {Σb} + additive {Σb + addΣb}")

        λ = Lmoon + (Σl + addΣl) / 1e6

        β = (Σb + addΣb) / 1e6

        Δkm = 385000.56 + Σr / 1e3
        Δls = Δkm * 1e3 / 299792458.0
        # convert to light seconds

        logging.debug(f"λ {λ}, β {β}, Δkm {Δkm}, Δls {Δls} ")

        obl_elements = time.Meeus.obliquity_true(a_datetime=a_datetime)
        λapparent = λ + obl_elements["nutation_longitude"]["value"]
        logging.debug(f"λapparent {λapparent}")

        ec_coords = {
            "ecliptic_longitude": ValueWithUnits(value=λ, units="degrees"),
            "ecliptic_latitude": ValueWithUnits(value=β, units="degrees"),
            "distance": ValueWithUnits(value=Δls, units="light seconds"),
        }
        logging.debug(f"ec_coords {ec_coords}")

        eq_coords = CoordinateTransforms.Ec2Eq(
            ValueWithUnits(value=λapparent, units="degrees"),
            ValueWithUnits(value=β, units="degrees"),
            a_datetime,
        )
        logging.debug(f"eq_coords {eq_coords}")

        result = ec_coords | eq_coords
        logging.debug(f"result {result}")

        return result
