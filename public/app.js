const queryInput = document.getElementById("query");
const searchBtn = document.getElementById("searchBtn");

const resultEl = document.getElementById("result");
const searchLoading = document.getElementById("searchLoading");
const explainLoading = document.getElementById("explainLoading");
const errorEl = document.getElementById("error");
const sourceCards = document.getElementById("sourceCards");
const simplifyBox = document.getElementById("simplifyBox");
const levelButtons = document.querySelectorAll(".level-btn");

const explanationEl = document.getElementById("explanation");
const resultTitle = document.getElementById("resultTitle");
const explanationText = document.getElementById("explanationText");

const LEVEL_TEXT = { "1-2": "1~2학년", "3-4": "3~4학년", "5-6": "5~6학년" };

// 마지막 검색 결과를 기억해 둠 (쉽게 바꾸기에서 다시 사용)
let lastQuery = "";
let lastSources = [];

function show(el) {
  el.classList.remove("hidden");
}
function hide(el) {
  el.classList.add("hidden");
}

// 엔터 / 버튼으로 검색
queryInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") search();
});
searchBtn.addEventListener("click", search);

// 학년 버튼 → 쉽게 바꾸기
levelButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    levelButtons.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    explain(btn.dataset.level);
  });
});

// 1단계: 네이버 검색
async function search() {
  const query = queryInput.value.trim();
  if (!query) {
    queryInput.focus();
    return;
  }

  show(resultEl);
  show(searchLoading);
  hide(errorEl);
  sourceCards.innerHTML = "";
  hide(simplifyBox);
  hide(explanationEl);
  hide(explainLoading);
  levelButtons.forEach((b) => b.classList.remove("active"));
  searchBtn.disabled = true;

  try {
    const res = await fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "오류가 생겼어요.");

    lastQuery = query;
    lastSources = data.sources || [];

    if (lastSources.length === 0) {
      errorEl.textContent = `"${query}"에 대한 백과사전 자료를 찾지 못했어요. 다른 낱말로 검색해 보세요.`;
      show(errorEl);
      return;
    }

    // 네이버 원본 결과 카드로 표시
    lastSources.forEach((s) => {
      const card = document.createElement("article");
      card.className = "source-card";
      card.innerHTML = `
        <h3>${escapeHtml(s.title)}</h3>
        <p>${escapeHtml(s.description)}</p>
        <a href="${encodeURI(s.link)}" target="_blank" rel="noopener">네이버에서 더 보기 →</a>
      `;
      sourceCards.appendChild(card);
    });

    show(simplifyBox);
  } catch (err) {
    errorEl.textContent = err.message;
    show(errorEl);
  } finally {
    hide(searchLoading);
    searchBtn.disabled = false;
  }
}

// 2단계: 학년 수준으로 쉽게 바꾸기
async function explain(level) {
  if (lastSources.length === 0) return;

  show(explainLoading);
  hide(explanationEl);
  hide(errorEl);

  try {
    const res = await fetch("/api/explain", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: lastQuery, level, sources: lastSources }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "오류가 생겼어요.");

    resultTitle.textContent = `"${lastQuery}" — ${LEVEL_TEXT[level]} 설명`;
    explanationText.textContent = data.explanation;
    show(explanationEl);
    explanationEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (err) {
    errorEl.textContent = err.message;
    show(errorEl);
  } finally {
    hide(explainLoading);
  }
}

function escapeHtml(text = "") {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
