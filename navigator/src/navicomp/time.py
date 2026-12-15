"""Time and date calculations for astronomical purposes."""

import json
import logging
import os
import re
from datetime import datetime
from math import floor
from zoneinfo import ZoneInfo, available_timezones
from timezonefinder import TimezoneFinder

import numpy as np

from navicomp import ValueWithUnits
from navicomp.transforms.units import (
    dms_to_degrees,
    degrees_to_dms,
    hours_to_hms,
    find_days,
    find_hours,
    find_degrees,
    find_radians,
)

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format="%(asctime)s - %(levelname)s - %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S%z",
)

timezone_pattern = re.compile(r"^[A-Za-z0-9_+-]+(?:/[A-Za-z0-9_+-]+)*$")
_tzf = TimezoneFinder()


def add_timezone(tree: list[dict], parts: list[str], code: str) -> None:
    """Add an IANA timezone to a nested cascade tree."""
    city = parts[0]
    if len(parts) == 1:
        tree.append({"city": city, "code": code})
        return

    node = next((item for item in tree if item["city"] == city), None)
    if node is None:
        node = {"city": city, "zone": city, "zones": []}
        tree.append(node)
    elif "zones" not in node:
        node["zone"] = city
        node["zones"] = []
    else:
        logging.warning(f"Unexpected node structure for {city}: {node}")
    add_timezone(node["zones"], parts[1:], code)


def timezones() -> str:
    """List of available timezones.

    Returns:
        str: JSON string of IANA timezones grouped by continent.
    """
    continents = {"Other": []}
    timezones = available_timezones() | {
        f"Etc/GMT{sign}{offset}"
        for sign, max_offset in (("+", 12), ("-", 14))
        for offset in range(1, max_offset + 1)
    }
    for tz in timezones:
        if timezone_pattern.match(tz):
            parts = tz.split("/")
            if len(parts) == 1:
                continents["Other"].append(parts[0])
                continue

            continent = parts[0]
            if continent not in continents:
                continents[continent] = []
            add_timezone(continents[continent], parts[1:], tz)
        else:
            logging.warning(f"tz: {tz} does not match pattern. Skipping.")
            continue
    zones = []
    for continent, tz_list in sorted(continents.items()):
        zones.append({"zone": continent, "zones": []})
        if continent == "Other":
            for city in sorted(tz_list):
                zones[-1]["zones"].append({"city": city, "code": city})
        else:

            def sort_zones(items: list[dict]) -> list[dict]:
                sorted_items = sorted(items, key=lambda item: item["city"])
                for item in sorted_items:
                    if "zones" in item:
                        item["zones"] = sort_zones(item["zones"])
                return sorted_items

            zones[-1]["zones"] = sort_zones(tz_list)
    return json.dumps(zones)


def timezone_from_coordinates(
    latitude: ValueWithUnits,
    longitude: ValueWithUnits,
    tzf: TimezoneFinder | None = None,
) -> str:
    """Get the timezone from latitude and longitude.

    Args:
        latitude (ValueWithUnits): Latitude in decimal degrees.
        longitude (ValueWithUnits): Longitude in decimal degrees.
        tzf (TimezoneFinder): The timezone finder instance.

    Returns:
        str: The timezone for the given coordinates.
    """
    lat = find_degrees(latitude, "timezone_from_coordinates")
    lon = find_degrees(longitude, "timezone_from_coordinates")

    finder = _tzf if tzf is None else tzf

    try:
        timezone = finder.timezone_at(lat=lat, lng=lon)
        if timezone:
            return timezone
    except ValueError as e:
        logging.error(f"Invalid coordinates: {e}")
    return "UTC"


