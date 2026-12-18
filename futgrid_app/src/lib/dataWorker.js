// Downloads a data file off the main thread and hands back its text: receiving and decoding
// a few megabytes then costs the page nothing; only JSON.parse stays on the main thread.
self.onmessage = async ({ data: { id, url, init } }) => {
  try {
    const res = await fetch(url, init);
    const text = res.ok ? await res.text() : "";
    self.postMessage({ id, ok: res.ok, text });
  } catch (error) {
    self.postMessage({ id, ok: false, text: "", error: String(error) });
  }
};
