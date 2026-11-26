(() => {
  const { tr, element, button, status, setStatus } = CFPro;
  const handle = location.pathname.match(/^\/profile\/([\w.-]+)\/?$/)?.[1];
  const content = document.getElementById("pageContent");
  if (!handle || !content) return;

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

  const pageSize = 1000;
  const ratingColors = [
    [4000, "tourist"], [3000, "legendary"], [2400, "red"], [2100, "orange"],
    [1900, "violet"], [1600, "blue"], [1400, "cyan"], [1200, "green"], [0, "gray"]
  ];
  const number = new Intl.NumberFormat(tr("ru", "en"));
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
    const solved = new Map();
    let from = 1;

    try {
      while (true) {
        const page = await getPage(from);
        for (const submission of page) addSolvedProblem(solved, submission);
        if (page.length < pageSize) break;
        from += page.length;
        setStatus(message, tr(`Проверено отправок: ${number.format(from - 1)}…`, `Submissions checked: ${number.format(from - 1)}…`));
        await delay(2100);
      }
      render(solved);
    } catch {
      setStatus(message, tr("Не удалось загрузить статистику из Codeforces.", "Could not load statistics from Codeforces."), true);
      retry.hidden = false;
    }
  }

  function render(solved) {
    if (!solved.size) {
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
    setStatus(message, tr(`Всего решено: ${number.format(solved.size)}`, `Total solved: ${number.format(solved.size)}`));
    body.append(
      ratingChart(byRating),
      tagChart(byTag)
    );
  }

  function ratingChart(entries) {
    const section = element("div", "cfpro-chart");
    const title = element("h3", "cfpro-chart-title", tr("По рейтингу задач", "By problem rating"));
    title.id = "cfpro-rating-chart-title";
    section.append(title);
    if (!entries.length) {
      section.append(element("p", "cfpro-status", tr("Пока нет решённых задач с рейтингом.", "No rated problems solved yet.")));
      return section;
    }

    const viewport = element("div", "cfpro-rating-scroll");
    viewport.tabIndex = 0;
    viewport.setAttribute("role", "region");
    viewport.setAttribute("aria-labelledby", title.id);
    const list = element("ul", "cfpro-rating-columns");
    list.setAttribute("role", "list");
    const max = Math.max(...entries.map(([, count]) => count));

    for (const [rating, count] of entries) {
      const color = rating >= 800 && rating <= 1100 ? "light-gray" : ratingColors.find(([minimum]) => rating >= minimum)[1];
      const column = element("li", `cfpro-rating-column cfpro-rank-${color}`);
      column.style.setProperty("--cfpro-column-height", `${count / max * 100}%`);
      const label = element("span", "cfpro-rating-label", rating);
      const track = element("span", "cfpro-column-track");
      const fill = element("span", "cfpro-column-fill");
      fill.setAttribute("aria-hidden", "true");
      track.append(fill, element("span", "cfpro-count", number.format(count)));
      column.append(label, track);
      list.append(column);
    }

    viewport.append(list);
    section.append(viewport);
    return section;
  }

  function tagChart(entries) {
    const visible = 10;
    const section = element("div", "cfpro-chart");
    section.append(element("h3", "cfpro-chart-title", tr("По тегам", "By tag")));
    if (!entries.length) {
      section.append(element("p", "cfpro-status", tr("У решённых задач нет тегов.", "The solved problems have no tags.")));
      return section;
    }

    const max = Math.max(...entries.map(([, count]) => count));
    const colors = ["#0876dd", "#dc3d56", "#008766", "#8845dc", "#ca5700", "#00829d", "#ce3087", "#548000", "#5456d9", "#a76b00"];
    function bars(rows, offset = 0) {
      const list = element("ul", "cfpro-bars");
      list.setAttribute("role", "list");
      for (const [index, [label, count]] of rows.entries()) {
        const item = element("li", "cfpro-bar-row");
        const track = element("span", "cfpro-track");
        track.setAttribute("aria-hidden", "true");
        const fill = element("span", "cfpro-fill");
        fill.style.backgroundColor = colors[(offset + index) % colors.length];
        fill.style.width = `${count / max * 100}%`;
        track.append(fill);
        const tagLabel = label === "constructive algorithms" ? "constructive" : label;
        item.append(element("span", "cfpro-bar-label", tagLabel), track, element("span", "cfpro-count", number.format(count)));
        list.append(item);
      }
      return list;
    }

    section.append(bars(entries.slice(0, visible)));
    if (entries.length > visible) {
      const more = element("details", "cfpro-more");
      const remaining = number.format(entries.length - visible);
      more.append(element("summary", "", tr(`Остальные теги (${remaining})`, `Other tags (${remaining})`)), bars(entries.slice(visible), visible));
      section.append(more);
    }
    return section;
  }

  retry.addEventListener("click", load);
  load();
})();

function addSolvedProblem(solved, submission) {
  const problem = submission.problem;
  if (submission.verdict !== "OK" || !problem?.index) return;
  const contest = problem.contestId ?? submission.contestId;
  const key = JSON.stringify([contest ?? problem.problemsetName ?? problem.name, problem.index]);
  const existing = solved.get(key) || { rating: null, tags: new Set() };
  if (existing.rating === null && Number.isInteger(problem.rating) && problem.rating >= 0) existing.rating = problem.rating;
  for (const tag of problem.tags || []) {
    if (tag) existing.tags.add(tag);
  }
  solved.set(key, existing);
}
