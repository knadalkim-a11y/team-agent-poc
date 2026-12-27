import { useEffect, useState } from 'react'

type Loader<T> = () => Promise<{ default: T }>
type Entry<T> = { screen: T } | { error: unknown }

// A session and its first menu can finish only milliseconds apart. Render
// each as soon as its module is ready, without stacking two Suspense delays.
// Only cache components by their stable import function, never workspace data.
export function useScreen<T>(load?: Loader<T>) {
  const [screens, setScreens] = useState(() => new Map<Loader<T>, Entry<T>>())
  const entry = load && screens.get(load)
  useEffect(() => {
    if (!load || entry) return
    let current = true
    const save = (result: Entry<T>) => {
      if (current) setScreens((previous) => new Map(previous).set(load, result))
    }
    load().then(
      ({ default: screen }) => save({ screen }),
      (error) => save({ error }),
    )
    return () => {
      current = false
    }
  }, [load, entry])
  if (entry && 'error' in entry) throw entry.error
  return entry?.screen
}
