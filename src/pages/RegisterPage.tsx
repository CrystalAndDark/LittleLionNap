import { useState, type FormEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { ErrorBanner } from "../components/ui";

const grades = ["未入学", "幼儿园", "一年级", "二年级", "三年级", "四年级", "五年级", "六年级", "初中"];

const initialForm = {
  username: "",
  password: "",
  confirm: "",
  phone: "",
  display_name: "",
  child_name: "",
  child_grade: "",
  reason: "",
};

export default function RegisterPage() {
  const location = useLocation();
  const prefill = (location.state as { username?: string } | null)?.username ?? "";
  const [form, setForm] = useState({ ...initialForm, username: prefill });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const update = (key: keyof typeof initialForm) => (
    event: { target: { value: string } },
  ) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(form.username.trim())) {
      errors.username = "用户名需为 3-32 位字母、数字或下划线";
    }
    if (form.password.length < 8) {
      errors.password = "密码至少 8 位";
    }
    if (form.password !== form.confirm) {
      errors.confirm = "两次输入的密码不一致";
    }
    if (!form.display_name.trim()) {
      errors.display_name = "请填写昵称";
    }
    if (form.phone && !/^1[0-9]{10}$/.test(form.phone.trim())) {
      errors.phone = "手机号格式不正确";
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    if (!validate()) return;

    setSubmitting(true);
    try {
      await api.register({
        username: form.username.trim(),
        password: form.password,
        phone: form.phone.trim(),
        display_name: form.display_name.trim(),
        child_name: form.child_name.trim(),
        child_grade: form.child_grade,
        reason: form.reason.trim(),
      });
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "USERNAME_TAKEN") {
          setFieldErrors((prev) => ({ ...prev, username: err.message }));
        } else {
          setError(err.message);
        }
      } else {
        setError("网络异常，请稍后重试");
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-full bg-blue-50 text-blue-600">
            ✓
          </div>
          <h1 className="text-lg font-semibold text-slate-900">申请已提交</h1>
          <p className="mt-2 text-sm text-slate-500">
            管理员审核通过后即可使用，通常 1 天内完成。请使用「{form.username}」登录查看状态。
          </p>
          <Link
            to="/login"
            className="mt-6 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
          >
            返回登录
          </Link>
        </div>
      </div>
    );
  }

  const inputClass =
    "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">申请开通家长账号</h1>
        <p className="mt-1 text-sm text-slate-500">提交后由管理员审核，通过后按需分配页面权限</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        {error ? <ErrorBanner message={error} /> : null}

        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-800">账号信息</h2>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">用户名 *</span>
              <input value={form.username} onChange={update("username")} className={inputClass} placeholder="字母、数字或下划线" />
              {fieldErrors.username ? <p className="mt-1 text-xs text-red-600">{fieldErrors.username}</p> : null}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">昵称 *</span>
              <input value={form.display_name} onChange={update("display_name")} className={inputClass} placeholder="例如：小狮子爸爸" />
              {fieldErrors.display_name ? <p className="mt-1 text-xs text-red-600">{fieldErrors.display_name}</p> : null}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">手机号</span>
              <input value={form.phone} onChange={update("phone")} className={inputClass} placeholder="用于联系，可不填" />
              {fieldErrors.phone ? <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p> : null}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">密码 *</span>
              <input type="password" value={form.password} onChange={update("password")} className={inputClass} placeholder="至少 8 位" />
              {fieldErrors.password ? <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p> : null}
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">确认密码 *</span>
              <input type="password" value={form.confirm} onChange={update("confirm")} className={inputClass} />
              {fieldErrors.confirm ? <p className="mt-1 text-xs text-red-600">{fieldErrors.confirm}</p> : null}
            </label>
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-slate-800">申请信息</h2>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">孩子昵称</span>
              <input value={form.child_name} onChange={update("child_name")} className={inputClass} placeholder="例如：小狮子" />
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">年级</span>
              <select value={form.child_grade} onChange={update("child_grade")} className={inputClass}>
                <option value="">请选择</option>
                {grades.map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-sm text-slate-600">申请说明</span>
              <textarea
                value={form.reason}
                onChange={update("reason")}
                rows={5}
                className={`${inputClass} resize-none`}
                placeholder="简单说明使用场景，便于管理员审核"
              />
            </label>

            <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
              提交后管理员会在后台看到你的申请，并可一次性勾选可用页面。
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <Link to="/login" className="text-sm text-slate-500 hover:text-slate-800">
            已有账号？去登录
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700 disabled:bg-slate-300"
          >
            {submitting ? "提交中…" : "提交申请"}
          </button>
        </div>
      </form>
    </div>
  );
}
