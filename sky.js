// SkyComponent: the moon picture (phase + tilt) and the today/tomorrow altitude chart (d3).
const SkyComponent = {
  template: `
  <div>
    <div id="moon"></div>
    <div class="phase">{{ phaseText }} ({{ (100 * illuminated).toFixed(1) }}%)</div>
    <div id="horizon"></div>
  </div>`,
  props: ["now", "angle", "illuminated", "waxing", "times", "current"],
  data() {
    const margin = { top: 20, left: 20, right: 20, bottom: 20 };
    const moonFull = { width: 200, height: 200 };
    const moon = { radius: (moonFull.width - margin.left - margin.right) / 2 };
    const horizonFull = { width: 900, height: 200 };
    return {
      margin,
      moonFull,
      moon,
      horizonFull,
      horizonInner: { width: 0, height: horizonFull.height - margin.top - margin.bottom },
      horizon: { radius: 10 }
    };
  },
  mounted() {
    this.moonSvg = d3.select("#moon").append("svg")
      .attr("width", this.moonFull.width).attr("height", this.moonFull.height)
      .append("g").attr("transform", `translate(${this.margin.left},${this.margin.top})`)
      .append("g");

    this.moonSvg.append("clipPath").attr("id", "outer-clip")
      .append("circle").attr("r", this.moon.radius).attr("cx", this.moon.radius).attr("cy", this.moon.radius);

    const filter = this.moonSvg.append("defs").append("filter").attr("id", "glow")
      .attr("x", "-50%").attr("y", "-50%").attr("width", "200%").attr("height", "200%");
    filter.append("feGaussianBlur").attr("stdDeviation", 1).attr("result", "moonDark");
    filter.append("feGaussianBlur").attr("stdDeviation", 12).attr("result", "moonShine");
    const feMerge = filter.append("feMerge");
    feMerge.append("feMergeNode").attr("in", "moonDark");
    feMerge.append("feMergeNode").attr("in", "moonShine");
    feMerge.append("feMergeNode").attr("in", "SourceGraphic");

    this.horizonRoot = d3.select("#horizon").append("svg").attr("height", this.horizonFull.height);
    this.horizonSvg = this.horizonRoot.append("g")
      .attr("transform", `translate(${this.margin.left},${this.margin.top + this.horizonInner.height / 2})`);

    this.resize = () => {
      const available = this.$el.clientWidth || this.horizonFull.width;
      this.horizonFull.width = Math.max(320, Math.min(900, available));
      this.horizonInner.width = this.horizonFull.width - this.margin.left - this.margin.right;
      this.horizonRoot.attr("width", this.horizonFull.width);
      this.draw();
    };
    window.addEventListener("resize", this.resize);
    this.resize();
  },
  unmounted() {
    window.removeEventListener("resize", this.resize);
  },
  watch: {
    now() { this.draw(); }
  },
  computed: {
    phaseText() {
      const index = this.waxing ? this.illuminated / 2 : (2 - this.illuminated) / 2;
      return [
        { index: 0.01, text: "New Moon" },
        { index: 0.249, text: "Waxing Crescent" },
        { index: 0.251, text: "First Quarter" },
        { index: 0.499, text: "Waxing Gibbous" },
        { index: 0.501, text: "Full Moon" },
        { index: 0.749, text: "Waning Gibbous" },
        { index: 0.751, text: "Last Quarter" },
        { index: 0.99, text: "Waning Crescent" },
        { index: 1.01, text: "New Moon" }
      ].find(name => index < name.index).text;
    },
    // 0.5..1: the drawing only needs how much is lit; the tilt (angle) puts the bright side the right way round.
    phase() {
      return 1 - this.illuminated / 2;
    }
  },
  methods: {
    sweeps(radius, phase) {
      const lit = [`M ${radius} 0`], dark = [`M ${radius} 0`];
      lit.push(`a ${radius * (phase <= 0.5 ? 4 * Math.abs(phase - 0.25) : 1)}, ${radius} 0 0 ${phase <= 0.25 ? 1 : 0} 0,${2 * radius}`);
      lit.push(`a ${radius * (phase <= 0.5 ? 1 : 4 * Math.abs(phase - 0.75))}, ${radius} 0 0 ${phase <= 0.75 ? 0 : 1} 0,${-2 * radius}`);
      dark.push(`a ${radius * (phase <= 0.5 ? 1 : 4 * Math.abs(phase - 0.75))},${radius} 0 0 ${phase > 0.5 && phase <= 0.75 ? 1 : 0} 0,${2 * radius}`);
      dark.push(`a ${radius * (phase <= 0.5 ? 4 * Math.abs(phase - 0.25) : 1)},${radius} 0 0 ${phase >= 0.25 && phase < 0.5 ? 1 : 0} 0,${-2 * radius}`);
      return { lit, dark };
    },
    draw() {
      if (!this.moonSvg || !this.horizonInner.width) return;
      const moonSweeps = this.sweeps(this.moon.radius, this.phase);
      const tinySweeps = this.sweeps(this.horizon.radius, this.phase);

      this.moonSvg.attr("transform", `rotate(${this.angle} ${this.moon.radius}, ${this.moon.radius})`);
      this.moonSvg.selectAll(".moonborder").data([1])
        .join(enter => enter.append("circle").attr("class", "moonborder")
          .attr("r", this.moon.radius).attr("cx", this.moon.radius).attr("cy", this.moon.radius));
      this.moonSvg.selectAll(".moonlit").data([1])
        .join(enter => enter.append("path").attr("class", "moonlit").attr("clip-path", "url(#outer-clip)"))
        .attr("d", moonSweeps.lit.join(" "));
      this.moonSvg.selectAll(".moondark").data([1])
        .join(enter => enter.append("path").attr("class", "moondark").attr("clip-path", "url(#outer-clip)"))
        .attr("d", moonSweeps.dark.join(" "))
        .style("filter", "url(#glow)");

      const detail = this.times.detail;
      const x = d3.scaleTime().domain([detail[0].time, detail[detail.length - 1].time]).range([0, this.horizonInner.width]);
      const y = d3.scaleLinear().domain([-this.times.absAlt, this.times.absAlt])
        .range([this.horizonInner.height / 2, this.horizonInner.height / -2]);
      const ticks = Math.max(3, Math.floor(this.horizonInner.width / 90));
      const events = [...this.times.rise, ...this.times.set];

      this.horizonSvg.selectAll(".axis").data([1])
        .join(enter => enter.append("g").attr("class", "axis"))
        .call(d3.axisBottom(x).ticks(ticks));
      this.horizonSvg.selectAll(".axislabel").data(["horizon"])
        .join(enter => enter.append("text").attr("class", "axislabel").attr("dy", -2).text(d => d));
      this.horizonSvg.selectAll(".risePath").data([detail])
        .join(enter => enter.append("path").attr("class", "risePath"))
        .attr("d", d3.line().x(d => x(d.time)).y(d => y(d.position.alt)));

      this.horizonSvg.selectAll(".cardinal").data(events)
        .join(enter => enter.append("text").attr("class", "cardinal")
          .call(t => t.append("tspan").attr("class", "cardinaltime").attr("dy", "1em"))
          .call(t => t.append("tspan").attr("class", "cardinalposition").attr("dy", "1em")))
        .attr("y", this.horizonInner.height / -4);
      this.horizonSvg.selectAll(".cardinaltime").data(events)
        .text(d => hm(d.time)).attr("x", d => x(d.time));
      this.horizonSvg.selectAll(".cardinalposition").data(events)
        .text(d => Astro.cardinal(d.bearing)).attr("x", d => x(d.time));

      const nowX = x(this.now), nowY = y(this.current.hz.alt);
      const tiny = `translate(${nowX - this.horizon.radius},${nowY - this.horizon.radius}),rotate(${this.angle},${this.horizon.radius},${this.horizon.radius})`;
      this.horizonSvg.selectAll(".tinydark").data([1])
        .join(enter => enter.append("path").attr("class", "tinydark"))
        .attr("d", tinySweeps.dark.join(" ")).attr("transform", tiny);
      this.horizonSvg.selectAll(".tinylit").data([1])
        .join(enter => enter.append("path").attr("class", "tinylit"))
        .attr("d", tinySweeps.lit.join(" ")).attr("transform", tiny);
      this.horizonSvg.selectAll(".tinycardinal").data([this.current])
        .join(enter => enter.append("text").attr("class", "tinycardinal"))
        .text(d => Astro.cardinal(d.bearing))
        .attr("x", nowX).attr("y", nowY + 2 * this.horizon.radius);
    }
  }
};
