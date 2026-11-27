(() => {
  const route = location.pathname.match(/^(\/(?:contest|gym|group\/[\w-]+\/contest|edu\/course\/\d+\/lesson\/\d+\/\d+\/practice\/contest)\/\d+)(\/problems)?\/?$/);
  if (!route) return;
  const ru = /^ru\b/i.test(new URL(location.href).searchParams.get("locale") || document.documentElement.lang);
  if (!route[2]) {
    const allProblems = [...document.querySelectorAll("#pageContent a[href]")].find(link =>
      link.origin === location.origin && link.pathname.replace(/\/$/, "") === route[1] + "/problems");
    if (!allProblems) return;
    const url = new URL(allProblems.href);
    for (const [key, value] of new URL(location.href).searchParams) {
      if (!url.searchParams.has(key)) url.searchParams.set(key, value);
    }
    url.hash = "cfpro-pdf";
    const link = document.createElement("a");
    link.className = "cfpro-pdf-link";
    link.href = url.href;
    link.target = "_blank";
    link.rel = "noopener";
    link.textContent = ru ? "Экспорт в PDF" : "Export to PDF";
    allProblems.after(link);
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
