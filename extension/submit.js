CFPro.setupSidebarSubmit = problem => {
  const { element, tr } = CFPro;
  const send = document.querySelector('#sidebar #sidebarSubmitButton');
  const form = send?.form;
  const compiler = form?.querySelector('select[name="programTypeId"]');
  const file = form?.querySelector('input[type="file"][name="sourceFile"]');
  const source = form?.querySelector('input[type="hidden"][name="source"]');
  const fileRow = file?.closest("tr");
  if (!compiler || !source || !fileRow) return null;

  const editor = element("textarea", "cfpro-sidebar-source");
  editor.id = "cfpro-sidebar-source";
  editor.rows = 5;
  editor.spellcheck = false;
  editor.value = source.value;
  const label = element("label", "", tr("Исходный код", "Source code"));
  label.htmlFor = editor.id;
  const row = element("tr", "cfpro-sidebar-editor programSourceTr");
  const cell = row.insertCell();
  cell.colSpan = 2;
  cell.append(label, editor);
  fileRow.after(row);

  function updateSource() {
    editor.disabled = Boolean(file.files.length);
    source.value = editor.disabled ? "" : editor.value;
  }
  editor.addEventListener("input", updateSource);
  file.addEventListener("change", updateSource);
  form.addEventListener("submit", updateSource, { capture: true });
  updateSource();

  const clipboardSend = element("input", "submit cfpro-clipboard-submit");
  clipboardSend.type = "button";
  clipboardSend.value = tr("Отослать из буфера", "Submit from clipboard");
  send.parentElement.classList.add("cfpro-sidebar-submit-actions");
  send.after(clipboardSend);
  clipboardSend.addEventListener("click", async () => {
    if (send.disabled) return;
    const language = compiler.value;
    send.disabled = clipboardSend.disabled = true;
    try {
      let code;
      try {
        code = await navigator.clipboard.readText();
      } catch {
        notifySubmission(tr("Нет доступа к буферу. Вставьте код в форму вручную.", "Cannot read the clipboard. Paste your code into the form."));
        return;
      }
      if (!code.trim()) {
        notifySubmission(tr("Буфер обмена пуст. Скопируйте код и попробуйте снова.", "Clipboard is empty. Copy your code and try again."));
        return;
      }

      const native = await getSubmissionForm(CFPro.siteUrl(problem.submitPath), problem);
      if (!native.options.some(option => option.value === language)) {
        throw new SubmissionError(tr("Выбранный компилятор недоступен. Выберите другой язык.", "The selected compiler is unavailable. Choose another language."));
      }
      await sendSubmission(native, language, code);
      notifySubmission(tr(`Решение задачи ${problem.index} успешно отправлено на проверку`,
        `Solution for problem ${problem.index} was successfully submitted`));
    } catch (error) {
      notifySubmission(error instanceof SubmissionError ? error.message : tr(
        "Не удалось подтвердить отправку. Проверьте список отправок перед повторной попыткой.",
        "Could not confirm submission. Check your submissions before trying again."));
    } finally {
      send.disabled = clipboardSend.disabled = false;
    }
  });

  return { editor, file };
};

function notifySubmission(text) {
  document.dispatchEvent(new CustomEvent("cfpro:submit-notification", { detail: text }));
}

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
  return { action, fields, options };
}

async function sendSubmission(native, compiler, source) {
  const { tr, parsePage } = CFPro;
  const body = new URLSearchParams();
  for (const [key, value] of native.fields) {
    if (typeof value === "string") body.append(key, value);
  }
  body.set("programTypeId", compiler);
  body.set("source", source);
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
  )) return;

  const page = parsePage(await response.text());
  const messages = [...page.querySelectorAll('form.submit-form .error, form.submitForm .error, [class*="error__"]')]
    .map(node => node.textContent.trim()).filter(Boolean);
  if (messages.length) throw new SubmissionError([...new Set(messages)].join(" "));
  throw new Error("Unknown submission result");
}
