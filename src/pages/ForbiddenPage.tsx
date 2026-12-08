import { Link } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

export default function ForbiddenPage() {
  const { session } = useAuth();

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-600">
        <ShieldAlert size={26} />
      </div>
      <h1 className="text-lg font-semibold text-slate-900">你没有访问该页面的权限</h1>
      <p className="mt-2 text-sm text-slate-500">
        当前账号：{session?.account.username ?? "未登录"}
        {session?.account.role === "user" ? " · 如需开通请联系管理员" : ""}
      </p>
      <Link
        to="/"
        className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
      >
        返回工作台
      </Link>
    </div>
  );
}
