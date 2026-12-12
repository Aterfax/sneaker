#!/usr/bin/env python3
"""wmm_declination.py — WMM magnetic declination calculator (self-contained).

Evaluates the World Magnetic Model (WMM) declination D = atan2(Y, X) for any
lat/lon/date using the official coefficient set (WMM.COF, same directory by
default). This is a faithful Python port of the NOAA WMM algorithm (as
implemented in westphae/geomag's pkg/wmm + pkg/polynomial, which themselves
port NOAA's GeomagnetismLibrary.c / MAG_PcupHigh recurrence).

WMM.COF convention: header line "<epoch> <name> <valid-date>", then 90 rows
"n m g h dg dh" for n=1..12, m=0..n (g/h in nT, dg/dh in nT/yr, referenced
to the epoch). Secular variation is linear in time: G(t) = g + (t-epoch)*dg.

Usage:
  wmm_declination.py                     # declination at Marianas center, today
  wmm_declination.py LAT LON [DATE]      # DATE = YYYY-MM-DD or decimal year
  wmm_declination.py --cof PATH ...
  wmm_declination.py --list "Name=LAT,LON;..."   # batch, e.g. all maps

The app's magDec convention (src/util.tsx): bearing = true_bearing + magDec,
i.e. magDec = -D (D = atan2(Y,X) with east positive). See --sign flag.
"""

import argparse
import math
import os
import sys

# WGS84 reference ellipsoid constants (same as NOAA WMM / westphae egm96)
A_ELL = 6378137.0                 # equatorial radius, m
FLATTENING = 1.0 / 298.257223563
E2 = FLATTENING * (2.0 - FLATTENING)
A_GEO = 6371200.0                # geomagnetic reference radius, m
DEG = math.pi / 180.0


def parse_cof(path):
    """Parse a WMM .COF file -> (epoch, g, h, dg, dh) indexed [n][m]."""
    with open(path) as f:
        lines = [ln.strip() for ln in f if ln.strip()]
    header = lines[0].split()
    epoch = float(header[0])
    g = h = dg = dh = None
    max_n = 0
    rows = {}
    for ln in lines[1:]:
        parts = ln.split()
        if len(parts) < 6:
            continue
        try:
            n = int(parts[0]); m = int(parts[1])
            gv, hv, dgv, dhv = (float(x) for x in parts[2:6])
        except ValueError:
            continue  # sentinel rows (9999...)
        if n < 1 or m < 0 or m > n:
            continue
        rows[(n, m)] = (gv, hv, dgv, dhv)
        max_n = max(max_n, n)
    # build triangular tables [n][m], zero-filled (n=0 row unused by WMM)
    g = [[0.0] * (n + 1) for n in range(max_n + 1)]
    h = [[0.0] * (n + 1) for n in range(max_n + 1)]
    dg_ = [[0.0] * (n + 1) for n in range(max_n + 1)]
    dh_ = [[0.0] * (n + 1) for n in range(max_n + 1)]
    for (n, m), (gv, hv, dgv, dhv) in rows.items():
        g[n][m] = gv; h[n][m] = hv; dg_[n][m] = dgv; dh_[n][m] = dhv
    return epoch, max_n, g, h, dg_, dh_


def geodetic_to_geocentric_spherical(lat_deg, lon_deg, height_m):
    """Geodetic (lat, lon, h above WGS84 ellipsoid) -> (phi_c, lambda, r).

    phi_c = geocentric latitude (rad), lambda = longitude (rad), r = geocentric
    distance (m). Same math as egm96.Location.Spherical() in the Go reference.
    """
    phi = lat_deg * DEG
    lon = lon_deg * DEG
    sin_phi = math.sin(phi)
    cos_phi = math.cos(phi)
    rc = A_ELL / math.sqrt(1.0 - E2 * sin_phi * sin_phi)  # prime-vertical R
    p = (rc + height_m) * cos_phi
    z = (rc * (1.0 - E2) + height_m) * sin_phi
    r = math.sqrt(p * p + z * z)
    return math.asin(z / r), lon, r


