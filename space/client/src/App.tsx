import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();
type Dashboard = ApiResponse<typeof api, "getDashboard">;
type SlimItem = Dashboard["slimItems"][number];

const fmt = (n: number) => n.toLocaleString("zh-TW");
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

// 日期一律顯示「月-日＋時間」（MM-DD HH:MM），不顯示年份。
// 儲存格式為 "YYYY-MM-DD HH:MM"；舊紀錄只有日期時，用建立時間
// （台北時間）補上，前提是同一天，避免顯示錯誤時間。
function stamp(value: string, createdAt?: string): string {
  const m = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return value;
  const [, year, month, day, hour, minute] = m;
  if (hour && minute) return `${month}-${day} ${hour}:${minute}`;
  const created = createdAt ? new Date(createdAt) : new Date(NaN);
  if (!Number.isNaN(created.getTime())) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(created);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    if (get("year") === year && get("month") === month && get("day") === day) {
      return `${month}-${day} ${get("hour")}:${get("minute")}`;
    }
  }
  return `${month}-${day}`;
}

const CATEGORY_LABEL: Record<SlimItem["category"], string> = {
  A: "A 可刪／可壓",
  B: "B 待確認",
  C: "C 保留",
};

const STEPS = [
  { title: "盤點量測", desc: "量固定載入檔案大小，找出大戶。" },
  { title: "特例先排除", desc: "根本動不了的（對齊綜述、技能描述、索引）一開始就排除，不進清單。" },
  { title: "列清單", desc: "A 可刪／B 待確認／C 保留，附預估釋放量。" },
  { title: "Chung 核准", desc: "逐項勾選核准，可排除任一項（例如第 4 項器捐協會段落）。" },
  { title: "備份原版", desc: "動手前先備份，隨時可還原。" },
  { title: "執行＋回報", desc: "整理後回報實際釋放量，寫入歷史紀錄。" },
];

function SectionTitle({ children, right }: { children: string; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2 className="text-base font-bold text-[var(--text)]">{children}</h2>
      {right}
    </div>
  );
}

const inputCls =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]";
const btnPrimary =
  "rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50";
const btnGhost =
  "rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] disabled:opacity-50";
const btnSmall =
  "rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs text-[var(--text)] disabled:opacity-50";

