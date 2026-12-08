const api = require("../../utils/api.js");

function formatTime(value) {
  if (!value) return "—";
  return value.replace("T", " ").slice(0, 16);
}

Page({
  data: {
    loading: true,
    rejected: false,
    account: null,
    application: {},
    appliedAt: "—",
    error: "",
  },

  onShow() {
    this.load();
  },

  onPullDownRefresh() {
    this.load().then(() => wx.stopPullDownRefresh());
  },

  async load() {
    if (!api.getToken()) {
      wx.reLaunch({ url: "/pages/login/login" });
      return;
    }

    try {
      const me = await api.request("/api/auth/me");
      api.saveMe(me);
      if (me.account.role === "admin" || me.account.status === "active") {
        wx.reLaunch({ url: "/pages/index/index" });
        return;
      }
      this.setData({
        loading: false,
        rejected: me.account.status === "rejected",
        account: me.account,
        application: me.application || {},
        appliedAt: me.application ? formatTime(me.application.created_at) : "—",
        error: "",
      });
    } catch (error) {
      if (error.statusCode === 401) {
        api.clearSession();
        wx.reLaunch({ url: "/pages/login/login" });
        return;
      }
      this.setData({ loading: false, error: error.message || "加载失败，请下拉重试" });
    }
  },

  refresh() {
    this.setData({ loading: true });
    this.load();
  },

  reapply() {
    const username = this.data.account ? this.data.account.username : "";
    wx.navigateTo({ url: "/pages/register/register?username=" + encodeURIComponent(username) });
  },

  logout() {
    api.clearSession();
    wx.reLaunch({ url: "/pages/login/login" });
  },
});