def schmidt_alf_table(x, n_max):
    """Schmidt semi-normalized associated Legendre P[n][m] and dP/d(phi)[n][m].

    Faithful port of polynomial.SchmidtNormalizedALFTable (Holmes & Featherstone
    stable recurrence; the 1e-280 diagonal scale factor guards underflow).
    """
    if abs(x) >= 1.0:
        raise ValueError("latitude pole: Legendre derivative undefined")
    z = math.sqrt((1.0 - x) * (1.0 + x))  # cos(latitude)

    pre_sqr = [math.sqrt(float(i)) for i in range(2 * n_max + 2)]

    P = [[0.0] * (n + 1) for n in range(n_max + 1)]
    dP = [[0.0] * (n + 1) for n in range(n_max + 1)]

    # recurrence coefficients f1[n][m], f2[n][m]
    f1 = [[0.0] * (n + 1) for n in range(n_max + 1)]
    f2 = [[0.0] * (n + 1) for n in range(n_max + 1)]
    for n in range(2, n_max + 1):
        f1[n][0] = float(2 * n - 1) / n
        f2[n][0] = float(n - 1) / n
        for m in range(1, n - 1):
            f1[n][m] = float(2 * n - 1) / pre_sqr[n + m] / pre_sqr[n - m]
            f2[n][m] = pre_sqr[n - m - 1] * pre_sqr[n + m - 1] / pre_sqr[n + m] / pre_sqr[n - m]

    # column m=0
    P[0][0] = 1.0
    dP[0][0] = 0.0
    if n_max == 0:
        return P, dP
    pm1 = x
    pm2 = 1.0
    P[1][0] = pm1
    dP[1][0] = z
    for n in range(2, n_max + 1):
        plm = f1[n][0] * x * pm1 - f2[n][0] * pm2
        P[n][0] = plm
        dP[n][0] = float(n) * (pm1 - x * plm) / z
        pm2 = pm1
        pm1 = plm

    # columns m >= 1
    scalef = 1.0e-280
    pmm = pre_sqr[2] * scalef
    rescalem = 1.0 / scalef
    for m in range(1, n_max):
        rescalem *= z
        pmm *= pre_sqr[2 * m + 1] / pre_sqr[2 * m]
        P[m][m] = pmm * rescalem / pre_sqr[2 * m + 1]
        dP[m][m] = -float(m) * x * P[m][m] / z
        pm2 = pmm / pre_sqr[2 * m + 1]

        pm1 = x * pre_sqr[2 * m + 1] * pm2
        P[m + 1][m] = pm1 * rescalem
        dP[m + 1][m] = ((pm2 * rescalem) * pre_sqr[2 * m + 1]
                        - x * float(m + 1) * P[m + 1][m]) / z

        for n in range(m + 2, n_max + 1):
            plm = x * f1[n][m] * pm1 - f2[n][m] * pm2
            P[n][m] = plm * rescalem
            dP[n][m] = (pre_sqr[n + m] * pre_sqr[n - m] * (pm1 * rescalem)
                        - float(n) * x * P[n][m]) / z
            pm2 = pm1
            pm1 = plm

    if n_max >= 1:
        rescalem *= z
        pmm /= pre_sqr[2 * n_max]
        P[n_max][n_max] = pmm * rescalem
        dP[n_max][n_max] = -float(n_max) * x * P[n_max][n_max] / z

    return P, dP


def decimal_year(year, month, day):
    """MIL-PRF-89500B convention: Jan 1 = x.0 (day-of-year 0 based)."""
    import datetime
    d = datetime.date(year, month, day)
    y = d.year
    year_days = 366 if (y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)) else 365
    return y + (d.timetuple().tm_yday - 1) / year_days


