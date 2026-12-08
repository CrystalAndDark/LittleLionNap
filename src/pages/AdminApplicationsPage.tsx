import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, X } from "lucide-react";
import { api, ApiError, type ApplicationView, type PagePermission, type Preset } from "../lib/api";
import { EmptyState, ErrorBanner, Modal, Spinner } from "../components/ui";

const tabs = [
  { value: "pending", label: "待审核" },
  { value: "approved", label: "已通过" },
  { value: "rejected", label: "已拒绝" },
];

export default function AdminApplicationsPage() {
  const [status, setStatus] = useState("pending");
  const [items, setItems] = useState<ApplicationView[]>([]);
  const [pages, setPages] = useState<PagePermission[]>([]);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [approveTarget, setApproveTarget] = useState<ApplicationView | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [rejectTarget, setRejectTarget] = useState<ApplicationView | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [rejectError, setRejectError] = useState("");

  const load = useCallback(async (nextStatus: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await api.applications(nextStatus);
      setItems(result.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(status);
  }, [status, load]);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const [pageResult, presetResult] = await Promise.all([api.pages(), api.presets()]);
        setPages(pageResult.items);
        setPresets(presetResult.items);
      } catch {
        // 权限清单加载失败时仍可逐条处理申请，仅影响勾选列表
      }
    };
    bootstrap();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const grouped = useMemo(() => {
    const map = new Map<string, PagePermission[]>();
    for (const page of pages) {
      const group = `${page.platform === "web" ? "Web 端" : "小程序"} · ${page.grp || "其他"}`;
      const list = map.get(group) ?? [];
      list.push(page);
      map.set(group, list);
    }
    return Array.from(map.entries());
  }, [pages]);

  const openApprove = (item: ApplicationView) => {
    const basic = presets.find((preset) => preset.name === "基础版");
    setSelected(basic?.page_keys.filter((key) => pages.some((page) => page.key === key)) ?? []);
    setNote("");
    setApproveTarget(item);
  };

  const togglePage = (key: string) => {
    setSelected((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const applyPreset = (name: string) => {
    const preset = presets.find((item) => item.name === name);
    if (!preset) return;
    setSelected(preset.page_keys.filter((key) => pages.some((page) => page.key === key)));
  };

  const submitApprove = async () => {
    if (!approveTarget || submitting) return;
    setSubmitting(true);
    try {
      const result = await api.review(approveTarget.id, {
        approve: true,
        note,
        page_keys: selected,
      });
      setApproveTarget(null);
      setToast(`已通过，已授予 ${result.application.status === "approved" ? selected.length : 0} 个页面`);
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReject = async () => {
    if (!rejectTarget || submitting) return;
    if (!rejectNote.trim()) {
      setRejectError("请填写拒绝理由");
      return;
    }
    setSubmitting(true);
    try {
      await api.review(rejectTarget.id, { approve: false, note: rejectNote.trim(), page_keys: [] });
      setRejectTarget(null);
      setRejectNote("");
      setToast("已拒绝该申请");
      await load(status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">账号审核</h1>
          <p className="mt-1 text-sm text-slate-500">通过申请时可直接勾选页面权限，默认套用基础版</p>
        </div>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1">
          {tabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={`rounded-md px-3 py-1.5 text-sm transition ${
                status === tab.value ? "bg-blue-50 font-medium text-blue-700" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {toast ? (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {toast}
        </div>
      ) : null}

      {error ? (
        <div className="mt-4">
          <ErrorBanner message={error} />
        </div>
      ) : null}

      <div className="mt-5 space-y-3">
        {loading ? (
          <Spinner label="加载申请列表…" />
        ) : items.length === 0 ? (
          <EmptyState title={status === "pending" ? "暂无待审核申请" : "暂无记录"} hint="新的家长申请会出现在这里" />
        ) : (
          items.map((item) => (
            <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {item.display_name || item.username}
                    <span className="ml-2 text-xs font-normal text-slate-500">@{item.username}</span>
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.phone || "未填手机号"}
                    {item.child_name ? ` · 孩子 ${item.child_name}` : ""}
                    {item.child_grade ? ` · ${item.child_grade}` : ""}
                  </p>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(item.created_at).toLocaleString("zh-CN")}
                </span>
              </div>

              {item.reason ? (
                <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">{item.reason}</p>
              ) : null}

              {item.review_note ? (
                <p className="mt-2 text-xs text-slate-500">审批备注：{item.review_note}</p>
              ) : null}

              {item.status === "pending" ? (
                <div className="mt-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRejectTarget(item);
                      setRejectNote("");
                      setRejectError("");
                    }}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 transition hover:bg-slate-50"
                  >
                    <X size={14} />
                    拒绝
                  </button>
                  <button
                    type="button"
                    onClick={() => openApprove(item)}
                    className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700"
                  >
                    <Check size={14} />
                    通过并授权
                  </button>
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>

      <Modal
        open={Boolean(approveTarget)}
        title={`通过申请 · ${approveTarget?.display_name || approveTarget?.username || ""}`}
        onClose={() => setApproveTarget(null)}
        width="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setApproveTarget(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={submitApprove}
              disabled={submitting || selected.length === 0}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:bg-slate-300"
            >
              {submitting ? "提交中…" : "确认通过"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-slate-600">权限模板</span>
            <select
              defaultValue=""
              onChange={(event) => applyPreset(event.target.value)}
              className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="">选择模板…</option>
              {presets.map((preset) => (
                <option key={preset.id} value={preset.name}>
                  {preset.name}（{preset.page_keys.length} 个页面）
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-400">已选 {selected.length} 个</span>
          </div>

          <div className="space-y-3">
            {grouped.map(([group, list]) => (
              <div key={group}>
                <p className="mb-1 text-xs font-medium text-slate-500">{group}</p>
                <div className="space-y-1">
                  {list.map((page) => (
                    <label key={page.key} className="flex items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={selected.includes(page.key)}
                        onChange={() => togglePage(page.key)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                      />
                      <span className="text-slate-700">{page.name}</span>
                      <code className="ml-auto text-xs text-slate-400">{page.key}</code>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <label className="block">
            <span className="mb-1 block text-sm text-slate-600">备注（可选）</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="给家长的说明"
            />
          </label>
        </div>
      </Modal>

      <Modal
        open={Boolean(rejectTarget)}
        title={`拒绝申请 · ${rejectTarget?.display_name || rejectTarget?.username || ""}`}
        onClose={() => setRejectTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={submitReject}
              disabled={submitting}
              className="rounded-lg bg-red-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-red-700 disabled:bg-slate-300"
            >
              {submitting ? "提交中…" : "确认拒绝"}
            </button>
          </>
        }
      >
        {rejectError ? <ErrorBanner message={rejectError} /> : null}
        <label className="mt-3 block">
          <span className="mb-1 block text-sm text-slate-600">拒绝理由 *</span>
          <textarea
            value={rejectNote}
            onChange={(event) => setRejectNote(event.target.value)}
            rows={4}
            className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder="填写原因，家长登录后会看到"
          />
        </label>
      </Modal>
    </div>
  );
}
