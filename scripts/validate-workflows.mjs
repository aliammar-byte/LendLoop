import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = new URL("../n8n/workflows/", import.meta.url);
const directoryPath = fileURLToPath(directory);
const files = (await readdir(directory)).filter((file) => file.endsWith(".json"));

if (files.length < 3) throw new Error("Expected request, reminder, and error workflows.");

for (const file of files) {
  const raw = await readFile(join(directoryPath, file), "utf8");
  const workflow = JSON.parse(raw);
  if (!workflow.name || !Array.isArray(workflow.nodes) || workflow.nodes.length < 2) {
    throw new Error(`${file} is not a complete n8n workflow export.`);
  }
  if (workflow.active !== false) throw new Error(`${file} must be inactive when exported.`);
  if (/replace-with|sk_test_|pk_test_/i.test(raw))
    throw new Error(`${file} contains a secret-like value.`);
  if (
    file !== "error-handler.json" &&
    workflow.settings?.errorWorkflow !== "lendloop-error-handler"
  ) {
    throw new Error(`${file} is not connected to the error workflow.`);
  }
}

console.log(`Validated ${files.length} n8n workflow exports.`);
