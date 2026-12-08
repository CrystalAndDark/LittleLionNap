import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { LogOut, RefreshCw } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { FullPageLoading } from "../components/guards";

export default function PendingPage() {
  const { session, loading, refresh, logout } = useAuth();
  const navigate = useNavigate();
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    if (!loading && session) {
      const active = session.account.role === "admin" || session.account.status === "active";
      if (active) {
        navigate("/", { replace: true });
      }
    }
  }, [loading, session, navigate]);

  if (loading || !session) {
    return <FullPageLoading label="正在加载账号状态…" />;
  }

  const rejected = session.account.status === "rejected";
  const application = session.application;

  const handleRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div
          className={`mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full text-xl ${
            rejected ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600"
          }`}
        >
          {rejected ? "!" : "…"}
        </div>

        <h1 className="text-lg font-semibold text-slate-900">
          {rejected ? "申请未通过" : "申请审核中"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {rejected
            ? "本次申请未通过，可修改信息后重新提交。"
            : "管理员审核通过后即可使用，通常 1 天内完成。"}
        </p>

        <dl className="mt-6 space-y-2 rounded-xl bg-slate-50 px-4 py-3 text-left text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">登录账号</dt>
            <dd className="font-medium text-slate-800">{session.account.username}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">孩子</dt>
            <dd className="text-slate-800">
              {application?.child_name || "—"}
              {application?.child_grade ? ` · ${application.child_grade}` : ""}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-slate-500">申请时间</dt>
            <dd className="text-slate-800">
              {application ? new Date(application.created_at).toLocaleString("zh-CN") : "—"}
            </dd>
          </div>
          {rejected && application?.review_note ? (
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-slate-500">拒绝理由</dt>
              <dd className="text-right text-slate-800">{application.review_note}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {rejected ? (
            <Link
              to="/register"
              state={{ username: session.account.username }}
              className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              重新申请
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:bg-slate-300"
            >
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
              {refreshing ? "刷新中…" : "刷新状态"}
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
            className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm text-slate-600 transition hover:bg-slate-50"
          >
            <LogOut size={16} />
            退出登录
          </button>
        </div>
      </div>
    </div>
  );
}