class Transforms:
    """Time transformations for astronomical calculations.

    Uses datetime which does not support negative years.

    Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009.
    https://www.willbell.com/math/mc1.htm

    Astronomy on the Personal Computer, Montenbruck and Pfleger, 1999.
    https://link.springer.com/book/10.1007/978-3-642-03436-7

    US Naval Observatory Astronomical Algorithms.
    https://aa.usno.navy.mil/
    """

    JD2k = 2451545.0  # 2000-01-01 12:00:00 UTC
    JULIAN_EPOCH_END = datetime(1582, 10, 4, tzinfo=ZoneInfo("UTC"))
    GREGORIAN_EPOCH = datetime(1582, 10, 15, tzinfo=ZoneInfo("UTC"))
    MJD_EPOCH = datetime(1858, 11, 17, tzinfo=ZoneInfo("UTC"))

    @classmethod
    def Julian_day(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Julian day number from a datetime adjusted to UTC.

        Meeus, 2009, p. 62 eq. 7.1

        modified with fractional day for Julian Day Ephemeris.

        4716 has been added for negative years but they are not supported
        by datetime.

        Args:
            a_datetime (datetime): The input datetime.

        Returns:
            ValueWithUnits: A dictionary containing the Julian day.
        """
        utc_time = a_datetime.astimezone(ZoneInfo("UTC"))
        logging.debug(f"UTC time {utc_time.isoformat()}")

        if utc_time.month > 2:
            year = utc_time.year
            month = utc_time.month
        else:
            year = utc_time.year - 1
            month = utc_time.month + 12

        if (
            utc_time.year < cls.GREGORIAN_EPOCH.year
            or (utc_time.year == cls.GREGORIAN_EPOCH.year and utc_time.month < 10)
            or (
                utc_time.year == cls.GREGORIAN_EPOCH.year
                and utc_time.month == cls.GREGORIAN_EPOCH.month
                and utc_time.day < cls.GREGORIAN_EPOCH.day
            )
        ):
            b = 0
        else:
            a = year // 100
            b = 2 - a + a // 4

        julian_day = (
            int(365.25 * (year + 4716))
            + int(30.6001 * (month + 1))
            + utc_time.day
            + b
            - 1524.5
        )

        # Add the time of day as a fraction of a day for JDE
        julian_day += (
            (utc_time.hour / 24.0)
            + (utc_time.minute / 1440.0)
            + (utc_time.second / 86400.0)
        )

        logging.debug(f"Julian Day {julian_day}")
        return ValueWithUnits(value=julian_day, units="days")


class IAU(Transforms):
    """IAU implementations."""

    @classmethod
    def obliquity_mean(cls, a_datetime: datetime) -> ValueWithUnits:
        """Obliquity mean using IAU 2006 algorithm.

        From google search.

        Args:
            a_datetime (datetime): datetime of observation.

        Returns:
            obliquity mean (ValueWithUnits): obliquity in degrees
        """
        jd = find_days(cls.Julian_day(a_datetime), "IAU obliquity mean")
        t = (jd - cls.JD2k) / 36525.0
        ε = (
            84381.406
            - 46.836769 * t
            - 0.0001831 * t**2
            + 0.0020034 * t**3
            - 5.76e-7 * t**4
            - 4.34e-8 * t**5
        ) / 3600.0

        logging.debug(f"IAU obliquity mean {degrees_to_dms(ε)} dms")
        return ValueWithUnits(value=ε, unit="degrees")

    @classmethod
    def obliquity_nutation(cls, a_datetime: datetime) -> ValueWithUnits:
        """Obliquity nutation using IAU 2006 algorithm.

        From google search.
        """
        jd = find_days(cls.Julian_day(a_datetime), "IAU obliquity nutation")
        t = (jd - cls.JD2k) / 36525.0
        Ω = 125.04452 - 1934.136261 * t  # longitude of moon's ascending node
        L = 280.4665 + 36000.7698 * t  # mean longitude of sun

        Δε = dms_to_degrees(0, 0, 9.2) * np.cos(Ω) + dms_to_degrees(
            0, 0, 0.57
        ) * np.cos(2 * L)

        logging.debug(f"IAU obliquity nutation {degrees_to_dms(Δε)} dms")
        return ValueWithUnits(value=Δε, units="degrees")


class Meeus(Transforms):
    """Astronomical Algorithms by Meeus.

    Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009.

    https://www.willbell.com/math/mc1.htm
    """

    @classmethod
    def GAST(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Greenwich Apparent Sidereal Time (GMST) in hours from a datetime.

        Meeus, 2nd, p. 88, ex. 12.a

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the GMST value in hours.
        """
        gmst = find_hours(cls.GMST(a_datetime=a_datetime), "Meeus GAST")
        ε_true = cls.obliquity_true(a_datetime=a_datetime)
        ε_true_rad = find_radians(ε_true["obliquity_true"], "Meeus GAST")
        Δψ = find_hours(
            cls.nutations_simple(a_datetime=a_datetime)["nutation_longitude"],
            "Meeus GAST",
        )

        nut_RA = gmst + Δψ * np.cos(ε_true_rad)

        logging.debug(f"Meeus GAST {hours_to_hms(nut_RA)} hms")
        return ValueWithUnits(value=nut_RA, units="hours")

    @classmethod
    def GMST(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Greenwich Mean Sidereal Time (GMST) in hours from a datetime.

        Meeus, 2nd, p. 87-88, eq. 12.4

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the GMST value in hours.
        """
        jd = find_days(cls.Julian_day(a_datetime), "Meeus GMST")
        t = (jd - cls.JD2k) / 36525.0  # eq. 12.1
        gmst = (
            280.46061837
            + 360.98564736629 * (jd - cls.JD2k)
            + 0.000387933 * t**2
            - t**3 / 38710000
        )  # eq. 12.4
        gmst %= 360.0
        gmst /= 15.0

        logging.debug(f"Meeus GMST {gmst} hours")
        return ValueWithUnits(value=gmst, units="hours")

    @staticmethod
    def Julian_date(a_Julian_day: float) -> datetime:
        """Calculates datetime from Julian day number.

        Astronomical Algorithms, 2nd Edition, Jean Meeus, 2009, p. 63

        Args:
            a_Julian_day (float): The input Julian day number.

        Returns:
            datetime: The corresponding datetime in UTC.
        """
        jd = a_Julian_day + 0.5
        z = int(jd)
        f = jd - z

        if z < 2299161:
            a = z
        else:
            alpha = int((z - 1867216.25) / 36524.25)
            a = z + 1 + alpha - int(alpha / 4)

        b = a + 1524
        c = int((b - 122.1) / 365.25)
        d = int(365.25 * c)
        e = int((b - d) / 30.6001)

        day = b - d - int(30.6001 * e) + f
        month = e - 1 if e < 14 else e - 13
        year = c - 4716 if month > 2 else c - 4715

        # Extract the time of day from the fractional part of the day
        day_fraction = day - int(day)
        hour = int(day_fraction * 24)
        minute = int((day_fraction * 24 - hour) * 60)
        second = int((((day_fraction * 24 - hour) * 60) - minute) * 60)

        return datetime(
            year, month, int(day), hour, minute, second, tzinfo=ZoneInfo("UTC")
        )

    @classmethod
    def nutations_simple(cls, a_datetime: datetime) -> dict[str, ValueWithUnits]:
        """Nutations of longitude and obliquity simplified.

        Meeus, 2nd, p. 144

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the nutations
            of longitude and obliquity.
        """
        JDE = find_days(cls.Julian_day(a_datetime), "Meeus nutations simple")
        T = (JDE - cls.JD2k) / 36525
        Ω = 125.04452 - 1934.136261 * T + 0.0020708 * T**2 + T**3 / 450000
        Ωrad = np.radians(Ω)

        Lsun_rad = np.radians(280.4665 + 36000.7698 * T)
        Lmoon_rad = np.radians(218.3165 + 481267.8813 * T)

        Δψ = (
            dms_to_degrees(0, 0, -17.2) * np.sin(Ωrad)
            - dms_to_degrees(0, 0, 1.32) * np.sin(2 * Lsun_rad)
            - dms_to_degrees(0, 0, 0.23) * np.sin(2 * Lmoon_rad)
            + dms_to_degrees(0, 0, 0.21) * np.sin(2 * Ωrad)
        )
        Δε = (
            dms_to_degrees(0, 0, 9.2) * np.cos(Ωrad)
            + dms_to_degrees(0, 0, 0.57) * np.cos(2 * Lsun_rad)
            + dms_to_degrees(0, 0, 0.1) * np.cos(2 * Lmoon_rad)
            - dms_to_degrees(0, 0, 0.09) * np.cos(2 * Ωrad)
        )

        logging.debug(f"Meeus nutation longitude {degrees_to_dms(Δψ)} dms")
        logging.debug(f"Meeus nutation obliquity {degrees_to_dms(Δε)} dms")
        return {
            "nutation_longitude": ValueWithUnits(value=Δψ, units="degrees"),
            "nutation_obliquity": ValueWithUnits(value=Δε, units="degrees"),
        }

    @classmethod
    def obliquity_mean(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates the mean obliquity of the ecliptic given the datetime

        from Meeus, 2nd. 22.2 matches IAU

        TODO 22.3

        a_datetime (coords.datetime): The time of the observation.

        Returns:
            ValueWithUnits: obliquity in degrees
        """
        obe = [
            dms_to_degrees(23, 26, 21.448),
            dms_to_degrees(0, 0, -46.815),
            dms_to_degrees(0, 0, -0.00059),
            dms_to_degrees(0, 0, 0.001813),
        ]

        JDE = find_days(cls.Julian_day(a_datetime), "Meeus obliquity mean")
        T = (JDE - cls.JD2k) / 36525.0
        ε = 0
        for i in range(len(obe)):
            ε += obe[i] * T**i

        logging.debug(f"Meeus obliquity mean {degrees_to_dms(ε)} dms")
        return ValueWithUnits(value=ε, units="degrees")

    @classmethod
    def obliquity_true(cls, a_datetime: datetime) -> dict[str, ValueWithUnits]:
        """Calculates the mean obliquity of the ecliptic given the datetime

        from Meeus TBD

        calling a fixed class explicitly, so if the method is inherited
        or invoked through a subclass, the result follows that class’s
        method resolution.

        Args:
            a_datetime (coords.datetime): The time of the observation.

        Returns:
            ValueWithUnits: obliquity in degrees
        """
        ε = find_degrees(
            cls.obliquity_mean(a_datetime=a_datetime), "Meeus obliquity true"
        )
        nuts = cls.nutations_simple(a_datetime=a_datetime)
        Δε = find_degrees(
            nuts["nutation_obliquity"],
            "Meeus obliquity true",
        )
        ε_true = ε + Δε

        Δψ = find_degrees(nuts["nutation_longitude"], "Meeus obliquity true")

        logging.debug(f"Meeus true obliquity {degrees_to_dms(ε_true)} dms")
        return {
            "nutation_longitude": ValueWithUnits(value=Δψ, units="degrees"),
            "nutation_obliquity": ValueWithUnits(value=Δε, units="degrees"),
            "obliquity_mean": ValueWithUnits(value=ε, units="degrees"),
            "obliquity_true": ValueWithUnits(value=ε_true, units="degrees"),
        }


class USN(Transforms):
    """US Naval Observatory Astronomical Algorithms.

    https://aa.usno.navy.mil/faq/GAST
    """

    @classmethod
    def GAST(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Greenwich Apparent Sidereal Time (GAST) in hours from a datetime.

        US Naval Observatory Astronomical Algorithms.

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the GAST value in hours.
        """
        JDtt = find_days(cls.Julian_day(a_datetime), "USN GAST")
        gmst = find_hours(cls.GMST(a_datetime), "USN GAST")
        ε = find_degrees(cls.obliquity_mean(a_datetime), "USN GAST")
        Dtt = JDtt - cls.JD2k
        ε_rad = np.radians(ε)
        Ω_rad = np.radians(125.04 - 0.052954 * Dtt)
        L_rad = np.radians(280.47 + 0.98565 * Dtt)
        # equation of the equinoxes
        Δψ = -0.000319 * np.sin(Ω_rad) - 0.000024 * np.sin(2 * L_rad)
        gast = gmst + (Δψ * np.cos(ε_rad)) / 15.0
        gast %= 24.0

        logging.debug(f"USN GAST {hours_to_hms(gast)} hms")
        return ValueWithUnits(value=gast, units="hours")

    @classmethod
    def GMST(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Greenwich Mean Sidereal Time (GMST) in hours from a datetime.

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the GMST value in hours.
        """
        JDtt = find_days(cls.Julian_day(a_datetime), "USN GMST")

        # Julian date of the previous midnight
        jdo = find_days(cls.JDo(a_datetime))

        Dut = jdo - cls.JD2k
        h = (JDtt - jdo) * 24.0
        t = (JDtt - cls.JD2k) / 36525.0

        gmst = (
            6.697375
            + 0.065707485828 * Dut
            + 1.0027379 * h
            + 0.0854103 * t
            + 0.0000258 * t**2
        )
        gmst = gmst % 24.0

        logging.debug(f"USN GMST {hours_to_hms(gmst)} hms")
        return ValueWithUnits(value=gmst, units="hours")

    @classmethod
    def GMST_simplified(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Greenwich Mean Sidereal Time (GMST) in hours from a datetime.

        US Naval Observatory simplified algorithm.

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the GMST value in hours.
        """
        JDtt = find_days(cls.Julian_day(a_datetime), "USN GMST simplified")
        gmst = 18.697375 + 24.065709824279 * (JDtt - cls.JD2k)
        gmst = gmst % 24.0

        logging.debug(f"USN GMST simplified {hours_to_hms(gmst)} hms")
        return ValueWithUnits(value=gmst, units="hours")

    @classmethod
    def JDo(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates the Julian date of the previous midnight.

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            float: The Julian date of the previous midnight.
        """
        JDtt = find_days(cls.Julian_day(a_datetime), "USN JDo")
        jd_floor = floor(JDtt)
        if JDtt - jd_floor >= 0.5:
            jdo = jd_floor + 0.5
        else:
            jdo = jd_floor - 0.5

        logging.debug(f"USN JDo {jdo} days")
        return ValueWithUnits(value=jdo, units="days")

    @classmethod
    def LAST(cls, a_datetime: datetime, a_longitude: ValueWithUnits) -> ValueWithUnits:
        """Calculates Local Apparent Sidereal Time (LAST) in hours from a datetime.

        Meeus, 2009, p. 88

        Args:
            a_datetime (datetime): The input datetime in UTC.
            a_longitude (ValueWithUnits): Observer's longitude
            (positive east, negative west).

        Returns:
            ValueWithUnits: A dictionary containing the LAST value in hours.
        """
        longitude = find_degrees(a_longitude, "USN LAST")
        gast = find_hours(cls.GAST(a_datetime), "USN LAST")
        last = (gast + longitude / 15.0) % 24.0

        logging.debug(f"USN LAST {hours_to_hms(last)} hms")
        return ValueWithUnits(value=last, units="hours")

    @classmethod
    def LMST(cls, a_datetime: datetime, a_longitude: ValueWithUnits) -> ValueWithUnits:
        """Calculates Local Mean Sidereal Time (LMST) in hours from a datetime.

        Meeus, 2009, p. 88

        Args:
            a_datetime (datetime): The input datetime in UTC.
            a_longitude (ValueWithUnits): Observer's longitude
            (positive east, negative west).

        Returns:
            ValueWithUnits: A dictionary containing the LMST value in hours.
        """
        longitude = find_degrees(a_longitude, "USN LMST")
        gmst = find_hours(cls.GMST(a_datetime), "USN LMST")
        lmst = (gmst + longitude / 15.0) % 24.0

        logging.debug(f"USN LMST {hours_to_hms(lmst)} hms")
        return ValueWithUnits(value=lmst, units="hours")

    @classmethod
    def obliquity_mean(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates the mean obliquity of the ecliptic in degrees.

        US Naval Observatory Astronomical Algorithms.

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: the mean obliquity of the ecliptic in degrees.
        """
        JDtt = find_days(cls.Julian_day(a_datetime), "USN obliquity mean")
        Dtt = JDtt - cls.JD2k
        obliquity = 23.4393 - 0.0000004 * Dtt

        logging.debug(f"USN obliquity mean {degrees_to_dms(obliquity)} dms")
        return ValueWithUnits(value=obliquity, units="degrees")


class Wikipedia(Transforms):
    """Astronomical Algorithms from Wikipedia."""

    @classmethod
    def ERA(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates Earth Rotation Angle (ERA) in hours from a datetime.

        https://en.wikipedia.org/wiki/Sidereal_time

        Args:
            a_datetime (datetime): The input datetime in UTC.

        Returns:
            ValueWithUnits: A dictionary containing the ERA value in degrees.
        """
        JDE = find_days(cls.Julian_day(a_datetime), "Wiki ERA")
        ut1 = JDE - cls.JD2k
        era_radians = 2 * np.pi * (0.7790572732640 + 1.00273781191135448 * ut1)
        era_degrees = np.degrees(era_radians) % 360

        logging.debug(f"Wikipedia obliquity mean {degrees_to_dms(era_degrees)} dms")
        return ValueWithUnits(value=era_degrees, units="degrees")

    @classmethod
    def obliquity_mean(cls, a_datetime: datetime) -> ValueWithUnits:
        """Calculates the mean obliquity of the ecliptic given the datetime

        from http://en.wikipedia.org/wiki/Axial_tilt

        a_datetime (coords.datetime): The time of the observation.

        Returns:
            ValueWithUnits: obliquity in degrees
        """
        obe = [
            dms_to_degrees(23, 26, 21.448),
            dms_to_degrees(0, 0, -46.815),
            dms_to_degrees(0, 0, -0.00059),
            dms_to_degrees(0, 0, 0.001813),
        ]

        JDE = find_days(cls.Julian_day(a_datetime), "Wiki obliquity mean")
        T = (JDE - cls.JD2k) / 36525.0
        ε = 0
        for i in range(len(obe)):
            ε += obe[i] * T**i

        logging.debug(f"Wikipedia obliquity mean {degrees_to_dms(ε)} dms")
        return ValueWithUnits(value=ε, units="degrees")
