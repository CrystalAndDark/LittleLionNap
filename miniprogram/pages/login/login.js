const api = require("../../utils/api.js");

function routeFor(me) {
  const active = me.account.role === "admin" || me.account.status === "active";
  return active ? "/pages/index/index" : "/pages/pending/pending";
}

Page({
  data: {
    username: "",
    password: "",
    submitting: false,
    error: "",
  },

  onLoad() {
    if (api.getToken()) {
      this.bootstrap();
    }
  },

  async bootstrap() {
    try {
      const me = await api.request("/api/auth/me");
      api.saveMe(me);
      wx.reLaunch({ url: routeFor(me) });
    } catch (error) {
      api.clearSession();
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ [field]: event.detail.value });
  },

  async enterWithToken(result) {
    const me = await api.request("/api/auth/me");
    api.setSession(result.token, me);
    wx.reLaunch({ url: routeFor(me) });
  },

  async handleLogin() {
    if (this.data.submitting) return;
    const username = this.data.username.trim();
    const password = this.data.password;
    if (!username || !password) {
      this.setData({ error: "请输入用户名与密码" });
      return;
    }

    this.setData({ submitting: true, error: "" });
    try {
      const result = await api.request("/api/auth/login", "POST", { username, password });
      await this.enterWithToken(result);
    } catch (error) {
      this.setData({ error: error.message || "登录失败，请稍后重试" });
    } finally {
      this.setData({ submitting: false });
    }
  },

  handleWechat() {
    if (this.data.submitting) return;
    wx.login({
      success: async (res) => {
        if (!res.code) {
          this.setData({ error: "微信登录失败，请重试" });
          return;
        }
        this.setData({ submitting: true, error: "" });
        try {
          const result = await api.request("/api/auth/wechat/login", "POST", { code: res.code });
          await this.enterWithToken(result);
        } catch (error) {
          if (error.code === "NOT_BOUND") {
            wx.showModal({
              title: "尚未绑定微信",
              content: "请先用账号密码登录，然后在「我的」中绑定微信。",
              showCancel: false,
            });
          } else {
            this.setData({ error: error.message || "微信登录失败" });
          }
        } finally {
          this.setData({ submitting: false });
        }
      },
      fail: () => this.setData({ error: "无法获取微信登录凭证" }),
    });
  },

  goRegister() {
    wx.navigateTo({ url: "/pages/register/register" });
  },
});
