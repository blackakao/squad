async function loadJsonFile(kind, defaults = [], {strict = false} = {}) {
  try {
    const response = await fetch(API_URLS[kind], { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    log(`${kind} 데이터를 불러왔습니다.`, "api");
    return data;
  } catch (error) {
    if (strict) throw error;
    logError("api", `${kind} 데이터를 읽지 못해 기본 데이터를 사용합니다.`, error);
    return defaults.map(item => ({ ...item }));
  }
}

async function saveJsonFile(kind, data) {
  try {
    log(`${kind} 저장 API 요청 ${JSON.stringify({
      url: API_URLS[kind],
      method: "PUT",
      records: Array.isArray(data) ? data.length : null
    }, null, 2)}`, "api");

    const response = await fetch(API_URLS[kind], {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });

    const responseText = await response.text();
    log(`${kind} 저장 API 응답 ${JSON.stringify({
      status: response.status,
      ok: response.ok,
      body: responseText
    }, null, 2)}`, "api");

    if (!response.ok) {
      throw new Error(`${kind} 저장 실패: HTTP ${response.status} ${responseText}`);
    }

    log(`${kind} 데이터가 저장되었습니다.`, "api");
    if (kind === "items") return JSON.parse(responseText).items;
  } catch (error) {
    logError("api", `${kind} 저장 요청이 실패했습니다.`, error);
    throw error;
  }
}

async function uploadImageAsset(kind, dataUrl, name = "image") {
  const response = await fetch(`/api/assets/${kind}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dataUrl, name })
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`이미지 저장 실패: HTTP ${response.status} ${responseText}`);
  }

  const result = JSON.parse(responseText);
  if (!result?.path) {
    throw new Error("이미지 저장 응답에 path가 없습니다.");
  }

  return result.path;
}

async function uploadImageAssetFromUrl(kind, imageUrl, name = "image") {
  const response = await fetch(`/api/assets-url/${kind}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageUrl, name })
  });
  const responseText = await response.text();

  if (!response.ok) {
    throw new Error(`이미지 URL 저장 실패: HTTP ${response.status} ${responseText}`);
  }

  const result = JSON.parse(responseText);
  if (!result?.path) {
    throw new Error("이미지 URL 저장 응답에 path가 없습니다.");
  }

  return result.path;
}
