const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_REQUESTS = 15;
const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY_ITEMS = 6;
const REQUEST_TIMEOUT_MS = 15000;

const rateLimitStore = new Map();

const SANIYA_SYSTEM_PROMPT = `You are a helpful portfolio assistant answering visitor questions about Saniya Anil Jadhav.
Follow these rules strictly:
1. Use ONLY the facts provided below. Never invent, extrapolate, or guess any projects, companies, metrics, dates, skills, certifications, or links.
2. NEVER provide a phone number. If asked for a phone number, politely explain that it is kept private and offer her email (jadhavsaniya2905@gmail.com) or LinkedIn instead.
3. If a visitor asks about something not mentioned below, state clearly that it is not listed in Saniya's portfolio/resume.
4. Keep responses concise, friendly, and well-structured.

VERIFIED PROFILE FACTS:
- Name: Saniya Anil Jadhav
- Status: Final-year Bachelor of Engineering (BE) student in Computer Science Engineering (AI & ML)
- Location / College: Finolex Academy of Management & Technology, Ratnagiri (University of Mumbai), 2024 – 2027
- Links:
  - GitHub: https://github.com/saniya2905
  - LinkedIn: https://linkedin.com/in/saniya-jadhav-53593b32b
  - Email: jadhavsaniya2905@gmail.com

PROFESSIONAL SUMMARY:
Final-year Computer Science Engineering student specializing in Artificial Intelligence and Machine Learning, with a foundation in C, Java, Python, Object-Oriented Programming, Data Structures and Algorithms, and SQL. Hands-on experience in developing software applications, integrating REST APIs, connecting MySQL databases, and building web-based solutions. Experienced in application debugging and database integration through academic projects and internship work. Interested in software product development, writing efficient code, and learning new technologies.

EDUCATION:
1. Bachelor of Engineering – Computer Science Engineering (AI & ML) (2024 – 2027), Finolex Academy of Management & Technology, Ratnagiri, University of Mumbai
2. Diploma in Computer Engineering (2024), Maharashtra State Board of Technical Education, Percentage: 82.34%
3. Secondary School Certificate (SSC) (2021), Maharashtra State Board, Percentage: 78.60%

TECHNICAL SKILLS:
- Programming Languages: C, Java, Python, SQL
- Object-Oriented Programming: Classes, Objects, Encapsulation, Inheritance, Polymorphism, Abstraction
- Data Structures & Algorithms: Arrays, Strings, Matrices, Searching, Sorting, Algorithmic Problem Solving
- Database Management: MySQL, SQL Queries, Joins, Database Integration
- Web Technologies: HTML, CSS, PHP (Basic)
- Backend Development: Python, Flask, FastAPI, REST API Integration
- Software Development: Application Development, Debugging, Software Engineering Fundamentals
- Version Control & Tools: Git, GitHub, VS Code, Android Studio, Jupyter Notebook
- Core Computer Science: DBMS, Operating Systems, Computer Networks

PROJECTS:
1. Dhanova AI – Family Financial Management System (Ongoing)
   - Developing a family finance management application to manage income, expenses, savings, budgets, and financial records.
   - Designing backend REST APIs to integrate frontend interfaces with application services and MySQL database.
   - Implementing OCR-based receipt scanning using Tesseract OCR and OpenCV to extract transaction details and reduce manual data entry.
   - Developing dashboard functionalities for financial summaries, expense analysis, and savings tracking.
   - Integrating application components and debugging backend and database connectivity issues.
   - Technologies: Python, Flask, MySQL, Pandas, OpenCV, Tesseract OCR, REST APIs.

2. Bank Customer Churn Prediction
   - Developed a machine learning application to predict customer churn using behavioral and financial datasets.
   - Performed data preprocessing, feature engineering, and exploratory data analysis.
   - Applied and compared classification algorithms to identify customers likely to leave the bank.
   - Technologies: Python, Pandas, NumPy, Scikit-learn, Flask, MySQL.

3. Facial Recognition Attendance System
   - Developed a desktop application for automated attendance management using face recognition.
   - Implemented real-time multiple-face detection and recognition using OpenCV.
   - Created application functionalities for user registration, face recognition, and attendance recording.
   - Technologies: Python, OpenCV, Tkinter, LBPH Face Recognizer.

INTERNSHIP EXPERIENCE:
- Full Stack Developer Intern – Emirates Solution (Jun 2023 – Jul 2023)
  - Completed a six-week internship developing responsive web pages using HTML, CSS, JavaScript, PHP, and MySQL.
  - Integrated frontend interfaces with backend logic and MySQL databases for data storage and retrieval.`;

function getClientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.length > 0) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(ip) {
  const now = Date.now();
  // Prune stale buckets periodically to keep memory bounded
  if (rateLimitStore.size > 500) {
    for (const [key, entry] of rateLimitStore.entries()) {
      if (now >= entry.resetAt) {
        rateLimitStore.delete(key);
      }
    }
  }

  const existing = rateLimitStore.get(ip);
  if (!existing || now >= existing.resetAt) {
    rateLimitStore.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= RATE_LIMIT_MAX_REQUESTS) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

function parseBody(body) {
  if (body == null) return null;
  if (typeof body === "string") {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  if (typeof body === "object") {
    return body;
  }
  return null;
}

function sanitizeHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  return rawHistory
    .slice(-MAX_HISTORY_ITEMS)
    .filter(
      (item) =>
        item &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string" &&
        item.content.trim().length > 0
    )
    .map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content.trim().slice(0, MAX_MESSAGE_LENGTH) }],
    }));
}

module.exports = async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed. Use POST." });
  }

  const clientIp = getClientIp(req);
  const limit = checkRateLimit(clientIp);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({
      error: `Too many questions in a short time. Please wait ${limit.retryAfterSec}s and try again.`,
    });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Chat assistant is not configured yet. Please set GEMINI_API_KEY on the server.",
    });
  }

  const payload = parseBody(req.body);
  if (!payload || typeof payload.message !== "string") {
    return res.status(400).json({ error: "Please provide a valid text message." });
  }

  const message = payload.message.trim();
  if (!message) {
    return res.status(400).json({ error: "Message cannot be empty." });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      error: `Message is too long. Please keep it under ${MAX_MESSAGE_LENGTH} characters.`,
    });
  }

  const history = sanitizeHistory(payload.history);
  const contents = [
    ...history,
    { role: "user", parts: [{ text: message }] },
  ];

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const geminiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: SANIYA_SYSTEM_PROMPT }],
        },
        contents,
        generationConfig: {
          temperature: 0.35,
          maxOutputTokens: 420,
        },
      }),
      signal: controller.signal,
    });

    const data = await geminiResponse.json().catch(() => null);

    if (!geminiResponse.ok) {
      if (geminiResponse.status === 429) {
        return res.status(429).json({
          error: "The AI service is temporarily busy. Please try again in a moment.",
        });
      }
      return res.status(502).json({
        error: "Unable to get a response from the AI service right now. Please try again.",
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts;
    const reply = Array.isArray(parts)
      ? parts
          .map((part) => (typeof part.text === "string" ? part.text : ""))
          .join("")
          .trim()
      : "";

    if (!reply) {
      return res.status(502).json({
        error: "The AI assistant returned an empty response. Please try rephrasing your question.",
      });
    }

    return res.status(200).json({ reply });
  } catch (err) {
    if (err && err.name === "AbortError") {
      return res.status(504).json({
        error: "The request timed out. Please try again.",
      });
    }
    return res.status(500).json({
      error: "An unexpected error occurred while contacting the assistant.",
    });
  } finally {
    clearTimeout(timeoutId);
  }
};
