// The site's jGrowl instance lives in the page's JavaScript world.
document.addEventListener("cfpro:submit-notification", event => {
  if (typeof event.detail !== "string") return;
  const text = event.detail.replace(/[&<>]/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;"
  })[character]);
  if (typeof globalThis.Codeforces?.showMessage === "function") {
    globalThis.Codeforces.showMessage(text);
  } else {
    globalThis.jQuery?.jGrowl?.(text, { position: "bottom-right", life: 10000 });
  }
});
