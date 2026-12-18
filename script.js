(() => {
  "use strict";

  const root = document.documentElement;
  const themeToggle = document.getElementById("theme-toggle");
  const mobileToggle = document.getElementById("mobile-menu-toggle");
  const mobileNav = document.getElementById("mobile-nav");
  const navLinks = document.querySelectorAll(".nav-link");
  const copyEmailBtn = document.getElementById("copy-email-btn");
  const footerYear = document.getElementById("footer-year");

  if (footerYear) {
    footerYear.textContent = String(new Date().getFullYear());
  }

  // Theme Toggle (persisted in localStorage, defaults to dark)
  const STORAGE_KEY = "saniya-portfolio-theme";
  const savedTheme = localStorage.getItem(STORAGE_KEY);
  if (savedTheme === "light" || savedTheme === "dark") {
    root.setAttribute("data-theme", savedTheme);
  }

  if (themeToggle) {
    themeToggle.addEventListener("click", () => {
      const nextTheme = root.getAttribute("data-theme") === "light" ? "dark" : "light";
      root.setAttribute("data-theme", nextTheme);
      localStorage.setItem(STORAGE_KEY, nextTheme);
    });
  }

  // Mobile Menu Toggle
  if (mobileToggle && mobileNav) {
    const closeMobileMenu = () => {
      mobileNav.hidden = true;
      mobileToggle.setAttribute("aria-expanded", "false");
    };

    mobileToggle.addEventListener("click", () => {
      const isOpen = !mobileNav.hidden;
      mobileNav.hidden = isOpen;
      mobileToggle.setAttribute("aria-expanded", String(!isOpen));
    });

    mobileNav.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMobileMenu);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !mobileNav.hidden) {
        closeMobileMenu();
      }
    });
  }

  // Hero Typing Effect (grounded strictly in resume.pdf)
  const typingTarget = document.getElementById("typing-text");
  const roles = [
    "AI & ML Engineering Student",
    "Python & REST API Developer",
    "Full Stack Developer Intern"
  ];

  if (typingTarget) {
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      typingTarget.textContent = roles[0];
    } else {
      let roleIdx = 0;
      let charIdx = 0;
      let isDeleting = false;

      const stepTyping = () => {
        const currentRole = roles[roleIdx];
        if (!isDeleting) {
          charIdx += 1;
          typingTarget.textContent = currentRole.slice(0, charIdx);
          if (charIdx === currentRole.length) {
            isDeleting = true;
            setTimeout(stepTyping, 1700);
            return;
          }
          setTimeout(stepTyping, 68);
        } else {
          charIdx -= 1;
          typingTarget.textContent = currentRole.slice(0, charIdx);
          if (charIdx === 0) {
            isDeleting = false;
            roleIdx = (roleIdx + 1) % roles.length;
            setTimeout(stepTyping, 360);
            return;
          }
          setTimeout(stepTyping, 38);
        }
      };

      stepTyping();
    }
  }

  // Scroll Reveal & Active Nav Highlighting
  const sections = document.querySelectorAll("main section[id]");
  const reveals = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    reveals.forEach((el) => revealObserver.observe(el));

    const navObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.getAttribute("id");
          navLinks.forEach((link) => {
            link.classList.toggle("is-active", link.getAttribute("href") === `#${id}`);
          });
        });
      },
      { rootMargin: "-40% 0px -50% 0px" }
    );

    sections.forEach((sec) => navObserver.observe(sec));
  } else {
    reveals.forEach((el) => el.classList.add("is-visible"));
  }

  // Copy Email Button
  if (copyEmailBtn) {
    copyEmailBtn.addEventListener("click", async () => {
      const email = copyEmailBtn.dataset.email || "";
      if (!email) return;
      try {
        await navigator.clipboard.writeText(email);
        const original = copyEmailBtn.textContent;
        copyEmailBtn.textContent = "Copied!";
        setTimeout(() => {
          copyEmailBtn.textContent = original;
        }, 1800);
      } catch {
        window.location.href = `mailto:${email}`;
      }
    });
  }

  // Floating "Ask about Saniya" Chatbot
  const MAX_CHAT_CHARS = 500;
  const chatbotToggle = document.getElementById("chatbot-toggle");
  const chatbotPanel = document.getElementById("chatbot-panel");
  const chatbotClose = document.getElementById("chatbot-close");
  const chatbotMessages = document.getElementById("chatbot-messages");
  const chatbotSuggestions = document.getElementById("chatbot-suggestions");
  const chatbotForm = document.getElementById("chatbot-form");
  const chatbotInput = document.getElementById("chatbot-input");
  const chatbotSend = document.getElementById("chatbot-send");
  const chatbotCounter = document.getElementById("chatbot-counter");

  if (
    chatbotToggle &&
    chatbotPanel &&
    chatbotClose &&
    chatbotMessages &&
    chatbotForm &&
    chatbotInput &&
    chatbotSend &&
    chatbotCounter
  ) {
    const chatHistory = [];
    let isSending = false;

    const setPanelOpen = (open) => {
      chatbotPanel.hidden = !open;
      chatbotToggle.setAttribute("aria-expanded", String(open));
      if (open) {
        chatbotInput.focus();
      }
    };

    const appendMessage = (text, variant) => {
      const bubble = document.createElement("div");
      bubble.className = `chat-msg chat-msg--${variant}`;
      bubble.textContent = text;
      chatbotMessages.appendChild(bubble);
      chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
      return bubble;
    };

    const appendTypingIndicator = () => {
      const bubble = document.createElement("div");
      bubble.className = "chat-msg chat-msg--bot";
      const dots = document.createElement("span");
      dots.className = "chat-typing";
      dots.setAttribute("aria-label", "Assistant is typing");
      for (let i = 0; i < 3; i += 1) {
        dots.appendChild(document.createElement("span"));
      }
      bubble.appendChild(dots);
      chatbotMessages.appendChild(bubble);
      chatbotMessages.scrollTop = chatbotMessages.scrollHeight;
      return bubble;
    };

    const updateCounter = () => {
      const len = chatbotInput.value.length;
      chatbotCounter.textContent = `${len} / ${MAX_CHAT_CHARS}`;
      chatbotSend.disabled = isSending || chatbotInput.value.trim().length === 0;
    };

    const submitQuestion = async (rawText) => {
      const text = rawText.trim();
      if (!text || isSending) return;
      if (text.length > MAX_CHAT_CHARS) {
        appendMessage(`Please keep questions under ${MAX_CHAT_CHARS} characters.`, "error");
        return;
      }

      if (chatbotSuggestions) {
        chatbotSuggestions.hidden = true;
      }

      appendMessage(text, "user");
      chatbotInput.value = "";
      updateCounter();

      isSending = true;
      chatbotSend.disabled = true;
      const typingBubble = appendTypingIndicator();

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history: chatHistory.slice(-6)
          })
        });

        const data = await response.json().catch(() => null);
        typingBubble.remove();

        if (!response.ok) {
          const errMessage =
            data && typeof data.error === "string"
              ? data.error
              : response.status === 404 || response.status === 405
                ? "Chat API is not active on this static preview. Run with 'vercel dev' or deploy to Vercel with GEMINI_API_KEY configured."
                : "Could not reach the assistant right now. Please try again.";
          appendMessage(errMessage, "error");
          return;
        }

        const reply = data && typeof data.reply === "string" ? data.reply.trim() : "";
        if (!reply) {
          appendMessage("Received an empty response. Please try another question.", "error");
          return;
        }

        appendMessage(reply, "bot");
        chatHistory.push({ role: "user", content: text });
        chatHistory.push({ role: "assistant", content: reply });
      } catch {
        typingBubble.remove();
        appendMessage(
          "Network error reaching /api/chat. If previewing locally without Vercel, run 'vercel dev' or deploy to Vercel.",
          "error"
        );
      } finally {
        isSending = false;
        updateCounter();
      }
    };

    chatbotToggle.addEventListener("click", () => {
      setPanelOpen(chatbotPanel.hidden);
    });

    chatbotClose.addEventListener("click", () => {
      setPanelOpen(false);
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !chatbotPanel.hidden) {
        setPanelOpen(false);
      }
    });

    chatbotInput.addEventListener("input", updateCounter);

    chatbotInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        submitQuestion(chatbotInput.value);
      }
    });

    chatbotForm.addEventListener("submit", (event) => {
      event.preventDefault();
      submitQuestion(chatbotInput.value);
    });

    if (chatbotSuggestions) {
      chatbotSuggestions.querySelectorAll(".chat-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          const prompt = chip.getAttribute("data-prompt") || "";
          submitQuestion(prompt);
        });
      });
    }

    updateCounter();
  }
})();
