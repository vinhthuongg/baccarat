// Keep a setting usable in this page even if the browser blocks sessionStorage.
export function sessionEntry(key, storage) {
  let value = null
  try {
    if (storage === undefined) storage = globalThis.window?.sessionStorage
    value = storage?.getItem(key) ?? null
  } catch { /* Unavailable for some offline files and privacy settings. */ }

  return {
    get value() { return value },
    set value(next) {
      value = next
      try {
        if (next === null) storage?.removeItem(key)
        else storage?.setItem(key, next)
      } catch { /* Continue with the value in memory. */ }
    },
  }
}
