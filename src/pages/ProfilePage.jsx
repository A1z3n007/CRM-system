import { useEffect, useState } from "react";
import { Profile } from "../api/client";

function buildDisplayName(data = {}) {
  const name = `${data.first_name || ""} ${data.last_name || ""}`.trim();
  return name || data.username || "Сотрудник";
}

const initials = (value = "") => {
  if (!value.trim()) return "?";
  const parts = value.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function ProfilePage() {
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    job_title: "",
    phone: "",
  });
  const [profileMeta, setProfileMeta] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [currentAvatar, setCurrentAvatar] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    Profile.get()
      .then((data) => {
        setProfileMeta(data);
        setForm({
          first_name: data.first_name || "",
          last_name: data.last_name || "",
          email: data.email || "",
          job_title: data.job_title || "",
          phone: data.phone || "",
        });
        setCurrentAvatar(data.avatar_url || "");
        setAvatarPreview(data.avatar_url || "");
      })
      .catch(() => setError("Не удалось загрузить профиль"));
  }, []);

  const handleInputChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleAvatarChange = (event) => {
    const file = event.target.files?.[0];
    if (file) {
      setAvatarPreview(URL.createObjectURL(file));
      setForm((prev) => ({ ...prev, avatar: file, remove_avatar: false }));
    }
  };

  const handleRemoveAvatar = () => {
    setAvatarPreview("");
    setForm((prev) => ({ ...prev, avatar: null, remove_avatar: true }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const formData = new FormData();
      ["first_name", "last_name", "email", "job_title", "phone"].forEach((key) => {
        const value = form[key];
        if (value !== undefined && value !== null) {
          formData.append(key, value);
        }
      });
      if (form.avatar instanceof File) {
        formData.append("avatar", form.avatar);
      }
      if (form.remove_avatar) {
        formData.append("remove_avatar", "1");
      }
      const updated = await Profile.update(formData);
      setProfileMeta(updated);
      setCurrentAvatar(updated.avatar_url || "");
      setAvatarPreview(updated.avatar_url || "");
      setForm({
        first_name: updated.first_name || "",
        last_name: updated.last_name || "",
        email: updated.email || "",
        job_title: updated.job_title || "",
        phone: updated.phone || "",
      });
      setMessage("Профиль обновлён");
      window.dispatchEvent(new Event("profile-updated"));
    } catch (err) {
      console.error(err);
      setError(err?.message || "Не удалось сохранить профиль");
    } finally {
      setSaving(false);
    }
  };

  const displayName = buildDisplayName({ ...form, username: profileMeta?.username });

  return (
    <div className="page profile-page">
      <div className="card profile-card">
        <div>
          <div className="profile-avatar-preview">
            {avatarPreview ? (
              <img src={avatarPreview} alt="Аватар" />
            ) : (
              <span>{initials(displayName)}</span>
            )}
          </div>
          <div className="profile-actions">
            <label className="btn ghost" htmlFor="profile-avatar-input">
              Выбрать фото
              <input
                id="profile-avatar-input"
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                style={{ display: "none" }}
              />
            </label>
            {(avatarPreview || currentAvatar) && (
              <button type="button" className="btn btn-secondary" onClick={handleRemoveAvatar}>
                Удалить
              </button>
            )}
          </div>
        </div>

        <form className="profile-form" onSubmit={handleSubmit}>
          <div className="form-row">
            <label>
              Имя
              <input className="input" value={form.first_name} onChange={handleInputChange("first_name")} />
            </label>
            <label>
              Фамилия
              <input className="input" value={form.last_name} onChange={handleInputChange("last_name")} />
            </label>
          </div>
          <div className="form-row">
            <label>
              Email
              <input className="input" type="email" value={form.email} onChange={handleInputChange("email")} />
            </label>
            <label>
              Телефон
              <input className="input" value={form.phone} onChange={handleInputChange("phone")} />
            </label>
          </div>
          <label>
            Должность
            <input className="input" value={form.job_title} onChange={handleInputChange("job_title")} />
          </label>

          {error && <div className="error-banner">{error}</div>}
          {message && <div className="info-banner">{message}</div>}

          <div className="profile-actions">
            <button className="btn primary" type="submit" disabled={saving}>
              {saving ? "Сохраняем…" : "Сохранить"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
