import { useEffect, useState } from "react"
import { pingServer } from "../api/client"

const DEFAULT_STATUS = { online: true, checkedAt: null }
const PING_INTERVAL = 30000

export function useServerHealth() {
  const [status, setStatus] = useState(DEFAULT_STATUS)

  useEffect(() => {
    let isMounted = true
    let timer

    const runPing = async () => {
      const ok = await pingServer()
      if (isMounted) {
        setStatus({ online: ok, checkedAt: new Date() })
      }
      timer = setTimeout(runPing, PING_INTERVAL)
    }

    runPing()

    return () => {
      isMounted = false
      if (timer) clearTimeout(timer)
    }
  }, [])

  return status
}
