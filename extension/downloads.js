const extension = globalThis.browser ?? globalThis.chrome;

extension.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== extension.runtime.id) return;
  if (message?.type !== "downloadNote") return;
  download(message).then(() => reply(true), () => reply(false));
  return true;
});

async function download(message) {
  if (!/^[\w-]+\.md$/.test(message.filename) || typeof message.text !== "string") throw new Error("Invalid note");
  const { noteFolder } = await extension.storage.local.get({ noteFolder: "CF Pro" });
  const filename = noteFolder ? `${noteFolder}/${message.filename}` : message.filename;
  const data = message.text.toWellFormed();
  const type = "text/markdown;charset=utf-8";

  const blobUrl = typeof URL.createObjectURL === "function";
  const url = blobUrl
    ? URL.createObjectURL(new Blob([data], { type }))
    : `data:${type},${encodeURIComponent(data)}`;
  try {
    const id = await extension.downloads.download({ url, filename, conflictAction: "uniquify", saveAs: false });
    if (!blobUrl) return;
    const release = () => {
      extension.downloads.onChanged.removeListener(finish);
      URL.revokeObjectURL(url);
    };
    const finish = change => {
      if (change.id === id && change.state?.current !== undefined && change.state.current !== "in_progress") release();
    };
    extension.downloads.onChanged.addListener(finish);
    const [item] = await extension.downloads.search({ id });
    if (item?.state !== "in_progress") release();
  } catch (error) {
    if (blobUrl) URL.revokeObjectURL(url);
    throw error;
  }
}
