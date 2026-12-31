"""Who is in a room: phones on the university Wi-Fi, plus students on mobile data who scanned the code.

The Wi-Fi estimate already counts every phone connected to the university network. A student on mobile
data is invisible to Wi-Fi, so they are counted by the timer they set after scanning the door code.
To avoid counting a student twice, a timer set from the university network is not added: the server
looks at the network address the request came from. Only the network is checked, never the device.

The university's address ranges are configuration (HAWAK_CAMPUS_NETWORKS, comma-separated CIDR blocks,
e.g. "10.0.0.0/8,198.51.100.0/24"); none are stored in this repository.
"""
from __future__ import annotations

import ipaddress
import os
from collections.abc import Iterable

CAMPUS = "campus"   # the request came through the university network: Wi-Fi already counts this phone
MOBILE = "mobile"   # mobile data (or any other network): count the student by their timer


def campus_networks(value: str | None = None) -> list[ipaddress.IPv4Network | ipaddress.IPv6Network]:
    raw = os.environ.get("HAWAK_CAMPUS_NETWORKS", "") if value is None else value
    return [ipaddress.ip_network(part.strip(), strict=False) for part in raw.split(",") if part.strip()]


def network_of(ip: str | None, networks: Iterable) -> str:
    """'campus' if the address is in one of the university's ranges, otherwise 'mobile'."""
    try:
        addr = ipaddress.ip_address(ip or "")
    except ValueError:
        return MOBILE                    # unknown address: counting the student is the safe side
    return CAMPUS if any(addr in n for n in networks) else MOBILE


def client_ip(headers: dict, peer: str | None, trusted_proxies: int = 0) -> str | None:
    """The phone's address. Behind the university's reverse proxy, take it from X-Forwarded-For,
    counting `trusted_proxies` hops from the right so a client cannot forge it."""
    forwarded = headers.get("x-forwarded-for")
    if trusted_proxies and forwarded:
        hops = [h.strip() for h in forwarded.split(",") if h.strip()]
        if len(hops) >= trusted_proxies:
            return hops[-trusted_proxies]
    return peer


def room_count(wifi_estimate: float, timer_networks: Iterable[str]) -> int:
    """People in a room: the Wi-Fi estimate plus the running timers set from mobile data."""
    return round(wifi_estimate) + sum(1 for n in timer_networks if n == MOBILE)
