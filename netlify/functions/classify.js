// Runs on Netlify's servers, not in the browser — so Roboflow's CORS policy
// never comes into play (server-to-server calls aren't subject to CORS).
// The browser calls this function at /.netlify/functions/classify instead
// of calling Roboflow directly.

const WORKSPACE = "venkats-workspace-fc1g8";
const WORKFLOW_SLUG = "waste-classification-vwaste-classification-bgcio-fzhpa-1-resnet18-t1-logic-2";
const API_URL = `https://serverless.roboflow.com/${WORKSPACE}/workflows/${WORKFLOW_SLUG}`;

// Falls back to the publishable key so this works out of the box. For
// production, set ROBOFLOW_API_KEY in Netlify (Site configuration ->
// Environment variables) to your full API key instead — it never reaches
// the browser this way, unlike the old client-side setup.
const FALLBACK_KEY = "rf_qVMGGWKzregaIYiCwA43d1cNQ8s2";

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  let image;
  try {
    ({ image } = JSON.parse(event.body || "{}"));
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "Invalid JSON body" }) };
  }
  if (!image) {
    return { statusCode: 400, body: JSON.stringify({ error: "Missing 'image' (base64 string) in request body" }) };
  }

  const apiKey = process.env.ROBOFLOW_API_KEY || FALLBACK_KEY;
  const retries = 2;
  let lastErr;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: apiKey, inputs: { image: { type: "base64", value: image } } }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const text = await res.text();

      if (!res.ok) {
        if (res.status >= 500 && attempt < retries) {
          await sleep(900 * 2 ** attempt);
          continue;
        }
        return { statusCode: res.status, headers: { "Content-Type": "application/json" }, body: text };
      }
      return { statusCode: 200, headers: { "Content-Type": "application/json" }, body: text };
    } catch (err) {
      clearTimeout(timeout);
      lastErr = err;
      if (attempt < retries) {
        await sleep(900 * 2 ** attempt);
        continue;
      }
    }
  }

  return { statusCode: 502, body: JSON.stringify({ error: `Upstream request failed: ${lastErr}` }) };
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
