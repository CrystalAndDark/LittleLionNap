const api = require("../../utils/api.js");

const PAGE_LABELS = {
  "web.dashboard": "工作台",
  "web.admin.applications": "账号审核",
  "web.admin.users": "用户与权限",
  "mp.home": "小程序首页",
  "mp.profile": "小程序我的",
};

const STATUS_LABELS = {
  active: "已通过",
  pending: "待审核",
  rejected: "未通过",
  disabled: "已停用",
};

Page({
  data: {
    loading: true,
    account: null,
    statusLabel: "",
    wechatBound: false,
    labels: [],
    error: "",
    busy: false,
  },

  onShow() {
    this.load();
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
      this.setData({
        loading: false,
        account: me.account,
        statusLabel: STATUS_LABELS[me.account.status] || me.account.status,
        wechatBound: me.wechat_bound,
        labels: me.pages.map((key) => PAGE_LABELS[key] || key),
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

  bindWechat() {
    if (this.data.busy) return;
    wx.login({
      success: async (res) => {
        if (!res.code) {
          this.setData({ error: "无法获取微信登录凭证" });
          return;
        }
        this.setData({ busy: true, error: "" });
        try {
          await api.request("/api/auth/wechat/bind", "POST", { code: res.code });
          wx.showToast({ title: "绑定成功", icon: "success" });
          await this.load();
        } catch (error) {
          this.setData({ error: error.message || "绑定失败，请稍后重试" });
        } finally {
          this.setData({ busy: false });
        }
      },
      fail: () => this.setData({ error: "微信登录不可用，请稍后重试" }),
    });
  },

  unbindWechat() {
    wx.showModal({
      title: "解除微信绑定",
      content: "解绑后将无法使用微信一键登录，确定继续吗？",
      success: async (res) => {
        if (!res.confirm) return;
        this.setData({ busy: true, error: "" });
        try {
          await api.request("/api/auth/wechat/bind", "DELETE");
          wx.showToast({ title: "已解绑", icon: "success" });
          await this.load();
        } catch (error) {
          this.setData({ error: error.message || "解绑失败，请稍后重试" });
        } finally {
          this.setData({ busy: false });
        }
      },
    });
  },

  logout() {
    api.clearSession();
    wx.reLaunch({ url: "/pages/login/login" });
  },
});
