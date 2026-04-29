import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { read, utils } from "xlsx";
import { useRoles } from "../hooks/useRoles";
import { useNotifications } from "../hooks/useNotifications";

const DATASETS = {
  deals: {
    label: "Реестр сделок",
    headers: [
      "Номер",
      "Название",
      "Категория",
      "Краткое описание",
      "Источник",
      "Тип работ",
      "Заказчик",
      "Ответственный",
      "Сумма",
      "Бюджет план",
      "Бюджет факт",
      "Статус",
      "Стадия",
      "Ближайшее действие",
      "Следующий отчёт",
      "Активная задача",
    ],
    description:
      "Используйте CSV/XLSX с разделителем запятая. Формат должен совпадать с таблицей реестра.",
  },
  planfact: {
    label: "Отчёт «План‑факт»",
    headers: [
      "Компания",
      "Дата создания",
      "Номер сделки",
      "Тип работ",
      "Код типа",
      "Название сделки",
      "Ответственный",
      "Стадия",
      "Статус",
      "Сумма",
      "Бюджет план",
      "Бюджет факт",
      "Валюта",
      "Категория",
      "Приоритет",
      "Источник",
      "Следующее действие",
      "Следующий отчёт",
    ],
    description:
      "Шаблон полностью повторяет выгрузку «План‑факт». Допускаются только перечисленные столбцы.",
  },
  kpi: {
    label: "KPI / метрики",
    headers: ["Показатель", "Значение"],
    description:
      "Структура «Показатель, Значение». Поддерживаются UTF‑8 CSV и Excel.",
  },
};

const DATASET_ROUTES = {
  deals: "/",
  planfact: "/reports/plan-fact",
  kpi: "/kpi",
};

const PREVIEW_LIMIT = 10;

function AccessDenied() {
  return (
    <div className="page">
      <section className="card" data-animate="fade-up">
        <h1 className="card-title">Недостаточно прав</h1>
        <p className="card-subtitle">
          Импорт данных доступен только администраторам и роли «Аналитика».
        </p>
      </section>
    </div>
  );
}

