import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import PlanFact from "../src/pages/PlanFact.jsx";
import Kpi from "../src/pages/Kpi.jsx";

const roleState = {
  canViewAnalytics: true,
  canEditReferences: false,
};

const reportsMock = vi.fn().mockResolvedValue({
  rows: [],
  count: 0,
  totals: { amount: 0, budget_plan: 0, budget_fact: 0 },
  totals_by_currency: {},
  filters: {
    stages: [],
    types_of_work: [],
    companies: [],
    responsible: [],
  },
});

const kpiMock = vi.fn().mockResolvedValue({
  totals: { amount: 0, budget_plan: 0, budget_fact: 0, won_count: 0, count: 0, conversion_rate: 0 },
  by_period: [],
  by_status: [],
  by_stage: [],
  by_type: [],
  top_responsible: [],
});

vi.mock("../src/hooks/useRoles", () => ({
  useRoles: () => roleState,
  ROLE_LABELS: {},
}));

vi.mock("../src/api/client", () => ({
  Reports: {
    planFact: (params) => reportsMock(params),
    exportPlanFact: vi.fn(),
  },
  KPI: {
    fetch: (params) => kpiMock(params),
    export: vi.fn(),
  },
  Reference: {
    stages: vi.fn().mockResolvedValue([]),
    users: vi.fn().mockResolvedValue({ results: [] }),
    typesOfWork: vi.fn().mockResolvedValue([]),
  },
  STATUS_LABELS: {
    open: "Новая",
    in_progress: "В работе",
    closed_won: "Выиграна",
    closed_lost: "Проиграна",
    canceled: "Отменена",
  },
}));

describe("PlanFact page", () => {
  afterEach(() => {
    cleanup();
    roleState.canViewAnalytics = true;
  });

  test("показывает заглушку при отсутствии прав", async () => {
    roleState.canViewAnalytics = false;
    render(<PlanFact />);
    expect(await screen.findByText(/Недостаточно прав/i)).toBeVisible();
  });

  test("рисует фильтры для пользователей с правами", async () => {
    roleState.canViewAnalytics = true;
    render(<PlanFact />);
    await waitFor(() => expect(screen.getByText("План-факт по расходам")).toBeVisible());
    expect(screen.getByText("Все стадии")).toBeInTheDocument();
  });
});

describe("Kpi page", () => {
  beforeEach(() => {
    roleState.canViewAnalytics = true;
  });

  afterEach(() => {
    cleanup();
  });

  test("показывает ключевые показатели после загрузки", async () => {
    render(<Kpi />);
    await waitFor(() => expect(screen.getByText("Интерактивный дашборд продаж")).toBeVisible());
    expect(screen.getByText("Сумма сделок")).toBeInTheDocument();
  });
});
