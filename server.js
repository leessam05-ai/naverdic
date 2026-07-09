import express from "express";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// 환경변수 (.env 파일에서 읽음)
const NAVER_CLIENT_ID = process.env.NAVER_CLIENT_ID;
const NAVER_CLIENT_SECRET = process.env.NAVER_CLIENT_SECRET;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

// 학년 수준별 설명 지침
const LEVELS = {
  "1-2": {
    name: "초등학교 1~2학년",
    guide:
      "아주 어린 아이에게 말하듯 설명하세요. 한 문장을 짧게 쓰고, 어려운 한자어나 전문 용어는 절대 쓰지 마세요. 일상에서 쉽게 볼 수 있는 예시(과자, 장난감, 동물 등)를 들어 설명하세요. 전체 3~4문장 정도로 아주 간단하게.",
  },
  "3-4": {
    name: "초등학교 3~4학년",
    guide:
      "초등 중학년 학생이 이해할 수 있게 설명하세요. 꼭 필요한 용어는 쓰되 바로 쉬운 말로 풀어주세요. 친근한 예시를 한두 개 들어 설명하고, 전체 4~6문장 정도로.",
  },
  "5-6": {
    name: "초등학교 5~6학년",
    guide:
      "초등 고학년 학생 수준으로 설명하세요. 핵심 개념과 원리를 정확하되 쉽게 설명하고, 왜 그런지 이유나 배경도 한두 가지 덧붙이세요. 전체 6~8문장 정도로.",
  },
};

// HTML 태그 제거 (네이버 결과에 <b> 같은 태그가 섞여 있음)
function stripTags(text = "") {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .trim();
}

// 네이버 백과사전 검색
async function searchNaver(query) {
  const url =
    "https://openapi.naver.com/v1/search/encyc.json?display=5&query=" +
    encodeURIComponent(query);

  const res = await fetch(url, {
    headers: {
      "X-Naver-Client-Id": NAVER_CLIENT_ID,
      "X-Naver-Client-Secret": NAVER_CLIENT_SECRET,
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`네이버 검색 실패 (${res.status}): ${body}`);
  }

  const data = await res.json();
  return (data.items || []).map((item) => ({
    title: stripTags(item.title),
    description: stripTags(item.description),
    link: item.link,
  }));
}

// Gemini로 쉽게 설명 생성
async function explainWithGemini(query, level, sources) {
  const levelInfo = LEVELS[level] || LEVELS["3-4"];

  const sourceText = sources
    .map((s, i) => `[자료 ${i + 1}] ${s.title}\n${s.description}`)
    .join("\n\n");

  const prompt = `너는 친절한 초등학교 선생님이야. 아래 백과사전 자료를 바탕으로 "${query}"에 대해 ${levelInfo.name} 학생에게 설명해줘.

[설명 방법]
${levelInfo.guide}

[규칙]
- 자료에 있는 내용만 사용하고, 자료에 없는 내용을 지어내지 마.
- 자료가 주제와 관련 없으면 솔직히 "이 낱말에 대한 정보를 찾기 어려워요"라고 말해.
- 마크다운 기호(*, # 등)는 쓰지 말고, 자연스러운 줄글로 설명해.

[백과사전 자료]
${sourceText}`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.4 },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini 호출 실패 (${res.status}): ${body}`);
  }

  const data = await res.json();
  const text =
    data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";

  if (!text) throw new Error("Gemini가 빈 응답을 반환했어요.");
  return text.trim();
}

// 1단계 — 검색만: 네이버 백과사전 원본 결과를 돌려줌 (Gemini 키 없어도 작동)
app.post("/api/search", async (req, res) => {
  try {
    const { query } = req.body || {};

    if (!query || !query.trim()) {
      return res.status(400).json({ error: "검색어를 입력해 주세요." });
    }
    if (!NAVER_CLIENT_ID || !NAVER_CLIENT_SECRET) {
      return res
        .status(500)
        .json({ error: "네이버 API 키가 설정되지 않았어요. .env 파일을 확인해 주세요." });
    }

    const sources = await searchNaver(query.trim());
    res.json({ sources });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "알 수 없는 오류가 생겼어요." });
  }
});

// 2단계 — 쉽게 바꾸기: 이미 받은 검색 결과를 학년 수준에 맞게 풀어줌 (Gemini 필요)
app.post("/api/explain", async (req, res) => {
  try {
    const { query, level, sources } = req.body || {};

    if (!query || !query.trim()) {
      return res.status(400).json({ error: "검색어를 입력해 주세요." });
    }
    if (!GEMINI_API_KEY) {
      return res
        .status(500)
        .json({ error: "Gemini API 키가 아직 없어요. .env 파일에 키를 넣어야 '쉽게 바꾸기'를 쓸 수 있어요." });
    }
    if (!Array.isArray(sources) || sources.length === 0) {
      return res
        .status(400)
        .json({ error: "먼저 검색을 해주세요." });
    }

    const explanation = await explainWithGemini(query.trim(), level, sources);
    res.json({ explanation });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || "알 수 없는 오류가 생겼어요." });
  }
});

app.listen(PORT, () => {
  console.log(`\n✅ 서버가 켜졌어요!  브라우저에서 http://localhost:${PORT} 로 접속하세요.\n`);
});
