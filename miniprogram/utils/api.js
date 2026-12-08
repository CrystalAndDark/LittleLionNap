const { API_BASE_URL } = require("../config.js");

const TOKEN_KEY = "littlelion_token";
const ME_KEY = "littlelion_me";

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
      url: API_BASE_URL + path,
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
      fail() {
        const error = new Error("网络异常，请稍后重试");
        error.code = "NETWORK";
        reject(error);
      },
    });
  });
}

module.exports = {
  API_BASE_URL,
  request,
  getToken,
  getMe,
  setSession,
  saveMe,
  clearSession,
};
