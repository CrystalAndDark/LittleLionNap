const { API_BASE_URL } = require("../../config.js");

Page({
  data: {
    apiStatus: "检测中...",
    apiMessage: "",
  },

  onLoad() {
    this.fetchHello();
  },

  fetchHello() {
    wx.request({
      url: `${API_BASE_URL}/api/hello?from=miniprogram`,
      method: "GET",
      success: (res) => {
        const data = res.data;
        if (res.statusCode === 200 && data && data.message) {
          this.setData({
            apiStatus: "连接成功",
            apiMessage: `${data.message} · from=${data.from || "miniprogram"}`,
          });
          return;
        }
        this.setData({
          apiStatus: "连接失败",
          apiMessage: `HTTP ${res.statusCode}`,
        });
      },
      fail: (error) => {
        this.setData({
          apiStatus: "连接失败",
          apiMessage: error.errMsg || "未知错误",
        });
      },
    });
  },
});
