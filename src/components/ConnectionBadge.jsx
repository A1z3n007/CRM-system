import { useMemo } from "react"
import { useServerHealth } from "../hooks/useServerHealth"

export default function ConnectionBadge() {
  const { online, checkedAt } = useServerHealth()

  const label = useMemo(() => {
    if (online) {
      return "Онлайн"
    }
    return "Нет связи"
  }, [online])

  const timestamp = checkedAt
    ? checkedAt.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
    : ""

  return (
    <div className={`connection-badge ${online ? "ok" : "error"}`} title={`Статус бекенда ${timestamp}`}>
      <span className="dot" aria-hidden="true" />
      <span className="text">
        {label}
        {timestamp && <span className="time"> · {timestamp}</span>}
      </span>
    </div>
  )
}
