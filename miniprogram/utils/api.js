const { API_BASE_URL } = require("../config.js");

const TOKEN_KEY = "littlelion_token";
const ME_KEY = "littlelion_me";
const BASE_URL_KEY = "littlelion_api_base";

// 允许在开发者工具控制台临时切换接口地址，避免改代码：
//   wx.setStorageSync("littlelion_api_base", "http://192.168.1.23:8080")
// 清空后恢复 config.js 中的线上地址。
function getBaseUrl() {
  const override = wx.getStorageSync(BASE_URL_KEY);
  if (typeof override === "string" && override.trim()) {
    return override.trim().replace(/\/+$/, "");
  }
  return API_BASE_URL;
}

function getToken() {
  return wx.getStorageSync(TOKEN_KEY) || "";
}

function getMe() {
  return wx.getStorageSync(ME_KEY) || null;
}

function setSession(token, me) {
  wx.setStorageSync(TOKEN_KEY, token);
  wx.setStorageSync(ME_KEY, me);
}

function saveMe(me) {
  wx.setStorageSync(ME_KEY, me);
}

function clearSession() {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(ME_KEY);
}

function request(path, method, data) {
  return new Promise((resolve, reject) => {
    const header = { "Content-Type": "application/json" };
    const token = getToken();
    if (token) {
      header.Authorization = "Bearer " + token;
    }

    wx.request({
      url: getBaseUrl() + path,
      method: method || "GET",
      data: data,
      header: header,
      success(res) {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(res.data);
          return;
        }
        const body = res.data || {};
        const error = new Error(body.message || "请求失败，请稍后重试");
        error.statusCode = res.statusCode;
        error.code = body.code || "HTTP_ERROR";
        if (res.statusCode === 401) {
          clearSession();
        }
        reject(error);
      },
      fail(res) {
        const detail = res && res.errMsg ? res.errMsg : "request:fail";
        console.error("[api] " + path + " 请求失败：" + detail + "，当前地址：" + getBaseUrl());
        const error = new Error("网络异常，请检查接口地址、域名校验或后端是否已启动");
        error.code = "NETWORK";
        error.detail = detail;
        reject(error);
      },
    });
  });
}

module.exports = {
  API_BASE_URL,
  getBaseUrl,
  request,
  getToken,
  getMe,
  setSession,
  saveMe,
  clearSession,
};
