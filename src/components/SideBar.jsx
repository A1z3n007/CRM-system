import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { Auth, Profile as ProfileApi, Notifications } from "../api/client";
import { useTheme } from "../theme.jsx";
import { ROLE_LABELS, useRoles } from "../hooks/useRoles";

const COLLAPSE_ICONS = {
  expand: "⤢",
  collapse: "⤡",
};

const NAV_ICONS = {
  deals: "📋",
  customers: "🏢",
  tasks: "📝",
  kpi: "📈",
  planfact: "📊",
  import: "⬇️",
  references: "🗂️",
  admin: "👥",
};

const formatInitials = (value = "") => {
  if (!value.trim()) return "?";
  const parts = value.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function SideBar({
  collapsed = false,
  pinnedCollapsed = false,
  onToggleCollapse = () => {},
  onHoverChange = () => {},
}) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const {
    roles,
    canViewAnalytics,
    canAccessUserAdmin,
    canEditReferences,
    canImportData,
  } = useRoles();
  const username = localStorage.getItem("username") || "user@company";
  const [profile, setProfile] = useState(null);
  const [notificationSummary, setNotificationSummary] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const popoverRef = useRef(null);

  const loadProfile = useCallback(async () => {
    try {
      const data = await ProfileApi.get();
      setProfile(data);
      if (data?.avatar_url) {
        localStorage.setItem("profile_avatar_url", data.avatar_url);
      }
    } catch (err) {
      console.warn("Не удалось загрузить профиль", err);
    }
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await Notifications.summary();
      setNotificationSummary(data);
    } catch (err) {
      console.warn("Не удалось получить уведомления", err);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadNotifications();
    const handleProfileUpdate = () => loadProfile();
    const handleNotificationsUpdate = () => loadNotifications();
    window.addEventListener("profile-updated", handleProfileUpdate);
    window.addEventListener("notifications-updated", handleNotificationsUpdate);
    return () => {
      window.removeEventListener("profile-updated", handleProfileUpdate);
      window.removeEventListener("notifications-updated", handleNotificationsUpdate);
    };
  }, [loadProfile, loadNotifications]);

  useEffect(() => {
    const interval = setInterval(() => loadNotifications(), 60000);
    return () => clearInterval(interval);
  }, [loadNotifications]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (!popoverRef.current) return;
      if (!popoverRef.current.contains(event.target)) {
        setNotificationsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [notificationsOpen]);

  const navigation = [
    { to: "/", label: "Реестр сделок", icon: NAV_ICONS.deals, end: true, allowed: true },
    { to: "/customers", label: "Заказчики", icon: NAV_ICONS.customers, allowed: true },
    { to: "/tasks", label: "Задачи", icon: NAV_ICONS.tasks, allowed: true },
    { to: "/kpi", label: "KPI / аналитика", icon: NAV_ICONS.kpi, allowed: canViewAnalytics },
    {
      to: "/reports/plan-fact",
      label: "План-факт",
      icon: NAV_ICONS.planfact,
      allowed: canViewAnalytics,
    },
    { to: "/data/import", label: "Импорт данных", icon: NAV_ICONS.import, allowed: canImportData },
  ];

  if (canEditReferences) {
    navigation.push({ to: "/references", label: "Справочники", icon: NAV_ICONS.references, allowed: true });
  }

  if (canAccessUserAdmin) {
    navigation.push({ to: "/admin/users", label: "Пользователи", icon: NAV_ICONS.admin, allowed: true });
  }

  const links = navigation.filter((item) => item.allowed);
  const isDark = theme === "dark";
  const themeIcon = isDark ? "🌙" : "☀️";
  const themeLabel = isDark ? "Светлая тема" : "Тёмная тема";
  const sidebarClass = collapsed ? "sidebar sidebar--collapsed" : "sidebar";

  const roleSummary = useMemo(
    () => roles.map((role) => ROLE_LABELS[role] || role).join(", "),
    [roles]
  );

  const displayName = profile
    ? `${profile.first_name || ""} ${profile.last_name || ""}`.trim() || profile.username || username
    : username;
  const jobLabel = profile?.job_title || roleSummary || "Сотрудник";
  const avatarUrl = profile?.avatar_url;

  const summaryItems = useMemo(
    () => [
      { id: "overdue", label: "Просроченные задачи", value: notificationSummary?.tasks_overdue || 0 },
      { id: "today", label: "Задачи на сегодня", value: notificationSummary?.tasks_today || 0 },
      { id: "chat", label: "Непрочитанные сообщения", value: notificationSummary?.unread_messages || 0 },
    ],
    [notificationSummary]
  );

  const notificationsTotal = summaryItems.reduce((acc, item) => acc + (item.value || 0), 0);
  const hasNotifications = notificationsTotal > 0;
  const allZero = summaryItems.every((item) => (item.value || 0) === 0);

  const handleLogout = () => {
    Auth.logout();
    navigate("/login", { replace: true });
  };

  const handleMouseEnter = () => onHoverChange(true);
  const handleMouseLeave = () => onHoverChange(false);

  const handleProfileClick = () => navigate("/profile");

  const handleToggleNotifications = (event) => {
    event.preventDefault();
    event.stopPropagation();
    setNotificationsOpen((prev) => {
      const next = !prev;
      if (next) {
        loadNotifications();
      }
      return next;
    });
  };

  const openChatFromPopover = () => {
    setNotificationsOpen(false);
    window.dispatchEvent(new Event("open-chat"));
  };

  const goToTasks = () => {
    setNotificationsOpen(false);
    navigate("/tasks");
  };

  return (
    <aside className={sidebarClass} onMouseEnter={handleMouseEnter} onMouseLeave={handleMouseLeave}>
      <div className="sidebar-header">
        <div className="brand-group">
          <div className="brand" title="Technadzor CRM">
            Technadzor&nbsp;CRM
          </div>
          <div className="brand-subtitle">Контроль продаж и задач</div>
        </div>
        <button
          className="sidebar-toggle"
          type="button"
          aria-label="Переключить сайдбар"
          aria-pressed={pinnedCollapsed}
          onClick={onToggleCollapse}
        >
          <span className="icon" aria-hidden="true">
            {pinnedCollapsed ? COLLAPSE_ICONS.expand : COLLAPSE_ICONS.collapse}
          </span>
          <span className="label">{pinnedCollapsed ? "Развернуть" : "Свернуть"}</span>
        </button>
      </div>

      <button className="theme-toggle" type="button" onClick={toggleTheme}>
        <span className="icon" aria-hidden="true">
          {themeIcon}
        </span>
        <span>{themeLabel}</span>
        <span className="toggle-indicator" aria-hidden="true">
          <span className="toggle-knob" />
        </span>
      </button>

      <div className="sidebar-profile">
        <button type="button" className="sidebar-profile-main" onClick={handleProfileClick}>
          <div className="sidebar-profile-avatar">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName} />
            ) : (
              <span>{formatInitials(displayName)}</span>
            )}
          </div>
          <div className="sidebar-profile-body">
            <div className="sidebar-profile-name">{displayName}</div>
            <div className="sidebar-profile-role">{jobLabel}</div>
          </div>
        </button>
        <button
          type="button"
          className="sidebar-profile-bell"
          aria-label="Открыть уведомления"
          onClick={handleToggleNotifications}
        >
          <span aria-hidden="true">🔔</span>
          {hasNotifications && <span className="sidebar-profile-badge">{notificationsTotal}</span>}
        </button>
        {notificationsOpen && (
          <div className="notifications-popover" ref={popoverRef}>
            <div className="notifications-header">
              <strong>Уведомления</strong>
              <button type="button" aria-label="Закрыть" onClick={() => setNotificationsOpen(false)}>
                ×
              </button>
            </div>
            {allZero ? (
              <p className="notifications-empty">Все спокойно, новых уведомлений нет.</p>
            ) : (
              <ul>
                {summaryItems.map((item) => (
                  <li key={item.id}>
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                  </li>
                ))}
              </ul>
            )}
            <div className="notifications-footer">
              <button type="button" className="btn ghost" onClick={goToTasks}>
                К задачам
              </button>
              <button type="button" className="btn primary" onClick={openChatFromPopover}>
                Открыть чат
              </button>
            </div>
          </div>
        )}
      </div>

      <nav className="sidebar-nav">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={link.end}
            title={link.label}
            className={({ isActive }) => (isActive ? "nav-item active" : "nav-item")}
          >
            <span className="icon" aria-hidden="true">
              {link.icon}
            </span>
            <span className="text">{link.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-user">
        {roleSummary && <div className="user-roles">{roleSummary}</div>}
        <button className="logout-btn" onClick={handleLogout} type="button">
          <span className="icon danger" aria-hidden="true">
            ⎋
          </span>
          <span>Выйти</span>
        </button>
      </div>
    </aside>
  );
}
