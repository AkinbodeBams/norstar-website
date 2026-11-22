// Run `fn` once the welcome overlay has cleared (immediately if it already has).
export const afterWelcome = (fn: () => void) => {
  if (!document.documentElement.classList.contains("is-welcome")) fn();
  else addEventListener("welcome:done", fn, { once: true });
};