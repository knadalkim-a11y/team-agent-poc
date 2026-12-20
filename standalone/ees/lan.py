"""The managed PC may reuse one private IPv4 listener on an explicitly trusted LAN."""

from ipaddress import IPv4Address, IPv4Network

PRIVATE = tuple(IPv4Network(net) for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"))


def team_origin(host: str, port: int) -> str:
    if not isinstance(host, str) or type(port) is not int or not 1 <= port <= 65535:
        raise ValueError("Invalid team address")
    ip = IPv4Address(host)
    if host != str(ip) or not any(ip in net for net in PRIVATE):
        raise ValueError("Use the existing private IPv4 address")
    return "http://" + host + (f":{port}" if port != 80 else "")
