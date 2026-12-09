// FinderComponent: when will the moon next be on a given compass bearing during a given time of day?
const FINDER_KEY = "moon.finder";
const FINDER_DEFAULTS = {
  bearing: 90, tolerance: 5, from: "18:00", to: "23:00",
  minAlt: 0, maxAlt: 90, sky: "down", minLit: 0, days: 365, max: 10
};
const SKY = { any: null, down: -0.833, dark: -6 }; // sun altitude limits (deg): set / civil twilight over

const FinderComponent = {
  props: ["coord", "now"],
  template: `
  <section class="finder">
    <h2>Find the moon on a bearing</h2>
    <form @submit.prevent="search">
      <label>Bearing
        <span class="pair"><input type="number" min="0" max="360" step="1" v-model.number="f.bearing" required /> °
        <span class="dir">{{ cardinal(f.bearing) }}</span></span>
        <a href="#" @click.prevent="f.bearing = Math.round(nowBearing)">use the moon's bearing now ({{ Math.round(nowBearing) }}°)</a>
      </label>
      <label>Within ±<span class="pair"><input type="number" min="0.5" max="45" step="0.5" v-model.number="f.tolerance" required /> °</span></label>
      <label>Between
        <span class="pair"><input type="time" v-model="f.from" required /> and <input type="time" v-model="f.to" required /></span>
        <small>local time; a window can run past midnight</small>
      </label>
      <label>Height above horizon
        <span class="pair"><input type="number" min="-1" max="90" step="0.5" v-model.number="f.minAlt" required /> ° to
        <input type="number" min="0" max="90" step="0.5" v-model.number="f.maxAlt" required /> °</span>
        <small>low (e.g. 0–5°) for a moonrise behind a landmark; raise the minimum for hills or buildings</small>
      </label>
      <label>Sky
        <select v-model="f.sky">
          <option value="any">any time, even in daylight</option>
          <option value="down">sun below the horizon</option>
          <option value="dark">dark (sun more than 6° down)</option>
        </select>
      </label>
      <label>At least <span class="pair"><input type="number" min="0" max="100" step="5" v-model.number="f.minLit" required /> % lit</span></label>
      <label>Look ahead
        <select v-model.number="f.days">
          <option :value="30">1 month</option>
          <option :value="90">3 months</option>
          <option :value="365">1 year</option>
          <option :value="1095">3 years</option>
        </select>
      </label>
      <div class="actions">
        <button type="submit">{{ running ? "Searching…" : "Search" }}</button>
        <a href="#" @click.prevent="reset">reset</a>
      </div>
    </form>

    <p v-if="running" class="progress">Checked {{ progress }} of {{ f.days }} days…</p>
    <template v-if="results">
      <p v-if="!results.length && !running">No matches in the next {{ f.days }} days. Try a wider bearing, time window or height range.</p>
      <table v-else class="results">
        <tr><th>Date</th><th>Best</th><th>On bearing</th><th>Bearing</th><th>Height</th><th>Lit</th></tr>
        <tr v-for="r in results" :key="r.best.date.getTime()">
          <td>{{ r.best.date.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short", year: sameYear(r.best.date) ? undefined : "numeric" }) }}</td>
          <td>{{ hm(r.best.date) }}</td>
          <td><small>{{ hm(r.first) }}–{{ hm(r.last) }}</small></td>
          <td>{{ r.best.bearing.toFixed(1) }}°</td>
          <td>{{ r.best.apparentAltitude.toFixed(1) }}°</td>
          <td>{{ Math.round(100 * r.best.illuminated) }}% <small>{{ r.best.waxing ? "waxing" : "waning" }}</small></td>
        </tr>
      </table>
      <p v-if="results.length" class="note">Heights are above a flat, sea-level horizon. "On bearing" is when the moon is within ±{{ f.tolerance }}° that night.</p>
    </template>
  </section>`,
  data() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(FINDER_KEY)) || {}; } catch (e) { /* defaults */ }
    return { f: { ...FINDER_DEFAULTS, ...saved }, running: false, progress: 0, results: null, run: 0 };
  },
  computed: {
    nowBearing() {
      const hz = A.Moon.topocentricPosition(new A.JulianDay(this.now), this.coord, false).hz;
      return ((hz.az / Astro.RAD) + 180 + 360) % 360;
    }
  },
  watch: {
    coord() { this.results = null; this.run++; this.running = false; }
  },
  methods: {
    hm,
    cardinal: Astro.cardinal,
    sameYear(d) { return d.getFullYear() === new Date().getFullYear(); },
    reset() {
      this.f = { ...FINDER_DEFAULTS };
      this.results = null;
      try { localStorage.removeItem(FINDER_KEY); } catch (e) { /* nothing stored */ }
    },
    async search() {
      try { localStorage.setItem(FINDER_KEY, JSON.stringify(this.f)); } catch (e) { /* not remembered */ }
      const run = ++this.run, f = { ...this.f }, c = this.coord;
      const [fh, fm] = f.from.split(":").map(Number), [th, tm] = f.to.split(":").map(Number);
      const sunLimit = SKY[f.sky], step = 2 * 60e3, start = Date.now();
      const today = new Date();
      this.results = [];
      this.running = true;
      this.progress = 0;

      for (let day = 0; day < f.days && this.results.length < f.max; day++) {
        const y = today.getFullYear(), m = today.getMonth(), d = today.getDate() + day;
        const winStart = new Date(y, m, d, fh, fm);
        let winEnd = new Date(y, m, d, th, tm);
        if (winEnd <= winStart) winEnd = new Date(y, m, d + 1, th, tm);

        let hit = null;
        for (let t = Math.max(winStart.getTime(), start); t <= winEnd.getTime(); t += step) {
          const time = new Date(t);
          // cheap tests first: bearing and height from the moon position alone
          const hz = A.Moon.topocentricPosition(new A.JulianDay(time), c, false).hz;
          const bearing = ((hz.az / Astro.RAD) + 180 + 360) % 360;
          const off = Astro.bearingDiff(bearing, f.bearing);
          if (off > f.tolerance) continue;
          const p = Astro.at(time, c);
          if (p.apparentAltitude < f.minAlt || p.apparentAltitude > f.maxAlt) continue;
          if (sunLimit !== null && p.sunAltitude > sunLimit) continue;
          if (100 * p.illuminated < f.minLit) continue;
          if (!hit) hit = { first: time, last: time, best: p, off };
          hit.last = time;
          if (off < hit.off) { hit.best = p; hit.off = off; }
        }
        if (hit) this.results.push(hit);
        this.progress = day + 1;
        if (day % 7 === 6) {
          await new Promise(r => setTimeout(r)); // let the page breathe
          if (run !== this.run) return;           // a newer search (or a location change) took over
        }
      }
      if (run === this.run) this.running = false;
    }
  }
};
