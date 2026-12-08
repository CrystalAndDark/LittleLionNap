import { useEffect, useState } from "react";

interface HelloResponse {
  message: string;
  from: string;
  time: string;
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

const HomePage = () => {
  const [apiStatus, setApiStatus] = useState<"loading" | "success" | "error">("loading");
  const [apiMessage, setApiMessage] = useState("正在连接 Go 后端…");

  useEffect(() => {
    const controller = new AbortController();

    const loadHello = async () => {
      if (!API_BASE_URL) {
        setApiStatus("error");
        setApiMessage("VITE_API_BASE_URL 未配置");
        return;
      }

      try {
        const response = await fetch(`${API_BASE_URL}/api/hello?from=react`, {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data: unknown = await response.json();
        if (
          typeof data === "object" &&
          data !== null &&
          "message" in data &&
          "from" in data &&
          "time" in data &&
          typeof data.message === "string" &&
          typeof data.from === "string" &&
          typeof data.time === "string"
        ) {
          const hello: HelloResponse = {
            message: data.message,
            from: data.from,
            time: data.time,
          };
          setApiStatus("success");
          setApiMessage(`${hello.message} · from=${hello.from} · ${hello.time}`);
          return;
        }

        throw new Error("Unexpected API response");
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setApiStatus("error");
        setApiMessage(error instanceof Error ? error.message : "请求失败");
      }
    };

    loadHello();
    return () => controller.abort();
  }, []);

  const statusLabel =
    apiStatus === "loading" ? "连接中" : apiStatus === "success" ? "连接成功" : "连接失败";

  return (
    <div className="container mx-auto max-w-4xl px-4 py-16">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold text-gray-900">欢迎使用 CloudBase</h1>
        <p className="text-lg text-gray-600">基于 React + Vite + Tailwind CSS，快速开始构建您的应用</p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-3">
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-2 font-semibold text-gray-900">数据库</h3>
          <p className="text-sm text-gray-600">使用 NoSQL 或 MySQL 存储数据</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-2 font-semibold text-gray-900">云函数</h3>
          <p className="text-sm text-gray-600">Serverless 后端逻辑</p>
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h3 className="mb-2 font-semibold text-gray-900">认证</h3>
          <p className="text-sm text-gray-600">内置多种登录方式</p>
        </div>
      </div>

      <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6">
        <h3 className="mb-2 font-semibold text-gray-900">Go 后端（CloudRun）</h3>
        <p
          className={
            apiStatus === "success"
              ? "text-sm font-medium text-green-700"
              : apiStatus === "error"
                ? "text-sm font-medium text-red-700"
                : "text-sm font-medium text-gray-500"
          }
        >
          {statusLabel}
        </p>
        <p className="mt-2 break-all text-sm text-gray-600">{apiMessage}</p>
      </div>
    </div>
  );
};

export default HomePage;
