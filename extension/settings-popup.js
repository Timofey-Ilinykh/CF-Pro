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
})();
