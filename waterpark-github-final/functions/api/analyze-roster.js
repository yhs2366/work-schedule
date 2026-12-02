const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"]);

const INSTRUCTION = `당신은 한국 워터파크의 일일 근무표를 분석하는 이미지 인식 AI입니다.
업로드된 사진 전체를 살펴보고 아래 JSON 스키마에 맞는 JSON 객체 하나만 반환하세요. 마크다운이나 설명 문장은 쓰지 마세요.

중요한 분석 규칙:
- 사진의 실제 구역 제목과 칸의 위치를 기준으로 항목을 분류합니다. 일반 포스트, 슬라이드, 로테이션을 서로 섞지 않습니다.
- generalPosts에는 일반 포스트 구역만 넣습니다. 예: 힐링스파, 바데1, 유수4, 휴식1, 바데2, 유수1, 수영장/유수2, 휴식2, 수영장/유수3, 파도풀, 휴식3.
- slides에는 슬라이드 구역만 넣습니다. 예: 슬라이드1, 슬라이드2, 슬라이드3.
- rotations에는 로테이션 구역만 넣습니다. 예: 순찰, 이벤트/순찰, 닥터피쉬.
- 각 항목은 {"post":"사진에 적힌 근무지/업무명","worker":"사진에 적힌 사람 이름"} 형태입니다.
- 이름의 괄호와 괄호 안 설명(예: 주말, 사원, 지원)도 보이는 대로 보존합니다.
- 휴식1, 휴식2처럼 이름에 '휴식'이 포함된 항목은 generalPosts에 그대로 포함합니다. 휴식 포스트는 일반 포스트의 순환 계산에서 휴식으로 처리됩니다.
- 상단의 날짜, 시즌, 요일 구분, 오픈 인원, 슬라이드 숫자, 휴무 숫자를 읽을 수 있으면 metadata에 넣습니다. 읽을 수 없으면 빈 문자열 또는 null을 사용합니다.
- 사진에 없는 사람, 포스트, 숫자를 추측해서 만들지 마세요. 읽기 어려운 글자는 가장 비슷한 확정 단어로 임의 수정하지 말고 보이는 대로 기록하고 notes에 불확실성을 설명하세요.
- 한 칸에 글자가 두 줄로 나뉘어 있어도 하나의 항목으로 합칩니다.

반환 스키마:
{
  "metadata": {"dateLabel":"", "season":"", "dayType":"", "openCount":null, "slideCount":null, "dayOffCount":null},
  "generalPosts": [{"post":"", "worker":""}],
  "slides": [{"post":"", "worker":""}],
  "rotations": [{"post":"", "worker":""}],
  "notes": []
}`;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function cleanEntries(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === "object")
    .map((item) => ({
      post: String(item.post ?? "").trim().slice(0, 80),
      worker: String(item.worker ?? "").trim().slice(0, 80)
    }))
    .filter((item) => item.post || item.worker);
}

export async function onRequestPost({ request, env }) {
  try {
    if (!env.GEMINI_API_KEY) {
      return json({ error: "Cloudflare Pages 환경변수 GEMINI_API_KEY가 설정되지 않았습니다." }, 503);
    }

    const form = await request.formData();
    const file = form.get("image");
    if (!(file instanceof File)) {
      return json({ error: "분석할 근무표 사진을 첨부해 주세요." }, 400);
    }
    if (!ALLOWED_TYPES.has(file.type)) {
      return json({ error: "JPG, PNG, WEBP, GIF 사진만 업로드할 수 있습니다." }, 415);
    }
    if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
      return json({ error: "사진 용량은 8MB 이하로 올려주세요." }, 413);
    }

    const model = String(env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
      return json({ error: "GEMINI_MODEL 설정값이 올바르지 않습니다." }, 500);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const base64 = btoa(binary);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": env.GEMINI_API_KEY
      },
      body: JSON.stringify({
        contents: [{
          role: "user",
          parts: [
            { inline_data: { mime_type: file.type, data: base64 } },
            { text: INSTRUCTION }
          ]
        }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
          maxOutputTokens: 4096
        }
      })
    });

    const upstreamBody = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const message = upstreamBody?.error?.message || "Gemini 이미지 분석 요청에 실패했습니다.";
      const status = upstream.status === 429 ? 429 : upstream.status === 401 || upstream.status === 403 ? 502 : 502;
      return json({ error: message }, status);
    }

    const text = upstreamBody?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("") || "";
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return json({ error: "AI 응답을 표 데이터로 변환하지 못했습니다. 더 선명한 사진으로 다시 시도해 주세요." }, 502);
    }

    const metadata = parsed.metadata && typeof parsed.metadata === "object" ? parsed.metadata : {};
    const result = {
      metadata: {
        dateLabel: String(metadata.dateLabel ?? "").slice(0, 60),
        season: String(metadata.season ?? "").slice(0, 40),
        dayType: String(metadata.dayType ?? "").slice(0, 40),
        openCount: Number.isFinite(metadata.openCount) ? metadata.openCount : null,
        slideCount: Number.isFinite(metadata.slideCount) ? metadata.slideCount : null,
        dayOffCount: Number.isFinite(metadata.dayOffCount) ? metadata.dayOffCount : null
      },
      generalPosts: cleanEntries(parsed.generalPosts),
      slides: cleanEntries(parsed.slides),
      rotations: cleanEntries(parsed.rotations),
      notes: Array.isArray(parsed.notes) ? parsed.notes.map((n) => String(n).slice(0, 240)).slice(0, 20) : []
    };

    if (result.generalPosts.length === 0 && result.slides.length === 0 && result.rotations.length === 0) {
      return json({ error: "근무표 항목을 찾지 못했습니다. 사진 전체가 보이도록 다시 올려주세요." }, 422);
    }

    return json({ data: result });
  } catch (error) {
    console.error("Roster analysis failed:", error);
    return json({ error: "서버에서 사진을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요." }, 500);
  }
}

export async function onRequest(context) {
  if (context.request.method !== "POST") {
    return json({ error: "POST 요청만 허용됩니다." }, 405);
  }
  return onRequestPost(context);
}
