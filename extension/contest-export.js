(() => {
  const route = location.pathname.match(/^(\/(?:contest|gym|group\/[\w-]+\/contest|edu\/course\/\d+\/lesson\/\d+\/\d+\/practice\/contest)\/\d+)(\/problems)?\/?$/);
  if (!route) return;
  const ru = /^ru\b/i.test(new URL(location.href).searchParams.get("locale") || document.documentElement.lang);
  if (!route[2]) {
    const table = document.querySelector("#pageContent table.problems");
    if (!table) return;
    const url = new URL(location.href);
    url.pathname = route[1] + "/problems";
    url.hash = "cfpro-pdf";
    const actions = document.createElement("form");
    actions.className = "cfpro-contest-actions";
    const button = document.createElement("input");
    button.type = "submit";
    button.value = ru ? "Экспорт в PDF" : "Export to PDF";
    actions.append(button);
    actions.addEventListener("submit", event => {
      event.preventDefault();
      window.open(url.href, "_blank", "noopener");
    });
    (table.closest(".datatable") || table.closest(".roundbox") || table).after(actions);
    return;
  }
  if (location.hash !== "#cfpro-pdf") return;
  const statements = [...document.querySelectorAll(".problem-statement")];
  if (!statements.length) return;
  async function saveContest() {
    try {
      for (const img of document.querySelectorAll(".problem-statement img")) img.loading = "eager";
      await Promise.allSettled([...document.querySelectorAll(".problem-statement img")].map(img => img.decode()));
      await document.fonts.ready;
      let pdf;
      for (const statement of statements) {
        const copy = statement.cloneNode(true);
        copy.querySelectorAll("script, .MathJax_Preview, .MJX_Assistive_MathML").forEach(node => node.remove());
        for (const sample of copy.querySelectorAll(".sample-test")) {
          for (const input of sample.querySelectorAll(":scope > .input")) {
            const output = input.nextElementSibling;
            const pair = document.createElement("div");
            pair.className = "cfpro-pdf-example";
            input.before(pair);
            pair.append(input);
            if (output?.matches(".output")) pair.append(output);
          }
        }
        const worker = html2pdf().set({
          margin: 10,
          pagebreak: { mode: ["css"], avoid: [".cfpro-pdf-example", ".sample-test .input", ".sample-test .output", ".test-example-line"] },
          html2canvas: { scale: 1.5, useCORS: true, logging: false },
          jsPDF: { unit: "mm", format: "a4", compress: true }
        });
        let workerWithPdf = worker;
        if (pdf) {
          pdf.addPage();
          workerWithPdf = worker.set({ pdf });
        }
        pdf = await workerWithPdf.from(copy).toPdf().get("pdf");
      }
      pdf.save("Codeforces-" + route[1].split("/").pop() + ".pdf");
    } catch {
      const message = document.createElement("p");
      message.setAttribute("role", "alert");
      message.textContent = ru ? "Не удалось сохранить PDF. Обновите страницу для повторной попытки." : "Could not save the PDF. Reload the page to retry.";
      statements[0].before(message);
    }
  }
  if (document.readyState === "complete") saveContest();
  else window.addEventListener("load", saveContest, { once: true });
})();
