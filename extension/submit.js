CFPro.createQuickSubmit = problem => {
  const { tr, element, button, disclosure, status, setStatus, extension } = CFPro;
  const compilerKey = "lastCompiler";
  const { details, body } = disclosure(tr("Быстрая отправка", "Quick Submit"));
  const submitUrl = new URL(problem.submitPath, location.origin);
  const locale = new URL(location.href).searchParams.get("locale");
  if (locale) submitUrl.searchParams.set("locale", locale);

  const form = element("form", "cfpro-form cfpro-submit-form");
  const compiler = element("select", "cfpro-input");
  compiler.id = "cfpro-compiler";
  compiler.required = true;
  compiler.disabled = true;
  const compilerLabel = element("label", "cfpro-label", tr("Язык", "Language"));
  compilerLabel.htmlFor = compiler.id;
  const language = element("div", "cfpro-submit-language");
  language.append(compilerLabel, compiler);

  const source = element("textarea", "cfpro-input cfpro-source");
  source.id = "cfpro-source";
  source.rows = 8;
  source.spellcheck = false;
  const sourceLabel = element("label", "cfpro-label", tr("Исходный код", "Source code"));
  sourceLabel.htmlFor = source.id;
  const editor = element("div", "cfpro-submit-editor");
  editor.append(sourceLabel, source);

  const drop = element("div", "cfpro-drop");
  const fileInput = element("input");
  fileInput.id = "cfpro-source-file";
  fileInput.type = "file";
  fileInput.hidden = true;
  const choose = button(tr("Выбрать файл", "Choose file"));
  const remove = button(tr("Убрать файл", "Remove file"));
  remove.hidden = true;
  const fileLabel = element("span", "cfpro-file-label");
  fileLabel.id = "cfpro-source-file-label";
  fileLabel.setAttribute("aria-live", "polite");
  choose.setAttribute("aria-describedby", fileLabel.id);
  drop.append(fileInput, choose, fileLabel, remove);

  const send = element("input", "submit cfpro-native-submit");
  send.value = tr("Отослать", "Submit");
  send.type = "submit";
  send.disabled = true;
  const retry = button(tr("Загрузить снова", "Try again"));
  retry.hidden = true;
  const actions = element("div", "cfpro-actions");
  actions.append(send, retry);
  const message = status();
  const footer = element("div", "cfpro-form-footer");
  footer.append(actions, message);
  form.append(language, editor, drop, footer);
  body.append(form);

  let selectedFile = null;
  let native = null;
  let loading = false;
  let submitting = false;

  function updateFile(file) {
    selectedFile = file;
    fileInput.value = "";
    fileLabel.textContent = file ? file.name : tr("или перетащите файл сюда", "or drop a file here");
    editor.hidden = Boolean(file);
    source.disabled = Boolean(file);
    remove.hidden = !file;
    drop.classList.toggle("cfpro-has-file", Boolean(file));
  }

  updateFile(null);
  choose.addEventListener("click", () => fileInput.click());
  remove.addEventListener("click", () => {
    updateFile(null);
    choose.focus();
  });
  fileInput.addEventListener("change", () => {
    if (fileInput.files[0]) updateFile(fileInput.files[0]);
  });

  drop.addEventListener("dragover", event => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = submitting ? "none" : "copy";
    drop.classList.toggle("cfpro-dragging", !submitting);
  });
  drop.addEventListener("dragleave", event => {
    if (!drop.contains(event.relatedTarget)) drop.classList.remove("cfpro-dragging");
  });
  drop.addEventListener("drop", event => {
    drop.classList.remove("cfpro-dragging");
    const files = event.dataTransfer.files;
    if (!files.length) return;
    event.preventDefault();
    if (submitting) return;
    if (files.length === 1) updateFile(files[0]);
    else setStatus(message, tr("Выберите один файл с решением.", "Choose one solution file."), true);
  });

  async function load() {
    if (!details.open || native || loading) return;
    loading = true;
    setStatus(message, tr("Загрузка компиляторов…", "Loading compilers…"));
    retry.hidden = true;
    try {
      const [submission, saved] = await Promise.all([
        getSubmissionForm(submitUrl, problem),
        extension.storage.local.get(compilerKey).catch(() => ({}))
      ]);
      for (const option of submission.options) compiler.add(new Option(option.text, option.value));
      if (submission.options.some(option => option.value === saved[compilerKey])) compiler.value = saved[compilerKey];
      else if (submission.defaultCompiler) compiler.value = submission.defaultCompiler;
      native = submission;
      compiler.disabled = false;
      send.disabled = false;
      setStatus(message, "");
    } catch (error) {
      setStatus(message, error instanceof SubmissionError ? error.message : tr("Не удалось загрузить форму Codeforces.", "Could not load the Codeforces submission form."), true);
      retry.hidden = false;
    } finally {
      loading = false;
    }
  }

  details.addEventListener("toggle", load);
  retry.addEventListener("click", load);

  compiler.addEventListener("change", () => {
    extension.storage.local.set({ [compilerKey]: compiler.value }).catch(() => {
      setStatus(message, tr("Не удалось запомнить компилятор.", "Could not remember the compiler."), true);
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!native || submitting) return;
    if (selectedFile ? !selectedFile.size : !source.value.trim()) {
      setStatus(message, tr("Вставьте код или прикрепите непустой файл.", "Paste source code or attach a nonempty file."), true);
      (selectedFile ? choose : source).focus();
      return;
    }

    submitting = true;
    send.disabled = compiler.disabled = choose.disabled = remove.disabled = true;
    source.disabled = true;
    setStatus(message, tr("Отправка решения…", "Submitting solution…"));
    try {
      if (Date.now() - native.loadedAt > 5 * 60 * 1000) native = await getSubmissionForm(submitUrl, problem);
      if (!native.options.some(option => option.value === compiler.value)) {
        throw new SubmissionError(tr("Список компиляторов изменился. Обновите страницу.", "Available compilers changed. Reload the page."));
      }
      const resultUrl = await sendSubmission(native, compiler.value, source.value, selectedFile);
      setStatus(message, tr("Решение отправлено. ", "Solution submitted. "));
      const result = element("a", "", tr("Мои отправки", "My submissions"));
      result.href = resultUrl.href;
      message.append(result);
      extension.storage.local.set({ [compilerKey]: compiler.value }).catch(() => {});
    } catch (error) {
      setStatus(message, error instanceof SubmissionError ? error.message : tr("Не удалось подтвердить отправку. Проверьте список отправок перед повторной попыткой.", "Could not confirm submission. Check your submissions before trying again."), true);
    } finally {
      submitting = false;
      send.disabled = compiler.disabled = choose.disabled = remove.disabled = false;
      source.disabled = Boolean(selectedFile);
    }
  });

  return details;
};