def declination(lat_deg, lon_deg, height_m, t_decimal_year, epoch, max_n,
                g, h, dg, dh):
    """WMM declination D (deg, east-positive) at geodetic lat/lon for a date."""
    phi_c, lon, r = geodetic_to_geocentric_spherical(lat_deg, lon_deg, height_m)
    sin_phi = math.sin(phi_c)
    cos_phi = math.cos(phi_c)

    P, dP = schmidt_alf_table(sin_phi, max_n)

    dt = t_decimal_year - epoch
    x = y = z = 0.0
    # radial power chain: pw[n] = (A_GEO/r)^(n+2)
    base = A_GEO / r
    pw = base * base * base  # n=1 -> ^3
    sin_l, cos_l = math.sin(lon), math.cos(lon)
    sin_ml = [0.0] * (max_n + 1)
    cos_ml = [0.0] * (max_n + 1)
    cos_ml[0] = 1.0
    for k in range(1, max_n + 1):
        sin_ml[k] = sin_ml[k - 1] * cos_l + cos_ml[k - 1] * sin_l
        cos_ml[k] = cos_ml[k - 1] * cos_l - sin_ml[k - 1] * sin_l

    for n in range(1, max_n + 1):
        nn = float(n + 1)
        for m in range(0, n + 1):
            mf = float(m)
            p = P[n][m]
            dp = dP[n][m]
            gval = g[n][m] + dt * dg[n][m]
            hval = h[n][m] + dt * dh[n][m]
            sl, cl = sin_ml[m], cos_ml[m]
            x += -pw * (gval * cl + hval * sl) * dp
            y += pw / cos_phi * mf * (gval * sl - hval * cl) * p
            z += -nn * pw * (gval * cl + hval * sl) * p
        if n < max_n:
            pw *= base

    # spherical -> ellipsoidal rotation (geocentric vs geodetic latitude)
    lat_g = lat_deg * DEG
    d_phi = phi_c - lat_g
    cos_d, sin_d = math.cos(d_phi), math.sin(d_phi)
    x_e = x * cos_d - z * sin_d
    y_e = y
    return math.atan2(y_e, x_e) / DEG


def parse_date(s):
    if s is None:
        import datetime
        d = datetime.date.today()
        return decimal_year(d.year, d.month, d.day)
    s = s.strip()
    if "-" in s:
        y, m, d = (int(x) for x in s.split("-"))
        return decimal_year(y, m, d)
    return float(s)


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("lat", nargs="?", type=float, help="latitude (deg)")
    ap.add_argument("lon", nargs="?", type=float, help="longitude (deg)")
    ap.add_argument("date", nargs="?", help="YYYY-MM-DD or decimal year")
    ap.add_argument("--cof", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "WMM.COF"))
    ap.add_argument("--height", type=float, default=0.0, help="height above WGS84 ellipsoid (m)")
    ap.add_argument("--sign", choices=["plus", "minus"], default="plus",
                    help="output sign: plus = D (east+), minus = app magDec convention (-D)")
    ap.add_argument("--list", help="semicolon-separated Name=LAT,LON[,H] entries for batch eval")
    args = ap.parse_args()

    epoch, max_n, g, h, dg, dh = parse_cof(args.cof)
    t = parse_date(args.date)
    sgn = 1.0 if args.sign == "plus" else -1.0

    if args.list:
        print(f"# WMM epoch {epoch}, eval {t:.4f}, max_n {max_n}")
        for entry in args.list.split(";"):
            entry = entry.strip()
            if not entry:
                continue
            name, coords = entry.split("=", 1)
            parts = [float(x) for x in coords.split(",")]
            lat, lon = parts[0], parts[1]
            hgt = parts[2] if len(parts) > 2 else args.height
            d = sgn * declination(lat, lon, hgt, t, epoch, max_n, g, h, dg, dh)
            print(f"{name}\tD={d:.4f}\tround={round(d)}")
        return

    if args.lat is None or args.lon is None:
        # default: Marianas map center
        lat, lon = 16.21, 145.40
    else:
        lat, lon = args.lat, args.lon
    d = sgn * declination(lat, lon, args.height, t, epoch, max_n, g, h, dg, dh)
    print(f"lat={lat} lon={lon} date={t:.4f} -> D={d:.6f} deg (round {round(d)})")


if __name__ == "__main__":
    main()