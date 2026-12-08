import { Link, NavLink, useNavigate } from "react-router-dom";
import { ClipboardCheck, LayoutDashboard, LogOut, Users } from "lucide-react";
import { useAuth } from "../auth/AuthContext";

const menu = [
  { page: "web.dashboard", to: "/", label: "工作台", icon: LayoutDashboard, end: true },
  { page: "web.admin.applications", to: "/admin/applications", label: "账号审核", icon: ClipboardCheck },
  { page: "web.admin.users", to: "/admin/users", label: "用户与权限", icon: Users },
];

const Navbar = () => {
  const { session, hasPage, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <Link
          to={session ? "/" : "/login"}
          className="flex items-center gap-2 text-base font-semibold text-slate-900"
        >
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-600 text-sm font-bold text-white">
            LL
          </span>
          LittleLionNap
        </Link>

        {session ? (
          <div className="order-3 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
            {menu
              .filter((item) => hasPage(item.page))
              .map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm transition ${
                        isActive
                          ? "bg-blue-50 font-medium text-blue-700"
                          : "text-slate-600 hover:bg-slate-100"
                      }`
                    }
                  >
                    <Icon size={16} />
                    {item.label}
                  </NavLink>
                );
              })}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-3">
          {session ? (
            <>
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-slate-800">{session.account.display_name}</p>
                <p className="text-xs text-slate-500">
                  {session.account.role === "admin" ? "管理员" : "家长账号"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-600 transition hover:bg-slate-50"
              >
                <LogOut size={14} />
                退出
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm text-slate-600 hover:text-slate-900">
                登录
              </Link>
              <Link
                to="/register"
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-blue-700"
              >
                申请开通
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
};

export default Navbar;
