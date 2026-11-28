(() => {
  const { tr, element, button, status, setStatus } = CFPro;
  const handle = location.pathname.match(/^\/profile\/([\w.-]+)\/?$/)?.[1];
  const content = document.getElementById("pageContent");
  if (!content) return;
  const savedPanel = CFPro.addSavedProblemsTab(content, handle);
  if (!handle) return;

  const panel = element("section", "cfpro cfpro-panel cfpro-profile");
  const heading = element("h2", "cfpro-panel-title", tr("Решённые задачи", "Solved problems"));
  heading.id = "cfpro-stats-heading";
  panel.setAttribute("aria-labelledby", heading.id);
  const body = element("div", "cfpro-panel-body");
  const message = status();
  const retry = button(tr("Повторить", "Retry"));
  retry.hidden = true;
  body.append(message, retry);
  panel.append(heading, body);
  content.append(panel);
  if (savedPanel) panel.after(savedPanel);

  const pageSize = 1000;
  const ratingColors = [
    [4000, "#be576f"], [3000, "#de6d80"], [2600, "#ef8997"], [2400, "#f4a2ac"],
    [2300, "#f3ad5e"], [2100, "#f6c17b"], [1900, "#c692e0"],
    [1600, "#8aa3e7"], [1400, "#76cdc1"], [1200, "#9bd187"], [0, "#bfc6cd"]
  ];
  const tagColors = [
    "#77ade8", "#ed91ad", "#78c9b0", "#bc98e5", "#f2b479", "#77c9da", "#e393c0", "#b3cd70", "#9fa4e6", "#ebcd69",
    "#a9bac9", "#dbaa9e", "#a4cdb4", "#9399c8", "#d7b58c", "#92babd", "#c8a5b5", "#cad68e", "#9cbad6", "#dfab83"
  ];
  const number = new Intl.NumberFormat(tr("ru", "en"));
  const percent = new Intl.NumberFormat(tr("ru", "en"), { style: "percent", maximumFractionDigits: 1 });
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

  async function getPage(from) {
    const url = new URL("/api/user.status", location.origin);
    url.search = new URLSearchParams({ handle, from, count: pageSize });

    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(url, { signal: AbortSignal.timeout(25000) });
      const payload = await response.json().catch(() => null);
      if (response.ok && payload?.status === "OK" && Array.isArray(payload.result)) return payload.result;
      if (attempt === 0 && (response.status === 429 || /limit exceeded/i.test(payload?.comment || ""))) {
        await delay(2200);
        continue;
      }
      throw new Error("Could not load submission history");
    }
  }

  async function load() {
    retry.hidden = true;
    setStatus(message, tr("Загрузка истории отправок…", "Loading submission history…"));
    const problems = new Map();
    let from = 1;

    try {
      while (true) {
        const page = await getPage(from);
        for (const submission of page) recordSubmission(problems, submission);
        if (page.length < pageSize) break;
        from += page.length;
        setStatus(message, tr(`Проверено отправок: ${number.format(from - 1)}…`, `Submissions checked: ${number.format(from - 1)}…`));
        await delay(2100);
      }
      const all = [...problems.values()];
      const solved = all.filter(problem => problem.solved);
      render(solved);
      problemList(tr("10 самых сложных решённых задач", "10 hardest solved problems"),
        solved.filter(problem => problem.rating !== null).sort((a, b) => b.rating - a.rating).slice(0, 10),
        tr("Нет решённых задач с рейтингом.", "No rated problems solved."));
      problemList(tr("Нерешённые задачи", "Unsolved problems"), all.filter(problem => !problem.solved),
        tr("Все задачи с посылками решены.", "No unsolved problems with submissions."), true);
    } catch {
      setStatus(message, tr("Не удалось загрузить статистику из Codeforces.", "Could not load statistics from Codeforces."), true);
      retry.hidden = false;
    }
  }

  function problemList(title, problems, empty, collapsible = false) {
    const { details: section, body } = collapsible ? CFPro.disclosure(title) : {
      details: element("section", "cfpro-panel"),
      body: element("div", "cfpro-panel-body")
    };
    section.classList.add("cfpro", "cfpro-profile");
    if (!collapsible) section.append(element("h2", "cfpro-panel-title", title), body);
    if (problems.length) {
      const list = element("ol", "cfpro-problem-list");
      for (const problem of problems) {
        const row = element("li");
        const label = [problem.contest, problem.index].join("") + " — " + problem.name;
        if (problem.path) {
          const link = element("a", "", label);
          link.href = CFPro.siteUrl(problem.path).href;
          row.append(link);
        } else row.append(label);
        if (problem.rating !== null) row.append(element("small", "", "★ " + problem.rating));
        list.append(row);
      }
      body.append(list);
    } else body.append(element("p", "cfpro-status", empty));
    if (savedPanel && !collapsible) savedPanel.before(section);
    else content.append(section);
  }

  function render(solved) {
    if (!solved.length) {
      setStatus(message, tr("Решённых задач пока нет.", "No solved problems yet."));
      return;
    }

    const ratings = new Map();
    const tags = new Map();
    for (const { rating, tags: problemTags } of solved.values()) {
      if (rating !== null) ratings.set(rating, (ratings.get(rating) || 0) + 1);
      for (const tag of problemTags) tags.set(tag, (tags.get(tag) || 0) + 1);
    }

    const byRating = [...ratings].sort(([a], [b]) => a - b);
    const byTag = [...tags].sort(([a, ac], [b, bc]) => bc - ac || a.localeCompare(b));
    setStatus(message, tr(`Всего решено: ${number.format(solved.length)}`, `Total solved: ${number.format(solved.length)}`));
    body.append(
      ratingChart(byRating),
      tagChart(byTag)
    );
  }

  function chartSection(titleText, titleId, entries, bars, byRating = false) {
    const section = element("section", "cfpro-chart");
    const header = element("div", "cfpro-chart-header");
    const title = element("h3", "cfpro-chart-title", titleText);
    title.id = titleId;
    section.setAttribute("aria-labelledby", titleId);
    header.append(title);
    section.append(header);
    if (!entries.length) {
      section.append(element("p", "cfpro-status", byRating
        ? tr("Пока нет решённых задач с рейтингом.", "No rated problems solved yet.")
        : tr("У решённых задач нет тегов.", "The solved problems have no tags.")));
      return section;
    }
    const controls = element("div", "cfpro-chart-controls");
    const mode = element("select");
    mode.setAttribute("aria-label", tr(`Вид диаграммы «${titleText}»`, `${titleText} chart type`));
    mode.append(new Option(tr("Столбчатая", "Bar"), "bar"), new Option(tr("Круговая", "Pie"), "pie"));
    const show800 = element("input");
    show800.type = "checkbox";
    show800.checked = true;
    if (byRating) {
      const filter = element("label", "cfpro-rating-filter");
      const fullLabel = tr("Показывать рейтинг 800", "Show rating 800");
      show800.setAttribute("aria-label", fullLabel);
      filter.title = fullLabel;
      filter.append(show800, element("span", "cfpro-filter-label", fullLabel),
        element("span", "cfpro-filter-short", tr("Рейтинг 800", "Rating 800")));
      controls.append(filter);
    }
    controls.append(mode);
    header.append(controls);
    const chart = element("div");
    section.append(chart);
    function redraw() {
      const visible = show800.checked ? entries : entries.filter(({ label }) => label !== 800);
      chart.replaceChildren(!visible.length
        ? element("p", "cfpro-status", tr("Нет задач с выбранными рейтингами.", "No problems with the selected ratings."))
        : mode.value === "pie" ? pieChart(visible, titleText, byRating) : bars(visible, title));
    }
    controls.addEventListener("change", redraw);
    redraw();
    return section;
  }

  function pieChart(entries, title, byRating) {
    const selected = [...entries].sort((a, b) => b.count - a.count).slice(0, 12);
    function svg(tag, attrs) {
      const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      return node;
    }
    const pie = element("div", "cfpro-pie");
    const disc = svg("svg", { class: "cfpro-pie-disc", viewBox: "-101 -101 202 202", "aria-hidden": "true" });
    const legend = element("ul", "cfpro-pie-legend");
    legend.setAttribute("role", "list");
    legend.setAttribute("aria-label", tr(`Данные диаграммы «${title}»`, `${title} chart data`));
    if (selected.length > 8) legend.tabIndex = 0;
    const total = selected.reduce((sum, { count }) => sum + count, 0);
    let start = -Math.PI / 2;
    selected.forEach(({ label, count, color }) => {
      const share = count / total;
      const end = start + 2 * Math.PI * share;
      const point = angle => [100 * Math.cos(angle), 100 * Math.sin(angle)].join(" ");
      disc.append(selected.length === 1 ? svg("circle", { r: 100, fill: color }) :
        svg("path", { d: `M0 0 L${point(start)} A100 100 0 ${share > .5 ? 1 : 0} 1 ${point(end)} Z`,
          fill: color, stroke: "white", "stroke-width": 1 }));
      start = end;
      const item = element("li");
      const swatch = element("span", "cfpro-pie-swatch");
      swatch.style.background = color;
      swatch.setAttribute("aria-hidden", "true");
      item.append(swatch, element("span", "cfpro-pie-label", label),
        element("span", "cfpro-count", number.format(count)),
        element("span", "cfpro-pie-share", percent.format(share)));
      legend.append(item);
    });
    pie.append(disc, legend);
    if (entries.length > selected.length) pie.append(element("small", "cfpro-pie-caption",
      byRating ? tr("Доли среди 12 самых частых рейтингов", "Shares among the 12 most frequent ratings")
        : tr("Доли среди 12 самых частых тегов", "Shares among the 12 most frequent tags")));
    return pie;
  }

  function ratingChart(entries) {
    const data = entries.map(([label, count]) => ({ label, count, color: ratingColors.find(([minimum]) => label >= minimum)[1] }));
    return chartSection(tr("По рейтингу задач", "By problem rating"), "cfpro-rating-chart-title", data, ratingBars, true);
  }

  function ratingBars(entries, title) {
    const plot = element("div", "cfpro-rating-plot");
    const viewport = element("div", "cfpro-rating-scroll");
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-labelledby", title.id);
    const list = element("ul", "cfpro-rating-columns");
    list.setAttribute("role", "list");
    const max = Math.max(...entries.map(({ count }) => count));
    const roughStep = max / 6;
    const power = 10 ** Math.floor(Math.log10(roughStep));
    const step = Math.ceil([1, 2, 2.5, 5, 10].find(n => n * power >= roughStep) * power);
    const ceiling = Math.ceil(max / step) * step;
    const intervals = Math.round(ceiling / step);
    const axis = element("div", "cfpro-rating-axis");
    axis.setAttribute("aria-hidden", "true");
    for (let tick = intervals; tick >= 0; tick--) {
      axis.append(element("span", "", number.format(tick * step)));
    }
    list.style.setProperty("--cfpro-grid-step", `${100 / intervals}%`);

    for (const { label: rating, count, color } of entries) {
      const column = element("li", "cfpro-rating-column");
      column.style.setProperty("--cfpro-column-height", `${count / ceiling * 100}%`);
      column.style.setProperty("--cfpro-series-color", color);
      const label = element("span", "cfpro-rating-label", rating);
      const track = element("span", "cfpro-column-track");
      const fill = element("span", "cfpro-column-fill");
      fill.setAttribute("aria-hidden", "true");
      track.append(fill, element("span", "cfpro-count", number.format(count)));
      column.append(label, track);
      list.append(column);
    }

    viewport.append(list);
    plot.append(axis, viewport);
    return plot;
  }

  function tagChart(entries) {
    const data = entries.map(([label, count], index) => ({
      label: label === "constructive algorithms" ? "constructive" : label,
      count,
      color: tagColors[index % tagColors.length]
    }));
    return chartSection(tr("По тегам", "By tag"), "cfpro-tag-chart-title", data, tagBars);
  }

  function tagBars(entries) {
    const section = element("div");
    const visible = 10;
    const max = Math.max(...entries.map(({ count }) => count));
    function bars(rows) {
      const list = element("ul", "cfpro-bars");
      list.setAttribute("role", "list");
      for (const { label, count, color } of rows) {
        const item = element("li", "cfpro-bar-row");
        const track = element("span", "cfpro-track");
        track.setAttribute("aria-hidden", "true");
        const fill = element("span", "cfpro-fill");
        fill.style.setProperty("--cfpro-series-color", color);
        fill.style.width = `${count / max * 100}%`;
        track.append(fill);
        item.append(element("span", "cfpro-bar-label", label), track, element("span", "cfpro-count", number.format(count)));
        list.append(item);
      }
      return list;
    }

    section.append(bars(entries.slice(0, visible)));
    if (entries.length > visible) {
      const more = element("details", "cfpro-more");
      const remaining = number.format(entries.length - visible);
      more.append(element("summary", "", tr(`Остальные теги (${remaining})`, `Other tags (${remaining})`)), bars(entries.slice(visible)));
      section.append(more);
    }
    return section;
  }

  function recordSubmission(problems, submission) {
    const problem = submission.problem;
    if (!problem?.index) return;
    const contest = problem.contestId ?? submission.contestId;
    const key = JSON.stringify([problem.problemsetName || null, contest ?? (problem.problemsetName ? null : problem.name), problem.index]);
    let existing = problems.get(key);
    if (!existing) {
      const index = encodeURIComponent(problem.index);
      let path = null;
      if (problem.problemsetName) path = `/problemsets/${encodeURIComponent(problem.problemsetName)}/problem/${contest == null ? "" : contest + "/"}${index}`;
      else if (contest != null) path = `/${contest >= 100000 ? "gym" : "contest"}/${contest}/problem/${index}`;
      existing = { contest, index: problem.index, name: problem.name || "", path, solved: false, rating: null, tags: new Set() };
      problems.set(key, existing);
    }
    if (submission.verdict === "OK") existing.solved = true;
    if (existing.rating === null && Number.isInteger(problem.rating) && problem.rating >= 0) existing.rating = problem.rating;
    for (const tag of problem.tags || []) {
      if (tag) existing.tags.add(tag);
    }
  }

  retry.addEventListener("click", load);
  load();
})();
