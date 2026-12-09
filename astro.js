// Shared moon maths on top of meeusjs (global `A`).
// Conventions used across the page:
//   - longitude east-positive (meeusjs flips it internally)
//   - bearing = compass bearing in degrees from north, clockwise (meeusjs azimuth is from south, westward)
//   - rise/set = upper limb on a sea-level horizon with standard refraction (34'), as in almanacs
const Astro = (() => {
  const RAD = Math.PI / 180;
  const MOON_RADIUS_KM = 1737.4;
  const REFRACTION_AT_HORIZON = 0.5667 * RAD;

  const coord = (lat, lng, height) => A.EclCoord.fromWgs84(lat, lng, height || 0);

  // Everything the page needs about the moon (and sun) at one instant.
  function at(date, c) {
    const jd = new A.JulianDay(date);
    const st0 = A.Sidereal.apparentInRa(jd);
    const moon = A.Moon.topocentricPosition(jd, c, false);
    const sunEq = A.Solar.apparentTopocentric(jd, c);
    const phaseAngle = A.MoonIllum.phaseAngleEq2(moon.eq, sunEq);
    const alt = moon.hz.alt;
    return {
      date,
      hz: moon.hz,                                   // radians, meeusjs convention (az from south)
      altitude: alt / RAD,                           // geometric, centre of disc
      apparentAltitude: (alt + A.Refraction.bennett2(alt)) / RAD,
      bearing: ((moon.hz.az / RAD) + 180 + 360) % 360,
      semidiameter: Math.asin(MOON_RADIUS_KM / moon.delta),
      eq: moon.eq,
      q: moon.q,
      sunEq,
      sunAltitude: A.Coord.eqToHz(sunEq, c, st0).alt / RAD,
      illuminated: A.MoonIllum.illuminated(phaseAngle),
      positionAngle: A.MoonIllum.positionAngle(moon.eq, sunEq),
      // waxing when the moon is east of the sun (RA difference in (0, 180°))
      waxing: ((moon.eq.ra - sunEq.ra) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) < Math.PI
    };
  }

  // Height of the upper limb above the visible horizon; crosses 0 at rise/set.
  function limb(date, c) {
    const m = A.Moon.topocentricPosition(new A.JulianDay(date), c, false);
    return m.hz.alt + Math.asin(MOON_RADIUS_KM / m.delta) + REFRACTION_AT_HORIZON;
  }

  // Rise/set events between two times: coarse scan, then bisection to ~1 s.
  function riseSet(c, start, end, stepMs = 5 * 60e3) {
    const events = [];
    let t0 = start.getTime(), f0 = limb(start, c);
    for (let t1 = t0 + stepMs; t0 < end.getTime(); t0 = t1, t1 += stepMs) {
      const f1 = limb(new Date(t1), c);
      if (Math.sign(f0) !== Math.sign(f1)) {
        let lo = t0, hi = t1, flo = f0;
        while (hi - lo > 1000) {
          const mid = (lo + hi) / 2, fm = limb(new Date(mid), c);
          if (Math.sign(fm) === Math.sign(flo)) { lo = mid; flo = fm; } else hi = mid;
        }
        const time = new Date(Math.round(hi));
        const p = at(time, c);
        events.push({ type: f1 > 0 ? "rise" : "set", time, bearing: p.bearing, position: p.hz });
      }
      f0 = f1;
    }
    return events;
  }

  const CARDINALS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const cardinal = bearing => CARDINALS[Math.round(((bearing % 360) + 360) % 360 / 22.5) % 16];

  // Smallest angle between two bearings, in degrees.
  const bearingDiff = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

  return { RAD, coord, at, limb, riseSet, cardinal, bearingDiff };
})();

// Local clock time to the minute (rise/set are only good to about a minute anyway).
const hm = d => d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
