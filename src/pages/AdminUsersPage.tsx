import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { api, ApiError, type PagePermission, type UserView } from "../lib/api";
import { EmptyState, ErrorBanner, Modal, Spinner } from "../components/ui";

const statusOptions = [
  { value: "", label: "全部状态" },
  { value: "active", label: "已通过" },
  { value: "pending", label: "待审核" },
  { value: "rejected", label: "未通过" },
  { value: "disabled", label: "已停用" },
];

const statusStyles: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-700",
  rejected: "bg-red-50 text-red-700",
  disabled: "bg-slate-100 text-slate-600",
};

const statusLabels: Record<string, string> = {
  active: "已通过",
  pending: "待审核",
  rejected: "未通过",
  disabled: "已停用",
};

export default function AdminUsersPage() {
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  const [items, setItems] = useState<UserView[]>([]);
  const [pages, setPages] = useState<PagePermission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  const [editTarget, setEditTarget] = useState<UserView | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const [statusTarget, setStatusTarget] = useState<{ user: UserView; next: "active" | "disabled" } | null>(null);

  const load = useCallback(async (q: string, nextStatus: string) => {
    setLoading(true);
    setError("");
    try {
      const result = await api.users({ q, status: nextStatus });
      setItems(result.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "加载失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load("", "");
  }, [load]);

  useEffect(() => {
    const bootstrap = async () => {
      try {
        const result = await api.pages();
        setPages(result.items);
      } catch {
        // 页面清单加载失败只影响弹窗内容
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

  const openEdit = (user: UserView) => {
    setSelected(user.page_keys);
    setEditTarget(user);
  };

  const togglePage = (key: string) => {
    setSelected((prev) => (prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]));
  };

  const submitPages = async () => {
    if (!editTarget || submitting) return;
    setSubmitting(true);
    try {
      await api.replacePages(editTarget.id, selected);
      setEditTarget(null);
      setToast("已保存，30 秒内生效");
      await load(keyword, status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const submitStatus = async () => {
    if (!statusTarget || submitting) return;
    setSubmitting(true);
    try {
      await api.setStatus(statusTarget.user.id, statusTarget.next);
      setToast(statusTarget.next === "disabled" ? "账号已停用" : "账号已恢复");
      setStatusTarget(null);
      await load(keyword, status);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "操作失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">用户与权限</h1>
          <p className="mt-1 text-sm text-slate-500">按人调整页面权限，停用后账号立即失效</p>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            load(keyword, status);
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <div className="relative">
            <Search size={15} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="搜索用户名或昵称"
              className="w-52 rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              load(keyword, event.target.value);
            }}
            className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
          >
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
          >
            查询
          </button>
        </form>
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

      <div className="mt-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <Spinner label="加载用户列表…" />
        ) : items.length === 0 ? (
          <EmptyState title="暂无用户" hint="家长注册后会出现在这里" />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((user) => (
              <li key={user.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-slate-900">
                    {user.display_name || user.username}
                    {user.role === "admin" ? (
                      <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[11px] text-blue-700">管理员</span>
                    ) : null}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    @{user.username}
                    {user.phone ? ` · ${user.phone}` : ""}
                    {user.wechat_bound ? " · 微信已绑定" : ""}
                  </p>
                </div>

                <span className={`rounded-full px-2.5 py-1 text-xs ${statusStyles[user.status] ?? "bg-slate-100"}`}>
                  {statusLabels[user.status] ?? user.status}
                </span>

                <span className="w-24 text-xs text-slate-500">
                  页面 {user.role === "admin" ? "全部" : `${user.page_keys.length} 个`}
                </span>

                <div className="flex gap-2">
                  {user.role === "admin" ? (
                    <span className="text-xs text-slate-400">管理员无需配置</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(user)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition hover:bg-slate-50"
                      >
                        调整权限
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setStatusTarget({ user, next: user.status === "disabled" ? "active" : "disabled" })
                        }
                        className={`rounded-lg border px-3 py-1.5 text-xs transition ${
                          user.status === "disabled"
                            ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                            : "border-red-200 text-red-600 hover:bg-red-50"
                        }`}
                      >
                        {user.status === "disabled" ? "恢复" : "停用"}
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal
        open={Boolean(editTarget)}
        title={`调整权限 · ${editTarget?.display_name || editTarget?.username || ""}`}
        onClose={() => setEditTarget(null)}
        width="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={submitPages}
              disabled={submitting}
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:bg-slate-300"
            >
              {submitting ? "保存中…" : "保存"}
            </button>
          </>
        }
      >
        <p className="mb-3 text-xs text-slate-500">已选 {selected.length} 个页面，取消勾选后该家长将无法访问对应页面。</p>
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
      </Modal>

      <Modal
        open={Boolean(statusTarget)}
        title={statusTarget?.next === "disabled" ? "停用账号" : "恢复账号"}
        onClose={() => setStatusTarget(null)}
        footer={
          <>
            <button
              type="button"
              onClick={() => setStatusTarget(null)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              取消
            </button>
            <button
              type="button"
              onClick={submitStatus}
              disabled={submitting}
              className={`rounded-lg px-4 py-1.5 text-sm font-medium text-white transition disabled:bg-slate-300 ${
                statusTarget?.next === "disabled" ? "bg-red-600 hover:bg-red-700" : "bg-emerald-600 hover:bg-emerald-700"
              }`}
            >
              {submitting ? "处理中…" : "确认"}
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {statusTarget?.next === "disabled"
            ? `停用后「${statusTarget?.user.display_name || statusTarget?.user.username}」将立即退出登录，且无法再次登录。`
            : `恢复后「${statusTarget?.user.display_name || statusTarget?.user.username}」可重新登录并使用已授权页面。`}
        </p>
      </Modal>
    </div>
  );
}
