import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from backend.hawak_ai.presence import CAMPUS, MOBILE, campus_networks, client_ip, network_of, room_count  # noqa: E402

# Documentation address ranges (RFC 5737), not real university ones.
NETS = campus_networks("192.0.2.0/24, 198.51.100.0/24")


def test_campus_or_mobile():
    assert network_of("192.0.2.40", NETS) == CAMPUS
    assert network_of("198.51.100.7", NETS) == CAMPUS
    assert network_of("203.0.113.9", NETS) == MOBILE      # a mobile operator's address
    assert network_of("not-an-ip", NETS) == MOBILE
    assert network_of("192.0.2.40", campus_networks("")) == MOBILE  # no ranges configured


def test_forwarded_address_only_from_trusted_proxy():
    h = {"x-forwarded-for": "6.6.6.6, 192.0.2.40"}
    assert client_ip(h, "10.0.0.1", trusted_proxies=1) == "192.0.2.40"
    assert client_ip(h, "10.0.0.1", trusted_proxies=0) == "10.0.0.1"


def test_a_student_on_wifi_is_not_counted_twice():
    assert room_count(3, [CAMPUS]) == 3                   # already counted by Wi-Fi
    assert room_count(3, [MOBILE, MOBILE]) == 5           # two students on mobile data
    assert room_count(0, [MOBILE, CAMPUS]) == 1
