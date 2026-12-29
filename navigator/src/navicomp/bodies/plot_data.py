"""Generate data for plotting."""

from datetime import datetime, time, timedelta
import logging
from collections.abc import Callable

from navicomp import ValueWithUnits
from navicomp.bodies import moon, sun
from navicomp.transforms.ec_eq_hz import Meeus


def _daily_position(
    position_function: Callable[[datetime], dict[str, ValueWithUnits]],
    φ: ValueWithUnits,
    L: ValueWithUnits,
    a_datetime: datetime,
):
    step = timedelta(minutes=60)  # TODO from args
    begin_time = datetime.combine(a_datetime.date(), time.min, tzinfo=a_datetime.tzinfo)
    end_time = datetime.combine(
        a_datetime.date() + timedelta(days=1), time.min, tzinfo=a_datetime.tzinfo
    )

    current_time = begin_time
    data = {
        "time": list(),
        "right_ascension": list(),
        "declination": list(),
        "altitude": list(),
        "azimuth": list(),
    }
    while current_time < end_time:

        logging.debug(f"current time {current_time.isoformat()}")
        body_position = position_function(current_time)
        horizontal_position = Meeus.Eq2Hz(
            body_position["right_ascension"],
            body_position["declination"],
            φ,
            L,
            current_time,
        )
        data["time"].append(current_time)
        data["right_ascension"].append(body_position["right_ascension"]["value"])
        data["declination"].append(body_position["declination"]["value"])
        data["altitude"].append(horizontal_position["altitude"]["value"])
        data["azimuth"].append(horizontal_position["azimuth"]["value"])

        current_time += step

    return data


def daily_sun_position(
    φ: ValueWithUnits,
    L: ValueWithUnits,
    a_datetime: datetime,
):
    """Daily Sun position data for plotting."""
    return _daily_position(sun.Meeus.sun_position_la, φ, L, a_datetime)


def daily_moon_position(
    φ: ValueWithUnits,
    L: ValueWithUnits,
    a_datetime: datetime,
):
    """Daily Moon position data for plotting."""
    return _daily_position(moon.Meeus.moon_position, φ, L, a_datetime)
