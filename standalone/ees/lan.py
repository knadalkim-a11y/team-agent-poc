"""Exact HTTP origins for a managed PC. Never infer trust from a request."""

from ipaddress import IPv4Address, IPv4Network

PRIVATE = tuple(IPv4Network(net) for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))
SHARED = IPv4Network("100.64.0.0/10")


def is_rfc1918(host: str) -> bool:
    try:
        ip = IPv4Address(host)
    except ValueError:
        return False
    return any(ip in net for net in PRIVATE)


def team_origin(host: str, port: int, *, registered: bool = False) -> str:
    if not isinstance(host, str) or type(port) is not int or not 1 <= port <= 65535:
        raise ValueError("Invalid team address")
    ip = IPv4Address(host)
    # Some companies route assigned unicast or shared space on an intranet. The
    # operator must verify the exact existing listener before enabling this mode.
    unicast = (ip.is_global or ip in SHARED) and not ip.is_multicast and not ip.is_reserved
    if host != str(ip) or not (is_rfc1918(host) or (registered is True and unicast)):
        raise ValueError("Use the verified PC IPv4 address")
    return "http://" + host + (f":{port}" if port != 80 else "")
