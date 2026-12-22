import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";

const workflow = JSON.parse(
  readFileSync(new URL("./overdue-reminders.json", import.meta.url), "utf8"),
);
const secret = "a".repeat(32);
const require = createRequire(import.meta.url);

function runNode(id, items, prepared = []) {
  const code = workflow.nodes.find((node) => node.id === id)?.parameters.jsCode;
  assert.ok(code);
  return new Function("$input", "$env", "require", "$", code)(
    { all: () => items.map((json) => ({ json })) },
    { AUTOMATION_HMAC_SECRET: secret, EMAIL_FROM: "LendLoop <notifications@example.com>" },
    require,
    () => ({ all: () => prepared }),
  );
}

test("only claimed loans prepare emails and every response gets a signed result", () => {
  const loans = ["loan-one", "loan-two"].map((loanId) => ({ loanId }));
  const claims = runNode("send-and-sign", loans).map(({ json }, index) => ({
    ...JSON.parse(json.body),
    claimed: true,
    toolName: `Tool ${index}`,
    borrowerEmail: `neighbor${index}@example.com`,
    dueAt: 1,
  }));
  const prepared = runNode("prepare-reminder-email", [...claims, { ...claims[0], claimed: false }]);
  assert.equal(prepared.length, 2);
  assert.equal(JSON.parse(prepared[0].json.emailBody).to[0], "neighbor0@example.com");
  const signed = runNode("deliver-reminder", [{ statusCode: 200 }, { statusCode: 429 }], prepared);
  assert.deepEqual(
    signed.map(({ json }) => JSON.parse(json.body).deliveryStatus),
    ["sent", "failed"],
  );
  for (const { json } of signed) {
    assert.equal(
      json.signature,
      createHmac("sha256", secret)
        .update(`${json.timestamp}.POST./automation/reminders.${json.body}`)
        .digest("hex"),
    );
  }
});

test("mismatched response counts fail without recording an ambiguous delivery", () => {
  assert.throws(
    () => runNode("deliver-reminder", [], [{ json: { loanId: "loan-one" } }]),
    /count mismatch/,
  );
});
