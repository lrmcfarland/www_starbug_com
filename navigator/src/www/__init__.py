import datetime

from flask import Flask, jsonify, request

from navicomp import ValueWithUnits, time
from navicomp.bodies import moon, sun, plot_data
from navicomp.transforms.ec_eq_hz import Meeus


def _validate_required_fields(data, fields):
    for field in fields:
        if not data or field not in data:
            return jsonify({"error": f"Missing '{field}' in request body"}), 400
    return None


def create_app(config_class=None):
    # Create the Flask instance
    app = Flask(__name__)

    # Apply configuration (e.g., from an object or file)
    if config_class:
        app.config.from_object(config_class)

    @app.route("/")
    def hello():
        return "Hello, starbug navigator!"

    @app.route("/api/")
    def api_hello():
        return "Hello, starbug API!"

    @app.route("/api/ec2eq", methods=["POST"])
    def api_ec2eq():
        """Convert ecliptic to equatorial coordinates.

        Args a JSON payload with
            ecliptic_longitude as ValueWithUnits
            ecliptic_latitude as ValueWithUnits
            datetime (datetime): datetime of observation.

        Returns a JSON response with
            right_ascension
            declination
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "ecliptic_longitude", "ecliptic_latitude")
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            result = Meeus.Ec2Eq(
                data.get("ecliptic_longitude", 0.0),
                data.get("ecliptic_latitude", 0.0),
                api_datetime,
            )
            return jsonify(result)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/eq2ec", methods=["POST"])
    def api_eq2ec():
        """Convert equatorial to ecliptic coordinates.

        Args a JSON payload with
            right_ascension as ValueWithUnits
            declination as ValueWithUnits
            datetime (datetime): datetime of observation.

        Returns a JSON response with
            ecliptic_longitude
            ecliptic_latitude
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "right_ascension", "declination")
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            result = Meeus.Eq2Ec(
                data.get("right_ascension", 0.0),
                data.get("declination", 0.0),
                api_datetime,
            )
            return jsonify(result)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/eq2hz", methods=["POST"])
    def api_eq2hz():
        """Convert equatorial to horizontal equatorial coordinates.

        Args a JSON payload with
            Right Ascension as ValueWithUnits.
            Declination as ValueWithUnits.
            Observer's latitude as ValueWithUnits.
            Observer's longitude as ValueWithUnits.
            a_datetime (datetime): datetime of observation.

        Returns a JSON response with.
            Azimuth measured westward from south
            Altitude positive above the horizon.
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data,
            (
                "datetime",
                "right_ascension",
                "declination",
                "observer latitude",
                "observer longitude",
            ),
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            result = Meeus.Eq2Hz(
                data.get("right_ascension", 0.0),
                data.get("declination", 0.0),
                data.get("observer latitude", 0.0),
                data.get("observer longitude", 0.0),
                api_datetime,
            )
            return jsonify(result)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/sun_position", methods=["POST"])
    def api_sun_position():
        """Calculate the Sun's equatorial and horizontal position."""
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer latitude", "observer longitude")
        )
        if error_response is not None:
            return error_response

        try:
            api_datetime = datetime.datetime.fromisoformat(data["datetime"])
            sun_position = sun.Meeus.sun_position_la(api_datetime)
            horizontal_position = Meeus.Eq2Hz(
                sun_position["right_ascension"],
                sun_position["declination"],
                data["observer latitude"],
                data["observer longitude"],
                api_datetime,
            )
            return jsonify({**sun_position, **horizontal_position})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/daily_sun_position", methods=["POST"])
    def api_daily_sun_position():
        """Calculate the Sun's equatorial and horizontal position for a day."""
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer latitude", "observer longitude")
        )
        if error_response is not None:
            return error_response

        try:
            api_datetime = datetime.datetime.fromisoformat(data["datetime"])
            daily_positions = plot_data.daily_sun_position(
                data["observer latitude"],
                data["observer longitude"],
                api_datetime,
            )
            daily_positions["time"] = [
                observation_time.isoformat()
                for observation_time in daily_positions["time"]
            ]

            return jsonify(daily_positions)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/daily_moon_position", methods=["POST"])
    def api_daily_moon_position():
        """Calculate the Moon's equatorial and horizontal position for a day."""
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer latitude", "observer longitude")
        )
        if error_response is not None:
            return error_response

        try:
            api_datetime = datetime.datetime.fromisoformat(data["datetime"])
            daily_positions = plot_data.daily_moon_position(
                data["observer latitude"],
                data["observer longitude"],
                api_datetime,
            )
            daily_positions["time"] = [
                observation_time.isoformat()
                for observation_time in daily_positions["time"]
            ]

            return jsonify(daily_positions)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/moon_position", methods=["POST"])
    def api_moon_position():
        """Calculate the Moon's equatorial and horizontal position."""
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer latitude", "observer longitude")
        )
        if error_response is not None:
            return error_response

        try:
            api_datetime = datetime.datetime.fromisoformat(data["datetime"])
            moon_position = moon.Meeus.moon_position(api_datetime)
            horizontal_position = Meeus.Eq2Hz(
                moon_position["right_ascension"],
                moon_position["declination"],
                data["observer latitude"],
                data["observer longitude"],
                api_datetime,
            )
            return jsonify({**moon_position, **horizontal_position})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/era", methods=["POST"])
    def api_era():
        """Calculate Earth Rotation Angle (ERA) in degrees from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the ERA or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("datetime",))
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            era = time.Wikipedia.ERA(api_datetime)
            return jsonify({"era": era})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/gast", methods=["POST"])
    def api_gast():
        """Calculate Greenwich Apparent Sidereal Time (GAST) in hours from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the GAST or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("datetime",))
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            gast = time.Meeus.GAST(api_datetime)
            return jsonify({"gast": gast})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/gmst", methods=["POST"])
    def api_gmst():
        """Calculate Greenwich Mean Sidereal Time (GMST) in hours from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the GMST or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("datetime",))
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            gmst = time.Meeus.GMST(api_datetime)
            return jsonify({"gmst": gmst})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/hz2eq", methods=["POST"])
    def api_hz2eq():
        """Convert horizontal to equatorial equatorial coordinates.

        Args a JSON payload with
            Azimuth measured westward from south
            Altitude positive above the horizon.
            Observer's latitude as ValueWithUnits.
            Observer's longitude as ValueWithUnits.
            a_datetime (datetime): datetime of observation.

        Returns a JSON response with.
            Right Ascension as ValueWithUnits.
            Declination as ValueWithUnits.
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data,
            (
                "datetime",
                "azimuth",
                "altitude",
                "observer latitude",
                "observer longitude",
            ),
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            result = Meeus.Hz2Eq(
                data.get("azimuth", 0.0),
                data.get("altitude", 0.0),
                data.get("observer latitude", 0.0),
                data.get("observer longitude", 0.0),
                api_datetime,
            )
            return jsonify(result)
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/julian_date", methods=["POST"])
    def api_julian_date():
        """Convert a Julian day to a datetime in ISO 8601 format.
        Expects a JSON payload with a 'julian_day' key.
        Returns a JSON response with the converted datetime or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("julian_day",))
        if error_response is not None:
            return error_response

        julian_day = data["julian_day"]
        try:
            julian_date = time.Meeus.Julian_date(julian_day)
            return jsonify({"julian_date": julian_date.isoformat()})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/julian_day", methods=["POST"])
    def api_julian_day():
        """Convert a datetime to a Julian day.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the converted Julian day or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("datetime",))
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_julian_date = datetime.datetime.fromisoformat(datetime_str)
            julian_day = time.Transforms.Julian_day(api_julian_date)
            return jsonify({"julian_day": julian_day})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/last", methods=["POST"])
    def api_last():
        """Calculate Local Apparent Sidereal Time (LAST) in hours from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the LAST or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer longitude")
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            last = time.USN.LAST(api_datetime, data.get("observer longitude", 0.0))
            return jsonify({"last": last})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/lmst", methods=["POST"])
    def api_lmst():
        """Calculate Local Mean Sidereal Time (LMST) in hours from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the LMST or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(
            data, ("datetime", "observer longitude")
        )
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)
            lmst = time.USN.LMST(api_datetime, data.get("observer longitude", 0.0))
            return jsonify({"lmst": lmst})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/obliquity", methods=["POST"])
    def api_obliquity():
        """Calculate the obliquity of the ecliptic in degrees from a datetime.
        Expects a JSON payload with a 'datetime' key.
        Returns a JSON response with the obliquity or an error message.
        """
        data = request.get_json()

        error_response = _validate_required_fields(data, ("datetime",))
        if error_response is not None:
            return error_response

        datetime_str = data["datetime"]
        try:
            api_datetime = datetime.datetime.fromisoformat(datetime_str)

            obliquity_mean = time.Meeus.obliquity_mean(api_datetime)
            nutation = time.Meeus.nutations_simple(api_datetime)
            obliquity_true = {
                "value": obliquity_mean["value"]
                + nutation["nutation_obliquity"]["value"],
                "units": "degrees",
            }

            return jsonify(
                {
                    "obliquity_mean": obliquity_mean,
                    "obliquity_true": obliquity_true,
                    "nutation": nutation,
                }
            )
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    @app.route("/api/timezones")
    def api_timezones():
        return time.timezones()

    @app.route("/api/timezone_from_coordinates", methods=["POST"])
    @app.route("/api/timezone", methods=["POST"])
    def api_timezone_from_coordinates():
        data = request.get_json()
        latitude = data.get("latitude")
        longitude = data.get("longitude")
        if latitude is None or longitude is None:
            return jsonify({"error": "Missing latitude or longitude"}), 400
        try:
            timezone = time.timezone_from_coordinates(
                latitude=ValueWithUnits(value=latitude, units="degrees"),
                longitude=ValueWithUnits(value=longitude, units="degrees"),
            )
            return jsonify({"timezone": timezone})
        except Exception as e:
            return jsonify({"error": str(e)}), 500

    return app


# Export for WSGI servers
app = create_app()
