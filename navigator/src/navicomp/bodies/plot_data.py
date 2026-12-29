"""Generate data for plotting."""

from datetime import datetime, time, timedelta
import logging

from navicomp import ValueWithUnits
from navicomp.bodies import sun
from navicomp.transforms.ec_eq_hz import Meeus


def daily_sun_position(
    φ: ValueWithUnits,
    L: ValueWithUnits,
    a_datetime: datetime,
):
    """Daily sun position.

    Args:
        φ (ValueWithUnits): Observer's latitude positive north,
            negative south of the equator.
        L (ValueWithUnits): Observer's longitude positive west,
            negative east of Greenwich.
        a_datetime (datetime): datetime of observation.

    Returns:
        table of sun position data.
    """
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
        sun_position = sun.Meeus.sun_position_la(current_time)
        horizontal_position = Meeus.Eq2Hz(
            sun_position["right_ascension"],
            sun_position["declination"],
            φ,
            L,
            current_time,
        )
        data["time"].append(current_time)
        data["right_ascension"].append(sun_position["right_ascension"]["value"])
        data["declination"].append(sun_position["declination"]["value"])
        data["altitude"].append(horizontal_position["altitude"]["value"])
        data["azimuth"].append(horizontal_position["azimuth"]["value"])

        current_time += step

    return data
