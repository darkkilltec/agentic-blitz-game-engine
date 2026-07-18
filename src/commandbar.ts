// Slim command bar for the AI editing loop. Enter opens it (releasing pointer
// lock), Esc closes it and re-locks. Submitting POSTs to /api/edit; on success
// the existing hot-reload polling makes the change appear — no confirmation.

export function setupCommandBar(worldName: string, relock: () => void): void {
  const bar = document.getElementById("command-bar") as HTMLFormElement;
  const input = document.getElementById("command-input") as HTMLInputElement;
  const status = document.getElementById("command-status") as HTMLElement;
  const errors = document.getElementById("edit-errors") as HTMLElement;
  let pending = false;

  const open = () => {
    document.exitPointerLock();
    bar.classList.add("open");
    input.focus();
  };

  const close = () => {
    bar.classList.remove("open");
    errors.style.display = "none";
    input.blur();
    relock();
  };

  document.addEventListener("keydown", (e) => {
    if (e.code !== "Enter" || bar.classList.contains("open")) return;
    e.preventDefault();
    open();
  });

  input.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      e.preventDefault();
      close();
    }
    e.stopPropagation(); // typing must not reach the movement controls
  });

  bar.addEventListener("submit", async (e) => {
    e.preventDefault();
    const intent = input.value.trim();
    if (!intent || pending) return;

    pending = true;
    status.textContent = "editing…";
    errors.style.display = "none";
    try {
      const res = await fetch("/api/edit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ world: worldName, intent }),
      });
      const result = await res.json();
      if (result.ok) {
        input.value = ""; // the world visibly changes; nothing else to say
      } else {
        errors.textContent = (result.errors ?? ["Unknown error"]).join("\n");
        errors.style.display = "block";
      }
    } catch (exc) {
      errors.textContent = `Request failed: ${(exc as Error).message}`;
      errors.style.display = "block";
    } finally {
      pending = false;
      status.textContent = "";
    }
  });
}
