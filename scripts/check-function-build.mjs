import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { config } = JSON.parse(readFileSync(".next/required-server-files.json", "utf8"));
assert.equal(config.experimental.runtimeServerDeploymentId, false,
  "Prebuilt functions must start without NEXT_DEPLOYMENT_ID at runtime");

if (process.env.NEXT_R2 === "true") {
  const expected = process.env.VERCEL_DEPLOYMENT_ID;
  assert.match(expected ?? "", /^gha-\d+-\d+$/, "Missing delivery release ID");
  assert.equal(config.deploymentId, expected, "Wrong build-time deployment ID");
}
