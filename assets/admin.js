(() => {
  "use strict";

  const state = {
    filter: "all",
    q: "",
    page: 1,
    pages: 1,
    messages: []
  };

  const $ = (selector) => document.querySelector(selector);
  const loginView = $("[data-login-view]");
  const dashboard = $("[data-dashboard]");
  const logoutButton = $("[data-logout]");
  const loginForm = $("[data-login-form]");
  const loginFeedback = $("[data-login-feedback]");
  const searchForm = $("[data-search-form]");
  const list = $("[data-list]");
  const meta = $("[data-meta]");
  const pageLabel = $("[data-page-label]");
  const prevButton = $('[data-page="prev"]');
  const nextButton = $('[data-page="next"]');
  const toast = $("[data-toast]");

  let toastTimer;

  const formatDate = (ts) => {
    const date = new Date(Number(ts) * 1000);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };

  const showToast = (text) => {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), 2400);
  };

  const setLoginFeedback = (text, isError = true) => {
    if (!loginFeedback) return;
    loginFeedback.textContent = text;
    loginFeedback.classList.toggle("is-error", isError);
  };

  const setStat = (name, value) => {
    const target = document.querySelector(`[data-stat="${name}"]`);
    if (target) target.textContent = String(value);
  };

  const renderStats = (stats) => {
    setStat("total", stats.total);
    setStat("visible", stats.visible);
    setStat("hidden", stats.hidden);
    setStat("today", stats.today);
  };

  const renderTabCounts = (stats) => {
    document.querySelectorAll("[data-count]").forEach((element) => {
      const key = element.dataset.count;
      const value = key === "all" ? stats.total : stats[key];
      element.textContent = String(value ?? 0);
    });
  };

  const showLogin = () => {
    if (dashboard) dashboard.hidden = true;
    if (loginView) loginView.hidden = false;
    if (logoutButton) logoutButton.hidden = true;
    setLoginFeedback("");
    window.setTimeout(() => {
      const field = loginForm?.elements.namedItem("password");
      field?.focus();
    }, 60);
  };

  const showDashboard = () => {
    if (loginView) loginView.hidden = true;
    if (dashboard) dashboard.hidden = false;
    if (logoutButton) logoutButton.hidden = false;
    load();
  };

  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers: {
        Accept: "application/json",
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (response.status === 401) {
      showLogin();
      const error = new Error(data.message || "请先登录。");
      error.status = 401;
      throw error;
    }

    if (!response.ok) {
      const error = new Error(data.message || "操作失败。");
      error.status = response.status;
      throw error;
    }

    return data;
  };

  const createItem = (message) => {
    const article = document.createElement("article");
    article.className = `admin-item${message.visible ? "" : " is-hidden"}`;

    const head = document.createElement("div");
    head.className = "admin-item-head";

    const name = document.createElement("strong");
    name.textContent = message.name || "匿名访客";

    const badge = document.createElement("span");
    badge.className = `admin-badge ${message.visible ? "is-on" : "is-off"}`;
    badge.textContent = message.visible ? "展示中" : "已隐藏";

    const time = document.createElement("time");
    time.dateTime = new Date(Number(message.ts) * 1000).toISOString();
    time.textContent = formatDate(message.ts);

    head.append(name, badge, time);

    const body = document.createElement("p");
    body.className = "admin-item-body";
    body.textContent = message.content;

    const actions = document.createElement("div");
    actions.className = "admin-item-actions";

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "admin-action";
    toggle.dataset.action = "toggle";
    toggle.dataset.id = String(message.id);
    toggle.textContent = message.visible ? "隐藏" : "展示";

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "admin-action admin-action--danger";
    remove.dataset.action = "delete";
    remove.dataset.id = String(message.id);
    remove.textContent = "删除";

    actions.append(toggle, remove);

    const main = document.createElement("div");
    main.className = "admin-item-main";
    main.append(head, body);

    article.append(main, actions);
    return article;
  };

  const renderList = (messages) => {
    if (!list) return;

    if (!messages.length) {
      const empty = document.createElement("p");
      empty.className = "admin-empty";
      empty.textContent = state.q ? "没有匹配的留言。" : "这里还没有留言。";
      list.replaceChildren(empty);
      return;
    }

    list.replaceChildren(...messages.map(createItem));
  };

  const renderPagination = (data) => {
    if (pageLabel) {
      pageLabel.textContent = `第 ${data.page} / ${data.pages} 页 · 共 ${data.total} 条`;
    }
    if (prevButton) prevButton.disabled = data.page <= 1;
    if (nextButton) nextButton.disabled = data.page >= data.pages;

    if (meta) {
      meta.textContent = state.q ? `搜索「${state.q}」 · ${data.total} 条结果` : "";
    }
  };

  const load = async () => {
    const params = new URLSearchParams({ filter: state.filter, page: String(state.page) });
    if (state.q) params.set("q", state.q);
    if (meta) meta.textContent = "正在加载……";

    try {
      const data = await api(`/api/admin/messages?${params.toString()}`);
      state.page = data.page;
      state.pages = data.pages;
      state.messages = data.messages;
      renderStats(data.stats);
      renderTabCounts(data.stats);
      renderList(data.messages);
      renderPagination(data);
    } catch (error) {
      if (error.status === 401) return;
      if (meta) meta.textContent = error.message || "加载失败。";
      showToast(error.message || "加载失败。");
    }
  };

  loginForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const passwordField = loginForm.elements.namedItem("password");
    const button = loginForm.querySelector('button[type="submit"]');
    const password = passwordField.value;

    if (!password) {
      setLoginFeedback("先输入密码。");
      passwordField.focus();
      return;
    }

    button.disabled = true;
    setLoginFeedback("正在验证……", false);

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ password })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setLoginFeedback(data.message || "登录失败。");
        return;
      }

      loginForm.reset();
      setLoginFeedback("");
      showDashboard();
    } catch {
      setLoginFeedback("网络不太稳定，稍后再试。");
    } finally {
      button.disabled = false;
    }
  });

  logoutButton?.addEventListener("click", async () => {
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
    } catch {
      // 退出失败也回到登录页，避免卡在旧会话里。
    }
    state.page = 1;
    state.q = "";
    state.filter = "all";
    showLogin();
  });

  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      state.page = 1;
      document.querySelectorAll("[data-filter]").forEach((item) => {
        const active = item === button;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      load();
    });
  });

  searchForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const input = searchForm.elements.namedItem("q");
    state.q = input.value.trim();
    state.page = 1;
    load();
  });

  list?.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;

    const id = Number(button.dataset.id);
    const message = state.messages.find((item) => item.id === id);
    if (!message) return;

    button.disabled = true;

    try {
      if (button.dataset.action === "toggle") {
        const data = await api(`/api/admin/messages/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visible: !message.visible })
        });
        showToast(data.visible ? "已恢复展示。" : "已隐藏。");
        await load();
      } else if (button.dataset.action === "delete") {
        const preview = message.content.length > 40 ? `${message.content.slice(0, 40)}…` : message.content;
        const confirmed = window.confirm(`删除 ${message.name} 的这条留言？\n\n${preview}`);
        if (!confirmed) {
          button.disabled = false;
          return;
        }
        await api(`/api/admin/messages/${id}`, { method: "DELETE" });
        showToast("已删除。");
        await load();
      }
    } catch (error) {
      if (error.status !== 401) showToast(error.message || "操作失败。");
      button.disabled = false;
    }
  });

  prevButton?.addEventListener("click", () => {
    if (state.page <= 1) return;
    state.page -= 1;
    load();
  });

  nextButton?.addEventListener("click", () => {
    if (state.page >= state.pages) return;
    state.page += 1;
    load();
  });

  const checkSession = async () => {
    try {
      const response = await fetch("/api/admin/session", {
        credentials: "same-origin",
        headers: { Accept: "application/json" }
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.authenticated) {
        showDashboard();
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  };

  checkSession();
})();