export default function DataImport() {
  const { canImportData } = useRoles();
  const { notify } = useNotifications();
  const navigate = useNavigate();
  const [datasetKey, setDatasetKey] = useState("deals");
  const [lastResult, setLastResult] = useState(null);
  const [preview, setPreview] = useState(null);
  const [fileInfo, setFileInfo] = useState(null);
  const [loadingFile, setLoadingFile] = useState(false);

  const template = useMemo(() => DATASETS[datasetKey], [datasetKey]);

  if (!canImportData) {
    return <AccessDenied />;
  }

  const handleDownloadTemplate = () => {
    const csv = `${template.headers.join(",")}\n`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${datasetKey}_template.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    const lower = file.name.toLowerCase();
    const isCsv = lower.endsWith(".csv");
    const isExcel = lower.endsWith(".xlsx") || lower.endsWith(".xls");

    if (!isCsv && !isExcel) {
      notify({
        type: "warning",
        title: "Неверный формат",
        message: "Выберите CSV или Excel файл.",
      });
      setLastResult({
        ok: false,
        status: "warning",
        message: "Поддерживаются только CSV/XLS(X).",
      });
      return;
    }

    setLoadingFile(true);
    setPreview(null);
    setFileInfo({ name: file.name, encoding: null, rows: 0 });

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const buffer = reader.result;
        if (!(buffer instanceof ArrayBuffer)) {
          throw new Error("Не удалось прочитать файл");
        }

        const { workbook, encoding } = buildWorkbook(buffer, { isCsv });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = utils
          .sheet_to_json(sheet, { header: 1, defval: "" })
          .map((row) => row.map((cell) => String(cell ?? "").trim()));

        const headers = (rows[0] ?? []).map((value) => value.trim());
        const displayHeaders = headers.length > 0 ? headers : template.headers;
        const bodyRows = rows
          .slice(1)
          .filter((row) => row.some((cell) => cell.length > 0));

        const expected = template.headers;
        const missing = expected.filter((header) => !headers.includes(header));
        const extra = headers.filter(
          (header) => header && !expected.includes(header),
        );
        const orderMismatch =
          missing.length === 0 &&
          expected.length === headers.length &&
          expected.some((header, index) => headers[index] !== header);

        const hasIssues =
          missing.length > 0 || extra.length > 0 || orderMismatch;

        const issues = [];
        if (missing.length > 0) {
          issues.push(`нет: ${missing.join(", ")}`);
        }
        if (extra.length > 0) {
          issues.push(`лишние: ${extra.join(", ")}`);
        }
        if (orderMismatch) {
          issues.push("порядок колонок отличается");
        }

        const message = hasIssues
          ? `Файл прочитан, но ${issues.join(
              "; ",
            )}. Эти поля будут пропущены при импорте.`
          : "Файл принят. Структура совпадает с шаблоном.";
        const status = hasIssues ? "warning" : "success";

        setPreview({
          headers: displayHeaders,
          rows: bodyRows.slice(0, PREVIEW_LIMIT),
          totalRows: bodyRows.length,
        });
        setLastResult({
          ok: !hasIssues,
          status,
          message,
          details: { missing, extra, orderMismatch },
        });
        setFileInfo({
          name: file.name,
          encoding,
          rows: bodyRows.length,
        });
        notify({
          type: status,
          title: template.label,
          message,
        });
      } catch (error) {
        console.error(error);
        setPreview(null);
        setLastResult({
          ok: false,
          status: "error",
          message: "Не удалось обработать файл. Проверьте формат.",
        });
        notify({
          type: "error",
          title: template.label,
          message: "Ошибка чтения файла.",
        });
      } finally {
        setLoadingFile(false);
      }
    };
    reader.onerror = () => {
      setLoadingFile(false);
      setPreview(null);
      setLastResult({
        ok: false,
        status: "error",
        message: "Не удалось прочитать файл. Попробуйте ещё раз.",
      });
      notify({
        type: "error",
        title: template.label,
        message: "Ошибка чтения файла.",
      });
    };
    reader.readAsArrayBuffer(file);
  };

  const handleOpenSection = () => {
    const to = DATASET_ROUTES[datasetKey];
    if (to) navigate(to);
  };

  return (
    <div className="page">
      <header className="page-header" data-animate="fade-up">
        <div>
          <h1 className="page-title">Импорт подготовленных данных</h1>
          <p className="page-subtitle">
            Загрузите CSV/XLSX по одному из шаблонов ниже. Структура и кодировка
            должны совпадать.
          </p>
        </div>
        <button className="btn" type="button" onClick={handleDownloadTemplate}>
          Скачать шаблон
        </button>
      </header>

      <section className="card" data-animate="fade-up">
        <form className="detail-form import-form">
          <label>
            Тип данных
            <select
              className="select"
              value={datasetKey}
              onChange={(event) => {
                setDatasetKey(event.target.value);
                setLastResult(null);
                setPreview(null);
              }}
              name="dataset"
            >
              {Object.entries(DATASETS).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>

          <label>
            CSV/Excel файл
            <input
              type="file"
              className="input"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={handleFileChange}
              disabled={loadingFile}
            />
          </label>
        </form>
        <p className="card-subtitle">{template.description}</p>

        <div className="table-wrap compact" style={{ marginTop: 16 }}>
          <table className="table">
            <thead>
              <tr>
                <th>№</th>
                <th>Название столбца</th>
              </tr>
            </thead>
            <tbody>
              {template.headers.map((header, index) => (
                <tr key={header}>
                  <td>{index + 1}</td>
                  <td>{header}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {lastResult && (
          <div
            className={`status ${
              lastResult.status === "success"
                ? "text-success"
                : lastResult.status === "warning"
                  ? "text-warning"
                  : "text-danger"
            }`}
          >
            <p>{lastResult.message}</p>
            {lastResult.details && (
              <ul className="status-details">
                {lastResult.details.missing?.length > 0 && (
                  <li>Отсутствуют: {lastResult.details.missing.join(", ")}</li>
                )}
                {lastResult.details.extra?.length > 0 && (
                  <li>Лишние: {lastResult.details.extra.join(", ")}</li>
                )}
                {lastResult.details.orderMismatch && (
                  <li>Порядок колонок отличается</li>
                )}
              </ul>
            )}
            {fileInfo && (
              <p className="status-meta">
                Файл: <strong>{fileInfo.name}</strong>
                {fileInfo.encoding && ` • кодировка ${fileInfo.encoding}`}
                {typeof fileInfo.rows === "number" && ` • строк: ${fileInfo.rows}`}
              </p>
            )}
          </div>
        )}
      </section>

      {preview && (
        <section className="card preview-card" data-animate="fade-up">
          <header className="preview-header">
            <div>
              <h2>Предпросмотр данных</h2>
              <p>
                Показаны первые {preview.rows.length} строк из {preview.totalRows}.
                Проверьте содержимое и при необходимости откройте соответствующий раздел.
              </p>
            </div>
            <div className="preview-actions">
              <button className="btn ghost" type="button" onClick={handleOpenSection}>
                Открыть раздел
              </button>
            </div>
          </header>
          <div className="table-wrap compact">
            <table className="table">
              <thead>
                <tr>
                  {preview.headers.map((header, index) => (
                    <th key={`${header}-${index}`}>{header || "—"}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.length === 0 && (
                  <tr>
                    <td colSpan={preview.headers.length || 1} className="text-muted">
                      В файле нет строк с данными.
                    </td>
                  </tr>
                )}
                {preview.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {preview.headers.map((_, cellIndex) => (
                      <td key={`${rowIndex}-${cellIndex}`}>{row[cellIndex] || ""}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.totalRows > PREVIEW_LIMIT && (
            <p className="preview-footnote">
              Остальные {preview.totalRows - PREVIEW_LIMIT} строк будут обработаны после загрузки.
            </p>
          )}
        </section>
      )}
    </div>
  );
}

function buildWorkbook(arrayBuffer, { isCsv }) {
  if (isCsv) {
    const { text, encoding } = decodeBuffer(arrayBuffer);
    const workbook = read(text, { type: "string" });
    return { workbook, encoding };
  }

  const workbook = read(arrayBuffer, { type: "array" });
  return { workbook, encoding: "xlsx" };
}

function decodeBuffer(buffer) {
  const utf8Decoder = new TextDecoder("utf-8", { fatal: false });
  let text = utf8Decoder.decode(buffer);
  const invalid = (text.match(/\uFFFD/g) || []).length;
  if (invalid > 10) {
    try {
      const cpDecoder = new TextDecoder("windows-1251");
      const alt = cpDecoder.decode(buffer);
      const altInvalid = (alt.match(/\uFFFD/g) || []).length;
      if (altInvalid < invalid) {
        return { text: alt, encoding: "windows-1251" };
      }
    } catch (error) {
      console.warn("Не удалось использовать windows-1251", error);
    }
  }
  return { text, encoding: "utf-8" };
}
