// App: clock, next rise/set, location, the moon picture and the 2-day horizon chart, plus the bearing finder.
const LONDON = { latitude: 51.5074, longitude: -0.1278, altitude: 0 };
const STORAGE_KEY = "moon.location";
const DAY = 864e5;

function loadLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved && isFinite(saved.latitude) && isFinite(saved.longitude)) return saved;
  } catch (e) { /* storage blocked or corrupt: fall back to London */ }
  return null;
}

function dayWord(date, now) {
  const startOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(date) - startOf(now)) / DAY);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return date.toLocaleDateString([], { weekday: "long" });
}

const App = {
  components: { SkyComponent, FinderComponent },
  template: `
  <div id="app">
    <div class="clock">{{ now.toLocaleTimeString() }}</div>
    <table class="riseset">
      <tr><td>Rise</td><td>Set</td></tr>
      <tr>
        <td v-if="nextRise">{{ hm(nextRise.time) }} <span class="dir">{{ cardinal(nextRise.bearing) }}</span><br /><small>{{ dayWord(nextRise.time, now) }}</small></td>
        <td v-else>–</td>
        <td v-if="nextSet">{{ hm(nextSet.time) }} <span class="dir">{{ cardinal(nextSet.bearing) }}</span><br /><small>{{ dayWord(nextSet.time, now) }}</small></td>
        <td v-else>–</td>
      </tr>
    </table>

    <p class="where">
      <template v-if="located">
        {{ location.latitude.toFixed(3) }}, {{ location.longitude.toFixed(3) }}
        <span v-if="location.altitude">· {{ location.altitude.toFixed(0) }} m</span>
        <br /><a href="#" @click.prevent="locate">Update location</a> · <a href="#" @click.prevent="forget">Forget</a>
      </template>
      <template v-else>
        I've assumed you're in London<br />
        <a href="#" @click.prevent="locate">Use my location</a>
      </template>
      <br /><span v-if="locError" class="error">{{ locError }}</span>
    </p>

    <sky-component
      :now="now"
      :angle="angle"
      :illuminated="current.illuminated"
      :waxing="current.waxing"
      :times="times"
      :current="current"
    ></sky-component>

    <finder-component :coord="coord" :now="now"></finder-component>
  </div>`,
  data: () => {
    const saved = loadLocation();
    return {
      location: saved || { ...LONDON },
      located: !!saved,
      locError: "",
      now: new Date(),
      day: new Date().getDate()
    };
  },
  created() {
    setInterval(() => {
      const date = new Date();
      if (date.getDate() !== this.day) this.day = date.getDate();
      this.now = date;
    }, 1000);
  },
  methods: {
    hm,
    dayWord,
    cardinal: Astro.cardinal,
    locate() {
      this.locError = "";
      navigator.geolocation.getCurrentPosition(
        position => {
          this.location = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            altitude: position.coords.altitude || 0
          };
          this.located = true;
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.location)); } catch (e) { /* not remembered */ }
        },
        error => { this.locError = error.message; },
        { maximumAge: 50000, timeout: 20000 }
      );
    },
    forget() {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* nothing stored */ }
      this.location = { ...LONDON };
      this.located = false;
    }
  },
  computed: {
    coord() {
      return Astro.coord(this.location.latitude, this.location.longitude, this.location.altitude);
    },
    current() {
      return Astro.at(this.now, this.coord);
    },
    // Rotation of the bright limb for the drawing (degrees, relative to the observer's vertical).
    angle() {
      return ((this.current.positionAngle - this.current.q) / Math.PI) * -180 + 90;
    },
    // Midnight today: the chart covers today + tomorrow; events are searched a day further so
    // "next rise/set" is always found, even late in the evening on the day the moon skips one.
    midnight() {
      this.day; // recompute when the date changes
      const n = new Date();
      return new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
    },
    times() {
      const start = this.midnight, chartEnd = start + 2 * DAY;
      const detail = [];
      let absAlt = 0;
      for (let t = start; t <= chartEnd; t += 3 * 60e3) {
        const time = new Date(t);
        const position = A.Moon.topocentricPosition(new A.JulianDay(time), this.coord, false).hz;
        absAlt = Math.max(absAlt, Math.abs(position.alt));
        detail.push({ time, position });
      }
      const events = Astro.riseSet(this.coord, new Date(start), new Date(start + 3 * DAY));
      const inChart = e => e.time.getTime() <= chartEnd;
      return {
        detail,
        absAlt,
        events,
        rise: events.filter(e => e.type === "rise" && inChart(e)),
        set: events.filter(e => e.type === "set" && inChart(e))
      };
    },
    nextRise() {
      return this.times.events.find(e => e.type === "rise" && e.time > this.now);
    },
    nextSet() {
      return this.times.events.find(e => e.type === "set" && e.time > this.now);
    }
  }
};

Vue.createApp(App).mount("#root");
