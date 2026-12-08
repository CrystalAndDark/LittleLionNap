const api = require("../../utils/api.js");

const GRADES = ["未入学", "幼儿园", "一年级", "二年级", "三年级", "四年级", "五年级", "六年级", "初中"];

const EMPTY_FORM = {
  username: "",
  password: "",
  confirm: "",
  phone: "",
  display_name: "",
  child_name: "",
  child_grade: "",
  reason: "",
};

Page({
  data: {
    form: EMPTY_FORM,
    grades: GRADES,
    gradeIndex: -1,
    submitting: false,
    error: "",
  },

  onLoad(options) {
    if (options && options.username) {
      this.setData({ "form.username": options.username });
    }
  },

  onInput(event) {
    const field = event.currentTarget.dataset.field;
    this.setData({ ["form." + field]: event.detail.value });
  },

  onGradeChange(event) {
    const index = Number(event.detail.value);
    this.setData({ gradeIndex: index, "form.child_grade": GRADES[index] });
  },

  validate() {
    const form = this.data.form;
    if (!/^[a-zA-Z0-9_]{3,32}$/.test(form.username.trim())) {
      return "用户名需为 3-32 位字母、数字或下划线";
    }
    if (form.password.length < 8) {
      return "密码至少 8 位";
    }
    if (form.password !== form.confirm) {
      return "两次输入的密码不一致";
    }
    if (!form.display_name.trim()) {
      return "请填写昵称";
    }
    if (form.phone && !/^1[0-9]{10}$/.test(form.phone.trim())) {
      return "手机号格式不正确";
    }
    return "";
  },

  async handleSubmit() {
    if (this.data.submitting) return;
    const message = this.validate();
    if (message) {
      this.setData({ error: message });
      return;
    }

    this.setData({ submitting: true, error: "" });
    const form = this.data.form;
    try {
      await api.request("/api/auth/register", "POST", {
        username: form.username.trim(),
        password: form.password,
        phone: form.phone.trim(),
        display_name: form.display_name.trim(),
        child_name: form.child_name.trim(),
        child_grade: form.child_grade,
        reason: form.reason.trim(),
      });

      const result = await api.request("/api/auth/login", "POST", {
        username: form.username.trim(),
        password: form.password,
      });
      const me = await api.request("/api/auth/me");
      api.setSession(result.token, me);
      wx.reLaunch({ url: "/pages/pending/pending" });
    } catch (error) {
      if (error.code === "USERNAME_TAKEN") {
        this.setData({ error: "该用户名已被使用，请换一个" });
      } else if (error.code === "CONFLICT") {
        this.setData({ error: "申请提交失败，请稍后重试" });
      } else {
        this.setData({ error: error.message || "提交失败，请稍后重试" });
      }
    } finally {
      this.setData({ submitting: false });
    }
  },

  goLogin() {
    wx.navigateBack({
      fail: () => wx.reLaunch({ url: "/pages/login/login" }),
    });
  },
});
