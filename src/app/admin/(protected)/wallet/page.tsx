"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Eye, Plus, ShoppingBag, Trash2, Wallet as WalletIcon } from "lucide-react";
import type { GridColDef } from "@mui/x-data-grid";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import {
  ApiError,
  adminCreditCustomerWallet,
  adminDeductCustomerWallet,
  adminGetCustomerWalletTransactions,
  adminGetLoyaltyTiers,
  adminGetSettings,
  adminGetWalletCustomers,
  adminUpdateLoyaltyTiers,
  adminUpdateSettings,
  type LoyaltyTier,
} from "@/lib/api";
import { downloadXlsx, fetchAllPages } from "@/lib/xlsx";
import {
  CustomDataGrid,
  type QueryType,
} from "@/components/admin/CustomDataGrid";
import { faDataGridLocaleText } from "@/components/admin/dataGridLocale";
import { digitsOnly, formatThousands } from "@/lib/formatNumber";
import {
  WALLET_TRANSACTION_TYPE_LABELS,
  type AdminCustomer,
  type AdminWalletTransaction,
} from "@/types/admin";

/** `maxPoints` is the level's ceiling (empty for the last level, which has no ceiling); the next level starts one point above it. */
type TierDraft = { key: number; name: string; cashbackPercent: string; maxPoints: string };

const MAX_TIERS = 10;
let nextTierKey = 1;

function toDrafts(rows: LoyaltyTier[]): TierDraft[] {
  return rows.map((t, i) => ({
    key: nextTierKey++,
    name: t.name,
    cashbackPercent: String(t.cashbackPercent),
    maxPoints: i < rows.length - 1 ? String(rows[i + 1].minPoints - 1) : "",
  }));
}

