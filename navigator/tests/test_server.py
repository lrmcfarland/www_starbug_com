import json

import pytest

from navicomp import ValueWithUnits
from www import create_app


@pytest.fixture
def app():
    app = create_app({"TESTING": True})
    return app


def test_hello(app):
    response = app.test_client().get("/")
    assert response.status_code == 200
    assert response.data == b"Hello, starbug navigator!"


def test_api(app):
    response = app.test_client().get("/api/")
    assert response.status_code == 200
    assert response.data == b"Hello, starbug API!"


class TestTimezoneAPI:

    def test_timezones(self, app):
        response = app.test_client().get("/api/timezones")
        assert response.status_code == 200
        data = json.loads(response.data)
        assert isinstance(data, list)
        assert all("zone" in item and "zones" in item for item in data)

    def test_timezone_from_coordinates(self, app):
        response = app.test_client().post(
            "/api/timezone_from_coordinates",
            json={"latitude": 37.7749, "longitude": -122.4194},
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "timezone" in data
        assert data["timezone"] == "America/Los_Angeles"


class TestJulianDateAPI:

    def test_valid_julian_date(self, app):
        response = app.test_client().post(
            "/api/julian_date", json={"julian_day": 2451545.0}
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "julian_date" in data
        assert data["julian_date"] == "2000-01-01T12:00:00+00:00"

    def test_missing_julian_day(self, app):
        response = app.test_client().post("/api/julian_date", json={})
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_invalid_julian_day_type(self, app):
        response = app.test_client().post(
            "/api/julian_date", json={"julian_day": "not_a_number"}
        )
        assert response.status_code == 500
        data = json.loads(response.data)
        assert "error" in data


class TestJulianDayAPI:

    def test_valid_julian_day(self, app):
        response = app.test_client().post(
            "/api/julian_day", json={"datetime": "2000-01-01T12:00:00+00:00"}
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "julian_day" in data
        assert data["julian_day"] == {"value": 2451545.0, "units": "days"}

    def test_missing_datetime(self, app):
        response = app.test_client().post("/api/julian_day", json={})
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_invalid_datetime_format(self, app):
        response = app.test_client().post(
            "/api/julian_day", json={"datetime": "invalid_format"}
        )
        assert response.status_code == 500
        data = json.loads(response.data)
        assert "error" in data


class TestGASTAPI:

    def test_valid_gast(self, app):
        response = app.test_client().post(
            "/api/gast", json={"datetime": "2024-01-01T12:00:00+00:00"}
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "gast" in data
        assert isinstance(data["gast"], dict)
        assert isinstance(data["gast"]["value"], float)
        assert data["gast"]["units"] == "hours"

    def test_missing_datetime(self, app):
        response = app.test_client().post("/api/gast", json={})
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_invalid_datetime_format(self, app):
        response = app.test_client().post(
            "/api/gast", json={"datetime": "invalid_format"}
        )
        assert response.status_code == 500
        data = json.loads(response.data)
        assert "error" in data


class TestGMSTAPI:

    def test_valid_gmst(self, app):
        response = app.test_client().post(
            "/api/gmst", json={"datetime": "2024-01-01T12:00:00+00:00"}
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "gmst" in data
        assert isinstance(data["gmst"], dict)
        assert isinstance(data["gmst"]["value"], float)
        assert data["gmst"]["units"] == "hours"

    def test_missing_datetime(self, app):
        response = app.test_client().post("/api/gmst", json={})
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_invalid_datetime_format(self, app):
        response = app.test_client().post(
            "/api/gmst", json={"datetime": "invalid_format"}
        )
        assert response.status_code == 500
        data = json.loads(response.data)
        assert "error" in data


class TestLMSTAPI:

    def test_valid_lmst(self, app):
        response = app.test_client().post(
            "/api/lmst",
            json={
                "datetime": "1987-04-10T00:00:00+00:00",
                "observer longitude": ValueWithUnits(value=0.0, units="degrees"),
            },
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["lmst"]["value"] == pytest.approx(13.179547, abs=1e-3)
        assert data["lmst"]["units"] == "hours"

    def test_missing_longitude(self, app):
        response = app.test_client().post(
            "/api/lmst",
            json={"datetime": "1987-04-10T00:00:00+00:00"},
        )
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data


class TestLASTAPI:

    def test_valid_last(self, app):
        response = app.test_client().post(
            "/api/last",
            json={
                "datetime": "1987-04-10T00:00:00+00:00",
                "observer longitude": ValueWithUnits(value=0.0, units="degrees"),
            },
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert data["last"]["value"] == pytest.approx(13.179547, abs=1e-3)
        assert data["last"]["units"] == "hours"

    def test_missing_longitude(self, app):
        response = app.test_client().post(
            "/api/last",
            json={"datetime": "1987-04-10T00:00:00+00:00"},
        )
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data


class TestERA:

    def test_valid_era(self, app):
        response = app.test_client().post(
            "/api/era",
            json={
                "datetime": "2024-01-01T12:00:00+00:00",
            },
        )
        assert response.status_code == 200
        data = json.loads(response.data)
        assert "era" in data
        assert isinstance(data["era"], dict)
        assert isinstance(data["era"]["value"], float)
        assert data["era"]["units"] == "degrees"

    def test_missing_datetime(self, app):
        response = app.test_client().post("/api/era", json={})
        assert response.status_code == 400
        data = json.loads(response.data)
        assert "error" in data

    def test_invalid_datetime_format(self, app):
        response = app.test_client().post(
            "/api/era", json={"datetime": "invalid_format"}
        )
        assert response.status_code == 500
        data = json.loads(response.data)
        assert "error" in data


class TestObliquityAPI:

    def test_valid_obliquity(self, app):
        response = app.test_client().post(
            "/api/obliquity",
            json={"datetime": "1987-04-10T19:21:00+00:00"},
        )

        assert response.status_code == 200
        data = response.get_json()

        assert data["obliquity_mean"]["units"] == "degrees"
        assert data["obliquity_mean"]["value"] == pytest.approx(
            23.44094620360714, abs=1e-9
        )
        assert data["obliquity_true"]["units"] == "degrees"
        assert data["obliquity_true"]["value"] == pytest.approx(
            23.443580553094874, abs=1e-9
        )
        assert data["nutation"]["nutation_longitude"]["units"] == "degrees"
        assert data["nutation"]["nutation_longitude"]["value"] == pytest.approx(
            -0.0010958183550053163, abs=1e-9
        )
        assert data["nutation"]["nutation_obliquity"]["units"] == "degrees"
        assert data["nutation"]["nutation_obliquity"]["value"] == pytest.approx(
            0.0026343494877339156, abs=1e-9
        )

    def test_missing_datetime(self, app):
        response = app.test_client().post("/api/obliquity", json={})

        assert response.status_code == 400
        assert response.get_json() == {"error": "Missing 'datetime' in request body"}

    def test_invalid_datetime_format(self, app):
        response = app.test_client().post(
            "/api/obliquity", json={"datetime": "invalid_format"}
        )

        assert response.status_code == 500
        assert "error" in response.get_json()


class TestEq2EcAPI:

    def test_valid_eq2ec(self, app):
        response = app.test_client().post(
            "/api/eq2ec",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "right_ascension": {"value": 7.755262777777778, "units": "hours"},
                "declination": {"value": 28.026183333333333, "units": "degrees"},
            },
        )
        assert response.status_code == 200
        data = response.get_json()
        assert data["ecliptic_longitude"]["units"] == "degrees"
        assert data["ecliptic_longitude"]["value"] == pytest.approx(113.21563, abs=1e-2)
        assert data["ecliptic_latitude"]["units"] == "degrees"
        assert data["ecliptic_latitude"]["value"] == pytest.approx(6.68417, abs=1e-2)

    @pytest.mark.parametrize(
        ("payload", "missing_field"),
        [
            (
                {
                    "right_ascension": {"value": 7.75, "units": "hours"},
                    "declination": {"value": 28.0, "units": "degrees"},
                },
                "datetime",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "declination": {"value": 28.0, "units": "degrees"},
                },
                "right_ascension",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "right_ascension": {"value": 7.75, "units": "hours"},
                },
                "declination",
            ),
        ],
    )
    def test_missing_required_field(self, app, payload, missing_field):
        response = app.test_client().post("/api/eq2ec", json=payload)

        assert response.status_code == 400
        assert response.get_json() == {
            "error": f"Missing '{missing_field}' in request body"
        }

    def test_invalid_datetime(self, app):
        response = app.test_client().post(
            "/api/eq2ec",
            json={
                "datetime": "invalid",
                "right_ascension": {"value": 7.75, "units": "hours"},
                "declination": {"value": 28.0, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()

    def test_invalid_coordinate_units(self, app):
        response = app.test_client().post(
            "/api/eq2ec",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "right_ascension": {"value": 7.75, "units": "parsecs"},
                "declination": {"value": 28.0, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()


class TestEc2EqAPI:

    def test_valid_ec2eq(self, app):
        response = app.test_client().post(
            "/api/ec2eq",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "ecliptic_longitude": {"value": 113.21563, "units": "degrees"},
                "ecliptic_latitude": {"value": 6.68417, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert data["right_ascension"]["units"] == "hours"
        assert data["right_ascension"]["value"] == pytest.approx(
            7.755262777777778, abs=1e-2
        )
        assert data["declination"]["units"] == "degrees"
        assert data["declination"]["value"] == pytest.approx(
            28.026183333333333, abs=1e-2
        )

    @pytest.mark.parametrize(
        ("payload", "missing_field"),
        [
            (
                {
                    "ecliptic_longitude": {"value": 113.21563, "units": "degrees"},
                    "ecliptic_latitude": {"value": 6.68417, "units": "degrees"},
                },
                "datetime",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "ecliptic_latitude": {"value": 6.68417, "units": "degrees"},
                },
                "ecliptic_longitude",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "ecliptic_longitude": {"value": 113.21563, "units": "degrees"},
                },
                "ecliptic_latitude",
            ),
        ],
    )
    def test_missing_required_field(self, app, payload, missing_field):
        response = app.test_client().post("/api/ec2eq", json=payload)

        assert response.status_code == 400
        assert response.get_json() == {
            "error": f"Missing '{missing_field}' in request body"
        }

    def test_invalid_datetime(self, app):
        response = app.test_client().post(
            "/api/ec2eq",
            json={
                "datetime": "invalid",
                "ecliptic_longitude": {"value": 113.21563, "units": "degrees"},
                "ecliptic_latitude": {"value": 6.68417, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()

    def test_invalid_coordinate_units(self, app):
        response = app.test_client().post(
            "/api/ec2eq",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "ecliptic_longitude": {"value": 113.21563, "units": "parsecs"},
                "ecliptic_latitude": {"value": 6.68417, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()


class TestEq2HzAPI:

    def test_valid_eq2hz(self, app):
        response = app.test_client().post(
            "/api/eq2hz",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "right_ascension": {"value": 23.1546225, "units": "hours"},
                "declination": {"value": -6.719891666666667, "units": "degrees"},
                "observer latitude": {"value": 38.92138888888889, "units": "degrees"},
                "observer longitude": {"value": 77.06555555555555, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert data["azimuth"]["units"] == "degrees"
        assert data["azimuth"]["value"] == pytest.approx(68.0337, abs=1e-3)
        assert data["altitude"]["units"] == "degrees"
        assert data["altitude"]["value"] == pytest.approx(15.1249, abs=1e-3)

    @pytest.mark.parametrize(
        ("payload", "missing_field"),
        [
            (
                {
                    "right_ascension": {"value": 23.1546225, "units": "hours"},
                    "declination": {"value": -6.7198917, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "datetime",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "declination": {"value": -6.7198917, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "right_ascension",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "right_ascension": {"value": 23.1546225, "units": "hours"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "declination",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "right_ascension": {"value": 23.1546225, "units": "hours"},
                    "declination": {"value": -6.7198917, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "observer latitude",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "right_ascension": {"value": 23.1546225, "units": "hours"},
                    "declination": {"value": -6.7198917, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                },
                "observer longitude",
            ),
        ],
    )
    def test_missing_required_field(self, app, payload, missing_field):
        response = app.test_client().post("/api/eq2hz", json=payload)

        assert response.status_code == 400
        assert response.get_json() == {
            "error": f"Missing '{missing_field}' in request body"
        }


class TestSunPositionAPI:

    def test_valid_sun_position(self, app):
        response = app.test_client().post(
            "/api/sun_position",
            json={
                "datetime": "1992-10-13T00:00:00+00:00",
                "observer latitude": {"value": 38.9214, "units": "degrees"},
                "observer longitude": {"value": 77.0656, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert data["right_ascension"]["units"] == "hours"
        assert data["right_ascension"]["value"] == pytest.approx(13.225389, abs=1e-3)
        assert data["declination"]["units"] == "degrees"
        assert data["distance"]["units"] == "light minutes"
        assert data["altitude"]["units"] == "degrees"
        assert data["azimuth"]["units"] == "degrees"

    def test_valid_daily_sun_position(self, app):
        response = app.test_client().post(
            "/api/daily_sun_position",
            json={
                "datetime": "2026-12-28T15:00:00+00:00",
                "observer latitude": {"value": 37.7749, "units": "degrees"},
                "observer longitude": {"value": 122.4194, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert len(data["time"]) == 288
        assert data["time"][0] == "2026-12-28T00:00:00+00:00"
        assert data["time"][1] == "2026-12-28T00:05:00+00:00"
        assert data["time"][-1] == "2026-12-28T23:55:00+00:00"
        assert len(data["altitude"]) == len(data["azimuth"]) == 288
        assert all(isinstance(value, (int, float)) for value in data["altitude"])
        assert all(isinstance(value, (int, float)) for value in data["azimuth"])

    @pytest.mark.parametrize(
        "payload",
        [
            {"observer latitude": {"value": 0, "units": "degrees"}},
            {
                "datetime": "1992-10-13T00:00:00+00:00",
                "observer longitude": {"value": 0, "units": "degrees"},
            },
            {
                "datetime": "1992-10-13T00:00:00+00:00",
                "observer latitude": {"value": 0, "units": "degrees"},
            },
        ],
    )
    def test_missing_required_fields(self, app, payload):
        response = app.test_client().post("/api/sun_position", json=payload)

        assert response.status_code == 400
        assert "error" in response.get_json()

    def test_invalid_datetime(self, app):
        response = app.test_client().post(
            "/api/eq2hz",
            json={
                "datetime": "invalid",
                "right_ascension": {"value": 23.1546225, "units": "hours"},
                "declination": {"value": -6.7198917, "units": "degrees"},
                "observer latitude": {"value": 38.9213889, "units": "degrees"},
                "observer longitude": {"value": 77.0655556, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()

    @pytest.mark.parametrize(
        "invalid_field",
        ["right_ascension", "declination", "observer latitude", "observer longitude"],
    )
    def test_invalid_coordinate_units(self, app, invalid_field):
        payload = {
            "datetime": "1987-04-10T19:21:00+00:00",
            "right_ascension": {"value": 23.1546225, "units": "hours"},
            "declination": {"value": -6.7198917, "units": "degrees"},
            "observer latitude": {"value": 38.9213889, "units": "degrees"},
            "observer longitude": {"value": 77.0655556, "units": "degrees"},
        }
        payload[invalid_field]["units"] = "parsecs"

        response = app.test_client().post("/api/eq2hz", json=payload)

        assert response.status_code == 500
        assert "error" in response.get_json()


class TestMoonPositionAPI:

    def test_valid_moon_position(self, app):
        response = app.test_client().post(
            "/api/moon_position",
            json={
                "datetime": "1992-04-12T00:00:00+00:00",
                "observer latitude": {"value": 38.9214, "units": "degrees"},
                "observer longitude": {"value": 77.0656, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert data["right_ascension"]["units"] == "hours"
        assert data["right_ascension"]["value"] == pytest.approx(
            8 + 58 / 60 + 45.2 / 3600, abs=1e-4
        )
        assert data["declination"]["units"] == "degrees"
        assert data["declination"]["value"] == pytest.approx(
            13 + 46 / 60 + 6 / 3600, abs=1e-4
        )
        assert data["distance"]["units"] == "light seconds"
        assert data["distance"]["value"] == pytest.approx(1.228882, abs=1e-4)
        assert data["altitude"]["units"] == "degrees"
        assert data["azimuth"]["units"] == "degrees"

    def test_valid_daily_moon_position(self, app):
        response = app.test_client().post(
            "/api/daily_moon_position",
            json={
                "datetime": "2026-12-28T15:00:00+00:00",
                "observer latitude": {"value": 37.7749, "units": "degrees"},
                "observer longitude": {"value": 122.4194, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert len(data["time"]) == 288
        assert data["time"][0] == "2026-12-28T00:00:00+00:00"
        assert data["time"][1] == "2026-12-28T00:05:00+00:00"
        assert data["time"][-1] == "2026-12-28T23:55:00+00:00"
        assert len(data["altitude"]) == len(data["azimuth"]) == 288
        assert all(isinstance(value, (int, float)) for value in data["altitude"])
        assert all(isinstance(value, (int, float)) for value in data["azimuth"])

    @pytest.mark.parametrize(
        "payload",
        [
            {"observer latitude": {"value": 0, "units": "degrees"}},
            {
                "datetime": "1992-04-12T00:00:00+00:00",
                "observer longitude": {"value": 0, "units": "degrees"},
            },
            {
                "datetime": "1992-04-12T00:00:00+00:00",
                "observer latitude": {"value": 0, "units": "degrees"},
            },
        ],
    )
    def test_missing_required_fields(self, app, payload):
        response = app.test_client().post("/api/moon_position", json=payload)

        assert response.status_code == 400
        assert "error" in response.get_json()

    def test_invalid_datetime(self, app):
        response = app.test_client().post(
            "/api/moon_position",
            json={
                "datetime": "invalid",
                "observer latitude": {"value": 38.9214, "units": "degrees"},
                "observer longitude": {"value": 77.0656, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()


class TestHz2EqAPI:

    def test_valid_hz2eq(self, app):
        response = app.test_client().post(
            "/api/hz2eq",
            json={
                "datetime": "1987-04-10T19:21:00+00:00",
                "azimuth": {"value": 68.0337, "units": "degrees"},
                "altitude": {"value": 15.1249, "units": "degrees"},
                "observer latitude": {"value": 38.92138888888889, "units": "degrees"},
                "observer longitude": {"value": 77.06555555555555, "units": "degrees"},
            },
        )

        assert response.status_code == 200
        data = response.get_json()
        assert data["right_ascension"]["units"] == "hours"
        assert data["right_ascension"]["value"] == pytest.approx(23.1546225, abs=1e-4)
        assert data["declination"]["units"] == "degrees"
        assert data["declination"]["value"] == pytest.approx(
            -6.719891666666667, abs=1e-4
        )

    @pytest.mark.parametrize(
        ("payload", "missing_field"),
        [
            (
                {
                    "azimuth": {"value": 68.0337, "units": "degrees"},
                    "altitude": {"value": 15.1249, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "datetime",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "altitude": {"value": 15.1249, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "azimuth",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "azimuth": {"value": 68.0337, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "altitude",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "azimuth": {"value": 68.0337, "units": "degrees"},
                    "altitude": {"value": 15.1249, "units": "degrees"},
                    "observer longitude": {"value": 77.0655556, "units": "degrees"},
                },
                "observer latitude",
            ),
            (
                {
                    "datetime": "1987-04-10T19:21:00+00:00",
                    "azimuth": {"value": 68.0337, "units": "degrees"},
                    "altitude": {"value": 15.1249, "units": "degrees"},
                    "observer latitude": {"value": 38.9213889, "units": "degrees"},
                },
                "observer longitude",
            ),
        ],
    )
    def test_missing_required_field(self, app, payload, missing_field):
        response = app.test_client().post("/api/hz2eq", json=payload)

        assert response.status_code == 400
        assert response.get_json() == {
            "error": f"Missing '{missing_field}' in request body"
        }

    def test_invalid_datetime(self, app):
        response = app.test_client().post(
            "/api/hz2eq",
            json={
                "datetime": "invalid",
                "azimuth": {"value": 68.0337, "units": "degrees"},
                "altitude": {"value": 15.1249, "units": "degrees"},
                "observer latitude": {"value": 38.9213889, "units": "degrees"},
                "observer longitude": {"value": 77.0655556, "units": "degrees"},
            },
        )

        assert response.status_code == 500
        assert "error" in response.get_json()

    @pytest.mark.parametrize(
        "invalid_field",
        ["azimuth", "altitude", "observer latitude", "observer longitude"],
    )
    def test_invalid_coordinate_units(self, app, invalid_field):
        payload = {
            "datetime": "1987-04-10T19:21:00+00:00",
            "azimuth": {"value": 68.0337, "units": "degrees"},
            "altitude": {"value": 15.1249, "units": "degrees"},
            "observer latitude": {"value": 38.9213889, "units": "degrees"},
            "observer longitude": {"value": 77.0655556, "units": "degrees"},
        }
        payload[invalid_field]["units"] = "parsecs"

        response = app.test_client().post("/api/hz2eq", json=payload)

        assert response.status_code == 500
        assert "error" in response.get_json()
