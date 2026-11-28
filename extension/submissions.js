(() => {
  const { tr, element, status, setStatus, problemPage, parsePage } = CFPro;
  const route = location.pathname.replace(/\/page\/\d+\/?$|\/$/g, "");
  if (!/^\/(?:submissions\/[\w.-]+|(?:contest|gym|group\/[\w-]+\/contest|edu\/course\/\d+\/lesson\/\d+\/\d+\/practice\/contest)\/\d+\/my)$/.test(route)) return;

  const tableSelector = "#pageContent table.status-frame-datatable";
  const table = document.querySelector(tableSelector);
  if (!table) return;
  const form = element("div", "cfpro cfpro-submission-controls");
  const toggle = element("input");
  toggle.type = "checkbox";
  toggle.autocomplete = "off";
  const label = element("label");
  label.append(toggle, tr("Группировать по задачам", "Group by problem"));
  const message = status();
  form.append(label, message);
  const wrapper = table.closest(".datatable") || table;
  wrapper.before(form);
  const grouped = table.cloneNode(false);
  grouped.removeAttribute("id");
  grouped.hidden = true;
  table.after(grouped);
  const pagination = [...document.querySelectorAll("#pageContent .pagination")];
  let request;

  function pageNumber(url) {
    const path = url.pathname.replace(/\/$/, "");
    if (path === route) return Number(url.searchParams.get("page") || 1);
    const suffix = path.slice(route.length);
    return path.startsWith(route) && /^\/page\/\d+$/.test(suffix) ? Number(suffix.slice(6)) : null;
  }

  async function load(signal) {
    const submissions = new Map();
    const current = new URL(location.href);
    const pages = new Map();
    const visited = new Set();
    pages.set(pageNumber(current), current);
    function readPage(root, url) {
      const source = root.querySelector(tableSelector);
      if (!source) throw new Error("Missing submissions table");
      for (const row of source.querySelectorAll("tr[data-submission-id]")) {
        const id = Number(row.dataset.submissionId);
        const verdict = row.querySelector(".submissionVerdictWrapper, .status-verdict-cell");
        if (!id || !verdict) continue;
        for (const link of row.querySelectorAll("a[href]")) {
          const target = new URL(link.getAttribute("href"), url);
          const problem = target.origin === current.origin && problemPage(target.pathname);
          if (!problem) continue;
          const code = verdict.getAttribute("submissionverdict") || verdict.querySelector("[submissionverdict]")?.getAttribute("submissionverdict");
          submissions.set(id, {
            problem: problem.id, row, roundPath: problem.roundPath,
            accepted: code === "OK" || Boolean(verdict.querySelector(".verdict-accepted")) ||
              verdict.matches(".verdict-accepted") || /^(Accepted|Полное решение)$/i.test(verdict.textContent.trim()),
            pending: ["TESTING", "SUBMITTED"].includes(code) || Boolean(verdict.querySelector(".verdict-waiting"))
          });
          break;
        }
      }
      for (const link of root.querySelectorAll("#pageContent .pagination a[href]")) {
        const target = new URL(link.getAttribute("href"), url);
        const number = pageNumber(target);
        if (target.origin !== current.origin || !Number.isSafeInteger(number) || number < 1 || pages.has(number)) continue;
        for (const [key, value] of current.searchParams) {
          if (key !== "page" && !target.searchParams.has(key)) target.searchParams.set(key, value);
        }
        pages.set(number, target);
      }
    }
    readPage(document, current);
    visited.add(pageNumber(current));
    for (const [number, url] of pages) {
      if (visited.has(number)) continue;
      setStatus(message, tr(`Загрузка посылок, страниц обработано: ${visited.size}…`,
        `Loading submissions, pages read: ${visited.size}…`));
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error("Could not load submissions");
      readPage(parsePage(await response.text()), url);
      visited.add(number);
    }
    return submissions;
  }

  function render(submissions) {
    const groups = new Map();
    for (const [id, submission] of [...submissions].sort(([a], [b]) => a - b)) {
      let group = groups.get(submission.problem);
      if (!group) {
        group = { attempts: 0, result: null };
        groups.set(submission.problem, group);
      }
      group.latestId = id;
      if (group.result?.accepted) continue;
      group.attempts++;
      if (!submission.pending || !group.result || group.result.pending) group.result = submission;
    }

    const body = document.createElement("tbody");
    const heading = table.querySelector("tr:has(th)").cloneNode(true);
    const attemptsHeader = element("th", "top right", tr("Попыток", "Attempts"));
    heading.lastElementChild.classList.remove("right");
    heading.append(attemptsHeader);
    body.append(heading);
    const ordered = [...groups.values()].sort((a, b) => b.latestId - a.latestId);
    for (const [index, { result, attempts }] of ordered.entries()) {
      const row = result.row.cloneNode(true);
      row.lastElementChild.classList.remove("right");
      row.insertCell().textContent = attempts;
      row.lastElementChild.className = "right";
      for (const cell of row.cells) cell.classList.toggle("dark", index % 2 === 0);
      const source = row.querySelector("a.view-source");
      if (source && /#(?:$|\?)/.test(source.getAttribute("href") || "#")) {
        source.href = CFPro.siteUrl(result.roundPath + "/submission/" + row.dataset.submissionId).href;
        source.classList.remove("view-source");
      }
      body.append(row);
    }
    if (!ordered.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = heading.cells.length;
      cell.textContent = tr("Посылок пока нет.", "No submissions yet.");
    }
    grouped.replaceChildren(body);
  }

  toggle.checked = false;
  toggle.addEventListener("change", async () => {
    request?.abort();
    grouped.hidden = true;
    table.classList.remove("cfpro-submissions-hidden");
    pagination.forEach(node => node.classList.remove("cfpro-submissions-hidden"));
    setStatus(message, "");
    if (!toggle.checked) return;
    const controller = new AbortController();
    request = controller;
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
      const submissions = await load(signal);
      if (controller.signal.aborted) return;
      render(submissions);
      grouped.hidden = false;
      table.classList.add("cfpro-submissions-hidden");
      pagination.forEach(node => node.classList.add("cfpro-submissions-hidden"));
      setStatus(message, "");
    } catch {
      if (controller.signal.aborted) return;
      toggle.checked = false;
      setStatus(message, tr("Не удалось загрузить все посылки. Включите группировку ещё раз.",
        "Could not load all submissions. Turn grouping on again to retry."), true);
    }
  });
})();
