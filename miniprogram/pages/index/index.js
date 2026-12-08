const api = require("../../utils/api.js");

const PAGE_LABELS = {
  "web.dashboard": "工作台",
  "web.admin.applications": "账号审核",
  "web.admin.users": "用户与权限",
  "mp.home": "小程序首页",
  "mp.profile": "小程序我的",
};

Page({
  data: {
    loading: true,
    account: null,
    labels: [],
    pageCount: 0,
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

      if (me.account.role !== "admin" && me.account.status !== "active") {
        wx.reLaunch({ url: "/pages/pending/pending" });
        return;
      }

      const labels = me.pages.map((key) => PAGE_LABELS[key] || key);
      this.setData({
        loading: false,
        account: me.account,
        labels: labels,
        pageCount: me.pages.length,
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

  goProfile() {
    wx.navigateTo({ url: "/pages/profile/profile" });
  },
});