class SubmissionError extends Error {}

async function getSubmissionForm(url, problem) {
  const { tr, parsePage } = CFPro;
  const response = await fetch(url, { credentials: "same-origin", signal: AbortSignal.timeout(20000) });
  const finalUrl = new URL(response.url);
  if (finalUrl.origin !== url.origin) throw new Error("Unexpected submission page origin");
  const page = parsePage(await response.text());
  const languages = page.querySelector('form select[name="programTypeId"]');
  if (finalUrl.pathname === "/enter" || (!languages && page.querySelector('#header a[href^="/enter"]'))) {
    throw new SubmissionError(tr("Войдите в аккаунт Codeforces и повторите попытку.", "Sign in to Codeforces and try again."));
  }
  if (!response.ok || finalUrl.pathname.replace(/\/$/, "") !== url.pathname || !languages) {
    throw new SubmissionError(tr("Codeforces не открыл форму отправки. Проверьте, доступна ли отправка для этой задачи.", "Codeforces did not show a submission form. Check that submissions are open for this problem."));
  }

  const form = languages.closest("form");
  const action = new URL(form.getAttribute("action") || finalUrl.href, finalUrl);
  const fields = new FormData(form);
  const csrf = fields.get("csrf_token") || action.searchParams.get("csrf_token");
  if (action.origin !== url.origin || action.pathname.replace(/\/$/, "") !== url.pathname || !csrf) {
    throw new Error("Unrecognized submission form");
  }
  fields.set("csrf_token", csrf);

  const codeField = form.querySelector('[name="submittedProblemCode"]');
  const indexField = form.querySelector('[name="submittedProblemIndex"]');
  if (!codeField && !indexField) throw new Error("Missing native problem field");
  if (codeField) fields.set(codeField.name, problem.code);
  if (indexField) {
    let index = problem.index;
    if (indexField.tagName === "SELECT") {
      const options = [...indexField.options].filter(option => !option.disabled && option.value);
      index = options.find(option => option.value.toUpperCase() === index)?.value;
      if (!index && problem.index === "0") index = options.find(option => /^(A|A1)$/i.test(option.value))?.value;
      if (!index) throw new SubmissionError(tr("Задача недоступна в форме отправки Codeforces.", "This problem is unavailable in the Codeforces submission form."));
    }
    fields.set(indexField.name, index);
  }

  const options = [...languages.options].filter(option =>
    option.value && !option.disabled && !option.closest("optgroup[disabled]"));
  if (!options.length) throw new Error("No available compilers");
  return {
    action, fields, options, defaultCompiler: languages.value,
    sourceField: form.querySelector('textarea[name="source"]')?.name || "source",
    fileField: form.querySelector('input[type="file"][name]')?.name || "sourceFile",
    loadedAt: Date.now()
  };
}

async function sendSubmission(native, compiler, source, file) {
  const { tr, parsePage } = CFPro;
  const fields = new FormData();
  for (const [key, value] of native.fields) fields.append(key, value);
  fields.set("programTypeId", compiler);
  fields.set(native.sourceField, file ? "" : source);
  if (file) fields.set(native.fileField, file);
  else fields.delete(native.fileField);
  // The site uses a regular URL-encoded POST when no file is attached.
  const body = file ? fields : new URLSearchParams([...fields].filter(([, value]) => typeof value === "string"));
  const response = await fetch(native.action, {
    method: "POST", body, credentials: "same-origin", signal: AbortSignal.timeout(25000)
  });
  const finalUrl = new URL(response.url);
  if (finalUrl.origin !== native.action.origin) throw new Error("Unexpected submission result origin");
  if (finalUrl.pathname === "/enter") {
    throw new SubmissionError(tr("Сессия Codeforces завершилась. Войдите снова.", "Your Codeforces session expired. Sign in again."));
  }

  const path = finalUrl.pathname.replace(/\/$/, "");
  const root = native.action.pathname.replace(/\/submit\/?$/, "");
  if (response.ok && response.redirected && (
    path === `${root}/my` || path === `${root}/status` || /^\/submissions\/[\w.-]+$/.test(path)
  )) return finalUrl;

  const page = parsePage(await response.text());
  const messages = [...page.querySelectorAll('form.submit-form .error, form.submitForm .error, [class*="error__"]')]
    .map(node => node.textContent.trim()).filter(Boolean);
  if (messages.length) throw new SubmissionError([...new Set(messages)].join(" "));
  throw new Error("Unknown submission result");
}
