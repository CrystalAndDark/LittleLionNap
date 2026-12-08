import { useAuth } from "../auth/AuthContext";
import { AlertCircle, BookOpen, ClipboardList, FileCheck2 } from "lucide-react";

const pageLabels: Record<string, string> = {
  "web.dashboard": "工作台",
  "web.admin.applications": "账号审核",
  "web.admin.users": "用户与权限",
  "mp.home": "小程序 · 首页",
  "mp.profile": "小程序 · 我的",
};

export default function DashboardPage() {
  const { session } = useAuth();
  if (!session) return null;

  const { account, pages, application } = session;
  const statusLabel =
    account.role === "admin"
      ? "管理员"
      : account.status === "active"
        ? "已通过"
        : account.status === "pending"
          ? "审核中"
          : account.status === "rejected"
            ? "未通过"
            : "已停用";

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            你好，{account.display_name || account.username}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            账号 {account.username} · {statusLabel}
            {application?.child_name ? ` · 孩子 ${application.child_name}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
          已授权 {pages.length} 个页面
        </span>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          { icon: ClipboardList, label: "今日练习", value: "—", hint: "题库模块上线后接入" },
          { icon: FileCheck2, label: "待批改", value: "—", hint: "练习提交后接入" },
          { icon: BookOpen, label: "错题待复习", value: "—", hint: "错题本模块上线后接入" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.label} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center gap-2 text-slate-500">
                <Icon size={16} />
                <span className="text-sm">{item.label}</span>
              </div>
              <p className="mt-3 text-2xl font-semibold text-slate-900">{item.value}</p>
              <p className="mt-1 text-xs text-slate-400">{item.hint}</p>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-800">我的页面权限</h2>
          <p className="mt-1 text-xs text-slate-500">权限由管理员分配，变更后约 30 秒内生效</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {pages.length === 0 ? (
              <p className="text-sm text-slate-500">暂无页面权限，请联系管理员开通。</p>
            ) : (
              pages.map((key) => (
                <span
                  key={key}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700"
                >
                  {pageLabels[key] ?? key}
                </span>
              ))
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <AlertCircle size={16} className="text-amber-500" />
            功能建设中
          </h2>
          <ul className="mt-3 space-y-2 text-sm text-slate-600">
            <li>· 孩子档案与年级信息</li>
            <li>· 题库与布置练习</li>
            <li>· 错题本与学习报告</li>
          </ul>
          <p className="mt-4 text-xs text-slate-400">以上模块复用当前账号与页面权限体系。</p>
        </div>
      </div>
    </div>
  );
}
