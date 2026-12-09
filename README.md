# moon
Moon-rise / set times for a certain lunatic... live at https://bradi.sh/moon/

- Next moonrise / moonset (upper limb on a sea-level horizon with standard refraction, like an almanac) and their compass direction
- Phase, % lit and how the moon is tilted right now
- Today + tomorrow altitude chart
- **Find the moon on a bearing**: the next nights the moon is on a compass bearing (± tolerance) during a time window,
  between two heights above the horizon, optionally only when the sun is down / it's dark and the moon is at least n % lit

Location defaults to London; "Use my location" uses the browser's geolocation and is remembered on that device.

Plain static files – no build step. Vue 3, d3 7 and [meeusjs](https://github.com/Fabiz/MeeusJs) load from jsDelivr;
GitHub Pages serves `master`. `astro.js` holds the shared moon maths (checked against astronomy-engine: rise/set
within a few seconds, positions within 0.1°).

![Website snapshot](./snapshot.png)
