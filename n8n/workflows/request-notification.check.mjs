import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const workflow = JSON.parse(
  readFileSync(new URL("./request-notification.json", import.meta.url), "utf8"),
);
const prepare = workflow.nodes.find((node) => node.id === "prepare-request-email");
const send = workflow.nodes.find((node) => node.id === "send-request-email");

test("request email uses only signed event fields and keeps its idempotency key", () => {
  assert.ok(prepare);
  assert.ok(send);
  const result = new Function("$input", "$env", prepare.parameters.jsCode)(
    {
      first: () => ({
        json: {
          eventType: "request-created",
          idempotencyKey: "loan:event",
          recipient: { email: "neighbor@example.com" },
          tool: { name: "Drill" },
        },
      }),
    },
    { EMAIL_FROM: "LendLoop <notifications@example.com>" },
  );
  assert.equal(result[0].json.idempotencyKey, "loan:event");
  assert.deepEqual(JSON.parse(result[0].json.emailBody).to, ["neighbor@example.com"]);
  assert.match(
    send.parameters.headerParameters.parameters.find((header) => header.name === "Idempotency-Key")
      .value,
    /idempotencyKey/,
  );
});

test("request email fails visibly when a recipient has no email", () => {
  assert.throws(
    () =>
      new Function("$input", "$env", prepare.parameters.jsCode)(
        {
          first: () => ({
            json: {
              eventType: "request-created",
              idempotencyKey: "loan:event",
              recipient: {},
              tool: { name: "Drill" },
            },
          }),
        },
        { EMAIL_FROM: "LendLoop <notifications@example.com>" },
      ),
    /Recipient email is unavailable/,
  );
});
