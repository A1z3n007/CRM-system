import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Auth } from "../api/client";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await Auth.login(username.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      console.error(err);
      setError("Неверный логин или пароль.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <div className="login-card shadow">
        <h1 className="login-title">Technadzor CRM</h1>
        <p className="login-subtitle">Модуль «Продажи»</p>

        {error && <div className="error-banner">{error}</div>}

        <form className="login-form" onSubmit={submit}>
          <label>
            Логин
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoFocus
              autoComplete="username"
            />
          </label>

          <label>
            Пароль
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>

          <button className="btn primary" type="submit" disabled={loading}>
            {loading ? "Входим…" : "Войти"}
          </button>
        </form>
      </div>
    </div>
  );
}