export function App() {
  const queryClient = useQueryClient();
  const dashboard = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.getDashboard({}),
  });
  const [notice, setNotice] = useState("");
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  const onError = (e: unknown) =>
    setNotice(e instanceof Error ? e.message : "操作失敗，請再試一次。");

  const seed = useMutation({
    mutationFn: () => api.seedInitialData({}),
    onSuccess: () => setNotice("已載入 12-25 08:29 實測資料。"),
    onError,
    onSettled: invalidate,
  });

  const data = dashboard.data;
  const snapshot = data?.snapshot ?? null;
  const files = data?.files ?? [];
  const fixedTotal = files.reduce((s, f) => s + f.bytes, 0);
  const estNextTotal = files
    .filter((f) => f.tag === "可整理")
    .reduce((s, f) => s + (f.estNextSavingBytes ?? 0), 0);
  const slimItems = data?.slimItems ?? [];
  const pendingSaving = slimItems
    .filter((i) => i.status === "待核准" || i.status === "待盤點")
    .reduce((s, i) => s + i.estSavingBytes, 0);
  const pendingCount = slimItems.filter(
    (i) => i.status === "待核准" || i.status === "待盤點",
  ).length;
  // 已完成的項目不再顯示於清單，下方歷史紀錄已有清理紀錄。
  const visibleSlimItems = slimItems.filter((i) => i.status !== "已完成");
  const openAnomalies = (data?.anomalies ?? []).filter((a) => a.status === "open");
  // 上次精簡釋放只算釋放 > 0 的最新一筆；釋放為 0 的更正紀錄不算。
  const lastHistory =
    data?.history.find((h) => h.freedBytes != null && h.freedBytes > 0) ?? null;
  const maxBytes = Math.max(1, ...files.map((f) => f.bytes));

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-10">
        {/* 呼叫方式：一行小提醒 */}
        <section
          aria-label="呼叫方式"
          className="mt-4 rounded-xl bg-[var(--warn-bg)] px-3 py-2.5"
        >
          <p className="text-[13px] text-[var(--text)] sm:text-sm">
            至聊天室喊<strong className="font-semibold text-[var(--accent)]">「更新監測」</strong>
            ，即可更新監測紀錄與現況
          </p>
        </section>

        {dashboard.isPending && (
          <p className="py-10 text-center text-sm text-[var(--dim)]">載入中…</p>
        )}
        {dashboard.error && (
          <p className="py-10 text-center text-sm text-[var(--dim)]" role="alert">
            載入失敗：{dashboard.error instanceof Error ? dashboard.error.message : "未知錯誤"}
          </p>
        )}

        {data && !snapshot && (
          <section className="mt-6 rounded-2xl bg-[var(--surface)] p-5 text-center">
            <p className="text-sm text-[var(--text)]">監控中心尚無量測資料。</p>
            <button
              type="button"
              className={`${btnPrimary} mt-3`}
              disabled={seed.isPending}
              onClick={() => seed.mutate()}
            >
              載入 12-25 08:29 實測資料
            </button>
          </section>
        )}

        {data && snapshot && (
          <>
            {/* 總覽 */}
            <section aria-label="總覽" className="mt-4 rounded-2xl bg-[var(--surface)] p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-1">
                <h2 className="text-base font-bold text-[var(--text)]">主聊天室上下文</h2>
                <span className="text-xs text-[var(--dim)]">
                  量測 {stamp(snapshot.measuredAt)}・快照，非即時
                </span>
              </div>
              <div className="tnum mt-2 flex flex-wrap items-baseline gap-x-2">
                <span className="text-3xl font-bold text-[var(--text)]">
                  {Math.round((snapshot.usedTokens / snapshot.windowTokens) * 100)}%
                </span>
                <span className="text-sm text-[var(--dim)]">
                  {fmt(snapshot.usedTokens)} / {fmt(snapshot.windowTokens)} tokens
                </span>
              </div>
              <div
                className="relative mt-3 h-4 overflow-visible rounded-full bg-[var(--grey-bg)]"
                role="img"
                aria-label={`上下文已用 ${fmt(snapshot.usedTokens)}，共 ${fmt(snapshot.windowTokens)} tokens，壓縮觸發線 ${fmt(snapshot.compactionTrigger)}`}
              >
                <div
                  className="h-full rounded-full bg-[var(--accent)]"
                  style={{
                    width: `${Math.min(100, (snapshot.usedTokens / snapshot.windowTokens) * 100)}%`,
                  }}
                />
                <div
                  className="absolute -top-1 h-6 w-0.5 bg-[var(--warn)]"
                  style={{
                    left: `${Math.min(100, (snapshot.compactionTrigger / snapshot.windowTokens) * 100)}%`,
                  }}
                />
              </div>
              <div className="tnum mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--dim)]">
                <span>
                  <span className="font-semibold text-[var(--warn)]">｜</span> 壓縮觸發{" "}
                  {fmt(snapshot.compactionTrigger)}
                </span>
                <span>
                  距壓縮還剩{" "}
                  <span className="font-semibold text-[var(--text)]">
                    {fmt(Math.max(0, snapshot.compactionTrigger - snapshot.usedTokens))}
                  </span>{" "}
                  tokens
                </span>
              </div>
              <div className="tnum mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-[var(--bg)] px-2 py-3">
                  <div className="text-lg font-bold text-[var(--text)]">{kb(fixedTotal)}</div>
                  <div className="text-xs text-[var(--dim)]">固定載入總量</div>
                </div>
                <div className="rounded-xl bg-[var(--bg)] px-2 py-3">
                  <div className="text-lg font-bold text-[var(--text)]">
                    {lastHistory?.freedBytes != null ? kb(lastHistory.freedBytes) : "—"}
                  </div>
                  <div className="text-xs text-[var(--dim)]">
                    上次精簡釋放
                    {lastHistory && (
                      <span className="inline-block whitespace-nowrap">
                        ({stamp(lastHistory.recordDate, lastHistory.createdAt)})
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--bg)] px-2 py-3">
                  <div className="text-lg font-bold text-[var(--text)]">{openAnomalies.length}</div>
                  <div className="text-xs text-[var(--dim)]">未處理異常</div>
                </div>
              </div>
            </section>

            {/* 固定載入大戶 */}
            <section aria-label="固定載入大戶" className="mt-6">
              <SectionTitle>固定載入大戶（每回合都付）</SectionTitle>
              <ul className="space-y-2 rounded-2xl bg-[var(--surface)] p-4">
                {files.map((f) => (
                  <FileRow
                    key={f.id}
                    file={f}
                    maxBytes={maxBytes}
                    queued={slimItems.some(
                      (i) =>
                        i.title === `清理 ${f.name}` &&
                        (i.status === "待盤點" ||
                          i.status === "待核准" ||
                          i.status === "已核准"),
                    )}
                    onError={onError}
                    onDone={invalidate}
                    onNotice={setNotice}
                  />
                ))}
              </ul>
              <p className="tnum mt-2 text-xs text-[var(--dim)]">
                合計 {fmt(fixedTotal)} bytes（{kb(fixedTotal)}）；預估共可釋放約{" "}
                {fmt(estNextTotal)} B；人物索引僅載入前段，實際成本低於全檔大小。
              </p>
            </section>

            {/* 待核准清單 */}
            <section aria-label="待核准清單" className="mt-6">
              {/* 標題併入黃色提醒列 */}
              <div className="rounded-xl bg-[var(--warn-bg)] px-3 py-2.5">
                <p className="whitespace-nowrap text-[13px] text-[var(--text)] sm:text-sm">
                  <strong className="text-base font-bold">待核准清單</strong> 至聊天室喊<strong className="font-semibold text-[var(--accent)]">「開始清理」</strong>，即可立即清理
                </p>
              </div>

              <div className="tnum mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--text)]">
                <span>
                  待核准 <strong>{pendingCount}</strong> 項
                </span>
                {pendingSaving > 0 && (
                  <span>
                    待核准預估釋放 <strong>{fmt(pendingSaving)} bytes</strong>（
                    {kb(pendingSaving)}）
                  </span>
                )}
              </div>

              {visibleSlimItems.length === 0 ? (
                <p className="mt-2 rounded-xl bg-[var(--surface)] px-4 py-3 text-sm text-[var(--dim)]">
                  目前沒有待核准項目。從上方按「排入清理」即可納入。
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {visibleSlimItems.map((item) => (
                    <SlimRow
                      key={item.id}
                      item={item}
                      onError={onError}
                      onDone={invalidate}
                    />
                  ))}
                </ul>
              )}
            </section>

            {/* 歷史紀錄 */}
            <section aria-label="歷史紀錄" className="mt-6">
              <SectionTitle>歷史紀錄</SectionTitle>
              {data.history.length === 0 ? (
                <p className="rounded-xl bg-[var(--surface)] px-4 py-3 text-sm text-[var(--dim)]">
                  尚無紀錄。
                </p>
              ) : (
                <ul className="space-y-2">
                  {data.history.map((h) => (
                    <li key={h.id} className="rounded-xl bg-[var(--surface)] px-4 py-3">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="tnum text-xs text-[var(--dim)]">{stamp(h.recordDate, h.createdAt)}</span>
                        <span className="text-sm font-semibold text-[var(--text)]">{h.title}</span>
                        {h.freedBytes != null && (
                          <span className="tnum text-sm font-bold text-[var(--accent)]">
                            −{fmt(h.freedBytes)} bytes
                          </span>
                        )}
                      </div>
                      {h.beforeBytes != null && h.afterBytes != null && (
                        <p className="tnum mt-1 text-xs text-[var(--dim)]">
                          {fmt(h.beforeBytes)} → {fmt(h.afterBytes)} bytes
                        </p>
                      )}
                      {h.note && (
                        <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{h.note}</p>
                      )}
                      {h.backupPath && (
                        <p className="mt-1 break-all text-xs text-[var(--dim)]">
                          備份：{h.backupPath}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 異常清單 */}
            <section aria-label="異常清單" className="mt-6">
              <SectionTitle>異常清單</SectionTitle>
              {openAnomalies.length === 0 ? (
                <p className="rounded-xl bg-[var(--surface)] px-4 py-3 text-sm text-[var(--text)]">
                  目前無異常。
                </p>
              ) : (
                <ul className="space-y-2">
                  {openAnomalies.map((a) => (
                    <AnomalyRow key={a.id} anomaly={a} onError={onError} onDone={invalidate} />
                  ))}
                </ul>
              )}
              <AnomalyForm onError={onError} onDone={invalidate} />
            </section>

            {/* 精簡流程 */}
            <section aria-label="精簡流程" className="mt-6">
              <SectionTitle>精簡流程</SectionTitle>
              <ol className="space-y-2 rounded-2xl bg-[var(--surface)] p-4">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-3">
                    <span className="tnum flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-xs font-bold text-[var(--on-accent)]">
                      {i + 1}
                    </span>
                    <div>
                      <span className="text-sm font-semibold text-[var(--text)]">{s.title}</span>
                      <span className="ml-2 text-xs leading-relaxed text-[var(--dim)]">{s.desc}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {/* 特例排除 */}
            <section aria-label="特例排除" className="mt-6">
              <SectionTitle>特例排除（不進精簡清單）</SectionTitle>
              <ul className="space-y-2">
                {data.exceptions.map((e) => (
                  <li
                    key={e.id}
                    className="rounded-xl bg-[var(--grey-bg)] px-4 py-3 opacity-80"
                  >
                    <p className="leading-relaxed">
                      <span className="text-sm font-semibold text-[var(--dim)]">{e.title}</span>{" "}
                      <span className="text-xs text-[var(--dim)]">{e.reason}</span>
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <footer className="mt-8 space-y-1 text-xs leading-relaxed text-[var(--dim)]">
              <p>
                每週清理：週一約 07:06 自動執行，紀錄保留 14 天；釋放超過 500 MB 或發生錯誤才通知（首次 12-28 07:06）。
              </p>
              <p>
                本頁數字皆為量測快照並標示日期，非即時監控；由助理量測後透過 actions 更新。存取限制：已辨識的非擁有者會被擋下；無 viewer 資訊的呼叫（例如助理代為更新）無法完全強制擁有者限定。
              </p>
            </footer>
          </>
        )}

        {notice && (
          <p
            role="status"
            className="sticky bottom-safe-offset-4 z-10 mt-4 rounded-xl bg-[var(--warn-bg)] px-4 py-3 text-sm text-[var(--text)] shadow-lg"
          >
            {notice}
          </p>
        )}
      </main>
    </div>
  );
}

function FileRow({
  file,
  maxBytes,
  queued,
  onError,
  onDone,
  onNotice,
}: {
  file: Dashboard["files"][number];
  maxBytes: number;
  queued: boolean;
  onError: (e: unknown) => void;
  onDone: () => void;
  onNotice: (msg: string) => void;
}) {
  const excluded = file.tag === "特例排除";
  const requestCleanup = useMutation({
    mutationFn: () => api.requestCleanup({ fileId: file.id }),
    onSuccess: (r) =>
      onNotice(
        r.created
          ? `待核准：${r.title}。要立即清理，請至聊天室喊「開始清理」，助理盤點後列 A/B/C 清單給你核准，核准前不動檔案。`
          : `${r.title} 已在待核准清單中，不用重複排。要立即清理，請至聊天室喊「開始清理」。`,
      ),
    onError,
    onSettled: onDone,
  });
  return (
    <li className={excluded ? "opacity-60" : undefined}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-[var(--text)]">
          {file.name}
        </span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${
            excluded
              ? "bg-[var(--grey-bg)] text-[var(--dim)]"
              : "bg-[var(--warn-bg)] text-[var(--warn)]"
          }`}
        >
          {file.tag}
        </span>
        <span className="tnum text-sm font-semibold text-[var(--text)]">
          {fmt(file.bytes)} B
        </span>
        {!excluded &&
          (queued ? (
            <button
              type="button"
              className={btnSmall}
              aria-label={`${file.name} 待核准`}
              disabled
            >
              待核准
            </button>
          ) : (
            <button
              type="button"
              className={btnSmall}
              aria-label={`排入清理 ${file.name}`}
              disabled={requestCleanup.isPending}
              onClick={() => requestCleanup.mutate()}
            >
              {requestCleanup.isPending ? "排入中…" : "排入清理"}
            </button>
          ))}
      </div>
      <div className="mt-1 h-2 rounded-full bg-[var(--grey-bg)]">
        <div
          className={`h-full rounded-full ${excluded ? "bg-[var(--dim)]" : "bg-[var(--accent)]"}`}
          style={{ width: `${Math.max(1.5, (file.bytes / maxBytes) * 100)}%` }}
        />
      </div>
      <p className="tnum mt-0.5 text-xs text-[var(--dim)]">
        {[
          file.note,
          // 可整理檔案列出預估可釋放量；特例排除不顯示。
          !excluded
            ? file.estNextSavingBytes != null
              ? `預估可釋放約 ${fmt(file.estNextSavingBytes)} B`
              : "預估可釋放：待評估"
            : "",
          `量測 ${stamp(file.measuredAt)}`,
        ]
          .filter(Boolean)
          .join("・")}
      </p>
    </li>
  );
}

function SlimRow({
  item,
  onError,
  onDone,
}: {
  item: SlimItem;
  onError: (e: unknown) => void;
  onDone: () => void;
}) {
  const setStatus = useMutation({
    mutationFn: (status: SlimItem["status"]) =>
      api.updateSlimItemStatus({ id: item.id, status }),
    onError,
    onSettled: onDone,
  });
  const remove = useMutation({
    mutationFn: () => api.deleteSlimItem({ id: item.id }),
    onError,
    onSettled: onDone,
  });

  // 已完成項目不進清單（見 visibleSlimItems），清理成果看下方歷史紀錄。
  // 尚未開始清理的項目統一稱「待核准」（含剛排入、等盤點的）。
  const isPendingApproval =
    item.status === "待盤點" || item.status === "待核准";
  const displayStatus = isPendingApproval ? "待核准" : item.status;
  const dimmed = item.status === "不動";
  // 預估釋放只在核准前顯示；剛排入還沒盤點的不顯示分類標籤與舊備註。
  const detail =
    item.status === "待盤點"
      ? "至聊天室喊「開始清理」即可"
      : item.status === "待核准"
        ? [
            item.estSavingBytes > 0
              ? `預估釋放 ${fmt(item.estSavingBytes)} bytes`
              : "",
            item.note,
          ]
            .filter(Boolean)
            .join("・")
        : item.note;
  return (
    <li className={`rounded-xl bg-[var(--surface)] px-4 py-3 ${dimmed ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        {item.status !== "待盤點" && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              item.category === "A"
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : item.category === "B"
                  ? "bg-[var(--warn-bg)] text-[var(--warn)]"
                  : "bg-[var(--grey-bg)] text-[var(--dim)]"
            }`}
          >
            {CATEGORY_LABEL[item.category]}
          </span>
        )}
        <span className="min-w-0 flex-1 break-words text-sm font-medium text-[var(--text)]">
          {item.title}
        </span>
        <span className="rounded-full bg-[var(--bg)] px-2 py-0.5 text-xs text-[var(--dim)]">
          {displayStatus}
        </span>
      </div>
      {detail && <p className="tnum mt-1 text-xs text-[var(--dim)]">{detail}</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {item.status === "待核准" && (
          <button
            type="button"
            className={btnPrimary}
            aria-label={`核准 ${item.title}`}
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("已核准")}
          >
            核准
          </button>
        )}
        {item.status === "已核准" && (
          <>
            <button
              type="button"
              className={btnPrimary}
              aria-label={`完成 ${item.title}`}
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("已完成")}
            >
              標記完成
            </button>
            <button
              type="button"
              className={btnGhost}
              aria-label={`取消核准 ${item.title}`}
              disabled={setStatus.isPending}
              onClick={() => setStatus.mutate("待核准")}
            >
              取消核准
            </button>
          </>
        )}
        {item.status === "不動" && (
          <button
            type="button"
            className={btnGhost}
            aria-label={`恢復待核准 ${item.title}`}
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate("待核准")}
          >
            恢復待核准
          </button>
        )}
        {isPendingApproval && (
          <button
            type="button"
            className={btnGhost}
            aria-label={`刪除 ${item.title}`}
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            刪除
          </button>
        )}
      </div>
    </li>
  );
}

function AnomalyRow({
  anomaly,
  onError,
  onDone,
}: {
  anomaly: Dashboard["anomalies"][number];
  onError: (e: unknown) => void;
  onDone: () => void;
}) {
  const resolve = useMutation({
    mutationFn: () => api.resolveAnomaly({ id: anomaly.id }),
    onError,
    onSettled: onDone,
  });
  return (
    <li className="rounded-xl bg-[var(--warn-bg)] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 break-words text-sm font-semibold text-[var(--text)]">
          {anomaly.title}
        </span>
        <button
          type="button"
          className={btnGhost}
          aria-label={`標記已處理 ${anomaly.title}`}
          disabled={resolve.isPending}
          onClick={() => resolve.mutate()}
        >
          已處理
        </button>
      </div>
      {anomaly.detail && (
        <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{anomaly.detail}</p>
      )}
    </li>
  );
}

function AnomalyForm({
  onError,
  onDone,
}: {
  onError: (e: unknown) => void;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [error, setError] = useState("");
  const add = useMutation({
    mutationFn: () => api.addAnomaly({ title: title.trim(), detail: detail.trim() }),
    onSuccess: () => {
      setTitle("");
      setDetail("");
      setOpen(false);
    },
    onError,
    onSettled: onDone,
  });
  if (!open)
    return (
      <button type="button" className={`${btnGhost} mt-3 w-full`} onClick={() => setOpen(true)}>
        ＋ 新增異常（已查證才加）
      </button>
    );
  return (
    <form
      className="mt-3 space-y-2 rounded-2xl bg-[var(--surface)] p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) {
          setError("請填異常標題。");
          return;
        }
        setError("");
        add.mutate();
      }}
    >
      <label className="block text-xs text-[var(--dim)]">
        異常標題
        <input
          {...FIELDS.addAnomaly.title}
          aria-label="異常標題"
          className={inputCls}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="block text-xs text-[var(--dim)]">
        細節（選填）
        <input
          {...FIELDS.addAnomaly.detail}
          aria-label="異常細節"
          className={inputCls}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
      </label>
      {error && <p className="text-xs text-[var(--warn)]">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className={btnPrimary} disabled={add.isPending}>
          加入異常清單
        </button>
        <button type="button" className={btnGhost} onClick={() => setOpen(false)}>
          取消
        </button>
      </div>
    </form>
  );
}

