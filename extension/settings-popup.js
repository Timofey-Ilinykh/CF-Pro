(() => {
  const isRussian = /^ru\b/i.test(navigator.language);
  document.documentElement.lang = isRussian ? "ru" : "en";
  document.getElementById("version").textContent = "v" + (globalThis.browser ?? globalThis.chrome).runtime.getManifest().version;
  const input = document.getElementById("shortcuts");
  const message = document.getElementById("message");
  let current;
  input.nextElementSibling.textContent = isRussian ? "Горячие клавиши" : "Keyboard shortcuts";

  input.addEventListener("change", async () => {
    const checked = input.checked;
    input.disabled = true;
    message.textContent = "";
    try {
      await CFProSettings.setShortcuts(checked);
      current = checked;
    } catch {
      input.checked = current;
      message.textContent = isRussian ? "Не удалось сохранить настройку." : "Could not save the setting.";
    } finally {
      input.disabled = false;
    }
  });

  CFProSettings.observeShortcuts(enabled => {
    current = input.checked = enabled;
    input.disabled = false;
  });

  const { local } = (globalThis.browser ?? globalThis.chrome).storage;
  const form = document.getElementById("note-folder");
  const folder = document.getElementById("folder");
  const folderSave = document.getElementById("folder-save");
  const folderStatus = document.getElementById("folder-status");
  const tr = (ru, en) => isRussian ? ru : en;
  document.getElementById("folder-label").textContent = tr("Папка для заметок", "Notes download folder");
  document.getElementById("folder-help").textContent = tr(
    "Путь внутри папки загрузок браузера. Пустое поле — сама папка загрузок.",
    "Path inside the browser’s downloads folder. Leave empty to use the downloads folder directly."
  );
  folderSave.value = tr("Сохранить", "Save");

  local.get({ noteFolder: "CF Pro" }).then(({ noteFolder }) => {
    folder.value = noteFolder;
    folder.disabled = folderSave.disabled = false;
  }).catch(() => {
    folderStatus.textContent = tr("Не удалось загрузить настройку.", "Could not load the setting.");
  });
  folder.addEventListener("input", () => { folderStatus.textContent = ""; });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const path = folder.value.trim().replaceAll("\\", "/");
    if (path && path.split("/").some(part => !part || /^[. ]|[. ]$|[<>:"|?*\p{Cc}]/u.test(part)
      || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) {
      folderStatus.textContent = tr("Укажите относительный путь, например CF Pro/Заметки.", "Enter a relative path, e.g. CF Pro/Notes.");
      return;
    }
    folder.disabled = folderSave.disabled = true;
    try {
      await local.set({ noteFolder: path });
      folder.value = path;
      folderStatus.textContent = tr("Папка сохранена.", "Folder saved.");
    } catch {
      folderStatus.textContent = tr("Не удалось сохранить папку.", "Could not save the folder.");
    } finally {
      folder.disabled = folderSave.disabled = false;
    }
  });
})();
