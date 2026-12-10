(() => {
  "use strict";

  const root = document.documentElement;
  const header = document.querySelector("[data-header]");
  const menuToggle = document.querySelector(".menu-toggle");
  const siteNav = document.querySelector(".site-nav");
  const navLinks = [...document.querySelectorAll(".site-nav a")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const revealAll = () => {
    document.querySelectorAll(".reveal").forEach((element) => {
      element.classList.add("is-visible");
    });
  };

  window.addEventListener("error", revealAll, { once: true });

  const syncHeader = () => {
    header?.classList.toggle("is-scrolled", window.scrollY > 24);
  };

  syncHeader();
  window.addEventListener("scroll", syncHeader, { passive: true });

  const closeMenu = () => {
    if (!menuToggle || !siteNav) return;
    menuToggle.setAttribute("aria-expanded", "false");
    siteNav.classList.remove("is-open");
    document.body.classList.remove("menu-open");
  };

  menuToggle?.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    siteNav?.classList.toggle("is-open", !isOpen);
    document.body.classList.toggle("menu-open", !isOpen);
  });

  navLinks.forEach((link) => link.addEventListener("click", closeMenu));

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeMenu();
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth > 860) closeMenu();
  });

  if (!reduceMotion && "IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -7% 0px", threshold: 0.08 }
    );

    document.querySelectorAll(".reveal").forEach((element) => revealObserver.observe(element));
  } else {
    revealAll();
  }

  const sections = [...document.querySelectorAll("main section[id]")];
  if ("IntersectionObserver" in window) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (!visible) return;

        navLinks.forEach((link) => {
          const target = link.getAttribute("href")?.slice(1);
          link.classList.toggle("is-active", target === visible.target.id);
        });
      },
      { rootMargin: "-24% 0px -62% 0px", threshold: [0, 0.1, 0.3] }
    );

    sections.forEach((section) => navObserver.observe(section));
  }

  const projects = {
    lamp: {
      category: "SMART HOME / SELF-INITIATED",
      title: "人走灯关",
      year: "2024—至今",
      lead: "让家里的灯知道人什么时候真的离开，而不是被一阵风吹灭。",
      role: "产品设计、规则设计、开发",
      field: "毫米波雷达、门窗传感器、本地自动化",
      takeaway: "从真实误触出发，而不是堆更多传感器",
      story: [
        [
          "为什么做",
          "家里的灯经常整晚亮着，但普通感应灯又会在人安静坐着时误灭。问题不是“有没有传感器”，而是怎样更可靠地理解一个房间里正在发生什么。"
        ],
        [
          "怎么做的",
          "用毫米波雷达捕捉微小动作，再叠加门窗传感器状态做交叉判断。不同房间使用不同延时，规则跑在本地网关上，断网时也能正常开关灯。"
        ]
      ]
    },
    web: {
      category: "WEB DESIGN / DEVELOPMENT",
      title: "个人建站系统",
      year: "2025—至今",
      lead: "把网站做成交付之后，不找开发也能继续更新的样子。",
      role: "信息架构、视觉设计、前端开发",
      field: "HTML、CSS、JavaScript、静态站点",
      takeaway: "可维护性本身就是产品体验",
      story: [
        [
          "为什么做",
          "许多小网站上线时看起来不错，三个月后却没人敢改一个字。页面本身并不难，难的是让内容、结构和维护方式都足够直观。"
        ],
        [
          "怎么做的",
          "把站点拆成清楚的一组静态页面，内容集中管理，样式只保留一套变量，没有必须的构建步骤。交付时附上“改哪里”的对照说明。"
        ]
      ]
    },
    panel: {
      category: "INTERFACE / PERSONAL TOOL",
      title: "家庭状态面板",
      year: "2025",
      lead: "一屏看完每个房间，而不是在四个 App 之间来回确认。",
      role: "交互设计、前端开发、数据呈现",
      field: "单页界面、传感器数据、信息降噪",
      takeaway: "把“全部信息”压缩成“此刻需要的信息”",
      story: [
        [
          "为什么做",
          "占用、灯光、插座和温度散落在不同系统里。想知道家里现在的状态，要翻好几个应用，还不一定对得上。"
        ],
        [
          "怎么做的",
          "每个房间只保留最关键的状态和最近变化时间，异常项才被突出。移动端进一步做减法，用更少的信息回答最常见的问题。"
        ]
      ]
    },
    snap: {
      category: "CROSS-BORDER / PRODUCT + ENGINEERING",
      title: "SnapGlobal 拍照识货",
      year: "2026",
      lead: "让海外用户用一张照片，找到中国供应链里的同款与到手价。",
      role: "产品设计、前后端开发、数据库与部署",
      field: "多模态识图、跨平台比价、多币种本地化、订单状态机",
      takeaway: "先跑通一个市场，比同时铺开十个国家更重要",
      story: [
        [
          "为什么做",
          "海外用户看到一件中国商品，常常知道长什么样，却说不出品牌型号，更难把它翻译成外语关键词。语言、尺码、货币和关税叠在一起，比价变成了一件很累的事。"
        ],
        [
          "怎么做的",
          "把拍照识图放在第一步：图片先转成品类与候选商品，再做跨平台比价、币种换算和本地化标题；订单、地址簿、会员和运营后台围绕这条链路补齐。技术栈是 Flask + MySQL，前后端都自己写。"
        ]
      ]
    }
  };

  const dialog = document.querySelector("[data-dialog]");
  const dialogKicker = dialog?.querySelector("[data-dialog-kicker]");
  const dialogTitle = dialog?.querySelector("[data-dialog-title]");
  const dialogYear = dialog?.querySelector("[data-dialog-year]");
  const dialogLead = dialog?.querySelector("[data-dialog-lead]");
  const dialogRole = dialog?.querySelector("[data-dialog-role]");
  const dialogField = dialog?.querySelector("[data-dialog-field]");
  const dialogTakeaway = dialog?.querySelector("[data-dialog-takeaway]");
  const dialogStory = dialog?.querySelector("[data-dialog-story]");
  const dialogClose = dialog?.querySelector("[data-dialog-close]");
  const dialogContact = dialog?.querySelector("[data-dialog-contact]");

  const openProject = (projectKey) => {
    const project = projects[projectKey];
    if (!project || !dialog || !dialogStory) return;

    dialogKicker.textContent = project.category;
    dialogTitle.textContent = project.title;
    dialogYear.textContent = project.year;
    dialogLead.textContent = project.lead;
    dialogRole.textContent = project.role;
    dialogField.textContent = project.field;
    dialogTakeaway.textContent = project.takeaway;
    dialogStory.replaceChildren(
      ...project.story.map(([heading, copy]) => {
        const paragraph = document.createElement("p");
        const strong = document.createElement("strong");
        strong.textContent = heading;
        paragraph.append(strong, document.createTextNode(copy));
        return paragraph;
      })
    );

    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    }
  };

  document.querySelectorAll("[data-project]").forEach((button) => {
    button.addEventListener("click", () => openProject(button.dataset.project));
  });

  dialogClose?.addEventListener("click", () => dialog.close());
  dialogContact?.addEventListener("click", () => dialog.close());

  dialog?.addEventListener("click", (event) => {
    const bounds = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom;
    if (!inside) dialog.close();
  });

  if (!reduceMotion) {
    document.querySelectorAll("[data-tilt]").forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const bounds = card.getBoundingClientRect();
        const x = ((event.clientX - bounds.left) / bounds.width) * 100;
        const y = ((event.clientY - bounds.top) / bounds.height) * 100;
        card.style.setProperty("--shine-x", `${x}%`);
        card.style.setProperty("--shine-y", `${y}%`);
      });
    });
  }

  const feedback = document.querySelector(".copy-feedback");
  let feedbackTimer;

  const copyText = async (text) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const temporary = document.createElement("textarea");
    temporary.value = text;
    temporary.setAttribute("readonly", "");
    temporary.style.position = "fixed";
    temporary.style.opacity = "0";
    document.body.append(temporary);
    temporary.select();
    const succeeded = document.execCommand("copy");
    temporary.remove();
    if (!succeeded) throw new Error("Copy command failed");
  };

  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const value = button.dataset.copy;
      try {
        await copyText(value);
        button.classList.add("is-copied");
        const label = button.querySelector("small");
        if (label) label.textContent = "已复制";
        if (feedback) feedback.textContent = `已复制：${value}`;
        window.clearTimeout(feedbackTimer);
        feedbackTimer = window.setTimeout(() => {
          button.classList.remove("is-copied");
          if (label) label.textContent = button.dataset.copy === "Lzliiin0812" ? "Lzliiin0812" : "点击复制";
          if (feedback) feedback.textContent = "";
        }, 2400);
      } catch {
        if (feedback) feedback.textContent = `复制失败，请手动复制：${value}`;
      }
    });
  });

  /* ---------- Guestbook ---------- */
  const guestbookForm = document.querySelector("[data-guestbook-form]");
  const guestbookItems = document.querySelector("[data-guestbook-items]");
  const guestbookCount = document.querySelector("[data-guestbook-count]");
  const guestbookFeedback = document.querySelector("[data-guestbook-feedback]");
  const guestbookSubmit = guestbookForm?.querySelector('button[type="submit"]');

  const formatMessageTime = (ts) => {
    const seconds = Number(ts);
    if (!Number.isFinite(seconds)) return "";

    const diff = Date.now() - seconds * 1000;
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;

    if (diff < minute) return "刚刚";
    if (diff < hour) return `${Math.floor(diff / minute)} 分钟前`;
    if (diff < day) return `${Math.floor(diff / hour)} 小时前`;
    if (diff < 7 * day) return `${Math.floor(diff / day)} 天前`;

    const date = new Date(seconds * 1000);
    const pad = (value) => String(value).padStart(2, "0");
    return `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
  };

  const createMessageNode = (message) => {
    const article = document.createElement("article");
    article.className = "guestbook-item";

    const head = document.createElement("div");
    head.className = "guestbook-item-head";

    const name = document.createElement("strong");
    name.textContent = message.name || "匿名访客";

    const time = document.createElement("time");
    time.dateTime = new Date(Number(message.ts) * 1000).toISOString();
    time.textContent = formatMessageTime(message.ts);

    const copy = document.createElement("p");
    copy.textContent = message.content;

    head.append(name, time);
    article.append(head, copy);
    return article;
  };

  const setGuestbookFeedback = (text, isError = false) => {
    if (!guestbookFeedback) return;
    guestbookFeedback.textContent = text;
    guestbookFeedback.classList.toggle("is-error", isError);
  };

  const setGuestbookCount = (total) => {
    if (!guestbookCount) return;
    guestbookCount.textContent = Number.isFinite(total) ? `${Math.max(0, total)} 条` : "未连接";
  };

  const renderGuestbookEmpty = (text) => {
    if (!guestbookItems) return;
    const empty = document.createElement("p");
    empty.className = "guestbook-empty";
    empty.textContent = text;
    guestbookItems.replaceChildren(empty);
  };

  const loadGuestbook = async () => {
    if (!guestbookItems) return;

    try {
      const response = await fetch("/api/messages?limit=6", {
        headers: { Accept: "application/json" }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (!Array.isArray(data.messages) || data.messages.length === 0) {
        renderGuestbookEmpty("还没有人留言，来做第一个吧。");
      } else {
        guestbookItems.replaceChildren(...data.messages.map(createMessageNode));
      }
      setGuestbookCount(Number(data.total));
    } catch {
      renderGuestbookEmpty("留言暂时加载不出来，稍后再刷新看看。");
      setGuestbookCount(undefined);
    }
  };

  guestbookForm?.addEventListener("submit", async (event) => {
    event.preventDefault();

    const nameField = guestbookForm.elements.namedItem("name");
    const contentField = guestbookForm.elements.namedItem("content");
    const websiteField = guestbookForm.elements.namedItem("website");
    const content = contentField.value.trim();

    if (!content) {
      setGuestbookFeedback("写一句再发吧。", true);
      contentField.focus();
      return;
    }

    if (guestbookSubmit) guestbookSubmit.disabled = true;
    setGuestbookFeedback("正在发送……");

    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          name: nameField.value,
          content,
          website: websiteField.value
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const retry = Number(data.retryAfter);
        throw new Error(
          Number.isFinite(retry) && retry > 0
            ? `慢一点，${retry} 秒后再发。`
            : data.message || "发送失败，请稍后再试。"
        );
      }

      guestbookForm.reset();
      if (guestbookItems && data.item) {
        guestbookItems.querySelector(".guestbook-empty")?.remove();
        guestbookItems.prepend(createMessageNode(data.item));
        const current = Number.parseInt(guestbookCount?.textContent ?? "", 10);
        setGuestbookCount(Number.isFinite(current) ? current + 1 : undefined);
      }
      setGuestbookFeedback("收到了，谢谢你。");
    } catch (error) {
      setGuestbookFeedback(error.message || "网络不太稳定，稍后再试。", true);
    } finally {
      if (guestbookSubmit) guestbookSubmit.disabled = false;
    }
  });

  loadGuestbook();

  root.classList.add("is-ready");
})();