function LoyaltyTiersForm() {
  const [tiers, setTiers] = useState<TierDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [open, setOpen] = useState(false);
  /** Toman per point as typed; `savedTomanPerPoint` is what the server has, so it's only re-sent when changed. */
  const [tomanPerPoint, setTomanPerPoint] = useState("");
  const [savedTomanPerPoint, setSavedTomanPerPoint] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      adminGetLoyaltyTiers().then((rows) => setTiers(toDrafts(rows))),
      adminGetSettings().then((s) => {
        setTomanPerPoint(String(s.loyaltyTomanPerPoint));
        setSavedTomanPerPoint(s.loyaltyTomanPerPoint);
      }),
    ]).finally(() => setLoading(false));
  }, []);

  const update = (key: number, patch: Partial<TierDraft>) => {
    setSuccess(false);
    setTiers((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  };

  const addTier = () => {
    setSuccess(false);
    setTiers((prev) => {
      const last = prev[prev.length - 1];
      const lastMin = prev.length > 1 ? Number(prev[prev.length - 2].maxPoints) + 1 : 0;
      // The old last level gets a ceiling so the new one has room above it.
      const ceiling = lastMin + 5000;
      const withCeiling = prev.map((t) => (t === last ? { ...t, maxPoints: String(ceiling) } : t));
      return [...withCeiling, { key: nextTierKey++, name: "", cashbackPercent: "0", maxPoints: "" }];
    });
  };

  const removeTier = (key: number) => {
    setSuccess(false);
    setTiers((prev) => {
      const next = prev.filter((t) => t.key !== key);
      // The last level never has a ceiling.
      return next.map((t, i) => (i === next.length - 1 ? { ...t, maxPoints: "" } : t));
    });
  };

  /** Minimum points of each level, derived from the previous level's ceiling. */
  const minPointsOf = (index: number) => (index === 0 ? 0 : Number(tiers[index - 1].maxPoints) + 1);

  const rangeLabel = (index: number) => {
    const from = minPointsOf(index);
    return index < tiers.length - 1
      ? `از ${from.toLocaleString("fa-IR")} امتیاز`
      : `از ${from.toLocaleString("fa-IR")} امتیاز به بالا`;
  };

  const ceilingsValid = tiers.every((t, i) => {
    if (i === tiers.length - 1) return true;
    if (t.maxPoints === "") return false;
    return Number(t.maxPoints) >= minPointsOf(i);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    setSaving(true);
    try {
      if (Number(tomanPerPoint) !== savedTomanPerPoint) {
        const settings = await adminUpdateSettings({ loyaltyTomanPerPoint: Number(tomanPerPoint) });
        setTomanPerPoint(String(settings.loyaltyTomanPerPoint));
        setSavedTomanPerPoint(settings.loyaltyTomanPerPoint);
      }
      const saved = await adminUpdateLoyaltyTiers(
        tiers.map((t, i) => ({
          name: t.name.trim(),
          cashbackPercent: Number(t.cashbackPercent) || 0,
          minPoints: minPointsOf(i),
        })),
      );
      setTiers(toDrafts(saved));
      setSuccess(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ذخیره‌سازی");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl rounded-[1.5rem] border border-sand-100 bg-white p-5"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-sm font-bold text-cocoa-900"
      >
        <span className="flex items-center gap-2">
          <WalletIcon className="h-4.5 w-4.5 text-sand-500" />
          سطح‌بندی مشتریان و درصد پاداش خرید
        </span>
        <ChevronDown
          className={`h-4.5 w-4.5 text-sand-500 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div>
          <p className="mt-1 text-xs text-cocoa-500">
            به ازای هر{" "}
            {(savedTomanPerPoint ?? 5000).toLocaleString("fa-IR")} تومان از جمع اقلام سفارش‌های
            پرداخت‌شده (پس از اعمال کد تخفیف و بدون احتساب مالیات و هزینه ارسال) یک امتیاز ثبت
            می‌شود. پاداش هر سفارش به کیف پول مشتری، به‌اندازهٔ درصد سطحِ فعلی او از جمع
            اقلام سفارش (بدون احتساب مالیات، تخفیف و هزینه ارسال) واریز می‌شود. تعداد سطح‌ها، نام،
            سقف امتیاز و درصد پاداش هر سطح را می‌توانید تعیین کنید. اگر مشتری ۳ ماه سفارش نداشته
            باشد، یک سطح پایین می‌آید.
          </p>

          {loading ? (
            <p className="mt-4 text-sm text-cocoa-500">در حال بارگذاری…</p>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              <div className="rounded-2xl bg-sand-50/60 p-3">
                <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                  مبنای امتیاز (مبلغ به ازای هر یک امتیاز — تومان)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={formatThousands(tomanPerPoint)}
                  onChange={(e) => {
                    setSuccess(false);
                    setTomanPerPoint(digitsOnly(e.target.value));
                  }}
                  className="w-full max-w-xs rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400"
                />
                <p className="mt-1 text-[11px] text-cocoa-500">
                  تغییر مبنا فقط روی سفارش‌های جدید اثر دارد و امتیاز سفارش‌های قبلی با همان مبنای
                  زمان ثبت‌شان محاسبه می‌شود.
                </p>
              </div>
              {tiers.map((tier, index) => (
                <div
                  key={tier.key}
                  className="grid grid-cols-1 items-end gap-3 rounded-2xl bg-sand-50/60 p-3 sm:grid-cols-[7rem_1fr_8rem_8rem_auto]"
                >
                  <div>
                    <p className="text-xs font-bold text-cocoa-900">
                      سطح {(index + 1).toLocaleString("fa-IR")}
                    </p>
                    <p className="mt-0.5 text-[11px] text-cocoa-500">{rangeLabel(index)}</p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-cocoa-600">نام سطح</label>
                    <input
                      type="text"
                      maxLength={40}
                      value={tier.name}
                      onChange={(e) => update(tier.key, { name: e.target.value })}
                      className="w-full rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                      سقف امتیاز
                    </label>
                    {index < tiers.length - 1 ? (
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={tier.maxPoints}
                        onChange={(e) => update(tier.key, { maxPoints: digitsOnly(e.target.value) })}
                        className="w-full rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400"
                      />
                    ) : (
                      <p className="rounded-xl bg-white/60 px-3 py-2.5 text-sm text-cocoa-500">بدون سقف</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-cocoa-600">
                      درصد پاداش (٪)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      value={tier.cashbackPercent}
                      onChange={(e) => {
                        const digits = digitsOnly(e.target.value);
                        update(tier.key, {
                          cashbackPercent: digits === "" ? "" : String(Math.min(100, Number(digits))),
                        });
                      }}
                      className="w-full rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeTier(tier.key)}
                    disabled={tiers.length <= 1}
                    aria-label="حذف سطح"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-danger-500 transition-colors hover:bg-white disabled:opacity-30"
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>
              ))}
              {tiers.length < MAX_TIERS && (
                <button
                  type="button"
                  onClick={addTier}
                  className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-sand-300 py-2.5 text-xs font-bold text-sand-500 transition-colors hover:bg-sand-50"
                >
                  <Plus className="h-4 w-4" />
                  افزودن سطح
                </button>
              )}
            </div>
          )}

          {error && <p className="mt-3 text-xs font-semibold text-danger-500">{error}</p>}
          {success && <p className="mt-3 text-xs font-semibold text-sand-500">تغییرات ذخیره شد</p>}

          <button
            type="submit"
            disabled={
              saving ||
              loading ||
              tiers.some((t) => !t.name.trim()) ||
              !ceilingsValid ||
              !(Number(tomanPerPoint) >= 1)
            }
            className="mt-4 rounded-full bg-sand-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(164,72,25,0.6)] transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
          >
            {saving ? "در حال ذخیره…" : "ذخیره تغییرات"}
          </button>
        </div>
      )}
    </form>
  );
}

const customerLabel = (c: AdminCustomer) =>
  `${[c.firstName, c.lastName].filter(Boolean).join(" ") || "بدون نام"} — ${c.phone}`;

/** Admin picks a customer and an amount to add to their wallet, or to deduct from it (capped at their balance). */
function ManageWalletForm({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"credit" | "deduct">("deduct");
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<AdminCustomer[]>([]);
  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !listOpen || selected) return;
    const timer = window.setTimeout(() => {
      adminGetWalletCustomers(1, 8, query.trim())
        .then((res) => setResults(res.items))
        .catch(() => setResults([]));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [open, listOpen, query, selected]);

  const value = Number(amount) || 0;
  const isCredit = mode === "credit";
  const overBalance = !isCredit && !!selected && value > selected.walletBalance;
  const canSubmit = !!selected && value > 0 && !overBalance && !saving;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected || !canSubmit) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const res = isCredit
        ? await adminCreditCustomerWallet(selected.id, value)
        : await adminDeductCustomerWallet(selected.id, value);
      setSuccess(
        `${value.toLocaleString("fa-IR")} تومان ${isCredit ? "اضافه" : "کسر"} شد. موجودی جدید: ${res.walletBalance.toLocaleString("fa-IR")} تومان`,
      );
      setSelected(null);
      setQuery("");
      setAmount("");
      onDone();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "خطا در ثبت تغییر موجودی");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-3xl rounded-[1.5rem] border border-sand-100 bg-white p-5"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-sm font-bold text-cocoa-900"
      >
        <span className="flex items-center gap-2">
          <WalletIcon className="h-4.5 w-4.5 text-sand-500" />
          افزایش یا کسر دستی کیف پول مشتری
        </span>
        <ChevronDown
          className={`h-4.5 w-4.5 text-sand-500 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
          <div className="flex gap-2 sm:col-span-3">
            {(
              [
                ["credit", "افزایش موجودی"],
                ["deduct", "کسر از موجودی"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError(null);
                  setSuccess(null);
                }}
                aria-pressed={mode === m}
                className={`rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                  mode === m
                    ? "bg-sand-500 text-white"
                    : "border border-sand-100 text-cocoa-700 hover:bg-sand-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative">
            <label className="mb-1 block text-xs font-semibold text-cocoa-600">مشتری</label>
            <input
              type="text"
              placeholder="جستجو با نام یا شماره موبایل"
              value={selected ? customerLabel(selected) : query}
              onFocus={() => setListOpen(true)}
              onBlur={() => setListOpen(false)}
              onChange={(e) => {
                setListOpen(true);
                setSelected(null);
                setSuccess(null);
                setQuery(e.target.value);
              }}
              className="w-full rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400"
            />
            {listOpen && !selected && results.length > 0 && (
              <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-sand-100 bg-white shadow-lg">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        setSelected(c);
                        setSuccess(null);
                        setError(null);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start text-xs hover:bg-sand-50"
                    >
                      <span className="text-cocoa-900">{customerLabel(c)}</span>
                      <span className="shrink-0 font-bold text-sand-500">
                        {c.walletBalance.toLocaleString("fa-IR")} تومان
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-cocoa-600">
              {isCredit ? "مبلغ افزایش (تومان)" : "مبلغ کسر (تومان)"}
            </label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={formatThousands(amount)}
              disabled={!selected}
              onChange={(e) => {
                setSuccess(null);
                setAmount(digitsOnly(e.target.value));
              }}
              className="w-full rounded-xl border border-cocoa-900/10 bg-white px-3 py-2.5 text-sm outline-none focus:border-sand-400 disabled:opacity-60"
            />
          </div>
          <button
            type="submit"
            disabled={!canSubmit}
            className="rounded-full bg-sand-500 px-5 py-2.5 text-sm font-bold text-white shadow-[0_10px_20px_-8px_rgba(164,72,25,0.6)] transition-transform hover:scale-[1.02] active:scale-95 disabled:opacity-60"
          >
            {saving ? "در حال اعمال…" : "اعمال"}
          </button>
          <div className="sm:col-span-3">
            {selected && (
              <p className="text-xs text-cocoa-500">
                موجودی کیف پول: {selected.walletBalance.toLocaleString("fa-IR")} تومان
              </p>
            )}
            {isCredit && (
              <p className="mt-1 text-xs text-cocoa-500">
                مبلغ افزوده‌شده مثل پاداش خرید است و اگر تا ۳۰ روز استفاده نشود از کیف پول کسر می‌شود.
              </p>
            )}
            {overBalance && (
              <p className="mt-1 text-xs font-semibold text-danger-500">
                مبلغ نمی‌تواند از موجودی کیف پول مشتری بیشتر باشد
              </p>
            )}
            {error && <p className="mt-1 text-xs font-semibold text-danger-500">{error}</p>}
            {success && <p className="mt-1 text-xs font-semibold text-sand-500">{success}</p>}
          </div>
        </div>
      )}
    </form>
  );
}

function AdminWalletPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [selectedCustomer, setSelectedCustomer] = useState<AdminCustomer | null>(null);
  const [transactions, setTransactions] = useState<AdminWalletTransaction[] | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  const load = useCallback(() => {
    setLoading(true);
    adminGetWalletCustomers(page, pageSize, debouncedSearch)
      .then((res) => {
        setCustomers(res.items);
        setTotal(res.total);
      })
      .finally(() => setLoading(false));
  }, [page, pageSize, debouncedSearch]);

  useEffect(() => {
    load();
  }, [load]);

  const handleQueryChange = useCallback((query: QueryType) => {
    setPage(query.page + 1);
    setPageSize(query.pageSize);
    setSearch((query.filterModel?.quickFilterValues ?? []).join(" "));
  }, []);

  const openTransactions = async (customer: AdminCustomer) => {
    setSelectedCustomer(customer);
    setTransactions(null);
    const res = await adminGetCustomerWalletTransactions(customer.id);
    setTransactions(res.items);
  };

  const columns = useMemo<GridColDef<AdminCustomer>[]>(
    () => [
      {
        field: "name",
        headerName: "نام",
        flex: 1,
        minWidth: 140,
        valueGetter: (_, row) =>
          [row.firstName, row.lastName].filter(Boolean).join(" ") || "بدون نام",
      },
      {
        field: "phone",
        headerName: "موبایل",
        width: 150,
        renderCell: ({ row }) => <span dir="ltr">{row.phone}</span>,
      },
      {
        field: "loyaltyTier",
        headerName: "سطح",
        width: 130,
        align: "center",
        headerAlign: "center",
        valueGetter: (_, row) => row.loyalty?.tier.name ?? "",
      },
      {
        field: "loyaltyPoints",
        headerName: "امتیاز",
        width: 110,
        type: "number",
        align: "center",
        headerAlign: "center",
        valueGetter: (_, row) => row.loyalty?.points ?? 0,
        renderCell: ({ row }) => (row.loyalty?.points ?? 0).toLocaleString("fa-IR"),
      },
      {
        field: "walletBalance",
        headerName: "موجودی کیف پول",
        width: 160,
        renderCell: ({ row }) => (
          <span className="rounded-full bg-sand-50 px-3 py-1 text-xs font-bold text-sand-500">
            {row.walletBalance.toLocaleString("fa-IR")} تومان
          </span>
        ),
      },
      {
        field: "actions",
        headerName: "عملیات",
        width: 130,
        sortable: false,
        filterable: false,
        align: "center",
        headerAlign: "center",
        renderCell: ({ row }) => (
          <div className="flex h-full w-full items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => openTransactions(row)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-sand-100 text-cocoa-700 transition hover:bg-sand-50"
              aria-label="مشاهده تراکنش‌ها"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => router.push(`/admin/orders/new?customerId=${row.id}`)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-sand-100 text-cocoa-700 outline-none transition hover:bg-sand-50 focus-visible:ring-2 focus-visible:ring-sand-400/50"
              aria-label="ثبت سفارش دستی برای این مشتری"
              title="ثبت سفارش دستی"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
            </button>
          </div>
        ),
      },
    ],
    [router],
  );

  const handleExportAll = useCallback(async () => {
    const all = await fetchAllPages((p, ps) => adminGetWalletCustomers(p, ps, debouncedSearch));
    await downloadXlsx("wallet-customers.xlsx", columns, all);
  }, [columns, debouncedSearch]);

  return (
    <div>
      <h1 className="font-display text-xl font-bold text-cocoa-900">کیف پول</h1>

      <div className="mt-4">
        <LoyaltyTiersForm />
      </div>
      <div className="mt-3">
        <ManageWalletForm onDone={load} />
      </div>

      <h2 className="mt-6 text-sm font-bold text-cocoa-900">موجودی مشتریان</h2>
      <div className="mt-3 overflow-hidden rounded-[1.5rem] border border-sand-100 bg-white">
        <CustomDataGrid<AdminCustomer>
          rows={customers}
          rowCount={total}
          columns={columns}
          loading={loading}
          onQueryChange={handleQueryChange}
          localeText={faDataGridLocaleText}
          exportFileName="wallet-customers"
          onExportAll={handleExportAll}
          filterMode="client"
          sortingMode="client"
          getRowHeight={() => 56}
          sx={{ border: "none", height: 720 }}
        />
      </div>

      <Dialog
        open={!!selectedCustomer}
        onClose={() => setSelectedCustomer(null)}
        maxWidth="sm"
        fullWidth
        dir="rtl"
      >
        {selectedCustomer && (
          <>
            <DialogTitle className="font-display text-cocoa-900">
              تراکنش‌های کیف پول{" "}
              {[selectedCustomer.firstName, selectedCustomer.lastName]
                .filter(Boolean)
                .join(" ") || "بدون نام"}
            </DialogTitle>
            <DialogContent dividers>
              {!transactions ? (
                <p className="text-xs text-cocoa-500">در حال بارگذاری…</p>
              ) : transactions.length > 0 ? (
                <div className="flex flex-col gap-2">
                  {transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-xl bg-sand-50/60 p-3 text-xs"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-cocoa-900">
                          {WALLET_TRANSACTION_TYPE_LABELS[tx.type]}
                        </span>
                        <span className="text-cocoa-500">
                          {new Date(tx.createdAt).toLocaleDateString("fa-IR")}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${tx.amount >= 0 ? "text-sand-500" : "text-danger-500"}`}
                        >
                          {tx.amount.toLocaleString("fa-IR")}
                          {tx.amount >= 0 ? "+" : ""} تومان
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-cocoa-500">تراکنشی ثبت نشده است</p>
              )}
            </DialogContent>
          </>
        )}
      </Dialog>
    </div>
  );
}

export default AdminWalletPage;
