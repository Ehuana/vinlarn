import test from "node:test";
import assert from "node:assert/strict";
import mockProvider from "../server/providers/mock.js";
import { evaluateFlags } from "../server/flags.js";
import { generateSummary } from "../server/summary.js";

async function loadLexus() {
  const { raw } = await mockProvider.fetchReport("2T2HK31U4G1234567", {});
  const norm = mockProvider.normalize(raw, "2T2HK31U4G1234567", { fetchedAt: 1764751200000 });
  const { flags, verdict } = evaluateFlags(norm);
  return { norm, flags, verdict };
}

function fakeFetch(status, body) {
  return async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" }
    });
}

const llmConfig = {
  llmEnabled: true,
  llmModel: "claude-opus-5-5",
  anthropicApiKey: "sk-ant-test-fake"
};

test("summary parses valid Claude response and skips thinking blocks", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const logs = [];
  const res = await generateSummary(norm, flags, verdict, llmConfig, (e) => logs.push(e), {
    fetchImpl: fakeFetch(200, {
      model: "claude-opus-5-5",
      stop_reason: "end_turn",
      usage: { input_tokens: 400, output_tokens: 180 },
      content: [
        { type: "thinking", thinking: "checking facts..." },
        {
          type: "text",
          text: JSON.stringify({
            km: "2016 Lexus RX 350 មានកំណត់ត្រា SALVAGE និង លិចទឹក / Flood នៅរដ្ឋ Louisiana។ មិនមានទិន្នន័យអំពីពោងសុវត្ថិភាពទេ។",
            en: "This 2016 Lexus RX 350 has SALVAGE and FLOOD title brands from Louisiana. Airbag deployment status is unknown."
          })
        }
      ]
    })
  });

  assert.equal(res.source, "llm");
  assert.equal(res.model, "claude-opus-5-5");
  assert.match(res.en, /SALVAGE/);
  assert.equal(logs[0].ok, true);
  assert.ok(logs[0].costUsdMicros > 0);
});

test("summary falls back to template on refusal", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const res = await generateSummary(norm, flags, verdict, llmConfig, () => {}, {
    fetchImpl: fakeFetch(200, { stop_reason: "refusal", content: [] })
  });
  assert.equal(res.source, "template");
  assert.equal(res.model, null);
});

test("summary falls back to template on max_tokens", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const res = await generateSummary(norm, flags, verdict, llmConfig, () => {}, {
    fetchImpl: fakeFetch(200, { stop_reason: "max_tokens", content: [{ type: "text", text: "{\"km\":" }] })
  });
  assert.equal(res.source, "template");
});

test("summary falls back to template on malformed JSON", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const res = await generateSummary(norm, flags, verdict, llmConfig, () => {}, {
    fetchImpl: fakeFetch(200, {
      stop_reason: "end_turn",
      content: [{ type: "text", text: "not valid json at all" }]
    })
  });
  assert.equal(res.source, "template");
});

test("post-check rejects invented numbers and logs LLM_POSTCHECK", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const logs = [];
  const res = await generateSummary(norm, flags, verdict, llmConfig, (e) => logs.push(e), {
    fetchImpl: fakeFetch(200, {
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            km: "2016 Lexus RX 350 មានកំណត់ត្រា SALVAGE និងខូចខាតតម្លៃ 99,999 ដុល្លារ។",
            en: "This 2016 Lexus RX 350 has SALVAGE and flood damage worth 99,999 USD."
          })
        }
      ]
    })
  });
  assert.equal(res.source, "template");
  assert.equal(logs[0].errorCode, "LLM_POSTCHECK");
});

test("post-check rejects ឡានមូល on non-pass verdict", async () => {
  const { norm, flags, verdict } = await loadLexus();
  const logs = [];
  const res = await generateSummary(norm, flags, verdict, llmConfig, (e) => logs.push(e), {
    fetchImpl: fakeFetch(200, {
      stop_reason: "end_turn",
      content: [
        {
          type: "text",
          text: JSON.stringify({
            km: "2016 Lexus RX 350 ជា ឡានមូល តែមាន SALVAGE។",
            en: "This 2016 Lexus RX 350 has SALVAGE and flood records."
          })
        }
      ]
    })
  });
  assert.equal(res.source, "template");
  assert.equal(logs[0].errorCode, "LLM_POSTCHECK");
});
